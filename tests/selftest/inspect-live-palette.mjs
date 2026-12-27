import fs from 'node:fs';
const hs=fs.readdirSync('artifacts').filter(f=>/live.*\.html$/.test(f));
console.log('html files', hs);
for (const f of ['artifacts/live-home.html','artifacts/e2e/live-plain-home.html','artifacts/e2e/live-ext-home.html']) {
 if (!fs.existsSync(f)) continue;
 const s=fs.readFileSync(f,'utf8');
 console.log('\n===', f, s.length);
 for (const k of ['palette-button-wrap','fixed-card','btn-ad','watchlater-pip-button','flexible-roll-btn','feed-roll-btn','palette-button-adcard','adcard']) console.log(k, s.split(k).length-1);
 let idx=s.indexOf('palette-button-wrap'); if(idx>=0) console.log(s.slice(Math.max(0,idx-300), idx+1500).replace(/\s+/g,' ').slice(0,1800));
}
