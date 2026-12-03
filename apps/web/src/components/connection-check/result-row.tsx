import type { ReactNode } from "react";

import type { ConnectionCheckResult } from "@teamwise/contracts";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@teamwise/ui";

import { formatDuration } from "@/lib/format";

import { StatusIcon } from "./status";

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[7rem_1fr]">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/**
 * One check. The line shows what was tested and what was found; opening it
 * shows the evidence and what to do. Rows that need attention start open.
 */
export function ResultRow({ result }: { result: ConnectionCheckResult }) {
  const needsAttention = result.status === "warn" || result.status === "fail";
  return (
    <AccordionItem defaultOpen={needsAttention}>
      <AccordionTrigger className="items-start gap-3 rounded-sm px-3 py-2.5 font-normal [&>[data-slot=accordion-chevron]]:mt-1">
        <StatusIcon status={result.status} className="mt-0.5" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{result.label}</span>
          <span className="text-muted-foreground block text-sm text-pretty">
            {result.summary}
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="p-0 text-sm">
        <dl className="text-foreground ms-10 me-3 mb-3 space-y-1.5 border-s ps-4 text-sm">
          {result.hint ? <Fact term="What to do">{result.hint}</Fact> : null}
          {result.detail ? <Fact term="Details">{result.detail}</Fact> : null}
          <Fact term="Needed for">{result.neededFor}</Fact>
          {result.endpoint ? (
            <Fact term="Request">
              <code className="font-mono text-xs break-all">
                {result.endpoint}
              </code>
              {result.httpStatus ? (
                <span className="text-muted-foreground">
                  {" "}
                  answered {result.httpStatus}
                </span>
              ) : null}
            </Fact>
          ) : null}
          {result.failureKind ? (
            <Fact term="Reason code">
              <code className="font-mono text-xs">{result.failureKind}</code>
            </Fact>
          ) : null}
          {result.status === "skipped" ? null : (
            <Fact term="Took">{formatDuration(result.durationMs)}</Fact>
          )}
        </dl>
      </AccordionContent>
    </AccordionItem>
  );
}
