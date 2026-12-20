import net from 'node:net';
import { AppError } from './errors.js';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
]);

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIpv6(ip) {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (normalized.startsWith('fe80:')) return true;
  if (normalized.startsWith('::ffff:')) {
    return isPrivateIpv4(normalized.slice('::ffff:'.length));
  }
  return false;
}

export function isBlockedIp(address) {
  const family = net.isIP(address);
  if (family === 4) return isPrivateIpv4(address);
  if (family === 6) return isPrivateIpv6(address);
  return false;
}

export function validateIngestPayload(body, config) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }

  const type = typeof body.type === 'string' ? body.type.trim().toLowerCase() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
  const title = rawTitle ? rawTitle.slice(0, 160) : null;

  if (type !== 'note' && type !== 'url') {
    throw new AppError(
      400,
      'INVALID_TYPE',
      'Field "type" must be either "note" or "url".'
    );
  }

  if (!content) {
    throw new AppError(
      400,
      'EMPTY_CONTENT',
      type === 'url' ? 'Please provide a URL to ingest.' : 'Note content cannot be empty.'
    );
  }

  if (type === 'note') {
    if (content.length > config.maxNoteChars) {
      throw new AppError(
        400,
        'NOTE_TOO_LONG',
        `Note exceeds the maximum length of ${config.maxNoteChars} characters.`
      );
    }

    return { type: 'note', content, title };
  }

  const parsedUrl = parseSafeHttpUrl(content);
  return { type: 'url', content: parsedUrl.toString(), title };
}

export function parseSafeHttpUrl(raw) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new AppError(400, 'INVALID_URL', 'Please enter a valid URL starting with http:// or https://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError(400, 'UNSUPPORTED_PROTOCOL', 'Only http:// and https:// URLs are supported.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local')) {
    throw new AppError(400, 'BLOCKED_URL', 'Local or internal hostnames cannot be fetched.');
  }

  if (net.isIP(hostname) && isBlockedIp(hostname)) {
    throw new AppError(400, 'BLOCKED_URL', 'Private or loopback IP addresses cannot be fetched.');
  }

  return parsed;
}

export function validateQueryPayload(body, config) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }

  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (!question) {
    throw new AppError(400, 'EMPTY_QUESTION', 'Question cannot be empty.');
  }

  if (question.length > config.maxQuestionChars) {
    throw new AppError(
      400,
      'QUESTION_TOO_LONG',
      `Question exceeds the maximum length of ${config.maxQuestionChars} characters.`
    );
  }

  let topK = config.retrievalTopK;
  if (body.topK !== undefined) {
    const parsed = Number(body.topK);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10) {
      throw new AppError(400, 'INVALID_TOP_K', 'Field "topK" must be an integer between 1 and 10.');
    }
    topK = parsed;
  }

  let history = [];
  if (body.history !== undefined) {
    if (!Array.isArray(body.history)) {
      throw new AppError(400, 'INVALID_HISTORY', 'Field "history" must be an array of messages.');
    }

    history = body.history
      .filter((msg) => msg && (msg.role === 'user' || msg.role === 'assistant') && typeof msg.content === 'string')
      .map((msg) => ({
        role: msg.role,
        content: msg.content.trim().slice(0, config.maxQuestionChars),
      }))
      .filter((msg) => msg.content.length > 0)
      .slice(-6);
  }

  return { question, topK, history };
}
