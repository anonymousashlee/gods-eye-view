/**
 * Smoke check: the CCTV layer must attach to real upstream camera feeds.
 *
 * Loads the running server, switches the CCTV layer on and records every
 * /api/cctv request with its X-CCTV-Source provenance, then fails when the
 * session saw only synthetic placeholders.
 *
 *   node scripts/qa-cctv-live.mjs [--url http://localhost:4173] [--out /tmp/cctv.png]
 */
import puppeteer from 'puppeteer';

const args = process.argv.slice(2);
const readArg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const url = readArg('url', 'http://localhost:4173/?welcome=0');
const out = readArg('out', '/tmp/cctv-live.png');
const settleMs = Number(readArg('settle', '25000'));

const sources = new Map();
const errors = [];

const CHROME_MAC = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const fs = await import('node:fs');

// Cesium needs a real GL context: SwiftShader via ANGLE works headless.
const browser = await puppeteer.launch({
  headless: 'new',
  // Prefer the bundled download when present, otherwise drive the system Chrome.
  ...(fs.existsSync(CHROME_MAC) ? { executablePath: CHROME_MAC } : {}),
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--disable-dev-shm-usage',
    '--disable-web-security',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--window-size=1280,800',
  ],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });

  // The globe's monitor-plane video is created off-DOM, so querySelector can
  // never see it. Track every <video> the page makes.
  await page.evaluateOnNewDocument(() => {
    window.__allVideos = [];
    const orig = Document.prototype.createElement;
    Document.prototype.createElement = function (tag, ...rest) {
      const el = orig.call(this, tag, ...rest);
      if (String(tag).toLowerCase() === 'video') window.__allVideos.push(el);
      return el;
    };
  });

  const mediaLog = [];
  // Also check whether a real <video> element is actually decoding frames.
  // Covers the off-DOM monitor-plane video as well as panel videos.
  const videoProbe = async () =>
    evalWithRetry(() => {
      const seen = new Set();
      const all = [...(window.__allVideos || []), ...document.querySelectorAll('video')];
      return all
        .filter((v) => (seen.has(v) ? false : (seen.add(v), true)))
        .map((v) => ({
          src: (v.currentSrc || v.getAttribute('src') || '').slice(0, 160),
          w: v.videoWidth,
          h: v.videoHeight,
          ready: v.readyState,
          t: Number(v.currentTime.toFixed(2)),
          paused: v.paused,
          inDom: v.isConnected,
          visible: !!(v.offsetWidth || v.offsetHeight || v.getClientRects().length),
          err: v.error?.code || null,
        }));
    });
  page.on('response', async (res) => {
    const u = res.url();
    if (!u.includes('/api/cctv/')) return;
    const h = res.headers();
    const kind = h['x-cctv-source'] || `http-${res.status()}`;
    sources.set(kind, (sources.get(kind) || 0) + 1);
    // Media segments carry no X-CCTV-Source; count their path separately so a
    // playlist that never yields a segment is visible.
    const m = /\/api\/cctv\/(media|frame|stream)\/([^/?]+)/.exec(u);
    if (m) {
      const key = `${m[1]}:${m[2]}`;
      sources.set(key, (sources.get(key) || 0) + 1);
      mediaLog.push({
        kind: m[1],
        camera: decodeURIComponent(m[2]),
        source: h['x-cctv-source'] || null,
        type: (h['content-type'] || '').split(';')[0],
        status: res.status(),
        bytes: Number(h['content-length'] || 0) || null,
      });
    }
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
  });
  // Failing responses keep their URL: the console "Failed to load resource"
  // text carries the status but not which feed asked for it, and a bare 429
  // tells nothing about which limiter tripped.
  const failed = [];
  page.on('response', async (res) => {
    if (res.status() >= 400) {
      // The body says which limiter tripped: the route's own per-client band
      // answers `{error:'Rate limit exceeded'}` with Retry-After, an upstream
      // pause answers something else. Without it a 429 names no cause.
      let body = '';
      try {
        body = (await res.text()).slice(0, 160);
      } catch {
        body = '<unreadable>';
      }
      failed.push(`${res.status()} ${res.url().slice(0, 200)} :: ${body}`);
      errors.push(`${res.status()} ${res.url().slice(0, 200)}`);
    }
  });
  // Terrain traffic, timed: the route's own band is 90/min per client and it
  // charges that quota before its cache lookup, so the rate itself — not just
  // the 429s — is what tells whether the client or the cap is too big.
  const terrain = { n: 0, byStatus: {}, at: [], log: [] };
  page.on('response', (res) => {
    if (!res.url().includes('/api/terrain/heights')) return;
    terrain.n += 1;
    const s = String(res.status());
    terrain.byStatus[s] = (terrain.byStatus[s] || 0) + 1;
    terrain.at.push(Date.now());
    terrain.log.push({ t: Date.now(), s, pts: (res.url().split('points=')[1] || '').split('%3B').length });
  });

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });

  // Wait for the app's debug handle instead of guessing when init finishes.
  await page
    .waitForFunction(() => !!window.__godsEyeView?.dataManager, {
      timeout: 120000,
    })
    .catch(() => {});
  await new Promise((r) => setTimeout(r, 5000));

  // The preview page can reload (renderer crash, redirect) and puppeteer then
  // throws "detached Frame". Re-evaluate once the app is back instead of dying.
  const evalWithRetry = async (fn, ...args) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await page.evaluate(fn, ...args);
      } catch (e) {
        if (attempt >= 2) throw e;
        await page
          .waitForFunction(() => !!window.__godsEyeView?.dataManager, {
            timeout: 60000,
          })
          .catch(() => {});
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  };

  // Turn the CCTV layer on through the app's own debug handle.
  const toggled = await evalWithRetry(async () => {
    const dm = window.__godsEyeView?.dataManager;
    if (!dm) return 'no-dataManager';
    const entry = dm.layers?.get?.('cctv');
    if (!entry) return `no-cctv-entry:${[...(dm.layers?.keys?.() || [])].join(',')}`;
    // entry.enabled lags the latest intent while enabling; isEffectivelyEnabled
    // is the value toggle() inverts, so gate on that or we turn the layer OFF.
    const on = dm.isEffectivelyEnabled?.('cctv') ?? entry.enabled;
    const before = `enabled=${entry.enabled} eff=${dm.isEffectivelyEnabled?.('cctv')} state=${entry.lifecycleState}`;
    let res = 'already-on';
    if (!on) {
      try {
        res = await dm.toggle('cctv');
      } catch (e) {
        return `${before} | toggle-threw:${e?.message || e}`;
      }
    }
    // Enable is async (init + first update); wait for the settled state, then
    // for the camera catalog to actually load (count>0) or selection is a no-op.
    let waited = 0;
    for (; waited < 60000; waited += 500) {
      const e = dm.layers.get('cctv');
      const st = e?.module?.getStats?.();
      if (e?.enabled && e.lifecycleState === 'enabled' && (st?.count || 0) > 0) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const after = dm.layers.get('cctv');
    const st = after?.module?.getStats?.();
    return `${before} | res=${res} | after enabled=${after.enabled} state=${after.lifecycleState} waitMs=${waited} stats=${JSON.stringify(st)}`;
  });

  // Select a live-video camera that is actually in the loaded catalog, so the
  // client opens a real media stream. The catalog is trimmed per pack, so a
  // hardcoded id may not be loaded at all — pick from what is loaded instead.
  const focused = await evalWithRetry(async () => {
    const dm = window.__godsEyeView?.dataManager;
    const mod = dm?.layers?.get?.('cctv')?.module;
    if (!mod) return 'no-module';
    const stats = mod.getStats?.() || null;
    let cams = [];
    try {
      cams = mod.getUIState?.()?.cameras ?? [];
    } catch (e) {
      return `stats=${JSON.stringify(stats)} | ui-threw:${e?.message || e}`;
    }
    const byFeed = {};
    for (const c of cams) byFeed[c.feedType] = (byFeed[c.feedType] || 0) + 1;
    // Prefer a browser-playable video feed, then MJPEG, then anything.
    const pick =
      cams.find((c) => c.feedType === 'hls') ||
      cams.find((c) => c.feedType === 'mp4') ||
      cams.find((c) => c.feedType === 'mjpeg') ||
      cams.find((c) => c.isVideo) ||
      cams[0] ||
      null;
    const base = `stats=${JSON.stringify(stats)} loaded=${cams.length} feeds=${JSON.stringify(byFeed)}`;
    if (!pick) return `${base} | no-cameras-loaded`;
    let selected = null;
    try {
      selected = mod.selectCamera?.(pick.id, { focus: true, durationSec: 0.1 });
    } catch (e) {
      return `${base} | pick=${pick.id}/${pick.feedType} | select-threw:${e?.message || e}`;
    }
    if (!selected) {
      // Fall back to whatever camera is nearest the current view.
      let nearest = null;
      try {
        nearest = mod.focusNearest?.({ durationSec: 0.1 });
      } catch (e) {
        nearest = `threw:${e?.message || e}`;
      }
      return `${base} | pick=${pick.id}/${pick.feedType} select=false nearest=${nearest}`;
    }
    try {
      await mod.focusCamera(pick.id, 0.1);
    } catch {
      /* focus is best-effort; selection is what opens the feed */
    }
    return `${base} | pick=${pick.id}/${pick.feedType} name=${JSON.stringify(pick.name)} select=true`;
  });

  await new Promise((r) => setTimeout(r, 6000));
  const videosEarly = await videoProbe();
  await new Promise((r) => setTimeout(r, settleMs));
  await page.screenshot({ path: out });

  // Cross-check: what does the page itself see at /api/cctv/sources?
  const pageCatalog = await evalWithRetry(async () => {
    try {
      const r = await fetch('/api/cctv/sources', { cache: 'no-store' });
      const d = await r.json();
      const list = Array.isArray(d.sources) ? d.sources : [];
      return {
        status: r.status,
        n: list.length,
        deldot: list.filter((s) => String(s.id).startsWith('deldot')).length,
        packs: [...new Set(list.map((s) => s.pack))].length,
      };
    } catch (e) {
      return { error: String(e) };
    }
  });

  const summary = Object.fromEntries(sources);
  const realSources = [
    'hls-pull',
    'upstream-image',
    'mjpeg-pull',
    'upstream-video',
    'live-media',
  ];
  const real = realSources.reduce((n, k) => n + (summary[k] || 0), 0);
  const videos = await videoProbe();

  const times = terrain.at.slice().sort((a, b) => a - b);
  let peak = 0;
  for (let i = 0; i < times.length; i += 1) {
    let j = i;
    while (j < times.length && times[j] - times[i] <= 60_000) j += 1;
    peak = Math.max(peak, j - i);
  }

  console.log(
    JSON.stringify(
      {
        toggled,
        focused,
        pageCatalog,
        requests: summary,
        terrain: {
          n: terrain.n,
          peakPerMin: peak,
          byStatus: terrain.byStatus,
          spanMs: times.length > 1 ? times[times.length - 1] - times[0] : 0,
          first: times[0] || 0,
          log: terrain.log.slice(0, 80),
        },
        real,
        videos,
        videosEarly,
        mediaLog: mediaLog.slice(0, 40),
        mediaTotal: mediaLog.length,
        out,
        failed: [...new Set(failed)].slice(0, 30),
        errors: errors.filter((e) => !e.includes('terrain/heights')).slice(0, 15),
      },
      null,
      2,
    ),
  );

  // Real playback needs an actual decoded frame, not just a 200 on a playlist.
  const playing = videos.some((v) => v.ready >= 2 && v.t > 0);
  if (real === 0) {
    console.error('FAIL: no real upstream camera media in this session');
    process.exitCode = 1;
  } else if (!playing) {
    console.error('WARN: real media fetched but no <video> is decoding frames');
  }
} finally {
  await browser.close();
}
