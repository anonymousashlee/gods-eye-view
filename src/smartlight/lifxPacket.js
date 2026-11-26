// LIFX LAN protocol: 36-byte header + payload (simplified builder).

export function lifxHeader({
  size,
  protocol = 1024,
  source = 1,
  target = '000000000000',
  ack = 0,
  res = 0,
  sequence = 0,
}) {
  const buf = new ArrayBuffer(size);
  const v = new DataView(buf);
  v.setUint16(0, size, true);
  v.setUint16(2, protocol, true);
  v.setUint32(4, source, true);
  // target (6 bytes) at offset 8
  for (let i = 0; i < 6; i++) {
    v.setUint8(8 + i, parseInt(target.substr(i * 2, 2), 16) || 0);
  }
  v.setUint8(22, ack & 1);
  v.setUint8(23, res & 1);
  v.setUint8(24, sequence & 255);
  return buf;
}
