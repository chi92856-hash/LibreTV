const catalog = require('./catalog.cjs');

const { sources, mediaUrl, normalize, episodes, query, recommendations } = catalog;
const sourceHealth = new Map();
async function querySource(key, params, endpoint) {
  try {
    const list = await query(endpoint || sources[key].url, params);
    if (!endpoint) sourceHealth.set(key, { available: true, checkedAt: Date.now() });
    return list;
  } catch (error) {
    if (!endpoint) sourceHealth.set(key, { available: false, checkedAt: Date.now() });
    throw error;
  }
}
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
async function passwordHash(password) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}
async function handleApi(request, env = {}, options = {}) {
  if (request.method !== 'GET') return json({ error: '请求不受支持' }, 405);
  const requestUrl = new URL(request.url);
  const credential = request.headers.get('X-LibreTV-Auth') || (requestUrl.pathname === '/api/recommend-cover' ? requestUrl.searchParams.get('auth') : null);
  if (env.PASSWORD && credential !== await passwordHash(env.PASSWORD)) {
    return json({ error: '请输入网站访问密码' }, 401);
  }
  const url = new URL(request.url);
  const source = url.searchParams.get('source');
  let customEndpoint;
  if (source?.startsWith('custom-')) {
    if (!options.allowCustom) return json({ error: '电视网页版暂不支持自定义 API，请选择内置片源。' }, 400);
    if (request.headers.get('sec-fetch-site') !== 'same-origin' || !/^custom-[a-z0-9-]{1,64}$/.test(source)) return json({ error: '自定义片源仅可在本机页面中使用' }, 403);
    const endpoint = request.headers.get('x-libretv-endpoint');
    customEndpoint = endpoint?.length <= 2048 ? mediaUrl(endpoint) : null;
    if (!customEndpoint) return json({ error: '自定义 API 地址无效' }, 400);
  }
  try {
    if (url.pathname === '/api/auth') return json({ ok: true });
    if (url.pathname === '/api/source-health') {
      await Promise.allSettled(Object.keys(sources).map(key => {
        const state = sourceHealth.get(key);
        return state && Date.now() - state.checkedAt < 120000 ? undefined : querySource(key, {});
      }));
      return json({ sources: Object.entries(sources).map(([id, entry]) => ({ id, name: entry.name, ...sourceHealth.get(id) })) });
    }
    if (url.pathname === '/api/search') {
      const term = url.searchParams.get('q')?.trim();
      if (!term || term.length > 80) return json({ error: '请输入 1 到 80 个字符的片名' }, 400);
      if (source && !customEndpoint && !Object.hasOwn(sources, source)) return json({ error: '未知片源' }, 400);
      const keys = source ? [source] : Object.keys(sources);
      const results = await Promise.allSettled(keys.map(async key => {
        const list = await querySource(key, { wd: term }, customEndpoint);
        return list.map(item => normalize(item, key, customEndpoint ? '自定义片源' : sources[key].name));
      }));
      if (results.every(result => result.status === 'rejected')) {
        const errors = results.map((result, index) => {
          const message = result.reason?.message || '';
          const safe = /^片源返回 HTTP \d{3}$|^片源未返回有效 JSON$|^片源返回格式不符$/.test(message) ? message :
            ['TimeoutError', 'AbortError'].includes(result.reason?.name) ? '请求超时' : '云端请求失败';
          return `${sources[keys[index]]?.name || '自定义片源'}：${safe}`;
        });
        return json({ error: `片源连接失败（${errors.join('；')}）` }, 502);
      }
      return json({ items: results.flatMap(result => result.value || []), partial: results.some(result => result.status === 'rejected') });
    }
    if (url.pathname === '/api/detail') {
      const id = url.searchParams.get('id');
      if ((!customEndpoint && !Object.hasOwn(sources, source)) || !/^\d{1,16}$/.test(id || '')) return json({ error: '影片标识无效' }, 400);
      const [item] = await querySource(source, { ids: id }, customEndpoint);
      if (!item) return json({ error: '片源中找不到这部影片' }, 404);
      return json({ ...normalize(item, source, customEndpoint ? '自定义片源' : sources[source].name), lines: episodes(item) });
    }
    if (url.pathname === '/api/recommendations') {
      const kind = url.searchParams.get('kind') || 'all';
      const tag = url.searchParams.get('tag')?.trim() || '热门';
      const offset = Number(url.searchParams.get('offset') || 0);
      if (!['all', 'movie', 'series'].includes(kind) || tag.length > 16 || !Number.isInteger(offset) || offset < 0 || offset > 5000) return json({ error: '推荐条件无效' }, 400);
      const result = await recommendations(kind, tag, offset);
      if (env.PASSWORD) for (const item of result.items) if (item.poster) item.poster += `&auth=${encodeURIComponent(credential)}`;
      return json(result);
    }
    if (url.pathname === '/api/recommend-cover') {
      const cover = new URL(url.searchParams.get('url') || 'https://invalid/');
      if (cover.protocol !== 'https:' || cover.port || cover.username || cover.password || !/^img\d+\.doubanio\.com$/.test(cover.hostname)) return json({ error: '封面地址无效' }, 400);
      const image = await fetch(cover, { headers: { Referer: 'https://movie.douban.com/' }, redirect: 'manual', signal: AbortSignal.timeout(7000) });
      const type = image.headers.get('Content-Type') || '';
      if (!image.ok || !image.body || !/^image\/(jpeg|png|webp|avif)(?:;|$)/i.test(type)) return json({ error: '封面暂不可用' }, 502);
      return new Response(image.body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400' } });
    }
    return json({ error: '接口不存在' }, 404);
  } catch {
    return json({ error: '暂时无法获取内容，请重试' }, 502);
  }
}


module.exports = { handleApi };
