// Mediabunny-backed muxers with the exact surface the exporter uses
// (addVideoSample/addAudioSample/finalizeBlob) so the swap is one import.
// The encoders stay Videen's own WebCodecs instances; only container writing
// moves to the maintained library. Packet sources need decoderConfig metadata
// on the first packet of each track, which we forward from the encoder output.

import {
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacket,
  EncodedVideoPacketSource,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  TextSubtitleSource,
  WebMOutputFormat,
  type AudioCodec,
  type VideoCodec,
} from 'mediabunny';

interface SaveFilePickerWindow {
  showSaveFilePicker?: (opts?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle>;
}

/** True when the browser can stream the finished file straight to disk. */
export function canStreamToDisk(): boolean {
  return typeof window !== 'undefined' && Boolean((window as unknown as SaveFilePickerWindow).showSaveFilePicker);
}

/** Ask the user where to save; returns a writable stream or null (blob fallback). */
export async function pickSaveWritable(suggestedName: string): Promise<FileSystemWritableFileStream | null> {
  const w = window as unknown as SaveFilePickerWindow;
  if (!w.showSaveFilePicker) return null;
  try {
    const handle = await w.showSaveFilePicker({
      suggestedName,
      types: [{ description: 'Video', accept: { 'video/mp4': ['.mp4'], 'video/webm': ['.webm'] } }],
    });
    return await handle.createWritable();
  } catch {
    return null; // user cancelled or picker unavailable -> blob path
  }
}

export function streamTargetFor(writable: FileSystemWritableFileStream) {
  return new StreamTarget(writable as unknown as WritableStream);
}

const toSec = (us: number) => Math.max(0, us) / 1e6;

function toUint8Array(src: AllowSharedBufferSource): Uint8Array {
  if (src instanceof Uint8Array) return src;
  if (ArrayBuffer.isView(src)) {
    return new Uint8Array(src.buffer, src.byteOffset, src.byteLength).slice();
  }
  return new Uint8Array(src);
}

/**
 * Shared failure latch: packet-add rejections are recorded (first one wins),
 * every in-flight add is tracked so finalize can drain pending writes before
 * checking, and failures are re-thrown at finalize (after cleanup) so a
 * dropped frame surfaces as an export error instead of a corrupt file.
 */
class MuxFailure {
  error: Error | null = null;
  private pending = new Set<Promise<unknown>>();
  record(e: unknown): void {
    if (!this.error) this.error = e instanceof Error ? e : new Error(String(e));
  }
  track<T>(p: Promise<T>): Promise<T> {
    this.pending.add(p);
    p.then(
      () => this.pending.delete(p),
      (e) => {
        this.pending.delete(p);
        this.record(e);
      }
    );
    return p;
  }
  async drain(): Promise<void> {
    while (this.pending.size) {
      await Promise.allSettled([...this.pending]);
    }
  }
  throwIfFailed(): void {
    if (this.error) throw this.error;
  }
}

export class MbMP4Muxer {
  width: number;
  height: number;
  hasAudio: boolean;
  sampleRate: number;
  channels: number;

  private output: Output;
  private video: EncodedVideoPacketSource;
  private audio: EncodedAudioPacketSource | null = null;
  private videoMeta: EncodedVideoChunkMetadata | null = null;
  private audioMeta: EncodedAudioChunkMetadata | null = null;
  private videoCodecStr: string;
  private seq = 0;

  private subtitles: TextSubtitleSource | null = null;
  private started: Promise<void>;
  private videoChain: Promise<void>;
  private audioChain: Promise<void>;
  private failure = new MuxFailure();

