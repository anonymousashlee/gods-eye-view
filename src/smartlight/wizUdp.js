// WiZ bulb local control via UDP port 38899 (JSON payloads).

export function wizOnPayload() {
  return { method: 'setPilot', params: { state: true } };
}
export function wizOffPayload() {
  return { method: 'setPilot', params: { state: false } };
}
export function wizColorPayload(r, g, b, dimming = 100) {
  return { method: 'setPilot', params: { r, g, b, dimming } };
}
export function wizScenePayload(sceneId, dimming = 100) {
  return { method: 'setPilot', params: { sceneId, dimming } };
}
