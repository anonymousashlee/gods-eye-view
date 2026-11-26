#!/usr/bin/env node
/**
 * Clarity-stack rendered acceptance: the sharpen stage's five-part pass
 * (denoise, dehaze, local contrast, tone, multi-mode sharpen) must change the
 * frame, must not throw, and must not crush or clip more than the plain
 * unsharp mask it replaced.
 *
 * The crush/clip numbers below are the baseline, measured by running this
 * same script against the pre-change shader:
 *
 *   git stash push -- src/render/cesium/effects.js src/ui/visualPresets.js
 *   node scripts/qa-clarity-stack.mjs
 *   git stash pop
 *
 *   intensity 61  -> newBlack 1.00%, clipped 0.58%
 *   intensity 100 -> newBlack 2.07%, clipped 0.90%
 *
 * Both intensities overshoot because `amount` is 1.32 and 2.1 and an unsharp
 * mask does that by construction; the stack is allowed to match, not beat,
 * that history.
 *
 * Usage: node scripts/qa-clarity-stack.mjs   (needs the dev server on :4173)
 */
import fs from 'node:fs';
import puppeteer from 'puppeteer';

/** newBlack / clipped for the shader this one replaced, per intensity. */
const BASELINE = {
  61: { newBlackPct: 1.0, clippedPct: 0.58 },
  100: { newBlackPct: 2.07, clippedPct: 0.9 },
};

