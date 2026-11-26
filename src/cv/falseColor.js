// False-color composites for satellite imagery.
// Common composites:
// - NIR-Red-Green (false color infrared): vegetation bright red.
// - SWIR-NIR-Red: highlights burn scars, moisture.

export function falseColorComposite(bands, mode = 'nir-rg') {
  // bands: { red, green, blue, nir, swir } arrays of 0-255
  const { red, green, blue, nir, swir } = bands;
  const n = red.length;
  const out = new Uint8ClampedArray(n * 3);
  for (let i = 0; i < n; i++) {
    let r, g, b;
    if (mode === 'nir-rg') {
      r = nir[i];
      g = red[i];
      b = green[i];
    } else if (mode === 'swir-nir-red') {
      r = swir ? swir[i] : red[i];
      g = nir[i];
      b = red[i];
    } else {
      r = red[i];
      g = green[i];
      b = blue[i];
    }
    out[i * 3] = r;
    out[i * 3 + 1] = g;
    out[i * 3 + 2] = b;
  }
  return out;
}

export function renderFalseColorToCanvas(canvas, bands, mode, width, height) {
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const rgb = falseColorComposite(bands, mode);
  for (let i = 0; i < width * height; i++) {
    img.data[i * 4] = rgb[i * 3];
    img.data[i * 4 + 1] = rgb[i * 3 + 1];
    img.data[i * 4 + 2] = rgb[i * 3 + 2];
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return img;
}
