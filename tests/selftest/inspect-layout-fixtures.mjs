import fs from 'node:fs'; import { JSDOM } from 'jsdom';
for (const n of ['layout-4col','layout-5col','layout-hydrate']) {
 const d=new JSDOM(fs.readFileSync('fixtures/'+n+'.html','utf8')).window.document; const g=d.getElementById('layout-grid');
 console.log(n, 'children', g.children.length, 'sequence', [...g.children].map(e=>String(e.className).split(' ')[0]).map(c=>c==='feed-card'?'F':c==='bili-video-card'?'V':c==='floor-single-card'?'L':c==='bili-feed-card'?'B':c==='load-more-anchor'?'M':c==='recommended-swipe'?'S':c).join(''));
}
