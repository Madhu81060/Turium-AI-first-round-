# AI Knowledge Inbox

A minimal full-stack app for saving plain-text notes and article URLs, then asking questions over them using a simple RAG pipeline with inline source citations.

Built for a single user without auth, Docker, or a separate vector database so anyone can clone it, add an API key, and run it in a couple of minutes.

## What's Inside

- **Frontend:** React 19 (hooks, functional components) + Vite + plain CSS (3-pane blue-and-white layout).
- **Backend:** Node.js (v22.5+, tested on v26), Express 5, built-in `node:sqlite`, built-in `fetch`, and `node:test`.
- **AI & Embeddings:** Uses any OpenAI-compatible API via `OPENAI_API_KEY` and `OPENAI_BASE_URL`.
  - Default config targets OpenAI (`text-embedding-3-small` + `gpt-4o-mini`).
  - Also tested with Google Gemini's OpenAI-compatible endpoint (`gemini-embedding-001` + `gemini-3.1-flash-lite`).
- **Search:** Exact cosine similarity over L2-normalized vectors stored in SQLite (retrieves top 3 chunks).

No mock AI responses or fake fallbacks — if `OPENAI_API_KEY` isn't set, `/ingest` and `/query` return `503 AI_NOT_CONFIGURED` so it's immediately obvious what needs to be configured.

## Running Locally

### 1. Add your environment variables

Copy `.env.example` to `.env` in the root folder:

```bash
cp .env.example .env
```

**Option A — OpenAI:**

```env
OPENAI_API_KEY=sk-your-key-here
OPENAI_BASE_URL=https://api.openai.com/v1
EMBEDDING_MODEL=text-embedding-3-small
CHAT_MODEL=gpt-4o-mini
```

**Option B — Google Gemini (free tier, OpenAI-compatible):**

```env
OPENAI_API_KEY=your-gemini-key-here
OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
EMBEDDING_MODEL=gemini-embedding-001
CHAT_MODEL=gemini-3.1-flash-lite
```

