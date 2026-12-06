import type { MergeRequest, PersonRef } from "@teamwise/contracts";
import type { StatusTagProps } from "@teamwise/ui";

import { plural } from "@/lib/format";

/**
 * What an open Merge Request is waiting on. Each one has exactly one status,
 * so a lead reads one word per row instead of weighing several markers.
 * The word is the whole message: a row adds a tooltip only for what the
 * word cannot say.
 */
export type MergeRequestStatus =
  | "conflicts"
  | "pipeline_failed"
  | "no_reviewer"
  | "in_review"
  | "approved"
  | "draft";

/** In the order a lead deals with them: what is held up comes first. */
export const STATUSES: Array<MergeRequestStatus> = [
  "conflicts",
  "pipeline_failed",
  "no_reviewer",
  "in_review",
  "approved",
  "draft",
];

export const STATUS_META: Record<
  MergeRequestStatus,
  {
    label: string;
    tone: NonNullable<StatusTagProps["tone"]>;
    /** The colour of its part of the summary bar. */
    fill: string;
  }
> = {
  conflicts: {
    label: "Conflicts",
    tone: "destructive",
    fill: "bg-destructive-solid",
  },
  pipeline_failed: {
    label: "Pipeline failed",
    tone: "destructive",
    fill: "bg-destructive-solid",
  },
  no_reviewer: {
    label: "No reviewer",
    tone: "warning",
    fill: "bg-warning-solid",
  },
  in_review: { label: "In review", tone: "info", fill: "bg-info-solid" },
  approved: { label: "Approved", tone: "success", fill: "bg-success-solid" },
  draft: { label: "Draft", tone: "neutral", fill: "bg-muted-foreground/40" },
};

export const STATUS_LABELS = STATUSES.map(
  (status) => STATUS_META[status].label
);

export interface StatusReading {
  status: MergeRequestStatus;
  /**
   * What the status alone does not say, as a sentence for a tooltip: who is
   * awaited, or what else is in the way. Null when the status says it all.
   */
  detail: string | null;
  /** The next move is the person's who is looking at the screen. */
  mine: boolean;
}

/** Reviewers who were asked and have not approved. */
export function pendingReviewers(mergeRequest: MergeRequest): Array<PersonRef> {
  const approved = new Set(
    mergeRequest.approvals?.approvedBy.map(({ username }) => username)
  );
  return mergeRequest.reviewers.filter(
    ({ username }) => !approved.has(username)
  );
}

/**
 * The status of an open Merge Request. The first of these that holds:
 * a draft is the author's until it is marked ready; conflicts and a failed
 * pipeline go back to the author; with every approval its rules ask for it
 * waits to be merged; with nobody asked, nobody is looking; otherwise it is
 * with its reviewers.
 *
 * `me` is the GitLab username of whoever is looking, when known.
 */
export function statusOf(
  mergeRequest: MergeRequest,
  me: string | null = null
): StatusReading {
  const byMe = me !== null && mergeRequest.author?.username === me;
  if (mergeRequest.draft) {
    return {
      status: "draft",
      detail: mergeRequest.hasConflicts
        ? `It also conflicts with ${mergeRequest.targetBranch}.`
        : null,
      mine: false,
    };
  }
  if (mergeRequest.hasConflicts) {
    return { status: "conflicts", detail: null, mine: byMe };
  }
  if (mergeRequest.pipeline?.status === "failed") {
    return { status: "pipeline_failed", detail: null, mine: byMe };
  }

  const approvals = mergeRequest.approvals;
  const left = approvals?.left ?? 0;
  if (approvals && approvals.approvedBy.length > 0 && left === 0) {
    return { status: "approved", detail: null, mine: byMe };
  }

  const pending = pendingReviewers(mergeRequest);
  if (pending.length === 0) {
    // Everyone asked has approved, and the rules ask for more.
    if (approvals && approvals.approvedBy.length > 0) {
      return {
        status: "in_review",
        detail: `Everyone asked has approved. It still needs ${plural(left, "more approval")}.`,
        mine: false,
      };
    }
    return { status: "no_reviewer", detail: null, mine: byMe };
  }

  const mine = me !== null && pending.some(({ username }) => username === me);
  const others = pending.filter(({ username }) => username !== me);
  return {
    status: "in_review",
    detail: mine
      ? others.length === 0
        ? null
        : `Waiting on you and ${awaited(others)}.`
      : `Waiting on ${awaited(pending)}.`,
    mine,
  };
}

/** One or two reviewers by name; more than that, how many. */
function awaited(people: Array<PersonRef>): string {
  return people.length <= 2
    ? people.map(({ name }) => name).join(" and ")
    : plural(people.length, "reviewer");
}

/**
 * The order the open list comes in: by status, the held up first; within a
 * status what is the reader's own to do, then the longest quiet.
 */
export function byStatus(me: string | null) {
  return (a: MergeRequest, b: MergeRequest) => {
    const [first, second] = [statusOf(a, me), statusOf(b, me)];
    return (
      STATUSES.indexOf(first.status) - STATUSES.indexOf(second.status) ||
      Number(second.mine) - Number(first.mine) ||
      a.updatedAt.localeCompare(b.updatedAt)
    );
  };
}

/**
 * A draft's title without GitLab's "Draft:" in front: the status already
 * says it.
 */
export function titleOf(mergeRequest: MergeRequest): string {
  if (!mergeRequest.draft) return mergeRequest.title;
  const bare = mergeRequest.title
    .replace(/^\s*(\[(draft|wip)\]|\((draft|wip)\)|(draft|wip):?)\s*/i, "")
    .trim();
  return bare || mergeRequest.title;
}
