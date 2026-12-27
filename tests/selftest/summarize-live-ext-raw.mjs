import fs from 'node:fs';
let text=fs.readFileSync('artifacts/live-probe-ext-1280.log','utf16le').replace(/^\uFEFF/, '');
const start=text.indexOf('{', text.indexOf('===== width 1280')); const end=text.lastIndexOf('}')+1;
const o=JSON.parse(text.slice(start,end));
console.log('total kids', o.kids.length, 'attrs', o.container.attrs);
o.kids.forEach((k,i)=>console.log(String(i).padStart(2), k.tag, (k.cls||'').padEnd(22), k.display.padEnd(4), 'top', String(k.top).padStart(5), 'left', String(k.left).padStart(4), 'mt', k.marginTop.padStart(5), 'hidden', k.hiddenAttr));
