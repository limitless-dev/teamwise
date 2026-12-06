import type {
  AttentionView,
  EnvironmentsView,
  MergeRequestsView,
  ReleasesView,
  SprintIssue,
  SprintsView,
  TestsView,
  TimelineView,
  VulnerabilitiesView,
} from "@teamwise/contracts";

import { withPath } from "../../collect/workspace";

// Turns what the screens show into compact plain text for a model to read.
// Deliberately free of "3 hours ago" style phrases: the same data must give
// the same text, so a note can tell whether its input has changed.

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "unknown date");
const list = (values: string[], max = 12) =>
  values.length > max
    ? `${values.slice(0, max).join(", ")} and ${values.length - max} more`
    : values.join(", ");
const section = (title: string, lines: string[]) =>
  lines.length > 0 ? [`## ${title}`, ...lines, ""] : [];

const PRIORITY_WORDS = {
  first: "do first",
  next: "do next",
  later: "can wait",
} as const;

export function attentionText(view: AttentionView, max = 40): string[] {
  const live = view.items.filter((item) => !item.dismissed);
  return section(
    `Needs attention, most pressing first (${view.counts.personal} aimed at the lead, ${view.counts.team} in the team)`,
    live
      .slice(0, max)
      .map(
        (item) =>
          `- [${PRIORITY_WORDS[item.priority]}; ${item.scope}, ${item.kind.replace(/_/g, " ")}] ${item.reference ?? ""} "${item.title}"${item.detail ? `: ${item.detail}` : ""}${item.actor ? ` (${item.actor})` : ""}${item.occurredAt ? `, ${day(item.occurredAt)}` : ""}`
      )
  );
}

export function environmentsText(
  view: EnvironmentsView,
  options: { commits?: boolean } = {}
): string[] {
  const lines: string[] = [];
  for (const project of view.projects) {
    for (const repository of project.repositories) {
      const names = new Map(
        repository.environments.map((env) => [env.environmentId, env.name])
      );
      const failing = repository.environments
        .filter((env) => env.pipeline?.status === "failed")
        .map((env) => env.name);
      lines.push(
        `- ${project.projectName} / ${withPath(repository)}: Environments ${list(repository.environments.map((env) => `${env.name} (pipeline ${env.pipeline?.status ?? "none"})`))}${failing.length > 0 ? `. FAILED pipeline on ${list(failing)}` : ""}`
      );
      for (const gap of repository.gaps) {
        const path = `${names.get(gap.sourceEnvironmentId)} to ${names.get(gap.targetEnvironmentId)}`;
        if (gap.problem || !gap.ahead) {
          lines.push(`  - ${path}: not measured (${gap.problem ?? "unknown"})`);
          continue;
        }
        const keys = gap.ahead.issueKeys.map((key) => {
          const issue = view.issues[key];
          return issue ? `${key} "${issue.summary}" [${issue.status}]` : key;
        });
        lines.push(
          `  - ${path}: ${gap.ahead.count} commits waiting${gap.ahead.oldestAt ? `, oldest from ${day(gap.ahead.oldestAt)}` : ""}${keys.length > 0 ? `; issues: ${list(keys, 8)}` : ""}${gap.behind && gap.behind.count > 0 ? `; ${gap.behind.count} commits exist only in ${names.get(gap.targetEnvironmentId)}` : ""}`
        );
        if (options.commits) {
          for (const commit of gap.ahead.commits.slice(0, 15)) {
            lines.push(
              `    - ${commit.shortSha} ${commit.title} (${commit.author ?? "unknown"}, ${day(commit.at)})`
            );
          }
        }
      }
    }
  }
  return section(
    "Environments and Gaps (pipeline results, not proof of deployment)",
    lines
  );
}

const issueLine = (issue: SprintIssue) =>
  `    - ${issue.key} [${issue.status}] ${issue.type ?? "Issue"}: ${issue.summary} (${issue.assignee?.displayName ?? "unassigned"}${issue.points === null ? "" : `, ${issue.points} points`}${issue.dueDate ? `, due ${issue.dueDate}` : ""}${issue.blocked ? ", BLOCKED" : ""}${issue.stalled ? ", STALLED" : ""})`;

