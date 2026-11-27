# ADR 0003: One transaction helper for every value movement

## Status

Accepted.

## Context

Awarding an AI run, converting tokens and withdrawing a conversion all change a
balance and write a ledger row. MongoDB only gives atomicity inside a
transaction, and transactions require a replica set. Two parallel conversions of
the full balance must not both succeed.

## Decision

`core/transaction.ts` exposes `withTransaction(work)`. It starts a session, runs
`session.withTransaction`, and retries the whole unit up to three times on a
`TransientTransactionError`, `UnknownTransactionCommitResult`, write conflict
(112) or lock timeout (24).

Every balance writer uses it: `awardTokens`, `debitTokens`, convert, withdraw
and the AI award. The conditional debit
(`findOneAndUpdate({ _id, tokenBalance: { $gte: amount } })`) is the concurrency
guard; the transaction is what keeps the ledger row and the cached balance
together.

Compose starts Mongo as replica set `rs0` with an init step, CI uses an in-memory
replica set, and the API fails fast rather than silently running without
transactions.

## Consequences

- A deployment without a replica set is a configuration error, not a degraded
  mode.
- Tests cover the race: exactly one of two parallel full-balance conversions
  commits and the other returns `INSUFFICIENT_TOKENS`.
- The retry loop lives in one place instead of five services.
