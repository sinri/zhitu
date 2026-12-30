import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { standalone, version } from './build.mjs';
import { releaseNotes } from './release.mjs';

const tag = 'v' + version;
const section = '## ' + tag + '\n\n本次更新\n';

test('release requires a matching tag and unique, nonempty notes', () => {
  assert.throws(() => releaseNotes('v' + version + '-other', section, ''), /标签/);
  assert.throws(() => releaseNotes(tag, '# 更新日志', ''), /CHANGELOG/);
  assert.throws(() => releaseNotes(tag, section + section, ''), /CHANGELOG/);
  assert.throws(() => releaseNotes(tag, '## ' + tag + '\n', ''), /缺少版本说明/);
});

test('release identifies the embedded version and checksums the standalone file', async () => {
  const html = await standalone();
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(html.includes('<meta name="zhitu-version" content="' + pkg.version + '">'));
  const notes = releaseNotes(tag, '## 其他版本\n旧内容\n' + section + '## 旧版本\n旧内容\n', html);
  assert.match(notes, /本次更新/);
  assert.doesNotMatch(notes, /旧内容/);
  assert.ok(notes.includes(createHash('sha256').update(html).digest('hex')));
});
