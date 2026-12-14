// make-icons.mjs: draws Daily Ticks' pictures for a release, as PNG files in assets/app/:
//
//   icon.png                 1024 by 1024, the app icon (no see-through parts)
//   adaptive-foreground.png  1024 by 1024, the tick for Android's adaptive icon, on a see-through background
//   adaptive-monochrome.png  1024 by 1024, the same tick in one colour, for Android's themed icons
//   splash.png               1024 by 1024, the tick shown on the splash screen
//   store-icon.png           512 by 512, the icon for a store listing
//
// Run it in the project folder:
//
//     node make-icons.mjs
//
// Change the two colours below and run it again, as often as you like. Or draw your own pictures in any
// drawing app and save them over these files, with the same names and sizes. It uses only Node.js itself.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const BACKGROUND = '#17634c';     // the icon's colour, and the splash screen's (Daily Ticks green)
const MARK = '#ffffff';           // the tick's colour

// The tick: three points on a square from 0 to 1, and how thick the line is.
const TICK = [[0.29, 0.53], [0.44, 0.68], [0.73, 0.37]];
const THICKNESS = 0.1;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'assets', 'app');

function colour(text) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text);
  if (!m) throw new Error(`${text} is not a colour like #1d7a46`);
  return m.slice(1).map((h) => parseInt(h, 16));
}

// How far the point (x, y) is from the line between a and b.
function distance(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

// draw(size, { background, mark, scale }): the tick, made smaller by scale and kept in the middle, on the
// background colour (or on nothing, when background is null). Gives back red, green, blue and alpha for
// every pixel. The edges are smooth: a pixel the line only partly covers gets part of its colour.
function draw(size, { background, mark, scale = 1 }) {
  const ink = colour(mark);
  const paper = background ? colour(background) : null;
  const points = TICK.map(([x, y]) => [(0.5 + (x - 0.5) * scale) * size, (0.5 + (y - 0.5) * scale) * size]);
  const half = (THICKNESS * scale * size) / 2;
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.min(distance(x + 0.5, y + 0.5, points[0], points[1]),
        distance(x + 0.5, y + 0.5, points[1], points[2]));
      const cover = Math.max(0, Math.min(1, half - d + 0.5));
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        pixels[i + c] = paper ? Math.round(paper[c] + (ink[c] - paper[c]) * cover) : ink[c];
      }
      pixels[i + 3] = paper ? 255 : Math.round(255 * cover);
    }
  }
  return pixels;
}

// ---------------------------------------------------------------- writing a PNG file
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const length = Buffer.alloc(4);
  const crc = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

// png(size, pixels, alpha): a PNG file. alpha false leaves out the see-through channel, as app icons need.
function png(size, pixels, alpha) {
  const channels = alpha ? 4 : 3;
  const row = size * channels + 1;
  const raw = Buffer.alloc(row * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      pixels.copy(raw, y * row + 1 + x * channels, (y * size + x) * 4, (y * size + x) * 4 + channels);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;                                  // 8 bits for each colour
  header[9] = alpha ? 6 : 2;                      // 6: colour and alpha; 2: colour only
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------- the five pictures
// Android treats an adaptive icon's layers as 108 by 108 units and shows only the middle 66 by 66, cut to a
// circle or another shape that depends on the phone. Its guide asks for a logo at least 48 units across,
// inside those 66. At 90%, the tick is about 52 units wide and stays inside the circle.
const PICTURES = [
  ['icon.png', 1024, { background: BACKGROUND, mark: MARK }, false],
  ['adaptive-foreground.png', 1024, { background: null, mark: MARK, scale: 0.9 }, true],
  ['adaptive-monochrome.png', 1024, { background: null, mark: '#ffffff', scale: 0.9 }, true],
  ['splash.png', 1024, { background: null, mark: MARK }, true],
  ['store-icon.png', 512, { background: BACKGROUND, mark: MARK }, true],
];

mkdirSync(OUT, { recursive: true });
for (const [name, size, how, alpha] of PICTURES) {
  writeFileSync(path.join(OUT, name), png(size, draw(size, how), alpha));
  console.log(`wrote assets/app/${name} (${size} by ${size})`);
}
console.log(`\nIn app.json, use ${BACKGROUND} as the adaptive icon's backgroundColor and the splash backgroundColor.`);
