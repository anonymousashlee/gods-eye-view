const SAFE_METHODS = new Set([
  'get_power',
  'get_bright',
  'get_ct',
  'get_rgb',
  'get_hue',
  'get_sat',
  'get_name',
  'get_model',
  'get_property',
  'set_power',
  'set_bright',
  'set_ct_abx',
  'set_rgb',
  'set_hsv',
  'set_adjust',
  'toggle',
  'start_cf',
  'stop_cf',
  'cron_add',
  'cron_del',
]);

export function yeelightCommand(command, fallbackId = 1) {
  if (!command || typeof command !== 'object' || Array.isArray(command)) {
    throw new TypeError('Yeelight command must be an object');
  }
  if (typeof command.method !== 'string' || !SAFE_METHODS.has(command.method)) {
    throw new Error(`Unsupported Yeelight method: ${String(command.method)}`);
  }
  const id = command.id ?? fallbackId;
  if (!Number.isInteger(id) || id < 1) throw new RangeError('Invalid Yeelight command id');

  return `${JSON.stringify({ id, method: command.method, params: command.params ?? [] })}\r\n`;
}

export function parseYeelightResponse(message) {
  const text = String(message ?? '').trim();
  if (!text) throw new SyntaxError('Empty Yeelight response');
  const payload = JSON.parse(text);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Number.isInteger(payload.id)) {
    throw new SyntaxError('Invalid Yeelight response');
  }
  return {
    id: payload.id,
    result: payload.result ?? null,
    error: payload.error ?? null,
  };
}

function parseHeaders(block) {
  const headers = Object.create(null);
  for (const line of block.split(/\r?\n/).slice(1)) {
    const match = /^([^:]+):\s*(.*)$/.exec(line.trim());
    if (match) headers[match[1].toLowerCase()] = match[2].trim();
  }
  return headers;
}

export function parseYeelightSsdp(message) {
  const text = String(message ?? '');
  if (!/^HTTP\/1\.1\s+200\s+OK/i.test(text)) {
    return null;
  }

  const headers = parseHeaders(text);
  const location = headers.location ?? '';
  const match = /^yeelight:\/\/([^:]+):(\d+)$/i.exec(location);
  if (!match) return null;

  const port = Number(match[2]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;

  const power = headers.power;
  const bright = headers.bright;
  const ct = headers.ct;
  const rgb = headers.rgb;
  const hue = headers.hue;
  const sat = headers.sat;

  return {
    host: match[1],
    port,
    location,
    id: headers.id ?? '',
    model: headers.model ?? '',
    firmwareVersion: headers.fw_ver ?? '',
    support: (headers.support ?? '').split(/\s+/).filter(Boolean),
    power: power === 'on' || power === 'off' ? power : '',
    brightness: /^\d+$/.test(bright ?? '') ? Number(bright) : null,
    colorTemperature: /^\d+$/.test(ct ?? '') ? Number(ct) : null,
    rgb: /^\d+$/.test(rgb ?? '') ? Number(rgb) : null,
    hue: /^\d+$/.test(hue ?? '') ? Number(hue) : null,
    saturation: /^\d+$/.test(sat ?? '') ? Number(sat) : null,
    name: headers.name ?? '',
  };
}

export class YeelightRateLimiter {
  constructor({ max = 60, windowMs = 60_000, now = () => Date.now() } = {}) {
    if (!Number.isInteger(max) || max < 1) throw new RangeError('Invalid Yeelight command quota');
    if (!Number.isFinite(windowMs) || windowMs <= 0) throw new RangeError('Invalid Yeelight window');
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
    this.timestamps = [];
  }

  check() {
    const current = this.now();
    this.timestamps = this.timestamps.filter((timestamp) => current - timestamp < this.windowMs);
    if (this.timestamps.length >= this.max) return false;
    this.timestamps.push(current);
    return true;
  }
}
