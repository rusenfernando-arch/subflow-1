// Generates valid RGBA PNG binaries in pure TypeScript (no DOM canvas needed)
// so packaged Chrome extensions always ship crisp icons in both Node and browser.

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function writeU32BE(target: Uint8Array, offset: number, value: number) {
  target[offset] = (value >>> 24) & 0xff;
  target[offset + 1] = (value >>> 16) & 0xff;
  target[offset + 2] = (value >>> 8) & 0xff;
  target[offset + 3] = value & 0xff;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeU32BE(chunk, 8 + data.length, crc);
  return chunk;
}

function zlibStore(raw: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const numBlocks = Math.max(1, Math.ceil(raw.length / maxBlock));
  const out = new Uint8Array(2 + raw.length + numBlocks * 5 + 4);
  out[0] = 0x78;
  out[1] = 0x01;
  let pos = 2;
  let offset = 0;
  while (offset < raw.length || offset === 0) {
    const len = Math.min(maxBlock, raw.length - offset);
    const isFinal = offset + len >= raw.length ? 1 : 0;
    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    out.set(raw.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
    if (raw.length === 0) break;
  }
  writeU32BE(out, pos, adler32(raw));
  return out;
}

function inRoundedRect(x: number, y: number, w: number, h: number, r: number): boolean {
  const cx = Math.max(r, Math.min(w - r - 1, x));
  const cy = Math.max(r, Math.min(h - r - 1, y));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

export function generateBrandIconPng(size: number): Uint8Array {
  const stride = 1 + size * 4;
  const raw = new Uint8Array(stride * size);
  const radius = Math.max(2, Math.round(size * 0.22));

  for (let y = 0; y < size; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      if (!inRoundedRect(x, y, size, size, radius)) {
        raw[px + 3] = 0;
        continue;
      }

      // Dark cinema slate base (#15181E) with crisp subtle border (#2A303C)
      const isBorder =
        x < Math.max(1, Math.round(size * 0.04)) ||
        y < Math.max(1, Math.round(size * 0.04)) ||
        x >= size - Math.max(1, Math.round(size * 0.04)) ||
        y >= size - Math.max(1, Math.round(size * 0.04));

      let r = isBorder ? 0x2c : 0x15;
      let g = isBorder ? 0x31 : 0x18;
      let b = isBorder ? 0x3c : 0x1e;

      // Upper screen line (muted silver)
      const uTop = Math.round(size * 0.34);
      const uBot = Math.round(size * 0.44);
      const uLeft = Math.round(size * 0.22);
      const uRight = Math.round(size * 0.78);
      if (y >= uTop && y < uBot && x >= uLeft && x < uRight) {
        r = 0xe8;
        g = 0xeb;
        b = 0xf0;
      }

      // Lower translated subtitle bar (warm cinema amber #E5A93C)
      const lTop = Math.round(size * 0.56);
      const lBot = Math.round(size * 0.68);
      const lLeft = Math.round(size * 0.18);
      const lRight = Math.round(size * 0.68);
      if (y >= lTop && y < lBot && x >= lLeft && x < lRight) {
        r = 0xe5;
        g = 0xa9;
        b = 0x3c;
      }

      // Short trailing cue accent block
      const dLeft = Math.round(size * 0.73);
      const dRight = Math.round(size * 0.82);
      if (y >= lTop && y < lBot && x >= dLeft && x < dRight) {
        r = 0xe5;
        g = 0xa9;
        b = 0x3c;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, size);
  writeU32BE(ihdr, 4, size);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const chunks = [
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlibStore(raw)),
    makeChunk('IEND', new Uint8Array(0)),
  ];

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const png = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    png.set(c, offset);
    offset += c.length;
  }
  return png;
}
