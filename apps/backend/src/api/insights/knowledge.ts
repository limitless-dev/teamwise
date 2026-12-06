import type {
  Area,
  AreaKnowledge,
  AreaStanding,
  AuthorStanding,
  KnowledgeHolder,
} from "@teamwise/contracts";

import type { CodeKnowledge, ReviewedChange } from "../../collect/snapshots";
import { areaFinder } from "./areas";

const DAY_MS = 86_400_000;
/** Knowledge is whole for this long after someone last worked in an Area. */
const FRESH_DAYS = 365;
/** After that it halves with every further stretch of this long. */
const HALF_LIFE_DAYS = 365;
/** Reviewing a changed line teaches this much of writing one. */
const REVIEW_PART = 0.5;
/** How many holders of an Area are listed. */
const KEEP_HOLDERS = 8;

/** Who an address or a GitLab username turns out to be. */
export type KnownPerson = {
  /** A Member's ID, or the address of an Author who is not one. */
  id: string;
  memberId: string | null;
  name: string;
  standing: AuthorStanding;
};

export type KnowledgeContext = {
  areas: readonly Area[];
  /** By e-mail address. An Author nobody sorted is not in it. */
  byEmail: ReadonlyMap<string, KnownPerson>;
  /** Members by GitLab username, for who reviewed. */
  byUsername: ReadonlyMap<string, KnownPerson>;
  ownerShare: number;
  secondShare: number;
  now: number;
  /** The Member to work it out without: "what if they leave". */
  without: string | null;
};

/** How much of what someone knew is left, by when they were last there. */
export function fade(lastAt: string | null, now: number): number {
  if (!lastAt) return 1;
  const days = (now - Date.parse(lastAt)) / DAY_MS;
  return days <= FRESH_DAYS
    ? 1
    : Math.pow(0.5, (days - FRESH_DAYS) / HALF_LIFE_DAYS);
}

type Held = {
  person: KnownPerson;
  lines: number;
  credit: number;
  reviews: number;
  lastAt: string | null;
};

const later = (a: string | null, b: string | null) =>
  a === null ? b : b === null ? a : a > b ? a : b;

/**
 * What Knowledge of an Area comes to, given what each person holds of it.
 * `gone` is who counts as no longer here.
 */
export function standingOf(
  held: ReadonlyArray<{ id: string; knowledge: number; here: boolean }>,
  ownerShare: number,
  secondShare: number
): { standing: AreaStanding; ownerId: string | null; gone: number } {
  const total = held.reduce((sum, holder) => sum + holder.knowledge, 0);
  if (total <= 0) return { standing: "unknown", ownerId: null, gone: 0 };
  const here = held
    .filter((holder) => holder.here)
    .sort((a, b) => b.knowledge - a.knowledge);
  const hereTotal = here.reduce((sum, holder) => sum + holder.knowledge, 0);
  const gone = 1 - hereTotal / total;
  if (hereTotal / total < secondShare) {
    return { standing: "orphaned", ownerId: null, gone };
  }
  const [first, second] = here;
  const single =
    first !== undefined &&
    first.knowledge / hereTotal >= ownerShare &&
    (second === undefined || second.knowledge / hereTotal < secondShare);
  return single
    ? { standing: "single_owner", ownerId: first.id, gone }
    : { standing: "shared", ownerId: null, gone };
}

/**
 * The Knowledge of each Area of one Repository: the lines of each person
 * that still stand, plus part of what they reviewed, fading once they have
 * been away from the Area for a year.
 */
