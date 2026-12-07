# Teamwise

A personal dashboard for a team lead: the Projects you lead, their Teams, Jira sprints and issues, GitLab Merge Requests, Environments, Releases, coverage and vulnerabilities, in one place. It reads from the company's self-hosted Jira and GitLab with your own tokens.

**Status: built, not yet run against the real systems.** All eight planned steps exist and are tested against a built-in simulator, written from Jira's and GitLab's API documentation on a machine that cannot reach either. The first run on the work Mac is the real test; see "Going live" below.

## What it shows

| Screen             | What it answers                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Needs my attention | What is waiting on you (review requests, mentions in GitLab and Jira, to-dos, issues assigned to you), and what in your Projects needs a push (failed pipelines, stale Merge Requests, blocked, stalled and unassigned issues, serious vulnerabilities).                                                                        |
| Sprints            | Each active sprint with its issues and progress, the sprint after it and the Backlog. A story opens onto its Sub-tasks and linked issues; ticked issues can be assigned, given a QA, moved or commented on together.                                                                                                            |
| Workload           | What each person is carrying across every Project, taken apart by Project, Part, status, age and due date, beside their own Usual (what they held a sprint over the last closed sprints) and what the next sprint already gives them. For each Team and Project: what was finished and what was Carried over, sprint by sprint. |
| Merge Requests     | Open and recently merged Merge Requests across your Repositories.                                                                                                                                                                                                                                                               |
| Environments       | Each Repository's Environments with their latest pipeline result, and the Gap along each Deployment Path in both directions: what is waiting to move, and what exists only downstream.                                                                                                                                          |
| Releases           | The tags of each Repository, what each contained, what is on the production branch unreleased, and Jira's versions.                                                                                                                                                                                                             |
| Timeline           | Releases, Deployments, merges down, sprint dates and due dates, behind and ahead.                                                                                                                                                                                                                                               |
| Tests and coverage | Per Repository, from the newest finished pipeline on its coverage branch: how many tests there are and how they ended, the suites, the failed and slowest tests with the time each took, total test time, pipeline time and coverage, each with its trend.                                                                      |
| Vulnerabilities    | GitLab's dependency-scanning findings per Package: open, resolved, dismissed.                                                                                                                                                                                                                                                   |
| Ask                | Questions in plain language, answered by the company's LLM from what teamwise has collected.                                                                                                                                                                                                                                    |

From an issue or Merge Request row you can comment, change status, reassign or approve. Each shows exactly what will be sent before you confirm, and each is recorded under Activity. On the Sprints screen the same goes for several issues at once: tick them, then assign them or their Sub-tasks, set their QA, change their status, move them to another sprint or the Backlog, or comment. The preview lists every issue and what will happen to it, and one that Jira refuses does not stop the others. A Merge Request row also opens its comments and its AI summaries beside the list: every summary is kept with who asked for it, and the row shows when the latest one was written before new commits. AI writes briefings, summaries, risk notes and comment drafts; it never sends anything. While a model writes, the screen shows what it is doing, what it is thinking and the text as it comes, and it goes on writing if you go to another screen: come back and it is where it got to, or finished.

Each Repository can be given a Title of your own, which every screen then calls it by, and any number of Categories (Frontend, Backend, your own), which show as badges, group the Repository cards and filter every screen. A Repository can be Excluded from Merge Requests, Environments, Releases, unit tests, vulnerabilities or the Insights: teamwise then reads nothing of that for it and each screen says what it leaves out. All of it is under Settings > Projects, on the Repository's Edit button; the list of Categories is under Settings > Categories.

Data is collected in the background on intervals you set (Settings > Refresh and thresholds) and every screen says how old its data is.

## What you need

- Node.js 22 or newer and pnpm 11 (`corepack enable` provides pnpm)
- Docker Desktop (or OrbStack), for Postgres and Redis

## First run (simulated data)

```bash
pnpm install
cp .env.example .env        # defaults to simulated mode; no tokens needed
pnpm docker:up              # Postgres and Redis
pnpm db:migrate             # create the tables
pnpm dev                    # backend on :4100, web app on :5180
pnpm demo:seed              # in a second terminal: example Projects that match the simulator
```

Open <http://localhost:5180>. In simulated mode Jira, GitLab and the LLM gateway are answered by a simulator inside the backend, so everything can be tried without the company network. A "Simulated data" badge stays visible the whole time.

## Going live on the work Mac

This is the real test: teamwise was built on a machine that cannot reach Jira or GitLab, against their documented APIs.

