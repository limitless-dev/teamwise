import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@teamwise/ui/lib/utils";

// DGA inline alert: a white panel with an 8px bar down its leading edge in
// the status colour at 70%, and the icon in a 40px circle tinted to match.
const alertVariants = cva(
  "group/alert relative grid w-full gap-1 overflow-hidden rounded-md border bg-card px-6 py-4 text-start text-sm text-card-foreground before:absolute before:inset-y-0 before:start-0 before:w-2 before:opacity-70 not-has-data-[slot=alert-description]:items-center has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pe-18 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-3 *:[svg]:row-span-2 *:[svg]:rounded-full *:[svg]:p-2.5 *:[svg]:size-10",
  {
    variants: {
      variant: {
        default: "before:bg-pressed *:[svg]:bg-tag *:[svg]:text-paragraph",
        info: "before:bg-info-solid *:[svg]:bg-info-subtle *:[svg]:text-info",
        success:
          "before:bg-success-solid *:[svg]:bg-success-subtle *:[svg]:text-success",
        warning:
          "before:bg-warning-solid *:[svg]:bg-warning-subtle *:[svg]:text-warning",
        destructive:
          "before:bg-destructive-solid *:[svg]:bg-destructive-subtle *:[svg]:text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "text-heading [&_a]:hover:text-link-hover text-base leading-6 font-semibold group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3",
        className
      )}
      {...props}
    />
  );
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-paragraph [&_a]:hover:text-link-hover text-sm text-balance group-has-[>svg]/alert:col-start-2 md:text-pretty [&_a]:underline [&_a]:underline-offset-3 [&_p:not(:last-child)]:mb-4",
        className
      )}
      {...props}
    />
  );
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn("absolute end-3 top-2.5", className)}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription, AlertAction };
