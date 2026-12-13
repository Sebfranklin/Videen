const catBytes = (...parts: Array<Uint8Array | ArrayLike<number> | unknown[]>): Uint8Array => {
  const flat = (parts.flat(Infinity) as Array<Uint8Array | ArrayLike<number>>).map((x) =>
    x instanceof Uint8Array ? x : new Uint8Array(x)
  );
  let total = 0;
  for (const x of flat) total += x.length;
  const res = new Uint8Array(total);
  let offset = 0;
  for (const x of flat) {
    res.set(x, offset);
    offset += x.length;
  }
  return res;
};

const ascB = (s: string): Uint8Array => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
};

const u32b = (v: number): Uint8Array =>
  new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);

const u16b = (v: number): Uint8Array => new Uint8Array([(v >>> 8) & 255, v & 255]);

const toU8 = (s: AllowSharedBufferSource): Uint8Array =>
  s instanceof Uint8Array
    ? s
    : ArrayBuffer.isView(s)
      ? new Uint8Array(s.buffer, s.byteOffset, s.byteLength)
      : new Uint8Array(s);

interface VideoSample {
  data: Uint8Array;
  ts: number;
  dur: number;
  key: boolean;
}

interface AudioSample {
  data: Uint8Array;
  ts: number;
  dur: number;
}

export class TinyMP4Muxer {
  width: number;
  height: number;
  hasAudio: boolean;
  sampleRate: number;
  channels: number;
  vSamples: VideoSample[] = [];
  aSamples: AudioSample[] = [];
  avcC: Uint8Array | null = null;
  asc: Uint8Array | null = null;

  constructor({
    width,
    height,
    hasAudio = false,
    sampleRate = 48000,
    channels = 2,
  }: {
    width: number;
    height: number;
    hasAudio?: boolean;
    sampleRate?: number;
    channels?: number;
  }) {
    this.width = Math.max(2, (width | 0) & ~1);
    this.height = Math.max(2, (height | 0) & ~1);
    this.hasAudio = !!hasAudio;
    this.sampleRate = sampleRate || 48000;
    this.channels = channels || 2;
  }

  static isValidAvccFraming(b: Uint8Array): boolean {
    let p = 0;
    if (b.length < 5) return false;
    while (p + 4 <= b.length) {
      const s = ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
      if (!s || p + 4 + s > b.length) return false;
      p += 4 + s;
    }
    return p === b.length;
  }

  static parseAnnexBNals(b: Uint8Array): Uint8Array[] {
    const nals: Uint8Array[] = [];
    const len = b.length;
    const fSC = (pos: number): [number, number] => {
      for (let p = pos; p < len - 2; p++) {
        if (!b[p] && !b[p + 1]) {
          if (b[p + 2] === 1) return [p, 3];
          if (p + 3 < len && !b[p + 2] && b[p + 3] === 1) return [p, 4];
        }
      }
      return [-1, 0];
    };
    let [c, sc] = fSC(0);
    while (c >= 0) {
      const st = c + sc;
      const [nx, nsc] = fSC(st);
      const en = nx >= 0 ? nx : len;
      if (en > st) nals.push(b.subarray(st, en));
      c = nx;
      sc = nsc;
    }
    return nals;
  }

