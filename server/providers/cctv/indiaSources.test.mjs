import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { loadIndiaSourcesFromCatalog } from './sources.js';

const OPENCCTV_URL =
  'https://opencctv.org/api/feed/windy-1793880908?src=seo&t=1797019031&s=f7rju4';
const ARGOS_URL = 'https://argosatlas.com/api/cam/4c677abce80f426c9d/image';
const ARGOS_FRAME_URL =
  'https://argosatlas.com/api/cam/1695d7849aa60f1aed/frame';

function withCatalog(t, rows) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'india-cctv-'));
  const catalogPath = path.join(directory, 'catalog.json');
  fs.writeFileSync(catalogPath, JSON.stringify(rows), 'utf8');
  const previous = process.env.CCTV_INDIA_SOURCES_FILE;
  process.env.CCTV_INDIA_SOURCES_FILE = catalogPath;
  t.mock.method(console, 'log', () => {});
  t.after(() => {
    if (previous === undefined) delete process.env.CCTV_INDIA_SOURCES_FILE;
    else process.env.CCTV_INDIA_SOURCES_FILE = previous;
    fs.rmSync(directory, { recursive: true, force: true });
  });
}

function placeholder(overrides = {}) {
  return {
    id: 'india-delhi-1',
    name: 'Delhi Traffic Camera 1',
    lat: 28.6039,
    lon: 77.199,
    district: 'Delhi',
    cityId: 'delhi',
    provider: 'India CCTV',
    feedType: 'image',
    ...overrides,
  };
}

test('signed opencctv and bare argosatlas frames survive catalog loading', (t) => {
  withCatalog(t, [
    placeholder({
      id: 'india-opencctv-guwahati',
      name: 'Guwahati, Assam',
      lat: 26.16723,
      lon: 91.76347,
      provider: 'OpenCCTV (Windy)',
      url: OPENCCTV_URL,
      snapshotUrl: OPENCCTV_URL,
      sourceKind: 'opencctv-windy',
      sourceUrl: 'https://opencctv.org/cameras/india',
      license: 'Aggregated live frames; upstream rights remain with the operator.',
      credit: 'OpenCCTV / Windy',
    }),
    placeholder({
      id: 'india-argos-guwahati-south',
      name: 'Guwahati › South, Assam',
      lat: 26.16723,
      lon: 91.76347,
      provider: 'ArgosAtlas',
      url: ARGOS_URL,
      snapshotUrl: ARGOS_URL,
      sourceKind: 'argosatlas',
      license: 'Aggregated live frames; upstream rights remain with the operator.',
      credit: 'ArgosAtlas',
    }),
    placeholder(),
  ]);

  const cameras = loadIndiaSourcesFromCatalog({ sourceRoot: os.tmpdir() });
  assert.equal(cameras.length, 3);

  const [opencctv, argos, placeholderRow] = cameras;
  assert.equal(opencctv.url, OPENCCTV_URL);
  assert.equal(opencctv.snapshotUrl, OPENCCTV_URL);
  assert.equal(opencctv.frameRefreshMs, 5 * 60 * 1000);
  assert.equal(opencctv.credit, 'OpenCCTV / Windy');
  assert.ok(opencctv.license.includes('upstream rights'));
  // Approved demo/test provenance only; an attribution page stays private.
  assert.equal(opencctv.sourceUrl, '');

  assert.equal(argos.url, ARGOS_URL);
  assert.equal(argos.frameRefreshMs, 10 * 60 * 1000);
  assert.equal(argos.credit, 'ArgosAtlas');
  assert.equal(argos.sourceKind, 'argosatlas');

  // URL-less placeholder rows keep loading as offline markers.
  assert.equal(placeholderRow.url, '');
  assert.equal(placeholderRow.sourceKind, 'india-cctv');
  assert.equal(placeholderRow.poseSource, 'curated');
});

