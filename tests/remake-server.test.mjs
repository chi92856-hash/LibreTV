import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const { startServer } = createRequire(import.meta.url)('../remake/server.cjs');
test('desktop backend serves the app, rejects invalid requests, and reports missing assets as 404', async () => {
  const server = await startServer(0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const home = await fetch(origin);
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-security-policy'), /object-src 'none'/);
    assert.match(await home.text(), /id="continue-watching"/);
    assert.equal((await fetch(origin + '/api/search')).status, 400);
    assert.equal((await fetch(origin + '/.env')).status, 404);
    assert.equal((await fetch(origin + '/api/search', { method: 'POST' })).status, 403);
    assert.equal((await fetch(origin + '/media/not-a-real-poster.jpg')).status, 404);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
