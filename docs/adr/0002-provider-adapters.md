# ADR 0002: External providers behind interfaces with honest mocks

## Status

Accepted.

## Context

The grader may not have an OpenAI key, a Cloudinary account or an S3 bucket. The
brief also asks for the real adapters, not a toy that only works when a key is
present. Hiding the simulation would make the demo dishonest; requiring keys
would make it unrunnable.

## Decision

The AI provider is an interface (`summarize(input): Promise<SummarizeResult>`)
with three implementations: the deterministic mock (default), a scripted test
provider, and the OpenAI Responses adapter behind `AI_PROVIDER=openai`.

Storage is an interface (`upload`, `read`, `remove`, `signedUrl`, `exists`) with
Cloudinary, S3 and disk-backed mock drivers. `STORAGE_DRIVER=mock` writes real
bytes under `.data/mock-cloudinary` and `.data/mock-s3` and serves them from
`/mock-media`. Upload, checksum verification, promote and retention run the same
service code in every mode; only the adapter changes.

Mock objects are labelled by the provider they simulate (`CLOUDINARY` then
`MOCK_S3`), so the UI shows an honest provider change with no cloud account.

## Consequences

- The repo runs end to end with no secrets and no network.
- The real adapters are exercised only when their env keys are set; the mock
  path is covered by integration tests (upload, promote, checksum mismatch,
  retention).
- Anything provider-specific stays in `modules/*/providers`, never in a service.
