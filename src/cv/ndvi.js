// NDVI (Normalized Difference Vegetation Index) helpers for satellite imagery.
// NDVI = (NIR - Red) / (NIR + Red), range [-1, 1].
// Healthy vegetation ~0.3-0.9; water/snow ~-0.1-0.1; bare soil ~0.1-0.3.

export function computeNdvi(red, nir) {
  const denom = nir + red;
  if (denom === 0) return 0;
  return (nir - red) / denom;
}

// Compute NDVI raster from interleaved RGBA-ish bands. redBand/nirBand are
// Uint8ClampedArray or number arrays of equal length.
export function ndviRaster(redBand, nirBand) {
  const n = Math.min(redBand.length, nirBand.length);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = redBand[i];
    const ir = nirBand[i];
    const d = ir + r;
    out[i] = d === 0 ? 0 : (ir - r) / d;
  }
  return out;
}

// Map NDVI value to an RGB color (green ramp).
export function ndviColor(v) {
  // clamp
  const x = Math.max(-1, Math.min(1, v));
  if (x < 0) {
    // brown -> white for non-vegetation
    const t = (x + 1) / 1; // 0..1 for -1..0
    return [
      Math.round(139 + (255 - 139) * t),
      Math.round(69 + (255 - 69) * t),
      Math.round(19 + (255 - 19) * t),
    ];
  }
  // green ramp 0..1
  const t = x;
  return [
    Math.round(34 * (1 - t) + 0 * t),
    Math.round(139 + (255 - 139) * t * 0.3),
    Math.round(34 * (1 - t)),
  ];
}

// Render NDVI raster to a canvas ImageData.
export function renderNdviToCanvas(canvas, redBand, nirBand, width, height) {
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const ndvi = ndviRaster(redBand, nirBand);
  for (let i = 0; i < width * height; i++) {
    const [r, g, b] = ndviColor(ndvi[i]);
    img.data[i * 4] = r;
    img.data[i * 4 + 1] = g;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return img;
}
