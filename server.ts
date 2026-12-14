import dotenv from 'dotenv';
import express from 'express';
import path from 'path';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);

// Keep in sync with AI_MODELS in src/engine/aiBridge.ts (TokenHarbor model slugs).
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
const DEFAULT_AI_MODEL = 'deepseek-v4.1-flash-1017';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.post('/api/ai', async (req, res) => {
    try {
      const { prompt, imageDataUrl, model } = (req.body || {}) as {
        prompt?: string;
        imageDataUrl?: string | null;
        model?: string | null;
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }

      const apiKey = process.env.TOKENHARBOR_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error: 'Server TokenHarbor key is not configured. Set TOKENHARBOR_API_KEY or use Clipboard Bridge.',
        });
        return;
      }

      const requested = typeof model === 'string' ? model.trim() : '';
      const chosenModel = AI_MODEL_IDS.includes(requested) ? requested : DEFAULT_AI_MODEL;

      const image = typeof imageDataUrl === 'string' ? imageDataUrl : null;
      const userContent = image && image.includes(',')
        ? [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: image } },
          ]
        : prompt;

      const response = await fetch('https://tokenharbor.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: chosenModel,
          messages: [{ role: 'user', content: userContent }],
          max_tokens: 8192,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { choices?: { message?: { content?: string } }[]; error?: { message?: string } }
        | null;

      if (!response.ok) {
        res.status(response.status).json({
          error: data?.error?.message || `AI request failed (${response.status})`,
        });
        return;
      }

      res.json({ text: data?.choices?.[0]?.message?.content || '' });
    } catch (err: unknown) {
      const e = err as { status?: number; message?: string };
      const status = typeof e?.status === 'number' && e.status >= 400 ? e.status : 500;
      res.status(status).json({
        error: e?.message || 'AI request failed.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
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
