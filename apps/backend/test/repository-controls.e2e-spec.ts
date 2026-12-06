import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type {
  AttentionView,
  Category,
  CategoryApplied,
  DebtView,
  EnvironmentsView,
  MergeRequestsView,
  ProjectDetail,
  RefreshStatus,
  Repository,
  RepositoryDirectory,
  RepositoryUpdateInput,
  TestsView,
  TimelineView,
  VulnerabilitiesView,
} from "@teamwise/contracts";
import { STANDARD_FLOW } from "@teamwise/contracts";

import { AppModule } from "../src/app.module";
import { testsSnapshotSchema } from "../src/collect/snapshots";
import { ApiExceptionFilter } from "../src/common/api-exception.filter";
import { loadConfig } from "../src/config/config";
import { PrismaService } from "../src/shared/prisma/prisma.service";
import { TEST_DATABASE_URL, TEST_PORT } from "./test-env";

/**
 * What the lead says of a Repository beyond where it is: its Title, its
 * Categories, what it is Excluded from and where it stands in its Project.
 * Set through the API, collected from the simulator, read back as the
 * screens read it.
 */
describe("Titles, Categories and exclusions of a Repository", () => {
  let app: NestFastifyApplication;
  const base = `http://127.0.0.1:${TEST_PORT}/api/v1`;

  async function call<T>(method: string, path: string, body?: unknown) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: (text ? JSON.parse(text) : null) as T,
    };
  }
  const get = async <T>(path: string) => (await call<T>("GET", path)).body;
  const refresh = async () =>
    (await call<RefreshStatus>("POST", "/refresh", {})).body;

  let project: ProjectDetail;
  let backend: Repository;
  let portal: Repository;

  /** Saves the Edit form of a Repository with some of its fields changed. */
  const edit = async (
    repository: Repository,
    change: Partial<RepositoryUpdateInput>
  ) =>
    call<Repository & { code?: string; issues?: Array<{ path: string }> }>(
      "PATCH",
      `/repositories/${repository.id}`,
      {
        title: repository.title,
        categoryIds: repository.categoryIds,
        coverageBranch: repository.coverageBranch,
        excluded: repository.excluded,
        ...change,
      } satisfies RepositoryUpdateInput
    );

  beforeAll(async () => {
    const config = loadConfig({
      ...process.env,
      NODE_ENV: "test",
      APP_PORT: String(TEST_PORT),
      DATABASE_URL: TEST_DATABASE_URL,
      INTEGRATION_MODE: "simulated",
      POLLING_ENABLED: "false",
    });
    app = await NestFactory.create<NestFastifyApplication>(
      AppModule.register(config),
      new FastifyAdapter(),
      { logger: false }
    );
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.listen(TEST_PORT, "127.0.0.1");

    project = (
      await call<ProjectDetail>("POST", "/projects", { name: "Atlas" })
    ).body;
    await call("POST", `/projects/${project.id}/jira-sources`, {
      kind: "PROJECT",
      externalId: "ATLAS",
    });
    for (const path of ["atlas/backend", "atlas/web-portal"]) {
      const created = await call<Repository>(
        "POST",
        `/projects/${project.id}/repositories`,
        { gitlabPath: path }
      );
      const withFlow = await call<Repository>(
        "PUT",
        `/repositories/${created.body.id}/flow`,
        STANDARD_FLOW
      );
      if (path === "atlas/backend") backend = withFlow.body;
      else portal = withFlow.body;
    }
    await refresh();
  });

  afterAll(async () => {
    // Leave the database as the other API tests expect to find it.
    if (project) await call("DELETE", `/projects/${project.id}`);
    const categories = await get<Category[]>("/categories");
    for (const category of categories ?? []) {
      if (category.name === "Tooling") {
        await call("DELETE", `/categories/${category.id}`);
      }
    }
    await app?.close();
  });

  it("starts a Repository with GitLab's name, no Category and nothing Excluded", async () => {
    expect(backend).toMatchObject({
      name: "backend",
      title: null,
      categoryIds: [],
      excluded: [],
    });

    const tests = await get<TestsView>("/tests");
    expect(
      tests.projects[0]!.repositories.map(({ name, titled }) => [name, titled])
    ).toEqual([
      ["backend", false],
      ["web-portal", false],
    ]);
    expect(tests.excluded).toEqual([]);
  });

  it("calls a Repository by its Title on every screen, without waiting for a refresh", async () => {
    const saved = await edit(backend, { title: "  Atlas API " });
    expect(saved.status).toBe(200);
    expect(saved.body.title).toBe("Atlas API");
    // GitLab's own name is kept beside it.
    expect(saved.body.name).toBe("backend");
    backend = saved.body;

    const [tests, environments, mergeRequests, timeline, attention] =
      await Promise.all([
        get<TestsView>("/tests"),
        get<EnvironmentsView>("/environments"),
        get<MergeRequestsView>("/merge-requests"),
        get<TimelineView>("/timeline"),
        get<AttentionView>("/attention"),
      ]);

    const named = tests.projects[0]!.repositories.find(
      (repository) => repository.repositoryId === backend.id
    )!;
    expect(named).toMatchObject({
      name: "Atlas API",
      titled: true,
      gitlabPath: "atlas/backend",
    });
    expect(environments.projects[0]!.repositories[0]!.name).toBe("Atlas API");

    const ofBackend = [...mergeRequests.open, ...mergeRequests.merged].filter(
      (mr) => mr.repositoryId === backend.id
    );
    expect(ofBackend.length).toBeGreaterThan(0);
    for (const mr of ofBackend) {
      expect(mr.repositoryName).toBe("Atlas API");
      // What GitLab calls it is what a comment or a model has to say.
      expect(mr.reference).toMatch(/^atlas\/backend!\d+$/);
    }

    const events = timeline.events.filter(
      (event) => event.repositoryId === backend.id
    );
    expect(events.length).toBeGreaterThan(0);
    expect(
      events.every(
        (event) =>
          event.title.includes("Atlas API") && !event.title.includes("backend")
      )
    ).toBe(true);

    const failed = attention.items.find(
      (item) =>
        item.kind === "pipeline_failed" && item.repositoryId === backend.id
    );
    if (failed) expect(failed.title).toContain("Atlas API");
  });

  it("refuses a Title that is already what another Repository is called", async () => {
    const sameTitle = await edit(portal, { title: "atlas api" });
    expect(sameTitle.status).toBe(409);
    expect(sameTitle.body.code).toBe("title_taken");
    expect(sameTitle.body.issues).toEqual([
      expect.objectContaining({ path: "title" }),
    ]);

    // GitLab's name of an untitled Repository is taken too.
    const gitlabName = await edit(backend, { title: "web-portal" });
    expect(gitlabName.status).toBe(409);

    // Saving a Repository's own Title again is no clash.
    expect((await edit(backend, {})).status).toBe(200);
  });

  it("goes back to GitLab's name when the Title is cleared", async () => {
    const titled = await edit(portal, { title: "Portal" });
    expect(titled.body.title).toBe("Portal");

    const cleared = await edit(titled.body, { title: "" });
    expect(cleared.body.title).toBeNull();
    portal = cleared.body;

    const directory = await get<RepositoryDirectory>("/repository-directory");
    expect(
      directory.repositories.find((r) => r.repositoryId === portal.id)
    ).toMatchObject({ name: "web-portal", titled: false });
  });

  it("starts the lead's list of Categories with five, none of which excludes anything", async () => {
    const categories = await get<Category[]>("/categories");

    expect(categories.map((category) => category.name)).toEqual([
      "Frontend",
      "Backend",
      "Mobile",
      "Infrastructure",
      "Library",
    ]);
    expect(categories.every((c) => c.startsWithout.length === 0)).toBe(true);
  });

  it("keeps a Repository's Categories in the order of the lead's list", async () => {
    const categories = await get<Category[]>("/categories");
    const id = (name: string) => categories.find((c) => c.name === name)!.id;

    const saved = await edit(backend, {
      categoryIds: [id("Library"), id("Backend")],
    });
    expect(saved.body.categoryIds).toEqual([id("Backend"), id("Library")]);
    backend = saved.body;

    // Library moved to the top of the list: it now comes first everywhere.
    const reordered = await call<Category[]>("PUT", "/category-order", {
      categoryIds: [
        id("Library"),
        ...categories.filter((c) => c.name !== "Library").map((c) => c.id),
      ],
    });
    expect(reordered.body[0]!.name).toBe("Library");
    const directory = await get<RepositoryDirectory>("/repository-directory");
    expect(
      directory.repositories.find((r) => r.repositoryId === backend.id)!
        .categoryIds
    ).toEqual([id("Library"), id("Backend")]);

    await call("PUT", "/category-order", {
      categoryIds: categories.map((c) => c.id),
    });
  });

  it("refuses a second Category of the same name, whatever its capitals", async () => {
    const again = await call<{ code: string }>("POST", "/categories", {
      name: "frontend",
    });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("category_exists");
  });

  it("stops listing and stops reading a Repository Excluded from unit tests", async () => {
    const before = await get<TestsView>("/tests");
    expect(before.projects[0]!.repositories).toHaveLength(2);

    const saved = await edit(portal, { excluded: ["tests"] });
    expect(saved.body.excluded).toEqual(["tests"]);
    portal = saved.body;

    // Gone from the screen at once, and the screen says so.
    const after = await get<TestsView>("/tests");
    expect(after.projects[0]!.repositories.map((r) => r.repositoryId)).toEqual([
      backend.id,
    ]);
    expect(after.excluded).toEqual([
      { repositoryId: portal.id, projectId: project.id, name: "web-portal" },
    ]);
    // Only unit tests: every other screen still lists it.
    const vulnerabilities = await get<VulnerabilitiesView>("/vulnerabilities");
    expect(vulnerabilities.projects[0]!.repositories).toHaveLength(2);
    expect(vulnerabilities.excluded).toEqual([]);

    // The next collection reads nothing of it.
    await refresh();
    const stored = await app
      .get(PrismaService)
      .snapshot.findUnique({ where: { kind: "coverage" } });
    const collected = testsSnapshotSchema.parse(stored!.data);
    expect(Object.keys(collected.repositories)).toEqual([backend.id]);
  });

  it("shows a Repository again, with fresh data, when it is switched back in", async () => {
    const saved = await edit(portal, { excluded: [] });
    portal = saved.body;
    await refresh();

    const tests = await get<TestsView>("/tests");
    const back = tests.projects[0]!.repositories.find(
      (repository) => repository.repositoryId === portal.id
    )!;
    expect(back.tests).not.toBeNull();
    expect(tests.excluded).toEqual([]);
  });

  it("takes a Repository's Deployments off the timeline with its Merge Requests", async () => {
    const withBackend = await get<TimelineView>("/timeline");
    const kinds = (view: TimelineView) =>
      view.events
        .filter((event) => event.repositoryId === backend.id)
        .map((event) => event.kind);
    expect(kinds(withBackend)).toEqual(
      expect.arrayContaining(["deployment", "release"])
    );

    backend = (await edit(backend, { excluded: ["mergeRequests"] })).body;

    const mergeRequests = await get<MergeRequestsView>("/merge-requests");
    expect(
      [...mergeRequests.open, ...mergeRequests.merged].some(
        (mr) => mr.repositoryId === backend.id
      )
    ).toBe(false);
    expect(mergeRequests.excluded.map((r) => r.name)).toEqual(["Atlas API"]);

    // Its Releases are another reading and stay.
    const without = kinds(await get<TimelineView>("/timeline"));
    expect(without).toContain("release");
    expect(without).not.toContain("deployment");
    expect(without).not.toContain("merged");

    const attention = await get<AttentionView>("/attention");
    expect(
      attention.items.some(
        (item) =>
          item.kind === "stale_merge_request" &&
          item.repositoryId === backend.id
      )
    ).toBe(false);

    backend = (await edit(backend, { excluded: [] })).body;
  });

  it("keeps the lead's Areas and drops the Findings of a Repository Excluded from Insights", async () => {
    await call("PUT", `/insights/areas/${backend.id}`, {
      areas: [{ name: "Everything", paths: ["src"] }],
    });
    const before = await get<DebtView>("/insights/debt");
    expect(before.projects[0]!.repositories).toHaveLength(2);

    backend = (await edit(backend, { excluded: ["insights"] })).body;

    const after = await get<DebtView>("/insights/debt");
    expect(after.projects[0]!.repositories.map((r) => r.repositoryId)).toEqual([
      portal.id,
    ]);
    expect(after.excluded.map((r) => r.name)).toEqual(["Atlas API"]);
    expect(
      await app.get(PrismaService).area.count({
        where: { repositoryId: backend.id },
      })
    ).toBe(1);

    backend = (await edit(backend, { excluded: [] })).body;
  });

  it("gives a Category's starting exclusions to its Repositories only when asked to", async () => {
    const created = await call<Category>("POST", "/categories", {
      name: "Tooling",
      startsWithout: ["vulnerabilities", "tests"],
    });
    expect(created.status).toBe(201);
    // Kept in the order teamwise lists them, not the order they were sent.
    expect(created.body.startsWithout).toEqual(["tests", "vulnerabilities"]);

    // Carrying the Category changes nothing by itself: the form laid the
    // exclusions over the switches, and here the lead switched them back.
    portal = (await edit(portal, { categoryIds: [created.body.id] })).body;
    expect(portal.excluded).toEqual([]);

    const applied = await call<CategoryApplied>(
      "POST",
      `/categories/${created.body.id}/apply`
    );
    expect(applied.body).toEqual({ changed: 1 });
    const directory = await get<RepositoryDirectory>("/repository-directory");
    expect(
      directory.repositories.find((r) => r.repositoryId === portal.id)!.excluded
    ).toEqual(["tests", "vulnerabilities"]);
    // The Repository that does not carry it is left alone.
    expect(
      directory.repositories.find((r) => r.repositoryId === backend.id)!
        .excluded
    ).toEqual([]);

    const again = await call<CategoryApplied>(
      "POST",
      `/categories/${created.body.id}/apply`
    );
    expect(again.body).toEqual({ changed: 0 });
  });

  it("leaves a Repository's exclusions as they were when its Category is removed", async () => {
    const categories = await get<Category[]>("/categories");
    const tooling = categories.find((c) => c.name === "Tooling")!;

    expect((await call("DELETE", `/categories/${tooling.id}`)).status).toBe(
      204
    );

    const detail = await get<ProjectDetail>(`/projects/${project.id}`);
    portal = detail.repositories.find((r) => r.id === portal.id)!;
    expect(portal.categoryIds).toEqual([]);
    expect(portal.excluded).toEqual(["tests", "vulnerabilities"]);
  });

  it("lists a Project's Repositories in the order the lead put them in", async () => {
    const reordered = await call<ProjectDetail>(
      "PUT",
      `/repository-order/${project.id}`,
      { repositoryIds: [portal.id, backend.id] }
    );
    expect(reordered.status).toBe(200);
    expect(reordered.body.repositories.map((r) => r.id)).toEqual([
      portal.id,
      backend.id,
    ]);

    const environments = await get<EnvironmentsView>("/environments");
    expect(
      environments.projects[0]!.repositories.map((r) => r.repositoryId)
    ).toEqual([portal.id, backend.id]);

    const partial = await call("PUT", `/repository-order/${project.id}`, {
      repositoryIds: [backend.id],
    });
    expect(partial.status).toBe(400);
  });
});
