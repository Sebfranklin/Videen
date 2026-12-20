import type { AspectRatio, FitMode } from '../types/studio';
import type { SlideFormatId } from './slideDeck';

export const PROJECT_RATIO_DIMS: Record<AspectRatio, [number, number]> = {
  '9:16': [720, 1280],
  '4:5': [720, 900],
  '1:1': [720, 720],
  '5:4': [900, 720],
  '16:9': [1280, 720],
};

const SLIDE_FORMAT_DIMS: Record<SlideFormatId, [number, number]> = {
  '9:16': [1080, 1920],
  '3:4': [1080, 1440],
  '4:5': [1080, 1350],
  '1:1': [1080, 1080],
  '16:9': [1280, 720],
};

function pickClosestRatio<K extends string>(
  width: number,
  height: number,
  table: Record<K, [number, number]>,
  fallback: K
): K {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return fallback;
  }
  const actual = width / height;
  let bestKey: K = fallback;
  let bestDist = Infinity;

  for (const key of Object.keys(table) as K[]) {
    const [tw, th] = table[key];
    const target = tw / th;
    // Log-space distance treats portrait/landscape mismatches symmetrically.
    const dist = Math.abs(Math.log(actual / target));
    if (dist < bestDist) {
      bestDist = dist;
      bestKey = key;
    }
  }
  return bestKey;
}

export function detectClosestProjectRatio(
  width: number,
  height: number,
  fallback: AspectRatio = '9:16'
): AspectRatio {
  return pickClosestRatio(width, height, PROJECT_RATIO_DIMS, fallback);
}

export function detectClosestSlideFormat(
  width: number,
  height: number,
  fallback: SlideFormatId = '4:5'
): SlideFormatId {
  return pickClosestRatio(width, height, SLIDE_FORMAT_DIMS, fallback);
}

/**
 * Returns the least-destructive FitMode for an image/video placed inside a target canvas.
 * Sharp aspect mismatches switch to `contain-blur` so subjects are not cropped off.
 */
export function chooseAdaptiveFit(
  assetWidth: number,
  assetHeight: number,
  canvasRatio: AspectRatio,
  preferFill = true
): FitMode {
  if (!preferFill) return 'contain';
  if (!Number.isFinite(assetWidth) || !Number.isFinite(assetHeight) || assetWidth <= 0 || assetHeight <= 0) {
    return 'cover';
  }
  const [cw, ch] = PROJECT_RATIO_DIMS[canvasRatio] || PROJECT_RATIO_DIMS['9:16'];
  const assetAsp = assetWidth / assetHeight;
  const canvasAsp = cw / ch;
  const mismatch = Math.max(assetAsp / canvasAsp, canvasAsp / assetAsp);
  return mismatch > 1.48 ? 'contain-blur' : 'cover';
}
