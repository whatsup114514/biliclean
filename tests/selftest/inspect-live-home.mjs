import fs from 'node:fs';
import { JSDOM } from 'jsdom';
const html = fs.readFileSync('artifacts/live-home.html','utf8');
const dom = new JSDOM(html); const doc = dom.window.document;
console.log('stylesheets:');
for (const l of doc.querySelectorAll('link[rel=stylesheet]')) console.log(' ', l.getAttribute('href'));
const c = doc.querySelector('.recommended-container_floor-aside .container.is-version8');
console.log('container found?', !!c, 'class', c?.className);
if (c) {
 console.log('children:', c.children.length);
 [...c.children].slice(0,25).forEach((el,i)=>console.log(i, el.tagName, String(el.className).slice(0,120), el.getAttribute('style')?.slice(0,80) ?? ''));
}
const wraps = [...doc.querySelectorAll('.recommended-container_floor-aside')];
console.log('floor-aside count', wraps.length);
for (const w of wraps) console.log('wrap outer start:', w.outerHTML.slice(0,500).replace(/\s+/g,' '));
console.log('script srcs', [...doc.querySelectorAll('script[src]')].map(s=>s.getAttribute('src')).slice(0,20));
