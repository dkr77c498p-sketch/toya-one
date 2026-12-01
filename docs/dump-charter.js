/* TOYA One 10t dump charter v1.
 * Adds an external 10t dump day-charter entry above the equipment transport card.
 * Saved daily-report item.price is the row total and is included in site cost once.
 */
(() => {
  'use strict';
  const PREFIX = '10tダンプチャーター：';
  const UNIT = '台日';
  const RATES = Object.freeze({通常: 45000, 遠方: 50000});
  const numeric = value => value == null || String(value).trim() === '' || typeof value === 'boolean' ? null : Number(value);
  const norm = value => String(value ?? '').normalize('NFKC').trim();

  function parse(item) {
    const name = String(item?.name || '');
    if (!name.startsWith(PREFIX)) return null;
    const type = norm(name.slice(PREFIX.length));
    return Object.prototype.hasOwnProperty.call(RATES, type) ? {type} : {invalid: true};
  }
  function encode(type) {
    if (!Object.prototype.hasOwnProperty.call(RATES, type)) throw new Error('10tダンプの区分を確認してください。');
    return PREFIX + type;
  }
  function calculate(item) {
    const parsed = parse(item);
    if (!parsed) return {tagged: false};
    const bad = issue => ({tagged: true, value: null, issue});
    if (parsed.invalid || item?.isWaste) return bad('10tダンプチャーターの区分を確認してください。');
    const company = norm(item?.company);
    if (!company) return bad('10tダンプのチャーター会社を入力してください。');
    const count = numeric(item?.qty);
    if (!Number.isInteger(count) || count < 1 || count > 100 || item?.unit !== UNIT) return bad('10tダンプは1台・1日単位で、台数を入力してください。');
    const unit = RATES[parsed.type];
    const expected = unit * count;
    const saved = numeric(item?.price);
    if (saved !== null && (!Number.isFinite(saved) || saved !== expected)) return bad('10tダンプチャーターの金額を確認してください。通常45,000円、遠方50,000円です。');
    return {tagged: true, value: expected, unit, count, type: parsed.type, company};
  }

  const engine = Object.freeze({PREFIX, UNIT, RATES, parse, encode, calculate});
  if (typeof module === 'object' && module.exports) {module.exports = engine; return;}
  if (window.__toyaDumpCharterV1) return;
  window.__toyaDumpCharterV1 = true;
  window.ToyaDumpCharterEngine = engine;

  const q = (selector, root = document) => root.querySelector(selector);
  const qa = (selector, root = document) => [...root.querySelectorAll(selector)];
  const yen = value => Number(value).toLocaleString('ja-JP') + '円';
  const isAdmin = () => typeof cloudProfile !== 'undefined' && cloudProfile?.active === true && cloudProfile.role === 'admin';
  const setText = (element, text) => {if (element && element.textContent !== text) element.textContent = text;};

  function rowItem(row) {
    return {
      name: q('.i-name', row)?.value || '',
      unit: q('.i-unit', row)?.value || '',
      qty: q('.i-qty', row)?.value || '',
      price: q('.i-price', row)?.value || '',
      company: q('.i-company', row)?.value || '',
      isWaste: row.dataset.isWaste === '1'
    };
  }
  function fieldWrap(input) {return input?.closest('.grid3 > div, .grid2 > div') || input?.parentElement || null;}
  function setPriceControls(row, hidden) {
    const price = q('.i-price', row);
    if (!price) return;
    const wrap = fieldWrap(price);
    if (wrap) wrap.hidden = hidden;
    const stepper = price.closest('.stepper');
    if (stepper) qa('button', stepper).forEach(button => {button.disabled = true; button.hidden = true;});
    const quick = stepper?.nextElementSibling;
    if (quick?.classList.contains('quick-add')) quick.hidden = true;
  }
  function decorateRow(row) {
    const item = rowItem(row), parsed = parse(item);
    if (!parsed || parsed.invalid) return;
    row.classList.add('dc-item');
    row.dataset.dumpCharter = '1';
    const name = q('.i-name', row), unit = q('.i-unit', row), qty = q('.i-qty', row), price = q('.i-price', row), company = q('.i-company', row);
    if (!name || !unit || !qty || !price || !company) return;
    const heading = q('.rowhead b', row); if (heading) heading.textContent = '他社10tダンプチャーター';

    let typeSelect = q('[data-dc-type]', row);
    if (!typeSelect) {
      const nameWrap = name.parentElement;
      name.type = 'hidden';
      const label = q('label', nameWrap); if (label) label.textContent = '区分';
      typeSelect = document.createElement('select');
      typeSelect.dataset.dcType = '1';
      typeSelect.innerHTML = '<option value="通常">通常</option><option value="遠方">遠方</option>';
      nameWrap.appendChild(typeSelect);
    }
    typeSelect.value = parsed.type;
    unit.value = UNIT; unit.readOnly = true;
    const unitLabel = q('label', unit.parentElement); if (unitLabel) unitLabel.textContent = '単位';
    const chips = q('.unit-chips', unit.parentElement); if (chips) chips.hidden = true;
    qty.min = '1'; qty.max = '100'; qty.step = '1';
    const qtyLabel = q('label', fieldWrap(qty)); if (qtyLabel) qtyLabel.textContent = '台数（1台・1日）';
    price.readOnly = true;
    const priceLabel = q('label', fieldWrap(price)); if (priceLabel) priceLabel.textContent = '金額（税別・自動）';
    const companyLabel = q('label', fieldWrap(company)); if (companyLabel) companyLabel.textContent = 'チャーター会社';
    company.placeholder = '会社名を入力';

    let note = q('[data-dc-note]', row);
    if (!note) {note = document.createElement('p'); note.className = 'note'; note.dataset.dcNote = '1'; row.appendChild(note);}
    const update = force => {
      const type = typeSelect.value;
      name.value = encode(type);
      unit.value = UNIT;
      const count = Number(qty.value || 0);
      const total = RATES[type] * count;
      if (force || String(price.value).trim() === '') price.value = Number.isFinite(total) && count >= 1 ? String(total) : '';
      setText(note, isAdmin()
        ? (count >= 1 ? `${type} ${yen(RATES[type])} × ${count}台 ＝ ${yen(total)}（税別）` : '台数を入力してください。')
        : (count >= 1 ? `${type}・${count}台を原価へ登録します。` : '台数を入力してください。'));
      setPriceControls(row, !isAdmin());
    };
    if (!row.dataset.dcBound) {
      row.dataset.dcBound = '1';
      typeSelect.addEventListener('change', () => update(true));
      qty.addEventListener('input', () => update(true));
    }
    update(false);
  }
  function scanRows() {qa('#items .item').forEach(decorateRow);}
  let scanScheduled = false;
  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => {scanScheduled = false; scanRows();});
  }
  function installObserver() {
    const items = q('#items');
    if (!items || items.dataset.dcObserved === '2') return;
    items.dataset.dcObserved = '2';
    new MutationObserver(records => {
      if (records.some(record => record.addedNodes.length || record.removedNodes.length)) scheduleScan();
    }).observe(items, {childList: true});
    scanRows();
  }
  function installValidation() {
    if (typeof window.validate !== 'function' || window.validate.__toyaDumpCharter) return;
    const original = window.validate;
    const wrapped = function(data) {
      if (!original.apply(this, arguments)) return false;
      for (const item of data?.items || []) {
        const result = calculate(item);
        if (!result.tagged) continue;
        if (result.value === null) {alert(result.issue); return false;}
      }
      return true;
    };
    Object.keys(original).forEach(key => {wrapped[key] = original[key];});
    wrapped.__toyaDumpCharter = true;
    window.validate = wrapped;
  }
  function preview() {
    const company = norm(q('#dcCompany')?.value), type = q('#dcType')?.value, count = Number(q('#dcCount')?.value || 0);
    const valid = !!company && Object.prototype.hasOwnProperty.call(RATES, type) && Number.isInteger(count) && count >= 1 && count <= 100;
    const button = q('#dcAdd'); if (button) button.disabled = !valid;
    const text = q('#dcPreview'); if (!text) return;
    if (!company) {setText(text, 'チャーター会社を入力してください。'); return;}
    if (!valid) {setText(text, '区分と台数を確認してください。'); return;}
    setText(text, isAdmin() ? `${company} ／ ${type} ${yen(RATES[type])} × ${count}台 ＝ ${yen(RATES[type] * count)}（税別）` : `${company} ／ ${type} ／ ${count}台を日報へ追加します。`);
  }
  function mountCard() {
    if (q('#dcCard') || !q('#items')) return;
    const card = document.createElement('div');
    card.id = 'dcCard'; card.className = 'card';
    card.innerHTML = '<h2>他社10tダンプチャーター</h2><p class="note">他社の10tダンプを1日チャーターしたときに入力します。通常45,000円、遠方50,000円（税別）を台数分だけ原価へ加算します。同じ車両を複数人の日報へ重ねて入力しないでください。</p>' +
      '<label for="dcCompany">チャーター会社</label><input id="dcCompany" type="text" placeholder="会社名を入力">' +
      '<label for="dcType">区分</label><select id="dcType"><option value="通常">通常</option><option value="遠方">遠方</option></select>' +
      '<label for="dcCount">台数（1台・1日）</label><input id="dcCount" type="number" inputmode="numeric" min="1" max="100" step="1" value="1">' +
      '<div class="dc-count"><button type="button" class="btn light" data-dc-count="1">1台</button><button type="button" class="btn light" data-dc-count="2">2台</button><button type="button" class="btn light" data-dc-count="3">3台</button></div>' +
      '<p id="dcPreview" class="note" role="status"></p><button id="dcAdd" type="button" class="btn dark dc-wide" disabled>＋ 10tダンプチャーターを日報へ追加</button><p id="dcMessage" class="note" role="status"></p>' +
      '<p class="note">追加後は最後に「日報を保存」を押してください。日をまたぐ場合は、その日ごとに入力します。</p>';
    const anchor = q('#etCard') || q('#items').closest('.card');
    anchor.before(card);
    if (!q('#dcStyles')) {
      const style = document.createElement('style'); style.id = 'dcStyles';
      style.textContent = '#dcCard input,#dcCard select,.dc-item input,.dc-item select{width:100%;box-sizing:border-box;min-height:44px;font-size:16px}.dc-wide{width:100%}.dc-count{display:flex;gap:8px;margin-top:8px}.dc-count button{flex:1;min-height:44px}.dc-item [hidden],#dcCard [hidden]{display:none!important}.dc-item input[readonly]{background:#f3f3f3}';
      document.head.appendChild(style);
    }
    ['dcCompany','dcType','dcCount'].forEach(id => {const element = q('#' + id); element.addEventListener('input', preview); element.addEventListener('change', preview);});
    card.addEventListener('click', event => {const quick = event.target.closest('[data-dc-count]'); if (quick) {q('#dcCount').value = quick.dataset.dcCount; preview();}});
    q('#dcAdd').addEventListener('click', () => {
      const company = norm(q('#dcCompany').value), type = q('#dcType').value, count = Number(q('#dcCount').value);
      const item = {name: encode(type), unit: UNIT, qty: count, price: RATES[type] * count, company, isWaste: false};
      const result = calculate(item); if (result.value === null) {alert(result.issue); return;}
      const duplicate = qa('#items .item').some(row => {const current = rowItem(row); return current.name === item.name && norm(current.company) === company;});
      if (duplicate && !confirm('同じ会社・区分の10tダンプチャーターが既にあります。別の車両分として追加しますか？')) return;
      if (typeof window.addItem !== 'function') {alert('日報の入力欄を読み込めませんでした。画面を再読み込みしてください。'); return;}
      window.addItem(item); scanRows();
      setText(q('#dcMessage'), '日報に追加しました。最後に「日報を保存」を押してください。');
      q('#dcCount').value = '1'; preview();
      const rows = qa('#items .dc-item'); rows.at(-1)?.scrollIntoView({behavior: 'smooth', block: 'center'});
    });
    preview();
  }
  function init() {mountCard(); installObserver(); installValidation(); scanRows(); preview();}
  function start() {
    init();
    document.addEventListener('click', event => {if (event.target.closest?.('nav [data-page="reportPage"]')) setTimeout(init, 0);});
    document.addEventListener('toya-role-changed', init);
    window.addEventListener('pageshow', init);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true}); else start();
})();
