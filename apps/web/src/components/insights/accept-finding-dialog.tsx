import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  acceptFindingSchema,
  type AcceptFinding,
  type Finding,
} from "@teamwise/contracts";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldGroup,
  Textarea,
} from "@teamwise/ui";

import { applyServerError } from "@/lib/form";
import { useAcceptFinding } from "@/hooks/api/use-insights";
import { FormError, FormField } from "@/components/form-field";

/** An inner component, so the form starts empty each time the dialog opens. */
function AcceptForm({
  finding,
  onDone,
}: {
  finding: Finding;
  onDone: () => void;
}) {
  const accept = useAcceptFinding();
  const form = useForm<AcceptFinding>({
    resolver: zodResolver(acceptFindingSchema),
    defaultValues: { key: finding.key, reason: finding.reason ?? "" },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit((data) => {
    accept.mutate(data, {
      onSuccess: () => {
        toast.success("Accepted. It comes back if it gets worse.");
        onDone();
      },
      onError: (error) => {
        applyServerError(error, form.setError, ["reason"]);
      },
    });
  });

  return (
    <form onSubmit={(event) => void submit(event)} className="contents">
      <DialogHeader>
        <DialogTitle>Accept this Finding</DialogTitle>
        <DialogDescription>
          <span className="font-mono text-xs break-all">{finding.path}</span>{" "}
          leaves the open list. It returns when the file needs another Fix, or
          changes or gathers notes half as often again as it does now.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FieldGroup>
          <FormField
            id="accept-reason"
            label="Why you are living with it"
            error={errors.reason?.message}
          >
            <Textarea
              id="accept-reason"
              rows={3}
              placeholder="Rewritten next quarter with the new gateway"
              aria-invalid={Boolean(errors.reason)}
              {...form.register("reason")}
            />
          </FormField>
          <FormError message={errors.root?.message} />
        </FieldGroup>
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button type="submit" disabled={accept.isPending}>
          Accept
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AcceptFindingDialog({
  finding,
  onOpenChange,
}: {
  /** The Finding being accepted. Null: the dialog is closed. */
  finding: Finding | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={finding !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {finding ? (
          <AcceptForm
            finding={finding}
            onDone={() => {
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
