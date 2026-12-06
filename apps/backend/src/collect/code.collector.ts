import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Injectable } from "@nestjs/common";

import { SettingsService } from "../api/settings/settings.service";
import {
  RepositoryClones,
  type RepositoryClone,
} from "../integrations/git/repository-clones";
import { GitlabClient } from "../integrations/gitlab/gitlab.client";
import type { GitlabMergeRequest } from "../integrations/gitlab/gitlab.schemas";
import {
  readAuthors,
  readChanges,
  readLineCounts,
  readMarkers,
} from "./code-reading";
import { type Collected, type Collector } from "./collector";
import { mapLimit, mergeRequestReference, ProblemLog, toIso } from "./helpers";
import { IssueLookupService } from "./issue-lookup.service";
import {
  changedLines,
  folderOf,
  readStanding,
  readTouches,
} from "./knowledge-reading";
import { KnownIssueKeys } from "./known-issue-keys";
import type {
  CodeFile,
  CodeKnowledge,
  CodeRepository,
  CodeSnapshot,
  ReviewedChange,
} from "./snapshots";
import {
  allRepositories,
  gitlabRef,
  type Workspace,
  type WorkspaceRepository,
} from "./workspace";

/** Fetches are heavy on disk and network, so fewer run side by side. */
const CLONES_AT_ONCE = 2;
/** The busiest files are kept one by one; beyond this they are only counted. */
const KEEP_FILES = 3000;
const KEEP_SAMPLES = 5;
const KEEP_AUTHORS_PER_FILE = 12;
/** The issue lookup answers for this many keys at a time. */
const KEYS_PER_LOOKUP = 200;
const MAX_KEYS = 2000;
/** How long one collection spends attributing lines; the rest waits for the next. */
const BLAME_BUDGET_MS = 3 * 60_000;
/** A Merge Request's files are read a page at a time, up to this many pages. */
const DIFF_PAGE = 100;
const DIFF_PAGES = 5;
const DIFFS_AT_ONCE = 3;

/**
 * Brings teamwise's clone of every Repository up to date and reads from it
 * what the Findings are made of: how often each file changed, who changed
 * it, which changes were a Fix, and the notes left in the files (ADR 0003).
 */
@Injectable()
export class CodeCollector implements Collector<CodeSnapshot> {
  constructor(
    private readonly clones: RepositoryClones,
    private readonly settings: SettingsService,
    private readonly keys: KnownIssueKeys,
    private readonly issues: IssueLookupService,
    private readonly gitlab: GitlabClient
  ) {}

  /** Folder by folder, how many lines one Merge Request changes. */
  private async foldersOf(
    repository: WorkspaceRepository,
    iid: number
  ): Promise<ReviewedChange["folders"]> {
    const folders = new Map<string, number>();
    for (let page = 1; page <= DIFF_PAGES; page++) {
      const { data } = await this.gitlab.listMergeRequestDiffs(
        gitlabRef(repository),
        iid,
        { perPage: DIFF_PAGE, page }
      );
      for (const file of data) {
        const path = file.new_path ?? file.old_path;
        if (!path) continue;
        const folder = folderOf(path);
        folders.set(
          folder,
          (folders.get(folder) ?? 0) + changedLines(file.diff)
        );
      }
      if (data.length < DIFF_PAGE) break;
    }
    return [...folders];
  }

