import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../remake/web/app.js', import.meta.url), 'utf8');
test('malformed stored collections do not prevent startup or overwrite stored originals', () => {
  const values = new Map(Object.entries({ library: '[null]', history: '{}', sources: '[null]', tags: 'false', settings: '[]' }));
  const context = vm.createContext({ localStorage: { getItem: key => values.get(key.split(':')[1]), setItem() { assert.fail('Startup must not overwrite malformed data'); } } });
  assert.doesNotThrow(() => vm.runInContext(source.slice(source.indexOf('function read('), source.indexOf('const presetTags')), context));
  assert.equal(vm.runInContext('library.size + history.size + customSources.length + customTags.length', context), 0);
});

test('storage quota failures keep playback running and report the problem once', () => {
  let warnings = 0;
  const context = vm.createContext({ localStorage: { setItem() { throw new Error('QuotaExceeded'); } }, notify() { warnings++; } });
  vm.runInContext(source.slice(source.indexOf('function read('), source.indexOf('const library')), context);
  assert.doesNotThrow(() => { context.write('history', []); context.write('history', []); });
  assert.equal(warnings, 1);
});

test('leaving a page cancels its pending detail request', () => {
  const controller = new AbortController();
  const context = vm.createContext({ searchRequest: controller, view: 'discover', window: { scrollTo() {} },
    document: { querySelectorAll: () => [] }, $: () => ({}), renderCollection() {}, renderContinueWatching() {} });
  vm.runInContext(source.slice(source.indexOf('function setView('), source.indexOf('function renderCollection(')), context);
  context.setView('history');
  assert.equal(controller.signal.aborted, true);
});

test('request deadline remains active while reading the response body', async () => {
  let deadline, cleared = false;
  const context = vm.createContext({ accessHash: '', AbortController, AbortSignal, DOMException,
    setTimeout: fn => { deadline = fn; return 1; }, clearTimeout: () => { cleared = true; },
    fetch: async (_url, { signal }) => ({ status: 200, ok: true, json: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })) }) });
  vm.runInContext(source.slice(source.indexOf('async function get('), source.indexOf('function openSearch(')), context);
  const pending = context.get('/api/search');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof deadline, 'function');
  deadline();
  await assert.rejects(pending);
  assert.equal(cleared, true);
});

test('a rejected play promise from an old episode cannot overwrite the next episode status', async () => {
  let rejectPlay;
  const status = {};
  const video = { currentTime: 0, duration: 100, canPlayType: () => true,
    play: () => new Promise((_, reject) => { rejectPlay = reject; }) };
  const context = vm.createContext({ URL, video, playback: { item: { lines: [{ episodes: [
    { title: 'first', url: 'https://fixture.invalid/1.m3u8' }, { title: 'second', url: 'https://fixture.invalid/2.m3u8' }
  ] }] } }, $: () => status, saveProgress() {}, releaseMedia() {}, renderEpisodes() {} });
  vm.runInContext(source.slice(source.indexOf('function playEpisode('), source.indexOf('function syncSave(')), context);
  context.playEpisode(0, 0);
  const first = context.playback;
  video.onloadedmetadata();
  context.playEpisode(0, 1);
  assert.notEqual(context.playback, first);
  rejectPlay(new Error('old autoplay rejected'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(status.textContent, '正在加载视频…');
});
