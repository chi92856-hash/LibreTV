const icons = {
  brand: '<path d="M4 6h12v12H4z"/><path d="m9 9 5 3-5 3z" fill="currentColor"/><path d="M19 8v8"/>',
  compass: '<circle cx="12" cy="12" r="8"/><path d="m15 9-2 4-4 2 2-4z"/>',
  history: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  bookmark: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  sliders: '<path d="M4 8h16M4 16h16M9 5v6m6 2v6"/>',
  minus: '<path d="M6 12h12"/>', square: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  restore: '<rect x="5" y="9" width="10" height="10" rx="1"/><path d="M9 5h10v10"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>', play: '<path d="m8 5 11 7-11 7z" fill="currentColor"/>',
  pause: '<path d="M9 5v14m6-14v14"/>', left: '<path d="m14 6-6 6 6 6"/>', right: '<path d="m10 6 6 6-6 6"/>',
  refresh: '<path d="M19 10a7 7 0 0 0-12-3L5 9m0-4v4h4m-4 5a7 7 0 0 0 12 3l2-2m0 4v-4h-4"/>'
};
const $ = selector => document.querySelector(selector);
function draw(element, name) {
  element.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
document.querySelectorAll('[data-icon]').forEach(element => draw(element, element.dataset.icon));

const picks = [
  ['interstellar', '星际穿越', '2014', '科幻 / 冒险', 'movie', '穿越虫洞，寻找人类的新家园。'],
  ['dune', '沙丘2', '2024', '科幻 / 冒险', 'movie', '保罗与弗雷曼人并肩走进厄拉克斯的沙漠。'],
  ['blade', '银翼杀手2049', '2017', '科幻 / 悬疑', 'movie', '一名银翼杀手踏上追查旧日秘密的旅程。'],
  ['severance', '人生切割术', '2022', '剧情 / 悬疑', 'series', '工作与生活的记忆被切开，直到两端开始交汇。'],
  ['arcane', '英雄联盟：双城之战', '2021', '动画 / 奇幻', 'series', '姐妹两人在双城的冲突中走向不同道路。'],
  ['last', '最后生还者', '2023', '剧情 / 冒险', 'series', '乔尔护送艾莉穿过疫情后的美国。']
].map(([id, title, year, genre, kind, note]) => ({ id, title, year, genre, kind, note, poster: `/media/${id}.jpg` }));
const shelfPicks = [...picks, ...[
  ['inception', '盗梦空间', '2010', '科幻 / 悬疑', 'movie'],
  ['matrix', '黑客帝国', '1999', '科幻 / 动作', 'movie'],
  ['arrival', '降临', '2016', '科幻 / 剧情', 'movie'],
  ['breaking-bad', '绝命毒师', '2008', '剧情 / 犯罪', 'series'],
  ['dark', '暗黑', '2017', '科幻 / 悬疑', 'series'],
  ['better-call-saul', '风骚律师', '2015', '剧情 / 犯罪', 'series']
].map(([id, title, year, genre, kind]) => ({ id, title, year, genre, kind, poster: `/media/${id}.jpg` }))];
function read(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(`libretv-remake:${key}`));
    if (Array.isArray(fallback)) return Array.isArray(value) ? value : fallback;
    if (fallback && typeof fallback === 'object') return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
    return typeof value === typeof fallback ? value : fallback;
  }
  catch { return fallback; }
}
let storageWarningShown = false;
function write(key, value) {
  try { localStorage.setItem(`libretv-remake:${key}`, JSON.stringify(value)); return true; }
  catch {
    if (!storageWarningShown) { storageWarningShown = true; notify('本机存储不可用，本次更改可能无法保存。'); }
    return false;
  }
}
function readCollection(key) {
  return new Map(read(key, []).filter(entry => Array.isArray(entry) && entry.length === 2 && typeof entry[0] === 'string' &&
    entry[1] && typeof entry[1] === 'object' && typeof entry[1].title === 'string' && typeof entry[1].source === 'string' &&
    ['string', 'number'].includes(typeof entry[1].id)));
}
const library = readCollection('library');
const history = readCollection('history');
const settings = { source: '', autoNext: false, ...read('settings', {}) };
settings.autoNext = settings.autoNext === true;
const customSources = read('sources', []).filter(item => item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.endpoint === 'string');
const customTags = read('tags', []).filter(item => item && typeof item.id === 'string' && typeof item.name === 'string');
const presetTags = [...new Set(shelfPicks.flatMap(item => item.genre.split(' / ')))].map(name => ({ id: `preset-${name}`, name }));
const findTag = id => customTags.find(tag => tag.id === id) || presetTags.find(tag => tag.id === id);
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const pointer = matchMedia('(hover: hover) and (pointer: fine)');
const video = $('#video');
const searchDialog = $('#search');
const settingsDialog = $('#settings');
const tagDialog = $('#tag-dialog');
const panelOrigins = new WeakMap();
const searchInput = $('#search-form input');
let view = 'discover';
let previousView = 'discover';
let kind = 'all';
let recommendationRequest;
let liveBatch;
const recommendationOffsets = new Map();
const seenRecommendations = new Set();
let featureIndex = 0;
let rotationPaused = !motion.matches;
let rotation;
let toastTimer;
let searchRequest;
let playback;
let hls;
let lastSave = 0;
let accessHash = read('accessHash', '');
try { accessHash ||= localStorage.getItem('passwordHash') || localStorage.getItem('proxyAuthHash') || ''; } catch { /* Storage may be disabled. */ }
let accessRequest;
let recoveryRequest;

