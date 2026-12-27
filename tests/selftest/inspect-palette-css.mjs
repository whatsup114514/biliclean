import fs from 'node:fs';
const css=fs.readFileSync('artifacts/live-home.css','utf8');
for (const needle of ['.btn-ad','.fixed-card','.palette-button-wrap','.palette-button-adcard','.watchlater-pip-button','.flexible-roll-btn','.feed-roll-btn']) {
 console.log('\n===',needle,'count',css.split(needle).length-1);
 let idx=0,n=0; while((idx=css.indexOf(needle,idx))>=0 && n<5){ console.log('...'+css.slice(Math.max(0,idx-160),idx+320).replace(/\s+/g,' ')+'...'); idx+=needle.length;n++; }
}
