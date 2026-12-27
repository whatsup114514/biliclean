import fs from 'node:fs';
const s=fs.readFileSync('README.md','utf8').split(/\r?\n/);
for(let i=25;i<44;i++) console.log((i+1)+': '+s[i]);
console.log('--- lines 133-142 ---'); for(let i=132;i<142;i++) console.log((i+1)+': '+s[i]);
const d=fs.readFileSync('docs/IMPLEMENTATION.md','utf8').split(/\r?\n/);
console.log('--- IMPLEMENTATION matching ---');
for(let i=0;i<d.length;i++) if(/1\.0\.3|§12|三态|FixedAdCard|fixed-card/.test(d[i])) console.log((i+1)+': '+d[i].slice(0,500));
