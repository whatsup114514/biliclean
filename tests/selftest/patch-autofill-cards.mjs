import fs from 'node:fs';
let p='selftest/generate-autofill-fixtures.mjs'; let t=fs.readFileSync(p,'utf8');
const oldCard = `function card(kind, label, prefix) {
  return [
    \`      <div class="feed-card" id="\${prefix}-\${label}" data-qa-card="\${label}" data-qa-kind="\${kind}">\`,
    '        <div class="bili-video-card is-rcmd">',
    \`          <div class="qa-thumb">\${label}</div>\`,
    \`          <h3 class="bili-video-card__info--tit">\${kind === 'ad' ? '推广卡片' : '普通推荐'} \${label}（脱敏）</h3>\`,
    ...(kind === 'ad' ? ['          <div class="bili-video-card__info--ad">广告</div>'] : []),
    '        </div>',
    '      </div>',
  ].join('\\n');
}`;
const newCard = `function card(kind, label, prefix) {
  // Direct .bili-video-card children are what Bilibili's hydrated grid also holds.
  // (At <1400px the real CSS hides .feed-card:nth-of-type(n+9), so using .feed-card
  // for all 8+ children would make one ordinary card disappear by site CSS.)
  return [
    \`      <div class="bili-video-card is-rcmd" id="\${prefix}-\${label}" data-qa-card="\${label}" data-qa-kind="\${kind}">\`,
    \`        <div class="qa-thumb">\${label}</div>\`,
    \`        <h3 class="bili-video-card__info--tit">\${kind === 'ad' ? '推广卡片' : '普通推荐'} \${label}（脱敏）</h3>\`,
    ...(kind === 'ad' ? ['        <div class="bili-video-card__info--ad">广告</div>'] : []),
    '      </div>',
  ].join('\\n');
}`;
if (!t.includes(oldCard)) throw new Error('old card block not found');
t=t.replace(oldCard,newCard); fs.writeFileSync(p,t);

p='fixtures/autofill.js'; t=fs.readFileSync(p,'utf8');
const oldMake = `    var wrapper = document.createElement('div');
    wrapper.className = 'feed-card';
    wrapper.id = 'qa-auto-' + label;
    wrapper.setAttribute('data-qa-card', label);
    wrapper.setAttribute('data-qa-kind', kind);
    var inner = document.createElement('div');
    inner.className = 'bili-video-card is-rcmd';
    var thumb = document.createElement('div');
    thumb.className = 'qa-thumb';
    thumb.textContent = label;
    var title = document.createElement('h3');
    title.className = 'bili-video-card__info--tit';
    title.textContent = (kind === 'ad' ? '推广卡片 ' : '普通推荐 ') + label + '（脱敏）';
    inner.appendChild(thumb);
    inner.appendChild(title);
    if (kind === 'ad') {
      var badge = document.createElement('div');
      badge.className = 'bili-video-card__info--ad';
      badge.textContent = '广告';
      inner.appendChild(badge);
    }
    wrapper.appendChild(inner);
    return wrapper;`;
const newMake = `    // Direct .bili-video-card (same shape as the initial slots; exposes the ad
    // badge on the card root the extension detects).
    var wrapper = document.createElement('div');
    wrapper.className = 'bili-video-card is-rcmd';
    wrapper.id = 'qa-auto-' + label;
    wrapper.setAttribute('data-qa-card', label);
    wrapper.setAttribute('data-qa-kind', kind);
    var thumb = document.createElement('div');
    thumb.className = 'qa-thumb';
    thumb.textContent = label;
    var title = document.createElement('h3');
    title.className = 'bili-video-card__info--tit';
    title.textContent = (kind === 'ad' ? '推广卡片 ' : '普通推荐 ') + label + '（脱敏）';
    wrapper.appendChild(thumb);
    wrapper.appendChild(title);
    if (kind === 'ad') {
      var badge = document.createElement('div');
      badge.className = 'bili-video-card__info--ad';
      badge.textContent = '广告';
      wrapper.appendChild(badge);
    }
    return wrapper;`;
if (!t.includes(oldMake)) throw new Error('old makeCard block not found');
t=t.replace(oldMake,newMake); fs.writeFileSync(p,t);
console.log('patched autofill cards to direct .bili-video-card');
