import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { Member, MemberInput } from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

const membersKey = ["members"] as const;

export const membersQueryOptions = () =>
  queryOptions({
    queryKey: membersKey,
    queryFn: async () => (await apiClient.get<Array<Member>>("/members")).data,
  });

export const useMembers = () => useQuery(membersQueryOptions());

function useInvalidateMembers() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: membersKey });
    // Team membership is shown on Projects too.
    void queryClient.invalidateQueries({ queryKey: ["projects"] });
  };
}

export function useSaveMember(memberId?: string) {
  const invalidate = useInvalidateMembers();
  return useMutation({
    mutationFn: async (input: MemberInput) =>
      memberId
        ? (await apiClient.patch<Member>(`/members/${memberId}`, input)).data
        : (await apiClient.post<Member>("/members", input)).data,
    onSuccess: invalidate,
  });
}

export function useDeleteMember() {
  const invalidate = useInvalidateMembers();
  return useMutation({
    mutationFn: async (memberId: string) => {
      await apiClient.delete(`/members/${memberId}`);
    },
    onSuccess: invalidate,
  });
}
