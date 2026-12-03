import type {
  CollectionProblem,
  CommitRef,
  IntegrationSystem,
} from "@teamwise/contracts";

import type { GitlabCommit } from "../integrations/gitlab/gitlab.schemas";
import {
  IntegrationError,
  systemName,
} from "../integrations/http/integration-error";

/** Any timestamp Jira or GitLab sends, as an ISO-8601 instant, or null. */
export function toIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export function excerpt(text: string, max = 220): string {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > max ? `${compact.slice(0, max - 1)}…` : compact;
}

/** Runs `task` over `items` with at most `limit` under way at once. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]!, index);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  );
  return results;
}

/** Looks like an issue key but is not one. */
const NOT_ISSUE_PREFIXES = new Set([
  "UTF",
  "SHA",
  "ISO",
  "CVE",
  "CWE",
  "GHSA",
  "RFC",
  "TLS",
  "AES",
  "HTTP",
  "ES",
  "MD",
  "X",
  "V",
]);

const ISSUE_KEY = /(?<![A-Za-z0-9])([A-Z][A-Z0-9_]+)-(\d+)(?![A-Za-z0-9])/g;

/**
 * Finds Jira issue keys in free text such as a commit message or a branch
 * name. When the Jira projects in use are known, only their keys count.
 */
export function issueKeyFinder(knownProjectKeys: Iterable<string>) {
  const known = new Set([...knownProjectKeys].map((key) => key.toUpperCase()));
  return (...texts: Array<string | null | undefined>): string[] => {
    const found = new Set<string>();
    for (const text of texts) {
      if (!text) continue;
      // Branch names often carry the key in lower case.
      for (const match of text.toUpperCase().matchAll(ISSUE_KEY)) {
        const prefix = match[1]!;
        const accepted =
          known.size > 0 ? known.has(prefix) : !NOT_ISSUE_PREFIXES.has(prefix);
        if (accepted) found.add(`${prefix}-${match[2]}`);
      }
    }
    return [...found];
  };
}
export type IssueKeyFinder = ReturnType<typeof issueKeyFinder>;

export function toCommitRef(
  commit: GitlabCommit,
  findKeys: IssueKeyFinder
): CommitRef {
  return {
    sha: commit.id,
    shortSha: commit.short_id ?? commit.id.slice(0, 8),
    title: commit.title ?? commit.message?.split("\n")[0] ?? "(no message)",
    author: commit.author_name ?? null,
    at: toIso(commit.committed_date ?? commit.created_at),
    isMerge: (commit.parent_ids?.length ?? 0) > 1,
    issueKeys: findKeys(commit.title, commit.message),
  };
}

/** "https://host/group/repo/-/merge_requests/3" with iid 3 → "group/repo!3". */
export function mergeRequestReference(webUrl: string, iid: number): string {
  try {
    const path = new URL(webUrl).pathname.split("/-/")[0] ?? "";
    return `${path.replace(/^\/+/, "")}!${iid}`;
  } catch {
    return `!${iid}`;
  }
}

/** A failure that says the whole system is out, not one thing in it. */
const SYSTEM_WIDE = new Set([
  "not_configured",
  "unreachable",
  "unauthorized",
  "tls",
]);

export type Attempt<T> =
  { ok: true; value: T } | { ok: false; message: string; notFound: boolean };

/**
 * Collects what went wrong during one refresh without stopping it: a
 * Repository that cannot be read must not blank out the others. Once a
 * system proves to be out altogether, it is reported once and not asked again.
 */
export class ProblemLog {
  readonly problems: CollectionProblem[] = [];
  private readonly out = new Map<IntegrationSystem, string>();

  /** True once a whole system proved to be out during this refresh. */
  get outage(): boolean {
    return this.out.size > 0;
  }

  async attempt<T>(
    system: IntegrationSystem,
    subject: string,
    task: () => Promise<T>,
    options: { quietNotFound?: boolean } = {}
  ): Promise<Attempt<T>> {
    const outMessage = this.out.get(system);
    if (outMessage) return { ok: false, message: outMessage, notFound: false };
    try {
      return { ok: true, value: await task() };
    } catch (error) {
      if (!(error instanceof IntegrationError)) throw error;
      const notFound = error.kind === "not_found";
      if (SYSTEM_WIDE.has(error.kind)) {
        // Reads under way side by side all fail at once; report it once.
        if (!this.out.has(system)) {
          this.out.set(system, error.message);
          this.problems.push({
            system,
            subject: systemName(system),
            message: error.message,
            failureKind: error.kind,
          });
        }
      } else if (!(notFound && options.quietNotFound)) {
        this.problems.push({
          system,
          subject,
          message: error.detail
            ? `${error.message} ${excerpt(error.detail, 160)}`
            : error.message,
          failureKind: error.kind,
        });
      }
      return { ok: false, message: error.message, notFound };
    }
  }
}
