import fs from 'node:fs';
const css=fs.readFileSync('artifacts/live-home.css','utf8');
const out=[];
function parse(css, media='') {
 let i=0;
 while (i<css.length) {
  if (css[i]===' '||css[i]==='\n') {i++; continue;}
  if (css.startsWith('@media', i)) {
   let j=css.indexOf('{', i); const header=css.slice(i,j).trim();
   let depth=1,k=j+1; while(k<css.length&&depth){ if(css[k]==='{')depth++; else if(css[k]==='}')depth--; k++; }
   parse(css.slice(j+1,k-1), header); i=k; continue;
  }
  if (css[i]==='@') { let j=css.indexOf('{', i); if(j<0)break; let depth=1,k=j+1; while(k<css.length&&depth){ if(css[k]==='{')depth++; else if(css[k]==='}')depth--; k++; } i=k; continue; }
  let j=css.indexOf('{', i); if(j<0) break; const sel=css.slice(i,j).trim(); let k=css.indexOf('}', j); if(k<0)break; const decl=css.slice(j+1,k).trim();
  if (sel.includes('recommended-container_floor-aside') && (sel.includes('.container') ) && (/nth-of-type|grid|margin-top|feed-card|display/.test(decl)||/nth-of-type/.test(sel))) out.push({media, sel, decl});
  else if (sel==='.recommended-container_floor-aside .container .feed-card'||sel.includes('load-more-anchor')) {}
  i=k+1;
 }
}
parse(css);
const seen=new Set();
for (const r of out) { const key=r.media+'|'+r.sel+'|'+r.decl; if(seen.has(key))continue; seen.add(key);
 if (/nth-of-type|grid-template-columns|display:grid|grid-column|grid-gap/.test(r.sel+r.decl)) console.log((r.media?r.media+' => ':'')+r.sel+' { '+r.decl+' }');
}
