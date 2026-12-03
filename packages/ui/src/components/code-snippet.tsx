"use client";

import * as React from "react";
import { CheckIcon, CopyIcon } from "lucide-react";

import { Button } from "@teamwise/ui/components/button";
import { cn } from "@teamwise/ui/lib/utils";

/**
 * DGA code snippet: code on a bordered white panel with a copy button. One
 * line by default; `multiline` keeps line breaks and puts the button at the
 * top of the code.
 */
function CodeSnippet({
  children,
  multiline = false,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  /** The code, which is also what the copy button copies. */
  children: string;
  multiline?: boolean;
}) {
  const [copied, setCopied] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    []
  );

  function copy() {
    void navigator.clipboard.writeText(children).then(() => {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setCopied(false);
      }, 2000);
    });
  }

  return (
    <div
      data-slot="code-snippet"
      className={cn(
        "bg-card text-foreground border-tag-border flex gap-6 overflow-hidden rounded-lg border p-6",
        multiline ? "items-start" : "items-center",
        className
      )}
      {...props}
    >
      {multiline ? (
        <pre className="min-w-0 flex-1 font-mono text-base font-medium break-words whitespace-pre-wrap">
          <code>{children}</code>
        </pre>
      ) : (
        <code className="min-w-0 flex-1 overflow-x-auto font-mono text-base whitespace-nowrap">
          {children}
        </code>
      )}
      <Button
        variant="ghost"
        size={multiline ? "icon" : "icon-sm"}
        className="-my-1 shrink-0"
        aria-label={copied ? "Copied" : "Copy"}
        onClick={copy}
      >
        {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </div>
  );
}

export { CodeSnippet };
