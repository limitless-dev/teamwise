/**
 * The simulated company: a small, coherent set of Jira and GitLab data that
 * the built-in simulator serves. It stands in for the real systems while
 * teamwise is developed on a machine that cannot reach them.
 *
 * Shapes follow the official API documentation, not a recording of a real
 * instance, so the first run against the real systems is still the test
 * that counts (see the connection check).
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** An instant a given time before now, so the data always looks recent. */
const ago = (ms: number) => new Date(Date.now() - ms);
const iso = (ms: number) => ago(ms).toISOString();
/** Jira's timestamp format: 2026-12-01T10:15:30.000+0000 */
const jiraTime = (ms: number) => iso(ms).replace("Z", "+0000");

// ── People ──────────────────────────────────────────────────────────────────

export const SIM_ME = {
  jira: {
    name: "lead.sim",
    key: "JIRAUSER10001",
    displayName: "Sam Lead (simulated)",
    emailAddress: "lead.sim@example.invalid",
  },
  gitlab: { id: 7, username: "lead.sim", name: "Sam Lead (simulated)" },
} as const;

const PEOPLE = {
  nora: { jira: "nora.dev", gitlabId: 11, name: "Nora Haddad" },
  omar: { jira: "omar.dev", gitlabId: 12, name: "Omar Rahman" },
  lina: { jira: "lina.qa", gitlabId: 13, name: "Lina Park" },
} as const;

const jiraRef = (username: string, displayName: string) => ({
  name: username,
  key: username === SIM_ME.jira.name ? SIM_ME.jira.key : `JIRAUSER-${username}`,
  displayName,
});

const gitlabRef = (id: number, username: string, name: string) => ({
  id,
  username,
  name,
});

const ME_JIRA = jiraRef(SIM_ME.jira.name, SIM_ME.jira.displayName);
const ME_GITLAB = gitlabRef(
  SIM_ME.gitlab.id,
  SIM_ME.gitlab.username,
  SIM_ME.gitlab.name
);
const NORA_GITLAB = gitlabRef(
  PEOPLE.nora.gitlabId,
  PEOPLE.nora.jira,
  PEOPLE.nora.name
);
const OMAR_GITLAB = gitlabRef(
  PEOPLE.omar.gitlabId,
  PEOPLE.omar.jira,
  PEOPLE.omar.name
);

// ── Jira ────────────────────────────────────────────────────────────────────

