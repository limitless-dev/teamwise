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
4. The web screen reads the view and gives its `freshness` to `Page`, whose heading says how old the data is, offers "Refresh now", and lists what the last refresh could not read.

Anything that depends on Settings (stale, stalled, which Member an assignee is) is applied in step 3, not stored in step 1.

## Insights: what teamwise works out from history

Dashboards show Jira and GitLab as they stand. Insights (`apps/backend/src/api/insights`, the Insights area of the web app) show Findings worked out from history. They follow the same four steps, with one difference in step 1:

- **The code is read from a clone, not the API** (ADR 0003). `RepositoryClones` (`integrations/git`) keeps a history-only clone of each Repository under `DATA_DIR`, fetched with the GitLab token passed through the environment so it is in no command line and no file. `CodeCollector` (polling kind `code`) fetches, then reads changes, Authors, line counts and TODO notes with the functions in `collect/code-reading.ts`. A clone whose Repository was removed is deleted at the next collection.
- The simulator serves each fixture Repository as real git history (`simulator/fixtures/code-history.ts`, `sim-git.controller.ts`). Its commit IDs are not the made-up ones the simulated API lists; a feature that joins the two has to make them agree first.
- `InsightsService` lays the lead's Areas, the sorting of Authors, the thresholds and each Finding's state over the snapshot when a screen is built, so changing any of them needs no fetch.
- **Teamwise computes every figure; a model only words things.** A model may give its own order of Findings about code and process beside teamwise's. Nothing about a Member is ranked, rated or compared, by teamwise or by a model.
- A Finding becomes Tracked only through `FindingIssuesService`, which sends the write through `ActionsService` like every other.
- **Knowledge** (`insights/knowledge.ts`, pure and tested there) is the lines of a person that still stand in an Area plus half of what they reviewed, whole for a year after they were last there and halving each year after. An Area's standing is judged among those still here: single owner at `ownerSharePercent` with nobody else at `secondSharePercent`, orphaned when those still here hold less than that of all that was known. An Author nobody sorted counts as still here. "What if a Member leaves" is the same view with `?without=`; nothing is stored.
- Standing lines come from `git blame`, which is slow, so `readStanding` remembers each file by its contents inside the clone (`teamwise-blame.json`) and stops at a time budget, carrying on at the next collection; the screen says how many files are read. Who reviewed what comes from the GitLab API (the reviewers a merged Merge Request lists, and its diffs for the folders), remembered per merged Merge Request in `teamwise-merge-requests.json`.
- A review suggestion (`suggestReviewer`) is advice shown on the Knowledge and Merge Requests screens; teamwise does not assign reviewers. A handover plan and an onboarding guide are AI notes written on a click (`handover`, `onboarding` in `AiService`) and copied out by the lead. An orphaned Area is the one Insight that reaches "Needs my attention", as Do next.
- A model's order of a Repository's Findings (`debtOrder` in `AiService`, written on a click) is asked for in the shape risk notes have, with the file's path as the bold opening, so `readDebtOrder` (`apps/web/src/components/insights/model-order.ts`) takes it apart with `readRisks`; the three change together. A path the model made up is dropped. The table keeps teamwise's order until the lead sorts by Model.

## Rules of the domain

- **Read through `IntegrationHttp`.** Every external call goes through it with a schema, so failures arrive as an `IntegrationError` with a specific `kind`. A picture has no schema: `image` checks its media type and size instead.
- **Credentials go to the configured base URL only.** An address Jira or GitLab hands back (an avatar) is read only when `pathBelow` places it under that system's base URL; anything else (Gravatar, another host name) is not fetched.
- **Pipeline results, not deployments.** Teamwise reports what a pipeline said about an Environment's branch; whether something is actually deployed is outside what it can know. No UI copy says "deployed" or "live".
- **"Me" comes from the tokens** (`IdentityService`), per request. Any teammate may run their own copy with their own `.env`.
- **Writes happen on the user's click, after a preview.** Only `ActionsService` writes to Jira or GitLab, each write is recorded in `ActionLog`, and no collector or AI feature calls it. AI output is a note or a draft for the user to send. A bulk change is one click for many issues: its preview lists every issue, each issue is its own write and its own record, and a refusal of one is reported beside the others, not thrown.
- **Simulated and live data never mix.** A change of `INTEGRATION_MODE` clears what was collected or sent under the other mode (`SnapshotStore.forgetOtherMode`), the clones, the sorting of Authors and the states of Findings included; Projects, Areas and settings stay.
- **Planned is not current.** The Backlog and the sprints ahead are shown on the Sprints screen only. Workload, attention and the timeline are built from `currentIssues`: active sprints, and open issues of boards without sprints.
- **A Sub-task goes with its parent.** `sprint.issues` holds parents and Sub-tasks flat, each Sub-task naming its `parentKey`; the screen nests them (`nestIssues`). Sprint tallies count parents, workload counts whatever a person is assigned.
- **An outage keeps the last good data.** When Jira or GitLab as a whole is out, the earlier snapshot stays with its age and the problem beside it; only a true reading replaces it.
- **Loopback only.** There is no login; servers bind to `127.0.0.1`.

## Code conventions