function migrateLegacyCollections() {
  try {
    if (read('legacyMigrated', false)) return;
    const oldHistory = JSON.parse(localStorage.getItem('viewingHistory') || '[]');
    const oldLibrary = JSON.parse(localStorage.getItem('libretvSavedTitles') || '[]');
    for (const entry of Array.isArray(oldHistory) ? oldHistory : []) {
      if (!entry || typeof entry.title !== 'string') continue;
      const source = /量子|liangzi|lizi/.test(`${entry.sourceName} ${entry.sourceCode}`) ? 'lizi' : /暴风|baofeng/.test(`${entry.sourceName} ${entry.sourceCode}`) ? 'baofeng' : 'legacy';
      const id = source !== 'legacy' && /^\d{1,16}$/.test(String(entry.vod_id)) ? String(entry.vod_id) : entry.title;
      const item = { id, source: /^\d{1,16}$/.test(id) ? source : 'legacy', title: entry.title,
        episode: Math.max(0, Number(entry.episodeIndex) || 0), position: Math.max(0, Number(entry.playbackPosition) || 0),
        duration: Math.max(0, Number(entry.duration) || 0), time: Number(entry.timestamp) || 0 };
      if (!history.has(keyFor(item))) history.set(keyFor(item), item);
    }
    for (const title of Array.isArray(oldLibrary) ? oldLibrary : []) {
      if (typeof title !== 'string' || [...library.values()].some(item => item.title === title)) continue;
      const item = { id: title, source: 'legacy', title };
      library.set(keyFor(item), item);
    }
    if (write('history', [...history]) && write('library', [...library])) write('legacyMigrated', true);
  } catch { /* Leave original records intact when legacy data is unreadable. */ }
}

function notify(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2000);
}
function titleMeta(item) {
  return [item.year, item.genre, item.provider].filter(Boolean).join(' · ');
}
function card(item, open, meta = titleMeta(item)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'poster';
  const cover = document.createElement('span');
  cover.className = 'poster-image';
  if (item.poster) {
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.src = item.poster;
    image.addEventListener('error', () => image.remove(), { once: true });
    cover.append(image);
  }
  const title = document.createElement('strong');
  title.textContent = item.title;
  const caption = document.createElement('small');
  caption.textContent = meta;
  button.append(cover, title, caption);
  button.addEventListener('click', open);
  return button;
}
function renderCatalog() {
  const tag = findTag(kind);
  const items = liveBatch || shelfPicks.filter(item => tag
    ? `${item.title} ${item.genre} ${item.year}`.toLowerCase().includes(tag.name.toLowerCase())
    : kind === 'all' || item.kind === kind);
  $('#catalog-empty').hidden = !tag || items.length > 0;
  const next = $('#shuffle-shelf');
  next.disabled = Boolean(recommendationRequest) || recommendationOffsets.get(recommendationKey()) === null;
  next.title = recommendationOffsets.get(recommendationKey()) === null ? '当前分类没有更多推荐' : '获取新一批推荐影片';
  const visible = items.slice(0, liveBatch || kind === 'all' ? 6 : 3);
  for (const item of visible) seenRecommendations.add(recommendationTitle(item.title));
  $('#catalog').replaceChildren(...visible.map(item => card(item, () => openSearch(item.title))));
  if (motion.matches) $('#catalog').animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
}
function recommendationTitle(title) {
  return title.normalize('NFKC').trim().toLowerCase();
}
function recommendationKey() {
  return findTag(kind)?.name || kind;
}
function resetRecommendations() {
  recommendationRequest?.abort();
  recommendationRequest = undefined;
  liveBatch = undefined;
  $('#recommend-status').hidden = true;
}
async function refreshRecommendations() {
  if (recommendationRequest) return;
  const key = recommendationKey();
  let offset = recommendationOffsets.has(key) ? recommendationOffsets.get(key) : 0;
  if (offset === null) return;
  const request = new AbortController();
  recommendationRequest = request;
  const button = $('#shuffle-shelf');
  const status = $('#recommend-status');
  button.disabled = true;
  status.hidden = false;
  status.textContent = '正在获取新推荐…';
  const tag = findTag(kind);
  try {
    for (let page = 0; page < 3 && offset !== null; page++) {
      const params = new URLSearchParams({ kind: tag ? 'all' : kind, tag: tag?.name || '热门', offset });
      const data = await get(`/api/recommendations?${params}`, request.signal);
      if (request.signal.aborted) return;
      offset = data.nextOffset;
      recommendationOffsets.set(key, offset);
      const fresh = [];
      for (const item of data.items) {
        const title = recommendationTitle(item.title);
        if (seenRecommendations.has(title) || fresh.some(entry => recommendationTitle(entry.title) === title)) continue;
        fresh.push(item);
      }
      if (fresh.length) {
        liveBatch = fresh;
        status.hidden = true;
        return;
      }
    }
    status.textContent = offset === null ? '这个分类暂无更多新推荐。' : '刚才几批都已看过，可以再换一批。';
  } catch {
    if (!request.signal.aborted) status.textContent = '推荐暂时加载失败，点「换一批」重试。';
  } finally {
    if (recommendationRequest === request) {
      recommendationRequest = undefined;
      renderCatalog();
    }
  }
}
function showFeature(index) {
  featureIndex = (index + picks.length) % picks.length;
  const item = picks[featureIndex];
  const art = $('.feature-art');
  const image = document.createElement('img');
  image.alt = '';
  image.src = item.id === 'interstellar' ? '/media/interstellar-wide.jpg' : item.poster;
  art.replaceChildren(image);
  $('#feature-title').textContent = item.title;
  $('#feature-meta').textContent = titleMeta(item);
  $('#feature-note').textContent = item.note;
  $('#feature-count').textContent = `${featureIndex + 1} / ${picks.length}`;
  if (motion.matches) image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
}
function updateRotation() {
  clearInterval(rotation);
  const button = $('#feature-pause');
  button.setAttribute('aria-label', rotationPaused ? '继续轮播' : '暂停轮播');
  draw(button.firstElementChild, rotationPaused ? 'play' : 'pause');
  if (!rotationPaused) rotation = setInterval(() => {
    if (view === 'discover' && !document.hidden && !document.querySelector('dialog[open]') && !$('.feature').matches(':hover, :focus-within')) showFeature(featureIndex + 1);
  }, 6500);
}

