import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  CircleCheckIcon,
  ExternalLinkIcon,
  FileCodeIcon,
  MessageSquareIcon,
  SparklesIcon,
} from "lucide-react";

import type {
  AiNote,
  MergeRequestThread,
  PersonRef,
} from "@teamwise/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  Badge,
  Button,
  cn,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@teamwise/ui";

import { avatarSources } from "@/lib/avatars";
import { formatDateTime, plural, timeAgo } from "@/lib/format";
import {
  useAiStatus,
  useMergeRequestSummaryRuns,
  useSummariseMergeRequest,
} from "@/hooks/api/use-ai";
import { useMergeRequestComments } from "@/hooks/api/use-merge-requests";
import { useNaming } from "@/hooks/use-naming";
import { useShownReference } from "@/hooks/use-shown-reference";
import { AiNoteText } from "@/components/ai/ai-note";
import { WritingProgress } from "@/components/ai/writing-progress";
import { QueryError } from "@/components/layout/query-error";

export type PanelTab = "comments" | "summary";

/** The Merge Request a panel is about: enough to name it and to ask for it. */
export interface PanelTarget {
  gitlabProjectId: number;
  iid: number;
  /** e.g. "atlas/backend!318". */
  reference: string;
  title?: string;
  url: string | null;
}

export interface PanelRequest {
  target: PanelTarget;
  tab: PanelTab;
  /**
   * The lead asked for a summary: when none has been written yet, one is
   * started as the panel opens. An existing one is shown, never rewritten.
   */
  summarise?: boolean;
}

/** Runs listed before the rest are folded away. */
const RUNS_SHOWN = 3;

function Face({
  person,
  size,
}: {
  person: PersonRef | null;
  size: "xs" | "sm";
}) {
  return (
    <Avatar
      name={person?.name ?? "?"}
      src={person ? avatarSources({ gitlab: person.username }) : null}
      size={size}
    />
  );
}

/**
 * A comment as it was written. GitLab's Markdown is left alone apart from
 * `code`, which review comments lean on to name things.
 */
