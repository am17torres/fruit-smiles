// The power-ups: what each is called and its icon, in the order the tray shows them, and the line the Power-ups page
// says about each. Undo is a power-up too, but has its own button (it isn't in PW).

// the stroke settings the line-drawn icons share
const SV =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">';

export const PW = [
  // key, label, icon
  [
    'pop',
    'Pop',
    '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="14" r="7.5" fill="currentColor"/><path d="M15 8.5l2.5-2.5M19 2.5v2M22 6h-2M21 3l-1.3 1.3" stroke="#ff9a26" stroke-width="2.2" stroke-linecap="round" fill="none"/><circle cx="8" cy="11.5" r="2" fill="#fff" opacity=".6"/></svg>',
  ],
  [
    'grow',
    'Grow',
    SV + '<circle cx="12" cy="13" r="8.5" fill="#9be055" stroke="none"/><path d="M12 17.5V8.5M8 12.5l4-4 4 4"/></svg>',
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

export const PNAME = {
  pop: 'Pop',
  grow: 'Grow',
  swap: 'Swap',
  magnet: 'Magnet',
  shake: 'Shake',
  wild: 'Rainbow',
  undo: 'Undo',
};

// the power-ups page: each one's icon (from its own button), name and what it does. The Blender stays a secret until you've
// found one, and then the Fruit Party is the next secret
export const PDESC = {
  undo: 'Take back your last drop.',
  pop: 'Tap a fruit to pop it out of the jar.',
  grow: 'Tap a fruit to make it the next one up.',
  swap: 'Swap the fruit you’re holding with the one that comes next.',
  magnet:
    'Tap a fruit: its twin floats over onto it and they squish. For 4 seconds, matching fruit drift toward each other.',
  shake: 'Bounce every fruit in the jar to shake things up.',
  wild: 'Turns the fruit you’re holding into a rainbow that squishes with any fruit. Tap again before you drop it to take it back.',
  blend:
    'Whirls the fruit in the jar into a smoothie, for points, and keeps every pineapple, watermelon and pumpkin safe. Squish two watermelons to win one.',
  party:
    'Every matching pair in the jar hops together and squishes, one after another, and the combo climbs with every squish. Make a Mega splash to win one.',
};
