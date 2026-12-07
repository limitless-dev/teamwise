import { useEffect, useEffectEvent } from "react";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import type {
  AiNote,
  AiNoteKind,
  Writing,
  WritingKind,
  WritingResponse,
  Writings,
} from "@teamwise/contracts";

import { apiClient, errorMessage } from "@/lib/api/client";

export const AI_KEY = ["ai"] as const;

/** Where the note of one kind about one subject is kept once read. */
export const noteKey = (kind: AiNoteKind, subject: string) =>
  [...AI_KEY, "note", kind, subject] as const;

export const SUMMARIES_KEY = [...AI_KEY, "merge-request-summaries"] as const;
/** Every summary of one Merge Request, by "<GitLab project id>!<iid>". */
export const summaryRunsKey = (subject: string) =>
  [...SUMMARIES_KEY, "runs", subject] as const;

const WRITINGS_KEY = [...AI_KEY, "writings"] as const;
/** How long after losing the backend's stream it is asked for again. */
const RECONNECT_MS = 2_000;

const NONE: Array<Writing> = [];

/**
 * Every Writing the backend has under way or ended lately. Only the stream
 * (`useWritingsStream`) fills it: it tells all of them on connecting and
 * each change after, in order, so nothing read beside it can arrive late
 * and put an older state over a newer one. It is never read by itself and
 * not let go of while the app is open.
 */
const writingsQueryOptions = () =>
  queryOptions({
    queryKey: WRITINGS_KEY,
    queryFn: async () =>
      (await apiClient.get<Writings>("/ai/writings")).data.writings,
    enabled: false,
    initialData: NONE,
    staleTime: Infinity,
    gcTime: Infinity,
  });

const known = (queryClient: QueryClient) =>
  queryClient.getQueryData<Array<Writing>>(WRITINGS_KEY) ?? [];

/**
 * Puts a Writing among those known. One of the same kind about the same
 * subject gives way to it: a new asking takes the place of how the last one
 * ended. `onlyNew` is for the answer to the click that started it, which
 * may arrive after the stream has already told more.
 */
function put(queryClient: QueryClient, writing: Writing, onlyNew = false) {
  queryClient.setQueryData<Array<Writing>>(WRITINGS_KEY, (writings = []) => {
    if (onlyNew && writings.some(({ id }) => id === writing.id)) {
      return writings;
    }
    return [
      ...writings.filter(
        (other) =>
          other.id !== writing.id &&
          !(other.kind === writing.kind && other.subject === writing.subject)
      ),
      writing,
    ];
  });
}

/** Puts the note a Writing ended with where its screen reads it from. */
function keep(queryClient: QueryClient, { kind, subject, note }: Writing) {
  if (!note) return;
  if (kind === "merge_request_summary") {
    queryClient.setQueryData<Array<AiNote>>(
      summaryRunsKey(subject),
      (runs) => runs && [note, ...runs.filter(({ id }) => id !== note.id)]
    );
    void queryClient.invalidateQueries({ queryKey: SUMMARIES_KEY });
    return;
  }
  queryClient.setQueryData(noteKey(note.kind, subject), note);
}

/**
 * Follows the backend's Writings for as long as the app is open: all of them
 * when the stream connects, then each as it moves. A note that was finished
 * goes straight to where its screen reads it, whether or not that screen is
 * open. Mounted once, at the root.
 */
