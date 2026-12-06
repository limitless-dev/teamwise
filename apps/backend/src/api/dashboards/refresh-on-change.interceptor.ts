import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { tap } from "rxjs";

import { RefreshService } from "../../collect/refresh.service";
import { API_PREFIX } from "../../common/api";

/**
 * Changes under these paths alter what there is to collect, or how often.
 * A Category does so only when it is applied to its Repositories.
 */
const SETUP = new RegExp(
  `^/${API_PREFIX}/(projects|repositories|jira-sources|teams|members|settings|categories/[^/]+/apply)\\b`
);

/**
 * After a change to the setup (a Repository added, an interval edited), the
 * collected data is brought up to date without waiting for the next
 * scheduled refresh.
 */
@Injectable()
export class RefreshOnChangeInterceptor implements NestInterceptor {
  constructor(private readonly refresh: RefreshService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const changesSetup =
      request.method !== "GET" && SETUP.test(request.url ?? "");
    return next.handle().pipe(
      tap(() => {
        if (!changesSetup) return;
        if (request.url.includes("/settings")) {
          void this.refresh.reschedule().catch(() => undefined);
        }
        this.refresh.requestSoon();
      })
    );
  }
}
