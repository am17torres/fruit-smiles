// The twelve fruit, smallest first: the game's one table of what each fruit is. A fruit is played by its tier, its
// place in this list (BLUE ... PUMP name them); merging two of a tier makes one of the next, up to MAX.

import { mix } from '../core/color.js';

// name, size, colour, shade, then its shape: the width and height of an oval (1,1 is round),
// or two overlapping round lobes side by side: [how far each lobe sits from the middle, lobe radius], in sizes.
// Every fruit has its own colour; the shape you see is exactly the shape that collides.
export const T = [
  ['Blueberry', 16.2, '#3d63e0', '#1f3a9e', 1, 1],
  ['Strawberry', 23.8, '#ff4040', '#c41616', 0.952, 1.048],
  ['Lime', 31.4, '#8ad13a', '#4b8a14', 1.06, 0.94],
  ['Plum', 39, '#8a4fe0', '#4f22a0', [0.2, 0.88]],
  ['Kiwi', 46.6, '#a08a3c', '#5f4f1c', 1.09, 0.922],
  ['Apple', 55.1, '#b80f2a', '#6e0515', [0.25, 0.86]],
  ['Orange', 63.7, '#ff8c1a', '#c85a00', 1, 1],
  ['Dragon fruit', 72.2, '#ec2f8f', '#a3125c', 0.952, 1.048],
  ['Coconut', 80.8, '#8b5a36', '#4e2e16', 1, 1],
  ['Pineapple', 93.1, '#e9b52a', '#a8740a', 0.94, 1.06],
  ['Watermelon', 106.4, '#2f9e44', '#17652a', 1.078, 0.928],
  ['Pumpkin', 121.6, '#c9541c', '#86300a', 1.072, 0.94],
];

// every fruit is played and drawn smaller than the size listed above: 5% smaller, then 2% more for room in the jar
const FRUIT_SIZE = 0.95 * 0.98;

T.forEach(f => (f[1] *= FRUIT_SIZE));

// two-lobed fruit: keep the lobes, and record the overall width and height the rest of the game sizes things by
export const LOBE = T.map(f => (Array.isArray(f[4]) ? f[4] : null));

T.forEach((f, i) => {
  const L = LOBE[i];
  if (L) {
    f[4] = L[0] + L[1];
    f[5] = L[1];
  }
});

// each fruit by name, so the art and the rules don't depend on where it sits in the list
export const [BLUE, STRAW, LIME, PLUM, KIWI, APPLE, ORANGE, DRAGON, COCO, PINE, WM, PUMP] = T.map((f, i) => i);

// how heavy each fruit is for its size: 1, but a kiwi is twice that, about as heavy as an orange, so it settles into the
// pile rather than riding on top of it
export const WEIGHT = T.map((f, i) => (i === KIWI ? 2 : 1));

// the biggest fruit: two of them merge into nothing more
export const MAX = PUMP;

// a fruit's size (radius in world units); a Rainbow (tier -1) is as big as a strawberry
export const rad = t => T[t < 0 ? STRAW : t][1];

// each fruit's colour, half way to white: its highlight, and its streak in a smoothie
export const LIGHT = T.map(f => mix(f[2], '#ffffff', 0.5));