  constructor({
    width,
    height,
    vCodec = 'avc1.640028',
    hasAudio = false,
    sampleRate = 48000,
    channels = 2,
    title,
    subtitlesVtt,
    writable,
  }: {
    width: number;
    height: number;
    vCodec?: string;
    hasAudio?: boolean;
    sampleRate?: number;
    channels?: number;
    title?: string;
    subtitlesVtt?: string;
    writable?: FileSystemWritableFileStream | null;
  }) {
    this.width = Math.max(2, (width | 0) & ~1);
    this.height = Math.max(2, (height | 0) & ~1);
    this.hasAudio = !!hasAudio;
    this.sampleRate = sampleRate || 48000;
    this.channels = channels || 2;
    this.videoCodecStr = vCodec || 'avc1.640028';

    this.output = new Output({
      format: new Mp4OutputFormat(),
      target: writable ? streamTargetFor(writable) : new BufferTarget(),
    });
    if (title) this.output.setMetadataTags({ title });
    this.video = new EncodedVideoPacketSource('avc' as VideoCodec);
    this.output.addVideoTrack(this.video);
    if (this.hasAudio) {
      this.audio = new EncodedAudioPacketSource('aac' as AudioCodec);
      this.output.addAudioTrack(this.audio);
    }
    if (subtitlesVtt) {
      this.subtitles = new TextSubtitleSource('webvtt');
      this.output.addSubtitleTrack(this.subtitles, { languageCode: 'eng' });
    }
    this.started = this.failure.track(this.output.start());
    this.videoChain = this.started;
    this.audioChain = this.started;
    if (this.subtitles && subtitlesVtt) {
      this.failure.track(
        this.started.then(() => this.subtitles!.add(subtitlesVtt)).then(() => this.subtitles?.close())
      );
    }
  }

  addVideoSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    isKey: boolean,
    desc?: AllowSharedBufferSource
  ): void {
    const data = toUint8Array(raw);
    const packet = new EncodedPacket(data, isKey ? 'key' : 'delta', toSec(tsUs), toSec(Math.max(1, durUs)), this.seq++);
    if (!this.videoMeta) {
      this.videoMeta = {
        decoderConfig: {
          codec: this.videoCodecStr,
          codedWidth: this.width,
          codedHeight: this.height,
          description: desc ? toUint8Array(desc) : undefined,
        },
      } as EncodedVideoChunkMetadata;
    }
    const meta = this.videoMeta;
    this.videoChain = this.failure.track(this.videoChain.then(() => this.video.add(packet, meta)));
  }

  addAudioSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    desc?: AllowSharedBufferSource
  ): void {
    if (!this.audio) return;
    let data = toUint8Array(raw);
    if (data.length > 7 && data[0] === 0xff && (data[1] & 0xf0) === 0xf0) {
      data = data.subarray(data[1] & 1 ? 7 : 9);
    }
    if (!data.length) return;
    const packet = new EncodedPacket(data, 'key', toSec(tsUs), toSec(Math.max(1, durUs)), this.seq++);
    if (!this.audioMeta) {
      this.audioMeta = {
        decoderConfig: {
          codec: 'mp4a.40.2',
          numberOfChannels: this.channels,
          sampleRate: this.sampleRate,
          description: desc ? toUint8Array(desc) : undefined,
        },
      } as EncodedAudioChunkMetadata;
    }
    const meta = this.audioMeta;
    const audio = this.audio;
    this.audioChain = this.failure.track(this.audioChain.then(() => audio.add(packet, meta)));
  }

  /** True when this muxer streamed straight to a file instead of memory. */
  get streamedToDisk(): boolean {
    return this.output.target instanceof StreamTarget;
  }

  async finalizeBlob(): Promise<Blob | null> {
    await this.failure.drain();
    if (this.failure.error) {
      await this.output.cancel().catch(() => {});
      this.failure.throwIfFailed();
    }
    this.video.close();
    this.audio?.close();
    await this.output.finalize();
    this.failure.throwIfFailed();
    if (this.streamedToDisk) return null;
    const buf = (this.output.target as BufferTarget).buffer;
    if (!buf) throw new Error('Mediabunny produced no output');
    return new Blob([buf], { type: 'video/mp4' });
  }

  async cancel(): Promise<void> {
    await this.output.cancel().catch(() => {});
  }
}

export class MbWebMMuxer {
  width: number;
  height: number;
  hasAudio: boolean;
  sampleRate: number;
  channels: number;

  private output: Output;
  private video: EncodedVideoPacketSource;
  private audio: EncodedAudioPacketSource | null = null;
  private videoMeta: EncodedVideoChunkMetadata | null = null;
  private audioMeta: EncodedAudioChunkMetadata | null = null;
  private videoCodec: VideoCodec;
  private videoCodecStr: string;
  private seq = 0;

  private subtitles: TextSubtitleSource | null = null;
  private started: Promise<void>;
  private videoChain: Promise<void>;
  private audioChain: Promise<void>;
  private failure = new MuxFailure();