  /**
   * Who was asked to review which changes: the Merge Requests merged in the
   * time read and those open now, with the folders each touches. Reading
   * one costs a call, so a merged one, which no longer changes, is
   * remembered inside the clone.
   */
  private async reviewedChanges(
    repository: WorkspaceRepository,
    clone: RepositoryClone,
    windowDays: number,
    log: ProblemLog
  ): Promise<{ merged: ReviewedChange[]; open: ReviewedChange[] }> {
    const ref = gitlabRef(repository);
    const subject = `Merge Requests of ${repository.gitlabPath}`;
    const [mergedList, openList] = await Promise.all([
      log.attempt("gitlab", subject, () =>
        this.gitlab.listProjectMergeRequests(ref, {
          state: "merged",
          updatedAfter: new Date(
            Date.now() - windowDays * 86_400_000
          ).toISOString(),
        })
      ),
      log.attempt("gitlab", subject, () =>
        this.gitlab.listProjectMergeRequests(ref, { state: "opened" })
      ),
    ]);
    const branches = new Set(repository.environments.map((env) => env.branch));
    // Merging one Environment into the next is not a review of the code.
    const ofCode = (mr: GitlabMergeRequest) =>
      !(branches.has(mr.source_branch) && branches.has(mr.target_branch));

    const cacheFile = path.join(clone.dir, "teamwise-merge-requests.json");
    let remembered: Record<string, ReviewedChange["folders"]> = {};
    try {
      remembered = JSON.parse(
        await readFile(cacheFile, "utf8")
      ) as typeof remembered;
    } catch {
      // Nothing remembered yet.
    }

    const read = async (
      list: GitlabMergeRequest[],
      merged: boolean
    ): Promise<ReviewedChange[]> => {
      const changes = await mapLimit(
        list.filter(ofCode),
        DIFFS_AT_ONCE,
        async (mr): Promise<ReviewedChange | null> => {
          let folders = merged ? remembered[String(mr.iid)] : undefined;
          if (!folders) {
            const found = await log.attempt(
              "gitlab",
              `Changes of ${mergeRequestReference(mr.web_url, mr.iid)}`,
              () => this.foldersOf(repository, mr.iid),
              { quietNotFound: true }
            );
            if (!found.ok) return null;
            folders = found.value;
            if (merged) remembered[String(mr.iid)] = folders;
          }
          return {
            iid: mr.iid,
            reference: mergeRequestReference(mr.web_url, mr.iid),
            title: mr.title,
            url: mr.web_url,
            author: mr.author?.username ?? null,
            reviewers: (mr.reviewers ?? []).map((user) => user.username),
            draft: mr.draft ?? /^(draft|wip)\b/i.test(mr.title),
            mergedAt: merged
              ? (toIso(mr.merged_at) ?? toIso(mr.updated_at))
              : null,
            folders,
          };
        }
      );
      return changes.filter((change) => change !== null);
    };
    const merged = mergedList.ok ? await read(mergedList.value.data, true) : [];
    const open = openList.ok ? await read(openList.value.data, false) : [];
    await writeFile(cacheFile, JSON.stringify(remembered)).catch(
      () => undefined
    );
    return { merged, open };
  }

  private async knowledge(
    repository: WorkspaceRepository,
    clone: RepositoryClone,
    branch: string,
    lines: Map<string, number>,
    windowDays: number,
    log: ProblemLog
  ): Promise<CodeKnowledge> {
    const [standing, touches, reviewed] = await Promise.all([
      readStanding(clone, branch, lines, BLAME_BUDGET_MS),
      readTouches(clone, branch),
      this.reviewedChanges(repository, clone, windowDays, log),
    ]);
    const authors: string[] = [];
    const indexOf = new Map<string, number>();
    const index = (mail: string) => {
      let at = indexOf.get(mail);
      if (at === undefined) {
        at = authors.push(mail) - 1;
        indexOf.set(mail, at);
      }
      return at;
    };
    const paths = new Set([...standing.byFolder.keys(), ...touches.keys()]);
    return {
      read: standing.read,
      total: standing.total,
      folders: [...paths].sort().map((folder) => ({
        path: folder,
        lines: [...(standing.byFolder.get(folder) ?? [])].map(
          ([mail, count]): [number, number] => [index(mail), count]
        ),
        touched: [...(touches.get(folder) ?? [])].map(
          ([mail, at]): [number, string] => [index(mail), at]
        ),
      })),
      authors,
      ...reviewed,
    };
  }

