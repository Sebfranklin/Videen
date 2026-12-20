const vttTime = (sec: number): string => {
  const s = Math.max(0, sec || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const secPart = s - h * 3600 - m * 60;
  const whole = Math.floor(secPart);
  const ms = Math.round((secPart - whole) * 1000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${p2(h)}:${p2(m)}:${p2(whole)}.${String(ms).padStart(3, '0')}`;
};

/** Build a WebVTT subtitle track from caption items (embedded, players can toggle it). */
export function captionsToVtt(items: Array<{ start: number; end: number; text: string }>): string {
  const cues = (items || [])
    .filter((c) => c && c.text && c.text.trim() && c.end > c.start)
    .sort((a, b) => a.start - b.start)
    .map((c, i) => `${i + 1}\n${vttTime(c.start)} --> ${vttTime(c.end)}\n${c.text.trim()}`);
  return cues.length ? `WEBVTT\n\n${cues.join('\n\n')}\n` : '';
}
