import { useMemo } from "react";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  Category,
  CategoryApplied,
  CategoryInput,
  ProjectDetail,
  RepositoryDirectory,
} from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";
import { repositoryLookup } from "@/lib/repositories";
import { DASHBOARDS_KEY } from "@/hooks/api/use-dashboards";

export const repositoryDirectoryQueryOptions = () =>
  queryOptions({
    // Under the dashboards' key: whatever re-reads the screens re-reads this.
    queryKey: [...DASHBOARDS_KEY, "repository-directory"],
    queryFn: async () =>
      (await apiClient.get<RepositoryDirectory>("/repository-directory")).data,
  });
const directoryKey = repositoryDirectoryQueryOptions().queryKey;

export const useRepositoryDirectory = () =>
  useQuery(repositoryDirectoryQueryOptions());

/**
 * Every Repository's name, Categories and exclusions, and the lead's list of
 * Categories, to look things up in. Empty until the directory is read; the
 * same object until it is read again.
 */
export function useRepositoryLookup() {
  const { data } = useRepositoryDirectory();
  return useMemo(() => repositoryLookup(data), [data]);
}

/**
 * A change to a Title, a Category, an exclusion or an order shows on every
 * screen at once: all of them are built from these when they are read.
 */
export function useInvalidateRepositories() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["projects"] });
    void queryClient.invalidateQueries({ queryKey: DASHBOARDS_KEY });
  };
}

export function useSaveCategory(categoryId?: string) {
  const invalidate = useInvalidateRepositories();
  return useMutation({
    mutationFn: async (input: CategoryInput) =>
      categoryId
        ? (await apiClient.patch<Category>(`/categories/${categoryId}`, input))
            .data
        : (await apiClient.post<Category>("/categories", input)).data,
    onSuccess: invalidate,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateRepositories();
  return useMutation({
    mutationFn: async (categoryId: string) => {
      await apiClient.delete(`/categories/${categoryId}`);
    },
    onSuccess: invalidate,
  });
}

/** Excludes a Category's Repositories from what it starts without. */
export function useApplyCategory() {
  const invalidate = useInvalidateRepositories();
  return useMutation({
    mutationFn: async (categoryId: string) =>
      (await apiClient.post<CategoryApplied>(`/categories/${categoryId}/apply`))
        .data,
    onSuccess: invalidate,
  });
}

export function useOrderCategories() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateRepositories();
  return useMutation({
    mutationFn: async (categoryIds: Array<string>) =>
      (
        await apiClient.put<Array<Category>>("/category-order", {
          categoryIds,
        })
      ).data,
    // The list is already in the new order on the screen; show it so until
    // the backend has answered.
    onMutate: async (categoryIds) => {
      await queryClient.cancelQueries({ queryKey: directoryKey });
      const before = queryClient.getQueryData(directoryKey);
      if (before) {
        const place = new Map(categoryIds.map((id, index) => [id, index]));
        queryClient.setQueryData(directoryKey, {
          ...before,
          categories: [...before.categories].sort(
            (a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0)
          ),
        });
      }
      return { before };
    },
    onError: (_error, _ids, context) => {
      if (context?.before) {
        queryClient.setQueryData(directoryKey, context.before);
      }
    },
    onSettled: invalidate,
  });
}

export function useOrderRepositories(projectId: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateRepositories();
  const projectKey = ["projects", projectId] as const;
  return useMutation({
    mutationFn: async (repositoryIds: Array<string>) =>
      (
        await apiClient.put<ProjectDetail>(`/repository-order/${projectId}`, {
          repositoryIds,
        })
      ).data,
    onMutate: async (repositoryIds) => {
      await queryClient.cancelQueries({ queryKey: projectKey });
      const before = queryClient.getQueryData<ProjectDetail>(projectKey);
      if (before) {
        const place = new Map(repositoryIds.map((id, index) => [id, index]));
        queryClient.setQueryData<ProjectDetail>(projectKey, {
          ...before,
          repositories: [...before.repositories].sort(
            (a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0)
          ),
        });
      }
      return { before };
    },
    onError: (_error, _ids, context) => {
      if (context?.before) {
        queryClient.setQueryData(projectKey, context.before);
      }
    },
    onSettled: invalidate,
  });
}
