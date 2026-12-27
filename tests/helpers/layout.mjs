// Geometry measurement + row-alignment checks for the v1.0.1 home-feed layout
// regression fixtures.  The fixture's cards all have the same 228px height and
// the real Bilibili 20px grid gap, so after the extension's compensation every
// visual row must share one top edge and every inter-row gap must be 20px.

const EPS = 0.75;

export async function measureLayout(page) {
  return await page.evaluate(() => {
    const round = (v) => Math.round(v * 100) / 100;
    const grid = document.querySelector('.recommended-container_floor-aside .container.is-version8');
    if (!grid) return { error: 'layout grid not found' };
    const gs = getComputedStyle(grid);
    const gr = grid.getBoundingClientRect();
    const children = [...grid.children].map((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const visible = cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) !== 0 && r.width > 0 && r.height > 0;
      return {
        qaCard: el.getAttribute('data-qa-card'),
        id: el.id,
        cls: typeof el.className === 'string' ? el.className : '',
        tag: el.tagName,
        display: cs.display,
        visible,
        top: round(r.top),
        bottom: round(r.bottom),
        left: round(r.left),
        right: round(r.right),
        width: round(r.width),
        height: round(r.height),
        marginTop: cs.marginTop,
      };
    });
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio },
      grid: {
        top: round(gr.top),
        left: round(gr.left),
        width: round(gr.width),
        height: round(gr.height),
        clientWidth: grid.clientWidth,
        scrollWidth: grid.scrollWidth,
        gridTemplateColumns: gs.gridTemplateColumns,
        columnGap: gs.columnGap,
        rowGap: gs.rowGap,
        display: gs.display,
        feedFixedAttr: grid.hasAttribute('data-biliclean-feed-fixed'),
      },
      children,
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      bodyOverflowX: document.body.scrollWidth - window.innerWidth,
    };
  });
}

/**
 * Checks the state where the carousel is hidden and the extension is supposed
 * to keep the grid aligned: every chunk of `columns` visible direct children is
 * one row; row members share top; each row starts at the grid's left edge and
 * occupies the expected columns; every inter-row gap is the real 20px gap.
 */
export function analyzeAlignedLayout(m, columns) {
  const issues = [];
  if (!m || m.error) return { issues: ['measurement failed: ' + (m && m.error)], rows: [] };
  if (m.overflowX > 1 || m.bodyOverflowX > 1) issues.push(`horizontal overflow: document=${m.overflowX}px body=${m.bodyOverflowX}px`);
  if (m.grid.scrollWidth > m.grid.clientWidth + 1) issues.push(`grid scrollWidth ${m.grid.scrollWidth} > clientWidth ${m.grid.clientWidth}`);
  const swipe = m.children.find((c) => /recommended-swipe|swipe-card/.test(c.cls) || /swipe/.test(c.qaCard ?? ''));
  if (swipe && swipe.visible) issues.push('recommended-swipe is still visible: the carousel should be hidden in this state');
  const visible = m.children.filter((c) => c.visible);
  const gap = parseFloat(m.grid.columnGap) || 20;
  const colWidth = (m.grid.width - gap * (columns - 1)) / columns;
  const rows = [];
  for (let i = 0; i < visible.length; i += columns) {
    const chunk = visible.slice(i, i + columns);
    const tops = chunk.map((c) => c.top);
    const spread = Math.max(...tops) - Math.min(...tops);
    const row = { index: rows.length + 1, members: chunk.map((c) => c.qaCard), tops, spread: Math.round(spread * 100) / 100, bottom: Math.max(...chunk.map((c) => c.bottom)) };
    if (spread > EPS) {
      issues.push(`row ${row.index}: same-row tops differ by ${row.spread}px (${chunk.map((c) => `${c.qaCard}@${c.top}`).join(', ')})`);
    }
    for (let j = 0; j < chunk.length; j++) {
      const expectLeft = m.grid.left + j * (colWidth + gap);
      if (Math.abs(chunk[j].left - expectLeft) > EPS) {
        issues.push(`row ${row.index}: ${chunk[j].qaCard} left=${chunk[j].left}, expected column ${j + 1} at ${Math.round(expectLeft * 100) / 100}`);
      }
      if (Math.abs(chunk[j].width - colWidth) > EPS) {
        issues.push(`row ${row.index}: ${chunk[j].qaCard} width=${chunk[j].width}, expected ${Math.round(colWidth * 100) / 100}`);
      }
    }
    rows.push(row);
  }
  for (let i = 1; i < rows.length; i++) {
    const actualGap = Math.round((rows[i].tops[0] - rows[i - 1].bottom) * 100) / 100;
    rows[i].gapBefore = actualGap;
    if (Math.abs(actualGap - gap) > EPS) {
      issues.push(`row ${i + 1}: gap from previous row is ${actualGap}px, expected the uniform ${gap}px grid gap`);
    }
  }
  return { issues, rows, visibleCount: visible.length, columns, colWidth: Math.round(colWidth * 100) / 100 };
}

export function describeLayoutAnalysis(a) {
  return `columns=${a.columns} visible=${a.visibleCount} rows=` + a.rows.map((r) => `[${r.tops.join('/')}:${r.members.join(',')}${r.gapBefore !== undefined ? ` gap=${r.gapBefore}` : ''}]`).join(' ');
}

/** Compare all child geometry (visible or not) against a no-extension baseline. */
export function compareToBaseline(actual, baseline) {
  const diffs = [];
  if (!actual || !baseline || actual.error || baseline.error) return ['missing measurement'];
  if (actual.children.length !== baseline.children.length) diffs.push(`child count ${actual.children.length} != baseline ${baseline.children.length}`);
  for (const key of ['top', 'left', 'width', 'gridTemplateColumns', 'columnGap', 'rowGap']) {
    if (String(actual.grid[key]) !== String(baseline.grid[key])) diffs.push(`grid.${key}: ${actual.grid[key]} != baseline ${baseline.grid[key]}`);
  }
  const n = Math.min(actual.children.length, baseline.children.length);
  for (let i = 0; i < n; i++) {
    const a = actual.children[i];
    const b = baseline.children[i];
    for (const key of ['qaCard', 'cls', 'display', 'visible']) {
      if (a[key] !== b[key]) diffs.push(`child[${i}] ${a.qaCard}: ${key} ${JSON.stringify(a[key])} != baseline ${JSON.stringify(b[key])}`);
    }
    for (const key of ['top', 'left', 'width', 'height', 'marginTop']) {
      if (typeof a[key] === 'number' || typeof b[key] === 'number') {
        if (Math.abs(Number(a[key]) - Number(b[key])) > 0.5) diffs.push(`child[${i}] ${a.qaCard}: ${key} ${a[key]} != baseline ${b[key]}`);
      } else if (String(a[key]) !== String(b[key])) diffs.push(`child[${i}] ${a.qaCard}: ${key} ${a[key]} != baseline ${b[key]}`);
    }
  }
  return diffs;
}

export function waitTwoFrames(page) {
  return page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
}