- `packages/contracts` is the single definition of the HTTP API: zod schemas used by the backend (`ZodBody` pipe) and the web app (forms, types). The backend consumes its build (`pnpm build:packages`); the web app consumes its source.
- Backend: relative imports, every route under `API_PREFIX`, configuration passed in through `AppModule.register(config)`.
- Web: build screens from `@teamwise/ui` components (shadcn on Base UI; add more with the shadcn CLI in `packages/ui`). A dialog's form is an inner component, so it mounts fresh each time the dialog opens. Every screen is a `Page` (`apps/web/src/components/layout/page.tsx`): it draws the breadcrumb from `navigation.ts`, and buttons that act on the whole page go in its `actions`, opposite the title. Shared dashboard pieces are in `apps/web/src/components/dashboard`.
- The look follows the DGA (Platforms Code) design system. Its palette is in `packages/ui/src/styles/dga-palette.css` and the semantic tokens that point at it in `globals.css`. Screens use the semantic tokens and variants (`text-warning`, `<Badge variant="destructive">`, `<Alert variant="info">`), never a Tailwind palette colour or a `dark:` pair. Before changing `packages/ui`, read `docs/dga/README.md`: it has the Figma files and node ids, how to read them through the Figma MCP server, what is built, and the deliberate departures from the design. Record new Figma readings and design decisions there.
- A person's face is `<Avatar src>` with addresses from `avatarSources` (`apps/web/src/lib/avatars.ts`); `MemberAvatar` does it for a Member. The backend serves them at `avatars/:system/:username` (`AvatarService`, kept in memory), because the browser has no token. Without an avatar the initials show.
- Text a model wrote for a screen is drawn by `AiText` (`apps/web/src/components/ai/ai-text.tsx`), never printed raw. The shape it draws is the one `SCANNABLE` in `AiService` asks every model for, so the two change together; the links in it are the references the backend found in what teamwise collected (`apps/backend/src/api/ai/references.ts`). A draft comment is the exception: plain sentences, because it goes into a text box. Risk notes are drawn as a register (`risk-register.tsx`): `readRisks` (`apps/web/src/components/ai/risks.ts`) takes them apart in the shape `sprintRisks` asks for, so those two change together as well, and each piece is still drawn by `AiText`. What a model says and what teamwise collected sit in separate columns there.
- A Merge Request's comments and its AI summaries open in one panel beside the list (`apps/web/src/components/merge-requests/merge-request-panel.tsx`). Comments are read from GitLab when the panel opens (ADR 0002). A summary is kept each time it is written (`AiNote`, one row per run) with whose tokens asked for it and the commit it was written from; it is "behind" once the collected Merge Request is at another commit, and the row's AI button shows that so nobody summarises again without cause.
- A Merge Request review is sized to the chosen model (`apps/backend/src/api/ai/context-window.ts`): its context window comes from the gateway's model list, else from a refusal for length (remembered per model until restart), else `LLM_CONTEXT_TOKENS`, else 32,000 tokens. `review-input.ts` fits the changes into it, every file getting a fair share and lockfiles last; room left over goes to the most-changed files read whole. The note's hash is of the full changes, not of what one model was shown.
- Every request to a model goes through `chat` in `AiService`, which sets the room for the answer (`max_tokens`). A model that thinks first spends that room thinking, so an answer that ran out of it is asked for again with four times the room, up to 16,000 tokens (`moreRoom`), and what the model needed is remembered until restart. The simulator's `glm-5.3-thinking` behaves this way.
- Jira's custom fields (story points, flagged, QA) are found by name through `JiraFields` (`apps/backend/src/collect/jira-fields.ts`), never by a fixed ID. `JIRA_QA_FIELD` names the QA field when its name would not be recognised.
- A table's sorting, paging and filtering come from the hooks in `apps/web/src/hooks/use-table.ts`; the filter controls are in `apps/web/src/components/dashboard/table-filters.tsx`. Any list that can pass 10 rows is paged with `usePages` and `TablePager` (`apps/web/src/components/dashboard/table-pager.tsx`). The timeline is the exception: it is read on from today, so each side shows more a stretch at a time (`useReveal`).
- Tests assert behaviour through real seams: clients, the connection check and the collectors run over HTTP against the simulator; `apps/backend/test` runs the whole API against Postgres with `POLLING_ENABLED=false` and asks for a refresh when it wants one.

## Verifying a change

`pnpm lint`, `pnpm check-types` and `pnpm test` must pass. `pnpm --filter @teamwise/backend test:e2e` needs the containers (`pnpm docker:up`). For UI work, run `pnpm dev`, then `pnpm demo:seed` for data, and look at the screen.

## Not yet proven against the real systems

Everything was written from documentation. The first connection check on the work Mac decides what needs adjusting; the likeliest are the GraphQL vulnerability query, the Jira mention format, whether a search answer carries `subtasks` and `issuelinks` (some Jira versions leave them empty; a sprint's Sub-tasks are still found through `parent`), what the QA field is called and whether the token may edit it, whether the Backlog endpoint lists Sub-tasks, how the instance promotes between Environments (a squash merge would make a Gap never close), whether the token may clone over HTTPS (it needs `read_repository` or `api`; the connection check has a row per Repository, and a failure there only empties the Insights), how long attributing lines takes on a large Repository (a first reading may take several refreshes), whether a merged Merge Request's `reviewers` are who really reviewed it (teamwise takes them as such, and reads only the 100 most recently updated), whether `mypermissions` and a project's `issueTypes` answer as documented before an issue is created from a Finding, whether the gateway's model list states a context window and how it words a refusal for length (`overflow` knows the OpenAI wording), and whether avatars can be read with the tokens (Jira may want a browser session, GitLab may redirect to object storage; either shows as a warning row and initials).
