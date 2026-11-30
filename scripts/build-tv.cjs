const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist-tv');
fs.mkdirSync(output, { recursive: true });
fs.cpSync(path.join(root, 'remake/web'), output, { recursive: true });
const version = crypto.createHash('sha256').update(['web/app.js', 'web/style.css', 'web/index.html', 'web/hls.min.js', 'catalog.cjs', 'api.cjs', 'pages-worker.mjs'].map(file => fs.readFileSync(path.join(root, 'remake', file))).join('')).digest('hex').slice(0, 16);
let html = fs.readFileSync(path.join(output, 'index.html'), 'utf8');
html = html.replace('<head>', `<head>\n  <meta name="libretv-version" content="${version}">`).replace('/style.css"', `/style.css?v=${version}"`).replace('/app.js"', `/app.js?v=${version}"`);
fs.writeFileSync(path.join(output, 'index.html'), html);
fs.writeFileSync(path.join(output, 'version.json'), JSON.stringify({ version }));
if (!process.argv.includes('--static')) {
  fs.writeFileSync(path.join(output, '_worker.js'), "export { default } from '../remake/pages-worker.mjs';\n");
  fs.writeFileSync(path.join(output, '_routes.json'), JSON.stringify({ version: 1, include: ['/*'], exclude: [] }));
} else {
  for (const file of ['_worker.js', '_routes.json']) fs.rmSync(path.join(output, file), { force: true });
}
console.log(`TV build ready: dist-tv / ${version}`);
