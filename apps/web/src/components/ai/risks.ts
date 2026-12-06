import type {
  AiReference,
  ProjectSprints,
  Sprint,
  SprintIssue,
} from "@teamwise/contracts";

import { referenceSplitter } from "./text";

/** One thing a model says puts the sprint at risk. */
export type Risk = {
  /** The risk in a few words: what the model set in bold. */
  title: string | null;
  /** The issues it concerns and why. Markdown. */
  detail: string;
  /** What the model suggests the lead does about it. Markdown. */
  nextStep: string | null;
  /** Anything else it hung under the risk. Markdown, one entry a bullet. */
  more: Array<string>;
};

/** Risk notes taken apart, in the order the model wrote them. */
export type RiskReading = {
  /** The opening: whether the sprint is on course, and why. Markdown. */
  verdict: string;
  /** Most serious first. Empty when the model named none. */
  risks: Array<Risk>;
  /** Whatever followed the list. Markdown. */
  closing: string;
};

const BULLET = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/;
// A heading, a table or a code block: not the shape risk notes are asked for.
const OTHER_SHAPE = /^\s*(?:#{1,6}\s|\||```|~~~)/;
const BOLD_OPENING = /^(?:\*\*|__)(.+?)(?:\*\*|__)\s*[:.,;–—-]?\s*(.*)$/s;
const NEXT_STEP = /^(?:\*\*|__)?next steps?\s*:?(?:\*\*|__)?\s*:?\s*/i;
const NEXT_STEP_INLINE = /\s+(?:\*\*|__)?next steps?\s*:(?:\*\*|__)?\s*/i;

const indentOf = (space: string) => space.replace(/\t/g, "    ").length;

function asRisk(text: string, nested: Array<string>): Risk {
  const bold = BOLD_OPENING.exec(text);
  const title = bold ? bold[1]!.replace(/[:.]\s*$/, "").trim() : null;
  let detail = (bold ? bold[2]! : text).trim();
  let nextStep: string | null = null;
  const more: Array<string> = [];
  for (const line of nested) {
    if (nextStep === null && NEXT_STEP.test(line)) {
      nextStep = line.replace(NEXT_STEP, "").trim();
    } else {
      more.push(line);
    }
  }
  // A model that put the next step on the risk's own line.
  if (nextStep === null) {
    const inline = NEXT_STEP_INLINE.exec(detail);
    if (inline) {
      nextStep = detail.slice(inline.index + inline[0].length).trim();
      detail = detail.slice(0, inline.index).trim();
    }
  }
  return { title, detail, nextStep: nextStep || null, more };
}

/**
 * Takes risk notes apart into the shape `sprintRisks` in the backend's
 * AiService asks a model for: an opening sentence, then one bullet a risk
 * with the risk in bold and a "Next step:" bullet under it. The two change
 * together. Null when the text keeps to some other shape (headings, a
 * table), which is then drawn as ordinary text.
 */
export function readRisks(content: string): RiskReading | null {
  const verdict: Array<string> = [];
  const closing: Array<string> = [];
  const risks: Array<{ text: string; nested: Array<string> }> = [];
  let top: number | null = null;
  let afterBlank = false;
  let listEnded = false;

  for (const line of content.split("\n")) {
    if (OTHER_SHAPE.test(line)) return null;
    if (line.trim() === "") {
      afterBlank = true;
      continue;
    }
    const bullet = BULLET.exec(line);
    const current = risks.at(-1);
    if (bullet && !listEnded) {
      const indent = indentOf(bullet[1]!);
      top ??= indent;
      if (indent <= top || !current) {
        risks.push({ text: bullet[2]!.trim(), nested: [] });
      } else {
        current.nested.push(bullet[2]!.trim());
      }
    } else if (!current) {
      verdict.push(afterBlank && verdict.length > 0 ? `\n\n${line}` : line);
    } else if (listEnded || (afterBlank && !/^\s/.test(line))) {
      // Text set apart from the list, at the margin: the list is over.
      listEnded = true;
      closing.push(line.trim());
    } else if (current.nested.length > 0) {
      // A bullet that ran on to another line.
      current.nested[current.nested.length - 1] += ` ${line.trim()}`;
    } else {
      current.text += ` ${line.trim()}`;
    }
    afterBlank = false;
  }

  return {
    verdict: verdict
      .join(" ")
      .replace(/ ?\n\n ?/g, "\n\n")
      .trim(),
    risks: risks.map(({ text, nested }) => asRisk(text, nested)),
    closing: closing.join(" "),
  };
}

/** Every issue the Sprints screen holds for a Project, by key. */
export function issuesByKey(project: ProjectSprints): Map<string, SprintIssue> {
  const found = new Map<string, SprintIssue>();
  const keep = (issues: Array<SprintIssue>) => {
    for (const issue of issues) found.set(issue.key, issue);
  };
  for (const source of project.sources) {
    keep(source.openIssues);
    for (const board of source.boards) {
      // What is being worked last, so it is the one kept for a key that
      // a refresh caught in two places.
      keep(board.backlog);
      for (const sprint of board.upcomingSprints) keep(sprint.issues);
      keep(board.openIssues);
      for (const sprint of board.activeSprints) keep(sprint.issues);
    }
  }
  return found;
}

/** A Project's active sprints, across its Jira Sources and boards. */
export function activeSprints(project: ProjectSprints): Array<Sprint> {
  return project.sources.flatMap((source) =>
    source.boards.flatMap((board) => board.activeSprints)
  );
}

/** What a risk names, beside what teamwise holds about it. */
export type Evidence = {
  reference: AiReference;
  /** The issue as collected. Null for a Merge Request, or an issue no longer on the screen. */
  issue: SprintIssue | null;
};

/**
 * The issues and Merge Requests one risk names, each once and in the order
 * the model named them, so its reading can be checked against what was
 * collected.
 */
export function evidenceFor(
  risk: Risk,
  references: ReadonlyArray<AiReference>,
  issues: ReadonlyMap<string, SprintIssue>
): Array<Evidence> {
  const text = [risk.title, risk.detail, risk.nextStep, ...risk.more]
    .filter(Boolean)
    .join("\n");
  const named = new Map<string, AiReference>();
  for (const part of referenceSplitter(references)(text)) {
    if (typeof part !== "string") named.set(part.text, part);
  }
  return [...named.values()].map((reference) => ({
    reference,
    issue: issues.get(reference.text) ?? null,
  }));
}
