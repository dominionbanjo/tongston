# ADR 0001: Append-only ledger with a cached balance

## Status

Accepted.

## Context

The assessment asks for a token economy where a balance can be proven. Two
writers touching a balance independently is the fastest way to lose trust in a
demo: a refreshed page shows one number and the history shows another.

## Decision

`token_transactions` is append only. There is no update or delete route, and the
ledger service only inserts. The `users.tokenBalance` field is a cache of the
sum of token-unit rows, updated in the same transaction as the insert.

`WITHDRAW` rows use `unit: ASSET`, store the amount in asset minor units and keep
`balanceAfter` at the unchanged token balance. The row exists so the withdrawal
is auditable, not to move tokens twice. This is the only mixed-unit place in the
ledger and it is stated in the README.

`npm run reconcile` aggregates the ledger and compares it with every cached
balance. It reports drift and exits non-zero; it never repairs the balance,
because a silent repair would hide the bug that caused the drift.

## Consequences

- Reads are O(1) from the user document; history is O(n) and auditable.
- Every movement of tokens must write a ledger row, inside a transaction.
- The reconcile test is the canary for any future balance writer.