*(Don't mix items indexed with different embedding models — each chunk stores its `embedding_model`, and queries only compare vectors from the active model.)*

### 2. Start the backend

```bash
cd server
npm install
npm run dev
```

API runs on `http://localhost:3001`.

### 3. Start the frontend

In a separate terminal:

```bash
cd client
npm install
npm run dev
```

UI opens on `http://localhost:5173`. Vite proxies `/ingest`, `/items`, `/query`, and `/health` to port `3001`.

### 4. Run tests

```bash
cd server
npm test
```

## API Overview

| Method | Route | What it does |
| --- | --- | --- |
| `POST` | `/ingest` | Saves a note or fetches & cleans a URL, chunks it, embeds it, and stores it in SQLite |
| `GET` | `/items` | Lists saved items (newest first) with preview, full content, metadata, and chunk count |
| `GET` | `/items/:id` | Returns a single saved item |
| `DELETE` | `/items/:id` | Deletes an item and cascades to its chunks |
| `POST` | `/query` | Embeds the question, retrieves top 3 chunks, calls the LLM, returns answer + citations |
| `GET` | `/health` | Health check with active provider, models, chunk config, and item/chunk counts |

### Example requests

Ingest a note:

```bash
curl -X POST http://localhost:3001/ingest \
  -H "Content-Type: application/json" \
  -d '{"type":"note","title":"Caching notes","content":"Use read-through caching for hot keys with a short TTL."}'
```

Ingest a URL:

```bash
curl -X POST http://localhost:3001/ingest \
  -H "Content-Type: application/json" \
  -d '{"type":"url","content":"https://example.com"}'
```

Ask a question:

```bash
curl -X POST http://localhost:3001/query \
  -H "Content-Type: application/json" \
  -d '{"question":"How should we handle hot keys?"}'
```

Errors return a consistent JSON shape with a `requestId` that matches the server's JSON line logs:

```json
{
  "error": {
    "code": "INVALID_URL",
    "message": "Please enter a valid URL starting with http:// or https://.",
    "requestId": "4f8a12c3"
  }
}
```

## How the RAG Pipeline Works

```text
POST /ingest
  validate payload (for URLs: http/https only, DNS check to block private/loopback IPs)
  -> fetch page with 10s timeout + 1.5 MB cap, strip scripts/nav/styles to plain text
  -> chunk text (~500 tokens / 2000 chars max, 200-char overlap)
  -> generate embeddings
  -> save item + chunks inside one SQLite transaction

POST /query
  validate question
  -> embed question
  -> cosine similarity scan over chunks from the same embedding model
  -> keep top 3 chunks above RETRIEVAL_MIN_SCORE (0.35)
  -> if nothing qualifies, return "I couldn't find this information in your saved knowledge."
  -> pass numbered snippets + question (+ optional recent chat history for follow-ups) to the LLM
  -> return answer with source IDs, citations, and snippets
```

If the LLM itself determines the retrieved snippets don't actually answer the question, the server returns the same not-found message with an empty `sources` list so unrelated cards don't show up under it.

## Database Schema

SQLite runs in `WAL` mode with `PRAGMA foreign_keys = ON`.

```sql
CREATE TABLE items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('note', 'url')),
  source_url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE chunks (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  chunk_text TEXT NOT NULL,
  embedding TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  embedding_model TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
);
```

## Project Layout

```text
server/src/
  config.js              # .env loader + typed defaults
  logger.js              # Structured JSON logger
  db.js                  # SQLite schema and queries
  app.js                 # Express wiring, CORS, request IDs, error handler
  index.js               # Startup + graceful shutdown
  lib/
    errors.js            # AppError (HTTP status + code)
    validate.js          # Request + URL/SSRF validation
  controllers/           # HTTP handlers (itemsController, queryController)
  routes/                # Express routes (/ingest, /items, /query)
  services/              # fetcher, chunker, embeddings, vectorStore, llm, rag

client/src/
  api.js                 # Thin fetch wrapper
  hooks/                 # useKnowledgeBase, useQuery
  components/            # Sidebar, IngestPanel, ItemList, QueryPanel, Modals
  App.jsx
  index.css              # Blue-and-white 3-pane layout styles
```

## Decisions & Tradeoffs

### Chunking (~500 tokens)
I went with a paragraph-first, sentence-aware chunker capped at `2000` characters (~500 tokens) with a `200`-character overlap. Fixed character slices tend to split sentences in half and separate claims from their context. At this size, short notes stay intact as one chunk while longer articles break into focused passages that fit cleanly into a top-3 retrieval window.

### Vector store (SQLite)
Keeping both raw text and embeddings in SQLite avoids running a separate vector DB process just to test a single-user app. Items and chunks are inserted atomically in one transaction, and deleting an item cascades to its chunks. I stored vectors as JSON strings instead of BLOBs so they're easy to inspect when debugging.

### Security basics
- Only `http://` and `https://` URLs are accepted; `localhost` and private/loopback IP ranges are blocked (including across up to 4 redirects).
- Request bodies are capped at 256 KB; remote page fetches time out after 10s and cap at 1.5 MB.
- AI requests time out after 30s and surface clear `502`/`503`/`504` errors with a `requestId`.
- Fetched HTML is stripped to plain text only — scripts are never executed or injected into the DOM.
- API keys stay on the server only (`.env` is gitignored).

## Known Limitations

- **Linear scan per query:** `getAllChunks()` reads and parses all chunk embeddings from SQLite on every `/query`. That's fast for hundreds or a few thousand chunks, but slows down past ~10k–15k chunks.
- **No hybrid keyword search:** Pure vector similarity can miss exact IDs, error codes, or function names.
- **Basic HTML extraction:** Works well for articles and docs, but doesn't handle JS-rendered SPAs, auth-walled pages, or PDFs.
- **Sync ingestion:** Fetching and embedding happen inside the request lifecycle.
- **Single-user / no auth:** Kept out intentionally to match the scope.

## What I'd Change for Production

1. Move from SQLite to **Postgres + `pgvector`** (HNSW index) with `user_id` scoping and metadata filtering.
2. Add **hybrid retrieval** (BM25/full-text + vector similarity via reciprocal rank fusion) and optionally a cross-encoder reranker.
3. Make ingestion **async** — return `202 Accepted` and process URL fetch (with Readability/Playwright fallback), chunking, and embedding in a background worker with retries.
4. Add auth, per-user rate limits, and a stricter egress proxy for URL fetching (closing DNS rebinding gaps between lookup and `fetch`).
5. Store vectors in binary format (`Float32Array` / pgvector) and track retrieval latency, token usage, and hit rates against a small eval set.
