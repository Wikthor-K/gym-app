// Dev-only: writes icons/icon-180.png and icons/icon-512.png (a barbell on black) with no dependencies.
// Run once: node tools/make-icons.js
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function crcTable() {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
}
const CRC = crcTable();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixels) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; pixels.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Shapes in 512-space: [x0, y0, x1, y1, radius, color]
const BG = [11, 11, 12];
const BAR = [235, 235, 235];
const PLATE = [10, 132, 255];
const SHAPES = [
  [40, 238, 472, 274, 18, BAR],        // bar
  [118, 140, 178, 372, 14, PLATE],     // inner plates
  [334, 140, 394, 372, 14, PLATE],
  [70, 176, 108, 336, 12, PLATE],      // outer plates
  [404, 176, 442, 336, 12, PLATE],
  [188, 218, 206, 294, 6, BAR],        // collars
  [306, 218, 324, 294, 6, BAR],
];

function render(size) {
  const px = Buffer.alloc(size * size * 3);
  const s = size / 512;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let c = BG;
    const cx = (x + 0.5) / s, cy = (y + 0.5) / s;
    for (const [x0, y0, x1, y1, r, col] of SHAPES) {
      if (cx < x0 || cx > x1 || cy < y0 || cy > y1) continue;
      const dx = Math.max(x0 + r - cx, 0, cx - (x1 - r));
      const dy = Math.max(y0 + r - cy, 0, cy - (y1 - r));
      if (dx * dx + dy * dy <= r * r) c = col;
    }
    px[(y * size + x) * 3] = c[0]; px[(y * size + x) * 3 + 1] = c[1]; px[(y * size + x) * 3 + 2] = c[2];
  }
  return png(size, px);
}

mkdirSync(join(root, 'icons'), { recursive: true });
for (const size of [180, 512]) writeFileSync(join(root, 'icons', `icon-${size}.png`), render(size));
console.log('icons written');
