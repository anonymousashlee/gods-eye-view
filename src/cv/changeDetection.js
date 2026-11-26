// Pixel-wise change detection between two equal-length rasters.

export function absoluteDifference(a, b) {
  const n = Math.min(a.length, b.length);
  const out = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) {
    out[i] = Math.abs(a[i] - b[i]);
  }
  return out;
}

export function thresholdMask(diff, threshold = 30) {
  const n = diff.length;
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = diff[i] >= threshold ? 1 : 0;
  return out;
}

export function changePercentage(mask) {
  if (!mask.length) return 0;
  let changed = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) changed++;
  return changed / mask.length;
}
