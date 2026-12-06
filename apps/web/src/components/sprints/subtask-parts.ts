import {
  DISCIPLINE_LABELS,
  DISCIPLINES,
  type Discipline,
  type SprintIssue,
} from "@teamwise/contracts";

/**
 * The part of a story a Sub-task says it is, read from how its summary
 * opens: the team writes "frontend - <story>" and "backend - <story>".
 */
export interface SubtaskPart {
  /** The same for every spelling of one part: "frontend" for "Front-end". */
  id: string;
  label: string;
  /** Set when the part is one a Member can be said to work on. */
  discipline: Discipline | null;
}

/** How a Discipline may be written at the start of a summary. */
const SPELLINGS: Record<string, Discipline> = {
  frontend: "frontend",
  front: "frontend",
  fe: "frontend",
  backend: "backend",
  back: "backend",
  be: "backend",
};

/** "[Frontend] …" and "frontend - …": an opening set apart from the rest. */
const SET_APART = [/^\[([^\]]+)\]\s*\S/, /^(.+?)\s+[-–—]\s+\S/];
/** "Frontend: …". A colon is common in any summary, so it needs a known word. */
const BEFORE_COLON = /^([^:]+):\s+\S/;

/** An opening longer than this is a sentence, not the name of a part. */
const LONGEST = 24;
const MOST_WORDS = 2;

const idOf = (opening: string) =>
  opening.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function subtaskPart(summary: string): SubtaskPart | null {
  const text = summary.trim();
  for (const pattern of [...SET_APART, BEFORE_COLON]) {
    const opening = pattern.exec(text)?.[1]?.trim();
    if (!opening) continue;
    const id = idOf(opening);
    const discipline = SPELLINGS[id] ?? null;
    if (discipline) {
      return {
        id: discipline,
        label: DISCIPLINE_LABELS[discipline],
        discipline,
      };
    }
    if (
      pattern !== BEFORE_COLON &&
      id !== "" &&
      opening.length <= LONGEST &&
      opening.split(/\s+/).length <= MOST_WORDS
    ) {
      return { id, label: opening, discipline: null };
    }
  }
  return null;
}

/** Sub-tasks that are the same part of their stories, or one that says none. */
export interface PartGroup extends SubtaskPart {
  subtasks: Array<SprintIssue>;
  /** A Sub-task whose summary names no part: it stands alone. */
  alone: boolean;
}

/**
 * Sorts Sub-tasks by their part: the Disciplines first, then the other
 * parts by name, then each Sub-task that names none, in the order given.
 */
export function groupByPart(subtasks: Array<SprintIssue>): Array<PartGroup> {
  const named = new Map<string, PartGroup>();
  const alone: Array<PartGroup> = [];
  for (const subtask of subtasks) {
    const part = subtaskPart(subtask.summary);
    if (!part) {
      alone.push({
        id: subtask.key,
        label: subtask.key,
        discipline: null,
        subtasks: [subtask],
        alone: true,
      });
      continue;
    }
    const group = named.get(part.id);
    if (group) group.subtasks.push(subtask);
    else named.set(part.id, { ...part, subtasks: [subtask], alone: false });
  }
  const place = (group: PartGroup) =>
    group.discipline
      ? DISCIPLINES.indexOf(group.discipline)
      : DISCIPLINES.length;
  return [
    ...[...named.values()].sort(
      (a, b) => place(a) - place(b) || a.label.localeCompare(b.label)
    ),
    ...alone,
  ];
}
