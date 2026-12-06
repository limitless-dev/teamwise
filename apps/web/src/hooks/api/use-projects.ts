import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  JiraSource,
  JiraSourceInput,
  ProjectDetail,
  ProjectInput,
  ProjectSummary,
  Repository,
  RepositoryFlowInput,
  RepositoryInput,
  RepositoryUpdateInput,
  Team,
  TeamInput,
} from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";
import { DASHBOARDS_KEY } from "@/hooks/api/use-dashboards";

const projectsKey = ["projects"] as const;
const projectKey = (id: string) => ["projects", id] as const;

export const projectsQueryOptions = () =>
  queryOptions({
    queryKey: projectsKey,
    queryFn: async () =>
      (await apiClient.get<Array<ProjectSummary>>("/projects")).data,
  });

export const useProjects = () => useQuery(projectsQueryOptions());

export const projectQueryOptions = (id: string) =>
  queryOptions({
    queryKey: projectKey(id),
    queryFn: async () =>
      (await apiClient.get<ProjectDetail>(`/projects/${id}`)).data,
  });

export const useProject = (id: string) => useQuery(projectQueryOptions(id));

/** Everything under "projects" (the list and every detail) plus Members' team lists. */
function useInvalidateProjects() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: projectsKey });
    void queryClient.invalidateQueries({ queryKey: ["members"] });
  };
}

export function useSaveProject(projectId?: string) {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async (input: ProjectInput) =>
      projectId
        ? (
            await apiClient.patch<ProjectDetail>(
              `/projects/${projectId}`,
              input
            )
          ).data
        : (await apiClient.post<ProjectDetail>("/projects", input)).data,
    onSuccess: invalidate,
  });
}

export function useDeleteProject() {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async (projectId: string) => {
      await apiClient.delete(`/projects/${projectId}`);
    },
    onSuccess: invalidate,
  });
}

export function useSaveTeam(projectId: string, teamId?: string) {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async (input: TeamInput) =>
      teamId
        ? (await apiClient.patch<Team>(`/teams/${teamId}`, input)).data
        : (await apiClient.post<Team>(`/projects/${projectId}/teams`, input))
            .data,
    onSuccess: invalidate,
  });
}

export function useAddJiraSource(projectId: string) {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async (input: JiraSourceInput) =>
      (
        await apiClient.post<JiraSource>(
          `/projects/${projectId}/jira-sources`,
          input
        )
      ).data,
    onSuccess: invalidate,
  });
}

export function useAddRepository(projectId: string) {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async (input: RepositoryInput) =>
      (
        await apiClient.post<Repository>(
          `/projects/${projectId}/repositories`,
          input
        )
      ).data,
    onSuccess: invalidate,
  });
}

/**
 * Saves a Repository's Edit form. Its Title, Categories and exclusions show
 * on every screen, so those are read again too.
 */
export function useUpdateRepository(repositoryId: string) {
  const queryClient = useQueryClient();
  const invalidateProjects = useInvalidateProjects();
  const invalidate = () => {
    invalidateProjects();
    void queryClient.invalidateQueries({ queryKey: DASHBOARDS_KEY });
  };
  return useMutation({
    mutationFn: async (input: RepositoryUpdateInput) =>
      (
        await apiClient.patch<Repository>(
          `/repositories/${repositoryId}`,
          input
        )
      ).data,
    onSuccess: invalidate,
  });
}

export function useReplaceFlow(repositoryId: string) {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async (input: RepositoryFlowInput) =>
      (
        await apiClient.put<Repository>(
          `/repositories/${repositoryId}/flow`,
          input
        )
      ).data,
    onSuccess: invalidate,
  });
}

export type CheckableKind = "jira-sources" | "repositories";

/** Asks Jira or GitLab again whether a Jira Source or Repository exists. */
export function useCheckAgain(kind: CheckableKind) {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async (id: string) =>
      (await apiClient.post<JiraSource | Repository>(`/${kind}/${id}/check`))
        .data,
    onSuccess: invalidate,
  });
}

export type RemovableKind = "teams" | "jira-sources" | "repositories";

/** Removes a Team, Jira Source or Repository by ID. */
export function useRemoveFromProject(kind: RemovableKind) {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/${kind}/${id}`);
    },
    onSuccess: invalidate,
  });
}
