import axios from "axios";

import { apiErrorSchema, type ApiError } from "@teamwise/contracts";

/** A failed API call, carrying the backend's own explanation. */
export class ApiRequestError extends Error {
  public readonly status: number | null;
  public readonly code: string | null;
  public readonly issues: NonNullable<ApiError["issues"]>;

  public constructor(
    message: string,
    options: ErrorOptions & {
      status?: number | null;
      code?: string | null;
      issues?: ApiError["issues"];
    } = {}
  ) {
    super(message, options);
    this.name = "ApiRequestError";
    this.status = options.status ?? null;
    this.code = options.code ?? null;
    this.issues = options.issues ?? [];
  }
}

/**
 * The one Axios instance every query and mutation goes through. Requests are
 * relative: the dev server forwards /api to the backend.
 */
export const apiClient = axios.create({ baseURL: "/api/v1" });

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const parsed = apiErrorSchema.safeParse(error.response?.data);
      if (parsed.success) {
        return Promise.reject(
          new ApiRequestError(parsed.data.message, {
            status: parsed.data.statusCode,
            code: parsed.data.code,
            issues: parsed.data.issues,
          })
        );
      }
      if (!error.response) {
        return Promise.reject(
          new ApiRequestError(
            "The teamwise backend is not answering. Check that it is running (pnpm dev) and that Docker is up.",
            { code: "backend_unreachable" }
          )
        );
      }
      return Promise.reject(
        new ApiRequestError(
          `The backend answered with an error (${error.response.status}).`,
          { status: error.response.status }
        )
      );
    }
    return Promise.reject(
      error instanceof Error ? error : new Error(String(error))
    );
  }
);

/** The message to show for anything a query or mutation can throw. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}