function setView(next) {
  if (next !== 'watch') searchRequest?.abort();
  if (view === 'watch' && next !== 'watch') stopPlayback();
  view = next;
  $('#discover').hidden = next !== 'discover';
  $('#collection').hidden = !['history', 'library'].includes(next);
  $('#watch').hidden = next !== 'watch';
  document.querySelectorAll('.navigation [data-view]').forEach(button => {
    if (button.dataset.view === next) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  if (next === 'history' || next === 'library') renderCollection(next);
  if (next === 'discover') renderContinueWatching();
  window.scrollTo(0, 0);
}
function renderCollection(next) {
  const items = next === 'history' ? [...history.values()].sort((a, b) => b.time - a.time) : [...library.values()];
  $('#collection-title').textContent = next === 'history' ? '观看历史' : '我的片单';
  $('#collection-status').textContent = items.length ? `${items.length} 部影片` : next === 'history' ? '播放一部影片后，可以从这里接着看。' : '打开影片详情，即可加入片单。';
  $('#collection-items').replaceChildren(...items.map(item => card(item, () => openSaved(item), item.position ? `已观看 ${Math.floor(item.position / 60)} 分钟` : titleMeta(item))));
}
function renderContinueWatching() {
  const items = [...history.values()].filter(item => item.position > 0).sort((a, b) => b.time - a.time).slice(0, 2);
  $('#continue-watching').hidden = items.length === 0;
  $('#continue-items').replaceChildren(...items.map(item => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'continue-item';
    if (item.poster) {
      const image = document.createElement('img');
      image.src = item.poster;
      image.alt = '';
      image.addEventListener('error', () => image.remove(), { once: true });
      button.append(image);
    }
    const copy = document.createElement('span');
    copy.className = 'continue-copy';
    const title = document.createElement('strong');
    title.textContent = item.title;
    const meta = document.createElement('small');
    meta.textContent = `已观看 ${Math.floor(item.position / 60)} 分 ${Math.floor(item.position % 60)} 秒`;
    copy.append(title, meta);
    if (item.duration > 0) {
      const progress = document.createElement('progress');
      progress.max = item.duration;
      progress.value = item.position;
      progress.setAttribute('aria-label', `${item.title}观看进度`);
      copy.append(progress);
    }
    const play = document.createElement('span');
    draw(play, 'play');
    button.append(copy, play);
    button.addEventListener('click', () => openSaved(item));
    return button;
  }));
}
function openSaved(item) {
  if (item.source === 'legacy') return openSearch(item.title);
  if (item.direct) return openWatch(item, { resume: item.position || 0 });
  return openDetail(item, item);
}
async function get(path, signal, source) {
  const headers = source ? { 'X-LibreTV-Endpoint': source.endpoint } : {};
  if (accessHash) headers['X-LibreTV-Auth'] = accessHash;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  const requestSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  let response, data;
  try {
    response = await fetch(path, { signal: requestSignal, headers });
    data = await response.json();
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) throw new Error('请求超时，请检查网络或切换片源。');
    throw error;
  } finally { clearTimeout(timeout); }
  if (response.status === 401) {
    if (signal?.aborted) throw new DOMException('Request aborted', 'AbortError');
    await requestAccess();
    if (signal?.aborted) throw new DOMException('Request aborted', 'AbortError');
    return get(path, signal, source);
  }
  if (!response.ok) throw new Error(data.error || '请求失败');
  return data;
}
function openSearch(title = '') {
  if (!searchDialog.open) openPanel(searchDialog, document.activeElement);
  if (title) {
    searchInput.value = title;
    search(title);
  }
  searchInput.focus();
}
async function search(term) {
  term = term.trim();
  if (!term) return;
  searchRequest?.abort();
  const request = new AbortController();
  searchRequest = request;
  const status = $('#search-status');
  const results = $('#search-results');
  status.textContent = '正在查找片源…';
  results.replaceChildren();
  try {
    const keys = settings.source ? [settings.source] : ['', ...customSources.map(source => source.id)];
    const responses = await Promise.allSettled(keys.map(async key => {
      const source = customSources.find(item => item.id === key);
      const params = new URLSearchParams({ q: term, source: key });
      const data = await get(`/api/search?${params}`, request.signal, source);
      if (source) for (const item of data.items) item.provider = source.name;
      return data;
    }));
    if (request.signal.aborted) return;
    if (responses.every(result => result.status === 'rejected')) throw responses[0].reason;
    const data = {
      items: responses.flatMap(result => result.value?.items || []),
      partial: responses.some(result => result.status === 'rejected' || result.value.partial)
    };
    status.textContent = data.items.length ? `${data.items.length} 条结果${data.partial ? '，部分片源暂不可用' : ''}` : '没有找到影片，试试其他片名。';
    results.replaceChildren(...data.items.map(item => {
      const button = document.createElement('button');
      button.type = 'button';
      const title = document.createElement('strong');
      title.textContent = item.title;
      const meta = document.createElement('small');
      meta.textContent = [item.year, item.provider].filter(Boolean).join(' · ');
      button.append(title, meta);
      button.addEventListener('click', () => openDetail(item));
      return button;
    }));
  } catch (error) {
    if (!request.signal.aborted) status.textContent = error.message;
  }
}
async function openDetail(item, resume = {}) {
  searchRequest?.abort();
  const request = new AbortController();
  searchRequest = request;
  if (searchDialog.open) $('#search-status').textContent = '正在读取播放线路…';
  else notify('正在读取播放线路…');
  try {
    const source = customSources.find(entry => entry.id === item.source);
    if (item.source.startsWith('custom-') && !source) throw new Error('此片源已移除，请重新搜索影片。');
    const params = new URLSearchParams({ id: item.id, source: item.source });
    const detail = await get(`/api/detail?${params}`, request.signal, source);
    if (source) detail.provider = source.name;
    if (!request.signal.aborted) openWatch(detail, resume);
  } catch (error) {
    if (request.signal.aborted) return;
    if (searchDialog.open) $('#search-status').textContent = error.message;
    else notify(error.message);
  }
}
function keyFor(item) {
  return `${item.source}:${item.id}`;
}
function snapshot(item) {
  return { id: item.id, source: item.source, title: item.title, year: item.year, genre: item.genre, poster: item.poster, provider: item.provider, ...(item.direct ? { direct: true, lines: item.lines } : {}) };
}
function saveProgress() {
  if (!playback?.started) return;
  const { item, line, episode } = playback;
  history.set(keyFor(item), { ...snapshot(item), line, episode, position: video.currentTime || 0, duration: Number.isFinite(video.duration) ? video.duration : 0, time: Date.now() });
  write('history', [...history].sort((a, b) => b[1].time - a[1].time).slice(0, 80));
}
function releaseMedia() {
  recoveryRequest?.abort();
  recoveryRequest = null;
  hls?.destroy();
  hls = null;
  video.pause();
  video.removeAttribute('src');
  video.load();
}
function stopPlayback() {
  saveProgress();
  playback = null;
  releaseMedia();
}
function openWatch(item, resume = {}) {
  if (view !== 'watch') previousView = view;
  stopPlayback();
  for (const dialog of [searchDialog, settingsDialog]) if (dialog.open) dialog.close();
  setView('watch');
  const line = item.lines[resume.line] ? resume.line : 0;
  const episode = item.lines[line]?.episodes[resume.episode] ? resume.episode : 0;
  playback = { item, line, episode, started: false, recovery: resume.recovery || { attempted: new Set(), active: false } };
  $('#watch-title').textContent = item.title;
  $('#watch-meta').textContent = titleMeta(item);
  video.poster = item.poster || '';
  syncSave();
  renderEpisodes();
  // Removing non-media lines may change a saved line index, but not its episode position.
  const position = episode === resume.episode ? resume.position ?? resume.resume : resume.resume;
  if (item.lines.length) playEpisode(line, episode, position, resume.autoplay === true, Boolean(resume.recovery));
  else $('#play-status').textContent = '这个片源没有可用的播放线路。';
}
function choices(items, active, onClick) {
  return items.map((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item.name || item.title;
    button.setAttribute('aria-pressed', String(index === active));
    button.addEventListener('click', () => onClick(index));
    return button;
  });
}
function renderEpisodes() {
  const { item, line, episode } = playback;
  const entries = item.lines[line]?.episodes || [];
  $('#lines').replaceChildren(...choices(item.lines, line, index => playEpisode(index, 0)));
  $('#episodes').replaceChildren(...choices(entries, episode, index => playEpisode(line, index)));
  $('#next').disabled = episode + 1 >= entries.length;
}
function playEpisode(line, episode, position = 0, autoplay = true, recovering = false) {
  const entry = playback?.item.lines[line]?.episodes[episode];
  if (!entry) return;
  saveProgress();
  playback = { ...playback, line, episode, started: false,
    recovery: recovering ? playback.recovery : { attempted: new Set(), active: false } };
  releaseMedia();
  renderEpisodes();
  const current = playback;
  const status = $('#play-status');
  status.textContent = '正在加载视频…';
  video.onloadedmetadata = () => {
    if (current !== playback) return;
    if (position > 0 && Number.isFinite(video.duration)) video.currentTime = Math.min(position, video.duration);
    status.textContent = entry.title;
    if (autoplay) video.play().catch(() => { if (current === playback) status.textContent = '点击播放器中的播放按钮继续。'; });
  };
  const isHls = /\.m3u8$/i.test(new URL(entry.url).pathname);
  if (isHls && !video.canPlayType('application/vnd.apple.mpegurl') && window.Hls?.isSupported()) {
    hls = new Hls();
    const activeHls = hls;
    let failures = 0;
    let lastTime = video.currentTime;
    const onProgress = () => {
      if (!video.paused && video.currentTime > lastTime && video.currentTime - lastTime < 2) {
        failures = 0;
        status.textContent = entry.title;
      }
      lastTime = video.currentTime;
    };
    video.addEventListener('timeupdate', onProgress);
    activeHls.on(Hls.Events.DESTROYING, () => video.removeEventListener('timeupdate', onProgress));
    activeHls.on(Hls.Events.ERROR, (_event, data) => {
      if (hls !== activeHls || !data.fatal) return;
      // Bound consecutive recovery attempts; successful playback renews the budget.
      const code = data.response?.code;
      const permanent = code >= 400 && code < 500 && code !== 408 && code !== 429;
      if (++failures <= 2 && !permanent) {
        status.textContent = '连接中断，正在恢复播放…';
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          if (data.details === 'manifestLoadError' || data.details === 'manifestLoadTimeOut') activeHls.loadSource(entry.url);
          else activeHls.startLoad(video.currentTime);
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          activeHls.recoverMediaError();
          return;
        }
      }
      status.textContent = `播放失败：${code ? `HTTP ${code}` : data.details || '视频加载或解码失败'}，请尝试其他片源。`;
      activeHls.stopLoad();
      recoverPlayback(status.textContent);
    });
    hls.loadSource(entry.url);
    hls.attachMedia(video);
  } else video.src = entry.url;
}
function syncSave() {
  const saved = library.has(keyFor(playback.item));
  $('#save').setAttribute('aria-pressed', String(saved));
  $('#save').lastElementChild.textContent = saved ? '已加入片单' : '加入片单';
}
function matchingTitle(title) {
  return String(title || '').normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '').replace(/(国语|英语)版$/, '$1');
}
async function recoverPlayback(reason) {
  const current = playback;
  if (!current || current.recovery.active || current.item.direct) return;
  const recovery = current.recovery;
  recovery.attempted.add(`${keyFor(current.item)}:${current.line}`);
  if (recovery.attempted.size >= 4) return;
  recovery.active = true;
  const position = video.currentTime || 0;
  const autoplay = !video.paused;
  const request = new AbortController();
  recoveryRequest = request;
  const status = $('#play-status');
  const isCurrent = () => current === playback && !request.signal.aborted;
  status.textContent = '线路失效，正在检查其他片源…';
  try {
    const nextLine = current.item.lines.findIndex((line, index) => line.episodes[current.episode] && !recovery.attempted.has(`${keyFor(current.item)}:${index}`));
    if (nextLine >= 0) {
      recovery.active = false;
      playEpisode(nextLine, current.episode, position, autoplay, true);
      return;
    }
    // Same title, season, language and year only; never silently switch to a different work.
    const query = current.item.title.replace(/(国语|英语)(版)?$/, '');
    const data = await get(`/api/search?${new URLSearchParams({ q: query })}`, request.signal);
    const candidates = data.items.filter(item => item.source !== current.item.source && matchingTitle(item.title) === matchingTitle(current.item.title) &&
      (!item.year || !current.item.year || item.year === current.item.year) && ![...recovery.attempted].some(key => key.startsWith(keyFor(item) + ':')));
    for (const item of candidates) {
      if (!isCurrent() || recovery.attempted.size >= 4) break;
      recovery.attempted.add(`${keyFor(item)}:0`);
      let detail;
      try { detail = await get(`/api/detail?${new URLSearchParams({ id: item.id, source: item.source })}`, request.signal); }
      catch { continue; }
      if (!isCurrent()) return;
      if (!detail.lines[0]?.episodes[current.episode] || detail.lines[0].episodes.length !== current.item.lines[current.line].episodes.length) continue;
      recovery.active = false;
      openWatch(detail, { episode: current.episode, position, autoplay, recovery });
      notify(`已切换到${item.provider || '其他片源'}`);
      return;
    }
    if (isCurrent()) status.textContent = `${reason} 未找到同版本的其他可用片源。`;
  } catch {
    if (isCurrent()) status.textContent = `${reason} 自动切换未成功，请手动选择其他搜索结果。`;
  } finally { recovery.active = false; }
}
async function refreshSourceHealth() {
  const output = $('#source-health');
  output.textContent = '正在检查片源连接…';
  try {
    const result = await get('/api/source-health');
    output.textContent = result.sources.map(source => `${source.name}：${source.available ? `可连接${source.via === 'cloud' ? '（云端）' : ''}` : '暂不可连接'}`).join('；');
  } catch (error) { output.textContent = error.message; }
}
$('#save').addEventListener('click', () => {
  const item = playback.item;
  const key = keyFor(item);
  if (library.has(key)) library.delete(key);
  else library.set(key, snapshot(item));
  write('library', [...library]);
  syncSave();
});
function nextEpisode() {
  if (playback) playEpisode(playback.line, playback.episode + 1);
}
$('#next').addEventListener('click', nextEpisode);
$('#back').addEventListener('click', () => setView(previousView));
video.addEventListener('playing', () => { if (playback) { playback.started = true; saveProgress(); } });
video.addEventListener('timeupdate', () => {
  if (Date.now() - lastSave > 4000) { lastSave = Date.now(); saveProgress(); }
});
video.addEventListener('pause', saveProgress);
video.addEventListener('error', () => {
  if (!playback || !video.error) return;
  const messages = { 1: '播放请求被中止', 2: '视频网络连接失败', 3: '视频解码失败，当前设备可能不支持该编码', 4: '播放地址不可用或不是有效视频' };
  $('#play-status').textContent = `播放失败：${messages[video.error.code] || '未知媒体错误'}，请尝试其他片源。`;
  if (video.error.code !== 1) recoverPlayback($('#play-status').textContent);
});
video.addEventListener('ended', () => { if (settings.autoNext) nextEpisode(); });
window.addEventListener('pagehide', saveProgress);