test('a stream cam frame path survives catalog loading', (t) => {
  withCatalog(t, [
    placeholder({
      id: 'india-argos-chennai-ttk-hospital',
      name: 'Chennai: Indira Nagar — T.T.K Hospital',
      lat: 12.9926791,
      lon: 80.2551819,
      provider: 'ArgosAtlas',
      url: ARGOS_FRAME_URL,
      snapshotUrl: ARGOS_FRAME_URL,
      sourceKind: 'argosatlas',
      license: 'Aggregated live frames; upstream rights remain with the operator.',
      credit: 'ArgosAtlas',
    }),
    placeholder(),
  ]);

  const cameras = loadIndiaSourcesFromCatalog({ sourceRoot: os.tmpdir() });
  assert.deepEqual(
    cameras.map((camera) => camera.id),
    ['india-argos-chennai-ttk-hospital', 'india-delhi-1'],
  );
  assert.equal(cameras[0].url, ARGOS_FRAME_URL);
  assert.equal(cameras[0].frameRefreshMs, 10 * 60 * 1000);
});

test('a frame row outside the pinned origin or path is dropped', (t) => {
  withCatalog(t, [
    placeholder({
      id: 'india-opencctv-evil-origin',
      url: 'https://evil.example/api/feed/windy-1793880908?src=seo',
      snapshotUrl: 'https://evil.example/api/feed/windy-1793880908?src=seo',
      sourceKind: 'opencctv-windy',
    }),
    placeholder({
      id: 'india-opencctv-wrong-path',
      url: 'https://opencctv.org/api/feed/windy-1793880908/admin?src=seo',
      snapshotUrl: 'https://opencctv.org/api/feed/windy-1793880908/admin?src=seo',
      sourceKind: 'opencctv-windy',
    }),
    placeholder({
      id: 'india-opencctv-http',
      url: 'http://opencctv.org/api/feed/windy-1793880908?src=seo',
      snapshotUrl: 'http://opencctv.org/api/feed/windy-1793880908?src=seo',
      sourceKind: 'opencctv-windy',
    }),
    placeholder({
      id: 'india-opencctv-fragment',
      url: `${OPENCCTV_URL}#frag`,
      snapshotUrl: `${OPENCCTV_URL}#frag`,
      sourceKind: 'opencctv-windy',
    }),
    placeholder({
      id: 'india-argos-query',
      url: `${ARGOS_URL}?token=abc`,
      snapshotUrl: `${ARGOS_URL}?token=abc`,
      sourceKind: 'argosatlas',
    }),
    placeholder({
      id: 'india-argos-frame-path',
      url: 'https://argosatlas.com/api/cam/1695d7849aa60f1aed/frame/admin',
      snapshotUrl: 'https://argosatlas.com/api/cam/1695d7849aa60f1aed/frame/admin',
      sourceKind: 'argosatlas',
    }),
    placeholder({
      id: 'india-argos-unknown-kind',
      url: ARGOS_URL,
      snapshotUrl: ARGOS_URL,
      sourceKind: 'unpinned-provider',
    }),
    placeholder(),
  ]);

  const cameras = loadIndiaSourcesFromCatalog({ sourceRoot: os.tmpdir() });
  assert.deepEqual(
    cameras.map((camera) => camera.id),
    ['india-delhi-1'],
  );
});

test('a signed row with no frame URL at all is dropped, and a lone url fills its snapshot', (t) => {
  withCatalog(t, [
    placeholder({
      id: 'india-opencctv-no-url',
      url: '',
      snapshotUrl: '',
      sourceKind: 'opencctv-windy',
    }),
    placeholder({
      id: 'india-opencctv-url-only',
      url: OPENCCTV_URL,
      sourceKind: 'opencctv-windy',
    }),
    placeholder(),
  ]);

  const cameras = loadIndiaSourcesFromCatalog({ sourceRoot: os.tmpdir() });
  assert.deepEqual(
    cameras.map((camera) => camera.id),
    ['india-opencctv-url-only', 'india-delhi-1'],
  );
  assert.equal(cameras[0].snapshotUrl, OPENCCTV_URL);
});
