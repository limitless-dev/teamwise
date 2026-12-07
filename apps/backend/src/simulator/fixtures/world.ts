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

/** Jira's own unchanging name for a user, which is not the username. */
export const simJiraKey = (username: string) =>
  username === SIM_ME.jira.name ? SIM_ME.jira.key : `JIRAUSER-${username}`;

const jiraRef = (username: string, displayName: string) => ({
  name: username,
  key: simJiraKey(username),
  displayName,
});

const gitlabRef = (id: number, username: string, name: string) => ({
  id,
  username,
  name,
});

const ME_JIRA = jiraRef(SIM_ME.jira.name, SIM_ME.jira.displayName);
const LINA_JIRA = jiraRef(PEOPLE.lina.jira, PEOPLE.lina.name);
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
const LINA_GITLAB = gitlabRef(
  PEOPLE.lina.gitlabId,
  PEOPLE.lina.jira,
  PEOPLE.lina.name
);

/** Everyone GitLab knows, for answers that name a person by username. */
export const SIM_GITLAB_USERS = [
  ME_GITLAB,
  NORA_GITLAB,
  OMAR_GITLAB,
  LINA_GITLAB,
];

/** One person as the company's Jira and GitLab each know them. */
export type SimPerson = {
  name: string;
  /** Null: no Jira account. */
  jira: {
    username: string;
    email: string;
    /** Their own picture, or Jira's grey default. */
    avatar: "own" | "default";
    active: boolean;
  } | null;
  /** Null: no GitLab account. */
  gitlab: {
    id: number;
    username: string;
    /** How GitLab knows them, when it differs from `name`. */
    name?: string;
    /** An uploaded picture, one GitLab leaves to Gravatar, or none. */
    avatar: "own" | "gravatar" | null;
    state: "active" | "blocked";
    bot?: boolean;
  } | null;
};

const colleague = (person: (typeof PEOPLE)[keyof typeof PEOPLE]) => ({
  username: person.jira,
  email: `${person.jira}@example.invalid`,
});

/**
 * The people search answers from this. It holds the cases a real company
 * has: the same username in both systems, a different one in each, an
 * account in only one, two people sharing a first name, someone who left,
 * and a bot.
 */
export const SIM_DIRECTORY: SimPerson[] = [
  {
    name: SIM_ME.jira.displayName,
    jira: {
      username: SIM_ME.jira.name,
      email: SIM_ME.jira.emailAddress,
      avatar: "own",
      active: true,
    },
    gitlab: {
      id: SIM_ME.gitlab.id,
      username: SIM_ME.gitlab.username,
      avatar: "own",
      state: "active",
    },
  },
  {
    name: PEOPLE.nora.name,
    jira: { ...colleague(PEOPLE.nora), avatar: "own", active: true },
    gitlab: {
      id: PEOPLE.nora.gitlabId,
      username: PEOPLE.nora.jira,
      avatar: "own",
      state: "active",
    },
  },
  {
    name: PEOPLE.omar.name,
    jira: { ...colleague(PEOPLE.omar), avatar: "default", active: true },
    gitlab: {
      id: PEOPLE.omar.gitlabId,
      username: PEOPLE.omar.jira,
      avatar: "own",
      state: "active",
    },
  },
  {
    // A picture in Jira only.
    name: PEOPLE.lina.name,
    jira: { ...colleague(PEOPLE.lina), avatar: "own", active: true },
    gitlab: {
      id: PEOPLE.lina.gitlabId,
      username: PEOPLE.lina.jira,
      avatar: null,
      state: "active",
    },
  },
  {
    // A different username in each system; only the name ties them together.
    name: "Yusuf Kaya",
    jira: {
      username: "yusuf.kaya",
      email: "y.kaya@example.invalid",
      avatar: "own",
      active: true,
    },
    gitlab: { id: 14, username: "ykaya", avatar: "own", state: "active" },
  },
  {
    // Different usernames and names; the Jira e-mail address ties them.
    name: "Hana Suzuki",
    jira: {
      username: "hsuzuki",
      email: "hana.suzuki@example.invalid",
      avatar: "default",
      active: true,
    },
    gitlab: {
      id: 15,
      username: "hana.suzuki",
      name: "Hana S.",
      avatar: "own",
      state: "active",
    },
  },
  {
    // The second Omar.
    name: "Omar Said",
    jira: {
      username: "omar.said",
      email: "omar.said@example.invalid",
      avatar: "own",
      active: true,
    },
    gitlab: { id: 17, username: "omar.said", avatar: null, state: "active" },
  },
  {
    // A contractor with no Jira account, whose picture is on Gravatar.
    name: "Noor Aziz",
    jira: null,
    gitlab: {
      id: 16,
      username: "noor.ext",
      avatar: "gravatar",
      state: "active",
    },
  },
  {
    // A product owner who never opens GitLab.
    name: "Priya Nair",
    jira: {
      username: "priya.po",
      email: "priya.po@example.invalid",
      avatar: "default",
      active: true,
    },
    gitlab: null,
  },
  {
    // Left the company: switched off in Jira, blocked in GitLab.
    name: "Tariq Mansour",
    jira: {
      username: "tariq.old",
      email: "tariq.old@example.invalid",
      avatar: "default",
      active: false,
    },
    gitlab: { id: 19, username: "tariq.old", avatar: null, state: "blocked" },
  },
  {
    name: "Atlas deploy bot",
    jira: null,
    gitlab: {
      id: 18,
      username: "project_101_bot_deploy",
      avatar: null,
      state: "active",
      bot: true,
    },
  },
];

// ── Jira ────────────────────────────────────────────────────────────────────

/** How long ago a closed Atlas sprint ended: two weeks apart, 41 the latest. */
const sprintEnded = (id: number) => (10 + 14 * (41 - id)) * DAY;

