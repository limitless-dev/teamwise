import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";

import { SIMULATOR_TOKENS } from "../config/config";

type SimSystem = keyof typeof SIMULATOR_TOKENS;

/**
 * Makes the simulator insist on credentials the way the real systems do, so
 * the clients' sign-in headers and their handling of a rejected token are
 * exercised too.
 */
@Injectable()
export class SimTokenGuard implements CanActivate {
  constructor(private readonly system: SimSystem) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const expected = SIMULATOR_TOKENS[this.system];
    const presented =
      this.system === "gitlab"
        ? request.headers["private-token"]
        : request.headers.authorization?.replace(/^Bearer\s+/i, "");
    if (presented === expected) return true;

    throw new HttpException(
      this.system === "gitlab"
        ? { message: "401 Unauthorized" }
        : this.system === "jira"
          ? { errorMessages: ["You are not authenticated."], errors: {} }
          : {
              error: {
                message: "Invalid API key",
                type: "invalid_request_error",
              },
            },
      HttpStatus.UNAUTHORIZED
    );
  }
}
