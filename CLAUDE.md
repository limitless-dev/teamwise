# Teamwise

A team lead's personal dashboard over the company's self-hosted Jira and GitLab. Vocabulary is fixed in `GLOSSARY.md`: use those words in code, UI copy and commits. Decisions with a "why" live in `docs/adr/`.

## The constraint that shapes everything

The development machine cannot reach Jira or GitLab; only the lead's work Mac can. So:

- Everything is built and tested against the **simulator** (`apps/backend/src/simulator`): fake Jira, GitLab and LLM endpoints served by the backend itself when `INTEGRATION_MODE=simulated`. Its shapes come from the official API docs, not from a recording of the real systems.
- The **connection check** (`apps/backend/src/api/connection-check`) is the feasibility test for the real systems: one row per kind of data teamwise depends on.
- A new read from Jira or GitLab is done when it has all three: a client method with a zod schema, a simulator endpoint with fixture data in `fixtures/world.ts`, and a connection-check row.

## How data reaches a screen

1. A **collector** (`apps/backend/src/collect/*.collector.ts`, one per polling kind) reads Jira and GitLab and returns data plus the problems it met. `ProblemLog.attempt` wraps each read so one unreadable Repository does not blank the rest.
2. `RefreshService` runs collectors on their intervals (BullMQ) or on request and stores each result as a **snapshot** (`SnapshotStore`).
3. `DashboardsService` builds each view from snapshots, the workspace (Projects, Repositories, Members from Postgres) and current thresholds. It calls no external system (ADR 0002).
4. The web screen reads the view, and shows `FreshnessBar` with the view's `freshness`.

Anything that depends on Settings (stale, stalled, which Member an assignee is) is applied in step 3, not stored in step 1.

## Rules of the domain

- **Read through `IntegrationHttp`.** Every external call goes through it with a schema, so failures arrive as an `IntegrationError` with a specific `kind`.
- **Pipeline results, not deployments.** Teamwise reports what a pipeline said about an Environment's branch; whether something is actually deployed is outside what it can know. No UI copy says "deployed" or "live".
- **"Me" comes from the tokens** (`IdentityService`), per request. Any teammate may run their own copy with their own `.env`.
- **Writes happen on the user's click, after a preview.** Only `ActionsService` writes to Jira or GitLab, each write is recorded in `ActionLog`, and no collector or AI feature calls it. AI output is a note or a draft for the user to send.
- **Simulated and live data never mix.** A change of `INTEGRATION_MODE` clears what was collected or sent under the other mode (`SnapshotStore.forgetOtherMode`); Projects and settings stay.
- **An outage keeps the last good data.** When Jira or GitLab as a whole is out, the earlier snapshot stays with its age and the problem beside it; only a true reading replaces it.
- **Loopback only.** There is no login; servers bind to `127.0.0.1`.

## Code conventions

- `packages/contracts` is the single definition of the HTTP API: zod schemas used by the backend (`ZodBody` pipe) and the web app (forms, types). The backend consumes its build (`pnpm build:packages`); the web app consumes its source.
- Backend: relative imports, every route under `API_PREFIX`, configuration passed in through `AppModule.register(config)`.
- Web: build screens from `@teamwise/ui` components (shadcn on Base UI; add more with the shadcn CLI in `packages/ui`). A dialog's form is an inner component, so it mounts fresh each time the dialog opens. Shared dashboard pieces are in `apps/web/src/components/dashboard`.
- The look follows the DGA (Platforms Code) design system. Its palette is in `packages/ui/src/styles/dga-palette.css` and the semantic tokens that point at it in `globals.css`. Screens use the semantic tokens and variants (`text-warning`, `<Badge variant="destructive">`, `<Alert variant="info">`), never a Tailwind palette colour or a `dark:` pair.
- Tests assert behaviour through real seams: clients, the connection check and the collectors run over HTTP against the simulator; `apps/backend/test` runs the whole API against Postgres with `POLLING_ENABLED=false` and asks for a refresh when it wants one.

## Verifying a change

`pnpm lint`, `pnpm check-types` and `pnpm test` must pass. `pnpm --filter @teamwise/backend test:e2e` needs the containers (`pnpm docker:up`). For UI work, run `pnpm dev`, then `pnpm demo:seed` for data, and look at the screen.

## Not yet proven against the real systems

Everything was written from documentation. The first connection check on the work Mac decides what needs adjusting; the likeliest are the GraphQL vulnerability query, the Jira mention format, and how the instance promotes between Environments (a squash merge would make a Gap never close).