const closedSprint = (id: number, goal: string) => ({
  id,
  name: `Atlas Sprint ${id}`,
  state: "closed",
  startDate: jiraTime(sprintEnded(id) + 14 * DAY),
  endDate: jiraTime(sprintEnded(id)),
  completeDate: jiraTime(sprintEnded(id)),
  goal,
});

// Oldest first, the order Jira lists a board's sprints in.
const ATLAS_SPRINTS: Array<Record<string, unknown>> = [
  closedSprint(36, "Invoices in the new renderer"),
  closedSprint(37, "Roles and permissions"),
  closedSprint(38, "Roles and permissions, second half"),
  closedSprint(39, "Search"),
  closedSprint(40, "Billing fixes"),
  closedSprint(41, "Payments hardening"),
  {
    id: 42,
    name: "Atlas Sprint 42",
    state: "active",
    startDate: jiraTime(9 * DAY),
    endDate: jiraTime(-5 * DAY),
    goal: "Self-service onboarding",
  },
  { id: 43, name: "Atlas Sprint 43", state: "future" },
];

type PastPerson = keyof typeof PEOPLE | "me";

/**
 * What the closed sprints held: [last sprint, who, type, summary, points,
 * the sprint it was first in when that was an earlier one]. Enough for each
 * person to have a Usual, and for a few issues to have been Carried over.
 */
const ATLAS_PAST: Array<
  [number, PastPerson, string, string, number | null, number?]
> = [
  [36, "nora", "Story", "Invoice preview in the new renderer", 5],
  [36, "nora", "Story", "Download an invoice as PDF", 3],
  [36, "nora", "Bug", "Invoice totals wrap on small screens", 1],
  [36, "omar", "Story", "Render invoices from templates", 8],
  [36, "omar", "Task", "Move the invoice fonts to the asset store", 2],
  [36, "lina", "Task", "Regression suite for the invoice renderer", 3],
  [36, "lina", "Bug", "Invoice dates off by one in UTC+3", 2],
  [36, "me", "Task", "Decide the invoice template format", 2],
  [37, "nora", "Story", "Roles list for account owners", 5],
  [37, "nora", "Story", "Invite a teammate with a role", 5],
  [37, "nora", "Bug", "Role names are cut off in the table", 1],
  [37, "omar", "Story", "Store roles and their permissions", 8],
  [37, "omar", "Task", "Seed the default roles", 2],
  [37, "lina", "Task", "Test plan for roles and permissions", 3],
  [37, "me", "Story", "Permission checks on the billing API", 5],
  [37, "me", "Task", "Review the roles data model", 1],
  [38, "nora", "Story", "Edit a teammate's role", 5],
  [38, "nora", "Story", "Remove a teammate", 3],
  [38, "nora", "Bug", "Role change does not show until reload", 2],
  // Started in sprint 37 and finished in 38: Carried over once.
  [38, "nora", "Story", "Custom roles", 8, 37],
  [38, "omar", "Story", "Permission checks on the accounts API", 5],
  [38, "omar", "Bug", "Owner role can be removed from the last owner", 3],
  [38, "lina", "Task", "Automate the role change tests", 3],
  [38, "lina", "Bug", "Invited teammate lands on an empty page", 2],
  [38, "me", "Task", "Write up the permission model", 2],
  [39, "nora", "Story", "Search box in the header", 5],
  [39, "nora", "Story", "Search results page", 5],
  [39, "omar", "Story", "Index accounts for search", 8],
  [39, "omar", "Story", "Index invoices for search", 5],
  [39, "omar", "Bug", "Search ignores accents", 2],
  [39, "lina", "Task", "Test data for search", 2],
  [39, "lina", "Bug", "Search results repeat an account", 2],
  [39, "me", "Task", "Choose the search engine", 3],
  [39, "me", "Bug", "Search times out on large accounts", 3],
  [40, "nora", "Story", "Filter search results by type", 5],
  [40, "nora", "Bug", "VAT field accepts letters", 2],
  [40, "nora", "Bug", "Billing address loses its second line", 1],
  [40, "omar", "Story", "Recalculate VAT when the country changes", 5],
  // Two sprints in the making.
  [40, "omar", "Task", "Archive invoices older than seven years", 5, 39],
  [40, "lina", "Task", "Regression suite for billing", 3],
  [40, "lina", "Bug", "Credit note PDF has no number", 2],
  [40, "me", "Bug", "Proration is wrong on a plan downgrade", 3],
  [41, "nora", "Story", "Show a failed payment in the account", 5],
  [41, "nora", "Bug", "Card form loses focus on error", 2],
  [41, "omar", "Story", "Webhook for failed payments", 5],
  [41, "lina", "Task", "Test payment retries against the sandbox", 3],
  [41, "lina", "Bug", "Retry email is sent twice", 2],
  [41, "me", "Task", "Agree the retry schedule with finance", 1],
];

/**
 * Done on the board without sprints, as [days ago, who, type, summary]:
 * what a week-by-week count is made from.
 */
