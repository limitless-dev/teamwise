import type {
  IntegrationFailureKind,
  IntegrationSystem,
} from "@teamwise/contracts";

const SYSTEM_NAMES: Record<IntegrationSystem, string> = {
  jira: "Jira",
  gitlab: "GitLab",
  llm: "The LLM gateway",
};

export function systemName(system: IntegrationSystem): string {
  return SYSTEM_NAMES[system];
}

/**
 * A call to Jira, GitLab or the LLM gateway that did not produce usable
 * data. `kind` says why in a form the connection check and the UI can act on.
 */
export class IntegrationError extends Error {
  readonly system: IntegrationSystem;
  readonly kind: IntegrationFailureKind;
  /** Method and path that was called, without host or credentials. */
  readonly endpoint: string | null;
  readonly httpStatus: number | null;
  /** Evidence: an error body excerpt or the fields that had the wrong shape. */
  readonly detail: string | null;

  constructor(options: {
    system: IntegrationSystem;
    kind: IntegrationFailureKind;
    message: string;
    endpoint?: string | null;
    httpStatus?: number | null;
    detail?: string | null;
  }) {
    super(options.message);
    this.name = "IntegrationError";
    this.system = options.system;
    this.kind = options.kind;
    this.endpoint = options.endpoint ?? null;
    this.httpStatus = options.httpStatus ?? null;
    this.detail = options.detail ?? null;
  }
}
