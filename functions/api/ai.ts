// Cloudflare Pages Function for the app's only server route, POST /api/ai.
// It mirrors server.ts: Token Harbor is the default provider (server key), a
// caller may bring its own OpenAI-compatible provider instead, and Gemini is
// only a fallback when a server key is configured and Token Harbor fails.
//
// The `:free` routes are listed by Token Harbor but are refused until the
// account's free allowance resets, so the defaults are the base slugs that
// answer today. `TOKENHARBOR_MODEL` overrides the default without a code change.

type Env = {
  TOKENHARBOR_API_KEY?: string;
  TH_API_KEY?: string;
  TOKENHARBOR_BASE_URL?: string;
  TOKENHARBOR_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
};

type Ctx = {
  request: Request;
  env: Env;
};

type ChatMessage = { role: string; content: unknown };

const MAX_BODY_BYTES = 6 * 1024 * 1024;
const DEFAULT_TOKENHARBOR_BASE = 'https://tokenharbor.ai/v1';
const TOKENHARBOR_MODELS = [
  'deepseek-v4.1-flash-1017',
  'deepseek-v4.1-flash',
  'deepseek-v4-flash',
  'glm-5.3-flash',
  'gpt-6-luna',
  'gpt-6-luna-fast',
  'qwen3.8-flash',
  'mimo-v2.6-flash',
  'mimo-v2.5',
  'minimax-m3.1-flash',
  'claude-haiku-5.5',
  'muse-ember',
];
const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const normalizeOpenAiBase = (rawUrl: string): string => {
  let clean = String(rawUrl || '').trim();
  if (!clean) throw new Error('Base URL is required.');
  if (!/^https?:\/\//i.test(clean)) {
    clean = (/^(localhost|127\.|192\.168\.|10\.)/.test(clean) ? 'http://' : 'https://') + clean;
  }
  const parsed = new URL(clean);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Base URL must use http or https.');
  }
  return parsed.toString().replace(/\/+$/, '').replace(/\/(chat\/completions|completions|models)$/, '');
};

const isTokenHarborBase = (baseUrl: string): boolean => {
  try {
    const host = new URL(normalizeOpenAiBase(baseUrl)).hostname;
    return host === 'tokenharbor.ai' || host.endsWith('.tokenharbor.ai');
  } catch {
    return false;
  }
};

const extractProviderError = (data: Record<string, unknown>, rawText: string, status: number): string => {
  const errVal = data?.error;
  if (typeof errVal === 'string' && errVal.trim()) return errVal.trim();
  if (errVal && typeof errVal === 'object') {
    const msg = (errVal as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  if (typeof data?.detail === 'string' && data.detail.trim()) return data.detail.trim();
  if (typeof data?.message === 'string' && data.message.trim()) return data.message.trim();
  const snippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
  return snippet || `Provider returned HTTP ${status}`;
};

const chatOpenAiCompatible = async (
  baseUrl: string,
  apiKey: string,
  model: string,
  messages: ChatMessage[]
): Promise<{ ok: boolean; status: number; text: string; error: string }> => {
  const cleanBase = normalizeOpenAiBase(baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'Videen-Studio/1.0',
  };
  if (apiKey.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;
  const payloadBody = JSON.stringify({ model: model.trim(), messages, temperature: 0.25 });

  const sendChat = async (base: string) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    const upstream = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: payloadBody,
      signal: ctrl.signal,
    }).finally(() => clearTimeout(timer));
    const rawText = await upstream.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(rawText);
    } catch {}
    return { upstream, rawText, data };
  };

  let chatRes = await sendChat(cleanBase);
  if (chatRes.upstream.status === 404 && !/\/v\d+$/i.test(cleanBase)) {
    const v1Res = await sendChat(`${cleanBase}/v1`);
    if (v1Res.upstream.ok || v1Res.upstream.status !== 404) chatRes = v1Res;
  }

  if (!chatRes.upstream.ok) {
    return {
      ok: false,
      status: chatRes.upstream.status,
      text: '',
      error: extractProviderError(chatRes.data, chatRes.rawText, chatRes.upstream.status),
    };
  }

  const data = chatRes.data as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
  };
  const content = data?.choices?.[0]?.message?.content;
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
      ? content.map((part) => part?.text || '').join('\n')
      : '';
  return { ok: true, status: 200, text, error: '' };
};