  static toAvccAndExtractParams(b: Uint8Array): {
    avcc: Uint8Array;
    sps: Uint8Array | null;
    pps: Uint8Array | null;
  } {
    let nals: Uint8Array[] = [];
    if (TinyMP4Muxer.isValidAvccFraming(b)) {
      for (let p = 0; p + 4 <= b.length; ) {
        const s = ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
        nals.push(b.subarray(p + 4, p + 4 + s));
        p += 4 + s;
      }
    } else {
      nals = TinyMP4Muxer.parseAnnexBNals(b);
      if (!nals.length) nals = [b];
    }
    let sps: Uint8Array | null = null;
    let pps: Uint8Array | null = null;
    const vcl: Uint8Array[] = [];
    for (const n of nals) {
      const t = n[0] & 31;
      if (t === 7) sps = n;
      else if (t === 8) pps = n;
      else if (t !== 9) vcl.push(n);
    }
    const use = vcl.length ? vcl : nals;
    let tot = 0;
    for (const n of use) tot += 4 + n.length;
    const avcc = new Uint8Array(tot);
    let o = 0;
    for (const n of use) {
      const l = n.length;
      avcc[o] = l >>> 24;
      avcc[o + 1] = (l >>> 16) & 255;
      avcc[o + 2] = (l >>> 8) & 255;
      avcc[o + 3] = l & 255;
      avcc.set(n, o + 4);
      o += 4 + l;
    }
    return { avcc, sps, pps };
  }

  static buildAvcC(sps: Uint8Array | null, pps: Uint8Array | null): Uint8Array | null {
    if (!sps || !pps || sps.length < 4) return null;
    const pr = sps[1],
      cp = sps[2],
      lv = sps[3];
    const ext = [100, 110, 122, 244, 44].includes(pr);
    const out = new Uint8Array(11 + sps.length + pps.length + (ext ? 4 : 0));
    let p = 0;
    out[p++] = 1;
    out[p++] = pr;
    out[p++] = cp;
    out[p++] = lv;
    out[p++] = 255;
    out[p++] = 0xe1;
    out[p++] = sps.length >>> 8;
    out[p++] = sps.length & 255;
    out.set(sps, p);
    p += sps.length;
    out[p++] = 1;
    out[p++] = pps.length >>> 8;
    out[p++] = pps.length & 255;
    out.set(pps, p);
    p += pps.length;
    if (ext) {
      out[p++] = 0xfd;
      out[p++] = 0xf8;
      out[p++] = 0xf8;
      out[p++] = 0;
    }
    return out;
  }

  static repairOrValidateAvcC(b: Uint8Array | null): Uint8Array | null {
    if (!b || b.length < 11 || b[0] !== 1 || (b[5] & 31) < 1) return null;
    const sl = (b[6] << 8) | b[7];
    if (sl < 4 || 8 + sl + 3 > b.length) return null;
    let sps = b.subarray(8, 8 + sl);
    if ((sps[0] & 31) === 7 && sps.length >= 5 && sps[0] === sps[1]) sps = sps.subarray(1);
    const po = 8 + sl;
    if (b[po] < 1 || po + 3 > b.length) return null;
    const pl = (b[po + 1] << 8) | b[po + 2];
    if (pl < 2 || po + 3 + pl > b.length) return null;
    let pps = b.subarray(po + 3, po + 3 + pl);
    if ((pps[0] & 31) === 8 && pps.length >= 3 && pps[0] === pps[1]) pps = pps.subarray(1);
    if ((sps[0] & 31) !== 7 || (pps[0] & 31) !== 8) return null;
    return sps.length === sl && pps.length === pl ? b : TinyMP4Muxer.buildAvcC(sps, pps);
  }

  static defaultAacAsc(sr: number, ch: number): Uint8Array {
    const f = [96e3, 88200, 64e3, 48e3, 44100, 32e3, 24e3, 22050, 16e3, 12e3, 11025, 8e3, 7350];
    let i = f.indexOf(sr);
    if (i < 0) i = 3;
    return new Uint8Array([(2 << 3) | (i >> 1), ((i & 1) << 7) | ((ch & 15) << 3)]);
  }

  addVideoSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    isKey: boolean,
    desc?: AllowSharedBufferSource
  ): void {
    const b = toU8(raw);
    const { avcc, sps, pps } = TinyMP4Muxer.toAvccAndExtractParams(b);
    if (desc && !this.avcC) {
      const d = toU8(desc);
      this.avcC = TinyMP4Muxer.repairOrValidateAvcC(d) || d;
    }
    if (!this.avcC && sps && pps) this.avcC = TinyMP4Muxer.buildAvcC(sps, pps);
    this.vSamples.push({
      data: avcc,
      ts: Math.max(0, Math.round(tsUs)),
      dur: Math.max(1, Math.round(durUs || 33333)),
      key: !!isKey,
    });
  }

  addAudioSample(
    raw: AllowSharedBufferSource,
    tsUs: number,
    durUs: number,
    desc?: AllowSharedBufferSource
  ): void {
    let d = toU8(raw);
    if (d.length > 7 && d[0] === 0xff && (d[1] & 0xf0) === 0xf0) {
      d = d.subarray(d[1] & 1 ? 7 : 9);
    }
    if (!d.length) return;
    if (desc && !this.asc) {
      const parsed = toU8(desc);
      if (parsed.length >= 2) this.asc = parsed;
    }
    this.aSamples.push({
      data: d,
      ts: Math.max(0, Math.round(tsUs)),
      dur: Math.max(1, Math.round(durUs || Math.round(1024e6 / this.sampleRate))),
    });
  }

  finalizeBlob(): Blob {
    if (!this.vSamples.length) throw new Error('No video samples encoded');
    if (!this.avcC) throw new Error('Missing H.264 SPS/PPS');

    const bx = (t: string, ...p: Uint8Array[]) => {
      let tot = 0;
      for (const x of p) tot += x.length;
      const out = new Uint8Array(8 + tot);
      const dv = new DataView(out.buffer);
      dv.setUint32(0, 8 + tot, false);
      for (let i = 0; i < 4; i++) out[4 + i] = t.charCodeAt(i);
      let off = 8;
      for (const x of p) {
        out.set(x, off);
        off += x.length;
      }
      return out;
    };

    const fbx = (t: string, v: number, fl: number, ...p: Uint8Array[]) => {
      let tot = 0;
      for (const x of p) tot += x.length;
      const out = new Uint8Array(12 + tot);
      const dv = new DataView(out.buffer);
      dv.setUint32(0, 12 + tot, false);
      for (let i = 0; i < 4; i++) out[4 + i] = t.charCodeAt(i);
      out[8] = v & 255;
      out[9] = (fl >>> 16) & 255;
      out[10] = (fl >>> 8) & 255;
      out[11] = fl & 255;
      let off = 12;
      for (const x of p) {
        out.set(x, off);
        off += x.length;
      }
      return out;
    };

    const ftyp = bx('ftyp', ascB('isom'), u32b(0x200), ascB('isomiso2avc1mp41'));
    const mc: Uint8Array[] = [];
    const vOff: number[] = [];
    const aOff: number[] = [];
    let cur = 0;
    let vi = 0;
    let ai = 0;
    const useA = this.hasAudio && this.aSamples.length > 0;
    const aLen = useA ? this.aSamples.length : 0;

    while (vi < this.vSamples.length || ai < aLen) {
      if (ai < aLen && (vi >= this.vSamples.length || this.aSamples[ai].ts <= this.vSamples[vi].ts)) {
        aOff.push(cur);
        mc.push(this.aSamples[ai].data);
        cur += this.aSamples[ai++].data.length;
      } else {
        vOff.push(cur);
        mc.push(this.vSamples[vi].data);
        cur += this.vSamples[vi++].data.length;
      }
    }

    const vSc = 9e4;
    const vSr = this.vSamples.map((s) => Math.round((s.ts * vSc) / 1e6)).sort((a, b) => a - b);
    let ctts = false;
    let mxV = 0;
    const vStts: Array<{ c: number; d: number }> = [];
    const vCtts: Array<{ c: number; o: number }> = [];
    const vStss: number[] = [];
    const vStsz: number[] = [];
    for (let i = 0; i < this.vSamples.length; i++) {
      const s = this.vSamples[i];
      const pts = Math.round((s.ts * vSc) / 1e6);
      const dts = vSr[i];
      const nx =
        i + 1 < this.vSamples.length ? vSr[i + 1] : dts + Math.max(1, Math.round((s.dur * vSc) / 1e6));
      const dlt = Math.max(1, nx - dts);
      if (vStts.length && vStts[vStts.length - 1].d === dlt) vStts[vStts.length - 1].c++;
      else vStts.push({ c: 1, d: dlt });
      const o = pts - dts;
      if (o) ctts = true;
      if (vCtts.length && vCtts[vCtts.length - 1].o === o) vCtts[vCtts.length - 1].c++;
      else vCtts.push({ c: 1, o });
      if (s.key) vStss.push(i + 1);
      vStsz.push(s.data.length);
      if (pts + dlt > mxV) mxV = pts + dlt;
    }
    if (!vStss.length) vStss.push(1);
    const vMs = Math.round((mxV * 1e3) / vSc);

    const aSc = this.sampleRate;
    let mxA = 0;
    const aStts: Array<{ c: number; d: number }> = [];
    const aStsz: number[] = [];
    if (useA) {
      for (let i = 0; i < this.aSamples.length; i++) {
        const s = this.aSamples[i];
        const ts = Math.round((s.ts * aSc) / 1e6);
        const nx =
          i + 1 < this.aSamples.length
            ? Math.round((this.aSamples[i + 1].ts * aSc) / 1e6)
            : ts + Math.max(1, Math.round((s.dur * aSc) / 1e6));
        const dlt = Math.max(1, nx - ts);
        if (aStts.length && aStts[aStts.length - 1].d === dlt) aStts[aStts.length - 1].c++;
        else aStts.push({ c: 1, d: dlt });
        aStsz.push(s.data.length);
        if (ts + dlt > mxA) mxA = ts + dlt;
      }
    }
    const aMs = useA ? Math.round((mxA * 1e3) / aSc) : 0;
    const mMs = Math.max(vMs, aMs);

    const mat = catBytes(
      u32b(0x10000),
      u32b(0),
      u32b(0),
      u32b(0),
      u32b(0x10000),
      u32b(0),
      u32b(0),
      u32b(0),
      u32b(0x40000000)
    );

    const packU32Payload = (vals: number[], addend = 0, prefix?: number): Uint8Array => {
      const hasPrefix = prefix !== undefined;
      const buf = new Uint8Array((vals.length + (hasPrefix ? 2 : 1)) * 4);
      const dv = new DataView(buf.buffer);
      let off = 0;
      if (hasPrefix) {
        dv.setUint32(off, prefix >>> 0, false);
        off += 4;
      }
      dv.setUint32(off, vals.length >>> 0, false);
      off += 4;
      for (let i = 0; i < vals.length; i++) {
        dv.setUint32(off, (vals[i] + addend) >>> 0, false);
        off += 4;
      }
      return buf;
    };

    const packPairPayload = (rows: Array<[number, number]>): Uint8Array => {
      const buf = new Uint8Array(4 + rows.length * 8);
      const dv = new DataView(buf.buffer);
      dv.setUint32(0, rows.length >>> 0, false);
      let off = 4;
      for (let i = 0; i < rows.length; i++) {
        dv.setUint32(off, rows[i][0] >>> 0, false);
        dv.setUint32(off + 4, rows[i][1] >>> 0, false);
        off += 8;
      }
      return buf;
    };

    const stco = (o: number[], b: number) => fbx('stco', 0, 0, packU32Payload(o, b));
    const stsc = () => fbx('stsc', 0, 0, u32b(1), u32b(1), u32b(1), u32b(1));
    const stsz = (s: number[]) => fbx('stsz', 0, 0, packU32Payload(s, 0, 0));
    const stts = (r: Array<{ c: number; d: number }>) =>
      fbx('stts', 0, 0, packPairPayload(r.map((x) => [x.c, x.d])));

    const dinf = bx('dinf', fbx('dref', 0, 0, u32b(1), fbx('url ', 0, 1)));
    const vSttsBox = stts(vStts);
    const vCttsBox = ctts
      ? fbx('ctts', 1, 0, packPairPayload(vCtts.map((x) => [x.c, x.o])))
      : null;
    const vStssBox = fbx('stss', 0, 0, packU32Payload(vStss));
    const vStscBox = stsc();
    const vStszBox = stsz(vStsz);

    const aSttsBox = useA ? stts(aStts) : null;
    const aStscBox = useA ? stsc() : null;
    const aStszBox = useA ? stsz(aStsz) : null;

    const mkMoov = (base: number) => {
      const mvhd = fbx(
        'mvhd',
        0,
        0,
        u32b(0),
        u32b(0),
        u32b(1e3),
        u32b(mMs),
        u32b(0x10000),
        u16b(0x100),
        new Uint8Array(10),
        mat,
        new Uint8Array(24),
        u32b(useA ? 3 : 2)
      );
      const avc1 = bx(
        'avc1',
        new Uint8Array(6),
        u16b(1),
        new Uint8Array(16),
        u16b(this.width),
        u16b(this.height),
        u32b(0x480000),
        u32b(0x480000),
        u32b(0),
        u16b(1),
        new Uint8Array(32),
        u16b(0x18),
        u16b(0xffff),
        bx('avcC', this.avcC!),
        bx('colr', ascB('nclx'), u16b(1), u16b(1), u16b(1), new Uint8Array([0]))
      );
      const vt: Uint8Array[] = [fbx('stsd', 0, 0, u32b(1), avc1), vSttsBox];
      if (vCttsBox) vt.push(vCttsBox);
      vt.push(vStssBox, vStscBox, vStszBox, stco(vOff, base));

      const trs = [
        bx(
          'trak',
          fbx(
            'tkhd',
            0,
            3,
            u32b(0),
            u32b(0),
            u32b(1),
            u32b(0),
            u32b(vMs),
            new Uint8Array(8),
            u16b(0),
            u16b(0),
            u16b(0),
            u16b(0),
            mat,
            u32b(this.width << 16),
            u32b(this.height << 16)
          ),
          bx(
            'mdia',
            fbx('mdhd', 0, 0, u32b(0), u32b(0), u32b(vSc), u32b(mxV), u16b(0x55c4), u16b(0)),
            fbx('hdlr', 0, 0, u32b(0), ascB('vide'), new Uint8Array(12), ascB('VideoHandler\0')),
            bx('minf', fbx('vmhd', 0, 1, new Uint8Array(8)), dinf, bx('stbl', ...vt))
          )
        ),
      ];
      if (useA) {
        const asc = this.asc || TinyMP4Muxer.defaultAacAsc(this.sampleRate, this.channels);
        const dsi = catBytes(new Uint8Array([5, asc.length]), asc);
        const dc = catBytes(
          new Uint8Array([4, 13 + dsi.length, 0x40, 0x15, 0, 0, 0]),
          u32b(128e3),
          u32b(128e3),
          dsi
        );
        const esp = catBytes(u16b(2), new Uint8Array([0]), dc, new Uint8Array([6, 1, 2]));
        const mp4a = bx(
          'mp4a',
          new Uint8Array(6),
          u16b(1),
          new Uint8Array(8),
          u16b(this.channels),
          u16b(16),
          u16b(0),
          u16b(0),
          u32b(this.sampleRate << 16),
          fbx('esds', 0, 0, new Uint8Array([3, esp.length]), esp)
        );
        trs.push(
          bx(
            'trak',
            fbx(
              'tkhd',
              0,
              3,
              u32b(0),
              u32b(0),
              u32b(2),
              u32b(0),
              u32b(aMs),
              new Uint8Array(8),
              u16b(0),
              u16b(0),
              u16b(0x100),
              u16b(0),
              mat,
              u32b(0),
              u32b(0)
            ),
            bx(
              'mdia',
              fbx('mdhd', 0, 0, u32b(0), u32b(0), u32b(aSc), u32b(mxA), u16b(0x55c4), u16b(0)),
              fbx('hdlr', 0, 0, u32b(0), ascB('soun'), new Uint8Array(12), ascB('SoundHandler\0')),
              bx(
                'minf',
                fbx('smhd', 0, 0, new Uint8Array(4)),
                dinf,
                bx(
                  'stbl',
                  fbx('stsd', 0, 0, u32b(1), mp4a),
                  aSttsBox!,
                  aStscBox!,
                  aStszBox!,
                  stco(aOff, base)
                )
              )
            )
          )
        );
      }
      return bx('moov', mvhd, ...trs);
    };

    const m0 = mkMoov(0);
    const moov = mkMoov(ftyp.length + m0.length + 8);
    const mh = catBytes(u32b(8 + cur), ascB('mdat'));
    return new Blob([ftyp as BlobPart, moov as BlobPart, mh as BlobPart, ...(mc as BlobPart[])], {
      type: 'video/mp4',
    });
  }
}

