import type {
  AudioSource,
  SpeechLanguage,
  TranscriptWord,
  TranscriptionResult,
  Whistle,
} from 'cactus-needle';
import type { CaptionItem, TranscriptWordItem } from '../types/studio';

export interface DownloadProgress {
  loaded: number;
  total?: number;
  percentage?: number;
}

export type WhistleDownloadStatus = 'idle' | 'checking' | 'downloading' | 'cached' | 'error';

export interface WhistleModelState {
  status: WhistleDownloadStatus;
  progress: number;
  loaded: number;
  total?: number;
  error?: string;
}

const CACHE_NAME = 'videen-whistle-v1';
const CACTUS_CACHE_PREFIX = 'cactus-needle-';
const MAX_CHUNK_SEC = 28;
const CHUNK_OVERLAP_SEC = 1.5;

let whistlePromise: Promise<Whistle> | null = null;
let modelState: WhistleModelState = { status: 'idle', progress: 0, loaded: 0 };
const stateListeners = new Set<(s: WhistleModelState) => void>();
let cacheProbeStarted = false;

async function probeWhistleCache(): Promise<void> {
  if (cacheProbeStarted || typeof caches === 'undefined' || modelState.status !== 'idle') return;
  cacheProbeStarted = true;
  try {
    const keys = await caches.keys();
    for (const k of keys) {
      if (!k.startsWith(CACTUS_CACHE_PREFIX)) continue;
      const cache = await caches.open(k);
      const reqs = await cache.keys();
      if (reqs.some((r) => /whistle|\.cact/i.test(r.url))) {
        if (modelState.status === 'idle') setModelState({ status: 'cached', progress: 100 });
        return;
      }
    }
  } catch {}
}

export function getWhistleModelState(): WhistleModelState {
  void probeWhistleCache();
  return modelState;
}

export function subscribeWhistleModelState(fn: (s: WhistleModelState) => void): () => void {
  stateListeners.add(fn);
  void probeWhistleCache();
  return () => stateListeners.delete(fn);
}

function setModelState(next: Partial<WhistleModelState>) {
  modelState = { ...modelState, ...next };
  stateListeners.forEach((fn) => {
    try {
      fn(modelState);
    } catch {}
  });
}

export function downloadPercent(p: DownloadProgress): number {
  if (p.percentage != null) return Math.round(p.percentage);
  if (p.total && p.total > 0) return Math.round((p.loaded / p.total) * 100);
  return 0;
}

async function getWhistle(onProgress?: (p: DownloadProgress) => void): Promise<Whistle> {
  if (!whistlePromise) {
    setModelState({ status: 'checking', progress: 0, loaded: 0, error: undefined });
    whistlePromise = import('cactus-needle/browser')
      .then((m) =>
        m.createWhistle({
          cache: true,
          onDownloadProgress: (p: DownloadProgress) => {
            const pct = downloadPercent(p);
            setModelState({
              status: pct >= 100 ? 'cached' : 'downloading',
              progress: pct,
              loaded: p.loaded,
              total: p.total,
            });
            onProgress?.(p);
          },
        })
      )
      .then((w) => {
        if (modelState.status !== 'cached') setModelState({ status: 'cached', progress: 100 });
        return w;
      })
      .catch((e) => {
        whistlePromise = null;
        setModelState({ status: 'error', error: (e as Error)?.message || 'Whistle model failed to load' });
        throw e;
      });
  }
  return whistlePromise;
}

export async function downloadWhistleModel(onProgress?: (p: DownloadProgress) => void): Promise<Whistle> {
  return getWhistle(onProgress);
}

export function clearWhistleCache(): void {
  whistlePromise = null;
  cacheProbeStarted = true;
  setModelState({ status: 'idle', progress: 0, loaded: 0, error: undefined });
  if (typeof caches !== 'undefined') {
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k === CACHE_NAME || k.startsWith(CACTUS_CACHE_PREFIX))
            .map((k) => caches.delete(k))
        )
      )
      .catch(() => {});
  }
}

export function audioBufferToPcm16k(buf: AudioBuffer): Float32Array {
  if (buf.sampleRate === 16000 && buf.numberOfChannels === 1) return buf.getChannelData(0);
  const len = Math.max(1, Math.ceil(buf.duration * 16000));
  const out = new Float32Array(len);
  const ratio = buf.sampleRate / 16000;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const src = Math.min(data.length - 1, Math.floor(i * ratio));
      out[i] += data[src] / buf.numberOfChannels;
    }
  }
  return out;
}

