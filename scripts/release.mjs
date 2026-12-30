import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { standalone, version } from './build.mjs';

export function releaseNotes(tag, changelog, html) {
  if (tag !== 'v' + version) throw Error('标签必须与 package.json 一致，预期 v' + version);
  const section = changelog.split(/^## /m).slice(1).filter(entry => entry.split(/\r?\n/, 1)[0] === tag);
  if (section.length !== 1) throw Error('CHANGELOG.md 中应有且仅有一个 ## ' + tag);
  const notes = section[0].slice(tag.length).trim();
  if (!notes) throw Error('缺少版本说明');
  const digest = createHash('sha256').update(html).digest('hex');
  return notes + '\n\n**SHA-256**\n\n`' + digest + '`\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const tag = process.argv[2];
  const html = await standalone();
  const notes = releaseNotes(tag, await readFile(new URL('CHANGELOG.md', root), 'utf8'), html);
  const dir = new URL('dist/', root);
  await mkdir(dir, {recursive:true});
  await writeFile(new URL('zhitu-' + tag + '.html', dir), html);
  await writeFile(new URL('release-notes.md', dir), notes);
  console.log('已生成 dist/zhitu-' + tag + '.html 和发布说明');
}