export function sprintsText(
  view: SprintsView,
  options: { issues?: boolean; projectId?: string } = {}
): string[] {
  const lines: string[] = [];
  for (const project of view.projects) {
    if (options.projectId && project.projectId !== options.projectId) continue;
    for (const source of project.sources) {
      for (const board of source.boards) {
        for (const sprint of board.activeSprints) {
          const { issueTally: issues, pointTally: points } = sprint;
          const flagged = (pick: (issue: SprintIssue) => boolean) =>
            sprint.issues
              .filter((issue) => issue.statusCategory !== "done" && pick(issue))
              .map((issue) => issue.key);
          lines.push(
            `- ${project.projectName} / ${sprint.name}: ${day(sprint.startDate)} to ${day(sprint.endDate)}${sprint.goal ? `, goal "${sprint.goal}"` : ""}`,
            `  - issues: ${issues.todo} to do, ${issues.inProgress} in progress, ${issues.done} done${points ? `; points: ${points.todo} to do, ${points.inProgress} in progress, ${points.done} done` : ""}`
          );
          const blocked = flagged((issue) => issue.blocked);
          const stalled = flagged((issue) => issue.stalled && !issue.blocked);
          const unassigned = flagged((issue) => !issue.assignee);
          if (blocked.length > 0) lines.push(`  - blocked: ${list(blocked)}`);
          if (stalled.length > 0) {
            lines.push(
              `  - stalled (in progress, no status change for over ${view.stalledAfterDays} days): ${list(stalled)}`
            );
          }
          if (unassigned.length > 0) {
            lines.push(`  - unassigned: ${list(unassigned)}`);
          }
          if (options.issues) lines.push(...sprint.issues.map(issueLine));
        }
        if (board.openIssues.length > 0) {
          lines.push(
            `- ${project.projectName} / board ${board.boardName} (no sprints): ${board.openIssues.length} open issues`
          );
          if (options.issues) {
            lines.push(...board.openIssues.slice(0, 40).map(issueLine));
          }
        }
      }
      if (source.openIssues.length > 0) {
        lines.push(
          `- ${project.projectName} / Jira project ${source.externalId} (no board): ${source.openIssues.length} open issues`
        );
        if (options.issues) {
          lines.push(...source.openIssues.slice(0, 40).map(issueLine));
        }
      }
    }
    for (const team of project.teams) {
      for (const member of team.members) {
        const open = member.issueTally.todo + member.issueTally.inProgress;
        lines.push(
          `  - workload, ${team.teamName}, ${member.displayName}: ${open} open issues${member.pointTally ? ` (${member.pointTally.todo + member.pointTally.inProgress} points)` : ""}, ${member.stalledIssues} stalled, ${member.blockedIssues} blocked, ${member.openMergeRequests} open Merge Requests, ${member.reviewsWaiting} reviews waiting`
        );
      }
    }
  }
  return section("Sprints and workload", lines);
}

export function mergeRequestsText(view: MergeRequestsView): string[] {
  return [
    ...section(
      `Open Merge Requests (${view.open.length}; stale means no activity for over ${view.staleAfterDays} days)`,
      view.open
        .slice(0, 40)
        .map(
          (mr) =>
            `- ${mr.reference} "${mr.title}" by ${mr.author?.name ?? "unknown"}, ${mr.sourceBranch} into ${mr.targetBranch}, updated ${day(mr.updatedAt)}${mr.draft ? ", draft" : ""}${mr.stale ? ", STALE" : ""}${mr.hasConflicts ? ", has conflicts" : ""}${mr.pipeline ? `, pipeline ${mr.pipeline.status}` : ""}${mr.approvals && mr.approvals.approvedBy.length > 0 ? `, approved by ${list(mr.approvals.approvedBy.map((p) => p.name))}` : ""}${mr.reviewers.length > 0 ? `, reviewers: ${list(mr.reviewers.map((r) => r.name))}` : ", no reviewer"}`
        )
    ),
    ...section(
      "Recently merged Merge Requests",
      view.merged
        .slice(0, 25)
        .map(
          (mr) =>
            `- ${mr.reference} "${mr.title}" by ${mr.author?.name ?? "unknown"}, merged ${day(mr.mergedAt)} into ${mr.targetBranch}${mr.environmentMerge === "deployment" ? " (a Deployment between Environments)" : mr.environmentMerge === "merge_down" ? " (a Merge down between Environments)" : ""}`
        )
    ),
  ];
}

