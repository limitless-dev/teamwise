import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  GripVerticalIcon,
  PencilIcon,
  PlusIcon,
  TagsIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";

import type { Category } from "@teamwise/contracts";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { plural } from "@/lib/format";
import {
  repositoryDirectoryQueryOptions,
  useApplyCategory,
  useDeleteCategory,
  useOrderCategories,
  useRepositoryDirectory,
} from "@/hooks/api/use-repositories";
import { useDragOrder } from "@/hooks/use-drag-order";
import { CategoryDialog } from "@/components/categories/category-dialog";
import {
  applyPreview,
  exclusionLabels,
  type AppliedChange,
} from "@/components/categories/category-helpers";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";

/**
 * What applying a Category would do, Repository by Repository, before it is
 * done. Mounted only while it is asked, so it reads the Repositories as they
 * are at that moment.
 */
function ApplyPreview({
  category,
  changes,
  onDone,
}: {
  category: Category;
  changes: Array<AppliedChange>;
  onDone: () => void;
}) {
  const apply = useApplyCategory();
  const changing = changes.filter((change) => change.switchedOff.length > 0);
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          Apply {category.name} to its{" "}
          {plural(changes.length, "Repository", "Repositories")}?
        </DialogTitle>
        <DialogDescription>
          {category.name} starts without{" "}
          {exclusionLabels(category.startsWithout).join(", ")}. Applying it
          switches those off in the Repositories that carry it. Nothing is
          switched back on, and you can change any Repository afterwards.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <ul className="divide-y rounded-md border text-sm">
          {changes.map(({ repository, switchedOff }) => (
            <li
              key={repository.repositoryId}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2"
            >
              <span className="font-medium">{repository.name}</span>
              <span
                className={
                  switchedOff.length > 0 ? undefined : "text-muted-foreground"
                }
              >
                {switchedOff.length > 0
                  ? `${switchedOff.join(", ")} switched off`
                  : "Nothing changes"}
              </span>
            </li>
          ))}
        </ul>
        {apply.isError ? (
          <p role="alert" className="text-destructive mt-3 text-sm">
            {errorMessage(apply.error)}
          </p>
        ) : null}
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Not now">
        <Button
          disabled={apply.isPending || changing.length === 0}
          onClick={() => {
            apply.mutate(category.id, {
              onSuccess: ({ changed }) => {
                toast.success(
                  `${category.name} applied to ${plural(changed, "Repository", "Repositories")}.`
                );
                onDone();
              },
            });
          }}
        >
          Apply to {plural(changing.length, "Repository", "Repositories")}
        </Button>
      </DialogFooter>
    </>
  );
}

function CategoriesPage() {
  const directory = useRepositoryDirectory();
  const reorder = useOrderCategories();
  const remove = useDeleteCategory();
  const [dialog, setDialog] = useState<{ category?: Category } | null>(null);
  const [removing, setRemoving] = useState<Category | null>(null);
  const [applying, setApplying] = useState<Category | null>(null);

  const categories = directory.data?.categories ?? [];
  const repositories = directory.data?.repositories ?? [];
  const order = useDragOrder(
    categories.map((category) => category.id),
    (categoryIds) => {
      reorder.mutate(categoryIds, {
        onError: (error) => toast.error(errorMessage(error)),
      });
    }
  );
  const previewOf = (category: Category) =>
    applyPreview(category, repositories);
  const wouldChange = (category: Category) =>
    previewOf(category).some((change) => change.switchedOff.length > 0);

  return (
    <Page
      title="Categories"
      description="The sorts of Repository you tell apart. A Repository carries any number of them: each shows as a badge beside its Title, and every screen can be filtered by them. Screens lay Repositories out in the order of this list, each under the first Category it carries."
      actions={
        <Button
          onClick={() => {
            setDialog({});
          }}
        >
          <PlusIcon data-icon="inline-start" />
          Add a Category
        </Button>
      }
    >
      {directory.isError ? (
        <QueryError
          error={directory.error}
          onRetry={() => void directory.refetch()}
        />
      ) : null}

      {directory.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : !directory.data ? null : categories.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TagsIcon />
            </EmptyMedia>
            <EmptyTitle>No Categories</EmptyTitle>
            <EmptyDescription>
              Add one, such as Frontend or Backend, then put it on Repositories
              from each Project&apos;s settings.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Card className="py-0">
          <CardContent className="px-0">
            <ul className="divide-y">
              {categories.map((category) => {
                const carrying = previewOf(category);
                const without = exclusionLabels(category.startsWithout);
                return (
                  <li
                    key={category.id}
                    {...order.row(category.id)}
                    className="bg-card data-drop-target:bg-accent flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 data-dragging:opacity-50"
                  >
                    {order.enabled ? (
                      <Button
                        {...order.handle(category.id, category.name)}
                        variant="ghost"
                        size="icon-xs"
                        className="text-muted-foreground -ms-1.5 cursor-grab active:cursor-grabbing"
                      >
                        <GripVerticalIcon />
                      </Button>
                    ) : null}
                    <div className="min-w-0 flex-1 basis-64">
                      <div className="font-medium">{category.name}</div>
                      <p className="text-muted-foreground text-sm text-pretty">
                        {carrying.length === 0
                          ? "On no Repository yet"
                          : `On ${carrying.map(({ repository }) => repository.name).join(", ")}`}
                        {without.length > 0
                          ? `. Starts without ${without.join(", ")}`
                          : null}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {wouldChange(category) ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setApplying(category);
                          }}
                        >
                          Apply to its{" "}
                          {plural(
                            carrying.length,
                            "Repository",
                            "Repositories"
                          )}
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${category.name}`}
                        onClick={() => {
                          setDialog({ category });
                        }}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${category.name}`}
                        onClick={() => {
                          setRemoving(category);
                        }}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      <CategoryDialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        category={dialog?.category}
        onSaved={(saved) => {
          // What it now starts without may be more than its Repositories
          // are without: offer to bring them in line, showing what changes.
          if (dialog?.category && wouldChange(saved)) setApplying(saved);
        }}
      />

      <Dialog
        open={applying !== null}
        onOpenChange={(open) => {
          if (!open) setApplying(null);
        }}
      >
        <DialogContent>
          {applying ? (
            <ApplyPreview
              category={applying}
              changes={previewOf(applying)}
              onDone={() => {
                setApplying(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={`Remove ${removing?.name ?? "this Category"}?`}
        description="Its Repositories lose the badge and are no longer laid out or filtered by it. What each of them is Excluded from stays as it is."
        confirmLabel="Remove Category"
        pending={remove.isPending}
        onConfirm={() => {
          if (!removing) return;
          remove.mutate(removing.id, {
            onSuccess: () => {
              setRemoving(null);
            },
            onError: (error) => toast.error(errorMessage(error)),
          });
        }}
      />
    </Page>
  );
}

export const Route = createFileRoute("/settings/categories")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(repositoryDirectoryQueryOptions()),
  component: CategoriesPage,
});
