import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA_SQL = `
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('note', 'url')),
    source_url TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chunks (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    chunk_text TEXT NOT NULL,
    embedding TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    embedding_model TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_chunks_item_id ON chunks(item_id);
  CREATE INDEX IF NOT EXISTS idx_items_created_at ON items(created_at DESC);
`;

export function createDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);

  const insertItemStmt = db.prepare(`
    INSERT INTO items (id, title, content, source_type, source_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertChunkStmt = db.prepare(`
    INSERT INTO chunks (id, item_id, chunk_text, embedding, chunk_index, embedding_model, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const listItemsStmt = db.prepare(`
    SELECT
      i.id,
      i.title,
      i.content,
      i.source_type,
      i.source_url,
      i.created_at,
      COUNT(c.id) AS chunk_count
    FROM items i
    LEFT JOIN chunks c ON c.item_id = i.id
    GROUP BY i.id
    ORDER BY i.created_at DESC
  `);

  const getItemByIdStmt = db.prepare(`
    SELECT id, title, content, source_type, source_url, created_at
    FROM items
    WHERE id = ?
  `);

  const deleteItemStmt = db.prepare(`DELETE FROM items WHERE id = ?`);

  const getAllChunksStmt = db.prepare(`
    SELECT
      c.id,
      c.item_id,
      c.chunk_text,
      c.embedding,
      c.chunk_index,
      c.embedding_model,
      i.title,
      i.source_type,
      i.source_url,
      i.created_at AS item_created_at
    FROM chunks c
    INNER JOIN items i ON i.id = c.item_id
  `);

  const countItemsStmt = db.prepare(`SELECT COUNT(*) AS count FROM items`);
  const countChunksStmt = db.prepare(`SELECT COUNT(*) AS count FROM chunks`);
  const countChunksByItemStmt = db.prepare(`SELECT COUNT(*) AS count FROM chunks WHERE item_id = ?`);

  return {
    saveItemWithChunks(item, chunks) {
      db.exec('BEGIN');
      try {
        insertItemStmt.run(
          item.id,
          item.title,
          item.content,
          item.sourceType,
          item.sourceUrl,
          item.createdAt
        );

        for (const chunk of chunks) {
          insertChunkStmt.run(
            chunk.id,
            item.id,
            chunk.chunkText,
            JSON.stringify(chunk.embedding),
            chunk.chunkIndex,
            chunk.embeddingModel,
            item.createdAt
          );
        }

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },

    listItems() {
      return listItemsStmt.all().map((row) => ({
        id: row.id,
        title: row.title,
        content: row.content,
        rawContent: row.content,
        preview: makePreview(row.content, 220),
        sourceType: row.source_type,
        sourceUrl: row.source_url,
        chunkCount: Number(row.chunk_count),
        createdAt: row.created_at,
      }));
    },

    getItemById(id) {
      const row = getItemByIdStmt.get(id);
      if (!row) return null;
      return {
        id: row.id,
        title: row.title,
        content: row.content,
        rawContent: row.content,
        sourceType: row.source_type,
        sourceUrl: row.source_url,
        createdAt: row.created_at,
      };
    },

    deleteItem(id) {
      const result = deleteItemStmt.run(id);
      return result.changes > 0;
    },

    getAllChunks() {
      return getAllChunksStmt.all().map((row) => ({
        id: row.id,
        itemId: row.item_id,
        chunkText: row.chunk_text,
        embedding: JSON.parse(row.embedding),
        chunkIndex: row.chunk_index,
        embeddingModel: row.embedding_model,
        title: row.title,
        sourceType: row.source_type,
        sourceUrl: row.source_url,
        itemCreatedAt: row.item_created_at,
      }));
    },

    countItems() {
      return Number(countItemsStmt.get().count);
    },

    countChunks() {
      return Number(countChunksStmt.get().count);
    },

    countChunksForItem(itemId) {
      return Number(countChunksByItemStmt.get(itemId).count);
    },

    close() {
      db.close();
    },
  };
}

function makePreview(text, maxLen) {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxLen) return compact;
  return `${compact.slice(0, maxLen).trimEnd()}...`;
}
