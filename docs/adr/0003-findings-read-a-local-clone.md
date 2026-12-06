# Findings read a local clone of each Repository

**Status:** accepted

## Context

The Findings (technical debt, where bugs come from, who knows which Area, how risky a Deployment is) need the whole history of a Repository: every change, the files it touched, who wrote it, and the files as they stand. Until now teamwise read GitLab only through its API (ADR 0002), which answers one commit or one file at a time and has no list of the files a commit changed without a call per commit.

## Decision

Teamwise keeps its own clone of each Repository, history only with no working files, in its data folder on the machine it runs on. A collector fetches it with the lead's GitLab token and works the Findings out from it locally. Everything else GitLab knows (Merge Requests, pipelines, approvals, discussions) is still read through the API.

## Alternatives rejected

- **The API only.** No source code on disk and nothing new to run. Rejected because a first reading would take thousands of calls per Repository, would have to stop at a recent window, and could not say who wrote the lines of a file as it stands or count what is in the files.
- **A clone of recent history only.** Smaller on disk. Rejected because the knowledge of an Area is exactly what is old: a shallow clone would not know the Authors who have Left.

## Consequences

- The company's source code sits in teamwise's data folder. It is read with the same token and from the same base URL as everything else, is never served to the browser as a whole, and is removed with the Repository.
- Disk use grows with the history of each Repository. The first fetch of a large one is slow; later ones are small.
- The simulator has to offer Repositories that can be cloned, so the Findings are tested against real git history like everything else.
- The connection check gains a row: can this token clone.
- A Finding is as old as the last fetch, and says so like any other collected data.
