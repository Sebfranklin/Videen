// Mediabunny reading helpers: probe any container the browser may not play,
// decode its audio track to an AudioBuffer (for Whistle + mixing), and grab a
// thumbnail frame. Everything fails soft to undefined so callers keep their
// existing <video>/decodeAudioData paths untouched.

import {
  ALL_FORMATS,
  AudioBufferSink,
  BlobSource,
  CanvasSink,
  Input,
  type InputFormat,
} from 'mediabunny';

export interface MediaProbe {
  format: string;
  mimeType: string;
  duration: number;
  width: number;
  height: number;
  videoCodec: string | null;
  audioCodec: string | null;
  channels: number;
  sampleRate: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

function newInput(blob: Blob): Input {
  return new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
}

export async function probeMedia(blob: Blob): Promise<MediaProbe | undefined> {
  const input = newInput(blob);
  try {
    const [format, duration, videoTrack, audioTrack] = await Promise.all([
      input.getFormat().catch(() => null) as Promise<InputFormat | null>,
      input.computeDuration().catch(() => 0),
      input.getPrimaryVideoTrack().catch(() => null),
      input.getPrimaryAudioTrack().catch(() => null),
    ]);
    const [width, height, videoCodec, audioCodec, channels, sampleRate, mimeType] =
      await Promise.all([
        videoTrack?.getCodedWidth().catch(() => 0) ?? 0,
        videoTrack?.getCodedHeight().catch(() => 0) ?? 0,
        videoTrack?.getCodec().catch(() => null) ?? null,
        audioTrack?.getCodec().catch(() => null) ?? null,
        audioTrack?.getNumberOfChannels().catch(() => 0) ?? 0,
        audioTrack?.getSampleRate().catch(() => 0) ?? 0,
        input.getMimeType().catch(() => blob.type || ''),
      ]);
    return {
      format: format?.name || 'unknown',
      mimeType,
      duration: Number.isFinite(duration) ? duration : 0,
      width: width || 0,
      height: height || 0,
      videoCodec,
      audioCodec,
      channels: channels || 0,
      sampleRate: sampleRate || 0,
      hasVideo: Boolean(videoTrack),
      hasAudio: Boolean(audioTrack),
    };
  } catch {
    return undefined;
  } finally {
    input.dispose();
  }
}

/** Decode the primary audio track to one AudioBuffer (concatenating chunks in order). */
export async function decodeAudioTrack(blob: Blob): Promise<AudioBuffer | undefined> {
  const input = newInput(blob);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) return undefined;
    const sink = new AudioBufferSink(track);
    const chunks: AudioBuffer[] = [];
    let sampleRate = 0;
    let channels = 0;
    for await (const wrapped of sink.buffers()) {
      const buf = wrapped.buffer;
      if (!buf) continue;
      chunks.push(buf);
      sampleRate = buf.sampleRate;
      channels = Math.max(channels, buf.numberOfChannels);
    }
    if (!chunks.length || !sampleRate) return undefined;
    const totalFrames = chunks.reduce((n, b) => n + b.length, 0);
    let out: AudioBuffer | undefined;
    if (typeof AudioBuffer !== 'undefined') {
      try {
        out = new AudioBuffer({ numberOfChannels: channels, length: totalFrames, sampleRate });
      } catch {}
    }
    if (!out) {
      const Ctx: typeof AudioContext | undefined =
        typeof window !== 'undefined'
          ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
          : undefined;
      if (!Ctx) return undefined;
      const tmpCtx = new Ctx();
      try {
        out = tmpCtx.createBuffer(channels, totalFrames, sampleRate);
      } finally {
        tmpCtx.close().catch(() => {});
      }
    }
    let offset = 0;
    for (const buf of chunks) {
      for (let ch = 0; ch < channels; ch++) {
        const src = buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1));
        out.getChannelData(ch).set(src, offset);
      }
      offset += buf.length;
    }
    return out;
  } catch {
    return undefined;
  } finally {
    input.dispose();
  }
}

/** Grab a frame near `atSec` as a VideoSample-drawn canvas image source. */
export async function grabFrame(
  blob: Blob,
  atSec = 0.25
): Promise<{ width: number; height: number; canvas: HTMLCanvasElement } | undefined> {
  const input = newInput(blob);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return undefined;
    const sink = new CanvasSink(track);
    const wrapped = await sink.getCanvas(Math.max(0, atSec));
    const sourceCanvas = wrapped?.canvas;
    if (!sourceCanvas) return undefined;
    const canvas = document.createElement('canvas');
    canvas.width = sourceCanvas.width;
    canvas.height = sourceCanvas.height;
    canvas.getContext('2d')!.drawImage(sourceCanvas, 0, 0);
    return { width: canvas.width, height: canvas.height, canvas };
  } catch {
    return undefined;
  } finally {
    input.dispose();
  }
}

export function probeSummary(p: MediaProbe): string {
  const bits = [p.format];
  if (p.hasVideo) bits.push(`${p.width}×${p.height}${p.videoCodec ? ` ${p.videoCodec}` : ''}`);
  if (p.hasAudio) bits.push(`audio ${p.audioCodec || ''}`.trim());
  if (p.duration > 0) bits.push(`${p.duration.toFixed(1)}s`);
  return bits.join(' · ');
}
