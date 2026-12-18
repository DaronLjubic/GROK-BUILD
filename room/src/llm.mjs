// Grok via xAI's OpenAI-compatible API.
// callOpenAICompat adapted from The-Orchestrator (lib/llmRouter.js, MIT) with an `xai` provider added.
import { INJECTION_RULE } from './untrusted.mjs';
import { redact } from './redact.mjs';

export const isMock = () => process.env.MOCK === 'true' || !process.env.XAI_API_KEY;
export const modelName = () => process.env.GROK_MODEL || 'grok-4.7';

async function callOpenAICompat(apiKey, baseUrl, model, messages, maxTokens, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.2 }),
      signal: ctrl.signal,
    });
    if (!resp.ok) throw new Error(`xai ${resp.status}: ${redact((await resp.text()).slice(0, 300))}`);
    const data = await resp.json();
    return { text: data.choices?.[0]?.message?.content || '', usage: data.usage || {} };
  } finally {
    clearTimeout(timer);
  }
}

/** Pull the first JSON object out of a reply (handles ```json fences), as the Orchestrator planner does. */
export function parseJSON(raw) {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no JSON object in model reply');
  return JSON.parse(body.slice(start, end + 1));
}

/**
 * Ask Grok for a JSON object. Throws on any failure so callers can fall back to the offline template.
 * @param {string} system
 * @param {string} user
 * @param {{ budget?: import('./budget.mjs').Budget, what?: string, maxTokens?: number }} opts
 */
export async function askJSON(system, user, opts = {}) {
  if (isMock()) throw new Error('offline mode');
  const what = opts.what || 'grok call';
  opts.budget?.reserve(0.05, what);
  const { text, usage } = await callOpenAICompat(
    process.env.XAI_API_KEY,
    process.env.XAI_BASE_URL || 'https://api.x.ai/v1',
    modelName(),
    [
      { role: 'system', content: `${system}\n\n${INJECTION_RULE}` },
      { role: 'user', content: user },
    ],
    opts.maxTokens || 1500,
    Number(process.env.GROK_TIMEOUT_MS || 45000),
  );
  // Rough cost: $3 / M input, $15 / M output tokens (upper bound for budgeting only).
  const usd = ((usage.prompt_tokens || 0) * 3 + (usage.completion_tokens || 0) * 15) / 1e6;
  opts.budget?.record(usd, what, 'xai');
  return parseJSON(text);
}
