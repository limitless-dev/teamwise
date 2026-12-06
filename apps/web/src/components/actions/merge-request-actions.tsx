import { useState } from "react";
import {
  CheckIcon,
  ExternalLinkIcon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { toast } from "sonner";

import type { ActionTarget } from "@teamwise/contracts";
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

import { errorMessage } from "@/lib/api/client";
import {
  useApproveMergeRequest,
  useCommentOnMergeRequest,
  useMergeRequestOptions,
} from "@/hooks/api/use-actions";
import { useAiStatus } from "@/hooks/api/use-ai";
import { useIdentity } from "@/hooks/api/use-app-info";
import { useShownReference } from "@/hooks/use-shown-reference";
import { PipelineStatus } from "@/components/dashboard/markers";
import { FormError, FormField } from "@/components/form-field";
import { QueryError } from "@/components/layout/query-error";
import { MergeRequestPanel } from "@/components/merge-requests/merge-request-panel";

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
  // On the screen the Merge Request goes by its Repository's Title; GitLab
  // is still told which one by `target`.
  const reference = useShownReference()(target.reference);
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
          toast.success(`Approved ${reference}`);
          onDone();
        },
      });
    } else {
      comment.mutate(
        { ...target, body: { body } },
        {
          onSuccess: () => {
            toast.success(`Comment posted on ${reference}`);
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
          {action === "approve" ? "Approve" : "Comment on"} {reference}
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
                    heading={`Your approval will be recorded on ${reference}`}
                    sender={me}
                  />
                )}
              </>
            ) : previewing ? (
              <SendPreview
                heading={`This comment will be posted on ${reference}`}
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

/**
 * The actions a lead can take on a Merge Request without leaving teamwise.
 * A list that shows the Merge Request's panel itself passes `onSummary`;
 * elsewhere the menu opens the panel on its own.
 */
export function MergeRequestActionsMenu({
  target,
  url,
  onSummary,
}: {
  target: MergeRequestTarget;
  url: string | null;
  onSummary?: () => void;
}) {
  const ai = useAiStatus();
  const reference = useShownReference()(target.reference);
  const [action, setAction] = useState<MergeRequestAction | null>(null);
  const writing = action === "approve" || action === "comment" ? action : null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${reference}`}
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
                if (onSummary) onSummary();
                else setAction("summary");
              }}
            >
              <SparklesIcon />
              AI summary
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
        open={writing !== null}
        onOpenChange={(next) => {
          if (!next) setAction(null);
        }}
      >
        <DialogContent>
          {writing === null ? null : (
            <ApproveOrComment
              key={writing}
              target={target}
              action={writing}
              onDone={() => {
                setAction(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      {onSummary ? null : (
        <MergeRequestPanel
          request={
            action === "summary"
              ? { target: { ...target, url }, tab: "summary", summarise: true }
              : null
          }
          onClose={() => {
            setAction(null);
          }}
        />
      )}
    </>
  );
}
