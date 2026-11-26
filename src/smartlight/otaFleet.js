export function planOtaBatches({ devices = [], targetVersion, batchSize } = {}) {
  if (!Number.isInteger(batchSize) || batchSize < 1) throw new RangeError('Invalid OTA batch size');
  if (typeof targetVersion !== 'string' || !targetVersion) throw new TypeError('Invalid target version');
  if (!Array.isArray(devices)) throw new TypeError('Devices must be an array');

  const pending = [];
  const skipped = [];
  for (const device of devices) {
    if (!device || typeof device.id !== 'string') continue;
    if (device.version === targetVersion) skipped.push(device);
    else pending.push(device);
  }

  pending.sort((a, b) => a.id.localeCompare(b.id));
  const batches = [];
  for (let index = 0; index < pending.length; index += batchSize) {
    batches.push(pending.slice(index, index + batchSize));
  }

  return { batches, skipped };
}

export function scheduleOtaBatches(batches = [], { startAt = Date.now(), staggerMs = 0 } = {}) {
  if (!Array.isArray(batches)) throw new TypeError('Batches must be an array');
  if (!Number.isFinite(startAt)) throw new RangeError('Invalid schedule start time');
  if (!Number.isFinite(staggerMs) || staggerMs < 0) throw new RangeError('Invalid OTA stagger');

  return batches.map((batch, index) => ({
    batch: index,
    startAt: startAt + index * staggerMs,
    deviceIds: batch.map((device) => device.id),
  }));
}
