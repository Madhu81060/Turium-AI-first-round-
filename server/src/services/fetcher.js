import dns from 'node:dns/promises';
import { AppError } from '../lib/errors.js';
import { isBlockedIp, parseSafeHttpUrl } from '../lib/validate.js';

const MAX_REDIRECTS = 4;

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  hellip: '...',
  lsquo: "'",
  rsquo: "'",
  ldquo: '"',
  rdquo: '"',
};

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

function extractTitle(html, fallbackUrl) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (match && match[1]) {
    const cleaned = decodeEntities(match[1].replace(/\s+/g, ' ').trim());
    if (cleaned) return cleaned.slice(0, 160);
  }

  try {
    return new URL(fallbackUrl).hostname;
  } catch {
    return fallbackUrl.slice(0, 160);
  }
}

export function extractTextFromHtml(html) {
  // Prefer <article> or <main> when present to cut down on nav/footer noise.
  const mainMatch =
    html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
    html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);

  let source = mainMatch ? mainMatch[1] : html;

  source = source
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  source = source.replace(
    /<\/?(p|div|section|article|main|li|h[1-6]|br|tr|blockquote|pre)[^>]*>/gi,
    '\n'
  );

  const stripped = decodeEntities(source.replace(/<[^>]+>/g, ' '));

  return stripped
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n\n');
}

async function assertPublicHost(parsedUrl) {
  const hostname = parsedUrl.hostname;
  let records;

  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new AppError(502, 'DNS_LOOKUP_FAILED', `Could not resolve hostname "${hostname}".`);
  }

  if (!records.length || records.some((r) => isBlockedIp(r.address))) {
    throw new AppError(400, 'BLOCKED_URL', 'URL resolves to a private or unreachable network address.');
  }
}

async function readBodyWithLimit(response, maxBytes) {
  if (!response.body) return '';

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw new AppError(413, 'PAGE_TOO_LARGE', 'Remote page is too large to ingest safely.');
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

export async function fetchUrlContent(rawUrl, config, logger) {
  let currentUrl = parseSafeHttpUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublicHost(currentUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.fetchTimeoutMs);

    let response;
    try {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'AI-Knowledge-Inbox/1.0 (+node-fetch)',
          Accept: 'text/html, text/plain, text/markdown;q=0.9, */*;q=0.1',
        },
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new AppError(504, 'FETCH_TIMEOUT', 'Timed out while fetching the URL.');
      }
      logger.warn('url.fetch_failed', { url: currentUrl.toString(), error: err.message });
      throw new AppError(502, 'FETCH_FAILED', 'Failed to fetch the requested URL.');
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        throw new AppError(502, 'TOO_MANY_REDIRECTS', 'URL redirected too many times.');
      }
      currentUrl = parseSafeHttpUrl(new URL(location, currentUrl).toString());
      continue;
    }

    if (!response.ok) {
      throw new AppError(
        502,
        'UPSTREAM_HTTP_ERROR',
        `Remote server returned HTTP ${response.status} for that URL.`
      );
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const isHtml = contentType.includes('text/html') || contentType.includes('application/xhtml');
    const isPlain = contentType.includes('text/plain') || contentType.includes('text/markdown');

    if (!isHtml && !isPlain) {
      throw new AppError(
        415,
        'UNSUPPORTED_CONTENT_TYPE',
        `Unsupported content type "${contentType || 'unknown'}". Only HTML and plain text pages are supported.`
      );
    }

    const bodyText = await readBodyWithLimit(response, config.fetchMaxBytes);
    const finalUrl = currentUrl.toString();

    if (isHtml) {
      const title = extractTitle(bodyText, finalUrl);
      const text = extractTextFromHtml(bodyText);
      if (text.length < 20) {
        throw new AppError(
          422,
          'EMPTY_EXTRACTED_CONTENT',
          'Could not extract readable text from that page (it may require JavaScript rendering).'
        );
      }
      return { url: finalUrl, title, content: text };
    }

    const text = bodyText.replace(/\r\n/g, '\n').trim();
    if (!text) {
      throw new AppError(422, 'EMPTY_EXTRACTED_CONTENT', 'The fetched page returned empty text.');
    }

    return { url: finalUrl, title: currentUrl.hostname, content: text };
  }

  throw new AppError(502, 'FETCH_FAILED', 'Could not fetch URL content.');
}
