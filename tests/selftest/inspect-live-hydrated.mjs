import fs from 'node:fs';
import { JSDOM } from 'jsdom';
const p='artifacts/e2e/live-plain-home.html';
console.log('exists', fs.existsSync(p), fs.existsSync(p)?fs.statSync(p).size:0);
const doc=new JSDOM(fs.readFileSync(p,'utf8')).window.document;
const c=doc.querySelector('.recommended-container_floor-aside .container.is-version8');
console.log('children', c?.children.length);
if(c) [...c.children].forEach((el,i)=>console.log(String(i).padStart(2), el.tagName, String(el.className).slice(0,100), '|', (el.textContent||'').replace(/\s+/g,' ').trim().slice(0,50)));
console.log('other structure: recommended-container_floor-aside:', doc.querySelector('.recommended-container_floor-aside')?.outerHTML.slice(0,260).replace(/\s+/g,' '));
