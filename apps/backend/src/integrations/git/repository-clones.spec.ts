import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SIMULATOR_TOKENS, simulatorBaseUrls } from "../../config/config";
import { SimulatorModule } from "../../simulator/simulator.module";
import { IntegrationError } from "../http/integration-error";
import { RepositoryClones } from "./repository-clones";

/** Real clones, made by git over HTTP from the simulator's Repositories. */
describe("RepositoryClones against the simulator", () => {
  let app: NestFastifyApplication;
  let baseUrl: string;
  let dataDir: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SimulatorModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter()
    );
    await app.listen(0, "127.0.0.1");
    baseUrl = simulatorBaseUrls(
      (await app.getUrl()).replace("[::1]", "127.0.0.1")
    ).gitlab;
    dataDir = await mkdtemp(path.join(tmpdir(), "teamwise-clones-"));
  });

  afterAll(async () => {
    await app.close();
    await rm(dataDir, { recursive: true, force: true });
  });

  const clones = (token: string | null = SIMULATOR_TOKENS.gitlab) =>
    new RepositoryClones({ baseUrl, token, dataDir, mode: "simulated" });

  const failure = async (task: Promise<unknown>) => {
    const error = await task.then(
      () => null,
      (caught: unknown) => caught
    );
    expect(error).toBeInstanceOf(IntegrationError);
    return error as IntegrationError;
  };

  it("clones every branch, then fetches again without cloning anew", async () => {
    const clone = await clones().sync("atlas/backend");

    expect(await clone.branch("develop")).toBe("develop");
    expect(await clone.branch("master")).toBe("master");
    expect(await clone.branch("no-such-branch")).toBeNull();
    const count = Number(
      (await clone.read(["rev-list", "--count", "develop"])).trim()
    );
    expect(count).toBeGreaterThan(100);
    // master is behind develop, as its Environment is.
    expect(
      Number((await clone.read(["rev-list", "--count", "master"])).trim())
    ).toBeLessThan(count);

    const again = await clones().sync("atlas/backend");
    expect(again.dir).toBe(clone.dir);
  });

  it("keeps the token out of the clone", async () => {
    const clone = await clones().sync("atlas/web-admin");
    const config = await readFile(path.join(clone.dir, "config"), "utf8");

    expect(config).not.toContain(SIMULATOR_TOKENS.gitlab);
    expect(config).not.toContain("extraHeader");
  });

  it("says the token was refused, without repeating it", async () => {
    const error = await failure(clones("wrong-token").sync("atlas/backend"));

    expect(error.kind).toBe("unauthorized");
    expect(`${error.message} ${error.detail}`).not.toContain("wrong-token");
  });

  it("says a Repository GitLab does not have was not found", async () => {
    const error = await failure(clones().sync("atlas/no-such-repository"));

    expect(error.kind).toBe("not_found");
  });

  it("is not configured without a token", async () => {
    const error = await failure(clones(null).sync("atlas/backend"));

    expect(error.kind).toBe("not_configured");
  });
});
