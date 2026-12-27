import fs from 'node:fs';
let h=fs.readFileSync('fixtures/autofill-4col.html','utf8');
const re=/      <div class="bili-video-card is-rcmd" id="autofill4-ad-02"[\s\S]*?\n      <\/div>\n/;
const live = [
'      <!-- v1.0.4 inline live recommendation wrapper (not a .bili-video-card) -->',
'      <div class="bili-feed-card" id="autofill-live-wrap-1" data-qa-live-wrapper="1">',
'        <div class="bili-live-card is-rcmd enable-no-interest" id="autofill-live-1" data-qa-live-card="1" style="--cover-radio: 56.25%;">',
'          <div class="bili-live-card__wrap">',
'            <a class="bili-live-card__image--link" href="https://live.bilibili.com/25792255?live_from=81002" target="_blank" rel="noopener noreferrer">',
'              <div class="bili-live-card__image">',
'                <picture class="v-img bili-live-card__cover"><img src="data:image/svg+xml,%3Csvg%20xmlns=\'http://www.w3.org/2000/svg\'%20width=\'275\'%20height=\'112\'%3E%3Crect%20width=\'275\'%20height=\'112\'%20fill=\'%23e6d7ff\'/%3E%3Ctext%20x=\'137\'%20y=\'64\'%20text-anchor=\'middle\'%20font-size=\'15\'%20fill=\'%23603a9a\'%3E%E6%8E%A8%E8%8D%90%E7%9B%B4%E6%92%AD%E5%B0%81%E9%9D%A2%3C/text%3E%3C/svg%3E" alt="推荐直播封面（脱敏）"></picture>',
'                <div class="bili-live-card__stats"><div class="bili-live-card__stats--item"><div class="bili-live-card__stats--icon"></div><span>1.2万</span></div><span class="bili-live-card__stats--area">购物</span></div>',
'                <div class="v-inline-live-player"></div>',
'              </div>',
'            </a>',
'            <div class="bili-live-card__info">',
'              <div class="bili-live-card__info--text">',
'                <h3 class="bili-live-card__info--tit"><a href="https://live.bilibili.com/25792255?live_from=81002" target="_blank" rel="noopener noreferrer"><div class="bili-live-card__info--living"><img width="12" height="12" src="data:image/svg+xml,%3Csvg%20xmlns=\'http://www.w3.org/2000/svg\'%20width=\'12\'%20height=\'12\'%3E%3Ccircle%20cx=\'6\'%20cy=\'6\'%20r=\'5\'%20fill=\'%23ff4d8d\'/%3E%3C/svg%3E" alt=""><span class="bili-live-card__info--living__text">直播中</span></div><span>推荐直播 1 · 鹅绒也清仓（脱敏）</span></a></h3>',
'              </div>',
'            </div>',
'          </div>',
'        </div>',
'      </div>',
''
].join('\n');
if(!re.test(h)) throw new Error('ad-02 block not found');
h=h.replace(re, live);
h=h.replace('<title>BiliClean 首屏自动补齐夹具 · 4 列</title>', '<title>BiliClean 首屏自动补齐 × 推荐直播协同夹具 · 4 列</title>');
h=h.replace('<h1>BiliClean 首屏自动补齐夹具 · 4 列</h1>', '<h1>BiliClean 首屏自动补齐 × 推荐直播协同夹具 · 4 列</h1>');
h=h.replace('1280 宽 · 4 列 · 首屏 8 个视频槽含 2 张广告，隐藏后仅 6 张普通视频；向下无滚动时 load-more-anchor 在 800px 视口下方。', '1280 宽 · 4 列 · 首屏 8 槽 = 6 个普通视频 + 1 个广告卡 + 1 个推荐直播外卡；隐藏广告与直播后可见普通 .bili-video-card = 6（< 8）→ 自动补齐到 8；anchor 在 800px 视口下方。');
h=h.replace('  <link rel="stylesheet" href="/qa-autofill.css">\n', '  <link rel="stylesheet" href="/qa-autofill.css">\n  <link rel="stylesheet" href="/qa-inline-live.css">\n');
fs.writeFileSync('fixtures/autofill-inline-live.html', h);
console.log('wrote fixtures/autofill-inline-live.html', h.length);
