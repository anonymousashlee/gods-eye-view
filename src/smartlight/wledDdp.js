const HEADER_BYTES = 10;
const MAX_DATA_BYTES = 1440;
const VERSION_FLAG = 0x40;
const PUSH_FLAG = 0x01;

function uint8(value, name) {
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError(`Invalid ${name}`);
  }
  return value;
}

export function buildDdpPackets({
  pixels,
  sequence = 0,
  type = 1,
  id = 0,
  version = true,
} = {}) {
  if (!(pixels instanceof Uint8Array) || pixels.length === 0 || pixels.length % 3 !== 0) {
    throw new TypeError('DDP pixels must be a non-empty RGB byte array');
  }
  const seq = uint8(sequence, 'DDP sequence');
  const typeByte = uint8(type, 'DDP type');
  const idByte = uint8(id, 'DDP id');

  const packets = [];
  for (let offset = 0; offset < pixels.length; offset += MAX_DATA_BYTES) {
    const data = pixels.subarray(offset, Math.min(offset + MAX_DATA_BYTES, pixels.length));
    const packet = new Uint8Array(HEADER_BYTES + data.length);
    const last = offset + data.length === pixels.length;
    packet[0] = (version ? VERSION_FLAG : 0) | (last ? PUSH_FLAG : 0);
    packet[1] = seq;
    packet[2] = typeByte;
    packet[3] = idByte;
    const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
    view.setUint32(4, offset, false);
    view.setUint16(8, data.length, false);
    packet.set(data, HEADER_BYTES);
    packets.push(packet);
  }
  return packets;
}