const runGemini = async (
  env: Env,
  prompt: string,
  imageDataUrl: string | null,
  systemInstruction: string
): Promise<Response> => {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return json(
      { error: 'Server AI key is not configured. Configure TOKENHARBOR_API_KEY or GEMINI_API_KEY.' },
      503
    );
  }

  const b64 = imageDataUrl && imageDataUrl.includes(',') ? imageDataUrl.split(',')[1] : null;
  const mimeType =
    imageDataUrl && /^data:([^;,]+)/.exec(imageDataUrl)?.[1]
      ? /^data:([^;,]+)/.exec(imageDataUrl)![1]
      : 'image/jpeg';
  const parts: Array<Record<string, unknown>> = b64
    ? [
        { inlineData: { mimeType, data: b64 } },
        { text: prompt },
      ]
    : [{ text: prompt }];

  const model = (env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const upstream = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        ...(systemInstruction.trim()
          ? { systemInstruction: { parts: [{ text: systemInstruction.trim() }] } }
          : {}),
        generationConfig: { thinkingConfig: { thinkingLevel: 'HIGH' } },
      }),
    }
  );

  const data = (await upstream.json().catch(() => null)) as
    | { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string } }
    | null;

  if (!upstream.ok) {
    return json({ error: data?.error?.message || `AI request failed (${upstream.status})` }, upstream.status);
  }

  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join('');

  return json({ text });
};

export const onRequestPost = async ({ request, env }: Ctx): Promise<Response> => {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return json({ error: 'Payload too large.' }, 413);
  }

  let body: {
    prompt?: string;
    imageDataUrl?: string | null;
    systemInstruction?: string;
    customProvider?: { baseUrl?: string; apiKey?: string; model?: string } | null;
  };
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return json({ error: 'Body must be JSON.' }, 400);
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) {
    return json({ error: 'Prompt is required.' }, 400);
  }

  const systemInstruction = typeof body.systemInstruction === 'string' ? body.systemInstruction : '';
  const imageDataUrl =
    typeof body.imageDataUrl === 'string' && body.imageDataUrl.startsWith('data:image/')
      ? body.imageDataUrl
      : null;

  const messages: ChatMessage[] = [];
  if (systemInstruction.trim()) {
    messages.push({ role: 'system', content: systemInstruction.trim() });
  }
  messages.push(
    imageDataUrl
      ? {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ],
        }
      : { role: 'user', content: prompt }
  );

  const serverKey = (env.TOKENHARBOR_API_KEY || env.TH_API_KEY || '').trim();
  const serverBase = (env.TOKENHARBOR_BASE_URL || DEFAULT_TOKENHARBOR_BASE).replace(/\/+$/, '');
  const serverModel = (env.TOKENHARBOR_MODEL || TOKENHARBOR_MODELS[0]).trim();

  let provider: { base: string; key: string; model: string; isServerDefault: boolean } | undefined;

  if (body.customProvider?.baseUrl && body.customProvider?.model) {
    const base = normalizeOpenAiBase(body.customProvider.baseUrl);
    const userKey = (body.customProvider.apiKey || '').trim();
    provider = {
      base,
      key: userKey || (isTokenHarborBase(base) ? serverKey : ''),
      model: body.customProvider.model.trim(),
      isServerDefault: false,
    };
  } else if (serverKey) {
    provider = { base: serverBase, key: serverKey, model: serverModel, isServerDefault: true };
  }

  try {
    if (provider && provider.key) {
      const out = await chatOpenAiCompatible(provider.base, provider.key, provider.model, messages);
      if (out.ok) {
        return json({ text: out.text });
      }
      if (!provider.isServerDefault || !env.GEMINI_API_KEY) {
        return json({ error: out.error }, out.status);
      }
    }

    if (env.GEMINI_API_KEY) {
      return await runGemini(env, prompt, imageDataUrl, systemInstruction);
    }

    return json(
      { error: 'Server AI key is not configured. Configure TOKENHARBOR_API_KEY or GEMINI_API_KEY.' },
      503
    );
  } catch (err: unknown) {
    const e = err as { name?: string; status?: number; message?: string };
    if (e?.name === 'AbortError') {
      return json(
        { error: 'AI provider timed out after 45s. Try again or switch to a faster model.' },
        504
      );
    }
    const status = typeof e?.status === 'number' && e.status >= 400 ? e.status : 500;
    return json({ error: e?.message || 'AI request failed.' }, status);
  }
};
