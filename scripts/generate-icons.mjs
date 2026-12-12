// Génère les icônes PNG de la PWA sans aucune dépendance externe (rasterisation + encodeur PNG maison).
// Usage : npm run icons
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const SLATE = [15, 23, 42];
const GREEN = [16, 185, 129];
const WHITE = [248, 250, 252];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Couleur d'un point (u, v) en coordonnées normalisées [0, 1].
 * @param {number} u
 * @param {number} v
 * @param {{ rounded: boolean, scale: number }} opts
 * @returns {number[] | null} RGB ou null (transparent)
 */
function sample(u, v, opts) {
  const x = (u - 0.5) / opts.scale;
  const y = (v - 0.5) / opts.scale;
  if (opts.rounded) {
    const r = 112 / 512;
    const half = 0.5;
    const dx = Math.max(Math.abs(u - 0.5) - (half - r), 0);
    const dy = Math.max(Math.abs(v - 0.5) - (half - r), 0);
    if (dx * dx + dy * dy > r * r) return null;
  }
  const d = Math.sqrt(x * x + y * y);
  const R = 184 / 512;
  if (d > R) return SLATE;
  if (d < 16 / 512) return WHITE;
  if (Math.abs(d - 64 / 512) < 9 / 512) return SLATE;
  if (Math.abs(x) < 9 / 512 && Math.abs(y) < R) return SLATE;
  return GREEN;
}

function render(size, opts) {
  const ss = 4;
  const buf = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const c = sample((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size, opts);
          if (c) {
            r += c[0];
            g += c[1];
            b += c[2];
            a += 1;
          }
        }
      }
      const i = (py * size + px) * 4;
      if (a > 0) {
        buf[i] = Math.round(r / a);
        buf[i + 1] = Math.round(g / a);
        buf[i + 2] = Math.round(b / a);
      }
      buf[i + 3] = Math.round((a / (ss * ss)) * 255);
    }
  }
  return encodePng(size, buf);
}

mkdirSync(OUT_DIR, { recursive: true });
const targets = [
  { file: 'icon-192.png', size: 192, opts: { rounded: true, scale: 1 } },
  { file: 'icon-512.png', size: 512, opts: { rounded: true, scale: 1 } },
  { file: 'icon-maskable-512.png', size: 512, opts: { rounded: false, scale: 0.82 } },
  { file: 'apple-touch-icon.png', size: 180, opts: { rounded: false, scale: 0.9 } },
];
for (const t of targets) {
  writeFileSync(join(OUT_DIR, t.file), render(t.size, t.opts));
  console.log(`✔ ${t.file} (${t.size}x${t.size})`);
}