interface WebMPacket {
  t: number;
  ms: number;
  k: boolean;
  d: Uint8Array;
}

export class TinyWebMMuxer {
  width: number;
  height: number;
  vCodec: string;
  hasAudio: boolean;
  sampleRate: number;
  channels: number;
  pk: WebMPacket[] = [];
  maxMs = 0;

  constructor({
    width,
    height,
    vCodec = 'V_VP9',
    hasAudio = false,
    sampleRate = 48000,
    channels = 2,
  }: {
    width: number;
    height: number;
    vCodec?: string;
    hasAudio?: boolean;
    sampleRate?: number;
    channels?: number;
  }) {
    this.width = width;
    this.height = height;
    this.vCodec = vCodec;
    this.hasAudio = !!hasAudio;
    this.sampleRate = sampleRate;
    this.channels = channels;
  }

  addVideoSample(
    b: AllowSharedBufferSource,
    tsUs: number,
    dUs: number,
    k: boolean,
    _desc?: AllowSharedBufferSource
  ): void {
    const ms = Math.max(0, Math.round(tsUs / 1e3));
    const d = Math.max(1, Math.round((dUs || 33333) / 1e3));
    if (ms + d > this.maxMs) this.maxMs = ms + d;
    this.pk.push({ t: 1, ms, k: !!k, d: toU8(b) });
  }

