import type { AssetMeta, CustomFxDef, Project, Track } from '../types/studio';
import { getAudioCtx, mixProjectAudioOffline } from './audio';
import { idbGetAsset } from './idb';
import { TinyMP4Muxer, TinyWebMMuxer, audioBufferToWavBlob } from './muxers';
import { RATIOS, computeTimeline, drawSceneFrame } from './renderer';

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

export async function probeVideoConfig(
  codecs: string[],
  w: number,
  h: number,
  fps: number,
  br: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of codecs) {
    for (const latencyMode of ['realtime', 'quality'] as const) {
      try {
        const cfg: VideoEncoderConfig = { codec, width: w, height: h, bitrate: br, framerate: fps, latencyMode };
        if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg;
      } catch {}
    }
  }
  return null;
}

export async function probeAudioConfig(codecs: string[]): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const codec of codecs) {
    try {
      const cfg: AudioEncoderConfig & { aac?: { format: string } } = {
        codec,
        sampleRate: 48000,
        numberOfChannels: 2,
        bitrate: 128000,
      };
      if (codec.startsWith('mp4a')) cfg.aac = { format: 'aac' };
      if ((await AudioEncoder.isConfigSupported(cfg)).supported) return cfg;
    } catch {}
  }
  return null;
}

export async function runVideoExport(params: {
  project: Project;
  fxVault: Record<string, CustomFxDef>;
  assetMetaMap: Map<string, AssetMeta>;
  videoUrlCache: Map<string, string>;
  audioBufferCache: Map<string, AudioBuffer>;
  expVid: HTMLVideoElement;
  options: ExportOptions;
  isCancelled: () => boolean;
  onProgress: (p: ExportProgress) => void;
  onNotify: (msg: string, err?: boolean) => void;
}): Promise<{ blob: Blob; ext: string; mime: string; width: number; height: number }> {
  const {
    project,
    fxVault,
    assetMetaMap,
    videoUrlCache,
    audioBufferCache,
    expVid,
    options,
    isCancelled,
    onProgress,
    onNotify,
  } = params;

  const { spans, total } = computeTimeline(project);
  if (!spans.length) throw new Error('Add clips before exporting.');

  try {
    await expVid.play();
    expVid.pause();
  } catch {}

  let expVidId: string | null = null;
  const seekExportVideoExact = async (id: string, sec: number) => {
    const u = videoUrlCache.get(id);
    if (!u) return null;
    if (expVidId !== id) {
      expVidId = id;
      expVid.src = u;
      expVid.load();
      await new Promise<void>((r) => {
        const t = setTimeout(r, 4000);
        expVid.onloadeddata = () => {
          clearTimeout(t);
          r();
        };
        expVid.onerror = () => {
          clearTimeout(t);
          r();
        };
      });
    }
    const cl = Math.max(0, Math.min((expVid.duration || 60) - 0.02, sec));
    if (Math.abs((expVid.currentTime || 0) - cl) > 0.004 || expVid.readyState < 2) {
      await new Promise<void>((r) => {
        const t = setTimeout(r, 450);
        const dn = () => {
          expVid.removeEventListener('seeked', dn);
          clearTimeout(t);
          r();
        };
        expVid.addEventListener('seeked', dn);
        try {
          expVid.currentTime = cl;
        } catch {
          dn();
        }
      });
    }
    const m = assetMetaMap.get(id);
    return expVid.readyState >= 2
      ? { el: expVid, w: m?.width || expVid.videoWidth || 720, h: m?.height || expVid.videoHeight || 1280 }
      : null;
  };

  let wl: { release: () => Promise<void> } | null = null;
  try {
    wl = (await navigator.wakeLock?.request?.('screen')) || null;
  } catch {}

  const full = new Map<string, ImageBitmap>();
  const clr = () => {
    for (const b of full.values()) {
      try {
        b.close();
      } catch {}
    }
    full.clear();
  };

  try {
    onProgress({ pct: 2, status: 'Probing hardware encoders...' });
    const fps = options.fps;
    const mult = options.res === '1080p' ? 1.5 : 1;
    const [bw, bh] = RATIOS[project.meta.ratio || '9:16'];
    let outW = (Math.round(bw * mult) | 0) & ~1;
    let outH = (Math.round(bh * mult) | 0) & ~1;
    const baseBr = options.quality === 'high' ? 5500000 : options.quality === 'compact' ? 1800000 : 3200000;
    const br = Math.round(baseBr * (mult > 1 ? 1.65 : 1));

    onProgress({ pct: 5, status: 'Mixing audio...' });
    const mixed = await mixProjectAudioOffline(project, spans, total, audioBufferCache);

    let mode: 'mp4' | 'webm' | null = null;
    let vCfg: VideoEncoderConfig | null = null;
    let aCfg: AudioEncoderConfig | null = null;

    if (options.format === 'mp4' || options.format === 'auto') {
      vCfg = await probeVideoConfig(
        ['avc1.42E01E', 'avc1.42001f', 'avc1.4d0028', 'avc1.640028'],
        outW,
        outH,
        fps,
        br
      );
      if (!vCfg && mult > 1) {
        outW = bw;
        outH = bh;
        vCfg = await probeVideoConfig(['avc1.42E01E', 'avc1.42001f'], outW, outH, fps, baseBr);
        if (vCfg) onNotify('Fallback to 720p for hardware H.264 compatibility');
      }
      if (vCfg) {
        if (mixed) aCfg = await probeAudioConfig(['mp4a.40.2']);
        mode = 'mp4';
      }
    }

    if (!mode && (options.format === 'webm' || options.format === 'auto')) {
      vCfg = await probeVideoConfig(['vp09.00.10.08', 'vp8'], outW, outH, fps, br);
      if (vCfg) {
        if (mixed) aCfg = await probeAudioConfig(['opus']);
        mode = 'webm';
      }
    }

    const expC = document.createElement('canvas');
    expC.width = outW;
    expC.height = outH;
    const ectx = expC.getContext('2d')!;
    const tailC = document.createElement('canvas');
    tailC.width = outW;
    tailC.height = outH;

    const getD = async (tr: Track, lt: number) => {
      if (tr.type === 'video' && tr.asset) {
        return await seekExportVideoExact(tr.asset, (tr.in || 0) + lt * (tr.speed || 1));
      }
      if (!tr.asset) return null;
      const rec = await idbGetAsset(tr.asset);
      if (!rec) return null;
      if (!full.has(tr.asset)) {
        clr();
        full.set(tr.asset, await createImageBitmap(rec.blob));
      }
      const b = full.get(tr.asset)!;
      return { el: b, w: b.width, h: b.height };
    };

    let blob: Blob;
    let mime = 'video/mp4';
    let ext = 'mp4';

    if (mode && vCfg) {
      const isM = mode === 'mp4';
      mime = isM ? 'video/mp4' : 'video/webm';
      ext = isM ? 'mp4' : 'webm';
      const mux = isM
        ? new TinyMP4Muxer({ width: outW, height: outH, hasAudio: Boolean(mixed && aCfg) })
        : new TinyWebMMuxer({
            width: outW,
            height: outH,
            vCodec: vCfg.codec.startsWith('vp8') ? 'V_VP8' : 'V_VP9',
            hasAudio: Boolean(mixed && aCfg),
          });
      if (mixed && !aCfg) onNotify(`${ext.toUpperCase()} audio encoder unavailable; exporting silent`);

      let eEnc: unknown = null;
      const vEnc = new VideoEncoder({
        output: (c, m) => {
          const b = new Uint8Array(c.byteLength);
          c.copyTo(b);
          mux.addVideoSample(b, c.timestamp, c.duration || Math.round(1e6 / fps), c.type === 'key', m?.decoderConfig?.description);
        },
        error: (e) => {
          eEnc = e;
        },
      });
      vEnc.configure(vCfg);

      if (mixed && aCfg) {
        const aEnc = new AudioEncoder({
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
        onProgress({ pct: 8, status: 'Encoding audio track...' });
        const totS = mixed.length;
        const sr = mixed.sampleRate;
        const ch = mixed.numberOfChannels;
        for (let o = 0; o < totS; o += 1024) {
          const nf = Math.min(1024, totS - o);
          const pl = new Float32Array(nf * ch);
          for (let c = 0; c < ch; c++) pl.set(mixed.getChannelData(c).subarray(o, o + nf), c * nf);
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
        await aEnc.flush();
        aEnc.close();
      }

      const totF = Math.max(1, Math.ceil(total * fps));
      let lastI = -1;
      let tailI = -1;
      for (let f = 0; f < totF; f++) {
        if (isCancelled()) throw new Error('Export cancelled');
        if (eEnc) throw eEnc;
        const t = f / fps;
        const { curIndex } = await drawSceneFrame(ectx, project, fxVault, outW, outH, t, f, getD, tailC, tailI, onNotify);
        if (curIndex !== lastI) {
          if (lastI >= 0) {
            tailC.getContext('2d')!.drawImage(expC, 0, 0);
            tailI = lastI;
          }
          lastI = curIndex;
        }
        while (vEnc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 8));
        const vf = new VideoFrame(expC, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / fps) });
        vEnc.encode(vf, { keyFrame: f % (fps * 2) === 0 });
        vf.close();
        const pct = Math.round(((f + 1) / totF) * 100);
        onProgress({ pct, status: `${mode.toUpperCase()} frame ${f + 1}/${totF}` });
        if (f % 4 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      onProgress({ pct: 99, status: 'Finalizing container...' });
      await vEnc.flush();
      vEnc.close();
      if (eEnc) throw eEnc;
      blob = mux.finalizeBlob();
    } else {
      if (typeof MediaRecorder === 'undefined') throw new Error('Neither WebCodecs nor MediaRecorder is supported');
      const mc =
        ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) =>
          MediaRecorder.isTypeSupported(m)
        ) || '';
      const stream = expC.captureStream(fps);
      const actx = getAudioCtx();
      if (actx.state === 'suspended') await actx.resume();
      let aSrc: AudioBufferSourceNode | null = null;
      if (mixed) {
        const dst = actx.createMediaStreamDestination();
        aSrc = actx.createBufferSource();
        aSrc.buffer = mixed;
        aSrc.connect(dst);
        dst.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
      }
      const rec = new MediaRecorder(stream, mc ? { mimeType: mc, videoBitsPerSecond: br } : {});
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
        const { curIndex } = await drawSceneFrame(ectx, project, fxVault, outW, outH, el, f++, getD, tailC, tailI, onNotify);
        if (curIndex !== lastI) {
          if (lastI >= 0) {
            tailC.getContext('2d')!.drawImage(expC, 0, 0);
            tailI = lastI;
          }
          lastI = curIndex;
        }
        const pct = Math.min(99, Math.round((el / total) * 100));
        onProgress({ pct, status: `Recording ${el.toFixed(1)}s / ${total.toFixed(1)}s` });
        await new Promise((r) => setTimeout(r, Math.max(8, Math.round(1000 / fps))));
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

    return { blob, ext, mime, width: outW, height: outH };
  } finally {
    clr();
    try {
      await wl?.release();
    } catch {}
  }
}

export async function exportCurrentFramePng(params: {
  project: Project;
  fxVault: Record<string, CustomFxDef>;
  assetMetaMap: Map<string, AssetMeta>;
  videoUrlCache: Map<string, string>;
  expVid: HTMLVideoElement;
  playhead: number;
  res: '720p' | '1080p';
}): Promise<Blob> {
  const { project, fxVault, assetMetaMap, videoUrlCache, expVid, playhead, res } = params;
  const m = res === '1080p' ? 1.5 : 1;
  const [bw, bh] = RATIOS[project.meta.ratio || '9:16'];
  const w = (Math.round(bw * m) | 0) & ~1;
  const h = (Math.round(bh * m) | 0) & ~1;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  await drawSceneFrame(
    c.getContext('2d')!,
    project,
    fxVault,
    w,
    h,
    playhead,
    Math.floor(playhead * 30),
    async (tr, lt) => {
      if (tr.type === 'video' && tr.asset) {
        const u = videoUrlCache.get(tr.asset);
        if (!u) return null;
        if (expVid.src !== u) {
          expVid.src = u;
          expVid.load();
          await new Promise<void>((r) => {
            const tm = setTimeout(r, 3000);
            expVid.onloadeddata = () => {
              clearTimeout(tm);
              r();
            };
          });
        }
        const cl = Math.max(0, Math.min((expVid.duration || 60) - 0.02, (tr.in || 0) + lt * (tr.speed || 1)));
        await new Promise<void>((r) => {
          const tm = setTimeout(r, 400);
          expVid.onseeked = () => {
            clearTimeout(tm);
            r();
          };
          expVid.currentTime = cl;
        });
        const meta = assetMetaMap.get(tr.asset);
        return { el: expVid, w: meta?.width || expVid.videoWidth || 720, h: meta?.height || expVid.videoHeight || 1280 };
      }
      if (!tr.asset) return null;
      const r = await idbGetAsset(tr.asset);
      if (!r) return null;
      const b = await createImageBitmap(r.blob);
      return { el: b, w: b.width, h: b.height, cleanup: () => b.close() };
    }
  );
  return new Promise((resolve, reject) => {
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG'))), 'image/png');
  });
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
  assetMetaMap: Map<string, AssetMeta>;
  videoUrlCache: Map<string, string>;
  audioBufferCache: Map<string, AudioBuffer>;
  expVid: HTMLVideoElement;
  startSec: number;
  endSec: number;
  onProgress?: (pct: number) => void;
}): Promise<{ videoUrl: string; poster: string; duration: number; width: number; height: number }> {
  const { project, fxVault, assetMetaMap, videoUrlCache, audioBufferCache, expVid, startSec, endSec, onProgress } =
    params;

  const { spans, total } = computeTimeline(project);
  const s0 = Math.max(0, Math.min(total, startSec));
  const e0 = Math.max(s0 + 0.4, Math.min(total, endSec));
  const segDur = Math.max(0.4, e0 - s0);
  const fps = 24;

  const [bw, bh] = RATIOS[project.meta.ratio || '9:16'];
  const sc = Math.min(1, 540 / Math.max(bw, bh));
  const outW = Math.max(64, (Math.round(bw * sc) | 0) & ~1);
  const outH = Math.max(64, (Math.round(bh * sc) | 0) & ~1);
  const br = 1500000;

  let expVidId: string | null = null;
  const seekExportVideoExact = async (id: string, sec: number) => {
    const u = videoUrlCache.get(id);
    if (!u) return null;
    if (expVidId !== id) {
      expVidId = id;
      expVid.src = u;
      expVid.load();
      await new Promise<void>((r) => {
        const t = setTimeout(r, 3000);
        expVid.onloadeddata = () => {
          clearTimeout(t);
          r();
        };
        expVid.onerror = () => {
          clearTimeout(t);
          r();
        };
      });
    }
    const cl = Math.max(0, Math.min((expVid.duration || 60) - 0.02, sec));
    if (Math.abs((expVid.currentTime || 0) - cl) > 0.01 || expVid.readyState < 2) {
      await new Promise<void>((r) => {
        const t = setTimeout(r, 350);
        const dn = () => {
          expVid.removeEventListener('seeked', dn);
          clearTimeout(t);
          r();
        };
        expVid.addEventListener('seeked', dn);
        try {
          expVid.currentTime = cl;
        } catch {
          dn();
        }
      });
    }
    const m = assetMetaMap.get(id);
    return expVid.readyState >= 2
      ? { el: expVid, w: m?.width || expVid.videoWidth || 720, h: m?.height || expVid.videoHeight || 1280 }
      : null;
  };

  const full = new Map<string, ImageBitmap>();
  const clr = () => {
    for (const b of full.values()) {
      try {
        b.close();
      } catch {}
    }
    full.clear();
  };

  const getD = async (tr: Track, lt: number) => {
    if (tr.type === 'video' && tr.asset) {
      return await seekExportVideoExact(tr.asset, (tr.in || 0) + lt * (tr.speed || 1));
    }
    if (!tr.asset) return null;
    const rec = await idbGetAsset(tr.asset);
    if (!rec) return null;
    if (!full.has(tr.asset)) {
      clr();
      full.set(tr.asset, await createImageBitmap(rec.blob));
    }
    const b = full.get(tr.asset)!;
    return { el: b, w: b.width, h: b.height };
  };

  try {
    const expC = document.createElement('canvas');
    expC.width = outW;
    expC.height = outH;
    const ectx = expC.getContext('2d')!;
    const tailC = document.createElement('canvas');
    tailC.width = outW;
    tailC.height = outH;

    let segAudio: AudioBuffer | null = null;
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

    let mode: 'mp4' | 'webm' | null = null;
    let vCfg = await probeVideoConfig(['avc1.42E01E', 'avc1.42001f'], outW, outH, fps, br);
    let aCfg: AudioEncoderConfig | null = null;
    if (vCfg) {
      if (segAudio) aCfg = await probeAudioConfig(['mp4a.40.2']);
      mode = 'mp4';
    } else {
      vCfg = await probeVideoConfig(['vp09.00.10.08', 'vp8'], outW, outH, fps, br);
      if (vCfg) {
        if (segAudio) aCfg = await probeAudioConfig(['opus']);
        mode = 'webm';
      }
    }

    let poster = '';
    const totF = Math.max(2, Math.ceil(segDur * fps));
    const posterFrame = Math.min(totF - 1, Math.floor(totF * 0.45));
    let blob: Blob;

    if (mode && vCfg) {
      const isM = mode === 'mp4';
      const mux = isM
        ? new TinyMP4Muxer({ width: outW, height: outH, hasAudio: Boolean(segAudio && aCfg) })
        : new TinyWebMMuxer({
            width: outW,
            height: outH,
            vCodec: vCfg.codec.startsWith('vp8') ? 'V_VP8' : 'V_VP9',
            hasAudio: Boolean(segAudio && aCfg),
          });

      let eEnc: unknown = null;
      const vEnc = new VideoEncoder({
        output: (c, m) => {
          const b = new Uint8Array(c.byteLength);
          c.copyTo(b);
          mux.addVideoSample(b, c.timestamp, c.duration || Math.round(1e6 / fps), c.type === 'key', m?.decoderConfig?.description);
        },
        error: (e) => {
          eEnc = e;
        },
      });
      vEnc.configure(vCfg);

      if (segAudio && aCfg) {
        const aEnc = new AudioEncoder({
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
        const totS = segAudio.length;
        const sr = segAudio.sampleRate;
        const ch = segAudio.numberOfChannels;
        for (let o = 0; o < totS; o += 1024) {
          const nf = Math.min(1024, totS - o);
          const pl = new Float32Array(nf * ch);
          for (let c = 0; c < ch; c++) pl.set(segAudio.getChannelData(c).subarray(o, o + nf), c * nf);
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
        await aEnc.flush();
        aEnc.close();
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
          getD,
          tailC,
          tailI
        );
        if (f === posterFrame || !poster) {
          try {
            poster = expC.toDataURL('image/jpeg', 0.78);
          } catch {}
        }
        if (curIndex !== lastI) {
          if (lastI >= 0) {
            tailC.getContext('2d')!.drawImage(expC, 0, 0);
            tailI = lastI;
          }
          lastI = curIndex;
        }
        while (vEnc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4));
        const vf = new VideoFrame(expC, { timestamp: Math.round(relT * 1e6), duration: Math.round(1e6 / fps) });
        vEnc.encode(vf, { keyFrame: f % fps === 0 });
        vf.close();
        onProgress?.(Math.min(95, Math.round(((f + 1) / totF) * 95)));
        if (f % 6 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      await vEnc.flush();
      vEnc.close();
      if (eEnc) throw eEnc;
      blob = mux.finalizeBlob();
    } else {
      const mc =
        ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) =>
          MediaRecorder.isTypeSupported(m)
        ) || '';
      const stream = expC.captureStream(fps);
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
      let lastI = -1;
      let tailI = -1;
      let f = 0;
      while (true) {
        const el = (performance.now() - t0) / 1000;
        if (el >= segDur) break;
        const absT = s0 + el;
        const { curIndex } = await drawSceneFrame(ectx, project, fxVault, outW, outH, absT, f++, getD, tailC, tailI);
        if (!poster || Math.abs(el - segDur * 0.45) < 0.08) {
          try {
            poster = expC.toDataURL('image/jpeg', 0.78);
          } catch {}
        }
        if (curIndex !== lastI) {
          if (lastI >= 0) {
            tailC.getContext('2d')!.drawImage(expC, 0, 0);
            tailI = lastI;
          }
          lastI = curIndex;
        }
        onProgress?.(Math.min(95, Math.round((el / segDur) * 95)));
        await new Promise((r) => setTimeout(r, Math.round(1000 / fps)));
      }
      rec.stop();
      await dnP;
      blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
    }

    onProgress?.(100);
    return {
      videoUrl: URL.createObjectURL(blob),
      poster,
      duration: segDur,
      width: outW,
      height: outH,
    };
  } finally {
    clr();
  }
}
