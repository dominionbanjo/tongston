import { env } from '../core/config';
import { logger } from '../core/logger';
import { ContractConversionModel } from '../modules/tokens/model';

const timers = new Map<string, NodeJS.Timeout>();

/**
 * Moves a conversion from PENDING to CONFIRMED once. The update is conditional
 * on the status, so running the job twice (or racing another worker) cannot
 * confirm a withdrawn or failed conversion.
 */
export async function settleConversion(conversionId: string): Promise<boolean> {
  const result = await ContractConversionModel.updateOne(
    { _id: conversionId, status: 'PENDING' },
    { $set: { status: 'CONFIRMED' } },
  );
  return result.modifiedCount > 0;
}

/**
 * The assessment shows the pending to confirmed transition on purpose, so the
 * "job" is an in-process timer. It is idempotent and disappears with the
 * process, which is acceptable for a demo and stated in the README.
 */
export function scheduleConversionSettlement(
  conversionId: string,
  delayMs: number = env.CONVERSION_SETTLE_MS,
): void {
  if (timers.has(conversionId)) return;
  const timer = setTimeout(() => {
    timers.delete(conversionId);
    settleConversion(conversionId)
      .then((settled) => {
        if (settled) logger.info({ conversionId }, 'conversion settled');
      })
      .catch((error) => logger.error({ err: error, conversionId }, 'conversion settlement failed'));
  }, delayMs);
  // Never keep the process alive just to settle a demo conversion.
  timer.unref();
  timers.set(conversionId, timer);
}

export function cancelScheduledSettlements(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
}
