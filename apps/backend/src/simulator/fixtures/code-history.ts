// The git history of each simulated Repository, written as a stream for
// `git fast-import`. The simulator's API answers (world.ts) describe the
// same Repositories with made-up commit IDs; this is real history with real
// ones, so what is read from a clone and what the API lists do not share IDs.

const DAY = 86_400;

type SimAuthor = { name: string; email: string };

/**
 * The cases a real history has: Members whose e-mail matches their GitLab
 * username, the lead, someone who wrote much of one Area and then left, a
 * person who commits under two addresses, and a bot.
 */
export const SIM_AUTHORS = {
  nora: { name: "Nora Haddad", email: "nora.dev@example.invalid" },
  omar: { name: "Omar Rahman", email: "omar.dev@example.invalid" },
  omarHome: { name: "Omar R", email: "omar.rahman@personal.invalid" },
  lina: { name: "Lina Park", email: "lina.qa@example.invalid" },
  lead: { name: "Sam Lead (simulated)", email: "lead.sim@example.invalid" },
  tariq: { name: "Tariq Aziz", email: "tariq.aziz@example.invalid" },
  bot: { name: "atlas-ci-bot", email: "ci-bot@example.invalid" },
} as const satisfies Record<string, SimAuthor>;

type AuthorKey = keyof typeof SIM_AUTHORS;

type SimFile = {
  path: string;
  /** Lines the file starts with. */
  lines: number;
  /** How often it is picked for a change, against the others. */
  weight: number;
  /** TODO and FIXME notes left in it. */
  markers?: number;
  /** Bugs whose Fix touched this file, each fixed once or more. */
  fixes?: string[];
  /** Only this person ever changes it. */
  only?: AuthorKey;
};

type SimCodebase = {
  /**
   * Who first wrote the files below each path, the closest path winning.
   * Anything under none of them was Tariq's.
   */
  founders: Record<string, AuthorKey>;
  /** Issue keys ordinary work is done under. */
  stories: string[];
  files: SimFile[];
  commits: number;
  /** How many commits each long-lived branch is behind develop. */
  behind: Record<string, number>;
};

const BACKEND: SimCodebase = {
  founders: {
    "src/payments": "omar",
    "src/auth": "omar",
    "src/onboarding": "nora",
    "src/uploads": "nora",
    test: "nora",
  },
  stories: ["ATLAS-142", "ATLAS-143", "ATLAS-131", "ATLAS-155", "ATLAS-161"],
  commits: 190,
  behind: { develop: 0, test: 5, poc: 7, stage: 9, master: 12, preprod: 12 },
  files: [
    {
      path: "src/billing/invoice.service.ts",
      lines: 640,
      weight: 30,
      markers: 7,
      fixes: ["ATLAS-147", "ATLAS-160", "ATLAS-160", "ATLAS-147"],
    },
    {
      path: "src/billing/vat.ts",
      lines: 210,
      weight: 12,
      markers: 2,
      fixes: ["ATLAS-160", "ATLAS-147"],
    },
    {
      path: "src/billing/credit-note.ts",
      lines: 180,
      weight: 6,
      only: "tariq",
    },
    {
      path: "src/billing/ledger.ts",
      lines: 420,
      weight: 5,
      markers: 3,
      only: "tariq",
    },
    { path: "src/billing/billing.module.ts", lines: 40, weight: 2 },
    {
      path: "src/payments/retry-scheduler.ts",
      lines: 380,
      weight: 18,
      markers: 6,
      fixes: ["ATLAS-165"],
    },
    { path: "src/payments/gateway.client.ts", lines: 260, weight: 8 },
    { path: "src/payments/payments.controller.ts", lines: 150, weight: 6 },
    { path: "src/onboarding/company-details.ts", lines: 190, weight: 10 },
    { path: "src/onboarding/invite.service.ts", lines: 140, weight: 7 },
    {
      path: "src/uploads/upload-session.ts",
      lines: 230,
      weight: 9,
      markers: 1,
      fixes: ["ATLAS-152", "ATLAS-152"],
    },
    { path: "src/uploads/storage.ts", lines: 120, weight: 3 },
    { path: "src/auth/session.guard.ts", lines: 90, weight: 3 },
    { path: "src/auth/token.service.ts", lines: 160, weight: 2, only: "omar" },
    { path: "src/main.ts", lines: 45, weight: 1 },
    { path: "test/integration/invoice.spec.ts", lines: 300, weight: 6 },
    { path: "test/integration/upload.spec.ts", lines: 180, weight: 3 },
    { path: "docs/billing.md", lines: 80, weight: 1 },
    { path: "package.json", lines: 60, weight: 0 },
    { path: "pnpm-lock.yaml", lines: 900, weight: 0 },
  ],
};