export function areaKnowledge(
  knowledge: CodeKnowledge,
  sizes: ReadonlyArray<{ path: string; files: number; lines: number }>,
  context: KnowledgeContext
): AreaKnowledge[] {
  const areaOf = areaFinder(context.areas);
  const ofFolder = (folder: string) => areaOf(folder ? `${folder}/.` : ".");
  const byArea = new Map<string, Map<string, Held>>();
  const heldBy = (area: string, person: KnownPerson) => {
    const holders = byArea.get(area) ?? new Map<string, Held>();
    byArea.set(area, holders);
    let held = holders.get(person.id);
    if (!held) {
      held = { person, lines: 0, credit: 0, reviews: 0, lastAt: null };
      holders.set(person.id, held);
    }
    return held;
  };
  const personAt = (index: number): KnownPerson | null => {
    const email = knowledge.authors[index];
    if (!email) return null;
    return (
      context.byEmail.get(email) ?? {
        id: email,
        memberId: null,
        name: email,
        standing: "unsorted",
      }
    );
  };

  for (const folder of knowledge.folders) {
    const area = ofFolder(folder.path);
    for (const [index, lines] of folder.lines) {
      const person = personAt(index);
      if (person && person.standing !== "ignored") {
        heldBy(area, person).lines += lines;
      }
    }
    for (const [index, at] of folder.touched) {
      const person = personAt(index);
      if (person && person.standing !== "ignored") {
        const held = heldBy(area, person);
        held.lastAt = later(held.lastAt, at);
      }
    }
  }

  const since = context.now - FRESH_DAYS * DAY_MS;
  for (const change of knowledge.merged) {
    if (!change.mergedAt || Date.parse(change.mergedAt) < since) continue;
    const changed = new Map<string, number>();
    for (const [folder, lines] of change.folders) {
      const area = ofFolder(folder);
      changed.set(area, (changed.get(area) ?? 0) + lines);
    }
    for (const username of change.reviewers) {
      const person = context.byUsername.get(username);
      // Reviewing one's own change teaches nothing new.
      if (!person || username === change.author) continue;
      for (const [area, lines] of changed) {
        const held = heldBy(area, person);
        held.credit += lines * REVIEW_PART;
        held.reviews += 1;
        held.lastAt = later(held.lastAt, change.mergedAt);
      }
    }
  }

  const totals = new Map<string, { files: number; lines: number }>();
  for (const folder of sizes) {
    const area = ofFolder(folder.path);
    const total = totals.get(area) ?? { files: 0, lines: 0 };
    total.files += folder.files;
    total.lines += folder.lines;
    totals.set(area, total);
  }

  const names = new Set([
    ...context.areas.map((area) => area.name),
    ...totals.keys(),
    ...byArea.keys(),
  ]);
  return [...names]
    .map((name): AreaKnowledge => {
      const size = totals.get(name) ?? { files: 0, lines: 0 };
      const held = [...(byArea.get(name)?.values() ?? [])].map((holder) => ({
        ...holder,
        id: holder.person.id,
        // Reviews alone do not make someone know more than half an Area.
        knowledge:
          (holder.lines + Math.min(holder.credit, size.lines * 0.5)) *
          fade(holder.lastAt, context.now),
      }));
      const judge = (without: string | null) =>
        standingOf(
          held.map((holder) => ({
            id: holder.id,
            knowledge: holder.knowledge,
            here:
              holder.person.standing !== "left" &&
              (without === null || holder.person.memberId !== without),
          })),
          context.ownerShare,
          context.secondShare
        );
      const now = judge(context.without);
      const total = held.reduce((sum, holder) => sum + holder.knowledge, 0);
      const holders: KnowledgeHolder[] = held
        .filter((holder) => holder.knowledge > 0)
        .sort((a, b) => b.knowledge - a.knowledge)
        .slice(0, KEEP_HOLDERS)
        .map((holder) => ({
          id: holder.id,
          memberId: holder.person.memberId,
          name: holder.person.name,
          standing: holder.person.standing,
          share: total > 0 ? holder.knowledge / total : 0,
          lines: holder.lines,
          reviews: holder.reviews,
          lastAt: holder.lastAt,
        }));
      const owner = holders.find((holder) => holder.id === now.ownerId);
      return {
        name,
        files: size.files,
        lines: size.lines,
        standing: now.standing,
        before: context.without ? judge(null).standing : null,
        owner: owner ? { id: owner.id, name: owner.name } : null,
        gone: now.gone,
        holders,
      };
    })
    .filter((area) => area.files > 0 || area.holders.length > 0)
    .sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name));
}

export type ReviewCandidate = {
  memberId: string;
  name: string;
  gitlabUsername: string | null;
};

/**
 * For an open Merge Request that touches a single-owner Area and has no
 * reviewer but the owner: the Member whose review would give the Area a
 * second person. Someone who already knows a little of it is preferred, so
 * the review is worth having; then whoever has the fewest reviews waiting.
 */
export function suggestReviewer(
  change: ReviewedChange,
  areas: readonly AreaKnowledge[],
  areaOfFolder: (folder: string) => string,
  candidates: readonly ReviewCandidate[],
  waitingOn: ReadonlyMap<string, number>
): { area: AreaKnowledge; suggested: ReviewCandidate; reason: string } | null {
  // A draft is not yet asking for anyone's review.
  if (change.draft) return null;
  const changed = new Map<string, number>();
  for (const [folder, lines] of change.folders) {
    const area = areaOfFolder(folder);
    changed.set(area, (changed.get(area) ?? 0) + lines);
  }
  const touched = areas
    .filter(
      (area) => area.standing === "single_owner" && changed.has(area.name)
    )
    .sort((a, b) => changed.get(b.name)! - changed.get(a.name)!);
  for (const area of touched) {
    const owner = candidates.find(
      (candidate) => candidate.memberId === area.owner?.id
    );
    const others = change.reviewers.filter(
      (username) => username !== owner?.gitlabUsername
    );
    // Someone besides the owner is already looking at it.
    if (others.length > 0) continue;
    const share = (candidate: ReviewCandidate) =>
      area.holders.find((holder) => holder.memberId === candidate.memberId)
        ?.share ?? 0;
    const waiting = (candidate: ReviewCandidate) =>
      waitingOn.get(candidate.gitlabUsername ?? "") ?? 0;
    const [suggested] = candidates
      .filter(
        (candidate) =>
          candidate.memberId !== area.owner?.id &&
          candidate.gitlabUsername !== null &&
          candidate.gitlabUsername !== change.author
      )
      .sort(
        (a, b) =>
          share(b) - share(a) ||
          waiting(a) - waiting(b) ||
          a.name.localeCompare(b.name)
      );
    if (!suggested) continue;
    const known = share(suggested);
    return {
      area,
      suggested,
      reason:
        known > 0
          ? `${suggested.name} already knows a little of ${area.name} (${Math.round(known * 100)}%), so the review would build on it.`
          : waiting(suggested) === 0
            ? `${suggested.name} has no review waiting and would be the second person to know ${area.name}.`
            : `${suggested.name} has the fewest reviews waiting and would be the second person to know ${area.name}.`,
    };
  }
  return null;
}
