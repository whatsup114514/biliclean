import fs from 'node:fs';
const lines=fs.readFileSync('../scratch/live-roll-probe.log').toString('utf16le').split(/\r?\n/);
let cur=null, buf=[];
function flush(){ if(!cur)return; const txt=buf.join('\n'); let j; try{j=JSON.parse(txt)}catch{console.log(cur,txt.slice(0,200)); return;} if(cur==='BEFORE'||cur.startsWith('AFTER')){ console.log(cur, 'direct='+j.direct,'visibleKids='+j.visibleKids,'loadedVisible='+j.loadedVisible,'hidden='+j.hidden,'feedFixed='+j.feedFixed); console.log(' attrs',JSON.stringify((j.attrs||[]).map(a=>a.slice(0,2)))); console.log(' rows',JSON.stringify(j.rows)); console.log(' firstLoaded',JSON.stringify(j.firstLoaded?.slice(0,10))); } else console.log(cur,txt.slice(0,500)); }
for(const l of lines){ const m=l.match(/^(BEFORE|AFTER [0-9.]+s|RCMD|ERRORS) ?(.*)$/); if(m){ flush(); cur=m[1]; buf=[m[2]]; } else if(cur) buf.push(l); }
flush();
