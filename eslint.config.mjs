// Lint (npm run lint): mistakes, not layout (Prettier does the layout; npm run format).
import globals from 'globals';

// The rules of play and their data run anywhere (the unit tests run them in Node): they get the language's own globals
// only, so a browser API can't creep in. See docs/architecture.md.
const DOMAIN = ['src/content/**', 'src/physics/**', 'src/game/**', 'src/core/clock.js', 'src/core/math.js', 'src/core/color.js'];

const rules = {
  'no-undef': 'error',
  'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
  'no-unused-private-class-members': 'error',
  'no-redeclare': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-else-if': 'error',
  'no-duplicate-case': 'error',
  'no-const-assign': 'error',
  'no-import-assign': 'error',
  'no-self-assign': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
};
const module = { ecmaVersion: 2024, sourceType: 'module' };

export default [
  { files: ['src/**/*.js'], ignores: DOMAIN, languageOptions: { ...module, globals: globals.browser }, rules },
  { files: DOMAIN, languageOptions: { ...module, globals: globals.builtin }, rules },
  { files: ['tests/unit/**/*.mjs', 'tools/**/*.mjs', 'eslint.config.mjs'], languageOptions: { ...module, globals: globals.node }, rules },
  { files: ['tools/**/*.cjs'], languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: globals.node }, rules },
];
