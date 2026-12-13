export type RulerMark = { pct: number; label: string };

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Human timecode. MM:SS.d by default, MM:SS when decimals = 0. Rounding is done in tenths so ticks stay unambiguous. */
export const formatTC = (sec: number, decimals: 0 | 1 = 1): string => {
  const s = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const tenths = Math.round(s * 10);
  const totalWhole = Math.floor(tenths / 10);
  const minutes = Math.floor(totalWhole / 60);
  const secs = totalWhole % 60;
  if (decimals === 0) return `${pad2(minutes)}:${pad2(secs)}`;
  return `${pad2(minutes)}:${pad2(secs)}.${tenths % 10}`;
};

const TICK_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];

/** Ruler marks from 0% to 100%. Interval is chosen so labels never collide from rounding, and the last mark is exactly the total. */
export const buildRulerMarks = (totalSec: number): RulerMark[] => {
  const total = Math.max(0, Number.isFinite(totalSec) ? totalSec : 0);
  if (total <= 0) {
    return [
      { pct: 0, label: formatTC(0) },
      { pct: 100, label: formatTC(0) },
    ];
  }
  const raw = total / 5;
  const step = TICK_STEPS.find((s) => s >= raw) ?? TICK_STEPS[TICK_STEPS.length - 1];
  const decimals: 0 | 1 = step < 1 ? 1 : 0;

  const marks: RulerMark[] = [];
  for (let t = 0; t < total - step * 0.5; t += step) {
    marks.push({ pct: (t / total) * 100, label: formatTC(t, decimals) });
  }
  marks.push({ pct: 100, label: formatTC(total) });

  // Drop a regular tick whose label rounds to the endpoint label (can only happen just below the total).
  return marks.filter((m, i) => i === marks.length - 1 || m.label !== marks[marks.length - 1].label);
};
