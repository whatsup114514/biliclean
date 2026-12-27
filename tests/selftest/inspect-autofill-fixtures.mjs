import fs from 'node:fs'; import { JSDOM } from 'jsdom';
for (const n of ['autofill-4col','autofill-5col','autofill-4col-noanchor']) {
 const doc=new JSDOM(fs.readFileSync('fixtures/'+n+'.html','utf8')).window.document; const g=doc.getElementById('layout-grid');
 console.log(n, 'children', g.children.length, [...g.children].map(e=>e.getAttribute('data-qa-kind')||e.className.split(' ')[0]).join(','));
 console.log('  ads', g.querySelectorAll('.bili-video-card__info--ad').length, 'anchor', !!g.querySelector(':scope > .load-more-anchor'), 'script', !!doc.querySelector('script[src]'));
}
