import type { CheckSystem, IntegrationFailureKind } from "@teamwise/contracts";

const ENV_NAMES: Partial<Record<CheckSystem, string>> = {
  jira: "JIRA_BASE_URL and JIRA_TOKEN",
  gitlab: "GITLAB_BASE_URL and GITLAB_TOKEN",
  llm: "LLM_BASE_URL and LLM_API_KEY",
};

/** What the team lead can do about a failed call, by system and reason. */
export function hintFor(
  system: CheckSystem,
  kind: IntegrationFailureKind
): string {
  switch (kind) {
    case "not_configured":
      return `Set ${ENV_NAMES[system] ?? "the missing values"} in .env, then restart the backend.`;
    case "unreachable":
      return "Check the base URL in .env, and that this machine is on the company network or VPN.";
    case "timeout":
      return "Check the network or VPN. If the server is just slow, raise INTEGRATION_TIMEOUT_SECONDS in .env.";
    case "tls":
      return "The server's certificate comes from an authority Node does not trust. Teamwise asks Node to trust the macOS Keychain as well; if the company root certificate is not installed there, or this still fails, start the backend with NODE_EXTRA_CA_CERTS=/path/to/company-root-ca.pem set in the shell (it is read when Node starts, so .env is too late).";
    case "unauthorized":
      if (system === "jira") {
        return "Create a personal access token in Jira (Profile > Personal Access Tokens) and put it in JIRA_TOKEN. If the token is right, an administrator may have switched personal access tokens off.";
      }
      if (system === "gitlab") {
        return "Create a personal access token with the read_api, read_user and read_repository scopes (User settings > Access tokens) and put it in GITLAB_TOKEN. Tokens expire, so check its expiry date.";
      }
      return "Check LLM_API_KEY in .env.";
    case "forbidden":
      return system === "gitlab"
        ? "The token is valid but may not do this: it is missing a scope (read_api, read_user), or your role in the repository is too low."
        : "The token is valid but your account lacks permission for this.";
    case "not_found":
      return 'Check the identifier in Settings. Jira and GitLab also answer "not found" for things your account is not allowed to see.';
    case "rate_limited":
      return "Wait and run the check again. If it keeps happening, raise the polling intervals in Settings.";
    case "server_error":
      return "The server itself failed. Try again later; if it persists, ask its administrators.";
    case "unexpected_status":
    case "unexpected_shape":
      return "This differs from the documented API teamwise was built against, so the client needs adjusting for your version. Keep this row: the details say exactly what differed.";
  }
}
