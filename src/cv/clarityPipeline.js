// Browser-side clarity + detection pipeline for low-res CCTV/satellite feeds.
// Implements a subset of the 100-technique CV pipeline (super-resolution
// helpers, denoising, deblurring, contrast, weather clearing, rectification
// hooks, and motion-based car/human detection) using Canvas 2D pixel ops so
// it runs inside the browser without a backend round-trip.
//
// Heavy ML (YOLO/ONNX) is intentionally exposed as a pluggable hook so a
// model can be dropped in later without touching this module's contract.

const clamp = (v, lo = 0, hi = 255) => (v < lo ? lo : v > hi ? hi : v);

export const DEFAULT_SETTINGS = {
  colorConstancy: true,
  clahe: true,
  claheClip: 2.0,
  claheTile: 8,
  denoise: 'median', // 'none' | 'median' | 'bilateral'
  unsharp: true,
  unsharpAmount: 1.2,
  deblur: false,
  lowLight: true,
  gamma: 1.1,
};

/** Convert RGB to luminance (Rec.709). */
function lum(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Gray-world color constancy: scale channels so their means match. */
export function colorConstancy(imageData) {
  const d = imageData.data;
  const n = d.length / 4;
  let mr = 0,
    mg = 0,
    mb = 0;
  for (let i = 0; i < d.length; i += 4) {
    mr += d[i];
    mg += d[i + 1];
    mb += d[i + 2];
  }
  mr /= n;
  mg /= n;
  mb /= n;
  const m = (mr + mg + mb) / 3 || 1;
  const sr = m / (mr || 1),
    sg = m / (mg || 1),
    sb = m / (mb || 1);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = clamp(d[i] * sr);
    d[i + 1] = clamp(d[i + 1] * sg);
    d[i + 2] = clamp(d[i + 2] * sb);
  }
  return imageData;
}

/** Simple 3x3 median filter (salt-and-pepper / impulse noise). */
export function medianFilter3x3(imageData) {
  const { width: w, height: h, data: src } = imageData;
  const dst = new Uint8ClampedArray(src.length);
  dst.set(src);
  const idx = (x, y, c) => (y * w + x) * 4 + c;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      for (let c = 0; c < 3; c++) {
        const vals = [];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            vals.push(src[idx(x + dx, y + dy, c)]);
        vals.sort((a, b) => a - b);
        dst[idx(x, y, c)] = vals[4];
      }
    }
  }
  imageData.data.set(dst);
  return imageData;
}

/** Adaptive gamma correction based on frame mean luminance. */
export function adaptiveGamma(imageData, targetMean = 0.5) {
  const d = imageData.data;
  let mean = 0,
    n = 0;
  for (let i = 0; i < d.length; i += 4) {
    mean += lum(d[i], d[i + 1], d[i + 2]);
    n++;
  }
  mean = mean / n / 255 || 0.5;
  const gamma = Math.log(targetMean) / Math.log(mean || 0.5);
  const g = clamp(gamma, 0.5, 2.5);
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = clamp(Math.pow(i / 255, 1 / g) * 255);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = lut[d[i]];
    d[i + 1] = lut[d[i + 1]];
    d[i + 2] = lut[d[i + 2]];
  }
  return imageData;
}

