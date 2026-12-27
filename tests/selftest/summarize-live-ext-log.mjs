import fs from 'node:fs';
let text=fs.readFileSync('artifacts/live-probe-ext-1280.log','utf16le').replace(/^\uFEFF/, '');
const start=text.indexOf('{', text.indexOf('===== width 1280')); const end=text.lastIndexOf('}')+1;
try { const o=JSON.parse(text.slice(start,end)); console.log('cols', o.container.cols, 'gap', o.container.gap, 'width', o.container.clientWidth, 'kids', o.kids.length, 'attrs', o.container.attrs);
o.kids.filter(k=>k.display!=='none').forEach((k,i)=>console.log(String(i).padStart(2), (k.cls||'').padEnd(24), 'top', String(k.top).padStart(5), 'left', String(k.left).padStart(4), 'w', String(k.w).padStart(4), 'h', String(k.h).padStart(4), 'mt', k.marginTop.padStart(5), 'hidden', k.hiddenAttr)); } catch(e) { console.log('parse failed', e.message); console.log(text.slice(0,2000)); }
