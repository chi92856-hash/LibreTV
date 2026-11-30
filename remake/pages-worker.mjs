import api from './api.cjs';
const { handleApi } = api;
export { handleApi };

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const response = path.startsWith('/api/') ? await handleApi(request, env) : await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('Content-Security-Policy', "default-src 'self'; img-src 'self' https: http:; connect-src 'self' https: http:; media-src 'self' blob: https: http:; worker-src 'self' blob:; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    if (!path.startsWith('/api/')) headers.set('Cache-Control', /\.(jpg|png|webp)$/.test(path) ? 'public, max-age=86400' : 'no-cache, must-revalidate');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
};