const NOVA_PAST: Array<[number, PastPerson, string, string]> = [
  [2, "omar", "Bug", "Order list flickers when it reloads"],
  [6, "nora", "Story", "Pull to refresh on the order list"],
  [9, "omar", "Story", "Cache the order list on the device"],
  [15, "lina", "Bug", "Login button hidden behind the keyboard"],
  [16, "omar", "Task", "Upgrade the push notification library"],
  [24, "nora", "Story", "Order details screen"],
  [31, "omar", "Bug", "Crash when an order has no items"],
  [33, "lina", "Task", "Device matrix for the 1.8 tests"],
  [45, "omar", "Story", "Sign in with a one-time code"],
  [58, "nora", "Story", "Order status badges"],
];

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
    // A second board over the same project: Jira lists Atlas's sprints
    // under it as well.
    { id: 13, name: "Atlas Bugs", type: "scrum", projectKey: "ATLAS" },
    { id: 15, name: "Nova Kanban", type: "kanban", projectKey: "NOVA" },
  ],

  sprints: {
    12: ATLAS_SPRINTS,
    // Sprints started on board 12 that board 13 can see too.
    13: ATLAS_SPRINTS.filter((sprint) => sprint.state !== "closed"),
    15: [],
  } as Record<number, Array<Record<string, unknown>>>,

  /** Custom field IDs differ on every Jira; teamwise finds them by name. */
  fields: [
    { id: "summary", name: "Summary", custom: false },
    { id: "status", name: "Status", custom: false },
    // What boards rank by. Told by its kind, whatever it is named.
    {
      id: "customfield_10005",
      name: "Rank",
      custom: true,
      schema: {
        type: "any",
        custom: "com.pyxis.greenhopper.jira:gh-lexo-rank",
      },
    },
    { id: "customfield_10104", name: "Sprint", custom: true },
    { id: "customfield_10106", name: "Story Points", custom: true },
    { id: "customfield_10200", name: "Flagged", custom: true },
    {
      id: "customfield_10300",
      name: "QA",
      custom: true,
      schema: { type: "user" },
    },
    // Named like the QA field, but it holds text, so it is not the one.
    {
      id: "customfield_10301",
      name: "QA notes",
      custom: true,
      schema: { type: "string" },
    },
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
      qa: LINA_JIRA,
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
      qa: LINA_JIRA,
    }),
    // Not finished in two sprints running: Carried over twice.
    issue("ATLAS-147", "Bug", "Invoice PDF shows the wrong VAT number", {
      status: "To Do",
      assignee: ME_JIRA,
      sprint: 42,
      closedSprints: [40, 41],
      created: 40 * DAY,
      updated: 2 * DAY,
      statusChanged: 8 * DAY,
      points: 2,
      priority: "Highest",
      fixVersion: "2.4.0",
      links: [{ type: "Relates", direction: "outward", key: "ATLAS-160" }],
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
      closedSprints: [41],
      created: 20 * DAY,
      updated: 4 * DAY,
      statusChanged: 6 * DAY,
      points: 5,
      due: -4 * DAY,
      links: [{ type: "Blocks", direction: "inward", key: "ATLAS-151" }],
    }),
    // Sub-tasks: how a story is split between the people working on it.
    // Some say their part the way the team writes it: "frontend - <story>".
    issue(
      "ATLAS-171",
      "Sub-task",
      "frontend - Onboarding wizard: company details step",
      {
        status: "In Progress",
        assignee: jiraRef(PEOPLE.nora.jira, PEOPLE.nora.name),
        parent: "ATLAS-142",
        updated: 5 * HOUR,
        statusChanged: 1 * DAY,
      }
    ),
    issue(
      "ATLAS-172",
      "Sub-task",
      "backend - Onboarding wizard: company details step",
      {
        status: "To Do",
        assignee: null,
        parent: "ATLAS-142",
        updated: 2 * DAY,
        statusChanged: 2 * DAY,
      }
    ),
    issue("ATLAS-173", "Sub-task", "Test the company details step", {
      status: "To Do",
      assignee: LINA_JIRA,
      parent: "ATLAS-142",
      updated: 2 * DAY,
      statusChanged: 2 * DAY,
    }),
    issue(
      "ATLAS-174",
      "Sub-task",
      "frontend - Onboarding wizard: choose a plan step",
      {
        status: "To Do",
        assignee: null,
        parent: "ATLAS-155",
        updated: 6 * DAY,
        statusChanged: 6 * DAY,
      }
    ),
    issue(
      "ATLAS-175",
      "Sub-task",
      "backend - Onboarding wizard: choose a plan step",
      {
        status: "To Do",
        assignee: null,
        parent: "ATLAS-155",
        updated: 6 * DAY,
        statusChanged: 6 * DAY,
      }
    ),
    // One person holding every part of a task: more than he usually does.
    issue("ATLAS-177", "Sub-task", "backend - Audit log for role changes", {
      status: "In Progress",
      assignee: jiraRef(PEOPLE.omar.jira, PEOPLE.omar.name),
      parent: "ATLAS-156",
      updated: 1 * DAY,
      statusChanged: 2 * DAY,
    }),
    issue("ATLAS-178", "Sub-task", "frontend - Audit log for role changes", {
      status: "To Do",
      assignee: jiraRef(PEOPLE.omar.jira, PEOPLE.omar.name),
      parent: "ATLAS-156",
      updated: 4 * DAY,
      statusChanged: 4 * DAY,
    }),
    issue("ATLAS-179", "Sub-task", "Migrate the old role change records", {
      status: "To Do",
      assignee: jiraRef(PEOPLE.omar.jira, PEOPLE.omar.name),
      parent: "ATLAS-156",
      updated: 4 * DAY,
      statusChanged: 4 * DAY,
    }),
    // Planned into the sprint that has not started.
    issue("ATLAS-164", "Story", "Onboarding wizard: connect a payment method", {
      status: "To Do",
      assignee: null,
      sprint: 43,
      updated: 3 * DAY,
      statusChanged: 12 * DAY,
      points: 8,
    }),
    issue("ATLAS-165", "Bug", "Plan change email names the old plan", {
      status: "To Do",
      assignee: jiraRef(PEOPLE.nora.jira, PEOPLE.nora.name),
      sprint: 43,
      updated: 4 * DAY,
      statusChanged: 7 * DAY,
      points: 2,
    }),
    // The Backlog: open and in no sprint.
    issue("ATLAS-161", "Story", "Import teammates from a CSV file", {
      status: "To Do",
      assignee: null,
      sprint: null,
      updated: 8 * DAY,
      statusChanged: 20 * DAY,
      points: 5,
    }),
    issue("ATLAS-162", "Story", "Usage report for account owners", {
      status: "To Do",
      assignee: null,
      sprint: null,
      updated: 15 * DAY,
      statusChanged: 30 * DAY,
    }),
    issue(
      "ATLAS-163",
      "Task",
      "Move the invoice templates to the new renderer",
      {
        status: "To Do",
        assignee: jiraRef(PEOPLE.omar.jira, PEOPLE.omar.name),
        sprint: null,
        updated: 9 * DAY,
        statusChanged: 14 * DAY,
        points: 3,
      }
    ),
    issue(
      "ATLAS-176",
      "Sub-task",
      "List the templates still on the old renderer",
      {
        status: "To Do",
        assignee: null,
        parent: "ATLAS-163",
        updated: 9 * DAY,
        statusChanged: 9 * DAY,
      }
    ),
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
      links: [{ type: "Relates", direction: "inward", key: "ATLAS-147" }],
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
    ...pastIssues(),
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

