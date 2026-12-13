type Env = {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
};

type Ctx = {
  request: Request;
  env: Env;
};

const MAX_BODY_BYTES = 6 * 1024 * 1024;
const DEFAULT_MODEL = 'gemini-4-hydrogen';

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export const onRequestPost = async ({ request, env }: Ctx): Promise<Response> => {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return json({ error: 'Payload too large.' }, 413);
  }

  let body: { prompt?: string; imageDataUrl?: string | null };
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return json({ error: 'Body must be JSON.' }, 400);
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) {
    return json({ error: 'Prompt is required.' }, 400);
  }

  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return json(
      { error: 'Server Gemini key is not configured. Configure GEMINI_API_KEY or use Clipboard Bridge.' },
      503
    );
  }

  const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl : null;
  const b64 = imageDataUrl && imageDataUrl.includes(',') ? imageDataUrl.split(',')[1] : null;
  const parts = b64
    ? [{ inlineData: { mimeType: 'image/jpeg', data: b64 } }, { text: prompt }]
    : [{ text: prompt }];

  const model = env.GEMINI_MODEL || DEFAULT_MODEL;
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
        generationConfig: { thinkingConfig: { thinkingLevel: 'LOW' } },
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
