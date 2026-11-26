// CAMERA 16 is an explicitly approved demo/test MP4 feed. Its derived client
// state must retain that provenance and select the video path rather than a
// simulated frame or Street View still.
import assert from 'node:assert/strict';
import test from 'node:test';

import { createPresentation } from './presentation.js';
import { createCctvSource } from './source.js';

const CAMERA_16 = Object.freeze({
  id: 'sutra-sentinel-16',
  name: 'Camera 16 16 Visat P2 (APPROVED TEST FEED)',
  provider: 'SUTRA',
  city: 'Gandhinagar',
  lat: 23.111,
  lon: 72.585,
  sourceKind: 'sutra-approved-demo-test',
  sourceUrl:
    'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
  license:
    'Approved demo/test feed for UI verification only. Not an authorized live CCTV source.',
  feedType: 'mp4',
  hasSnapshot: false,
  browserMediaUrl: '',
  fovDeg: 44,
  rangeM: 145,
  mountHeightM: 8,
  poseSource: 'curated',
  headingDeg: 90,
  pitchDeg: -10,
});

function presentationFor(camera) {
  const record = { camera };
  const source = createCctvSource({
    fetchImpl: async () => {
      throw new Error('frame fetch is not part of this test');
    },
  });
  return createPresentation({
    state: {
      _records: [record],
      _healthById: new Map([
        [
          camera.id,
          {
            sourceKind: 'synthetic',
            status: 'error',
            message: 'Upstream stream failure',
          },
        ],
      ]),
      _showProjection: false,
      _coverageMode: 'sector',
    },
    services: {},
    parts: {
      selection: { getActiveRecord: () => record },
      model: {
        sectorAreaKm2: () => 1,
        currentViewContext: () => 'street:1:2',
        isVideoFeedCamera: () => true,
      },
      geometry: { coverageNeighborCount: () => 0 },
      calibration: {
        deriveCalBadge: () => 'curated',
        normalizeCalibration: (value) => value || {},
      },
      frames: {
        frameUrlFor: source.getFrameUrl,
        mediaUrlFor: source.getMediaUrl,
      },
    },
    source: {},
  });
}

test('CAMERA 16 keeps approved demo/test provenance in derived state', () => {
  const state = presentationFor(CAMERA_16).getPublicCameraState(
    { camera: CAMERA_16 },
    CAMERA_16.id,
  );
  assert.equal(state.sourceKind, 'sutra-approved-demo-test');
  assert.equal(state.sourceLabel, 'APPROVED TEST FEED');
  assert.equal(state.sourceMessage, '');
  assert.equal(state.feedType, 'mp4');
  assert.equal(state.license, CAMERA_16.license);
  assert.equal(state.sourceUrl, CAMERA_16.sourceUrl);
  assert.equal(state.liveSnapshotUrl, '');
});

test('CAMERA 16 selects the registered MP4 video path with no browser override', () => {
  const state = presentationFor(CAMERA_16).getPublicCameraState(
    { camera: CAMERA_16 },
    CAMERA_16.id,
  );
  assert.equal(state.isVideo, true);
  assert.equal(state.browserMediaUrl, '');
  assert.match(state.mediaUrl, /^\/api\/cctv\/media\/sutra-sentinel-16\?ts=\d+$/);
  assert.match(state.frameUrl, /^\/api\/cctv\/frame\/sutra-sentinel-16\?/);
});
