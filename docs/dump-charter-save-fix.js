/* TOYA One 10t dump charter save fix.
 * A completed charter entry is committed before the main report save runs.
 * Fixed rates are re-synchronised before validation so employees never need to edit hidden prices.
 */
(() => {
  'use strict';
  const PREFIX = '10tダンプチャーター：';
  const UNIT = '台日';
  const RATES = Object.freeze({通常: 45000, 遠方: 50000});
  const norm = value => String(value ?? '').normalize('NFKC').trim();
  const numeric = value => value == null || String(value).trim() === '' || typeof value === 'boolean' ? null : Number(value);

  function typeOf(item) {
    const name = String(item?.name || '');
    if (!name.startsWith(PREFIX)) return null;
    const type = norm(name.slice(PREFIX.length));
    return Object.prototype.hasOwnProperty.call(RATES, type) ? type : '';
  }
  function normalizeItem(item) {
    const type = typeOf(item);
    if (type === null) return {tagged: false, ok: true};
    if (!type || item?.isWaste) return {tagged: true, ok: false, issue: '10tダンプチャーターの区分を確認してください。'};
    const company = norm(item?.company);
    if (!company) return {tagged: true, ok: false, issue: '10tダンプのチャーター会社を入力してください。'};
    const count = numeric(item?.qty);
    if (!Number.isInteger(count) || count < 1 || count > 100) return {tagged: true, ok: false, issue: '10tダンプは1台・1日単位で、台数を入力してください。'};
    const total = RATES[type] * count;
    item.name = PREFIX + type;
    item.unit = UNIT;
    item.qty = String(count);
    item.price = String(total);
    item.company = company;
    item.isWaste = false;
    return {tagged: true, ok: true, type, count, total, company};
  }

  const engine = Object.freeze({PREFIX, UNIT, RATES, typeOf, normalizeItem});
  if (typeof module === 'object' && module.exports) {module.exports = engine; return;}
  if (window.__toyaDumpCharterSaveFix) return;
  window.__toyaDumpCharterSaveFix = true;
  window.ToyaDumpCharterSaveFix = engine;

  const q = (selector, root = document) => root.querySelector(selector);
  const qa = (selector, root = document) => [...root.querySelectorAll(selector)];
  const reportRows = () => qa('#items .item');
  const rowItem = row => ({
    name: q('.i-name', row)?.value || '',
    unit: q('.i-unit', row)?.value || '',
    qty: q('.i-qty', row)?.value || '',
    price: q('.i-price', row)?.value || '',
    company: q('.i-company', row)?.value || '',
    isWaste: row.dataset.isWaste === '1'
  });
  const charterRows = () => reportRows().filter(row => String(q('.i-name', row)?.value || '').startsWith(PREFIX));

  function showProblem(message) {
    if (typeof window.showStatus === 'function') window.showStatus(message);
    const card = q('#dcCard');
    card?.scrollIntoView({behavior: 'smooth', block: 'center'});
    alert(message);
  }
  function syncRows() {
    for (const row of charterRows()) {
      const item = rowItem(row);
      const result = normalizeItem(item);
      if (!result.ok) return result;
      q('.i-name', row).value = item.name;
      q('.i-unit', row).value = item.unit;
      q('.i-qty', row).value = item.qty;
      q('.i-price', row).value = item.price;
      q('.i-company', row).value = item.company;
    }
    return {ok: true};
  }
  function pending() {
    const company = norm(q('#dcCompany')?.value);
    if (!company) return {empty: true, ok: true};
    const type = q('#dcType')?.value || '';
    const count = Number(q('#dcCount')?.value || 0);
    if (!Object.prototype.hasOwnProperty.call(RATES, type)) return {ok: false, issue: '10tダンプの区分を選択してください。'};
    if (!Number.isInteger(count) || count < 1 || count > 100) return {ok: false, issue: '10tダンプの台数を1〜100台で入力してください。'};
    const item = {name: PREFIX + type, unit: UNIT, qty: String(count), price: String(RATES[type] * count), company, isWaste: false};
    return {empty: false, ok: true, item, type, count, company};
  }
  function clearPending(message) {
    if (q('#dcCompany')) q('#dcCompany').value = '';
    if (q('#dcCount')) q('#dcCount').value = '1';
    if (q('#dcType')) q('#dcType').value = '通常';
    if (q('#dcMessage')) q('#dcMessage').textContent = message || '';
    q('#dcCompany')?.dispatchEvent(new Event('input', {bubbles: true}));
  }
  function samePendingRow(item) {
    return charterRows().some(row => {
      const current = rowItem(row);
      return current.name === item.name && norm(current.company) === item.company && Number(current.qty) === Number(item.qty);
    });
  }
  function commitPendingForSave() {
    const value = pending();
    if (!value.ok || value.empty) return value;
    if (samePendingRow(value.item)) {
      clearPending('入力済みの10tダンプチャーターを日報へ反映します。');
      return {ok: true, added: false, duplicate: true};
    }
    if (typeof window.addItem !== 'function') return {ok: false, issue: '日報の経費入力欄を読み込めませんでした。画面を開き直してください。'};
    const before = charterRows().length;
    window.addItem(value.item);
    const synced = syncRows();
    if (!synced.ok) return synced;
    if (charterRows().length !== before + 1) return {ok: false, issue: '10tダンプチャーターを日報へ追加できませんでした。画面を開き直してください。'};
    clearPending('10tダンプチャーターを自動で日報へ追加しました。');
    return {ok: true, added: true};
  }
  function installSaveCapture() {
    if (document.documentElement.dataset.dcSaveCapture === '1') return;
    document.documentElement.dataset.dcSaveCapture = '1';
    document.addEventListener('click', event => {
      if (!event.target.closest?.('#saveReportBtn')) return;
      const synced = syncRows();
      if (!synced.ok) {
        event.preventDefault(); event.stopPropagation(); showProblem(synced.issue); return;
      }
      const committed = commitPendingForSave();
      if (!committed.ok) {
        event.preventDefault(); event.stopPropagation(); showProblem(committed.issue);
      }
    }, true);
  }
  function installManualAddCleanup() {
    const button = q('#dcAdd');
    if (!button || button.dataset.dcSaveFix === '1') return;
    button.dataset.dcSaveFix = '1';
    let before = 0;
    button.addEventListener('click', () => {before = charterRows().length;}, true);
    button.addEventListener('click', () => {
      if (charterRows().length > before) clearPending('日報へ追加しました。下の「日報を保存」または「変更を保存」を押してください。');
    });
  }
  function installValidation() {
    if (typeof window.validate !== 'function' || window.validate.__toyaDumpCharterSaveFix) return;
    const original = window.validate;
    const wrapped = function(data) {
      for (const item of data?.items || []) {
        const result = normalizeItem(item);
        if (!result.ok) {showProblem(result.issue); return false;}
      }
      return original.apply(this, arguments);
    };
    Object.keys(original).forEach(key => {wrapped[key] = original[key];});
    wrapped.__toyaDumpCharterSaveFix = true;
    window.validate = wrapped;
  }
  function init() {
    installSaveCapture();
    installManualAddCleanup();
    installValidation();
    syncRows();
  }
  function start() {
    init();
    document.addEventListener('click', event => {if (event.target.closest?.('nav [data-page="reportPage"]')) setTimeout(init, 0);});
    document.addEventListener('toya-role-changed', () => setTimeout(init, 0));
    window.addEventListener('pageshow', init);
    new MutationObserver(() => {if (q('#dcCard')) init();}).observe(document.body, {childList: true, subtree: true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true}); else start();
})();
