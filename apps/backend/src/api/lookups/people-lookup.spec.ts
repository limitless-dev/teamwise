import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SIMULATOR_TOKENS, simulatorBaseUrls } from "../../config/config";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { IntegrationError } from "../../integrations/http/integration-error";
import { JiraClient } from "../../integrations/jira/jira.client";
import { SimulatorModule } from "../../simulator/simulator.module";
import { AvatarService } from "../avatars/avatar.service";
import { PeopleLookupService } from "./people-lookup.service";

/**
 * The people search and the avatars behind it, over real HTTP against the
 * built-in simulator, so the clients' requests and parsing are part of it.
 */
describe("People search and avatars against the simulator", () => {
  let app: NestFastifyApplication;
  let urls: ReturnType<typeof simulatorBaseUrls>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SimulatorModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter()
    );
    await app.listen(0, "127.0.0.1");
    urls = simulatorBaseUrls(
      (await app.getUrl()).replace("[::1]", "127.0.0.1")
    );
  });

  afterAll(async () => {
    await app.close();
  });

  const timeoutMs = 5000;

  /** Clients that count what they send, so caching can be seen. */
  function setup(overrides: { jiraToken?: string } = {}) {
    const requests: string[] = [];
    const counting: typeof fetch = (input, init) => {
      requests.push(new URL(String(input)).pathname);
      return fetch(input, init);
    };
    const jira = new JiraClient({
      baseUrl: urls.jira,
      token: overrides.jiraToken ?? SIMULATOR_TOKENS.jira,
      timeoutMs,
      fetch: counting,
    });
    const gitlab = new GitlabClient({
      baseUrl: urls.gitlab,
      token: SIMULATOR_TOKENS.gitlab,
      timeoutMs,
      fetch: counting,
    });
    const avatars = new AvatarService(jira, gitlab);
    return {
      avatars,
      people: new PeopleLookupService(jira, gitlab, avatars),
      requests,
    };
  }

  const named = (
    found: Awaited<ReturnType<PeopleLookupService["search"]>>,
    name: string
  ) => found.people.find((person) => person.displayName === name);

  it("finds a person in both systems as one person, with both usernames", async () => {
    const found = await setup().people.search("nora");

    expect(found.problems).toEqual([]);
    expect(found.people).toEqual([
      {
        displayName: "Nora Haddad",
        jira: {
          username: "nora.dev",
          displayName: "Nora Haddad",
          hasAvatar: true,
        },
        gitlab: {
          username: "nora.dev",
          displayName: "Nora Haddad",
          hasAvatar: true,
        },
      },
    ]);
  });

  it("puts together accounts whose usernames differ, by name or by e-mail address", async () => {
    const { people } = setup();

    expect(named(await people.search("yusuf"), "Yusuf Kaya")).toMatchObject({
      jira: { username: "yusuf.kaya" },
      gitlab: { username: "ykaya" },
    });
    expect(named(await people.search("hana"), "Hana Suzuki")).toMatchObject({
      jira: { username: "hsuzuki" },
      gitlab: { username: "hana.suzuki", displayName: "Hana S." },
    });
  });

  it("looks again in the other system for someone only one of them found", async () => {
    const { people } = setup();

    // Only GitLab knows the username "ykaya"; Jira then finds him by name.
    expect((await people.search("ykaya")).people).toMatchObject([
      {
        displayName: "Yusuf Kaya",
        jira: { username: "yusuf.kaya" },
        gitlab: { username: "ykaya" },
      },
    ]);
    // Only Jira knows "hsuzuki", and GitLab calls her "Hana S.": her Jira
    // e-mail address is what finds her GitLab account.
    expect((await people.search("hsuz")).people).toMatchObject([
      {
        displayName: "Hana Suzuki",
        jira: { username: "hsuzuki" },
        gitlab: { username: "hana.suzuki" },
      },
    ]);
    // GitLab finds "an" inside names, Jira only at the start of one: both
    // people still come back with both accounts, and nobody else is added.
    expect(
      (await people.search("an")).people.map(
        (person) =>
          `${person.jira?.username ?? "-"} / ${person.gitlab?.username ?? "-"}`
      )
    ).toEqual(["hsuzuki / hana.suzuki", "omar.dev / omar.dev"]);
  });

  it("offers someone who has an account in one system only", async () => {
    const { people } = setup();

    expect(named(await people.search("priya"), "Priya Nair")).toMatchObject({
      jira: { username: "priya.po" },
      gitlab: null,
    });
    // Her avatar is on Gravatar, which teamwise does not read.
    expect(named(await people.search("noor"), "Noor Aziz")).toEqual({
      displayName: "Noor Aziz",
      jira: null,
      gitlab: {
        username: "noor.ext",
        displayName: "Noor Aziz",
        hasAvatar: false,
      },
    });
  });

  it("lists everyone a search matches, and leaves out bots and people who left", async () => {
    const { people } = setup();

    expect(
      (await people.search("omar")).people.map((person) => person.displayName)
    ).toEqual(["Omar Rahman", "Omar Said"]);
    expect((await people.search("tariq")).people).toEqual([]);
    expect((await people.search("bot")).people).toEqual([]);
  });

  it("does not search for less than two characters", async () => {
    const { people, requests } = setup();

    expect(await people.search(" n ")).toEqual({ people: [], problems: [] });
    expect(requests).toEqual([]);
  });

  it("still answers from GitLab when Jira refuses, and says what Jira said", async () => {
    const found = await setup({ jiraToken: "wrong" }).people.search("nora");

    expect(found.problems).toEqual([
      { system: "jira", message: "Jira rejected the token." },
    ]);
    expect(found.people).toMatchObject([
      { displayName: "Nora Haddad", jira: null, gitlab: {} },
    ]);
  });

  it("reads an avatar from each system by username", async () => {
    const { avatars } = setup();

    const fromGitlab = await avatars.get("gitlab", "nora.dev");
    expect(fromGitlab!.contentType).toBe("image/png");
    // Every PNG starts with these four bytes.
    expect([...fromGitlab!.bytes.slice(0, 4)]).toEqual([
      0x89, 0x50, 0x4e, 0x47,
    ]);

    const fromJira = await avatars.get("jira", "lina.qa");
    expect(fromJira!.contentType).toBe("image/svg+xml");
    expect(Buffer.from(fromJira!.bytes).toString()).toContain("<svg");
  });

  it("answers null for no avatar, an avatar kept elsewhere, and nobody at all", async () => {
    const { avatars } = setup();

    expect(await avatars.get("gitlab", "lina.qa")).toBeNull();
    // Omar never chose an avatar in Jira: its grey built-in one is not his.
    expect(await avatars.get("jira", "omar.dev")).toBeNull();
    expect(await avatars.get("gitlab", "noor.ext")).toBeNull();
    expect(await avatars.get("gitlab", "nobody")).toBeNull();
    expect(await avatars.get("jira", "nobody")).toBeNull();
  });

  it("asks once for an avatar it already has, and skips the lookup after a search", async () => {
    const { avatars, people, requests } = setup();

    await avatars.get("gitlab", "omar.dev");
    await avatars.get("gitlab", "Omar.Dev");
    expect(requests).toEqual([
      "/sim/gitlab/api/v4/users",
      "/sim/gitlab/uploads/-/system/user/avatar/12/avatar.png",
    ]);

    requests.length = 0;
    await people.search("yusuf");
    await avatars.get("gitlab", "ykaya");
    await avatars.get("jira", "yusuf.kaya");
    // The search already said where both avatars are.
    expect(requests.sort()).toEqual([
      "/sim/gitlab/api/v4/users",
      "/sim/gitlab/uploads/-/system/user/avatar/14/avatar.png",
      "/sim/jira/rest/api/2/user/search",
      "/sim/jira/secure/useravatar",
    ]);
  });

  it("passes on why an avatar could not be read, and does not ask again at once", async () => {
    const { avatars, requests } = setup({ jiraToken: "wrong" });

    const first = await avatars
      .get("jira", "nora.dev")
      .catch((e: unknown) => e);
    const second = await avatars
      .get("jira", "nora.dev")
      .catch((e: unknown) => e);

    expect(first).toBeInstanceOf(IntegrationError);
    expect((first as IntegrationError).kind).toBe("unauthorized");
    expect(second).toBe(first);
    expect(requests).toHaveLength(1);
  });
});
