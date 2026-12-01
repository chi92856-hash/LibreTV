import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const { handleDesktopApi } = createRequire(import.meta.url)('../remake/desktop-api.cjs');
const options = { allowCustom: true, cloudFallback: true };
const item = { id: '97222', source: 'lizi', title: '英雄联盟：双城之战第二季国语' };
const request = path => new Request('http://127.0.0.1:8901' + path);

async function withFetch(fetcher, run) {
  const previous = globalThis.fetch;
  globalThis.fetch = fetcher;
  try { await run(); } finally { globalThis.fetch = previous; }
}

test('healthy direct search does not use the cloud', async () => {
  await withFetch(async url => {
    assert.equal(new URL(url).hostname, 'cj.lziapi.com');
    return Response.json({ list: [{ vod_id: 1, vod_name: 'Direct' }] });
  }, async () => {
    const result = await handleDesktopApi(request('/api/search?q=test&source=lizi'), {}, options);
    assert.equal((await result.json()).items[0].title, 'Direct');
    assert.equal(result.headers.get('X-LibreTV-Route'), null);
  });
});

test('timed-out search uses only the fixed cloud catalog and never forwards credentials or extra parameters', async () => {
  let calls = 0;
  await withFetch(async (input, init) => {
    const url = new URL(input);
    if (url.hostname !== 'libretv-chi-am3.pages.dev') throw new DOMException('Timeout', 'TimeoutError');
    calls++;
    assert.equal(url.pathname, '/api/search');
    assert.equal(url.searchParams.get('q'), '双城之战');
    assert.equal(url.searchParams.has('secret'), false);
    assert.equal(init.redirect, 'manual');
    assert.equal(new Headers(init.headers).get('X-LibreTV-Auth'), null);
    assert.ok(init.signal instanceof AbortSignal);
    return Response.json({ items: [item], partial: false });
  }, async () => {
    const input = new Request('http://127.0.0.1:8901/api/search?q=双城之战&secret=private', { headers: { 'X-LibreTV-Auth': 'local-only' } });
    const result = await handleDesktopApi(input, {}, options);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('X-LibreTV-Route'), 'cloud');
    assert.equal((await result.json()).items[0].id, item.id);
    assert.equal(calls, 1);
  });
});

test('partial searches keep direct results and merge cloud matches without duplicates', async () => {
  await withFetch(async input => {
    const host = new URL(input).hostname;
    if (host === 'cj.lziapi.com') return Response.json({ list: [{ vod_id: 97222, vod_name: item.title }] });
    if (host === 'bfzyapi.com') throw new Error('Unavailable');
    return Response.json({ items: [item, { ...item, id: '22', source: 'baofeng' }], partial: false });
  }, async () => {
    const data = await (await handleDesktopApi(request('/api/search?q=双城之战'), {}, options)).json();
    assert.equal(data.items.length, 2);
    assert.equal(data.partial, false);
  });
});

test('details and health checks also recover through the cloud', async () => {
  await withFetch(async input => {
    const url = new URL(input);
    if (url.hostname !== 'libretv-chi-am3.pages.dev') throw new Error('Unavailable');
    if (url.pathname === '/api/detail') return Response.json({ ...item, lines: [{ name: 'lzm3u8', episodes: [{ title: '第1集', url: 'https://fixture.invalid/1.m3u8' }] }] });
    return Response.json({ sources: ['lizi', 'baofeng'].map(id => ({ id, available: true })) });
  }, async () => {
    const result = await handleDesktopApi(request('/api/detail?id=97222&source=lizi'), {}, options);
    assert.equal((await result.json()).lines[0].episodes.length, 1);
    const health = await (await handleDesktopApi(request('/api/source-health'), {}, options)).json();
    assert.ok(health.sources.every(source => source.available));
    assert.equal(health.sources.find(source => source.id === 'baofeng').via, 'cloud');
  });
});

test('invalid requests, authentication and custom APIs cannot trigger a cloud relay', async () => {
  let cloudCalls = 0;
  await withFetch(async input => {
    if (new URL(input).hostname === 'libretv-chi-am3.pages.dev') cloudCalls++;
    throw new Error('Unavailable');
  }, async () => {
    assert.equal((await handleDesktopApi(request('/api/search?q=test'), { PASSWORD: 'fixture' }, options)).status, 401);
    assert.equal((await handleDesktopApi(request('/api/search'), {}, options)).status, 400);
    assert.equal((await handleDesktopApi(request('/api/detail?id=not-valid&source=lizi'), {}, options)).status, 400);
    const custom = new Request('http://127.0.0.1:8901/api/search?q=test&source=custom-fixture', { headers: { 'Sec-Fetch-Site': 'same-origin', 'X-LibreTV-Endpoint': 'https://fixture.invalid/api' } });
    assert.equal((await handleDesktopApi(custom, {}, options)).status, 502);
    assert.equal((await handleDesktopApi(request('/api/search?q=test'), {}, { ...options, cloudFallback: false })).status, 502);
    assert.equal(cloudCalls, 0);
  });
});

test('cloud outages, redirects, malformed data and wrong detail IDs retain the local error', async () => {
  for (const cloudResult of [() => Response.redirect('https://untrusted.invalid'), () => new Response('not json'), () => Response.json({ id: 'wrong', source: 'lizi', title: 'Wrong', lines: [] })]) {
    await withFetch(async input => {
      if (new URL(input).hostname !== 'libretv-chi-am3.pages.dev') throw new Error('Unavailable');
      return cloudResult();
    }, async () => {
      const result = await handleDesktopApi(request('/api/detail?id=97222&source=lizi'), {}, options);
      assert.equal(result.status, 502);
    });
  }
});
