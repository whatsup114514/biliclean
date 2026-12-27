import fs from 'node:fs';
const j=JSON.parse(fs.readFileSync('scratch/inline-live-found.json','utf8'));
console.log('rect',j.rect,'hidden',j.hidden,'i',j.i);
console.log('chain',JSON.stringify(j.chain,null,1));
console.log('members',JSON.stringify(j.members.slice(0,30),null,1).slice(0,5000));
console.log('HTML:',j.html.slice(0,8500));
