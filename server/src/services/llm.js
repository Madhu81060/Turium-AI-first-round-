import { AppError } from '../lib/errors.js';
import { detectProvider } from './embeddings.js';

function buildPrompt(question, matches) {
  const contextBlocks = matches.map((m, idx) => {
    const label = m.sourceUrl ? `${m.title} (${m.sourceUrl})` : m.title;
    return `[${idx + 1}] Source ID: ${m.itemId} | Title: ${label}\n${m.chunkText}`;
  });

  return [
    {
      role: 'system',
      content:
        'You answer questions using ONLY the numbered context snippets provided below. ' +
        'Cite supporting snippets inline with [1], [2], or [3]. ' +
        'If the provided snippets do not contain enough information to answer the question, respond exactly: ' +
        '"I could not find this information in your saved content." ' +
        'Never invent facts or use outside knowledge.',
    },
    {
      role: 'user',
      content: `Context:\n${contextBlocks.join('\n\n')}\n\nQuestion: ${question}`,
    },
  ];
}

export function createLlmClient(config, logger) {
  const configured = Boolean(config.openaiApiKey);

  return {
    configured,
    provider: configured ? detectProvider(config.openaiBaseUrl, config.chatModel) : 'unconfigured',
    model: config.chatModel,

    async generateAnswer(question, matches) {
      if (!config.openaiApiKey) {
        throw new AppError(
          503,
          'AI_NOT_CONFIGURED',
          'AI API key is not configured. Copy .env.example to .env, set OPENAI_API_KEY, and restart the server.'
        );
      }

      const start = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.aiTimeoutMs);

      let response;
      try {
        response = await fetch(`${config.openaiBaseUrl}/chat/completions`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.openaiApiKey}`,
          },
          body: JSON.stringify({
            model: config.chatModel,
            temperature: 0.1,
            messages: buildPrompt(question, matches),
          }),
        });
      } catch (err) {
        if (err.name === 'AbortError') {
          throw new AppError(504, 'LLM_TIMEOUT', 'Timed out waiting for the AI model response.');
        }
        logger.error('llm.network_error', { error: err.message });
        throw new AppError(503, 'LLM_UNAVAILABLE', 'AI service is currently unreachable.');
      } finally {
        clearTimeout(timer);
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        logger.error('llm.http_error', {
          status: response.status,
          model: config.chatModel,
          body: errText.slice(0, 300),
        });
        throw new AppError(
          502,
          'LLM_API_ERROR',
          `AI service returned HTTP ${response.status}. Check your API key, model name, and quota.`
        );
      }

      const data = await response.json();
      const answer = data?.choices?.[0]?.message?.content?.trim();

      if (!answer) {
        throw new AppError(502, 'LLM_EMPTY_RESPONSE', 'AI service returned an empty answer.');
      }

      logger.info('llm.completed', {
        model: config.chatModel,
        matchCount: matches.length,
        durationMs: Date.now() - start,
      });

      return answer;
    },
  };
}
