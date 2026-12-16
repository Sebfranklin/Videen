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
  TextSubtitleSource,
  WebMOutputFormat,
  type AudioCodec,
  type VideoCodec,
} from 'mediabunny';

const toSec = (us: number) => Math.max(0, us) / 1e6;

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
  private seq = 0;

  private subtitles: TextSubtitleSource | null = null;

  constructor({
    width,
    height,
    hasAudio = false,
    sampleRate = 48000,
    channels = 2,
    title,
    subtitlesVtt,
  }: {
    width: number;
    height: number;
    hasAudio?: boolean;
    sampleRate?: number;
    channels?: number;
    title?: string;
    subtitlesVtt?: string;
  }) {
    this.width = Math.max(2, (width | 0) & ~1);
    this.height = Math.max(2, (height | 0) & ~1);
    this.hasAudio = !!hasAudio;
    this.sampleRate = sampleRate || 48000;
    this.channels = channels || 2;

    this.output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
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
    void this.output.start();
    if (this.subtitles && subtitlesVtt) {
      void this.subtitles.add(subtitlesVtt).then(() => this.subtitles?.close()).catch(() => {});
    }
  }

  addVideoSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    isKey: boolean,
    desc?: AllowSharedBufferSource
  ): void {
    const data =
      raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer);
    const packet = new EncodedPacket(data, isKey ? 'key' : 'delta', toSec(tsUs), toSec(Math.max(1, durUs)), this.seq++);
    if (!this.videoMeta) {
      this.videoMeta = {
        decoderConfig: {
          codec: 'avc1.640028',
          codedWidth: this.width,
          codedHeight: this.height,
          description: desc ? new Uint8Array(desc as ArrayBuffer) : undefined,
        },
      } as EncodedVideoChunkMetadata;
    }
    void this.video.add(packet, this.videoMeta).catch(() => {});
  }

  addAudioSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    desc?: AllowSharedBufferSource
  ): void {
    if (!this.audio) return;
    let data =
      raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer);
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
          description: desc ? new Uint8Array(desc as ArrayBuffer) : undefined,
        },
      } as EncodedAudioChunkMetadata;
    }
    void this.audio.add(packet, this.audioMeta).catch(() => {});
  }

  async finalizeBlob(): Promise<Blob> {
    this.video.close();
    this.audio?.close();
    await this.output.finalize();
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
  private seq = 0;

  private subtitles: TextSubtitleSource | null = null;

  constructor({
    width,
    height,
    vCodec = 'V_VP8',
    hasAudio = false,
    sampleRate = 48000,
    channels = 2,
    title,
    subtitlesVtt,
  }: {
    width: number;
    height: number;
    vCodec?: string;
    hasAudio?: boolean;
    sampleRate?: number;
    channels?: number;
    title?: string;
    subtitlesVtt?: string;
  }) {
    this.width = Math.max(2, (width | 0) & ~1);
    this.height = Math.max(2, (height | 0) & ~1);
    this.hasAudio = !!hasAudio;
    this.sampleRate = sampleRate || 48000;
    this.channels = channels || 2;
    this.videoCodec = (vCodec === 'V_VP9' ? 'vp9' : 'vp8') as VideoCodec;

    this.output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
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
    void this.output.start();
    if (this.subtitles && subtitlesVtt) {
      void this.subtitles.add(subtitlesVtt).then(() => this.subtitles?.close()).catch(() => {});
    }
  }

  addVideoSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    isKey: boolean,
    desc?: AllowSharedBufferSource
  ): void {
    const data =
      raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer);
    const packet = new EncodedPacket(data, isKey ? 'key' : 'delta', toSec(tsUs), toSec(Math.max(1, durUs)), this.seq++);
    if (!this.videoMeta) {
      this.videoMeta = {
        decoderConfig: {
          codec: this.videoCodec === 'vp9' ? 'vp09.00.31.08' : 'vp8',
          codedWidth: this.width,
          codedHeight: this.height,
          description: desc ? new Uint8Array(desc as ArrayBuffer) : undefined,
        },
      } as EncodedVideoChunkMetadata;
    }
    void this.video.add(packet, this.videoMeta).catch(() => {});
  }

  addAudioSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    desc?: AllowSharedBufferSource
  ): void {
    if (!this.audio) return;
    const data =
      raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer);
    if (!data.length) return;
    const packet = new EncodedPacket(data, 'key', toSec(tsUs), toSec(Math.max(1, durUs)), this.seq++);
    if (!this.audioMeta) {
      this.audioMeta = {
        decoderConfig: {
          codec: 'opus',
          numberOfChannels: this.channels,
          sampleRate: this.sampleRate,
          description: desc ? new Uint8Array(desc as ArrayBuffer) : undefined,
        },
      } as EncodedAudioChunkMetadata;
    }
    void this.audio.add(packet, this.audioMeta).catch(() => {});
  }

  async finalizeBlob(): Promise<Blob> {
    this.video.close();
    this.audio?.close();
    await this.output.finalize();
    const buf = (this.output.target as BufferTarget).buffer;
    if (!buf) throw new Error('Mediabunny produced no output');
    return new Blob([buf], { type: 'video/webm' });
  }

  async cancel(): Promise<void> {
    await this.output.cancel().catch(() => {});
  }
}
