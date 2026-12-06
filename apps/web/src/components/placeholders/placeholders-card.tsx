import { useMemo, useState, type FormEvent } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";

import {
  placeholderTest,
  type Member,
  type PersonLookup,
  type Settings,
} from "@teamwise/contracts";
import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldGroup,
  Input,
  InputAffix,
  InputGroup,
  Skeleton,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { plural } from "@/lib/format";
import { useSprints } from "@/hooks/api/use-dashboards";
import { useMembers } from "@/hooks/api/use-members";
import { useSaveSettings, useSettings } from "@/hooks/api/use-settings";
import { FormField } from "@/components/form-field";
import { PersonSearch } from "@/components/members/person-search";

import { cleanUsername, placeholderUse } from "./placeholder-helpers";

const NO_MEMBERS: Array<Member> = [];

/** Mounted only while the dialog is open, so it always starts empty. */
function PlaceholderForm({
  settings,
  onDone,
}: {
  settings: Settings;
  onDone: () => void;
}) {
  const save = useSaveSettings();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);

  const pick = (person: PersonLookup) => {
    if (!person.jira) {
      setError(
        `${person.displayName} was not found in Jira. A Placeholder is a Jira user.`
      );
      return;
    }
    setTyped(person.jira.username);
    setError(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const username = cleanUsername(typed);
    if (username === "") {
      setError("Enter a Jira username.");
      return;
    }
    if (placeholderTest(settings.placeholders)(username)) {
      setError(`${username} is already a Placeholder.`);
      return;
    }
    save.mutate(
      { ...settings, placeholders: [...settings.placeholders, username] },
      {
        onSuccess: () => {
          toast.success(
            `Issues assigned to ${username} now count as unassigned.`
          );
          onDone();
        },
        onError: (problem) => {
          setError(errorMessage(problem));
        },
      }
    );
  };

  return (
    <form onSubmit={submit} className="contents">
      <DialogHeader>
        <DialogTitle>Add a Placeholder</DialogTitle>
        <DialogDescription>
          Whoever an issue is given to before anyone has taken it: the default
          assignee Jira fills in, or the person who writes the stories.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FieldGroup>
          <FormField
            id="placeholder-search"
            label="Find them in Jira"
            description="Choosing someone fills in the username below."
          >
            {/* A Member may be a Placeholder too, so nobody is held back. */}
            <PersonSearch
              id="placeholder-search"
              members={NO_MEMBERS}
              onPick={pick}
              autoFocus
            />
          </FormField>
          <FormField
            id="placeholder-username"
            label="Jira username"
            description="As Jira has it, without the @. Upper and lower case do not matter."
            error={error ?? undefined}
          >
            <InputGroup>
              <InputAffix aria-hidden>@</InputAffix>
              <Input
                id="placeholder-username"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error !== null}
                value={typed}
                onChange={(event) => {
                  setTyped(event.target.value);
                  setError(null);
                }}
              />
            </InputGroup>
          </FormField>
        </FieldGroup>
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button type="submit" disabled={save.isPending}>
          Add Placeholder
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * The Jira users whose assignment means nobody has taken the issue yet,
 * with what each is named on right now. Kept in Settings; nothing is
 * changed in Jira.
 */
export function PlaceholdersCard() {
  const settings = useSettings();
  const save = useSaveSettings();
  const sprints = useSprints();
  const members = useMembers().data ?? NO_MEMBERS;
  const [adding, setAdding] = useState(false);

  const use = useMemo(() => placeholderUse(sprints.data), [sprints.data]);
  const placeholders = settings.data?.placeholders ?? [];

  const remove = (username: string) => {
    if (!settings.data) return;
    save.mutate(
      {
        ...settings.data,
        placeholders: placeholders.filter((name) => name !== username),
      },
      {
        onSuccess: () => {
          toast.success(`${username} counts as an assignee again.`);
        },
        onError: (problem) => toast.error(errorMessage(problem)),
      }
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Placeholders</CardTitle>
        <CardDescription>
          Jira users an issue is given to before anyone has taken it, such as a
          default assignee. An issue assigned to a Placeholder counts as
          unassigned on every screen and in what a model is told. Nothing
          changes in Jira.
        </CardDescription>
        <CardAction>
          <Button
            variant="outline"
            disabled={!settings.data}
            onClick={() => {
              setAdding(true);
            }}
          >
            <PlusIcon data-icon="inline-start" />
            Add a Placeholder
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {!settings.data ? (
          <Skeleton className="h-10 w-full" />
        ) : placeholders.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            None yet. Every assignee Jira names counts as someone holding the
            issue.
          </p>
        ) : (
          <ul className="divide-y text-sm">
            {placeholders.map((username) => {
              const known = use.get(username.toLowerCase());
              const member = members.find(
                (candidate) =>
                  candidate.jiraUsername?.toLowerCase() ===
                  username.toLowerCase()
              );
              return (
                <li
                  key={username}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">
                      {known?.displayName ?? member?.displayName ?? username}
                    </span>{" "}
                    <span className="text-muted-foreground font-mono text-xs">
                      @{username}
                    </span>
                    {member ? (
                      <span className="text-muted-foreground block text-xs">
                        Also a Member: none of the issues assigned to them count
                        as their work.
                      </span>
                    ) : null}
                  </span>
                  <span className="text-muted-foreground">
                    {known && known.openIssues > 0
                      ? `${plural(known.openIssues, "open issue")} ${known.openIssues === 1 ? "counts" : "count"} as unassigned`
                      : "Named on no open issue"}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${username} from the Placeholders`}
                    disabled={save.isPending}
                    onClick={() => {
                      remove(username);
                    }}
                  >
                    <Trash2Icon />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          {settings.data ? (
            <PlaceholderForm
              settings={settings.data}
              onDone={() => {
                setAdding(false);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
