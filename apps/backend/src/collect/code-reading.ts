import type { RepositoryClone } from "../integrations/git/repository-clones";
import type { IssueKeyFinder } from "./helpers";

/** Files that are written by tools, not people: they say nothing of debt. */
const NOT_SOURCE =
  /(^|\/)(node_modules|vendor|dist|build|target|\.yarn|__snapshots__)\/|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|composer\.lock|Gemfile\.lock|poetry\.lock|Cargo\.lock|go\.sum)$|\.(min\.js|min\.css|map|snap|svg|lock)$/;

export const isSource = (path: string) => !NOT_SOURCE.test(path);

export type FileHistory = {
  path: string;
  changes: number;
  /** Lines added and removed. */
  churn: number;
  /** E-mail address, in lower case, to how many of the changes were theirs. */
  authors: Map<string, number>;
  lastChangedAt: string | null;
  /** Issue key to how many of the changes named it. */
  keys: Map<string, number>;
};

export type AuthorHistory = {
  email: string;
  name: string;
  commits: number;
  firstAt: string;
  lastAt: string;
};

export type Marker = { line: number; text: string };

/** How many of the latest changes are kept with their subject. */
const KEEP_RECENT = 150;

const RECORD = "\x1e";
const FIELD = "\x1f";
const END_OF_HEADER = "\x1d";

/**
 * What changed on a branch since a day, file by file. Merges are left out:
 * a merge carries no change of its own.
 */
export async function readChanges(
  clone: RepositoryClone,
  branch: string,
  sinceDays: number,
  findKeys: IssueKeyFinder
): Promise<{
  commits: number;
  lastCommitAt: string | null;
  files: Map<string, FileHistory>;
  /** The latest changes, newest first. */
  recent: Array<{ at: string; subject: string; folders: string[] }>;
}> {
  const out = await clone.read([
    "log",
    branch,
    "--no-merges",
    "--no-renames",
    `--since=${sinceDays}.days`,
    "--numstat",
    `--format=${RECORD}%H${FIELD}%aE${FIELD}%aI${FIELD}%s${FIELD}%b${END_OF_HEADER}`,
  ]);
  const files = new Map<string, FileHistory>();
  const recent: Array<{ at: string; subject: string; folders: string[] }> = [];
  let commits = 0;
  let lastCommitAt: string | null = null;
  for (const record of out.split(RECORD)) {
    const end = record.indexOf(END_OF_HEADER);
    if (end < 0) continue;
    const [, email = "", at = "", subject = "", body = ""] = record
      .slice(0, end)
      .split(FIELD);
    const when = new Date(at);
    if (Number.isNaN(when.getTime())) continue;
    const iso = when.toISOString();
    commits += 1;
    // Newest first, so the first one read is the latest.
    lastCommitAt ??= iso;
    const keys = findKeys(subject, body);
    const folders = new Set<string>();
    for (const line of record.slice(end + 1).split("\n")) {
      const [added, removed, path] = line.split("\t");
      if (!path || !isSource(path)) continue;
      folders.add(
        path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ""
      );
      let file = files.get(path);
      if (!file) {
        file = {
          path,
          changes: 0,
          churn: 0,
          authors: new Map(),
          lastChangedAt: iso,
          keys: new Map(),
        };
        files.set(path, file);
      }
      file.changes += 1;
      // A binary file has "-" for both.
      file.churn += (Number(added) || 0) + (Number(removed) || 0);
      const who = email.toLowerCase();
      file.authors.set(who, (file.authors.get(who) ?? 0) + 1);
      for (const key of keys) file.keys.set(key, (file.keys.get(key) ?? 0) + 1);
    }
    if (recent.length < KEEP_RECENT && folders.size > 0) {
      recent.push({
        at: iso,
        subject: subject.slice(0, 200),
        folders: [...folders],
      });
    }
  }
  return { commits, lastCommitAt, files, recent };
}

/** Everyone who ever wrote a change on the branch, however long ago. */
export async function readAuthors(
  clone: RepositoryClone,
  branch: string
): Promise<AuthorHistory[]> {
  const out = await clone.read([
    "log",
    branch,
    "--no-merges",
    `--format=%aN${FIELD}%aE${FIELD}%aI`,
  ]);
  const authors = new Map<string, AuthorHistory>();
  for (const line of out.split("\n")) {
    const [name, rawEmail, at] = line.split(FIELD);
    if (!name || !rawEmail || !at) continue;
    const when = new Date(at);
    if (Number.isNaN(when.getTime())) continue;
    const iso = when.toISOString();
    const email = rawEmail.toLowerCase();
    const author = authors.get(email);
    if (!author) {
      // Newest first: the first name seen is the one they use now.
      authors.set(email, {
        email,
        name,
        commits: 1,
        firstAt: iso,
        lastAt: iso,
      });
    } else {
      author.commits += 1;
      if (iso < author.firstAt) author.firstAt = iso;
      if (iso > author.lastAt) author.lastAt = iso;
    }
  }
  return [...authors.values()].sort((a, b) => b.commits - a.commits);
}

/** How many lines each text file on the branch has. */
export async function readLineCounts(
  clone: RepositoryClone,
  branch: string
): Promise<Map<string, number>> {
  const out = await clone.read(["grep", "-I", "-c", "-z", "", branch], {
    emptyOnExit1: true,
  });
  const lines = new Map<string, number>();
  const prefix = `${branch}:`;
  for (const row of out.split("\n")) {
    const [name, count] = row.split("\0");
    if (!name?.startsWith(prefix) || !count) continue;
    const path = name.slice(prefix.length);
    if (isSource(path)) lines.set(path, Number(count) || 0);
  }
  return lines;
}

/** The TODO, FIXME, HACK and XXX notes in the files as they stand. */
export async function readMarkers(
  clone: RepositoryClone,
  branch: string
): Promise<Map<string, Marker[]>> {
  const out = await clone.read(
    ["grep", "-I", "-n", "-z", "-w", "-E", "TODO|FIXME|HACK|XXX", branch],
    { emptyOnExit1: true }
  );
  const markers = new Map<string, Marker[]>();
  const prefix = `${branch}:`;
  for (const row of out.split("\n")) {
    const [name, line, ...text] = row.split("\0");
    if (!name?.startsWith(prefix) || !line) continue;
    const path = name.slice(prefix.length);
    if (!isSource(path)) continue;
    const list = markers.get(path) ?? [];
    list.push({
      line: Number(line) || 0,
      text: text.join("").trim().slice(0, 160),
    });
    markers.set(path, list);
  }
  return markers;
}
