import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { loadSutraSourcesFromCatalog } from './sources.js';

const DEMO_URL =
  'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4';

function withCatalog(t, rows) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sutra-cctv-'));
  const catalogPath = path.join(directory, 'catalog.json');
  fs.writeFileSync(catalogPath, JSON.stringify(rows), 'utf8');
  const previous = process.env.CCTV_SUTRA_SOURCES_FILE;
  process.env.CCTV_SUTRA_SOURCES_FILE = catalogPath;
  t.mock.method(console, 'log', () => {});
  t.after(() => {
    if (previous === undefined) delete process.env.CCTV_SUTRA_SOURCES_FILE;
    else process.env.CCTV_SUTRA_SOURCES_FILE = previous;
    fs.rmSync(directory, { recursive: true, force: true });
  });
}

test('configured SUTRA feed fields survive catalog loading', (t) => {
  withCatalog(t, [
    {
      id: 'sutra-sentinel-16',
      name: 'Camera 16 16 Visat P2',
      lat: 23.111,
      lon: 72.585,
      district: 'Gandhinagar',
      provider: 'SUTRA',
      feedType: 'mp4',
      url: 'https://example.test/authorized-camera-16.mp4',
      snapshotUrl: 'https://example.test/authorized-camera-16.jpg',
      sourceKind: 'sutra-authorized-feed',
      license: 'Authorized live feed for authorized operators only',
    },
  ]);

  const [camera] = loadSutraSourcesFromCatalog();

  assert.equal(camera.id, 'sutra-sentinel-16');
  assert.equal(camera.feedType, 'mp4');
  assert.equal(camera.url, 'https://example.test/authorized-camera-16.mp4');
  assert.equal(
    camera.snapshotUrl,
    'https://example.test/authorized-camera-16.jpg',
  );
  assert.equal(camera.sourceKind, 'sutra-authorized-feed');
  assert.equal(camera.sourceUrl, '');
  assert.equal(
    camera.license,
    'Authorized live feed for authorized operators only',
  );
});

test('Camera 16 without a URL becomes an explicitly labeled demo MP4 feed', (t) => {
  withCatalog(t, [
    {
      id: 'sutra-sentinel-16',
      name: 'Camera 16 16 Visat P2',
      lat: 23.111,
      lon: 72.585,
      district: 'Gandhinagar',
      provider: 'SUTRA',
      feedType: 'image',
    },
  ]);

  const [camera] = loadSutraSourcesFromCatalog();

  assert.equal(camera.id, 'sutra-sentinel-16');
  assert.equal(camera.feedType, 'mp4');
  assert.equal(camera.url, DEMO_URL);
  assert.match(camera.name, /demo|test/i);
  assert.match(camera.sourceKind, /demo|test/i);
  assert.equal(camera.sourceUrl, DEMO_URL);
  assert.match(camera.license, /demo|test|approved/i);
});

test('unconfigured SUTRA cameras other than Camera 16 remain image markers', (t) => {
  withCatalog(t, [
    {
      id: 'sutra-sentinel-15',
      name: 'Camera 15 15 Suvidha park',
      lat: 23.006,
      lon: 72.525,
      district: 'Ahmedabad',
      provider: 'SUTRA',
      feedType: 'image',
    },
  ]);

  const [camera] = loadSutraSourcesFromCatalog();

  assert.equal(camera.id, 'sutra-sentinel-15');
  assert.equal(camera.feedType, 'image');
  assert.equal(camera.url, '');
  assert.equal(camera.snapshotUrl, '');
  assert.equal(camera.sourceKind, 'sutra-registry');
  assert.equal(camera.sourceUrl, '');
});
