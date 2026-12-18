import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../web/src/rukn-motion.css');
const main = read('../web/src/main.tsx');

test('Rukn loads its final presentation layer and preserves the overview data guard', () => {
  assert.match(main, /import '\.\/studio-theme\.css';\s*import '\.\/rukn-motion\.css';/);
  assert.match(main, /data-rukn-view=\{view\}/);
  const overview = main.split("{lastSyncedAt && view === 'overview' && <>")[1]
    ?.split("{lastSyncedAt && view === 'attention'")[0];
  assert.match(overview ?? '', /تحتاج متابعة<\/span><b>\{actionQueue\.length\}/);
  assert.match(overview ?? '', /navigate\('attention'\)/);
});

test('dashboard motion is finite and has an explicit reduced-motion override', () => {
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation: none !important/);
  assert.doesNotMatch(css, /\binfinite\b/);
  assert.match(css, /@media \(max-width: 620px\)[\s\S]*\.queue-spotlight \.btn \{ grid-column: 1 \/ -1; \}/);
});
