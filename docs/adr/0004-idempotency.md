# ADR 0004: Idempotency keys on every value write

## Status

Accepted.

## Context

Clients retry. A retried AI award must not pay twice; a retried conversion must
not debit twice. The assessment explicitly looks for a five-token award that is
written once.

## Decision

Every balance-changing operation carries an idempotency key with a unique sparse
index on the ledger:

| Operation | Key |
| --- | --- |
| AI award | `ai:<runId>` |
| Conversion | `convert:<Idempotency-Key header or uuid>` |
| Withdrawal | `withdraw:<conversionId>` |
| Manual admin grant | `manual:<Idempotency-Key header or uuid>` |

`awardTokens` and `debitTokens` look up the key first and return the stored
balance if it exists. A concurrent duplicate insert fails with Mongo error 11000
and is converted into the same stored result, not an error.

Conversions also store their key on `contract_conversions` so a replay can return
the original conversion instead of `201` with a second row. Withdraw replays do
not create a second withdrawal: they return `409 ALREADY_WITHDRAWN` with the
original hash, which makes the call safe to repeat.

## Consequences

- A retried write is a no-op that returns the same result.
- The unique index is the source of truth; the pre-check is only a fast path.
- The AI sweeper can retry an award later without risking a double payment.
