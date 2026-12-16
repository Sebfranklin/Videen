import type { BgmTrack, Project, TimelineSpan, VoiceTrack } from '../types/studio';

let sharedAudioCtx: AudioContext | null = null;
let activeAudioNodes: AudioBufferSourceNode[] = [];
let auditionNode: AudioBufferSourceNode | null = null;

export function getAudioCtx(): AudioContext {
  if (!sharedAudioCtx) {
    const AudioContextCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioContextCtor();
  }
  return sharedAudioCtx;
}

export interface ResolvedAudioWindow {
  inSec: number;
  outSec: number;
  srcDur: number;
  speed: number;
  tlDur: number;
  offset: number;
  fadeIn: number;
  fadeOut: number;
  vol: number;
  muted: boolean;
}

export function resolveVoiceWindow(v: VoiceTrack, bufDur: number): ResolvedAudioWindow {
  const safeDur = Math.max(0.1, bufDur);
  const inSec = Math.max(0, Math.min(safeDur - 0.1, Number(v.in) || 0));
  const rawOut = v.out != null && Number.isFinite(Number(v.out)) ? Number(v.out) : safeDur;
  const outSec = Math.max(inSec + 0.1, Math.min(safeDur, rawOut));
  const srcDur = Math.max(0.1, outSec - inSec);
  const speed = Math.max(0.5, Math.min(2, Number(v.speed) || 1));
  const tlDur = srcDur / speed;
  const offset = Math.max(0, Number(v.offset) || 0);
  let fadeIn = Math.max(0, Number(v.fadeIn ?? v.fade ?? 0.08) || 0);
  let fadeOut = Math.max(0, Number(v.fadeOut ?? 0.12) || 0);
  if (fadeIn + fadeOut > tlDur) {
    const scale = tlDur / Math.max(0.001, fadeIn + fadeOut);
    fadeIn *= scale;
    fadeOut *= scale;
  }
  return {
    inSec,
    outSec,
    srcDur,
    speed,
    tlDur,
    offset,
    fadeIn,
    fadeOut,
    vol: Math.max(0, Number(v.vol ?? 1)),
    muted: Boolean(v.muted),
  };
}

export function resolveBgmWindow(b: BgmTrack, bufDur: number, totalTimelineDur: number): ResolvedAudioWindow {
  const safeDur = Math.max(0.1, bufDur);
  const inSec = Math.max(0, Math.min(safeDur - 0.1, Number(b.in) || 0));
  const rawOut = b.out != null && Number.isFinite(Number(b.out)) ? Number(b.out) : safeDur;
  const outSec = Math.max(inSec + 0.1, Math.min(safeDur, rawOut));
  const srcDur = Math.max(0.1, outSec - inSec);
  const speed = Math.max(0.5, Math.min(2, Number(b.speed) || 1));
  const offset = Math.max(0, Number(b.offset) || 0);
  const maxRemaining = Math.max(0.1, totalTimelineDur - offset);
  const unloopedTlDur = srcDur / speed;
  const tlDur = b.loop !== false ? maxRemaining : Math.min(maxRemaining, unloopedTlDur);
  let fadeIn = Math.max(0, Number(b.fadeIn ?? 0.25) || 0);
  let fadeOut = Math.max(0, Number(b.fadeOut ?? 0.8) || 0);
  if (fadeIn + fadeOut > tlDur) {
    const scale = tlDur / Math.max(0.001, fadeIn + fadeOut);
    fadeIn *= scale;
    fadeOut *= scale;
  }
  return {
    inSec,
    outSec,
    srcDur,
    speed,
    tlDur,
    offset,
    fadeIn,
    fadeOut,
    vol: Math.max(0, Number(b.vol ?? 0.2)),
    muted: Boolean(b.muted),
  };
}

function clampFadesForDur(fadeIn: number, fadeOut: number, dur: number): [number, number] {
  let fi = Math.max(0, fadeIn);
  let fo = Math.max(0, fadeOut);
  if (fi + fo > dur && dur > 0) {
    const sc = dur / (fi + fo);
    fi *= sc;
    fo *= sc;
  }
  return [fi, fo];
}

