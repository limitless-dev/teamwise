import { Controller, Get, Param, ParseIntPipe } from "@nestjs/common";

import type {
  MergeRequestComments,
  MergeRequestThread,
} from "@teamwise/contracts";

import { toIso } from "../../collect/helpers";
import { API_PREFIX } from "../../common/api";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import type { GitlabDiscussion } from "../../integrations/gitlab/gitlab.schemas";

/** Threads read in one go. A Merge Request with more says so. */
const THREADS = 100;

/** What people wrote in one thread. Null when GitLab wrote all of it. */
function toThread(discussion: GitlabDiscussion): MergeRequestThread | null {
  const notes = discussion.notes.filter((note) => !note.system);
  const [first] = notes;
  if (!first) return null;
  const path = first.position?.new_path ?? first.position?.old_path;
  return {
    id: discussion.id,
    position: path
      ? {
          path,
          line: first.position?.new_line ?? first.position?.old_line ?? null,
        }
      : null,
    resolved: first.resolvable
      ? notes.every((note) => !note.resolvable || note.resolved === true)
      : null,
    comments: notes.map((note) => ({
      id: note.id,
      author: note.author
        ? {
            username: note.author.username,
            name: note.author.name ?? note.author.username,
          }
        : null,
      body: note.body ?? "",
      createdAt: toIso(note.created_at) ?? new Date().toISOString(),
    })),
  };
}

/**
 * The comments on one Merge Request, read from GitLab when the lead opens
 * them. They are not collected: a refresh would read every conversation to
 * show the few that get opened (ADR 0002).
 */
@Controller(`${API_PREFIX}/merge-requests`)
export class CommentsController {
  constructor(private readonly gitlab: GitlabClient) {}

  @Get(":projectId/:iid/comments")
  async comments(
    @Param("projectId", ParseIntPipe) projectId: number,
    @Param("iid", ParseIntPipe) iid: number
  ): Promise<MergeRequestComments> {
    const { data } = await this.gitlab.listMergeRequestDiscussions(
      projectId,
      iid,
      { perPage: THREADS }
    );
    return {
      threads: data.flatMap((discussion) => toThread(discussion) ?? []),
      more: data.length >= THREADS,
    };
  }
}
