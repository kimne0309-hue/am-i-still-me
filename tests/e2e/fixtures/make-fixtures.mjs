// Generates the small E3 fixtures without any dependency.
// Run: node tests/e2e/fixtures/make-fixtures.mjs
// JPEGs are grayscale baseline files made of DC-only 8x8 blocks (one gray level per block).
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));

/** Gray level (0-255) of block (bx, by) for a w x h grid of blocks. */
function portraitLevel(bx, by, bw, bh) {
  const dx = (bx + 0.5) / bw - 0.5;
  const dy = (by + 0.5) / bh - 0.45;
  const r = Math.hypot(dx * 1.1, dy);
  return r < 0.3 ? 200 : 40 + Math.round(60 * (by / bh));
}

class BitWriter {
  constructor() {
    this.bytes = [];
    this.acc = 0;
    this.n = 0;
  }
  put(value, bits) {
    for (let i = bits - 1; i >= 0; i--) {
      this.acc = (this.acc << 1) | ((value >> i) & 1);
      if (++this.n === 8) this.flushByte();
    }
  }
  flushByte() {
    this.bytes.push(this.acc);
    if (this.acc === 0xff) this.bytes.push(0);
    this.acc = 0;
    this.n = 0;
  }
  finish() {
    while (this.n !== 0) this.put(1, 1);
    return this.bytes;
  }
}

function segment(marker, payload) {
  const len = payload.length + 2;
  return [0xff, marker, len >> 8, len & 255, ...payload];
}

function exifOrientation(value) {
  const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0];
  return segment(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
}

/** Build a grayscale baseline JPEG, 8x8 blocks, optional EXIF orientation. */
function makeJpeg(bw, bh, level, orientation) {
  const out = [0xff, 0xd8];
  if (orientation) out.push(...exifOrientation(orientation));
  out.push(...segment(0xdb, [0, ...new Array(64).fill(8)]));
  out.push(...segment(0xc0, [8, (bh * 8) >> 8, (bh * 8) & 255, (bw * 8) >> 8, (bw * 8) & 255, 1, 1, 0x11, 0]));
  // DC table: twelve 4-bit codes (category = code). AC table: only EOB, code "0".
  out.push(...segment(0xc4, [0x00, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...Array.from({ length: 12 }, (_, i) => i)]));
  out.push(...segment(0xc4, [0x10, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  out.push(...segment(0xda, [1, 1, 0x00, 0, 63, 0]));
  const w = new BitWriter();
  let prev = 0;
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const dc = level(bx, by, bw, bh) - 128; // quant 8 => DC coefficient equals mean - 128
      const diff = dc - prev;
      prev = dc;
      const mag = Math.abs(diff);
      const cat = mag === 0 ? 0 : 32 - Math.clz32(mag);
      w.put(cat, 4);
      if (cat > 0) w.put(diff >= 0 ? diff : diff + (1 << cat) - 1, cat);
      w.put(0, 1); // AC end-of-block
    }
  }
  out.push(...w.finish(), 0xff, 0xd9);
  return Buffer.from(out);
}

function crc32(buf) {
  let c;
  let crc = 0xffffffff;
  for (const b of buf) {
    c = (crc ^ b) & 255;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
}

/** RGBA PNG: transparent left half, opaque red-ish right half. */
function makePng(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 4);
    for (let x = 0; x < w; x++) {
      const o = 1 + x * 4;
      const opaque = x >= w / 2;
      row[o] = 200;
      row[o + 1] = 60;
      row[o + 2] = 70;
      row[o + 3] = opaque ? 255 : 0;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Opaque RGB-gradient PNG with a bright red channel everywhere (never close to the dark background). */
function makeGradientPng(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 4);
    for (let x = 0; x < w; x++) {
      const o = 1 + x * 4;
      row[o] = 255;
      row[o + 1] = Math.round((x / (w - 1)) * 255);
      row[o + 2] = Math.round((y / (h - 1)) * 255);
      row[o + 3] = 255;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync(join(dir, 'portrait.jpg'), makeJpeg(8, 8, portraitLevel));
// 120x200: a phone-style tall photo whose pixels are bright to the very edges.
writeFileSync(join(dir, 'portrait-tall.png'), makeGradientPng(120, 200));
// Stored 96x48 (wide, bright left half); EXIF orientation 6 displays it as 48x96 (tall).
writeFileSync(
  join(dir, 'rotated-exif.jpg'),
  makeJpeg(12, 6, (bx, _by, bw) => (bx < bw / 2 ? 220 : 50), 6),
);
writeFileSync(join(dir, 'transparent.png'), makePng(64, 64));
writeFileSync(join(dir, 'not-an-image.txt'), 'This is not an image.\n');
console.log('fixtures written to', dir);
