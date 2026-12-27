import fs from 'node:fs'; import { JSDOM } from 'jsdom';
const doc=new JSDOM(fs.readFileSync('artifacts/e2e/live-plain-home.html','utf8')).window.document;
for (const sel of ['.feed-roll-btn','.flexible-roll-btn','.watchlater-pip-button','.adcard','.palette-button-adcard']) {
 const els=[...doc.querySelectorAll(sel)]; console.log('\n',sel, els.length);
 for(const el of els.slice(0,3)) { let chain=[]; let n=el; for(let i=0;i<6&&n;i++,n=n.parentElement) chain.push(n.tagName+'.'+String(n.className).split(' ').slice(0,3).join('.')); console.log(' chain:',chain.join(' < '), '| display:',getComputedStyle0(el)); }
}
function getComputedStyle0(){return '';}
const feed=doc.querySelector('.feed-roll-btn'); if(feed) console.log('feed outer',feed.parentElement.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g,'<svg/>').slice(0,1000));
const flex=doc.querySelector('.flexible-roll-btn'); if(flex) console.log('flex',flex.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g,'<svg/>').slice(0,500));
