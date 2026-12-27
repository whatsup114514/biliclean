import fs from 'node:fs';
let p='selftest/generate-autofill-fixtures.mjs'; let t=fs.readFileSync(p,'utf8');
t=t.replace("  sequence.splice(2, 0, ['ad', `ad-${String(a++).padStart(2, '0')}`]);\n  sequence.splice(5, 0, ['ad', `ad-${String(a++).padStart(2, '0')}`]);", "  if (ads >= 1) sequence.splice(2, 0, ['ad', `ad-${String(a++).padStart(2, '0')}`]);\n  if (ads >= 2) sequence.splice(5, 0, ['ad', `ad-${String(a++).padStart(2, '0')}`]);");
t += `\nconst fShort = page({\n  title: 'BiliClean 首屏自动补齐夹具 · 4 列 · 仅 6 张正常卡',\n  prefix: 'autofillshort',\n  normals: 6,\n  ads: 0,\n  intro: '1280 宽 · 4 列 · 6 张普通卡 + 0 广告；用于总开关关闭时不足 8 张也不得补齐的门控验证。',\n});\nfs.writeFileSync(path.join(dir, 'autofill-short-4col.html'), fShort);\nconsole.log('generated autofill-short-4col.html');\n`;
fs.writeFileSync(p,t);

p='helpers/e2e-harness.mjs'; t=fs.readFileSync(p,'utf8');
t=t.replace("    autofill4NoAnchor: fixtureHtml('autofill-4col-noanchor'),", "    autofill4NoAnchor: fixtureHtml('autofill-4col-noanchor'),\n    autofillShort4: fixtureHtml('autofill-short-4col'),");
t=t.replace("      } else if (variant === '5col') {\n        body = html.autofill5;\n      }", "      } else if (variant === '5col') {\n        body = html.autofill5;\n      } else if (variant === 'short4col') {\n        body = html.autofillShort4;\n      }");
fs.writeFileSync(p,t);
console.log('patched generator/harness for short4col');
