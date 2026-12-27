import fs from 'node:fs';
const css=fs.readFileSync('artifacts/live-home.css','utf8');
for (const needle of ['.fixed-card{','.fixed-card,','.fixed-card[data','.fixed-card ']) {
 let idx=0,n=0; console.log('\n---',needle); while((idx=css.indexOf(needle,idx))>=0 && n<8){ console.log(css.slice(Math.max(0,idx-80),idx+240).replace(/\s+/g,' ')); idx+=needle.length;n++; }
}