export const SIM_JIRA = {
  serverInfo: {
    baseUrl: "https://jira.example.invalid",
    version: "9.12.4",
    versionNumbers: [9, 12, 4],
    deploymentType: "Server",
    buildNumber: 9120004,
    serverTitle: "Simulated Jira",
  },

  projects: [
    { id: "10001", key: "ATLAS", name: "Atlas Platform" },
    { id: "10002", key: "NOVA", name: "Nova Mobile" },
  ],

  versions: {
    ATLAS: [
      {
        id: "20001",
        name: "2.3.0",
        released: true,
        archived: false,
        releaseDate: iso(40 * DAY).slice(0, 10),
      },
      {
        id: "20002",
        name: "2.3.1",
        released: true,
        archived: false,
        releaseDate: iso(12 * DAY).slice(0, 10),
      },
      { id: "20003", name: "2.4.0", released: false, archived: false },
    ],
    NOVA: [{ id: "20101", name: "1.8.0", released: false, archived: false }],
  } as Record<string, Array<Record<string, unknown>>>,

  boards: [
    { id: 12, name: "Atlas Scrum", type: "scrum", projectKey: "ATLAS" },
    { id: 15, name: "Nova Kanban", type: "kanban", projectKey: "NOVA" },
  ],

  sprints: {
    12: [
      {
        id: 41,
        name: "Atlas Sprint 41",
        state: "closed",
        startDate: jiraTime(24 * DAY),
        endDate: jiraTime(10 * DAY),
        completeDate: jiraTime(10 * DAY),
        goal: "Payments hardening",
      },
      {
        id: 42,
        name: "Atlas Sprint 42",
        state: "active",
        startDate: jiraTime(9 * DAY),
        endDate: jiraTime(-5 * DAY),
        goal: "Self-service onboarding",
      },
      { id: 43, name: "Atlas Sprint 43", state: "future" },
    ],
    15: [],
  } as Record<number, Array<Record<string, unknown>>>,

  /** Custom field IDs differ on every Jira; teamwise finds them by name. */
  fields: [
    { id: "summary", name: "Summary", custom: false },
    { id: "status", name: "Status", custom: false },
    { id: "customfield_10104", name: "Sprint", custom: true },
    { id: "customfield_10106", name: "Story Points", custom: true },
    { id: "customfield_10200", name: "Flagged", custom: true },
  ],

  issues: [
    issue("ATLAS-142", "Story", "Onboarding wizard: company details step", {
      status: "In Progress",
      assignee: ME_JIRA,
      sprint: 42,
      updated: 3 * HOUR,
      statusChanged: 2 * DAY,
      points: 5,
      priority: "High",
      fixVersion: "2.4.0",
    }),
    issue("ATLAS-143", "Story", "Onboarding wizard: invite teammates step", {
      status: "In Review",
      assignee: jiraRef(PEOPLE.nora.jira, PEOPLE.nora.name),
      sprint: 42,
      updated: 20 * HOUR,
      statusChanged: 1 * DAY,
      points: 8,
      fixVersion: "2.4.0",
      due: -2 * DAY,
    }),
    issue("ATLAS-147", "Bug", "Invoice PDF shows the wrong VAT number", {
      status: "To Do",
      assignee: ME_JIRA,
      sprint: 42,
      updated: 2 * DAY,
      statusChanged: 8 * DAY,
      points: 2,
      priority: "Highest",
      fixVersion: "2.4.0",
    }),
    issue("ATLAS-151", "Task", "Rotate the staging database credentials", {
      status: "Blocked",
      assignee: jiraRef(PEOPLE.omar.jira, PEOPLE.omar.name),
      sprint: 42,
      updated: 5 * DAY,
      statusChanged: 5 * DAY,
      points: 3,
      flagged: true,
    }),
    issue("ATLAS-152", "Bug", "Session expires during a long upload", {
      status: "Done",
      assignee: jiraRef(PEOPLE.lina.jira, PEOPLE.lina.name),
      sprint: 42,
      updated: 1 * DAY,
      statusChanged: 1 * DAY,
      points: 3,
      fixVersion: "2.4.0",
    }),
    issue("ATLAS-155", "Story", "Onboarding wizard: choose a plan step", {
      status: "To Do",
      assignee: null,
      sprint: 42,
      updated: 6 * DAY,
      statusChanged: 9 * DAY,
      points: 5,
    }),
    issue("ATLAS-156", "Task", "Audit log for role changes", {
      status: "In Progress",
      assignee: jiraRef(PEOPLE.omar.jira, PEOPLE.omar.name),
      sprint: 42,
      updated: 4 * DAY,
      statusChanged: 6 * DAY,
      points: 5,
      due: -4 * DAY,
    }),
    issue("ATLAS-131", "Story", "Payment retries with backoff", {
      status: "Done",
      assignee: jiraRef(PEOPLE.nora.jira, PEOPLE.nora.name),
      sprint: 41,
      updated: 11 * DAY,
      statusChanged: 11 * DAY,
      points: 8,
      fixVersion: "2.3.1",
    }),
    issue("ATLAS-160", "Bug", "Credit notes round VAT the wrong way", {
      status: "In Review",
      assignee: ME_JIRA,
      sprint: null,
      updated: 5 * HOUR,
      statusChanged: 5 * HOUR,
      priority: "Highest",
    }),
    issue("NOVA-58", "Story", "Offline mode for the order list", {
      status: "In Progress",
      assignee: jiraRef(PEOPLE.omar.jira, PEOPLE.omar.name),
      sprint: null,
      updated: 6 * HOUR,
      statusChanged: 7 * DAY,
      fixVersion: "1.8.0",
    }),
    issue("NOVA-61", "Bug", "Push notification opens the wrong screen", {
      status: "To Do",
      assignee: null,
      sprint: null,
      updated: 4 * DAY,
      statusChanged: 4 * DAY,
      priority: "High",
    }),
  ] as SimJiraIssue[],

  comments: {
    "ATLAS-143": [
      {
        id: "50011",
        author: jiraRef(PEOPLE.nora.jira, PEOPLE.nora.name),
        created: jiraTime(21 * HOUR),
        body: `[~${SIM_ME.jira.name}] the invite email copy is ready, can you review before I merge?`,
      },
      {
        id: "50012",
        author: jiraRef(PEOPLE.lina.jira, PEOPLE.lina.name),
        created: jiraTime(20 * HOUR),
        body: "QA notes attached. Two edge cases with expired invites.",
      },
    ],
    "ATLAS-151": [
      {
        id: "50020",
        author: jiraRef(PEOPLE.omar.jira, PEOPLE.omar.name),
        created: jiraTime(5 * DAY),
        body: `Blocked on the infra ticket. [~${SIM_ME.jira.name}] can you chase it?`,
      },
    ],
  } as Record<string, SimJiraComment[]>,
};

