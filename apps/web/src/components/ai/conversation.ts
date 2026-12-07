import type { AiReference, AskMessage } from "@teamwise/contracts";

export type Turn = AskMessage & {
  /** Only on answers: which model wrote it, what it looked up and names. */
  model?: string;
  consulted?: Array<string>;
  references?: Array<AiReference>;
};

/**
 * The questions asked on the Ask screen and their answers. `id` is the name
 * the backend knows the answer under way by, so the screen finds it again.
 */
export type Conversation = { id: string; turns: Array<Turn> };

const REMEMBER = "teamwise.ask.conversation";

export const newConversation = (): Conversation => ({
  id: crypto.randomUUID(),
  turns: [],
});

/**
 * The conversation this browser tab was having. It is kept for as long as
 * the tab is, so going to another screen and coming back does not start it
 * over; a new tab starts a new one.
 */
export function readConversation(): Conversation {
  try {
    const kept = JSON.parse(
      sessionStorage.getItem(REMEMBER) ?? "null"
    ) as Partial<Conversation> | null;
    if (typeof kept?.id === "string" && Array.isArray(kept.turns)) {
      return { id: kept.id, turns: kept.turns };
    }
  } catch {
    // Unreadable or no storage: a new conversation, as on a first visit.
  }
  return newConversation();
}

export function writeConversation(conversation: Conversation) {
  try {
    sessionStorage.setItem(REMEMBER, JSON.stringify(conversation));
  } catch {
    // Without storage the conversation lasts as long as the page is open.
  }
}
