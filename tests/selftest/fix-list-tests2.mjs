import fs from 'node:fs';
let p='list-tests.mjs'; let t=fs.readFileSync(p,'utf8');
t=t.replace("/^test\\(\\s*(['\"`])(.+?)\\1/gm", "/^\\s*test\\(\\s*(['\"`])(.+?)\\1/gm");
fs.writeFileSync(p,t);