document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
$('.shelf').addEventListener('click', event => {
  const button = event.target.closest('[data-kind]');
  if (!button) return;
  kind = findTag(button.dataset.kind) && kind === button.dataset.kind ? 'all' : button.dataset.kind;
  resetRecommendations();
  updateFilterSelection();
  renderCatalog();
});
$('#shuffle-shelf').addEventListener('click', refreshRecommendations);
document.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => {
  showFeature(featureIndex + Number(button.dataset.step));
  updateRotation();
}));
$('#feature-pause').addEventListener('click', () => { rotationPaused = !rotationPaused; updateRotation(); });
$('#feature-search').addEventListener('click', () => openSearch(picks[featureIndex].title));
$('[data-dialog="search"]').addEventListener('click', () => openSearch());
$('[data-dialog="settings"]').addEventListener('click', event => { openPanel(settingsDialog, event.currentTarget); refreshSourceHealth(); });
$('#quick-source').addEventListener('click', () => {
  openPanel(settingsDialog, $('#quick-source'));
  $('#source').focus();
  refreshSourceHealth();
});
document.querySelectorAll('[data-dismiss]').forEach(button => button.addEventListener('click', () => closePanel(button.closest('dialog'))));
searchDialog.addEventListener('close', () => searchRequest?.abort());
$('#search-form').addEventListener('submit', event => { event.preventDefault(); search(searchInput.value); });
const sourceSelect = $('#source');
const builtInSources = [...sourceSelect.options].map(option => option.value);
const apiForm = $('#api-form');
const tagForm = $('#tag-form');
let editingSource;
let editingTag;