/** Statuses of the simulated workflow and the category Jira files each under. */
export const SIM_JIRA_STATUSES: Array<{
  id: string;
  name: string;
  category: "new" | "indeterminate" | "done";
}> = [
  { id: "11", name: "To Do", category: "new" },
  { id: "21", name: "In Progress", category: "indeterminate" },
  { id: "31", name: "In Review", category: "indeterminate" },
  { id: "35", name: "Blocked", category: "indeterminate" },
  { id: "41", name: "Done", category: "done" },
];

export type SimJiraComment = {
  id: string;
  author: ReturnType<typeof jiraRef>;
  created: string;
  body: string;
};

export type SimJiraIssue = {
  key: string;
  type: string;
  summary: string;
  status: string;
  assignee: ReturnType<typeof jiraRef> | null;
  sprint: number | null;
  created: string;
  updated: string;
  /** When the status last changed, for the "stalled" signal. */
  statusChanged: string;
  /** The status before that change, and who made it. */
  previousStatus: string;
  statusChangedBy: ReturnType<typeof jiraRef> | null;
  points: number | null;
  priority: string;
  flagged: boolean;
  fixVersion: string | null;
  /** YYYY-MM-DD, or null. */
  due: string | null;
};

function issue(
  key: string,
  type: string,
  summary: string,
  options: {
    status: string;
    assignee: ReturnType<typeof jiraRef> | null;
    sprint: number | null;
    /** How long ago, in milliseconds. */
    updated: number;
    statusChanged: number;
    points?: number;
    priority?: string;
    flagged?: boolean;
    fixVersion?: string;
    /** How long ago it was due; negative means it is due in the future. */
    due?: number;
  }
): SimJiraIssue {
  return {
    key,
    type,
    summary,
    status: options.status,
    assignee: options.assignee,
    sprint: options.sprint,
    created: jiraTime(options.statusChanged + 3 * DAY),
    updated: jiraTime(options.updated),
    statusChanged: jiraTime(options.statusChanged),
    previousStatus: options.status === "To Do" ? "Backlog" : "To Do",
    statusChangedBy: options.assignee,
    points: options.points ?? null,
    priority: options.priority ?? "Medium",
    flagged: options.flagged ?? false,
    fixVersion: options.fixVersion ?? null,
    due: options.due === undefined ? null : iso(options.due).slice(0, 10),
  };
}

/** The simulated lead as a Jira user, for writes made through the simulator. */
export const SIM_ME_JIRA_REF = ME_JIRA;

/** Looks a simulated person up by Jira username, for reassignment. */
export function simJiraPerson(username: string) {
  if (username === SIM_ME.jira.name) return ME_JIRA;
  const person = Object.values(PEOPLE).find((p) => p.jira === username);
  return person ? jiraRef(person.jira, person.name) : null;
}

