# Teamwise

A personal dashboard for a team lead: the Projects you lead, their Teams, Jira sprints and issues, GitLab Merge Requests, Environments, Releases, coverage and vulnerabilities, in one place. It reads from the company's self-hosted Jira and GitLab with your own tokens.

**Status: built, not yet run against the real systems.** All eight planned steps exist and are tested against a built-in simulator, written from Jira's and GitLab's API documentation on a machine that cannot reach either. The first run on the work Mac is the real test; see "Going live" below.

## What it shows

| Screen                       | What it answers                                                                                                                                                                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Needs my attention           | What is waiting on you (review requests, mentions in GitLab and Jira, to-dos, issues assigned to you), and what in your Projects needs a push (failed pipelines, stale Merge Requests, blocked, stalled and unassigned issues, serious vulnerabilities). |
| Sprints and workload         | The active sprint of each Jira Source with its issues and progress, and what each Member is carrying.                                                                                                                                                    |
| Merge Requests               | Open and recently merged Merge Requests across your Repositories.                                                                                                                                                                                        |
| Environments                 | Each Repository's Environments with their latest pipeline result, and the Gap along each Promotion Path in both directions: what is waiting to move, and what exists only downstream.                                                                    |
| Releases                     | The tags of each Repository, what each contained, what is on the production branch unreleased, and Jira's versions.                                                                                                                                      |
| Timeline                     | Releases, Promotions, sprint dates and due dates, behind and ahead.                                                                                                                                                                                      |
| Coverage and vulnerabilities | Coverage per Repository with its trend, and GitLab's dependency-scanning findings per Package: open, resolved, dismissed.                                                                                                                                |
| Ask                          | Questions in plain language, answered by the company's LLM from what teamwise has collected.                                                                                                                                                             |

From an issue or Merge Request row you can comment, change status, reassign or approve. Each shows exactly what will be sent before you confirm, and each is recorded under Activity. AI writes briefings, summaries, risk notes and comment drafts; it never sends anything.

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
   - **GitLab**: User settings > Access tokens, with the `read_api` and `read_user` scopes. That is enough for everything teamwise reads. To approve and comment on Merge Requests from teamwise too, use `api` instead of `read_api`; you can start read-only and change the token later.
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
5. Add the people you work with under **Settings > Members** and group them into Teams on each Project, so workload can be shown per person.
6. Open **Connection check** and run it. Each row is one kind of data teamwise depends on, with what was found and, for anything that failed, the request, the reason and what to do. **Copy as text** gives a report with no addresses or tokens in it, for sharing when something needs fixing.

Tokens live only in `.env`, which is git-ignored. The app has no login and listens on `127.0.0.1` only.

To look around on the real systems before anything is collected on a schedule, set `POLLING_ENABLED=false` in `.env`: teamwise then reads Jira and GitLab only when you run the connection check or press a Refresh button.

### What to expect on the first live run

Three things are the likeliest to need adjusting, and the connection check has a row for each:

- **Vulnerabilities.** The GraphQL query was written from GitLab's documentation. If your version rejects it, teamwise falls back to a simpler query, then to the older REST endpoint, and the row says which one answered.
- **Jira mentions.** Jira Server has no mention search, so teamwise searches comment text for your username and then looks for the `[~username]` markup. The row says whether a real mention was confirmed.
- **Story points.** The field is found by its name ("Story Points"). If your Jira names it differently, sprint totals count issues instead.

One limit is not a bug: a Gap is measured in commits, so a Promotion made by squash merge leaves the source looking permanently ahead.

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
