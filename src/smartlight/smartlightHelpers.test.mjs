// Pure/offline regressions for user-owned smart-light helpers. No bulbs,
// networks, cloud APIs, or radio hardware are contacted by these tests.
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildLifxSetColor, lifxHeader } from './lifxPacket.js';
import {
  wizOnPayload,
  wizOffPayload,
  wizColorPayload,
  wizScenePayload,
  serializeWizCommand,
  parseWizResponse,
} from './wizUdp.js';
import {
  parseYeelightSsdp,
  yeelightCommand,
  parseYeelightResponse,
} from './yeelightLan.js';
import { buildDdpPackets } from './wledDdp.js';
import { decodeMatterManualCode, verhoeffCheckDigit } from './matterSetupCode.js';
import {
  kelvinToRgb,
  buildGammaLut,
  applyGammaLut,
  sunElevation,
  circadianKelvin,
} from './lightCurves.js';
import { planOtaBatches, scheduleOtaBatches } from './otaFleet.js';

function readUint32BE(bytes, offset) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(offset, false);
}

function readUint16BE(bytes, offset) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint16(offset, false);
}

test('LIFX SetColor packet matches the official 49-byte example', () => {
  const packet = buildLifxSetColor({
    target: 'd0:73:d5:00:13:37',
    hue: 0x5555,
    saturation: 0xffff,
    brightness: 0xffff,
    kelvin: 3500,
    duration: 0,
    sequence: 1,
    source: 2,
  });

  assert.equal(packet.length, 49);
  assert.equal(
    Buffer.from(packet).toString('hex'),
    '3100001402000000d073d500133700000000000000000201000000000000000066000000005555ffffffffac0d00000000',
  );
  const header = Buffer.from(
    lifxHeader({
      size: 36,
      source: 2,
      target: 'd073d5001337',
      ack: true,
      res: false,
      sequence: 1,
    }),
  ).toString('hex');
  assert.equal(
    header,
    '2400001402000000d073d500133700000000000000000201000000000000000066000000',
  );
});

test('WiZ payloads validate ranges and serialize/parse JSON commands', () => {
  assert.deepEqual(wizOnPayload(), { method: 'setPilot', params: { state: true } });
  assert.deepEqual(wizOffPayload(), { method: 'setPilot', params: { state: false } });
  assert.deepEqual(wizColorPayload(10, 20, 30, 80).params, {
    r: 10,
    g: 20,
    b: 30,
    dimming: 80,
  });
  assert.deepEqual(wizScenePayload(17, 60).params, { sceneId: 17, dimming: 60 });

  assert.throws(() => wizColorPayload(256, 0, 0));
  assert.throws(() => wizColorPayload(1, -1, 0));
  assert.throws(() => wizColorPayload(1, 2, 3, 101));
  assert.throws(() => wizScenePayload(0));
  assert.equal(
    serializeWizCommand(wizOffPayload()),
    '{"method":"setPilot","params":{"state":false}}',
  );
  assert.deepEqual(
    parseWizResponse('{"method":"setPilot","env":{"state":true,"dimming":80},"err_code":0}'),
    { ok: true, method: 'setPilot', env: { state: true, dimming: 80 }, errorCode: 0 },
  );
  assert.equal(parseWizResponse('{"err_code":1}').ok, false);
  assert.throws(() => parseWizResponse('not-json'));
});

test('Yeelight SSDP discovery and JSON-RPC commands are validated', () => {
  const device = parseYeelightSsdp(
    [
      'HTTP/1.1 200 OK',
      'CACHE-CONTROL: max-age=86400',
      'LOCATION: yeelight://192.168.1.239:55443',
      'ID: 0x0000000000abc123',
      'MODEL: color4',
      'FW_VER: 2.0.30',
      'SUPPORT: get_prop set_power set_ct_abx set_rgb',
      'POWER: on',
      'BRIGHT: 80',
      'CT: 4000',
      'RGB: 16711680',
      'HUE: 0',
      'SAT: 100',
      'NAME: desk-lamp',
      '',
    ].join('\r\n'),
  );

  assert.equal(device.host, '192.168.1.239');
  assert.equal(device.port, 55443);
  assert.equal(device.id, '0x0000000000abc123');
  assert.equal(device.name, 'desk-lamp');
  assert.deepEqual(device.support, ['get_prop', 'set_power', 'set_ct_abx', 'set_rgb']);

  assert.equal(
    yeelightCommand({ method: 'set_power', params: ['on', 'smooth', 500] }),
    '{"id":1,"method":"set_power","params":["on","smooth",500]}\r\n',
  );
  assert.equal(
    yeelightCommand({ id: 7, method: 'set_ct_abx', params: [4000, 'smooth', 500] }),
    '{"id":7,"method":"set_ct_abx","params":[4000,"smooth",500]}\r\n',
  );
  assert.throws(() => yeelightCommand({ method: 'delete-device' }));
  assert.deepEqual(
    parseYeelightResponse('{"id":1,"result":["ok"]}\r\n'),
    { id: 1, result: ['ok'], error: null },
  );
});

