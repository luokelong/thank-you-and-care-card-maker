/**
 * Pure TypeScript ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M, Versions 1–10).
 * Zero dependencies, 100% offline, outputs a boolean module matrix for crisp SVG <rect> rendering.
 */

export interface QrMatrixResult {
  size: number;
  modules: boolean[][];
  truncated: boolean;
}

interface VersionSpec {
  version: number;
  ecPerBlock: number;
  blocks: Array<{ count: number; dataCodewords: number }>;
  alignmentCenters: number[];
  maxBytes: number;
}

// ISO/IEC 18004 Table 9 (Error Correction Level M) + Annex E Alignment Patterns
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, ecPerBlock: 10, blocks: [{ count: 1, dataCodewords: 16 }], alignmentCenters: [], maxBytes: 14 },
  { version: 2, ecPerBlock: 16, blocks: [{ count: 1, dataCodewords: 28 }], alignmentCenters: [6, 18], maxBytes: 26 },
  { version: 3, ecPerBlock: 26, blocks: [{ count: 1, dataCodewords: 44 }], alignmentCenters: [6, 22], maxBytes: 42 },
  { version: 4, ecPerBlock: 18, blocks: [{ count: 2, dataCodewords: 32 }], alignmentCenters: [6, 26], maxBytes: 62 },
  { version: 5, ecPerBlock: 24, blocks: [{ count: 2, dataCodewords: 43 }], alignmentCenters: [6, 30], maxBytes: 84 },
  { version: 6, ecPerBlock: 16, blocks: [{ count: 4, dataCodewords: 27 }], alignmentCenters: [6, 34], maxBytes: 106 },
  { version: 7, ecPerBlock: 18, blocks: [{ count: 4, dataCodewords: 31 }], alignmentCenters: [6, 22, 38], maxBytes: 122 },
  { version: 8, ecPerBlock: 22, blocks: [{ count: 2, dataCodewords: 38 }, { count: 2, dataCodewords: 39 }], alignmentCenters: [6, 24, 42], maxBytes: 152 },
  { version: 9, ecPerBlock: 22, blocks: [{ count: 3, dataCodewords: 36 }, { count: 2, dataCodewords: 37 }], alignmentCenters: [6, 26, 46], maxBytes: 180 },
  { version: 10, ecPerBlock: 26, blocks: [{ count: 4, dataCodewords: 43 }, { count: 1, dataCodewords: 44 }], alignmentCenters: [6, 28, 50], maxBytes: 213 },
];

export const MAX_QR_BYTES = VERSION_SPECS[VERSION_SPECS.length - 1].maxBytes;

// GF(256) lookup tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let val = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = val;
    GF_LOG[val] = i;
    val <<= 1;
    if (val & 0x100) {
      val ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: number[] = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return Uint8Array.from(poly);
}

function rsComputeRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const result = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ result[0];
    result.copyWithin(0, 1);
    result[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        result[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return result;
}

class BitBuffer {
  private readonly bytes: number[] = [];
  private bitLength = 0;

  appendBits(value: number, length: number): void {
    for (let i = length - 1; i >= 0; i--) {
      const bit = (value >>> i) & 1;
      if ((this.bitLength & 7) === 0) {
        this.bytes.push(0);
      }
      if (bit) {
        this.bytes[this.bytes.length - 1] |= 0x80 >>> (this.bitLength & 7);
      }
      this.bitLength++;
    }
  }

  get lengthInBits(): number {
    return this.bitLength;
  }

  toUint8Array(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

function encodeDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const totalDataCodewords = spec.blocks.reduce(
    (sum, group) => sum + group.count * group.dataCodewords,
    0
  );
  const totalDataBits = totalDataCodewords * 8;
  const buf = new BitBuffer();

  // Mode indicator: Byte mode = 0100
  buf.appendBits(0b0100, 4);
  // Character count indicator: 8 bits for versions 1–9, 16 bits for version 10+
  const countBits = spec.version >= 10 ? 16 : 8;
  buf.appendBits(bytes.length, countBits);

  for (let i = 0; i < bytes.length; i++) {
    buf.appendBits(bytes[i], 8);
  }

  // Terminator (up to 4 zero bits)
  const terminatorLen = Math.min(4, totalDataBits - buf.lengthInBits);
  if (terminatorLen > 0) {
    buf.appendBits(0, terminatorLen);
  }

  // Pad to byte boundary
  const rem = buf.lengthInBits & 7;
  if (rem !== 0) {
    buf.appendBits(0, 8 - rem);
  }

  // Pad alternating 0xEC, 0x11 codewords
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (buf.lengthInBits < totalDataBits) {
    buf.appendBits(padBytes[padIdx & 1], 8);
    padIdx++;
  }

  return buf.toUint8Array();
}

function interleaveBlocks(dataCodewords: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (const group of spec.blocks) {
    for (let i = 0; i < group.count; i++) {
      const slice = dataCodewords.slice(offset, offset + group.dataCodewords);
      offset += group.dataCodewords;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeRemainder(slice, spec.ecPerBlock));
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  const totalLen =
    dataBlocks.reduce((sum, b) => sum + b.length, 0) +
    ecBlocks.reduce((sum, b) => sum + b.length, 0);
  const output = new Uint8Array(totalLen);
  let outIdx = 0;

  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) {
        output[outIdx++] = block[i];
      }
    }
  }

  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const block of ecBlocks) {
      output[outIdx++] = block[i];
    }
  }

  return output;
}

