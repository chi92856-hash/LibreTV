import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

test('TV engine and backend changes produce a new deploy version with matching asset URLs', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'libretv-tv-audit-'));
  try {
    fs.mkdirSync(path.join(root, 'scripts'));
    fs.mkdirSync(path.join(root, 'remake/web'), { recursive: true });
    fs.copyFileSync(new URL('../scripts/build-tv.cjs', import.meta.url), path.join(root, 'scripts/build-tv.cjs'));
    for (const file of ['app.js', 'style.css', 'hls.min.js']) fs.writeFileSync(path.join(root, 'remake/web', file), 'fixture');
    for (const file of ['catalog.cjs', 'api.cjs', 'pages-worker.mjs']) fs.writeFileSync(path.join(root, 'remake', file), 'fixture');
    fs.writeFileSync(path.join(root, 'remake/web/index.html'), '<head><link href="/style.css"><script src="/app.js"></script></head>');
    const build = () => {
      execFileSync(process.execPath, [path.join(root, 'scripts/build-tv.cjs')], { stdio: 'pipe' });
      const { version } = JSON.parse(fs.readFileSync(path.join(root, 'dist-tv/version.json')));
      const html = fs.readFileSync(path.join(root, 'dist-tv/index.html'), 'utf8');
      assert.ok(html.includes(`content="${version}"`));
      assert.ok(html.includes(`/app.js?v=${version}`));
      return version;
    };
    const initial = build();
    fs.writeFileSync(path.join(root, 'remake/web/hls.min.js'), 'updated engine');
    const engine = build();
    assert.notEqual(engine, initial);
    fs.writeFileSync(path.join(root, 'remake/catalog.cjs'), 'updated backend');
    assert.notEqual(build(), engine);
  } finally {
    assert.ok(path.basename(root).startsWith('libretv-tv-audit-'));
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    fs.rmSync(root, { recursive: true, force: true });
  }
});
