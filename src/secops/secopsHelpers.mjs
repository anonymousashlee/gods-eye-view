// Offline, authorized-only helpers for SecOps skills.
// No live carrier, reputation, or messaging-provider calls are made here.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const COUNTRY_CODE_PREFIXES = Object.freeze([
  '999', '881', '880', '870', '878', '800', '808', '850', '852', '853',
  '861', '862', '886', '886', '960', '961', '962', '963', '964', '965',
  '966', '967', '968', '970', '971', '972', '973', '974', '975', '976',
  '977', '979', '992', '993', '994', '995', '996', '998', '211', '212',
  '213', '216', '218', '220', '221', '222', '223', '224', '225', '226',
  '227', '228', '229', '230', '231', '232', '233', '234', '235', '236',
  '237', '238', '239', '240', '241', '242', '243', '244', '245', '246',
  '247', '248', '249', '250', '251', '252', '253', '254', '255', '256',
  '257', '258', '260', '261', '262', '263', '264', '265', '266', '267',
  '268', '269', '290', '291', '297', '298', '299', '351', '352', '353',
  '354', '355', '356', '357', '358', '359', '370', '371', '372', '373',
  '374', '375', '376', '377', '378', '379', '380', '381', '382', '383',
  '385', '386', '387', '389', '420', '421', '423', '500', '501', '502',
  '503', '504', '505', '506', '507', '508', '509', '590', '591', '592',
  '593', '594', '595', '596', '597', '598', '599', '670', '672', '673',
  '674', '675', '676', '677', '678', '679', '680', '681', '682', '683',
  '685', '686', '687', '688', '689', '690', '691', '692', '850', '855',
  '856', '880', '886', '960', '961', '962', '963', '964', '965', '966',
  '967', '968', '970', '971', '972', '973', '974', '975', '976', '977',
  '979', '992', '993', '994', '995', '996', '998', '91', '92', '93', '94',
  '95', '98', '81', '82', '84', '86', '90', '62', '63', '64', '65', '66',
  '51', '52', '53', '54', '55', '56', '57', '58', '60', '7', '20', '22',
  '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44',
  '45', '46', '47', '48', '49', '61', '1',
]);

const NANP_TOLL_FREE = new Set(['800', '833', '844', '855', '866', '877', '888']);
const NANP_PREMIUM = new Set(['900']);

const INDIAN_CIRCLE_PREFIXES = Object.freeze({
  11: 'Delhi NCR',
  20: 'Maharashtra & Goa',
  22: 'Maharashtra & Goa',
  33: 'West Bengal',
  40: 'Andhra Pradesh',
  44: 'Tamil Nadu',
  80: 'Karnataka',
  120: 'Uttar Pradesh (West)',
  124: 'Haryana',
  129: 'Rajasthan',
  161: 'Punjab',
  172: 'Chandigarh',
  181: 'Punjab',
  194: 'Jammu & Kashmir',
  212: 'Maharashtra & Goa',
  242: 'Gujarat',
  261: 'Gujarat',
  275: 'Maharashtra & Goa',
  284: 'Andhra Pradesh',
  294: 'Madhya Pradesh',
  341: 'Rajasthan',
  353: 'Gujarat',
  361: 'Jharkhand',
  374: 'Chhattisgarh',
  401: 'Goa',
  413: 'Puducherry',
  422: 'Tamil Nadu',
  431: 'Andhra Pradesh',
  452: 'Tamil Nadu',
  462: 'Tamil Nadu',
  471: 'Kerala',
  478: 'Kerala',
  481: 'Kerala',
  485: 'Kerala',
  487: 'Kerala',
  491: 'Andhra Pradesh',
  499: 'Andhra Pradesh',
  522: 'Uttar Pradesh (West)',
  532: 'Uttar Pradesh (West)',
  542: 'Uttar Pradesh (East)',
  551: 'Uttar Pradesh (West)',
  562: 'Uttar Pradesh (West)',
  591: 'Bihar',
  612: 'Bihar',
  621: 'Bihar',
  631: 'Bihar',
  641: 'Bihar',
  651: 'Bihar',
  661: 'Bihar',
  671: 'Bihar',
  674: 'Odisha',
  681: 'Odisha',
  691: 'Andaman & Nicobar',
  712: 'West Bengal',
  721: 'West Bengal',
  731: 'West Bengal',
  751: 'Madhya Pradesh',
  761: 'Madhya Pradesh',
  771: 'Madhya Pradesh',
  781: 'Assam',
  791: 'North East',
  831: 'Karnataka',
  836: 'Karnataka',
  871: 'Andhra Pradesh',
  891: 'Andhra Pradesh',
  898: 'Andhra Pradesh',
  9876: 'Maharashtra & Goa',
  9820: 'Maharashtra & Goa',
  9821: 'Maharashtra & Goa',
  9822: 'Maharashtra & Goa',
  9823: 'Maharashtra & Goa',
  9824: 'Maharashtra & Goa',
  9825: 'Maharashtra & Goa',
  9826: 'Maharashtra & Goa',
  9827: 'Maharashtra & Goa',
  9828: 'Maharashtra & Goa',
  9829: 'Maharashtra & Goa',
  9860: 'Maharashtra & Goa',
  9861: 'Maharashtra & Goa',
  9862: 'Maharashtra & Goa',
  9863: 'Maharashtra & Goa',
  9864: 'Maharashtra & Goa',
  9865: 'Maharashtra & Goa',
  9866: 'Maharashtra & Goa',
  9867: 'Maharashtra & Goa',
  9868: 'Maharashtra & Goa',
  9869: 'Maharashtra & Goa',
  9810: 'Delhi NCR',
  9811: 'Delhi NCR',
  9812: 'Delhi NCR',
  9813: 'Delhi NCR',
  9814: 'Delhi NCR',
  9815: 'Delhi NCR',
  9816: 'Delhi NCR',
  9817: 'Delhi NCR',
  9818: 'Delhi NCR',
  9819: 'Delhi NCR',
  9871: 'Delhi NCR',
  9872: 'Delhi NCR',
  9873: 'Delhi NCR',
  9874: 'Delhi NCR',
  9875: 'Delhi NCR',
  9878: 'Delhi NCR',
  9879: 'Delhi NCR',
  9890: 'Delhi NCR',
  9891: 'Delhi NCR',
  9892: 'Delhi NCR',
  9893: 'Delhi NCR',
  9894: 'Delhi NCR',
  9895: 'Delhi NCR',
  9896: 'Delhi NCR',
  9897: 'Delhi NCR',
  9898: 'Delhi NCR',
  9899: 'Delhi NCR',
});

