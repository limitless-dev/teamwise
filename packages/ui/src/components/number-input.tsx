"use client";

import * as React from "react";
import { MinusIcon, PlusIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

type NumberInputProps = Omit<React.ComponentProps<"input">, "type">;

/**
 * DGA number input: the figure between a plus button at the start and a
 * minus button at the end, as Figma orders them. The buttons step the native
 * input and fire its input event, so a form library that registered the
 * input hears the change as if it had been typed.
 */
function NumberInput({
  className,
  ref,
  disabled,
  readOnly,
  ...props
}: NumberInputProps) {
  const inner = React.useRef<HTMLInputElement | null>(null);
  const setRef = React.useCallback(
    (node: HTMLInputElement | null) => {
      inner.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref]
  );

  function step(direction: 1 | -1) {
    const input = inner.current;
    if (!input) return;
    if (direction === 1) input.stepUp();
    else input.stepDown();
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  const locked = disabled || readOnly;
  const button =
    "bg-secondary text-foreground hover:bg-secondary-hover active:bg-border disabled:text-disabled-foreground flex h-full w-14 shrink-0 items-center justify-center transition-colors outline-none disabled:pointer-events-none [&_svg]:size-5";

  return (
    <div
      data-slot="number-input"
      className={cn(
        "border-input bg-card hover:border-input-hover has-aria-invalid:border-destructive has-[input:disabled]:border-border has-[input:read-only]:border-border after:bg-input-focus has-aria-invalid:after:bg-destructive relative flex h-10 w-[183px] overflow-hidden rounded-sm border transition-[border-color,box-shadow] after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:opacity-0 focus-within:shadow-md focus-within:after:opacity-100",
        className
      )}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Increase"
        disabled={locked}
        className={button}
        onClick={() => {
          step(1);
        }}
      >
        <PlusIcon aria-hidden />
      </button>
      <input
        ref={setRef}
        type="number"
        inputMode="numeric"
        data-slot="number-input-field"
        disabled={disabled}
        readOnly={readOnly}
        className="text-foreground placeholder:text-muted-foreground disabled:text-disabled-foreground w-full min-w-0 flex-1 [appearance:textfield] bg-transparent px-2 text-start text-base tabular-nums outline-none disabled:cursor-not-allowed [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        {...props}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Decrease"
        disabled={locked}
        className={button}
        onClick={() => {
          step(-1);
        }}
      >
        <MinusIcon aria-hidden />
      </button>
    </div>
  );
}

export { NumberInput };
export type { NumberInputProps };
