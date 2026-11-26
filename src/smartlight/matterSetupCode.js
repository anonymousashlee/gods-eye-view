// Matter manual setup-code helpers for user-owned devices.
// Pure/offline: decodes 11-digit codes using the Matter spec bit layout.

function digitsOnly(input) {
  if (typeof input !== 'string') {
    throw new TypeError('Matter manual code must be a string');
  }
  const compact = input.replace(/[-\s]/g, '');
  if (!/^\d{11}$/.test(compact)) {
    throw new RangeError('Matter manual code must contain 11 digits');
  }
  return compact;
}

export function verhoeffCheckDigit(input) {
  const value = String(input ?? '');
  if (!/^\d+$/.test(value)) {
    throw new RangeError('Verhoeff input must contain digits only');
  }

  const multiplication = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
    [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
  ];
  const permutation = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
    [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
    [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
  ];
  const inverse = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

  let c = 0;
  const reversed = value.split('').reverse();
  for (let i = 0; i < reversed.length; i += 1) {
    const digit = Number(reversed[i]);
    c = multiplication[c][permutation[(i + 1) % 8][digit]];
  }
  return inverse[c];
}

export function decodeMatterManualCode(input) {
  const code = digitsOnly(input);
  const check = verhoeffCheckDigit(code.slice(0, 10));
  if (check !== Number(code[10])) {
    throw new RangeError('Invalid Matter manual setup-code checksum');
  }

  const byte1 = Number(code[0]);
  const byte2to6 = Number(code.slice(1, 6));
  const byte7to10 = Number(code.slice(6, 10));
  const discriminator = ((byte1 & 0x0f) << 10) | ((byte2to6 & 0xc000) >> 6);
  const passcode = (byte2to6 & 0x3fff) | (byte7to10 << 14);

  return {
    code,
    discriminator,
    passcode,
    checksum: check,
  };
}
