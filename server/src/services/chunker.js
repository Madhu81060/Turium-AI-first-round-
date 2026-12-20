/**
 * Splits text on paragraph boundaries first, then falls back to sentences
 * (and finally hard character splits for unbroken blocks like long URLs).
 * Keeps a small character overlap between consecutive chunks so facts that
 * cross a boundary remain retrievable together.
 */
export function chunkText(rawText, options = {}) {
  const maxChars = options.maxChars ?? 2000;
  const overlapChars = Math.min(options.overlapChars ?? 200, Math.floor(maxChars / 2));

  const normalized = String(rawText ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (!normalized) return [];

  if (normalized.length <= maxChars) {
    return [{ index: 0, content: normalized }];
  }

  const units = splitIntoUnits(normalized, maxChars);
  const chunks = [];
  let buffer = '';

  for (const unit of units) {
    const candidate = buffer ? `${buffer} ${unit}` : unit;

    if (candidate.length <= maxChars) {
      buffer = candidate;
      continue;
    }

    if (buffer) {
      chunks.push(buffer.trim());
      const isUnbrokenUnit = !unit.includes(' ') && unit.length >= maxChars * 0.5;
      if (isUnbrokenUnit) {
        buffer = unit;
      } else {
        const carry = takeTailOverlap(buffer, overlapChars);
        buffer = carry ? `${carry} ${unit}`.trim() : unit;

        // If carry + unit still overshoots maxChars, drop the carry so we stay bounded.
        if (buffer.length > maxChars) {
          buffer = unit;
        }
      }
    } else {
      chunks.push(unit.slice(0, maxChars).trim());
      buffer = '';
    }
  }

  if (buffer.trim()) {
    chunks.push(buffer.trim());
  }

  return chunks.map((content, index) => ({ index, content }));
}

function splitIntoUnits(text, maxChars) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n/g, ' ').trim())
    .filter(Boolean);

  const units = [];

  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      units.push(para);
      continue;
    }

    const sentences = para.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [para];
    for (const sentence of sentences) {
      const cleaned = sentence.trim();
      if (!cleaned) continue;

      if (cleaned.length <= maxChars) {
        units.push(cleaned);
      } else {
        units.push(...hardSplitOnWords(cleaned, maxChars));
      }
    }
  }

  return units;
}

function hardSplitOnWords(text, maxChars) {
  const words = text.split(' ');
  const parts = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        parts.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        parts.push(word.slice(i, i + maxChars));
      }
      continue;
    }

    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars) {
      parts.push(current);
      current = word;
    } else {
      current = next;
    }
  }

  if (current) parts.push(current);
  return parts;
}

function takeTailOverlap(text, overlapChars) {
  if (overlapChars <= 0 || text.length <= overlapChars) return '';
  const slice = text.slice(text.length - overlapChars);
  const firstSpace = slice.indexOf(' ');
  if (firstSpace === -1) return slice.trim();
  return slice.slice(firstSpace + 1).trim();
}
