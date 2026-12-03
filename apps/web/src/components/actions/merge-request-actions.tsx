import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckIcon,
  ExternalLinkIcon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  RefreshCwIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { toast } from "sonner";

import type { ActionTarget, AiNote } from "@teamwise/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Skeleton,
  Textarea,
} from "@teamwise/ui";

import { apiClient, errorMessage } from "@/lib/api/client";
import {
  useApproveMergeRequest,
  useCommentOnMergeRequest,
  useMergeRequestOptions,
} from "@/hooks/api/use-actions";
import { useAiStatus, useSummariseMergeRequest } from "@/hooks/api/use-ai";
import { useIdentity } from "@/hooks/api/use-app-info";
import { AiNoteText } from "@/components/ai/ai-note";
import { PipelineStatus } from "@/components/dashboard/markers";
import { FormError, FormField } from "@/components/form-field";
import { QueryError } from "@/components/layout/query-error";

import { AiDraftHelper, SendPreview } from "./parts";

type MergeRequestTarget = Extract<ActionTarget, { type: "merge_request" }>;
type MergeRequestAction = "approve" | "comment" | "summary";

const READ_ONLY_TOKEN =
  "The GitLab token in .env can read but not write. Approving and commenting need a token with the api scope.";

function ApproveOrComment({
  target,
  action,
  onDone,
}: {
  target: MergeRequestTarget;
  action: "approve" | "comment";
  onDone: () => void;
}) {
  const options = useMergeRequestOptions(target);
  const identity = useIdentity();
  const approve = useApproveMergeRequest();
  const comment = useCommentOnMergeRequest();
  const [previewing, setPreviewing] = useState(action === "approve");
  const [body, setBody] = useState("");

  const me =
    identity.data?.gitlab.status === "ok"
      ? identity.data.gitlab.displayName
      : null;
  const mr = options.data;
  const sending = approve.isPending || comment.isPending;
  const failure = approve.error ?? comment.error;
  const blocked =
    !mr ||
    !mr.canWrite ||
    mr.state !== "opened" ||
    (action === "approve" && mr.approvedByMe);

  const send = () => {
    if (action === "approve") {
      approve.mutate(target, {
        onSuccess: () => {
          toast.success(`Approved ${target.reference}`);
          onDone();
        },
      });
    } else {
      comment.mutate(
        { ...target, body: { body } },
        {
          onSuccess: () => {
            toast.success(`Comment posted on ${target.reference}`);
            onDone();
          },
        }
      );
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {action === "approve" ? "Approve" : "Comment on"} {target.reference}
        </DialogTitle>
        <DialogDescription>
          {mr ? mr.title : "Reading the Merge Request from GitLab…"}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {options.isError ? (
          <QueryError
            error={options.error}
            title="GitLab could not be asked about this Merge Request"
            onRetry={() => void options.refetch()}
          />
        ) : !mr ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <div className="space-y-3">
            {!mr.canWrite ? (
              <Alert variant="warning">
                <TriangleAlertIcon />
                <AlertTitle>This token cannot write</AlertTitle>
                <AlertDescription>{READ_ONLY_TOKEN}</AlertDescription>
              </Alert>
            ) : null}

            {action === "approve" ? (
              <>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Pipeline</dt>
                  <dd>
                    <PipelineStatus status={mr.pipelineStatus} />
                  </dd>
                  <dt className="text-muted-foreground">Conflicts</dt>
                  <dd>
                    {mr.hasConflicts ? "Has conflicts with its target" : "None"}
                  </dd>
                  <dt className="text-muted-foreground">Approved by</dt>
                  <dd>
                    {mr.approvedBy.length > 0
                      ? mr.approvedBy.join(", ")
                      : "Nobody yet"}
                  </dd>
                  {mr.draft ? (
                    <>
                      <dt className="text-muted-foreground">State</dt>
                      <dd>Still a draft</dd>
                    </>
                  ) : null}
                </dl>
                {mr.approvedByMe ? (
                  <p className="text-sm">You have already approved this.</p>
                ) : mr.state !== "opened" ? (
                  <p className="text-sm">
                    It is {mr.state}, so it can no longer be approved.
                  </p>
                ) : (
                  <SendPreview
                    heading={`Your approval will be recorded on ${target.reference}`}
                    sender={me}
                  />
                )}
              </>
            ) : previewing ? (
              <SendPreview
                heading={`This comment will be posted on ${target.reference}`}
                sender={me}
              >
                {body}
              </SendPreview>
            ) : (
              <>
                <FormField id="mr-comment" label="Comment">
                  <Textarea
                    id="mr-comment"
                    rows={6}
                    value={body}
                    autoFocus
                    onChange={(event) => {
                      setBody(event.target.value);
                    }}
                  />
                </FormField>
                <AiDraftHelper target={target} onDraft={setBody} />
              </>
            )}
            <FormError message={failure ? errorMessage(failure) : undefined} />
          </div>
        )}
      </DialogBody>
      <DialogFooter
        showCloseButton={action === "approve" || !previewing}
        closeLabel="Cancel"
      >
        {action === "comment" && previewing ? (
          <Button
            variant="outline"
            disabled={sending}
            onClick={() => {
              setPreviewing(false);
            }}
          >
            Back
          </Button>
        ) : null}
        {previewing ? (
          <Button disabled={blocked || sending} onClick={send}>
            {action === "approve" ? "Approve" : "Post comment"}
          </Button>
        ) : (
          <Button
            disabled={blocked || body.trim().length === 0}
            onClick={() => {
              setPreviewing(true);
            }}
          >
            Preview
          </Button>
        )}
      </DialogFooter>
    </>
  );
}

