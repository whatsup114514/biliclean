import AdmZip from 'adm-zip'; import fs from 'node:fs';
const p='../dist/BiliClean-v1.0.1.zip'; const z=new AdmZip(p); console.log('entries',z.getEntries().length, 'size',fs.statSync(p).size);
const m=JSON.parse(z.getEntry('manifest.json').getData().toString('utf8')); console.log('zip manifest',m.version,m.name);
console.log('has 1.0.1 popup html version?', z.getEntry('popup/popup.html').getData().toString('utf8').includes('v1.0.1'));
console.log('README mentions', /v?1\.0\.1/.test(fs.readFileSync('../README.md','utf8')), 'bytes', fs.statSync('../README.md').size);
