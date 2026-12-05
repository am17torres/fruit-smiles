// A stand-in for the artifact platform's `downloads` capability, for tests.
// The page gets window.claude.use('downloads'), whose save({filename, data}) records what the game offered
// (window.__saved: filename and the Blob itself, so a test can decode the file inside the page).
// Modes: 'ok' (the viewer accepts), 'decline' (the viewer says no), 'none' (use() resolves null: not available here).
function downloadsSide(mode) {
  window.__saved = [];
  window.__offers = 0;
  const err = (code, message) => Object.assign(new Error(message || code), { code });
  const api = Object.freeze({
    save: async ({ filename, data } = {}) => {
      window.__offers++;
      if (typeof filename !== 'string' || !/\.(gif|webp)$/.test(filename)) throw err('rejected_extension');
      if (!(data instanceof Blob) || !data.size) throw err('bad_request');
      await new Promise(r => setTimeout(r, 30));
      if (mode === 'decline') throw err('declined', 'the viewer said no');
      window.__saved.push({ filename, blob: data });
      return { status: 'saved' };
    },
  });
  const prev = window.claude;
  window.claude = {
    use: async cap => {
      await new Promise(r => setTimeout(r, 40));
      if (cap === 'downloads') return mode === 'none' ? null : api;
      return prev && prev.use ? prev.use(cap) : null;
    },
  };
}

// A stand-in for a phone's share sheet (navigator.share with files), for the game on a plain web page.
// Records each offer in window.__shared (the File objects). Modes: 'ok' (shared), 'cancel' (the person closes the sheet),
// 'needsTap' (the first offer is refused because the tap that asked for it is too long ago, as Safari does; later ones work).
function shareSide(mode) {
  window.__shared = [];
  window.__shareCalls = 0;
  const err = (name) => Object.assign(new Error(name), { name });
  navigator.canShare = (d = {}) => Array.isArray(d.files) && d.files.length > 0 && d.files.every(f => f instanceof File);
  navigator.share = async (d = {}) => {
    window.__shareCalls++;
    await new Promise(r => setTimeout(r, 30));
    if (mode === 'cancel') throw err('AbortError');
    if (mode === 'needsTap' && window.__shareCalls === 1) throw err('NotAllowedError');
    window.__shared.push(...d.files);
  };
}

// Runs inside a page: decode an animated GIF or WebP with the browser's own ImageDecoder and describe it.
// Returns { type, w, h, frames, loop, ms (total), durs, pix: the last frame's RGBA as a plain array }
async function describeImage(blob, type) {
  const dec = new ImageDecoder({ data: await blob.arrayBuffer(), type });
  await dec.tracks.ready;
  const tr = dec.tracks.selectedTrack, frames = tr.frameCount, durs = [];
  let last = null;
  for (let i = 0; i < frames; i++) {
    const { image } = await dec.decode({ frameIndex: i });
    durs.push(image.duration / 1000);
    if (i === frames - 1) last = image; else image.close();
  }
  const c = new OffscreenCanvas(last.displayWidth, last.displayHeight), g = c.getContext('2d');
  g.drawImage(last, 0, 0);
  const out = { type, w: last.displayWidth, h: last.displayHeight, frames, loop: tr.repetitionCount, ms: durs.reduce((a, b) => a + b, 0), durs, pix: Array.from(g.getImageData(0, 0, c.width, c.height).data) };
  last.close();
  return out;
}

module.exports = { downloadsSide, shareSide, describeImage };
