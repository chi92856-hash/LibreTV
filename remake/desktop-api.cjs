const { handleApi } = require('./api.cjs');
const { sources } = require('./catalog.cjs');
const cloudOrigin = 'https://libretv-chi-am3.pages.dev';

async function handleDesktopApi(request, env, options) {
  const local = await handleApi(request, env, options);
  const url = new URL(request.url);
  const source = url.searchParams.get('source');
  if (!options.cloudFallback || (source && !Object.hasOwn(sources, source)) ||
      !['/api/search', '/api/detail', '/api/source-health'].includes(url.pathname) ||
      ![200, 502].includes(local.status)) return local;
  const data = await local.clone().json();
  const needsFallback = local.status === 502 || (url.pathname === '/api/search' && data.partial) ||
    (url.pathname === '/api/source-health' && data.sources.some(item => !item.available));
  if (!needsFallback) return local;

  // Only validated built-in catalog requests go to our existing TV site; never forward credentials or custom endpoints.
  const target = new URL(url.pathname, cloudOrigin);
  for (const key of ['q', 'source', 'id']) if (url.searchParams.has(key)) target.searchParams.set(key, url.searchParams.get(key));
  try {
    const response = await fetch(target, { redirect: 'manual', signal: AbortSignal.timeout(8500), headers: { Accept: 'application/json' } });
    if (!response.ok) return local;
    const remote = await response.json();
    if (url.pathname === '/api/search') {
      if (!Array.isArray(remote.items) || remote.items.some(item => !Object.hasOwn(sources, item?.source) || typeof item.id !== 'string' || typeof item.title !== 'string')) return local;
      const items = new Map((data.items || []).map(item => [`${item.source}:${item.id}`, item]));
      for (const item of remote.items) if (!items.has(`${item.source}:${item.id}`)) items.set(`${item.source}:${item.id}`, item);
      remote.items = [...items.values()];
    } else if (url.pathname === '/api/detail') {
      if (remote.id !== url.searchParams.get('id') || remote.source !== source || typeof remote.title !== 'string' || !Array.isArray(remote.lines)) return local;
    } else {
      if (!Array.isArray(remote.sources) || remote.sources.length !== Object.keys(sources).length || remote.sources.some(item => !Object.hasOwn(sources, item?.id) || typeof item.available !== 'boolean')) return local;
      remote.sources = remote.sources.map(item => data.sources.find(local => local.id === item.id && local.available) || { ...item, via: 'cloud' });
    }
    return Response.json(remote, { headers: { 'Cache-Control': 'no-store', 'X-LibreTV-Route': 'cloud' } });
  } catch {
    return local;
  }
}

module.exports = { handleDesktopApi };
