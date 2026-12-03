import type * as React from "react";
import { CheckIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

type StepState = "completed" | "current" | "upcoming";

const STATE_LABEL: Record<StepState, string> = {
  completed: "Completed",
  current: "Current",
  upcoming: "Not started",
};

/**
 * DGA progress indicator, laid out top to bottom: numbered circles joined by
 * a line. A completed step is filled, the current one outlined in the brand
 * colour, and the ones after it grey.
 */
function Stepper({ className, ...props }: React.ComponentProps<"ol">) {
  return (
    <ol
      data-slot="stepper"
      className={cn("flex flex-col", className)}
      {...props}
    />
  );
}

function StepperStep({
  state,
  number,
  className,
  children,
  ...props
}: React.ComponentProps<"li"> & {
  state: StepState;
  /** The step's place in the sequence, from 1. */
  number: number;
}) {
  return (
    <li
      data-slot="stepper-step"
      data-state={state}
      className={cn("group/step relative flex gap-2 pb-6 last:pb-0", className)}
      {...props}
    >
      <span
        data-slot="stepper-marker"
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full border-2 text-base font-medium",
          state === "completed" &&
            "border-primary bg-primary text-primary-foreground",
          state === "current" && "border-primary text-link",
          state === "upcoming" && "border-border text-border"
        )}
      >
        {state === "completed" ? (
          <CheckIcon aria-hidden className="size-4" />
        ) : (
          <span aria-hidden>{number}</span>
        )}
        <span className="sr-only">
          Step {number}, {STATE_LABEL[state]}:
        </span>
      </span>
      <span
        aria-hidden
        data-slot="stepper-connector"
        className={cn(
          "absolute start-[15px] top-8 bottom-0 w-0.5 group-last/step:hidden",
          state === "completed" ? "bg-primary" : "bg-border"
        )}
      />
      <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-2 pt-1">
        {children}
      </div>
    </li>
  );
}

function StepperContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="stepper-content"
      className={cn("flex min-w-0 flex-1 flex-col gap-1", className)}
      {...props}
    />
  );
}

function StepperTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="stepper-title"
      className={cn(
        "text-heading group-data-[state=upcoming]/step:text-muted-foreground text-base font-normal group-data-[state=current]/step:font-medium",
        className
      )}
      {...props}
    />
  );
}

function StepperDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="stepper-description"
      className={cn(
        "text-paragraph group-data-[state=upcoming]/step:text-muted-foreground text-sm text-pretty",
        className
      )}
      {...props}
    />
  );
}

export {
  Stepper,
  StepperStep,
  StepperContent,
  StepperTitle,
  StepperDescription,
};
export type { StepState };