function managedRow(name, edit, remove) {
  const row = document.createElement('div');
  const text = document.createElement('span');
  text.textContent = name;
  row.append(text);
  for (const [label, action] of [['编辑', edit], ['移除', remove]]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'glass';
    button.textContent = label;
    button.setAttribute('aria-label', `${label}${name}`);
    button.addEventListener('click', action);
    row.append(button);
  }
  return row;
}
function resetEditor(form, label) {
  form.reset();
  form.querySelector('[type="submit"]').textContent = label;
}
function renderSources() {
  for (const option of [...sourceSelect.options]) if (!builtInSources.includes(option.value)) option.remove();
  for (const source of customSources) sourceSelect.add(new Option(source.name, source.id));
  if (![...sourceSelect.options].some(option => option.value === settings.source)) {
    settings.source = '';
    write('settings', settings);
  }
  sourceSelect.value = settings.source;
  $('#api-list').replaceChildren(...customSources.map(source => managedRow(source.name, () => {
    editingSource = source.id;
    apiForm.elements.name.value = source.name;
    apiForm.elements.endpoint.value = source.endpoint;
    apiForm.querySelector('[type="submit"]').textContent = '保存 API';
    apiForm.elements.name.focus();
  }, () => {
    customSources.splice(customSources.indexOf(source), 1);
    if (editingSource === source.id) {
      editingSource = undefined;
      resetEditor(apiForm, '添加 API');
    }
    write('sources', customSources);
    renderSources();
  })));
}
apiForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = apiForm.elements.name.value.trim();
  const endpoint = new URL(apiForm.elements.endpoint.value);
  const status = $('#api-status');
  if (!name || !['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.hash) {
    status.textContent = '请输入片源名称及有效的 HTTP 或 HTTPS 采集地址。';
    return;
  }
  if (customSources.some(source => source.endpoint === endpoint.href && source.id !== editingSource)) {
    status.textContent = '这个 API 已经添加。';
    return;
  }
  const existing = customSources.find(source => source.id === editingSource);
  if (existing) Object.assign(existing, { name, endpoint: endpoint.href });
  else customSources.push({ id: 'custom-' + crypto.randomUUID(), name, endpoint: endpoint.href });
  write('sources', customSources);
  editingSource = undefined;
  resetEditor(apiForm, '添加 API');
  renderSources();
  status.textContent = '已保存，可在上方选择此片源。';
});
function updateFilterSelection() {
  document.querySelectorAll('.shelf [data-kind]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.kind === kind)));
}
function renderTags() {
  const rail = $('#shelf-tags');
  const tags = [...presetTags.filter(preset => !customTags.some(tag => tag.name === preset.name)), ...customTags];
  rail.replaceChildren();
  for (const tag of tags) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.kind = tag.id;
    button.className = 'glass';
    button.textContent = tag.name;
    rail.append(button);
  }
  if (![...document.querySelectorAll('.shelf [data-kind]')].some(button => button.dataset.kind === kind)) kind = 'all';
  resetRecommendations();
  updateFilterSelection();
  $('#tag-list').replaceChildren(...customTags.map(tag => managedRow(tag.name, () => {
    editingTag = tag.id;
    tagForm.elements.tag.value = tag.name;
    tagForm.querySelector('[type="submit"]').textContent = '保存标签';
    tagForm.elements.tag.focus();
  }, () => {
    customTags.splice(customTags.indexOf(tag), 1);
    if (editingTag === tag.id) {
      editingTag = undefined;
      resetEditor(tagForm, '添加标签');
    }
    write('tags', customTags);
    renderTags();
  })));
  renderCatalog();
}
tagForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = tagForm.elements.tag.value.trim();
  const status = $('#tag-status');
  const existing = customTags.find(tag => tag.id === editingTag);
  if (!name || ['全部', '电影', '剧集'].includes(name) || presetTags.some(tag => tag.name === name && existing?.name !== name) ||
      customTags.some(tag => tag.name.toLowerCase() === name.toLowerCase() && tag.id !== editingTag)) {
    status.textContent = '请输入一个未使用的标签名称。';
    return;
  }
  if (existing) existing.name = name;
  else customTags.push({ id: crypto.randomUUID(), name });
  write('tags', customTags);
  editingTag = undefined;
  resetEditor(tagForm, '添加标签');
  renderTags();
  status.textContent = '标签已保存。';
});
$('#manage-tags').addEventListener('click', event => openPanel(tagDialog, event.currentTarget));
$('#search-tag').addEventListener('click', () => {
  const tag = findTag(kind);
  if (tag) openSearch(tag.name);
});
renderSources();
$('#autonext').checked = settings.autoNext;
settingsDialog.addEventListener('change', () => {
  settings.source = $('#source').value;
  settings.autoNext = $('#autonext').checked;
  write('settings', settings);
});
$('#direct-form').addEventListener('submit', event => {
  event.preventDefault();
  const url = new URL($('#direct').value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    $('#direct-status').textContent = '请输入有效的 HTTP 或 HTTPS 视频链接。';
    return;
  }
  const title = url.pathname.split('/').pop() || '直链视频';
  $('#direct-status').textContent = '';
  openWatch({ id: url.href, title, source: 'direct', direct: true, lines: [{ name: '直链', episodes: [{ title, url: url.href }] }] });
});
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !settingsDialog.open) { event.preventDefault(); openSearch(); }
});

