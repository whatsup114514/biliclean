import fs from 'node:fs';
const j=JSON.parse(fs.readFileSync('scratch/inline-live-found.json','utf8'));
console.log(Object.keys(j));
for(const k of Object.keys(j)) { const v=j[k]; if(typeof v==='string') console.log(k, v.length, v.slice(0,500)); else if(Array.isArray(v)) console.log(k,'array',v.length); else if(v && typeof v==='object') console.log(k,JSON.stringify(v).slice(0,1000)); }
