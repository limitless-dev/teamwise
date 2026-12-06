import { spawn } from "node:child_process";
import { createReadStream, existsSync, statSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Inject,
  Optional,
  Req,
  Res,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";

import { SIMULATOR_TOKENS, type AppConfig } from "../config/config";
import { APP_CONFIG } from "../config/config.module";
import { simHistoryStream } from "./fixtures/code-history";

function git(args: string[], cwd: string, input?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, {
      cwd,
      stdio: [input === undefined ? "ignore" : "pipe", "ignore", "pipe"],
    });
    let err = "";
    child.stderr!.on("data", (chunk: Buffer) => (err += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`git ${args[0]} failed: ${err.trim()}`))
    );
    if (input !== undefined) child.stdin!.end(input);
  });
}

/**
 * The simulated Repositories as something git can clone (ADR 0003). Each is
 * built once per start from its fixture history and then served file by
 * file, the way any web server can serve a repository, so the clone teamwise
 * makes in simulated mode is a real one made over HTTP with the token.
 */
@Controller("sim/gitlab")
export class SimGitController {
  private readonly root: string;
  private readonly built = new Map<string, Promise<string | null>>();

  constructor(@Optional() @Inject(APP_CONFIG) config?: AppConfig) {
    // A simulator started on its own, as tests do, builds in a scratch folder.
    this.root = config
      ? path.join(config.data.dir, "sim-git", String(config.app.port))
      : path.join(tmpdir(), `teamwise-sim-git-${process.pid}`);
  }

  private build(gitlabPath: string): Promise<string | null> {
    let building = this.built.get(gitlabPath);
    if (!building) {
      building = (async () => {
        const stream = simHistoryStream(gitlabPath);
        if (stream === null) return null;
        const dir = path.join(this.root, `${gitlabPath}.git`);
        await rm(dir, { recursive: true, force: true });
        await mkdir(dir, { recursive: true });
        await git(
          ["init", "--bare", "--quiet", "--initial-branch=master"],
          dir
        );
        await git(["fast-import", "--quiet"], dir, stream);
        // What a plain web server needs beside the files themselves.
        await git(["update-server-info"], dir);
        return dir;
      })();
      this.built.set(gitlabPath, building);
      building.catch(() => this.built.delete(gitlabPath));
    }
    return building;
  }

  @Get("*")
  async file(@Req() request: FastifyRequest, @Res() reply: FastifyReply) {
    const wanted = (request.params as Record<string, string>)["*"] ?? "";
    const match = /^(.+?)\.git\/(.+)$/.exec(wanted);
    if (!match) throw new HttpException("Not Found", HttpStatus.NOT_FOUND);

    // GitLab takes a token as the password of any username.
    const basic = /^Basic\s+(.+)$/i.exec(request.headers.authorization ?? "");
    const password = basic
      ? Buffer.from(basic[1]!, "base64").toString("utf8").split(":")[1]
      : null;
    if (password !== SIMULATOR_TOKENS.gitlab) {
      return reply
        .code(401)
        .header("WWW-Authenticate", 'Basic realm="GitLab"')
        .send("HTTP Basic: Access denied.");
    }

    const dir = await this.build(match[1]!);
    if (!dir) throw new HttpException("Not Found", HttpStatus.NOT_FOUND);
    const file = path.resolve(dir, match[2]!);
    if (
      !file.startsWith(`${dir}${path.sep}`) ||
      !existsSync(file) ||
      !statSync(file).isFile()
    ) {
      throw new HttpException("Not Found", HttpStatus.NOT_FOUND);
    }
    return reply
      .header("Content-Type", "application/octet-stream")
      .send(createReadStream(file));
  }
}
