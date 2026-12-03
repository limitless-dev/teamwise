"use client";

import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
import { cva, type VariantProps } from "class-variance-authority";
import { ChevronDownIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

/**
 * DGA accordion. Items open independently of one another, so each is its own
 * collapsible; `Accordion` only draws the dividers between them.
 */
function Accordion({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="accordion"
      className={cn("divide-y border-y", className)}
      {...props}
    />
  );
}

function AccordionItem({ ...props }: CollapsiblePrimitive.Root.Props) {
  return <CollapsiblePrimitive.Root data-slot="accordion-item" {...props} />;
}

const accordionTriggerVariants = cva(
  "group/accordion-trigger text-foreground hover:bg-accent active:bg-pressed disabled:text-disabled-foreground focus-visible:focus-ring-inset flex w-full cursor-pointer items-center gap-4 px-4 text-start text-base font-semibold transition-colors outline-none disabled:pointer-events-none",
  {
    variants: {
      size: {
        sm: "py-2",
        default: "py-3",
        lg: "py-4",
      },
    },
    defaultVariants: { size: "default" },
  }
);

function AccordionTrigger({
  className,
  size = "default",
  chevron = "trailing",
  children,
  ...props
}: CollapsiblePrimitive.Trigger.Props &
  VariantProps<typeof accordionTriggerVariants> & {
    /** Which end the chevron sits at. */
    chevron?: "leading" | "trailing";
  }) {
  const icon = (
    <ChevronDownIcon
      aria-hidden
      data-slot="accordion-chevron"
      className="text-foreground size-4 shrink-0 transition-transform duration-300 group-data-[panel-open]/accordion-trigger:rotate-180"
    />
  );
  return (
    <CollapsiblePrimitive.Trigger
      data-slot="accordion-trigger"
      className={cn(accordionTriggerVariants({ size }), className)}
      {...props}
    >
      {chevron === "leading" ? icon : null}
      {children}
      {chevron === "trailing" ? icon : null}
    </CollapsiblePrimitive.Trigger>
  );
}

function AccordionContent({
  className,
  children,
  ...props
}: CollapsiblePrimitive.Panel.Props) {
  return (
    <CollapsiblePrimitive.Panel
      data-slot="accordion-content"
      className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-300 ease-in-out data-ending-style:h-0 data-starting-style:h-0"
      {...props}
    >
      <div
        className={cn(
          "text-paragraph ps-4 pe-12 pt-2 pb-6 text-base",
          className
        )}
      >
        {children}
      </div>
    </CollapsiblePrimitive.Panel>
  );
}

export {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
  accordionTriggerVariants,
};
