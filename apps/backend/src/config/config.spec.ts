import { describe, expect, it } from "vitest";

import { ConfigError, loadConfig, SIMULATOR_TOKENS } from "./config";

describe("loadConfig", () => {
  it("defaults to simulated mode with everything pointed at the simulator", () => {
    const config = loadConfig({});

    expect(config.integrations.mode).toBe("simulated");
    expect(config.integrations.jira).toEqual({
      baseUrl: "http://127.0.0.1:4100/sim/jira",
      token: SIMULATOR_TOKENS.jira,
    });
    expect(config.integrations.gitlab.baseUrl).toBe(
      "http://127.0.0.1:4100/sim/gitlab"
    );
  });

  it("ignores real URLs and tokens in simulated mode, so no real system can be reached by accident", () => {
    const config = loadConfig({
      INTEGRATION_MODE: "simulated",
      JIRA_BASE_URL: "https://jira.example.com",
      JIRA_TOKEN: "real-token",
      GITLAB_BASE_URL: "https://gitlab.example.com",
      GITLAB_TOKEN: "real-token",
    });

    expect(config.integrations.jira.baseUrl).toContain("/sim/jira");
    expect(config.integrations.jira.token).toBe(SIMULATOR_TOKENS.jira);
    expect(config.integrations.gitlab.token).toBe(SIMULATOR_TOKENS.gitlab);
  });

  it("uses the configured systems in live mode and trims trailing slashes", () => {
    const config = loadConfig({
      INTEGRATION_MODE: "live",
      JIRA_BASE_URL: "https://jira.example.com/",
      JIRA_TOKEN: "jira-token",
      GITLAB_BASE_URL: "https://gitlab.example.com//",
      GITLAB_TOKEN: "gitlab-token",
    });

    expect(config.integrations.jira).toEqual({
      baseUrl: "https://jira.example.com",
      token: "jira-token",
    });
    expect(config.integrations.gitlab.baseUrl).toBe(
      "https://gitlab.example.com"
    );
  });

  it("treats blank values as not configured rather than as errors", () => {
    const config = loadConfig({
      INTEGRATION_MODE: "live",
      JIRA_BASE_URL: "",
      JIRA_TOKEN: "   ",
      LLM_BASE_URL: "",
    });

    expect(config.integrations.jira).toEqual({ baseUrl: null, token: null });
    expect(config.integrations.llm.baseUrl).toBeNull();
  });

  it("builds the database URL from its parts and escapes the password", () => {
    const config = loadConfig({
      DATABASE_HOST: "db",
      DATABASE_PORT: "5432",
      DATABASE_USERNAME: "u",
      DATABASE_PASSWORD: "p@ss/word",
      DATABASE_NAME: "tw",
    });

    expect(config.database.url).toBe("postgresql://u:p%40ss%2Fword@db:5432/tw");
  });

  it("names the offending variable when a value is invalid", () => {
    expect(() =>
      loadConfig({ INTEGRATION_MODE: "live", JIRA_BASE_URL: "not a url" })
    ).toThrow(ConfigError);
    expect(() => loadConfig({ APP_PORT: "99999" })).toThrow(/APP_PORT/);
  });
});
