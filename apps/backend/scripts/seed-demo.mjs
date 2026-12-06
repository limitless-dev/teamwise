// Fills a simulated-mode teamwise with Projects that match the built-in
// simulator, so every screen has something to show on first run:
//
//   pnpm dev          (in one terminal)
//   pnpm demo:seed    (in another)
//
// It talks to the running API, refuses to run in live mode, and adds nothing
// that already exists, so running it twice is harmless.

const port = process.env.APP_PORT || "4100";
const base = `http://127.0.0.1:${port}/api/v1`;

async function call(method, path, body) {
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    console.error(
      `The teamwise backend is not answering on port ${port}. Start it with "pnpm dev" first.`
    );
    process.exit(1);
  }
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const ok = (result, what) => {
  if (result.status >= 400) {
    console.error(
      `${what} failed (${result.status}): ${result.body?.message ?? ""}`
    );
    process.exit(1);
  }
  return result.body;
};

const FULL_FLOW = {
  environments: ["develop", "test", "poc", "stage", "master", "preprod"].map(
    (name) => ({ name, branch: name, isProduction: name === "master" })
  ),
  deploymentPaths: [
    { source: "develop", target: "test" },
    { source: "test", target: "poc" },
    { source: "test", target: "stage" },
    { source: "stage", target: "master" },
    { source: "master", target: "preprod" },
  ],
};
const SHORT_FLOW = {
  environments: [
    { name: "develop", branch: "develop", isProduction: false },
    { name: "master", branch: "master", isProduction: true },
  ],
  deploymentPaths: [{ source: "develop", target: "master" }],
};

const DEMO = {
  members: [
    {
      displayName: "Nora Haddad",
      jiraUsername: "nora.dev",
      gitlabUsername: "nora.dev",
      disciplines: ["backend"],
    },
    {
      displayName: "Omar Rahman",
      jiraUsername: "omar.dev",
      gitlabUsername: "omar.dev",
      disciplines: ["frontend", "backend"],
    },
    {
      displayName: "Lina Park",
      jiraUsername: "lina.qa",
      gitlabUsername: "lina.qa",
    },
  ],
  projects: [
    {
      name: "Atlas",
      description: "The Atlas platform: one backend and two web apps.",
      jiraSources: [{ kind: "PROJECT", externalId: "ATLAS" }],
      repositories: [
        {
          gitlabPath: "atlas/backend",
          flow: FULL_FLOW,
          title: "Atlas API",
          categories: ["Backend"],
        },
        {
          gitlabPath: "atlas/web-portal",
          flow: FULL_FLOW,
          title: "Customer portal",
          categories: ["Frontend"],
        },
        // Left with GitLab's own name, as a Repository nobody titled reads.
        {
          gitlabPath: "atlas/web-admin",
          flow: FULL_FLOW,
          categories: ["Frontend"],
        },
      ],
      teams: [
        { name: "Backend", members: ["Nora Haddad", "Omar Rahman"] },
        { name: "QA", members: ["Lina Park"] },
      ],
    },
    {
      name: "Nova",
      description: "The Nova mobile app's API.",
      jiraSources: [{ kind: "BOARD", externalId: "15" }],
      repositories: [
        {
          gitlabPath: "nova/mobile-api",
          flow: SHORT_FLOW,
          title: "Nova API",
          categories: ["Backend", "Mobile"],
        },
      ],
      teams: [{ name: "Mobile", members: ["Omar Rahman"] }],
    },
  ],
};

const info = ok(await call("GET", "/app-info"), "Reading the mode");
if (info.mode !== "simulated") {
  console.error(
    "This only runs in simulated mode: the demo data names things that exist in the simulator, not in your Jira and GitLab."
  );
  process.exit(1);
}

const memberIds = new Map();
const existingMembers = ok(await call("GET", "/members"), "Listing Members");
for (const member of DEMO.members) {
  const found = existingMembers.find(
    (m) => m.displayName === member.displayName
  );
  const row =
    found ??
    ok(await call("POST", "/members", member), `Adding ${member.displayName}`);
  memberIds.set(member.displayName, row.id);
  // A demo Member from before teamwise asked what each one works on.
  if (found && found.disciplines.length === 0 && member.disciplines) {
    ok(
      await call("PATCH", `/members/${found.id}`, {
        displayName: found.displayName,
        jiraUsername: found.jiraUsername ?? "",
        gitlabUsername: found.gitlabUsername ?? "",
        disciplines: member.disciplines,
      }),
      `Saying what ${member.displayName} works on`
    );
  }
}

const categoryIds = new Map(
  ok(await call("GET", "/categories"), "Listing Categories").map((category) => [
    category.name,
    category.id,
  ])
);

const existingProjects = ok(await call("GET", "/projects"), "Listing Projects");
for (const project of DEMO.projects) {
  if (existingProjects.some((p) => p.name === project.name)) {
    console.log(`Project "${project.name}" already exists; left as it is.`);
    continue;
  }
  const created = ok(
    await call("POST", "/projects", {
      name: project.name,
      description: project.description,
    }),
    `Adding Project ${project.name}`
  );
  for (const source of project.jiraSources) {
    ok(
      await call("POST", `/projects/${created.id}/jira-sources`, source),
      `Adding Jira Source ${source.externalId}`
    );
  }
  for (const repository of project.repositories) {
    const added = ok(
      await call("POST", `/projects/${created.id}/repositories`, {
        gitlabPath: repository.gitlabPath,
      }),
      `Adding ${repository.gitlabPath}`
    );
    ok(
      await call("PUT", `/repositories/${added.id}/flow`, repository.flow),
      `Setting up ${repository.gitlabPath}`
    );
    ok(
      await call("PATCH", `/repositories/${added.id}`, {
        title: repository.title ?? "",
        // A Category the lead removed since is simply not put on.
        categoryIds: (repository.categories ?? []).flatMap(
          (name) => categoryIds.get(name) ?? []
        ),
        coverageBranch: added.coverageBranch,
        excluded: [],
      }),
      `Naming ${repository.gitlabPath}`
    );
  }
  for (const team of project.teams) {
    ok(
      await call("POST", `/projects/${created.id}/teams`, {
        name: team.name,
        memberIds: team.members.map((name) => memberIds.get(name)),
      }),
      `Adding Team ${team.name}`
    );
  }
  console.log(`Added Project "${project.name}".`);
}

ok(await call("POST", "/refresh", {}), "Collecting data");

// The Insights count people from the Authors in the cloned history. Sort
// the ones nobody has: teamwise's own suggestions for Members and bots, and
// the one person in the simulated history who has left.
const { authors } = ok(
  await call("GET", "/insights/authors"),
  "Listing Authors"
);
const sortings = authors
  .filter((author) => author.standing === "unsorted")
  .flatMap((author) =>
    author.email === "tariq.aziz@example.invalid"
      ? [{ email: author.email, standing: "left" }]
      : author.suggestion
        ? [
            {
              email: author.email,
              standing: author.suggestion.standing,
              memberId: author.suggestion.memberId,
            },
          ]
        : []
  );
if (sortings.length > 0) {
  ok(
    await call("PUT", "/insights/authors", { authors: sortings }),
    "Sorting Authors"
  );
  console.log(`Sorted ${sortings.length} Authors.`);
}
console.log(`Done. Open http://localhost:${process.env.VITE_PORT || "5180"}`);
