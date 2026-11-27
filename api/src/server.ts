import type { Server } from 'node:http';
import { createApp } from './app';
import { env } from './core/config';
import { connectDb, disconnectDb, ensureIndexes } from './core/db';
import { logger } from './core/logger';

async function bootstrap(): Promise<void> {
  await connectDb();
  const indexCounts = await ensureIndexes();
  logger.info({ indexCounts }, 'indexes ready');

  const app = createApp();
  const server: Server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 't-world api listening');
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'shutting down');
    server.close(() => {
      void disconnectDb()
        .then(() => process.exit(0))
        .catch((error) => {
          logger.error({ err: error }, 'error closing mongo');
          process.exit(1);
        });
    });
    // Do not hang forever on a stuck socket.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'unhandled rejection, exiting');
  process.exit(1);
});

bootstrap().catch((error) => {
  logger.error({ err: error }, 'failed to start the api');
  process.exit(1);
});