/** The kinds of issue every simulated Jira project takes. */
export const SIM_JIRA_ISSUE_TYPES = ["Story", "Task", "Bug", "Sub-task"];

export type SimJiraComment = {
  id: string;
  author: ReturnType<typeof jiraRef>;
  created: string;
  body: string;
};

/** The link types of the simulated Jira, as its issue links name them. */
export const SIM_JIRA_LINK_TYPES = {
  Blocks: { id: "10000", inward: "is blocked by", outward: "blocks" },
  Relates: { id: "10003", inward: "relates to", outward: "relates to" },
} as const;

/**
 * One end of an issue link. "outward" is the end the link starts from: the
 * issue that blocks. Each end is written on its own issue, as Jira gives it.
 */
export type SimJiraLink = {
  type: keyof typeof SIM_JIRA_LINK_TYPES;
  direction: "inward" | "outward";
  key: string;
};

export type SimJiraIssue = {
  key: string;
  type: string;
  summary: string;
  status: string;
  assignee: ReturnType<typeof jiraRef> | null;
  /** Who tests it: the simulated Jira's "QA" field. */
  qa: ReturnType<typeof jiraRef> | null;
  /** Its own sprint. A Sub-task has none: it is wherever its parent is. */
  sprint: number | null;
  /** The sprints it was in before that one and was not finished in. */
  closedSprints: number[];
  /** When it was resolved. Null while it is not done. */
  resolved: string | null;
  /** The key of the issue a Sub-task belongs to. */
  parent: string | null;
  links: SimJiraLink[];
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
    sprint?: number | null;
    closedSprints?: number[];
    parent?: string;
    qa?: ReturnType<typeof jiraRef>;
    links?: SimJiraLink[];
    /** How long ago, in milliseconds. */
    updated: number;
    statusChanged: number;
    /** How long ago it was made. Omitted: three days before that change. */
    created?: number;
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
    qa: options.qa ?? null,
    sprint: options.sprint ?? null,
    closedSprints: options.closedSprints ?? [],
    // The simulated workflow sets a resolution on Done, as Jira's own does.
    resolved:
      options.status === "Done" ? jiraTime(options.statusChanged) : null,
    parent: options.parent ?? null,
    links: options.links ?? [],
    created: jiraTime(options.created ?? options.statusChanged + 3 * DAY),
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

/**
 * What was dragged up the boards, the top first. Every other issue ranks
 * after these in the order it was made, which here is the order the issues
 * are written in. So a sprint's own order is neither by key nor by status.
 */
const SIM_JIRA_DRAGGED_UP = [
  "ATLAS-147",
  "ATLAS-156",
  "ATLAS-143",
  "ATLAS-162",
  "ATLAS-179",
];

/** Where an issue stands in Jira's ranking: the lower, the higher on a board. */
export function simRankOf(issue: SimJiraIssue): number {
  const dragged = SIM_JIRA_DRAGGED_UP.indexOf(issue.key);
  return dragged === -1
    ? SIM_JIRA_DRAGGED_UP.length + SIM_JIRA.issues.indexOf(issue)
    : dragged;
}

/**
 * Every sprint an issue is or was in, which is what Jira's `sprint = 41`
 * asks about: an issue Carried over is found under each sprint it passed
 * through.
 */
export function simSprintsOf(issue: SimJiraIssue): number[] {
  const own = issue.parent
    ? SIM_JIRA.issues.find((other) => other.key === issue.parent)
    : issue;
  if (!own) return [];
  return [...own.closedSprints, ...(own.sprint === null ? [] : [own.sprint])];
}

function pastIssues(): SimJiraIssue[] {
  const person = (who: PastPerson) =>
    who === "me" ? ME_JIRA : jiraRef(PEOPLE[who].jira, PEOPLE[who].name);
  const atlas = ATLAS_PAST.map(
    ([sprint, who, type, summary, points, from], index) => {
      // Finished some days before its last sprint closed.
      const resolved = sprintEnded(sprint) + (1 + (index % 9)) * DAY;
      return issue(`ATLAS-${60 + index}`, type, summary, {
        status: "Done",
        assignee: person(who),
        sprint,
        closedSprints: from
          ? Array.from({ length: sprint - from }, (_, step) => from + step)
          : [],
        updated: resolved,
        statusChanged: resolved,
        // Made while the first sprint it was in was being planned.
        created: sprintEnded(from ?? sprint) + 16 * DAY,
        points: points ?? undefined,
      });
    }
  );
  const nova = NOVA_PAST.map(([days, who, type, summary], index) =>
    issue(`NOVA-${20 + index}`, type, summary, {
      status: "Done",
      assignee: person(who),
      sprint: null,
      updated: days * DAY,
      statusChanged: days * DAY,
    })
  );
  return [...atlas, ...nova];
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
   * commit a Deployment leaves behind on its target: a merge commit, or the
   * one commit of a squashed merge.
   */
  branchOnly: Record<
    string,
    Array<{ title: string; merge?: boolean; hoursAgo?: number }>
  >;
  featureBranches: string[];
  /** Latest pipeline per branch. */
  pipelines: Record<string, { status: string }>;
  /** Coverage of successive pipelines on develop, oldest first. */
  coverageHistory: string[];
  /**
   * The test suites develop's pipelines publish. Empty: no job publishes a
   * JUnit report. Earlier pipelines ran slightly fewer tests.
   */
  testSuites: SimTestSuite[];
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

export type SimTestSuite = {
  name: string;
  /** Source folder the test files sit in. */
  folder: string;
  tests: number;
  /** Typical seconds per test; a few tests take far longer. */
  seconds: number;
  failed?: number;
  skipped?: number;
};

/**
 * Releases from before the ones a fixture spells out, as name and days ago,
 * so the statistics have a year to count. They all sit on one early commit:
 * only the newest few Releases have their contents worked out.
 */
const earlierTags = (behindHead: number, list: Array<[string, number]>) =>
  list.map(([name, daysAgo]) => ({ name, daysAgo, behindHead }));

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
    testSuites: [
      { name: "unit", folder: "src", tests: 412, seconds: 0.04 },
      {
        name: "integration",
        folder: "test/integration",
        tests: 96,
        seconds: 0.9,
        skipped: 3,
      },
      { name: "contract", folder: "test/contract", tests: 28, seconds: 0.3 },
    ],
    // A Release most fortnights, a patch now and then on another day of the
    // week, and nothing for eight weeks before v2.0.0.
    tags: [
      { name: "v2.3.1", daysAgo: 12, behindHead: 1 },
      { name: "v2.3.0", daysAgo: 40, behindHead: 5 },
      { name: "v2.2.2", daysAgo: 52, behindHead: 7 },
      { name: "v2.2.1", daysAgo: 61, behindHead: 8 },
      { name: "v2.2.0", daysAgo: 75, behindHead: 10 },
      ...earlierTags(11, [
        ["v2.1.3", 96],
        ["v2.1.2", 99],
        ["v2.1.1", 103],
        ["v2.1.0", 117],
        ["v2.0.1", 131],
        ["v2.0.0", 187],
        ["v1.9.3", 199],
        ["v1.9.2", 215],
        ["v1.9.1", 222],
        ["v1.9.0", 236],
        ["v1.8.2", 257],
        ["v1.8.1", 264],
        ["v1.8.0", 285],
        ["v1.7.4", 306],
        ["v1.7.3", 311],
        ["v1.7.2", 320],
        ["v1.7.1", 327],
        ["v1.7.0", 341],
        ["v1.6.1", 369],
        ["v1.6.0", 390],
      ]),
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
    // test was squashed into poc when it stood at its 29th commit: poc got
    // this one commit holding those changes and none of test's own commits.
    branchOnly: { poc: [{ title: "Deploy test to poc", hoursAgo: 20 }] },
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
    testSuites: [
      { name: "unit", folder: "src", tests: 233, seconds: 0.06, skipped: 4 },
      // The browser tests are allowed to fail without failing the pipeline.
      { name: "e2e", folder: "e2e", tests: 41, seconds: 6.5, failed: 2 },
    ],
    tags: [
      { name: "v2.3.1", daysAgo: 12, behindHead: 0 },
      { name: "v2.3.0", daysAgo: 40, behindHead: 6 },
      { name: "v2.2.1", daysAgo: 61, behindHead: 9 },
      { name: "v2.2.0", daysAgo: 75, behindHead: 14 },
      { name: "v2.1.1", daysAgo: 103, behindHead: 17 },
      ...earlierTags(21, [
        ["v2.1.0", 117],
        ["v2.0.2", 127],
        ["v2.0.1", 131],
        ["v2.0.0", 187],
        ["v1.9.1", 215],
        ["v1.9.0", 236],
        ["v1.8.1", 264],
        ["v1.8.0", 285],
        ["v1.7.0", 341],
        ["v1.6.0", 390],
      ]),
    ],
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
    testSuites: [{ name: "unit", folder: "src", tests: 87, seconds: 0.05 }],
    tags: [
      { name: "v2.3.0", daysAgo: 40, behindHead: 0 },
      { name: "v2.2.0", daysAgo: 75, behindHead: 5 },
      { name: "v2.1.0", daysAgo: 117, behindHead: 9 },
      ...earlierTags(12, [
        ["v2.0.0", 187],
        ["v1.9.0", 236],
        ["v1.8.0", 285],
        ["v1.7.0", 341],
      ]),
    ],
    vulnerabilities: [],
  },
  {
    // A smaller repository with only two long-lived branches, so a Deployment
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
    testSuites: [],
    tags: [],
    vulnerabilities: [],
  },
];

const TEST_SUBJECTS = [
  "invoice totals",
  "VAT rounding",
  "session refresh",
  "invite email",
  "payment retry",
  "role permissions",
  "upload limits",
  "audit log",
  "onboarding wizard",
  "order cache",
  "credit notes",
  "password policy",
];
const TEST_BEHAVIOURS = [
  "accepts a valid value",
  "rejects an empty value",
  "keeps state after a reload",
  "reports the error to the user",
  "handles two requests at once",
  "falls back when the service is slow",
  "ignores a duplicate submission",
];

export type SimTestCase = {
  status: "success" | "failed" | "skipped";
  name: string;
  classname: string;
  file: string;
  execution_time: number;
};

/**
 * The tests one suite reported on a pipeline, generated the same way every
 * time. `age` is how many pipelines back it ran: earlier pipelines had a few
 * fewer tests, as a growing codebase would.
 */
export function simTestCases(suite: SimTestSuite, age = 0): SimTestCase[] {
  const count = Math.max(1, suite.tests - age * Math.ceil(suite.tests / 40));
  return Array.from({ length: count }, (_, index) => {
    const subject = TEST_SUBJECTS[index % TEST_SUBJECTS.length]!;
    const behaviour =
      TEST_BEHAVIOURS[
        Math.floor(index / TEST_SUBJECTS.length) % TEST_BEHAVIOURS.length
      ]!;
    const round = Math.floor(
      index / (TEST_SUBJECTS.length * TEST_BEHAVIOURS.length)
    );
    const slug = subject.replace(/ /g, "-");
    // Most tests are quick; every seventeenth is several times slower.
    const weight =
      index % 17 === 3 ? 9 + (index % 5) * 4 : 0.4 + (index % 7) / 5;
    const status =
      index < (age === 0 ? (suite.failed ?? 0) : 0)
        ? "failed"
        : index >= count - (suite.skipped ?? 0)
          ? "skipped"
          : "success";
    return {
      status,
      name: `${subject} ${behaviour}${round > 0 ? ` (case ${round + 1})` : ""}`,
      classname: `${suite.name}.${slug}`,
      file: `${suite.folder}/${slug}.spec.ts`,
      execution_time:
        status === "skipped"
          ? 0
          : Math.round(suite.seconds * weight * 1000) / 1000,
    };
  });
}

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
  merge = false,
  hoursAgo = (index + 1) * 5
) {
  const sha = `${project.id}${branch.length}${index}`.padEnd(8, "f").repeat(5);
  const when = iso(hoursAgo * HOUR);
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

const PORTAL = SIM_GITLAB_PROJECTS.find((project) => project.id === 102)!;

const projectRef = (id: number) => {
  const project = SIM_GITLAB_PROJECTS.find((p) => p.id === id)!;
  return { id, path_with_namespace: project.path_with_namespace };
};

const mrUrl = (projectId: number, iid: number) =>
  `https://gitlab.example.invalid/${projectRef(projectId).path_with_namespace}/-/merge_requests/${iid}`;

export type SimDiscussion = {
  id: string;
  individual_note: boolean;
  notes: Array<{
    id: number;
    type: "DiscussionNote" | "DiffNote" | null;
    body: string;
    author: ReturnType<typeof gitlabRef>;
    created_at: string;
    updated_at: string;
    system: boolean;
    resolvable: boolean;
    resolved?: boolean;
    position?: {
      old_path: string;
      new_path: string;
      old_line: number | null;
      new_line: number | null;
      position_type: "text";
    };
  }>;
};

type Said = [who: ReturnType<typeof gitlabRef>, agoMs: number, body: string];
let nextNoteId = 60_000;

/**
 * A thread: the first comment and its replies. `at` puts it on a line of the
 * changes; `resolved` makes it something to resolve, as a review comment is.
 */
function thread(
  said: Said[],
  options: { at?: [path: string, line: number]; resolved?: boolean } = {}
): SimDiscussion {
  const resolvable = options.at !== undefined || options.resolved !== undefined;
  const notes = said.map(([author, agoMs, body]) => ({
    id: nextNoteId++,
    type: options.at ? ("DiffNote" as const) : ("DiscussionNote" as const),
    body,
    author,
    created_at: iso(agoMs),
    updated_at: iso(agoMs),
    system: false,
    resolvable,
    ...(resolvable ? { resolved: options.resolved ?? false } : {}),
    ...(options.at
      ? {
          position: {
            old_path: options.at[0],
            new_path: options.at[0],
            old_line: null,
            new_line: options.at[1],
            position_type: "text" as const,
          },
        }
      : {}),
  }));
  return {
    id: `sim${notes[0]!.id}`.padEnd(40, "0"),
    individual_note: false,
    notes,
  };
}

/** A comment on its own, or with `system` something GitLab noted itself. */
export function simNote(
  author: ReturnType<typeof gitlabRef>,
  agoMs: number,
  body: string,
  system = false
): SimDiscussion {
  const id = nextNoteId++;
  return {
    id: `sim${id}`.padEnd(40, "0"),
    individual_note: true,
    notes: [
      {
        id,
        type: null,
        body,
        author,
        created_at: iso(agoMs),
        updated_at: iso(agoMs),
        system,
        resolvable: false,
      },
    ],
  };
}

/** What was said on each Merge Request, by its id. Unlisted: nothing. */
const SIM_DISCUSSIONS: Record<number, SimDiscussion[]> = {
  7001: [
    simNote(NORA_GITLAB, 2 * DAY, "requested review from @lead.sim", true),
    thread(
      [
        [
          OMAR_GITLAB,
          30 * HOUR,
          "Does `AE` need a check digit like `SA` does, or is 15 digits enough?",
        ],
        [
          NORA_GITLAB,
          28 * HOUR,
          "15 digits is all the tax authority publishes. I added a test for it.",
        ],
      ],
      { at: ["src/invoices/vat.ts", 15], resolved: false }
    ),
    simNote(NORA_GITLAB, 6 * HOUR, "added 1 commit", true),
    simNote(
      NORA_GITLAB,
      5 * HOUR,
      "@lead.sim this is ready for another look when you have a minute."
    ),
  ],
  7002: [
    thread(
      [
        [
          NORA_GITLAB,
          20 * HOUR,
          "Resend stays enabled while the first request is still in flight, so a double click sends two emails.",
        ],
        [
          OMAR_GITLAB,
          18 * HOUR,
          "Good catch. The button is disabled until the request settles now.",
        ],
      ],
      { at: ["src/onboarding/invite-step.tsx", 48], resolved: true }
    ),
    thread(
      [
        [
          LINA_GITLAB,
          6 * HOUR,
          "What happens to an invite once it expires? QA found two edge cases, the notes are on ATLAS-143.",
        ],
        [
          OMAR_GITLAB,
          3 * HOUR,
          "An expired invite shows a resend link now. The second case needs a backend change, so I'd rather do it in a follow-up.",
        ],
      ],
      { resolved: false }
    ),
    simNote(
      OMAR_GITLAB,
      2 * HOUR,
      "Screenshots of the empty and filled states are in the description."
    ),
  ],
  7009: [
    thread(
      [
        [
          NORA_GITLAB,
          40 * HOUR,
          "The yearly discount is hard-coded to 20%. Billing already exposes it as `plan.yearlyDiscount`.",
        ],
        [OMAR_GITLAB, 30 * HOUR, "Switched to the value from billing."],
        [NORA_GITLAB, 26 * HOUR, "Thanks, that reads right now."],
      ],
      { at: ["src/onboarding/plans-step.tsx", 31], resolved: true }
    ),
    thread(
      [
        [
          LINA_GITLAB,
          5 * HOUR,
          "On a narrow screen the three plans overflow sideways instead of stacking.",
        ],
        [
          OMAR_GITLAB,
          2 * HOUR,
          "I can reproduce it at 360px. Fixing it today.",
        ],
      ],
      { at: ["src/onboarding/plans-step.tsx", 77], resolved: false }
    ),
    thread(
      [
        [
          LINA_GITLAB,
          4 * HOUR,
          "Should the current plan be selected already for someone who comes back to this step?",
        ],
        [OMAR_GITLAB, 90 * 60_000, "Yes, the design shows it that way. Added."],
      ],
      { resolved: true }
    ),
    simNote(NORA_GITLAB, 25 * HOUR, "approved this merge request", true),
    simNote(
      NORA_GITLAB,
      40 * 60_000,
      "Approved from my side once the pipeline passes."
    ),
  ],
  7010: [
    thread(
      [
        [
          NORA_GITLAB,
          20 * HOUR,
          "Can this share `roundHalfUp` with invoices instead of keeping a second copy?",
        ],
        [
          OMAR_GITLAB,
          4 * HOUR,
          "Done, both call the helper in `money.ts` now.",
        ],
      ],
      { at: ["src/invoices/credit-note.ts", 22], resolved: true }
    ),
  ],
  7011: [
    simNote(
      OMAR_GITLAB,
      7 * HOUR,
      "The `audit-log.spec.ts` suite fails on the pipeline: the migration for the new table is missing from the test database setup."
    ),
  ],
};

/** A commit id that stays the same for one Merge Request between restarts. */
const headSha = (id: number) => `${id}a1`.padEnd(8, "c").repeat(5);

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
  sha: string;
  /** The one commit a squashed merge put on the target. */
  squash_commit_sha: string | null;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  web_url: string;
  /** Usernames that approved it. */
  approvedBy: string[];
  /** How many approvals its rules ask for. */
  approvalsRequired: number;
  pipelineStatus: string;
};

