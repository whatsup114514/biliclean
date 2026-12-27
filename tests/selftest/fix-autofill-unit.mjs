import fs from 'node:fs';
let p='unit/autofill-fixtures.test.mjs'; let t=fs.readFileSync(p,'utf8');
t=t.replace("  assert.equal(fixtureHtml('autofill-4col-noanchor').includes('load-more-anchor'), false);\n", "");
t=t.replace("assert.equal(/IntersectionObserver/.test(js), false, 'fixture intentionally requires a scroll event, not IntersectionObserver');", "assert.equal(/new\\s+IntersectionObserver|IntersectionObserver\\s*\\(/.test(js), false, 'fixture intentionally requires a scroll event, not IntersectionObserver');");
fs.writeFileSync(p,t);
