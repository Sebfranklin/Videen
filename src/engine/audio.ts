import type { Project, TimelineSpan } from '../types/studio';

let sharedAudioCtx: AudioContext | null = null;
let activeAudioNodes: AudioBufferSourceNode[] = [];

export function getAudioCtx(): AudioContext {
  if (!sharedAudioCtx) {
    const AudioContextCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioContextCtor();
  }
  return sharedAudioCtx;
}

export function computeVoiceDuckCurve(
  vb: AudioBuffer | null | undefined,
  totalDur: number,
  off = 0,
  step = 0.08
): { curve: Float32Array; stepSec: number } | null {
  if (!vb) return null;
  const sr = vb.sampleRate;
  const c0 = vb.getChannelData(0);
  const n = Math.max(2, Math.ceil(totalDur / step));
  const cv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const bt = i * step - off;
    if (bt < 0 || bt >= vb.duration) {
      cv[i] = 1;
      continue;
    }
    const s0 = Math.max(0, Math.floor(bt * sr));
    const s1 = Math.min(c0.length, Math.floor((bt + step) * sr));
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

export function stopLiveAudio(): void {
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
  const v = project.audio.voice;
  const vb = v ? audioBufferCache.get(v.asset) : null;
  if (v && vb && (v.vol ?? 1) > 0) {
    const off = v.offset || 0;
    if (off + vb.duration > fromT) {
      const s = ctx.createBufferSource();
      s.buffer = vb;
      const g = ctx.createGain();
      const fd = Math.max(0, v.fade ?? 0.08);
      g.gain.setValueAtTime(v.vol ?? 1, now);
      if (fd > 0 && fromT <= off) {
        g.gain.setValueAtTime(0.001, now + Math.max(0, off - fromT));
        g.gain.linearRampToValueAtTime(v.vol ?? 1, now + Math.max(0, off - fromT) + fd);
      }
      s.connect(g).connect(ctx.destination);
      const pf = Math.max(0, fromT - off);
      s.start(now + Math.max(0, off - fromT), pf, Math.min(total - Math.max(fromT, off), vb.duration - pf));
      activeAudioNodes.push(s);
    }
  }
  const b = project.audio.bgm;
  const bb = b ? audioBufferCache.get(b.asset) : null;
  if (b && bb && (b.vol ?? 0.2) > 0 && fromT < total) {
    const s = ctx.createBufferSource();
    s.buffer = bb;
    s.loop = b.loop !== false;
    const g = ctx.createGain();
    const bv = b.vol ?? 0.2;
    if (vb && b.duck !== false) {
      const dd = computeVoiceDuckCurve(vb, total, v?.offset || 0);
      const rc = dd?.curve.slice(Math.floor(fromT / dd.stepSec)).map((x) => x * bv);
      if (rc && rc.length >= 2) g.gain.setValueCurveAtTime(rc, now, rc.length * dd!.stepSec);
      else g.gain.value = bv;
    } else {
      g.gain.value = bv;
    }
    s.connect(g).connect(ctx.destination);
    s.start(now, fromT % bb.duration, total - fromT);
    activeAudioNodes.push(s);
  }
  for (const sp of spans) {
    if (sp.track.type === 'video' && (sp.track.vol || 0) > 0 && sp.track.asset && audioBufferCache.has(sp.track.asset) && sp.end > fromT) {
      const cb = audioBufferCache.get(sp.track.asset)!;
      const s = ctx.createBufferSource();
      s.buffer = cb;
      s.playbackRate.value = sp.track.speed || 1;
      const g = ctx.createGain();
      g.gain.value = sp.track.vol || 0;
      s.connect(g).connect(ctx.destination);
      const os = (sp.track.in || 0) + Math.max(0, fromT - sp.start) * (sp.track.speed || 1);
      s.start(now + Math.max(0, sp.start - fromT), os, Math.max(0.01, (sp.track.out || cb.duration) - os));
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
  const vb = v ? audioBufferCache.get(v.asset) : null;
  const bb = b ? audioBufferCache.get(b.asset) : null;
  const hasVidAudio = spans.some(
    (s) => s.track.type === 'video' && (s.track.vol || 0) > 0 && s.track.asset && audioBufferCache.has(s.track.asset)
  );
  if (!vb && !bb && !hasVidAudio) return null;
  const sr = 48000;
  const off = new OfflineAudioContext(2, Math.max(sr, Math.ceil(total * sr)), sr);
  if (vb && (v!.vol ?? 1) > 0) {
    const s = off.createBufferSource();
    s.buffer = vb;
    const g = off.createGain();
    const st = v!.offset || 0;
    const fd = Math.max(0, v!.fade ?? 0.08);
    const vol = v!.vol ?? 1;
    g.gain.setValueAtTime(fd > 0 ? 0.001 : vol, st);
    if (fd > 0) g.gain.linearRampToValueAtTime(vol, st + fd);
    s.connect(g).connect(off.destination);
    s.start(st, 0, Math.min(vb.duration, Math.max(0.05, total - st)));
  }
  if (bb && (b!.vol ?? 0.2) > 0) {
    const s = off.createBufferSource();
    s.buffer = bb;
    s.loop = b!.loop !== false;
    const g = off.createGain();
    const bv = b!.vol ?? 0.2;
    if (vb && b!.duck !== false) {
      const dd = computeVoiceDuckCurve(vb, total, v?.offset || 0);
      if (dd) {
        g.gain.setValueCurveAtTime(
          dd.curve.map((x) => x * bv),
          0,
          Math.min(total, dd.curve.length * dd.stepSec)
        );
      }
    } else {
      g.gain.setValueAtTime(bv, 0);
    }
    if (total > 0.6) g.gain.linearRampToValueAtTime(0.001, total);
    s.connect(g).connect(off.destination);
    s.start(0, 0, total);
  }
  for (const sp of spans) {
    if (sp.track.type === 'video' && (sp.track.vol || 0) > 0 && sp.track.asset && audioBufferCache.has(sp.track.asset)) {
      const cb = audioBufferCache.get(sp.track.asset)!;
      const s = off.createBufferSource();
      s.buffer = cb;
      s.playbackRate.value = sp.track.speed || 1;
      const g = off.createGain();
      g.gain.value = sp.track.vol || 0;
      s.connect(g).connect(off.destination);
      s.start(sp.start, sp.track.in || 0, Math.max(0.05, (sp.track.out || cb.duration) - (sp.track.in || 0)));
    }
  }
  return off.startRendering();
}
