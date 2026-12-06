import type { AiReference } from "@teamwise/contracts";

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Cuts text at the references it names: plain stretches stay strings and
 * each mention becomes its reference. A reference ends where its name does,
 * so ATLAS-14 is not found inside ATLAS-142.
 */
export function referenceSplitter(
  references: ReadonlyArray<AiReference>
): (text: string) => Array<string | AiReference> {
  const byText = new Map(references.map((found) => [found.text, found]));
  if (byText.size === 0) return (text) => [text];
  // Longest first, so a name that begins another never wins over it.
  const names = [...byText.keys()].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(?<![\\w/])(${names.map(escaped).join("|")})(?!\\w)`,
    "g"
  );
  return (text) =>
    text
      .split(pattern)
      .filter((part) => part.length > 0)
      .map((part) => byText.get(part) ?? part);
}

/**
 * The first thing a model's text says, without its Markdown, for the one
 * line shown while the text is folded away.
 */
export function opening(content: string): string {
  const line =
    content
      .split("\n")
      .map((candidate) => candidate.trim())
      .find((candidate) => candidate.length > 0) ?? "";
  return line
    .replace(/^(?:#{1,6}|[-*+>]|\d+[.)])\s+/, "")
    .replace(/\*\*|__|[*`]/g, "");
}