// ── GitLab ──────────────────────────────────────────────────────────────────

/** The six long-lived branches of an Atlas repository, oldest stage last. */
const FULL_FLOW = ["develop", "test", "poc", "stage", "master", "preprod"];

export type SimGitlabProject = {
  id: number;
  name: string;
  path_with_namespace: string;
  default_branch: string;
  /** How many commits of the shared history each long-lived branch has. */
  heads: Record<string, number>;
  /**
   * Commits that exist only on one branch: hotfixes not merged back, and the
   * merge commits a promotion leaves behind on its target.
   */
  branchOnly: Record<string, Array<{ title: string; merge?: boolean }>>;
  featureBranches: string[];
  /** Latest pipeline per branch. */
  pipelines: Record<string, { status: string }>;
  /** Coverage of successive pipelines on develop, oldest first. */
  coverageHistory: string[];
  /** Releases, newest first. `behindHead`: commits made on the default branch since. */
  tags: Array<{ name: string; daysAgo: number; behindHead: number }>;
  vulnerabilities: Array<{
    id: number;
    title: string;
    severity: string;
    state: string;
    file: string;
    dependency: string;
    version: string;
  }>;
};

const flowHeads = (heads: number[]) =>
  Object.fromEntries(
    FULL_FLOW.map((branch, index) => [branch, heads[index] ?? 0])
  );

export const SIM_GITLAB_PROJECTS: SimGitlabProject[] = [
  {
    id: 101,
    name: "backend",
    path_with_namespace: "atlas/backend",
    default_branch: "master",
    heads: flowHeads([24, 19, 17, 15, 12, 12]),
    branchOnly: {
      stage: [{ title: "Merge branch 'test' into 'stage'", merge: true }],
      preprod: [
        { title: "Hotfix: correct VAT rounding on credit notes (ATLAS-160)" },
      ],
    },
    featureBranches: [
      "feature/ATLAS-142-company-details",
      "bugfix/ATLAS-147-vat-number",
    ],
    pipelines: {
      develop: { status: "success" },
      test: { status: "success" },
      poc: { status: "success" },
      stage: { status: "success" },
      master: { status: "success" },
      preprod: { status: "running" },
    },
    coverageHistory: ["81.0", "82.4", "82.1", "83.6", "84.2"],
    tags: [
      { name: "v2.3.1", daysAgo: 12, behindHead: 1 },
      { name: "v2.3.0", daysAgo: 40, behindHead: 5 },
    ],
    vulnerabilities: [
      {
        id: 9001,
        title: "Prototype pollution in lodash",
        severity: "high",
        state: "detected",
        file: "package.json",
        dependency: "lodash",
        version: "4.17.20",
      },
      {
        id: 9002,
        title: "ReDoS in path-to-regexp",
        severity: "medium",
        state: "resolved",
        file: "package.json",
        dependency: "path-to-regexp",
        version: "0.1.7",
      },
      {
        id: 9003,
        title: "Denial of service in ws",
        severity: "critical",
        state: "detected",
        file: "services/realtime/package.json",
        dependency: "ws",
        version: "7.4.5",
      },
      {
        id: 9004,
        title: "Open redirect in express",
        severity: "low",
        state: "confirmed",
        file: "services/realtime/package.json",
        dependency: "express",
        version: "4.17.1",
      },
    ],
  },
  {
    id: 102,
    name: "web-portal",
    path_with_namespace: "atlas/web-portal",
    default_branch: "master",
    heads: flowHeads([31, 31, 26, 22, 22, 22]),
    branchOnly: {},
    featureBranches: ["feature/ATLAS-143-invite-teammates"],
    pipelines: {
      develop: { status: "success" },
      test: { status: "failed" },
      poc: { status: "success" },
      stage: { status: "success" },
      master: { status: "success" },
      preprod: { status: "success" },
    },
    coverageHistory: ["74.3", "73.8", "72.5", "71.9"],
    tags: [{ name: "v2.3.1", daysAgo: 12, behindHead: 0 }],
    vulnerabilities: [
      {
        id: 9101,
        title: "Cross-site scripting in markdown renderer",
        severity: "high",
        state: "dismissed",
        file: "package.json",
        dependency: "marked",
        version: "2.0.0",
      },
    ],
  },
  {
    id: 103,
    name: "web-admin",
    path_with_namespace: "atlas/web-admin",
    default_branch: "master",
    heads: flowHeads([14, 14, 14, 13, 13, 13]),
    branchOnly: {},
    featureBranches: [],
    pipelines: {
      develop: { status: "success" },
      test: { status: "success" },
      poc: { status: "success" },
      stage: { status: "success" },
      master: { status: "success" },
      preprod: { status: "success" },
    },
    coverageHistory: ["63.0"],
    tags: [{ name: "v2.3.0", daysAgo: 40, behindHead: 0 }],
    vulnerabilities: [],
  },
  {
    // A smaller repository with only two long-lived branches, so a Promotion
    // Path that names a missing branch can be seen failing.
    id: 201,
    name: "mobile-api",
    path_with_namespace: "nova/mobile-api",
    default_branch: "master",
    heads: { develop: 9, master: 6 },
    branchOnly: {},
    featureBranches: ["feature/NOVA-58-offline-orders"],
    pipelines: {
      develop: { status: "success" },
      master: { status: "success" },
    },
    // No coverage is reported by this repository's pipelines.
    coverageHistory: [],
    tags: [],
    vulnerabilities: [],
  },
];