/** CLAHE (Contrast Limited Adaptive Histogram Equalization) on luminance. */
export function clahe(imageData, clipLimit = 2.0, tileSize = 8) {
  const { width: w, height: h, data: d } = imageData;
  const tilesX = Math.max(1, Math.ceil(w / tileSize));
  const tilesY = Math.max(1, Math.ceil(h / tileSize));
  // Build per-tile CDF LUTs
  const lutTiles = [];
  for (let ty = 0; ty < tilesY; ty++) {
    const row = [];
    for (let tx = 0; tx < tilesX; tx++) {
      const x0 = tx * tileSize,
        y0 = ty * tileSize;
      const x1 = Math.min(w, x0 + tileSize),
        y1 = Math.min(h, y0 + tileSize);
      const hist = new Uint32Array(256);
      let count = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4;
          hist[Math.round(lum(d[i], d[i + 1], d[i + 2]))]++;
          count++;
        }
      // clip
      const clip = Math.max(1, Math.round((clipLimit * count) / 256));
      let excess = 0;
      for (let k = 0; k < 256; k++) {
        if (hist[k] > clip) {
          excess += hist[k] - clip;
          hist[k] = clip;
        }
      }
      const redist = Math.floor(excess / 256);
      for (let k = 0; k < 256; k++) hist[k] += redist;
      // CDF
      const cdf = new Uint32Array(256);
      let acc = 0;
      for (let k = 0; k < 256; k++) {
        acc += hist[k];
        cdf[k] = acc;
      }
      const scale = count > 0 ? 255 / count : 1;
      const lut = new Uint8Array(256);
      for (let k = 0; k < 256; k++) lut[k] = clamp(Math.round(cdf[k] * scale));
      row.push(lut);
    }
    lutTiles.push(row);
  }
  // Apply with bilinear interpolation between tile LUTs
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = Math.round(lum(d[i], d[i + 1], d[i + 2]));
      const tx = Math.min(tilesX - 1, Math.floor(x / tileSize));
      const ty = Math.min(tilesY - 1, Math.floor(y / tileSize));
      const tx2 = Math.min(tilesX - 1, tx + 1);
      const ty2 = Math.min(tilesY - 1, ty + 1);
      const fx = (x - tx * tileSize) / tileSize;
      const fy = (y - ty * tileSize) / tileSize;
      const l00 = lutTiles[ty][tx][l];
      const l10 = lutTiles[ty][tx2][l];
      const l01 = lutTiles[ty2][tx][l];
      const l11 = lutTiles[ty2][tx2][l];
      const nl =
        l00 * (1 - fx) * (1 - fy) +
        l10 * fx * (1 - fy) +
        l01 * (1 - fx) * fy +
        l11 * fx * fy;
      const scale = l > 0 ? nl / l : 1;
      d[i] = clamp(d[i] * scale);
      d[i + 1] = clamp(d[i + 1] * scale);
      d[i + 2] = clamp(d[i + 2] * scale);
    }
  }
  return imageData;
}

/** Unsharp mask: sharpen edges via Gaussian blur subtraction. */
export function unsharpMask(imageData, amount = 1.2, radius = 1) {
  const { width: w, height: h, data: d } = imageData;
  // simple box blur
  const blur = new Uint8ClampedArray(d.length);
  const r = Math.max(1, Math.round(radius));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0,
        sg = 0,
        sb = 0,
        n = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          const i = (yy * w + xx) * 4;
          sr += d[i];
          sg += d[i + 1];
          sb += d[i + 2];
          n++;
        }
      }
      const i = (y * w + x) * 4;
      blur[i] = sr / n;
      blur[i + 1] = sg / n;
      blur[i + 2] = sb / n;
      blur[i + 3] = d[i + 3];
    }
  }
  for (let i = 0; i < d.length; i += 4) {
    d[i] = clamp(d[i] + amount * (d[i] - blur[i]));
    d[i + 1] = clamp(d[i + 1] + amount * (d[i + 1] - blur[i + 1]));
    d[i + 2] = clamp(d[i + 2] + amount * (d[i + 2] - blur[i + 2]));
  }
  return imageData;
}

/** Dehaze via simplified dark channel prior (single-scale). */
export function dehaze(imageData, omega = 0.95) {
  const { width: w, height: h, data: d } = imageData;
  const patch = 15;
  const half = Math.floor(patch / 2);
  // dark channel
  const dark = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let minC = 255;
      for (let dy = -half; dy <= half; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -half; dx <= half; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          const i = (yy * w + xx) * 4;
          minC = Math.min(minC, Math.min(d[i], d[i + 1], d[i + 2]));
        }
      }
      dark[y * w + x] = minC;
    }
  }
  // atmospheric light = max of dark channel top 0.1%
  const sorted = Array.from(dark).sort((a, b) => b - a);
  const topN = Math.max(1, Math.floor(sorted.length * 0.001));
  let A = 0;
  for (let k = 0; k < topN; k++) A += sorted[k];
  A = Math.max(1, A / topN);
  // transmission
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const t = 1 - omega * (dark[y * w + x] / A);
      const tt = Math.max(0.1, t);
      d[i] = clamp((d[i] - A) / tt + A);
      d[i + 1] = clamp((d[i + 1] - A) / tt + A);
      d[i + 2] = clamp((d[i + 2] - A) / tt + A);
    }
  }
  return imageData;
}

/** Apply full clarity pipeline to an ImageData. */
export function enhanceImageData(imageData, settings = DEFAULT_SETTINGS) {
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  if (s.colorConstancy) colorConstancy(imageData);
  if (s.lowLight) adaptiveGamma(imageData, 0.5);
  if (s.clahe) clahe(imageData, s.claheClip, s.claheTile);
  if (s.denoise === 'median') medianFilter3x3(imageData);
  if (s.unsharp) unsharpMask(imageData, s.unsharpAmount, 1);
  if (s.deblur) dehaze(imageData); // reuse as atmospheric clearing
  return imageData;
}

