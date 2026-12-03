import { describe, expect, it } from "vitest";
import { z } from "zod";

import { IntegrationError } from "./integration-error";
import { IntegrationHttp } from "./integration-http";

const schema = z.object({ name: z.string() });

function http(
  respond: (url: string, init: RequestInit) => Response | Promise<Response>,
  overrides: {
    baseUrl?: string | null;
    authHeaders?: Record<string, string> | null;
  } = {}
) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const client = new IntegrationHttp({
    system: "gitlab",
    baseUrl:
      "baseUrl" in overrides ? overrides.baseUrl! : "https://gitlab.test",
    authHeaders:
      "authHeaders" in overrides
        ? overrides.authHeaders!
        : { "PRIVATE-TOKEN": "t" },
    timeoutMs: 1000,
    fetch: (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} });
      return respond(String(input), init ?? {});
    }) as typeof fetch,
  });
  return { client, calls };
}

const json = (
  body: unknown,
  status = 200,
  headers: Record<string, string> = {}
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

async function failure(promise: Promise<unknown>): Promise<IntegrationError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(IntegrationError);
    return error as IntegrationError;
  }
  throw new Error("Expected the request to fail");
}

describe("IntegrationHttp", () => {
  it("sends credentials and query parameters, and returns the parsed data", async () => {
    const { client, calls } = http(() => json({ name: "ok", extra: 1 }));

    const response = await client.request({
      path: "/api/v4/x",
      query: { per_page: 1, search: undefined, tag: ["a", "b"] },
      schema,
    });

    expect(response.data).toEqual({ name: "ok" });
    expect(response.endpoint).toBe("GET /api/v4/x?per_page=1&tag=a&tag=b");
    expect(calls[0]!.url).toBe(
      "https://gitlab.test/api/v4/x?per_page=1&tag=a&tag=b"
    );
    expect(
      (calls[0]!.init.headers as Record<string, string>)["PRIVATE-TOKEN"]
    ).toBe("t");
  });

  it("does not call anything when the base URL or token is missing", async () => {
    const { client, calls } = http(() => json({}), { authHeaders: null });

    const error = await failure(client.request({ path: "/x", schema }));

    expect(error.kind).toBe("not_configured");
    expect(calls).toHaveLength(0);
  });

  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
    [404, "not_found"],
    [429, "rate_limited"],
    [503, "server_error"],
    [418, "unexpected_status"],
  ] as const)("classifies HTTP %i as %s", async (status, kind) => {
    const { client } = http(() => json({ message: "nope" }, status));

    const error = await failure(client.request({ path: "/x", schema }));

    expect(error.kind).toBe(kind);
    expect(error.httpStatus).toBe(status);
    expect(error.detail).toContain("nope");
  });

  it("treats a redirect as a sign-in problem instead of following it to a login page", async () => {
    const { client } = http(
      () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://sso.test/login" },
        })
    );

    const error = await failure(client.request({ path: "/x", schema }));

    expect(error.kind).toBe("unauthorized");
    expect(error.detail).toContain("https://sso.test/login");
  });

  it("reports an HTML page served with 200 as an unexpected shape", async () => {
    const { client } = http(
      () =>
        new Response("<html>Log in</html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        })
    );

    const error = await failure(client.request({ path: "/x", schema }));

    expect(error.kind).toBe("unexpected_shape");
    expect(error.message).toContain("text/html");
  });

  it("names the fields that did not match the expected shape", async () => {
    const { client } = http(() => json({ name: 42 }));

    const error = await failure(client.request({ path: "/x", schema }));

    expect(error.kind).toBe("unexpected_shape");
    expect(error.detail).toMatch(/^name: /);
  });

  it.each([
    [Object.assign(new Error("aborted"), { name: "TimeoutError" }), "timeout"],
    [
      new TypeError("fetch failed", {
        cause: Object.assign(new Error("getaddrinfo"), { code: "ENOTFOUND" }),
      }),
      "unreachable",
    ],
    [
      new TypeError("fetch failed", {
        cause: Object.assign(new Error("self-signed"), {
          code: "SELF_SIGNED_CERT_IN_CHAIN",
        }),
      }),
      "tls",
    ],
    [
      new TypeError("fetch failed", {
        cause: Object.assign(new Error("unable to verify"), {
          code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
        }),
      }),
      "tls",
    ],
  ] as const)("classifies a thrown %s as %s", async (thrown, kind) => {
    const { client } = http(() => {
      throw thrown;
    });

    const error = await failure(client.request({ path: "/x", schema }));

    expect(error.kind).toBe(kind);
    expect(error.httpStatus).toBeNull();
  });
});
