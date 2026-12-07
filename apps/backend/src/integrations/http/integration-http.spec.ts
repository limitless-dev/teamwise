import { describe, expect, it } from "vitest";
import { z } from "zod";

import { IntegrationError } from "./integration-error";
import { IntegrationHttp, pathBelow } from "./integration-http";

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

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);

const picture = (
  body: Uint8Array | string,
  contentType: string,
  status = 200
) => new Response(body, { status, headers: { "content-type": contentType } });

describe("IntegrationHttp reading a picture", () => {
  it("returns the bytes and the media type, signed in like any other read", async () => {
    const { client, calls } = http(() =>
      picture(PNG, "image/png; charset=binary")
    );

    const response = await client.image({ path: "/uploads/a.png?width=96" });

    expect([...response.data.bytes]).toEqual([...PNG]);
    expect(response.data.contentType).toBe("image/png");
    expect(response.endpoint).toBe("GET /uploads/a.png?width=96");
    expect(calls[0]!.url).toBe("https://gitlab.test/uploads/a.png?width=96");
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["PRIVATE-TOKEN"]).toBe("t");
    expect(headers.Accept).toBe("image/*");
  });

  it("refuses a login page that arrives where a picture was expected", async () => {
    const { client } = http(() =>
      picture("<html><title>Sign in</title></html>", "text/html")
    );

    const error = await failure(client.image({ path: "/uploads/a.png" }));

    expect(error.kind).toBe("unexpected_shape");
    expect(error.message).toContain("not a picture (text/html)");
    expect(error.detail).toContain("Sign in");
  });

  it("refuses a picture larger than the limit", async () => {
    const { client } = http(() => picture(PNG, "image/png"));

    const error = await failure(
      client.image({ path: "/uploads/a.png", maxBytes: 4 })
    );

    expect(error.kind).toBe("unexpected_shape");
    expect(error.detail).toContain("the limit is 4");
  });

  it("classifies a refusal the same way as for any other read", async () => {
    const { client } = http(() => json({ message: "404 Not found" }, 404));

    const error = await failure(client.image({ path: "/uploads/a.png" }));

    expect(error.kind).toBe("not_found");
  });
});

describe("IntegrationHttp reading an answer piece by piece", () => {
  const piece = z.object({ word: z.string() });

  /** A body that arrives in the chunks given, however they cut the events. */
  const events = (chunks: string[], status = 200) =>
    new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          for (const chunk of chunks) {
            controller.enqueue(new TextEncoder().encode(chunk));
          }
          controller.close();
        },
      }),
      { status, headers: { "content-type": "text/event-stream" } }
    );

  const read = async (response: Response) => {
    const { client, calls } = http(() => response);
    const answer = await client.stream({
      method: "POST",
      path: "/v1/chat",
      body: { stream: true },
      piece,
      whole: schema,
    });
    return { answer, calls };
  };

  it("yields each event as it comes, wherever the network cut it, until the stream says it is done", async () => {
    const { answer, calls } = await read(
      events([
        ': keep-alive\n\ndata: {"word":"on',
        'e"}\n\ndata: {"word":"two"}\r\n\r\nda',
        'ta: {"word":"three"}\n\ndata: [DONE]\n\ndata: {"word":"never"}\n\n',
      ])
    );

    expect(calls[0]!.init.headers).toMatchObject({
      Accept: "text/event-stream",
      "PRIVATE-TOKEN": "t",
    });
    if (!answer.streamed) throw new Error("Expected a stream");
    const words: string[] = [];
    for await (const { word } of answer.pieces) words.push(word);
    expect(words).toEqual(["one", "two", "three"]);
  });

  it("reads a system that answers all at once as the whole answer", async () => {
    const { answer } = await read(json({ name: "whole" }));

    expect(answer).toMatchObject({ streamed: false, data: { name: "whole" } });
  });

  it("refuses a piece that is not in the expected shape", async () => {
    const { answer } = await read(events(['data: {"wrong":1}\n\n']));
    if (!answer.streamed) throw new Error("Expected a stream");

    const error = await failure(answer.pieces.next());
    expect(error.kind).toBe("unexpected_shape");
    expect(error.detail).toContain("word");
  });

  it("classifies a refusal before the first piece like any other", async () => {
    const error = await failure(read(json({ message: "no" }, 429)));

    expect(error.kind).toBe("rate_limited");
  });

  it("fails as a timeout when the system goes quiet in the middle of its answer", async () => {
    const client = new IntegrationHttp({
      system: "llm",
      baseUrl: "https://llm.test",
      authHeaders: { Authorization: "Bearer k" },
      timeoutMs: 1000,
      fetch: ((_input: unknown, init?: RequestInit) =>
        Promise.resolve(
          new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(
                  new TextEncoder().encode('data: {"word":"one"}\n\n')
                );
                // Nothing more ever comes; only giving up ends the read.
                init?.signal?.addEventListener("abort", () => {
                  controller.error(init.signal!.reason);
                });
              },
            }),
            { headers: { "content-type": "text/event-stream" } }
          )
        )) as typeof fetch,
    });
    const answer = await client.stream({
      path: "/v1/chat",
      piece,
      whole: schema,
      quietMs: 40,
    });
    if (!answer.streamed) throw new Error("Expected a stream");

    expect((await answer.pieces.next()).value).toEqual({ word: "one" });
    const error = await failure(answer.pieces.next());
    expect(error.kind).toBe("timeout");
    expect(error.message).toContain("in the middle of its answer");
  });
});

describe("pathBelow", () => {
  it.each([
    [
      "https://gitlab.test",
      "https://gitlab.test/uploads/-/system/user/avatar/7/avatar.png",
      "/uploads/-/system/user/avatar/7/avatar.png",
    ],
    [
      "https://host.test/jira",
      "https://host.test/jira/secure/useravatar?ownerId=fred&avatarId=1",
      "/secure/useravatar?ownerId=fred&avatarId=1",
    ],
    // An address without a host is taken as one on the system itself.
    [
      "https://host.test/jira",
      "/jira/secure/useravatar?a=1",
      "/secure/useravatar?a=1",
    ],
  ])("under %s, %s is %s", (baseUrl, url, expected) => {
    expect(pathBelow(baseUrl, url)).toBe(expected);
  });

  it.each([
    ["https://gitlab.test", "https://secure.gravatar.com/avatar/abc?s=80"],
    // The same host on another scheme or port is another place.
    ["https://gitlab.test", "http://gitlab.test/uploads/a.png"],
    ["https://gitlab.test", "https://gitlab.test:8443/uploads/a.png"],
    // Outside the part of the host that is the system.
    ["https://host.test/jira", "https://host.test/confluence/a.png"],
    ["https://host.test/jira", "https://host.test/jiraffe/a.png"],
    ["https://gitlab.test", "https://gitlab.test.evil.example/a.png"],
    ["https://gitlab.test", "https://"],
    [null, "https://gitlab.test/uploads/a.png"],
  ])("under %s, %s is not the system's own", (baseUrl, url) => {
    expect(pathBelow(baseUrl, url)).toBeNull();
  });
});
