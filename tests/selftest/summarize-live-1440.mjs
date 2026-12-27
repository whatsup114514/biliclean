import fs from 'node:fs';
let text=fs.readFileSync('artifacts/live-probe-plain-1440.log','utf16le').replace(/^\uFEFF/, '');
const start=text.indexOf('{', text.indexOf('===== width 1440')); const end=text.lastIndexOf('}')+1;
const o=JSON.parse(text.slice(start,end));
console.log('cols', o.container.cols, 'gap', o.container.gap, 'width', o.container.clientWidth, 'kids', o.kids.length, 'overflow', o.overflowX);
o.kids.forEach((k,i)=>console.log(String(i).padStart(2), k.tag, (k.cls||'').padEnd(20), k.display.padEnd(4), 'top', String(k.top).padStart(5), 'left', String(k.left).padStart(4), 'w', String(k.w).padStart(4), 'h', String(k.h).padStart(4), 'mt', k.marginTop.padStart(5)));
