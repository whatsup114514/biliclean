import fs from 'node:fs'; import { JSDOM } from 'jsdom';
const j=JSON.parse(fs.readFileSync('../scratch/inline-live-found.json','utf8'));
const d=new JSDOM(j.html).window.document;
for (const sel of ['.bili-live-card__wrap','.bili-live-card__image--link','.bili-live-card__info','.bili-live-card__info--tit','.bili-live-card__info--living__text','.v-inline-live-player']) { const el=d.querySelector(sel); let chain=[]; let n=el; for(let i=0;i<7&&n;i++,n=n.parentElement) chain.push(String(n.className).split(' ')[0]||n.tagName); console.log(sel,'<-',chain.join(' < ')); }
