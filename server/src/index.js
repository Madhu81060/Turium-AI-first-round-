import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const { app, db, logger, rag } = createApp(config);

const server = app.listen(config.port, () => {
  logger.info('server.started', {
    port: config.port,
    dbPath: config.dbPath,
    ...rag.getStatus(),
  });
});

function shutdown(signal) {
  logger.info('server.stopping', { signal });
  server.close(() => {
    db.close();
    logger.info('server.stopped', { signal });
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