function Summary({ target }: { target: MergeRequestTarget }) {
  const { gitlabProjectId, iid } = target;
  // Asking twice for the same revision returns the kept summary, so this
  // reads like a query even though the first call makes the model write.
  const summary = useQuery({
    queryKey: ["ai", "merge-request-summary", gitlabProjectId, iid],
    queryFn: async () =>
      (
        await apiClient.post<{ note: AiNote }>("/ai/merge-request-summary", {
          gitlabProjectId,
          iid,
        })
      ).data.note,
    staleTime: 60_000,
    retry: false,
  });
  const rewrite = useSummariseMergeRequest();
  const note = rewrite.data ?? summary.data;
  const error = rewrite.error ?? summary.error;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Summary of {target.reference}</DialogTitle>
        <DialogDescription>
          Written by a model from the Merge Request&apos;s description and
          changes. Read the changes before relying on it.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {error ? (
          <QueryError
            error={error}
            title="The summary could not be written"
            onRetry={() => void summary.refetch()}
          />
        ) : !note || rewrite.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : (
          <AiNoteText note={note} />
        )}
      </DialogBody>
      <DialogFooter showCloseButton>
        <Button
          variant="outline"
          disabled={!note || rewrite.isPending}
          onClick={() => {
            rewrite.mutate({ gitlabProjectId, iid, regenerate: true });
          }}
        >
          <RefreshCwIcon data-icon="inline-start" />
          Write it again
        </Button>
      </DialogFooter>
    </>
  );
}

/** The actions a lead can take on a Merge Request without leaving teamwise. */
export function MergeRequestActionsMenu({
  target,
  url,
}: {
  target: MergeRequestTarget;
  url: string | null;
}) {
  const ai = useAiStatus();
  const [action, setAction] = useState<MergeRequestAction | null>(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${target.reference}`}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            onClick={() => {
              setAction("approve");
            }}
          >
            <CheckIcon />
            Approve
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              setAction("comment");
            }}
          >
            <MessageSquareIcon />
            Comment
          </DropdownMenuItem>
          {ai.data?.configured ? (
            <DropdownMenuItem
              onClick={() => {
                setAction("summary");
              }}
            >
              <SparklesIcon />
              Summarise with AI
            </DropdownMenuItem>
          ) : null}
          {url ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                render={<a href={url} target="_blank" rel="noreferrer" />}
              >
                <ExternalLinkIcon />
                Open in GitLab
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={action !== null}
        onOpenChange={(next) => {
          if (!next) setAction(null);
        }}
      >
        <DialogContent>
          {action === null ? null : action === "summary" ? (
            <Summary target={target} />
          ) : (
            <ApproveOrComment
              key={action}
              target={target}
              action={action}
              onDone={() => {
                setAction(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
