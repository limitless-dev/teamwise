import { createContext, useContext } from "react";

/** What every issue table on the sprints screen needs to know about Jira. */
export interface SprintsJira {
  /** The name of Jira's QA field, or null when it has none teamwise found. */
  qaField: string | null;
}

const SprintsJiraContext = createContext<SprintsJira>({ qaField: null });

export const SprintsJiraProvider = SprintsJiraContext.Provider;

export const useSprintsJira = () => useContext(SprintsJiraContext);
