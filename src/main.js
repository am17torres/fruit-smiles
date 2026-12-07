{
  // ---------- data ----------
  // name, size, colour, shade, then its shape: the width and height of an oval (1,1 is round),
  // or two overlapping round lobes side by side: [how far each lobe sits from the middle, lobe radius], in sizes.
  // Every fruit has its own colour; the shape you see is exactly the shape that collides.
  const T = [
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
  // every fruit is played and drawn at 95% of the size listed above
  const FRUIT_SIZE = 0.95;
  T.forEach(f => (f[1] *= FRUIT_SIZE));
  // two-lobed fruit: keep the lobes, and record the overall width and height the rest of the game sizes things by
  const LOBE = T.map(f => (Array.isArray(f[4]) ? f[4] : null));
  T.forEach((f, i) => {
    const L = LOBE[i];
    if (L) {
      f[4] = L[0] + L[1];
      f[5] = L[1];
    }
  });
  // each fruit by name, so the art and the rules don't depend on where it sits in the list
  const [BLUE, STRAW, LIME, PLUM, KIWI, APPLE, ORANGE, DRAGON, COCO, PINE, WM, PUMP] = T.map((f, i) => i);
  const MAX = PUMP,
    JW = 380,
    JH = 560,
    HEAD = 130,
    G = 1500;
  const SX = t => (t < 0 ? 1 : T[t][4]),
    SY = t => (t < 0 ? 1 : T[t][5]);
  // ---------- fruit styles ----------
  // A style is how the fruit look, and so also their shape: what you see is what collides. 'classic' is drawn in code.
  // A sprite style is one picture of all the fruit (an atlas) and, for each fruit: where its sprite is in the picture
  // (src), the middle of its body in the sprite (at), its size unit in pixels (px: the radius of a circle with the
  // same area as its body, so every style's fruit fill the jar alike), the circles its body is made of (parts: x, y,
  // radius, in size units from the middle), where its face goes and how big (face), its body's bounds (box), the
  // bounds of everything drawn, stems and leaves too (vis), and how its mass spreads (rho2, for turning).
  // Stems, leaves and crowns are only drawn: they never collide. tools/fit-sprites.py makes all this from a sprite sheet.
  // geometry
  // Every fruit style collides with these shapes, so switching styles never moves a fruit. Made by tools/fit-sprites.py
  // from all the styles' pictures together; each style's pictures are moved and sized to sit on them. Per fruit: the circles
  // its body is made of (x, y, radius, in size units from its middle), its body's bounds, and how its mass spreads (rho2).
  const GEO = [
    {
      parts: [
        [-0.0347, 0.0221, 0.971],
        [0.0364, 0.0171, 0.965],
        [-0.00986, -0.871, 0.191],
      ],
      box: [-0.998, -1.06, 0.981, 0.981],
      rho2: 0.501,
    },
    {
      parts: [
        [0.0109, 0.0316, 0.909],
        [0.00102, 0.518, 0.626],
        [-0.00887, -0.298, 0.789],
        [-0.127, -0.0788, 0.816],
        [0.253, -0.12, 0.692],
      ],
      box: [-0.935, -1.08, 0.94, 1.13],
      rho2: 0.51,
    },
    {
      parts: [
        [0.0946, -0.00177, 0.924],
        [-0.172, 0.00319, 0.869],
        [0.83, 0.00319, 0.322],
        [-0.869, 0.00319, 0.294],
      ],
      box: [-1.14, -0.915, 1.15, 0.919],
      rho2: 0.51,
    },
    {
      parts: [
        [0.248, 0.254, 0.672],
        [-0.223, -0.155, 0.754],
        [-0.181, 0.145, 0.799],
        [0.211, -0.211, 0.735],
        [0.17, 0.00562, 0.845],
      ],
      box: [-0.977, -0.935, 1.0, 0.94],
      rho2: 0.502,
    },
    {
      parts: [
        [-0.0124, 0.00115, 0.908],
        [-0.265, 0.00115, 0.832],
        [0.234, 0.00115, 0.857],
      ],
      box: [-1.08, -0.894, 1.09, 0.898],
      rho2: 0.51,
    },
    {
      parts: [
        [0.0999, 0.0366, 0.881],
        [-0.329, -0.129, 0.703],
        [0.375, -0.285, 0.613],
        [-0.185, 0.293, 0.672],
        [-0.495, -0.419, 0.448],
        [0.287, 0.512, 0.448],
      ],
      box: [-1.02, -0.894, 0.981, 0.96],
      rho2: 0.508,
    },
    {
      parts: [
        [-0.0355, 0.00647, 0.976],
        [0.0276, 0.00149, 0.984],
      ],
      box: [-0.998, -0.977, 1.0, 0.981],
      rho2: 0.5,
    },
    {
      parts: [
        [-0.00763, 0.159, 0.925],
        [0.0431, -0.432, 0.596],
        [-0.0125, -1.12, 0.287],
      ],
      box: [-0.915, -1.39, 0.898, 1.06],
      rho2: 0.543,
    },
    { parts: [[0.0, 0.0, 0.999]], box: [-0.998, -0.998, 0.981, 0.981], rho2: 0.5 },
    {
      parts: [
        [-0.00125, -0.0303, 0.936],
        [-0.259, -0.429, 0.575],
        [-0.11, 0.258, 0.762],
        [0.128, 0.258, 0.753],
        [0.386, -0.699, 0.301],
      ],
      box: [-0.935, -0.998, 0.919, 1.0],
      rho2: 0.505,
    },
    {
      parts: [
        [0.00243, 0.0456, 0.968],
        [0.00243, -0.0374, 0.968],
      ],
      box: [-0.956, -0.998, 0.96, 1.0],
      rho2: 0.5,
    },
    {
      parts: [
        [0.00977, 0.067, 0.794],
        [-0.413, 0.0505, 0.718],
        [0.373, 0.0505, 0.743],
        [0.506, -0.24, 0.564],
        [-0.495, -0.236, 0.551],
        [-0.439, -0.688, 0.194],
      ],
      box: [-1.12, -0.873, 1.11, 0.856],
      rho2: 0.531,
    },
  ];
  // end geometry
  const STYLES = {
    // drawn in code: not offered in the menu, but kept for when a style's picture can't be loaded (and as ?style=classic)
    classic: { name: 'Classic', hidden: true },
    // style:cartoon
    cartoon: {
      name: 'Cartoon',
      img: 'styles/cartoon.webp?v=ade370a07e',
      size: [758, 780],
      fruit: [
        {
          src: [4, 4, 174, 177],
          at: [86.6, 90.3],
          px: 86.82,
          face: [0.00412, 0.0196, 0.969],
          vis: [-0.998, -1.04, 1.01, 0.999],
        },
        {
          src: [182, 4, 164, 218],
          at: [82.2, 113.0],
          px: 88.04,
          face: [-0.00214, -0.0569, 0.924],
          vis: [-0.934, -1.28, 0.929, 1.19],
        },
        {
          src: [350, 4, 204, 162],
          at: [102.1, 80.8],
          px: 87.53,
          face: [-0.000792, -0.00908, 0.919],
          vis: [-1.17, -0.923, 1.16, 0.928],
        },
        {
          src: [558, 4, 177, 210],
          at: [88.1, 126.6],
          px: 87.14,
          face: [-0.00128, 0.0157, 0.896],
          vis: [-1.01, -1.45, 1.02, 0.957],
        },
        {
          src: [4, 226, 200, 158],
          at: [100.1, 78.3],
          px: 89.08,
          face: [-0.00117, 0.00763, 0.883],
          vis: [-1.12, -0.879, 1.12, 0.895],
        },
        {
          src: [208, 226, 182, 209],
          at: [91.0, 122.9],
          px: 88.75,
          face: [0.000551, 0.035, 0.857],
          vis: [-1.02, -1.38, 1.03, 0.97],
        },
        {
          src: [394, 226, 178, 221],
          at: [88.3, 132.7],
          px: 88.61,
          face: [-0.00363, 0.00317, 0.976],
          vis: [-0.997, -1.5, 1.01, 0.996],
        },
        {
          src: [576, 226, 175, 254],
          at: [87.7, 155.5],
          px: 89.38,
          face: [0.00292, 0.207, 0.845],
          vis: [-0.982, -1.74, 0.976, 1.1],
        },
        {
          src: [4, 484, 205, 207],
          at: [102.4, 103.1],
          px: 100.51,
          face: [-0.00379, 0.00892, 0.971],
          vis: [-1.02, -1.03, 1.02, 1.03],
        },
        {
          src: [213, 484, 159, 292],
          at: [78.3, 203.7],
          px: 85.9,
          face: [-0.00392, 0.0389, 0.92],
          vis: [-0.912, -2.37, 0.939, 1.03],
        },
        {
          src: [376, 484, 174, 212],
          at: [86.2, 120.7],
          px: 89.09,
          face: [-0.00191, 0.0142, 0.972],
          vis: [-0.967, -1.36, 0.986, 1.02],
        },
        {
          src: [554, 484, 200, 205],
          at: [99.5, 128.4],
          px: 88.6,
          face: [0.00555, 0.0633, 0.775],
          vis: [-1.12, -1.45, 1.13, 0.865],
        },
      ],
    },
    // end style:cartoon
    // style:photo
    photo: {
      name: 'Photo',
      img: 'styles/photo.webp?v=04236eb21c',
      size: [809, 789],
      fruit: [
        {
          src: [4, 4, 174, 175],
          at: [87.1, 90.2],
          px: 86.53,
          face: [-0.000941, 0.00956, 0.962],
          vis: [-1.01, -1.04, 1.0, 0.98],
        },
        {
          src: [182, 4, 163, 214],
          at: [81.5, 109.6],
          px: 87.31,
          face: [0.00538, -0.0531, 0.908],
          vis: [-0.934, -1.26, 0.933, 1.2],
        },
        {
          src: [349, 4, 204, 162],
          at: [101.7, 80.8],
          px: 88.06,
          face: [0.00332, 0.0021, 0.92],
          vis: [-1.15, -0.918, 1.16, 0.922],
        },
        {
          src: [557, 4, 177, 212],
          at: [88.4, 128.3],
          px: 87.61,
          face: [-0.0046, 0.0426, 0.845],
          vis: [-1.01, -1.46, 1.01, 0.956],
        },
        {
          src: [4, 222, 198, 158],
          at: [99.5, 78.0],
          px: 89.29,
          face: [-0.0055, 0.011, 0.874],
          vis: [-1.11, -0.874, 1.1, 0.896],
        },
        {
          src: [206, 222, 180, 208],
          at: [89.5, 121.4],
          px: 88.21,
          face: [0.00557, 0.0634, 0.862],
          vis: [-1.01, -1.38, 1.03, 0.982],
        },
        {
          src: [390, 222, 178, 220],
          at: [88.4, 132.5],
          px: 88.45,
          face: [-0.00403, 0.00605, 0.973],
          vis: [-0.999, -1.5, 1.01, 0.99],
        },
        {
          src: [572, 222, 176, 263],
          at: [87.9, 156.7],
          px: 88.82,
          face: [0.00124, 0.15, 0.852],
          vis: [-0.989, -1.76, 0.992, 1.2],
        },
        {
          src: [4, 489, 238, 240],
          at: [119.1, 120.5],
          px: 116.85,
          face: [-0.000797, -0.00468, 0.975],
          vis: [-1.02, -1.03, 1.02, 1.02],
        },
        {
          src: [246, 489, 162, 296],
          at: [81.3, 206.2],
          px: 83.77,
          face: [-0.00308, -0.05, 0.898],
          vis: [-0.97, -2.46, 0.964, 1.07],
        },
        {
          src: [412, 489, 183, 217],
          at: [90.8, 124.2],
          px: 93.62,
          face: [0.00244, 0.00835, 0.977],
          vis: [-0.97, -1.33, 0.985, 0.991],
        },
        {
          src: [599, 489, 206, 208],
          at: [102.9, 129.1],
          px: 91.42,
          face: [0.00143, 0.0977, 0.748],
          vis: [-1.13, -1.41, 1.13, 0.863],
        },
      ],
    },
    // end style:photo
    // style:pixel
    pixel: {
      name: 'Pixel',
      img: 'styles/pixel.webp?v=264ebda123',
      size: [772, 787],
      pixel: true,
      fruit: [
        {
          src: [4, 4, 168, 180],
          at: [83.5, 95.8],
          px: 85.59,
          face: [-0.00564, 0.0136, 0.967],
          vis: [-0.975, -1.12, 0.987, 0.983],
        },
        {
          src: [176, 4, 168, 222],
          at: [82.3, 114.5],
          px: 89.87,
          face: [-0.0033, -0.0393, 0.891],
          vis: [-0.916, -1.27, 0.954, 1.2],
        },
        {
          src: [348, 4, 204, 162],
          at: [101.9, 82.1],
          px: 87.41,
          face: [0.000963, -0.0122, 0.927],
          vis: [-1.17, -0.939, 1.17, 0.914],
        },
        {
          src: [556, 4, 180, 216],
          at: [90.0, 130.2],
          px: 87.78,
          face: [-0.000256, 0.00908, 0.892],
          vis: [-1.03, -1.48, 1.03, 0.977],
        },
        {
          src: [4, 230, 204, 162],
          at: [102.2, 79.6],
          px: 90.73,
          face: [-0.00271, 0.00423, 0.893],
          vis: [-1.13, -0.877, 1.12, 0.908],
        },
        {
          src: [212, 230, 180, 210],
          at: [89.5, 123.4],
          px: 88.18,
          face: [-0.0056, 0.052, 0.851],
          vis: [-1.01, -1.4, 1.03, 0.982],
        },
        {
          src: [396, 230, 179, 220],
          at: [89.1, 132.0],
          px: 88.77,
          face: [-0.000779, 0.011, 0.965],
          vis: [-1.0, -1.49, 1.01, 0.991],
        },
        {
          src: [579, 230, 180, 257],
          at: [89.3, 158.1],
          px: 90.73,
          face: [-0.00381, 0.142, 0.855],
          vis: [-0.985, -1.74, 0.999, 1.09],
        },
        {
          src: [4, 491, 216, 211],
          at: [109.2, 105.1],
          px: 102.24,
          face: [-0.00233, 0.00908, 0.956],
          vis: [-1.07, -1.03, 1.04, 1.04],
        },
        {
          src: [224, 491, 161, 292],
          at: [79.7, 204.4],
          px: 86.42,
          face: [0.00291, 0.0185, 0.937],
          vis: [-0.923, -2.37, 0.94, 1.01],
        },
        {
          src: [389, 491, 176, 212],
          at: [87.2, 121.6],
          px: 90.73,
          face: [-0.00247, 0.00409, 0.97],
          vis: [-0.961, -1.34, 0.978, 0.996],
        },
        {
          src: [569, 491, 199, 204],
          at: [98.9, 128.8],
          px: 89.09,
          face: [0.00109, 0.0691, 0.765],
          vis: [-1.11, -1.45, 1.12, 0.844],
        },
      ],
    },
    // end style:pixel
    // style:gems
    gems: {
      name: 'Gems',
      img: 'styles/gems.webp?v=c3e537b9e5',
      size: [791, 776],
      fruit: [
        {
          src: [4, 4, 174, 178],
          at: [86.6, 91.4],
          px: 86.94,
          face: [0.00422, 0.018, 0.968],
          vis: [-0.996, -1.05, 1.0, 0.996],
        },
        {
          src: [182, 4, 163, 216],
          at: [81.3, 111.2],
          px: 87.92,
          face: [-0.00314, -0.0479, 0.922],
          vis: [-0.924, -1.26, 0.93, 1.19],
        },
        {
          src: [349, 4, 204, 162],
          at: [102.3, 80.6],
          px: 87.04,
          face: [-0.00359, -0.00693, 0.922],
          vis: [-1.18, -0.926, 1.17, 0.935],
        },
        {
          src: [557, 4, 176, 210],
          at: [87.9, 126.3],
          px: 86.81,
          face: [0.00135, 0.00803, 0.892],
          vis: [-1.01, -1.45, 1.02, 0.964],
        },
        {
          src: [4, 224, 199, 155],
          at: [100.1, 77.5],
          px: 88.04,
          face: [-0.00146, -0.00567, 0.875],
          vis: [-1.14, -0.88, 1.12, 0.88],
        },
        {
          src: [207, 224, 181, 208],
          at: [90.0, 122.6],
          px: 88.83,
          face: [-0.000171, 0.0385, 0.845],
          vis: [-1.01, -1.38, 1.02, 0.962],
        },
        {
          src: [392, 224, 177, 220],
          at: [88.4, 133.6],
          px: 87.83,
          face: [-0.00501, 0.164, 0.82],
          vis: [-1.01, -1.52, 1.01, 0.984],
        },
        {
          src: [573, 224, 176, 252],
          at: [87.8, 156.1],
          px: 88.06,
          face: [0.00182, 0.204, 0.857],
          vis: [-0.997, -1.77, 1.0, 1.09],
        },
        {
          src: [4, 480, 238, 240],
          at: [119.5, 121.1],
          px: 117.4,
          face: [-0.00424, -0.00121, 0.975],
          vis: [-1.02, -1.03, 1.01, 1.01],
        },
        {
          src: [246, 480, 159, 292],
          at: [79.2, 203.5],
          px: 85.69,
          face: [-0.00177, 0.0408, 0.928],
          vis: [-0.924, -2.37, 0.932, 1.03],
        },
        {
          src: [409, 480, 174, 212],
          at: [86.2, 120.9],
          px: 88.88,
          face: [-0.00253, 0.0124, 0.973],
          vis: [-0.97, -1.36, 0.988, 1.03],
        },
        {
          src: [587, 480, 200, 205],
          at: [100.5, 128.9],
          px: 87.92,
          face: [-0.00568, 0.365, 0.484],
          vis: [-1.14, -1.47, 1.13, 0.865],
        },
      ],
    },
    // end style:gems
    // style:watercolor
    watercolor: {
      name: 'Watercolor',
      img: 'styles/watercolor.webp?v=2bcb4f9fb1',
      size: [789, 776],
      fruit: [
        {
          src: [4, 4, 174, 177],
          at: [86.6, 90.4],
          px: 87.03,
          face: [0.00437, 0.0178, 0.965],
          vis: [-0.995, -1.04, 1.0, 0.994],
        },
        {
          src: [182, 4, 163, 216],
          at: [81.2, 111.4],
          px: 87.91,
          face: [-0.00216, -0.0504, 0.921],
          vis: [-0.924, -1.27, 0.931, 1.19],
        },
        {
          src: [349, 4, 204, 162],
          at: [102.1, 80.5],
          px: 87.19,
          face: [-0.00147, -0.00545, 0.925],
          vis: [-1.17, -0.923, 1.17, 0.935],
        },
        {
          src: [557, 4, 176, 210],
          at: [88.0, 126.2],
          px: 86.9,
          face: [0.000472, 0.00901, 0.888],
          vis: [-1.01, -1.45, 1.01, 0.964],
        },
        {
          src: [4, 224, 198, 159],
          at: [99.5, 78.5],
          px: 89.34,
          face: [-0.00543, -0.00595, 0.873],
          vis: [-1.11, -0.879, 1.1, 0.901],
        },
        {
          src: [206, 224, 182, 208],
          at: [91.2, 121.7],
          px: 88.42,
          face: [-0.00184, 0.0486, 0.86],
          vis: [-1.03, -1.38, 1.03, 0.976],
        },
        {
          src: [392, 224, 177, 220],
          at: [88.4, 132.5],
          px: 88.39,
          face: [-0.00498, 0.00516, 0.976],
          vis: [-1.0, -1.5, 1.0, 0.989],
        },
        {
          src: [573, 224, 175, 252],
          at: [86.6, 156.0],
          px: 88.06,
          face: [0.00407, 0.194, 0.854],
          vis: [-0.984, -1.77, 1.0, 1.09],
        },
        {
          src: [4, 480, 236, 239],
          at: [120.1, 119.6],
          px: 111.86,
          face: [-0.000507, 0.00365, 0.966],
          vis: [-1.07, -1.07, 1.04, 1.07],
        },
        {
          src: [244, 480, 159, 292],
          at: [79.1, 202.8],
          px: 85.92,
          face: [-0.0011, 0.0491, 0.927],
          vis: [-0.921, -2.36, 0.93, 1.04],
        },
        {
          src: [407, 480, 174, 212],
          at: [86.2, 121.4],
          px: 88.91,
          face: [-0.0017, 0.00724, 0.974],
          vis: [-0.969, -1.36, 0.988, 1.02],
        },
        {
          src: [585, 480, 200, 205],
          at: [99.4, 128.6],
          px: 88.39,
          face: [-0.00501, 0.061, 0.761],
          vis: [-1.12, -1.45, 1.14, 0.864],
        },
      ],
    },
    // end style:watercolor
    // style:origami
    origami: {
      name: 'Origami',
      img: 'styles/origami.webp?v=9ecb120428',
      size: [782, 779],
      fruit: [
        {
          src: [4, 4, 178, 191],
          at: [89.0, 101.2],
          px: 87.94,
          face: [0.000566, 0.0201, 0.969],
          vis: [-1.01, -1.15, 1.01, 1.02],
        },
        {
          src: [186, 4, 164, 218],
          at: [82.3, 112.3],
          px: 88.12,
          face: [-0.00342, -0.0369, 0.919],
          vis: [-0.934, -1.27, 0.927, 1.2],
        },
        {
          src: [354, 4, 204, 162],
          at: [102.2, 80.8],
          px: 87.1,
          face: [-0.00235, 0.00189, 0.922],
          vis: [-1.17, -0.928, 1.17, 0.932],
        },
        {
          src: [562, 4, 175, 210],
          at: [87.0, 126.4],
          px: 86.77,
          face: [0.000558, 0.00735, 0.893],
          vis: [-1.0, -1.46, 1.01, 0.964],
        },
        {
          src: [4, 226, 199, 156],
          at: [100.9, 77.6],
          px: 88.33,
          face: [0.000801, 0.00427, 0.882],
          vis: [-1.14, -0.879, 1.11, 0.887],
        },
        {
          src: [207, 226, 182, 208],
          at: [91.1, 121.7],
          px: 88.55,
          face: [-0.00122, 0.0481, 0.858],
          vis: [-1.03, -1.37, 1.03, 0.974],
        },
        {
          src: [393, 226, 178, 221],
          at: [88.4, 132.6],
          px: 88.42,
          face: [-0.00431, 0.00426, 0.976],
          vis: [-1.0, -1.5, 1.01, 0.999],
        },
        {
          src: [575, 226, 175, 253],
          at: [86.5, 157.3],
          px: 88.32,
          face: [-0.00561, 0.155, 0.862],
          vis: [-0.979, -1.78, 1.0, 1.08],
        },
        {
          src: [4, 483, 229, 231],
          at: [115.8, 117.0],
          px: 111.83,
          face: [0.00206, -0.0089, 0.976],
          vis: [-1.04, -1.05, 1.01, 1.02],
        },
        {
          src: [237, 483, 159, 292],
          at: [79.2, 204.0],
          px: 85.68,
          face: [-0.00213, 0.0353, 0.928],
          vis: [-0.924, -2.38, 0.932, 1.03],
        },
        {
          src: [400, 483, 174, 212],
          at: [86.2, 120.9],
          px: 89.05,
          face: [-0.00255, 0.0119, 0.97],
          vis: [-0.968, -1.36, 0.986, 1.02],
        },
        {
          src: [578, 483, 200, 205],
          at: [99.3, 128.5],
          px: 88.5,
          face: [-0.00305, 0.0621, 0.769],
          vis: [-1.12, -1.45, 1.14, 0.864],
        },
      ],
    },
    // end style:origami
  };
  const WILD = {
    parts: [[0, 0, 1, 1]],
    box: [-1, -1, 1, 1],
    vis: [-1, -1, 1, 1],
    face: [0, 0, 1],
    M: 1,
    rho2: 0.5,
    e: 1,
  };
  // the classic fruit: one oval, or two round lobes side by side
  function classicShape(t) {
    const L = LOBE[t],
      crown = t === APPLE || t === PINE || t === PUMP || t === DRAGON;
    let H;
    if (L) {
      const [a, k] = L;
      H = {
        parts: [
          [-a, 0, k, k],
          [a, 0, k, k],
        ],
        box: [-a - k, -k, a + k, k],
        face: [0, 0, k],
        M: (a + k) * k,
        rho2: ((a + k) ** 2 + k * k) / 4,
      };
    } else {
      const sx = T[t][4],
        sy = T[t][5];
      H = {
        parts: [[0, 0, sx, sy]],
        box: [-sx, -sy, sx, sy],
        face: [0, t === STRAW ? -sy * 0.08 : 0, Math.min(sx, sy)],
        M: sx * sy,
        rho2: (sx * sx + sy * sy) / 4,
        orient: sx !== sy,
        wide: sx > sy,
      };
    }
    const B = H.box;
    H.vis = [B[0], B[1] * (crown ? 1.4 : 1.08), B[2], B[3]];
    return H;
  }
  // a picture style's fruit: the shared shape (GEO) it collides with, and its own picture's bounds and face
  function spriteShape(F, i) {
    const G = GEO[i];
    return {
      parts: G.parts.map(([x, y, k]) => [x, y, k, k]),
      box: G.box,
      vis: F.vis,
      face: F.face,
      M: 1,
      rho2: G.rho2,
    };
  }
  let style,
    SHAPE = [],
    sheet = null;
  function shapesFor(st) {
    const S = T.map((f, i) => (st.fruit ? spriteShape(st.fruit[i], i) : classicShape(i)));
    for (const H of S) H.e = Math.max(...H.parts.map(q => Math.hypot(q[0], q[1]) + Math.max(q[2], q[3])));
    return S;
  }
  // each style's picture, fetched once: a promise of the loaded image (or of null, if it can't be had). Each fruit is cut
  // out of it by position, so a picture of another size (an older one, say, kept by the browser) is no use: it would
  // draw pieces of the wrong fruit
  const sheets = {};
  function loadSheet(st) {
    return (
      sheets[st.img] ||
      (sheets[st.img] = new Promise(ok => {
        const im = new Image();
        im.onload = () => {
          if (st.size && (im.naturalWidth !== st.size[0] || im.naturalHeight !== st.size[1])) return ok(null);
          st.ready = im;
          ok(im);
        };
        im.onerror = () => ok(null);
        im.src = st.img;
      }))
    );
  }
  function useStyle(id) {
    style = STYLES[id] || STYLES.classic;
    SHAPE = shapesFor(style);
    sheet = style.ready || null;
    if (style.img && !sheet) {
      const want = style;
      loadSheet(want).then(im => {
        if (style !== want) return;
        if (im) {
          sheet = im;
          artChanged();
        } else {
          useStyle('classic');
          reshape();
        }
      });
    }
  }
  // the jar's fruit take on the current style's shapes, where they are (a switch from the menu, mid-game)
  function reshape() {
    for (const b of balls) prep(b);
    artChanged();
  }
  const SH = t => (t < 0 ? WILD : SHAPE[t]);
  // a fruit's reach from its middle, in size units: half its width, how far it hangs below, how far its body reaches up, and the most of any
  const HW = t => {
      const B = SH(t).box;
      return Math.max(-B[0], B[2]);
    },
    HB = t => SH(t).box[3],
    HT = t => -SH(t).box[1],
    BIG = t => {
      const B = SH(t).box;
      return Math.max(-B[0], B[2], -B[1], B[3]);
    };
  // draws fruit t, stems and leaves and all, as big as fits a w×h box centred on (cx,cy); returns its size
  function icon(g, t, cx, cy, w, h, mood) {
    const V = SH(t).vis,
      R = Math.min(w / (V[2] - V[0]), h / (V[3] - V[1]));
    g.save();
    g.translate(cx - (R * (V[0] + V[2])) / 2, cy - (R * (V[1] + V[3])) / 2);
    fruit(g, t, R, mood || 'happy', false, 0, 0);
    g.restore();
    return R;
  }
  const $ = id => document.getElementById(id);
  const cv = $('c'),
    ctx = cv.getContext('2d');
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {}
    },
  };

  // ---------- skins ----------
  // Looks for the jar and the scene around it, and the music, picked in the Store beside the fruit styles (STYLES, below). Every look has a price, and owns() says whether the
  // player has it: for now everything is free and always owned, so any look can be picked. When there's a way to earn
  // them, owns() and price are the only things that change.
  const SKINS = {
    jar: [
      { id: 'glass', name: 'Glass', price: 0, glass: 'rgba(255,255,255,.3)', rim: '#fff', lid: '#ff4d6d' },
      {
        id: 'candy',
        name: 'Candy stripe',
        price: 0,
        glass: 'rgba(255,210,226,.32)',
        rim: '#fff',
        lid: '#ff4d6d',
        stripes: ['#ff4d6d', '#fff'],
      },
      {
        id: 'mint',
        name: 'Mint',
        price: 0,
        glass: 'rgba(190,255,230,.3)',
        rim: '#b8f2dc',
        lid: '#2fbf8f',
        edge: 'rgba(20,90,70,.35)',
      },
      {
        id: 'grape',
        name: 'Grape',
        price: 0,
        glass: 'rgba(214,196,255,.32)',
        rim: '#d7c2ff',
        lid: '#8a4fe0',
        edge: 'rgba(70,30,140,.35)',
      },
      {
        id: 'gold',
        name: 'Gold',
        price: 0,
        glass: 'rgba(255,236,150,.28)',
        rim: '#ffd93b',
        lid: '#ff9a26',
        edge: 'rgba(150,90,0,.45)',
      },
      {
        id: 'rainbow',
        name: 'Rainbow',
        price: 0,
        glass: 'rgba(255,255,255,.3)',
        rim: '#fff',
        lid: '#a77bff',
        stripes: ['#ff4d6d', '#ff9a26', '#ffd93b', '#4fd067', '#4cc9f0', '#a77bff'],
        dash: 30,
      },
    ],
    // a scene sets the colours of the sky, sun, hills and cloth; Picnic sets none, so it follows the device's day or night
    scene: [
      {
        id: 'picnic',
        name: 'Picnic',
        price: 0,
        show: {
          sky1: '#3ec3f0',
          sky2: '#bdf1ff',
          sun: '#ffd93b',
          h1: '#9fe070',
          h2: '#5cc25a',
          cloth: '#fff6ee',
          check: 'rgba(255,77,109,.5)',
        },
      },
      {
        id: 'sunset',
        name: 'Sunset',
        price: 0,
        vars: {
          sky1: '#ff6f61',
          sky2: '#ffd08a',
          star: 'transparent',
          sun: '#ffe08a',
          ray: '#ffc46b',
          sunface: '#d9661a',
          h1: '#e7a35c',
          h2: '#c4733a',
          h3: '#9c5428',
          cloth: '#fff4e6',
          check: 'rgba(130,80,200,.4)',
          cloud: '#ffe1cf',
        },
      },
      {
        id: 'night',
        name: 'Starry night',
        price: 0,
        vars: {
          sky1: '#0a1838',
          sky2: '#2b3f78',
          star: 'rgba(255,255,255,.55)',
          sun: '#f3efcf',
          ray: 'transparent',
          sunface: '#8f8a6a',
          h1: '#1f4d40',
          h2: '#163a2f',
          h3: '#0f2c24',
          cloth: '#3b2b45',
          check: 'rgba(220,60,100,.4)',
          cloud: 'rgba(190,205,255,.18)',
        },
      },
      {
        id: 'snow',
        name: 'Snow day',
        price: 0,
        vars: {
          sky1: '#8fbfe8',
          sky2: '#eaf5ff',
          star: 'transparent',
          sun: '#fff6c2',
          ray: '#fff3a8',
          sunface: '#c9a740',
          h1: '#ffffff',
          h2: '#e2eef8',
          h3: '#c9dced',
          cloth: '#ffffff',
          check: 'rgba(70,130,230,.35)',
          cloud: '#ffffff',
        },
      },
      {
        id: 'beach',
        name: 'Beach',
        price: 0,
        vars: {
          sky1: '#22b8e6',
          sky2: '#c4f3ff',
          star: 'transparent',
          sun: '#ffd93b',
          ray: '#ffd93b',
          sunface: '#d98a00',
          h1: '#2fc4c4',
          h2: '#f6dc9a',
          h3: '#e8c475',
          cloth: '#ffe9b8',
          check: 'rgba(255,120,60,.4)',
          cloud: '#ffffff',
        },
      },
      {
        id: 'candy',
        name: 'Candyland',
        price: 0,
        vars: {
          sky1: '#ff9ed8',
          sky2: '#ffe3f3',
          star: 'transparent',
          sun: '#fff1a8',
          ray: '#ffe066',
          sunface: '#e08aa0',
          h1: '#b9f0d8',
          h2: '#ffb5d0',
          h3: '#ff8fbb',
          cloth: '#ffffff',
          check: 'rgba(167,123,255,.35)',
          cloud: '#ffffff',
        },
      },
    ],
    // the soundtracks, each with its cover (music/<id>.webp); the volume slider turns them down or off
    music: [
      { id: 'sunday-orchard-combo', name: 'Sunday Orchard Combo', kind: 'Bubblegum pop', price: 0 },
      { id: 'pockets-of-sunlight', name: 'Pockets of Sunlight', kind: 'Chill lo-fi', price: 0 },
      { id: 'citrus-cascade', name: 'Citrus Cascade', kind: 'Synth pop', price: 0 },
      { id: 'where-gems-breathe', name: 'Where Gems Breathe', kind: 'Dreamy harp', price: 0 },
      { id: 'citrus-creases', name: 'Citrus Creases', kind: 'Bossa nova', price: 0 },
      { id: 'midday-market-rush', name: 'Midday Market Rush', kind: 'Steel drum', price: 0 },
    ],
  };
  const SCENE_VARS = ['sky1', 'sky2', 'star', 'sun', 'ray', 'sunface', 'h1', 'h2', 'h3', 'cloth', 'check', 'cloud'];
  const owns = (kind, id) => true; // nothing to earn yet: every look (fruit style, jar or scene) is the player's
  const skinOf = kind => {
    const want = store.get('fs_skin', {}) || {},
      L = SKINS[kind];
    return L.find(x => x.id === want[kind] && owns(kind, x.id)) || L[0];
  };
  const jarSkin = () => skinOf('jar');
  const THEME0 = document.querySelector('meta[name=theme-color]').content;
  function applyScene() {
    const sc = skinOf('scene'),
      st = document.documentElement.style;
    for (const v of SCENE_VARS) {
      if (sc.vars) st.setProperty('--' + v, sc.vars[v]);
      else st.removeProperty('--' + v);
    }
    document.documentElement.dataset.scene = sc.id;
    document.querySelector('meta[name=theme-color]').content = sc.vars ? sc.vars.sky1 : THEME0;
  }
  function useSkin(kind, id) {
    if (!owns(kind, id)) return;
    const want = { ...(store.get('fs_skin', {}) || {}), [kind]: id };
    store.set('fs_skin', want);
    if (kind === 'scene') applyScene();
    if (kind === 'music') musicSync();
  }
  const musicOn = () => vol > 0;
  applyScene();

  const mix = (a, b, t) => {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const x = p(a),
      y = p(b);
    return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',') + ')';
  };
  const LIGHT = T.map(f => mix(f[2], '#ffffff', 0.5));

  // ---------- state ----------
  let balls = [],
    parts = [],
    texts = [],
    score = 0,
    stars = 0,
    best = 0,
    bestStars = 0,
    combo = 0,
    topCombo = 0,
    lastMerge = -9,
    biggest = -1;
  let wildFrom = null; // the fruit a Rainbow replaced, while that rainbow is still waiting to drop
  // The best game is the one with the most MEGA SPLASH stars; between games with as many stars, the most points.
  // It is saved as one record, so its stars and points always belong to the same game. A copy of the game from before
  // stars kept only its points (fs_best): those count as a game with no stars, and fs_best still holds the most points
  // any game made, for those copies to read.
  function beats(s1, p1, s2, p2) {
    return s1 > s2 || (s1 === s2 && p1 > p2);
  }
  function readRecord() {
    let r = { score: 0, stars: 0 };
    const j = store.get('fs_record', null);
    if (j && typeof j === 'object')
      r = { score: Math.max(0, +j.score || 0), stars: Math.min(3, Math.max(0, +j.stars || 0)) };
    const old = +store.get('fs_best', 0) || 0;
    return beats(0, old, r.stars, r.score) ? { score: old, stars: 0 } : r;
  }
  ({ score: best, stars: bestStars } = readRecord());
  let best0 = best,
    bestStars0 = bestStars;
  let held = 0,
    next = 0,
    aimX = JW / 2,
    cool = 0,
    over = false,
    playing = false,
    dangerT = 0,
    time = 0,
    mode = '',
    shakeAmp = 0,
    nextPower = 500,
    powerFrom = 0,
    recent = [],
    uid = 0,
    pending = {},
    seen = -1,
    legDirty = true,
    lastDrop = 0,
    judgeT = 0; // lastDrop: 0 fine, 1 jar too full so one last drop is allowed, 2 that drop is settling
  let pw = {},
    snap = null,
    blend = null,
    party = null,
    shock = null,
    magnetT = 0,
    muted = store.get('fs_mute', false),
    vol = Math.min(100, Math.max(0, +store.get('fs_vol', 80) || 0)),
    paused = false,
    lastBonk = 0;
  let W = 0,
    H = 0,
    dpr = 1,
    S = 1,
    OX = 0,
    OY = 0;

  const rnd = (a, b) => a + Math.random() * (b - a);
  function randTier() {
    const top = Math.max(2, Math.min(4, biggest - 1));
    const w = [5, 5, 4, 3, 2].slice(0, top + 1);
    let s = w.reduce((a, b) => a + b),
      r = Math.random() * s;
    for (let i = 0; i < w.length; i++) {
      r -= w[i];
      if (r <= 0) return i;
    }
    return 0;
  }
  const rad = t => T[t < 0 ? STRAW : t][1];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    ss = (a, b, x) => {
      const t = clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };
  const SV =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">';
  const PW = [
    // key, label, icon
    [
      'pop',
      'Pop',
      '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="14" r="7.5" fill="currentColor"/><path d="M15 8.5l2.5-2.5M19 2.5v2M22 6h-2M21 3l-1.3 1.3" stroke="#ff9a26" stroke-width="2.2" stroke-linecap="round" fill="none"/><circle cx="8" cy="11.5" r="2" fill="#fff" opacity=".6"/></svg>',
    ],
    [
      'grow',
      'Grow',
      SV +
        '<circle cx="12" cy="13" r="8.5" fill="#9be055" stroke="none"/><path d="M12 17.5V8.5M8 12.5l4-4 4 4"/></svg>',
    ],
    ['swap', 'Swap', SV + '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/></svg>'],
    [
      'magnet',
      'Magnet',
      '<svg viewBox="0 0 24 24" fill="none"><path d="M6.5 3v9a5.5 5.5 0 0011 0V3" stroke="#ff4d6d" stroke-width="4.2"/><path d="M6.5 2.5v3.5M17.5 2.5v3.5" stroke="#9aa3b8" stroke-width="4.2"/></svg>',
    ],
    [
      'shake',
      'Shake',
      SV +
        '<path d="M3 7c2-2.5 4 2.5 6 0s4-2.5 6 0 4 2.5 6 0M3 12c2-2.5 4 2.5 6 0s4-2.5 6 0 4 2.5 6 0M3 17c2-2.5 4 2.5 6 0s4-2.5 6 0 4 2.5 6 0"/></svg>',
    ],
    [
      'wild',
      'Rainbow',
      '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.6" stroke-linecap="round"><path class="red" d="M2.5 19a9.5 9.5 0 0119 0" stroke="#ff4d6d"/><path d="M6 19a6 6 0 0112 0" stroke="#ffc93d"/><path d="M9.5 19a2.5 2.5 0 015 0" stroke="#43c95c"/></svg>',
    ],
  ];
  const PNAME = {
    pop: 'Pop',
    grow: 'Grow',
    swap: 'Swap',
    magnet: 'Magnet',
    shake: 'Shake',
    wild: 'Rainbow',
    undo: 'Undo',
  };
  $('tray').insertAdjacentHTML(
    'beforeend',
    PW.map(
      ([k, l, ic]) =>
        `<button class="pw" id="p_${k}" data-k="${k}" aria-label="${l}">${ic}<span>${l}</span><b>0</b></button>`,
    ).join(''),
  );

  function reset() {
    best0 = best;
    bestStars0 = bestStars;
    stars = 0;
    wildFrom = null;
    balls = [];
    parts = [];
    texts = [];
    stageFree = 0;
    score = 0;
    combo = 0;
    topCombo = 0;
    biggest = -1;
    seen = -1;
    legDirty = true;
    held = randTier();
    next = randTier();
    cool = 0;
    over = false;
    dangerT = 0;
    lastDrop = 0;
    mode = '';
    nextPower = 500;
    powerFrom = 0;
    recent = [];
    pending = {};
    pw = { pop: 0, grow: 0, swap: 0, magnet: 0, shake: 0, wild: 0, undo: 0, blend: 0, party: 0 };
    snap = null;
    blend = null;
    party = null;
    shock = null;
    magnetT = 0;
    hud();
    drawNext();
    setMode('');
  }

  // ---------- audio ----------
  let ac = null,
    master = null; // master: everything the game plays goes through it, at the volume slider's level
  // the slider's 0-100 as a gain: squared, so it feels even to the ear; 80, where it starts, is the game's full level
  const volGain = () => (vol / 80) ** 2;
  function setVol(v) {
    vol = Math.min(100, Math.max(0, Math.round(+v) || 0));
    if (master) master.gain.setTargetAtTime(volGain(), ac.currentTime, 0.02);
  }
  function audio() {
    if (!ac || ac.state === 'closed') {
      try {
        try {
          if (navigator.audioSession) navigator.audioSession.type = 'playback';
        } catch (e) {}
        ac = new (window.AudioContext || window.webkitAudioContext)();
        mus.out = null;
        mus.on = false;
        master = ac.createGain();
        master.gain.value = volGain();
        master.connect(ac.destination);
        ac.onstatechange = () => {
          if (ac.state === 'running') musicSync();
        };
      } catch (e) {}
    }
    if (!ac) return;
    if (ac.state !== 'running') ac.resume().catch(() => {});
    if (!ac.__unlocked) {
      ac.__unlocked = 1;
      try {
        const s = ac.createBufferSource();
        s.buffer = ac.createBuffer(1, 1, 22050);
        s.connect(ac.destination);
        s.start(0);
      } catch (e) {}
    }
  }
  // iOS only lets sound start inside a finished tap, so every tap, click or key gives it another chance
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown'])
    addEventListener(ev, () => audio(), { capture: true, passive: true });
  function tone(f, dur, type, vol, slide) {
    if (muted || !ac) return;
    const t = ac.currentTime,
      o = ac.createOscillator(),
      g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * slide, t + dur * 0.6);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur);
  }
  const sPop = (t, c) => {
    tone(880 - t * 55 + c * 60, 0.22, 'sine', 0.25, 1.7);
    tone(440 - t * 25, 0.12, 'triangle', 0.12, 0.6);
  };
  const sDrop = () => tone(300, 0.12, 'sine', 0.12, 0.5);
  const sBoom = () => {
    tone(160, 0.5, 'sawtooth', 0.12, 0.3);
    tone(90, 0.6, 'sine', 0.3, 0.4);
  };
  const sYay = () =>
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle', 0.12, 1.01), i * 80));
  const sBonk = (v, t) => {
    if (noMerge || time - lastBonk < 0.06) return;
    lastBonk = time;
    tone(240 - t * 12, 0.09, 'sine', Math.min(0.16, v / 3000), 0.55);
  };

  function sWhirr() {
    if (muted || !ac) return;
    const t = ac.currentTime,
      f = ac.createBiquadFilter(),
      g = ac.createGain();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(400, t);
    f.frequency.linearRampToValueAtTime(2200, t + 3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.3);
    g.gain.setValueAtTime(0.09, t + 3);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.6);
    f.connect(g).connect(master);
    for (const d of [0, 7]) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(60 + d, t);
      o.frequency.exponentialRampToValueAtTime(210 + d, t + 3.1);
      o.connect(f);
      o.start(t);
      o.stop(t + 3.7);
    }
  }
  const sParty = () => {
    [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'square', 0.045, 1.02), i * 55));
    setTimeout(() => tone(1568, 0.45, 'triangle', 0.1, 1.4), 300);
  };
  const sFanfare = () => {
    [
      [523, 0],
      [659, 120],
      [784, 240],
      [1046, 360],
      [784, 520],
      [1046, 640],
    ].forEach(([f, d]) => setTimeout(() => tone(f, d > 500 ? 0.35 : 0.16, 'triangle', 0.13, 1.01), d + 700));
  };
  const sWarn = () => {
    tone(700, 0.16, 'square', 0.05, 0.85);
    setTimeout(() => tone(520, 0.3, 'square', 0.05, 0.7), 170);
  };
  const sGurgle = () => {
    for (let i = 0; i < 9; i++)
      setTimeout(() => tone(rnd(140, 300) - i * 8, 0.14, 'sine', 0.16, 0.45), i * 150 + rnd(0, 60));
  };
  // ---------- music: six recorded soundtracks, picked in the Store, each played on a loop ----------
  // It runs through the same audio context as the sound effects (a media element source into mus.out, then master), so it
  // follows the volume slider, wakes with the rest of the sound after an
  // interruption, and isn't cut by the iPhone's silent switch. The files are levelled to the same loudness (-16 LUFS).
  // It plays during a game, paused too (so the volume slider can be heard as it moves), and in the Store so a song
  // can be heard as it's picked; it fades out on game over, while a clip plays and while the page is hidden.
  const mus = { on: false, out: null, el: null, ctx: null, id: '', stop: 0 };
  function musicSync() {
    const tr = skinOf('music'),
      want = vol > 0 && !document.hidden && (page === 'store' || (playing && !over && !clip.open));
    if (want) audio();
    if (!ac) return;
    // a media element can only ever feed one context, so a new context gets a new element
    if (!mus.out || mus.ctx !== ac) {
      if (mus.el) mus.el.pause();
      mus.ctx = ac;
      mus.out = ac.createGain();
      mus.out.gain.value = 0;
      mus.out.connect(master);
      mus.el = new Audio();
      mus.el.loop = true;
      mus.el.preload = 'auto';
      mus.id = '';
      try {
        ac.createMediaElementSource(mus.el).connect(mus.out);
      } catch (e) {}
    }
    if (mus.id !== tr.id) {
      mus.id = tr.id;
      mus.el.src = 'music/' + tr.id + '.mp3';
    }
    clearTimeout(mus.stop);
    mus.on = want;
    if (want && mus.el.paused) mus.el.play().catch(() => {});
    // fade, then pause the file so it picks up where it left off
    if (!want && !mus.el.paused)
      mus.stop = setTimeout(() => {
        if (!mus.on) mus.el.pause();
      }, 500);
    mus.out.gain.cancelScheduledValues(ac.currentTime);
    mus.out.gain.setTargetAtTime(want ? 0.5 : 0, ac.currentTime, want ? 0.25 : 0.08);
  }

  // ---------- layout ----------
  // One grid for everything: five equal columns with 8 px gutters. Column 1 holds the menu, the fruit column (Next, the
  // ladder) and the first power-up; the jar fills columns 2-5 exactly, so every edge lines up. The column width is whatever
  // lets the jar be as big as the screen allows: the width on a phone, the height on a wide screen (where the whole grid
  // then sits centred, grouped round the jar).
  // One height for every box, set by the power-ups: they're what you tap mid-game, with your thumb, often in a hurry, so
  // they get room for a 28px icon, its name and the count badge (62px; 54px on a short screen, still past the 48px a
  // fingertip needs). The menu, the score, the camera and Next all take that height.
  const GU = 8,
    RIM = 14.5,
    FOOT = 18; // gutter; the jar's glass reaches RIM past its walls, and its shadow FOOT below its floor
  // A phone that turns can report its new size late, or in steps (iPhone Safari fires resize before the safe-area edges
  // and sometimes the height have settled), so the layout remembers what it was made for and is redone whenever that
  // changes (fitCheck, every frame); a layout that would leave no room for the jar keeps the last good one and tries again.
  let laidFor = '';
  const fitKey = () => {
    const sa = $('safe').getBoundingClientRect();
    return [innerWidth, innerHeight, window.devicePixelRatio, sa.left, sa.right, sa.top, sa.bottom]
      .map(v => Math.round(v * 10))
      .join();
  };
  function fitCheck() {
    if (fitKey() !== laidFor) layout();
  }
  function layout() {
    const was = [W, H, dpr, S, OX, OY];
    laidFor = fitKey();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    const rs = document.documentElement.style,
      sh = H < 600 ? 54 : 62;
    rs.setProperty('--sh', sh + 'px'); // the power-up height: every box's
    const sa = $('safe').getBoundingClientRect(),
      L0 = sa.left + 12,
      R0 = sa.right - 12;
    // A phone on its side (wider than tall, and short): the jar takes the whole height, between the two panels (see .side)
    const side = W > H && H < 600;
    document.documentElement.classList.toggle('side', side);
    const tr = $('top').getBoundingClientRect(),
      br = $('bar').getBoundingClientRect(),
      need = HEAD + JH + FOOT;
    let C, gw, gx, lx;
    let sideVars = null;
    if (side) {
      const pad = 10,
        gap = 12,
        y0 = sa.top + 10,
        y1 = sa.bottom - 8,
        ah = y1 - y0;
      S = Math.min(ah / need, (ah - sh - GU) / (JH + FOOT));
      const fixed = 4 * pad + 2 * gap + 3 * GU; // panel padding, the gaps either side of the jar, the right panel's gutters
      C = Math.min(sh, (R0 - L0 - fixed - (JW + 2 * RIM) * S) / 5);
      if (C < 44) {
        C = 44;
        S = Math.min(S, (R0 - L0 - fixed - 5 * C) / (JW + 2 * RIM));
      }
      const jw = (JW + 2 * RIM) * S,
        total = fixed + 5 * C + jw,
        x0 = L0 + (R0 - L0 - total) / 2,
        r1 = y0 + pad,
        r2 = r1 + sh + GU,
        lh = y1 - pad - r2,
        rh = (lh - 4 * GU) / 5;
      lx = x0 + pad;
      OX = x0 + 2 * pad + C + gap + RIM * S;
      gx = x0 + 2 * pad + C + gap + jw + gap + pad;
      gw = 4 * C + 3 * GU;
      OY = y1 - (JH + FOOT) * S;
      sideVars = {
        '--plx': x0,
        '--plw': C + 2 * pad,
        '--prx': gx - pad,
        '--prw': gw + 2 * pad,
        '--pt': y0,
        '--ph': ah,
        '--rx': gx,
        '--rw': gw,
        '--r1': r1,
        '--r2': r2,
        '--lh': lh,
        '--rh': rh,
      };
    } else {
      const tb = tr.bottom + GU,
        bb = H - br.top + GU,
        ah = H - tb - bb;
      // as tall as the height allows: the aiming space and the jar, with room above the fill line for Next and its gutter
      const sH = Math.min(ah / need, (ah - sh - GU) / (JH + FOOT));
      const cw = (R0 - L0 - 4 * GU) / 5,
        chh = (sH * (JW + 2 * RIM) - 3 * GU) / 4;
      C = Math.max(44, Math.min(cw, chh));
      gw = 5 * C + 4 * GU;
      gx = lx = L0 + (R0 - L0 - gw) / 2;
      // the jar fills columns 2-5; only on a very short screen is it smaller, centred in them
      S = Math.min((4 * C + 3 * GU) / (JW + 2 * RIM), sH);
      OX = gx + C + GU + (4 * C + 3 * GU - (JW + 2 * RIM) * S) / 2 + RIM * S;
      OY = H - bb - (JH + FOOT) * S;
    } // just above the reward track; spare height goes to the sky above
    if (!(W > 0 && H > 0 && S > 0 && isFinite(OX) && isFinite(OY))) {
      [W, H, dpr, S, OX, OY] = was;
      laidFor = '';
      return;
    } // not settled yet: next frame tries again
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = W * dpr;
      cv.height = H * dpr;
    }
    // the fruit ladder starts level with the jar's fill line; Next sits just above it, beside the fruit you're holding
    let ct = OY - GU - sh,
      ch = OY + (JH + RIM) * S - ct,
      nh = sh;
    if (sideVars) {
      ct = sideVars['--r2'];
      ch = sideVars['--lh'];
      nh = sideVars['--rh'];
      for (const k in sideVars) rs.setProperty(k, sideVars[k] + 'px');
    }
    for (const [k, v] of [
      ['--gx', gx],
      ['--gw', gw],
      ['--lx', lx],
      ['--gc', C],
      ['--ct', ct],
      ['--ch', ch],
      ['--nf', Math.round(Math.min(C - 12, nh - 20))],
      ['--fy', OY + (JH + 8) * S],
    ])
      rs.setProperty(k, v + 'px');
    {
      const f = $('mFill');
      f.style.width = f.style.height = '';
      meter();
    } // the progress fill runs up instead of across on its side
    legDirty = true;
    drawNext();
    trayFit();
    hud();
  }
  // the tray shows what you hold, Blender first; empty slots keep its shape until five columns are filled
  function trayFit() {
    const tr = $('tray'),
      shown = [...tr.querySelectorAll('.pw')].filter(b => !b.hidden).length;
    let slots = tr.querySelectorAll('.slot').length;
    const want = Math.max(0, 5 - shown);
    while (slots < want) {
      tr.insertAdjacentHTML('beforeend', '<div class="slot" aria-hidden="true"></div>');
      slots++;
    }
    while (slots > want) {
      tr.querySelector('.slot').remove();
      slots--;
    }
    tr.classList.toggle('tight', parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gc')) < 56);
    tr.classList.toggle(
      'more',
      tr.scrollWidth > tr.clientWidth + 1 && tr.scrollLeft + tr.clientWidth < tr.scrollWidth - 4,
    );
    tr.classList.toggle('back', tr.scrollLeft > 4);
  }
  addEventListener('resize', layout);
  // after a turn, look again as things settle; fitCheck in every frame catches anything later still
  for (const ev of ['resize', 'orientationchange'])
    addEventListener(ev, () => {
      for (const ms of [100, 300, 800]) setTimeout(fitCheck, ms);
    });
  if (window.visualViewport) visualViewport.addEventListener('resize', fitCheck);

  // ---------- physics: rigid ovals and two-lobed fruit ----------
  // Each fruit is a rigid body that can slide, roll and tip over, made of one or two parts: an oval fruit is one
  // exact ellipse; an apple or a plum is two overlapping circles, so it sits on both lobes and a small fruit can
  // settle into the dip between them. Contacts come from the separating-axis test on each pair of parts' support
  // functions, so what you see is what collides.
  function prep(b) {
    b.c = Math.cos(b.a);
    b.s = Math.sin(b.a);
    const H = SH(b.t),
      Q = H.parts,
      r = b.r;
    if (Q.length === 1 && !Q[0][0] && !Q[0][1]) {
      b.multi = 0;
      b.hx = r * Q[0][2];
      b.hy = r * Q[0][3];
      b.round = Q[0][2] === Q[0][3];
      b.i = 0;
      if (!b.P || b.P[0] !== b) b.P = [b];
    } else {
      b.multi = 1;
      if (!b.P || b.P.o !== b || b.P.length !== Q.length) (b.P = Q.map((q, i) => ({ i }))).o = b;
      b.P.forEach((p, i) => {
        const q = Q[i];
        p.ox = q[0] * r;
        p.oy = q[1] * r;
        p.hx = q[2] * r;
        p.hy = q[3] * r;
        p.round = q[2] === q[3];
      });
      place(b);
    }
    const m = r * r * H.M;
    b.im = 1 / m;
    b.ii = 1 / (m * r * r * H.rho2);
    b.e = r * H.e;
  }
  // a fruit's parts follow its middle and angle; returns the fruit's parts
  function place(b) {
    const P = b.P;
    if (b.multi)
      for (const p of P) {
        p.x = b.x + p.ox * b.c - p.oy * b.s;
        p.y = b.y + p.ox * b.s + p.oy * b.c;
        p.c = b.c;
        p.s = b.s;
      }
    return P;
  }
  // half-width of part b (one oval or circle) measured along unit direction (nx,ny)
  function ext(b, nx, ny) {
    const u = nx * b.c + ny * b.s,
      v = ny * b.c - nx * b.s;
    return Math.sqrt(b.hx * b.hx * u * u + b.hy * b.hy * v * v);
  }
  // the point of part b's outline furthest along (nx,ny), relative to its centre
  function SP(b, nx, ny) {
    const u = nx * b.c + ny * b.s,
      v = ny * b.c - nx * b.s,
      h = Math.sqrt(b.hx * b.hx * u * u + b.hy * b.hy * v * v) || 1,
      px = (b.hx * b.hx * u) / h,
      py = (b.hy * b.hy * v) / h;
    return [px * b.c - py * b.s, px * b.s + py * b.c];
  }
  const topOf = b => {
      let m = 1e9;
      for (const p of place(b)) m = Math.min(m, p.y - ext(p, 0, 1));
      return m;
    },
    inPart = (p, x, y, pad) => {
      const dx = x - p.x,
        dy = y - p.y,
        u = dx * p.c + dy * p.s,
        v = dy * p.c - dx * p.s;
      return (u / (p.hx + pad)) ** 2 + (v / (p.hy + pad)) ** 2 < 1;
    },
    inside = (b, x, y, pad) => place(b).some(p => inPart(p, x, y, pad));
  // overlap of parts a and b (each one ellipse or circle): [nx,ny,depth] with the normal pointing from a to b, or null if apart
  function contact(a, b) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    if (a.round && b.round) {
      const rs = a.hx + b.hx,
        d2 = dx * dx + dy * dy;
      if (d2 >= rs * rs) return null;
      const d = Math.sqrt(d2) || 0.01;
      return [dx / d, dy / d, rs - d];
    }
    const f = th => {
      const c = Math.cos(th),
        s = Math.sin(th);
      return ext(a, c, s) + ext(b, c, s) - dx * c - dy * s;
    };
    const t0 = Math.atan2(dy, dx),
      st = Math.PI / 8;
    let bt = t0,
      bv = f(t0);
    if (bv <= 0) return null;
    for (let k = 1; k <= 4; k++)
      for (const sg of [-1, 1]) {
        const th = t0 + sg * k * st,
          v = f(th);
        if (v <= 0) return null;
        if (v < bv) {
          bv = v;
          bt = th;
        }
      }
    let lo = bt - st,
      hi = bt + st,
      x1 = hi - 0.618034 * (hi - lo),
      x2 = lo + 0.618034 * (hi - lo),
      f1 = f(x1),
      f2 = f(x2);
    for (let i = 0; i < 14; i++) {
      if (f1 < f2) {
        hi = x2;
        x2 = x1;
        f2 = f1;
        x1 = hi - 0.618034 * (hi - lo);
        f1 = f(x1);
      } else {
        lo = x1;
        x1 = x2;
        f1 = f2;
        x2 = lo + 0.618034 * (hi - lo);
        f2 = f(x2);
      }
    }
    const th = (lo + hi) / 2,
      v = f(th);
    return v > 0 ? [Math.cos(th), Math.sin(th), v] : null;
  }
  const WALL = { im: 0, ii: 0, x: 0, y: 0, vx: 0, vy: 0, w: 0 };
  let ROLL = 0.98; // rolling resistance: fruit in contact stop rocking and rolling instead of see-sawing forever
  // Contacts are gathered once per substep, pushed apart, then their impulses are solved together over a few passes
  // (accumulated and clamped), so a fruit wedged between others rests still instead of being spun by friction.
  // Each contact also starts from the impulse it needed last substep (warm start), so tall stacks converge and hold still.
  // Fruit-on-fruit overlap is pushed out gently (40% a substep): a hard shove there makes a squeezed small fruit creep
  // through its neighbours, and with two-lobed fruit about it would then drop into a dip.
  let CT = [],
    WS = new Map();
  function addContact(A, B, nx, ny, pen, px, py, e, mu, corr, key) {
    const ims = A.im + B.im,
      k = (Math.max(0, pen - 0.02) * corr) / ims;
    A.x -= nx * k * A.im;
    A.y -= ny * k * A.im;
    B.x += nx * k * B.im;
    B.y += ny * k * B.im;
    A.touch = B.touch = 1;
    const rax = px - A.x,
      ray = py - A.y,
      rbx = px - B.x,
      rby = py - B.y,
      ran = rax * ny - ray * nx,
      rbn = rbx * ny - rby * nx,
      rat = rax * nx + ray * ny,
      rbt = rbx * nx + rby * ny;
    const vn = (B.vx - B.w * rby - A.vx + A.w * ray) * nx + (B.vy + B.w * rbx - A.vy - A.w * rax) * ny;
    const c = {
      A,
      B,
      nx,
      ny,
      rax,
      ray,
      rbx,
      rby,
      mu,
      key,
      kn: ims + A.ii * ran * ran + B.ii * rbn * rbn,
      kt: ims + A.ii * rat * rat + B.ii * rbt * rbt,
      jn: 0,
      jt: 0,
      tgt: vn < -150 ? -e * vn : 0,
    };
    CT.push(c);
    const old = WS.get(key);
    if (old && !c.tgt) {
      c.jn = old[0] * 0.95;
      c.jt = clamp(old[1] * 0.95, -mu * c.jn, mu * c.jn);
      push(c, nx * c.jn - ny * c.jt, ny * c.jn + nx * c.jt);
    }
    return vn;
  }
  function push(c, jx, jy) {
    const { A, B } = c;
    A.vx -= jx * A.im;
    A.vy -= jy * A.im;
    A.w -= A.ii * (c.rax * jy - c.ray * jx);
    B.vx += jx * B.im;
    B.vy += jy * B.im;
    B.w += B.ii * (c.rbx * jy - c.rby * jx);
  }
  function solveContacts(passes) {
    for (let it = 0; it < passes; it++)
      for (const c of CT) {
        const { A, B, nx, ny } = c;
        let rx = B.vx - B.w * c.rby - A.vx + A.w * c.ray,
          ry = B.vy + B.w * c.rbx - A.vy - A.w * c.rax;
        const jn = Math.max(0, c.jn + (c.tgt - (rx * nx + ry * ny)) / c.kn),
          dn = jn - c.jn;
        c.jn = jn;
        if (dn) push(c, nx * dn, ny * dn);
        rx = B.vx - B.w * c.rby - A.vx + A.w * c.ray;
        ry = B.vy + B.w * c.rbx - A.vy - A.w * c.rax;
        const jt = clamp(c.jt + (ny * rx - nx * ry) / c.kt, -c.mu * jn, c.mu * jn),
          dt = jt - c.jt;
        c.jt = jt;
        if (dt) push(c, -ny * dt, nx * dt);
      }
  }

  function spawn(t, x, y, vx, vy, r0, a) {
    const b = {
      id: uid++,
      t,
      x,
      y,
      vx: vx || 0,
      vy: vy || 0,
      w: 0,
      R: rad(t),
      r: r0 || rad(t),
      a: a == null ? rnd(-0.04, 0.04) : a,
      born: time,
      mood: 'happy',
      moodT: time + 0.7,
      blink: rnd(1, 4),
      hit: 0,
      sqT: -9,
      sqK: 0,
      sqA: 0,
    };
    prep(b);
    balls.push(b);
    if (t > seen) {
      seen = t;
      legDirty = true;
    }
    return b;
  }
  function setTier(b, t) {
    b.t = t;
    b.R = rad(t);
    prep(b);
  }

  function drop() {
    if (over || !playing || cool > 0 || mode || blend || party || lastDrop === 2) return;
    const r = rad(held),
      hx = r * HW(held);
    aimX = clamp(aimX, hx, JW - hx);
    snap = {
      balls: balls.map(b => ({ ...b })),
      score,
      stars,
      held,
      next,
      biggest,
      topCombo,
      nextPower,
      powerFrom,
      pw: { ...pw },
      wildFrom,
      recent: [...recent],
    };
    spawn(held, aimX, -r * HB(held) - 18, 0, 60);
    held = next;
    wildFrom = null;
    next = randTier();
    cool = 0.5;
    sDrop();
    drawNext();
    hud();
    if (lastDrop === 1) {
      lastDrop = 2;
      judgeT = time;
    }
  }

  const SHOUT = { [WM]: ['WATERMELON!', '#4fd067'], [PUMP]: ['PUMPKIN!', '#ff9a3c'] };
  function merge(a, b) {
    a.dead = b.dead = true;
    const t = a.t < 0 ? b.t : a.t;
    const wa = a.R * a.R,
      wb = b.R * b.R,
      x = (a.x * wa + b.x * wb) / (wa + wb),
      y = (a.y * wa + b.y * wb) / (wa + wb);
    combo = time - lastMerge < 1.1 ? combo + 1 : 1;
    if (party) combo = Math.min(combo, PARTY_MAX);
    lastMerge = time;
    topCombo = Math.max(topCombo, combo);
    const base = (((t + 1) * (t + 2)) / 2) * 2;
    let gain = base * combo;
    if (t === MAX) {
      gain = 3000 * combo;
      megaSplash(x, y);
    } else {
      const nt = t + 1;
      // an oval is born lying along the line between its two parents, so it fills the space they left (a sprite's fruit is born upright)
      let ang = 0;
      if (SH(nt).orient) {
        const L = Math.atan2(b.y - a.y, b.x - a.x);
        ang = SH(nt).wide ? L : L - Math.PI / 2;
        ang = ((((ang + Math.PI / 2) % Math.PI) + Math.PI) % Math.PI) - Math.PI / 2;
      }
      const n = spawn(nt, x, y, (a.vx + b.vx) * 0.25, Math.min(a.vy, b.vy) * 0.3 - 60, Math.max(a.r, b.r), ang);
      n.w = (a.w + b.w) * 0.3;
      n.mood = 'happy';
      n.moodT = time + 1;
      n.sqT = time;
      n.sqK = 0.12;
      n.sqA = -Math.PI / 2;
      biggest = Math.max(biggest, nt);
      burst(x, y, T[t][2], 10 + t * 2);
      ring(x, y, T[nt][1], T[nt][2]);
      sPop(t, combo);
      if (t >= 5) shakeAmp = Math.max(shakeAmp, (3 + t) / 2);
      if (SHOUT[nt]) {
        sYay();
        say(x, y - 60, SHOUT[nt][0], 34, SHOUT[nt][1]);
      }
      // the secret: squishing two watermelons together unlocks the Blender
      if (t === WM) unlockBlender('Secret unlocked: Blender!');
    }
    score += gain;
    if (party) party.bump = time;
    else say(x, y, '+' + gain.toLocaleString(), 18 + Math.min(14, t * 2), '#fff');
    if (combo >= 2) {
      texts = texts.filter(x => !x.combo);
      say(
        JW / 2,
        JH * 0.32,
        'Combo ×' + combo + '!',
        26 + Math.min(22, combo * 4),
        ['#ffd93b', '#ff4d6d', '#9be055', '#6a86ff'][combo % 4],
        true,
      );
      texts[texts.length - 1].combo = 1;
    }
    if (!shock && !party) checkPowers(); // during a Mega splash or a Fruit Party, the rewards wait for it to finish
    hud();
  }

  // MEGA SPLASH: two pumpkins burst, and the shockwave bursts every other fruit in the jar as it passes them, each worth
  // what it would make in a smoothie. When it has passed, the prize: a Fruit Party.
  const WAVE = 900; // how fast the shockwave spreads, in jar units a second
  let lastShockPop = 0;
  function megaSplash(x, y) {
    burst(x, y, T[MAX][2], 60, true);
    burst(x, y, '#ffd93b', 40);
    shakeAmp = 22;
    sBoom();
    sYay();
    parts.push(
      { ring: 1, x, y, r: 30, R: 760, c: '#ffd93b', life: 0.8, max: 0.8 },
      { ring: 1, x, y, r: 10, R: 620, c: '#fff', life: 0.65, max: 0.65 },
    );
    announce('MEGA SPLASH!', 44, '#ffd93b', { hold: 2, now: true });
    if (stars < 3) {
      stars++;
      hud();
      flyStar(x, y);
    }
    let end = time + 0.1;
    for (const o of balls) {
      if (o.dead || o.doom) continue;
      o.doom = time + 0.12 + Math.hypot(o.x - x, o.y - y) / WAVE;
      o.mood = 'worry';
      o.moodT = o.doom;
      end = Math.max(end, o.doom);
    }
    shock = shock || { pts: 0, n: 0, end };
    shock.n++;
    shock.end = Math.max(shock.end, end);
  }
  // the star flies from the splash up to its place beside the score, and pops in there with a chime
  const STAR =
    '<svg viewBox="0 0 24 24"><path d="M12 2.4l2.95 6.2 6.75.8-5 4.6 1.35 6.7L12 17.3l-6.05 3.4 1.35-6.7-5-4.6 6.75-.8z" fill="#ffc83d" stroke="#c98200" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  function flyStar(wx, wy) {
    const slot = $('curS').children[stars - 1];
    if (!slot) return;
    slot.classList.add('arr');
    const land = () => {
      slot.classList.remove('arr', 'got');
      void slot.getBoundingClientRect();
      slot.classList.add('got');
      tone(1568, 0.18, 'sine', 0.12, 1.3);
      tone(2093, 0.3, 'triangle', 0.07, 1.2);
    };
    if (reduceMotion) {
      land();
      return;
    }
    const ax = OX + wx * S,
      ay = OY + wy * S,
      b = slot.getBoundingClientRect(),
      dx = b.left + b.width / 2 - ax,
      dy = b.top + b.height / 2 - ay,
      el = document.createElement('div');
    el.className = 'fstar';
    el.innerHTML = STAR;
    el.style.left = ax + 'px';
    el.style.top = ay + 'px';
    document.body.appendChild(el);
    el.animate(
      [
        { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
        {
          transform: `translate(calc(-50% + ${dx * 0.12}px),calc(-50% + ${dy * 0.12 - 50}px)) scale(3.2) rotate(140deg)`,
          opacity: 1,
          offset: 0.32,
        },
        { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.6) rotate(360deg)`, opacity: 1 },
      ],
      { duration: 1150, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' },
    ).onfinish = () => {
      el.remove();
      land();
    };
  }
  function shockTick() {
    let popped = false;
    for (const o of balls) {
      if (!o.doom || o.dead || time < o.doom) continue;
      o.dead = true;
      popped = true;
      const v = o.t < 0 ? 10 : (o.t + 1) * (o.t + 2) * 3;
      shock.pts += v;
      score += v;
      const c = o.t < 0 ? '#fff' : T[o.t][2];
      burst(o.x, o.y, c, 10 + Math.max(0, o.t) * 2);
      ring(o.x, o.y, o.r, '#fff');
      if (time - lastShockPop > 0.045) {
        lastShockPop = time;
        sPop(Math.max(0, o.t), 3);
      }
    }
    if (popped) {
      balls = balls.filter(b => !b.dead);
      hud();
    }
    if (time >= shock.end) {
      const S = shock;
      shock = null;
      if (S.pts) announce('Shockwave +' + S.pts.toLocaleString(), 28, '#fff');
      for (let i = 0; i < S.n; i++) unlockParty('You won a Fruit Party!');
      if (!party) checkPowers();
      hud();
    }
  }

  function scrunch(q, o, vn, ang) {
    const m = (o.r / q.r) ** 1.2;
    if (m <= 0.35) return;
    const k2 = Math.min(0.14, (-vn / 4400) * Math.min(1.4, m));
    q.hit = Math.max(q.hit, time + 0.22 + Math.min(0.25, -vn / 3000));
    if (k2 > q.sqK * 0.6 || time - q.sqT > 0.25) {
      q.sqT = time;
      q.sqK = k2;
      q.sqA = ang;
    }
  }
  // every part of a against every part of b: the first touch merges a matching pair, otherwise each touching
  // pair of parts gets its own contact (each remembered under its own key for the warm start)
  function touchPair(a, b) {
    let first = true;
    const key = (a.id * 65536 + b.id) * 64;
    for (const pa of a.P)
      for (const pb of b.P) {
        place(a);
        place(b);
        const c = contact(pa, pb);
        if (!c) continue;
        if (first) {
          first = false;
          if (!over && !noMerge && !a.doom && !b.doom && ((a.t === b.t && a.t >= 0) || a.t < 0 !== b.t < 0)) {
            merge(a, b);
            return true;
          }
        } // matching fruit merge anywhere, up above the line too
        const [nx, ny, pen] = c,
          sa = SP(pa, nx, ny),
          sb = SP(pb, nx, ny),
          px = (pa.x + sa[0] + pb.x - sb[0]) / 2,
          py = (pa.y + sa[1] + pb.y - sb[1]) / 2;
        const vn = addContact(a, b, nx, ny, pen, px, py, 0.06, 0.4, 0.4, key + pa.i * 8 + pb.i);
        if (vn < -170) {
          const ang = Math.atan2(ny, nx);
          scrunch(a, b, vn, ang);
          scrunch(b, a, vn, ang);
          sBonk(-vn, Math.min(a.t, b.t) < 0 ? 3 : Math.min(a.t, b.t));
        }
      }
    return false;
  }
  function step(h) {
    if (time < magnetT) {
      for (const a of balls) {
        a.mag = null;
        if (a.t < 0) continue;
        let bd = 1e9;
        for (const b of balls) {
          if (b === a || b.t !== a.t) continue;
          const d = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
          if (d < bd) {
            bd = d;
            a.mag = b;
          }
        }
        if (a.mag) {
          const d = Math.sqrt(bd) || 1;
          a.vx += ((a.mag.x - a.x) / d) * 2000 * h;
          a.vy += ((a.mag.y - a.y) / d) * 2000 * h;
        }
      }
    }
    // gravity first, then contacts settle the velocities, then everything moves: resting fruit never sink, so nothing needs shoving back out
    for (const b of balls) {
      if (b.ghost) {
        prep(b);
        continue;
      }
      b.vy += G * h;
      b.vx *= 0.9995;
      b.vy *= 0.9995;
      b.w = clamp(b.w * (b.touch ? ROLL : 0.999), -20, 20);
      b.touch = 0;
      b.r += (b.R - b.r) * Math.min(1, h * 14);
      prep(b);
    }
    const n = balls.length;
    CT = [];
    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (a.dead || a.ghost) continue;
      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (b.dead || b.ghost) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          rs = a.e + b.e;
        if (dx * dx + dy * dy >= rs * rs) continue;
        if (touchPair(a, b)) break;
      }
    }
    // jar walls and floor, part by part (a fruit can rest on more than one of its parts)
    for (const b of balls) {
      if (b.dead || b.ghost) continue;
      for (const p of b.P) {
        place(b);
        const k = -1 - (b.id * 8 + p.i) * 3,
          hw = ext(p, 1, 0);
        if (p.x - hw < 0) {
          const q = SP(p, -1, 0);
          addContact(b, WALL, -1, 0, hw - p.x, p.x + q[0], p.y + q[1], 0.12, 0.35, 1, k);
        }
        if (p.x + hw > JW) {
          const q = SP(p, 1, 0);
          addContact(b, WALL, 1, 0, p.x + hw - JW, p.x + q[0], p.y + q[1], 0.12, 0.35, 1, k - 1);
        }
        const hh = ext(p, 0, 1);
        if (p.y + hh > JH) {
          const q = SP(p, 0, 1),
            vn = addContact(b, WALL, 0, 1, p.y + hh - JH, p.x + q[0], p.y + q[1], 0.08, 0.5, 1, k - 2);
          if (vn < -200) {
            b.hit = time + 0.25 + Math.min(0.2, -vn / 3500);
            b.sqT = time;
            b.sqK = Math.min(0.14, -vn / 4000);
            b.sqA = Math.PI / 2;
            sBonk(-vn, Math.max(0, b.t));
          }
        }
      }
    }
    solveContacts(12);
    WS = new Map();
    for (const c of CT) WS.set(c.key, [c.jn, c.jt]);
    CT = [];
    if (balls.some(b => b.dead)) balls = balls.filter(b => !b.dead);
    for (const b of balls) {
      if (b.ghost) continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.a += b.w * h;
    }
  }

  // the two special power-ups arrive with a flourish at the front of the tray, and are remembered as found
  let specialAt = -9,
    flights = 0;
  function unlock(k, msg, col, size) {
    pw[k]++;
    specialAt = time;
    const el = $(k === 'blend' ? 'blendB' : 'partyB');
    el.hidden = false;
    trayFit();
    $('tray').scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    el.classList.remove('new');
    void el.offsetWidth;
    el.classList.add('new');
    store.set(k === 'blend' ? 'fs_blender' : 'fs_party', true);
    announce(msg, size, col, { after: 0.7, hold: 1.5 });
    hud();
  }
  const unlockBlender = msg => unlock('blend', msg, '#ff9ad0', 24),
    unlockParty = msg => {
      unlock('party', msg, '#ffd93b', 28);
      sFanfare();
    };
  // Blender demo: pack the jar nearly to the top (no two matching fruits touching, so nothing merges) and hand over a Blender
  let demo = false,
    noMerge = false,
    showShapes = false; // showShapes: outline what collides (tests and tuning only)
  // building a demo jar: run the physics on its own for a while, and make sure no two matching fruits touch (or they'd
  // merge the moment play starts) by turning one of each such pair into a fruit none of its neighbours is
  const settle = sec => {
      for (let i = 0; i < sec * 240; i++) step(1 / 240);
    },
    closeTo = (a, b, pad) => Math.hypot(a.x - b.x, a.y - b.y) < a.e + b.e + pad;
  function unmatch(pad, sec, lo = STRAW, hi = COCO) {
    for (let pass = 0; pass < 8; pass++) {
      let fixed = 0;
      for (const a of balls)
        for (const b of balls) {
          if (a === b || a.t !== b.t || a.t > hi || !closeTo(a, b, pad)) continue;
          const near = balls.filter(o => o !== b && closeTo(o, b, 12)).map(o => o.t);
          const alt = [b.t - 1, b.t + 1, b.t - 2, b.t + 2, b.t - 3, b.t + 3].find(
            x => x >= lo && x <= hi && !near.includes(x),
          );
          if (alt != null) {
            setTier(b, alt);
            b.r = b.R;
            prep(b);
            fixed++;
          }
        }
      settle(sec);
      if (!fixed) break;
    }
  }
  function demoStill() {
    for (const b of balls) {
      b.vx = b.vy = b.w = 0;
      b.born = time - 5;
      b.moodT = 0;
      b.hit = 0;
      b.sqT = -9;
    }
  }
  function seedPile() {
    balls = [];
    parts = [];
    texts = [];
    stageFree = 0;
    shock = null;
    snap = null;
    dangerT = 0;
    lastDrop = 0;
    demo = true;
    noMerge = true;
    const top = () => Math.min(JH, ...balls.map(topOf));
    for (let round = 0; round < 5; round++) {
      for (let k = 0; k < 40 && top() > 62; k++) {
        const t = STRAW + Math.floor(Math.random() * (top() < 200 ? 5 : COCO)),
          r = T[t][1],
          hx = r * HW(t);
        spawn(t, rnd(hx, JW - hx), -r * HB(t) - 10, 0, 0, 0, rnd(-0.3, 0.3));
        settle(0.6);
      }
      balls = balls.filter(b => topOf(b) > 8);
      unmatch(4, 0.5);
      if (top() < 90) break;
    }
    settle(1);
    // the last fixes can swap a fruit for a bigger one: keep the pile under the line, with no matching pair touching
    for (let k = 0; k < 6; k++) {
      unmatch(6, 0.4);
      if (top() >= 20) break;
      balls = balls.filter(b => topOf(b) >= 20);
      settle(0.5);
    }
    noMerge = false;
    demoStill();
    biggest = COCO;
  }
  function seedBlenderDemo() {
    seedPile();
    pw.blend = 0;
    unlockBlender('Blender demo: tap the Blender!');
    hud();
  }
  // Fruit Party demo: the same packed jar, full of fruit that would match if only they could meet, and a Fruit Party
  function seedPartyDemo() {
    seedPile();
    pw.party = 0;
    unlockParty('Party demo: tap Fruit Party!');
    hud();
  }
  // Mega Splash demo: a pumpkin with a watermelon resting on it, small fruit tucked down the sides, and a watermelon in
  // your hand. Drop it on the other one: they make a second pumpkin, which lands on the first, two pumpkins burst in a
  // MEGA SPLASH, and its shockwave bursts the small fruit
  function seedMegaDemo() {
    balls = [];
    parts = [];
    texts = [];
    stageFree = 0;
    shock = null;
    snap = null;
    dangerT = 0;
    lastDrop = 0;
    demo = true;
    noMerge = true;
    const hb = t => T[t][1] * HB(t),
      ht = t => T[t][1] * HT(t);
    spawn(PUMP, JW / 2, JH - hb(PUMP), 0, 0, 0, 0);
    settle(1);
    for (let k = 0; k < 8; k++) {
      const t = [LIME, STRAW, BLUE, STRAW][k >> 1],
        hx = T[t][1] * HW(t),
        side = k % 2;
      spawn(t, side ? JW - hx - 1 : hx + 1, JH * 0.3, 0, 0, 0, 0);
      settle(0.4);
    }
    spawn(WM, JW / 2, JH - hb(PUMP) - ht(PUMP) - hb(WM) - 2, 0, 0, 0, 0);
    settle(1.5);
    unmatch(6, 0.5, BLUE, PLUM);
    noMerge = false;
    demoStill();
    held = WM;
    next = randTier();
    wildFrom = null;
    biggest = PUMP;
    drawNext();
    say(JW / 2, JH * 0.1, 'Drop the watermelon!', 26, '#fff', true);
    texts[texts.length - 1].life = texts[texts.length - 1].max = 3;
    hud();
  }
  // Rewards are random, but a power-up given recently is less likely to come straight back: the one just given is a fifth
  // as likely as usual, the one before that half, the one before that 80%, then back to normal. Repeats still happen, less often.
  // Each game starts with no history.
  const RECENT = [0.2, 0.5, 0.8];
  function pickPower() {
    const ks = Object.keys(PNAME),
      w = ks.map(k => {
        const i = recent.lastIndexOf(k);
        return i < 0 ? 1 : (RECENT[recent.length - 1 - i] ?? 1);
      });
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ks.length; i++) {
      r -= w[i];
      if (r < 0) return ks[i];
    }
    return ks[ks.length - 1];
  }
  function checkPowers() {
    const got = [];
    while (score >= nextPower) {
      powerFrom = nextPower;
      nextPower += Math.round(nextPower * 0.45 + 350);
      const k = pickPower();
      recent = [...recent, k].slice(-RECENT.length);
      pw[k]++;
      announce('Bonus: +1 ' + PNAME[k], 24, '#fff');
      got.push(k);
    }
    if (got.length) meterAward(got);
  }
  // ---------- Fruit Party: every matching pair in the jar hops together and squishes, one after another ----------
  // The smallest pair goes first, so each squish can set up the next (two kiwis make an apple, which pairs with the apple
  // already there...), and as they come less than a second apart the combo climbs with every one. It ends when nothing
  // in the jar matches. A party with no pairs to squish isn't used up.
  const PARTY_MAX = 10; // a party's combo tops out here, so it pays two or three Blenders' worth, not more than the Mega splash that won it
  const CONF = ['#ff4d6d', '#ffd93b', '#4fd067', '#4cc9f0', '#a77bff', '#ff9a3c'];
  function partyPair() {
    let best = null;
    for (const a of balls) {
      if (a.t < 0 || a.dead || a.doom || a.ghost) continue;
      for (const b of balls) {
        if (b === a || b.t !== a.t || b.dead || b.doom || b.ghost) continue;
        const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
        if (!best || a.t < best.t || (a.t === best.t && d < best.d)) best = { a, b, t: a.t, d };
      }
    }
    if (!best) return null;
    return best.a.y >= best.b.y ? [best.a, best.b] : [best.b, best.a];
  } // the higher one hops down onto the lower one, which stays put
  function confetti(x, y, n, spread) {
    for (let i = 0; i < n; i++)
      parts.push({
        x: x + rnd(-spread, spread),
        y,
        vx: rnd(-160, 160),
        vy: rnd(-420, -120),
        r: rnd(2.5, 5.5),
        c: CONF[i % CONF.length],
        life: rnd(0.7, 1.3),
        max: 1.3,
      });
  }
  function startParty() {
    audio();
    if (!pw.party || party || blend || over || !playing || paused || shock) return;
    if (!partyPair()) {
      say(JW / 2, JH * 0.5, 'No pairs yet: save it!', 24, '#fff', true);
      return;
    }
    pw.party--;
    clipPower('party');
    snap = null;
    setMode('');
    magnetT = 0;
    party = { n: 0, pts: score, wait: 0.5, hop: null, bump: -9 };
    announce('Fruit Party!', 40, '#ffd93b', { hold: 1.4 });
    sParty();
    confetti(JW / 2, 20, 50, JW / 2 - 20);
    for (const b of balls) {
      b.mood = 'happy';
      b.moodT = time + 1.5;
    }
    hud();
  }
  function updateParty(dt) {
    const P = party;
    if (P.hop) {
      const H = P.hop,
        m = H.m,
        an = H.an;
      if (an.dead || m.dead) {
        m.ghost = false;
        P.hop = null;
        return;
      } // one of the pair went in a Mega splash's shockwave
      H.t += dt;
      const u = Math.min(1, H.t / H.dur),
        e = u * u * (3 - 2 * u);
      m.x = H.x0 + (an.x - H.x0) * e;
      m.y = H.y0 + (an.y - H.y0) * e - H.arc * Math.sin(Math.PI * u);
      m.a += dt * 8 * H.spin;
      if (Math.random() < dt * 45)
        parts.push({
          x: m.x,
          y: m.y,
          vx: rnd(-40, 40),
          vy: rnd(-80, 10),
          r: rnd(2, 3.5),
          c: CONF[(Math.random() * CONF.length) | 0],
          life: 0.45,
          max: 0.45,
        });
      if (u >= 1) {
        m.ghost = false;
        m.x = an.x;
        m.y = an.y;
        merge(an, m);
        P.n++;
        P.hop = null;
        P.wait = Math.max(0.08, 0.28 - P.n * 0.012);
        confetti(an.x, an.y, 10, an.r * 0.5);
      }
      return;
    }
    P.wait -= dt;
    if (P.wait > 0) return;
    const pr = partyPair();
    if (!pr || P.n >= 120) {
      endParty();
      return;
    }
    const [an, m] = pr,
      d = Math.hypot(an.x - m.x, an.y - m.y);
    m.ghost = true;
    m.vx = m.vy = m.w = 0;
    m.mood = an.mood = 'happy';
    m.moodT = an.moodT = time + 1;
    tone(620 + Math.min(12, P.n) * 40, 0.1, 'triangle', 0.08, 1.6);
    balls = balls.filter(b => b !== m);
    balls.push(m); // drawn on top while it hops
    P.hop = {
      m,
      an,
      t: 0,
      dur: clamp(d / 900, 0.2, 0.42),
      x0: m.x,
      y0: m.y,
      arc: 28 + d * 0.22,
      spin: m.x < an.x ? 1 : -1,
    };
  }
  function endParty() {
    const P = party;
    party = null;
    if (demo) {
      endDemo();
      return;
    }
    const got = score - P.pts;
    if (got) announce('Party over! +' + got.toLocaleString(), 30, '#ffd93b', { hold: 1.6 });
    if (!shock) checkPowers();
    hud();
  }

  // ---------- blender: a 3D whirlpool seen from the side ----------
  const SW = 3.2,
    HOLD = 3.8,
    DRAIN = 5.4,
    CX = JW / 2;
  function startBlend() {
    audio();
    if (!pw.blend || blend || party || shock || over || !playing || paused) return;
    // your biggest fruit is kept safe: it rides out the whirl in a bubble above the smoothie, then drops back in, so a
    // Blender never costs you the big fruit you're building towards a Mega splash
    const keep = balls
        .filter(b => b.t >= 0)
        .reduce((k, b) => (!k || b.t > k.t || (b.t === k.t && b.y > k.y) ? b : k), null),
      go = balls.filter(b => b !== keep);
    if (!go.length) {
      say(JW / 2, JH * 0.5, 'Nothing to blend yet!', 24, '#fff', true);
      return;
    }
    balls = go;
    pw.blend--;
    clipPower('blend');
    snap = null;
    lastDrop = 0;
    dangerT = 0;
    setMode('');
    let A = 0,
      rgb = [0, 0, 0],
      pts = 0;
    const cols = [];
    balls.forEach((b, i) => {
      b.order = i;
    });
    for (const b of balls) {
      const a = b.r * b.r,
        c = b.t < 0 ? '#ff7ab0' : T[b.t][2];
      A += a;
      [1, 3, 5].forEach((i, j) => (rgb[j] += parseInt(c.slice(i, i + 2), 16) * a));
      pts += b.t < 0 ? 10 : (b.t + 1) * (b.t + 2) * 3;
      if (b.t >= 0 && !cols.includes(LIGHT[b.t])) cols.push(LIGHT[b.t]);
      b.pa = (b.order / balls.length) * Math.PI * 2 + rnd(-0.3, 0.3);
      b.lift = 0.25 + ((b.order * 0.618) % 1) * 0.7;
      b.pr = clamp(Math.abs(b.x - CX) + 20, 20, CX - b.r);
      b.py = b.y;
      b.r0 = b.r;
      b.depth = 0;
      b.dizzy = true;
    }
    const [r_, g_, b_] = rgb.map(x => x / A / 255),
      mx = Math.max(r_, g_, b_),
      mn = Math.min(r_, g_, b_),
      dd = mx - mn;
    let hue = 0;
    if (dd > 0) {
      hue = mx === r_ ? ((g_ - b_) / dd + 6) % 6 : mx === g_ ? (b_ - r_) / dd + 2 : (r_ - g_) / dd + 4;
      hue *= 60;
    }
    if (dd < 0.08) hue = 340;
    blend = {
      t: 0,
      spin: 0,
      vd: 0,
      L: 0,
      pts,
      done: false,
      col: `hsl(${hue | 0} 92% 60%)`,
      lite: `hsl(${hue | 0} 100% 80%)`,
      deep: `hsl(${hue | 0} 75% 42%)`,
      cols: cols.length ? cols : ['#fff'],
      maxL: clamp(((Math.PI * A) / JW) * 1.3, 240, JH * 0.72),
      w: 0,
    };
    if (keep) {
      const m = BIG(keep.t),
        rk = Math.min(keep.r, 54 / m);
      keep.mood = 'happy';
      keep.moodT = time + 99;
      keep.sqT = -9;
      blend.keep = { b: keep, x0: keep.x, y0: keep.y, r0: keep.r, a0: keep.a, rk, ky: rk * m + 20, al: 0 };
    }
    sWhirr();
    hud();
  }
  function updateBlend(dt) {
    const B = blend;
    B.t += dt;
    const t = B.t,
      e = Math.min(1, t / SW);
    // the kept fruit floats up to the top of the jar in its bubble, shrinking to fit, and bobs there
    if (B.keep) {
      const K = B.keep,
        b = K.b,
        u = ss(0, 0.75, t);
      K.al = u;
      b.x = K.x0 + (CX - K.x0) * u;
      b.y = K.y0 + (K.ky - K.y0) * u + Math.sin(t * 2.4) * 4 * u;
      b.r = K.r0 + (K.rk - K.r0) * u;
      b.a = K.a0 * (1 - u) + Math.sin(t * 1.7) * 0.12 * u;
    }
    // angular speed: spin-up, full whirl, coast while holding, then the drain spins hardest
    B.w = t < SW ? 0.6 + e ** 1.6 * 15 : t < HOLD ? 9 : 9 + ss(HOLD, DRAIN, t) * 8;
    B.spin += B.w * dt;
    if (t < SW) {
      B.L = B.maxL * ss(0.04, 0.55, e);
      B.vd = Math.min(B.L * 0.6, ss(0.2, 1, e) * 150);
      shakeAmp = Math.max(shakeAmp, 1 + e * 5);
      // first the fruit are flung up and out into a wide spinning column, then they spiral down the funnel
      const shrink = 1 - ss(0.62, 1, e),
        bottom = JH - 50,
        lift = e < 0.42;
      for (const b of balls) {
        b.pa += B.w * dt * (1 + 30 / (b.pr + 30));
        const ty = lift ? JH - b.lift * B.maxL * 1.05 : bottom;
        b.py += (ty - b.py) * Math.min(1, dt * (lift ? 3.2 : 0.8 + e * 3));
        const wide = CX - b.r0 * 0.55 - 6,
          fr = lift
            ? wide * (0.75 + b.lift * 0.3)
            : clamp(20 + (JH - b.py) * 0.6, 20, wide) * (1 - ss(0.45, 1, e) * 0.55);
        b.pr += (fr - b.pr) * Math.min(1, dt * (lift ? 3 : 2.2));
        b.depth = Math.sin(b.pa);
        const sc = 1 + b.depth * 0.22;
        b.r = Math.max(0.5, b.r0 * sc * shrink);
        b.a += B.w * dt * 1.6;
        b.x = clamp(CX + Math.cos(b.pa) * b.pr, b.r, JW - b.r);
        b.y = clamp(b.py + b.depth * b.pr * 0.18, -80, JH - b.r);
        if (b.depth > 0 && Math.random() < dt * 14) {
          const v = B.w * b.pr * 0.5;
          parts.push({
            x: b.x,
            y: b.y,
            vx: -Math.sin(b.pa) * v + rnd(-40, 40),
            vy: rnd(-320, -120),
            r: rnd(2, 6) * (b.r0 / 40 + 0.5),
            c: b.t < 0 ? '#fff' : T[b.t][2],
            life: rnd(0.35, 0.7),
            max: 0.7,
          });
        }
      }
    } else if (!B.done) {
      B.done = true;
      balls = [];
      score += B.pts;
      checkPowers();
      hud();
      sYay();
      const K = B.keep;
      say(
        JW / 2,
        K ? Math.max(JH - B.maxL - 50, K.ky + K.rk * BIG(K.b.t) + 40) : JH - B.maxL - 50,
        'Smoothie! +' + B.pts.toLocaleString(),
        34,
        '#fff',
        true,
      );
      for (let k = 0; k < 34; k++)
        parts.push({
          x: CX + rnd(-60, 60),
          y: JH - B.maxL + B.vd * 0.6,
          vx: rnd(-160, 160),
          vy: rnd(-480, -180),
          r: rnd(3, 8),
          c: k % 3 ? B.lite : '#fff',
          life: rnd(0.6, 1.1),
          max: 1.1,
        });
    } else if (t < HOLD) {
      B.vd = Math.min(B.L * 0.7, 120 + Math.sin(t * 9) * 10);
      shakeAmp = Math.max(shakeAmp, 2);
    } else if (t < DRAIN) {
      const k = (t - HOLD) / (DRAIN - HOLD);
      if (!B.gurgled) {
        B.gurgled = 1;
        sGurgle();
      }
      B.L = B.maxL * (1 - ss(0, 1, k));
      B.vd = Math.min(B.L * 0.85, 120 + k * 80);
    } else {
      const K = B.keep;
      blend = null;
      cool = 0;
      dangerT = 0;
      lastDrop = 0;
      // the bubble pops and the kept fruit drops back into the clean jar, growing back to its size on the way down
      if (K) {
        const b = K.b;
        b.vx = 0;
        b.vy = -40;
        b.w = 0;
        b.born = time;
        b.moodT = time + 1.2;
        prep(b);
        balls.push(b);
        ring(b.x, b.y, K.rk * 1.5, '#fff');
        burst(b.x, b.y, '#fff', 14);
        tone(1250, 0.14, 'sine', 0.12, 0.6);
      }
      if (demo) endDemo();
      else
        say(
          JW / 2,
          JH * 0.55,
          K ? 'Your ' + T[K.b.t][0].toLowerCase() + ' is safe!' : 'Squeaky clean!',
          26,
          '#fff',
          true,
        );
    }
  }
  function endDemo() {
    demo = false;
    reset();
    say(JW / 2, JH * 0.5, 'Demo over. Now it counts!', 26, '#fff', true);
  }
  // the fruit the Blender keeps, in its bubble
  function drawKeep(K) {
    const b = K.b,
      R = b.r * BIG(b.t) + 9;
    drawBall(b);
    ctx.save();
    ctx.globalAlpha = K.al;
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(b.x, b.y, R, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.ellipse(b.x - R * 0.45, b.y - R * 0.52, R * 0.2, R * 0.09, -0.65, 0, 7);
    ctx.fill();
    ctx.restore();
  }
  function surfY(x, B) {
    const y0 = JH - B.L,
      u = (x - CX) / (48 + B.vd * 0.25);
    return (
      y0 +
      B.vd * Math.exp(-u * u) +
      Math.sin(x * 0.045 + B.spin * 0.7) * 4 * (1 - B.vd / 200) +
      Math.sin(x * 0.025 - time * 5) * 3
    );
  }
  function drawSmoothie(g) {
    const B = blend;
    if (!B) return;
    if (B.L > 0.5) {
      const y0 = JH - B.L;
      g.save();
      g.beginPath();
      g.roundRect(0, -12, JW, JH + 12, [4, 4, 26, 26]);
      g.clip();
      g.beginPath();
      g.moveTo(0, JH + 20);
      for (let x = 0; x <= JW; x += 6) g.lineTo(x, surfY(x, B));
      g.lineTo(JW, JH + 20);
      g.closePath();
      const gr = g.createLinearGradient(0, y0, 0, JH);
      gr.addColorStop(0, B.lite);
      gr.addColorStop(1, B.col);
      g.globalAlpha = 0.95;
      g.fillStyle = gr;
      g.fill();
      g.globalAlpha = 1;
      g.clip();
      // shading: the liquid's rounded sides and the dark throat of the vortex
      const sg = g.createLinearGradient(0, 0, JW, 0);
      sg.addColorStop(0, 'rgba(0,0,0,.1)');
      sg.addColorStop(0.25, 'rgba(0,0,0,0)');
      sg.addColorStop(0.75, 'rgba(0,0,0,0)');
      sg.addColorStop(1, 'rgba(0,0,0,.1)');
      g.fillStyle = sg;
      g.fillRect(0, y0 - B.vd, JW, JH);
      const th = g.createRadialGradient(CX, y0 + B.vd, 4, CX, y0 + B.vd, 40 + B.vd * 0.6);
      th.addColorStop(0, B.deep);
      th.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.55;
      g.fillStyle = th;
      g.fillRect(0, y0 - 20, JW, B.vd + 120);
      g.globalAlpha = 1;
      // helical bands wrapping the rotating liquid: only the front half shows, brightest at the middle
      const N = 8,
        half = CX - 6;
      g.lineCap = 'round';
      for (let i = 0; i < N; i++) {
        const col = i % 2 ? '#fff' : B.cols[(i >> 1) % B.cols.length];
        g.strokeStyle = col;
        for (let y = y0 - 6; y < JH; y += 10) {
          const ph = B.spin + (i * Math.PI * 2) / N + (y - y0) * 0.02,
            c = Math.cos(ph);
          if (c <= 0.05) continue;
          const ph2 = ph + 0.2,
            x1 = CX + Math.sin(ph) * half,
            x2 = CX + Math.sin(ph2) * half;
          g.globalAlpha = c * c * (i % 2 ? 0.38 : 0.3);
          g.lineWidth = 2 + c * 5;
          g.beginPath();
          g.moveTo(x1, y);
          g.lineTo(x2, y + 10);
          g.stroke();
        }
      }
      // spiral arms on the surface, seen at an angle, sucked into the throat
      g.lineWidth = 4;
      g.strokeStyle = '#fff';
      for (let k = 0; k < 3; k++) {
        g.globalAlpha = 0.55;
        g.beginPath();
        for (let s2 = 0; s2 <= 1; s2 += 0.04) {
          const a = B.spin * 1.25 + k * 2.094 + s2 * 5,
            rr = 6 + s2 * (half - 10),
            px = CX + Math.cos(a) * rr;
          g.lineTo(px, surfY(px, B) - Math.sin(a) * rr * 0.12 + 3);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(255,255,255,.5)';
      for (let k = 0; k < 18; k++) {
        const by = JH - ((time * 80 + k * 53) % Math.max(1, B.L)),
          bx = CX + Math.sin(B.spin * 0.8 + k * 2.3) * (half - 10) * (0.3 + (k % 5) * 0.15);
        g.beginPath();
        g.arc(bx, by, 2 + (k % 4), 0, 7);
        g.fill();
      }
      g.restore();
    }
    g.save();
    g.translate(CX, JH - 14);
    g.fillStyle = 'rgba(154,163,184,.95)';
    for (let k = 0; k < 2; k++) {
      const a = B.spin * 2.6 + k * Math.PI,
        c = Math.cos(a);
      g.beginPath();
      g.ellipse(c * 28, Math.sin(a) * 4, Math.abs(c) * 28 + 3, 6, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = '#1d2b4f';
    g.beginPath();
    g.arc(0, 0, 9, 0, 7);
    g.fill();
    g.fillStyle = '#ffd93b';
    g.beginPath();
    g.arc(0, 0, 3.5, 0, 7);
    g.fill();
    g.restore();
  }

  // ---------- undo ----------
  function undo() {
    audio();
    if (!snap || !pw.undo || blend || party || !playing || paused) return;
    const u = pw.undo - 1,
      sn = snap;
    snap = null;
    balls = sn.balls.map(b => ({
      ...b,
      P: null,
      hit: 0,
      sqT: time,
      sqK: 0.12,
      sqA: -Math.PI / 2,
      mood: 'happy',
      moodT: time + 0.7,
    }));
    balls.forEach(prep);
    ({ score, held, next, biggest, topCombo, nextPower, powerFrom } = sn);
    stars = sn.stars || 0;
    recent = [...(sn.recent || [])];
    wildFrom = sn.wildFrom ?? null;
    pw = { ...sn.pw, undo: u };
    pending = {};
    combo = 0;
    parts = [];
    texts = [];
    stageFree = 0;
    shock = null;
    dangerT = 0;
    lastDrop = 0;
    cool = 0.25;
    magnetT = 0;
    clipPower('undo');
    say(JW / 2, JH * 0.4, 'Undo!', 36, '#ffe14a', true);
    tone(900, 0.35, 'sine', 0.15, 0.35);
    tone(1300, 0.25, 'triangle', 0.06, 0.4);
    if (over) {
      over = false;
      $('over').hidden = true;
      musicSync();
    }
    setMode('');
    drawNext();
    hud();
  }

  // ---------- effects ----------
  function burst(x, y, col, n, big) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 7),
        s = rnd(80, big ? 700 : 340);
      parts.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 120,
        r: rnd(2, big ? 9 : 5),
        c: Math.random() < 0.3 ? '#fff' : col,
        life: rnd(0.5, 1),
        max: 1,
      });
    }
  }
  function ring(x, y, r, c) {
    parts.push({ ring: 1, x, y, r: r * 0.6, R: r * 1.5, c, life: 0.35, max: 0.35 });
  }
  // Big announcements take turns in the middle of the jar, so they never land on top of one another: each waits for the
  // one before it to have its moment. hold: how long it shows; after: the least it waits (to let something else show first);
  // now: it can't wait (a Mega splash), so it takes the stage at once and everything still waiting moves back behind it.
  let stageFree = 0;
  function announce(txt, size, col, { hold = 1.3, after = 0, now = false } = {}) {
    if (now) {
      const d = hold * 0.8;
      for (const t of texts) if (t.wait > 0) t.wait += d;
      stageFree = Math.max(stageFree, time) + d;
    }
    const w = now ? 0 : Math.max(after, stageFree - time);
    if (!now) stageFree = time + w + hold * 0.8;
    texts.push({ x: JW / 2, y: JH * 0.5, txt, size, col, life: hold, max: hold, center: true, wait: w, stage: 1 });
    if (!w) onStage(texts[texts.length - 1]);
  }
  function onStage(t) {
    texts = texts.filter(o => o === t || !o.center || o.wait > 0 || Math.abs(o.y - t.y) > 45);
  }
  function say(x, y, txt, size, col, center) {
    if (center) texts = texts.filter(t => !t.center || t.wait > 0 || Math.abs(t.y - y) > 45);
    texts.push({ x, y, txt, size, col, life: center ? 1.3 : 0.9, max: center ? 1.3 : 0.9, center });
  }

  // ---------- drawing ----------
  // the outline of two overlapping circles side by side: centres at (±lr,0), radius lk
  function lobePath(g, lr, lk) {
    const b = Math.atan2(Math.sqrt(Math.max(0, lk * lk - lr * lr)), lr);
    g.arc(lr, 0, lk, b - Math.PI, Math.PI - b);
    g.arc(-lr, 0, lk, b, 2 * Math.PI - b);
    g.closePath();
  }
  // outline of a fruit's body: a two-lobed fruit at its true size, the rest drawn round in a space that fruit() then stretches into the oval
  function bodyPath(g, t, r) {
    g.beginPath();
    if (LOBE[t]) {
      lobePath(g, LOBE[t][0] * r, LOBE[t][1] * r);
      return;
    }
    if (t === STRAW) {
      g.moveTo(0, -r * 0.88);
      g.bezierCurveTo(r * 0.55, -r * 1.04, r * 1.04, -r * 0.7, r * 0.99, -r * 0.08);
      g.bezierCurveTo(r * 0.94, r * 0.46, r * 0.42, r * 0.97, 0, r);
      g.bezierCurveTo(-r * 0.42, r * 0.97, -r * 0.94, r * 0.46, -r * 0.99, -r * 0.08);
      g.bezierCurveTo(-r * 1.04, -r * 0.7, -r * 0.55, -r * 1.04, 0, -r * 0.88);
      g.closePath();
      return;
    }
    if (t === PUMP) {
      for (let k = 0; k <= 72; k++) {
        const q = (k / 72) * Math.PI * 2,
          x = Math.cos(q) * r;
        let y = Math.sin(q) * r;
        y +=
          r * 0.1 * Math.exp(-(((q - Math.PI * 1.5) / 0.32) ** 2)) -
          r * 0.05 * Math.exp(-(((q - Math.PI * 0.5) / 0.3) ** 2)); // pumpkin: dimple under the stem
        k ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
      return;
    }
    g.arc(0, 0, r, 0, 7);
  }
  // Dragon fruit: eight big leafy scales (bracts) lying flat on the skin, layered like a rosebud: the same pink as the
  // skin, outlined by a thin pale edge, turning yellow-green only at the tips, which close into a bud on top.
  // One bract is drawn in unit space (base at y=.35, tip at y=-.65) and stretched from its base to its tip.
  function bractPath(g, open) {
    g.beginPath();
    g.moveTo(-0.5, 0.35);
    g.bezierCurveTo(-0.62, -0.02, -0.3, -0.34, 0.12, -0.65);
    g.bezierCurveTo(0.02, -0.3, 0.62, -0.04, 0.5, 0.35);
    if (!open) {
      g.quadraticCurveTo(0, 0.52, -0.5, 0.35);
      g.closePath();
    }
  }
  const BRACTS = [
    // base x,y -> tip x,y (in fruit radii), width, which way the tip curls
    [0, -0.6, 0, -1.2, 0.36, 1],
    [-0.25, -0.5, -0.16, -1.12, 0.42, -1],
    [0.25, -0.5, 0.16, -1.12, 0.42, 1], // the closed bud on top
    [-0.5, 0.05, -0.95, -0.62, 0.5, -1],
    [0.5, 0.05, 0.95, -0.62, 0.5, 1], // a big pair on the sides
    [-0.12, 0.82, 0.22, -0.62, 0.66, 1], // a big one behind the face, leaning, its tip above the eyes
    [-0.42, 0.78, -1, 0.12, 0.46, 1],
    [0.42, 0.78, 1, 0.12, 0.46, -1],
  ] // a lower pair, tips curling in
    .sort((p, q) => p[1] + p[3] - (q[1] + q[3])); // drawn top to bottom: like real scales, each lower one overlaps the ones above it
  function dragonBracts(g, r) {
    const gr = g.createLinearGradient(0, 0.35, 0, -0.65);
    gr.addColorStop(0, '#e3308a');
    gr.addColorStop(0.55, '#f45ea8');
    gr.addColorStop(0.8, '#d6e56a');
    gr.addColorStop(1, '#74ba3e');
    for (const [bx, by, tx, ty, w, c] of BRACTS) {
      const dx = (tx - bx) * r,
        dy = (ty - by) * r,
        L = Math.hypot(dx, dy);
      g.save();
      g.translate(bx * r + dx * 0.35, by * r + dy * 0.35);
      g.rotate(Math.atan2(dy, dx) + Math.PI / 2);
      g.scale(w * r * c, L);
      g.fillStyle = gr;
      bractPath(g);
      g.fill();
      bractPath(g, true);
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(105,0,48,.3)';
      g.lineWidth = 0.09;
      g.stroke();
      g.strokeStyle = 'rgba(255,226,238,.9)';
      g.lineWidth = 0.035;
      g.stroke();
      g.restore();
    }
  }
  const INK = T.map((f, i) => ([BLUE, PLUM, KIWI, APPLE, DRAGON, COCO, WM, PUMP].includes(i) ? '#14080e' : '#3a1d2b'));
  // A leaf from its base at (x,y), pointing along angle rot; bend curls the tip toward the leaf's own right side.
  // Pointed at the tip, shaded light to dark across, with a midrib and side veins. tone: [light, dark] greens.
  const LEAF = ['#72d562', '#2a8f3c'],
    LEAF2 = ['#3f9e48', '#1c6a2d'];
  function leaf(g, x, y, len, wid, rot, bend, tone) {
    tone = tone || LEAF;
    const b = (bend || 0) * len;
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    const gr = g.createLinearGradient(0, -wid, 0, wid);
    gr.addColorStop(0, tone[0]);
    gr.addColorStop(1, tone[1]);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.28, -wid * 1.3, len * 0.72, b * 0.5 - wid * 1.05, len, b);
    g.bezierCurveTo(len * 0.72, b * 0.5 + wid * 1.05, len * 0.28, wid * 1.3, 0, 0);
    g.fill();
    g.strokeStyle = 'rgba(15,75,30,.5)';
    g.lineCap = 'round';
    g.lineWidth = Math.max(0.6, wid * 0.15);
    g.beginPath();
    g.moveTo(len * 0.04, 0);
    g.bezierCurveTo(len * 0.3, 0, len * 0.7, b * 0.5, len * 0.9, b * 0.88);
    g.stroke();
    g.lineWidth = Math.max(0.45, wid * 0.08);
    g.beginPath();
    for (const f of [0.3, 0.5, 0.7]) {
      const vx = len * f,
        vy = b * (1.5 * f * f - 0.5 * f * f * f);
      g.moveTo(vx, vy);
      g.lineTo(vx + len * 0.14, vy - wid * 0.62);
      g.moveTo(vx, vy);
      g.lineTo(vx + len * 0.14, vy + wid * 0.62);
    }
    g.stroke();
    g.restore();
  }
  // a short woody stem from (x,y) curving up to (x2,y2)
  function stem(g, x, y, x2, y2, w) {
    g.strokeStyle = '#6b4a2a';
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x, y2, x2, y2);
    g.stroke();
  }
  function fruit(g, t, r, mood, blink, lx, ly) {
    g.lineWidth = Math.max(1.5, r * 0.07);
    if (t < 0) {
      const cg = g.createConicGradient ? g.createConicGradient(time * 2, 0, 0) : null;
      if (cg) {
        ['#ff4d6d', '#ffa23a', '#ffe14a', '#4fd067', '#4cc9f0', '#a77bff', '#ff4d6d'].forEach((c, i) =>
          cg.addColorStop(i / 6, c),
        );
      }
      g.fillStyle = cg || '#ffcd45';
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath();
      g.arc(0, 0, r * 0.62, 0, 7);
      g.fill();
      face(g, r, 'happy', blink, lx, ly, '#2b1420');
      return;
    }
    // a sprite style: the fruit's picture, its middle on the body's middle, and the face on top
    if (sheet) {
      const F = style.fruit[t],
        k = r / F.px,
        [x0, y0, w0, h0] = F.src,
        sm = g.imageSmoothingEnabled;
      if (style.pixel) g.imageSmoothingEnabled = false;
      g.drawImage(sheet, x0, y0, w0, h0, -F.at[0] * k, -F.at[1] * k, w0 * k, h0 * k);
      g.imageSmoothingEnabled = sm;
      g.save();
      g.translate(F.face[0] * r, F.face[1] * r);
      face(g, F.face[2] * r * 0.92, mood, blink, lx, ly, INK[t], t);
      g.restore();
      return;
    }
    const [, , c, d, sx, sy] = T[t],
      L = LOBE[t],
      hx = r * sx,
      hy = r * sy,
      nt = L ? -r * Math.sqrt(L[1] ** 2 - L[0] ** 2) : -hy; // nt: top of the dip between two lobes
    // things behind the body: the pineapple's crown, a fan of long pointed leaves, darker ones at the back
    if (t === PINE) {
      const by = -hy * 0.8;
      for (const [a, l, bk] of [
        [-2.5, 0.46, 1],
        [-0.64, 0.46, 1],
        [-2.12, 0.62, 1],
        [-1.02, 0.62, 1],
        [-1.84, 0.72, 0],
        [-1.3, 0.72, 0],
        [-1.57, 0.8, 0],
      ])
        leaf(
          g,
          (a + 1.57) * r * 0.1,
          by,
          r * l,
          r * 0.1,
          a,
          a < -1.6 ? -0.12 : a > -1.54 ? 0.12 : 0,
          bk ? LEAF2 : ['#62c95a', '#258a3a'],
        );
    }
    // the body: a two-lobed fruit at true size, the rest stretched into its oval
    g.save();
    if (!L) g.scale(sx, sy);
    const gr = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * (L ? sx : 1));
    gr.addColorStop(0, LIGHT[t]);
    gr.addColorStop(0.6, c);
    gr.addColorStop(1, d);
    g.fillStyle = gr;
    bodyPath(g, t, r);
    g.fill();
    g.save();
    bodyPath(g, t, r);
    g.clip();
    if (t === WM) {
      g.strokeStyle = '#17652a';
      g.lineWidth = r * 0.14;
      g.lineCap = 'round';
      for (let k = -3; k <= 3; k++) {
        if (!k) continue;
        g.beginPath();
        g.moveTo(-r * 1.05, 0);
        for (let x = -r; x <= r; x += r / 9) {
          const w = Math.sqrt(Math.max(0, 1 - (x / r) ** 2));
          g.lineTo(x, k * r * 0.27 * w + ((((x / r) * 9) | 0) % 2 ? r * 0.035 : -r * 0.035) * w);
        }
        g.lineTo(r * 1.05, 0);
        g.stroke();
      }
    }
    if (t === PINE) {
      g.strokeStyle = 'rgba(150,85,0,.35)';
      g.lineWidth = r * 0.045;
      for (let k = -4; k <= 4; k++) {
        g.beginPath();
        g.moveTo(k * r * 0.4 - r, -r);
        g.lineTo(k * r * 0.4 + r, r);
        g.moveTo(k * r * 0.4 + r, -r);
        g.lineTo(k * r * 0.4 - r, r);
        g.stroke();
      }
    }
    if (t === STRAW) {
      g.fillStyle = '#fff3a0';
      for (let k = 0; k < 14; k++) {
        const q = k * 2.4,
          m = 0.3 + (k % 3) * 0.2;
        g.beginPath();
        g.ellipse(Math.cos(q) * r * m, Math.sin(q) * r * m * 0.9 + r * 0.12, r * 0.035, r * 0.06, q, 0, 7);
        g.fill();
      }
    }
    if (t === COCO) {
      g.fillStyle = 'rgba(255,220,180,.2)';
      for (let k = 0; k < 30; k++) {
        const q = k * 1.7,
          m = ((k % 5) / 5) * 0.9;
        g.save();
        g.translate(Math.cos(q) * r * m, Math.sin(q) * r * m);
        g.rotate(q);
        g.fillRect(0, 0, r * 0.1, r * 0.022);
        g.restore();
      }
    }
    if (t === LIME) {
      g.fillStyle = 'rgba(40,90,0,.18)';
      for (let k = 0; k < 18; k++) {
        const q = k * 2.2,
          m = 0.3 + (k % 4) * 0.18;
        g.beginPath();
        g.arc(Math.cos(q) * r * m, Math.sin(q) * r * m, r * 0.025, 0, 7);
        g.fill();
      }
    }
    if (t === ORANGE) {
      g.fillStyle = 'rgba(170,70,0,.2)';
      for (let k = 0; k < 20; k++) {
        const q = k * 2.2,
          m = 0.3 + (k % 4) * 0.18;
        g.beginPath();
        g.arc(Math.cos(q) * r * m, Math.sin(q) * r * m, r * 0.025, 0, 7);
        g.fill();
      }
    }
    // plum: the crease where its two lobes meet, and a pale waxy bloom
    if (t === PLUM) {
      g.strokeStyle = 'rgba(60,20,120,.42)';
      g.lineWidth = r * 0.05;
      g.beginPath();
      g.moveTo(0, nt);
      g.quadraticCurveTo(r * 0.12, 0, 0, -nt);
      g.stroke();
      g.fillStyle = 'rgba(220,210,255,.22)';
      g.beginPath();
      g.ellipse(r * 0.4, r * 0.32, r * 0.42, r * 0.3, 0.4, 0, 7);
      g.fill();
    }
    // apple: a shadowy hollow round the stem and a few pale freckles
    if (t === APPLE) {
      g.fillStyle = 'rgba(60,0,10,.32)';
      g.beginPath();
      g.ellipse(0, nt + r * 0.04, r * 0.2, r * 0.08, 0, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,215,190,.28)';
      for (let k = 0; k < 16; k++) {
        const q = k * 2.4,
          m = 0.35 + (k % 4) * 0.17;
        g.beginPath();
        g.arc(Math.cos(q) * r * m * 1.15, Math.sin(q) * r * m * 0.8, r * 0.018, 0, 7);
        g.fill();
      }
    }
    // kiwi: fuzzy all over
    if (t === KIWI) {
      g.lineCap = 'round';
      g.lineWidth = Math.max(0.6, r * 0.022);
      for (let k = 0; k < 80; k++) {
        const q = k * 2.39996,
          m = Math.sqrt((k + 0.5) / 80) * 1.02,
          x = Math.cos(q) * r * m,
          y = Math.sin(q) * r * m,
          a2 = q * 3.1;
        g.strokeStyle = k % 3 ? 'rgba(70,45,10,.3)' : 'rgba(255,235,180,.24)';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a2) * r * 0.07, y + Math.sin(a2) * r * 0.07);
        g.stroke();
      }
    }
    if (t === PUMP) {
      g.strokeStyle = 'rgba(130,35,0,.38)';
      g.lineWidth = r * 0.05;
      for (const k of [0.28, 0.62]) {
        g.beginPath();
        g.ellipse(0, r * 0.02, r * k, r * 1.02, 0, 0, 7);
        g.stroke();
      }
    }
    g.restore();
    if (t === DRAGON) dragonBracts(g, r);
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath();
    g.ellipse(-r * 0.42, -r * 0.45, r * 0.2, r * 0.11, -0.7, 0, 7);
    g.fill();
    g.restore();
    // on top
    // strawberry: a leafy green cap, the sepals spreading over its shoulders, and a little stem
    if (t === STRAW) {
      const cy = -hy * 0.84;
      for (const [a, l, bk] of [
        [-0.62, 0.62, 1],
        [0.1, 0.88, 1],
        [-0.24, 1, 0],
        [0.36, 0.92, 0],
      ])
        for (const sd of [-1, 1])
          leaf(g, 0, cy, r * 0.5 * l, r * 0.15, sd > 0 ? a : Math.PI - a, sd * 0.14, bk ? LEAF2 : LEAF);
      g.strokeStyle = '#3d8a35';
      g.lineWidth = r * 0.09;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(0, cy);
      g.quadraticCurveTo(-r * 0.02, cy - r * 0.2, r * 0.08, cy - r * 0.3);
      g.stroke();
    }
    if (t === BLUE) {
      g.fillStyle = d;
      g.beginPath();
      for (let k = 0; k < 5; k++) {
        const q = k * 1.2566 - 1.57;
        g.lineTo(Math.cos(q) * r * 0.28, -r * 0.82 + Math.sin(q) * r * 0.18);
      }
      g.fill();
    }
    if (t === LIME) {
      g.fillStyle = 'rgba(75,110,20,.6)';
      g.beginPath();
      g.ellipse(-hx * 0.9, 0, r * 0.045, r * 0.06, 0, 0, 7);
      g.fill();
    }
    if (t === ORANGE || t === PLUM) {
      stem(g, 0, nt * 0.96, -r * 0.05, nt - r * 0.2, r * 0.07);
      leaf(g, r * 0.02, nt * 1.02, r * 0.5, r * 0.15, -0.5, 0.1);
    }
    if (t === APPLE) {
      stem(g, 0, nt + r * 0.05, r * 0.1, nt - r * 0.28, r * 0.085);
      leaf(g, r * 0.05, nt - r * 0.12, r * 0.52, r * 0.17, -0.38, 0.1);
    }
    if (t === KIWI) {
      g.fillStyle = '#4a3a12';
      g.beginPath();
      g.ellipse(-hx * 0.985, 0, r * 0.045, r * 0.07, 0, 0, 7);
      g.fill();
    }
    if (t === PUMP) {
      leaf(g, -r * 0.06, -hy * 0.86, r * 0.46, r * 0.18, -2.55, -0.14);
      g.fillStyle = '#6b8a2a';
      g.beginPath();
      g.moveTo(-r * 0.09, -hy * 0.8);
      g.lineTo(-r * 0.07, -hy * 1.08);
      g.quadraticCurveTo(r * 0.06, -hy * 1.16, r * 0.15, -hy * 1.06);
      g.lineTo(r * 0.09, -hy * 0.8);
      g.closePath();
      g.fill();
      g.strokeStyle = '#4f8a2a';
      g.lineWidth = r * 0.035;
      g.beginPath();
      g.moveTo(r * 0.05, -hy * 0.95);
      g.bezierCurveTo(r * 0.35, -hy * 1.15, r * 0.45, -hy * 0.85, r * 0.3, -hy * 0.88);
      g.stroke();
    }
    g.save();
    if (t === STRAW) g.translate(0, -hy * 0.08);
    face(g, r * Math.min(sx, sy), mood, blink, lx, ly, INK[t], t);
    g.restore();
  }

  function face(g, r, mood, blink, lx, ly, ink, t) {
    const ex = r * 0.3,
      ey = -r * 0.06,
      er = Math.max(2.2, r * 0.13);
    g.lineCap = 'round';
    g.strokeStyle = ink;
    g.fillStyle = ink;
    g.lineWidth = Math.max(1.6, r * 0.07);
    if (mood === 'ouch') {
      g.lineWidth = Math.max(1.8, r * 0.085);
      g.lineJoin = 'round';
      for (const s of [-1, 1]) {
        const cx = s * ex * 0.92;
        g.beginPath();
        g.moveTo(cx - s * er * 1.1, ey - er * 0.95);
        g.lineTo(cx + s * er * 0.75, ey);
        g.lineTo(cx - s * er * 1.1, ey + er * 0.95);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,60,100,.55)';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(s * r * 0.52, r * 0.17, r * 0.16, r * 0.1, 0, 0, 7);
        g.fill();
      }
      g.beginPath();
      const w = r * 0.26,
        y0 = r * 0.3;
      g.moveTo(-w, y0);
      for (let k = 1; k <= 6; k++) g.lineTo(-w + (k * w) / 3, y0 + (k % 2 ? -1 : 1) * r * 0.05);
      g.stroke();
      return;
    }
    if (mood === 'dizzy') {
      for (const s of [-1, 1]) {
        g.beginPath();
        for (let a = 0; a < 12.6; a += 0.35) {
          const rr = (er * 1.15 * a) / 12.6,
            q = a * s + time * 12;
          g.lineTo(s * ex + Math.cos(q) * rr, ey + Math.sin(q) * rr);
        }
        g.stroke();
      }
      g.beginPath();
      g.ellipse(0, r * 0.32, r * 0.12, r * 0.1, 0, 0, 7);
      g.fill();
      return;
    }
    if (mood === 'sleep') {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(s * ex, ey - er * 0.3, er, Math.PI * 0.15, Math.PI * 0.85);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,80,120,.42)';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(s * r * 0.52, r * 0.17, r * 0.13, r * 0.08, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = ink;
      g.beginPath();
      g.ellipse(0, r * 0.3, r * 0.07, r * 0.08, 0, 0, 7);
      g.fill();
      return;
    }
    if (mood === 'happy') {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(s * ex, ey + er * 0.5, er, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
      }
    } else if (blink) {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(s * ex - er, ey);
        g.lineTo(s * ex + er, ey);
        g.stroke();
      }
    } else {
      const big = mood === 'worry' ? 1.25 : 1;
      for (const s of [-1, 1]) {
        g.fillStyle = ink;
        g.beginPath();
        g.ellipse(s * ex + lx * er * 0.35, ey + ly * er * 0.3, er * big * 0.85, er * big, 0, 0, 7);
        g.fill();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(s * ex + lx * er * 0.35 + er * 0.3, ey + ly * er * 0.3 - er * 0.4, er * 0.32 * big, 0, 7);
        g.fill();
      }
      if (mood === 'sad') {
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(s * ex - er * s * 1.1, ey - er * 2);
          g.lineTo(s * ex + er * s * 0.6, ey - er * 1.6);
          g.stroke();
        }
      }
    }
    g.fillStyle = 'rgba(255,80,120,.42)';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(s * r * 0.52, r * 0.17, r * 0.13, r * 0.08, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = ink;
    g.beginPath();
    if (mood === 'worry') {
      g.ellipse(0, r * 0.3, r * 0.09, r * 0.12, 0, 0, 7);
      g.fill();
    } else if (mood === 'sad') {
      g.arc(0, r * 0.42, r * 0.2, Math.PI * 1.2, Math.PI * 1.8);
      g.stroke();
    } else if (mood === 'happy' || t % 3 === 0) {
      g.moveTo(-r * 0.24, r * 0.14);
      g.quadraticCurveTo(0, r * 0.62, r * 0.24, r * 0.14);
      g.closePath();
      g.fill();
      g.fillStyle = '#ff6f8e';
      g.beginPath();
      g.ellipse(0, r * 0.34, r * 0.1, r * 0.06, 0, 0, 7);
      g.fill();
    } else {
      g.arc(0, r * 0.1, r * 0.22, Math.PI * 0.18, Math.PI * 0.82);
      g.stroke();
    }
  }

  function moodOf(b) {
    if (b.dizzy) return 'dizzy';
    if (over) return 'sad';
    if (paused) return 'sleep';
    if (time < b.hit) return 'ouch';
    if (time < b.moodT) return b.mood;
    if (topOf(b) < 10 && time - b.born > 1) return 'worry';
    return 'normal';
  }

  // the jar, in the look picked in the Store; still: a picture of it (the Store's), with no fill line warning
  function jar(g, sk = jarSkin(), still) {
    g.fillStyle = 'rgba(0,30,50,.18)';
    g.beginPath();
    g.ellipse(JW / 2, JH + 16, JW * 0.62, 18, 0, 0, 7);
    g.fill();
    g.fillStyle = sk.glass;
    g.beginPath();
    g.roundRect(0, -12, JW, JH + 12, [4, 4, 26, 26]);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.22)';
    g.beginPath();
    g.roundRect(14, 10, 14, JH - 50, 7);
    g.fill();
    g.beginPath();
    g.roundRect(36, 10, 6, JH * 0.5, 3);
    g.fill();
    const p = () => {
      g.beginPath();
      g.moveTo(-6, -16);
      g.lineTo(-6, JH - 22);
      g.quadraticCurveTo(-6, JH + 6, 22, JH + 6);
      g.lineTo(JW - 22, JH + 6);
      g.quadraticCurveTo(JW + 6, JH + 6, JW + 6, JH - 22);
      g.lineTo(JW + 6, -16);
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.save();
    g.translate(0, 6);
    g.strokeStyle = 'rgba(0,40,60,.2)';
    g.lineWidth = 12;
    p();
    g.stroke();
    g.restore();
    g.strokeStyle = sk.edge || 'rgba(29,43,79,.28)';
    g.lineWidth = 17;
    p();
    g.stroke();
    g.strokeStyle = sk.rim;
    g.lineWidth = 12;
    p();
    g.stroke();
    // striped jars: each colour a dash, the colours taking turns all the way round
    if (sk.stripes) {
      const n = sk.stripes.length,
        L = sk.dash || 22;
      g.lineCap = 'butt';
      g.lineWidth = 12;
      sk.stripes.forEach((c, i) => {
        g.strokeStyle = c;
        g.setLineDash([L, L * (n - 1)]);
        g.lineDashOffset = -i * L;
        p();
        g.stroke();
      });
      g.setLineDash([]);
      g.lineDashOffset = 0;
      g.lineCap = 'round';
    }
    g.strokeStyle = sk.lid;
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(-6, -16);
    g.lineTo(-6, -6);
    g.moveTo(JW + 6, -16);
    g.lineTo(JW + 6, -6);
    g.stroke();
    const dang = !still && (dangerT > 0 || lastDrop);
    g.strokeStyle = dang ? `rgba(255,60,90,${0.6 + 0.4 * Math.sin(time * 18)})` : 'rgba(255,255,255,.55)';
    g.lineWidth = dang ? 4 : 3;
    g.setLineDash([10, 9]);
    g.beginPath();
    g.moveTo(4, 0);
    g.lineTo(JW - 4, 0);
    g.stroke();
    g.setLineDash([]);
  }

  function drawBall(b) {
    if (blend && b.pr) {
      const c = b.t < 0 ? '#fff' : T[b.t][2];
      ctx.strokeStyle = c;
      ctx.lineCap = 'round';
      for (let q = 0; q < 3; q++) {
        ctx.globalAlpha = 0.3 - q * 0.08;
        ctx.lineWidth = b.r * (1.5 - q * 0.35);
        ctx.beginPath();
        ctx.ellipse(CX, b.py, b.pr, b.pr * 0.18, 0, b.pa - 0.35 - q * 0.35, b.pa - 0.05 - q * 0.35);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(b.x, b.y);
    const k = squash(b);
    if (k) {
      ctx.rotate(b.sqA);
      ctx.scale(1 - k, 1 + k * 0.7);
      ctx.rotate(-b.sqA);
    }
    ctx.rotate(b.a);
    const dx = aimX - b.x,
      dy = -80 - b.y,
      dl = Math.hypot(dx, dy) || 1,
      ca = Math.cos(-b.a),
      sa = Math.sin(-b.a),
      lx = dx / dl,
      ly = dy / dl;
    const bl = (time + b.blink) % 4 < 0.12;
    fruit(ctx, b.t, b.r, moodOf(b), bl, lx * ca - ly * sa, lx * sa + ly * ca);
    if (mode) {
      const B = SH(b.t).box;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 + 0.4 * Math.sin(time * 10)) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(
        (b.r * (B[0] + B[2])) / 2,
        (b.r * (B[1] + B[3])) / 2,
        (b.r * (B[2] - B[0])) / 2 + 4,
        (b.r * (B[3] - B[1])) / 2 + 4,
        0,
        0,
        7,
      );
      ctx.stroke();
    }
    ctx.restore();
    if (showShapes) {
      ctx.save();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ff0';
      for (const p of place(b)) {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.hx, p.hy, b.a, 0, 7);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  // a bump squashes a fruit a little: one quick squish and a small rebound, then it's still (not a jelly wobble)
  function squash(b) {
    const age = time - b.sqT;
    return age < 0.45 && b.sqK > 0 ? b.sqK * Math.cos(age * 24) * Math.exp(-age * 13) : 0;
  }
  function draw() {
    const sx = shakeAmp ? rnd(-shakeAmp, shakeAmp) : 0,
      sy = shakeAmp ? rnd(-shakeAmp, shakeAmp) : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * (OX + sx), dpr * (OY + sy));
    jar(ctx);
    if (blend) {
      const bk = balls.filter(b => b.depth < 0).sort((a, b) => a.depth - b.depth);
      for (const b of bk) drawBall(b);
    }
    drawSmoothie(ctx);
    // aim guide + held fruit
    if (playing && !over && !blend && !party) {
      const r = rad(held),
        hx = r * HW(held),
        hy = r * HB(held),
        x = clamp(aimX, hx, JW - hx),
        y = -hy - 18,
        cx = pressing && cancelAim;
      if (!cx) {
        ctx.strokeStyle = 'rgba(255,255,255,.45)';
        ctx.lineWidth = 3;
        ctx.setLineDash([2, 10]);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y + hy);
        ctx.lineTo(x, JH);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (!mode) {
        const k = cool > 0 ? Math.max(0, 1 - cool / 0.5) : 1,
          e = k < 1 ? k * k * (3 - 2 * k) : 1;
        if (e > 0) {
          ctx.save();
          if (cx) ctx.globalAlpha = 0.35;
          ctx.translate(x, y);
          ctx.scale(e, e);
          ctx.rotate(Math.sin(time * 3) * 0.12);
          fruit(ctx, held, r, 'normal', false, 0, 1);
          ctx.restore();
        }
      }
    }
    // fruit are inside the glass: a leaf or stem that pokes past a wall or the floor is hidden behind it (open at the top)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, -JH * 3, JW, JH * 4, [0, 0, 26, 26]);
    ctx.clip();
    for (const b of blend ? balls.filter(b => b.depth >= 0).sort((a, b) => a.depth - b.depth) : balls) drawBall(b);
    ctx.restore();
    if (blend && blend.keep) drawKeep(blend.keep);
    if (time < magnetT) {
      ctx.strokeStyle = 'rgba(255,77,109,' + (0.55 + 0.3 * Math.sin(time * 12)) + ')';
      ctx.lineWidth = 4;
      ctx.setLineDash([3, 9]);
      ctx.lineCap = 'round';
      for (const a of balls)
        if (a.mag && (a.mag.mag !== a || a.id < a.mag.id)) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(a.mag.x, a.mag.y);
          ctx.stroke();
        }
      ctx.setLineDash([]);
    }
    for (const p of parts) {
      const k = p.life / p.max;
      ctx.globalAlpha = Math.max(0, k);
      if (p.ring) {
        ctx.strokeStyle = p.c;
        ctx.lineWidth = 6 * k;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.R - (p.R - p.r) * k, 0, 7);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.4 + k * 0.6), 0, 7);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of texts) {
      if (t.wait > 0) continue;
      const k = t.life / t.max,
        s = t.center ? (k > 0.85 ? 1 + (k - 0.85) * 4 : 1) : 1;
      ctx.globalAlpha = Math.min(1, k * 2.5);
      ctx.font = `700 ${t.size * s}px Fredoka,system-ui,sans-serif`;
      ctx.lineWidth = t.size * 0.22;
      ctx.strokeStyle = 'rgba(29,43,79,.85)';
      ctx.strokeText(t.txt, t.x, t.y);
      ctx.fillStyle = t.col;
      ctx.fillText(t.txt, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    // the party's running total, up where the fruit you're holding usually waits
    if (party && score > party.pts) {
      const k = 1 + Math.max(0, 0.16 - (time - party.bump)) * 1.6,
        tx = 'Party +' + (score - party.pts).toLocaleString();
      ctx.save();
      ctx.translate(JW / 2, -HEAD * 0.42);
      ctx.scale(k, k);
      ctx.font = '700 34px Fredoka,system-ui,sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(29,43,79,.85)';
      ctx.strokeText(tx, 0, 0);
      ctx.fillStyle = '#ffd93b';
      ctx.fillText(tx, 0, 0);
      ctx.restore();
    }
    if (pressing && cancelAim && playing && !over) {
      ctx.font = '700 20px Fredoka,system-ui,sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(29,43,79,.85)';
      ctx.strokeText('Let go to cancel', JW / 2, 26);
      ctx.fillStyle = '#fff';
      ctx.fillText('Let go to cancel', JW / 2, 26);
    }
    if (lastDrop && !over) {
      const m = lastDrop === 1 ? 'Too full! One last drop' : 'Will it fit?',
        k = lastDrop === 1 ? 1 + 0.05 * Math.sin(time * 8) : 1;
      ctx.save();
      ctx.translate(JW / 2, -HEAD + 16);
      ctx.scale(k, k);
      ctx.font = '700 22px Fredoka,system-ui,sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#fff';
      ctx.strokeText(m, 0, 0);
      ctx.fillStyle = '#ff3d5a';
      ctx.fillText(m, 0, 0);
      ctx.restore();
    }
  }

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    fitCheck();
    let dt = Math.min(0.034, (now - last) / 1000);
    last = now;
    if (paused) {
      draw();
      requestAnimationFrame(frame);
      return;
    }
    time += dt;
    if (playing) {
      if (blend) updateBlend(dt);
      else {
        const n = Math.ceil(dt / (1 / 240));
        for (let i = 0; i < n; i++) step(dt / n);
        if (party) updateParty(dt);
        if (shock) shockTick();
      }
    }
    cool = Math.max(0, cool - dt);
    shakeAmp *= 0.86;
    if (shakeAmp < 0.3) shakeAmp = 0;
    for (const p of parts) {
      p.life -= dt;
      if (!p.ring) {
        p.vy += 900 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.98;
      }
    }
    parts = parts.filter(p => p.life > 0);
    const woke = [];
    for (const t of texts) {
      if (t.wait > 0) {
        t.wait -= dt;
        if (t.wait <= 0) {
          t.wait = 0;
          woke.push(t);
        }
        continue;
      }
      t.life -= dt;
      t.y -= (t.center ? 20 : 50) * dt;
    }
    woke.forEach(onStage);
    texts = texts.filter(t => t.life > 0);
    if (legDirty) drawLegend();
    // Too full? No countdown: the player gets one last drop. Once that drop (and any merges it sets off) settles,
    // the jar is judged: still over the line ends the game, back under it and play goes on.
    if (playing && !over && !blend && !party) {
      const risky = balls.some(b => !b.doom && topOf(b) < 0 && time - b.born > 1.2 && Math.abs(b.vy) < 120);
      if (lastDrop === 2) {
        const calm = time - judgeT > 1.3 && balls.every(b => Math.hypot(b.vx, b.vy) < 90);
        if (calm || time - judgeT > 5) {
          if (risky) gameOver();
          else {
            lastDrop = 0;
            dangerT = 0;
            say(JW / 2, JH * 0.4, 'Phew! Keep going', 30, '#9be055', true);
          }
        }
      } else if (lastDrop === 1) {
        if (!risky) {
          dangerT -= dt;
          if (dangerT <= 0) {
            lastDrop = 0;
            dangerT = 0;
          }
        } else dangerT = 0.6;
      } else {
        dangerT = risky ? dangerT + dt : Math.max(0, dangerT - dt * 2);
        if (dangerT >= 0.6) {
          lastDrop = 1;
          sWarn();
        }
      }
    }
    draw();
    clipGrab();
    requestAnimationFrame(frame);
  }

  // ---------- UI ----------
  const GIFT =
    '<svg viewBox="0 0 24 24"><rect x="3.5" y="10" width="17" height="10.5" rx="2" fill="#ff4d6d"/><rect x="2.5" y="7" width="19" height="4.5" rx="1.5" fill="#ff7a90"/><rect x="10.5" y="7" width="3" height="13.5" fill="#ffe14a"/><path d="M12 7c-1.5-4-6-4-5-1.5S12 7 12 7zm0 0c1.5-4 6-4 5-1.5S12 7 12 7z" fill="none" stroke="#ffe14a" stroke-width="1.8"/></svg>';
  let meterBusy = false;
  function meter() {
    const left = Math.max(0, nextPower - score),
      n = left.toLocaleString();
    $('mText').textContent =
      $('meter').clientWidth < 270 ? n + ' to go' : n + (left === 1 ? ' point' : ' points') + ' to the next power-up';
    if (meterBusy) return;
    const p = clamp((score - powerFrom) / Math.max(1, nextPower - powerFrom), 0, 1);
    $('mFill').style[mDim()] = p * 100 + '%';
    $('meter').classList.toggle('near', p > 0.8);
    $('meter').setAttribute('aria-valuenow', Math.round(p * 100));
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mDim = () => (document.documentElement.classList.contains('side') ? 'height' : 'width');
  function meterAward(ks) {
    const d = mDim();
    meterBusy = true;
    const f = $('mFill'),
      m = $('meter'),
      bd = $('mBadge');
    m.classList.remove('near');
    for (const k of ks) pending[k] = (pending[k] || 0) + 1;
    hud();
    f.style.transition = d + ' .2s ease-out';
    f.style[d] = '100%';
    m.classList.add('full');
    tone(1046, 0.2, 'triangle', 0.1, 1.5);
    setTimeout(() => {
      bd.classList.remove('got');
      void bd.offsetWidth;
      bd.classList.add('got');
      ks.forEach((k, i) => setTimeout(() => fly(k), i * 120));
      f.style.transition = d + ' .4s ease-in';
      f.style[d] = '0';
      m.classList.remove('full');
    }, 220);
    setTimeout(() => {
      f.style.transition = '';
      meterBusy = false;
      meter();
    }, 700);
    setTimeout(() => bd.classList.remove('got'), 850);
  }
  // the earned icon arcs from the gift box into its button: about half a second, never blocks play
  function fly(k) {
    const btn = $(k === 'undo' ? 'pUndo' : 'p_' + k),
      svg = btn.querySelector('svg');
    flights++;
    const land = () => {
      pending[k] = Math.max(0, (pending[k] || 0) - 1);
      if (!--flights && time - specialAt < 6)
        $('tray').scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      hud();
      btn.classList.remove('got');
      void btn.offsetWidth;
      btn.classList.add('got');
      tone(1318, 0.12, 'sine', 0.1, 1.3);
    };
    if (reduceMotion) {
      land();
      return;
    }
    let shift = 0;
    {
      const tr = $('tray'),
        tl = tr.getBoundingClientRect(),
        bl = btn.getBoundingClientRect();
      if (bl.left < tl.left + 10 || bl.right > tl.right - 26) {
        const to = clamp(btn.offsetLeft - 10, 0, tr.scrollWidth - tr.clientWidth);
        shift = to - tr.scrollLeft;
        tr.scrollTo({ left: to, behavior: 'smooth' });
      }
    }
    const a = $('mBadge').getBoundingClientRect(),
      b = svg.getBoundingClientRect(),
      x0 = a.left + a.width / 2,
      y0 = a.top + a.height / 2,
      dx = b.left + b.width / 2 - shift - x0,
      dy = b.top + b.height / 2 - y0;
    const kf = [
      { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0.7 },
      {
        transform: `translate(calc(-50% + ${dx * 0.3}px),calc(-50% + ${dy * 0.3 - 70}px)) scale(1.35)`,
        opacity: 1,
        offset: 0.35,
      },
      { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.75)`, opacity: 1 },
    ];
    const mk = c => {
      const el = document.createElement('div');
      el.className = c;
      el.innerHTML = svg.outerHTML;
      el.style.left = x0 + 'px';
      el.style.top = y0 + 'px';
      document.body.appendChild(el);
      return el;
    };
    [10, 8, 6, 5, 4].forEach((sz, i) => {
      const sp = document.createElement('div');
      sp.className = 'spark';
      sp.style.cssText = `left:${x0}px;top:${y0}px;width:${sz}px;height:${sz}px`;
      document.body.appendChild(sp);
      sp.animate(
        kf.map(f => ({ ...f, opacity: 0.9 - i * 0.12 })),
        { duration: 480, delay: 35 + i * 35, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' },
      ).onfinish = () => sp.remove();
    });
    const el = mk('fly');
    el.animate(kf, { duration: 480, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' }).onfinish = () => {
      el.remove();
      land();
    };
  }
  function hud() {
    meter();
    if (!demo && beats(stars, score, bestStars, best)) saveBest();
    const st = score.toLocaleString(),
      L = st.length;
    $('score').textContent = st;
    $('best').textContent = best.toLocaleString();
    starRow($('curS'), stars);
    starRow($('bestS'), bestStars);
    // past the best you came in with, and still the record (another copy may have saved a better one): the crown says so, rather than a second copy of the same number
    const nb = !demo && score > 0 && beats(stars, score, bestStars0, best0) && score === best && stars === bestStars;
    $('tBest').classList.toggle('nb', nb);
    $('bestL').textContent = nb ? 'New best!' : 'Best';
    // each side steps down only as far as it must to fit: Best inside its 35% first, then the score in the rest
    const sb = $('tScore'),
      cur = sb.firstElementChild,
      bs = $('tBest'),
      spill = e => [e, ...e.children].some(c => c.scrollWidth > c.clientWidth + 0.5);
    sb.classList.remove('tl', 'tr', 'sm', 'xs', 'bsm', 'bxs', 'bwrap', 'bgrow');
    for (const c of ['tr', 'bsm', 'bxs', 'bwrap', 'bgrow']) if (spill(bs)) sb.classList.add(c);
    for (const c of ['tl', 'sm', 'xs']) if (spill(cur)) sb.classList.add(c);
    const show = (b, n, on) => {
      const was = b.hidden;
      b.hidden = !(n > 0 || on);
      b.querySelector('b').textContent = Math.max(0, n - (pending[b.dataset.k] || 0));
      b.classList.toggle('incoming', n > 0 && n <= (pending[b.dataset.k] || 0) && !on);
      return was !== b.hidden;
    };
    // a tray at its start stays there when a new power-up appears (scroll snapping would otherwise keep the old first one in view)
    const tr = $('tray'),
      at0 = tr.scrollLeft < 4;
    let moved = false;
    for (const [k] of PW) {
      const b = $('p_' + k),
        on = mode === k || (k === 'wild' && wildFrom != null);
      moved = show(b, pw[k], on) || moved;
      b.disabled = !pw[k] && !on;
      b.classList.toggle('on', on);
    }
    const u = $('pUndo');
    moved = show(u, pw.undo, false) || moved;
    u.disabled = !pw.undo || !snap;
    const bb = $('blendB'),
      had = !bb.hidden;
    moved = show(bb, pw.blend, false) || moved;
    bb.disabled = !pw.blend;
    const pb = $('partyB'),
      hadP = !pb.hidden;
    moved = show(pb, pw.party, !!party) || moved;
    pb.disabled = !pw.party && !party;
    pb.classList.toggle('on', !!party);
    pb.querySelector('b').style.visibility = pw.party ? '' : 'hidden';
    if (moved) {
      trayFit();
      if (at0) {
        tr.scrollLeft = 0;
        trayFit();
      }
    }
    if ((!had && !bb.hidden) || (!hadP && !pb.hidden))
      tr.scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  // the best is the highest score in this browser, whichever copy of the game made it: read what is stored before writing over it
  // stars beside a label: redrawn only when the count changes, so a star still arriving keeps its place
  function starRow(el, n) {
    if (el.childElementCount === n) return;
    el.innerHTML = STAR.repeat(n);
    if (n) {
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', n + (n > 1 ? ' stars' : ' star'));
    } else {
      el.removeAttribute('role');
      el.removeAttribute('aria-label');
    }
  }
  function saveBest() {
    let rec = readRecord();
    if (beats(bestStars, best, rec.stars, rec.score)) rec = { score: best, stars: bestStars };
    if (beats(stars, score, rec.stars, rec.score)) rec = { score, stars };
    best = rec.score;
    bestStars = rec.stars;
    store.set('fs_record', rec);
    store.set('fs_best', Math.max(+store.get('fs_best', 0) || 0, best));
  }
  addEventListener('storage', e => {
    if (e.key !== 'fs_best' && e.key !== 'fs_record') return;
    const r = readRecord();
    if (beats(r.stars, r.score, bestStars, best)) {
      best = r.score;
      bestStars = r.stars;
      hud();
    }
  });
  function drawNext() {
    const c = $('nextC'),
      g = c.getContext('2d');
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, 64, 64);
    icon(g, next, 32, 33, 54, 54, 'normal');
  }
  function ladder(c) {
    const w = c.clientWidth || 320,
      h = c.clientHeight || 70,
      r2 = window.devicePixelRatio || 1;
    c.width = w * r2;
    c.height = h * r2;
    const g = c.getContext('2d');
    g.scale(r2, r2);
    const hw = i => T[i][1] * HW(i),
      tot = T.reduce((a, f, i) => a + hw(i) * 2, 0),
      sc = Math.min(((w - 12) / tot) * 1.4, (h - 16) / (T[MAX][1] * (SH(MAX).vis[3] - SH(MAX).vis[1]) * 1.12));
    const rr = i => Math.max(5, T[i][1] * sc),
      span = T.reduce((a, f, i) => a + rr(i) * HW(i) * 2 * (i < MAX ? 0.74 : 1), 0);
    let x = Math.max(6, (w - span) / 2);
    T.forEach((f, i) => {
      const r = rr(i);
      g.save();
      g.translate(x + r * HW(i), h - r * HB(i) - 4);
      g.globalAlpha = over && i > biggest ? 0.35 : 1;
      fruit(g, i, r, 'happy', false, 0, 0);
      g.restore();
      x += r * HW(i) * 2 * 0.74;
    });
  }
  // the fruit guide: a column beside the jar, smallest at the top, biggest at the bottom; ones you haven't made yet are faded
  function drawLegend() {
    legDirty = false;
    const c = $('legC'),
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h) return;
    const r2 = Math.min(3, window.devicePixelRatio || 1);
    c.width = w * r2;
    c.height = h * r2;
    const g = c.getContext('2d');
    g.scale(r2, r2);
    const n = T.length,
      rel = i => 0.52 + (0.48 * i) / (n - 1),
      gap = 4,
      k = Math.min((h - gap * n) / T.reduce((a, f, i) => a + rel(i), 0), w - 6);
    let y = gap / 2;
    for (let i = 0; i < n; i++) {
      const d = rel(i) * k;
      if (i) {
        g.fillStyle = 'rgba(29,43,79,.28)';
        g.beginPath();
        g.moveTo(w / 2 - 3, y - gap / 2 - 1.2);
        g.lineTo(w / 2, y - gap / 2 + 1.2);
        g.lineTo(w / 2 + 3, y - gap / 2 - 1.2);
        g.fill();
      }
      g.save();
      g.globalAlpha = i <= Math.max(2, seen) ? 1 : 0.32;
      icon(g, i, w / 2, y + d / 2, d * 1.06, d * 1.06);
      g.restore();
      y += d + gap;
    }
  }
  let gIcons = null;
  function artChanged() {
    gIcons = null;
    legDirty = true;
    storeArt();
    if (typeof next === 'number') {
      drawNext();
      ladder($('lad1'));
    }
  }
  function guideIcon(t) {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d');
    icon(g, t, 48, 48, 86, 86);
    return c.toDataURL();
  }
  // a list that scrolls fades out at the bottom while there is more below
  function listFade(gl) {
    gl.scrollTop = 0;
    gl.onscroll = () => gl.classList.toggle('more', gl.scrollTop + gl.clientHeight < gl.scrollHeight - 4);
    gl.onscroll();
  }
  function openGuide(from) {
    if (!gIcons) {
      gIcons = T.map((f, i) => guideIcon(i));
      $('gList').innerHTML =
        `<div class="gr"><span class="st">Smallest</span><img class="res" src="${gIcons[0]}" alt=""><span>${T[0][0]}</span></div>` +
        T.map(
          (f, i) =>
            `<div class="gr"><img src="${gIcons[i]}" alt=""><i>+</i><img src="${gIcons[i]}" alt=""><i>=</i>` +
            (i < MAX
              ? `<img class="res" src="${gIcons[i + 1]}" alt=""><span>${T[i + 1][0]}</span>`
              : `<span class="mega">Mega splash! <span class="stars">${STAR}</span></span>`) +
            `</div>`,
        ).join('');
    }
    openPage('guide', from);
    listFade($('gList'));
  }
  // the store's Fruit section: each style as a card with its blueberry, like the jar and scene cards. Each card's picture
  // is drawn once, as soon as that style's sheet is in, so the store never shows them arriving: every style's sheet is
  // fetched in the background as the game starts (the one in use first), and the cards are made then too
  function stylePreview(id, c) {
    const st = STYLES[id],
      g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    const was = [style, SHAPE, sheet];
    style = st;
    SHAPE = shapesFor(st);
    sheet = st.ready || null;
    try {
      icon(g, BLUE, 80, 82, 116, 116, 'happy');
    } finally {
      [style, SHAPE, sheet] = was;
    }
  }
  function styleRows() {
    const L = $('fList');
    if (L.children.length) return L;
    for (const id of shownStyles()) {
      const b = document.createElement('button'),
        c = document.createElement('canvas');
      b.className = 'sk sty';
      b.setAttribute('role', 'radio');
      b.dataset.id = id;
      c.className = 'pv';
      c.width = c.height = 160;
      b.append(
        c,
        Object.assign(document.createElement('span'), { textContent: STYLES[id].name }),
        document.createElement('em'),
      );
      b.onclick = () => pickStyle(id);
      L.append(b);
      // drawn when its sheet is in (or, if it can't be had, as the drawn-in-code fruit)
      if (!STYLES[id].img) stylePreview(id, c);
      else loadSheet(STYLES[id]).then(() => stylePreview(id, c));
    }
    return L;
  }
  const styleId = () => Object.keys(STYLES).find(k => STYLES[k] === style);
  function styleList() {
    const cur = styleId();
    for (const b of styleRows().children) {
      const on = b.dataset.id === cur;
      b.setAttribute('aria-checked', on);
      b.querySelector('em').textContent = on ? 'Using' : 'Free';
    }
  }
  function pickStyle(id) {
    if (!owns('fruit', id)) return;
    const was = styleId();
    store.set('fs_style', id);
    useStyle(id);
    reshape();
    styleList();
    storeArt();
    if (id !== was) {
      tone(620, 0.12, 'triangle', 0.1, 1.6);
      setTimeout(() => tone(930, 0.14, 'triangle', 0.08, 1.2), 80);
    }
  }
  function preloadStyles() {
    const cur = style.img ? loadSheet(style) : Promise.resolve();
    cur
      .then(() => {
        for (const id of shownStyles()) if (STYLES[id].img) loadSheet(STYLES[id]);
      })
      .then(styleRows);
  }
  // the store offers fruit styles only when there is more than one to choose from
  const shownStyles = () => Object.keys(STYLES).filter(k => !STYLES[k].hidden);
  // the power-ups page: each one's icon (from its own button), name and what it does. The Blender stays a secret until you've
  // found one, and then the Fruit Party is the next secret
  const PDESC = {
    undo: 'Take back your last drop.',
    pop: 'Tap a fruit to pop it out of the jar.',
    grow: 'Tap a fruit to make it the next one up.',
    swap: 'Swap the fruit you’re holding with the one that comes next.',
    magnet: 'For 3 seconds, matching fruit pull toward each other.',
    shake: 'Bounce every fruit in the jar to shake things up.',
    wild: 'Turns the fruit you’re holding into a rainbow that squishes with any fruit. Tap again before you drop it to take it back.',
    blend:
      'Whirls every fruit in the jar into a smoothie, for points, and keeps your biggest fruit safe. Squish two watermelons to win one.',
    party:
      'Every matching pair in the jar hops together and squishes, one after another, and the combo climbs with every squish. Make a Mega splash to win one.',
  };
  function openPowers(from) {
    const ic = sel => {
        const v = document.querySelector(sel);
        return v ? v.outerHTML : '';
      },
      row = (cls, icon, name, what) =>
        `<div class="pr"><span class="${cls}">${icon}</span><span><b>${name}</b>${what}</span></div>`;
    $('pList').innerHTML =
      [['undo', '#pUndo svg'], ...PW.map(([k]) => [k, '#p_' + k + ' svg'])]
        .map(([k, sel]) => row('pi', ic(sel), PNAME[k], PDESC[k]))
        .join('') +
      (store.get('fs_blender', false)
        ? row('pi bl', ic('#blendB svg'), 'Blender', PDESC.blend)
        : row('pi sec', '?', 'Secret', 'There’s one more power-up to find. Keep squishing fruit!')) +
      // once you've found the Blender, a second secret: something better still
      (store.get('fs_party', false)
        ? row('pi pt', ic('#partyB svg'), 'Fruit Party', PDESC.party)
        : store.get('fs_blender', false)
          ? row('pi sec', '?', 'Secret', 'There’s one more, even better than the Blender. Think big!')
          : '');
    openPage('powers', from);
    listFade($('pList'));
  }
  // the menus' pages (the fruit guide, power-ups and the store) open in place of the menu they were opened from, the start
  // card or the pause menu, and go back to it
  let page = null,
    pageFrom = null;
  function openPage(id, from) {
    if (page) return;
    page = id;
    pageFrom = from;
    rsAsk(false);
    $(from).hidden = true;
    $(id).hidden = false;
    $(id).querySelector('.go').focus({ preventScroll: true });
  }
  function closePage() {
    if (!page) return;
    const id = page;
    page = null;
    $(id).hidden = true;
    $(pageFrom).hidden = false;
    const b = $(pageFrom).querySelector(`[data-page=${id}]`);
    if (b) b.focus({ preventScroll: true });
    if (id === 'store') musicSync();
  }
  // the store: a tile for every look, with a picture of it; tap one to use it. "Using" marks the one in use in each section
  function openStore(from) {
    const one = shownStyles().length < 2;
    $('fHead').hidden = $('fList').hidden = one;
    if (!one) styleList();
    if (!$('skList').firstChild) storeList();
    storeMarks();
    openPage('store', from);
    listFade($('shopList'));
    musicSync();
  }
  function storeList() {
    const L = $('skList');
    const pic = (k, x) =>
      k === 'jar'
        ? '<canvas class="pv" width="160" height="160"></canvas>'
        : k === 'music'
          ? `<img class="pv" src="music/${x.id}.webp" alt="" width="240" height="240">`
          : `<span class="pv" style="background:${scenePic(x)}"></span>`;
    L.innerHTML = [
      ['jar', 'Jars'],
      ['scene', 'Scenes'],
      ['music', 'Music'],
    ]
      .map(
        ([k, t]) =>
          `<h2 class="sh">${t}</h2><div class="sg">` +
          SKINS[k]
            .map(
              x =>
                `<button class="sk" data-kind="${k}" data-id="${x.id}" aria-pressed="false">${pic(k, x)}<span>${x.name}</span>${x.kind ? `<small>${x.kind}</small>` : ''}<em></em></button>`,
            )
            .join('') +
          '</div>',
      )
      .join('');
    for (const b of L.querySelectorAll('.sk')) {
      if (b.dataset.kind === 'jar')
        jarPic(
          b.querySelector('canvas'),
          SKINS.jar.find(x => x.id === b.dataset.id),
        );
      b.onclick = () => {
        audio();
        if (skinOf(b.dataset.kind).id === b.dataset.id) return;
        useSkin(b.dataset.kind, b.dataset.id);
        storeMarks();
        tone(620, 0.12, 'triangle', 0.1, 1.6);
        setTimeout(() => tone(930, 0.14, 'triangle', 0.08, 1.2), 80);
      };
    }
  }
  function storeMarks() {
    for (const b of $('skList').querySelectorAll('.sk')) {
      const k = b.dataset.kind,
        x = SKINS[k].find(x => x.id === b.dataset.id),
        on = skinOf(k).id === x.id;
      b.setAttribute('aria-pressed', on);
      b.querySelector('em').textContent = on ? 'Using' : owns(k, x.id) ? (x.price ? x.price : 'Free') : x.price;
    }
  }
  // a scene's picture: its sky, sun, two hills and the cloth
  function scenePic(x) {
    const v = x.vars || x.show;
    return `radial-gradient(circle at 72% 30%,${v.sun} 0 12%,transparent 13%),linear-gradient(${v.sky1},${v.sky2} 56%,${v.h1} 56% 68%,${v.h2} 68% 80%,${v.cloth} 80%)`;
  }
  // a jar's picture: the jar in that look, with a few happy fruit in it
  function jarPic(c, sk) {
    const g = c.getContext('2d'),
      k = c.height / (JH + 70);
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    g.translate((c.width - JW * k) / 2, 28 * k);
    g.scale(k, k);
    jar(g, sk, true);
    for (const [t, x, y] of [
      [COCO, 92, JH - 77],
      [DRAGON, 268, JH - 69],
      [ORANGE, 170, JH - 178],
      [LIME, 300, JH - 166],
      [STRAW, 64, JH - 180],
    ]) {
      g.save();
      g.translate(x, y);
      fruit(g, t, T[t][1], 'happy', false, 0, 0);
      g.restore();
    }
    g.restore();
  }
  // the pictures that show the fruit in the style in use: the guide tiles' strawberry and the jars in the store
  function storeArt() {
    for (const im of document.querySelectorAll('.pgt .fi')) im.src = guideIcon(STRAW);
    for (const b of $('skList').querySelectorAll('.sk[data-kind=jar]'))
      jarPic(
        b.querySelector('canvas'),
        SKINS.jar.find(x => x.id === b.dataset.id),
      );
  }
  // Restart asks first, so a stray tap can't throw a game away
  function rsAsk(on) {
    $('rsAsk').hidden = !on;
    $('oRestart').hidden = on;
    if (on) $('oRestartNo').focus({ preventScroll: true });
  }
  function setMode(m) {
    mode = m;
    $('hint').textContent = m === 'grow' ? 'Tap a fruit to grow it' : 'Tap a fruit to pop it';
    $('hint').style.display = m ? 'block' : 'none';
    hud();
  }
  function setPause(p) {
    if (page || (p && (!playing || over || clip.open))) return;
    paused = p;
    pressing = false;
    $('pause').hidden = !p;
    rsAsk(false);
    if (p) {
      setMode('');
      optLabels();
    }
    musicSync();
  }
  // the switches say what they're set to, in words and by their look (a crossed-out icon when off)
  function optLabels() {
    const sw = (id, on, txt) => {
        const b = $(id);
        b.querySelector('span').textContent = txt;
        b.classList.toggle('off', !on);
        b.setAttribute('aria-pressed', on);
      },
      d = document,
      full = !!(d.fullscreenElement || d.webkitFullscreenElement);
    $('oVol').value = vol;
    sw('oSfx', !muted, 'Effects ' + (muted ? 'off' : 'on'));
    const f = $('oFs');
    f.hidden = !fsOK;
    f.setAttribute('aria-label', full ? 'Exit full screen' : 'Full screen');
    f.title = f.getAttribute('aria-label');
    f.setAttribute('aria-pressed', full);
  }
  function gameOver() {
    over = true;
    clip.overT = time;
    dangerT = 0;
    lastDrop = 0;
    sBoom();
    hud();
    musicSync();
    $('fScore').textContent = score.toLocaleString();
    $('fBest').textContent = best.toLocaleString();
    starRow($('fBestS'), bestStars);
    const fs = $('fStars');
    fs.hidden = !stars;
    fs.innerHTML = [0, 1, 2].map(i => (i < stars ? STAR : STAR.replace('<svg', '<svg class="no"'))).join('');
    fs.setAttribute('aria-label', stars + ' of 3 stars');
    $('fBig').textContent = biggest >= 0 ? T[biggest][0] : '–';
    $('fCombo').textContent = '×' + topCombo;
    const ou = $('oUndo');
    ou.hidden = !(snap && pw.undo);
    ou.textContent = 'Undo last drop (' + pw.undo + ' left)';
    setTimeout(() => {
      $('over').hidden = false;
      ladder($('lad2'));
    }, 900);
  }
  function start() {
    audio();
    demo = false;
    reset();
    clipClear();
    playing = true;
    paused = false;
    $('start').hidden = true;
    $('over').hidden = true;
    $('pause').hidden = true;
    layout();
    musicSync();
  }

  function toWorld(e) {
    return { x: (e.clientX - OX) / S, y: (e.clientY - OY) / S };
  }
  let pressing = false,
    pressArm = false,
    cancelAim = false;
  cv.addEventListener('pointerdown', e => {
    audio();
    if (!playing || over || paused) return;
    const p = toWorld(e);
    if (mode === 'pop') {
      const b = balls.find(b => inside(b, p.x, p.y, 6));
      if (b) {
        b.dead = true;
        balls = balls.filter(x => !x.dead);
        burst(b.x, b.y, b.t < 0 ? '#fff' : T[b.t][2], 24);
        ring(b.x, b.y, b.r, '#fff');
        sPop(2, 1);
        pw.pop--;
        setMode('');
        clipPower('pop');
      }
      return;
    }
    if (mode === 'grow') {
      const b = balls.find(b => inside(b, p.x, p.y, 6));
      if (b) {
        if (b.t < 0 || b.t >= MAX) {
          say(b.x, b.y - b.r, 'Already huge!', 20, '#fff');
        } else {
          setTier(b, b.t + 1);
          if (b.t > seen) {
            seen = b.t;
            legDirty = true;
          }
          b.mood = 'happy';
          b.moodT = time + 1;
          b.sqT = time;
          b.sqK = 0.25;
          b.sqA = -Math.PI / 2;
          biggest = Math.max(biggest, b.t);
          ring(b.x, b.y, b.R, T[b.t][2]);
          burst(b.x, b.y, T[b.t][2], 18);
          tone(500, 0.3, 'triangle', 0.14, 2);
          pw.grow--;
          setMode('');
          clipPower('grow');
        }
      }
      return;
    }
    if (blend || party) return;
    pressing = true;
    pressArm = p.y >= 0;
    cancelAim = false;
    aimX = p.x;
    cv.setPointerCapture?.(e.pointerId);
  });
  // drag a press from inside the jar back up above the top line to cancel the drop
  cv.addEventListener('pointermove', e => {
    if (!playing) return;
    const p = toWorld(e);
    if (pressing) {
      if (p.y >= 0) pressArm = true;
      cancelAim = pressArm && p.y < 0;
    }
    if (e.pointerType === 'mouse' || pressing) aimX = p.x;
  });
  cv.addEventListener('pointerup', e => {
    if (!pressing) return;
    const p = toWorld(e);
    pressing = false;
    cancelAim = false;
    if (pressArm && p.y < 0) {
      tone(360, 0.14, 'sine', 0.1, 0.7);
      return;
    }
    aimX = p.x;
    drop();
  });
  cv.addEventListener('pointercancel', () => {
    pressing = false;
    cancelAim = false;
  });
  addEventListener('keydown', e => {
    if (clip.open) {
      if (e.key === 'Escape') clipClose();
      return;
    }
    if (page) {
      if (e.key === 'Escape') closePage();
      return;
    }
    if (!playing || over) return;
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      setPause(!paused);
      return;
    }
    if (paused) return;
    if (e.key === 'ArrowLeft') aimX -= 18;
    else if (e.key === 'ArrowRight') aimX += 18;
    else if (e.key === ' ' || e.key === 'ArrowDown') {
      e.preventDefault();
      drop();
    }
    aimX = Math.max(0, Math.min(JW, aimX));
  });
  addEventListener('keydown', e => {
    if ((e.key === 'z' || e.key === 'Z') && playing && !paused && !clip.open) {
      e.preventDefault();
      undo();
    }
  });

  function usePower(k) {
    audio();
    if (over || !playing || paused || blend || party) return;
    if (k === 'pop' || k === 'grow') {
      if (mode === k) setMode('');
      else if (pw[k] > 0 && balls.length) setMode(k);
      return;
    }
    // tapping Rainbow again, before the rainbow drops, takes it back: your fruit returns and so does the power-up
    if (k === 'wild' && held < 0 && wildFrom != null) {
      held = wildFrom;
      wildFrom = null;
      pw.wild++;
      cool = Math.min(cool, 0.15);
      tone(660, 0.25, 'triangle', 0.1, 0.5);
      hud();
      clipPowerBack('wild');
      return;
    }
    if (!pw[k]) return;
    if (k === 'shake') {
      for (const b of balls) {
        b.vy -= rnd(450, 750) * Math.min(1.4, 60 / b.R + 0.5);
        b.vx += rnd(-260, 260);
        b.w += rnd(-5, 5);
        b.mood = 'worry';
        b.moodT = time + 0.8;
      }
      shakeAmp = 12;
      tone(200, 0.4, 'square', 0.06, 2);
    }
    if (k === 'wild') {
      if (held < 0) return;
      wildFrom = held;
      held = -1;
      cool = Math.min(cool, 0.15);
      tone(660, 0.3, 'triangle', 0.12, 2);
    }
    if (k === 'swap') {
      if (held < 0) return;
      [held, next] = [next, held];
      drawNext();
      cool = Math.min(cool, 0.2);
      tone(520, 0.14, 'triangle', 0.12, 1.4);
      setTimeout(() => tone(760, 0.14, 'triangle', 0.12, 0.7), 90);
    }
    if (k === 'magnet') {
      magnetT = time + 3;
      for (const b of balls) {
        b.mood = 'happy';
        b.moodT = time + 3;
      }
      tone(260, 0.7, 'sine', 0.14, 3);
      say(JW / 2, JH * 0.4, 'Magnet!', 32, '#ff4d6d', true);
    }
    pw[k]--;
    setMode('');
    hud();
    clipPower(k);
  }
  for (const [k] of PW) $('p_' + k).onclick = () => usePower(k);
  $('pUndo').onclick = $('oUndo').onclick = undo;
  // centre every icon's artwork in its box, so each sits on the same line whatever its shape
  for (const sv of document.querySelectorAll('.pw svg')) {
    try {
      const g = sv.getBBox();
      if (g.width)
        sv.setAttribute(
          'viewBox',
          `${(g.x + g.width / 2 - 12).toFixed(2)} ${(g.y + g.height / 2 - 12).toFixed(2)} 24 24`,
        );
    } catch (e) {}
  }
  $('blendB').onclick = startBlend;
  $('partyB').onclick = startParty;
  for (const b of document.querySelectorAll('.pgt'))
    b.onclick = () => {
      audio();
      const from = b.closest('.ov').id;
      ({ guide: openGuide, powers: openPowers, store: openStore })[b.dataset.page](from);
    };
  $('gClose').onclick = $('pClose').onclick = $('shopClose').onclick = closePage;
  const trayEl = $('tray');
  trayEl.addEventListener('scroll', trayFit, { passive: true });
  trayEl.addEventListener(
    'wheel',
    e => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        trayEl.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    },
    { passive: false },
  );
  $('play').onclick = start;
  $('again').onclick = start;
  const fsOK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  $('pauseB').onclick = () => {
    audio();
    setPause(!paused);
  };
  $('resume').onclick = () => setPause(false);
  $('oRestart').onclick = () => rsAsk(true);
  $('oRestartNo').onclick = () => {
    rsAsk(false);
    $('oRestart').focus({ preventScroll: true });
  };
  $('oRestartYes').onclick = () => {
    rsAsk(false);
    start();
  };
  $('oVol').oninput = e => {
    audio();
    setVol(e.target.value);
    musicSync();
  };
  $('oVol').onchange = e => {
    setVol(e.target.value);
    store.set('fs_vol', vol);
    if (!muted) tone(620, 0.12, 'triangle', 0.1, 1.6);
  };
  $('oSfx').onclick = () => {
    muted = !muted;
    store.set('fs_mute', muted);
    optLabels();
    audio();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setPause(true);
    musicSync();
  });
  optLabels();
  $('oFs').onclick = () => {
    const d = document,
      el = d.documentElement;
    try {
      if (d.fullscreenElement || d.webkitFullscreenElement) {
        (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      } else {
        const p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' });
        p && p.catch && p.catch(() => {});
      }
    } catch (e) {}
  };
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange'])
    document.addEventListener(ev, () => {
      optLabels();
      setTimeout(layout, 60);
    });

  // a demo by link: the game's address ending #blender-demo, #mega-demo or #party-demo
  const DEMOS = {
      '#blender-demo': ['Play Blender demo', seedBlenderDemo],
      '#mega-demo': ['Play Mega Splash demo', seedMegaDemo],
      '#party-demo': ['Play Fruit Party demo', seedPartyDemo],
    },
    playTxt = $('play').textContent;
  function startDemo(seed = seedBlenderDemo) {
    start();
    seed();
  }
  let titleTaps = 0,
    titleT = 0;
  $('title').addEventListener('click', () => {
    const n = performance.now();
    titleTaps = n - titleT < 700 ? titleTaps + 1 : 1;
    titleT = n;
    if (titleTaps >= 5) {
      titleTaps = 0;
      startDemo();
    }
  });
  const demoLink = () => DEMOS[location.hash],
    playLabel = () => {
      $('play').textContent = demoLink() ? demoLink()[0] : playTxt;
    };
  playLabel();
  $('play').onclick = () => {
    const d = demoLink();
    if (d) startDemo(d[1]);
    else start();
  };
  addEventListener('hashchange', () => {
    playLabel();
    const d = demoLink();
    if (d && playing && !over && !blend && !party) d[1]();
  });
  // ---------- instant replay ----------
  // While you play, a small copy of the jar is kept 15 times a second for the last 5 seconds of play (game time, so a
  // pause doesn't eat into it). The camera button, or Save replay at game over, turns those frames into a looping GIF,
  // or a WebP where the browser can make one, and offers the file to save or share.
  const CLIP_SEC = 5,
    CLIP_FPS = 15,
    CLIP_HOLD = 0.5,
    CLIP_MIN = 8,
    CL_W = 240,
    CL_X0 = -40,
    CL_Y0 = -HEAD - 6,
    CL_K = CL_W / (JW - 2 * CL_X0),
    CL_JH = Math.round((JH + 40 - CL_Y0) * CL_K),
    CL_FOOT = 34,
    CL_H = CL_JH + CL_FOOT;
  const clip = {
    frames: [],
    pool: [],
    events: [],
    bg: null,
    ver: 0,
    cost: 0,
    grabs: 0,
    overT: 0,
    open: false,
    busy: false,
    from: '',
    shown: [],
    shownVer: -1,
    files: {},
    made: 0,
    raf: 0,
    url: '',
    dl: undefined,
  };
  const canWebp = (() => {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      return c.toDataURL('image/webp').startsWith('data:image/webp');
    } catch (e) {
      return false;
    }
  })();
  $('clipC').width = CL_W;
  $('clipC').height = CL_H;
  // saving a file goes through the viewer (in the Claude app on a phone that is the share sheet); null where it can't
  // on a plain web page of its own (such as GitHub Pages) the browser saves the file itself: the share sheet on a phone, a download elsewhere.
  // Inside Claude's viewer (a frame, with window.claude) only the downloads capability can save.
  const plainPage = !window.claude && window.top === window;
  const plainSaver = {
    async save({ filename, data }) {
      const file = new File([data], filename, { type: data.type });
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return { status: 'shared' };
        } catch (e) {
          const n = e && e.name;
          if (n === 'AbortError' || n === 'NotAllowedError')
            throw Object.assign(new Error(n), { code: n === 'AbortError' ? 'declined' : 'needs_tap' });
        }
      }
      const a = document.createElement('a'),
        u = URL.createObjectURL(data);
      a.href = u;
      a.download = filename;
      a.hidden = true;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
      return { status: 'saved' };
    },
  };
  (async () => {
    let d = null;
    try {
      const c = window.claude;
      d = c && typeof c.use === 'function' ? await c.use('downloads') : null;
    } catch (e) {
      d = null;
    }
    clip.dl = d || (plainPage ? plainSaver : null);
    clipUI();
  })();
  try {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      clip.bg = null;
    });
  } catch (e) {}
  new MutationObserver(() => {
    clip.bg = null;
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-scene', 'class'] });

  function cssColor(v) {
    const e = document.createElement('i');
    e.style.color = `var(${v})`;
    document.body.appendChild(e);
    const c = getComputedStyle(e).color;
    e.remove();
    return c;
  }
  // what the page shows behind the jar (sky, hills, picnic cloth), with a strip along the bottom for the name and score
  function clipBackdrop() {
    const c = document.createElement('canvas');
    c.width = CL_W;
    c.height = CL_H;
    const g = c.getContext('2d'),
      fy = Math.round((JH + 8 - CL_Y0) * CL_K);
    const sky = g.createLinearGradient(0, 0, 0, fy);
    sky.addColorStop(0, cssColor('--sky1'));
    sky.addColorStop(0.75, cssColor('--sky2'));
    g.fillStyle = sky;
    g.fillRect(0, 0, CL_W, fy);
    const hh = Math.round(CL_JH * 0.3);
    g.save();
    g.translate(-CL_W * 0.2, fy - hh);
    g.scale(CL_W / 700, hh / 260);
    g.fillStyle = cssColor('--h1');
    g.fill(new Path2D('M0 120C180 30 380 40 560 110S920 20 1200 90V260H0Z'));
    g.fillStyle = cssColor('--h2');
    g.fill(new Path2D('M0 190C220 110 470 150 660 185S1010 120 1200 170V260H0Z'));
    g.restore();
    g.fillStyle = cssColor('--cloth');
    g.fillRect(0, fy, CL_W, CL_JH - fy);
    g.fillStyle = cssColor('--check');
    for (let x = 0; x < CL_W; x += 24) g.fillRect(x, fy, 12, CL_JH - fy);
    for (let y = fy; y < CL_JH; y += 24) g.fillRect(0, y, CL_W, Math.min(12, CL_JH - y));
    g.fillStyle = '#fff';
    g.fillRect(0, CL_JH, CL_W, CL_FOOT);
    g.fillStyle = 'rgba(29,43,79,.12)';
    g.fillRect(0, CL_JH, CL_W, 2);
    g.font = '700 18px Fredoka,system-ui,sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    const y = CL_JH + CL_FOOT / 2 + 1;
    g.fillStyle = '#ff4d6d';
    g.fillText('Fruit', 12, y);
    g.fillStyle = '#ff9a26';
    g.fillText('Smiles', 12 + g.measureText('Fruit ').width, y);
    return c;
  }
  // after each drawn frame: keep a copy of the jar's part of the screen, at most 15 a second, the last 5 seconds' worth
  function clipGrab() {
    if (!playing || paused || clip.open || (over && time - clip.overT > 1.2)) return;
    const lastF = clip.frames[clip.frames.length - 1];
    if (lastF && time - lastF.t < 1 / CLIP_FPS - 0.002) return;
    const t0 = performance.now();
    while (clip.frames.length && clip.frames[0].t <= time - CLIP_SEC) clip.pool.push(clip.frames.shift());
    let f = clip.pool.pop();
    if (!f) {
      const c = document.createElement('canvas');
      c.width = CL_W;
      c.height = CL_H;
      f = { c, g: c.getContext('2d') };
    }
    if (!clip.bg) clip.bg = clipBackdrop();
    const g = f.g;
    g.drawImage(clip.bg, 0, 0);
    // the source stays inside the screen's canvas: Safari draws nothing for a rectangle that runs off it
    let sx = dpr * (OX + CL_X0 * S),
      sy = dpr * (OY + CL_Y0 * S),
      sw = (dpr * S * CL_W) / CL_K,
      sh = (dpr * S * CL_JH) / CL_K,
      dx = 0,
      dy = 0,
      dw = CL_W,
      dh = CL_JH;
    const kx = dw / sw,
      ky = dh / sh;
    if (sx < 0) {
      dx -= sx * kx;
      dw += sx * kx;
      sw += sx;
      sx = 0;
    }
    if (sy < 0) {
      dy -= sy * ky;
      dh += sy * ky;
      sh += sy;
      sy = 0;
    }
    if (sx + sw > cv.width) {
      const o = sx + sw - cv.width;
      sw -= o;
      dw -= o * kx;
    }
    if (sy + sh > cv.height) {
      const o = sy + sh - cv.height;
      sh -= o;
      dh -= o * ky;
    }
    if (sw > 1 && sh > 1) g.drawImage(cv, sx, sy, sw, sh, dx, dy, dw, dh);
    g.font = '700 18px Fredoka,system-ui,sans-serif';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillStyle = '#1d2b4f';
    g.fillText(score.toLocaleString(), CL_W - 12, CL_JH + CL_FOOT / 2 + 1);
    for (const e of clip.events) {
      const a = time - e.t;
      if (a >= 0 && a < BADGE && !(e.end && time - e.end >= 0.25)) clipBadge(g, e, a);
    }
    f.t = time;
    f.score = score;
    clip.frames.push(f);
    clip.ver++;
    clip.cost += performance.now() - t0;
    clip.grabs++;
    if (clip.frames.length === CLIP_MIN) clipUI();
  }
  // a power-up used while recording gets a badge in the replay: its icon and name pop in at the top left (clear of
  // the fruit you're holding, most of the time), hold,
  // then fade. Badges used close together stack, up to three.
  const BADGE = 1.8,
    BFONT = '700 16px Fredoka,system-ui,sans-serif',
    BNAME = { ...PNAME, blend: 'Blender', party: 'Fruit Party' },
    clipIcons = {},
    bctx = document.createElement('canvas').getContext('2d');
  // each icon as an image, from the button it lives on (power-up tray, Undo, Blender)
  for (const [k, sel] of [
    ...PW.map(([k]) => [k, '#p_' + k + ' svg']),
    ['undo', '#pUndo svg'],
    ['blend', '#blendB svg'],
    ['party', '#partyB svg'],
  ]) {
    const sv = document.querySelector(sel);
    if (!sv) continue;
    const c = sv.cloneNode(true);
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    c.setAttribute('width', '48');
    c.setAttribute('height', '48');
    c.setAttribute('style', 'color:#1d2b4f');
    const im = new Image();
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c));
    clipIcons[k] = im;
  }
  function clipPower(k) {
    const used = new Set(clip.events.filter(e => time - e.t < BADGE && !e.end).map(e => e.slot));
    let slot = 0;
    while (used.has(slot) && slot < 2) slot++;
    clip.events.push({ k, t: time, slot, end: 0 });
  }
  // a Rainbow taken back before it drops wasn't used after all: its badge goes
  function clipPowerBack(k) {
    for (const e of clip.events) if (e.k === k && !e.end && time - e.t < BADGE) e.end = time;
  }
  function badgeBox(e) {
    bctx.font = BFONT;
    const w = Math.round(8 + 22 + 6 + bctx.measureText(BNAME[e.k]).width + 12),
      h = 32;
    return { x: 10, y: 8 + e.slot * 38, w, h };
  }
  function clipBadge(g, e, a) {
    const b = badgeBox(e),
      k = Math.min(1, a / 0.4),
      f = 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2,
      s = 0.4 + 0.6 * f;
    const al =
      Math.min(1, a / 0.12) *
      (a > BADGE - 0.35 ? (BADGE - a) / 0.35 : 1) *
      (e.end ? Math.max(0, 1 - (time - e.end) / 0.25) : 1);
    if (al <= 0) return;
    g.save();
    g.globalAlpha = al;
    g.translate(b.x + b.w / 2, b.y + b.h / 2);
    g.scale(s, s);
    g.translate(-b.w / 2, -b.h / 2);
    g.fillStyle = 'rgba(0,40,60,.25)';
    g.beginPath();
    g.roundRect(0, 3, b.w, b.h, b.h / 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.roundRect(0, 0, b.w, b.h, b.h / 2);
    g.fill();
    const im = clipIcons[e.k];
    if (im && im.complete && im.naturalWidth) g.drawImage(im, 8, 5, 22, 22);
    g.font = BFONT;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#1d2b4f';
    g.fillText(BNAME[e.k], 36, b.h / 2 + 1);
    g.restore();
  }
  function clipClear() {
    clip.pool.push(...clip.frames);
    clip.frames = [];
    clip.events = [];
    clip.ver++;
    clipUI();
  }
  function clipUI() {
    const ok = clip.frames.length >= CLIP_MIN;
    $('clipB').disabled = !ok;
    $('oClip').hidden = !ok;
    clipLabels();
  }
  function clipLabels() {
    const v = clip.dl ? 'Save' : 'Make';
    $('clipGif').textContent = v + ' GIF';
    $('clipWebp').textContent = v + ' WebP';
    $('clipGif').disabled = $('clipWebp').disabled = clip.busy;
    $('clipWebp').hidden = !canWebp;
    $('clipBtns').classList.toggle('one', !canWebp);
  }
  function clipMsg(t) {
    $('clipMsg').textContent = t;
  }
  // when each frame starts (seconds from the first) and how long the clip runs: the last frame lingers a moment
  function clipTimes(fr) {
    const t = fr.map(f => f.t - fr[0].t);
    return { t, end: t[t.length - 1] + 1 / CLIP_FPS + CLIP_HOLD };
  }
  function clipDurs(fr) {
    const { t, end } = clipTimes(fr);
    return t.map((x, i) => (i + 1 < t.length ? t[i + 1] : end) - x);
  }
  function clipOpen(from) {
    if (clip.open || clip.frames.length < CLIP_MIN) return;
    clip.open = true;
    clip.from = from;
    if (from === 'play') {
      paused = true;
      pressing = false;
      setMode('');
      musicSync();
    }
    clip.shown = clip.frames.slice();
    clip.shownVer = clip.ver;
    clipMsg('');
    clipShow(null);
    clipLabels();
    $('clip').hidden = false;
    clip.ret = document.activeElement;
    $('clip').querySelector('.card').focus({ preventScroll: true });
    const { t, end } = clipTimes(clip.shown),
      g = $('clipC').getContext('2d'),
      t0 = performance.now();
    let cur = -1;
    const tick = now => {
      if (!clip.open) return;
      const e = ((now - t0) / 1000) % end;
      let i = 0;
      while (i + 1 < t.length && t[i + 1] <= e) i++;
      if (i !== cur) {
        g.drawImage(clip.shown[i].c, 0, 0);
        cur = i;
      }
      clip.raf = requestAnimationFrame(tick);
    };
    tick(t0);
  }
  function clipClose() {
    if (!clip.open) return;
    clip.open = false;
    cancelAnimationFrame(clip.raf);
    $('clip').hidden = true;
    if (clip.ret && clip.ret.focus) clip.ret.focus({ preventScroll: true });
    if (clip.from === 'play') {
      paused = false;
      musicSync();
    }
  }
  // the preview becomes the file itself once it's made, so what you see is what you send (and can be pressed and held)
  function clipShow(blob) {
    if (clip.url) {
      URL.revokeObjectURL(clip.url);
      clip.url = '';
    }
    const im = $('clipImg');
    if (blob) {
      clip.url = URL.createObjectURL(blob);
      im.src = clip.url;
    } else im.removeAttribute('src');
    im.hidden = !blob;
    $('clipC').hidden = !!blob;
  }
  const idle = () => new Promise(r => setTimeout(r, 0));
  async function clipSave(fmt) {
    if (clip.busy || !clip.open) return;
    const name = fmt === 'gif' ? 'GIF' : 'WebP';
    clip.busy = true;
    clipLabels();
    let made = false;
    try {
      let f = clip.files[fmt];
      if (!f || f.ver !== clip.shownVer) {
        clipMsg(`Making your ${name}…`);
        const prog = p => clipMsg(`Making your ${name}… ${Math.round(p * 100)}%`);
        const blob = fmt === 'gif' ? await makeGif(clip.shown, prog) : await makeWebp(clip.shown, prog);
        f = clip.files[fmt] = { ver: clip.shownVer, blob };
        clip.made++;
      }
      made = true;
      if (!clip.open) return;
      clipShow(f.blob);
      if (!clip.dl) {
        clipMsg('Saving files isn’t available here. Press and hold the replay (or right-click it) to keep it.');
        return;
      }
      clipMsg('');
      const r = await clip.dl.save({
        filename: `fruit-smiles-${clip.shown[clip.shown.length - 1].score}.${fmt}`,
        data: f.blob,
      });
      clipMsg(r && r.status === 'shared' ? 'Shared! Make another any time.' : 'Saved! Now send it to a friend.');
    } catch (e) {
      const c = e && e.code;
      if (!made) clipMsg(`Couldn’t make the ${name}.`);
      else {
        clipMsg(
          c === 'declined'
            ? 'Not saved.'
            : c === 'needs_tap'
              ? `Your ${name} is ready. Tap Save ${name} again to share it.`
              : c === 'rate_limited'
                ? 'One moment, then try again.'
                : c === 'too_large'
                  ? 'That file is too big to save here.'
                  : c === 'host_unavailable'
                    ? 'This app can’t save files. Open the game in a browser to save your replay.'
                    : 'Couldn’t save it here. Press and hold the replay (or right-click it) to keep it.',
        );
        if (
          c === 'host_unavailable' ||
          c === 'unavailable' ||
          c === 'not_granted' ||
          c === 'capability_disabled' ||
          c === 'capability_removed'
        )
          clip.dl = null;
      }
    } finally {
      clip.busy = false;
      clipLabels();
    }
  }

  // a growing byte buffer
  function Bytes() {
    let a = new Uint8Array(1 << 16),
      n = 0;
    const room = k => {
      if (n + k > a.length) {
        const b = new Uint8Array(Math.max(a.length * 2, n + k));
        b.set(a.subarray(0, n));
        a = b;
      }
    };
    const o = {
      byte(v) {
        room(1);
        a[n++] = v;
      },
      bytes(v) {
        room(v.length);
        a.set(v, n);
        n += v.length;
      },
      u16(v) {
        room(2);
        a[n++] = v & 255;
        a[n++] = (v >> 8) & 255;
      },
      u32(v) {
        o.u16(v & 65535);
        o.u16(v >>> 16);
      },
      str(t) {
        for (let i = 0; i < t.length; i++) o.byte(t.charCodeAt(i));
      },
      out: () => a.subarray(0, n),
    };
    return o;
  }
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
  // GIF's LZW for 8-bit pixels: codes go out low bit first, in blocks of up to 255 bytes
  let lzwCode = null,
    lzwSeen = null,
    lzwGen = 0;
  function lzw(px, o) {
    if (!lzwCode) {
      lzwCode = new Int16Array(1 << 20);
      lzwSeen = new Int32Array(1 << 20);
    }
    o.byte(8);
    let size = 9,
      next = 258,
      acc = 0,
      nb = 0,
      bl = 0;
    const blk = new Uint8Array(255);
    lzwGen++;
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
      if (lzwSeen[key] === lzwGen) {
        w = lzwCode[key];
        continue;
      }
      put(w);
      if (next === 4096) {
        put(256);
        size = 9;
        next = 258;
        lzwGen++;
      } else {
        if (next >= 1 << size) size++;
        lzwCode[key] = next++;
        lzwSeen[key] = lzwGen;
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
  // each frame after the first keeps only the pixels that changed (the rest are see-through), and a frame with no
  // change adds its time to the one before, so a 5-second clip stays small
  async function makeGif(fr, tick) {
    const n = fr.length,
      px = CL_W * CL_H,
      cnt = new Uint32Array(32768),
      sr = new Float64Array(32768),
      sg = new Float64Array(32768),
      sb = new Float64Array(32768),
      data = [];
    for (let k = 0; k < n; k++) {
      const d = fr[k].g.getImageData(0, 0, CL_W, CL_H).data;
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
    const ds = clipDurs(fr),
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
    const o = Bytes();
    o.str('GIF89a');
    o.u16(CL_W);
    o.u16(CL_H);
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
        x1 = CL_W - 1,
        y1 = CL_H - 1,
        pix = q;
      if (p) {
        x0 = CL_W;
        y0 = CL_H;
        x1 = -1;
        y1 = -1;
        for (let y = 0, i = 0; y < CL_H; y++)
          for (let x = 0; x < CL_W; x++, i++)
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
          for (let x = 0, i = (y0 + y) * CL_W + x0; x < w; x++, i++) pix[y * w + x] = q[i] === p[i] ? 255 : q[i];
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
      lzw(pix, o);
      tick(0.4 + (0.6 * (k + 1)) / idx.length);
      await idle();
    }
    o.byte(0x3b);
    return new Blob([o.out()], { type: 'image/gif' });
  }
  // WebP: the browser encodes each frame, and they are packed into one animated WebP. As in the GIF, a frame after the
  // first holds only the rectangle that changed, and a frame with no change adds its time to the one before.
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
  async function makeWebp(fr, tick) {
    const ds = clipDurs(fr),
      fs = [],
      tmp = document.createElement('canvas'),
      tg = tmp.getContext('2d');
    let alpha = false,
      prev = null;
    for (let k = 0; k < fr.length; k++) {
      const cur = new Uint32Array(fr[k].g.getImageData(0, 0, CL_W, CL_H).data.buffer);
      let x0 = 0,
        y0 = 0,
        x1 = CL_W - 1,
        y1 = CL_H - 1;
      if (prev) {
        x0 = CL_W;
        y0 = CL_H;
        x1 = -1;
        y1 = -1;
        for (let y = 0, i = 0; y < CL_H; y++)
          for (let x = 0; x < CL_W; x++, i++)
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
    const o = Bytes(),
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
    u24(CL_W - 1);
    u24(CL_H - 1);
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
  $('clipB').onclick = () => {
    audio();
    clipOpen('play');
  };
  $('oClip').onclick = () => clipOpen('over');
  $('clipBack').onclick = clipClose;
  $('clipGif').onclick = () => clipSave('gif');
  $('clipWebp').onclick = () => clipSave('webp');
  clipUI();

  if (window.__FS_TEST__)
    window.__fs = {
      get s() {
        return {
          score,
          best,
          stars,
          bestStars,
          recent: [...recent],
          pw: { ...pw },
          pending: { ...pending },
          n: balls.length,
          tiers: balls.map(b => b.t),
          nextPower,
          powerFrom,
          blend: !!blend,
          party: !!party,
          shock: !!shock,
          combo,
          snap: !!snap,
          over,
          paused,
          playing,
          musicOn: musicOn(),
          muted,
          vol,
          musOn: mus.on,
          track: skinOf('music').id,
          musAt: mus.el ? mus.el.currentTime : 0,
          page,
          jar: jarSkin().id,
          scene: skinOf('scene').id,
          acState: ac ? ac.state : 'none',
          held,
          next,
          mode,
          last: lastDrop,
          cancelling: pressing && cancelAim,
          shake: shakeAmp,
        };
      },
      get ac() {
        return ac;
      },
      balls: () =>
        balls.map(b => ({
          t: b.t,
          x: b.x,
          y: b.y,
          r: b.r,
          a: b.a,
          w: b.w,
          vx: b.vx,
          vy: b.vy,
          top: topOf(b),
          hx: b.hx,
          hy: b.hy,
          parts: place(b).map(p => ({ x: p.x, y: p.y, hx: p.hx, hy: p.hy })),
          sq: squash(b),
        })),
      icon: (g, t, cx, cy, w, h, mood) => icon(g, t, cx, cy, w, h, mood),
      pickStyle,
      STYLES,
      GEO,
      get style() {
        return {
          id: Object.keys(STYLES).find(k => STYLES[k] === style),
          loaded: !!sheet,
          shapes: SHAPE,
          fruit: style.fruit || null,
          img: style.img || null,
        };
      },
      spawn: (t, x, y, a) => {
        spawn(t, x, y, 0, 0, 0, a);
      },
      tier: name => T.findIndex(f => f[0] === name),
      clear: () => {
        balls = [];
      },
      give: (k, n) => {
        pw[k] = (pw[k] || 0) + (n || 1);
        hud();
      },
      T,
      set noMerge(v) {
        noMerge = v;
      },
      set shapes(v) {
        showShapes = v;
      },
      set roll(v) {
        ROLL = v;
      },
      setScore: v => {
        score = v;
        checkPowers();
        hud();
      },
      setStars: n => {
        stars = n;
        hud();
      },
      toScreen: (x, y) => ({ x: OX + x * S, y: OY + y * S }),
      JW,
      JH,
      MAX,
      WM,
      gameOver: () => gameOver(),
      get clip() {
        const f = clip.frames;
        return {
          events: clip.events.map(e => ({ k: e.k, t: e.t, end: e.end, slot: e.slot })),
          ts: f.map(x => x.t),
          n: f.length,
          span: f.length ? f[f.length - 1].t - f[0].t : 0,
          last: f.length ? f[f.length - 1].t : 0,
          open: clip.open,
          busy: clip.busy,
          cost: clip.grabs ? clip.cost / clip.grabs : 0,
          webp: canWebp,
          dl: clip.dl === undefined ? 'pending' : clip.dl ? 'ok' : 'none',
          made: clip.made,
          W: CL_W,
          H: CL_H,
          overT: clip.overT,
        };
      },
      clipBadgeBox: (k, slot) => badgeBox({ k, slot: slot || 0 }),
      clipIconsReady: () =>
        Object.fromEntries(Object.entries(clipIcons).map(([k, im]) => [k, im.complete && im.naturalWidth > 0])),
      clipCanvas: i => {
        const f = clip.open ? clip.shown : clip.frames;
        return f[i < 0 ? f.length + i : i].c;
      },
      toClip: (x, y) => ({ x: (x - CL_X0) * CL_K, y: (y - CL_Y0) * CL_K }),
      get time() {
        return time;
      },
      seedDemo: () => seedBlenderDemo(),
      seedMega: () => seedMegaDemo(),
      seedParty: () => seedPartyDemo(),
      get keep() {
        const K = blend && blend.keep;
        return K ? { t: K.b.t, x: K.b.x, y: K.b.y, r: K.b.r, R: K.b.R } : null;
      },
      get texts() {
        return texts.map(t => ({
          txt: t.txt,
          wait: t.wait || 0,
          on: !(t.wait > 0),
          y: t.y,
          life: t.life,
          stage: !!t.stage,
        }));
      },
      get demo() {
        return demo;
      },
    };
  // ?style=classic picks a style for this visit; otherwise the one chosen before, or Cartoon
  // a saved choice that is no longer offered (Classic, say) goes back to the default
  {
    const saved = store.get('fs_style', '');
    useStyle(
      new URLSearchParams(location.search).get('style') || (STYLES[saved] && !STYLES[saved].hidden ? saved : 'cartoon'),
    );
  }
  storeArt();
  reset();
  layout();
  requestAnimationFrame(frame);
  preloadStyles();
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    layout();
    clip.bg = null;
    ladder($('lad1'));
    drawNext();
  });
  setTimeout(() => ladder($('lad1')), 300);
}
