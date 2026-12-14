type Env = {
  TOKENHARBOR_API_KEY?: string;
  TOKENHARBOR_MODEL?: string;
};

type Ctx = {
  request: Request;
  env: Env;
};

const MAX_BODY_BYTES = 6 * 1024 * 1024;
const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// Keep in sync with AI_MODELS in src/engine/aiBridge.ts.
const AI_MODEL_IDS = [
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

const DEFAULT_MODEL = 'deepseek-v4.1-flash-1017';

export const onRequestPost = async ({ request, env }: Ctx): Promise<Response> => {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return json({ error: 'Payload too large.' }, 413);
  }

  let body: { prompt?: string; imageDataUrl?: string | null; model?: string | null };
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return json({ error: 'Body must be JSON.' }, 400);
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) {
    return json({ error: 'Prompt is required.' }, 400);
  }

  const apiKey = env.TOKENHARBOR_API_KEY;
  if (!apiKey) {
    return json(
      { error: 'Server TokenHarbor key is not configured. Set TOKENHARBOR_API_KEY or use Clipboard Bridge.' },
      503
    );
  }

  const requested = typeof body.model === 'string' ? body.model.trim() : '';
  const model = AI_MODEL_IDS.includes(requested) ? requested : env.TOKENHARBOR_MODEL || DEFAULT_MODEL;

  const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl : null;
  const userContent =
    imageDataUrl && imageDataUrl.includes(',')
      ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ]
      : prompt;

  const upstream = await fetch('https://tokenharbor.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: userContent }],
      max_tokens: 8192,
    }),
  });

  const data = (await upstream.json().catch(() => null)) as
    | { choices?: { message?: { content?: string } }[]; error?: { message?: string } }
    | null;

  if (!upstream.ok) {
    return json({ error: data?.error?.message || `AI request failed (${upstream.status})` }, upstream.status);
  }

  return json({ text: data?.choices?.[0]?.message?.content || '' });
};
