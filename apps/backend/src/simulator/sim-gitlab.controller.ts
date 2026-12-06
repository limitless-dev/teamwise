import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";

import {
  SIM_DIRECTORY,
  SIM_GITLAB,
  SIM_GITLAB_PROJECTS,
  SIM_GITLAB_USERS,
  SIM_ME,
  simBranchOnlyCommit,
  simCommit,
  simNote,
  simTestCases,
  type SimGitlabProject,
  type SimMergeRequest,
  type SimPerson,
} from "./fixtures/world";
import { simAvatarPng } from "./sim-avatar";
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
        simBranchOnlyCommit(
          project,
          branch,
          index,
          own.title,
          own.merge,
          own.hoursAgo
        )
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
/** The suites a pipeline's JUnit reports came to. Only develop has tests. */
function testSuitesFor(project: SimGitlabProject, ref: string, age: number) {
  const suites = ref === "develop" ? project.testSuites : [];
  return suites.map((suite) => {
    const cases = simTestCases(suite, age);
    const count = (status: string) =>
      cases.filter((test) => test.status === status).length;
    return {
      name: suite.name,
      total_time:
        Math.round(
          cases.reduce((sum, test) => sum + test.execution_time, 0) * 1000
        ) / 1000,
      total_count: cases.length,
      success_count: count("success"),
      failed_count: count("failed"),
      skipped_count: count("skipped"),
      error_count: 0,
      test_cases: cases,
    };
  });
}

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
      // What the tests took, plus building and waiting for a runner.
      duration: Math.round(
        testSuitesFor(project, ref, age).reduce(
          (sum, suite) => sum + suite.total_time,
          0
        ) + 95
      ),
      /** Not part of GitLab's answer: how many pipelines back this one is. */
      age,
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

/**
 * Commits a ref points at: a branch, a release tag on the default branch, or
 * the ID of a commit of the shared history.
 */
function refCommits(project: SimGitlabProject, ref: string) {
  const tag = project.tags.find((candidate) => candidate.name === ref);
  if (tag) {
    const commits = branchCommits(project, project.default_branch);
    return commits.slice(0, commits.length - tag.behindHead);
  }
  if (branchNames(project).includes(ref)) return branchCommits(project, ref);
  const shared = Array.from(
    { length: Math.max(...Object.values(project.heads)) },
    (_, index) => simCommit(project, index + 1)
  );
  const at = shared.findIndex((commit) => commit.id === ref);
  if (at < 0) throw notFound("Ref");
  return shared.slice(0, at + 1);
}