test('WLED DDP packets chunk into 480-pixel frames and flag the last push', () => {
  const pixels = new Uint8Array(480 * 3).fill(7);
  const packets = buildDdpPackets({ pixels, sequence: 9, id: 1 });

  assert.equal(packets.length, 1);
  assert.equal(packets[0].length, 1450);
  assert.equal(packets[0][0], 0x40 | 0x01);
  assert.equal(packets[0][1], 9);
  assert.equal(packets[0][2], 1);
  assert.equal(packets[0][3], 1);
  assert.equal(readUint32BE(packets[0], 4), 0);
  assert.equal(readUint16BE(packets[0], 8), 1440);
  assert.equal(packets[0][10], 7);

  const split = buildDdpPackets({
    pixels: new Uint8Array(481 * 3).fill(3),
    sequence: 10,
  });
  assert.equal(split.length, 2);
  assert.equal(split[0][0], 0x40);
  assert.equal(split[1][0], 0x41);
  assert.equal(split[1][1], 10);
  assert.equal(readUint32BE(split[1], 4), 1440);
  assert.equal(readUint16BE(split[1], 8), 3);
  assert.throws(() => buildDdpPackets({ pixels: new Uint8Array(4) }));
});

test('Matter manual codes verify Verhoeff and decode PIN/discriminator', () => {
  assert.equal(verhoeffCheckDigit('3497011233'), 2);
  const decoded = decodeMatterManualCode('349-701-12332');
  assert.equal(decoded.code, '34970112332');
  assert.equal(decoded.passcode, 20202021);
  assert.equal(decoded.discriminator, 3840);
  assert.throws(() => decodeMatterManualCode('34970112333'));
  assert.throws(() => decodeMatterManualCode('3497011233'));
});

test('Kelvin, gamma and circadian curves are deterministic and bounded', () => {
  assert.deepEqual(kelvinToRgb(1000), [255, 68, 0]);
  assert.deepEqual(kelvinToRgb(2000).slice(0, 1), [255]);
  assert.equal(kelvinToRgb(2000)[2], 0);
  assert.ok(kelvinToRgb(6500)[2] > 200);
  assert.equal(kelvinToRgb(10000)[2], 255);
  assert.deepEqual(kelvinToRgb(500), kelvinToRgb(1000));

  const lut = buildGammaLut(8, 2.2);
  assert.equal(lut.length, 256);
  assert.equal(lut[0], 0);
  assert.equal(lut[255], 255);
  assert.ok(lut[128] > 40 && lut[128] < 70);
  assert.equal(applyGammaLut(lut, -1), 0);
  assert.equal(applyGammaLut(lut, 300), 255);

  assert.equal(circadianKelvin({ elevationDeg: -10 }), 2200);
  assert.equal(circadianKelvin({ elevationDeg: 10 }), 6500);
  assert.ok(circadianKelvin({ elevationDeg: 0 }) > 2200);
  assert.ok(circadianKelvin({ elevationDeg: 0 }) < 6500);

  const noon = sunElevation({
    date: new Date('2026-03-20T12:00:00Z'),
    latitude: 0,
    longitude: 0,
  });
  const midnight = sunElevation({
    date: new Date('2026-03-20T00:00:00Z'),
    latitude: 0,
    longitude: 0,
  });
  assert.ok(noon.elevationDeg > 88, `expected high noon sun, got ${noon.elevationDeg}`);
  assert.ok(
    midnight.elevationDeg < -80,
    `expected deep night sun, got ${midnight.elevationDeg}`,
  );
});

test('OTA fleet planner batches updates and schedules deterministic stagger', () => {
  const devices = [
    { id: 'lamp-05', version: '2.0.0' },
    { id: 'lamp-01', version: '2.0.0' },
    { id: 'lamp-03', version: '2.1.0' },
    { id: 'lamp-02', version: '1.9.0' },
    { id: 'lamp-04', version: '2.0.0' },
    { id: 'lamp-06', version: '2.0.0' },
  ];
  const plan = planOtaBatches({
    devices,
    targetVersion: '2.1.0',
    batchSize: 2,
  });

  assert.deepEqual(plan.batches.map((batch) => batch.length), [2, 2, 1]);
  assert.deepEqual(plan.batches.flat().map((device) => device.id), [
    'lamp-01',
    'lamp-02',
    'lamp-04',
    'lamp-05',
    'lamp-06',
  ]);
  assert.deepEqual(plan.skipped.map((device) => device.id), ['lamp-03']);
  assert.throws(() => planOtaBatches({ devices, targetVersion: '2.1.0', batchSize: 0 }));

  const startAt = 1_700_000_000_000;
  const schedule = scheduleOtaBatches(plan.batches, { startAt, staggerMs: 60_000 });
  assert.deepEqual(schedule.map((entry) => entry.startAt), [startAt, startAt + 60_000, startAt + 120_000]);
  assert.deepEqual(schedule[0].deviceIds, ['lamp-01', 'lamp-02']);
  assert.equal(schedule[2].deviceIds.length, 1);
});
