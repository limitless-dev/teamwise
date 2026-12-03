import type { CheckStatus } from "@teamwise/contracts";
import { cn } from "@teamwise/ui";

import { STATUS_META } from "./status-meta";

export function StatusIcon({
  status,
  className,
}: {
  status: CheckStatus;
  className?: string;
}) {
  const meta = STATUS_META[status];
  return (
    <meta.icon
      aria-label={meta.label}
      className={cn("size-4 shrink-0", meta.className, className)}
    />
  );
}
