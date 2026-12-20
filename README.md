# AI Knowledge Inbox

A small full-stack app for saving plain-text notes and web article URLs, then asking questions over them with inline citations and source snippets.

Built as a single-user local workspace — no auth, Docker, or separate vector DB needed.

## Stack

- **Frontend:** React 19 (hooks) + Vite + plain CSS
- **Backend:** Node.js (v22.5+), Express 5, built-in `node:sqlite`
- **AI / Embeddings:** OpenAI API (default) or any OpenAI-compatible endpoint (tested with Google Gemini)
- **Search:** Cosine similarity over SQLite-stored vectors (top 3 chunks)

No mock AI responses are used — if `OPENAI_API_KEY` is missing, `/ingest` and `/query` return `503 AI_NOT_CONFIGURED`.

## Local Setup

1. **Copy env file and add your API key:**

   ```bash
   cp .env.example .env
   ```

   - **OpenAI:** set `OPENAI_API_KEY` (defaults to `text-embedding-3-small` and `gpt-4o-mini`).
   - **Gemini (OpenAI-compatible):**
     ```env
     OPENAI_API_KEY=your-gemini-key
     OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
     EMBEDDING_MODEL=gemini-embedding-001
     CHAT_MODEL=gemini-3.1-flash-lite
     ```

2. **Start backend** (`http://localhost:3001`):

   ```bash
   cd server
   npm install
   npm run dev
   ```

3. **Start frontend** (`http://localhost:5173`):

   ```bash
   cd client
   npm install
   npm run dev
   ```

4. **Run tests:**

   ```bash
   cd server
   npm test
   ```

## API Endpoints

- `POST /ingest` — saves a plain-text note or fetches & extracts a URL server-side, chunks it, embeds it, and stores it in SQLite.
- `GET /items` — lists all saved items with metadata, preview, content, and chunk count.
- `DELETE /items/:id` — deletes an item and cascade-deletes its chunks.
- `POST /query` — accepts `{ question, history? }`, embeds the query, retrieves the top 3 chunks, prompts the LLM strictly with those snippets, and returns the answer with source citations.
- `GET /health` — reports active provider, models, chunking settings, and item/chunk counts.

If no relevant content is found, the API returns `"I couldn't find this information in your saved knowledge."` with an empty `sources` list.

## How It Works

```text
Ingest: validate -> fetch & strip HTML (URLs) -> chunk (~500 tokens, 200-char overlap) -> embed -> SQLite transaction
Query:  validate -> embed (+ last user turn for follow-ups) -> cosine similarity (top 3) -> grounded LLM answer + citations
```

Schema: `items (id, title, content, source_type, source_url, created_at)` and `chunks (id, item_id, chunk_text, embedding, chunk_index, embedding_model, created_at)` with `ON DELETE CASCADE`.

## Key Decisions & Tradeoffs

- **Chunking (~500 tokens / 2000 chars, 200-char overlap):** Splits on paragraphs first, then sentences, instead of fixed slices so facts don't get cut mid-sentence. Keeps short notes in one chunk while giving articles focused passages for a top-3 retrieval window.
- **SQLite for vectors:** Avoids running a separate vector database for a single-user app. Writes are transactional and deletes cascade cleanly. Vectors are stored as JSON so they're easy to inspect while debugging.
- **Embedding model guard:** Each chunk stores `embedding_model` and queries skip vectors from a different model so scores stay comparable.
- **URL & API safety:** Allows only `http://`/`https://`, blocks `localhost` and private IPs (including redirects), strips scripts/nav/styles, caps body (256 KB) and fetch size (1.5 MB) with timeouts (10s fetch, 30s AI). Errors return JSON with a `requestId` matching structured server logs.

## What Breaks at Scale & Production Changes

- **Linear vector scan:** Every query loads and parses all chunks from SQLite — fine up to a few thousand chunks, slow past ~10k–15k. **Fix:** move to Postgres + `pgvector` (HNSW index) with `user_id` scoping.
- **No keyword/hybrid search:** Exact IDs or error codes can be missed by pure vector search. **Fix:** combine BM25/FTS with vector similarity + reranking.
- **Sync ingestion & basic HTML parsing:** Slow pages block `/ingest`, and JS-rendered SPAs or PDFs aren't handled. **Fix:** return `202 Accepted` and process fetch (Readability/Playwright), chunking, and embedding in a background queue with retries.
- **Single-user / no auth:** Out of scope here. **Fix:** add auth, rate limits, and a stricter egress proxy for URL fetching (to guard against DNS rebinding).