  async collect(workspace: Workspace): Promise<Collected<CodeSnapshot>> {
    const log = new ProblemLog();
    const [{ thresholds }, findKeys] = await Promise.all([
      this.settings.get(),
      this.keys.finder(workspace),
    ]);
    const windowDays = thresholds.codeWindowDays;
    await this.clones.keepOnly(
      allRepositories(workspace).map(({ repository }) => repository.gitlabPath)
    );
    const repositories: CodeSnapshot["repositories"] = {};
    /** Per Repository, per file: the issue keys its changes named. */
    const named = new Map<string, Map<string, Map<string, number>>>();

    await mapLimit(
      allRepositories(workspace),
      CLONES_AT_ONCE,
      async ({ repository }) => {
        const fetched = await log.attempt(
          "gitlab",
          `Clone of ${repository.gitlabPath}`,
          () => this.clones.sync(repository.gitlabPath)
        );
        if (!fetched.ok) return;
        const clone = fetched.value;
        const branch =
          (await clone.branch(repository.coverageBranch)) ??
          (repository.defaultBranch
            ? await clone.branch(repository.defaultBranch)
            : null);
        if (!branch) {
          log.problems.push({
            system: "gitlab",
            subject: `Clone of ${repository.gitlabPath}`,
            message: `The clone has no branch ${repository.coverageBranch}, so its history was not read.`,
            failureKind: "not_found",
          });
          return;
        }

        const [changes, authors, lines, markers] = await Promise.all([
          readChanges(clone, branch, windowDays, findKeys),
          readAuthors(clone, branch),
          readLineCounts(clone, branch),
          readMarkers(clone, branch),
        ]);

        const knowledge = await this.knowledge(
          repository,
          clone,
          branch,
          lines,
          windowDays,
          log
        );

        const folders = new Map<string, { files: number; lines: number }>();
        for (const [path, count] of lines) {
          const folder = folderOf(path);
          const totals = folders.get(folder) ?? { files: 0, lines: 0 };
          totals.files += 1;
          totals.lines += count;
          folders.set(folder, totals);
        }

        // A file deleted since has a history but no lines: it is not debt.
        const paths = [...lines.keys()].filter(
          (path) => changes.files.has(path) || markers.has(path)
        );
        paths.sort(
          (a, b) =>
            (changes.files.get(b)?.changes ?? 0) -
              (changes.files.get(a)?.changes ?? 0) ||
            (markers.get(b)?.length ?? 0) - (markers.get(a)?.length ?? 0)
        );
        const fileKeys = new Map<string, Map<string, number>>();
        const files: CodeFile[] = paths.slice(0, KEEP_FILES).map((path) => {
          const history = changes.files.get(path);
          const notes = markers.get(path) ?? [];
          if (history?.keys.size) fileKeys.set(path, history.keys);
          return {
            path,
            lines: lines.get(path) ?? 0,
            changes: history?.changes ?? 0,
            churn: history?.churn ?? 0,
            fixes: [],
            authors: [...(history?.authors ?? [])]
              .sort((a, b) => b[1] - a[1])
              .slice(0, KEEP_AUTHORS_PER_FILE)
              .map(([email]) => email),
            lastChangedAt: history?.lastChangedAt ?? null,
            markers: notes.length,
            samples: notes.slice(0, KEEP_SAMPLES),
          };
        });
        named.set(repository.id, fileKeys);

        repositories[repository.id] = {
          branch,
          commits: changes.commits,
          lastCommitAt: changes.lastCommitAt,
          folders: [...folders]
            .map(([path, totals]) => ({ path, ...totals }))
            .sort((a, b) => a.path.localeCompare(b.path)),
          files,
          authors,
          knowledge,
          recent: changes.recent,
        } satisfies CodeRepository;
      }
    );

    // Which of the issues named are bugs: only Jira knows.
    const counts = new Map<string, number>();
    for (const fileKeys of named.values()) {
      for (const keys of fileKeys.values()) {
        for (const [key, count] of keys) {
          counts.set(key, (counts.get(key) ?? 0) + count);
        }
      }
    }
    const wanted = [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_KEYS)
      .map(([key]) => key);
    const issues: CodeSnapshot["issues"] = {};
    for (let start = 0; start < wanted.length; start += KEYS_PER_LOOKUP) {
      const looked = await log.attempt("jira", "Issues named in changes", () =>
        this.issues.lookup(wanted.slice(start, start + KEYS_PER_LOOKUP))
      );
      if (!looked.ok) break;
      for (const [key, issue] of Object.entries(looked.value)) {
        if (issue.type?.toLowerCase() === "bug") issues[key] = issue;
      }
    }
    for (const [repositoryId, fileKeys] of named) {
      for (const file of repositories[repositoryId]?.files ?? []) {
        file.fixes = [...(fileKeys.get(file.path) ?? [])]
          .filter(([key]) => key in issues)
          .map(([key, changes]) => ({ key, changes }))
          .sort((a, b) => b.changes - a.changes);
      }
    }

    return {
      data: { windowDays, repositories, issues },
      problems: log.problems,
      outage: log.outage,
    };
  }
}
