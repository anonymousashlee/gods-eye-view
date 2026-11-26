// WiZ bulb local control helpers for user-owned devices.
// Pure/offline: builds JSON payloads and parses responses without sockets.

function assertUint(name, value, max) {
  if (!Number.isInteger(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be an integer between 0 and ${max}`);
  }
}

function command(params) {
  return { method: 'setPilot', params };
}

export function wizOnPayload() {
  return command({ state: true });
}

export function wizOffPayload() {
  return command({ state: false });
}

export function wizColorPayload(r, g, b, dimming = 100) {
  assertUint('r', r, 255);
  assertUint('g', g, 255);
  assertUint('b', b, 255);
  assertUint('dimming', dimming, 100);
  return command({ r, g, b, dimming });
}

export function wizScenePayload(sceneId, dimming = 100) {
  assertUint('sceneId', sceneId, 0xffff);
  if (sceneId < 1) throw new RangeError('sceneId must be at least 1');
  assertUint('dimming', dimming, 100);
  return command({ sceneId, dimming });
}

export function serializeWizCommand(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('WiZ command must be an object');
  }
  if (typeof payload.method !== 'string' || payload.method.length === 0) {
    throw new TypeError('WiZ command method must be a non-empty string');
  }
  return JSON.stringify(payload);
}

export function parseWizResponse(input) {
  if (typeof input !== 'string' || input.trim().length === 0) {
    throw new TypeError('WiZ response must be a non-empty JSON string');
  }

  let parsed;
  try {
    parsed = JSON.parse(input.trim());
  } catch (error) {
    throw new SyntaxError(`Invalid WiZ response JSON: ${error.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new TypeError('WiZ response must be a JSON object');
  }

  const errorCode = Number.isInteger(parsed.err_code) ? parsed.err_code : 0;
  return {
    ok: errorCode === 0,
    method: typeof parsed.method === 'string' ? parsed.method : null,
    env: parsed.env && typeof parsed.env === 'object' && !Array.isArray(parsed.env) ? parsed.env : null,
    errorCode,
  };
}
