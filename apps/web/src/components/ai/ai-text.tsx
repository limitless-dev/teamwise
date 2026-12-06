import { useMemo } from "react";
import Markdown, { type Components, type Options } from "react-markdown";
import remarkGfm from "remark-gfm";

import type { AiReference } from "@teamwise/contracts";
import {
  cn,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@teamwise/ui";

import { useShownReference } from "@/hooks/use-shown-reference";

import { referenceSplitter } from "./text";

/** As much of a Markdown tree as the pass below touches. */
type MarkdownNode = {
  type: string;
  value?: string;
  url?: string;
  title?: string | null;
  children?: Array<MarkdownNode>;
  data?: { hProperties?: Record<string, unknown> };
};

const text = (value: string): MarkdownNode => ({ type: "text", value });

/**
 * Two changes to what the model wrote, both inside its running text:
 * a reference teamwise knows becomes a link to it, and a line break stays a
 * line break, since a model that was not writing Markdown meant it as one.
 */
function withReferences(
  references: ReadonlyArray<AiReference>,
  shown: (reference: string) => string
) {
  const split = referenceSplitter(references);
  const visit = (node: MarkdownNode) => {
    // Inside a link the model wrote, the text is already a link.
    if (!node.children || node.type === "link") return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== "text" || child.value === undefined) {
        visit(child);
        return [child];
      }
      return split(child.value).flatMap((part): Array<MarkdownNode> => {
        if (typeof part !== "string") {
          return [
            {
              type: "link",
              url: part.url,
              title: part.title,
              // The model names a Merge Request the way GitLab does; the
              // screen shows it by its Repository's Title.
              children: [text(shown(part.text))],
              data: { hProperties: { dataReference: "" } },
            },
          ];
        }
        return part
          .split("\n")
          .flatMap((line, index) =>
            index === 0 ? [text(line)] : [{ type: "break" }, text(line)]
          );
      });
    });
  };
  return () => visit;
}

const LINK =
  "text-link hover:text-link-hover focus-visible:focus-ring rounded-sm underline-offset-4 outline-none";

/** An issue or Merge Request named in the text: its key, linked, titled. */
function ReferenceLink({
  href,
  title,
  children,
}: {
  href: string | undefined;
  title: string | undefined;
  children: React.ReactNode;
}) {
  const link = {
    href,
    target: "_blank",
    rel: "noreferrer",
    // A key is one word: it never breaks at its hyphen.
    className: cn(
      LINK,
      "font-mono text-[0.9em] font-medium whitespace-nowrap hover:underline"
    ),
  };
  if (!title) return <a {...link}>{children}</a>;
  return (
    <Tooltip>
      <TooltipTrigger render={<a {...link} />}>{children}</TooltipTrigger>
      <TooltipContent className="max-w-xs">{title}</TooltipContent>
    </Tooltip>
  );
}

// A note is a dozen lines, so every heading level is the same quiet label:
// the opening sentence is the one thing set larger than the rest.
const heading: Components["h2"] = ({ children }) => (
  <h4 className="text-heading mt-5 mb-1.5 text-sm font-semibold first:mt-0">
    {children}
  </h4>
);

const COMPONENTS: Components = {
  h1: heading,
  h2: heading,
  h3: heading,
  h4: heading,
  h5: heading,
  h6: heading,
  p: ({ children }) => <p className="my-2 first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => (
    <ul className="my-2 space-y-1.5 first:mt-0 last:mb-0">{children}</ul>
  ),
  ol: ({ children, start }) => (
    <ol
      start={start}
      className="marker:text-muted-foreground my-2 list-decimal space-y-1.5 ps-5 tabular-nums first:mt-0 last:mb-0"
    >
      {children}
    </ol>
  ),
  li: ({ children }) => <li>{children}</li>,
  strong: ({ children }) => (
    <strong className="text-heading font-semibold">{children}</strong>
  ),
  a: ({ node, href, title, children }) =>
    node?.properties.dataReference === undefined ? (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className={cn(LINK, "underline")}
      >
        {children}
      </a>
    ) : (
      <ReferenceLink href={href} title={title}>
        {children}
      </ReferenceLink>
    ),
  code: ({ children }) => (
    <code className="bg-muted rounded-sm px-1 py-0.5 font-mono text-[0.9em]">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="bg-muted my-2 overflow-x-auto rounded-md p-3 text-xs leading-normal [&>code]:bg-transparent [&>code]:p-0 [&>code]:text-[1em]">
      {children}
    </pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="text-muted-foreground my-2 border-s ps-3">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-4" />,
  table: ({ children }) => (
    <div className="my-3 overflow-hidden rounded-md border first:mt-0 last:mb-0">
      <Table>{children}</Table>
    </div>
  ),
  thead: ({ children }) => <TableHeader>{children}</TableHeader>,
  tbody: ({ children }) => <TableBody>{children}</TableBody>,
  tr: ({ children }) => <TableRow>{children}</TableRow>,
  th: ({ children, style }) => <TableHead style={style}>{children}</TableHead>,
  td: ({ children, style }) => <TableCell style={style}>{children}</TableCell>,
};

/**
 * Text a model wrote, set so it can be scanned. Teamwise asks every model
 * for the same shape (see SCANNABLE in the backend's AiService) and this
 * draws it: the opening sentence is the bottom line and stands out, each
 * group sits under a short heading, bullets carry one thing each, bold marks
 * what to act on, and an issue or Merge Request teamwise has collected is a
 * link. Text that keeps to none of that still reads as plain paragraphs.
 */
export function AiText({
  content,
  references,
  className,
}: {
  content: string;
  /** What the content names that can be opened in Jira or GitLab. */
  references: ReadonlyArray<AiReference>;
  className?: string;
}) {
  const shown = useShownReference();
  const plugins = useMemo(
    (): Options["remarkPlugins"] => [
      remarkGfm,
      withReferences(references, shown),
    ],
    [references, shown]
  );
  return (
    <div
      className={cn(
        "text-sm leading-relaxed break-words",
        // The opening sentence, when something follows it.
        "[&>p:first-child:not(:only-child)]:text-heading [&>p:first-child:not(:only-child)]:mb-3 [&>p:first-child:not(:only-child)]:text-base [&>p:first-child:not(:only-child)]:font-medium [&>p:first-child:not(:only-child)]:text-pretty",
        // Bullets: a dot for each thing, a dash for what hangs under it.
        "[&_ul>li]:relative [&_ul>li]:ps-4 [&_ul>li]:before:absolute [&_ul>li]:before:start-0.5 [&_ul>li]:before:top-[0.65em] [&_ul>li]:before:size-1.5 [&_ul>li]:before:rounded-full [&_ul>li]:before:bg-current [&_ul>li]:before:opacity-40",
        "[&_li>ul]:mt-1.5 [&_li>ul>li]:before:top-[0.8em] [&_li>ul>li]:before:h-px [&_li>ul>li]:before:w-2 [&_li>ul>li]:before:rounded-none",
        // A paragraph inside a bullet is the bullet's own text.
        "[&_li>p]:my-0",
        className
      )}
    >
      <Markdown
        remarkPlugins={plugins}
        components={COMPONENTS}
        disallowedElements={["img"]}
      >
        {content}
      </Markdown>
    </div>
  );
}
