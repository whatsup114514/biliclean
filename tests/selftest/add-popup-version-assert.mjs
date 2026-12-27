import fs from 'node:fs';
let p='unit/popup.test.mjs'; let t=fs.readFileSync(p,'utf8');
t=t.replace("import { settingsWith } from '../helpers/extension-files.mjs';", "import { settingsWith, EXPECTED_VERSION } from '../helpers/extension-files.mjs';");
t=t.replace("  assert.match(doc.title ?? '', /BiliClean|哔哩净化/i);\n", "  assert.match(doc.title ?? '', /BiliClean|哔哩净化/i);\n  assert.ok(text.includes('v' + EXPECTED_VERSION), `popup should display current version v${EXPECTED_VERSION}`);\n  assert.ok((doc.title ?? '').includes('v' + EXPECTED_VERSION), 'popup title mentions current version');\n");
fs.writeFileSync(p,t);
