// Authorized-only SecOps helper regressions. Pure/offline: no live carrier or
// reputation API calls are made.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';

import {
  normalizeToE164,
  carrierPrefix,
  validateDialingPlan,
  nanpParts,
  indianCircle,
  lineTypeRisk,
  extractPhoneCandidates,
  redactPhonePii,
  extractSmishingIndicators,
  normalizeHomoglyphs,
  checkLookupAuthorization,
  appendAuditEvent,
  verifyHmacWebhook,
  rejectReplay,
  authorizeBotCommand,
  enforceRateLimit,
  toStixIndicators,
  createCarrierReputationClient,
} from './secopsHelpers.mjs';

test('E.164 normalization accepts international and Indian formats', () => {
  assert.equal(normalizeToE164('+91 98765 43210', 'IN').e164, '+919876543210');
  assert.equal(normalizeToE164('09876543210', 'IN').e164, '+919876543210');
  assert.equal(normalizeToE164('(415) 555-2671', 'US').e164, '+14155552671');
  assert.equal(normalizeToE164('not-a-phone', 'US'), null);
});

test('carrier prefixes, dialing plans, NANP and Indian circles resolve', () => {
  assert.equal(carrierPrefix('+919876543210').countryCode, '91');
  assert.equal(validateDialingPlan('+14155552671').valid, true);
  assert.equal(validateDialingPlan('+15550100').valid, false);
  assert.deepEqual(nanpParts('+14155552671'), {
    npa: '415',
    nxx: '555',
    subscriber: '2671',
  });
  assert.equal(indianCircle('+919876543210'), 'Maharashtra & Goa');
  assert.equal(indianCircle('+911124001234'), 'Delhi NCR');
});

test('line-type risk distinguishes VoIP, toll-free, premium and mobile', () => {
  assert.equal(lineTypeRisk('+18005550123').label, 'toll-free');
  assert.equal(lineTypeRisk('+19005550123').risk, 'high');
  assert.equal(lineTypeRisk('+14155552671').label, 'mobile-or-landline');
});

test('phone extraction and PII redaction mask middle digits', () => {
  const found = extractPhoneCandidates('Call +91 98765 43210 or (415) 555-2671.');
  assert.ok(found.includes('+919876543210'));
  assert.equal(redactPhonePii('Call +91 98765 43210 now'), 'Call +919*****3210 now');
  assert.equal(redactPhonePii('Call 9876543210'), 'Call 987****210');
});

test('smishing indicators extract URLs, keywords and Unicode homoglyphs', () => {
  const text = normalizeHomoglyphs('URGENT! Verify уour bank at https://bit.ly/abc123');
  assert.match(text, /your bank/);
  const indicators = extractSmishingIndicators(
    'URGENT! Verify your bank at https://bit.ly/abc123. OTP needed.',
  );
  assert.ok(indicators.urls.includes('https://bit.ly/abc123'));
  assert.ok(indicators.keywords.includes('urgent'));
  assert.ok(indicators.keywords.includes('otp'));
  assert.equal(indicators.homoglyphCount, 0);
});

test('authorized-only lookup gate requires ticket, basis and consent', () => {
  assert.equal(
    checkLookupAuthorization({
      actor: 'analyst-1',
      ticket: 'INC-1',
      legalBasis: 'fraud-investigation',
      consent: 'documented',
      purpose: 'verify-reported-number',
    }).allowed,
    true,
  );
  assert.equal(
    checkLookupAuthorization({
      actor: 'analyst-1',
      ticket: '',
      legalBasis: 'fraud-investigation',
      consent: 'documented',
      purpose: 'verify-reported-number',
    }).allowed,
    false,
  );
});

test('audit events are append-only and redact phone values', () => {
  const events = [];
  const result = appendAuditEvent(events, {
    analystId: 'analyst-1',
    ticket: 'INC-1',
    action: 'hlr-lookup',
    subject: '+919876543210',
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].subject, '+919*****3210');
  events.push({ tampered: true });
  assert.equal(result.length, 1);
});

test('webhook HMAC and replay nonce validation reject forged/stale traffic', () => {
  const body = '{"event":"sim-swap"}';
  const secret = 'test-webhook-secret';
  const sig = createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(verifyHmacWebhook({ body, signature: `sha256=${sig}`, secret }).valid, true);
  assert.equal(verifyHmacWebhook({ body, signature: 'sha256=bad', secret }).valid, false);
  const now = 1_700_000_000_000;
  const seen = new Set();
  assert.equal(rejectReplay({ timestamp: now, nonce: 'n1', now, seen }).valid, true);
  assert.equal(rejectReplay({ timestamp: now, nonce: 'n1', now, seen }).valid, false);
  assert.equal(
    rejectReplay({ timestamp: now - 6 * 60_000, nonce: 'n2', now, seen }).valid,
    false,
  );
});

test('bot RBAC and rate limiting enforce least privilege and quotas', () => {
  assert.equal(
    authorizeBotCommand({ userId: 'u1', roles: ['analyst'], command: 'hlr' }).allowed,
    true,
  );
  assert.equal(
    authorizeBotCommand({ userId: 'u2', roles: ['viewer'], command: 'hlr' }).allowed,
    false,
  );
  const hits = [];
  assert.equal(enforceRateLimit({ key: 'u1', now: 1000, hits, limit: 2, windowMs: 1000 }).allowed, true);
  assert.equal(enforceRateLimit({ key: 'u1', now: 1100, hits, limit: 2, windowMs: 1000 }).allowed, true);
  assert.equal(enforceRateLimit({ key: 'u1', now: 1200, hits, limit: 2, windowMs: 1000 }).allowed, false);
});

test('STIX export and mocked carrier/reputation clients are deterministic', async () => {
  const stix = toStixIndicators(['+919876543210'], { redact: false });
  assert.equal(stix[0].type, 'indicator');
  assert.equal(stix[0].pattern, "[phone-number:value = '+919876543210']");
  const client = createCarrierReputationClient({
    carrier: async (e164) => ({ mcc: '404', mnc: '05', ported: false }),
    reputation: async (e164) => ({ score: 10, category: 'unknown' }),
  });
  const result = await client.enrich('+919876543210');
  assert.equal(result.carrier.mcc, '404');
  assert.equal(result.reputation.score, 10);
});