/** The files a Merge Request changes; one without fixture diffs changes one. */
function changedFiles(mergeRequest: SimMergeRequest) {
  return (
    SIM_GITLAB.diffs[mergeRequest.id] ?? [
      {
        path: "src/index.ts",
        diff: `@@ -1,3 +1,4 @@\n+// ${mergeRequest.title}\n export * from "./app";\n`,
      },
    ]
  );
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
  const {
    approvedBy: _approvedBy,
    approvalsRequired: _approvalsRequired,
    pipelineStatus,
    ...rest
  } = mr;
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
    approved: mr.approvedBy.length >= mr.approvalsRequired,
    approvals_left: Math.max(0, mr.approvalsRequired - mr.approvedBy.length),
    approved_by: mr.approvedBy.map((username) => ({
      user: SIM_GITLAB_USERS.find((user) => user.username === username) ?? {
        id: 0,
        username,
        name: username,
      },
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

/** Where this simulated GitLab is being reached, as it would put in a link. */
const gitlabBase = (request: FastifyRequest) =>
  `${request.protocol}://${request.headers.host}/sim/gitlab`;

type SimGitlabAccount = SimPerson & {
  gitlab: NonNullable<SimPerson["gitlab"]>;
};

const gitlabAccounts = () =>
  SIM_DIRECTORY.filter(
    (person): person is SimGitlabAccount => person.gitlab !== null
  );

/** A user as /users lists it for someone who is not an administrator. */
function toGitlabUser(person: SimGitlabAccount, base: string) {
  const { id, username, name, avatar, state } = person.gitlab;
  return {
    id,
    username,
    name: name ?? person.name,
    state,
    locked: false,
    avatar_url:
      avatar === "own"
        ? `${base}/uploads/-/system/user/avatar/${id}/avatar.png`
        : avatar === "gravatar"
          ? `https://secure.gravatar.com/avatar/${id}f0e1d2c3b4a5?s=80&d=identicon`
          : null,
    web_url: `https://gitlab.example.invalid/${username}`,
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
  user(@Req() request: FastifyRequest) {
    const me = gitlabAccounts().find(
      (person) => person.gitlab.id === SIM_ME.gitlab.id
    )!;
    return toGitlabUser(me, gitlabBase(request));
  }

  /** `username` finds one person exactly; `search` matches names and usernames. */
  @Get("v4/users")
  users(
    @Req() request: FastifyRequest,
    @Query("search") search?: string,
    @Query("username") username?: string,
    @Query("active") active?: string,
    @Query("humans") humans?: string,
    @Query("per_page") perPage?: string
  ) {
    const term = search?.trim().toLowerCase();
    return gitlabAccounts()
      .filter(
        ({ gitlab }) =>
          username === undefined ||
          gitlab.username.toLowerCase() === username.toLowerCase()
      )
      .filter(
        (person) =>
          !term ||
          [person.gitlab.username, person.gitlab.name ?? person.name].some(
            (text) => text.toLowerCase().includes(term)
          )
      )
      .filter(({ gitlab }) => active !== "true" || gitlab.state === "active")
      .filter(({ gitlab }) => humans !== "true" || !gitlab.bot)
      .slice(0, toInt(perPage, 20))
      .map((person) => toGitlabUser(person, gitlabBase(request)));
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
    @Query("source_branch") sourceBranch?: string,
    @Query("target_branch") targetBranch?: string,
    @Query("per_page") perPage?: string
  ) {
    const project = findProject(id);
    return SIM_GITLAB.mergeRequests
      .filter((mr) => mr.project_id === project.id)
      .filter((mr) => state === "all" || mr.state === state)
      .filter((mr) => !updatedAfter || mr.updated_at > updatedAfter)
      .filter((mr) => !sourceBranch || mr.source_branch === sourceBranch)
      .filter((mr) => !targetBranch || mr.target_branch === targetBranch)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, toInt(perPage, 20))
      .map((mr) => toMergeRequest(mr));
  }

  @Get("v4/projects/:id/merge_requests/:iid")
  mergeRequest(@Param("id") id: string, @Param("iid") iid: string) {
    return toMergeRequest(findMergeRequest(id, iid), true);
  }

  @Get("v4/projects/:id/merge_requests/:iid/diffs")
  mergeRequestDiffs(
    @Param("id") id: string,
    @Param("iid") iid: string,
    @Query("per_page") perPage?: string,
    @Query("page") page?: string
  ) {
    const mergeRequest = findMergeRequest(id, iid);
    const size = toInt(perPage, 20);
    const start = (toInt(page, 1) - 1) * size;
    const files = changedFiles(mergeRequest).slice(start, start + size);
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

  /**
   * A file at a ref. The simulator keeps no file tree: a file some Merge
   * Request of the Repository changes reads as the lines its diff leaves.
   */
  @Get("v4/projects/:id/repository/files/:path")
  file(
    @Param("id") id: string,
    @Param("path") path: string,
    @Query("ref") ref?: string
  ) {
    const project = findProject(id);
    const changed = SIM_GITLAB.mergeRequests
      .filter((mr) => mr.project_id === project.id)
      .flatMap((mr) => changedFiles(mr))
      .find((file) => file.path === path);
    if (!changed || !ref) throw notFound("File");
    const content = changed.diff
      .split("\n")
      .filter((line) => !line.startsWith("@@") && !line.startsWith("-"))
      .map((line) => line.slice(1))
      .join("\n");
    return {
      file_name: path.split("/").at(-1),
      file_path: path,
      size: Buffer.byteLength(content),
      encoding: "base64",
      ref,
      content: Buffer.from(content).toString("base64"),
    };
  }

  @Get("v4/projects/:id/merge_requests/:iid/approvals")
  approvals(@Param("id") id: string, @Param("iid") iid: string) {
    return toApprovals(findMergeRequest(id, iid));
  }

  @Get("v4/projects/:id/merge_requests/:iid/discussions")
  discussions(
    @Param("id") id: string,
    @Param("iid") iid: string,
    @Query("per_page") perPage?: string
  ) {
    const mergeRequest = findMergeRequest(id, iid);
    return (SIM_GITLAB.discussions[mergeRequest.id] ?? []).slice(
      0,
      toInt(perPage, 20)
    );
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
    const posted = simNote(SIM_ME.gitlab, 0, body.body);
    (SIM_GITLAB.discussions[mergeRequest.id] ??= []).push(posted);
    mergeRequest.user_notes_count += 1;
    mergeRequest.updated_at = posted.notes[0]!.created_at;
    return posted.notes[0];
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
        .map(
          ({ coverage: _coverage, duration: _duration, age: _age, ...rest }) =>
            rest
        )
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
    const { age: _age, ...rest } = pipeline;
    return rest;
  }

  @Get("v4/projects/:id/pipelines/:pipelineId/test_report_summary")
  testReportSummary(
    @Param("id") id: string,
    @Param("pipelineId") pipelineId: string
  ) {
    const suites = this.findTestSuites(id, pipelineId);
    const sum = (pick: (suite: (typeof suites)[number]) => number) =>
      suites.reduce((total, suite) => total + pick(suite), 0);
    return {
      total: {
        time: sum((suite) => suite.total_time),
        count: sum((suite) => suite.total_count),
        success: sum((suite) => suite.success_count),
        failed: sum((suite) => suite.failed_count),
        skipped: sum((suite) => suite.skipped_count),
        error: 0,
        suite_error: null,
      },
      test_suites: suites.map(({ test_cases: _cases, ...suite }) => ({
        ...suite,
        build_ids: [],
        suite_error: null,
      })),
    };
  }

  @Get("v4/projects/:id/pipelines/:pipelineId/test_report")
  testReport(@Param("id") id: string, @Param("pipelineId") pipelineId: string) {
    const suites = this.findTestSuites(id, pipelineId);
    const sum = (pick: (suite: (typeof suites)[number]) => number) =>
      suites.reduce((total, suite) => total + pick(suite), 0);
    return {
      total_time: sum((suite) => suite.total_time),
      total_count: sum((suite) => suite.total_count),
      success_count: sum((suite) => suite.success_count),
      failed_count: sum((suite) => suite.failed_count),
      skipped_count: sum((suite) => suite.skipped_count),
      error_count: 0,
      test_suites: suites.map((suite) => ({
        ...suite,
        test_cases: suite.test_cases.map((test) => ({
          ...test,
          system_output: test.status === "failed" ? "AssertionError" : null,
          stack_trace: null,
        })),
      })),
    };
  }

  private findTestSuites(id: string, pipelineId: string) {
    const project = findProject(id);
    const pipeline = Object.keys(project.pipelines)
      .flatMap((ref) => pipelinesFor(project, ref))
      .find((candidate) => candidate.id === Number(pipelineId));
    if (!pipeline) throw notFound("Pipeline");
    return testSuitesFor(project, pipeline.ref, pipeline.age);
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

/**
 * Uploaded avatars live outside /api. GitLab serves them to anyone who has
 * the address, so no token is asked for.
 */
@Controller("sim/gitlab/uploads")
export class SimGitlabUploadsController {
  @Get("-/system/user/avatar/:id/avatar.png")
  @Header("Content-Type", "image/png")
  avatar(@Param("id") id: string) {
    const owner = gitlabAccounts().find(
      (person) => String(person.gitlab.id) === id
    );
    if (owner?.gitlab.avatar !== "own") throw notFound("Avatar");
    return simAvatarPng(owner.name);
  }
}
