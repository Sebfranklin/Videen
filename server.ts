import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

type CreateMcpServerFn = () => McpServer;

let cachedCreateMcpServer: CreateMcpServerFn | null = null;
async function loadCreateVideenMcpServer(): Promise<CreateMcpServerFn> {
  if (cachedCreateMcpServer) return cachedCreateMcpServer;
  const distBundle = path.resolve(process.cwd(), 'dist', 'videenMcp.mjs');
  const mod = fs.existsSync(distBundle)
    ? ((await import(pathToFileURL(distBundle).href)) as { createVideenMcpServer: CreateMcpServerFn })
    : ((await import('./src/mcp/videenMcp')) as { createVideenMcpServer: CreateMcpServerFn });
  cachedCreateMcpServer = mod.createVideenMcpServer;
  return cachedCreateMcpServer;
}

dotenv.config();

const PORT = Number(process.env.PORT || 3000);

// Token Harbor is the default provider. The server key lets every user call it
// without configuring anything; users may still bring their own key.
//
// The `:free` routes are listed by the provider but are refused while the
// account's free allowance is spent, so the defaults are the base slugs that
// answer today. `TOKENHARBOR_MODEL` overrides the default without a code change.
const TOKENHARBOR_BASE_URL = (process.env.TOKENHARBOR_BASE_URL || 'https://tokenharbor.ai/v1').replace(/\/+$/, '');
const TOKENHARBOR_API_KEY = (process.env.TOKENHARBOR_API_KEY || process.env.TH_API_KEY || '').trim();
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
const TOKENHARBOR_MODEL = (process.env.TOKENHARBOR_MODEL || TOKENHARBOR_MODELS[0]).trim();

