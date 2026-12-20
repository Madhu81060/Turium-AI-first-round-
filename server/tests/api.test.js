import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { AppError } from '../src/lib/errors.js';

async function startTestServer(configOverrides = {}, deps = {}) {
  const config = loadConfig({
    dbPath: ':memory:',
    openaiApiKey: '',
    logLevel: 'error',
    retrievalTopK: 3,
    retrievalMinScore: 0.3,
    ...configOverrides,
  });

  const created = createApp(config, deps);
  let baseUrl;
  const server = await new Promise((resolve) => {
    const s = created.app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${s.address().port}`;
      resolve(s);
    });
  });

  async function jsonRequest(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const body = await res.json();
    return { status: res.status, body };
  }

  async function stop() {
    await new Promise((resolve) => server.close(resolve));
    created.db.close();
  }

  return { baseUrl, db: created.db, jsonRequest, stop };
}

function makeStubEmbeddings(model = 'test-embed-v1') {
  const vocab = ['sqlite', 'pgvector', 'chunk', 'cache', 'redis', 'auth', 'unrelated'];
  return {
    configured: true,
    provider: 'openai',
    model,
    async embedTexts(texts) {
      return texts.map((text) => {
        const lower = text.toLowerCase();
        const vec = vocab.map((word) => (lower.includes(word) ? 1 : 0));
        const mag = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
        return mag === 0 ? vec : vec.map((v) => v / mag);
      });
    },
  };
}

function makeStubLlm(model = 'test-llm-v1') {
  return {
    configured: true,
    provider: 'openai',
    model,
    async generateAnswer(question, matches) {
      return `Answer for "${question}" based on ${matches.length} source(s) [1].`;
    },
  };
}

describe('AI Knowledge Inbox API', () => {
  it('returns 503 AI_NOT_CONFIGURED when OPENAI_API_KEY is missing', async () => {
    const ctx = await startTestServer({ openaiApiKey: '' });
    try {
      const health = await ctx.jsonRequest('/health');
      assert.equal(health.status, 200);
      assert.equal(health.body.aiConfigured, false);

      const ingest = await ctx.jsonRequest('/ingest', {
        method: 'POST',
        body: JSON.stringify({ type: 'note', content: 'A note without API key configured.' }),
      });
      assert.equal(ingest.status, 503);
      assert.equal(ingest.body.error.code, 'AI_NOT_CONFIGURED');
      assert.ok(ingest.body.error.requestId);
    } finally {
      await ctx.stop();
    }
  });

  it('validates empty inputs, bad types, malformed JSON, and private URLs', async () => {
    const ctx = await startTestServer({}, { embeddings: makeStubEmbeddings(), llm: makeStubLlm() });
    try {
      const badType = await ctx.jsonRequest('/ingest', {
        method: 'POST',
        body: JSON.stringify({ type: 'pdf', content: 'hello' }),
      });
      assert.equal(badType.status, 400);
      assert.equal(badType.body.error.code, 'INVALID_TYPE');

      const emptyNote = await ctx.jsonRequest('/ingest', {
        method: 'POST',
        body: JSON.stringify({ type: 'note', content: '   ' }),
      });
      assert.equal(emptyNote.status, 400);
      assert.equal(emptyNote.body.error.code, 'EMPTY_CONTENT');

      const emptyQuestion = await ctx.jsonRequest('/query', {
        method: 'POST',
        body: JSON.stringify({ question: '  ' }),
      });
      assert.equal(emptyQuestion.status, 400);
      assert.equal(emptyQuestion.body.error.code, 'EMPTY_QUESTION');

      const localUrl = await ctx.jsonRequest('/ingest', {
        method: 'POST',
        body: JSON.stringify({ type: 'url', content: 'http://127.0.0.1:8080/admin' }),
      });
      assert.equal(localUrl.status, 400);
      assert.equal(localUrl.body.error.code, 'BLOCKED_URL');

      const ftpUrl = await ctx.jsonRequest('/ingest', {
        method: 'POST',
        body: JSON.stringify({ type: 'url', content: 'ftp://example.com/file' }),
      });
      assert.equal(ftpUrl.status, 400);
      assert.equal(ftpUrl.body.error.code, 'UNSUPPORTED_PROTOCOL');

      const badJson = await fetch(`${ctx.baseUrl}/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid json',
      });
      assert.equal(badJson.status, 400);
    } finally {
      await ctx.stop();
    }
  });

  it('ingests notes, retrieves top 3 chunks with citations, handles misses, and cascades deletes', async () => {
    const ctx = await startTestServer({}, { embeddings: makeStubEmbeddings(), llm: makeStubLlm() });
    try {
      const emptyQuery = await ctx.jsonRequest('/query', {
        method: 'POST',
        body: JSON.stringify({ question: 'Anything saved?' }),
      });
      assert.equal(emptyQuery.status, 200);
      assert.deepEqual(emptyQuery.body.sources, []);
      assert.match(emptyQuery.body.answer, /empty/i);

      const notes = [
        { title: 'SQLite & pgvector', content: 'We use sqlite now and pgvector later with chunk overlap.' },
        { title: 'SQLite Storage', content: 'Local sqlite persists items and chunks across restarts.' },
        { title: 'Cache Plan', content: 'Use cache in redis alongside sqlite for hot reads.' },
        { title: 'SQLite Backups', content: 'Schedule daily backups for sqlite database files.' },
      ];

      const savedIds = [];
      for (const note of notes) {
        const res = await ctx.jsonRequest('/ingest', {
          method: 'POST',
          body: JSON.stringify({ type: 'note', ...note }),
        });
        assert.equal(res.status, 201);
        savedIds.push(res.body.item.id);
      }

      const list = await ctx.jsonRequest('/items');
      assert.equal(list.status, 200);
      assert.equal(list.body.total, 4);

      const qRes = await ctx.jsonRequest('/query', {
        method: 'POST',
        body: JSON.stringify({ question: 'sqlite pgvector' }),
      });
      assert.equal(qRes.status, 200);
      assert.equal(qRes.body.sources.length, 3, 'should return top 3 relevant chunks');
      assert.equal(qRes.body.sources[0].title, 'SQLite & pgvector');
      assert.ok(qRes.body.sources[0].sourceId);
      assert.ok(qRes.body.sources[0].chunkId);
      assert.ok(qRes.body.sources[0].snippet);
      assert.equal(qRes.body.sources[0].citation, 1);

      const missRes = await ctx.jsonRequest('/query', {
        method: 'POST',
        body: JSON.stringify({ question: 'completely unrelated topic' }),
      });
      assert.equal(missRes.status, 200);
      assert.deepEqual(missRes.body.sources, []);
      assert.equal(missRes.body.answer, "I couldn't find this information in your saved knowledge.");

      // Verify follow-up history enriches retrieval for short contextual queries
      const followUp = await ctx.jsonRequest('/query', {
        method: 'POST',
        body: JSON.stringify({
          question: 'explain more',
          history: [
            { role: 'user', content: 'sqlite pgvector' },
            { role: 'assistant', content: 'We use sqlite now and pgvector later [1].' },
          ],
        }),
      });
      assert.equal(followUp.status, 200);
      assert.equal(followUp.body.sources[0].title, 'SQLite & pgvector');

      assert.equal(ctx.db.countChunksForItem(savedIds[0]), 1);
      const del = await ctx.jsonRequest(`/items/${savedIds[0]}`, { method: 'DELETE' });
      assert.equal(del.status, 200);
      assert.equal(del.body.deleted, true);
      assert.equal(ctx.db.countChunksForItem(savedIds[0]), 0, 'chunks should cascade-delete');

      const missingDel = await ctx.jsonRequest(`/items/${savedIds[0]}`, { method: 'DELETE' });
      assert.equal(missingDel.status, 404);
    } finally {
      await ctx.stop();
    }
  });

  it('surfaces upstream AI service failures cleanly with requestId', async () => {
    const failingLlm = {
      configured: true,
      provider: 'openai',
      model: 'test-llm-v1',
      async generateAnswer() {
        throw new AppError(502, 'LLM_API_ERROR', 'AI service returned HTTP 503.');
      },
    };
    const ctx = await startTestServer({}, { embeddings: makeStubEmbeddings(), llm: failingLlm });
    try {
      await ctx.jsonRequest('/ingest', {
        method: 'POST',
        body: JSON.stringify({ type: 'note', title: 'Cache Note', content: 'Use cache with redis.' }),
      });

      const failed = await ctx.jsonRequest('/query', {
        method: 'POST',
        body: JSON.stringify({ question: 'cache redis' }),
      });
      assert.equal(failed.status, 502);
      assert.equal(failed.body.error.code, 'LLM_API_ERROR');
      assert.ok(failed.body.error.requestId);
    } finally {
      await ctx.stop();
    }
  });
});
