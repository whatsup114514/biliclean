import AdmZip from 'adm-zip';
const z = new AdmZip('fixtures/baselines/BiliClean-v1.0.1.zip');
const m = JSON.parse(z.getEntry('manifest.json').getData().toString('utf8'));
console.log('v1.0.1 baseline version', m.version, 'entries', z.getEntries().length);
console.log('has autofill hook?', z.getEntry('content/content.js').getData().toString('utf8').includes('autofill'));
