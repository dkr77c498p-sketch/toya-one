/* TOYA One: correct 0.2BH bucket names and remove duplicate legacy rows.
 * Company-local catalog only; saved reports and historical usage are untouched.
 */
(() => {
  'use strict';
  if (window.__toyaBucketCatalogFix20261201) return;
  window.__toyaBucketCatalogFix20261201 = true;

  const TOYA_COMPANY_ID = '40a7a065-1086-4e62-aa09-f44d6207602c';
  const OLD = '法面バケット0.25BH用';
  const SLOPE = '法面バケット0.2BH用';
  const SKELETON = 'スケルトンバケット0.2BH用';
  const VERSION = 'v1';
  const norm = value => String(value ?? '').normalize('NFKC').replace(/[\s　|｜]/g, '').toLowerCase();

  function companyId() {
    if (typeof cloudProfile !== 'undefined' && cloudProfile?.company_id) return String(cloudProfile.company_id);
    try {
      if (typeof localCompanyKey === 'function') return String(localCompanyKey() || '');
    } catch (_) {}
    return '';
  }

  function isToya() {
    if (companyId() === TOYA_COMPANY_ID) return true;
    try { return typeof isToyaCompany === 'function' && isToyaCompany(); } catch (_) { return false; }
  }

  function matches(row, label) {
    const name = norm(row?.name);
    const category = norm(row?.category);
    const target = norm(label);
    return name === target || (!name && category === target) || category === target;
  }

  function canonical(base, name) {
    return {
      ...(base && typeof base === 'object' ? base : {}),
      name,
      category: 'アタッチメント',
      location: String(base?.location || ''),
      mountedOn: String(base?.mountedOn || ''),
      memo: String(base?.memo || '')
    };
  }

  function migrate() {
    if (!isToya()) return false;
    if (typeof LS === 'undefined' || typeof get !== 'function' || typeof set !== 'function' || !LS.attachments) return false;

    const key = `toya_bucket_catalog_fix_20261201_${VERSION}:${companyId() || 'toya'}`;
    try {
      if (localStorage.getItem(key) === 'done') return true;
    } catch (_) {}

    let rows;
    try {
      const fallback = typeof defaults !== 'undefined' ? defaults.attachments : [];
      rows = get(LS.attachments, fallback);
    } catch (_) {
      return false;
    }
    if (!Array.isArray(rows)) return false;

    const relevant = [];
    const other = [];
    let firstRelevant = -1;
    let nonRelevantBefore = 0;
    rows.forEach((row, index) => {
      const kind = matches(row, SLOPE) ? 'slope' : matches(row, SKELETON) ? 'skeleton' : matches(row, OLD) ? 'old' : '';
      if (kind) {
        if (firstRelevant < 0) firstRelevant = index;
        relevant.push({row, kind});
      } else {
        if (firstRelevant < 0) nonRelevantBefore += 1;
        other.push(row);
      }
    });

    const slopeExisting = relevant.find(entry => entry.kind === 'slope')?.row;
    const skeletonExisting = relevant.find(entry => entry.kind === 'skeleton')?.row;
    const oldRows = relevant.filter(entry => entry.kind === 'old').map(entry => entry.row);
    const slopeBase = slopeExisting || oldRows.shift() || {};
    const skeletonBase = skeletonExisting || oldRows.shift() || {};

    const corrected = [canonical(slopeBase, SLOPE), canonical(skeletonBase, SKELETON)];
    const insertAt = firstRelevant < 0 ? other.length : Math.min(nonRelevantBefore, other.length);
    other.splice(insertAt, 0, ...corrected);

    try {
      set(LS.attachments, other);
      localStorage.setItem(key, 'done');
    } catch (_) {
      return false;
    }

    try { if (typeof renderMasters === 'function') renderMasters(); } catch (_) {}
    try { if (typeof renderSelectors === 'function') renderSelectors(); } catch (_) {}
    document.dispatchEvent(new CustomEvent('toya-attachment-catalog-corrected', {
      detail: {slope: SLOPE, skeleton: SKELETON}
    }));
    return true;
  }

  function start() {
    if (migrate()) return;
    [250, 900, 2200, 5000].forEach(delay => window.setTimeout(migrate, delay));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
  document.addEventListener('toya-role-changed', () => window.setTimeout(migrate, 0));
  window.addEventListener('pageshow', () => window.setTimeout(migrate, 0));
})();