export function useWritingsStream() {
  const queryClient = useQueryClient();
  useEffect(() => {
    // No stream where there is no browser to hold one, as in a test.
    if (typeof EventSource === "undefined") return;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let connectedBefore = false;

    const connect = () => {
      source = new EventSource(
        `${apiClient.defaults.baseURL ?? ""}/ai/writings/events`
      );
      source.addEventListener("writings", (event: MessageEvent<string>) => {
        const { writings } = JSON.parse(event.data) as Writings;
        queryClient.setQueryData(WRITINGS_KEY, writings);
        // While the stream was away a note may have been written unseen.
        if (connectedBefore) {
          void queryClient.invalidateQueries({
            queryKey: AI_KEY,
            predicate: ({ queryKey }) => queryKey[1] !== WRITINGS_KEY[1],
          });
        }
        connectedBefore = true;
      });
      source.addEventListener("writing", (event: MessageEvent<string>) => {
        const { writing } = JSON.parse(event.data) as WritingResponse;
        const before = known(queryClient).find(({ id }) => id === writing.id);
        put(queryClient, writing);
        if (writing.status === "done" && before?.status !== "done") {
          keep(queryClient, writing);
        }
      });
      source.addEventListener("error", () => {
        // The browser reconnects by itself after a dropped connection, but
        // gives up for good when the backend answers with an error, as the
        // dev server does while the backend restarts.
        if (source?.readyState !== EventSource.CLOSED) return;
        retry = setTimeout(connect, RECONNECT_MS);
      });
    };
    connect();
    return () => {
      clearTimeout(retry);
      source?.close();
    };
  }, [queryClient]);
}

/** The Writing of this kind about this subject, under way or ended lately. */
export function useWriting(
  kind: WritingKind,
  subject: string
): Writing | undefined {
  return useQuery({
    ...writingsQueryOptions(),
    select: (writings) =>
      writings.findLast(
        (writing) => writing.kind === kind && writing.subject === subject
      ),
  }).data;
}

/** Every Writing of one kind that is under way, by subject. */
export function useWritingsUnderWay(kind: WritingKind): Map<string, Writing> {
  const { data } = useQuery({
    ...writingsQueryOptions(),
    select: (writings) =>
      writings.filter(
        (writing) => writing.kind === kind && writing.status === "writing"
      ),
  });
  return new Map((data ?? []).map((writing) => [writing.subject, writing]));
}

/** How a text that is asked for on a click stands. */
export type Asking<Input> = {
  /** Asks for it. One already under way is joined, not asked for twice. */
  ask: (input: Input) => void;
  /** The Writing under way, to show how far it is. */
  writing: Writing | undefined;
  /** True from the click until the text is there or the asking failed. */
  isWriting: boolean;
  /** Why the last asking failed, until it is asked again. */
  error: string | null;
  /** The Writing that ended with a text nobody has taken yet. */
  ended: Writing | undefined;
};

/**
 * Asks the backend to write something and follows the Writing that does.
 * The backend answers the click at once and works on; what is shown comes
 * from the stream, so a screen that was left and opened again finds the
 * Writing where it is, and a failure is still said when it comes back.
 */
export function useAsking<Input = void>(
  kind: WritingKind,
  subject: string,
  path: string,
  body: (input: Input) => unknown
): Asking<Input> {
  const queryClient = useQueryClient();
  const found = useWriting(kind, subject);
  const start = useMutation({
    mutationFn: async (input: Input) =>
      (await apiClient.post<WritingResponse>(path, body(input))).data.writing,
    onSuccess: (writing) => {
      put(queryClient, writing, true);
    },
  });
  const underWay = found?.status === "writing" ? found : undefined;
  return {
    ask: (input) => {
      start.mutate(input);
    },
    writing: underWay,
    isWriting: start.isPending || underWay !== undefined,
    error: start.isError
      ? errorMessage(start.error)
      : found?.status === "failed"
        ? found.error
        : null,
    ended: found?.status === "done" ? found : undefined,
  };
}

/** Writings whose text was handed over, so none is handed over twice. */
const taken = new Set<string>();

/**
 * Hands over the text of a Writing that ended, once, then lets the backend
 * forget it. For what is kept nowhere else: an answer and a draft, which a
 * screen that comes back still wants; a note is kept by the backend itself.
 */
export function useTaking(
  ended: Writing | undefined,
  take: (writing: Writing) => void
) {
  const queryClient = useQueryClient();
  const hand = useEffectEvent(take);
  useEffect(() => {
    if (!ended || taken.has(ended.id)) return;
    taken.add(ended.id);
    hand(ended);
    queryClient.setQueryData<Array<Writing>>(WRITINGS_KEY, (writings) =>
      writings?.filter(({ id }) => id !== ended.id)
    );
    void apiClient
      .delete(`/ai/writings/${ended.id}`)
      // Unforgotten, the backend lets go of it within the hour anyway.
      .catch(() => undefined);
  }, [ended, queryClient]);
}
