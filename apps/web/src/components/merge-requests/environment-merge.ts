import { ArrowDownToLineIcon, ArrowUpFromLineIcon } from "lucide-react";

import type { EnvironmentMerge } from "@teamwise/contracts";

/**
 * How a merge of one Environment's branch into another is named and drawn.
 * Both are the merge itself: neither says what runs on the target.
 */
export const ENVIRONMENT_MERGE: Record<
  EnvironmentMerge,
  { label: string; icon: typeof ArrowUpFromLineIcon; explanation: string }
> = {
  deployment: {
    label: "Deployment",
    icon: ArrowUpFromLineIcon,
    explanation: "Merges a lower Environment's branch up into an upper one",
  },
  merge_down: {
    label: "Merge down",
    icon: ArrowDownToLineIcon,
    explanation: "Merges an upper Environment's branch down into a lower one",
  },
};
