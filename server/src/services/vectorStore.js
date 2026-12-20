export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length || a.length === 0) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function searchChunks({ chunks, queryVector, queryModel, topK, minScore }) {
  const scored = [];

  for (const chunk of chunks) {
    // Only compare vectors produced by the same embedding model & dimensionality.
    if (chunk.embeddingModel !== queryModel || chunk.embedding.length !== queryVector.length) {
      continue;
    }

    const score = cosineSimilarity(queryVector, chunk.embedding);
    if (score >= minScore) {
      scored.push({
        id: chunk.id,
        itemId: chunk.itemId,
        chunkIndex: chunk.chunkIndex,
        chunkText: chunk.chunkText,
        sourceType: chunk.sourceType,
        title: chunk.title,
        sourceUrl: chunk.sourceUrl,
        itemCreatedAt: chunk.itemCreatedAt,
        score: Number(score.toFixed(4)),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}
