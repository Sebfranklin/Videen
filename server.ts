import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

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

  app.post('/api/provider/models', async (req, res) => {
    try {
      const { baseUrl, apiKey } = (req.body || {}) as {
        baseUrl?: string;
        apiKey?: string;
      };
      const cleanBase = normalizeOpenAiBase(baseUrl || '');
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (apiKey && apiKey.trim()) {
        headers.Authorization = `Bearer ${apiKey.trim()}`;
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const upstream = await fetch(`${cleanBase}/models`, { headers, signal: ctrl.signal }).finally(() =>
        clearTimeout(timer)
      );
      const rawText = await upstream.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(rawText);
      } catch {}

      if (!upstream.ok) {
        const errObj = json?.error as { message?: string } | undefined;
        res.status(upstream.status).json({
          error: errObj?.message || (typeof json?.message === 'string' ? json.message : '') || `Provider returned ${upstream.status}`,
        });
        return;
      }

      const rawList = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.models)
        ? json.models
        : Array.isArray(json)
        ? (json as unknown[])
        : [];

      const ids = rawList
        .map((m) => {
          if (typeof m === 'string') return m;
          if (m && typeof m === 'object') {
            const obj = m as { id?: unknown; name?: unknown };
            if (typeof obj.id === 'string') return obj.id;
            if (typeof obj.name === 'string') return obj.name;
          }
          return '';
        })
        .filter(Boolean);

      const unique = Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b));
      res.json({ models: unique });
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string };
      res.status(400).json({
        error: e?.name === 'AbortError' ? 'Timed out connecting to provider /models.' : e?.message || 'Failed to fetch models.',
      });
    }
  });

  app.post('/api/ai', async (req, res) => {
    try {
      const { prompt, imageDataUrl, systemInstruction, customProvider } = (req.body || {}) as {
        prompt?: string;
        imageDataUrl?: string | null;
        systemInstruction?: string;
        customProvider?: { baseUrl?: string; apiKey?: string; model?: string } | null;
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }

      if (customProvider?.baseUrl && customProvider?.model) {
        const cleanBase = normalizeOpenAiBase(customProvider.baseUrl);
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (customProvider.apiKey && customProvider.apiKey.trim()) {
          headers.Authorization = `Bearer ${customProvider.apiKey.trim()}`;
        }

        const messages: Array<{ role: string; content: unknown }> = [];
        if (typeof systemInstruction === 'string' && systemInstruction.trim()) {
          messages.push({ role: 'system', content: systemInstruction.trim() });
        }
        if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
          messages.push({
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          });
        } else {
          messages.push({ role: 'user', content: prompt });
        }

        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 45000);
        const upstream = await fetch(`${cleanBase}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: customProvider.model.trim(),
            messages,
            temperature: 0.25,
          }),
          signal: ctrl.signal,
        }).finally(() => clearTimeout(timer));

        const data = (await upstream.json().catch(() => ({}))) as {
          error?: { message?: string };
          choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
        };

        if (!upstream.ok) {
          res.status(upstream.status).json({
            error: data?.error?.message || `Provider error (${upstream.status})`,
          });
          return;
        }

        const content = data?.choices?.[0]?.message?.content;
        const text =
          typeof content === 'string'
            ? content
            : Array.isArray(content)
            ? content.map((p) => p?.text || '').join('\n')
            : '';

        res.json({ text });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error: 'Server Gemini key is not configured. Configure GEMINI_API_KEY or set an OpenAI-compatible provider.',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const b64 =
        typeof imageDataUrl === 'string' && imageDataUrl.includes(',')
          ? imageDataUrl.split(',')[1]
          : null;

      const contents = b64
        ? {
            parts: [
              { inlineData: { mimeType: 'image/jpeg', data: b64 } },
              { text: prompt },
            ],
          }
        : prompt;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          ...(typeof systemInstruction === 'string' && systemInstruction.trim()
            ? { systemInstruction: systemInstruction.trim() }
            : {}),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ text: response.text ?? '' });
    } catch (err: unknown) {
      const e = err as { status?: number; message?: string };
      const status = typeof e?.status === 'number' && e.status >= 400 ? e.status : 500;
      res.status(status).json({
        error: e?.message || 'AI request failed.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, watch: null },
      appType: 'spa',
    });

    // Vite 8 @vite/client still opens an HMR WebSocket in middlewareMode even with hmr: false;
    // return an already-connected no-op transport so HMR callers (e.g. vite-plugin-pwa) never
    // throw SendBeforeConnectError and browsers never hit WebSocket closed errors.
    app.use((req, res, next) => {
      if (req.path === '/@vite/client') {
        delete req.headers['if-none-match'];
        const origWrite = res.write.bind(res);
        const origEnd = res.end.bind(res);
        const chunks: Buffer[] = [];
        res.write = ((chunk: unknown) => {
          if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          return true;
        }) as typeof res.write;
        res.end = ((chunk?: unknown) => {
          if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          res.write = origWrite;
          if (!chunks.length) {
            return origEnd();
          }
          const raw = Buffer.concat(chunks).toString('utf8');
          const patched = raw.replace(
            'const createWebSocketModuleRunnerTransport = (options) => {',
            'const createWebSocketModuleRunnerTransport = () => ({ async connect({ onMessage }) { onMessage({ type: "custom", event: "vite:ws:connect", data: {} }); }, disconnect() {}, send() {} }); const _unusedWsTransport = (options) => {'
          );
          res.setHeader('Content-Length', String(Buffer.byteLength(patched)));
          res.setHeader('Cache-Control', 'no-store');
          return origEnd(patched);
        }) as typeof res.end;
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RoyalCut Studio listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
