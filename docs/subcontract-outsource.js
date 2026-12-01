/* TOYA One subcontract / outsourcing input v1.
 * Stores external subcontract work as a normal daily-report expense item.
 * item.price is the tax-exclusive row total and is counted in site cost once.
 * Employees may save the work details without seeing or entering the amount;
 * an administrator can fill the missing amount later.
 */
(() => {
  'use strict';
  const PREFIX = '外注：';
  const UNITS = Object.freeze(['式', '人工', '日', '台', '回', 'm²', 'm³', 't']);
  const norm = value => String(value ?? '').normalize('NFKC').trim();
  const numeric = value => value == null || String(value).trim() === '' || typeof value === 'boolean' ? null : Number(value);

  function parse(item) {
    const name = String(item?.name || '');
    if (!name.startsWith(PREFIX)) return null;
    return {work: norm(name.slice(PREFIX.length))};
  }
  function encode(work) {
    const value = norm(work);
    if (!value) throw new Error('外注した作業内容を入力してください。');
    return PREFIX + value;
  }
  function normalizeItem(item) {
    const parsed = parse(item);
    if (!parsed) return {tagged: false, ok: true};
    if (item?.isWaste) return {tagged: true, ok: false, issue: '外注費を産業廃棄物として登録しないでください。'};
    const company = norm(item?.company);
    if (!company) return {tagged: true, ok: false, issue: '外注先の会社名を入力してください。'};
    if (!parsed.work) return {tagged: true, ok: false, issue: '外注した作業内容を入力してください。'};
    const qty = numeric(item?.qty);
    if (!Number.isFinite(qty) || qty <= 0 || qty > 1000000) return {tagged: true, ok: false, issue: '外注の数量を正しい数値で入力してください。'};
    const unit = norm(item?.unit) || '式';
    if (!UNITS.includes(unit)) return {tagged: true, ok: false, issue: '外注の単位を選択してください。'};
    const rawPrice = numeric(item?.price);
    if (rawPrice !== null && (!Number.isFinite(rawPrice) || rawPrice < 0 || rawPrice > 1000000000000)) {
      return {tagged: true, ok: false, issue: '外注金額を税別の合計金額で入力してください。'};
    }
    const price = rawPrice === null ? null : Math.round(rawPrice);
    item.name = encode(parsed.work);
    item.company = company;
    item.qty = String(qty);
    item.unit = unit;
    item.price = price === null ? '' : String(price);
    item.isWaste = false;
    return {tagged: true, ok: true, company, work: parsed.work, qty, unit, price};
  }

  const engine = Object.freeze({PREFIX, UNITS, parse, encode, normalizeItem});
  if (typeof module === 'object' && module.exports) {module.exports = engine; return;}
  if (window.__toyaSubcontractOutsourceV1) return;
  window.__toyaSubcontractOutsourceV1 = true;
  window.ToyaSubcontractOutsource = engine;

  const q = (selector, root = document) => root.querySelector(selector);
  const qa = (selector, root = document) => [...root.querySelectorAll(selector)];
  const isAdmin = () => typeof cloudProfile !== 'undefined' && cloudProfile?.active === true && cloudProfile.role === 'admin';
  const yen = value => Number(value).toLocaleString('ja-JP') + '円';
  const setText = (element, text) => {if (element && element.textContent !== text) element.textContent = text;};
  const reportRows = () => qa('#items .item');
  const rowItem = row => ({
    name: q('.i-name', row)?.value || '',
    unit: q('.i-unit', row)?.value || '',
    qty: q('.i-qty', row)?.value || '',
    price: q('.i-price', row)?.value || '',
    company: q('.i-company', row)?.value || '',
    isWaste: row.dataset.isWaste === '1'
  });
  const subcontractRows = () => reportRows().filter(row => String(q('.i-name', row)?.value || '').startsWith(PREFIX));
  const fieldWrap = input => input?.closest('.grid3 > div, .grid2 > div') || input?.parentElement || null;

  function priceControls(row, hidden) {
    const price = q('.i-price', row);
    if (!price) return;
    const wrap = fieldWrap(price);
    if (wrap) wrap.hidden = hidden;
    const stepper = price.closest('.stepper');
    if (stepper) qa('button', stepper).forEach(button => {button.disabled = hidden; button.hidden = hidden;});
    const quick = stepper?.nextElementSibling;
    if (quick?.classList.contains('quick-add')) quick.hidden = hidden;
  }
  function unitOptions(select, value) {
    if (!select) return;
    const current = [...select.options].map(option => option.value);
    if (current.length !== UNITS.length || current.some((unit, index) => unit !== UNITS[index])) {
      select.replaceChildren(...UNITS.map(unit => {
        const option = document.createElement('option');
        option.value = unit;
        option.textContent = unit;
        return option;
      }));
    }
    select.value = UNITS.includes(value) ? value : '式';
  }
  function decorateRow(row) {
    const parsed = parse(rowItem(row));
    if (!parsed) return;
    row.classList.add('so-item');
    row.dataset.subcontractOutsource = '1';
    const name = q('.i-name', row), unit = q('.i-unit', row), qty = q('.i-qty', row), price = q('.i-price', row), company = q('.i-company', row);
    if (!name || !unit || !qty || !price || !company) return;
    const heading = q('.rowhead b', row); if (heading) heading.textContent = '下請け・外注費';

    let workInput = q('[data-so-work]', row);
    if (!workInput) {
      const wrap = name.parentElement;
      name.type = 'hidden';
      const label = q('label', wrap); if (label) label.textContent = '外注した作業内容';
      workInput = document.createElement('input');
      workInput.type = 'text';
      workInput.dataset.soWork = '1';
      workInput.placeholder = '例：内装解体、斫り工事、足場組立';
      wrap.appendChild(workInput);
    }
    workInput.value = parsed.work;
    const companyLabel = q('label', fieldWrap(company)); if (companyLabel) companyLabel.textContent = '外注先会社';
    company.placeholder = '会社名を入力';
    const qtyLabel = q('label', fieldWrap(qty)); if (qtyLabel) qtyLabel.textContent = '数量';
    qty.min = '0.01'; qty.max = '1000000'; qty.step = '0.01';

    let unitSelect = q('[data-so-unit]', row);
    if (!unitSelect) {
      const wrap = unit.parentElement;
      unit.type = 'hidden';
      const label = q('label', wrap); if (label) label.textContent = '単位';
      const chips = q('.unit-chips', wrap); if (chips) chips.hidden = true;
      unitSelect = document.createElement('select');
      unitSelect.dataset.soUnit = '1';
      wrap.appendChild(unitSelect);
    }
    unitOptions(unitSelect, unit.value || '式');
    const priceLabel = q('label', fieldWrap(price)); if (priceLabel) priceLabel.textContent = '外注金額（円・税別・合計）';
    price.min = '0'; price.step = '1';

    let note = q('[data-so-note]', row);
    if (!note) {note = document.createElement('p'); note.className = 'note'; note.dataset.soNote = '1'; row.appendChild(note);}
    const update = () => {
      const work = norm(workInput.value);
      name.value = work ? encode(work) : PREFIX;
      unit.value = unitSelect.value;
      const amount = numeric(price.value);
      priceControls(row, !isAdmin());
      const noteText = isAdmin()
        ? (amount === null
          ? '外注金額が未入力です。分かり次第、税別の合計金額を入力してください。'
          : `外注費 ${yen(Math.round(amount))}（税別）を現場原価へ反映します。`)
        : (amount === null
          ? '外注内容を保存します。金額は管理者が後から入力できます。'
          : '外注内容を保存します。登録済み金額は社員画面には表示しません。');
      setText(note, noteText);
    };
    if (!row.dataset.soBound) {
      row.dataset.soBound = '1';
      workInput.addEventListener('input', update);
      unitSelect.addEventListener('change', update);
      qty.addEventListener('input', update);
      price.addEventListener('input', update);
      company.addEventListener('input', update);
    }
    update();
  }
  function scanRows() {subcontractRows().forEach(decorateRow);}

  function pending() {
    const company = norm(q('#soCompany')?.value);
    const work = norm(q('#soWork')?.value);
    const amountText = String(q('#soAmount')?.value ?? '').trim();
    if (!company && !work && !amountText) return {empty: true, ok: true};
    if (!company) return {ok: false, issue: '外注先の会社名を入力してください。'};
    if (!work) return {ok: false, issue: '外注した作業内容を入力してください。'};
    const qty = Number(q('#soQty')?.value || 0);
    if (!Number.isFinite(qty) || qty <= 0 || qty > 1000000) return {ok: false, issue: '外注の数量を正しい数値で入力してください。'};
    const unit = q('#soUnit')?.value || '式';
    if (!UNITS.includes(unit)) return {ok: false, issue: '外注の単位を選択してください。'};
    const amount = amountText === '' ? null : Number(amountText);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 1000000000000)) return {ok: false, issue: '外注金額を税別の合計金額で入力してください。'};
    const item = {name: encode(work), unit, qty: String(qty), price: amount === null ? '' : String(Math.round(amount)), company, isWaste: false};
    return {empty: false, ok: true, item, company, work, qty, unit, amount};
  }
  function samePendingRow(item) {
    return subcontractRows().some(row => {
      const current = rowItem(row);
      return current.name === item.name && norm(current.company) === item.company && Number(current.qty) === Number(item.qty) && current.unit === item.unit && String(current.price || '') === String(item.price || '');
    });
  }
  function clearPending(message) {
    if (q('#soCompany')) q('#soCompany').value = '';
    if (q('#soWork')) q('#soWork').value = '';
    if (q('#soQty')) q('#soQty').value = '1';
    if (q('#soUnit')) q('#soUnit').value = '式';
    if (q('#soAmount')) q('#soAmount').value = '';
    setText(q('#soMessage'), message || '');
    preview();
  }
  function syncRows() {
    for (const row of subcontractRows()) {
      const name = q('.i-name', row), unit = q('.i-unit', row), qty = q('.i-qty', row), price = q('.i-price', row), company = q('.i-company', row);
      const work = q('[data-so-work]', row)?.value;
      const unitSelect = q('[data-so-unit]', row)?.value;
      if (work != null) name.value = norm(work) ? encode(work) : PREFIX;
      if (unitSelect) unit.value = unitSelect;
      const item = rowItem(row);
      const result = normalizeItem(item);
      if (!result.ok) return result;
      name.value = item.name;
      unit.value = item.unit;
      qty.value = item.qty;
      price.value = item.price;
      company.value = item.company;
    }
    return {ok: true};
  }
  function commitPendingForSave() {
    const value = pending();
    if (!value.ok || value.empty) return value;
    if (samePendingRow(value.item)) {
      clearPending('入力済みの下請け・外注費を日報へ反映します。');
      return {ok: true, added: false, duplicate: true};
    }
    if (typeof window.addItem !== 'function') return {ok: false, issue: '日報の経費入力欄を読み込めませんでした。画面を開き直してください。'};
    const before = subcontractRows().length;
    window.addItem(value.item);
    scanRows();
    const synced = syncRows();
    if (!synced.ok) return synced;
    if (subcontractRows().length !== before + 1) return {ok: false, issue: '下請け・外注費を日報へ追加できませんでした。画面を開き直してください。'};
    clearPending(value.amount === null
      ? '外注内容を自動で追加しました。金額は管理者が後から入力できます。'
      : '下請け・外注費を自動で日報へ追加しました。');
    return {ok: true, added: true};
  }
  function showProblem(message) {
    if (typeof window.showStatus === 'function') window.showStatus(message);
    q('#soCard')?.scrollIntoView({behavior: 'smooth', block: 'center'});
    alert(message);
  }
  function preview() {
    const amountWrap = q('#soAmountWrap');
    if (amountWrap) amountWrap.hidden = !isAdmin();
    const value = pending();
    const button = q('#soAdd');
    if (button) button.disabled = !value.ok || value.empty;
    const text = q('#soPreview');
    if (!text) return;
    if (value.empty) {setText(text, '外注先と作業内容を入力してください。'); return;}
    if (!value.ok) {setText(text, value.issue); return;}
    const amount = value.amount === null ? '金額未入力' : yen(Math.round(value.amount));
    setText(text, isAdmin()
      ? `${value.company} ／ ${value.work} ／ ${value.qty}${value.unit} ／ ${amount}（税別）`
      : `${value.company} ／ ${value.work} ／ ${value.qty}${value.unit}を日報へ追加します。`);
  }
  function manualAdd() {
    const value = pending();
    if (!value.ok) {showProblem(value.issue); return;}
    if (value.empty) return;
    if (samePendingRow(value.item) && !confirm('同じ外注内容が既にあります。別の外注分として追加しますか？')) return;
    if (typeof window.addItem !== 'function') {showProblem('日報の経費入力欄を読み込めませんでした。画面を開き直してください。'); return;}
    window.addItem(value.item);
    scanRows();
    const synced = syncRows();
    if (!synced.ok) {showProblem(synced.issue); return;}
    clearPending(value.amount === null
      ? '日報へ追加しました。金額は管理者が後から入力できます。'
      : '日報へ追加しました。下の「日報を保存」または「変更を保存」を押してください。');
    subcontractRows().at(-1)?.scrollIntoView({behavior: 'smooth', block: 'center'});
  }
  function mountCard() {
    if (q('#soCard') || !q('#items')) return;
    const card = document.createElement('div');
    card.id = 'soCard'; card.className = 'card';
    card.innerHTML = '<h2>下請け・外注費</h2>' +
      '<p class="note">工事の一部または全部を下請け会社へ外注した日に記録します。外注金額は税別の合計金額を現場原価へ反映します。社員は金額が分からなくても外注内容を保存でき、管理者が後から入力できます。</p>' +
      '<label for="soCompany">外注先会社</label><input id="soCompany" type="text" placeholder="会社名を入力">' +
      '<label for="soWork">外注した作業内容</label><input id="soWork" type="text" placeholder="例：内装解体、斫り工事、足場組立">' +
      '<div class="grid2"><div><label for="soQty">数量</label><input id="soQty" type="number" inputmode="decimal" min="0.01" max="1000000" step="0.01" value="1"></div>' +
      '<div><label for="soUnit">単位</label><select id="soUnit"></select></div></div>' +
      '<div id="soAmountWrap"><label for="soAmount">外注金額（円・税別・合計）</label><input id="soAmount" type="number" inputmode="numeric" min="0" step="1" placeholder="例：300000"></div>' +
      '<p id="soPreview" class="note" role="status"></p><button id="soAdd" type="button" class="btn dark so-wide" disabled>＋ 下請け・外注費を日報へ追加</button>' +
      '<p id="soMessage" class="note" role="status"></p><p class="note">黒い追加ボタンを押さずに、画面下の「日報を保存」または「変更を保存」を押しても自動で追加されます。</p>';
    const anchor = q('#dcCard') || q('#etCard') || q('#items').closest('.card');
    anchor.before(card);
    unitOptions(q('#soUnit'), '式');
    if (!q('#soStyles')) {
      const style = document.createElement('style'); style.id = 'soStyles';
      style.textContent = '#soCard input,#soCard select,.so-item input,.so-item select{width:100%;box-sizing:border-box;min-height:44px;font-size:16px}.so-wide{width:100%}.so-item [hidden],#soCard [hidden]{display:none!important}.so-item input[readonly]{background:#f3f3f3}';
      document.head.appendChild(style);
    }
    ['soCompany', 'soWork', 'soQty', 'soUnit', 'soAmount'].forEach(id => {
      const element = q('#' + id);
      element.addEventListener('input', preview);
      element.addEventListener('change', preview);
    });
    q('#soAdd').addEventListener('click', manualAdd);
    preview();
  }
  let scanScheduled = false;
  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => {scanScheduled = false; scanRows();});
  }
  function installObserver() {
    const items = q('#items');
    if (!items || items.dataset.soObserved === '2') return;
    items.dataset.soObserved = '2';
    new MutationObserver(records => {
      if (records.some(record => record.addedNodes.length || record.removedNodes.length)) scheduleScan();
    }).observe(items, {childList: true});
    scanRows();
  }
  function installSaveCapture() {
    if (document.documentElement.dataset.soSaveCapture === '1') return;
    document.documentElement.dataset.soSaveCapture = '1';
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
  function installValidation() {
    if (typeof window.validate !== 'function' || window.validate.__toyaSubcontractOutsource) return;
    const original = window.validate;
    const wrapped = function(data) {
      for (const item of data?.items || []) {
        const result = normalizeItem(item);
        if (!result.ok) {showProblem(result.issue); return false;}
      }
      return original.apply(this, arguments);
    };
    Object.keys(original).forEach(key => {wrapped[key] = original[key];});
    wrapped.__toyaSubcontractOutsource = true;
    window.validate = wrapped;
  }
  function init() {
    mountCard();
    installObserver();
    installSaveCapture();
    installValidation();
    scanRows();
    preview();
  }
  function start() {
    init();
    document.addEventListener('click', event => {if (event.target.closest?.('nav [data-page="reportPage"]')) setTimeout(init, 0);});
    document.addEventListener('toya-role-changed', () => setTimeout(init, 0));
    window.addEventListener('pageshow', init);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true}); else start();
})();
