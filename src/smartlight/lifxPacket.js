// LIFX LAN protocol helpers for user-owned bulbs.
// Pure/offline: builds packets without opening sockets.

function assertUint(name, value, max) {
  if (!Number.isInteger(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be an integer between 0 and ${max}`);
  }
}

function normalizeTarget(target) {
  if (target instanceof Uint8Array) {
    if (target.length === 6) return Uint8Array.from(target);
    if (target.length === 8) {
      if (target[6] !== 0 || target[7] !== 0) {
        throw new RangeError('LIFX target reserved bytes must be zero');
      }
      return Uint8Array.from(target.subarray(0, 6));
    }
    throw new RangeError('LIFX target must contain 6 or 8 bytes');
  }

  const compact = String(target ?? '').replace(/:/g, '').trim().toLowerCase();
  if (/^[0-9a-f]{12}$/.test(compact)) return hexToBytes(compact);
  if (/^[0-9a-f]{16}$/.test(compact) && compact.endsWith('0000')) {
    return hexToBytes(compact.slice(0, 12));
  }
  throw new RangeError('LIFX target must be a 6-byte MAC or 8-byte target');
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function lifxHeader({
  size,
  protocol = 1024,
  source = 1,
  target = '000000000000',
  ack = true,
  res = false,
  sequence = 0,
  type = 102,
  addressable = true,
  tagged = false,
  origin = 0,
}) {
  assertUint('size', size, 0xffff);
  if (size < 36) throw new RangeError('size must be at least 36 bytes');
  assertUint('protocol', protocol, 0x0fff);
  assertUint('source', source, 0xffffffff);
  assertUint('sequence', sequence, 0xff);
  assertUint('type', type, 0xffff);
  assertUint('origin', origin, 0x03);

  const mac = normalizeTarget(target);
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Protocol control word: protocol (12 bits), addressable, tagged, origin.
  const control =
    (protocol & 0x0fff) |
    (addressable ? 0x1000 : 0) |
    (tagged ? 0x2000 : 0) |
    ((origin & 0x03) << 14);

  view.setUint16(0, size, true);
  view.setUint16(2, control, true);
  view.setUint32(4, source, true);
  for (let i = 0; i < 6; i += 1) view.setUint8(8 + i, mac[i]);
  view.setUint8(8 + 6, 0);
  view.setUint8(8 + 7, 0);
  view.setUint8(22, (res ? 0x01 : 0) | (ack ? 0x02 : 0));
  view.setUint8(23, sequence);
  view.setUint16(32, type, true);
  return bytes;
}

export function buildLifxSetColor({
  target,
  hue = 0,
  saturation = 0,
  brightness = 0,
  kelvin = 3500,
  duration = 0,
  sequence = 0,
  source = 1,
}) {
  assertUint('hue', hue, 0xffff);
  assertUint('saturation', saturation, 0xffff);
  assertUint('brightness', brightness, 0xffff);
  assertUint('kelvin', kelvin, 0xffff);
  assertUint('duration', duration, 0xffffffff);
  assertUint('sequence', sequence, 0xff);
  assertUint('source', source, 0xffffffff);

  const packet = lifxHeader({
    size: 49,
    source,
    target,
    ack: true,
    res: false,
    sequence,
    type: 102,
  });
  const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
  const payload = 36;
  view.setUint8(payload, 0);
  view.setUint16(payload + 1, hue, true);
  view.setUint16(payload + 3, saturation, true);
  view.setUint16(payload + 5, brightness, true);
  view.setUint16(payload + 7, kelvin, true);
  view.setUint32(payload + 9, duration, true);
  return packet;
}
