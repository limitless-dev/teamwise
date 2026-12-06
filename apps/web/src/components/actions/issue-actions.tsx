import { useState, type ReactNode } from "react";
import {
  ArrowRightLeftIcon,
  ExternalLinkIcon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  UserRoundIcon,
} from "lucide-react";
import { toast } from "sonner";

import {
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
  SelectInput,
  Skeleton,
  Textarea,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import {
  useAssignIssue,
  useCommentOnIssue,
  useIssueOptions,
  useTransitionIssue,
} from "@/hooks/api/use-actions";
import { useIdentity } from "@/hooks/api/use-app-info";
import { useMembers } from "@/hooks/api/use-members";
import { FormError, FormField } from "@/components/form-field";
import { QueryError } from "@/components/layout/query-error";

import { AiDraftHelper, SendPreview } from "./parts";

type IssueAction = "comment" | "transition" | "assign";

const TITLES: Record<IssueAction, string> = {
  comment: "Comment on",
  transition: "Change the status of",
  assign: "Reassign",
};
const CONFIRM: Record<IssueAction, string> = {
  comment: "Post comment",
  transition: "Change status",
  assign: "Reassign",
};

const UNASSIGNED = "";

/** The form inside the dialog: mounted fresh each time the dialog opens. */
function IssueActionForm({
  issueKey,
  action,
  onDone,
}: {
  issueKey: string;
  action: IssueAction;
  onDone: () => void;
}) {
  const options = useIssueOptions(issueKey);
  const members = useMembers();
  const identity = useIdentity();
  const comment = useCommentOnIssue();
  const transition = useTransitionIssue();
  const assign = useAssignIssue();

  const [previewing, setPreviewing] = useState(false);
  const [body, setBody] = useState("");
  const [transitionId, setTransitionId] = useState("");
  const [memberId, setMemberId] = useState(UNASSIGNED);

  const me =
    identity.data?.jira.status === "ok" ? identity.data.jira.displayName : null;
  const issue = options.data;
  const chosenTransition = issue?.transitions.find(
    (candidate) => candidate.id === transitionId
  );
  const assignable = (members.data ?? []).filter(
    (member) => member.jiraUsername
  );
  const chosenMember = assignable.find((member) => member.id === memberId);

  const ready =
    action === "comment"
      ? body.trim().length > 0
      : action === "transition"
        ? Boolean(chosenTransition)
        : true;
  const sending = comment.isPending || transition.isPending || assign.isPending;
  const failure = comment.error ?? transition.error ?? assign.error;

  const send = () => {
    const finish = (message: string) => ({
      onSuccess: () => {
        toast.success(message);
        onDone();
      },
    });
    if (action === "comment") {
      comment.mutate(
        { issueKey, body: { body } },
        finish(`Comment posted on ${issueKey}`)
      );
    } else if (action === "transition" && chosenTransition) {
      transition.mutate(
        {
          issueKey,
          body: {
            transitionId: chosenTransition.id,
            toStatus: chosenTransition.toStatus,
          },
        },
        finish(`${issueKey} moved to ${chosenTransition.toStatus}`)
      );
    } else if (action === "assign") {
      assign.mutate(
        { issueKey, body: { memberId: chosenMember?.id ?? null } },
        finish(
          chosenMember
            ? `${issueKey} assigned to ${chosenMember.displayName}`
            : `${issueKey} left unassigned`
        )
      );
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {TITLES[action]} {issueKey}
        </DialogTitle>
        <DialogDescription>
          {issue
            ? `${issue.summary}. ${issue.status ?? "No status"}, ${issue.assignee ? `assigned to ${issue.assignee}` : "unassigned"}.`
            : "Reading the issue from Jira…"}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {options.isError ? (
          <QueryError
            error={options.error}
            title="Jira could not be asked about this issue"
            onRetry={() => void options.refetch()}
          />
        ) : !issue ? (
          <Skeleton className="h-24 w-full" />
        ) : previewing ? (
          <div className="space-y-3">
            {action === "comment" ? (
              <SendPreview
                heading={`This comment will be posted on ${issueKey}`}
                sender={me}
              >
                {body}
              </SendPreview>
            ) : action === "transition" ? (
              <SendPreview
                heading={`${issueKey} will move from ${issue.status ?? "its current status"} to ${chosenTransition?.toStatus}`}
                sender={me}
              />
            ) : (
              <SendPreview
                heading={
                  chosenMember
                    ? `${issueKey} will be assigned to ${chosenMember.displayName} (${chosenMember.jiraUsername}), instead of ${issue.assignee ?? "nobody"}`
                    : `${issueKey} will be left with no assignee, instead of ${issue.assignee ?? "nobody"}`
                }
                sender={me}
              />
            )}
            <FormError message={failure ? errorMessage(failure) : undefined} />
          </div>
        ) : action === "comment" ? (
          <div className="space-y-3">
            <FormField id="issue-comment" label="Comment">
              <Textarea
                id="issue-comment"
                rows={6}
                value={body}
                autoFocus
                onChange={(event) => {
                  setBody(event.target.value);
                }}
              />
            </FormField>
            <AiDraftHelper
              target={{ type: "jira_issue", issueKey }}
              onDraft={setBody}
            />
          </div>
        ) : action === "transition" ? (
          issue.transitions.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Jira offers you no status change for this issue right now.
            </p>
          ) : (
            <FormField
              id="issue-transition"
              label="New status"
              description={`Now: ${issue.status ?? "unknown"}. Only the changes Jira allows you from here are listed.`}
            >
              <SelectInput
                id="issue-transition"
                className="w-full"
                placeholder="Choose…"
                value={transitionId}
                onValueChange={setTransitionId}
                options={issue.transitions.map((candidate) => ({
                  value: candidate.id,
                  label:
                    candidate.name === candidate.toStatus
                      ? candidate.toStatus
                      : `${candidate.toStatus} (${candidate.name})`,
                }))}
              />
            </FormField>
          )
        ) : (
          <FormField
            id="issue-assignee"
            label="Assign to"
            description="Members with a Jira username are listed. Add others under Settings > Members."
          >
            <SelectInput
              id="issue-assignee"
              className="w-full"
              value={memberId}
              onValueChange={setMemberId}
              options={[
                { value: UNASSIGNED, label: "Nobody (leave unassigned)" },
                ...assignable.map((member) => ({
                  value: member.id,
                  label: member.displayName,
                })),
              ]}
            />
          </FormField>
        )}
      </DialogBody>
      <DialogFooter showCloseButton={!previewing} closeLabel="Cancel">
        {previewing ? (
          <>
            <Button
              variant="outline"
              disabled={sending}
              onClick={() => {
                setPreviewing(false);
              }}
            >
              Back
            </Button>
            <Button disabled={sending} onClick={send}>
              {CONFIRM[action]}
            </Button>
          </>
        ) : (
          <Button
            disabled={!issue || !ready}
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
 * The actions a lead can take on a Jira issue without leaving teamwise.
 * Each opens a dialog that ends in a preview of what will be sent.
 */
export function IssueActionsMenu({
  issueKey,
  url,
  more = [],
}: {
  issueKey: string;
  url: string | null;
  /** What else the screen can do with this issue, listed after the three. */
  more?: Array<{ label: string; icon: ReactNode; onSelect: () => void }>;
}) {
  const [action, setAction] = useState<IssueAction | null>(null);
  const open = setAction;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${issueKey}`}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            onClick={() => {
              open("comment");
            }}
          >
            <MessageSquareIcon />
            Comment
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              open("transition");
            }}
          >
            <ArrowRightLeftIcon />
            Change status
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              open("assign");
            }}
          >
            <UserRoundIcon />
            Reassign
          </DropdownMenuItem>
          {more.map((item) => (
            <DropdownMenuItem key={item.label} onClick={item.onSelect}>
              {item.icon}
              {item.label}
            </DropdownMenuItem>
          ))}
          {url ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                render={<a href={url} target="_blank" rel="noreferrer" />}
              >
                <ExternalLinkIcon />
                Open in Jira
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
          {action === null ? null : (
            <IssueActionForm
              key={action}
              issueKey={issueKey}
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
