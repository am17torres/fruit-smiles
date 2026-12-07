// The replay's GIF encoder, on small frames: a well-formed GIF (read back block by block), the right size, looping,
// one image per frame that changed, and each frame's time kept.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { encodeGif } from '../../src/replay/gif.js';

const W = 16,
  H = 8;
// a frame as the encoder takes it: an object with a 2d context whose getImageData gives RGBA pixels
const frame = paint => {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [r, g, b] = paint(x, y);
      d.set([r, g, b, 255], (y * W + x) * 4);
    }
  return { g: { getImageData: () => ({ data: d }) } };
};

// the blocks of a GIF: its size, whether it loops, and each image's delay (centiseconds) and size
function readGif(u) {
  const s = i => String.fromCharCode(...u.subarray(i, i + 6)),
    u16 = i => u[i] | (u[i + 1] << 8);
  assert.equal(s(0), 'GIF89a');
  const out = { w: u16(6), h: u16(8), loops: false, images: [] };
  let p = 13;
  if (u[10] & 0x80) p += 3 << ((u[10] & 7) + 1); // the global colour table
  let delay = null;
  const skipSubBlocks = () => {
    while (u[p]) p += u[p] + 1;
    p++;
  };
  for (;;) {
    const b = u[p++];
    if (b === 0x3b) break; // the trailer
    if (b === 0x21) {
      const label = u[p++];
      if (label === 0xf9) delay = u16(p + 2);
      if (label === 0xff && String.fromCharCode(...u.subarray(p + 1, p + 12)) === 'NETSCAPE2.0') out.loops = true;
      skipSubBlocks();
    } else if (b === 0x2c) {
      const img = { x: u16(p), y: u16(p + 2), w: u16(p + 4), h: u16(p + 6), delay };
      const flags = u[p + 8];
      p += 9;
      if (flags & 0x80) p += 3 << ((flags & 7) + 1); // a local colour table
      p++; // the LZW code size
      skipSubBlocks();
      out.images.push(img);
      delay = null;
    } else assert.fail(`unexpected block 0x${b.toString(16)} at ${p - 1}`);
    assert.ok(p <= u.length, 'the blocks stay inside the file');
  }
  assert.equal(p, u.length, 'nothing after the trailer');
  return out;
}

test('a clip of frames makes a looping GIF of the right size, each changed frame an image with its time', async () => {
  const red = frame(() => [220, 30, 40]),
    half = frame(x => (x < W / 2 ? [220, 30, 40] : [30, 90, 220])),
    same = half,
    stripes = frame((x, y) => (y % 2 ? [250, 250, 250] : [10, 10, 10]));
  const progress = [];
  const blob = await encodeGif([red, half, same, stripes], {
    width: W,
    height: H,
    durations: [0.1, 0.2, 0.3, 0.5],
    onProgress: p => progress.push(p),
  });
  assert.equal(blob.type, 'image/gif');
  const g = readGif(new Uint8Array(await blob.arrayBuffer()));
  assert.deepEqual([g.w, g.h], [W, H]);
  assert.equal(g.loops, true, 'it loops');
  assert.equal(g.images.length, 3, 'a frame with no change is not another image');
  const total = g.images.reduce((a, i) => a + i.delay, 0);
  assert.equal(total, 110, 'every frame keeps its time (an unchanged one adds its time to the one before)');
  for (const i of g.images) assert.ok(i.x + i.w <= W && i.y + i.h <= H, 'each image inside the clip');
  assert.ok(
    progress.every((p, i) => p >= 0 && p <= 1 && (i === 0 || p >= progress[i - 1])),
    'progress only grows',
  );
});
