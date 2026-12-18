import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../web/public/sw.js', import.meta.url), 'utf8');
const origin = 'https://example.test';

function worker(cache, fetch) {
  const handlers = {};
  runInNewContext(source, {
    self: { location: { origin }, addEventListener: (name, fn) => { handlers[name] = fn; } },
    URL, caches: { open: async () => cache }, fetch,
  });
  return (path) => {
    let result;
    handlers.fetch({ request: new Request(origin + path), respondWith: (value) => { result = value; } });
    return result;
  };
}

test('a rollout cannot cache the HTML shell as app code, even after a bad cache hit', async () => {
  for (const status of [200, 404]) {
    const html = () => new Response('<html>', { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
    let cached = html();
    let calls = 0;
    const load = worker({ match: async () => cached, put: async (_, value) => { cached = value; } }, async (_, options) => {
      calls++;
      return options?.cache === 'reload' ? new Response('app', { headers: { 'content-type': 'text/javascript' } }) : html();
    });
    assert.equal(await (await load('/assets/bundle.js')).text(), 'app');
    assert.equal(await (await load('/assets/bundle.js')).text(), 'app');
    assert.equal(calls, 2);
  }
});

test('storage quota errors do not block assets and order data stays out of the service worker', async () => {
  const load = worker({ match: async () => null, put: async () => { throw Error('quota'); } }, async () => new Response('style'));
  assert.equal(await (await load('/assets/app.css')).text(), 'style');
  assert.equal(load('/api/orders'), undefined);
  assert.equal(load('/api/auth'), undefined);
});

test('persistent HTML fallback is never saved and retries are bounded', async () => {
  let requests = 0, writes = 0;
  const load = worker({ match: async () => null, put: async () => { writes++; } }, async () => {
    requests++;
    return new Response('shell', { headers: { 'content-type': 'text/html' } });
  });
  await load('/assets/not-found.js');
  assert.equal(requests, 2);
  assert.equal(writes, 0);
});
