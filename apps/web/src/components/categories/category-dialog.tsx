import { useState } from "react";

import {
  categoryInputSchema,
  EXCLUSIONS,
  type Category,
  type Exclusion,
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
} from "@teamwise/ui";

import { ApiRequestError, errorMessage } from "@/lib/api/client";
import { useSaveCategory } from "@/hooks/api/use-repositories";
import { FormError, FormField } from "@/components/form-field";

/** Mounted only while the dialog is open, so it always starts from `category`. */
function CategoryForm({
  category,
  onSaved,
}: {
  category?: Category;
  onSaved: (saved: Category) => void;
}) {
  const save = useSaveCategory(category?.id);
  const [name, setName] = useState(category?.name ?? "");
  const [startsWithout, setStartsWithout] = useState<ReadonlySet<Exclusion>>(
    () => new Set(category?.startsWithout ?? [])
  );
  const [problem, setProblem] = useState<string | null>(null);

  const submit = () => {
    const parsed = categoryInputSchema.safeParse({
      name,
      startsWithout: [...startsWithout],
    });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check this value");
      return;
    }
    setProblem(null);
    save.mutate(parsed.data, { onSuccess: onSaved });
  };

  const taken =
    save.error instanceof ApiRequestError
      ? save.error.issues.find((issue) => issue.path === "name")?.message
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
        <DialogTitle>
          {category ? `Edit ${category.name}` : "Add a Category"}
        </DialogTitle>
        <DialogDescription>
          A sort of Repository you tell apart, such as Frontend or Backend.
          Screens show it as a badge, lay Repositories out by it and can be
          filtered by it.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FieldGroup>
          <FormField id="category-name" label="Name" error={problem ?? taken}>
            <Input
              id="category-name"
              value={name}
              autoComplete="off"
              aria-invalid={Boolean(problem ?? taken)}
              onChange={(event) => {
                setName(event.target.value);
                setProblem(null);
                if (save.isError) save.reset();
              }}
            />
          </FormField>

          <div className="flex flex-col gap-2">
            <span id="category-starts-without" className="text-sm font-medium">
              A Repository given this Category starts without
            </span>
            <p className="text-muted-foreground text-sm text-pretty">
              Ticking one switches it off in the form of a Repository when you
              put this Category on it. After that the Repository&apos;s switches
              are its own: changing this list later changes no Repository until
              you apply it.
            </p>
            <ul
              aria-labelledby="category-starts-without"
              className="flex flex-col gap-2 rounded-md border p-3"
            >
              {EXCLUSIONS.map(({ key, label, hint }) => {
                const id = `category-without-${key}`;
                return (
                  <li key={key} className="flex items-start gap-2.5">
                    <Checkbox
                      id={id}
                      className="mt-0.5"
                      checked={startsWithout.has(key)}
                      onCheckedChange={(checked) => {
                        setStartsWithout((current) => {
                          const next = new Set(current);
                          if (checked) next.add(key);
                          else next.delete(key);
                          return next;
                        });
                      }}
                    />
                    <div className="min-w-0">
                      <Label htmlFor={id}>{label}</Label>
                      <p className="text-muted-foreground text-xs text-pretty">
                        {hint}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {save.isError && !taken ? (
            <FormError message={errorMessage(save.error)} />
          ) : null}
        </FieldGroup>
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button type="submit" disabled={save.isPending}>
          {category ? "Save changes" : "Add Category"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CategoryDialog({
  open,
  onOpenChange,
  category,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Given: edit this Category. Omitted: add one. */
  category?: Category;
  /** Told what was saved, once the dialog has closed. */
  onSaved?: (saved: Category) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <CategoryForm
          category={category}
          onSaved={(saved) => {
            onOpenChange(false);
            onSaved?.(saved);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
