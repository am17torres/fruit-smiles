// Reads the 8-bit RGB / RGBA PNGs that Chromium's screenshots are, into raw pixels, so two screenshots can be compared
// with a tolerance (the browser anti-aliases a few pixels of text a little differently now and then).
const zlib = require('zlib');

function decodePng(buf) {
  let p = 8, w = 0, h = 0, type = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9];
      if (data[8] !== 8 || data[12] !== 0 || (type !== 2 && type !== 6)) throw new Error('only 8-bit, non-interlaced RGB(A) PNGs');
    } else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), o = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[o + x - bpp] : 0, b = y ? out[o - stride + x] : 0, c = x >= bpp && y ? out[o - stride + x - bpp] : 0;
      let v = row[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + x] = v & 255;
    }
  }
  return { w, h, bpp, px: out };
}

// how many pixels differ by more than `level` in any channel (Infinity if the sizes differ)
function pixelsApart(pngA, pngB, level) {
  const a = decodePng(pngA), b = decodePng(pngB);
  if (a.w !== b.w || a.h !== b.h || a.bpp !== b.bpp) return Infinity;
  let n = 0;
  for (let i = 0; i < a.px.length; i += a.bpp) {
    for (let k = 0; k < 3; k++) if (Math.abs(a.px[i + k] - b.px[i + k]) > level) { n++; break; }
  }
  return n;
}

module.exports = { decodePng, pixelsApart };
