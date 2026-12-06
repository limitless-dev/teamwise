import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

import type {
  IntegrationFailureKind,
  IntegrationMode,
} from "@teamwise/contracts";

import { IntegrationError } from "../http/integration-error";

export type RepositoryClonesOptions = {
  /** GitLab's base URL. Null when the .env leaves it blank. */
  baseUrl: string | null;
  token: string | null;
  /** Teamwise's data folder; the clones live below it. */
  dataDir: string;
  mode: IntegrationMode;
  /** How long one fetch may take. A first fetch of a large Repository is slow. */
  fetchTimeoutMs?: number;
};

const FETCH_TIMEOUT_MS = 30 * 60_000;
const READ_TIMEOUT_MS = 5 * 60_000;
/** More output than this from one git command is a mistake, not history. */
const MAX_OUTPUT_BYTES = 512 * 1024 * 1024;

/** What git said when it failed, read into the kinds every other read fails with. */
const FAILURES: Array<[RegExp, IntegrationFailureKind, string]> = [
  [
    /Authentication failed|HTTP 401|returned error: 401|could not read Username/i,
    "unauthorized",
    "GitLab refused the token for cloning.",
  ],
  [
    /HTTP 403|returned error: 403|not allowed to download code/i,
    "forbidden",
    "The token may not clone this Repository.",
  ],
  [
    /not found|HTTP 404|returned error: 404|does not appear to be a git repository/i,
    "not_found",
    "GitLab has no such Repository to clone, or the token may not see it.",
  ],
  [
    /SSL|certificate|TLS/i,
    "tls",
    "GitLab's certificate was not trusted while cloning.",
  ],
  [
    /Could not resolve host|Failed to connect|Connection refused|Couldn't connect|unable to access/i,
    "unreachable",
    "GitLab could not be reached for cloning.",
  ],
];

class GitFailure extends Error {
  constructor(
    readonly stderr: string,
    readonly timedOut: boolean
  ) {
    super(stderr);
  }
}

function runGit(
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv; timeoutMs: number }
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, {
      cwd: options.cwd,
      env: {
        ...process.env,
        // Never stop to ask a question: there is nobody to answer it.
        GIT_TERMINAL_PROMPT: "0",
        GIT_ASKPASS: "",
        LC_ALL: "C",
        ...options.env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const out: Buffer[] = [];
    let outBytes = 0;
    let err = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, options.timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      outBytes += chunk.byteLength;
      if (outBytes > MAX_OUTPUT_BYTES) child.kill("SIGKILL");
      else out.push(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (err.length < 8_000) err += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new GitFailure(error.message, false));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && !timedOut) resolve(Buffer.concat(out).toString("utf8"));
      else reject(new GitFailure(err.trim() || `git exited ${code}`, timedOut));
    });
  });
}

/** One Repository's history on this machine, ready to be read. */
export class RepositoryClone {
  constructor(readonly dir: string) {}

  /**
   * Runs a git command that only reads. A command that finds nothing (git
   * grep exits 1) answers with an empty string.
   */
  async read(
    args: string[],
    options: { emptyOnExit1?: boolean } = {}
  ): Promise<string> {
    try {
      return await runGit(args, { cwd: this.dir, timeoutMs: READ_TIMEOUT_MS });
    } catch (error) {
      if (
        options.emptyOnExit1 &&
        error instanceof GitFailure &&
        error.stderr === "git exited 1"
      ) {
        return "";
      }
      throw error instanceof GitFailure
        ? new Error(`git ${args[0]} failed: ${error.stderr.slice(0, 300)}`)
        : error;
    }
  }

  /** The branch if it exists here, else null. */
  async branch(name: string): Promise<string | null> {
    try {
      await runGit(["rev-parse", "--verify", "--quiet", `refs/heads/${name}`], {
        cwd: this.dir,
        timeoutMs: READ_TIMEOUT_MS,
      });
      return name;
    } catch {
      return null;
    }
  }
}

/**
 * Teamwise's own clone of each Repository (ADR 0003): history only, with no
 * working files, kept in the data folder and brought up to date before the
 * Findings are worked out. The token goes to GitLab's base URL and nowhere
 * else, and is never written into the clone.
 */
export class RepositoryClones {
  private readonly root: string;

