import { useState } from "react";
import { Link } from "@tanstack/react-router";

import {
  EXCLUSIONS,
  repositoryUpdateSchema,
  type Category,
  type Exclusion,
  type Repository,
} from "@teamwise/contracts";
import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldGroup,
  Input,
  Label,
  Switch,
} from "@teamwise/ui";

import { ApiRequestError, errorMessage } from "@/lib/api/client";
import { useUpdateRepository } from "@/hooks/api/use-projects";
import { useRepositoryLookup } from "@/hooks/api/use-repositories";
import { FormError, FormField } from "@/components/form-field";

const LABEL = Object.fromEntries(
  EXCLUSIONS.map(({ key, label }) => [key, label])
) as Record<Exclusion, string>;

const listed = (words: Array<string>) =>
  words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

type Problems = Partial<Record<"title" | "coverageBranch", string>>;

/** Mounted only while the dialog is open, so it always starts from `repository`. */
function RepositoryEditForm({
  repository,
  onDone,
}: {
  repository: Repository;
  onDone: () => void;
}) {
  const save = useUpdateRepository(repository.id);
  const { categories } = useRepositoryLookup();
  const [title, setTitle] = useState(repository.title ?? "");
  const [coverageBranch, setCoverageBranch] = useState(
    repository.coverageBranch
  );
  const [categoryIds, setCategoryIds] = useState<ReadonlySet<string>>(
    () => new Set(repository.categoryIds)
  );
  const [excluded, setExcluded] = useState<ReadonlySet<Exclusion>>(
    () => new Set(repository.excluded)
  );
  /** What ticking a Category just switched off, said until the next change. */
  const [started, setStarted] = useState<string | null>(null);
  const [problems, setProblems] = useState<Problems>({});

  const toggleCategory = (category: Category, checked: boolean) => {
    setCategoryIds((current) => {
      const next = new Set(current);
      if (checked) next.add(category.id);
      else next.delete(category.id);
      return next;
    });
    // A Category says what a Repository given it starts without. It is laid
    // over the switches here, where it can be seen and switched back.
    const more = checked
      ? category.startsWithout.filter((what) => !excluded.has(what))
      : [];
    if (more.length > 0) {
      setExcluded((current) => new Set([...current, ...more]));
    }
    setStarted(
      more.length > 0
        ? `${category.name} starts without ${listed(more.map((what) => LABEL[what]))}: switched off below. Switch back on what this Repository does have.`
        : null
    );
  };

  const submit = () => {
    const parsed = repositoryUpdateSchema.safeParse({
      title,
      categoryIds: [...categoryIds],
      coverageBranch,
      excluded: [...excluded],
    });
    if (!parsed.success) {
      const found: Problems = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "title" || field === "coverageBranch") {
          found[field] ??= issue.message;
        }
      }
      setProblems(found);
      return;
    }
    setProblems({});
    save.mutate(parsed.data, { onSuccess: onDone });
  };

  // A Title another Repository already goes by is said on the field.
  const titleTaken =
    save.error instanceof ApiRequestError
      ? save.error.issues.find((issue) => issue.path === "title")?.message
      : undefined;

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Edit {repository.title ?? repository.name}</DialogTitle>
        <DialogDescription className="font-mono text-xs">
          {repository.gitlabPath}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FieldGroup>
          <FormField
            id="repository-title"
            label="Title"
            description={`What teamwise calls this Repository on every screen. Left empty, it goes by GitLab's name, "${repository.name}". In text sent to Jira or GitLab the GitLab path stays beside it.`}
            error={problems.title ?? titleTaken}
          >
            <Input
              id="repository-title"
              value={title}
              placeholder={repository.name}
              autoComplete="off"
              aria-invalid={Boolean(problems.title ?? titleTaken)}
              onChange={(event) => {
                setTitle(event.target.value);
                setProblems((current) => ({ ...current, title: undefined }));
                if (save.isError) save.reset();
              }}
            />
          </FormField>

          <div className="flex flex-col gap-2">
            <span id="repository-categories" className="text-sm font-medium">
              Categories
            </span>
            {categories.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                There are no Categories yet.
              </p>
            ) : (
              <ul
                aria-labelledby="repository-categories"
                className="flex flex-wrap gap-x-5 gap-y-2"
              >
                {categories.map((category) => {
                  const id = `repository-category-${category.id}`;
                  return (
                    <li key={category.id} className="flex items-center gap-2">
                      <Checkbox
                        id={id}
                        checked={categoryIds.has(category.id)}
                        onCheckedChange={(checked) => {
                          toggleCategory(category, checked);
                        }}
                      />
                      <Label htmlFor={id} className="font-normal">
                        {category.name}
                      </Label>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-muted-foreground text-sm">
              Screens lay Repositories out by the first Category they carry.{" "}
              <Link
                to="/settings/categories"
                className="text-foreground underline underline-offset-4"
              >
                Manage Categories
              </Link>
            </p>
          </div>

          <FormField
            id="repository-coverage-branch"
            label="Coverage branch"
            description="The branch whose pipelines carry this Repository's test report and coverage figure."
            error={problems.coverageBranch}
          >
            <Input
              id="repository-coverage-branch"
              className="font-mono text-sm"
              value={coverageBranch}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(problems.coverageBranch)}
              onChange={(event) => {
                setCoverageBranch(event.target.value);
                setProblems((current) => ({
                  ...current,
                  coverageBranch: undefined,
                }));
              }}
            />
          </FormField>

          <div className="flex flex-col gap-2">
            <span id="repository-reads" className="text-sm font-medium">
              What teamwise reads of it
            </span>
            <p className="text-muted-foreground text-sm text-pretty">
              Switch off what this Repository does not have or you do not
              follow. Teamwise then reads nothing of it and leaves it off that
              screen, and off what the screen feeds: attention, the timeline and
              AI notes.
            </p>
            {started ? (
              <p role="status" className="text-info-strong text-sm text-pretty">
                {started}
              </p>
            ) : null}
            <ul
              aria-labelledby="repository-reads"
              className="divide-y rounded-md border"
            >
              {EXCLUSIONS.map(({ key, label, hint }) => {
                const id = `repository-reads-${key}`;
                return (
                  <li key={key} className="flex items-center gap-4 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <Label htmlFor={id}>{label}</Label>
                      <p
                        id={`${id}-hint`}
                        className="text-muted-foreground text-xs text-pretty"
                      >
                        {hint}
                      </p>
                    </div>
                    <Switch
                      id={id}
                      aria-describedby={`${id}-hint`}
                      checked={!excluded.has(key)}
                      onCheckedChange={(read) => {
                        setStarted(null);
                        setExcluded((current) => {
                          const next = new Set(current);
                          if (read) next.delete(key);
                          else next.add(key);
                          return next;
                        });
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          </div>

          {save.isError && !titleTaken ? (
            <FormError message={errorMessage(save.error)} />
          ) : null}
        </FieldGroup>
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button type="submit" disabled={save.isPending}>
          Save changes
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * Everything the lead says of one Repository: its Title, its Categories, its
 * coverage branch and what teamwise reads of it.
 */
export function RepositoryEditDialog({
  open,
  onOpenChange,
  repository,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  repository: Repository;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <RepositoryEditForm
          repository={repository}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
