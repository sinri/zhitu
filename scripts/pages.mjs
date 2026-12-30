import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { standalone } from './build.mjs';

const root = new URL('../', import.meta.url);
const output = new URL('dist/pages/', root);

export async function buildPages(dir) {
  const html = await standalone();
  await mkdir(new URL('editor/', dir), {recursive:true});
  for (const file of ['index.html', 'site.css', 'demo.js', 'logo.svg']) {
    await copyFile(new URL('site/' + file, root), new URL(file, dir));
  }
  await writeFile(new URL('zhitu.html', dir), html);
  const online = html.replace('<html lang="zh-CN">', '<html lang="zh-CN" data-storage-key="zhitu.team-map.v1">')
    .replace('<head>', '<head>\n  <link rel="icon" href="../logo.svg">')
    .replace('<a class="brand">', '<a class="brand" href="../" aria-label="返回织图首页">');
  await writeFile(new URL('editor/index.html', dir), online);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildPages(output);
  console.log('已生成 dist/pages/');
}
