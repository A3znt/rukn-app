import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('the Rukn identity loads after component and Aurora styles', async () => {
  const [main, theme, rukn] = await Promise.all([read('web/src/main.tsx'), read('web/src/aurora-theme.css'), read('web/src/rukn-theme.css')]);
  assert.ok(main.indexOf("import './aurora-theme.css'") > main.indexOf("import './style.css'"));
  assert.ok(main.indexOf("import './rukn-theme.css'") > main.indexOf("import './aurora-theme.css'"));
  assert.match(main, /rukn-logo\.png/);
  assert.match(rukn, /--aurora-blue:#a48957/);
  assert.match(theme, /--aurora-blue:#2c80ff/);
  assert.match(theme, /prefers-reduced-motion:reduce/);
  assert.match(theme, /safe-area-inset-bottom/);
});

test('mobile navigation exposes current page and all account-appropriate destinations', async () => {
  const source = await read('web/src/main.tsx');
  assert.match(source, /className="bottom-tabs" aria-label="التنقل السريع"/);
  assert.match(source, /aria-current=\{view === key \? 'page' : undefined\}/);
  assert.match(source, /overview: \{ icon: House/);
  assert.match(source, /orders: \{ icon: ClipboardList/);
  assert.match(source, /shipping: \{ icon: Truck/);
  assert.match(source, /inventory: \{ icon: Warehouse/);
  assert.match(source, /settings: \{ icon: Settings2/);
  const mobile = source.split('const mobileDestinations:')[1]?.split('];')[0] || '';
  assert.match(mobile, /'overview', 'orders', 'create'/);
  assert.match(mobile, /data\.actor\.role === 'admin' \? 'attention' : 'wallet'/);
  assert.match(mobile, /'inventory'/);
  assert.doesNotMatch(mobile, /'settings'/);
  assert.match(source, /aria-controls="workspace-menu" aria-expanded=\{menuOpen\}/);
  const css = await read('web/src/rukn-workbench.css');
  assert.match(css, /sidebar:not\(\.open\) \{ visibility:hidden/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test('standalone web app colors match browser theme and refresh offline cache', async () => {
  const [html, manifestText, worker] = await Promise.all([
    read('web/index.html'), read('web/public/manifest.webmanifest'), read('web/public/sw.js'),
  ]);
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.theme_color, '#5b4337');
  assert.equal(manifest.background_color, '#f5efe7');
  assert.equal(manifest.short_name, 'ركن');
  assert.match(html, /name="theme-color" content="#5b4337"/);
  assert.match(html, /<title>ركن/);
  assert.match(worker, /rukn-static-v10/);
  assert.equal(manifest.dir, 'rtl');
});

test('holographic overview chart is calculated from order dates instead of fixture data', async () => {
  const [view, dashboard, chart] = await Promise.all([read('web/src/main.tsx'), read('web/src/order-view.ts'), read('web/src/ActivityChart.tsx')]);
  assert.match(chart, /rhythm-activity/);
  assert.match(view, /ActivityChart days=\{weeklyActivity\}/);
  assert.match(view, /weeklyOrderActivity\(data\.orders\)/);
  assert.match(chart, /day\.count/);
  assert.match(chart, /aria-pressed/);
  assert.match(chart, /aria-live/);
  assert.match(dashboard, /orders\.reduce\(\(total, order\)/);
  assert.match(dashboard, /Date\.parse\(order\.createdAt\)/);
  assert.match(dashboard, /length: 7/);
  assert.doesNotMatch(view, /fakeChartData|Math\.random\(/);
});
