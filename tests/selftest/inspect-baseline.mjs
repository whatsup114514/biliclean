import AdmZip from 'adm-zip';
const z = new AdmZip('fixtures/baselines/BiliClean-v1.0.0.zip');
const m = JSON.parse(z.getEntry('manifest.json').getData().toString('utf8'));
const css = z.getEntry('content/content.css').getData().toString('utf8');
console.log('baseline version', m.version, 'name', m.name);
console.log('css contains > .feed-card only:', css.includes('[data-biliclean-feed-fixed] > .feed-card'), '| > *:', css.includes('[data-biliclean-feed-fixed] > *'));
console.log(css.split('\n').filter(l=>l.includes('feed-fixed')).join('\n'));
