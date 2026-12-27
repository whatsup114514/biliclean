import fs from 'node:fs';
let p='e2e/fixed-ad.test.mjs'; let t=fs.readFileSync(p,'utf8');
t=t.split('st.counts.pageAds').join('st.counts.byCategory.pageAds');
t=t.split('counts.pageAds, 2').join('counts.byCategory.pageAds, 2');
fs.writeFileSync(p,t);
console.log('patched counts paths');
