---
status: accepted
---

# Full NestJS, Postgres and Redis backend for a single-user local tool

Teamwise starts as a personal dashboard that one team lead runs on their own work Mac, yet its backend is NestJS with Postgres and Redis in Docker rather than a single small Node process with SQLite. We chose the heavier stack because it mirrors the lead's existing omniyah project (same framework, tooling and conventions), and because teamwise is expected to gain login and be deployed for a team later, at which point a single-file database and an in-process poller would have to be replaced.

## Considered Options

- **Fastify + Prisma + SQLite, one process, no containers**: rejected. It is the lighter fit for today's single user and needs only Node.js, but it would be rewritten on the path to a deployed, multi-user app.
- **NestJS + Prisma + SQLite**: rejected. It keeps the framework but still leaves the database and job queue to be swapped later.

## Consequences

- Running teamwise requires Docker Desktop on the machine, including for any teammate who clones the repository to use it locally with their own tokens.
- There is no login for now: the app is meant to be reached only from the machine it runs on. The identity of "me" comes from whoever owns the tokens in `.env`, so nothing may hard-code a particular person.
