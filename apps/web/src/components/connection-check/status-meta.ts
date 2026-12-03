import {
  CircleCheckIcon,
  CircleMinusIcon,
  CircleXIcon,
  TriangleAlertIcon,
} from "lucide-react";

import type { CheckStatus, CheckSystem } from "@teamwise/contracts";

export const STATUS_META: Record<
  CheckStatus,
  { label: string; icon: typeof CircleCheckIcon; className: string }
> = {
  pass: {
    label: "Passed",
    icon: CircleCheckIcon,
    className: "text-success",
  },
  warn: {
    label: "Needs attention",
    icon: TriangleAlertIcon,
    className: "text-warning",
  },
  fail: {
    label: "Failed",
    icon: CircleXIcon,
    className: "text-destructive",
  },
  skipped: {
    label: "Skipped",
    icon: CircleMinusIcon,
    className: "text-muted-foreground",
  },
};

export const STATUS_ORDER: Array<CheckStatus> = [
  "fail",
  "warn",
  "pass",
  "skipped",
];

export const SYSTEM_LABELS: Record<CheckSystem, string> = {
  infrastructure: "Teamwise itself",
  jira: "Jira",
  gitlab: "GitLab",
  llm: "LLM gateway",
};

export const SYSTEM_ORDER: Array<CheckSystem> = [
  "infrastructure",
  "jira",
  "gitlab",
  "llm",
];
