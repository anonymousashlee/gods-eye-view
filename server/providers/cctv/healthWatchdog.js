// Lightweight camera health watchdog: pings a snapshot/health URL and reports
// whether the camera is reachable and returning a non-empty body.

export async function checkCameraHealth({ url, timeoutMs = 5000 } = {}) {
  if (!url) return { ok: false, reason: 'no-url' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return { ok: false, reason: `http-${res.status}` };
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength === 0)
      return { ok: false, reason: 'empty-body' };
    return { ok: true, bytes: buf.byteLength };
  } catch (e) {
    return {
      ok: false,
      reason: e?.name === 'AbortError' ? 'timeout' : e?.message || 'error',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function watchdogLoop(
  cameras,
  { intervalMs = 60000, onStatus } = {},
) {
  const run = async () => {
    for (const cam of cameras) {
      const url = cam.snapshotUrl || cam.url;
      const status = await checkCameraHealth({ url });
      if (typeof onStatus === 'function') onStatus(cam, status);
    }
  };
  await run();
  const handle = setInterval(run, intervalMs);
  return () => clearInterval(handle);
}