const HOMOGLYPHS = Object.freeze({
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i',
  ј: 'j', ѕ: 's', ռ: 'r', ԁ: 'd', ɡ: 'g', օ: 'o',
  '‘': "'", '’': "'", '“': '"', '”': '"',
});

const SMISHING_KEYWORDS = Object.freeze([
  'urgent', 'verify', 'otp', 'bank', 'password', 'suspended', 'limited',
  'prize', 'claim', 'click', 'link', 'sim', 'kyc', 'aadhaar', 'refund',
]);

function digitsOf(value) {
  return String(value ?? '').replace(/\D+/g, '');
}

function regionCountryCode(region) {
  const code = String(region || 'US').toUpperCase();
  if (code === 'IN') return '91';
  if (code === 'US' || code === 'CA') return '1';
  if (code === 'GB') return '44';
  if (code === 'AU') return '61';
  return null;
}

function validNationalLength(countryCode, national) {
  if (countryCode === '1') return national.length === 10;
  if (countryCode === '91') return national.length === 10 && /^[1-9]/.test(national);
  if (countryCode === '44') return national.length >= 9 && national.length <= 10;
  if (countryCode === '61') return national.length === 9;
  return national.length >= 6 && national.length <= 12;
}

export function normalizeToE164(input, defaultRegion = 'US') {
  if (input == null) return null;
  const raw = String(input).trim();
  const hadPlus = raw.startsWith('+');
  let digits = digitsOf(raw);
  if (!digits) return null;

  let countryCode;
  let national;
  if (hadPlus) {
    countryCode = COUNTRY_CODE_PREFIXES.find((prefix) => digits.startsWith(prefix)) || null;
    if (!countryCode) return null;
    national = digits.slice(countryCode.length);
  } else {
    countryCode = regionCountryCode(defaultRegion);
    if (!countryCode) return null;
    national = digits;
    if (countryCode === '91' && national.length === 11 && national.startsWith('0')) {
      national = national.slice(1);
    }
    if (countryCode === '91' && national.length === 12 && national.startsWith('91')) {
      national = national.slice(2);
    }
  }

  if (!validNationalLength(countryCode, national)) return null;
  return {
    e164: `+${countryCode}${national}`,
    countryCode,
    nationalNumber: national,
  };
}

export function carrierPrefix(input) {
  const normalized = normalizeToE164(input, 'US');
  if (!normalized) return null;
  const { countryCode, nationalNumber } = normalized;
  return {
    countryCode,
    nationalPrefix: nationalNumber.slice(0, 4),
    e164: normalized.e164,
    carrierHint: countryCode === '91' ? indianCircle(normalized.e164) : null,
  };
}

