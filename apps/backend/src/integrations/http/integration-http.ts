import type { ZodType } from "zod";

import type {
  IntegrationFailureKind,
  IntegrationSystem,
} from "@teamwise/contracts";

import { IntegrationError, systemName } from "./integration-error";

type QueryValue = string | number | boolean | undefined | null;

export type IntegrationRequest<T> = {
  method?: "GET" | "POST" | "PUT";
  /** Path below the base URL, starting with a slash. */
  path: string;
  query?: Record<string, QueryValue | QueryValue[]>;
  body?: unknown;
  /** The response must match this, or the call fails as "unexpected_shape". */
  schema: ZodType<T>;
  /** For a call known to be slow, such as an LLM completion. */
  timeoutMs?: number;
};

export type IntegrationResponse<T> = {
  data: T;
  httpStatus: number;
  headers: Headers;
  /** Method and path, for display. */
  endpoint: string;
};

/**
 * A call the system may answer piece by piece, as server-sent events, such as
 * a model's answer while it is being written.
 */
export type IntegrationStreamRequest<Piece, Whole> = {
  method?: "GET" | "POST";
  path: string;
  body?: unknown;
  /** Each piece must match this, or the call fails as "unexpected_shape". */
  piece: ZodType<Piece>;
  /** What the system answers with when it does not stream after all. */
  whole: ZodType<Whole>;
  /** How long the system may say nothing before the call fails as a timeout. */
  quietMs?: number;
};

export type IntegrationStream<Piece, Whole> = Pick<
  IntegrationResponse<unknown>,
  "httpStatus" | "headers" | "endpoint"
> &
  (
    | { streamed: true; pieces: AsyncGenerator<Piece, void, void> }
    | { streamed: false; data: Whole }
  );

/** A read of a picture rather than of JSON: its bytes are the data. */
export type IntegrationImageRequest = {
  /** Path below the base URL, starting with a slash; may carry a query. */
  path: string;
  /** A larger picture fails as "unexpected_shape". */
  maxBytes?: number;
  timeoutMs?: number;
};

export type IntegrationImage = {
  bytes: Uint8Array;
  /** The picture's media type, such as "image/png". */
  contentType: string;
};

/**
 * The address of something on the system at `baseUrl`, as a path below that
 * base URL. Null when it lives anywhere else, so credentials are only ever
 * sent to the configured system.
 */
export function pathBelow(baseUrl: string | null, url: string): string | null {
  if (!baseUrl) return null;
  let base: URL;
  let target: URL;
  try {
    base = new URL(baseUrl);
    target = new URL(url, `${baseUrl}/`);
  } catch {
    return null;
  }
  if (target.origin !== base.origin) return null;
  const prefix = base.pathname.replace(/\/+$/, "");
  const below =
    target.pathname === prefix || target.pathname.startsWith(`${prefix}/`);
  if (!below) return null;
  const path = target.pathname.slice(prefix.length);
  return path.length > 1 ? `${path}${target.search}` : null;
}

export type IntegrationHttpOptions = {
  system: IntegrationSystem;
  baseUrl: string | null;
  /** Headers that carry the credentials. Null when no token is configured. */
  authHeaders: Record<string, string> | null;
  timeoutMs: number;
  /** Replaceable in tests. */
  fetch?: typeof fetch;
};

const NETWORK_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
  "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT",
]);

/** Node reports certificate problems with codes like these. */
const TLS_CODE =
  /CERT|SELF_SIGNED|UNABLE_TO_VERIFY|UNABLE_TO_GET_ISSUER|ERR_TLS/;

/** Walks the `cause` chain: fetch wraps the real error one or two levels down. */
function errorCodes(error: unknown): string[] {
  const codes: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth++) {
    if (typeof current === "object" && current !== null) {
      const { code, name } = current as { code?: unknown; name?: unknown };
      if (typeof code === "string") codes.push(code);
      if (typeof name === "string") codes.push(name);
      current = (current as { cause?: unknown }).cause;
    } else {
      break;
    }
  }
  return codes;
}

function excerpt(text: string, max = 400): string {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > max ? `${compact.slice(0, max)}…` : compact;
}

/**
 * The one way teamwise talks to an external system: adds credentials, applies
 * the timeout, and turns every way a call can go wrong into an
 * IntegrationError with a specific kind. Responses are validated against a
 * schema so a changed or unexpected API surfaces as a clear failure rather
 * than as undefined values deep in the app.
 */