export function releasesText(view: ReleasesView): string[] {
  const lines: string[] = [];
  for (const project of view.projects) {
    for (const repository of project.repositories) {
      const [latest] = repository.releases;
      lines.push(
        `- ${project.projectName} / ${withPath(repository)}: ${repository.releases.length} Releases${latest ? `, latest ${latest.tag} on ${day(latest.at)}${latest.issueKeys.length > 0 ? ` containing ${list(latest.issueKeys, 8)}` : ""}` : ""}${repository.unreleased ? `; ${repository.unreleased.count} unreleased commits on ${repository.productionBranch ?? "the default branch"}` : ""}`
      );
    }
    const planned = project.versions.filter((version) => !version.released);
    if (planned.length > 0) {
      lines.push(
        `  - Jira versions not yet released: ${list(planned.map((version) => `${version.name}${version.releaseDate ? ` (planned ${version.releaseDate})` : ""}`))}`
      );
    }
  }
  return section("Releases", lines);
}

export function timelineText(view: TimelineView, today: string): string[] {
  return section(
    "Dated events",
    view.events.map(
      (event) =>
        `- ${event.at.slice(0, 10)}${event.at.slice(0, 10) >= today ? " (ahead)" : ""}: ${event.title}${event.detail ? ` (${event.detail})` : ""}`
    )
  );
}

const duration = (seconds: number) =>
  seconds >= 90
    ? `${Math.round(seconds / 6) / 10} min`
    : `${Math.round(seconds * 10) / 10} s`;

export function testsText(
  view: TestsView,
  options: { cases?: boolean } = {}
): string[] {
  const lines: string[] = [];
  for (const project of view.projects) {
    for (const repository of project.repositories) {
      const { coverage, tests } = repository;
      const parts: string[] = [];
      if (tests?.tally) {
        const { tally } = tests;
        parts.push(
          `${tally.total} tests on ${tests.branch} (${tally.passed} passed, ${tally.failed} failed, ${tally.skipped} skipped)${tests.testSeconds === null ? "" : `, ${duration(tests.testSeconds)} of test time`}${tests.pipeline?.seconds == null ? "" : `, pipeline ran ${duration(tests.pipeline.seconds)}`}`
        );
        parts.push(
          `suites: ${list(tests.suites.map((suite) => `${suite.name} ${suite.tally.total} tests${suite.seconds === null ? "" : ` in ${duration(suite.seconds)}`}${suite.tally.failed > 0 ? `, ${suite.tally.failed} failed` : ""}`))}`
        );
      } else {
        parts.push("no test report published");
      }
      if (coverage?.latest !== null && coverage?.latest !== undefined) {
        parts.push(
          `coverage ${coverage.latest}%${coverage.change ? ` (${coverage.change > 0 ? "+" : ""}${coverage.change} points since the previous reading)` : ""}`
        );
      } else {
        parts.push("no coverage reported");
      }
      lines.push(
        `- ${project.projectName} / ${withPath(repository)}: ${parts.join("; ")}`
      );
      if (options.cases && tests?.tally) {
        const failed = tests.cases.filter((test) => test.status === "failed");
        for (const test of failed.slice(0, 20)) {
          lines.push(`  - FAILED: ${test.name} (${test.suite})`);
        }
        const slowest = tests.cases
          .filter((test) => test.status === "passed")
          .slice(0, 10);
        for (const test of slowest) {
          lines.push(
            `  - slow: ${test.name} (${test.suite}), ${test.seconds === null ? "time unknown" : duration(test.seconds)}`
          );
        }
      }
    }
  }
  return section(
    "Tests and coverage (latest finished pipeline on each coverage branch)",
    lines
  );
}

export function vulnerabilitiesText(view: VulnerabilitiesView): string[] {
  const lines: string[] = [];
  for (const project of view.projects) {
    for (const repository of project.repositories) {
      const found = repository.vulnerabilities;
      if (!found || found.problem) continue;
      const open = Object.entries(found.open)
        .filter(([, count]) => count > 0)
        .map(([severity, count]) => `${count} ${severity}`);
      const parts = [
        `open: ${open.length > 0 ? open.join(", ") : "none"}; ${found.resolved} resolved, ${found.dismissed} dismissed`,
      ];
      for (const pkg of found.packages) {
        const openOnes = pkg.vulnerabilities.filter((v) => v.state === "open");
        if (openOnes.length > 0) {
          parts.push(
            `in ${pkg.manifest}: ${list(
              openOnes.map((v) => `${v.title} [${v.severity}]`),
              6
            )}`
          );
        }
      }
      lines.push(
        `- ${project.projectName} / ${withPath(repository)}: ${parts.join("; ")}`
      );
    }
  }
  return section("Dependency vulnerabilities", lines);
}
