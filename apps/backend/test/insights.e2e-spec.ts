import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type {
  ActionLogEntry,
  AiNote,
  AttentionView,
  AuthorsView,
  DebtView,
  FindingIssueOptions,
  FindingIssueResult,
  KnowledgeView,
  Member,
  ProjectDetail,
  RefreshStatus,
  Repository,
  RepositoryAreas,
  Settings,
  Writing,
  WritingResponse,
} from "@teamwise/contracts";
import { DEFAULT_SETTINGS } from "@teamwise/contracts";

import { AppModule } from "../src/app.module";
import { ApiExceptionFilter } from "../src/common/api-exception.filter";
import { loadConfig } from "../src/config/config";
import { TEST_DATABASE_URL, TEST_PORT } from "./test-env";

/**
 * The Insights end to end: each Repository cloned by git from the simulator
 * over HTTP, its history read from the clone, and the Findings read back
 * through the endpoints the web app uses.
 */
describe("Insights", () => {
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
  /** Asks for a text and waits, as a screen would, until it is written. */
  async function written(path: string, body?: unknown): Promise<Writing> {
    const asked = await call<WritingResponse>("POST", path, body);
    expect(asked.status).toBe(202);
    return (await get<WritingResponse>(`/ai/writings/${asked.body.writing.id}`))
      .writing;
  }
  const debtOf = async (repositoryId: string) =>
    (await get<DebtView>("/insights/debt")).projects
      .flatMap((project) => project.repositories)
      .find((repository) => repository.repositoryId === repositoryId)!;

  let project: ProjectDetail;
  let backend: Repository;
  let nora: Member;
  let omar: Member;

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
      await call<ProjectDetail>("POST", "/projects", { name: "Atlas code" })
    ).body;
    await call("POST", `/projects/${project.id}/jira-sources`, {
      kind: "PROJECT",
      externalId: "ATLAS",
    });
    backend = (
      await call<Repository>("POST", `/projects/${project.id}/repositories`, {
        gitlabPath: "atlas/backend",
      })
    ).body;
    const member = async (displayName: string, username: string) =>
      (
        await call<Member>("POST", "/members", {
          displayName,
          jiraUsername: username,
          gitlabUsername: username,
        })
      ).body;
    nora = await member("Nora Haddad", "nora.dev");
    omar = await member("Omar Rahman", "omar.dev");

    const status = (
      await call<RefreshStatus>("POST", "/refresh", {
        kinds: ["sprints", "code"],
      })
    ).body;
    const code = status.kinds.find((kind) => kind.kind === "code")!;
    expect(code.lastError).toBeNull();
    expect(code.problems).toEqual([]);
  });

  afterAll(async () => {
    if (project) await call("DELETE", `/projects/${project.id}`);
    for (const member of [nora, omar]) {
      if (member) await call("DELETE", `/members/${member.id}`);
    }
    await call("DELETE", "/settings");
    await app?.close();
  });

  it("reads the history of a Repository from its clone", async () => {
    const view = await get<DebtView>("/insights/debt");
    const repository = await debtOf(backend.id);

    expect(view.windowDays).toBe(DEFAULT_SETTINGS.thresholds.codeWindowDays);
    expect(repository.problem).toBeNull();
    expect(repository.code).toMatchObject({ branch: "develop" });
    expect(repository.code!.commits).toBeGreaterThan(100);
    // Lockfiles are not source: 20 files in the fixture, one of them a lock.
    expect(repository.code!.files).toBe(19);
  });

  it("ranks the file that changes most and needed most Fixes first", async () => {
    const repository = await debtOf(backend.id);
    const [first] = repository.findings;

    expect(first).toMatchObject({
      kind: "hotspot",
      path: "src/billing/invoice.service.ts",
      area: "billing",
      state: "open",
      markers: 7,
    });
    // Its Fixes are the changes that name a Jira issue of type Bug.
    expect(first!.fixes).toBe(4);
    expect([...first!.fixKeys].sort()).toEqual(["ATLAS-147", "ATLAS-160"]);
    expect(first!.url).toContain("/-/blob/develop/src/billing/");
    expect(
      (await get<DebtView>("/insights/debt")).issues["ATLAS-147"]
    ).toMatchObject({ type: "Bug" });
    // A story named in a change is not a Fix.
    expect(first!.fixKeys).not.toContain("ATLAS-142");
    const heats = repository.findings.map((finding) => finding.heat);
    expect(heats).toEqual([...heats].sort((a, b) => b - a));
  });

  it("proposes Areas from the folders and totals each one", async () => {
    const repository = await debtOf(backend.id);

    expect(repository.areasProposed).toBe(true);
    expect(repository.areas.map((area) => area.name).sort()).toEqual([
      "Everything else",
      "auth",
      "billing",
      "docs",
      "onboarding",
      "payments",
      "test",
      "uploads",
    ]);
    const billing = repository.areas.find((area) => area.name === "billing")!;
    expect(billing.files).toBe(5);
    expect(billing.fixes).toBe(6);
    expect(billing.open).toBeGreaterThan(0);
  });

  it("uses the lead's own Areas once there are some", async () => {
    const saved = await call<RepositoryAreas>(
      "PUT",
      `/insights/areas/${backend.id}`,
      {
        areas: [
          { name: "Money", paths: ["src/billing/", "/src/payments"] },
          { name: "Invoices", paths: ["src/billing/invoice.service.ts"] },
        ],
      }
    );
    expect(saved.status).toBe(200);
    expect(saved.body.proposed).toBe(false);
    expect(saved.body.areas[0]!.paths).toEqual(["src/billing", "src/payments"]);
    expect(saved.body.folders).toContain("src/billing");

    const repository = await debtOf(backend.id);
    expect(repository.areasProposed).toBe(false);
    // The closest path wins: the file has an Area of its own.
    expect(repository.findings[0]!.area).toBe("Invoices");
    expect(
      repository.findings.find(
        (finding) => finding.path === "src/payments/retry-scheduler.ts"
      )!.area
    ).toBe("Money");

    const twice = await call("PUT", `/insights/areas/${backend.id}`, {
      areas: [
        { name: "Money", paths: ["src/billing"] },
        { name: "money", paths: ["src/payments"] },
      ],
    });
    expect(twice.status).toBe(422);

    // None of the lead's own: back to the proposal.
    const cleared = await call<RepositoryAreas>(
      "PUT",
      `/insights/areas/${backend.id}`,
      { areas: [] }
    );
    expect(cleared.body.proposed).toBe(true);
  });

  it("lists Authors unsorted first, suggesting Members and bots", async () => {
    const { authors } = await get<AuthorsView>("/insights/authors");
    const byEmail = new Map(authors.map((author) => [author.email, author]));

    expect(authors.every((author) => author.standing === "unsorted")).toBe(
      true
    );
    expect(byEmail.get("nora.dev@example.invalid")!.suggestion).toMatchObject({
      standing: "member",
      memberId: nora.id,
    });
    expect(byEmail.get("ci-bot@example.invalid")!.suggestion).toMatchObject({
      standing: "ignored",
    });
    // Nobody teamwise knows: the lead has to say.
    expect(byEmail.get("tariq.aziz@example.invalid")!.suggestion).toBeNull();
    expect(byEmail.get("omar.rahman@personal.invalid")!.suggestion).toBeNull();
    expect((await get<DebtView>("/insights/debt")).unsortedAuthors).toBe(
      authors.length
    );
  });

  it("counts people, not addresses, once the Authors are sorted", async () => {
    const before = (await debtOf(backend.id)).findings[0]!;
    expect(before.people.unsorted).toBe(before.people.total);

    const sorted = await call<AuthorsView>("PUT", "/insights/authors", {
      authors: [
        {
          email: "nora.dev@example.invalid",
          standing: "member",
          memberId: nora.id,
        },
        {
          email: "omar.dev@example.invalid",
          standing: "member",
          memberId: omar.id,
        },
        // The same person under a second address.
        {
          email: "Omar.Rahman@personal.invalid",
          standing: "member",
          memberId: omar.id,
        },
        { email: "tariq.aziz@example.invalid", standing: "left" },
        { email: "ci-bot@example.invalid", standing: "ignored" },
      ],
    });
    expect(sorted.status).toBe(200);
    expect(
      sorted.body.authors.find(
        (author) => author.email === "omar.rahman@personal.invalid"
      )
    ).toMatchObject({ standing: "member", memberId: omar.id });

    const after = (await debtOf(backend.id)).findings[0]!;
    expect(after.people.total).toBe(before.people.total - 1);
    expect(after.people.left).toBe(1);

    const noMember = await call("PUT", "/insights/authors", {
      authors: [{ email: "lina.qa@example.invalid", standing: "member" }],
    });
    expect(noMember.status).toBe(422);

    const back = await call<AuthorsView>("PUT", "/insights/authors", {
      authors: [{ email: "ci-bot@example.invalid", standing: "unsorted" }],
    });
    expect(
      back.body.authors.find(
        (author) => author.email === "ci-bot@example.invalid"
      )!.standing
    ).toBe("unsorted");
  });

  it("remembers a Finding the lead accepted, until it is reopened", async () => {
    const finding = (await debtOf(backend.id)).findings.find(
      (candidate) => candidate.path === "src/payments/retry-scheduler.ts"
    )!;

    const noReason = await call("POST", "/insights/findings/accept", {
      key: finding.key,
      reason: " ",
    });
    expect(noReason.status).toBe(422);
    const accepted = await call("POST", "/insights/findings/accept", {
      key: finding.key,
      reason: "Rewritten next quarter with the new gateway.",
    });
    expect(accepted.status).toBe(204);

    const repository = await debtOf(backend.id);
    expect(
      repository.findings.find((candidate) => candidate.key === finding.key)
    ).toMatchObject({
      state: "accepted",
      reason: "Rewritten next quarter with the new gateway.",
      worsened: false,
    });

    await call("POST", "/insights/findings/reopen", { key: finding.key });
    expect(
      (await debtOf(backend.id)).findings.find(
        (candidate) => candidate.key === finding.key
      )!.state
    ).toBe("open");

    const gone = await call("POST", "/insights/findings/accept", {
      key: "file:none:nothing.ts",
      reason: "No such thing",
    });
    expect(gone.status).toBe(404);
  });

  it("turns a Finding into a Jira issue on request, records the write and tracks it", async () => {
    const finding = (await debtOf(backend.id)).findings.find(
      (candidate) => candidate.path === "src/billing/vat.ts"
    )!;
    const options = await get<FindingIssueOptions>(
      `/insights/findings/issue?key=${encodeURIComponent(finding.key)}`
    );
    expect(options.projects).toEqual([
      {
        key: "ATLAS",
        name: "Atlas Platform",
        // A Sub-task needs a parent, so it is not offered.
        issueTypes: ["Story", "Task", "Bug"],
        mayCreate: true,
      },
    ]);
    expect(options.draft.summary).toBe(
      "Pay down the debt in src/billing/vat.ts"
    );
    expect(options.draft.description).toContain("in the last 365 days");
    expect(options.draft.description).toContain("ATLAS-160");

    const drafted = await written("/ai/draft-finding-issue", {
      key: finding.key,
    });
    expect(drafted).toMatchObject({ status: "done", subject: finding.key });
    expect(drafted.issue!.summary).toContain("src/billing/vat.ts");
    expect(drafted.issue!.description).toContain("changed");

    const refused = await call("POST", "/insights/findings/issue", {
      key: finding.key,
      projectKey: "ATLAS",
      issueType: "Epic of some kind",
      summary: "Pay down vat.ts",
      description: "",
    });
    expect(refused.status).toBeGreaterThanOrEqual(400);

    const created = await call<FindingIssueResult>(
      "POST",
      "/insights/findings/issue",
      {
        key: finding.key,
        projectKey: "ATLAS",
        issueType: "Task",
        summary: "Pay down vat.ts",
        description: options.draft.description,
      }
    );
    expect(created.status).toBe(200);
    expect(created.body.issueKey).toMatch(/^ATLAS-\d+$/);
    expect(created.body.entry).toMatchObject({
      system: "jira",
      action: "create",
      target: created.body.issueKey,
      succeeded: true,
    });

    // Both the refusal and the create are in the record.
    const log = await get<ActionLogEntry[]>("/actions/log");
    expect(log.filter((entry) => entry.action === "create")).toMatchObject([
      { succeeded: true, target: created.body.issueKey },
      { succeeded: false, target: "ATLAS" },
    ]);

    expect(
      (await debtOf(backend.id)).findings.find(
        (candidate) => candidate.key === finding.key
      )
    ).toMatchObject({
      state: "tracked",
      issueKey: created.body.issueKey,
      issueUrl: created.body.issueUrl,
    });

    const again = await call("POST", "/insights/findings/issue", {
      key: finding.key,
      projectKey: "ATLAS",
      issueType: "Task",
      summary: "Once more",
      description: "",
    });
    expect(again.status).toBe(400);

    await call("POST", "/insights/findings/reopen", { key: finding.key });
  });

  it("has a model order the open Findings on request, beside teamwise's own order", async () => {
    const none = await get<{ note: AiNote | null }>(
      `/ai/debt-order/${backend.id}`
    );
    expect(none.note).toBeNull();

    const ordered = await written("/ai/debt-order", {
      repositoryId: backend.id,
    });
    expect(ordered).toMatchObject({ status: "done", subject: backend.id });
    const note = ordered.note!;
    expect(note.kind).toBe("debt_order");
    // One bullet a file, its path in bold, a next step under each.
    const named = [...note.content.matchAll(/^- \*\*(.+?):\*\*/gm)].map(
      (match) => match[1]
    );
    const open = (await debtOf(backend.id)).findings
      .filter((finding) => finding.state === "open")
      .map((finding) => finding.path);
    expect([...named].sort()).toEqual([...open].slice(0, 12).sort());
    // The simulated model's order is not teamwise's.
    expect(named).not.toEqual(open.slice(0, 12));
    expect(note.content).toContain("Next step:");
    // A bug it names is one teamwise can link to.
    expect(note.references.map((reference) => reference.text)).toContain(
      "ATLAS-147"
    );

    const kept = await get<{ note: AiNote | null }>(
      `/ai/debt-order/${backend.id}`
    );
    expect(kept.note).toMatchObject({ id: note.id, outdated: false });

    // Once the list it ordered changes, the note says so.
    const first = (await debtOf(backend.id)).findings.find(
      (finding) => finding.state === "open"
    )!;
    await call("POST", "/insights/findings/accept", {
      key: first.key,
      reason: "Being rewritten.",
    });
    expect(
      (await get<{ note: AiNote | null }>(`/ai/debt-order/${backend.id}`)).note!
        .outdated
    ).toBe(true);
    await call("POST", "/insights/findings/reopen", { key: first.key });
  });

  it("works out who knows each Area from the lines that still stand", async () => {
    // By now Nora and Omar are Members, Tariq has left and the bot is unsorted.
    const view = await get<KnowledgeView>("/insights/knowledge");
    const repository = view.projects
      .flatMap((project) => project.repositories)
      .find((candidate) => candidate.repositoryId === backend.id)!;
    const area = (name: string) =>
      repository.areas.find((candidate) => candidate.name === name)!;

    expect(view).toMatchObject({
      ownerSharePercent: 70,
      secondSharePercent: 15,
    });
    expect(repository.read).toEqual({ files: 19, of: 19 });
    // Omar wrote the auth code and almost nobody else has touched it.
    expect(area("auth")).toMatchObject({
      standing: "single_owner",
      owner: { id: omar.id, name: "Omar Rahman" },
    });
    // His two addresses are one person.
    expect(
      area("payments").holders.filter((holder) => holder.memberId === omar.id)
    ).toHaveLength(1);
    // Most of billing was written by someone who has left.
    const billing = area("billing");
    expect(billing.holders[0]).toMatchObject({
      name: "Tariq Aziz",
      standing: "left",
    });
    expect(billing.gone).toBeGreaterThan(0.5);
    expect(billing.standing).not.toBe("unknown");
    expect(view.members.map((member) => member.name).sort()).toEqual([
      "Nora Haddad",
      "Omar Rahman",
    ]);
  });

  it("answers what if a Member left, without keeping anything", async () => {
    const view = await get<KnowledgeView>(
      `/insights/knowledge?without=${omar.id}`
    );
    const auth = view.projects
      .flatMap((project) => project.repositories)
      .find((candidate) => candidate.repositoryId === backend.id)!
      .areas.find((area) => area.name === "auth")!;

    expect(view.without).toEqual({ memberId: omar.id, name: "Omar Rahman" });
    expect(auth).toMatchObject({
      standing: "orphaned",
      before: "single_owner",
      owner: null,
    });
    // Asking changed nothing.
    const after = await get<KnowledgeView>("/insights/knowledge");
    expect(after.without).toBeNull();
    expect(
      (
        await call(
          "GET",
          "/insights/knowledge?without=00000000-0000-4000-8000-000000000000"
        )
      ).status
    ).toBe(404);
  });

  it("puts an Area nobody still here knows among what needs the lead, as do next", async () => {
    const { items } = await get<AttentionView>("/attention");
    const orphaned = items.filter((item) => item.kind === "orphaned_area");

    // Only Tariq, who has left, ever wrote the documentation.
    expect(orphaned).toMatchObject([
      {
        key: `orphaned-area:${backend.id}:docs`,
        scope: "team",
        priority: "next",
        title: "Nobody still here knows docs in backend",
        detail: "100% of what was known of it was held by people who have left",
        projectName: "Atlas code",
      },
    ]);
  });

  it("has a model write a handover plan for a Member and a guide to an Area, kept until asked again", async () => {
    expect(
      (await get<{ note: AiNote | null }>(`/ai/handover/${omar.id}`)).note
    ).toBeNull();
    const handover = (await written("/ai/handover", { memberId: omar.id }))
      .note!;
    expect(handover.kind).toBe("handover");
    // The simulated model echoes the start of what it was given: the Areas
    // that lean on him, and what would become of each.
    expect(handover.content).toMatch(
      /AREA \w+ in backend: Omar Rahman holds \d+% of what is known of it; without them/
    );
    expect(
      (await get<{ note: AiNote | null }>(`/ai/handover/${omar.id}`)).note
    ).toMatchObject({ id: handover.id, outdated: false });

    const guide = (
      await written("/ai/onboarding", {
        repositoryId: backend.id,
        area: "billing",
      })
    ).note!;
    expect(guide.content).toContain("ASK ");
    expect(
      (
        await get<{ note: AiNote | null }>(
          `/ai/onboarding/${backend.id}?area=billing`
        )
      ).note
    ).toMatchObject({ id: guide.id });

    // What cannot be written is said by the Writing, not by the request.
    const noArea = await written("/ai/onboarding", {
      repositoryId: backend.id,
      area: "no such area",
    });
    expect(noArea).toMatchObject({ status: "failed", note: null });
    expect(noArea.error).toMatch(/Area/);
  });

  it("suggests a second reviewer for a change to a single-owner Area", async () => {
    // Lina's open Merge Request changes auth, and only Omar, who owns it, reviews.
    const { suggestions } = await get<KnowledgeView>("/insights/knowledge");

    expect(suggestions).toMatchObject([
      {
        repositoryId: backend.id,
        reference: "atlas/backend!321",
        area: "auth",
        owner: "Omar Rahman",
        suggested: { memberId: nora.id, name: "Nora Haddad" },
      },
    ]);
    expect(suggestions[0]!.reason).toContain("second person to know auth");
  });

  it("applies a changed threshold at once, without reading the code again", async () => {
    const before = (await debtOf(backend.id)).findings.length;
    await call<Settings>("PUT", "/settings", {
      ...DEFAULT_SETTINGS,
      thresholds: {
        ...DEFAULT_SETTINGS.thresholds,
        hotspotChanges: 500,
      },
    });

    const findings = (await debtOf(backend.id)).findings;
    expect(findings.length).toBeLessThan(before);
    // Nothing changes 500 times; what is left is listed for its notes.
    expect(findings.map((finding) => [finding.kind, finding.path])).toEqual([
      ["markers", "src/billing/invoice.service.ts"],
      ["markers", "src/payments/retry-scheduler.ts"],
    ]);
    await call("DELETE", "/settings");
  });

  it("clones a Repository added later at the next refresh", async () => {
    const added = (
      await call<Repository>("POST", `/projects/${project.id}/repositories`, {
        gitlabPath: "atlas/web-admin",
      })
    ).body;
    expect((await debtOf(added.id)).code).toBeNull();

    await call<RefreshStatus>("POST", "/refresh", { kinds: ["code"] });

    expect((await debtOf(added.id)).code).toMatchObject({ branch: "develop" });
    expect((await debtOf(backend.id)).findings.length).toBeGreaterThan(0);
  });
});
