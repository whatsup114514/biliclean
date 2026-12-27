// Reads the real extension's manifest and maps content scripts to URLs.
// QA never copies or modifies extension sources: everything is loaded from
// <workspace>/extension at test time.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchesPattern } from './chrome-mock.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WORKSPACE = path.resolve(HERE, '..', '..');
export const EXTENSION_DIR = path.join(WORKSPACE, 'extension');
export const EXTENSION_ID = 'abcdefghijklmnopabcdefghijklmnop';
// Current delivery expected by the acceptance tests (updated for bugfix v1.0.1).
export const EXPECTED_VERSION = '1.0.1';
export const EXPECTED_ZIP_NAME = `BiliClean-v${EXPECTED_VERSION}.zip`;

export const CATEGORIES = ['promoVideos', 'banners', 'pageAds', 'courseCards'];
export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  promoVideos: true,
  banners: true,
  pageAds: true,
  courseCards: true,
});

export function extensionAvailable() {
  return fs.existsSync(path.join(EXTENSION_DIR, 'manifest.json'));
}

export function readExtension(extensionDir = EXTENSION_DIR) {
  const dir = path.resolve(extensionDir);
  const manifestPath = path.join(dir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    const err = new Error(`extension/manifest.json not found at ${manifestPath}`);
    err.code = 'EXTENSION_MISSING';
    throw err;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const contentEntries = (manifest.content_scripts ?? []).map((entry, index) => ({
    index,
    matches: entry.matches ?? [],
    excludeMatches: entry.exclude_matches ?? [],
    runAt: entry.run_at ?? 'document_idle',
    world: entry.world ?? 'ISOLATED',
    allFrames: entry.all_frames === true,
    jsFiles: (entry.js ?? []).map((file) => ({ file, path: path.join(dir, file), code: readIfExists(path.join(dir, file)) })),
    cssFiles: (entry.css ?? []).map((file) => ({ file, path: path.join(dir, file), code: readIfExists(path.join(dir, file)) })),
  }));
  return { dir, manifest, contentEntries };
}

function readIfExists(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

export function contentEntriesForUrl(ext, url) {
  return ext.contentEntries.filter(
    (entry) =>
      entry.matches.some((m) => matchesPattern(m, url)) && !entry.excludeMatches.some((m) => matchesPattern(m, url))
  );
}

export function popupPath(manifest) {
  return manifest?.action?.default_popup ?? null;
}

export function settingsWith(overrides = {}) {
  return { ...DEFAULT_SETTINGS, ...overrides };
}
