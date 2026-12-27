import AdmZip from 'adm-zip'; import fs from 'node:fs';
const z=new AdmZip('dist/BiliClean-v1.0.5.zip');
const old=new AdmZip('tests/fixtures/baselines/BiliClean-v1.0.4.zip');
for(const f of ['content/rules.js','content/content.css','popup/popup.html','popup/popup.js','popup/popup.css','content/content.js']){
 const a=old.getEntry(f).getData().toString('utf8'), b=z.getEntry(f).getData().toString('utf8');
 if(a===b){console.log(f,'identical'); continue;}
 const al=a.split(/\r?\n/), bl=b.split(/\r?\n/); let diff=0; for(let i=0;i<Math.max(al.length,bl.length);i++) if(al[i]!==bl[i]) diff++; console.log(f,'diff lines',diff,'len',al.length,bl.length);
}
