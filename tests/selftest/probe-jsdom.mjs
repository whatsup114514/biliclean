import { JSDOM } from 'jsdom';
const html = `<!doctype html><html><head><script>window.__early = {docEl: !!document.documentElement, body: !!document.body, ready: document.readyState};</script></head><body><div id="x">x</div></body></html>`;
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://www.bilibili.com/', beforeParse(w) {
  console.log('beforeParse: docEl', !!w.document.documentElement, 'body', !!w.document.body, 'ready', w.document.readyState);
  try { w.eval('window.__evalEarly = {docEl: !!document.documentElement, body: !!document.body, ready: document.readyState}'); } catch(e) { console.log('eval early failed', e.message); }
}});
console.log('early inline', dom.window.__early, 'early eval', dom.window.__evalEarly);
console.log('after', dom.window.document.readyState, dom.window.document.body.innerHTML);
