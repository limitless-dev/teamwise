import type * as React from "react";

import { cn } from "@teamwise/ui/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "border-input bg-card text-foreground placeholder:text-muted-foreground hover:border-input-hover focus-visible:border-input aria-invalid:border-destructive read-only:border-border disabled:border-border disabled:text-disabled-foreground disabled:placeholder:text-disabled-foreground flex field-sizing-content min-h-20 w-full rounded-sm border px-4 py-3 text-base transition-[border-color,box-shadow] outline-none read-only:shadow-none focus-visible:shadow-[inset_0_-2px_0_0_var(--input-focus),var(--shadow-md)] disabled:cursor-not-allowed disabled:shadow-none aria-invalid:focus-visible:shadow-[inset_0_-2px_0_0_var(--destructive),var(--shadow-md)]",
        className
      )}
      {...props}
    />
  );
}

export { Textarea };
