import AdmZip from 'adm-zip'; import fs from 'node:fs'; import crypto from 'node:crypto';
const p='dist/BiliClean-v1.0.3.zip'; const z=new AdmZip(p); const m=JSON.parse(z.getEntry('manifest.json').getData().toString('utf8')); console.log('zip', fs.statSync(p).size, 'entries', z.getEntries().length, 'manifest', m.version, 'sha', crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')); console.log('popup html v1.0.3', z.getEntry('popup/popup.html').getData().toString('utf8').includes('v1.0.3')); console.log('rules scoped', z.getEntry('content/rules.js').getData().toString('utf8').includes('.palette-button-wrap .fixed-card'));
console.log('SHA256SUMS', fs.readFileSync('dist/SHA256SUMS.txt','utf8').trim());
console.log('README bytes', fs.statSync('README.md').size, 'mtime', fs.statSync('README.md').mtime.toISOString());
console.log('README contains 96', fs.readFileSync('README.md','utf8').includes('96 / 96'), 'contains 54', fs.readFileSync('README.md','utf8').includes('54'));
console.log('user install version', JSON.parse(fs.readFileSync('dist/BiliClean-v1.0.0/manifest.json','utf8')).version);
