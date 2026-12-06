import type {
  AiReference,
  AttentionView,
  EnvironmentsView,
  MergeRequestsView,
  SprintsView,
} from "@teamwise/contracts";

/**
 * Every issue and Merge Request teamwise has collected, by the way a model
 * is told to write it ("ATLAS-143", "atlas/backend!318"). A model's text is
 * checked against it, so a name it made up never becomes a link.
 */
export type ReferenceBook = Map<string, Omit<AiReference, "text">>;

export function referenceBook(views: {
  attention?: AttentionView;
  environments?: EnvironmentsView;
  mergeRequests?: MergeRequestsView;
  sprints?: SprintsView;
}): ReferenceBook {
  const book: ReferenceBook = new Map();
  // The first source to name something wins; they are added most exact first.
  const add = (text: string | null, url: string | null, title: string) => {
    if (text && url && !book.has(text)) book.set(text, { url, title });
  };

  for (const project of views.sprints?.projects ?? []) {
    for (const source of project.sources) {
      for (const board of source.boards) {
        for (const sprint of board.activeSprints) {
          for (const issue of sprint.issues) {
            add(issue.key, issue.url, issue.summary);
          }
        }
        for (const issue of board.openIssues) {
          add(issue.key, issue.url, issue.summary);
        }
      }
      for (const issue of source.openIssues) {
        add(issue.key, issue.url, issue.summary);
      }
    }
  }
  for (const [key, issue] of Object.entries(views.environments?.issues ?? {})) {
    add(key, issue.url, issue.summary);
  }
  for (const mr of [
    ...(views.mergeRequests?.open ?? []),
    ...(views.mergeRequests?.merged ?? []),
  ]) {
    add(mr.reference, mr.url, mr.title);
  }
  for (const item of views.attention?.items ?? []) {
    add(item.reference, item.url, item.title);
  }
  return book;
}

/** A reference ends where its name does: ATLAS-14 is not found in ATLAS-142. */
const JOINED_BEFORE = /[\w/]$/;
const JOINED_AFTER = /^\w/;

function firstMention(text: string, name: string): number {
  for (
    let at = text.indexOf(name);
    at !== -1;
    at = text.indexOf(name, at + 1)
  ) {
    if (
      !JOINED_BEFORE.test(text.slice(0, at)) &&
      !JOINED_AFTER.test(text.slice(at + name.length))
    ) {
      return at;
    }
  }
  return -1;
}

/** What `text` names that is in the book, in the order it is first named. */
export function referencesIn(text: string, book: ReferenceBook): AiReference[] {
  const found: Array<{ at: number; reference: AiReference }> = [];
  for (const [name, known] of book) {
    const at = firstMention(text, name);
    if (at !== -1) found.push({ at, reference: { text: name, ...known } });
  }
  return found.sort((a, b) => a.at - b.at).map((entry) => entry.reference);
}
