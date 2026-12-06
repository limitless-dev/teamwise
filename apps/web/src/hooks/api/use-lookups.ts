import { keepPreviousData, useQuery } from "@tanstack/react-query";

import {
  PEOPLE_SEARCH_MIN_LENGTH,
  type GitlabBranchLookup,
  type GitlabProjectLookup,
  type JiraBoardLookup,
  type JiraProjectLookup,
  type PeopleLookup,
} from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

// Lookups feed pickers. When Jira or GitLab cannot be reached they fail, and
// the forms fall back to typing the identifier by hand, so no retries.
const lookup = { retry: false, staleTime: 60_000 } as const;

export const useGitlabProjectLookup = (search: string, enabled: boolean) =>
  useQuery({
    ...lookup,
    queryKey: ["lookups", "gitlab", "projects", search],
    queryFn: async () =>
      (
        await apiClient.get<Array<GitlabProjectLookup>>(
          "/lookups/gitlab/projects",
          { params: { search: search || undefined } }
        )
      ).data,
    enabled,
  });

export const useGitlabBranchLookup = (project: string | number | null) =>
  useQuery({
    ...lookup,
    queryKey: ["lookups", "gitlab", "branches", project],
    queryFn: async () =>
      (
        await apiClient.get<Array<GitlabBranchLookup>>(
          "/lookups/gitlab/branches",
          { params: { project } }
        )
      ).data,
    enabled: project !== null,
  });

export const useJiraProjectLookup = (enabled: boolean) =>
  useQuery({
    ...lookup,
    queryKey: ["lookups", "jira", "projects"],
    queryFn: async () =>
      (await apiClient.get<Array<JiraProjectLookup>>("/lookups/jira/projects"))
        .data,
    enabled,
  });

export const useJiraBoardLookup = (enabled: boolean) =>
  useQuery({
    ...lookup,
    queryKey: ["lookups", "jira", "boards"],
    queryFn: async () =>
      (await apiClient.get<Array<JiraBoardLookup>>("/lookups/jira/boards"))
        .data,
    enabled,
  });

/**
 * People in Jira and GitLab matching a name or username. Too short a search
 * asks nothing. While the next answer is on its way the last one stays, so
 * the list does not blink with every letter.
 */
export const usePeopleLookup = (search: string) =>
  useQuery({
    ...lookup,
    queryKey: ["lookups", "people", search],
    queryFn: async () =>
      (
        await apiClient.get<PeopleLookup>("/lookups/people", {
          params: { search },
        })
      ).data,
    enabled: search.length >= PEOPLE_SEARCH_MIN_LENGTH,
    placeholderData: keepPreviousData,
  });