/**
 * A change too large for a small model to read at once: a dozen source
 * files of several hunks each, and a lockfile longer than any of them.
 */
function simLargeChange() {
  const hunk = (file: number, at: number) =>
    [
      `@@ -${at * 40 + 1},6 +${at * 40 + 1},24 @@ export function step${file}Part${at}(input: CompanyDetails) {`,
      ...Array.from(
        { length: 18 },
        (_, line) =>
          `+  const field${line} = normalise(input.field${line}, { step: ${file}, part: ${at} });`
      ),
      "   return input;",
      " }",
      "",
    ].join("\n");
  const source = Array.from({ length: 12 }, (_, file) => ({
    path: `src/onboarding/company-details/step-${file + 1}.ts`,
    diff: Array.from({ length: 6 }, (_, at) => hunk(file + 1, at)).join(""),
  }));
  const lock = {
    path: "pnpm-lock.yaml",
    diff: `@@ -1,4 +1,900 @@\n${Array.from(
      { length: 900 },
      (_, line) =>
        `+  /package-${line}@1.${line}.0: resolution {integrity: sha512-${"0".repeat(24)}}`
    ).join("\n")}\n`,
  };
  return [lock, ...source];
}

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
    approvedBy?: Array<ReturnType<typeof gitlabRef>>;
    approvalsRequired?: number;
    /** What its latest pipeline said. Failed with conflicts, else passed. */
    pipeline?: string;
    /**
     * Merged with "squash commits": where the source stood, and the one
     * commit the target got.
     */
    squashed?: { head: string; commit: string };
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
    user_notes_count: (SIM_DISCUSSIONS[id] ?? [])
      .flatMap((discussion) => discussion.notes)
      .filter((note) => !note.system).length,
    labels: [],
    sha: options.squashed?.head ?? headSha(id),
    squash_commit_sha: options.squashed?.commit ?? null,
    created_at: iso(options.created),
    updated_at: iso(options.updated),
    merged_at: options.merged === undefined ? null : iso(options.merged),
    web_url: mrUrl(projectId, iid),
    approvedBy: (options.approvedBy ?? []).map((user) => user.username),
    approvalsRequired: options.approvalsRequired ?? 1,
    pipelineStatus:
      options.pipeline ?? (options.conflicts ? "failed" : "success"),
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
    mr(7005, 309, 101, "Deploy test to stage", {
      source: "test",
      target: "stage",
      author: ME_GITLAB,
      reviewers: [],
      created: 4 * DAY,
      updated: 3 * DAY,
      merged: 3 * DAY,
    }),
    mr(7006, 203, 102, "Deploy develop to test", {
      source: "develop",
      target: "test",
      author: OMAR_GITLAB,
      reviewers: [],
      created: 30 * HOUR,
      updated: 1 * DAY,
      merged: 1 * DAY,
    }),
    mr(7007, 301, 101, "Deploy stage to master", {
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
    mr(7009, 206, 102, "ATLAS-155 Choose a plan step", {
      source: "feature/ATLAS-155-choose-plan",
      target: "develop",
      author: OMAR_GITLAB,
      reviewers: [NORA_GITLAB, LINA_GITLAB],
      approvedBy: [NORA_GITLAB],
      approvalsRequired: 2,
      pipeline: "running",
      created: 2 * DAY,
      updated: 40 * 60_000,
      description:
        "Fourth step of the onboarding wizard: the plans side by side, with the yearly discount.",
    }),
    mr(7010, 320, 101, "ATLAS-160 Round VAT on credit notes half-up", {
      source: "bugfix/ATLAS-160-credit-note-rounding",
      target: "develop",
      author: OMAR_GITLAB,
      reviewers: [NORA_GITLAB],
      approvedBy: [NORA_GITLAB],
      created: 30 * HOUR,
      updated: 3 * HOUR,
      description: "Credit notes rounded VAT down; invoices round half-up.",
    }),
    mr(7011, 321, 101, "ATLAS-156 Audit log for role changes", {
      source: "feature/ATLAS-156-role-audit-log",
      target: "develop",
      author: LINA_GITLAB,
      reviewers: [OMAR_GITLAB],
      pipeline: "failed",
      created: 2 * DAY,
      updated: 7 * HOUR,
      description: "Writes an audit entry whenever a role is granted or taken.",
    }),
    mr(7012, 322, 101, "Deploy develop to test", {
      source: "develop",
      target: "test",
      author: OMAR_GITLAB,
      reviewers: [],
      created: 4 * HOUR,
      updated: 4 * HOUR,
    }),
    // Against the flow: what was fixed on test, brought back to develop.
    mr(7013, 314, 101, "Merge test down to develop", {
      source: "test",
      target: "develop",
      author: ME_GITLAB,
      reviewers: [],
      created: 50 * HOUR,
      updated: 2 * DAY,
      merged: 2 * DAY,
    }),
    // Squashed: see the portal's `branchOnly`. test has moved on since.
    mr(7014, 205, 102, "Deploy test to poc", {
      source: "test",
      target: "poc",
      author: ME_GITLAB,
      reviewers: [],
      created: 22 * HOUR,
      updated: 20 * HOUR,
      merged: 20 * HOUR,
      squashed: {
        head: simCommit(PORTAL, 29).id,
        commit: simBranchOnlyCommit(PORTAL, "poc", 0, "Deploy test to poc").id,
      },
    }),
  ] as SimMergeRequest[],

  discussions: SIM_DISCUSSIONS,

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
    7003: simLargeChange(),
    // In files the cloned history has too, so a review counts toward Knowledge.
    7008: [
      {
        path: "src/uploads/upload-session.ts",
        diff: "@@ -40,3 +40,9 @@\n+const KEEP_ALIVE_MS = 4 * 60_000;\n+\n+export function keepAlive(session: UploadSession) {\n+  session.touchedAt = Date.now();\n+}\n",
      },
    ],
    7010: [
      {
        path: "src/billing/credit-note.ts",
        diff: "@@ -88,2 +88,2 @@\n-  return Math.floor(vat * 100) / 100;\n+  return Math.round(vat * 100) / 100;\n",
      },
    ],
    7011: [
      {
        path: "src/auth/session.guard.ts",
        diff: "@@ -20,2 +20,6 @@\n+  if (changesRole(request)) {\n+    audit.record(request.user, request.body.role);\n+  }\n",
      },
      {
        path: "src/auth/audit-log.ts",
        diff: '@@ -0,0 +1,6 @@\n+export const audit = {\n+  record(user: User, role: string) {\n+    log.info({ user: user.id, role }, "role changed");\n+  },\n+};\n',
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
      target_title: "Deploy test to stage",
      created_at: iso(3 * DAY),
      project_id: 101,
    },
  ],
};

