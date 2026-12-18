import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, Square } from 'lucide-react';
import { getAudioCtx, playAuditionClip, stopAuditionAudio } from '../engine/audio';
import { formatTC } from '../engine/timecode';

export interface AudioWaveformEditorProps {
  buffer: AudioBuffer;
  accentColor: string;
  inSec: number;
  outSec: number;
  fadeIn: number;
  fadeOut: number;
  vol: number;
  speed?: number;
  muted?: boolean;
  allowTrimHandles?: boolean;
  onChangeStart?: () => void;
  onChangeTrim?: (nextIn: number, nextOut: number) => void;
  onChangeFades?: (nextFadeIn: number, nextFadeOut: number) => void;
  onResetTrim?: () => void;
}

type DragTarget = 'in' | 'out' | 'fadeIn' | 'fadeOut' | null;

export const AudioWaveformEditor: React.FC<AudioWaveformEditorProps> = ({
  buffer,
  accentColor,
  inSec,
  outSec,
  fadeIn,
  fadeOut,
  vol,
  speed = 1,
  muted = false,
  allowTrimHandles = true,
  onChangeStart,
  onChangeTrim,
  onChangeFades,
  onResetTrim,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 340, height: 84 });
  const [dragTarget, setDragTarget] = useState<DragTarget>(null);
  const [dragLabel, setDragLabel] = useState<string | null>(null);
  const [auditioning, setAuditioning] = useState(false);
  const [auditionPos, setAuditionPos] = useState<number | null>(null);

  const dragRef = useRef<{
    target: DragTarget;
    startX: number;
    initIn: number;
    initOut: number;
    initFadeIn: number;
    initFadeOut: number;
  } | null>(null);

  const auditionMetaRef = useRef<{
    ctxStartTime: number;
    srcStartSec: number;
    speed: number;
    rafId: number | null;
  } | null>(null);

  const dur = Math.max(0.2, buffer.duration);
  const safeIn = Math.max(0, Math.min(dur - 0.1, inSec));
  const safeOut = Math.max(safeIn + 0.1, Math.min(dur, outSec));
  const clipTlDur = Math.max(0.1, (safeOut - safeIn) / Math.max(0.25, speed));

  // Precompute downsampled peak bins once per buffer
  const peaks = useMemo(() => {
    const ch0 = buffer.getChannelData(0);
    const bins = 180;
    const out = new Float32Array(bins);
    const step = Math.max(1, Math.floor(ch0.length / bins));
    for (let i = 0; i < bins; i++) {
      let pk = 0;
      const s0 = i * step;
      const s1 = Math.min(ch0.length, s0 + step);
      const jump = Math.max(1, Math.floor((s1 - s0) / 32));
      for (let s = s0; s < s1; s += jump) {
        const v = Math.abs(ch0[s]);
        if (v > pk) pk = v;
      }
      out[i] = pk;
    }
    return out;
  }, [buffer]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 40) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const stopAudition = useCallback(() => {
    stopAuditionAudio();
    if (auditionMetaRef.current?.rafId != null) {
      cancelAnimationFrame(auditionMetaRef.current.rafId);
    }
    auditionMetaRef.current = null;
    setAuditioning(false);
    setAuditionPos(null);
  }, []);

  useEffect(() => () => stopAudition(), [stopAudition]);

  const startAudition = useCallback(
    (fromSrcSec?: number) => {
      const info = playAuditionClip({
        buffer,
        inSec: safeIn,
        outSec: safeOut,
        fadeIn,
        fadeOut,
        vol: muted ? 0.05 : Math.max(0.05, vol),
        speed,
        startAtSrcSec: fromSrcSec,
        onEnded: () => {
          if (auditionMetaRef.current?.rafId != null) {
            cancelAnimationFrame(auditionMetaRef.current.rafId);
          }
          auditionMetaRef.current = null;
          setAuditioning(false);
          setAuditionPos(null);
        },
      });
      setAuditioning(true);
      const tick = () => {
        const ctx = getAudioCtx();
        const elapsed = Math.max(0, ctx.currentTime - info.ctxStartTime);
        const curSrc = info.srcStartSec + elapsed * info.speed;
        if (curSrc >= safeOut) {
          setAuditionPos(null);
          setAuditioning(false);
          return;
        }
        setAuditionPos(curSrc);
        const id = requestAnimationFrame(tick);
        if (auditionMetaRef.current) auditionMetaRef.current.rafId = id;
      };
      const rafId = requestAnimationFrame(tick);
      auditionMetaRef.current = {
        ctxStartTime: info.ctxStartTime,
        srcStartSec: info.srcStartSec,
        speed: info.speed,
        rafId,
      };
    },
    [buffer, fadeIn, fadeOut, muted, safeIn, safeOut, speed, vol]
  );

  // Draw waveform, trimmed masks, fade curves, and audition playhead
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = size.width;
    const h = size.height;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Subtle center axis
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.fillRect(0, h / 2 - 0.5, w, 1);

    const inX = (safeIn / dur) * w;
    const outX = (safeOut / dur) * w;

    // Effective fade durations clamped cleanly to clip timeline length
    let effFi = Math.max(0, fadeIn);
    let effFo = Math.max(0, fadeOut);
    if (effFi + effFo > clipTlDur) {
      const sc = clipTlDur / Math.max(0.001, effFi + effFo);
      effFi *= sc;
      effFo *= sc;
    }
    const fiX = inX + ((effFi * speed) / dur) * w;
    const foX = outX - ((effFo * speed) / dur) * w;

    // Draw waveform bars
    const barCount = peaks.length;
    const stepW = w / barCount;
    const barW = Math.max(1.2, stepW - 1.2);
    const volScale = muted ? 0.25 : Math.min(1.15, Math.max(0.2, vol));

    for (let i = 0; i < barCount; i++) {
      const x = i * stepW;
      const midX = x + barW / 2;
      const inside = midX >= inX && midX <= outX;

      let env = 1;
      if (inside) {
        if (fiX > inX && midX < fiX) {
          env = Math.max(0.08, (midX - inX) / (fiX - inX));
        }
        if (foX < outX && midX > foX) {
          env = Math.min(env, Math.max(0.08, (outX - midX) / (outX - foX)));
        }
      }

      const amp = peaks[i] * (inside ? env * volScale : 0.75);
      const bh = Math.max(2, Math.min(h - 14, amp * (h - 16)));
      ctx.fillStyle = inside && !muted ? accentColor : 'rgba(148, 163, 184, 0.28)';
      ctx.beginPath();
      ctx.roundRect(x + 0.5, (h - bh) / 2, barW, bh, 1);
      ctx.fill();
    }

    // Trimmed-out shade overlays
    if (inX > 1) {
      ctx.fillStyle = 'rgba(9, 9, 11, 0.56)';
      ctx.fillRect(0, 0, inX, h);
    }
    if (outX < w - 1) {
      ctx.fillStyle = 'rgba(9, 9, 11, 0.56)';
      ctx.fillRect(outX, 0, w - outX, h);
    }

    // Fade envelope curve overlay inside active span
    if (outX - inX > 6 && (effFi > 0.01 || effFo > 0.01)) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(inX, h);
      ctx.lineTo(fiX, 5);
      ctx.lineTo(foX, 5);
      ctx.lineTo(outX, h);
      ctx.lineTo(outX, 0);
      ctx.lineTo(inX, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(9, 9, 11, 0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(inX, h - 2);
      ctx.lineTo(fiX, 5);
      ctx.lineTo(foX, 5);
      ctx.lineTo(outX, h - 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // Active audition playhead
    if (auditionPos != null) {
      const px = Math.max(0, Math.min(w, (auditionPos / dur) * w));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - 1, 0, 2, h);
    }

    ctx.restore();
  }, [accentColor, auditionPos, clipTlDur, dur, fadeIn, fadeOut, muted, peaks, safeIn, safeOut, size, speed, vol]);

  const beginDrag = (target: DragTarget, e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onChangeStart?.();
    setDragTarget(target);
    dragRef.current = {
      target,
      startX: e.clientX,
      initIn: safeIn,
      initOut: safeOut,
      initFadeIn: fadeIn,
      initFadeOut: fadeOut,
    };
  };

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || !d.target) return;
    e.preventDefault();
    const dx = e.clientX - d.startX;
    const dSec = (dx / Math.max(40, size.width)) * dur;

    if (d.target === 'in' && onChangeTrim) {
      const nextIn = Number(Math.max(0, Math.min(d.initOut - 0.15, d.initIn + dSec)).toFixed(2));
      setDragLabel(`Start ${formatTC(nextIn)}`);
      onChangeTrim(nextIn, d.initOut);
    } else if (d.target === 'out' && onChangeTrim) {
      const nextOut = Number(Math.max(d.initIn + 0.15, Math.min(dur, d.initOut + dSec)).toFixed(2));
      setDragLabel(`End ${formatTC(nextOut)}`);
      onChangeTrim(d.initIn, nextOut);
    } else if (d.target === 'fadeIn' && onChangeFades) {
      const maxFade = Math.min(8, clipTlDur * 0.85);
      const nextFi = Number(Math.max(0, Math.min(maxFade, d.initFadeIn + dSec / Math.max(0.25, speed))).toFixed(2));
      setDragLabel(`Fade In ${nextFi.toFixed(1)}s`);
      onChangeFades(nextFi, d.initFadeOut);
    } else if (d.target === 'fadeOut' && onChangeFades) {
      const maxFade = Math.min(8, clipTlDur * 0.85);
      const nextFo = Number(Math.max(0, Math.min(maxFade, d.initFadeOut - dSec / Math.max(0.25, speed))).toFixed(2));
      setDragLabel(`Fade Out ${nextFo.toFixed(1)}s`);
      onChangeFades(d.initFadeIn, nextFo);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragTarget(null);
    setDragLabel(null);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {}
  };

  const inPct = (safeIn / dur) * 100;
  const outPct = (safeOut / dur) * 100;
  let effFi = Math.max(0, fadeIn);
  let effFo = Math.max(0, fadeOut);
  if (effFi + effFo > clipTlDur) {
    const sc = clipTlDur / Math.max(0.001, effFi + effFo);
    effFi *= sc;
    effFo *= sc;
  }
  const fiPct = Math.min(outPct, inPct + ((effFi * speed) / dur) * 100);
  const foPct = Math.max(inPct, outPct - ((effFo * speed) / dur) * 100);
  const isTrimmed = safeIn > 0.05 || safeOut < dur - 0.05;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => (auditioning ? stopAudition() : startAudition())}
            aria-label={auditioning ? 'Stop audio preview' : 'Preview trimmed audio'}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
              auditioning
                ? 'bg-red-600 text-white'
                : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300/80 dark:hover:bg-zinc-700'
            }`}
          >
            {auditioning ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
            <span>{auditioning ? 'Stop' : 'Preview'}</span>
          </button>

          <span className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400 truncate">
            {formatTC(safeIn)} to {formatTC(safeOut)}, {clipTlDur.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {dragLabel && (
            <span className="text-[11px] font-mono-tabular font-semibold text-blue-500">{dragLabel}</span>
          )}
          {onResetTrim && isTrimmed && (
            <button
              type="button"
              onClick={onResetTrim}
              title="Reset trim to full audio"
              className="h-7 px-2 rounded-lg text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Full</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Waveform Stage */}
      <div
        ref={containerRef}
        onClick={(e) => {
          if (dragRef.current) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
          const clickedSec = ratio * dur;
          if (clickedSec >= safeIn && clickedSec <= safeOut) {
            startAudition(clickedSec);
          }
        }}
        className="relative h-20 rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden select-none cursor-pointer"
      >
        <canvas ref={canvasRef} className="block w-full h-full" />

        {/* Active Region Border */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 border-y-2"
          style={{
            left: `${inPct}%`,
            width: `${Math.max(0.5, outPct - inPct)}%`,
            borderColor: accentColor,
          }}
        />

        {/* Draggable Left Trim Handle (In) */}
        {allowTrimHandles && onChangeTrim && (
          <div
            role="slider"
            aria-label="Trim audio start"
            aria-valuemin={0}
            aria-valuemax={Number(safeOut.toFixed(2))}
            aria-valuenow={Number(safeIn.toFixed(2))}
            onPointerDown={(e) => beginDrag('in', e)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onClick={(e) => e.stopPropagation()}
            style={{ left: `${inPct}%` }}
            className="absolute top-0 bottom-0 -translate-x-1/2 w-6 z-20 cursor-ew-resize touch-none flex items-center justify-center group"
          >
            <div
              className={`h-full w-1 transition-transform ${dragTarget === 'in' ? 'scale-x-150' : ''}`}
              style={{ backgroundColor: accentColor }}
            />
            <div
              className="absolute left-1/2 -translate-x-1/2 w-3.5 h-7 rounded-sm border border-black/40 shadow flex items-center justify-center"
              style={{ backgroundColor: accentColor }}
            >
              <span className="w-0.5 h-3.5 rounded-full bg-white/90" />
            </div>
          </div>
        )}

        {/* Draggable Right Trim Handle (Out) */}
        {allowTrimHandles && onChangeTrim && (
          <div
            role="slider"
            aria-label="Trim audio end"
            aria-valuemin={Number(safeIn.toFixed(2))}
            aria-valuemax={Number(dur.toFixed(2))}
            aria-valuenow={Number(safeOut.toFixed(2))}
            onPointerDown={(e) => beginDrag('out', e)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onClick={(e) => e.stopPropagation()}
            style={{ left: `${outPct}%` }}
            className="absolute top-0 bottom-0 -translate-x-1/2 w-6 z-20 cursor-ew-resize touch-none flex items-center justify-center group"
          >
            <div
              className={`h-full w-1 transition-transform ${dragTarget === 'out' ? 'scale-x-150' : ''}`}
              style={{ backgroundColor: accentColor }}
            />
            <div
              className="absolute left-1/2 -translate-x-1/2 w-3.5 h-7 rounded-sm border border-black/40 shadow flex items-center justify-center"
              style={{ backgroundColor: accentColor }}
            >
              <span className="w-0.5 h-3.5 rounded-full bg-white/90" />
            </div>
          </div>
        )}

        {/* Draggable Fade-In Handle (Top-Left of Active Region) */}
        {onChangeFades && (
          <div
            role="slider"
            aria-label="Adjust audio fade in"
            aria-valuemin={0}
            aria-valuemax={8}
            aria-valuenow={Number(fadeIn.toFixed(2))}
            title="Drag horizontally to adjust Fade In"
            onPointerDown={(e) => beginDrag('fadeIn', e)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onClick={(e) => e.stopPropagation()}
            style={{ left: `${fiPct}%` }}
            className="absolute top-0 -translate-x-1/2 w-6 h-6 z-30 cursor-ew-resize touch-none flex items-start justify-center pt-1"
          >
            <span
              className={`w-2.5 h-2.5 rounded-full bg-white border-2 shadow transition-transform ${
                dragTarget === 'fadeIn' ? 'scale-125' : ''
              }`}
              style={{ borderColor: accentColor }}
            />
          </div>
        )}

        {/* Draggable Fade-Out Handle (Top-Right of Active Region) */}
        {onChangeFades && (
          <div
            role="slider"
            aria-label="Adjust audio fade out"
            aria-valuemin={0}
            aria-valuemax={8}
            aria-valuenow={Number(fadeOut.toFixed(2))}
            title="Drag horizontally to adjust Fade Out"
            onPointerDown={(e) => beginDrag('fadeOut', e)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onClick={(e) => e.stopPropagation()}
            style={{ left: `${foPct}%` }}
            className="absolute top-0 -translate-x-1/2 w-6 h-6 z-30 cursor-ew-resize touch-none flex items-start justify-center pt-1"
          >
            <span
              className={`w-2.5 h-2.5 rounded-full bg-white border-2 shadow transition-transform ${
                dragTarget === 'fadeOut' ? 'scale-125' : ''
              }`}
              style={{ borderColor: accentColor }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
