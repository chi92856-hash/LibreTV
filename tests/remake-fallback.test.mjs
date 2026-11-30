import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const source = fs.readFileSync(new URL('../remake/web/app.js', import.meta.url), 'utf8');
function harness(overrides = {}) {
  const status = {};
  const item = { id: '1', source: 'lizi', title: '双城之战第二季国语', year: '2024', lines: [{ episodes: [{ title: '第1集' }] }] };
  const context = vm.createContext({ playback: { item, line: 0, episode: 0, recovery: { attempted: new Set(), active: false } },
    video: { currentTime: 42, paused: false }, $: () => status, AbortController, URLSearchParams,
    keyFor: item => `${item.source}:${item.id}`, notify() {}, ...overrides });
  vm.runInContext(source.slice(source.indexOf('function matchingTitle('), source.indexOf('async function refreshSourceHealth(')), context);
  return { context, status, item };
}

test('failed line switches once while retaining episode and position', async () => {
  let args;
  const { context, item } = harness({ playEpisode(...values) { args = values; } });
  item.lines.push({ episodes: [{ title: '第1集' }] });
  await context.recoverPlayback('失败');
  assert.deepEqual(args, [1, 0, 42, true, true]);
  assert.equal(context.playback.recovery.active, false);
});

test('fallback rejects other languages and episode counts, and continues after a detail failure', async () => {
  let opened;
  const { context, item } = harness({
    get: async url => {
      if (url.startsWith('/api/search')) return { items: [
        { id: '2', source: 'baofeng', title: '双城之战第二季英语' },
        ...['3', '4', '5'].map(id => ({ id, source: 'baofeng', title: '双城之战第二季国语', year: '2024' }))
      ] };
      const id = new URL(url, 'https://fixture.invalid').searchParams.get('id');
      if (id === '3') throw new Error('Unavailable');
      return { ...item, id, source: 'baofeng', lines: [{ episodes: id === '4' ? [{}, {}] : [{}] }] };
    }, openWatch(detail, resume) { opened = { detail, resume }; }
  });
  await context.recoverPlayback('失败');
  // Four attempts including the current failed line; no unbounded source search.
  assert.equal(opened.detail.id, '5');
  assert.equal(opened.resume.position, 42);
  assert.equal(opened.resume.episode, 0);
  assert.equal(context.playback.recovery.attempted.size, 4);
});

test('fallback budget and navigation cancellation prevent loops and stale playback', async () => {
  let resolveSearch, opens = 0;
  const { context } = harness({ get: () => new Promise(resolve => { resolveSearch = resolve; }), openWatch() { opens++; } });
  const pending = context.recoverPlayback('失败');
  context.recoveryRequest.abort();
  resolveSearch({ items: [] });
  await pending;
  assert.equal(opens, 0);
  context.playback.recovery.attempted = new Set(['a', 'b', 'c', 'd']);
  await context.recoverPlayback('失败');
  assert.equal(context.playback.recovery.active, false);
});

test('legacy records migrate once without replacing newer data or deleting originals', () => {
  const old = new Map([
    ['viewingHistory', JSON.stringify([{ title: '旧影片', vod_id: 12, sourceName: '量子资源', episodeIndex: 2, playbackPosition: 38 }])],
    ['libretvSavedTitles', JSON.stringify(['收藏影片'])]
  ]);
  const writes = new Map();
  const context = vm.createContext({ localStorage: { getItem: key => old.get(key) },
    read: key => writes.get(key) || false, write: (key, value) => { writes.set(key, value); return true; },
    history: new Map(), library: new Map(), keyFor: item => `${item.source}:${item.id}` });
  vm.runInContext(source.slice(source.indexOf('function migrateLegacyCollections('), source.indexOf('function notify(')), context);
  context.migrateLegacyCollections();
  assert.equal(context.history.get('lizi:12').position, 38);
  assert.equal(context.library.get('legacy:收藏影片').title, '收藏影片');
  context.history.get('lizi:12').position = 99;
  context.migrateLegacyCollections();
  assert.equal(context.history.get('lizi:12').position, 99);
  assert.equal(old.size, 2);
});

test('health checks probe only built-in sources and reuse their recent results', async () => {
  const { handleApi } = createRequire(import.meta.url)('../remake/api.cjs');
  const previous = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async url => {
    requests++;
    assert.ok(['cj.lziapi.com', 'bfzyapi.com'].includes(new URL(url).hostname));
    return Response.json({ list: [] });
  };
  try {
    const url = new Request('https://fixture.invalid/api/source-health?url=http://127.0.0.1');
    const data = await (await handleApi(url)).json();
    assert.equal(data.sources.length, 2);
    assert.ok(data.sources.every(item => item.available));
    await handleApi(url);
    assert.equal(requests, 2);
  } finally { globalThis.fetch = previous; }
});