function computeFormatBits(maskPattern: number): number {
  // ECC Level M = 00
  const data = (0b00 << 3) | (maskPattern & 7);
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 4; i >= 0; i--) {
    if ((rem >>> (i + 10)) & 1) {
      rem ^= poly << i;
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  const poly = 0x1f25;
  for (let i = 5; i >= 0; i--) {
    if ((rem >>> (i + 12)) & 1) {
      rem ^= poly << i;
    }
  }
  return (version << 12) | rem;
}

function applyMaskBit(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function evaluatePenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  // Rule 1: Adjacent modules in row/column of same color
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const color = modules[r][c];
      if (
        color === modules[r][c + 1] &&
        color === modules[r + 1][c] &&
        color === modules[r + 1][c + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 3: Finder-like 1:1:3:1:1 patterns preceded or followed by 4 light modules
  const matchesPattern = (arr: boolean[], start: number): boolean => {
    // 10111010000 or 00001011101
    const p1 =
      arr[start] &&
      !arr[start + 1] &&
      arr[start + 2] &&
      arr[start + 3] &&
      arr[start + 4] &&
      !arr[start + 5] &&
      arr[start + 6] &&
      !arr[start + 7] &&
      !arr[start + 8] &&
      !arr[start + 9] &&
      !arr[start + 10];
    const p2 =
      !arr[start] &&
      !arr[start + 1] &&
      !arr[start + 2] &&
      !arr[start + 3] &&
      arr[start + 4] &&
      !arr[start + 5] &&
      arr[start + 6] &&
      arr[start + 7] &&
      arr[start + 8] &&
      !arr[start + 9] &&
      arr[start + 10];
    return p1 || p2;
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      if (matchesPattern(modules[r], c)) penalty += 40;
    }
  }

  const colBuf = new Array<boolean>(size);
  for (let c = 0; c < size; c++) {
    for (let r = 0; r < size; r++) {
      colBuf[r] = modules[r][c];
    }
    for (let r = 0; r <= size - 11; r++) {
      if (matchesPattern(colBuf, r)) penalty += 40;
    }
  }

  // Rule 4: Dark/light balance
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const total = size * size;
  const deviation = Math.floor(Math.abs(darkCount * 20 - total * 10) / total);
  penalty += deviation * 10;

  return penalty;
}

function writeFormatInfo(modules: boolean[][], maskPattern: number): void {
  const size = modules.length;
  const bits = computeFormatBits(maskPattern);
  const bitAt = (idx: number) => ((bits >>> idx) & 1) === 1;

  // Top-left copy (MSB = bit 14 -> LSB = bit 0)
  const row8Cols = [0, 1, 2, 3, 4, 5, 7, 8];
  for (let i = 0; i < row8Cols.length; i++) {
    modules[8][row8Cols[i]] = bitAt(14 - i);
  }
  const col8Rows = [7, 5, 4, 3, 2, 1, 0];
  for (let i = 0; i < col8Rows.length; i++) {
    modules[col8Rows[i]][8] = bitAt(6 - i);
  }

  // Bottom-left & top-right copy
  for (let i = 0; i < 7; i++) {
    modules[size - 1 - i][8] = bitAt(14 - i);
  }
  for (let i = 0; i < 8; i++) {
    modules[8][size - 8 + i] = bitAt(7 - i);
  }
}

export function generateQrMatrix(rawText: string): QrMatrixResult | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  let bytes = new TextEncoder().encode(trimmed);
  let truncated = false;
  if (bytes.length > MAX_QR_BYTES) {
    bytes = bytes.slice(0, MAX_QR_BYTES);
    truncated = true;
  }

  const spec =
    VERSION_SPECS.find((entry) => bytes.length <= entry.maxBytes) ??
    VERSION_SPECS[VERSION_SPECS.length - 1];

  const size = spec.version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  );

  const setFunction = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = dark;
      isFunction[r][c] = true;
    }
  };

  // Finder patterns + 1-module white separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunction(r, c, inOuter && (isBorder || isCenter));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunction(6, i, i % 2 === 0);
    setFunction(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const cr = centers[i];
      const cc = centers[j];
      const isTopLeft = i === 0 && j === 0;
      const isTopRight = i === 0 && j === centers.length - 1;
      const isBottomLeft = i === centers.length - 1 && j === 0;
      if (isTopLeft || isTopRight || isBottomLeft) continue;

      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunction(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info zones + dark module
  for (let i = 0; i <= 8; i++) {
    if (!isFunction[8][i]) setFunction(8, i, false);
    if (!isFunction[i][8]) setFunction(i, 8, false);
  }
  for (let i = size - 8; i < size; i++) {
    if (!isFunction[8][i]) setFunction(8, i, false);
    if (!isFunction[i][8]) setFunction(i, 8, false);
  }
  setFunction(4 * spec.version + 9, 8, true);

  // Version info for versions 7–10
  if (spec.version >= 7) {
    const vBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const dark = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunction(b, a, dark);
      setFunction(a, b, dark);
    }
  }

  // Encode & interleave data + Reed-Solomon codewords
  const dataCodewords = encodeDataCodewords(bytes, spec);
  const finalCodewords = interleaveBlocks(dataCodewords, spec);

  // Place data bits in standard right-to-left 2-column zigzag
  let bitIndex = 0;
  const totalBits = finalCodewords.length * 8;
  let upward = true;

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = rightCol - offset;
        if (!isFunction[r][c]) {
          let dark = false;
          if (bitIndex < totalBits) {
            dark = ((finalCodewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) === 1;
          }
          modules[r][c] = dark;
          bitIndex++;
        }
      }
    }
    upward = !upward;
  }

  // Choose optimal mask pattern (0–7) via ISO penalty scoring
  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = modules;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = modules.map((row, r) =>
      row.map((val, c) => (isFunction[r][c] ? val : applyMaskBit(mask, r, c) ? !val : val))
    );
    writeFormatInfo(candidate, mask);
    const penalty = evaluatePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  writeFormatInfo(bestModules, bestMask);

  return {
    size,
    modules: bestModules,
    truncated,
  };
}

export interface QrRectRun {
  row: number;
  col: number;
  width: number;
}

/**
 * Compress consecutive dark modules per row into horizontal <rect> runs.
 * Keeps output 100% pure SVG <rect> primitives with zero anti-aliasing seam gaps.
 */
export function extractQrRectRuns(modules: boolean[][]): QrRectRun[] {
  const runs: QrRectRun[] = [];
  for (let r = 0; r < modules.length; r++) {
    const row = modules[r];
    let c = 0;
    while (c < row.length) {
      if (!row[c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < row.length && row[c]) {
        c++;
      }
      runs.push({ row: r, col: start, width: c - start });
    }
  }
  return runs;
}
