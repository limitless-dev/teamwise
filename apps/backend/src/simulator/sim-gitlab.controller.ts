import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";

import {
  SIM_GITLAB,
  SIM_GITLAB_PROJECTS,
  SIM_ME,
  simBranchOnlyCommit,
  simCommit,
  type SimGitlabProject,
  type SimMergeRequest,
} from "./fixtures/world";
import { SimTokenGuard } from "./sim-token.guard";

const notFound = (what: string) =>
  new HttpException({ message: `404 ${what} Not Found` }, HttpStatus.NOT_FOUND);

const toInt = (value: string | undefined, fallback: number) => {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/** Accepts a numeric ID or a full path, as GitLab does. */
function findProject(ref: string): SimGitlabProject {
  const project = SIM_GITLAB_PROJECTS.find(
    (p) => String(p.id) === ref || p.path_with_namespace === ref
  );
  if (!project) throw notFound("Project");
  return project;
}

function toProject(project: SimGitlabProject) {
  return {
    id: project.id,
    name: project.name,
    path: project.name,
    path_with_namespace: project.path_with_namespace,
    default_branch: project.default_branch,
    web_url: `https://gitlab.example.invalid/${project.path_with_namespace}`,
    last_activity_at: new Date().toISOString(),
  };
}

function branchNames(project: SimGitlabProject): string[] {
  return [...Object.keys(project.heads), ...project.featureBranches];
}

/** Every commit on a branch, oldest first: shared history, then branch-only ones. */
function branchCommits(project: SimGitlabProject, branch: string) {
  // A feature branch is modelled as develop plus one commit of its own.
  const isFeature = project.featureBranches.includes(branch);
  const head = isFeature ? project.heads.develop! : project.heads[branch];
  if (head === undefined) throw notFound("Branch");
  const shared = Array.from({ length: head }, (_, index) =>
    simCommit(project, index + 1)
  );
  const own = isFeature
    ? [simBranchOnlyCommit(project, branch, 0, `Work in progress on ${branch}`)]
    : (project.branchOnly[branch] ?? []).map((own, index) =>
        simBranchOnlyCommit(project, branch, index, own.title, own.merge)
      );
  return [...shared, ...own];
}

function toBranch(project: SimGitlabProject, name: string) {
  const commits = branchCommits(project, name);
  return {
    name,
    default: name === project.default_branch,
    protected: name in project.heads,
    merged: false,
    commit: commits.at(-1) ?? null,
  };
}

const DAY_MS = 86_400_000;

/**
 * A branch's pipelines, newest first. Only develop has a history, with one
 * older pipeline per earlier coverage figure.
 */
function pipelinesFor(project: SimGitlabProject, ref: string) {
  const latest = project.pipelines[ref];
  if (!latest) return [];
  const head = branchCommits(project, ref).at(-1);
  const base = project.id * 1000 + Object.keys(project.pipelines).indexOf(ref);
  const history = ref === "develop" ? project.coverageHistory : [];
  const make = (
    id: number,
    status: string,
    coverage: string | null,
    age: number
  ) => {
    const when = new Date(
      Date.parse(head?.created_at ?? new Date().toISOString()) - age * DAY_MS
    ).toISOString();
    return {
      id,
      iid: id % 1000,
      project_id: project.id,
      status,
      source: "push",
      ref,
      sha: head?.id ?? null,
      web_url: `https://gitlab.example.invalid/${project.path_with_namespace}/-/pipelines/${id}`,
      created_at: when,
      updated_at: when,
      coverage,
    };
  };
  const older = history
    .slice(0, -1)
    .reverse()
    .map((coverage, index) =>
      make(base + 100 * (index + 1), "success", coverage, index + 1)
    );
  return [
    make(
      base,
      latest.status,
      latest.status === "success" ? (history.at(-1) ?? null) : null,
      0
    ),
    ...older,
  ];
}

/** Commits a ref points at: a branch, or a release tag on the default branch. */
function refCommits(project: SimGitlabProject, ref: string) {
  const tag = project.tags.find((candidate) => candidate.name === ref);
  if (tag) {
    const commits = branchCommits(project, project.default_branch);
    return commits.slice(0, commits.length - tag.behindHead);
  }
  if (!branchNames(project).includes(ref)) throw notFound("Ref");
  return branchCommits(project, ref);
}

function findMergeRequest(projectRef: string, iid: string) {
  const project = findProject(projectRef);
  const mergeRequest = SIM_GITLAB.mergeRequests.find(
    (mr) => mr.project_id === project.id && mr.iid === Number(iid)
  );
  if (!mergeRequest) throw notFound("Merge Request");
  return mergeRequest;
}

function toMergeRequest(mr: SimMergeRequest, single = false) {
  const { approvedBy: _approvedBy, pipelineStatus, ...rest } = mr;
  return single
    ? {
        ...rest,
        head_pipeline: {
          status: pipelineStatus,
          web_url: `${mr.web_url}/pipelines`,
        },
      }
    : rest;
}

function toApprovals(mr: SimMergeRequest) {
  return {
    approved: mr.approvedBy.length > 0,
    approvals_left: mr.approvedBy.length > 0 ? 0 : 1,
    approved_by: mr.approvedBy.map((username) => ({
      user: { id: SIM_ME.gitlab.id, username, name: username },
    })),
  };
}

function toVulnerabilityNode(
  project: SimGitlabProject,
  v: SimGitlabProject["vulnerabilities"][number]
) {
  return {
    id: `gid://gitlab/Vulnerability/${v.id}`,
    title: v.title,
    state: v.state.toUpperCase(),
    severity: v.severity.toUpperCase(),
    reportType: "DEPENDENCY_SCANNING",
    detectedAt: new Date(Date.now() - 20 * DAY_MS).toISOString(),
    resolvedAt:
      v.state === "resolved"
        ? new Date(Date.now() - 3 * DAY_MS).toISOString()
        : null,
    webUrl: `https://gitlab.example.invalid/${project.path_with_namespace}/-/security/vulnerabilities/${v.id}`,
    location: {
      file: v.file,
      dependency: { version: v.version, package: { name: v.dependency } },
    },
  };
}

/** Simulated self-managed GitLab: REST v4 and the one GraphQL query teamwise sends. */
@Controller("sim/gitlab/api")
@UseGuards(new SimTokenGuard("gitlab"))
export class SimGitlabController {
  @Get("v4/metadata")
  metadata() {
    return SIM_GITLAB.metadata;
  }

  @Get("v4/user")
  user() {
    return {
      ...SIM_ME.gitlab,
      state: "active",
      avatar_url: "https://gitlab.example.invalid/uploads/lead.png",
      web_url: `https://gitlab.example.invalid/${SIM_ME.gitlab.username}`,
    };
  }

  @Get("v4/todos")
  todos(@Query("per_page") perPage?: string) {
    return SIM_GITLAB.todos.slice(0, toInt(perPage, 20));
  }

  @Get("v4/events")
  events(@Query("per_page") perPage?: string) {
    return SIM_GITLAB.events.slice(0, toInt(perPage, 20));
  }

  @Get("v4/merge_requests")
  mergeRequests(
    @Query("state") state = "opened",
    @Query("reviewer_username") reviewer?: string,
    @Query("scope") scope?: string,
    @Query("per_page") perPage?: string
  ) {
    return SIM_GITLAB.mergeRequests
      .filter((mr) => state === "all" || mr.state === state)
      .filter(
        (mr) => !reviewer || mr.reviewers.some((r) => r.username === reviewer)
      )
      .filter(
        (mr) =>
          scope !== "created_by_me" ||
          mr.author.username === SIM_ME.gitlab.username
      )
      .slice(0, toInt(perPage, 20))
      .map((mr) => toMergeRequest(mr));
  }

  @Get("v4/personal_access_tokens/self")
  tokenSelf() {
    return {
      id: 1,
      name: "teamwise (simulated)",
      revoked: false,
      active: true,
      // The simulated token may write, so the write actions can be tried.
      scopes: ["api", "read_user"],
      expires_at: new Date(Date.now() + 200 * DAY_MS)
        .toISOString()
        .slice(0, 10),
    };
  }

  @Get("v4/projects/:id/merge_requests")
  projectMergeRequests(
    @Param("id") id: string,
    @Query("state") state = "opened",
    @Query("updated_after") updatedAfter?: string,
    @Query("per_page") perPage?: string
  ) {
    const project = findProject(id);
    return SIM_GITLAB.mergeRequests
      .filter((mr) => mr.project_id === project.id)
      .filter((mr) => state === "all" || mr.state === state)
      .filter((mr) => !updatedAfter || mr.updated_at > updatedAfter)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, toInt(perPage, 20))
      .map((mr) => toMergeRequest(mr));
  }

  @Get("v4/projects/:id/merge_requests/:iid")
  mergeRequest(@Param("id") id: string, @Param("iid") iid: string) {
    return toMergeRequest(findMergeRequest(id, iid), true);
  }

  @Get("v4/projects/:id/merge_requests/:iid/diffs")
  mergeRequestDiffs(@Param("id") id: string, @Param("iid") iid: string) {
    const mergeRequest = findMergeRequest(id, iid);
    const files = SIM_GITLAB.diffs[mergeRequest.id] ?? [
      {
        path: "src/index.ts",
        diff: `@@ -1,3 +1,4 @@\n+// ${mergeRequest.title}\n export * from "./app";\n`,
      },
    ];
    return files.map((file) => ({
      old_path: file.path,
      new_path: file.path,
      a_mode: "100644",
      b_mode: "100644",
      diff: file.diff,
      new_file: file.added ?? false,
      renamed_file: false,
      deleted_file: false,
    }));
  }

  @Get("v4/projects/:id/merge_requests/:iid/approvals")
  approvals(@Param("id") id: string, @Param("iid") iid: string) {
    return toApprovals(findMergeRequest(id, iid));
  }

  @Post("v4/projects/:id/merge_requests/:iid/approve")
  @HttpCode(201)
  approve(@Param("id") id: string, @Param("iid") iid: string) {
    const mergeRequest = findMergeRequest(id, iid);
    if (mergeRequest.state !== "opened") {
      throw new HttpException(
        { message: "401 Unauthorized" },
        HttpStatus.UNAUTHORIZED
      );
    }
    if (!mergeRequest.approvedBy.includes(SIM_ME.gitlab.username)) {
      mergeRequest.approvedBy.push(SIM_ME.gitlab.username);
    }
    mergeRequest.updated_at = new Date().toISOString();
    return toApprovals(mergeRequest);
  }

  @Post("v4/projects/:id/merge_requests/:iid/notes")
  @HttpCode(201)
  addNote(
    @Param("id") id: string,
    @Param("iid") iid: string,
    @Body() body: { body?: string }
  ) {
    const mergeRequest = findMergeRequest(id, iid);
    if (!body?.body?.trim()) {
      throw new HttpException(
        { message: '400 Bad request - Note {:note=>["can\'t be blank"]}' },
        HttpStatus.BAD_REQUEST
      );
    }
    mergeRequest.user_notes_count += 1;
    mergeRequest.updated_at = new Date().toISOString();
    return {
      id: 90_000 + mergeRequest.user_notes_count,
      body: body.body,
      author: SIM_ME.gitlab,
      created_at: mergeRequest.updated_at,
    };
  }

  @Get("v4/projects")
  projects(
    @Query("search") search?: string,
    @Query("per_page") perPage?: string
  ) {
    const term = search?.toLowerCase();
    return SIM_GITLAB_PROJECTS.filter(
      (p) => !term || p.path_with_namespace.toLowerCase().includes(term)
    )
      .slice(0, toInt(perPage, 20))
      .map(toProject);
  }

  @Get("v4/projects/:id")
  project(@Param("id") id: string) {
    return toProject(findProject(id));
  }

  @Get("v4/projects/:id/repository/branches")
  branches(
    @Param("id") id: string,
    @Query("search") search?: string,
    @Query("per_page") perPage?: string
  ) {
    const project = findProject(id);
    return branchNames(project)
      .filter((name) => !search || name.includes(search))
      .slice(0, toInt(perPage, 20))
      .map((name) => toBranch(project, name));
  }

  @Get("v4/projects/:id/repository/branches/:branch")
  branch(@Param("id") id: string, @Param("branch") branch: string) {
    const project = findProject(id);
    if (!branchNames(project).includes(branch)) throw notFound("Branch");
    return toBranch(project, branch);
  }

  @Get("v4/projects/:id/repository/compare")
  compare(
    @Param("id") id: string,
    @Query("from") from: string,
    @Query("to") to: string
  ) {
    const project = findProject(id);
    const inFrom = new Set(
      refCommits(project, from).map((commit) => commit.id)
    );
    const commits = refCommits(project, to).filter(
      (commit) => !inFrom.has(commit.id)
    );
    return {
      commit: commits.at(-1) ?? null,
      commits,
      diffs: [],
      compare_timeout: false,
      compare_same_ref: from === to,
      web_url: `https://gitlab.example.invalid/${project.path_with_namespace}/-/compare/${from}...${to}`,
    };
  }

  @Get("v4/projects/:id/pipelines")
  pipelines(
    @Param("id") id: string,
    @Query("ref") ref?: string,
    @Query("per_page") perPage?: string
  ) {
    const project = findProject(id);
    const refs = ref ? [ref] : Object.keys(project.pipelines);
    return (
      refs
        .flatMap((name) => pipelinesFor(project, name))
        // The list endpoint does not include coverage; only the single one does.
        .map(({ coverage: _coverage, ...pipeline }) => pipeline)
        .slice(0, toInt(perPage, 20))
    );
  }

  @Get("v4/projects/:id/pipelines/:pipelineId")
  pipeline(@Param("id") id: string, @Param("pipelineId") pipelineId: string) {
    const project = findProject(id);
    const pipeline = Object.keys(project.pipelines)
      .flatMap((ref) => pipelinesFor(project, ref))
      .find((candidate) => candidate.id === Number(pipelineId));
    if (!pipeline) throw notFound("Pipeline");
    return pipeline;
  }

  @Get("v4/projects/:id/repository/tags")
  tags(@Param("id") id: string, @Query("per_page") perPage?: string) {
    const project = findProject(id);
    return project.tags.slice(0, toInt(perPage, 20)).map((tag) => {
      const commit = refCommits(project, tag.name).at(-1)!;
      const when = new Date(Date.now() - tag.daysAgo * DAY_MS).toISOString();
      return {
        name: tag.name,
        message: `Release ${tag.name}`,
        target: commit.id,
        commit: { ...commit, created_at: when, committed_date: when },
        release: null,
        protected: true,
      };
    });
  }

  @Get("v4/projects/:id/vulnerabilities")
  vulnerabilities(
    @Param("id") id: string,
    @Query("per_page") perPage?: string
  ) {
    const project = findProject(id);
    return project.vulnerabilities.slice(0, toInt(perPage, 20)).map((v) => ({
      id: v.id,
      title: v.title,
      state: v.state,
      severity: v.severity,
      report_type: "dependency_scanning",
      project: { id: project.id, full_path: project.path_with_namespace },
      created_at: new Date(Date.now() - 20 * 86_400_000).toISOString(),
      resolved_at:
        v.state === "resolved"
          ? new Date(Date.now() - 3 * 86_400_000).toISOString()
          : null,
    }));
  }

  @Post("graphql")
  @HttpCode(200)
  graphql(
    @Body() body: { query?: string; variables?: Record<string, unknown> }
  ) {
    if (!body?.query?.includes("vulnerabilities")) {
      return {
        errors: [
          { message: "The simulator only answers the vulnerabilities query." },
        ],
      };
    }
    const fullPath = String(body.variables?.fullPath ?? "");
    const project = SIM_GITLAB_PROJECTS.find(
      (p) => p.path_with_namespace === fullPath
    );
    if (!project) return { data: { project: null } };
    const first = Number(body.variables?.first ?? 20);
    // Everything fits one page, so a cursor always means "nothing more".
    const nodes = body.variables?.after
      ? []
      : project.vulnerabilities
          .slice(0, first)
          .map((v) => toVulnerabilityNode(project, v));
    return {
      data: {
        project: {
          vulnerabilities: {
            pageInfo: { hasNextPage: false, endCursor: null },
            nodes,
          },
        },
      },
    };
  }
}