const browser = await puppeteer.launch({
  headless: true,
  args: ['--no-sandbox', '--use-angle=metal', '--enable-gpu'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failures = 0;
const check = (name, passed, detail = '') => {
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`);
  if (!passed) failures++;
};

try {
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto('http://localhost:4173/?welcome=0', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForFunction(
    () =>
      window.__godsEyeView?.styleManager?._visualEffects &&
      document.getElementById('loading-screen')?.classList.contains('hidden'),
    { timeout: 60_000 },
  );

  // Frame Austin at low altitude so roads and buildings are in shot.
  await page.evaluate(() => {
    const viewer = window.__godsEyeView.viewer;
    viewer.camera.cancelFlight?.();
    viewer.scene.tweens?.removeAll?.();
    viewer.camera.setView({
      destination: viewer.scene.globe.ellipsoid.cartographicToCartesian({
        longitude: (-97.7431 * Math.PI) / 180,
        latitude: (30.2568 * Math.PI) / 180,
        height: 1200,
      }),
      orientation: { heading: 0, pitch: -0.85, roll: 0 },
    });
    viewer.scene.requestRender();
  });
  await sleep(9000);

  const shot = async () => {
    await sleep(1600);
    return page.screenshot({ encoding: 'binary' });
  };

  const setSharpen = async (value) => {
    await page.evaluate((v) => {
      const el = document.getElementById('sharpen-intensity-slider');
      if (el) {
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      window.__godsEyeView.styleManager?._visualEffects?.sharpen?.({
        enabled: v > 0,
        amount: v / 100,
      });
      window.__godsEyeView.viewer.scene.requestRender();
    }, value);
  };

  // Decode the PNGs in the page and compare pixel statistics. The control
  // pair (two frames, both sharpen off) is the noise floor: tiles still
  // arriving between shots change pixels too, so the sharpened pair has to
  // beat it rather than be judged against zero.
  const compare = (aB64, bB64) =>
    page.evaluate(async (x, y) => {
      const decode = async (b64) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const bmp = await createImageBitmap(
          new Blob([bytes], { type: 'image/png' }),
        );
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(bmp, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const a = await decode(x);
      const b = await decode(y);
      let sumA = 0;
      let sumB = 0;
      let diff = 0;
      let maxDiff = 0;
      let newlyBlack = 0;
      let clipped = 0;
      for (let i = 0; i < a.length; i += 4) {
        const la = (a[i] + a[i + 1] + a[i + 2]) / 3;
        const lb = (b[i] + b[i + 1] + b[i + 2]) / 3;
        sumA += la;
        sumB += lb;
        const d = Math.abs(la - lb);
        diff += d;
        if (d > maxDiff) maxDiff = d;
        // Black/white in the second frame but not the first.
        if (lb < 4 && la >= 4) newlyBlack++;
        if (lb > 251 && la <= 251) clipped++;
      }
      const n = a.length / 4;
      return {
        meanA: sumA / n,
        meanB: sumB / n,
        meanDelta: diff / n,
        maxDelta: maxDiff,
        newlyBlackPct: (100 * newlyBlack) / n,
        clippedPct: (100 * clipped) / n,
      };
    }, aB64, bB64);

  await setSharpen(0);
  // Tiles keep arriving after the camera settles; wait until two
  // consecutive frames are nearly identical before trusting any capture.
  let off = await shot();
  let control = await shot();
  let noise = await compare(off.toString('base64'), control.toString('base64'));
  for (let i = 0; i < 10 && noise.meanDelta > 0.5; i++) {
    off = control;
    control = await shot();
    noise = await compare(off.toString('base64'), control.toString('base64'));
  }
  fs.writeFileSync('/tmp/clarity-off.png', off);
  check(
    'the scene settled before capturing (control noise floor)',
    noise.meanDelta <= 0.5,
    `control=${noise.meanDelta.toFixed(2)}`,
  );

  /** Measure what sharpening at `value` does to the frame. */
  const measure = async (value) => {
    await setSharpen(value);
    const on = await shot();
    if (value === 100) fs.writeFileSync('/tmp/clarity-on.png', on);
    const s = await compare(off.toString('base64'), on.toString('base64'));
    return { on, ...s };
  };

  check(
    'captured a frame with sharpen off',
    off.length > 10_000,
    `${off.length} bytes`,
  );

  // The default intensity: the stack has to do something real here, and it
  // has to be gentler than the maximum.
  const dflt = await measure(61);
  check(
    'the default intensity changes the frame',
    dflt.meanDelta > Math.max(0.5, noise.meanDelta * 3),
    `meanDelta=${dflt.meanDelta.toFixed(2)} max=${dflt.maxDelta.toFixed(1)} (control=${noise.meanDelta.toFixed(2)})`,
  );
  check(
    'the default intensity crushes no more than the unsharp mask it replaced',
    dflt.newlyBlackPct <= BASELINE[61].newBlackPct * 1.1 &&
      dflt.clippedPct <= BASELINE[61].clippedPct * 1.1 &&
      dflt.meanB > 5 &&
      dflt.meanB < 252,
    `newBlack=${dflt.newlyBlackPct.toFixed(2)}% (baseline ${BASELINE[61].newBlackPct}%) ` +
      `clipped=${dflt.clippedPct.toFixed(2)}% (baseline ${BASELINE[61].clippedPct}%) ` +
      `mean=${dflt.meanB.toFixed(1)} (off=${dflt.meanA.toFixed(1)})`,
  );

  // The maximum: allowed to match the unsharp mask's overshoot, not exceed it.
  const max = await measure(100);
  check(
    'the maximum intensity changes the frame',
    max.meanDelta > dflt.meanDelta,
    `meanDelta=${max.meanDelta.toFixed(2)} max=${max.maxDelta.toFixed(1)}`,
  );
  check(
    'the maximum intensity crushes no more than the unsharp mask it replaced',
    max.newlyBlackPct <= BASELINE[100].newBlackPct * 1.1 &&
      max.clippedPct <= BASELINE[100].clippedPct * 1.1,
    `newBlack=${max.newlyBlackPct.toFixed(2)}% (baseline ${BASELINE[100].newBlackPct}%) ` +
      `clipped=${max.clippedPct.toFixed(2)}% (baseline ${BASELINE[100].clippedPct}%)`,
  );

  check('no page or shader errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (error) {
  check('script completed', false, error.message);
} finally {
  await browser.close();
}

console.log(`RESULT: ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
