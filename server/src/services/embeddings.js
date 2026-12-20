import { AppError } from '../lib/errors.js';

function l2Normalize(vec) {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i += 1) {
    sumSq += vec[i] * vec[i];
  }
  if (sumSq === 0) return vec;

  const inv = 1 / Math.sqrt(sumSq);
  return vec.map((v) => v * inv);
}

function assertAiConfigured(config) {
  if (!config.openaiApiKey) {
    throw new AppError(
      503,
      'AI_NOT_CONFIGURED',
      'AI API key is not configured. Copy .env.example to .env, set OPENAI_API_KEY (and optional OPENAI_BASE_URL / EMBEDDING_MODEL / CHAT_MODEL), then restart the server.'
    );
  }
}

export function createEmbeddingClient(config, logger) {
  const configured = Boolean(config.openaiApiKey);

  return {
    configured,
    provider: configured ? detectProvider(config.openaiBaseUrl, config.embeddingModel) : 'unconfigured',
    model: config.embeddingModel,

    async embedTexts(texts) {
      if (!texts.length) return [];
      assertAiConfigured(config);

      const start = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.aiTimeoutMs);

      let response;
      try {
        response = await fetch(`${config.openaiBaseUrl}/embeddings`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.openaiApiKey}`,
          },
          body: JSON.stringify({
            model: config.embeddingModel,
            input: texts,
          }),
        });
      } catch (err) {
        if (err.name === 'AbortError') {
          throw new AppError(504, 'EMBEDDING_TIMEOUT', 'Timed out waiting for the embedding service.');
        }
        logger.error('embeddings.network_error', { error: err.message });
        throw new AppError(503, 'EMBEDDING_UNAVAILABLE', 'Embedding service is currently unreachable.');
      } finally {
        clearTimeout(timer);
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        logger.error('embeddings.http_error', {
          status: response.status,
          model: config.embeddingModel,
          body: errText.slice(0, 300),
        });
        throw new AppError(
          502,
          'EMBEDDING_API_ERROR',
          `Embedding service returned HTTP ${response.status}. Check your API key, model name, and quota.`
        );
      }

      const data = await response.json();
      if (!Array.isArray(data.data) || data.data.length !== texts.length) {
        throw new AppError(
          502,
          'EMBEDDING_INVALID_RESPONSE',
          'Embedding service returned an unexpected response format.'
        );
      }

      logger.info('embeddings.created', {
        count: texts.length,
        model: config.embeddingModel,
        durationMs: Date.now() - start,
      });

      return data.data
        .sort((a, b) => a.index - b.index)
        .map((item) => l2Normalize(item.embedding));
    },
  };
}

export function detectProvider(baseUrl, model) {
  const combined = `${baseUrl} ${model}`.toLowerCase();
  if (combined.includes('generativelanguage.googleapis.com') || combined.includes('gemini')) {
    return 'gemini';
  }
  return 'openai';
}