1. Create the tokens.
   - **Jira**: Profile > Personal Access Tokens > Create token.
   - **GitLab**: User settings > Access tokens, with the `read_api`, `read_user` and `read_repository` scopes. That is enough for everything teamwise reads; `read_repository` lets it clone each Repository into its data folder (`.data`, or `DATA_DIR`), which the Insights are worked out from. To approve and comment on Merge Requests from teamwise too, use `api` instead of `read_api`; you can start read-only and change the token later.
   - **LLM gateway** (optional): an API key for the company's OpenAI-compatible gateway.
2. Edit `.env`:
   ```
   INTEGRATION_MODE=live
   JIRA_BASE_URL=https://jira.your-company.example
   JIRA_TOKEN=...
   GITLAB_BASE_URL=https://gitlab.your-company.example
   GITLAB_TOKEN=...
   ```
3. Restart `pnpm dev`. Switching between simulated and live clears everything collected under the other mode (and the Activity list), so the two never mix. Your Projects and settings are kept; delete the example Projects if you seeded them.
4. Under **Settings > Projects**, add a Project with its Jira Sources and Repositories, and set up each Repository's Environments.
5. Add the people you work with under **Settings > Members** and group them into Teams on each Project, so Workload can be shown per person and what was finished per Team. Search for each person by name or username: teamwise looks in Jira and GitLab, shows their avatar, and fills in both usernames. The usernames can also be typed.
6. Open **Connection check** and run it. Each row is one kind of data teamwise depends on, with what was found and, for anything that failed, the request, the reason and what to do. **Copy as text** gives a report with no addresses or tokens in it, for sharing when something needs fixing.

Tokens live only in `.env`, which is git-ignored. The app has no login and listens on `127.0.0.1` only.

To look around on the real systems before anything is collected on a schedule, set `POLLING_ENABLED=false` in `.env`: teamwise then reads Jira and GitLab only when you run the connection check or press a Refresh button.

### What to expect on the first live run

Three things are the likeliest to need adjusting, and the connection check has a row for each:

- **Vulnerabilities.** The GraphQL query was written from GitLab's documentation. If your version rejects it, teamwise falls back to a simpler query, then to the older REST endpoint, and the row says which one answered.
- **Jira mentions.** Jira Server has no mention search, so teamwise searches comment text for your username and then looks for the `[~username]` markup. The row says whether a real mention was confirmed.
- **Tests.** GitLab knows a pipeline's tests only when a CI job uploads a JUnit file under `artifacts:reports:junit`. A Repository whose pipelines do not shows coverage and pipeline time but no tests, and its row says so.
- **Story points.** The field is found by its name ("Story Points"). If your Jira names it differently, sprint totals count issues instead.
- **QA.** Who tests an issue is read from a Jira user field named "Tester Assignee", "QA" or similar, which is separate from the assignee. If teamwise recognises none, it falls back on the name or ID in `JIRA_QA_FIELD`; the connection check says which field was found. Without one, issues show their assignee only.
- **Avatars.** Teamwise reads them with the tokens, and only from the Jira and GitLab addresses in `.env`. If your Jira wants a browser session for avatars, or your GitLab keeps them elsewhere, the row is a warning and people are shown by their initials.

One limit is not a bug: a Gap is measured in commits, so a Deployment made by squash merge leaves the source looking permanently ahead.

### Certificate errors

Company servers usually use a certificate from an internal authority. Teamwise asks Node to trust the macOS Keychain, where a managed Mac normally has it. If requests still fail with a certificate error, start with the authority's file named explicitly:

```bash
NODE_EXTRA_CA_CERTS=/path/to/company-root-ca.pem pnpm dev
```

## Commands

| Command                                    | What it does                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `pnpm dev`                                 | Runs the backend, the web app and the contracts build in watch mode                  |
| `pnpm demo:seed`                           | In simulated mode, adds example Projects, Teams and Members so every screen has data |
| `pnpm test`                                | Unit tests for every package                                                         |
| `pnpm --filter @teamwise/backend test:e2e` | API tests against Postgres (needs `pnpm docker:up`)                                  |
| `pnpm lint` / `pnpm check-types`           | Lint and type-check everything                                                       |
| `pnpm docker:up` / `pnpm docker:down`      | Start or stop Postgres and Redis (data is kept in `.docker/`)                        |
| `pnpm db:migrate`                          | Apply database migrations                                                            |

## Layout

```
apps/
  backend/     NestJS + Fastify + Prisma (Postgres), port 4100
  web/         Vite + React 19 + TanStack Router and Query, port 5180
packages/
  contracts/   zod schemas shared by backend and web: the API's single definition
  ui/          shadcn components on Base UI, Tailwind CSS 4
  eslint-config/, typescript-config/
GLOSSARY.md    the project's vocabulary
docs/adr/      decisions and their reasons
```
