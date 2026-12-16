import type { AssetMeta, CustomAnimDef, CustomFxDef, CustomTransDef, Project, Track } from '../types/studio';
import { getAudioCtx, mixProjectAudioOffline } from './audio';
import { idbGetAsset } from './idb';
import { audioBufferToWavBlob } from './muxers';
import { MbMP4Muxer, MbWebMMuxer, canStreamToDisk, pickSaveWritable } from './mediabunnyMuxers';
import { RATIOS, computeTimeline, drawSceneFrame } from './renderer';

function hasAnyProjectAudio(project: Project): boolean {
  if (project.audio.voice && !project.audio.voice.muted && (project.audio.voice.vol ?? 1) > 0.01) return true;
  if (project.audio.bgm && !project.audio.bgm.muted && (project.audio.bgm.vol ?? 0.2) > 0.01) return true;
  return project.tracks.some((t) => t.type === 'video' && !t.audioMuted && (t.vol ?? 0) > 0.01);
}

export interface ExportOptions {
  format: 'auto' | 'mp4' | 'webm';
  quality: 'high' | 'balanced' | 'compact';
  res: '720p' | '1080p';
  fps: 24 | 30;
}

export interface ExportProgress {
  pct: number;
  status: string;
}

function getH264Candidates(w: number, h: number): string[] {
  const px = w * h;
  if (px > 1000000) {
    // 1080p+ needs H.264 Level 4.0+ (Level 3.0/3.1 fails strict encoders)
    return [
      'avc1.64002a',
      'avc1.640028',
      'avc1.4d002a',
      'avc1.4d0028',
      'avc1.420028',
      'avc1.4d001f',
      'avc1.42001f',
      'avc1.42E01E',
    ];
  }
  return [
    'avc1.640020',
    'avc1.4d0020',
    'avc1.4d001f',
    'avc1.42001f',
    'avc1.42E01E',
    'avc1.640028',
    'avc1.4d0028',
    'avc1.420028',
  ];
}

export async function probeVideoConfig(
  codecs: string[],
  w: number,
  h: number,
  fps: number,
  br: number,
  preferQuality = false
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const modes: ReadonlyArray<'quality' | 'realtime'> = preferQuality
    ? ['quality', 'realtime']
    : ['realtime', 'quality'];
  for (const codec of codecs) {
    for (const latencyMode of modes) {
      try {
        const cfg: VideoEncoderConfig = {
          codec,
          width: w,
          height: h,
          bitrate: br,
          framerate: fps,
          latencyMode,
        };
        if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg;
      } catch {}
    }
  }
  return null;
}

export async function probeAudioConfig(
  codecs: string[],
  sampleRate = 48000,
  numberOfChannels = 2
): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const codec of codecs) {
    try {
      const cfg: AudioEncoderConfig & { aac?: { format: string } } = {
        codec,
        sampleRate,
        numberOfChannels,
        bitrate: 128000,
      };
      if (codec.startsWith('mp4a')) cfg.aac = { format: 'aac' };
      if ((await AudioEncoder.isConfigSupported(cfg)).supported) return cfg;
    } catch {}
  }
  return null;
}

