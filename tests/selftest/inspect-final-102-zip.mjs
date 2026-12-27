import AdmZip from 'adm-zip'; import fs from 'node:fs'; import crypto from 'node:crypto';
const p='dist/BiliClean-v1.0.2.zip'; const z=new AdmZip(p); const m=JSON.parse(z.getEntry('manifest.json').getData().toString('utf8')); console.log('zip', fs.statSync(p).size, 'entries', z.getEntries().length, 'manifest version', m.version, 'sha', crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')); console.log(z.getEntries().map(e=>e.entryName).join(', ')); console.log('popup html has v1.0.2:', z.getEntry('popup/popup.html').getData().toString('utf8').includes('v1.0.2'));
for (const f of ['dist/SHA256SUMS.txt','README.md','docs/AI-DEVELOPMENT.md']) console.log(f, fs.statSync(f).size, fs.statSync(f).mtime.toISOString());
console.log('README SHA', crypto.createHash('sha256').update(fs.readFileSync('README.md')).digest('hex').slice(0,16));
console.log('user dir manifest', JSON.parse(fs.readFileSync('dist/BiliClean-v1.0.0/manifest.json','utf8')).version);