async function startServer() {
  const app = express();
  app.use('/mcp', express.json({ limit: '8mb' }));
  app.use(
    '/mcp',
    (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (!err || typeof err !== 'object') return next();
      const e = err as { status?: number; type?: string };
      res.setHeader('Cache-Control', 'no-store');
      if (e.type === 'entity.too.large' || e.status === 413) {
        res.status(413).json({
          jsonrpc: '2.0',
          error: { code: -32600, message: 'MCP request body exceeds 8 MB limit.' },
          id: null,
        });
        return;
      }
      if (e.status === 400 || e.type === 'entity.parse.failed') {
        res.status(400).json({
          jsonrpc: '2.0',
          error: { code: -32700, message: 'Parse error: invalid JSON payload.' },
          id: null,
        });
        return;
      }
      next(err);
    }
  );
  app.use(express.json({ limit: '6mb' }));

  // SSRF guard: a caller-supplied provider base must never reach loopback,
  // RFC1918, link-local/metadata, or *.internal hosts. Local dev endpoints
  // (Ollama etc.) stay available only behind ALLOW_LOCAL_PROVIDERS=1.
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

  const assertProviderHostAllowed = (parsed: URL): void => {
    const allowLocal = process.env.ALLOW_LOCAL_PROVIDERS === '1';
    if (isPrivateHost(parsed.hostname) && !allowLocal) {
      throw new Error('Provider base URL must be a public https endpoint.');
    }
    if (parsed.protocol !== 'https:' && !allowLocal) {
      throw new Error('Provider base URL must use https.');
    }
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
    assertProviderHostAllowed(parsed);
    return parsed.toString().replace(/\/+$/, '').replace(/\/(chat\/completions|completions|models)$/, '');
  };

  const isTokenHarborBase = (rawUrl: string): boolean => {
    try {
      const host = new URL(rawUrl).hostname.toLowerCase();
      return host === 'tokenharbor.ai' || host.endsWith('.tokenharbor.ai');
    } catch {
      return false;
    }
  };

  type ChatMessage = { role: string; content: unknown };

  type ChatOut =
    | { ok: true; status: 200; text: string; error: '' }
    | { ok: false; status: number; text: ''; error: string }
    | { ok: true; status: 200; text: undefined; error: ''; streamBody: any };

  const chatOpenAiCompatible = async (
    baseUrl: string,
    apiKey: string,
    model: string,
    messages: ChatMessage[],
    stream = false
  ): Promise<ChatOut> => {
    const cleanBase = normalizeOpenAiBase(baseUrl);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Videen-Studio/1.0',
    };
    if (apiKey && apiKey.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;
    const payloadBody = JSON.stringify({
      model: model.trim(),
      messages,
      temperature: 0.25,
      ...(stream ? { stream: true } : {}),
    });

    const sendChat = async (base: string) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 120000);
      try {
        const upstream = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers,
          body: payloadBody,
          signal: ctrl.signal,
        });
        if (stream && upstream.ok && upstream.body) {
          return { upstream, rawText: '', data: {} as Record<string, unknown>, aborted: false };
        }
        const rawText = await upstream.text();
        let data: Record<string, unknown> = {};
        try {
          data = JSON.parse(rawText);
        } catch {}
        return { upstream, rawText, data, aborted: false };
      } catch (err: unknown) {
        const e = err as { name?: string; message?: string };
        if (e?.name === 'AbortError' || /abort/i.test(e?.message || '')) {
          return { upstream: null, rawText: '', data: {}, aborted: true };
        }
        throw err;
      } finally {
        clearTimeout(timer);
      }
    };

    let chatRes = await sendChat(cleanBase);
    if (!chatRes.aborted && chatRes.upstream && chatRes.upstream.status === 404 && !/\/v\d+$/i.test(cleanBase)) {
      const v1Res = await sendChat(`${cleanBase}/v1`);
      if (v1Res.aborted || (v1Res.upstream && (v1Res.upstream.ok || v1Res.upstream.status !== 404))) {
        chatRes = v1Res;
      }
    }

    if (chatRes.aborted || !chatRes.upstream) {
      return {
        ok: false,
        status: 504,
        text: '',
        error: 'AI provider timed out waiting for a response. Retry or try a faster model.',
      };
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
      return { ok: true, status: 200, text: undefined, error: '', streamBody: chatRes.upstream.body };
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

  // Never echo upstream bodies to clients: they turn blind SSRF into a
  // readable oracle. Status-only messages; detail stays in server logs.
  const extractProviderError = (_json: Record<string, unknown>, _rawText: string, status: number): string => {
    if (status === 402) return '402 Payment Required — check credits or pick another model.';
    if (status === 401 || status === 403) return 'Provider refused the API key (check the key).';
    if (status === 404) return 'Provider endpoint or model not found (404).';
    if (status === 429) return 'Provider rate limit (429) — wait a moment and retry.';
    return `Provider returned HTTP ${status}`;
  };

  const extractModelIds = (json: unknown): string[] => {
    const obj = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
    const rawList = Array.isArray(obj?.data)
      ? obj.data
      : Array.isArray(obj?.models)
      ? obj.models
      : Array.isArray(json)
      ? (json as unknown[])
      : [];

    const ids = rawList
      .map((m) => {
        if (typeof m === 'string') return m;
        if (m && typeof m === 'object') {
          const item = m as { id?: unknown; name?: unknown };
          if (typeof item.id === 'string') return item.id;
          if (typeof item.name === 'string') return item.name;
        }
        return '';
      })
      .filter(Boolean);

    return Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b));
  };

  app.post('/api/provider/models', async (req, res) => {
    try {
      const { baseUrl, apiKey } = (req.body || {}) as {
        baseUrl?: string;
        apiKey?: string;
      };
      const cleanBase = normalizeOpenAiBase(baseUrl || '');
      const userKey = typeof apiKey === 'string' ? apiKey.trim() : '';
      const effectiveKey = userKey || (isTokenHarborBase(cleanBase) ? TOKENHARBOR_API_KEY : '');

      const attemptFetch = async (targetBase: string, includeAuth: boolean) => {
        const headers: Record<string, string> = {
          Accept: 'application/json',
          'User-Agent': 'Videen-Studio/1.0',
        };
        if (includeAuth && effectiveKey) {
          headers.Authorization = `Bearer ${effectiveKey}`;
        }
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 12000);
        const upstream = await fetch(`${targetBase}/models`, { headers, signal: ctrl.signal }).finally(() =>
          clearTimeout(timer)
        );
        const rawText = await upstream.text();
        let json: Record<string, unknown> = {};
        try {
          json = JSON.parse(rawText);
        } catch {}
        return { upstream, rawText, json };
      };

      let targetBase = cleanBase;
      let result = await attemptFetch(targetBase, Boolean(effectiveKey));

      // If caller omitted /v1 (e.g. https://api.deepseek.com), try /v1/models on 404
      if (result.upstream.status === 404 && !/\/v\d+$/i.test(cleanBase)) {
        const v1Base = `${cleanBase}/v1`;
        const v1Res = await attemptFetch(v1Base, Boolean(effectiveKey));
        if (v1Res.upstream.ok || v1Res.upstream.status !== 404) {
          targetBase = v1Base;
          result = v1Res;
        }
      }

      // Many OpenAI-compatible gateways (e.g. OpenRouter) return 401/402/403 on /models
      // for keys with $0 balance even though /models itself is a public catalog without auth.
      if (!result.upstream.ok && [401, 402, 403].includes(result.upstream.status) && effectiveKey) {
        const publicRes = await attemptFetch(targetBase, false);
        if (publicRes.upstream.ok) {
          const publicModels = extractModelIds(publicRes.json);
          if (publicModels.length > 0) {
            res.json({ models: publicModels });
            return;
          }
        }
      }

      if (!result.upstream.ok) {
        const detail = extractProviderError(result.json, result.rawText, result.upstream.status);
        const msg =
          result.upstream.status === 402
            ? `402 Payment Required from provider (${detail}). Add credits/check billing or pick/type a model ID manually.`
            : detail;
        res.status(result.upstream.status).json({ error: msg });
        return;
      }

      let unique = extractModelIds(result.json);
      if (isTokenHarborBase(cleanBase) && unique.length === 0) unique = [...TOKENHARBOR_MODELS];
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
      const { prompt, messages: incomingRaw, imageDataUrl, systemInstruction, customProvider, stream } = (req.body || {}) as {
        prompt?: string;
        messages?: ChatMessage[];
        imageDataUrl?: string | null;
        systemInstruction?: string;
        stream?: boolean;
        customProvider?: { baseUrl?: string; apiKey?: string; model?: string } | null;
      };

      const wantStream = stream === true;
      const incoming: ChatMessage[] = Array.isArray(incomingRaw)
        ? incomingRaw.filter((m) => m && typeof m.role === 'string')
        : [];
      const lastUser = [...incoming].reverse().find((m) => m.role === 'user');
      const lastUserText = typeof lastUser?.content === 'string' ? lastUser.content.trim() : '';
      const effectivePrompt =
        typeof prompt === 'string' && prompt.trim() ? prompt.trim() : lastUserText;

      if (!effectivePrompt && !incoming.length) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }

      let messages: ChatMessage[];
      if (incoming.length) {
        messages = incoming.map((m) => {
          if (m.role === 'user' && m === lastUser && typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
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
      } else {
        messages = [];
        if (typeof systemInstruction === 'string' && systemInstruction.trim()) {
          messages.push({ role: 'system', content: systemInstruction.trim() });
        }
        if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
          messages.push({
            role: 'user',
            content: [
              { type: 'text', text: effectivePrompt },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          });
        } else {
          messages.push({ role: 'user', content: effectivePrompt });
        }
      }

      let provider:
        | { base: string; key: string; model: string; isServerDefault: boolean }
        | undefined;

      if (customProvider?.baseUrl && customProvider?.model) {
        let base: string;
        try {
          base = normalizeOpenAiBase(customProvider.baseUrl);
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : 'Invalid provider base URL.' });
          return;
        }
        const userKey = (customProvider.apiKey || '').trim();
        const key = userKey || (isTokenHarborBase(base) ? TOKENHARBOR_API_KEY : '');
        provider = { base, key, model: customProvider.model.trim(), isServerDefault: false };
      } else if (TOKENHARBOR_API_KEY) {
        provider = {
          base: TOKENHARBOR_BASE_URL,
          key: TOKENHARBOR_API_KEY,
          model: TOKENHARBOR_MODEL,
          isServerDefault: true,
        };
      }

      if (provider && provider.key) {
        const out = await chatOpenAiCompatible(provider.base, provider.key, provider.model, messages, wantStream);
        if (out.ok && 'streamBody' in out && out.streamBody) {
          res.setHeader('Content-Type', 'text/event-stream');
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Connection', 'keep-alive');
          const reader = out.streamBody.getReader();
          const pump = async () => {
            try {
              for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                res.write(value);
              }
            } catch {}
            res.end();
          };
          pump();
          return;
        }
        if (out.ok) {
          res.json({ text: out.text });
          return;
        }
        // Server-default Token Harbor failures fall back to Gemini when configured.
        if (!provider.isServerDefault || !process.env.GEMINI_API_KEY) {
          res.status(out.status).json({ error: out.error });
          return;
        }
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

      const parseDataUrl = (url: string): { mimeType: string; data: string } | null => {
        const commaIdx = url.indexOf(',');
        if (!url.startsWith('data:image/') || commaIdx < 0) return null;
        const m = /^data:([^;,]+)/.exec(url);
        return { mimeType: m?.[1] || 'image/jpeg', data: url.slice(commaIdx + 1) };
      };

      const gemContents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];
      let hasInlineImage = false;
      for (const m of messages) {
        if (m.role === 'system') continue;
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
        if (parts.length) {
          gemContents.push({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts,
          });
        }
      }

      const topImg = typeof imageDataUrl === 'string' ? parseDataUrl(imageDataUrl) : null;
      if (!gemContents.length) {
        const parts: Array<Record<string, unknown>> = [];
        if (topImg) parts.push({ inlineData: topImg });
        if (effectivePrompt) parts.push({ text: effectivePrompt });
        gemContents.push({ role: 'user', parts });
      } else if (topImg && !hasInlineImage) {
        const lastUserTurn = [...gemContents].reverse().find((c) => c.role === 'user');
        if (lastUserTurn) {
          lastUserTurn.parts.unshift({ inlineData: topImg });
        }
      }

      const geminiModel = (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim();

      if (wantStream) {
        const streamRes = await ai.models.generateContentStream({
          model: geminiModel,
          contents: gemContents,
          config: {
            ...(typeof systemInstruction === 'string' && systemInstruction.trim()
              ? { systemInstruction: systemInstruction.trim() }
              : {}),
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          },
        });
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        for await (const chunk of streamRes) {
          const txt = chunk.text || '';
          if (txt) {
            const payload = JSON.stringify({
              choices: [{ delta: { content: txt } }],
            });
            res.write(`data: ${payload}\n\n`);
          }
        }
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }

      const response = await ai.models.generateContent({
        model: geminiModel,
        contents: gemContents,
        config: {
          ...(typeof systemInstruction === 'string' && systemInstruction.trim()
            ? { systemInstruction: systemInstruction.trim() }
            : {}),
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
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

  const sha256Digest = (value: string): Buffer =>
    crypto.createHash('sha256').update(value, 'utf8').digest();

  const isLoopbackHostname = (rawHost: string): boolean => {
    const h = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
    return h === '127.0.0.1' || h === 'localhost' || h === '::1';
  };

  const isDirectLoopback = (req: express.Request): boolean => {
    if (req.headers['x-forwarded-for'] || req.headers.forwarded || req.headers['x-real-ip']) {
      return false;
    }
    const addr = req.socket?.remoteAddress || '';
    if (addr !== '127.0.0.1' && addr !== '::1' && addr !== '::ffff:127.0.0.1') {
      return false;
    }
    // Reject DNS-rebinding Host headers and cross-origin browser requests.
    const hostHeader = req.headers.host;
    if (hostHeader) {
      try {
        const parsedHost = new URL(`http://${hostHeader}`).hostname;
        if (!isLoopbackHostname(parsedHost)) return false;
      } catch {
        return false;
      }
    }
    const originHeader = req.headers.origin;
    if (originHeader) {
      try {
        const parsedOrigin = new URL(originHeader).hostname;
        if (!isLoopbackHostname(parsedOrigin)) return false;
      } catch {
        return false;
      }
    }
    return true;
  };

  const verifyMcpAuth = (req: express.Request, res: express.Response): boolean => {
    const expected = (process.env.MCP_AUTH_TOKEN || '').trim();
    if (!expected) {
      if (process.env.NODE_ENV !== 'production' && isDirectLoopback(req)) {
        return true;
      }
      res.status(503).json({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'MCP endpoint requires MCP_AUTH_TOKEN to be configured on the server.',
        },
        id: null,
      });
      return false;
    }

    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.setHeader('WWW-Authenticate', 'Bearer');
      res.status(401).json({
        jsonrpc: '2.0',
        error: { code: -32001, message: 'Missing Bearer token.' },
        id: null,
      });
      return false;
    }

    const provided = match[1].trim();
    const ok = crypto.timingSafeEqual(sha256Digest(provided), sha256Digest(expected));
    if (!ok) {
      res.setHeader('WWW-Authenticate', 'Bearer');
      res.status(401).json({
        jsonrpc: '2.0',
        error: { code: -32001, message: 'Invalid Bearer token.' },
        id: null,
      });
      return false;
    }
    return true;
  };

  app.post('/mcp', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyMcpAuth(req, res)) return;

    let mcpServer: McpServer | null = null;
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on('close', () => {
      void transport.close().catch(() => {});
      void mcpServer?.close().catch(() => {});
    });

    try {
      const createVideenMcpServer = await loadCreateVideenMcpServer();
      mcpServer = createVideenMcpServer();
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('MCP request error:', err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal MCP server error.' },
          id: null,
        });
      }
    }
  });

  app.get('/mcp', (_req, res) => {
    res.setHeader('Allow', 'POST');
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed. Use POST /mcp.' },
      id: null,
    });
  });

  app.delete('/mcp', (_req, res) => {
    res.setHeader('Allow', 'POST');
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed. Stateless MCP sessions do not support DELETE.' },
      id: null,
    });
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
    console.log(`Videen listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