function createMediaResources(
  assetMetaMap: Map<string, AssetMeta>,
  videoUrlCache: Map<string, string>,
  seekTimeoutMs = 380
) {
  const videoEls = new Map<string, HTMLVideoElement>();
  const ownedUrls: string[] = [];
  const bitmapCache = new Map<string, ImageBitmap>();

  const loadVideoEl = async (id: string): Promise<HTMLVideoElement | null> => {
    let el = videoEls.get(id);
    if (el) return el;

    let url = videoUrlCache.get(id);
    if (!url) {
      const rec = await idbGetAsset(id);
      if (!rec) return null;
      url = URL.createObjectURL(rec.blob);
      ownedUrls.push(url);
    }

    el = document.createElement('video');
    el.muted = true;
    el.playsInline = true;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.src = url;
    el.load();

    await new Promise<void>((resolve) => {
      if (el!.readyState >= 2) {
        resolve();
        return;
      }
      const timer = window.setTimeout(cleanup, 3500);
      function onReady() {
        cleanup();
      }
      function cleanup() {
        window.clearTimeout(timer);
        el!.removeEventListener('loadeddata', onReady);
        el!.removeEventListener('canplay', onReady);
        el!.removeEventListener('error', onReady);
        resolve();
      }
      el!.addEventListener('loadeddata', onReady, { once: true });
      el!.addEventListener('canplay', onReady, { once: true });
      el!.addEventListener('error', onReady, { once: true });
    });

    videoEls.set(id, el);
    return el;
  };

  const seekVideoExact = async (id: string, sec: number) => {
    const el = await loadVideoEl(id);
    if (!el) return null;
    const maxSec = Number.isFinite(el.duration) && el.duration > 0 ? el.duration - 0.02 : 60;
    const target = Math.max(0, Math.min(maxSec, sec));
    if (Math.abs((el.currentTime || 0) - target) > 0.01 || el.readyState < 2) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(done, seekTimeoutMs);
        function done() {
          window.clearTimeout(timer);
          el!.removeEventListener('seeked', done);
          resolve();
        }
        el!.addEventListener('seeked', done, { once: true });
        try {
          el!.currentTime = target;
        } catch {
          done();
        }
      });
    }
    const m = assetMetaMap.get(id);
    return el.readyState >= 2
      ? {
          el,
          w: m?.width || el.videoWidth || 720,
          h: m?.height || el.videoHeight || 1280,
        }
      : null;
  };

  const getDrawable = async (tr: Track, lt: number) => {
    if (tr.type === 'video' && tr.asset) {
      return await seekVideoExact(tr.asset, (tr.in || 0) + lt * (tr.speed || 1));
    }
    if (!tr.asset) return null;
    let bmp = bitmapCache.get(tr.asset);
    if (bmp) {
      // Touch LRU order
      bitmapCache.delete(tr.asset);
      bitmapCache.set(tr.asset, bmp);
    } else {
      const rec = await idbGetAsset(tr.asset);
      if (!rec) return null;
      bmp = await createImageBitmap(rec.blob);
      // Keep up to 4 decoded images cached so cross-clip transitions never re-decode every frame
      if (bitmapCache.size >= 4) {
        const oldestKey = bitmapCache.keys().next().value;
        if (oldestKey) {
          try {
            bitmapCache.get(oldestKey)?.close();
          } catch {}
          bitmapCache.delete(oldestKey);
        }
      }
      bitmapCache.set(tr.asset, bmp);
    }
    return { el: bmp, w: bmp.width, h: bmp.height };
  };

  const dispose = () => {
    for (const bmp of bitmapCache.values()) {
      try {
        bmp.close();
      } catch {}
    }
    bitmapCache.clear();
    for (const el of videoEls.values()) {
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {}
    }
    videoEls.clear();
    for (const u of ownedUrls) {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    }
    ownedUrls.length = 0;
  };

  return { getDrawable, dispose };
}

async function encodeAudioBuffer(
  aEnc: AudioEncoder,
  buf: AudioBuffer,
  onCheckErr: () => unknown
): Promise<void> {
  const totS = buf.length;
  const sr = buf.sampleRate;
  const ch = buf.numberOfChannels;
  for (let o = 0; o < totS; o += 1024) {
    const err = onCheckErr();
    if (err) throw err;
    while (aEnc.encodeQueueSize > 16) {
      await new Promise((r) => setTimeout(r, 2));
      const innerErr = onCheckErr();
      if (innerErr) throw innerErr;
    }
    const nf = Math.min(1024, totS - o);
    const pl = new Float32Array(nf * ch);
    for (let c = 0; c < ch; c++) {
      pl.set(buf.getChannelData(c).subarray(o, o + nf), c * nf);
    }
    const ad = new AudioData({
      format: 'f32-planar',
      sampleRate: sr,
      numberOfFrames: nf,
      numberOfChannels: ch,
      timestamp: Math.round((o / sr) * 1e6),
      data: pl,
    });
    aEnc.encode(ad);
    ad.close();
  }
}