const COMMIT_SUBJECTS = [
  "Add company details step to onboarding (ATLAS-142)",
  "Validate VAT number format (ATLAS-147)",
  "Invite teammates: email template (ATLAS-143)",
  "Refactor payment retry scheduler (ATLAS-131)",
  "Bump dependencies",
  "Fix flaky upload session test (ATLAS-152)",
  "Offline order cache (NOVA-58)",
  "Tidy logging in the invoice service",
];

/** A stable fake commit for position `index` of a project's shared history. */
export function simCommit(project: SimGitlabProject, index: number) {
  const id = `${project.id}`.padStart(4, "0") + `${index}`.padStart(4, "0");
  const sha = id.repeat(5);
  const title = COMMIT_SUBJECTS[(index + project.id) % COMMIT_SUBJECTS.length]!;
  const when = iso((project.heads.develop! - index + 1) * 9 * HOUR);
  return {
    id: sha,
    short_id: sha.slice(0, 8),
    title,
    message: title,
    author_name: index % 2 === 0 ? PEOPLE.nora.name : PEOPLE.omar.name,
    created_at: when,
    committed_date: when,
    parent_ids: index > 1 ? [simSha(project, index - 1)] : [],
  };
}

function simSha(project: SimGitlabProject, index: number) {
  return (
    `${project.id}`.padStart(4, "0") + `${index}`.padStart(4, "0")
  ).repeat(5);
}

/** A fake commit that exists on one branch only. */
export function simBranchOnlyCommit(
  project: SimGitlabProject,
  branch: string,
  index: number,
  title: string,
  merge = false
) {
  const sha = `${project.id}${branch.length}${index}`.padEnd(8, "f").repeat(5);
  const when = iso((index + 1) * 5 * HOUR);
  const parent = simSha(project, project.heads[branch] ?? 1);
  return {
    id: sha,
    short_id: sha.slice(0, 8),
    title,
    message: title,
    author_name: SIM_ME.gitlab.name,
    created_at: when,
    committed_date: when,
    // A merge commit has two parents.
    parent_ids: merge ? [parent, simSha(project, 1)] : [parent],
  };
}

const projectRef = (id: number) => {
  const project = SIM_GITLAB_PROJECTS.find((p) => p.id === id)!;
  return { id, path_with_namespace: project.path_with_namespace };
};

const mrUrl = (projectId: number, iid: number) =>
  `https://gitlab.example.invalid/${projectRef(projectId).path_with_namespace}/-/merge_requests/${iid}`;