export class IntegrationHttp {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: IntegrationHttpOptions) {
    this.fetchImpl = options.fetch ?? fetch;
  }

  get system(): IntegrationSystem {
    return this.options.system;
  }

  get isConfigured(): boolean {
    return Boolean(this.options.baseUrl && this.options.authHeaders);
  }

  async request<T>(
    request: IntegrationRequest<T>
  ): Promise<IntegrationResponse<T>> {
    const { response, endpoint, fail, name } = await this.send(
      request,
      "application/json"
    );
    const status = response.status;

    return {
      data: this.shaped(await response.text(), request.schema, {
        response,
        fail,
        name,
      }),
      httpStatus: status,
      headers: response.headers,
      endpoint,
    };
  }

  /** The JSON in `text`, in the shape `schema` asks for, or a failure. */
  private shaped<T>(
    text: string,
    schema: ZodType<T>,
    {
      response,
      fail,
      name,
    }: Pick<Awaited<ReturnType<IntegrationHttp["send"]>>, "fail" | "name"> & {
      response: Response;
    }
  ): T {
    const status = response.status;
    let json: unknown;
    try {
      // A write often answers 204 with no body; that reads as null, which
      // only a schema expecting nothing accepts.
      json = text.trim() === "" ? null : JSON.parse(text);
    } catch {
      const contentType =
        response.headers.get("content-type") ?? "unknown type";
      throw fail(
        "unexpected_shape",
        `${name} answered with something that is not JSON (${contentType}), often a login or error page.`,
        { httpStatus: status, detail: excerpt(text, 200) || null }
      );
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      const problems = parsed.error.issues
        .slice(0, 8)
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join("; ");
      throw fail(
        "unexpected_shape",
        `${name} answered, but not in the shape teamwise expects.`,
        { httpStatus: status, detail: problems }
      );
    }
    return parsed.data;
  }

  /**
   * Sends a request the system may answer piece by piece (server-sent
   * events), and answers with the pieces as they come, each checked against
   * `piece`. A system that answers all at once instead is read as `whole`.
   * There is no limit on the whole answer, only on how long the system may
   * go quiet: a model writes for as long as it writes.
   */
  async stream<Piece, Whole>(
    request: IntegrationStreamRequest<Piece, Whole>
  ): Promise<IntegrationStream<Piece, Whole>> {
    const quietMs = request.quietMs ?? this.options.timeoutMs;
    const quiet = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const heard = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        quiet.abort(new DOMException("quiet for too long", "TimeoutError"));
      }, quietMs);
    };
    heard();

    let sent: Awaited<ReturnType<IntegrationHttp["send"]>>;
    try {
      sent = await this.send(
        { ...request, timeoutMs: quietMs },
        "text/event-stream",
        quiet.signal
      );
    } catch (error) {
      clearTimeout(timer);
      throw error;
    }
    const { response, endpoint, fail, name } = sent;
    const about = {
      httpStatus: response.status,
      headers: response.headers,
      endpoint,
    };

    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("text/event-stream") || !response.body) {
      try {
        const text = await response.text();
        return {
          ...about,
          streamed: false,
          data: this.shaped(text, request.whole, sent),
        };
      } finally {
        clearTimeout(timer);
      }
    }

    const shaped = (data: string) => this.shaped(data, request.piece, sent);
    const body = response.body;
    async function* pieces(): AsyncGenerator<Piece, void, void> {
      const decoder = new TextDecoder();
      const reader = body.getReader();
      let pending = "";
      let data: string[] = [];
      try {
        for (;;) {
          let chunk: Awaited<ReturnType<typeof reader.read>>;
          try {
            chunk = await reader.read();
          } catch (error) {
            const codes = errorCodes(error);
            throw quiet.signal.aborted ||
              codes.includes("TimeoutError") ||
              codes.includes("AbortError")
              ? fail(
                  "timeout",
                  `${name} stopped in the middle of its answer and said nothing for ${Math.round(quietMs / 1000)} seconds.`
                )
              : fail(
                  "unreachable",
                  `${name} broke off in the middle of its answer.`,
                  {
                    detail:
                      error instanceof Error ? excerpt(error.message) : null,
                  }
                );
          }
          heard();
          pending += decoder.decode(chunk.value, { stream: !chunk.done });
          const lines = pending.split(/\r?\n/);
          pending = chunk.done ? "" : lines.pop()!;
          for (const line of lines) {
            if (line.startsWith("data:")) {
              data.push(line.slice(5).replace(/^ /, ""));
              continue;
            }
            // An empty line ends an event; anything else (a comment, an
            // event name, an id) carries nothing teamwise reads.
            if (line !== "" || data.length === 0) continue;
            const event = data.join("\n");
            data = [];
            // How an OpenAI-style stream says it has ended.
            if (event.trim() === "[DONE]") return;
            yield shaped(event);
          }
          if (chunk.done) {
            const event = data.join("\n").trim();
            if (event && event !== "[DONE]") yield shaped(event);
            return;
          }
        }
      } finally {
        clearTimeout(timer);
        await reader.cancel().catch(() => undefined);
      }
    }
    return { ...about, streamed: true, pieces: pieces() };
  }

  /**
   * Reads a picture, such as a person's avatar. What a schema is to a JSON
   * read, the media type and the size limit are here: anything that is not
   * a picture, or is too large, fails as "unexpected_shape".
   */
  async image(
    request: IntegrationImageRequest
  ): Promise<IntegrationResponse<IntegrationImage>> {
    const { response, endpoint, fail, name } = await this.send(
      request,
      "image/*"
    );
    const status = response.status;
    const maxBytes = request.maxBytes ?? 2_000_000;
    const tooLarge = (size: number) =>
      fail(
        "unexpected_shape",
        `${name} answered with a picture larger than teamwise accepts.`,
        {
          httpStatus: status,
          detail: `${size} bytes; the limit is ${maxBytes}.`,
        }
      );

    const contentType = (response.headers.get("content-type") ?? "")
      .split(";")[0]!
      .trim()
      .toLowerCase();
    if (!contentType.startsWith("image/")) {
      const text = await response.text().catch(() => "");
      throw fail(
        "unexpected_shape",
        `${name} answered with something that is not a picture (${contentType || "unknown type"}), often a login or error page.`,
        { httpStatus: status, detail: excerpt(text, 200) || null }
      );
    }
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) {
      await response.body?.cancel();
      throw tooLarge(declared);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw tooLarge(bytes.byteLength);
    if (bytes.byteLength === 0) {
      throw fail(
        "unexpected_shape",
        `${name} answered with an empty picture.`,
        {
          httpStatus: status,
        }
      );
    }

    return {
      data: { bytes, contentType },
      httpStatus: status,
      headers: response.headers,
      endpoint,
    };
  }

  /**
   * Sends one request and answers with the response only when the system
   * said yes; every other outcome is thrown as an IntegrationError.
   */
  private async send(
    request: Pick<
      IntegrationRequest<unknown>,
      "method" | "path" | "query" | "body" | "timeoutMs"
    >,
    accept: string,
    /** In place of the timeout, for a call that decides itself when to stop. */
    signal?: AbortSignal
  ) {
    const { system, baseUrl, authHeaders } = this.options;
    const timeoutMs = request.timeoutMs ?? this.options.timeoutMs;
    const method = request.method ?? "GET";
    const name = systemName(system);

    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(request.query ?? {})) {
      for (const item of Array.isArray(value) ? value : [value]) {
        if (item !== undefined && item !== null)
          search.append(key, String(item));
      }
    }
    const queryString = search.toString();
    const endpoint = `${method} ${request.path}${queryString ? `?${queryString}` : ""}`;

    const fail = (
      kind: IntegrationFailureKind,
      message: string,
      extra: { httpStatus?: number; detail?: string | null } = {}
    ) => new IntegrationError({ system, kind, message, endpoint, ...extra });

    if (!baseUrl || !authHeaders) {
      throw fail(
        "not_configured",
        `${name} is not configured: its base URL or token is missing from .env.`
      );
    }

    let response: Response;
    try {
      response = await this.fetchImpl(
        `${baseUrl}${request.path}${queryString ? `?${queryString}` : ""}`,
        {
          method,
          headers: {
            Accept: accept,
            ...(request.body === undefined
              ? {}
              : { "Content-Type": "application/json" }),
            ...authHeaders,
          },
          body:
            request.body === undefined
              ? undefined
              : JSON.stringify(request.body),
          // A redirect from an API almost always leads to a login page, which
          // would otherwise come back as a misleading 200 full of HTML.
          redirect: "manual",
          signal: signal ?? AbortSignal.timeout(timeoutMs),
        }
      );
    } catch (error) {
      const codes = errorCodes(error);
      if (codes.includes("TimeoutError") || codes.includes("AbortError")) {
        throw fail(
          "timeout",
          `${name} did not answer within ${Math.round(timeoutMs / 1000)} seconds.`
        );
      }
      if (codes.some((code) => TLS_CODE.test(code))) {
        throw fail(
          "tls",
          `${name}'s certificate was not trusted (${codes.find((code) => TLS_CODE.test(code))}).`
        );
      }
      const networkCode = codes.find((code) => NETWORK_CODES.has(code));
      throw fail(
        "unreachable",
        `${name} could not be reached${networkCode ? ` (${networkCode})` : ""}.`,
        { detail: error instanceof Error ? excerpt(error.message) : null }
      );
    }

    const status = response.status;

    if (status >= 300 && status < 400) {
      await response.body?.cancel();
      const location = response.headers.get("location");
      throw fail(
        "unauthorized",
        `${name} redirected the request instead of answering it, which usually means it wants a browser sign-in.`,
        {
          httpStatus: status,
          detail: location ? `Redirected to ${excerpt(location, 200)}` : null,
        }
      );
    }

    if (!response.ok) {
      const body = excerpt(await response.text().catch(() => ""));
      const detail = body || null;
      const options = { httpStatus: status, detail };
      if (status === 401) {
        throw fail("unauthorized", `${name} rejected the token.`, options);
      }
      if (status === 403) {
        throw fail(
          "forbidden",
          `${name} refused this request: the token is valid but not allowed to do it.`,
          options
        );
      }
      if (status === 404) {
        throw fail(
          "not_found",
          `${name} has nothing at this address.`,
          options
        );
      }
      if (status === 429) {
        const retryAfter = response.headers.get("retry-after");
        throw fail(
          "rate_limited",
          `${name} is rate-limiting requests${retryAfter ? ` (retry after ${retryAfter}s)` : ""}.`,
          options
        );
      }
      if (status >= 500) {
        throw fail(
          "server_error",
          `${name} answered with a server error (${status}).`,
          options
        );
      }
      throw fail(
        "unexpected_status",
        `${name} answered with an unexpected status (${status}).`,
        options
      );
    }

    return { response, endpoint, fail, name };
  }
}
