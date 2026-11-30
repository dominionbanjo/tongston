import type { Server } from 'node:http';
import { createApp } from './app';
import { env } from './core/config';
import { connectDb, disconnectDb, ensureIndexes } from './core/db';
import { logger } from './core/logger';
import { registerJob, startJobRunner, stopJobRunner } from './jobs/runner';
import { sweepUnawardedRuns } from './modules/ai/service';
import { getStorageStack } from './modules/media/providers';
import { purgeExpiredMedia } from './modules/media/service';

async function bootstrap(): Promise<void> {
  await connectDb();
  const indexCounts = await ensureIndexes();
  logger.info({ indexCounts }, 'indexes ready');

  // Resolve storage at boot so a storage misconfiguration shows up in the deploy
  // log instead of surfacing as a 500 on the first upload.
  try {
    getStorageStack();
  } catch (error) {
    logger.error({ err: error }, 'storage is misconfigured; media routes will fail');
  }

  registerJob('ai-award-sweeper', env.AI_AWARD_SWEEP_MS, sweepUnawardedRuns);
  registerJob('media-retention', 60 * 60 * 1000, () => purgeExpiredMedia());
  startJobRunner();

  const app = createApp();
  const server: Server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 't-world api listening');
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'shutting down');
    stopJobRunner();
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
