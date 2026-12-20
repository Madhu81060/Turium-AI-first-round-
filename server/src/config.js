import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(projectRoot, '.env'));

function readInt(name, fallback) {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readFloat(name, fallback) {
  const parsed = Number.parseFloat(process.env[name] ?? '');
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(overrides = {}) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const dbPathRaw = process.env.DB_PATH || './data/inbox.sqlite';
  const resolvedDbPath =
    dbPathRaw === ':memory:' ? ':memory:' : path.resolve(path.join(__dirname, '..'), dbPathRaw);

  return {
    port: readInt('PORT', 3001),
    logLevel: (process.env.LOG_LEVEL || 'info').toLowerCase(),
    dbPath: resolvedDbPath,
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    openaiApiKey: apiKey,
    openaiBaseUrl: baseUrl,
    embeddingModel: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
    chatModel: process.env.CHAT_MODEL || 'gpt-4o-mini',
    chunkMaxChars: readInt('CHUNK_MAX_CHARS', 2000),
    chunkOverlapChars: readInt('CHUNK_OVERLAP_CHARS', 200),
    retrievalTopK: readInt('RETRIEVAL_TOP_K', 3),
    retrievalMinScore: readFloat('RETRIEVAL_MIN_SCORE', 0.35),
    fetchTimeoutMs: 10_000,
    aiTimeoutMs: 30_000,
    fetchMaxBytes: 1_500_000,
    maxNoteChars: 50_000,
    maxQuestionChars: 1_000,
    ...overrides,
  };
}
