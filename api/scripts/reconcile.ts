/**
 * Recomputes every cached token balance from the append-only ledger.
 *
 * Exits 0 when the ledger and the balances agree, 1 when they do not, so CI can
 * assert "zero drift" on a seeded database. It reports drift and never repairs
 * it: a silent repair would hide the bug that caused it.
 *
 * Run with: npm run reconcile
 */
import { connectDb, disconnectDb } from '../src/core/db';
import { formatMinorUnits } from '../src/core/money';
import { reconcile } from '../src/modules/tokens/service';

async function main(): Promise<void> {
  await connectDb();
  const report = await reconcile();

  console.log('');
  console.log(`Reconcile ${report.ok ? 'OK' : 'FAILED'} at ${report.checkedAt}`);
  console.log(`Users checked: ${report.usersChecked}`);
  if (report.ok) {
    console.log('No drift. Every cached balance equals the sum of its ledger rows.');
  } else {
    console.log('');
    console.table(
      report.drift.map((row) => ({
        userId: row.userId,
        email: row.email,
        cached: row.cachedBalance,
        ledger: row.ledgerBalance,
        delta: row.delta,
        deltaDisplay: formatMinorUnits(row.delta, 'MOCK_USDT'),
      })),
    );
  }
  console.log('');

  await disconnectDb();
  process.exit(report.ok ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await disconnectDb().catch(() => undefined);
  process.exit(1);
});