function CommentBody({ body }: { body: string }) {
  return (
    <p className="text-sm leading-6 wrap-anywhere whitespace-pre-wrap">
      {body.split(/(`[^`\n]+`)/g).map((part, index) =>
        part.length > 2 && part.startsWith("`") && part.endsWith("`") ? (
          <code
            key={index}
            className="bg-muted rounded-sm px-1 py-0.5 font-mono text-[0.9em]"
          >
            {part.slice(1, -1)}
          </code>
        ) : (
          part
        )
      )}
    </p>
  );
}

function Thread({ thread }: { thread: MergeRequestThread }) {
  const { position, resolved } = thread;
  return (
    <li className="rounded-md border">
      {position || resolved !== null ? (
        <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-t-md border-b px-3 py-1.5">
          {position ? (
            <span className="text-muted-foreground inline-flex min-w-0 items-center gap-1.5 font-mono text-xs">
              <FileCodeIcon aria-hidden className="size-3.5 shrink-0" />
              <span className="wrap-anywhere">
                {position.path}
                {position.line === null ? "" : `:${position.line}`}
              </span>
            </span>
          ) : (
            <span className="text-muted-foreground text-xs">
              On the whole change
            </span>
          )}
          {resolved === null ? null : (
            <Badge variant={resolved ? "success" : "warning"}>
              {resolved ? "Resolved" : "Unresolved"}
            </Badge>
          )}
        </div>
      ) : null}
      <ol className="divide-y">
        {thread.comments.map((comment) => (
          <li key={comment.id} className="flex gap-3 px-3 py-3">
            <Face person={comment.author} size="sm" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-sm font-medium">
                  {comment.author?.name ?? "Unknown"}
                </span>
                <time
                  dateTime={comment.createdAt}
                  title={formatDateTime(comment.createdAt)}
                  className="text-muted-foreground text-xs"
                >
                  {timeAgo(comment.createdAt)}
                </time>
              </div>
              <CommentBody body={comment.body} />
            </div>
          </li>
        ))}
      </ol>
    </li>
  );
}

function Lines() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

function Comments({ target }: { target: PanelTarget }) {
  const comments = useMergeRequestComments(target);
  if (comments.isError) {
    return (
      <QueryError
        error={comments.error}
        title="GitLab could not be asked for the comments"
        onRetry={() => void comments.refetch()}
      />
    );
  }
  if (!comments.data) return <Lines />;

  const { threads, more } = comments.data;
  if (threads.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nobody has commented on this Merge Request yet.
      </p>
    );
  }
  const unresolved = threads.filter(({ resolved }) => resolved === false);
  return (
    <div className="space-y-3">
      {unresolved.length > 0 ? (
        <p className="text-warning text-xs font-medium">
          {plural(unresolved.length, "thread")}{" "}
          {unresolved.length === 1 ? "is" : "are"} still unresolved.
        </p>
      ) : null}
      <ol className="space-y-3">
        {threads.map((thread) => (
          <Thread key={thread.id} thread={thread} />
        ))}
      </ol>
      {more ? (
        <p className="text-muted-foreground text-xs">
          These are the first {threads.length} threads. The rest are in GitLab.
        </p>
      ) : null}
    </div>
  );
}

function Summaries({
  target,
  autoStart,
}: {
  target: PanelTarget;
  autoStart: boolean;
}) {
  const { gitlabProjectId, iid } = target;
  const runs = useMergeRequestSummaryRuns(target);
  const summarise = useSummariseMergeRequest(target);
  const naming = useNaming();
  /** The run being read; null follows the latest. */
  const [picked, setPicked] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const write = (regenerate: boolean) => {
    // The one about to be written is the one to read when it is there.
    setPicked(null);
    summarise.ask(regenerate);
  };

  const none = runs.data?.length === 0;
  const started = useRef(false);
  const start = useEffectEvent(() => {
    summarise.ask(false);
  });
  useEffect(() => {
    if (!autoStart || !none || started.current) return;
    started.current = true;
    start();
  }, [autoStart, none, gitlabProjectId, iid]);

  if (runs.isError) {
    return (
      <QueryError
        error={runs.error}
        title="The summaries could not be read"
        onRetry={() => void runs.refetch()}
      />
    );
  }
  if (!runs.data) return <Lines />;

  // It goes on if the panel is closed, and is found here when it is opened
  // again; whoever opens it meanwhile on this copy of teamwise sees it too.
  const writing = summarise.isWriting ? (
    <WritingProgress
      writing={summarise.writing}
      starting="Asking for a summary"
    />
  ) : null;
  const failed = summarise.error ? (
    <QueryError
      error={new Error(summarise.error)}
      title="The summary could not be written"
      onRetry={() => {
        write(false);
      }}
    />
  ) : null;

  const [latest] = runs.data;
  if (!latest) {
    return (
      writing ??
      failed ?? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SparklesIcon />
            </EmptyMedia>
            <EmptyTitle>Not summarised yet</EmptyTitle>
            <EmptyDescription>
              A model reads the description and the changes, then writes what
              they do and where a reviewer should look closely. The summary is
              kept here for whoever opens this next.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              onClick={() => {
                write(false);
              }}
            >
              <SparklesIcon data-icon="inline-start" />
              Summarise with AI
            </Button>
          </EmptyContent>
        </Empty>
      )
    );
  }

  const shown: AiNote = runs.data.find(({ id }) => id === picked) ?? latest;
  const listed = showAll ? runs.data : runs.data.slice(0, RUNS_SHOWN);
  const when = timeAgo(latest.createdAt);

  return (
    <div className="space-y-5">
      {writing ??
        failed ??
        (latest.outdated ? (
          <Alert variant="warning">
            <SparklesIcon />
            <AlertTitle>New commits since the last summary</AlertTitle>
            <AlertDescription>
              <p>
                {naming(latest.ranBy, true)} summarised this {when}, before the
                latest commits were pushed.
              </p>
              <Button
                size="sm"
                className="mt-2"
                onClick={() => {
                  write(false);
                }}
              >
                <SparklesIcon data-icon="inline-start" />
                Summarise the new changes
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="inline-flex min-w-0 items-start gap-1.5 text-sm">
              <CircleCheckIcon
                aria-hidden
                className="text-success mt-0.5 size-4 shrink-0"
              />
              <span>
                Up to date. Nothing was pushed since {naming(latest.ranBy)}{" "}
                summarised it {when}.
              </span>
            </p>
            <Button
              variant="outline"
              size="sm"
              title="Asks the model for a second take on the same changes"
              onClick={() => {
                write(true);
              }}
            >
              Summarise again anyway
            </Button>
          </div>
        ))}

      {runs.data.length > 1 ? (
        <section className="space-y-2">
          <h3 className="text-muted-foreground text-xs font-medium">
            Summarised {runs.data.length} times
          </h3>
          <ol className="divide-y overflow-hidden rounded-md border">
            {listed.map((run) => (
              <li key={run.id}>
                <button
                  type="button"
                  aria-pressed={run.id === shown.id}
                  onClick={() => {
                    setPicked(run.id);
                  }}
                  className={cn(
                    "hover:bg-accent focus-visible:focus-ring flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm outline-none",
                    run.id === shown.id && "bg-accent"
                  )}
                >
                  <Face person={run.ranBy} size="xs" />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">
                      {naming(run.ranBy, true)}
                    </span>
                    <span className="text-muted-foreground">
                      {" · "}
                      <time
                        dateTime={run.createdAt}
                        title={formatDateTime(run.createdAt)}
                      >
                        {timeAgo(run.createdAt)}
                      </time>
                      {" · "}
                      {run.model}
                    </span>
                  </span>
                  <Badge variant={run.outdated ? "outline" : "success"}>
                    {run.outdated ? "Older commits" : "Latest commits"}
                  </Badge>
                </button>
              </li>
            ))}
          </ol>
          {runs.data.length > RUNS_SHOWN ? (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                setShowAll(!showAll);
              }}
            >
              {showAll
                ? "Show fewer"
                : `Show ${runs.data.length - RUNS_SHOWN} older`}
            </Button>
          ) : null}
        </section>
      ) : null}

      <AiNoteText
        key={shown.id}
        // Whether it is behind is said above, in terms of commits.
        note={{ ...shown, outdated: false }}
        askedBy={naming(shown.ranBy)}
      />
      <p className="text-muted-foreground border-t pt-3 text-xs">
        A model wrote this from the description and the changes. Read the
        changes before relying on it.
      </p>
    </div>
  );
}

function PanelContent({ request }: { request: PanelRequest }) {
  const { target } = request;
  const reference = useShownReference()(target.reference);
  const ai = useAiStatus();
  const withSummary = ai.data?.configured === true;
  const [tab, setTab] = useState<PanelTab>(request.tab);
  // Until the AI status is known the summary tab is not there to show.
  const current = tab === "summary" && !withSummary ? "comments" : tab;

  return (
    <>
      <SheetHeader className="pe-14">
        <SheetDescription className="font-mono text-xs">
          {reference}
        </SheetDescription>
        <SheetTitle className="text-pretty wrap-anywhere">
          {target.title ?? `Merge Request ${reference}`}
        </SheetTitle>
      </SheetHeader>
      <Tabs
        value={current}
        onValueChange={(value) => {
          setTab(value as PanelTab);
        }}
        className="min-h-0 flex-1 gap-0"
      >
        <TabsList variant="line" size="sm" className="px-4">
          <TabsTrigger value="comments">
            <MessageSquareIcon aria-hidden />
            Comments
          </TabsTrigger>
          {withSummary ? (
            <TabsTrigger value="summary">
              <SparklesIcon aria-hidden />
              AI summary
            </TabsTrigger>
          ) : null}
        </TabsList>
        <SheetBody className="py-4">
          <TabsContent value="comments">
            <Comments target={target} />
          </TabsContent>
          {withSummary ? (
            <TabsContent value="summary">
              <Summaries
                target={target}
                autoStart={request.summarise === true}
              />
            </TabsContent>
          ) : null}
        </SheetBody>
      </Tabs>
      {target.url ? (
        <SheetFooter className="flex-row border-t">
          <Button
            variant="outline"
            size="sm"
            render={<a href={target.url} target="_blank" rel="noreferrer" />}
          >
            <ExternalLinkIcon data-icon="inline-start" />
            Open in GitLab
          </Button>
        </SheetFooter>
      ) : null}
    </>
  );
}

/**
 * One Merge Request beside the list it came from: what people said on it,
 * and every AI summary written of it with who asked for each. It opens on
 * the tab that was asked for.
 */
export function MergeRequestPanel({
  request,
  onClose,
}: {
  /** Null: closed. */
  request: PanelRequest | null;
  onClose: () => void;
}) {
  // What it last showed stays while it slides shut.
  const [last, setLast] = useState(request);
  if (
    request &&
    (request.target.reference !== last?.target.reference ||
      request.tab !== last.tab ||
      request.summarise !== last.summarise)
  ) {
    setLast(request);
  }
  const shown = request ?? last;

  return (
    <Sheet
      open={request !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        {shown ? (
          <PanelContent
            key={`${shown.target.reference} ${shown.tab}`}
            request={shown}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