export type SimMergeRequest = {
  id: number;
  iid: number;
  project_id: number;
  title: string;
  description: string;
  state: "opened" | "merged";
  source_branch: string;
  target_branch: string;
  author: ReturnType<typeof gitlabRef>;
  reviewers: Array<ReturnType<typeof gitlabRef>>;
  assignees: Array<ReturnType<typeof gitlabRef>>;
  draft: boolean;
  has_conflicts: boolean;
  user_notes_count: number;
  labels: string[];
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  web_url: string;
  /** Usernames that approved it. */
  approvedBy: string[];
  pipelineStatus: string;
};

function mr(
  id: number,
  iid: number,
  projectId: number,
  title: string,
  options: {
    source: string;
    target: string;
    author: ReturnType<typeof gitlabRef>;
    reviewers: Array<ReturnType<typeof gitlabRef>>;
    /** How long ago, in milliseconds. */
    created: number;
    updated: number;
    merged?: number;
    draft?: boolean;
    conflicts?: boolean;
    description?: string;
    notes?: number;
  }
): SimMergeRequest {
  return {
    id,
    iid,
    project_id: projectId,
    title,
    description: options.description ?? "",
    state: options.merged === undefined ? "opened" : "merged",
    source_branch: options.source,
    target_branch: options.target,
    author: options.author,
    reviewers: options.reviewers,
    assignees: [options.author],
    draft: options.draft ?? false,
    has_conflicts: options.conflicts ?? false,
    user_notes_count: options.notes ?? 0,
    labels: [],
    created_at: iso(options.created),
    updated_at: iso(options.updated),
    merged_at: options.merged === undefined ? null : iso(options.merged),
    web_url: mrUrl(projectId, iid),
    approvedBy: [],
    pipelineStatus: options.conflicts ? "failed" : "success",
  };
}

