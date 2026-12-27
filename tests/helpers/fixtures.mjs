import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FIXTURE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

export const FIXTURE_URLS = Object.freeze({
  home: 'https://www.bilibili.com/',
  search: 'https://search.bilibili.com/all?keyword=python',
  video: 'https://www.bilibili.com/video/BV1Qa4y1q7Qa?spm_id_from=333.1007',
  dynamic: 'https://t.bilibili.com/',
  unknown: 'https://www.bilibili.com/unknown-layout',
  safe: 'https://example.com/',
});

export function fixtureHtml(name) {
  const file = path.join(FIXTURE_DIR, name.endsWith('.html') ? name : `${name}.html`);
  return fs.readFileSync(file, 'utf8');
}

export const FIXTURE_CSS = path.join(FIXTURE_DIR, 'fixture.css');

export const HOME_UNITS = Object.freeze({
  banners: ['home-top-banner', 'home-recommended-swipe', 'home-floor-card'],
  promoAds: ['home-feed-02', 'home-feed-08'],
  promoSafe: ['home-feed-03', 'home-feed-05', 'home-feed-09'],
});

export const SEARCH_AD_IDS = Object.freeze(['search-cell-02', 'search-cell-04', 'search-cell-08', 'search-cell-10']);
export const SEARCH_COURSE_IDS = Object.freeze(['search-cell-05', 'search-cell-11']);
export const SEARCH_NORMAL_IDS = Object.freeze([
  'search-cell-01',
  'search-cell-03',
  'search-cell-06',
  'search-cell-07',
  'search-cell-09',
  'search-cell-12',
]);

export const VIDEO_PAGE_AD_UNITS = Object.freeze([
  'video-left-banner',
  'video-slide-ad',
  'video-floor-ad',
  'video-special-card',
  'video-game-card',
  'video-card-ad',
]);
export const VIDEO_NORMAL_RECS = Object.freeze(['video-rec-01', 'video-rec-02', 'video-rec-03', 'video-rec-04']);

export const EXPECTED_COUNTS = Object.freeze({
  home: { total: 5, promoVideos: 2, banners: 3, pageAds: 0, courseCards: 0 },
  search: { total: 6, promoVideos: 4, banners: 0, pageAds: 0, courseCards: 2 },
  video: { total: 6, promoVideos: 0, banners: 0, pageAds: 6, courseCards: 0 },
});