const vttTime = (sec: number): string => {
  const s = Math.max(0, sec || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const secPart = s - h * 3600 - m * 60;
  const whole = Math.floor(secPart);
  const ms = Math.round((secPart - whole) * 1000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${p2(h)}:${p2(m)}:${p2(whole)}.${String(ms).padStart(3, '0')}`;
};

/** Build a WebVTT subtitle track from caption items (embedded, players can toggle it). */
export function captionsToVtt(items: Array<{ start: number; end: number; text: string }>): string {
  const cues = (items || [])
    .filter((c) => c && c.text && c.text.trim() && c.end > c.start)
    .sort((a, b) => a.start - b.start)
    .map((c, i) => `${i + 1}\n${vttTime(c.start)} --> ${vttTime(c.end)}\n${c.text.trim()}`);
  return cues.length ? `WEBVTT\n\n${cues.join('\n\n')}\n` : '';
}

export async function runVideoExport(params: {
  project: Project;
  fxVault: Record<string, CustomFxDef>;
  animVault?: Record<string, CustomAnimDef>;
  transVault?: Record<string, CustomTransDef>;
  assetMetaMap: Map<string, AssetMeta>;
  videoUrlCache: Map<string, string>;
  audioBufferCache: Map<string, AudioBuffer>;
  expVid?: HTMLVideoElement;
  options: ExportOptions;
  isCancelled: () => boolean;
  onProgress: (p: ExportProgress) => void;
  onNotify: (msg: string, err?: boolean) => void;
}): Promise<{ blob: Blob; ext: string; mime: string; width: number; height: number }> {
  const {
    project,
    fxVault,
    animVault = {},
    transVault = {},
    assetMetaMap,
    videoUrlCache,
    audioBufferCache,
    options,
    isCancelled,
    onProgress,
    onNotify,
  } = params;

  const { spans, total } = computeTimeline(project);
  if (!spans.length) throw new Error('Add clips before exporting.');

  try {
    await document.fonts?.ready;
  } catch {}

  let wl: { release: () => Promise<void> } | null = null;
  try {
    wl = (await navigator.wakeLock?.request?.('screen')) || null;
  } catch {}

  const media = createMediaResources(assetMetaMap, videoUrlCache);

  let lastProgressPct = -1;
  let lastProgressAt = 0;
  const emitProgress = (pct: number, status: string, force = false) => {
    const now = performance.now();
    if (!force && pct === lastProgressPct && now - lastProgressAt < 120) return;
    if (!force && now - lastProgressAt < 80 && pct < 99) return;
    lastProgressPct = pct;
    lastProgressAt = now;
    onProgress({ pct, status });
  };

  try {
    emitProgress(2, 'Preparing encoders...', true);
    const fps = options.fps;
    const mult = options.res === '1080p' ? 1.5 : 1;
    const [bw, bh] = RATIOS[project.meta.ratio || '9:16'];
    let outW = (Math.round(bw * mult) | 0) & ~1;
    let outH = (Math.round(bh * mult) | 0) & ~1;
    const baseBr =
      options.quality === 'high' ? 5800000 : options.quality === 'compact' ? 1800000 : 3400000;
    const br = Math.round(baseBr * (mult > 1 ? 1.65 : 1));

    const mixed = hasAnyProjectAudio(project)
      ? (emitProgress(5, 'Mixing audio...', true), await mixProjectAudioOffline(project, spans, total, audioBufferCache))
      : null;
    const aSr = mixed?.sampleRate || 48000;
    const aCh = mixed ? Math.min(2, mixed.numberOfChannels) : 2;

    let mode: 'mp4' | 'webm' | null = null;
    let vCfg: VideoEncoderConfig | null = null;
    let aCfg: AudioEncoderConfig | null = null;

    const preferQuality = options.quality === 'high';
    if (options.format === 'mp4' || options.format === 'auto') {
      vCfg = await probeVideoConfig(
        getH264Candidates(outW, outH),
        outW,
        outH,
        fps,
        br,
        preferQuality
      );
      if (!vCfg && mult > 1) {
        outW = bw;
        outH = bh;
        vCfg = await probeVideoConfig(
          getH264Candidates(outW, outH),
          outW,
          outH,
          fps,
          baseBr,
          preferQuality
        );
        if (vCfg) onNotify('Using 720p for device H.264 hardware encoder compatibility');
      }
      if (vCfg) {
        if (mixed) aCfg = await probeAudioConfig(['mp4a.40.2'], aSr, aCh);
        mode = 'mp4';
      }
    }

    if (!mode && (options.format === 'webm' || options.format === 'auto')) {
      vCfg = await probeVideoConfig(['vp09.00.10.08', 'vp8'], outW, outH, fps, br, preferQuality);
      if (vCfg) {
        if (mixed) aCfg = await probeAudioConfig(['opus'], aSr, aCh);
        mode = 'webm';
      }
    }

    const expC = document.createElement('canvas');
    expC.width = outW;
    expC.height = outH;
    const ectx = expC.getContext('2d', { alpha: false })!;
    const tailC = document.createElement('canvas');
    tailC.width = outW;
    tailC.height = outH;
    const tailCtx = tailC.getContext('2d', { alpha: false })!;

    let blob: Blob | null = null;
    let mime = 'video/mp4';
    let ext = 'mp4';

    if (mode && vCfg) {
      let vEnc: VideoEncoder | null = null;
      let aEnc: AudioEncoder | null = null;
      let mux: MbMP4Muxer | MbWebMMuxer | null = null;
      try {
        const isM = mode === 'mp4';
        mime = isM ? 'video/mp4' : 'video/webm';
        ext = isM ? 'mp4' : 'webm';
        const hasMuxAudio = Boolean(mixed && aCfg);
        // Stream straight to the user's chosen file when supported (keeps
        // large renders out of memory); otherwise the in-memory blob path.
        const suggested = `${(project.meta.title || 'videen').replace(/[^\w-]+/g, '_')}.${ext}`;
        const writable = canStreamToDisk() ? await pickSaveWritable(suggested) : null;
        if (writable) onNotify('Streaming your video straight to the file you picked…');
        mux = isM
          ? new MbMP4Muxer({
              width: outW,
              height: outH,
              vCodec: vCfg.codec,
              hasAudio: hasMuxAudio,
              sampleRate: aSr,
              channels: aCh,
              title: project.meta.title || undefined,
              subtitlesVtt: captionsToVtt(project.captions.items) || undefined,
              writable,
            })
          : new MbWebMMuxer({
              width: outW,
              height: outH,
              vCodec: vCfg.codec,
              hasAudio: hasMuxAudio,
              sampleRate: aSr,
              channels: aCh,
              title: project.meta.title || undefined,
              subtitlesVtt: captionsToVtt(project.captions.items) || undefined,
              writable,
            });
        const activeMux = mux;
        if (mixed && !aCfg) onNotify(`${ext.toUpperCase()} audio encoder unavailable; exporting silent`);

        let eEnc: unknown = null;
        vEnc = new VideoEncoder({
          output: (c, m) => {
            const b = new Uint8Array(c.byteLength);
            c.copyTo(b);
            activeMux.addVideoSample(
              b,
              c.timestamp,
              c.duration || Math.round(1e6 / fps),
              c.type === 'key',
              m?.decoderConfig?.description
            );
          },
          error: (e) => {
            eEnc = e;
          },
        });
        vEnc.configure(vCfg);

        if (mixed && aCfg) {
          aEnc = new AudioEncoder({
            output: (c, m) => {
              const b = new Uint8Array(c.byteLength);
              c.copyTo(b);
              activeMux.addAudioSample(b, c.timestamp, c.duration || 21333, m?.decoderConfig?.description);
            },
            error: (e) => {
              eEnc = e;
            },
          });
          aEnc.configure(aCfg);
          emitProgress(8, 'Encoding audio track...', true);
          await encodeAudioBuffer(aEnc, mixed, () => eEnc);
          if (eEnc) throw eEnc;
          await aEnc.flush();
          aEnc.close();
          aEnc = null;
        }

        const totF = Math.max(1, Math.ceil(total * fps));
        let lastI = -1;
        let tailI = -1;
        for (let f = 0; f < totF; f++) {
          if (isCancelled()) throw new Error('Export cancelled');
          if (eEnc) throw eEnc;
          const t = f / fps;
          const { curIndex } = await drawSceneFrame(
            ectx,
            project,
            fxVault,
            outW,
            outH,
            t,
            f,
            media.getDrawable,
            tailC,
            tailI,
            onNotify,
            false,
            animVault,
            transVault
          );
          if (curIndex !== lastI) {
            if (lastI >= 0) {
              tailCtx.drawImage(expC, 0, 0);
              tailI = lastI;
            }
            lastI = curIndex;
          }
          while (vEnc.encodeQueueSize > 6) {
            await new Promise((r) => setTimeout(r, 4));
            if (isCancelled()) throw new Error('Export cancelled');
            if (eEnc) throw eEnc;
          }
          const tsUs = Math.round((f * 1e6) / fps);
          const nextTsUs = Math.round(((f + 1) * 1e6) / fps);
          const vf = new VideoFrame(expC, {
            timestamp: tsUs,
            duration: Math.max(1, nextTsUs - tsUs),
          });
          vEnc.encode(vf, { keyFrame: f % (fps * 2) === 0 });
          vf.close();
          const pct = Math.min(98, 10 + Math.round(((f + 1) / totF) * 88));
          emitProgress(pct, `Rendering ${mode.toUpperCase()} (${f + 1}/${totF})`);
          if (f % 8 === 0) await new Promise((r) => setTimeout(r, 0));
        }

        emitProgress(99, 'Finalizing video file...', true);
        await vEnc.flush();
        vEnc.close();
        vEnc = null;
        if (eEnc) throw eEnc;
        const finished = await mux.finalizeBlob();
        if (finished) {
          blob = finished;
        } else {
          // Streamed straight to the chosen file — no in-memory copy exists.
          onNotify('Saved straight to your file — no download needed.');
          blob = new Blob([], { type: mime });
        }
      } catch (encErr: unknown) {
        try {
          if (vEnc && vEnc.state !== 'closed') vEnc.close();
        } catch {}
        try {
          if (aEnc && aEnc.state !== 'closed') aEnc.close();
        } catch {}
        try {
          await mux?.cancel();
        } catch {}
        if ((encErr as Error)?.message === 'Export cancelled') throw encErr;
        // Fall through cleanly to MediaRecorder if hardware WebCodecs failed mid-flight
        blob = null;
        onNotify('Switching to fallback recorder for this device');
      }
    }

    if (!blob) {
      if (typeof MediaRecorder === 'undefined') {
        throw new Error('Neither WebCodecs nor MediaRecorder is supported on this browser');
      }
      const mc =
        [
          'video/mp4',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ].find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const stream = expC.captureStream(0);
      const vidTrack = stream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      const canManualFrame = typeof vidTrack?.requestFrame === 'function';
      const fallbackStream = canManualFrame ? stream : expC.captureStream(fps);

      const actx = getAudioCtx();
      if (actx.state === 'suspended') await actx.resume();
      let aSrc: AudioBufferSourceNode | null = null;
      if (mixed) {
        const dst = actx.createMediaStreamDestination();
        aSrc = actx.createBufferSource();
        aSrc.buffer = mixed;
        aSrc.connect(dst);
        dst.stream.getAudioTracks().forEach((tr) => fallbackStream.addTrack(tr));
      }
      const rec = new MediaRecorder(
        fallbackStream,
        mc ? { mimeType: mc, videoBitsPerSecond: br } : {}
      );
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data?.size) chunks.push(e.data);
      };
      const dnP = new Promise<void>((r) => {
        rec.onstop = () => r();
      });
      rec.start(250);
      if (aSrc) aSrc.start();
      const t0 = performance.now();
      const frameMs = 1000 / fps;
      let lastI = -1;
      let tailI = -1;
      let f = 0;
      while (true) {
        if (isCancelled()) {
          rec.stop();
          try {
            aSrc?.stop();
          } catch {}
          throw new Error('Export cancelled');
        }
        const el = (performance.now() - t0) / 1000;
        if (el >= total) break;
        const { curIndex } = await drawSceneFrame(
          ectx,
          project,
          fxVault,
          outW,
          outH,
          el,
          f++,
          media.getDrawable,
          tailC,
          tailI,
          onNotify,
          false,
          animVault,
          transVault
        );
        if (canManualFrame) {
          try {
            vidTrack!.requestFrame!();
          } catch {}
        }
        if (curIndex !== lastI) {
          if (lastI >= 0) {
            tailCtx.drawImage(expC, 0, 0);
            tailI = lastI;
          }
          lastI = curIndex;
        }
        const pct = Math.min(99, Math.round((el / total) * 100));
        emitProgress(pct, `Recording ${el.toFixed(1)}s / ${total.toFixed(1)}s`);
        const nextFrameAt = t0 + f * frameMs;
        const waitMs = Math.max(4, Math.round(nextFrameAt - performance.now()));
        await new Promise((r) => setTimeout(r, waitMs));
      }
      rec.stop();
      try {
        aSrc?.stop();
      } catch {}
      await dnP;
      mime = rec.mimeType || 'video/webm';
      ext = mime.includes('mp4') ? 'mp4' : 'webm';
      blob = new Blob(chunks, { type: mime });
    }

    emitProgress(100, 'Done', true);
    return { blob, ext, mime, width: outW, height: outH };
  } finally {
    media.dispose();
    try {
      await wl?.release();
    } catch {}
  }
}

export async function exportCurrentFramePng(params: {
  project: Project;
  fxVault: Record<string, CustomFxDef>;
  animVault?: Record<string, CustomAnimDef>;
  transVault?: Record<string, CustomTransDef>;
  assetMetaMap: Map<string, AssetMeta>;
  videoUrlCache: Map<string, string>;
  expVid?: HTMLVideoElement;
  playhead: number;
  res: '720p' | '1080p';
}): Promise<Blob> {
  const { project, fxVault, animVault = {}, transVault = {}, assetMetaMap, videoUrlCache, playhead, res } = params;
  const m = res === '1080p' ? 1.5 : 1;
  const [bw, bh] = RATIOS[project.meta.ratio || '9:16'];
  const w = (Math.round(bw * m) | 0) & ~1;
  const h = (Math.round(bh * m) | 0) & ~1;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const media = createMediaResources(assetMetaMap, videoUrlCache);
  try {
    await document.fonts?.ready;
  } catch {}
  try {
    await drawSceneFrame(
      c.getContext('2d', { alpha: false })!,
      project,
      fxVault,
      w,
      h,
      playhead,
      Math.floor(playhead * 30),
      media.getDrawable,
      null,
      -1,
      undefined,
      false,
      animVault,
      transVault
    );
    return await new Promise((resolve, reject) => {
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG'))), 'image/png');
    });
  } finally {
    media.dispose();
  }
}

export async function exportProjectAudioWav(
  project: Project,
  audioBufferCache: Map<string, AudioBuffer>
): Promise<Blob> {
  const { spans, total } = computeTimeline(project);
  const buf = await mixProjectAudioOffline(project, spans, total, audioBufferCache);
  if (!buf) throw new Error('No audio tracks in project');
  return audioBufferToWavBlob(buf);
}

export async function renderSegmentPreview(params: {
  project: Project;
  fxVault: Record<string, CustomFxDef>;
  animVault?: Record<string, CustomAnimDef>;
  transVault?: Record<string, CustomTransDef>;
  assetMetaMap: Map<string, AssetMeta>;
  videoUrlCache: Map<string, string>;
  audioBufferCache: Map<string, AudioBuffer>;
  expVid?: HTMLVideoElement;
  startSec: number;
  endSec: number;
  onProgress?: (pct: number) => void;
}): Promise<{ videoUrl: string; poster: string; duration: number; width: number; height: number }> {
  const {
    project,
    fxVault,
    animVault = {},
    transVault = {},
    assetMetaMap,
    videoUrlCache,
    audioBufferCache,
    startSec,
    endSec,
    onProgress,
  } = params;

  const { spans, total } = computeTimeline(project);
  const s0 = Math.max(0, Math.min(total, startSec));
  const e0 = Math.max(s0 + 0.4, Math.min(total, endSec));
  const segDur = Math.max(0.4, e0 - s0);
  const fps = 24;

  const [bw, bh] = RATIOS[project.meta.ratio || '9:16'];
  const sc = Math.min(1, 420 / Math.max(bw, bh));
  const outW = Math.max(64, (Math.round(bw * sc) | 0) & ~1);
  const outH = Math.max(64, (Math.round(bh * sc) | 0) & ~1);
  const br = 1200000;

  const media = createMediaResources(assetMetaMap, videoUrlCache, 180);

  let lastPct = -1;
  const emitPct = (pct: number) => {
    if (pct !== lastPct) {
      lastPct = pct;
      onProgress?.(pct);
    }
  };

  try {
    try {
      await document.fonts?.ready;
    } catch {}

    const expC = document.createElement('canvas');
    expC.width = outW;
    expC.height = outH;
    const ectx = expC.getContext('2d', { alpha: false })!;
    const tailC = document.createElement('canvas');
    tailC.width = outW;
    tailC.height = outH;
    const tailCtx = tailC.getContext('2d', { alpha: false })!;

    let segAudio: AudioBuffer | null = null;
    if (hasAnyProjectAudio(project)) {
      try {
        const mixed = await mixProjectAudioOffline(project, spans, total, audioBufferCache);
        if (mixed) {
          const sr = mixed.sampleRate;
          const startIdx = Math.max(0, Math.floor(s0 * sr));
          const endIdx = Math.min(mixed.length, Math.ceil(e0 * sr));
          const len = Math.max(1, endIdx - startIdx);
          const slice = getAudioCtx().createBuffer(mixed.numberOfChannels, len, sr);
          for (let c = 0; c < mixed.numberOfChannels; c++) {
            slice.getChannelData(c).set(mixed.getChannelData(c).subarray(startIdx, startIdx + len));
          }
          segAudio = slice;
        }
      } catch {}
    }

    let mode: 'mp4' | 'webm' | null = null;
    let vCfg = await probeVideoConfig(getH264Candidates(outW, outH), outW, outH, fps, br);
    let aCfg: AudioEncoderConfig | null = null;
    const aSr = segAudio?.sampleRate || 48000;
    const aCh = segAudio ? Math.min(2, segAudio.numberOfChannels) : 2;
    if (vCfg) {
      if (segAudio) aCfg = await probeAudioConfig(['mp4a.40.2'], aSr, aCh);
      mode = 'mp4';
    } else {
      vCfg = await probeVideoConfig(['vp09.00.10.08', 'vp8'], outW, outH, fps, br);
      if (vCfg) {
        if (segAudio) aCfg = await probeAudioConfig(['opus'], aSr, aCh);
        mode = 'webm';
      }
    }

    let poster = '';
    const totF = Math.max(2, Math.ceil(segDur * fps));
    const posterFrame = Math.min(totF - 1, Math.floor(totF * 0.45));
    let blob: Blob | null = null;

    if (mode && vCfg) {
      let vEnc: VideoEncoder | null = null;
      let aEnc: AudioEncoder | null = null;
      try {
        const isM = mode === 'mp4';
        const hasMuxAudio = Boolean(segAudio && aCfg);
        const mux = isM
          ? new MbMP4Muxer({
              width: outW,
              height: outH,
              vCodec: vCfg.codec,
              hasAudio: hasMuxAudio,
              sampleRate: aSr,
              channels: aCh,
              title: project.meta.title || undefined,
              subtitlesVtt: captionsToVtt(project.captions.items) || undefined,
            })
          : new MbWebMMuxer({
              width: outW,
              height: outH,
              vCodec: vCfg.codec,
              hasAudio: hasMuxAudio,
              sampleRate: aSr,
              channels: aCh,
              title: project.meta.title || undefined,
              subtitlesVtt: captionsToVtt(project.captions.items) || undefined,
            });

        let eEnc: unknown = null;
        vEnc = new VideoEncoder({
          output: (c, m) => {
            const b = new Uint8Array(c.byteLength);
            c.copyTo(b);
            mux.addVideoSample(
              b,
              c.timestamp,
              c.duration || Math.round(1e6 / fps),
              c.type === 'key',
              m?.decoderConfig?.description
            );
          },
          error: (e) => {
            eEnc = e;
          },
        });
        vEnc.configure(vCfg);

        if (segAudio && aCfg) {
          aEnc = new AudioEncoder({
            output: (c, m) => {
              const b = new Uint8Array(c.byteLength);
              c.copyTo(b);
              mux.addAudioSample(b, c.timestamp, c.duration || 21333, m?.decoderConfig?.description);
            },
            error: (e) => {
              eEnc = e;
            },
          });
          aEnc.configure(aCfg);
          await encodeAudioBuffer(aEnc, segAudio, () => eEnc);
          if (eEnc) throw eEnc;
          await aEnc.flush();
          aEnc.close();
          aEnc = null;
        }

        let lastI = -1;
        let tailI = -1;
        for (let f = 0; f < totF; f++) {
          if (eEnc) throw eEnc;
          const relT = f / fps;
          const absT = s0 + relT;
          const { curIndex } = await drawSceneFrame(
            ectx,
            project,
            fxVault,
            outW,
            outH,
            absT,
            Math.floor(absT * fps),
            media.getDrawable,
            tailC,
            tailI,
            undefined,
            false,
            animVault,
            transVault
          );
          if (f === posterFrame || !poster) {
            try {
              poster = expC.toDataURL('image/jpeg', 0.78);
            } catch {}
          }
          if (curIndex !== lastI) {
            if (lastI >= 0) {
              tailCtx.drawImage(expC, 0, 0);
              tailI = lastI;
            }
            lastI = curIndex;
          }
          while (vEnc.encodeQueueSize > 3) {
            await new Promise((r) => setTimeout(r, 4));
            if (eEnc) throw eEnc;
          }
          const tsUs = Math.round((f * 1e6) / fps);
          const nextTsUs = Math.round(((f + 1) * 1e6) / fps);
          const vf = new VideoFrame(expC, {
            timestamp: tsUs,
            duration: Math.max(1, nextTsUs - tsUs),
          });
          vEnc.encode(vf, { keyFrame: f % fps === 0 });
          vf.close();
          emitPct(Math.min(95, Math.round(((f + 1) / totF) * 95)));
          if (f % 8 === 0) await new Promise((r) => setTimeout(r, 0));
        }
        await vEnc.flush();
        vEnc.close();
        vEnc = null;
        if (eEnc) throw eEnc;
        const finished = await mux.finalizeBlob();
        // Segment previews never stream to disk (no picker mid-chat), so a
        // null here just means "streamed" — treat as no preview blob.
        blob = finished;
      } catch {
        try {
          if (vEnc && vEnc.state !== 'closed') vEnc.close();
        } catch {}
        try {
          if (aEnc && aEnc.state !== 'closed') aEnc.close();
        } catch {}
        blob = null;
      }
    }

    if (!blob) {
      const mc =
        [
          'video/mp4',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ].find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const baseStream = expC.captureStream(0);
      const vidTrack = baseStream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      const canManualFrame = typeof vidTrack?.requestFrame === 'function';
      const stream = canManualFrame ? baseStream : expC.captureStream(fps);

      const rec = new MediaRecorder(stream, mc ? { mimeType: mc, videoBitsPerSecond: br } : {});
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data?.size) chunks.push(e.data);
      };
      const dnP = new Promise<void>((r) => {
        rec.onstop = () => r();
      });
      rec.start(200);
      const t0 = performance.now();
      const frameMs = 1000 / fps;
      let lastI = -1;
      let tailI = -1;
      let f = 0;
      while (true) {
        const el = (performance.now() - t0) / 1000;
        if (el >= segDur) break;
        const absT = s0 + el;
        const { curIndex } = await drawSceneFrame(
          ectx,
          project,
          fxVault,
          outW,
          outH,
          absT,
          f++,
          media.getDrawable,
          tailC,
          tailI,
          undefined,
          false,
          animVault,
          transVault
        );
        if (canManualFrame) {
          try {
            vidTrack!.requestFrame!();
          } catch {}
        }
        if (!poster || Math.abs(el - segDur * 0.45) < 0.08) {
          try {
            poster = expC.toDataURL('image/jpeg', 0.78);
          } catch {}
        }
        if (curIndex !== lastI) {
          if (lastI >= 0) {
            tailCtx.drawImage(expC, 0, 0);
            tailI = lastI;
          }
          lastI = curIndex;
        }
        emitPct(Math.min(95, Math.round((el / segDur) * 95)));
        const waitMs = Math.max(4, Math.round(t0 + f * frameMs - performance.now()));
        await new Promise((r) => setTimeout(r, waitMs));
      }
      rec.stop();
      await dnP;
      blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
    }

    emitPct(100);
    return {
      videoUrl: URL.createObjectURL(blob),
      poster,
      duration: segDur,
      width: outW,
      height: outH,
    };
  } finally {
    media.dispose();
  }
}
