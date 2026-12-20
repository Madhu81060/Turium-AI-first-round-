import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { chunkText } from '../src/services/chunker.js';
import { extractTextFromHtml } from '../src/services/fetcher.js';

describe('chunkText', () => {
  it('returns empty array for blank input', () => {
    assert.deepEqual(chunkText('   \n\n  '), []);
  });

  it('keeps short text in a single chunk', () => {
    const chunks = chunkText('Short note about SQLite indexing.', { maxChars: 200 });
    assert.equal(chunks.length, 1);
    assert.equal(chunks[0].index, 0);
    assert.equal(chunks[0].content, 'Short note about SQLite indexing.');
  });

  it('splits multi-paragraph text within maxChars and adds overlap', () => {
    const text = [
      'Paragraph one explains why we chose sentence-aware chunking with a modest overlap window for notes.',
      'Paragraph two covers how cosine similarity ranks stored vectors and returns the top matching snippets.',
      'Paragraph three notes that SQLite keeps deployment down to a single local file during development.',
    ].join('\n\n');

    const chunks = chunkText(text, { maxChars: 160, overlapChars: 35 });
    assert.ok(chunks.length >= 3);
    chunks.forEach((chunk, idx) => {
      assert.equal(chunk.index, idx);
      assert.ok(chunk.content.length <= 160, `chunk ${idx} exceeded maxChars: ${chunk.content.length}`);
    });
    assert.ok(chunks[1].content.includes('notes') || chunks[1].content.includes('window'));
  });

  it('splits unbroken long strings safely', () => {
    const unbroken = 'a'.repeat(250);
    const chunks = chunkText(unbroken, { maxChars: 100, overlapChars: 20 });
    assert.equal(chunks.length, 3);
    assert.equal(chunks[0].content.length, 100);
    assert.equal(chunks[1].content.length, 100);
    assert.equal(chunks[2].content.length, 50);
  });
});

describe('extractTextFromHtml', () => {
  it('strips scripts, styles, nav and prefers main/article content', () => {
    const html = `
      <html>
        <head><style>body { color: red; }</style></head>
        <body>
          <nav><a href="/">Home</a></nav>
          <article>
            <h1>Caching Notes</h1>
            <p>Read-through caching cuts latency &amp; DB load.</p>
            <script>console.log("ignore me")</script>
          </article>
          <footer>Copyright 2026</footer>
        </body>
      </html>
    `;

    const text = extractTextFromHtml(html);
    assert.ok(text.includes('Caching Notes'));
    assert.ok(text.includes('Read-through caching cuts latency & DB load.'));
    assert.ok(!text.includes('ignore me'));
    assert.ok(!text.includes('Copyright'));
  });
});
