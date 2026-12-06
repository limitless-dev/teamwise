# Screens read collected data, not Jira and GitLab

**Status:** accepted

## Context

Every screen needs many reads from Jira and GitLab: one Repository with six Environments and five Deployment Paths takes sixteen GitLab calls for its Gaps alone. The lead wants the data kept current "every minute", wants to see history that the two systems do not keep (a coverage trend), and wants the app to stay usable when one of the systems is slow or down.

## Decision

Background collectors read Jira and GitLab on a schedule, one collector per kind of data, each on its own interval (Settings > Refresh). Each stores its result as a snapshot in Postgres. Screens are built from snapshots, the Projects set up in Settings and the current thresholds, and never call Jira or GitLab themselves. Redis holds the repeating jobs (BullMQ). A refresh can also be asked for at once.

Two things do call the systems directly, because they must be current: the dialog that opens before a write action, and the connection check.

Two more do, because there is nothing to collect ahead of time: the lists a Settings form offers to pick from (Repositories, branches, boards, people), and people's avatars, which are read once when first shown and then kept in memory.

One more does, because collecting it would cost more than it is worth: the comments on a Merge Request. The list carries only how many there are, which GitLab gives for free. The comments themselves are read when the lead opens them, one Merge Request at a time; collecting them would add a read for every open Merge Request to every refresh, to show the few conversations that get opened.

## Alternatives rejected

- **Read on every page view, with a short cache.** Simpler, and nothing to schedule. Rejected because the slowest screen would take as long as its slowest call, a system that is down would blank the screen, and there would be nowhere to keep a coverage history.
- **Webhooks.** Would be more current and cheaper for both systems. Rejected because registering them needs Jira administrator and GitLab Maintainer rights the lead may not have, and the app listens on loopback only.

## Consequences

- What is on screen is as old as the last collection. Every dashboard says how old, offers "Refresh now", and lists what the last collection could not read.
- A collection that fails keeps the previous snapshot rather than emptying the screen.
- A threshold changed in Settings shows at once, because thresholds are applied when a screen is built, not when data is collected.
- The load on Jira and GitLab is constant and set by the intervals, whether or not anyone is looking. `POLLING_ENABLED=false` turns the schedule off.
- Without Redis nothing refreshes on schedule; the Activity screen says so, and refreshing on request still works.
