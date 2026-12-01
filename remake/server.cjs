const http = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const { handleDesktopApi } = require('./desktop-api.cjs');
const assets = path.join(__dirname, 'web');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg' };

function json(response, code, data) {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

function startServer(port = 8900, options = {}) {
  const host = options.host || '127.0.0.1';
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (request, response) => {
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('Referrer-Policy', 'no-referrer');
      response.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' http: https:; connect-src 'self' http: https:; media-src 'self' blob: http: https:; worker-src 'self' blob:; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
      const origin = `http://127.0.0.1:${server.address().port}`;
      if (request.method !== 'GET' || (host === '127.0.0.1' && request.headers.host !== new URL(origin).host)) return json(response, 403, { error: '请求不受支持' });
      try {
        const url = new URL(request.url, origin);
        if (url.pathname.startsWith('/api/')) {
          const result = await handleDesktopApi(new Request(url, { headers: request.headers }), { PASSWORD: options.password },
            { allowCustom: host === '127.0.0.1', cloudFallback: host === '127.0.0.1' && options.cloudFallback === true });
          response.writeHead(result.status, Object.fromEntries(result.headers));
          if (result.body) await pipeline(Readable.fromWeb(result.body), response);
          else response.end();
          return;
        }
        const filename = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
        if (!/^(?:index\.html|style\.css|app\.js|hls\.min\.js|media\/[a-z-]+\.jpg)$/.test(filename)) return json(response, 404, { error: '页面不存在' });
        const content = await readFile(path.join(assets, filename));
        response.writeHead(200, { 'Content-Type': mime[path.extname(filename)] });
        response.end(content);
      } catch (error) {
        if (!response.headersSent && error.code === 'ENOENT') json(response, 404, { error: '文件不存在' });
        else if (!response.headersSent) json(response, 502, { error: '暂时无法获取内容，请重试' });
        else response.destroy();
      }
    });
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

module.exports = { startServer };
if (require.main === module) {
  startServer().then(() => console.log('LibreTV 新版  http://127.0.0.1:8900')).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
