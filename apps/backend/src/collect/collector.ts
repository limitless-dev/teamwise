import type { CollectionProblem } from "@teamwise/contracts";

import type { Workspace } from "./workspace";

export type Collected<T> = {
  data: T;
  problems: CollectionProblem[];
  /**
   * True when Jira or GitLab as a whole could not be reached, so `data` is
   * emptier than reality rather than a true reading.
   */
  outage: boolean;
};

/** Reads one kind of data from Jira and GitLab for everything set up. */
export interface Collector<T> {
  collect(workspace: Workspace): Promise<Collected<T>>;
}

/** How many Repositories or Jira Sources are read at the same time. */
export const PARALLEL = 4;
