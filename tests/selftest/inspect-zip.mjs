import AdmZip from 'adm-zip';
import crypto from 'node:crypto'; import fs from 'node:fs';
const p='../dist/BiliClean-v1.0.0.zip'; const z=new AdmZip(p);
console.log('zip sha256', crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'));
console.log('entries', z.getEntries().length); console.log(z.getEntries().map(e=>e.entryName).join('\n'));
console.log('manifest text:\n', z.getEntry('manifest.json').getData().toString('utf8').slice(0,350));
console.log('readme sha256', crypto.createHash('sha256').update(fs.readFileSync('../README.md')).digest('hex').slice(0,16));
