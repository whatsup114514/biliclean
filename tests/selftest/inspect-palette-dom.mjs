import fs from 'node:fs'; import { JSDOM } from 'jsdom';
const doc=new JSDOM(fs.readFileSync('artifacts/e2e/live-plain-home.html','utf8')).window.document;
const outer=doc.querySelector('.palette-button-outer.palette-feed4');
console.log('exists', !!outer);
if(outer){
 console.log(outer.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g,'<svg/>').replace(/<img[^>]*>/g,'<img/>').slice(0,5000));
 function walk(el,d=0){ for(const c of el.children){ console.log(' '.repeat(d*2)+c.tagName+'.'+String(c.className).replace(/\s+/g,'.').slice(0,90), 'style='+(c.getAttribute('style')||'')); if(d<3) walk(c,d+1); } }
 console.log('tree:'); walk(outer,0);
}
console.log('adcard elements', doc.querySelectorAll('.adcard').length, [...doc.querySelectorAll('.adcard')].slice(0,2).map(e=>e.outerHTML.slice(0,200)));