  addAudioSample(
    b: AllowSharedBufferSource,
    tsUs: number,
    dUs: number,
    _desc?: AllowSharedBufferSource
  ): void {
    const ms = Math.max(0, Math.round(tsUs / 1e3));
    const d = Math.max(1, Math.round((dUs || 2e4) / 1e3));
    if (ms + d > this.maxMs) this.maxMs = ms + d;
    this.pk.push({ t: 2, ms, k: true, d: toU8(b) });
  }

  finalizeBlob(): Blob {
    if (!this.pk.length) throw new Error('No WebM frames');
    this.pk.sort((a, b) => a.ms - b.ms || a.t - b.t);
    const vn = (l: number) => {
      for (let n = 1; n <= 4; n++) {
        if (l <= (1 << (7 * n)) - 2) {
          const o = new Uint8Array(n);
          let v = l;
          for (let i = n - 1; i >= 0; i--) {
            o[i] = v & 255;
            v >>>= 8;
          }
          o[0] |= 1 << (8 - n);
          return o;
        }
      }
      throw new Error('EBML');
    };
    const idB = (h: number) => {
      const a: number[] = [];
      while (h > 0) {
        a.unshift(h & 255);
        h = Math.floor(h / 256);
      }
      return new Uint8Array(a);
    };
    const el = (id: number, ...p: Uint8Array[]) => {
      let tot = 0;
      for (const x of p) tot += x.length;
      const idBytes = idB(id);
      const lenBytes = vn(tot);
      const out = new Uint8Array(idBytes.length + lenBytes.length + tot);
      out.set(idBytes, 0);
      out.set(lenBytes, idBytes.length);
      let off = idBytes.length + lenBytes.length;
      for (const x of p) {
        out.set(x, off);
        off += x.length;
      }
      return out;
    };
    const ui = (v: number) => {
      if (!v) return new Uint8Array([0]);
      const a: number[] = [];
      let x = Math.floor(v);
      while (x > 0) {
        a.unshift(x & 255);
        x = Math.floor(x / 256);
      }
      return new Uint8Array(a);
    };
    const f64 = (v: number) => {
      const b = new ArrayBuffer(8);
      new DataView(b).setFloat64(0, v, false);
      return new Uint8Array(b);
    };
    const hdr = el(
      0x1a45dfa3,
      el(0x4286, ui(1)),
      el(0x42f7, ui(1)),
      el(0x42f2, ui(4)),
      el(0x42f3, ui(8)),
      el(0x4282, ascB('webm')),
      el(0x4287, ui(4)),
      el(0x4285, ui(2))
    );
    const info = el(
      0x1549a966,
      el(0x2ad7b1, ui(1e6)),
      el(0x4489, f64(Math.max(100, this.maxMs))),
      el(0x4d80, ascB('RoyalCut')),
      el(0x5741, ascB('RoyalCut'))
    );
    const te = [
      el(
        0xae,
        el(0xd7, ui(1)),
        el(0x73c5, ui(1)),
        el(0x83, ui(1)),
        el(0x86, ascB(this.vCodec)),
        el(0xe0, el(0xb0, ui(this.width)), el(0xba, ui(this.height)))
      ),
    ];
    if (this.hasAudio && this.pk.some((p) => p.t === 2)) {
      const oh = new Uint8Array(19);
      oh.set(ascB('OpusHead'), 0);
      oh[8] = 1;
      oh[9] = this.channels;
      new DataView(oh.buffer).setUint32(12, this.sampleRate, true);
      te.push(
        el(
          0xae,
          el(0xd7, ui(2)),
          el(0x73c5, ui(2)),
          el(0x83, ui(2)),
          el(0x86, ascB('A_OPUS')),
          el(0x63a2, oh),
          el(0xe1, el(0xb5, f64(this.sampleRate)), el(0x9f, ui(this.channels)))
        )
      );
    }
    const cls: Array<{ ms: number; bl: Uint8Array[] }> = [];
    let cur: { ms: number; bl: Uint8Array[] } | null = null;
    for (const p of this.pk) {
      if (!cur || (p.t === 1 && p.k && p.ms - cur.ms >= 1500) || p.ms - cur.ms > 3e4) {
        if (cur) cls.push(cur);
        cur = { ms: p.ms, bl: [] };
      }
      const rel = Math.max(-32768, Math.min(32767, p.ms - cur.ms));
      cur.bl.push(el(0xa3, new Uint8Array([0x80 | p.t, (rel >> 8) & 255, rel & 255, p.k ? 0x80 : 0]), p.d));
    }
    if (cur) cls.push(cur);
    return new Blob(
      [
        hdr as BlobPart,
        el(
          0x18538067,
          info,
          el(0x1654ae6b, ...te),
          ...cls.map((c) => el(0x1f43b675, el(0xe7, ui(c.ms)), ...c.bl))
        ) as BlobPart,
      ],
      { type: 'video/webm' }
    );
  }
}

export function audioBufferToWavBlob(ab: AudioBuffer): Blob {
  const ch = Math.min(2, ab.numberOfChannels);
  const sr = ab.sampleRate;
  const len = ab.length;
  const db = len * ch * 2;
  const buf = new ArrayBuffer(44 + db);
  const v = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, 36 + db, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, db, true);
  const cs = Array.from({ length: ch }, (_, c) => ab.getChannelData(c));
  let p = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, cs[c][i]));
      v.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      p += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}