const WEB_PORTAL: SimCodebase = {
  founders: {
    "src/pages/onboarding": "nora",
    "src/pages/invoices": "omar",
    "src/components": "nora",
  },
  stories: ["ATLAS-142", "ATLAS-143", "ATLAS-162", "ATLAS-164"],
  commits: 140,
  behind: { develop: 0, test: 0, poc: 5, stage: 9, master: 9, preprod: 9 },
  files: [
    {
      path: "src/pages/checkout/checkout-form.tsx",
      lines: 520,
      weight: 24,
      markers: 5,
      fixes: ["ATLAS-165", "ATLAS-147"],
    },
    { path: "src/pages/checkout/summary.tsx", lines: 160, weight: 8 },
    { path: "src/pages/onboarding/company-step.tsx", lines: 240, weight: 14 },
    { path: "src/pages/onboarding/invite-step.tsx", lines: 180, weight: 9 },
    {
      path: "src/pages/invoices/invoice-list.tsx",
      lines: 310,
      weight: 7,
      fixes: ["ATLAS-147"],
    },
    {
      path: "src/components/data-table.tsx",
      lines: 450,
      weight: 11,
      markers: 4,
    },
    { path: "src/components/upload-box.tsx", lines: 200, weight: 5 },
    { path: "src/lib/api-client.ts", lines: 130, weight: 4 },
    { path: "src/lib/legacy-forms.ts", lines: 700, weight: 2, only: "tariq" },
    { path: "package.json", lines: 70, weight: 0 },
    { path: "package-lock.json", lines: 1200, weight: 0 },
  ],
};

const WEB_ADMIN: SimCodebase = {
  founders: { "src/users": "lina", "src/reports": "omar" },
  stories: ["ATLAS-151", "ATLAS-156"],
  commits: 45,
  behind: { develop: 0, test: 0, poc: 0, stage: 1, master: 1, preprod: 1 },
  files: [
    { path: "src/users/user-table.tsx", lines: 220, weight: 8 },
    { path: "src/users/role-editor.tsx", lines: 140, weight: 5, markers: 2 },
    { path: "src/reports/usage-report.tsx", lines: 260, weight: 6 },
    { path: "src/app.tsx", lines: 60, weight: 2 },
    { path: "package.json", lines: 50, weight: 0 },
  ],
};

const MOBILE_API: SimCodebase = {
  founders: { "app/orders": "omar", "app/auth": "omar", tests: "nora" },
  stories: ["NOVA-58"],
  commits: 70,
  behind: { develop: 0, master: 3 },
  files: [
    {
      path: "app/notifications/push.py",
      lines: 280,
      weight: 14,
      markers: 3,
      fixes: ["NOVA-61", "NOVA-61"],
    },
    { path: "app/orders/offline_cache.py", lines: 340, weight: 12 },
    { path: "app/orders/routes.py", lines: 190, weight: 6 },
    { path: "app/auth/tokens.py", lines: 110, weight: 2, only: "omar" },
    { path: "tests/test_push.py", lines: 150, weight: 4 },
    { path: "requirements.txt", lines: 30, weight: 0 },
  ],
};

export const SIM_CODEBASES: Record<string, SimCodebase> = {
  "atlas/backend": BACKEND,
  "atlas/web-portal": WEB_PORTAL,
  "atlas/web-admin": WEB_ADMIN,
  "nova/mobile-api": MOBILE_API,
};

/** The same sequence on every run, so the history does not change by itself. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const WORK = [
  "Extend",
  "Rework",
  "Tidy",
  "Cover edge cases in",
  "Speed up",
  "Split up",
];

const seedOf = (text: string) =>
  [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);

const baseName = (path: string) =>
  path
    .split("/")
    .at(-1)!
    .replace(/\.[a-z]+$/, "");

/**
 * The whole history of one simulated Repository as a fast-import stream,
 * ending today. Null: the simulator has no such Repository.
 */
