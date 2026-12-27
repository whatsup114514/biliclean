import fs from 'node:fs';
let p='helpers/extension-files.mjs'; let t=fs.readFileSync(p,'utf8');
t=t.replace("export const EXPECTED_VERSION = '1.0.3';", "export const EXPECTED_VERSION = '1.0.4';");
fs.writeFileSync(p,t);
console.log('EXPECTED_VERSION updated to 1.0.4');
