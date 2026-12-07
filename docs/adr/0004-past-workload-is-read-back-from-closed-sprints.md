# Past Workload is read back from Jira's closed sprints

**Status:** accepted

## Context

The Workload page sets what a person holds beside their own Usual, and shows what each Team and Project finished and Carried over, sprint by sprint. Both need the past. Teamwise keeps none: each refresh replaces the snapshot before it (ADR 0002 stores what was collected, not how it changed).

## Decision

The past is read back from Jira: the last closed sprints of each board, with the issues in each. Teamwise keeps no record of its own of how Workload moved. A closed sprint hardly changes, so a reading of one is kept for a week before it is asked for again.

An issue in a closed sprint counts for whoever held it when teamwise read the sprint, because the present assignee is what Jira answers with; the screen says so. An issue is finished in a sprint when it was resolved before the sprint closed, and Carried over otherwise. An issue made after a sprint closed was not in it, whatever Jira lists under that sprint.

## Alternatives rejected

- **A daily record kept by teamwise.** No new reads from Jira, and movement inside a sprint. Rejected because the page would start with no past at all, teamwise runs on a laptop and would leave a gap for every day it was off, and a change of `INTEGRATION_MODE` wipes what was collected.
- **Replaying each issue's history to find who held it when the sprint closed.** Exact. Rejected for the number of requests on a first reading and because it is one more thing unproven against the real Jira; a Usual is an average over several sprints and survives a few reassigned issues.

## Consequences

- A board without sprints has no Usual. It shows Workload as it stands and, per Team, what was finished week by week from resolved dates.
- An issue reassigned after its sprint closed counts for its new holder in that past sprint, from the next weekly reading on.
- Jira finds a Sub-task under every sprint its parent was in, so the creation date is what keeps a Sub-task made this week out of last month's sprint.
- A workflow that sets no resolution leaves no date to go by. A done issue then counts as finished in the last sprint it was in.
- The past reaches only as far back as the closed sprints teamwise reads, and movement inside a sprint is not shown.
- New reads from Jira (closed sprints, when an issue was resolved, the sprints an issue has been through) each need a client method, a simulator endpoint and a connection-check row, and stay unproven until the connection check runs against the real Jira.
- The Strain signal, when it is built, stands on this same history.
