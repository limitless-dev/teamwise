import {
  Injectable,
  PipeTransform,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { ZodType } from "zod";

/**
 * Validates a request body against a contract schema and hands the handler
 * the parsed (trimmed, defaulted) value.
 *
 *   @Body(new ZodBody(projectInputSchema)) body: ProjectData
 */
@Injectable()
export class ZodBody<Output> implements PipeTransform<unknown, Output> {
  constructor(private readonly schema: ZodType<Output>) {}

  transform(value: unknown): Output {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new UnprocessableEntityException({
      statusCode: 422,
      code: "validation_failed",
      message: "Some fields are not valid.",
      issues: result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
}
