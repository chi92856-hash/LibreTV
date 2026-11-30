import api from '../remake/api.cjs';
export default async function handler(request, response) {
  const url = new URL(request.url, 'https://libretv.invalid');
  url.pathname = '/api/' + String(request.query.route || '');
  url.searchParams.delete('route');
  const result = await api.handleApi(new Request(url, { method: request.method, headers: request.headers }), process.env);
  response.writeHead(result.status, Object.fromEntries(result.headers));
  response.end(Buffer.from(await result.arrayBuffer()));
}
