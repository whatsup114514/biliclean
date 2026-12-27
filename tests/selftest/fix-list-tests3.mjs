import fs from 'node:fs';
let p='list-tests.mjs'; let t=fs.readFileSync(p,'utf8');
t=t.replace("console.log(`\\nTotal listed: ${total}`);", "console.log(`\\nTotal listed declarations: ${total} (parameterized test declarations inside loops expand at runtime; use npm test for the actual executed count).`);");
fs.writeFileSync(p,t);
