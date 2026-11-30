import assert from 'node:assert/strict';
import { test } from 'node:test';
import vercel from '../api/handler.mjs';
import netlify from '../netlify/functions/api.mjs';
import { createRequire } from 'node:module';
const { startServer } = createRequire(import.meta.url)('../remake/server.cjs');

test('Vercel adapter preserves routing, authentication and method validation', async () => {
  let status, data;
  const response = { writeHead(code) { status = code; }, end(body) { data = JSON.parse(body); } };
  await vercel({ url: '/api/handler?route=auth', query: { route: 'auth' }, method: 'GET', headers: {} }, response);
  assert.equal(status, process.env.PASSWORD ? 401 : 200);
  if (!process.env.PASSWORD) assert.equal(data.ok, true);
  await vercel({ url: '/api/handler?route=auth', query: { route: 'auth' }, method: 'POST', headers: {} }, response);
  assert.equal(status, 405);
});

test('Netlify adapter shares authentication and denies local-only custom APIs', async () => {
  globalThis.Netlify = { env: { get: () => 'fixture-password' } };
  try {
    assert.equal((await netlify(new Request('https://fixture.invalid/api/auth'))).status, 401);
    globalThis.Netlify.env.get = () => undefined;
    assert.equal((await netlify(new Request('https://fixture.invalid/api/search?q=test&source=custom-1'))).status, 400);
  } finally { delete globalThis.Netlify; }
});

test('public Node deployment uses the current UI, requires configured password and disables custom APIs', async () => {
  const server = await startServer(0, { host: '0.0.0.0', password: 'fixture-password' });
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.match(await (await fetch(origin)).text(), /id="continue-watching"/);
    assert.equal((await fetch(origin + '/api/auth')).status, 401);
    const credential = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fixture-password'))).toString('hex');
    assert.equal((await fetch(origin + '/api/search?q=test&source=custom-1', { headers: { 'X-LibreTV-Auth': credential } })).status, 400);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