function evalFadeGain(localT: number, clipDur: number, fadeIn: number, fadeOut: number): number {
  let g = 1;
  if (fadeIn > 0 && localT < fadeIn) {
    g = Math.min(g, Math.max(0, localT / fadeIn));
  }
  if (fadeOut > 0 && localT > clipDur - fadeOut) {
    g = Math.min(g, Math.max(0, (clipDur - localT) / fadeOut));
  }
  return Math.max(0.0001, g);
}

function scheduleFadeGain(
  gainParam: AudioParam,
  vol: number,
  when: number,
  localStart: number,
  clipDur: number,
  fadeIn: number,
  fadeOut: number
): void {
  const safeVol = Math.max(0.0001, vol);
  const [fIn, fOut] = clampFadesForDur(fadeIn, fadeOut, clipDur);
  const initMult = evalFadeGain(localStart, clipDur, fIn, fOut);
  gainParam.setValueAtTime(Math.max(0.0001, safeVol * initMult), when);

  if (fIn > 0 && localStart < fIn) {
    gainParam.linearRampToValueAtTime(safeVol, when + (fIn - localStart));
  }
  if (fOut > 0) {
    const fadeOutStart = clipDur - fOut;
    if (localStart < fadeOutStart) {
      gainParam.setValueAtTime(safeVol, when + (fadeOutStart - localStart));
    }
    const endWhen = when + Math.max(0.01, clipDur - localStart);
    gainParam.linearRampToValueAtTime(0.0001, endWhen);
  }
}

export function computeVoiceDuckCurve(
  vb: AudioBuffer | null | undefined,
  totalDur: number,
  voice: VoiceTrack | null | undefined,
  step = 0.08
): { curve: Float32Array; stepSec: number } | null {
  if (!vb || !voice || voice.muted || (voice.vol ?? 1) <= 0) return null;
  const w = resolveVoiceWindow(voice, vb.duration);
  const sr = vb.sampleRate;
  const c0 = vb.getChannelData(0);
  const n = Math.max(2, Math.ceil(totalDur / step));
  const cv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const tlT = i * step;
    if (tlT < w.offset || tlT >= w.offset + w.tlDur) {
      cv[i] = 1;
      continue;
    }
    const bt = w.inSec + (tlT - w.offset) * w.speed;
    if (bt < w.inSec || bt >= w.outSec) {
      cv[i] = 1;
      continue;
    }
    const s0 = Math.max(0, Math.floor(bt * sr));
    const s1 = Math.min(c0.length, Math.floor((bt + step * w.speed) * sr));
    const st = Math.max(1, Math.floor((s1 - s0) / 64));
    let sum = 0;
    let cnt = 0;
    for (let s = s0; s < s1; s += st) {
      sum += c0[s] * c0[s];
      cnt++;
    }
    cv[i] = cnt && Math.sqrt(sum / cnt) > 0.018 ? 0.3 : 1;
  }
  for (let i = 1; i < n; i++) {
    if (cv[i] > cv[i - 1]) cv[i] = Math.min(1, cv[i - 1] + 0.14);
    else if (cv[i] < cv[i - 1]) cv[i] = Math.max(0.3, cv[i - 1] - 0.35);
  }
  return { curve: cv, stepSec: step };
}

export function drawWaveform(canvas: HTMLCanvasElement | null, ab: AudioBuffer | null | undefined, hex: string): void {
  if (!canvas || !ab) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const d = ab.getChannelData(0);
  const bars = 72;
  const st = Math.max(1, Math.floor(d.length / bars));
  const bw = w / bars;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = hex;
  for (let i = 0; i < bars; i++) {
    let pk = 0;
    const s0 = i * st;
    const s1 = Math.min(d.length, s0 + st);
    const jp = Math.max(1, Math.floor((s1 - s0) / 24));
    for (let s = s0; s < s1; s += jp) {
      const a = Math.abs(d[s]);
      if (a > pk) pk = a;
    }
    const bh = Math.max(2, pk * (h - 6));
    ctx.fillRect(i * bw + 1, (h - bh) / 2, Math.max(1.5, bw - 2), bh);
  }
}