export function validateDialingPlan(input, defaultRegion = 'US') {
  const normalized = normalizeToE164(input, defaultRegion);
  if (!normalized) return { valid: false, reason: 'invalid-e164-or-national-number' };
  return { valid: true, ...normalized };
}

export function nanpParts(input) {
  const normalized = normalizeToE164(input, 'US');
  if (!normalized || normalized.countryCode !== '1') return null;
  const national = normalized.nationalNumber;
  return {
    npa: national.slice(0, 3),
    nxx: national.slice(3, 6),
    subscriber: national.slice(6, 10),
  };
}

export function indianCircle(input) {
  const normalized = normalizeToE164(input, 'IN');
  if (!normalized || normalized.countryCode !== '91') return null;
  const national = normalized.nationalNumber;
  for (const size of [4, 3, 2]) {
    const prefix = national.slice(0, size);
    if (INDIAN_CIRCLE_PREFIXES[prefix]) return INDIAN_CIRCLE_PREFIXES[prefix];
  }
  return 'Unknown circle';
}

export function lineTypeRisk(input) {
  const parts = nanpParts(input);
  if (parts) {
    if (NANP_TOLL_FREE.has(parts.npa)) {
      return { label: 'toll-free', risk: 'medium', ...parts };
    }
    if (NANP_PREMIUM.has(parts.npa)) {
      return { label: 'premium-rate', risk: 'high', ...parts };
    }
    return { label: 'mobile-or-landline', risk: 'low', ...parts };
  }
  const normalized = normalizeToE164(input, 'IN');
  if (normalized) {
    return {
      label: normalized.countryCode === '91' ? 'indian-mobile' : 'international',
      risk: 'low',
      ...normalized,
    };
  }
  return { label: 'unknown', risk: 'high' };
}

export function extractPhoneCandidates(text) {
  const value = String(text ?? '');
  const found = new Set();
  const add = (candidate, region) => {
    const normalized = normalizeToE164(candidate, region);
    if (normalized) found.add(normalized.e164);
  };

  for (const match of value.matchAll(/\+\d[\d\s().-]{6,}\d/g)) {
    add(match[0], 'US');
  }
  for (const match of value.matchAll(/\b\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}\b/g)) {
    add(match[0], 'US');
  }
  for (const match of value.matchAll(/\b[6-9]\d{9}\b/g)) {
    add(match[0], 'IN');
  }
  return [...found];
}

export function redactPhonePii(text) {
  return String(text ?? '')
    .replace(
      /(\+\d{1,3})[\s().-]*([6-9](?:[\s().-]*\d){9})\b/g,
      (_all, cc, formattedNational) => {
        const national = formattedNational.replace(/\D/g, '');
        const keepPrefix = national.slice(0, 1);
        const keepSuffix = national.slice(-4);
        return `${cc}${keepPrefix}${'*'.repeat(national.length - 5)}${keepSuffix}`;
      },
    )
    .replace(/\b([6-9]\d{9})\b/g, (_all, national) => {
      const keepPrefix = national.slice(0, 3);
      const keepSuffix = national.slice(-3);
      return `${keepPrefix}${'*'.repeat(national.length - 6)}${keepSuffix}`;
    });
}

export function normalizeHomoglyphs(text) {
  return [...String(text ?? '')]
    .map((char) => HOMOGLYPHS[char] ?? char)
    .join('');
}

export function extractSmishingIndicators(text) {
  const value = String(text ?? '');
  const normalized = normalizeHomoglyphs(value);
  const homoglyphCount = [...value].reduce(
    (count, char, index) => count + (normalized[index] !== char ? 1 : 0),
    0,
  );
  const urls = [...normalized.matchAll(/https?:\/\/[^\s]+/gi)]
    .map((match) => match[0].replace(/[.,;!?)]+$/, ''));
  const lower = normalized.toLowerCase();
  const keywords = SMISHING_KEYWORDS.filter((keyword) => lower.includes(keyword));
  return { urls, keywords, homoglyphCount };
}

export function checkLookupAuthorization(context = {}) {
  const reasons = [];
  const required = ['actor', 'ticket', 'legalBasis', 'consent', 'purpose'];
  for (const field of required) {
    if (!String(context[field] ?? '').trim()) reasons.push(`missing:${field}`);
  }
  return { allowed: reasons.length === 0, reasons };
}

