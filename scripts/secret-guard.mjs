/**
 * Shared secret-pattern detector for The Last Dance scripts.
 * Zero dependencies. Never returns matched secret values.
 */
export const SECRET_PATTERNS = [
  { label: "stripe-key", re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9_-]{10,}\b/ },
  { label: "api-sk-key", re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/ },
  { label: "github-token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}\b/ },
  { label: "github-pat", re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { label: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { label: "private-key-block", re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
  { label: "google-api-key", re: /\bAIza[0-9A-Za-z\-_]{30,}\b/ },
  { label: "jwt-token", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  { label: "credential-url", re: /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]*:[^/\s@]{3,}@[^\s/]+/i },
  { label: "secret-assignment", re: /\b[A-Z0-9_]*(?:PASSWORD|PASSWD|SECRET|API_KEY|ACCESS_TOKEN|AUTH_TOKEN|PRIVATE_KEY)(?:\s*=\s*["']?|\s*:\s*["'])(?!\[REDACTED\b)(?!\$\{?[A-Z0-9_]+\}?)[A-Za-z0-9!@#$%^&*._~+\/-]{8,}["']?/i },
];

export function scanSecrets(value, jsonPath = "$", hits = []) {
  if (typeof value === "string") {
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.re.test(value)) {
        hits.push({ label: pattern.label, path: jsonPath });
      }
    }
    return hits;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => scanSecrets(item, `${jsonPath}[${idx}]`, hits));
    return hits;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      scanSecrets(v, `${jsonPath}.${k}`, hits);
    }
  }
  return hits;
}
