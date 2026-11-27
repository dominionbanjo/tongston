import pino from 'pino';
import { env, isProduction, isTest } from './config';

const redactPaths = [
  'req.headers.authorization',
  'req.headers.cookie',
  'password',
  'passwordHash',
  'refreshToken',
  'tokens.refreshToken',
  'tokens.accessToken',
];

/**
 * One JSON logger for the whole app. In development pino-pretty prints the same
 * events readably; in tests the level is silent so the suite output stays useful.
 */
export const logger = pino({
  level: isTest ? 'silent' : env.LOG_LEVEL,
  redact: { paths: redactPaths, censor: '[redacted]' },
  base: { service: 't-world-api', env: env.NODE_ENV },
  timestamp: pino.stdTimeFunctions.isoTime,
  transport:
    !isProduction && !isTest
      ? {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss.l', ignore: 'pid,hostname,service,env' },
        }
      : undefined,
});
