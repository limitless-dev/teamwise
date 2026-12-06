import { useMemo } from "react";

import type { AiNote, RepositoryDebt } from "@teamwise/contracts";

import { useAiStatus, useDebtOrder } from "@/hooks/api/use-ai";
import { readRisks } from "@/components/ai/risks";

/** Where a model put one file, and what it said of it. */
export type ModelPlace = {
  /** From 1. */
  rank: number;
  reason: string;
  nextStep: string | null;
};

/**
 * A model's order taken apart, by file path. The backend asks for the shape
 * risk notes have with the path as the bold opening (`debtOrder` in
 * AiService), so the same reader takes it apart; the two change together.
 * A path the Repository has no Finding for is one the model made up, and is
 * left out. Null when the text keeps to some other shape.
 */
export function readDebtOrder(
  note: Pick<AiNote, "content"> | null | undefined,
  paths: ReadonlyArray<string>
): { verdict: string; places: Map<string, ModelPlace> } | null {
  if (!note) return null;
  const reading = readRisks(note.content);
  if (!reading || reading.risks.length === 0) return null;
  const known = new Set(paths);
  const places = new Map<string, ModelPlace>();
  for (const risk of reading.risks) {
    const path = risk.title?.replace(/`/g, "").trim();
    if (!path || !known.has(path) || places.has(path)) continue;
    places.set(path, {
      rank: places.size + 1,
      reason: risk.detail,
      nextStep: risk.nextStep,
    });
  }
  return places.size > 0 ? { verdict: reading.verdict, places } : null;
}

/** The model's order of one Repository's Findings, for the table to show beside its own. */
export function useModelOrder(repository: RepositoryDebt) {
  const status = useAiStatus();
  const configured = status.data?.configured === true;
  const order = useDebtOrder(repository.repositoryId, configured);
  const note = order.data ?? null;
  const reading = useMemo(
    () =>
      readDebtOrder(
        note,
        repository.findings.map((finding) => finding.path)
      ),
    [note, repository.findings]
  );
  return { configured, note, reading };
}