export const SIM_GITLAB = {
  metadata: {
    version: "18.4.2-ee",
    revision: "a1b2c3d4e5f",
    kas: { enabled: true, externalUrl: null, version: "18.4.2" },
    enterprise: true,
  },

  mergeRequests: [
    mr(7001, 318, 101, "ATLAS-147 Validate VAT number on invoices", {
      source: "bugfix/ATLAS-147-vat-number",
      target: "develop",
      author: NORA_GITLAB,
      reviewers: [ME_GITLAB],
      created: 2 * DAY,
      updated: 5 * HOUR,
      description:
        "Rejects VAT numbers that do not match the country format before an invoice is rendered.\n\nCloses ATLAS-147.",
      notes: 3,
    }),
    mr(7002, 204, 102, "ATLAS-143 Invite teammates step", {
      source: "feature/ATLAS-143-invite-teammates",
      target: "develop",
      author: OMAR_GITLAB,
      reviewers: [ME_GITLAB],
      created: 1 * DAY,
      updated: 2 * HOUR,
      description:
        "Third step of the onboarding wizard: invite teammates by email, with a resend action.",
      notes: 5,
    }),
    mr(7003, 311, 101, "Draft: ATLAS-142 Company details step", {
      source: "feature/ATLAS-142-company-details",
      target: "develop",
      author: ME_GITLAB,
      reviewers: [NORA_GITLAB],
      draft: true,
      created: 6 * DAY,
      updated: 6 * DAY,
      description: "Work in progress. Form layout only so far.",
      conflicts: true,
    }),
    mr(7004, 57, 201, "NOVA-58 Offline order cache", {
      source: "feature/NOVA-58-offline-orders",
      target: "develop",
      author: OMAR_GITLAB,
      reviewers: [],
      created: 9 * DAY,
      updated: 8 * DAY,
      description: "Caches the order list on the device for offline use.",
    }),
    mr(7005, 309, 101, "Promote test to stage", {
      source: "test",
      target: "stage",
      author: ME_GITLAB,
      reviewers: [],
      created: 4 * DAY,
      updated: 3 * DAY,
      merged: 3 * DAY,
    }),
    mr(7006, 203, 102, "Promote develop to test", {
      source: "develop",
      target: "test",
      author: OMAR_GITLAB,
      reviewers: [],
      created: 30 * HOUR,
      updated: 1 * DAY,
      merged: 1 * DAY,
    }),
    mr(7007, 301, 101, "Promote stage to master", {
      source: "stage",
      target: "master",
      author: ME_GITLAB,
      reviewers: [],
      created: 13 * DAY,
      updated: 12 * DAY,
      merged: 12 * DAY,
    }),
    mr(7008, 316, 101, "ATLAS-152 Keep the session alive during uploads", {
      source: "bugfix/ATLAS-152-upload-session",
      target: "develop",
      author: NORA_GITLAB,
      reviewers: [ME_GITLAB],
      created: 3 * DAY,
      updated: 26 * HOUR,
      merged: 26 * HOUR,
      description: "Refreshes the session token while a multipart upload runs.",
    }),
  ] as SimMergeRequest[],

  /** Changed files per Merge Request id; anything unlisted gets a small default. */
  diffs: {
    7001: [
      {
        path: "src/invoices/vat.ts",
        diff: "@@ -12,6 +12,14 @@ export function formatVat(value: string) {\n+const VAT_FORMATS: Record<string, RegExp> = {\n+  SA: /^3\\d{13}3$/,\n+  AE: /^\\d{15}$/,\n+};\n+\n+export function isValidVat(country: string, value: string) {\n+  return VAT_FORMATS[country]?.test(value) ?? false;\n+}\n",
      },
      {
        path: "src/invoices/vat.spec.ts",
        diff: '@@ -0,0 +1,18 @@\n+describe("isValidVat", () => {\n+  it("accepts a Saudi VAT number", () => {\n+    expect(isValidVat("SA", "310122393500003")).toBe(true);\n+  });\n+});\n',
        added: true,
      },
    ],
  } as Record<number, Array<{ path: string; diff: string; added?: boolean }>>,

  todos: [
    {
      id: 801,
      action_name: "review_requested",
      target_type: "MergeRequest",
      target_url: mrUrl(101, 318),
      body: "ATLAS-147 Validate VAT number on invoices",
      target: { iid: 318, title: "ATLAS-147 Validate VAT number on invoices" },
      state: "pending",
      created_at: iso(5 * HOUR),
      author: NORA_GITLAB,
      project: projectRef(101),
    },
    {
      id: 802,
      action_name: "mentioned",
      target_type: "MergeRequest",
      target_url: mrUrl(102, 204),
      body: "@lead.sim could you check the copy on the last screen?",
      target: { iid: 204, title: "ATLAS-143 Invite teammates step" },
      state: "pending",
      created_at: iso(2 * HOUR),
      author: OMAR_GITLAB,
      project: projectRef(102),
    },
    {
      id: 803,
      action_name: "build_failed",
      target_type: "MergeRequest",
      target_url: mrUrl(101, 311),
      body: "Draft: ATLAS-142 Company details step",
      target: { iid: 311, title: "Draft: ATLAS-142 Company details step" },
      state: "pending",
      created_at: iso(6 * DAY),
      author: ME_GITLAB,
      project: projectRef(101),
    },
  ],

  events: [
    {
      id: 9101,
      action_name: "pushed to",
      target_type: null,
      target_title: null,
      created_at: iso(3 * HOUR),
      project_id: 101,
    },
    {
      id: 9102,
      action_name: "commented on",
      target_type: "Note",
      target_title: "ATLAS-143 Invite teammates step",
      created_at: iso(4 * HOUR),
      project_id: 102,
    },
    {
      id: 9103,
      action_name: "accepted",
      target_type: "MergeRequest",
      target_title: "Promote test to stage",
      created_at: iso(3 * DAY),
      project_id: 101,
    },
  ],
};

// ── LLM gateway ─────────────────────────────────────────────────────────────

export const SIM_LLM_MODELS = [
  { id: "glm-5.3", object: "model", owned_by: "simulated" },
  { id: "glm-5.3-mini", object: "model", owned_by: "simulated" },
];
