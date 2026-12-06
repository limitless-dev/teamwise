import { Injectable } from "@nestjs/common";

import type {
  IssueDirectory,
  IssueRef,
  StatusCategory,
} from "@teamwise/contracts";

import { IntegrationError } from "../integrations/http/integration-error";
import { JiraClient } from "../integrations/jira/jira.client";
import type { JiraIssue } from "../integrations/jira/jira.schemas";
import { JiraLinks } from "./jira-links";

const CACHE_MS = 10 * 60_000;
const BATCH = 40;
const MAX_KEYS = 200;

export function statusCategoryOf(
  status: JiraIssue["fields"]["status"]
): StatusCategory {
  const key = status?.statusCategory?.key;
  if (key === "new") return "todo";
  if (key === "done") return "done";
  if (key) return "in_progress";
  // An older Jira may leave the category out; the name is the next best clue.
  const name = status?.name.toLowerCase() ?? "";
  if (/^(done|closed|resolved)$/.test(name)) return "done";
  if (/^(to do|open|backlog|new)$/.test(name)) return "todo";
  return "in_progress";
}

/**
 * Turns issue keys found in commits and Merge Requests into issues with a
 * summary and a status. Best effort: a key Jira does not know, or a Jira
 * that cannot be reached, simply leaves that key without details.
 */
@Injectable()
export class IssueLookupService {
  private readonly cache = new Map<
    string,
    { at: number; issue: IssueRef | null }
  >();

  constructor(
    private readonly jira: JiraClient,
    private readonly links: JiraLinks
  ) {}

  toRef(issue: JiraIssue): IssueRef {
    return {
      key: issue.key,
      summary: issue.fields.summary ?? issue.key,
      type: issue.fields.issuetype?.name ?? null,
      status: issue.fields.status?.name ?? null,
      statusCategory: issue.fields.status
        ? statusCategoryOf(issue.fields.status)
        : null,
      assignee: issue.fields.assignee?.displayName ?? null,
      assigneeUsername: issue.fields.assignee?.name ?? null,
      url: this.links.issue(issue.key),
    };
  }

  /** Remembers issues another read already returned, saving a lookup. */
  remember(issues: JiraIssue[]) {
    const at = Date.now();
    for (const issue of issues) {
      this.cache.set(issue.key, { at, issue: this.toRef(issue) });
    }
  }

  async lookup(keys: Iterable<string>): Promise<IssueDirectory> {
    const wanted = [...new Set(keys)].slice(0, MAX_KEYS);
    const now = Date.now();
    const missing = wanted.filter((key) => {
      const hit = this.cache.get(key);
      return !hit || now - hit.at > CACHE_MS;
    });

    for (let start = 0; start < missing.length; start += BATCH) {
      await this.fetchBatch(missing.slice(start, start + BATCH));
    }

    const directory: IssueDirectory = {};
    for (const key of wanted) {
      const issue = this.cache.get(key)?.issue;
      if (issue) directory[key] = issue;
    }
    return directory;
  }

  private async fetchBatch(batch: string[]) {
    let keys = batch;
    // Jira rejects the whole list when one key does not exist, naming that
    // key. Drop it and ask again, a bounded number of times.
    for (let round = 0; round < 12 && keys.length > 0; round++) {
      try {
        const { issues } = await this.jira.searchAllIssues({
          jql: `key in (${keys.join(", ")})`,
          fields: ["summary", "status", "issuetype", "assignee"],
          limit: keys.length,
        });
        this.remember(issues);
        const found = new Set(issues.map((issue) => issue.key));
        for (const key of keys) {
          if (!found.has(key)) {
            this.cache.set(key, { at: Date.now(), issue: null });
          }
        }
        return;
      } catch (error) {
        if (!(error instanceof IntegrationError)) throw error;
        const unknown =
          error.httpStatus === 400
            ? /key '([^']+)'/i.exec(error.detail ?? "")?.[1]?.toUpperCase()
            : undefined;
        if (!unknown || !keys.includes(unknown)) return;
        this.cache.set(unknown, { at: Date.now(), issue: null });
        keys = keys.filter((key) => key !== unknown);
      }
    }
  }
}