export function stopAuditionAudio(): void {
  if (auditionNode) {
    try {
      auditionNode.stop();
    } catch {}
    auditionNode = null;
  }
}

export function playAuditionClip(params: {
  buffer: AudioBuffer;
  inSec: number;
  outSec: number;
  fadeIn: number;
  fadeOut: number;
  vol: number;
  speed?: number;
  startAtSrcSec?: number;
  onEnded?: () => void;
}): { ctxStartTime: number; srcStartSec: number; tlDur: number; speed: number } {
  stopLiveAudio();
  stopAuditionAudio();
  const ctx = getAudioCtx();
  if (ctx.state === 'suspended') ctx.resume();

  const speed = Math.max(0.5, Math.min(2, params.speed || 1));
  const inSec = Math.max(0, Math.min(params.buffer.duration - 0.1, params.inSec));
  const outSec = Math.max(inSec + 0.1, Math.min(params.buffer.duration, params.outSec));
  const fullTlDur = (outSec - inSec) / speed;

  const srcStartSec =
    params.startAtSrcSec != null && params.startAtSrcSec >= inSec && params.startAtSrcSec < outSec - 0.05
      ? params.startAtSrcSec
      : inSec;
  const localStart = (srcStartSec - inSec) / speed;
  const playTlDur = Math.max(0.05, (outSec - srcStartSec) / speed);

  const s = ctx.createBufferSource();
  s.buffer = params.buffer;
  s.playbackRate.value = speed;

  const g = ctx.createGain();
  const now = ctx.currentTime;
  scheduleFadeGain(g.gain, Math.max(0.01, params.vol), now, localStart, fullTlDur, params.fadeIn, params.fadeOut);

  s.connect(g).connect(ctx.destination);
  s.onended = () => {
    if (auditionNode === s) {
      auditionNode = null;
      params.onEnded?.();
    }
  };
  s.start(now, srcStartSec);
  s.stop(now + playTlDur);
  auditionNode = s;
  return { ctxStartTime: now, srcStartSec, tlDur: playTlDur, speed };
}

export function stopLiveAudio(): void {
  stopAuditionAudio();
  activeAudioNodes.forEach((n) => {
    try {
      n.stop();
    } catch {}
  });
  activeAudioNodes = [];
}

