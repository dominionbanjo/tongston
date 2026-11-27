import { env } from '../core/config';
import { logger } from '../core/logger';

type Job = {
  name: string;
  intervalMs: number;
  run: () => Promise<unknown>;
};

const jobs: Job[] = [];
const timers: NodeJS.Timeout[] = [];

/** Registers a periodic job. Boot calls startJobRunner(); tests never do. */
export function registerJob(name: string, intervalMs: number, run: () => Promise<unknown>): void {
  if (intervalMs <= 0) return;
  jobs.push({ name, intervalMs, run });
}

export function startJobRunner(): void {
  for (const job of jobs) {
    const timer = setInterval(() => {
      job
        .run()
        .catch((error) => logger.error({ err: error, job: job.name }, 'background job failed'))
        .finally(() => undefined);
    }, job.intervalMs);
    timer.unref();
    timers.push(timer);
    logger.info({ job: job.name, intervalMs: job.intervalMs }, 'background job registered');
  }
}

export function stopJobRunner(): void {
  for (const timer of timers) clearInterval(timer);
  timers.length = 0;
}

export function jobIntervals(): number[] {
  return jobs.map((job) => job.intervalMs);
}

export const jobDefaults = {
  awardSweepMs: env.AI_AWARD_SWEEP_MS,
};