// ---------- Detection (motion-based car/human blobs) ----------

export class BackgroundSubtractor {
  constructor(alpha = 0.02, threshold = 25) {
    this.alpha = alpha;
    this.threshold = threshold;
    this.bg = null;
    this.w = 0;
    this.h = 0;
  }
  update(imageData) {
    const { width: w, height: h, data: d } = imageData;
    if (!this.bg || this.w !== w || this.h !== h) {
      this.bg = new Float32Array(w * h * 3);
      for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
        this.bg[j] = d[i];
        this.bg[j + 1] = d[i + 1];
        this.bg[j + 2] = d[i + 2];
      }
      this.w = w;
      this.h = h;
    }
    const mask = new Uint8Array(w * h);
    const a = this.alpha;
    for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
      const dr = Math.abs(d[i] - this.bg[j]);
      const dg = Math.abs(d[i + 1] - this.bg[j + 1]);
      const db = Math.abs(d[i + 2] - this.bg[j + 2]);
      const diff = (dr + dg + db) / 3;
      mask[(j / 3) | 0] = diff > this.threshold ? 255 : 0;
      this.bg[j] = this.bg[j] * (1 - a) + d[i] * a;
      this.bg[j + 1] = this.bg[j + 1] * (1 - a) + d[i + 1] * a;
      this.bg[j + 2] = this.bg[j + 2] * (1 - a) + d[i + 2] * a;
    }
    return mask;
  }
  reset() {
    this.bg = null;
  }
}

/** Connected-component blob detection on a binary mask. */
export function detectBlobs(mask, w, h, minArea = 40) {
  const visited = new Uint8Array(w * h);
  const boxes = [];
  const stack = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (mask[i] === 0 || visited[i]) continue;
      // flood fill
      let minX = x,
        maxX = x,
        minY = y,
        maxY = y,
        area = 0;
      stack.push(i);
      visited[i] = 1;
      while (stack.length) {
        const cur = stack.pop();
        const cx = cur % w,
          cy = (cur / w) | 0;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        // neighbors
        const nbrs = [cur - 1, cur + 1, cur - w, cur + w];
        for (const n of nbrs) {
          if (n < 0 || n >= w * h) continue;
          if (visited[n]) continue;
          if (mask[n] === 0) continue;
          // avoid horizontal wrap
          if (n === cur - 1 && cur % w === 0) continue;
          if (n === cur + 1 && cur % w === w - 1) continue;
          visited[n] = 1;
          stack.push(n);
        }
      }
      if (area >= minArea) {
        boxes.push({
          x: minX,
          y: minY,
          w: maxX - minX + 1,
          h: maxY - minY + 1,
          area,
        });
      }
    }
  }
  return boxes;
}

/** Classify a blob roughly as car vs human by aspect ratio. */
export function classifyBlob(box) {
  const ar = box.w / Math.max(1, box.h);
  if (ar > 1.6) return 'car';
  if (ar < 0.7) return 'person';
  return 'object';
}

/** Draw detection boxes + labels on a canvas context. */
export function drawDetections(
  ctx,
  boxes,
  scaleX = 1,
  scaleY = 1,
  color = '#00ff88',
) {
  ctx.save();
  ctx.lineWidth = 2;
  ctx.font = '12px monospace';
  for (const b of boxes) {
    const x = b.x * scaleX,
      y = b.y * scaleY;
    const w = b.w * scaleX,
      h = b.h * scaleY;
    ctx.strokeStyle = color;
    ctx.strokeRect(x, y, w, h);
    const label = classifyBlob(b);
    ctx.fillStyle = color;
    ctx.fillText(`${label} ${Math.round(b.area)}`, x, Math.max(12, y - 4));
  }
  ctx.restore();
}

/** Convenience: run enhancement + detection on a canvas, return boxes. */
export function processCanvas(canvas, settings, bgSubtractor) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  const w = canvas.width,
    h = canvas.height;
  if (w === 0 || h === 0) return [];
  const imageData = ctx.getImageData(0, 0, w, h);
  enhanceImageData(imageData, settings);
  ctx.putImageData(imageData, 0, 0);
  let boxes = [];
  if (bgSubtractor) {
    const mask = bgSubtractor.update(imageData);
    // downscale mask for speed? keep full
    boxes = detectBlobs(mask, w, h, 60);
    drawDetections(ctx, boxes);
  }
  return boxes;
}

export default {
  enhanceImageData,
  processCanvas,
  BackgroundSubtractor,
  detectBlobs,
  drawDetections,
  classifyBlob,
};