export function scheduleLiveAudio(
  project: Project,
  spans: TimelineSpan[],
  total: number,
  audioBufferCache: Map<string, AudioBuffer>,
  fromT: number
): void {
  stopLiveAudio();
  const ctx = getAudioCtx();
  if (ctx.state === 'suspended') ctx.resume();
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = Math.max(0, Math.min(8, project.audio.masterGain ?? 1));
  master.connect(ctx.destination);

  const v = project.audio.voice;
  const vb = v ? audioBufferCache.get(v.asset) : null;
  if (v && vb && !v.muted && (v.vol ?? 1) > 0) {
    const w = resolveVoiceWindow(v, vb.duration);
    const tlEnd = Math.min(total, w.offset + w.tlDur);
    if (tlEnd > fromT) {
      const startAt = Math.max(fromT, w.offset);
      const localStart = startAt - w.offset;
      const playTlDur = Math.max(0.01, tlEnd - startAt);
      const srcOffset = w.inSec + localStart * w.speed;
      const when = now + Math.max(0, w.offset - fromT);

      const s = ctx.createBufferSource();
      s.buffer = vb;
      s.playbackRate.value = w.speed;
      const g = ctx.createGain();
      scheduleFadeGain(g.gain, w.vol, when, localStart, w.tlDur, w.fadeIn, w.fadeOut);

      s.connect(g).connect(master);
      s.start(when, srcOffset);
      s.stop(when + playTlDur);
      activeAudioNodes.push(s);
    }
  }

  const b = project.audio.bgm;
  const bb = b ? audioBufferCache.get(b.asset) : null;
  if (b && bb && !b.muted && (b.vol ?? 0.2) > 0 && fromT < total) {
    const bw = resolveBgmWindow(b, bb.duration, total);
    const tlEnd = Math.min(total, bw.offset + bw.tlDur);
    if (tlEnd > fromT) {
      const startAt = Math.max(fromT, bw.offset);
      const localStart = startAt - bw.offset;
      const playTlDur = Math.max(0.01, tlEnd - startAt);
      const when = now + Math.max(0, bw.offset - fromT);

      const s = ctx.createBufferSource();
      s.buffer = bb;
      s.playbackRate.value = bw.speed;
      const isLoop = b.loop !== false;
      s.loop = isLoop;
      if (isLoop) {
        s.loopStart = bw.inSec;
        s.loopEnd = bw.outSec;
      }

      const phaseSrc = (((localStart * bw.speed) % bw.srcDur) + bw.srcDur) % bw.srcDur;
      const srcOffset = isLoop ? bw.inSec + phaseSrc : bw.inSec + localStart * bw.speed;

      const fadeGain = ctx.createGain();
      scheduleFadeGain(fadeGain.gain, bw.vol, when, localStart, bw.tlDur, bw.fadeIn, bw.fadeOut);

      const duckGain = ctx.createGain();
      if (vb && b.duck !== false) {
        const dd = computeVoiceDuckCurve(vb, total, v);
        if (dd) {
          const sliceStart = Math.floor(startAt / dd.stepSec);
          const rc = dd.curve.slice(sliceStart);
          if (rc.length >= 2) {
            duckGain.gain.setValueCurveAtTime(rc, when, rc.length * dd.stepSec);
          } else {
            duckGain.gain.value = 1;
          }
        }
      } else {
        duckGain.gain.value = 1;
      }

      s.connect(fadeGain).connect(duckGain).connect(master);
      s.start(when, srcOffset);
      s.stop(when + playTlDur);
      activeAudioNodes.push(s);
    }
  }

  for (const sp of spans) {
    if (
      sp.track.type === 'video' &&
      !sp.track.audioMuted &&
      (sp.track.vol || 0) > 0 &&
      sp.track.asset &&
      audioBufferCache.has(sp.track.asset) &&
      sp.end > fromT
    ) {
      const cb = audioBufferCache.get(sp.track.asset)!;
      const speed = Math.max(0.25, Math.min(4, sp.track.speed || 1));
      const startAt = Math.max(fromT, sp.start);
      const localStart = startAt - sp.start;
      const playTlDur = Math.max(0.01, sp.end - startAt);
      const when = now + Math.max(0, sp.start - fromT);
      const srcOffset = Math.max(0, (sp.track.in || 0) + localStart * speed);
      if (srcOffset >= cb.duration - 0.01) continue;

      const s = ctx.createBufferSource();
      s.buffer = cb;
      s.playbackRate.value = speed;
      const g = ctx.createGain();
      scheduleFadeGain(
        g.gain,
        sp.track.vol || 0,
        when,
        localStart,
        sp.dur,
        sp.track.audioFadeIn ?? 0,
        sp.track.audioFadeOut ?? 0
      );
      s.connect(g).connect(master);
      s.start(when, srcOffset);
      s.stop(when + Math.min(playTlDur, (cb.duration - srcOffset) / speed));
      activeAudioNodes.push(s);
    }
  }
}

