import fs from 'node:fs';
const raw=fs.readFileSync('artifacts/roll-head-probe.log');
const s=raw.toString('utf16le');
const lines=s.split(/\r?\n/); let cur=null,buf=[]; 
function flush(){ if(!cur)return; const txt=buf.join('\n'); if(/^(MAIN-4|MAIN-5|status)/.test(cur)){ let j; try{j=JSON.parse(txt.replace(/^status /,''))}catch(e){console.log(cur,txt.slice(0,100));return;} if(cur.startsWith('status')){console.log(cur,JSON.stringify(j));return;} console.log('\n'+cur); console.log(' group',j.group,'gen',j.generation,'head',j.headCount,'revealed',j.revealed,'visibleLoadHead',j.visibleLoadHead); console.log(' rowTops',j.rowTops,'pFirst',j.pFirst?.id,j.pFirst?.top,j.pFirst?.display,'hiddenRoots',JSON.stringify(j.hiddenRoots)); console.log(' feed',j.feed&&{visible:j.feed.visible,batches:j.feed.batches,scrollEvents:j.feed.scrollEvents,loadRequests:j.feed.loadRequests}); console.log(' hiddenHead',j.head.filter(h=>h.disp==='none').map(h=>h.id).join(',')); } }
for(const l of lines){ const m=l.match(/^(MAIN-4 [^ ]+(?: [^ ]+)?|MAIN-5 [^ ]+(?: [^ ]+)?|status) (.*)$/); if(m){ flush(); cur=m[1]; buf=[m[2]]; } else if(cur) buf.push(l); }
flush();
