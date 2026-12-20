import crypto from 'node:crypto';
import { chunkText } from './chunker.js';
import { fetchUrlContent } from './fetcher.js';
import { NOT_FOUND_MESSAGE } from './llm.js';
import { searchChunks } from './vectorStore.js';

function deriveNoteTitle(content) {
  const firstLine = content.split(/\r?\n/).find((line) => line.trim().length > 0) || 'Untitled note';
  const compact = firstLine.replace(/\s+/g, ' ').trim();
  return compact.length > 72 ? `${compact.slice(0, 72).trimEnd()}...` : compact;
}

export function createRagService({ db, config, logger, embeddings, llm }) {
  async function persistDocument({ sourceType, title, sourceUrl, content }) {
    const itemId = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    const pieces = chunkText(content, {
      maxChars: config.chunkMaxChars,
      overlapChars: config.chunkOverlapChars,
    });

    const vectors = await embeddings.embedTexts(pieces.map((p) => p.content));

    const chunkRecords = pieces.map((piece, idx) => ({
      id: crypto.randomUUID(),
      chunkIndex: piece.index,
      chunkText: piece.content,
      embedding: vectors[idx],
      embeddingModel: embeddings.model,
    }));

    const item = {
      id: itemId,
      title,
      content,
      sourceType,
      sourceUrl,
      createdAt,
    };

    db.saveItemWithChunks(item, chunkRecords);

    logger.info('ingest.saved', {
      itemId,
      sourceType,
      chunkCount: chunkRecords.length,
      charCount: content.length,
      embeddingModel: embeddings.model,
    });

    return {
      id: item.id,
      title: item.title,
      sourceType: item.sourceType,
      sourceUrl: item.sourceUrl,
      chunkCount: chunkRecords.length,
      createdAt: item.createdAt,
    };
  }

  return {
    getStatus() {
      return {
        aiConfigured: Boolean(embeddings.configured && llm.configured),
        provider: llm.provider,
        embeddingModel: embeddings.model,
        chatModel: llm.model,
        chunkMaxChars: config.chunkMaxChars,
        chunkOverlapChars: config.chunkOverlapChars,
        retrievalTopK: config.retrievalTopK,
        itemCount: db.countItems(),
        chunkCount: db.countChunks(),
      };
    },

    async ingestNote({ content, title }) {
      return persistDocument({
        sourceType: 'note',
        title: title || deriveNoteTitle(content),
        sourceUrl: null,
        content,
      });
    },

    async ingestUrl({ content, title }) {
      const fetched = await fetchUrlContent(content, config, logger);
      return persistDocument({
        sourceType: 'url',
        title: title || fetched.title,
        sourceUrl: fetched.url,
        content: fetched.content,
      });
    },

    async answerQuestion({ question, topK, history = [] }) {
      const totalItems = db.countItems();
      if (totalItems === 0) {
        return {
          answer: 'Your knowledge inbox is empty. Save a note or website URL first, then ask a question.',
          sources: [],
          meta: {
            provider: llm.provider,
            embeddingModel: embeddings.model,
            chatModel: llm.model,
            retrievedCount: 0,
            totalChunksSearched: 0,
          },
        };
      }

      // Include the last user question when embedding a follow-up so pronouns
      // like "it" or "that point" still match the right saved chunks.
      const lastUserTurn = [...history].reverse().find((m) => m.role === 'user');
      const retrievalQuery = lastUserTurn ? `${lastUserTurn.content}\n${question}` : question;

      const [queryVector] = await embeddings.embedTexts([retrievalQuery]);
      const allChunks = db.getAllChunks();
      const matches = searchChunks({
        chunks: allChunks,
        queryVector,
        queryModel: embeddings.model,
        topK,
        minScore: config.retrievalMinScore,
      });

      if (matches.length === 0) {
        logger.info('query.no_matches', {
          questionLength: question.length,
          totalChunks: allChunks.length,
          minScore: config.retrievalMinScore,
        });

        return {
          answer: NOT_FOUND_MESSAGE,
          sources: [],
          meta: {
            provider: llm.provider,
            embeddingModel: embeddings.model,
            chatModel: llm.model,
            retrievedCount: 0,
            totalChunksSearched: allChunks.length,
          },
        };
      }

      const answer = await llm.generateAnswer(question, matches, history);
      const isNotFound =
        answer.trim().toLowerCase() === NOT_FOUND_MESSAGE.toLowerCase();

      logger.info('query.answered', {
        questionLength: question.length,
        retrievedCount: matches.length,
        topScore: matches[0].score,
        isNotFound,
        provider: llm.provider,
      });

      return {
        answer,
        sources: isNotFound
          ? []
          : matches.map((m, idx) => ({
              citation: idx + 1,
              sourceId: m.itemId,
              itemId: m.itemId,
              chunkId: m.id,
              chunkIndex: m.chunkIndex,
              title: m.title,
              sourceType: m.sourceType,
              sourceUrl: m.sourceUrl,
              score: m.score,
              snippet: m.chunkText,
              createdAt: m.itemCreatedAt,
            })),
        meta: {
          provider: llm.provider,
          embeddingModel: embeddings.model,
          chatModel: llm.model,
          retrievedCount: isNotFound ? 0 : matches.length,
          totalChunksSearched: allChunks.length,
        },
      };
    },
  };
}
