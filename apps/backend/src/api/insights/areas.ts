import type { Area } from "@teamwise/contracts";

/** Folders that only hold other things: an Area is what is inside them. */
const CONTAINERS = new Set([
  "src",
  "app",
  "apps",
  "packages",
  "services",
  "lib",
  "libs",
  "modules",
  "features",
  "pages",
  "internal",
  "pkg",
  "cmd",
]);
const DEEPEST = 3;

/** What a file outside every Area is counted under. */
export const NO_AREA = "Everything else";

/**
 * The Areas teamwise proposes for a Repository from its folders: each
 * top-level folder, looking inside the ones that only hold other things
 * ("src", "packages"). Files at the top level belong to none.
 */
export function proposeAreas(folders: readonly string[]): Area[] {
  const paths = new Set<string>();
  for (const folder of folders) {
    if (!folder) continue;
    const parts = folder.split("/");
    let depth = 1;
    while (
      depth < DEEPEST &&
      depth < parts.length &&
      CONTAINERS.has(parts[depth - 1]!.toLowerCase())
    ) {
      depth += 1;
    }
    paths.add(parts.slice(0, depth).join("/"));
  }
  // A folder that holds files of its own beside the folders that became
  // Areas ("src" with a main file in it) is left to "Everything else".
  const names = new Map<string, number>();
  const last = (path: string) => path.split("/").at(-1)!;
  for (const path of paths) {
    names.set(last(path), (names.get(last(path)) ?? 0) + 1);
  }
  return [...paths]
    .filter(
      (path) =>
        !CONTAINERS.has(last(path).toLowerCase()) ||
        ![...paths].some((other) => other.startsWith(`${path}/`))
    )
    .map((path) => ({
      // Two folders with one name ("src/auth", "test/auth") keep their paths.
      name: names.get(last(path)) === 1 ? last(path) : path,
      paths: [path],
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Tells which Area a file belongs to: the one with the closest path above it. */
export function areaFinder(areas: readonly Area[]) {
  const byPath = areas
    .flatMap((area) => area.paths.map((path) => ({ path, name: area.name })))
    .sort((a, b) => b.path.length - a.path.length);
  return (file: string): string =>
    byPath.find(({ path }) => file === path || file.startsWith(`${path}/`))
      ?.name ?? NO_AREA;
}
