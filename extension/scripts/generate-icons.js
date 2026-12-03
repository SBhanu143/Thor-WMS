import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const ICONS_DIR = path.join(process.cwd(), 'public', 'icons');
if (!fs.existsSync(ICONS_DIR)) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
}

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderThorAriseIconPng(size) {
  // RGBA raw scanlines with filter byte 0 per row
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);

  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = y * stride + 1 + x * 4;
    raw[idx] = r;
    raw[idx + 1] = g;
    raw[idx + 2] = b;
    raw[idx + 3] = a;
  };

  const radius = size * 0.2;
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0; // filter type 0
    for (let x = 0; x < size; x++) {
      // Rounded square mask
      const nx = x + 0.5;
      const ny = y + 0.5;
      const dx = Math.max(radius - nx, nx - (size - radius), 0);
      const dy = Math.max(radius - ny, ny - (size - radius), 0);
      if (dx * dx + dy * dy > radius * radius) {
        setPx(x, y, 0, 0, 0, 0);
        continue;
      }

      // Normalize coords [-1, 1] and rotate -28 deg for heroic hammer angle
      const u0 = (nx / size) * 2 - 1;
      const v0 = (ny / size) * 2 - 1;
      const angle = 0.48; // ~28 deg
      const u = u0 * Math.cos(angle) - v0 * Math.sin(angle);
      const v = u0 * Math.sin(angle) + v0 * Math.cos(angle);

      // Base Obsidian Radial Glow
      const dist = Math.hypot(u0, v0);
      let r = Math.round(7 + Math.max(0, 1 - dist) * 14);
      let g = Math.round(8 + Math.max(0, 1 - dist) * 14);
      let b = Math.round(12 + Math.max(0, 1 - dist) * 24);

      // Outer Molten Gold border ring
      const edgeDist = Math.max(Math.abs(u0), Math.abs(v0));
      if (edgeDist > 0.91) {
        r = 212; g = 175; b = 55;
      }

      // Hammer Head
      const inHead = Math.abs(u) <= 0.62 && v >= -0.46 && v <= -0.02;
      const inHeadBevel = Math.abs(u) <= 0.56 && v >= -0.4 && v <= -0.08;
      // Glowing Molten Gold Runes
      const inRune = (Math.abs(u) <= 0.055 && v >= -0.35 && v <= -0.13) ||
        (Math.abs(u - 0.24) <= 0.045 && v >= -0.32 && v <= -0.16) ||
        (Math.abs(u + 0.24) <= 0.045 && v >= -0.32 && v <= -0.16);

      // Handle
      const inHandle = Math.abs(u) <= 0.11 && v > -0.02 && v <= 0.68;
      const inGripVein = inHandle && (Math.abs(v - 0.18) <= 0.035 || Math.abs(v - 0.4) <= 0.035 || Math.abs(v - 0.62) <= 0.04);

      if (inHead) {
        if (inRune) {
          r = 243; g = 229; b = 171;
        } else if (inHeadBevel) {
          r = 16; g = 18; b = 26;
        } else {
          r = 148; g = 163; b = 184;
        }
      } else if (inHandle) {
        if (inGripVein) {
          r = 212; g = 175; b = 55;
        } else {
          r = 45; g = 49; b = 66;
        }
      } else if (Math.abs(u) <= 0.72 && v >= -0.52 && v <= 0.04) {
        // Subtle Royal Violet + Gold aura around head
        r = Math.min(255, r + 95);
        g = Math.min(255, g + 55);
        b = Math.min(255, b + 135);
      }

      setPx(x, y, r, g, b, 255);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const sizes = [16, 32, 48, 128];
for (const size of sizes) {
  const png = renderThorAriseIconPng(size);
  fs.writeFileSync(path.join(ICONS_DIR, `icon${size}.png`), png);
  fs.writeFileSync(path.join(ICONS_DIR, `icon-${size}.png`), png);
}

console.log('✓ Generated crisp THOR ARISE Hammer PNG icons (16, 32, 48, 128).');
