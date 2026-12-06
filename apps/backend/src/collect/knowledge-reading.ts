import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { RepositoryClone } from "../integrations/git/repository-clones";
import { isSource } from "./code-reading";
import { mapLimit } from "./helpers";

const RECORD = "\x1e";
const FIELD = "\x1f";
const END_OF_HEADER = "\x1d";

/** Files read side by side when working out who wrote their lines. */
const BLAMES_AT_ONCE = 4;
/** A file longer than this is data or generated, whatever its name. */
const LONGEST_FILE = 20_000;

export const folderOf = (file: string) =>
  file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : "";

/** E-mail address, in lower case, to lines. */
type Lines = Record<string, number>;

/**
 * Who wrote the lines of one file as it stands, from `git blame`. Changes
 * to white space alone do not make a line somebody else's.
 */
export function readBlame(porcelain: string): Lines {
  const mailOf = new Map<string, string>();
  const linesOf = new Map<string, number>();
  let commit = "";
  for (const line of porcelain.split("\n")) {
    // "<commit> <line then> <line now> [<lines in the group>]" opens each line.
    if (/^[0-9a-f]{40} \d+ \d+/.test(line)) {
      commit = line.slice(0, 40);
      linesOf.set(commit, (linesOf.get(commit) ?? 0) + 1);
    } else if (line.startsWith("author-mail ")) {
      mailOf.set(commit, line.slice(12).replace(/^<|>$/g, "").toLowerCase());
    }
  }
  const lines: Lines = {};
  for (const [sha, count] of linesOf) {
    const mail = mailOf.get(sha);
    if (mail) lines[mail] = (lines[mail] ?? 0) + count;
  }
  return lines;
}

/**
 * What was worked out for a file's contents before, so a file that has not
 * changed is not read again. It lives inside the clone and goes with it.
 */
class BlameCache {
  private entries: Record<string, Lines> = {};
  private readonly file: string;

  constructor(clone: RepositoryClone) {
    this.file = path.join(clone.dir, "teamwise-blame.json");
  }

  async load() {
    try {
      const stored: unknown = JSON.parse(await readFile(this.file, "utf8"));
      if (typeof stored === "object" && stored !== null) {
        this.entries = stored as Record<string, Lines>;
      }
    } catch {
      // No cache yet, or one that cannot be read: everything is read anew.
    }
  }

  get(key: string): Lines | undefined {
    return this.entries[key];
  }

  /** Keeps what is still in use and forgets the rest. */
  async save(inUse: Map<string, Lines>) {
    this.entries = Object.fromEntries(inUse);
    await writeFile(this.file, JSON.stringify(this.entries)).catch(
      () => undefined
    );
  }
}

/**
 * Who wrote the lines that stand on a branch, folder by folder. Reading a
 * file's lines is slow, so each file is read once and remembered until its
 * contents change, and a first reading of a large Repository stops at
 * `budgetMs` and carries on at the next collection.
 */
export async function readStanding(
  clone: RepositoryClone,
  branch: string,
  lineCounts: Map<string, number>,
  budgetMs: number
): Promise<{
  byFolder: Map<string, Map<string, number>>;
  /** Files whose lines were attributed, of those there are. */
  read: number;
  total: number;
}> {
  const tree = await clone.read(["ls-tree", "-r", branch]);
  const files: Array<{ path: string; blob: string }> = [];
  for (const row of tree.split("\n")) {
    // "<mode> blob <id>\t<path>"
    const match = /^\d+ blob ([0-9a-f]+)\t(.+)$/.exec(row);
    if (!match) continue;
    const lines = lineCounts.get(match[2]!);
    // Only text files have a line count; a binary has no author of lines.
    if (lines === undefined || lines > LONGEST_FILE || !isSource(match[2]!)) {
      continue;
    }
    files.push({ path: match[2]!, blob: match[1]! });
  }

  const cache = new BlameCache(clone);
  await cache.load();
  const startedAt = Date.now();
  const known = new Map<string, Lines>();
  const byFolder = new Map<string, Map<string, number>>();
  let read = 0;

  await mapLimit(files, BLAMES_AT_ONCE, async (file) => {
    // The same contents under another path have another history.
    const key = `${file.blob}:${file.path}`;
    let lines = cache.get(key);
    if (!lines) {
      if (Date.now() - startedAt > budgetMs) return;
      const porcelain = await clone
        .read(["blame", "-w", "--porcelain", branch, "--", file.path])
        .catch(() => null);
      if (porcelain === null) return;
      lines = readBlame(porcelain);
    }
    known.set(key, lines);
    read += 1;
    const folder = folderOf(file.path);
    const totals = byFolder.get(folder) ?? new Map<string, number>();
    for (const [mail, count] of Object.entries(lines)) {
      totals.set(mail, (totals.get(mail) ?? 0) + count);
    }
    byFolder.set(folder, totals);
  });

  await cache.save(known);
  return { byFolder, read, total: files.length };
}

/**
 * When each Author last changed anything in each folder, over the whole
 * history of the branch: what they knew fades from then.
 */
export async function readTouches(
  clone: RepositoryClone,
  branch: string
): Promise<Map<string, Map<string, string>>> {
  const out = await clone.read([
    "log",
    branch,
    "--no-merges",
    "--no-renames",
    "--name-only",
    `--format=${RECORD}%aE${FIELD}%aI${END_OF_HEADER}`,
  ]);
  const touches = new Map<string, Map<string, string>>();
  for (const record of out.split(RECORD)) {
    const end = record.indexOf(END_OF_HEADER);
    if (end < 0) continue;
    const [mail = "", at = ""] = record.slice(0, end).split(FIELD);
    const when = new Date(at);
    if (!mail || Number.isNaN(when.getTime())) continue;
    const iso = when.toISOString();
    const who = mail.toLowerCase();
    const folders = new Set<string>();
    for (const file of record.slice(end + 1).split("\n")) {
      if (file && isSource(file)) folders.add(folderOf(file));
    }
    for (const folder of folders) {
      const byAuthor = touches.get(folder) ?? new Map<string, string>();
      // Newest first: the first time seen is the last time they were there.
      if (!byAuthor.has(who)) byAuthor.set(who, iso);
      touches.set(folder, byAuthor);
    }
  }
  return touches;
}

/** How many lines a diff adds and removes. A diff GitLab left out counts as one. */
export function changedLines(diff: string | null | undefined): number {
  if (!diff) return 1;
  let count = 0;
  for (const line of diff.split("\n")) {
    if (
      (line.startsWith("+") && !line.startsWith("+++")) ||
      (line.startsWith("-") && !line.startsWith("---"))
    ) {
      count += 1;
    }
  }
  return Math.max(1, count);
}