if (window.libreWindow) {
  $('#window-controls').hidden = false;
  const maximize = $('[data-window="maximize"]');
  window.libreWindow.onState(maximized => {
    const label = maximized ? '还原窗口' : '最大化';
    maximize.title = label;
    maximize.setAttribute('aria-label', label);
    draw(maximize.firstElementChild, maximized ? 'restore' : 'square');
  });
  document.querySelectorAll('[data-window]').forEach(button => {
    button.addEventListener('click', event => { if (event.isTrusted) window.libreWindow[button.dataset.window](); });
  });
}
showFeature(0);
updateRotation();
motion.addEventListener('change', () => {
  if (!motion.matches) { rotationPaused = true; updateRotation(); }
});
renderTags();
migrateLegacyCollections();
renderContinueWatching();

// The decorative capsule follows intent without changing the selected business value.
function setupCapsule(group) {
  const capsule = document.createElement('span');
  capsule.className = 'selection-capsule';
  capsule.setAttribute('aria-hidden', 'true');
  group.append(capsule);
  const state = [0, 0, 0, 0], velocity = [0, 0, 0, 0];
  let target = state.slice(), frame = 0, previous = 0, initialized = false, hovered, focused;
  const selected = () => group.querySelector('[aria-current="page"], [aria-pressed="true"]');
  function paint(time) {
    const dt = Math.min((time - previous) / 1000 || 1 / 60, .064);
    previous = time;
    let moving = false;
    for (let i = 0; i < 4; i++) {
      const delta = state[i] - target[i];
      const impulse = velocity[i] + 24 * delta;
      const decay = Math.exp(-24 * dt);
      state[i] = target[i] + (delta + impulse * dt) * decay;
      velocity[i] = (velocity[i] - 24 * impulse * dt) * decay;
      if (Math.abs(state[i] - target[i]) > .05 || Math.abs(velocity[i]) > .1) moving = true;
    }
    const speed = Math.hypot(velocity[0], velocity[1]);
    const stretch = Math.min(.08, speed / 6000);
    const vertical = Math.abs(velocity[1]) > Math.abs(velocity[0]);
    capsule.style.width = `${state[2]}px`;
    capsule.style.height = `${state[3]}px`;
    capsule.style.transform = `translate(${state[0]}px,${state[1]}px) scale(${vertical ? 1 - stretch / 2 : 1 + stretch},${vertical ? 1 + stretch : 1 - stretch / 2})`;
    frame = moving && motion.matches ? requestAnimationFrame(paint) : 0;
  }
  function update() {
    const button = focused || hovered || selected();
    capsule.hidden = !button;
    if (!button) return;
    target = [button.offsetLeft, button.offsetTop, button.offsetWidth, button.offsetHeight];
    if (!initialized || !motion.matches) {
      state.splice(0, 4, ...target);
      velocity.fill(0);
      initialized = true;
    }
    if (!frame) { previous = 0; frame = requestAnimationFrame(paint); }
  }
  group.addEventListener('pointerover', event => {
    if (pointer.matches && event.pointerType === 'mouse') { hovered = event.target.closest('button'); update(); }
  });
  group.addEventListener('pointerleave', () => { hovered = null; update(); });
  group.addEventListener('focusin', event => { focused = event.target.closest('button'); update(); });
  group.addEventListener('focusout', () => { focused = null; update(); });
  new MutationObserver(update).observe(group, { attributes: true, subtree: true, attributeFilter: ['aria-current', 'aria-pressed'] });
  const resize = new ResizeObserver(update);
  resize.observe(group);
  motion.addEventListener('change', update);
  update();
}
document.querySelectorAll('.navigation, .filters').forEach(setupCapsule);
function updateQuickSource() {
  $('#quick-source').firstChild.textContent = sourceSelect.selectedOptions[0]?.textContent || '全部片源';
}
sourceSelect.addEventListener('change', updateQuickSource);
new MutationObserver(updateQuickSource).observe(sourceSelect, { childList: true });
updateQuickSource();

