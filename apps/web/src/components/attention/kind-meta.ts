import type { AttentionKind, AttentionPriority } from "@teamwise/contracts";
import type { StatusTagProps } from "@teamwise/ui";

type Tone = NonNullable<StatusTagProps["tone"]>;

/**
 * How each kind of attention item is named, and its colour family, so a
 * reason can be told from the others without reading it: red is broken or
 * blocked, amber is slowing down, blue is someone asking the lead, grey is
 * the lead's own list.
 */
export const KIND_META: Record<AttentionKind, { label: string; tone: Tone }> = {
  review_requested: { label: "Review requested", tone: "info" },
  mention: { label: "Mention", tone: "info" },
  todo: { label: "To-do", tone: "neutral" },
  assigned_issue: { label: "Assigned to you", tone: "neutral" },
  my_merge_request: { label: "Cannot merge", tone: "warning" },
  pipeline_failed: { label: "Pipeline failed", tone: "destructive" },
  stale_merge_request: { label: "Stale", tone: "warning" },
  stalled_issue: { label: "Stalled", tone: "warning" },
  blocked_issue: { label: "Blocked", tone: "destructive" },
  unassigned_issue: { label: "Unassigned", tone: "neutral" },
  vulnerability: { label: "Vulnerabilities", tone: "destructive" },
  orphaned_area: { label: "Nobody knows it", tone: "warning" },
};

/** The three lanes of the attention list, most pressing first. */
export const PRIORITIES: Array<AttentionPriority> = ["first", "next", "later"];

/** How each priority is named, and the rule that puts an item there. */
export const PRIORITY_META: Record<
  AttentionPriority,
  {
    label: string;
    rule: string;
    /** Said in place of the list when the lane has nothing. */
    none: string;
    badge: "destructive" | "warning" | "secondary";
  }
> = {
  first: {
    label: "Do first",
    rule: "Someone is waiting on you, or something is broken or blocked.",
    none: "Nobody is waiting on you, and nothing is broken or blocked.",
    badge: "destructive",
  },
  next: {
    label: "Do next",
    rule: "Work that is slowing down, and yours that is pressing.",
    none: "Nothing is slowing down.",
    badge: "warning",
  },
  later: {
    label: "Can wait",
    rule: "Yours, with nobody waiting and no date close.",
    none: "Nothing is parked here.",
    badge: "secondary",
  },
};