  constructor({
    width,
    height,
    vCodec = 'V_VP8',
    hasAudio = false,
    sampleRate = 48000,
    channels = 2,
    title,
    subtitlesVtt,
    writable,
  }: {
    width: number;
    height: number;
    vCodec?: string;
    hasAudio?: boolean;
    sampleRate?: number;
    channels?: number;
    title?: string;
    subtitlesVtt?: string;
    writable?: FileSystemWritableFileStream | null;
  }) {
    this.width = Math.max(2, (width | 0) & ~1);
    this.height = Math.max(2, (height | 0) & ~1);
    this.hasAudio = !!hasAudio;
    this.sampleRate = sampleRate || 48000;
    this.channels = channels || 2;
    const isVp9 = vCodec === 'V_VP9' || vCodec.startsWith('vp09') || vCodec === 'vp9';
    this.videoCodec = (isVp9 ? 'vp9' : 'vp8') as VideoCodec;
    this.videoCodecStr =
      vCodec && !vCodec.startsWith('V_') ? vCodec : isVp9 ? 'vp09.00.10.08' : 'vp8';

    this.output = new Output({
      format: new WebMOutputFormat(),
      target: writable ? streamTargetFor(writable) : new BufferTarget(),
    });
    if (title) this.output.setMetadataTags({ title });
    this.video = new EncodedVideoPacketSource(this.videoCodec);
    this.output.addVideoTrack(this.video);
    if (this.hasAudio) {
      this.audio = new EncodedAudioPacketSource('opus' as AudioCodec);
      this.output.addAudioTrack(this.audio);
    }
    if (subtitlesVtt) {
      this.subtitles = new TextSubtitleSource('webvtt');
      this.output.addSubtitleTrack(this.subtitles, { languageCode: 'eng' });
    }
    this.started = this.failure.track(this.output.start());
    this.videoChain = this.started;
    this.audioChain = this.started;
    if (this.subtitles && subtitlesVtt) {
      this.failure.track(
        this.started.then(() => this.subtitles!.add(subtitlesVtt)).then(() => this.subtitles?.close())
      );
    }
  }

  addVideoSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    isKey: boolean,
    desc?: AllowSharedBufferSource
  ): void {
    const data = toUint8Array(raw);
    const packet = new EncodedPacket(data, isKey ? 'key' : 'delta', toSec(tsUs), toSec(Math.max(1, durUs)), this.seq++);
    if (!this.videoMeta) {
      this.videoMeta = {
        decoderConfig: {
          codec: this.videoCodecStr,
          codedWidth: this.width,
          codedHeight: this.height,
          description: desc ? toUint8Array(desc) : undefined,
        },
      } as EncodedVideoChunkMetadata;
    }
    const meta = this.videoMeta;
    this.videoChain = this.failure.track(this.videoChain.then(() => this.video.add(packet, meta)));
  }

  addAudioSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    desc?: AllowSharedBufferSource
  ): void {
    if (!this.audio) return;
    const data = toUint8Array(raw);
    if (!data.length) return;
    const packet = new EncodedPacket(data, 'key', toSec(tsUs), toSec(Math.max(1, durUs)), this.seq++);
    if (!this.audioMeta) {
      this.audioMeta = {
        decoderConfig: {
          codec: 'opus',
          numberOfChannels: this.channels,
          sampleRate: this.sampleRate,
          description: desc ? toUint8Array(desc) : undefined,
        },
      } as EncodedAudioChunkMetadata;
    }
    const meta = this.audioMeta;
    const audio = this.audio;
    this.audioChain = this.failure.track(this.audioChain.then(() => audio.add(packet, meta)));
  }

  /** True when this muxer streamed straight to a file instead of memory. */
  get streamedToDisk(): boolean {
    return this.output.target instanceof StreamTarget;
  }

  async finalizeBlob(): Promise<Blob | null> {
    await this.failure.drain();
    if (this.failure.error) {
      await this.output.cancel().catch(() => {});
      this.failure.throwIfFailed();
    }
    this.video.close();
    this.audio?.close();
    await this.output.finalize();
    this.failure.throwIfFailed();
    if (this.streamedToDisk) return null;
    const buf = (this.output.target as BufferTarget).buffer;
    if (!buf) throw new Error('Mediabunny produced no output');
    return new Blob([buf], { type: 'video/webm' });
  }

  async cancel(): Promise<void> {
    await this.output.cancel().catch(() => {});
  }
}
