import crypto from 'node:crypto';
import express from 'express';
import { createItemsController } from './controllers/itemsController.js';
import { createQueryController } from './controllers/queryController.js';
import { createDatabase } from './db.js';
import { isAppError } from './lib/errors.js';
import { createLogger } from './logger.js';
import { createItemsRouter } from './routes/items.js';
import { createQueryRouter } from './routes/query.js';
import { createEmbeddingClient } from './services/embeddings.js';
import { createLlmClient } from './services/llm.js';
import { createRagService } from './services/rag.js';

export function createApp(config, deps = {}) {
  const logger = deps.logger || createLogger(config.logLevel);
  const db = deps.db || createDatabase(config.dbPath);
  const embeddings = deps.embeddings || createEmbeddingClient(config, logger);
  const llm = deps.llm || createLlmClient(config, logger);
  const rag = createRagService({ db, config, logger, embeddings, llm });

  const itemsController = createItemsController({ db, rag, config });
  const queryController = createQueryController({ rag, config });

  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (config.corsOrigin === '*' || origin === config.corsOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use((req, res, next) => {
    const requestId = crypto.randomUUID().slice(0, 8);
    const startedAt = Date.now();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    res.on('finish', () => {
      logger.info('http.request', {
        requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
      });
    });

    next();
  });

  app.use(express.json({ limit: '256kb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      ...rag.getStatus(),
    });
  });

  app.use(createItemsRouter(itemsController));
  app.use(createQueryRouter(queryController));

  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.path} does not exist.`,
        requestId: req.requestId,
      },
    });
  });

  app.use((err, req, res, _next) => {
    if (err.type === 'entity.parse.failed') {
      res.status(400).json({
        error: {
          code: 'MALFORMED_JSON',
          message: 'Request body contains invalid JSON.',
          requestId: req.requestId,
        },
      });
      return;
    }

    if (isAppError(err)) {
      logger.warn('http.app_error', {
        requestId: req.requestId,
        code: err.code,
        status: err.status,
        message: err.message,
      });
      res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
          requestId: req.requestId,
        },
      });
      return;
    }

    logger.error('http.unhandled_error', {
      requestId: req.requestId,
      message: err.message,
      stack: err.stack,
    });

    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong on the server. Check the logs with this request ID.',
        requestId: req.requestId,
      },
    });
  });

  return { app, db, logger, rag };
}
