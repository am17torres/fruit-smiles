// The replay as an animated GIF, encoded here: one 255-colour palette for the whole clip, and each frame after the
// first holding only what changed. The work is done in slices with a pause between them, so the page stays responsive
// and a progress bar can move.

import { ByteWriter } from './bytes.js';

// lets the browser draw and handle input before the next slice of work
const idle = () => new Promise(r => setTimeout(r, 0));

// GIF: one palette for the whole clip, from a median cut over every frame's colours
function medianCut(cnt, sr, sg, sb, n) {
  const mk = bins => {
    const lo = [31, 31, 31],
      hi = [0, 0, 0];
    let c = 0;
    for (const b of bins) {
      const v = [b >> 10, (b >> 5) & 31, b & 31];
      for (let j = 0; j < 3; j++) {
        if (v[j] < lo[j]) lo[j] = v[j];
        if (v[j] > hi[j]) hi[j] = v[j];
      }
      c += cnt[b];
    }
    const rg = [hi[0] - lo[0], (hi[1] - lo[1]) * 1.2, (hi[2] - lo[2]) * 0.8],
      ax = rg.indexOf(Math.max(...rg));
    return { bins, c, ax, score: c * rg[ax] };
  };
  const all = [];
  for (let b = 0; b < 32768; b++) if (cnt[b]) all.push(b);
  const boxes = [mk(all)];
  while (boxes.length < n) {
    let bi = -1,
      best = 0;
    for (let i = 0; i < boxes.length; i++)
      if (boxes[i].bins.length > 1 && boxes[i].score > best) {
        best = boxes[i].score;
        bi = i;
      }
    if (bi < 0) break;
    const B = boxes[bi],
      sh = [10, 5, 0][B.ax],
      s = B.bins.slice().sort((a, b) => ((a >> sh) & 31) - ((b >> sh) & 31));
    let acc = 0,
      cut = s.length - 1;
    for (let i = 0; i < s.length - 1; i++) {
      acc += cnt[s[i]];
      if (acc >= B.c / 2) {
        cut = i + 1;
        break;
      }
    }
    boxes.splice(bi, 1, mk(s.slice(0, cut)), mk(s.slice(cut)));
  }
  return boxes.map(B => {
    let c = 0,
      r = 0,
      g = 0,
      b = 0;
    for (const x of B.bins) {
      c += cnt[x];
      r += sr[x];
      g += sg[x];
      b += sb[x];
    }
    return [Math.round(r / c), Math.round(g / c), Math.round(b / c)];
  });
}

// GIF's LZW for 8-bit pixels: codes go out low bit first, in blocks of up to 255 bytes.
// Its dictionary is two tables of 2^20 entries, keyed by (prefix code << 8 | next pixel): made once and kept, as making
// them for every frame would be slow. A generation number marks which entries are current, so starting the dictionary
// afresh (each frame, and whenever its 4096 codes fill) costs nothing.
class Lzw {
  #code = new Int16Array(1 << 20);
  #seen = new Int32Array(1 << 20);
  #gen = 0;

  // writes 8-bit pixels px to o as one LZW-compressed image data block
  encode(px, o) {
    const code = this.#code,
      seen = this.#seen;
    let gen = ++this.#gen,
      size = 9,
      next = 258,
      acc = 0,
      nb = 0,
      bl = 0;
    o.byte(8);
    const blk = new Uint8Array(255);
    const out = v => {
      blk[bl++] = v;
      if (bl === 255) {
        o.byte(255);
        o.bytes(blk);
        bl = 0;
      }
    };
    const put = c => {
      acc |= c << nb;
      nb += size;
      while (nb >= 8) {
        out(acc & 255);
        acc >>>= 8;
        nb -= 8;
      }
    };
    put(256);
    let w = px[0];
    for (let i = 1; i < px.length; i++) {
      const k = px[i],
        key = (w << 8) | k;
      if (seen[key] === gen) {
        w = code[key];
        continue;
      }
      put(w);
      if (next === 4096) {
        put(256);
        size = 9;
        next = 258;
        gen = ++this.#gen;
      } else {
        if (next >= 1 << size) size++;
        code[key] = next++;
        seen[key] = gen;
      }
      w = k;
    }
    put(w);
    put(257);
    if (nb > 0) out(acc & 255);
    if (bl) {
      o.byte(bl);
      o.bytes(blk.subarray(0, bl));
    }
    o.byte(0);
  }
}
let lzw = null; // made on first use

