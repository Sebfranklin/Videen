// Cloudflare Pages Function for the app's only server route, POST /api/ai.
// It mirrors server.ts: Token Harbor is the default provider (server key), a
// caller may bring its own OpenAI-compatible provider instead, and Gemini is
// only a fallback when a server key is configured and Token Harbor fails.
//
// Accepts either the legacy { prompt } shape or { messages[] } with history.
// When stream:true is set it passes stream:true upstream and relays SSE so
// long generations appear token by token instead of after a 90s buffer.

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

// SSRF guard (mirrors server.ts): caller-supplied provider bases must be
// public https endpoints — never loopback/RFC1918/link-local/metadata.
const isPrivateHost = (hostRaw: string): boolean => {
  const host = hostRaw.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    host === 'metadata.google.internal'
  )
    return true;
  const m4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m4) {
    const [a, b] = [Number(m4[1]), Number(m4[2])];
    return (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  if (host.includes(':')) {
    const h = host.split('%')[0];
    return (
      h === '::1' ||
      h === '::' ||
      h.startsWith('fe8') ||
      h.startsWith('fe9') ||
      h.startsWith('fea') ||
      h.startsWith('feb') ||
      h.startsWith('fc') ||
      h.startsWith('fd')
    );
  }
  return false;
};

const normalizeOpenAiBase = (rawUrl: string): string => {
  let clean = String(rawUrl || '').trim();
  if (!clean) throw new Error('Base URL is required.');
  if (!/^https?:\/\//i.test(clean)) {
    clean = 'https://' + clean;
  }
  const parsed = new URL(clean);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Base URL must use http or https.');
  }
  if (isPrivateHost(parsed.hostname)) {
    throw new Error('Provider base URL must be a public https endpoint.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Provider base URL must use https.');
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

// Never echo upstream bodies to clients (blind-SSRF → readable oracle).
const extractProviderError = (_data: Record<string, unknown>, _rawText: string, status: number): string => {
  if (status === 402) return '402 Payment Required — check credits or pick another model.';
  if (status === 401 || status === 403) return 'Provider refused the API key (check the key).';
  if (status === 404) return 'Provider endpoint or model not found (404).';
  if (status === 429) return 'Provider rate limit (429) — wait a moment and retry.';
  return `Provider returned HTTP ${status}`;
};

const sseHeaders = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  Connection: 'keep-alive',
} as const;

const withTimeout = async <T>(fn: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fn(ctrl.signal);
  } finally {
    clearTimeout(timer);
  }
};

const chatOpenAiCompatible = async (
  baseUrl: string,
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  stream = false
): Promise<
  | { ok: true; status: 200; text: string; error: '' }
  | { ok: false; status: number; text: ''; error: string }
  | { ok: true; status: 200; streamBody: ReadableStream<Uint8Array>; text: undefined; error: '' }
> => {
  const cleanBase = normalizeOpenAiBase(baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'Videen-Studio/1.0',
  };
  if (apiKey.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;
  const payloadBody = JSON.stringify({
    model: model.trim(),
    messages,
    temperature: 0.25,
    ...(stream ? { stream: true } : {}),
  });

  const sendChat = async (
    base: string
  ): Promise<{ upstream: Response; rawText: string; data: Record<string, unknown> }> => {
    const upstream = await withTimeout(
      (signal) =>
        fetch(`${base}/chat/completions`, { method: 'POST', headers, body: payloadBody, signal }),
      90000
    );
    if (stream && upstream.ok && upstream.body) {
      return { upstream, rawText: '', data: {} };
    }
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

  if (stream && chatRes.upstream.body) {
    return { ok: true, status: 200, streamBody: chatRes.upstream.body, text: undefined, error: '' };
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
  systemInstruction: string,
  stream = false,
  history: ChatMessage[] = []
): Promise<Response> => {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return json(
      { error: 'Server AI key is not configured. Configure TOKENHARBOR_API_KEY or GEMINI_API_KEY.' },
      503
    );
  }

  const parseDataUrl = (url: string): { mimeType: string; data: string } | null => {
    const commaIdx = url.indexOf(',');
    if (!url.startsWith('data:image/') || commaIdx < 0) return null;
    const m = /^data:([^;,]+)/.exec(url);
    return { mimeType: m?.[1] || 'image/jpeg', data: url.slice(commaIdx + 1) };
  };

  const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];
  let hasInlineImage = false;
  for (const m of history) {
    if (m.role === 'system') continue;
    const role = m.role === 'assistant' ? 'model' : 'user';
    const parts: Array<Record<string, unknown>> = [];
    if (typeof m.content === 'string') {
      if (m.content) parts.push({ text: m.content });
    } else if (Array.isArray(m.content)) {
      for (const item of m.content as Array<{ type?: string; text?: string; image_url?: { url?: string } }>) {
        if (!item || typeof item !== 'object') continue;
        if (item.type === 'text' && typeof item.text === 'string' && item.text) {
          parts.push({ text: item.text });
        } else if (item.type === 'image_url' && typeof item.image_url?.url === 'string') {
          const parsed = parseDataUrl(item.image_url.url);
          if (parsed) {
            parts.push({ inlineData: parsed });
            hasInlineImage = true;
          }
        }
      }
    }
    if (parts.length) contents.push({ role, parts });
  }

  const parsedTopImage = imageDataUrl ? parseDataUrl(imageDataUrl) : null;
  if (contents.length === 0) {
    const parts: Array<Record<string, unknown>> = [];
    if (parsedTopImage) parts.push({ inlineData: parsedTopImage });
    if (prompt) parts.push({ text: prompt });
    if (parts.length) contents.push({ role: 'user', parts });
  } else if (parsedTopImage && !hasInlineImage) {
    const lastUserTurn = [...contents].reverse().find((c) => c.role === 'user');
    if (lastUserTurn) {
      lastUserTurn.parts.unshift({ inlineData: parsedTopImage });
    } else {
      contents.push({
        role: 'user',
        parts: [{ inlineData: parsedTopImage }, ...(prompt ? [{ text: prompt }] : [])],
      });
    }
  }

  const model = (env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();

  if (stream) {
    const upstream = await withTimeout(
      (signal) =>
        fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
              contents,
              ...(systemInstruction.trim()
                ? { systemInstruction: { parts: [{ text: systemInstruction.trim() }] } }
                : {}),
              generationConfig: { thinkingConfig: { thinkingLevel: 'HIGH' } },
            }),
            signal,
          }
        ),
      90000
    );
    if (!upstream.ok || !upstream.body) {
      const errData = (await upstream.json().catch(() => null)) as { error?: { message?: string } } | null;
      return json(
        { error: errData?.error?.message || `AI request failed (${upstream.status})` },
        upstream.status
      );
    }
    const transform = new TransformStream({
      transform(chunk, controller) {
        controller.enqueue(chunk);
      },
    });
    upstream.body.pipeTo(transform.writable).catch(() => {});
    return new Response(transform.readable, { headers: sseHeaders });
  }

  const upstream = await withTimeout(
    (signal) =>
      fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents,
            ...(systemInstruction.trim()
              ? { systemInstruction: { parts: [{ text: systemInstruction.trim() }] } }
              : {}),
            generationConfig: { thinkingConfig: { thinkingLevel: 'HIGH' } },
          }),
          signal,
        }
      ),
    90000
  );

  const data = (await upstream.json().catch(() => null)) as
    | { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string } }
    | null;

  if (!upstream.ok) {
    return json({ error: data?.error?.message || `AI request failed (${upstream.status})` }, upstream.status);
  }

  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  return json({ text });
};

