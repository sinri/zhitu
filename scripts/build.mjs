import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = file => readFile(new URL(file, root), 'utf8');
export const { version } = JSON.parse(await read('package.json'));
if (typeof version !== 'string' || !/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(version)) {
  throw Error('package.json 版本号应为 X.Y.Z');
}

export async function standalone() {
  const [page, css, model, app, license] = await Promise.all(
    ['index.html', 'style.css', 'model.js', 'app.js', 'LICENSE'].map(read)
  );
  const stylesheet = '<link rel="stylesheet" href="style.css">';
  const modelScript = '<script defer src="model.js"></script>';
  const appScript = '<script defer src="app.js"></script>';
  for (const tag of [stylesheet, modelScript, appScript, '</body>']) {
    if (page.split(tag).length !== 2) throw Error('入口标签缺失或重复 ' + tag);
  }
  if (/<\/style/i.test(css) || [model, app].some(source => /<\/script/i.test(source))) {
    throw Error('源文件包含无法直接嵌入的结束标签');
  }
  if (/<!--|--!?>/.test(license)) throw Error('许可证包含无法直接嵌入的 HTML 注释标记');
  const notice = '<!-- Zhitu | SPDX-License-Identifier: GPL-3.0-only\n\n' + license + '\n-->\n';
  // Inline scripts have no defer semantics. Run them after the DOM in source order.
  return page.replace('<head>', '<head>\n  <meta name="zhitu-version" content="' + version + '">')
    .replace(stylesheet, () => notice + '<style>\n' + css + '\n</style>')
    .replace(modelScript, '').replace(appScript, '')
    .replace('</body>', () => '<script>\n' + model + '\n</script>\n<script>\n' + app + '\n</script>\n</body>');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const html = await standalone();
  await mkdir(new URL('dist/', root), { recursive: true });
  await writeFile(new URL('dist/zhitu.html', root), html);
  console.log('已生成 dist/zhitu.html');
}
