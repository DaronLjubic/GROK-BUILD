// Keys must never reach the timeline, logs or the SSE stream.
// Patterns copied from Onceshot (src/core/redact.ts) by its author; secrets come from process.env.

const MASK = '[redacted]';

const PATTERNS = [
  [/sk-ant-[A-Za-z0-9_-]{8,}/g, MASK],                                   // Anthropic
  [/\bsk-(?:proj-|or-|live-)?[A-Za-z0-9_-]{16,}/g, MASK],                // OpenAI-style
  [/\bxai-[A-Za-z0-9_-]{16,}/g, MASK],                                   // xAI
  [/\bmzd_[A-Za-z0-9]{16,}/g, MASK],                                     // Mazed
  [/\b(Bearer|Token|Basic)\s+[A-Za-z0-9._~+/=-]{12,}/gi, `$1 ${MASK}`],  // auth headers
  [/\b((?:x-)?api[_-]?key|authorization|access[_-]?token|secret|password)(["']?\s*[:=]\s*["']?)([^\s"',&]{8,})/gi, `$1$2${MASK}`],
  [/([?&](?:key|api_key|token|access_token)=)[^&\s"']{8,}/gi, `$1${MASK}`],
];

const lit = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function envSecrets() {
  return Object.entries(process.env)
    .filter(([k, v]) => /KEY|SECRET|TOKEN|PASSWORD/i.test(k) && v && v.length >= 8)
    .map(([, v]) => v);
}

export function redact(text, extraSecrets = []) {
  if (!text) return text;
  let out = String(text);
  const secrets = [...new Set([...envSecrets(), ...extraSecrets])].sort((a, b) => b.length - a.length);
  for (const s of secrets) out = out.replace(new RegExp(lit(s), 'g'), MASK);
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep);
  return out;
}

/** Redact a JSON-serialisable value (deep), returning the same shape. */
export function redactDeep(value, extraSecrets = []) {
  const s = JSON.stringify(value);
  if (s === undefined) return value;
  return JSON.parse(redact(s, extraSecrets));
}
