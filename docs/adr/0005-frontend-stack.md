# ADR 0005: Vite SPA with shadcn/ui, not the Next.js runtime

## Status

Accepted.

## Context

Task 1 of the plan suggested starting the frontend from
`dominionbanjo/nextjs-boilerplate`. Task 6 and the assessment require React with
Vite. The boilerplate is useful as a guide for structure and conventions: shadcn
primitives under `components/ui`, shared layout/data-display components, and a
`modules/<feature>/{lib,pages,components}` layout.

## Decision

Build `web/` as a Vite + React + TypeScript + Tailwind single page app and use
the boilerplate only as a structural and visual reference:

- shadcn/ui primitives (Radix + cva + tailwind-merge) in `components/ui`
- shared layout, navigation, form, modal and data-display components in
  `components/shared`
- one module per feature (`auth`, `content`, `ai`, `tokens`, `media`, `admin`),
  each with `lib/<feature>Api.ts`, `pages/` and `components/`
- TanStack Query for server state, keyed per resource, with cache invalidation
  after every mutation

The design system is the wireframe's "Ledger green": paper background, one deep
green accent, Inter at a 13px base, compact table-first screens. The layout is
fully responsive: a fixed sidebar from `md` up, a sheet navigation and stacked
cards below it. Tables become labelled cards on small screens rather than
horizontal scroll.

No Next.js runtime, router, server components or Redux are adopted. The app is a
static SPA served by nginx or Vercel and talks to the same public API a reviewer
can call with curl.

## Consequences

- One deployable static bundle with no server runtime of its own.
- The reviewer can read one typed API module per feature.
- The UI cannot drift from the API without a TypeScript error.