export function simHistoryStream(
  gitlabPath: string,
  now = new Date()
): string | null {
  const codebase = SIM_CODEBASES[gitlabPath];
  if (!codebase) return null;
  const next = random(seedOf(gitlabPath));
  // Anchored to the start of the day, so two builds on one day are the
  // same history, commit for commit.
  const today = Math.floor(now.getTime() / 1000 / DAY) * DAY;
  const span = 420 * DAY;

  const content = new Map<string, string[]>();
  const comment = (path: string) =>
    /\.(py|txt|ya?ml)$/.test(path) ? "#" : "//";
  for (const file of codebase.files) {
    const mark = comment(file.path);
    const lines = Array.from(
      { length: file.lines },
      (_, index) => `${mark} ${baseName(file.path)} line ${index + 1}`
    );
    for (let index = 0; index < (file.markers ?? 0); index++) {
      const at = Math.floor(
        ((index + 1) * file.lines) / ((file.markers ?? 0) + 1)
      );
      lines[at] =
        `${mark} ${index % 3 === 2 ? "FIXME" : "TODO"}: ${index % 3 === 2 ? "breaks when the list is empty" : "move this out of the request path"}`;
    }
    content.set(file.path, lines);
  }

  const out: string[] = [];
  let mark = 0;
  const marks: number[] = [];
  const commit = (
    author: SimAuthor,
    at: number,
    message: string,
    paths: string[]
  ) => {
    mark += 1;
    const who = `${author.name} <${author.email}> ${at} +0300`;
    out.push(
      "commit refs/heads/develop",
      `mark :${mark}`,
      `author ${who}`,
      `committer ${who}`,
      `data ${Buffer.byteLength(message)}`,
      message
    );
    if (mark > 1) out.push(`from :${mark - 1}`);
    for (const path of paths) {
      const body = `${content.get(path)!.join("\n")}\n`;
      out.push(
        `M 100644 inline ${path}`,
        `data ${Buffer.byteLength(body)}`,
        body
      );
    }
    marks.push(mark);
  };

  // The beginning: each part of the code brought in by whoever wrote it.
  const founderOf = (file: SimFile): AuthorKey =>
    file.only ??
    Object.entries(codebase.founders)
      .filter(([prefix]) => file.path.startsWith(`${prefix}/`))
      .sort((a, b) => b[0].length - a[0].length)[0]?.[1] ??
    "tariq";
  const founders = [...new Set(codebase.files.map(founderOf))];
  founders.forEach((founder, index) => {
    commit(
      SIM_AUTHORS[founder],
      today - span + index * 3600,
      index === 0 ? "Initial import" : "Bring in the rest of the first version",
      codebase.files
        .filter((file) => founderOf(file) === founder)
        .map((file) => file.path)
    );
  });

  const changeable = codebase.files.filter((file) => file.weight > 0);
  const totalWeight = changeable.reduce((sum, file) => sum + file.weight, 0);
  const pick = () => {
    let left = next() * totalWeight;
    for (const file of changeable) {
      left -= file.weight;
      if (left <= 0) return file;
    }
    return changeable.at(-1)!;
  };
  // Each Fix is placed somewhere in the last eight months.
  const taken = new Set<number>();
  const fixes = changeable.flatMap((file) =>
    (file.fixes ?? []).map((key) => {
      let at = Math.floor(codebase.commits * (0.45 + next() * 0.5));
      while (taken.has(at)) at -= 1;
      taken.add(at);
      return { file, key, at };
    })
  );
  const manifest = codebase.files.find((file) => file.weight === 0);

  for (let index = 1; index <= codebase.commits; index++) {
    // Evenly spread, each at some hour of its day. The last is this morning.
    const day = Math.floor((span / DAY) * (1 - index / codebase.commits));
    const late = next() < 0.08;
    const at =
      today -
      day * DAY +
      (late ? 20 : 6) * 3600 +
      Math.floor(next() * 3 * 3600);
    const daysAgo = day;

    const fix = fixes.find((entry) => entry.at === index);
    if (!fix && manifest && index % 23 === 0) {
      content
        .get(manifest.path)!
        .push(`${comment(manifest.path)} bump ${index}`);
      commit(SIM_AUTHORS.bot, at, "Bump dependencies", [manifest.path]);
      continue;
    }

    const file = fix?.file ?? pick();
    // Tariq wrote most of what there was until he left, eight months ago.
    const people: AuthorKey[] =
      daysAgo > 240
        ? ["tariq", "tariq", "tariq", "nora", "omar"]
        : ["nora", "nora", "omar", "omar", "omarHome", "lead", "lina"];
    const author =
      file.only && (file.only !== "tariq" || daysAgo > 240)
        ? file.only
        : people[Math.floor(next() * people.length)]!;
    if (file.only === "tariq" && daysAgo <= 240) continue;

    const lines = content.get(file.path)!;
    const start = Math.floor(next() * lines.length);
    const prefix = comment(file.path);
    const added = 2 + Math.floor(next() * 12);
    lines.splice(
      start,
      Math.floor(next() * 4),
      ...Array.from(
        { length: added },
        (_, line) => `${prefix} ${baseName(file.path)} change ${index}.${line}`
      )
    );
    const touched = [file.path];
    // Now and then a change comes with its test.
    const test = changeable.find(
      (other) => /spec|test/.test(other.path) && next() < 0.15
    );
    if (test && test !== file) {
      content.get(test.path)!.push(`${comment(test.path)} case ${index}`);
      touched.push(test.path);
    }
    const story =
      codebase.stories[Math.floor(next() * codebase.stories.length)]!;
    const message = fix
      ? `Fix ${baseName(file.path)}: wrong result in an edge case (${fix.key})`
      : `${WORK[Math.floor(next() * WORK.length)]} ${baseName(file.path)}${next() < 0.75 ? ` (${story})` : ""}`;
    commit(SIM_AUTHORS[author], at, message, touched);
  }

  for (const [branch, behind] of Object.entries(codebase.behind)) {
    if (branch === "develop") continue;
    const at = marks[Math.max(0, marks.length - 1 - behind)]!;
    out.push(`reset refs/heads/${branch}`, `from :${at}`, "");
  }
  return `${out.join("\n")}\n`;
}
