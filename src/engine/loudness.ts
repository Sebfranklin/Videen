// Loudness measurement + normalization math (no DSP lib needed):
// integrated RMS over the whole mix, converted to a LUFS approximation
// (speech/music RMS ≈ LUFS − 2 dB), then gain to the −14 LUFS target used
// by social platforms, ceiling-limited to −1 dB true peak.

export interface LoudnessStats {
  integratedLufs: number; // approximate, gated by energy below −50 dBFS
  truePeakDb: number; // sample peak (intersample approx via 2x overshoot margin)
  rmsDb: number;
}

export function measureLoudness(buffer: AudioBuffer): LoudnessStats {
  const channels = Math.min(2, buffer.numberOfChannels);
  const len = buffer.length;
  let sumSq = 0;
  let peak = 0;
  let gatedSq = 0;
  let gatedCount = 0;
  // 400ms blocks for absolute gating (simplified BS.1770-style gate).
  const block = Math.max(1, Math.floor(buffer.sampleRate * 0.4));
  for (let start = 0; start < len; start += block) {
    let bSq = 0;
    let bCount = 0;
    const end = Math.min(len, start + block);
    for (let ch = 0; ch < channels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = start; i < end; i++) {
        const v = data[i];
        const sq = v * v;
        bSq += sq;
        bCount++;
        const a = Math.abs(v);
        if (a > peak) peak = a;
      }
    }
    if (bCount) {
      const bRmsDb = 10 * Math.log10(bSq / bCount + 1e-12);
      if (bRmsDb > -50) {
        gatedSq += bSq;
        gatedCount += bCount;
      }
    }
  }
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < len; i++) sumSq += data[i] * data[i];
  }
  const n = len * channels;
  const gatedMean = gatedCount ? gatedSq / gatedCount : sumSq / Math.max(1, n);
  const rmsDb = 10 * Math.log10(sumSq / Math.max(1, n) + 1e-12);
  const gatedDb = 10 * Math.log10(gatedMean + 1e-12);
  // LUFS ≈ gated RMS − 2 dB (K-weighting approx for typical content).
  const integratedLufs = gatedDb - 2;
  const truePeakDb = 20 * Math.log10(peak + 1e-12) + 1.5; // intersample margin
  return { integratedLufs, truePeakDb, rmsDb };
}

export interface NormalizePlan {
  gainDb: number;
  gain: number;
  predictedLufs: number;
  ceilingLimited: boolean;
}

/** Gain to reach target LUFS, never letting true peak exceed −1 dBTP. */
export function planNormalize(stats: LoudnessStats, targetLufs = -14): NormalizePlan {
  const wanted = targetLufs - stats.integratedLufs;
  const maxGain = -1 - stats.truePeakDb;
  const gainDb = Math.min(wanted, maxGain);
  return {
    gainDb: Number(gainDb.toFixed(2)),
    gain: Math.pow(10, gainDb / 20),
    predictedLufs: Number((stats.integratedLufs + gainDb).toFixed(1)),
    ceilingLimited: maxGain < wanted,
  };
}
