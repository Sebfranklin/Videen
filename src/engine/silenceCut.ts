// One-tap silence cutting from Whistle word timings: find gaps between
// spoken words, split media tracks at the gap edges, drop the silent pieces,
// and ripple captions/overlays back. Pure project transform — fully undoable
// through the store's normal undo (updateProject records a snapshot).

import type { Project, Track, TranscriptWordItem } from '../types/studio';
import { computeTimeline } from './renderer';

export interface SilenceGap {
  /** Timeline seconds where the silence starts (end of previous word). */
  start: number;
  /** Timeline seconds where speech resumes (start of next word). */
  end: number;
  duration: number;
}

export function findSilenceGaps(
  words: TranscriptWordItem[],
  opts?: { minGapSec?: number; keepPadSec?: number }
): SilenceGap[] {
  const minGap = opts?.minGapSec ?? 0.6;
  const pad = opts?.keepPadSec ?? 0.12;
  const sorted = [...(words || [])].filter((w) => w && w.end > w.start).sort((a, b) => a.start - b.start);
  const gaps: SilenceGap[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const gapStart = sorted[i - 1].end + pad;
    const gapEnd = sorted[i].start - pad;
    if (gapEnd - gapStart >= minGap) {
      gaps.push({ start: Number(gapStart.toFixed(3)), end: Number(gapEnd.toFixed(3)), duration: Number((gapEnd - gapStart).toFixed(3)) });
    }
  }
  return gaps;
}

function cloneTrackAt(tr: Track, labelSuffix: string): Track {
  const rt = structuredClone(tr);
  rt.id = 't_' + Math.random().toString(36).slice(2, 7);
  rt.label = `${tr.label || 'Clip'}${labelSuffix}`;
  rt.transition = { type: 'cut', sec: 0 };
  return rt;
}

/** Split one track at timeline time `at` (must fall strictly inside its span). Returns [left, right] or null. */
function splitTrackAtTime(tr: Track, spanStart: number, at: number): [Track, Track] | null {
  const off = at - spanStart;
  const dur = tr.type === 'video' ? Math.max(0.2, (Number(tr.out) || 1) - (Number(tr.in) || 0)) / Math.max(0.25, Math.min(4, Number(tr.speed) || 1)) : Number(tr.duration || 0);
  if (off <= 0.08 || off >= dur - 0.08) return null;
  const rt = cloneTrackAt(tr, ' (2)');
  if (tr.type === 'video') {
    const ss = (tr.in || 0) + off * (tr.speed || 1);
    rt.in = Number(ss.toFixed(2));
    tr.out = Number(ss.toFixed(2));
  } else {
    rt.duration = Number((dur - off).toFixed(2));
    tr.duration = Number(off.toFixed(2));
  }
  return [tr, rt];
}

export interface SilenceCutResult {
  project: Project;
  removedSec: number;
  gapsRemoved: number;
}

/**
 * Remove the given timeline ranges from media tracks and ripple everything
 * (captions, overlays, word timings) back by the removed amounts.
 * Card tracks are never dropped; a range fully covering a card shortens it
 * from the front instead (duration shrinks), keeping the project valid.
 */
export function cutSilences(project: Project, gaps: SilenceGap[]): SilenceCutResult {
  if (!gaps.length) return { project, removedSec: 0, gapsRemoved: 0 };
  const draft = structuredClone(project);
  const ranges = [...gaps].sort((a, b) => a.start - b.start);

  // 1) Split media tracks at every range edge (work back-to-front per track).
  const { spans } = computeTimeline(draft);
  // Recompute iteratively: split from the last range backwards so earlier
  // span positions stay valid.
  for (let gi = ranges.length - 1; gi >= 0; gi--) {
    const g = ranges[gi];
    for (const edge of [g.end, g.start]) {
      const now = computeTimeline(draft).spans;
      for (let i = now.length - 1; i >= 0; i--) {
        const sp = now[i];
        if (edge <= sp.start + 0.08 || edge >= sp.end - 0.08) continue;
        if (sp.track.type !== 'video') continue; // only media gets split; cards handled below
        const res = splitTrackAtTime(draft.tracks[sp.index], sp.start, edge);
        if (res) draft.tracks.splice(sp.index + 1, 0, res[1]);
      }
    }
  }

  // 2) Drop media segments fully inside a removed range; shrink cards that
  //    overlap a range from their front.
  const after = computeTimeline(draft).spans;
  const removedByIndex = new Set<number>();
  for (const sp of after) {
    const inside = ranges.some((g) => sp.start >= g.start - 0.01 && sp.end <= g.end + 0.01);
    if (!inside) continue;
    if (sp.track.type === 'video') {
      removedByIndex.add(sp.index);
    } else if (sp.track.type === 'image') {
      removedByIndex.add(sp.index);
    }
  }
  draft.tracks = draft.tracks.filter((_, i) => !removedByIndex.has(i));

  // Card front-shrink: for each range, shorten the card spanning its start.
  {
    const now = computeTimeline(draft).spans;
    for (const g of ranges) {
      const sp = now.find((s) => g.start >= s.start && g.start < s.end && s.track.type === 'card');
      if (sp) {
        const shrink = Math.min(g.end - g.start, sp.dur - 0.3);
        if (shrink > 0) sp.track.duration = Number(Math.max(0.3, sp.dur - shrink).toFixed(2));
      }
    }
  }

  // 3) Ripple captions, overlays, and word timings back by removed amounts.
  const shift = (t: number): number => {
    let removed = 0;
    for (const g of ranges) {
      if (t <= g.start) break;
      removed += Math.min(t, g.end) - g.start;
      if (t < g.end) break;
    }
    return Number(Math.max(0, t - removed).toFixed(3));
  };
  const clampInside = (t: number): number => {
    for (const g of ranges) {
      if (t > g.start && t < g.end) return g.start;
      if (t >= g.end) continue;
    }
    return t;
  };
  draft.captions.items = draft.captions.items
    .map((c) => {
      const start = shift(clampInside(c.start));
      const end = shift(clampInside(c.end));
      return { ...c, start, end: Math.max(start + 0.1, end) };
    })
    .filter((c) => c.text.trim());
  if (draft.captions.transcriptWords) {
    draft.captions.transcriptWords = draft.captions.transcriptWords.map((w) => ({
      ...w,
      start: shift(clampInside(w.start)),
      end: shift(clampInside(w.end)),
    }));
  }
  draft.overlays = draft.overlays.map((o) => ({
    ...o,
    start: shift(clampInside(o.start)),
    end: Math.max(shift(clampInside(o.start)) + 0.1, shift(clampInside(o.end))),
  }));

  const removedSec = ranges.reduce((n, g) => n + (g.end - g.start), 0);
  void spans;
  return { project: draft, removedSec: Number(removedSec.toFixed(2)), gapsRemoved: ranges.length };
}
