import fs from 'node:fs'; import { JSDOM } from 'jsdom';
const doc=new JSDOM(fs.readFileSync('artifacts/e2e/live-plain-home.html','utf8')).window.document;
const el=doc.querySelector('.feed-roll-btn'); console.log(el?.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g,'<svg/>').slice(0,1600));
console.log('children:', [...el.children].map(c=>c.tagName+'.'+c.className));
const btn=el.querySelector('.roll-btn'); console.log('button',btn?.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g,'<svg/>').slice(0,1200));
