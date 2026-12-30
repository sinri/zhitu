import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { standalone } from './build.mjs';

test('offline page embeds the original stylesheet and scripts in startup order', async () => {
  const html = await standalone();
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc=|<link\b[^>]*\bhref=/i);
  let prev = -1;
  for (const file of ['style.css', 'model.js', 'app.js']) {
    const source = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    const at = html.indexOf(source);
    assert.ok(at > prev && at === html.lastIndexOf(source), file);
    if (file.endsWith('.js')) assert.ok(at > html.indexOf('<body>'));
    prev = at;
  }
});
