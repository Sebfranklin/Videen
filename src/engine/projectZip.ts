// Portable project bundles: a .zip (STORE method — media is already
// compressed) holding project.json plus every asset blob under assets/<id>.
// Reading supports STORE entries only, which is exactly what we write; the
// plain .json backup remains the human-editable escape hatch.

import type { AssetMeta } from '../types/studio';

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function zipStore(entries: ZipEntry[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const push = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };
  for (const e of entries) {
    const nameBytes = enc.encode(e.name);
    const crc = crc32(e.data);
    const dv = new DataView(new ArrayBuffer(30));
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0x0800, true); // UTF-8 flag
    dv.setUint16(8, 0, true); // STORE
    dv.setUint16(10, 0, true);
    dv.setUint16(12, 0x21, true); // 1980-01-01
    dv.setUint32(14, crc, true);
    dv.setUint32(18, e.data.length, true);
    dv.setUint32(22, e.data.length, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    const localOffset = offset;
    push(new Uint8Array(dv.buffer));
    push(nameBytes);
    push(e.data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, 0, true);
    cd.setUint16(14, 0x21, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, e.data.length, true);
    cd.setUint32(24, e.data.length, true);
    cd.setUint16(28, nameBytes.length, true);
    cd.setUint32(42, localOffset, true);
    central.push(new Uint8Array(cd.buffer));
    central.push(nameBytes);
  }
  const centralStart = offset;
  let centralSize = 0;
  for (const c of central) {
    push(c);
    centralSize += c.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, centralStart, true);
  push(new Uint8Array(end.buffer));

  const out = new Uint8Array(offset);
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  return out;
}

const MAX_ZIP_ENTRIES = 512;
const RESERVED_ASSET_IDS = new Set(['__proto__', 'constructor', 'prototype', '.', '..']);

export function isValidBundleAssetId(id: string): boolean {
  if (!id || typeof id !== 'string') return false;
  if (RESERVED_ASSET_IDS.has(id)) return false;
  if (id.includes('..') || id.includes('/') || id.includes('\\') || id.includes('\0')) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(id);
}

export function unzipStore(data: Uint8Array): ZipEntry[] {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const entries: ZipEntry[] = [];
  const seenNames = new Set<string>();
  let p = 0;
  while (p + 30 <= data.length && dv.getUint32(p, true) === 0x04034b50) {
    if (entries.length >= MAX_ZIP_ENTRIES) {
      throw new Error(`ZIP bundle exceeds maximum entry count (${MAX_ZIP_ENTRIES})`);
    }
    const method = dv.getUint16(p + 8, true);
    const crc = dv.getUint32(p + 14, true);
    const size = dv.getUint32(p + 18, true);
    const nameLen = dv.getUint16(p + 26, true);
    const extraLen = dv.getUint16(p + 28, true);
    const nameStart = p + 30;
    if (nameStart + nameLen > data.length) {
      throw new Error('Truncated ZIP entry header');
    }
    const name = dec.decode(data.subarray(nameStart, nameStart + nameLen));
    if (seenNames.has(name)) {
      throw new Error(`Duplicate ZIP entry (${name})`);
    }
    seenNames.add(name);
    const bodyStart = nameStart + nameLen + extraLen;
    if (bodyStart > data.length || size > data.length - bodyStart) {
      throw new Error(`Truncated ZIP entry body (${name})`);
    }
    const body = data.slice(bodyStart, bodyStart + size);
    if (method !== 0) throw new Error(`Unsupported ZIP entry compression (${name})`);
    if (crc32(body) !== crc) throw new Error(`ZIP entry failed checksum (${name})`);
    entries.push({ name, data: body });
    p = bodyStart + size;
  }
  return entries;
}