async function decodeToPcm16k(blob: Blob): Promise<Float32Array | null> {
  if (typeof AudioContext !== 'undefined') {
    const ctx = new AudioContext({ sampleRate: 16000 });
    try {
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      if (buf?.duration > 0) return audioBufferToPcm16k(buf);
    } catch {
    } finally {
      ctx.close().catch(() => {});
    }
  }
  // Mediabunny fallback for MKV/MOV/containers Web Audio cannot demux directly
  try {
    const { decodeAudioTrack } = await import('./mediabunnyMedia');
    const mbBuf = await decodeAudioTrack(blob);
    if (mbBuf && mbBuf.duration > 0) return audioBufferToPcm16k(mbBuf);
  } catch {}
  return null;
}

export async function transcribeAudioWithTimestamps(
  audio: AudioSource,
  options?: {
    language?: SpeechLanguage;
    predecoded?: AudioBuffer;
    onProgress?: (pct: number) => void;
    /** 'download' while the 17MB model arrives (0-50%), then 'inference' (50-100%). */
    onPhase?: (phase: 'download' | 'inference') => void;
  }
): Promise<Omit<TranscriptionResult, 'words'> & { words: TranscriptWordItem[] }> {
  // Model download is the first half of the wait on a fresh device; surface
  // it via the shared model-state subscription (not getWhistle's first-caller
  // callback, which a concurrent downloadWhistleModel() would steal).
  const unsub = subscribeWhistleModelState((s) => {
    if (s.status === 'downloading' || s.status === 'checking') {
      options?.onPhase?.('download');
      options?.onProgress?.(Math.min(50, Math.round(s.progress / 2)));
    }
  });
  let whistle: Whistle;
  try {
    whistle = await getWhistle();
  } finally {
    unsub();
  }
  options?.onPhase?.('inference');

  const pcm = options?.predecoded
    ? audioBufferToPcm16k(options.predecoded)
    : typeof Blob !== 'undefined' && audio instanceof Blob
      ? await decodeToPcm16k(audio).catch(() => null)
      : null;

  if (pcm) {
    const totalSec = pcm.length / 16000;
    const allWords: TranscriptWordItem[] = [];
    const texts: string[] = [];
    let language: SpeechLanguage | '' = '';
    if (totalSec <= MAX_CHUNK_SEC) {
      const res = await whistle.transcribe(
        { samples: pcm, sampleRate: 16000 },
        { language: options?.language, wordTimestamps: true }
      );
      language = res.language;
      texts.push(res.text);
      (res.words || []).forEach((w: TranscriptWord) =>
        allWords.push({ word: w.word, start: w.start, end: w.end, probability: w.probability })
      );
      options?.onProgress?.(100);
    } else {
      const step = MAX_CHUNK_SEC - CHUNK_OVERLAP_SEC;
      const starts: number[] = [];
      for (let s = 0; s < totalSec; s += step) starts.push(s);
      for (let i = 0; i < starts.length; i++) {
        const startSec = starts[i];
        const from = Math.floor(startSec * 16000);
        const to = Math.min(pcm.length, Math.floor((startSec + MAX_CHUNK_SEC) * 16000));
        const slice = pcm.slice(from, to);
        const res = await whistle.transcribe(
          { samples: slice, sampleRate: 16000 },
          { language: options?.language, wordTimestamps: true }
        );
        if (!language) language = res.language;
        texts.push(res.text);
        (res.words || []).forEach((w: TranscriptWord) => {
          const ws = w.start + startSec;
          const we = w.end + startSec;
          if (i > 0 && ws < startSec + CHUNK_OVERLAP_SEC) return;
          allWords.push({ word: w.word, start: Number(ws.toFixed(3)), end: Number(we.toFixed(3)), probability: w.probability });
        });
        options?.onProgress?.(50 + Math.round((((i + 1) / starts.length) * 100) / 2));
      }
    }
    allWords.sort((a, b) => a.start - b.start);
    return {
      text: texts.join(' ').replace(/\s+/g, ' ').trim(),
      language,
      durationInSeconds: totalSec,
      words: allWords,
      timeToFirstTokenMs: 0,
      tokensPerSecond: 0,
    };
  }

  const res = await whistle.transcribe(audio, { language: options?.language, wordTimestamps: true });
  options?.onProgress?.(100);
  return {
    ...res,
    words: (res.words || []).map((w: TranscriptWord) => ({
      word: w.word,
      start: w.start,
      end: w.end,
      probability: w.probability,
    })),
  };
}

export function wordsToCaptionItems(words: TranscriptWordItem[], maxWordsPerLine = 5): CaptionItem[] {
  const items: CaptionItem[] = [];
  for (let i = 0; i < words.length; i += maxWordsPerLine) {
    const chunk = words.slice(i, i + maxWordsPerLine);
    if (!chunk.length) continue;
    items.push({
      id: `cap_${Date.now()}_${i}`,
      start: Number(chunk[0].start.toFixed(2)),
      end: Number(chunk[chunk.length - 1].end.toFixed(2)),
      text: chunk.map((w) => w.word.trim()).join(' '),
    });
  }
  return items;
}
