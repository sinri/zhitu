import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPages } from './pages.mjs';
import { standalone } from './build.mjs';

test('Pages bundles the editor, offline download and project-relative landing assets', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'zhitu-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  await buildPages(pathToFileURL(dir + '/'));
  const read = file => readFile(join(dir, file), 'utf8');
  const page = await read('index.html');
  assert.deepEqual((await readdir(dir)).sort(), [
    'demo.js', 'editor', 'index.html', 'logo.svg', 'site.css', 'zhitu.html'
  ]);
  assert.match(page, /href="\.\/editor\/"/);
  assert.match(page, /href="\.\/zhitu.html" download="zhitu.html"/);
  assert.doesNotMatch(page, /(?:src|href)="\//);
  const offline = await read('zhitu.html');
  assert.equal(offline === await standalone(), true);
  assert.doesNotMatch(offline, /data-storage-key=|href="\.\.\/"/);
  const editor = await read('editor/index.html');
  assert.match(editor, /data-storage-key="zhitu.team-map.v1"/);
  assert.match(editor, /class="brand" href="\.\.\/"/);
  for (const file of ['app.js', 'model.js', 'style.css', 'LICENSE']) {
    assert.ok(editor.includes(await readFile(new URL('../' + file, import.meta.url), 'utf8')), file);
  }
});