export interface ProjectBundle {
  project: unknown;
  assets: Array<{ id: string; meta: Record<string, unknown>; blob: Blob }>;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

export async function buildProjectZip(
  project: unknown,
  assets: Array<{ id: string; meta: Record<string, unknown>; blob: Blob }>
): Promise<Uint8Array> {
  const entries: ZipEntry[] = [
    { name: 'project.json', data: enc.encode(JSON.stringify(project, null, 2)) },
  ];
  const seenIds = new Set<string>();
  for (const a of assets) {
    if (!isValidBundleAssetId(a.id)) {
      throw new Error(`Invalid asset ID for project bundle (${String(a.id)})`);
    }
    if (seenIds.has(a.id)) {
      throw new Error(`Duplicate asset ID for project bundle (${a.id})`);
    }
    seenIds.add(a.id);
    entries.push({
      name: `assets/${a.id}`,
      data: new Uint8Array(await a.blob.arrayBuffer()),
    });
    entries.push({
      name: `assets/${a.id}.meta.json`,
      data: enc.encode(JSON.stringify(a.meta)),
    });
  }
  return zipStore(entries);
}

export async function parseProjectZip(data: Uint8Array): Promise<ProjectBundle> {
  const entries = unzipStore(data);
  const projectEntry = entries.find((e) => e.name === 'project.json');
  if (!projectEntry) throw new Error('Not a Videen project bundle (missing project.json)');
  const project = JSON.parse(dec.decode(projectEntry.data));
  if (!isPlainObject(project)) {
    throw new Error('Invalid Videen project bundle (project.json must be an object)');
  }
  const byId = new Map<string, { meta?: Record<string, unknown>; blob?: Uint8Array; mime?: string }>();
  for (const e of entries) {
    if (!e.name.startsWith('assets/')) continue;
    const rest = e.name.slice('assets/'.length);
    if (rest.endsWith('.meta.json')) {
      const id = rest.slice(0, -'.meta.json'.length);
      if (!isValidBundleAssetId(id)) {
        throw new Error(`Invalid asset ID in ZIP bundle (${id})`);
      }
      const parsedMeta = JSON.parse(dec.decode(e.data));
      if (!isPlainObject(parsedMeta)) {
        throw new Error(`Invalid asset metadata in ZIP bundle (${id})`);
      }
      byId.set(id, { ...(byId.get(id) || {}), meta: parsedMeta });
    } else {
      if (!isValidBundleAssetId(rest)) {
        throw new Error(`Invalid asset ID in ZIP bundle (${rest})`);
      }
      byId.set(rest, { ...(byId.get(rest) || {}), blob: e.data });
    }
  }
  const assets: ProjectBundle['assets'] = [];
  for (const [id, rec] of byId) {
    if (!rec.blob) continue;
    const mime =
      (rec.meta?.mime as string) ||
      (id.endsWith('.png') ? 'image/png' : id.endsWith('.mp3') ? 'audio/mpeg' : 'application/octet-stream');
    const bytes = new Uint8Array(rec.blob);
    assets.push({
      id,
      meta: rec.meta || {},
      blob: new Blob([bytes.buffer as ArrayBuffer], { type: mime }),
    });
  }
  return { project, assets };
}

export function bundleAssetToMeta(entry: ProjectBundle['assets'][number]): AssetMeta {
  const m = entry.meta || {};
  const mime = String(m.mime || entry.blob.type || 'application/octet-stream');
  const rawType = m.type;
  const type: AssetMeta['type'] =
    rawType === 'image' || rawType === 'video' || rawType === 'audio'
      ? rawType
      : mime.startsWith('image/')
      ? 'image'
      : mime.startsWith('audio/')
      ? 'audio'
      : 'video';
  return {
    id: entry.id,
    type,
    name: String(m.name || entry.id),
    mime,
    blob: entry.blob,
    width: Number(m.width || 0),
    height: Number(m.height || 0),
    duration: Number(m.duration || 0),
    thumbUrl: '',
    hasAudio: Boolean(m.hasAudio ?? type === 'audio'),
  };
}
