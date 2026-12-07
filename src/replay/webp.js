// The replay as an animated WebP: the browser encodes each frame (canvas.toBlob), and they are packed into one animated
// WebP here. As in the GIF, a frame after the first holds only the rectangle that changed, and a frame with no change
// adds its time to the one before. Fails (throws) where the browser can't encode WebP.

import { ByteWriter } from './bytes.js';

// the chunks of a RIFF file (a WebP is one), after its 12-byte header: each chunk's id and its bytes, header included
function riffChunks(u) {
  const out = [];
  let p = 12;
  while (p + 8 <= u.length) {
    const id = String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]),
      sz = (u[p + 4] | (u[p + 5] << 8) | (u[p + 6] << 16) | (u[p + 7] << 24)) >>> 0,
      end = p + 8 + sz + (sz & 1);
    out.push({ id, raw: u.subarray(p, Math.min(end, u.length)) });
    p = end;
  }
  return out;
}

// fr: the frames, each with its canvas (c) and 2d context (g); durations: how long each shows, in seconds
export async function encodeWebp(fr, { width, height, durations, onProgress: tick }) {
  const ds = durations,
    fs = [],
    tmp = document.createElement('canvas'),
    tg = tmp.getContext('2d');
  let alpha = false,
    prev = null;
  for (let k = 0; k < fr.length; k++) {
    const cur = new Uint32Array(fr[k].g.getImageData(0, 0, width, height).data.buffer);
    let x0 = 0,
      y0 = 0,
      x1 = width - 1,
      y1 = height - 1;
    if (prev) {
      x0 = width;
      y0 = height;
      x1 = -1;
      y1 = -1;
      for (let y = 0, i = 0; y < height; y++)
        for (let x = 0; x < width; x++, i++)
          if (cur[i] !== prev[i]) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
    }
    prev = cur;
    if (x1 < 0) {
      fs[fs.length - 1].s += ds[k];
      tick((k + 1) / fr.length);
      continue;
    }
    x0 &= ~1;
    y0 &= ~1;
    const w = x1 - x0 + 1,
      h = y1 - y0 + 1;
    tmp.width = w;
    tmp.height = h;
    tg.drawImage(fr[k].c, x0, y0, w, h, 0, 0, w, h);
    const blob = await new Promise(r => tmp.toBlob(r, 'image/webp', 0.85));
    if (!blob || blob.type !== 'image/webp') throw new Error('no webp');
    const ch = riffChunks(new Uint8Array(await blob.arrayBuffer())).filter(
      c => c.id === 'VP8 ' || c.id === 'VP8L' || c.id === 'ALPH',
    );
    if (!ch.length) throw new Error('no webp');
    if (ch.some(c => c.id === 'ALPH')) alpha = true;
    fs.push({ ch, x0, y0, w, h, s: ds[k] });
    tick((k + 1) / fr.length);
  }
  const o = new ByteWriter(),
    u24 = v => {
      o.byte(v & 255);
      o.byte((v >> 8) & 255);
      o.byte((v >> 16) & 255);
    };
  o.str('RIFF');
  o.u32(0);
  o.str('WEBP');
  o.str('VP8X');
  o.u32(10);
  o.byte(alpha ? 0x12 : 0x02);
  o.bytes([0, 0, 0]);
  u24(width - 1);
  u24(height - 1);
  o.str('ANIM');
  o.u32(6);
  o.bytes([255, 255, 255, 255, 0, 0]);
  let acc = 0,
    sent = 0;
  for (const f of fs) {
    acc += f.s;
    const ms = Math.max(20, Math.round(acc * 1000) - sent);
    sent += ms;
    o.str('ANMF');
    o.u32(16 + f.ch.reduce((a, c) => a + c.raw.length, 0));
    u24(f.x0 / 2);
    u24(f.y0 / 2);
    u24(f.w - 1);
    u24(f.h - 1);
    u24(ms);
    o.byte(2);
    for (const c of f.ch) o.bytes(c.raw);
  }
  const u = o.out();
  new DataView(u.buffer, u.byteOffset).setUint32(4, u.length - 8, true);
  return new Blob([u], { type: 'image/webp' });
}