  constructor(private readonly options: RepositoryClonesOptions) {
    // Simulated and live history never share a folder.
    this.root = path.join(options.dataDir, "clones", options.mode);
  }

  private dirOf(gitlabPath: string) {
    const safe = gitlabPath
      .split("/")
      .map((part) => part.replace(/[^A-Za-z0-9._-]/g, "_"))
      .filter((part) => part && part !== "." && part !== "..");
    return path.join(this.root, ...safe) + ".git";
  }

  private fail(
    gitlabPath: string,
    kind: IntegrationFailureKind,
    message: string,
    detail: string | null = null
  ): never {
    throw new IntegrationError({
      system: "gitlab",
      kind,
      message,
      endpoint: `git fetch ${gitlabPath}.git`,
      detail,
    });
  }

  /**
   * Fetches every branch of a Repository, cloning it the first time. Throws
   * an `IntegrationError` when GitLab does not hand the history over.
   */
  async sync(gitlabPath: string): Promise<RepositoryClone> {
    const { baseUrl, token } = this.options;
    if (!baseUrl || !token) {
      this.fail(
        gitlabPath,
        "not_configured",
        "GitLab is not configured, so nothing can be cloned."
      );
    }
    const dir = this.dirOf(gitlabPath);
    if (!existsSync(path.join(dir, "HEAD"))) {
      await mkdir(dir, { recursive: true });
      await runGit(["init", "--bare", "--quiet", dir], { timeoutMs: 30_000 });
    }
    const url = `${baseUrl}/${gitlabPath.replace(/^\/+|\/+$/g, "")}.git`;
    const basic = Buffer.from(`oauth2:${token}`).toString("base64");
    try {
      await runGit(
        [
          // No credential helper: the macOS Keychain must neither answer
          // for the token nor be handed it.
          "-c",
          "credential.helper=",
          "fetch",
          "--quiet",
          "--prune",
          "--no-tags",
          "--force",
          url,
          "+refs/heads/*:refs/heads/*",
        ],
        {
          cwd: dir,
          timeoutMs: this.options.fetchTimeoutMs ?? FETCH_TIMEOUT_MS,
          // Through the environment, so the token is in no command line and
          // in no file of the clone.
          env: {
            GIT_CONFIG_COUNT: "1",
            GIT_CONFIG_KEY_0: "http.extraHeader",
            GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}`,
          },
        }
      );
    } catch (error) {
      if (!(error instanceof GitFailure)) throw error;
      const said = error.stderr.replaceAll(basic, "***");
      if (error.timedOut) {
        this.fail(gitlabPath, "timeout", "Cloning took too long.", said);
      }
      if (/ENOENT/.test(said)) {
        this.fail(
          gitlabPath,
          "unexpected_status",
          "git is not installed on this machine, so nothing can be cloned.",
          said
        );
      }
      for (const [pattern, kind, message] of FAILURES) {
        if (pattern.test(said)) this.fail(gitlabPath, kind, message, said);
      }
      this.fail(
        gitlabPath,
        "unexpected_status",
        "git could not fetch the Repository.",
        said
      );
    }
    return new RepositoryClone(dir);
  }

  /** The clone as it was last fetched, without asking GitLab. Null: none yet. */
  existing(gitlabPath: string): RepositoryClone | null {
    const dir = this.dirOf(gitlabPath);
    return existsSync(path.join(dir, "HEAD")) ? new RepositoryClone(dir) : null;
  }

  /**
   * Forgets the clone of every Repository not named: one removed in
   * Settings takes its source code off this machine with it.
   */
  async keepOnly(gitlabPaths: readonly string[]) {
    const wanted = new Set(gitlabPaths.map((path) => this.dirOf(path)));
    const visit = async (dir: string): Promise<void> => {
      const entries = await readdir(dir, { withFileTypes: true }).catch(
        () => []
      );
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const full = path.join(dir, entry.name);
        if (!entry.name.endsWith(".git")) await visit(full);
        else if (!wanted.has(full)) {
          await rm(full, { recursive: true, force: true });
        }
      }
    };
    await visit(this.root);
  }

  /** Forgets every clone made under the other mode. */
  async removeOtherMode() {
    const other = this.options.mode === "live" ? "simulated" : "live";
    await rm(path.join(this.options.dataDir, "clones", other), {
      recursive: true,
      force: true,
    });
  }
}