// ── LLM gateway ─────────────────────────────────────────────────────────────

/**
 * The first states its context window, as some gateways do; the second
 * leaves teamwise to find out from a refusal, as others do. The third thinks
 * before it answers, inside the room it was given for the answer.
 */
export const SIM_LLM_MODELS: Array<Record<string, unknown> & { id: string }> = [
  {
    id: "glm-5.3",
    object: "model",
    owned_by: "simulated",
    context_length: 128_000,
  },
  { id: "glm-5.3-mini", object: "model", owned_by: "simulated" },
  {
    id: "glm-5.3-thinking",
    object: "model",
    owned_by: "simulated",
    context_length: 128_000,
  },
];

/**
 * How many tokens of an answer's room a simulated model spends thinking
 * before it writes. Given less, it stops with nothing written.
 */
export const SIM_LLM_THINKING: Record<string, number> = {
  "glm-5.3-thinking": 3_000,
};

/** Simulated models whose gateway route refuses a streamed request. */
export const SIM_LLM_UNSTREAMED: ReadonlySet<string> = new Set([
  "glm-5.3-mini",
]);

/** How many tokens each simulated model reads before it refuses. */
export const SIM_LLM_WINDOWS: Record<string, number> = {
  "glm-5.3": 128_000,
  "glm-5.3-mini": 16_000,
  "glm-5.3-thinking": 128_000,
};