function panelTransform(dialog, origin) {
  const from = origin.getBoundingClientRect();
  const to = dialog.getBoundingClientRect();
  return `translate(${from.x + from.width / 2 - to.x - to.width / 2}px,${from.y + from.height / 2 - to.y - to.height / 2}px) scale(${Math.max(.05, from.width / to.width)},${Math.max(.05, from.height / to.height)})`;
}
function openPanel(dialog, origin) {
  if (dialog.open) return;
  const trigger = origin?.closest('button') || $('[data-dialog="search"]');
  panelOrigins.set(dialog, trigger);
  dialog.showModal();
  if (!motion.matches) return;
  dialog.getAnimations().forEach(animation => animation.cancel());
  dialog.animate([{ transform: panelTransform(dialog, trigger), borderRadius: '28px', opacity: .5 }, { transform: 'none', borderRadius: '22px', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' });
  for (const child of dialog.children) child.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: 100, fill: 'backwards' });
}
async function closePanel(dialog) {
  if (!dialog.open || dialog.inert) return;
  const origin = panelOrigins.get(dialog);
  if (motion.matches && origin?.isConnected) {
    dialog.getAnimations().forEach(animation => animation.cancel());
    dialog.inert = true;
    const animation = dialog.animate([{ transform: 'none', opacity: 1 }, { transform: panelTransform(dialog, origin), opacity: 0, borderRadius: '28px' }], { duration: 240, easing: 'cubic-bezier(.4,0,.2,1)' });
    try { await animation.finished; } catch { /* A navigation may close the dialog while it is animating. */ }
    dialog.inert = false;
  }
  dialog.close();
  if (origin?.isConnected) origin.focus({ preventScroll: true });
}
for (const dialog of [searchDialog, settingsDialog, tagDialog]) {
  dialog.addEventListener('cancel', event => { event.preventDefault(); closePanel(dialog); });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closePanel(dialog);
  });
}
document.querySelectorAll('.navigation button, .filters button, .settings-button').forEach(button => {
  const content = document.createElement('span');
  content.className = 'button-content';
  content.append(...button.childNodes);
  button.append(content);
  const reset = () => { content.style.transform = ''; };
  button.addEventListener('pointermove', event => {
    if (!motion.matches || !pointer.matches || event.pointerType !== 'mouse' || event.buttons) return;
    const box = button.getBoundingClientRect();
    const x = Math.max(-4, Math.min(4, (event.clientX - box.x - box.width / 2) * .1));
    const y = Math.max(-3, Math.min(3, (event.clientY - box.y - box.height / 2) * .1));
    content.style.transform = `translate(${x}px,${y}px)`;
  });
  for (const name of ['pointerleave', 'pointercancel', 'pointerdown', 'blur']) button.addEventListener(name, reset);
  motion.addEventListener('change', reset);
});

