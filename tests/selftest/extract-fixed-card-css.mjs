import fs from 'node:fs';
const css=fs.readFileSync('artifacts/live-home.css','utf8');
let idx=0; const out=[]; let re=/([^{}]*\.fixed-card[^{}]*)\{([^{}]*)\}/g; let m; while((m=re.exec(css))){ out.push(m[1].trim().slice(0,140)+' { '+m[2].slice(0,240)+' }'); }
for(const l of [...new Set(out)].slice(0,40)) console.log(l);
