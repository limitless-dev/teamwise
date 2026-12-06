/** A changed file as a Merge Request review needs it. */
export type ChangedFile = {
  path: string;
  diff: string;
  state: "added" | "deleted" | "changed";
};

/**
 * Files whose changes say little to a reviewer: lockfiles, generated and
 * minified output, snapshots, binaries. They are shown only once everything
 * else has been.
 */
const NOISE = [
  /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|composer\.lock|Gemfile\.lock|poetry\.lock|Cargo\.lock|go\.sum|Pipfile\.lock)$/,
  /\.(min\.(js|css)|map|snap|lock|svg|png|jpe?g|gif|ico|pdf|woff2?|ttf)$/i,
  /(^|\/)(dist|build|vendor|node_modules|__snapshots__|generated)\//,
  /\.(generated|g)\.[a-z]+$/i,
];

export const isNoise = (path: string) =>
  NOISE.some((pattern) => pattern.test(path));

/**
 * A diff cut to `max` characters at the end of a hunk, so the model never
 * reads half a change. A first hunk that is itself too long is cut at the
 * end of a line.
 */
export function cutAtHunks(
  diff: string,
  max: number
): { text: string; hunksShown: number; hunks: number } {
  const hunks = diff.split(/^(?=@@ )/m).filter((hunk) => hunk.length > 0);
  if (diff.length <= max) {
    return { text: diff, hunksShown: hunks.length, hunks: hunks.length };
  }
  let text = "";
  let hunksShown = 0;
  for (const hunk of hunks) {
    if (text.length + hunk.length > max) break;
    text += hunk;
    hunksShown++;
  }
  if (hunksShown === 0 && hunks[0]) {
    const cut = hunks[0].slice(0, max);
    const lineEnd = cut.lastIndexOf("\n");
    text = lineEnd > 0 ? cut.slice(0, lineEnd + 1) : cut;
  }
  return { text, hunksShown, hunks: hunks.length };
}

const SLIVER = 400;

const heading = (file: ChangedFile) =>
  `### ${file.path}${file.state === "added" ? " (new file)" : file.state === "deleted" ? " (deleted)" : ""}`;

/**
 * The changes laid out within `budget` characters. Every file gets an equal
 * share of the room; what a small file leaves unused goes to the larger
 * ones, so one long file cannot crowd the others out. Noise is fitted last,
 * into whatever is left. Files keep GitLab's order.
 */
export function fitDiffs(
  files: readonly ChangedFile[],
  budget: number
): { shown: string[]; left: string[]; whole: boolean; used: number } {
  const allowance = new Map<ChangedFile, number>();
  let remaining = budget;
  for (const group of [
    files.filter((file) => !isNoise(file.path)),
    files.filter((file) => isNoise(file.path)),
  ]) {
    const smallestFirst = [...group].sort(
      (a, b) => a.diff.length - b.diff.length
    );
    smallestFirst.forEach((file, index) => {
      const share = Math.floor(remaining / (smallestFirst.length - index));
      const given = Math.min(file.diff.length, Math.max(0, share));
      allowance.set(file, given);
      remaining -= given;
    });
  }

  const shown: string[] = [];
  const left: string[] = [];
  let whole = true;
  let used = 0;
  for (const file of files) {
    const cut = cutAtHunks(file.diff, allowance.get(file) ?? 0);
    // A few lines from the top of a hunk tell a reviewer nothing.
    const sliver = cut.hunksShown === 0 && cut.text.length < SLIVER;
    if (file.diff.length > 0 && sliver) {
      left.push(file.path);
      whole = false;
      continue;
    }
    used += cut.text.length;
    const partial = cut.text.length < file.diff.length;
    if (partial) whole = false;
    shown.push(
      `${heading(file)}\n${cut.text}${
        partial
          ? `${cut.text.endsWith("\n") ? "" : "\n"}… (cut short: ${cut.hunksShown} of ${cut.hunks} hunks shown)`
          : ""
      }`
    );
  }
  return { shown, left, whole, used };
}

/** Text held to `max` characters, saying so when it was longer. */
export function capped(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}\n… (cut short)` : text;
}