function requestAccess() {
  if (accessRequest) return accessRequest.promise;
  const dialog = $('#site-login');
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  accessRequest = { promise, resolve, reject };
  dialog.showModal();
  $('#site-password').focus();
  return promise;
}
$('#site-login').addEventListener('cancel', () => {
  accessRequest?.reject(new Error('访问密码验证已取消'));
  accessRequest = null;
});
$('#site-login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  const field = $('#site-password');
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(field.value));
    const candidate = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
    const response = await fetch('/api/auth', { headers: { 'X-LibreTV-Auth': candidate }, cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(response.status === 401 ? '密码不正确，请重试。' : '验证暂不可用，请稍后重试。');
    accessHash = candidate;
    write('accessHash', candidate);
    field.value = '';
    $('#site-login-status').textContent = '';
    $('#site-login').close();
    accessRequest?.resolve();
    accessRequest = null;
  } catch (error) {
    $('#site-login-status').textContent = error.message;
    field.focus();
  } finally { button.disabled = false; }
});

// A deployed page updates only while idle; playback and open forms are never interrupted.
const buildVersion = document.querySelector('meta[name="libretv-version"]')?.content;
let checkingVersion = false;
async function checkSiteUpdate() {
  if (!buildVersion || checkingVersion || document.hidden || view === 'watch' || document.querySelector('dialog[open]')) return;
  checkingVersion = true;
  try {
    const response = await fetch('/version.json', { cache: 'no-store' });
    if (!response.ok) return;
    const { version } = await response.json();
    if (typeof version === 'string' && /^[a-f0-9]{16}$/.test(version) && version !== buildVersion && !document.hidden && view !== 'watch' && !document.querySelector('dialog[open]')) location.reload();
  } catch { /* Keep the current page usable during temporary network failures. */ }
  finally { checkingVersion = false; }
}
if (buildVersion) {
  setInterval(checkSiteUpdate, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', checkSiteUpdate);
  // TV remotes navigate the same real controls as keyboard and pointer users.
  document.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    const active = document.activeElement;
    if (active?.matches('input, select, textarea, video') || active?.isContentEditable) return;
    const dialogs = [...document.querySelectorAll('dialog[open]')];
    const area = dialogs[dialogs.length - 1] || document;
    const controls = [...area.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), video[controls]')].filter(element => element.getClientRects().length && !element.closest('[inert], [hidden]'));
    if (!controls.length) return;
    if (!controls.includes(active)) { event.preventDefault(); controls[0].focus(); return; }
    const rect = active.getBoundingClientRect();
    const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    let target, best = Infinity;
    for (const element of controls) {
      if (element === active) continue;
      const box = element.getBoundingClientRect();
      const dx = box.x + box.width / 2 - cx, dy = box.y + box.height / 2 - cy;
      const forward = (horizontal ? dx : dy) * direction;
      if (forward < 2) continue;
      const score = Math.hypot(dx, dy) + Math.abs(horizontal ? dy : dx) * 2;
      if (score < best) { target = element; best = score; }
    }
    if (target) { event.preventDefault(); target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  });
}
