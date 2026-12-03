import tls from "node:tls";

/**
 * Company Jira and GitLab servers usually present a certificate issued by an
 * internal authority. On a managed Mac that authority is installed in the
 * Keychain, which Node ignores by default, so every request would fail with
 * a certificate error. This adds the system store to Node's defaults.
 *
 * Opt out with INTEGRATION_TRUST_SYSTEM_CA=false. Does nothing on a Node
 * version without these APIs (NODE_EXTRA_CA_CERTS remains the fallback).
 */
export function trustSystemCertificateAuthorities():
  "added" | "unsupported" | "off" | "failed" {
  if (process.env.INTEGRATION_TRUST_SYSTEM_CA === "false") return "off";
  if (
    typeof tls.getCACertificates !== "function" ||
    typeof tls.setDefaultCACertificates !== "function"
  ) {
    return "unsupported";
  }
  try {
    const merged = new Set([
      ...tls.getCACertificates("default"),
      ...tls.getCACertificates("system"),
    ]);
    tls.setDefaultCACertificates([...merged]);
    return "added";
  } catch {
    return "failed";
  }
}