export function appendAuditEvent(events, event = {}) {
  const next = Array.isArray(events) ? [...events] : [];
  next.push({
    timestamp: new Date().toISOString(),
    actor: event.analystId ?? event.actor ?? null,
    ticket: event.ticket ?? null,
    action: event.action ?? null,
    subject: event.subject == null ? null : redactPhonePii(String(event.subject)),
    metadata: event.metadata ?? null,
  });
  return next;
}

export function verifyHmacWebhook({ body = '', signature = '', secret = '' } = {}) {
  if (!secret || !signature) return { valid: false, reason: 'missing-signature-or-secret' };
  const supplied = String(signature).replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(supplied)) return { valid: false, reason: 'malformed-signature' };
  const expected = createHmac('sha256', String(secret)).update(String(body)).digest();
  const actual = Buffer.from(supplied, 'hex');
  const valid = actual.length === expected.length && timingSafeEqual(actual, expected);
  return { valid, reason: valid ? null : 'signature-mismatch' };
}

export function rejectReplay({ timestamp, nonce, now = Date.now(), seen } = {}) {
  const observed = seen instanceof Set ? seen : new Set(Array.isArray(seen) ? seen : []);
  const parsed = Number(timestamp);
  if (!Number.isFinite(parsed)) return { valid: false, reason: 'invalid-timestamp' };
  if (Math.abs(Number(now) - parsed) > 5 * 60_000) {
    return { valid: false, reason: 'stale-timestamp' };
  }
  const token = String(nonce ?? '');
  if (!token) return { valid: false, reason: 'missing-nonce' };
  if (observed.has(token)) return { valid: false, reason: 'replayed-nonce' };
  observed.add(token);
  return { valid: true, seen: observed };
}

const BOT_COMMAND_ROLES = Object.freeze({
  hlr: new Set(['analyst', 'admin', 'soc']),
  lookup: new Set(['analyst', 'admin', 'soc']),
  enrich: new Set(['analyst', 'admin', 'soc']),
  reputation: new Set(['analyst', 'admin', 'soc']),
  simswap: new Set(['analyst', 'admin']),
  status: new Set(['analyst', 'admin', 'soc', 'viewer']),
});

export function authorizeBotCommand({ userId, roles = [], command } = {}) {
  const allowedRoles = BOT_COMMAND_ROLES[String(command).toLowerCase()];
  if (!userId || !allowedRoles) return { allowed: false, reason: 'unknown-command-or-user' };
  const roleList = Array.isArray(roles) ? roles.map(String) : [];
  const allowed = roleList.some((role) => allowedRoles.has(role));
  return { allowed, reason: allowed ? null : 'insufficient-role' };
}

export function enforceRateLimit({ key, now = Date.now(), hits, limit = 10, windowMs = 60_000 } = {}) {
  const store = Array.isArray(hits) ? hits : [];
  const cutoff = Number(now) - Number(windowMs);
  for (let index = store.length - 1; index >= 0; index -= 1) {
    const hit = store[index];
    if (hit && hit.key === key && Number(hit.at) <= cutoff) store.splice(index, 1);
  }
  const current = store.filter((hit) => hit && hit.key === key);
  if (current.length >= Number(limit)) {
    return { allowed: false, remaining: 0, resetAt: Math.min(...current.map((hit) => Number(hit.at) + Number(windowMs))) };
  }
  store.push({ key, at: Number(now) });
  return {
    allowed: true,
    remaining: Math.max(0, Number(limit) - current.length - 1),
    resetAt: Number(now) + Number(windowMs),
  };
}

function stableUuid(value) {
  const hex = createHash('sha256').update(String(value)).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function toStixIndicators(numbers, { redact = false } = {}) {
  const values = Array.isArray(numbers) ? numbers : [numbers];
  return values.filter(Boolean).map((number) => {
    const value = redact ? redactPhonePii(String(number)) : String(number);
    return {
      type: 'indicator',
      spec_version: '2.1',
      id: `indicator--${stableUuid(value)}`,
      pattern: `[phone-number:value = '${value}']`,
      pattern_type: 'stix',
      confidence: redact ? 40 : 80,
    };
  });
}

export function createCarrierReputationClient({ carrier, reputation } = {}) {
  if (typeof carrier !== 'function' || typeof reputation !== 'function') {
    throw new TypeError('carrier and reputation lookup functions are required');
  }
  return {
    async enrich(input) {
      const normalized = normalizeToE164(input, 'US');
      if (!normalized) throw new Error('invalid phone number for enrichment');
      const [carrierResult, reputationResult] = await Promise.all([
        carrier(normalized.e164),
        reputation(normalized.e164),
      ]);
      return { e164: normalized.e164, carrier: carrierResult, reputation: reputationResult };
    },
  };
}
