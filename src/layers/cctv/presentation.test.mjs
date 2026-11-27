// The CCTV summary line names the CAL badge, the source kind and the view
// band in the page language; unknown codes stay as uppercase codes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { setLocale, t } from '../../i18n/index.js';
import {
  cctvSourceKindFor,
  summaryCalLabel,
  summarySourceLabel,
  summaryViewBandLabel,
} from './presentation.js';

function inLocale(locale, run) {
  setLocale(locale);
  try {
    return run();
  } finally {
    setLocale('en');
  }
}

test('English keeps the summary codes', () => {
  assert.equal(summaryCalLabel('raw-prior'), 'RAW PRIOR');
  assert.equal(summarySourceLabel('image'), 'IMAGE');
  assert.equal(summarySourceLabel('hls'), 'HLS');
  assert.equal(summaryViewBandLabel('street'), 'STREET');
  assert.equal(summaryViewBandLabel('none'), 'NONE');
});

test('Portuguese summary values are translated', () => {
  inLocale('pt', () => {
    assert.equal(summaryCalLabel('raw-prior'), 'ESTIMATIVA BRUTA');
    assert.equal(summaryCalLabel('calibrated'), 'CALIBRADA');
    assert.equal(summarySourceLabel('IMAGE'), 'IMAGEM');
    assert.equal(summarySourceLabel('mjpeg'), 'MJPEG');
    assert.equal(summaryViewBandLabel('street'), 'RUA');
    assert.equal(summaryViewBandLabel('city'), 'CIDADE');
  });
});

test('configured approved demo/test provenance outranks synthetic health', () => {
  const camera = {
    sourceKind: 'sutra-approved-demo-test',
    feedType: 'mp4',
    provider: 'SUTRA',
  };
  const health = {
    status: 'ok',
    sourceKind: 'synthetic',
    label: 'Synthetic fallback',
    message: 'Upstream unavailable',
  };
  assert.equal(
    cctvSourceKindFor(camera, health),
    'sutra-approved-demo-test',
  );
  assert.equal(
    summarySourceLabel(cctvSourceKindFor(camera, health)),
    'APPROVED TEST FEED',
  );
  inLocale('pt', () => {
    assert.equal(
      summarySourceLabel(cctvSourceKindFor(camera, health)),
      t('APPROVED TEST FEED'),
    );
  });
});

test('feed type is preserved when no source kind is configured', () => {
  const camera = { feedType: 'mp4', provider: 'SUTRA' };
  assert.equal(cctvSourceKindFor(camera), 'mp4');
  assert.equal(summarySourceLabel(cctvSourceKindFor(camera)), 'MP4');
  assert.equal(
    cctvSourceKindFor({ ...camera, feedConfigured: true }),
    'configured',
  );
});
