import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";

import type { ApiError } from "@teamwise/contracts";

import { IntegrationError } from "../integrations/http/integration-error";

/** Prisma's "known request error", recognised by shape to avoid a hard import. */
function prismaCode(error: unknown): string | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string" &&
    /^P\d{4}$/.test((error as { code: string }).code)
  ) {
    return (error as { code: string }).code;
  }
  return null;
}

/** Turns every thrown error into the one error shape the web app expects. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const request = host.switchToHttp().getRequest<FastifyRequest>();
    // The simulator answers as Jira and GitLab do, error bodies included:
    // the clients read those bodies, so they must arrive unchanged.
    if (request.url.startsWith("/sim/") && exception instanceof HttpException) {
      void reply.status(exception.getStatus()).send(exception.getResponse());
      return;
    }
    const body = this.toApiError(exception);
    if (body.statusCode >= 500 && !(exception instanceof IntegrationError)) {
      this.logger.error(exception);
    }
    void reply.status(body.statusCode).send(body);
  }

  private toApiError(exception: unknown): ApiError {
    if (exception instanceof IntegrationError) {
      return {
        statusCode: HttpStatus.BAD_GATEWAY,
        code: `integration_${exception.kind}`,
        message: exception.message,
      };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === "object" && response !== null) {
        const { message, code, issues } = response as Record<string, unknown>;
        return {
          statusCode,
          message: Array.isArray(message)
            ? message.join("; ")
            : typeof message === "string"
              ? message
              : exception.message,
          ...(typeof code === "string" ? { code } : {}),
          ...(Array.isArray(issues)
            ? { issues: issues as ApiError["issues"] }
            : {}),
        };
      }
      return { statusCode, message: String(response) };
    }

    switch (prismaCode(exception)) {
      case "P2002":
        return {
          statusCode: HttpStatus.CONFLICT,
          code: "already_exists",
          message: "Something with the same name or identifier already exists.",
        };
      case "P2025":
        return {
          statusCode: HttpStatus.NOT_FOUND,
          code: "not_found",
          message: "That item no longer exists.",
        };
      case "P2003":
        return {
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          code: "invalid_reference",
          message: "This refers to something that does not exist.",
        };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: "internal_error",
      message: "Teamwise hit an unexpected error. The backend log has details.",
    };
  }
}
