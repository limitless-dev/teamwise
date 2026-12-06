import type { EnvironmentMerge } from "@teamwise/contracts";

import type { WorkspaceRepository } from "./workspace";

type Flow = Pick<WorkspaceRepository, "environments" | "deploymentPaths">;

/**
 * What merging `sourceBranch` into `targetBranch` is in a Repository's flow:
 * a Deployment when its Deployment Paths lead from the source's Environment
 * to the target's, a Merge down when they lead the other way, null when a
 * branch is no Environment's or no path leads between the two.
 *
 * A path that joins the two directly decides before a longer way round. So
 * where the lead drew a path each way (master to preprod, and preprod to
 * master for a hotfix made there), each merge is a Deployment.
 */
export function environmentMerge(
  flow: Flow,
  sourceBranch: string,
  targetBranch: string
): EnvironmentMerge | null {
  const idOf = (branch: string) =>
    flow.environments.find((environment) => environment.branch === branch)?.id;
  const source = idOf(sourceBranch);
  const target = idOf(targetBranch);
  if (!source || !target || source === target) return null;

  const next = new Map<string, string[]>();
  for (const path of flow.deploymentPaths) {
    next.set(path.sourceEnvironmentId, [
      ...(next.get(path.sourceEnvironmentId) ?? []),
      path.targetEnvironmentId,
    ]);
  }
  const joins = (from: string, to: string) =>
    next.get(from)?.includes(to) ?? false;
  const leads = (from: string, to: string) => {
    const seen = new Set([from]);
    const queue = [from];
    for (const at of queue) {
      for (const step of next.get(at) ?? []) {
        if (step === to) return true;
        if (!seen.has(step)) {
          seen.add(step);
          queue.push(step);
        }
      }
    }
    return false;
  };

  if (joins(source, target)) return "deployment";
  if (joins(target, source)) return "merge_down";
  if (leads(source, target)) return "deployment";
  if (leads(target, source)) return "merge_down";
  return null;
}
