import fs from 'node:fs';
const css = fs.readFileSync('artifacts/live-home.css','utf8');
for (const needle of ['is-version8','recommended-container_floor-aside','load-more-anchor','bili-feed-card']) {
 console.log('\n===', needle, 'count', css.split(needle).length-1);
 let idx=0, n=0;
 while ((idx = css.indexOf(needle, idx)) >= 0 && n < 12) { console.log('...' + css.slice(Math.max(0,idx-260), idx+300).replace(/\s+/g,' ') + '...'); idx += needle.length; n++; }
}
