const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const toRadians = (degrees) => (degrees * Math.PI) / 180;
const toDegrees = (radians) => (radians * 180) / Math.PI;

export function kelvinToRgb(kelvin) {
  const temp = clamp(Number(kelvin) || 1000, 1000, 40000) / 100;

  let red;
  if (temp <= 66) red = 255;
  else red = 329.698727446 * (temp - 60) ** -0.1332047592;

  let green;
  if (temp <= 66) green = 99.4708025861 * Math.log(temp) - 161.1195681661;
  else green = 288.1221695283 * (temp - 60) ** -0.0755148492;

  let blue;
  if (temp >= 66) blue = 255;
  else if (temp <= 20) blue = 0;
  else blue = 138.5177312231 * Math.log(temp - 10) - 305.0447927307;

  return [red, green, blue].map((channel) => Math.round(clamp(channel, 0, 255)));
}

export function buildGammaLut(bits = 8, gamma = 2.2) {
  if (!Number.isInteger(bits) || bits < 1 || bits > 16) throw new RangeError('Invalid LUT bit depth');
  if (!Number.isFinite(gamma) || gamma <= 0) throw new RangeError('Invalid gamma');
  const max = 2 ** bits - 1;
  return Array.from({ length: 256 }, (_, index) =>
    Math.round(max * (index / 255) ** gamma),
  );
}

export function applyGammaLut(lut, value) {
  if (!Array.isArray(lut) || lut.length === 0) throw new TypeError('Invalid gamma LUT');
  const index = Math.round(clamp(Number(value) || 0, 0, lut.length - 1));
  return lut[index];
}

export function circadianKelvin({ elevationDeg } = {}) {
  const elevation = clamp(Number(elevationDeg) || 0, -10, 10);
  return Math.round(2200 + ((elevation + 10) / 20) * (6500 - 2200));
}

function normalizeDegrees(degrees) {
  return ((degrees % 360) + 360) % 360;
}

export function sunElevation({ date = new Date(), latitude = 0, longitude = 0 } = {}) {
  const when = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(when.getTime())) throw new RangeError('Invalid date');
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) throw new RangeError('Invalid latitude');
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new RangeError('Invalid longitude');

  const jd = when.getTime() / 86_400_000 + 2_440_587.5;
  const n = jd - 2_451_545;
  const T = n / 36_525;
  const meanLongitude = normalizeDegrees(280.46 + 0.9856474 * n);
  const meanAnomaly = normalizeDegrees(357.528 + 0.9856003 * n);

  const l0Rad = toRadians(meanLongitude);
  const mRad = toRadians(meanAnomaly);
  const equationOfCenter =
    (1.914602 - 0.004817 * T - 0.000014 * T ** 2) * Math.sin(mRad) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * mRad) +
    0.000289 * Math.sin(3 * mRad);
  const trueLongitude = meanLongitude + equationOfCenter;
  const apparentLongitude = trueLongitude - 0.00569 - 0.00478 * Math.sin(toRadians(125.04 - 1934.136 * n));

  const meanObliquity =
    23 + (26 + ((21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60)) / 60;
  const obliquity = meanObliquity + 0.00256 * Math.cos(toRadians(125.04 - 1934.136 * n));
  const appRad = toRadians(apparentLongitude);
  const obRad = toRadians(obliquity);

  const declination = toDegrees(Math.asin(Math.sin(obRad) * Math.sin(appRad)));
  let rightAscension = toDegrees(
    Math.atan2(Math.cos(obRad) * Math.sin(appRad), Math.cos(appRad)),
  );
  rightAscension = normalizeDegrees(rightAscension);

  const gmst = normalizeDegrees(
    280.46061837 + 360.98564736629 * n + 0.000387933 * T ** 2 - T ** 3 / 38_710_000,
  );
  const hourAngle = normalizeDegrees(gmst + longitude - rightAscension + 180) - 180;
  const latRad = toRadians(latitude);
  const decRad = toRadians(declination);
  const hourRad = toRadians(hourAngle);
  const elevationDeg = toDegrees(
    Math.asin(
      Math.sin(latRad) * Math.sin(decRad) +
        Math.cos(latRad) * Math.cos(decRad) * Math.cos(hourRad),
    ),
  );

  return {
    elevationDeg,
    declinationDeg: declination,
    equationOfTimeMin: 4 * (meanLongitude - rightAscension),
    hourAngleDeg: hourAngle,
  };
}
