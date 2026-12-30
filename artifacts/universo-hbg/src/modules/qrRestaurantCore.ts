/* Small self-contained QR encoder: Model 2, version 5-L, byte mode, one RS block. */
function gfMultiply(x: number, y: number): number {
  let result = 0;
  for (let bit = 7; bit >= 0; bit--) {
    result = (result << 1) ^ ((result >>> 7) * 0x11d);
    if ((y >>> bit) & 1) result ^= x;
  }
  return result;
}
function reedSolomon(data: number[], degree: number): number[] {
  let generator = [1];
  let alpha = 1;
  for (let i = 0; i < degree; i++) {
    const next = Array(generator.length + 1).fill(0) as number[];
    for (let j = 0; j < generator.length; j++) {
      next[j] ^= generator[j];
      next[j + 1] ^= gfMultiply(generator[j], alpha);
    }
    generator = next;
    alpha = gfMultiply(alpha, 2);
  }
  const remainder = [...data, ...Array(degree).fill(0)] as number[];
  for (let i = 0; i < data.length; i++) {
    const factor = remainder[i];
    if (!factor) continue;
    for (let j = 0; j < generator.length; j++) remainder[i + j] ^= gfMultiply(generator[j], factor);
  }
  return remainder.slice(data.length);
}
export function qrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  if (bytes.length > 106) throw new Error("El enlace es demasiado largo para el QR local (máximo 106 bytes).");
  const bits: number[] = [];
  const append = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  append(0b0100, 4);
  append(bytes.length, 8);
  bytes.forEach((byte) => append(byte, 8));
  for (let i = 0; i < Math.min(4, 108 * 8 - bits.length); i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
  for (let pad = 0; data.length < 108; pad++) data.push(pad % 2 === 0 ? 0xec : 0x11);
  const codewords = [...data, ...reedSolomon(data, 26)];
  const size = 37;
  const matrix = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const reserved = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const set = (row: number, col: number, dark: boolean) => {
    if (row < 0 || col < 0 || row >= size || col >= size) return;
    matrix[row][col] = dark; reserved[row][col] = true;
  };
  const finder = (top: number, left: number) => {
    for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) {
      const distance = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      set(top + dy, left + dx, distance <= 1 || distance === 3);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const distance = Math.max(Math.abs(dx), Math.abs(dy));
    set(30 + dy, 30 + dx, distance === 2 || distance === 0);
  }
  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) set(6, i, i % 2 === 0);
    if (!reserved[i][6]) set(i, 6, i % 2 === 0);
  }
  // Reserve both format-information copies and the fixed dark module.
  for (let i = 0; i <= 5; i++) set(i, 8, false);
  set(7, 8, false); set(8, 8, false); set(8, 7, false);
  for (let i = 9; i < 15; i++) set(8, 14 - i, false);
  for (let i = 0; i < 8; i++) set(8, size - 1 - i, false);
  for (let i = 8; i < 15; i++) set(size - 15 + i, 8, false);
  set(size - 8, 8, true);
  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let vertical = 0; vertical < size; vertical++) {
      const row = upward ? size - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset++) {
        const col = right - offset;
        if (reserved[row][col]) continue;
        const value = bitIndex < codewords.length * 8
          ? ((codewords[Math.floor(bitIndex / 8)] >>> (7 - (bitIndex % 8))) & 1) === 1
          : false;
        matrix[row][col] = value !== ((row + col) % 2 === 0);
        bitIndex++;
      }
    }
    upward = !upward;
  }
  const formatData = (1 << 3) | 0; // Error correction L, mask pattern 0.
  let remainder = formatData << 10;
  for (let bit = 14; bit >= 10; bit--) if ((remainder >>> bit) & 1) remainder ^= 0x537 << (bit - 10);
  const format = ((formatData << 10) | remainder) ^ 0x5412;
  const formatBit = (i: number) => ((format >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) matrix[i][8] = formatBit(i);
  matrix[7][8] = formatBit(6); matrix[8][8] = formatBit(7); matrix[8][7] = formatBit(8);
  for (let i = 9; i < 15; i++) matrix[8][14 - i] = formatBit(i);
  for (let i = 0; i < 8; i++) matrix[8][size - 1 - i] = formatBit(i);
  for (let i = 8; i < 15; i++) matrix[size - 15 + i][8] = formatBit(i);
  matrix[size - 8][8] = true;
  return matrix;
}
