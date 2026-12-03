import { Injectable } from "@nestjs/common";

import { issueKeyFinder, type IssueKeyFinder } from "./helpers";
import { SnapshotStore } from "./snapshot.store";
import { sprintsSnapshotSchema } from "./snapshots";
import type { Workspace } from "./workspace";

/**
 * Which Jira project keys are in use, so that "ATLAS-142" in a commit
 * message is read as an issue while "UTF-8" is not. They come from the Jira
 * Sources and from the issues the sprint collector has already seen.
 */
@Injectable()
export class KnownIssueKeys {
  constructor(private readonly snapshots: SnapshotStore) {}

  async finder(workspace: Workspace): Promise<IssueKeyFinder> {
    const prefixes = new Set<string>();
    for (const project of workspace.projects) {
      for (const source of project.jiraSources) {
        if (source.kind === "PROJECT") prefixes.add(source.externalId);
      }
    }
    const sprints = await this.snapshots.read("sprints", sprintsSnapshotSchema);
    for (const project of sprints?.projects ?? []) {
      for (const source of project.sources) {
        const issues = [
          ...source.openIssues,
          ...source.boards.flatMap((board) => [
            ...board.openIssues,
            ...board.activeSprints.flatMap((sprint) => sprint.issues),
          ]),
        ];
        for (const issue of issues) prefixes.add(issue.key.split("-")[0]!);
      }
    }
    return issueKeyFinder(prefixes);
  }
}
