import {
  AtSignIcon,
  BanIcon,
  CircleUserRoundIcon,
  CircleXIcon,
  GitMergeIcon,
  GitPullRequestArrowIcon,
  HourglassIcon,
  ListTodoIcon,
  ShieldAlertIcon,
  TimerOffIcon,
  UserRoundXIcon,
} from "lucide-react";

import type { AttentionKind } from "@teamwise/contracts";

/** How each kind of attention item is named and drawn. */
export const KIND_META: Record<
  AttentionKind,
  { label: string; icon: typeof AtSignIcon; className: string }
> = {
  review_requested: {
    label: "Review requested",
    icon: GitPullRequestArrowIcon,
    className: "text-info",
  },
  mention: {
    label: "Mention",
    icon: AtSignIcon,
    className: "text-tertiary",
  },
  todo: {
    label: "To-do",
    icon: ListTodoIcon,
    className: "text-muted-foreground",
  },
  assigned_issue: {
    label: "Assigned to you",
    icon: CircleUserRoundIcon,
    className: "text-muted-foreground",
  },
  my_merge_request: {
    label: "Your Merge Request",
    icon: GitMergeIcon,
    className: "text-warning",
  },
  pipeline_failed: {
    label: "Pipeline failed",
    icon: CircleXIcon,
    className: "text-destructive",
  },
  stale_merge_request: {
    label: "Stale Merge Request",
    icon: HourglassIcon,
    className: "text-warning",
  },
  stalled_issue: {
    label: "Stalled",
    icon: TimerOffIcon,
    className: "text-warning",
  },
  blocked_issue: {
    label: "Blocked",
    icon: BanIcon,
    className: "text-destructive",
  },
  unassigned_issue: {
    label: "Unassigned",
    icon: UserRoundXIcon,
    className: "text-muted-foreground",
  },
  vulnerability: {
    label: "Vulnerabilities",
    icon: ShieldAlertIcon,
    className: "text-destructive",
  },
};
