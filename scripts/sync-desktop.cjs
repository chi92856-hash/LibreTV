const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
if (!process.argv.includes('--check')) require('../remake/build-desktop.cjs');
else {
  const target = path.join(root, '.local-runtime/libretv-remake/resources/app');
  const files = ['package.json', 'desktop.cjs', 'preload.cjs', 'server.cjs', 'catalog.cjs', 'api.cjs', 'desktop-api.cjs'];
  function collect(dir) {
    for (const entry of fs.readdirSync(path.join(root, 'remake', dir), { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) collect(file); else files.push(file);
    }
  }
  collect('web');
  const changed = files.filter(file => !fs.existsSync(path.join(target, file)) || !fs.readFileSync(path.join(root, 'remake', file)).equals(fs.readFileSync(path.join(target, file))));
  if (changed.length) { console.error('Desktop differs:', changed.join(', ')); process.exitCode = 1; }
  else console.log('Desktop verified.');
}