export async function mixProjectAudioOffline(
  project: Project,
  spans: TimelineSpan[],
  total: number,
  audioBufferCache: Map<string, AudioBuffer>
): Promise<AudioBuffer | null> {
  const v = project.audio.voice;
  const b = project.audio.bgm;
  const vb = v && !v.muted && (v.vol ?? 1) > 0 ? audioBufferCache.get(v.asset) : null;
  const bb = b && !b.muted && (b.vol ?? 0.2) > 0 ? audioBufferCache.get(b.asset) : null;
  const hasVidAudio = spans.some(
    (s) =>
      s.track.type === 'video' &&
      !s.track.audioMuted &&
      (s.track.vol || 0) > 0 &&
      s.track.asset &&
      audioBufferCache.has(s.track.asset)
  );
  if (!vb && !bb && !hasVidAudio) return null;

  const sr = 48000;
  const off = new OfflineAudioContext(2, Math.max(sr, Math.ceil(total * sr)), sr);
  const master = off.createGain();
  master.gain.value = Math.max(0, Math.min(8, project.audio.masterGain ?? 1));
  master.connect(off.destination);

  if (vb && v) {
    const w = resolveVoiceWindow(v, vb.duration);
    const tlEnd = Math.min(total, w.offset + w.tlDur);
    if (tlEnd > w.offset) {
      const playTlDur = tlEnd - w.offset;
      const s = off.createBufferSource();
      s.buffer = vb;
      s.playbackRate.value = w.speed;
      const g = off.createGain();
      scheduleFadeGain(g.gain, w.vol, w.offset, 0, w.tlDur, w.fadeIn, w.fadeOut);
      s.connect(g).connect(master);
      s.start(w.offset, w.inSec);
      s.stop(w.offset + playTlDur);
    }
  }

  if (bb && b) {
    const bw = resolveBgmWindow(b, bb.duration, total);
    const tlEnd = Math.min(total, bw.offset + bw.tlDur);
    if (tlEnd > bw.offset) {
      const playTlDur = tlEnd - bw.offset;
      const s = off.createBufferSource();
      s.buffer = bb;
      s.playbackRate.value = bw.speed;
      const isLoop = b.loop !== false;
      s.loop = isLoop;
      if (isLoop) {
        s.loopStart = bw.inSec;
        s.loopEnd = bw.outSec;
      }

      const fadeGain = off.createGain();
      scheduleFadeGain(fadeGain.gain, bw.vol, bw.offset, 0, bw.tlDur, bw.fadeIn, bw.fadeOut);

      const duckGain = off.createGain();
      if (vb && b.duck !== false) {
        const dd = computeVoiceDuckCurve(vb, total, v);
        if (dd) {
          const sliceStart = Math.floor(bw.offset / dd.stepSec);
          const rc = dd.curve.slice(sliceStart);
          if (rc.length >= 2) {
            duckGain.gain.setValueCurveAtTime(rc, bw.offset, Math.min(playTlDur, rc.length * dd.stepSec));
          } else {
            duckGain.gain.setValueAtTime(1, bw.offset);
          }
        }
      } else {
        duckGain.gain.setValueAtTime(1, bw.offset);
      }

      s.connect(fadeGain).connect(duckGain).connect(master);
      s.start(bw.offset, bw.inSec);
      s.stop(bw.offset + playTlDur);
    }
  }

  for (const sp of spans) {
    if (
      sp.track.type === 'video' &&
      !sp.track.audioMuted &&
      (sp.track.vol || 0) > 0 &&
      sp.track.asset &&
      audioBufferCache.has(sp.track.asset)
    ) {
      const cb = audioBufferCache.get(sp.track.asset)!;
      const speed = Math.max(0.25, Math.min(4, sp.track.speed || 1));
      const inSec = Math.max(0, sp.track.in || 0);
      if (inSec >= cb.duration - 0.01) continue;
      const s = off.createBufferSource();
      s.buffer = cb;
      s.playbackRate.value = speed;
      const g = off.createGain();
      scheduleFadeGain(
        g.gain,
        sp.track.vol || 0,
        sp.start,
        0,
        sp.dur,
        sp.track.audioFadeIn ?? 0,
        sp.track.audioFadeOut ?? 0
      );
      s.connect(g).connect(master);
      s.start(sp.start, inSec);
      s.stop(sp.start + Math.min(sp.dur, (cb.duration - inSec) / speed));
    }
  }

  return off.startRendering();
}