// each frame after the first keeps only the pixels that changed (the rest are see-through), and a frame with no
// change adds its time to the one before, so a 5-second clip stays small
// fr: the frames, each with its canvas's 2d context (g); durations: how long each shows, in seconds
export async function encodeGif(fr, { width, height, durations, onProgress: tick }) {
  const n = fr.length,
    px = width * height,
    cnt = new Uint32Array(32768),
    sr = new Float64Array(32768),
    sg = new Float64Array(32768),
    sb = new Float64Array(32768),
    data = [];
  for (let k = 0; k < n; k++) {
    const d = fr[k].g.getImageData(0, 0, width, height).data;
    data.push(d);
    for (let j = 0; j < d.length; j += 4) {
      const b = ((d[j] >> 3) << 10) | ((d[j + 1] >> 3) << 5) | (d[j + 2] >> 3);
      cnt[b]++;
      sr[b] += d[j];
      sg[b] += d[j + 1];
      sb[b] += d[j + 2];
    }
    if (k % 8 === 7) {
      tick((0.2 * k) / n);
      await idle();
    }
  }
  const pal = medianCut(cnt, sr, sg, sb, 255),
    map = new Uint8Array(32768);
  for (let b = 0; b < 32768; b++)
    if (cnt[b]) {
      const r = sr[b] / cnt[b],
        g = sg[b] / cnt[b],
        bl = sb[b] / cnt[b];
      let best = 1e18,
        m = 0;
      for (let j = 0; j < pal.length; j++) {
        const p = pal[j],
          dr = p[0] - r,
          dg = p[1] - g,
          db = p[2] - bl,
          e = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (e < best) {
          best = e;
          m = j;
        }
      }
      map[b] = m;
    }
  const ds = durations,
    idx = [],
    cs = [];
  let acc = 0,
    sent = 0;
  for (let k = 0; k < n; k++) {
    const d = data[k],
      q = new Uint8Array(px);
    data[k] = null;
    for (let i = 0, j = 0; i < px; i++, j += 4)
      q[i] = map[((d[j] >> 3) << 10) | ((d[j + 1] >> 3) << 5) | (d[j + 2] >> 3)];
    acc += ds[k];
    const c = Math.round(acc * 100) - sent;
    sent += c;
    const p = idx[idx.length - 1];
    let same = !!p;
    if (p)
      for (let i = 0; i < px; i++)
        if (p[i] !== q[i]) {
          same = false;
          break;
        }
    if (same) cs[cs.length - 1] += c;
    else {
      idx.push(q);
      cs.push(c);
    }
    if (k % 8 === 7) {
      tick(0.2 + (0.2 * k) / n);
      await idle();
    }
  }
  const o = new ByteWriter();
  o.str('GIF89a');
  o.u16(width);
  o.u16(height);
  o.byte(0xf7);
  o.byte(0);
  o.byte(0);
  for (let i = 0; i < 256; i++) {
    const p = pal[i] || [0, 0, 0];
    o.byte(p[0]);
    o.byte(p[1]);
    o.byte(p[2]);
  }
  o.bytes([0x21, 0xff, 11]);
  o.str('NETSCAPE2.0');
  o.bytes([3, 1, 0, 0, 0]);
  for (let k = 0; k < idx.length; k++) {
    const q = idx[k],
      p = idx[k - 1];
    let x0 = 0,
      y0 = 0,
      x1 = width - 1,
      y1 = height - 1,
      pix = q;
    if (p) {
      x0 = width;
      y0 = height;
      x1 = -1;
      y1 = -1;
      for (let y = 0, i = 0; y < height; y++)
        for (let x = 0; x < width; x++, i++)
          if (q[i] !== p[i]) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
      const w = x1 - x0 + 1,
        h = y1 - y0 + 1;
      pix = new Uint8Array(w * h);
      for (let y = 0; y < h; y++)
        for (let x = 0, i = (y0 + y) * width + x0; x < w; x++, i++) pix[y * w + x] = q[i] === p[i] ? 255 : q[i];
    }
    o.bytes([0x21, 0xf9, 4, p ? 5 : 4]);
    o.u16(Math.max(2, cs[k]));
    o.byte(255);
    o.byte(0);
    o.byte(0x2c);
    o.u16(x0);
    o.u16(y0);
    o.u16(x1 - x0 + 1);
    o.u16(y1 - y0 + 1);
    o.byte(0);
    (lzw ??= new Lzw()).encode(pix, o);
    tick(0.4 + (0.6 * (k + 1)) / idx.length);
    await idle();
  }
  o.byte(0x3b);
  return new Blob([o.out()], { type: 'image/gif' });
}