export const onRequestPost = async ({ request, env }: Ctx): Promise<Response> => {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return json({ error: 'Payload too large.' }, 413);
  }

  let body: {
    prompt?: string;
    messages?: ChatMessage[];
    imageDataUrl?: string | null;
    systemInstruction?: string;
    stream?: boolean;
    customProvider?: { baseUrl?: string; apiKey?: string; model?: string } | null;
  };
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return json({ error: 'Body must be JSON.' }, 400);
  }

  const wantStream = body.stream === true;
  const incoming: ChatMessage[] = Array.isArray(body.messages)
    ? body.messages.filter((m) => m && typeof m.role === 'string')
    : [];

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const lastUser = [...incoming].reverse().find((m) => m.role === 'user');
  const lastUserText = typeof lastUser?.content === 'string' ? lastUser.content.trim() : '';
  const effectivePrompt = prompt || lastUserText;
  if (!effectivePrompt && !incoming.length) {
    return json({ error: 'Prompt is required.' }, 400);
  }

  const systemInstruction =
    (typeof body.systemInstruction === 'string' && body.systemInstruction) ||
    (typeof incoming.find((m) => m.role === 'system')?.content === 'string'
      ? (incoming.find((m) => m.role === 'system')!.content as string)
      : '');
  const imageDataUrl =
    typeof body.imageDataUrl === 'string' && body.imageDataUrl.startsWith('data:image/')
      ? body.imageDataUrl
      : null;

  let messages: ChatMessage[];
  if (incoming.length) {
    messages = incoming.map((m) => {
      if (m.role === 'user' && imageDataUrl && m === lastUser) {
        return {
          role: 'user',
          content: [
            { type: 'text', text: effectivePrompt },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ],
        };
      }
      return m;
    });
    if (imageDataUrl && !messages.some((m) => m === lastUser)) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: effectivePrompt },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ],
      });
    }
  } else {
    messages = [];
    if (systemInstruction.trim()) messages.push({ role: 'system', content: systemInstruction.trim() });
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
  }

  const serverKey = (env.TOKENHARBOR_API_KEY || env.TH_API_KEY || '').trim();
  const serverBase = (env.TOKENHARBOR_BASE_URL || DEFAULT_TOKENHARBOR_BASE).replace(/\/+$/, '');
  const serverModel = (env.TOKENHARBOR_MODEL || TOKENHARBOR_MODELS[0]).trim();

  let provider: { base: string; key: string; model: string; isServerDefault: boolean } | undefined;

  if (body.customProvider?.baseUrl && body.customProvider?.model) {
    let base: string;
    try {
      base = normalizeOpenAiBase(body.customProvider.baseUrl);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Invalid provider base URL.' }, 400);
    }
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
      const out = await chatOpenAiCompatible(provider.base, provider.key, provider.model, messages, wantStream);
      if (out.ok && 'streamBody' in out && out.streamBody) {
        return new Response(out.streamBody, { headers: sseHeaders });
      }
      if (out.ok && 'text' in out) {
        return json({ text: out.text });
      }
      if (!provider.isServerDefault || !env.GEMINI_API_KEY) {
        return json({ error: (out as { error: string }).error }, (out as { status: number }).status);
      }
    }

    if (env.GEMINI_API_KEY) {
      return await runGemini(env, effectivePrompt, imageDataUrl, systemInstruction, wantStream, messages);
    }

    return json(
      { error: 'Server AI key is not configured. Configure TOKENHARBOR_API_KEY or GEMINI_API_KEY.' },
      503
    );
  } catch (err: unknown) {
    const e = err as { name?: string; status?: number; message?: string };
    if (e?.name === 'AbortError') {
      return json(
        { error: 'AI provider timed out after 90s. Try again or switch to a faster model.' },
        504
      );
    }
    const status = typeof e?.status === 'number' && e.status >= 400 ? e.status : 500;
    return json({ error: e?.message || 'AI request failed.' }, status);
  }
};
