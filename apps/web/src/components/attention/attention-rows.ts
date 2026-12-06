import type {
  ActionTarget,
  AttentionItem,
  AttentionPriority,
} from "@teamwise/contracts";

/**
 * One row of the attention list: a subject (an issue, a Merge Request, a
 * failed pipeline) with every reason it is listed for.
 */
export interface AttentionRow {
  subject: string;
  /** Of its most pressing reason. */
  priority: AttentionPriority;
  title: string;
  reference: string | null;
  url: string | null;
  projectName: string | null;
  target: ActionTarget | null;
  /** The reasons, most pressing first. Never empty. */
  reasons: Array<AttentionItem>;
}

/**
 * Gathers items about the same subject into one row. The items arrive most
 * pressing first, so a row stands where its most pressing reason stood and
 * takes its priority.
 */
export function toRows(items: Array<AttentionItem>): Array<AttentionRow> {
  const rows = new Map<string, AttentionRow>();
  for (const item of items) {
    const row = rows.get(item.subject);
    if (row) {
      row.reasons.push(item);
      row.target ??= item.target;
      row.url ??= item.url;
      row.projectName ??= item.projectName;
      continue;
    }
    rows.set(item.subject, {
      subject: item.subject,
      priority: item.priority,
      title: item.title,
      reference: item.reference,
      url: item.url,
      projectName: item.projectName,
      target: item.target,
      reasons: [item],
    });
  }
  return [...rows.values()];
}
