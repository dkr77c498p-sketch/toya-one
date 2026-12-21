/* TOYA One: cost other-company vehicles/machines at TOYA rates and add a route expense. */
(() => {
  'use strict';

  const GENERATED_PREFIXES = Object.freeze([
    '他社車両使用料：',
    '他社重機使用料：',
    '下請け移動・燃料経費：'
  ]);
  const DEFAULT_TRAVEL = Object.freeze({
    route: '鹿児島市内↔今和泉（往復）',
    company: '',
    enabled: false,
    count: 1,
    unitPrice: 5000,
    estimated: true
  });

  const norm = value => String(value ?? '').normalize('NFKC').trim();
  const compact = value => norm(value).toLowerCase().replace(/[\s　・･_\-()（）]/g, '');
  const num = value => {
    if (value == null || String(value).trim() === '' || typeof value === 'boolean') return null;
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
  };
  const round = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  const list = value => Array.isArray(value) ? value : [];

  function assetKey(value, kind) {
    const key = compact(typeof value === 'string' ? value : value?.name);
    if (!key) return '';
    if (kind === 'vehicle') {
      if (/4(t|トン)ダンプ/.test(key) || key === '4t') return '4tダンプ';
      if (/3(t|トン)ダンプ/.test(key) || key === '3t') return '3tダンプ';
      if (/10(t|トン)ダンプ/.test(key) || key === '10t') return '10tダンプ';
      if (/4(t|トン)アームロール/.test(key) || key === 'アームロール') return '4tアームロール';
      return key;
    }
    if (/sk55/.test(key) || /0\.2bh/.test(key) || key === '02bh') return 'sk55';
    if (/sk135/.test(key) || /0\.45bh/.test(key) || key === '045bh') return 'sk135';
    return key;
  }

  const fallbackRates = Object.freeze({
    vehicle: Object.freeze({'4tダンプ': 21000}),
    machine: Object.freeze({sk55: 15000, sk135: 30000})
  });

  function normalizeAsset(value, kind) {
    const company = norm(value?.company);
    const name = norm(value?.name);
    const countValue = num(value?.count);
    const hoursValue = num(value?.hours);
    if (!company || !name) return null;
    const count = Number.isInteger(countValue) && countValue > 0 ? countValue : 1;
    const hours = hoursValue == null ? null : Math.max(0, Math.min(24, hoursValue));
    return {company, name, count, hours, memo: norm(value?.memo), kind};
  }
  function normalizeTravel(value, fallback = {}) {
    const enabled = value?.enabled === true || value?.enabled === 'true';
    const countValue = num(value?.count);
    const priceValue = num(value?.unitPrice ?? value?.amount);
    return {
      enabled,
      company: norm(value?.company || fallback.company || ''),
      route: norm(value?.route || fallback.route || DEFAULT_TRAVEL.route),
      count: Number.isInteger(countValue) && countValue > 0 ? countValue : 1,
      unitPrice: priceValue == null || priceValue < 0 ? DEFAULT_TRAVEL.unitPrice : Math.round(priceValue),
      estimated: value?.estimated !== false
    };
  }
  function isGeneratedItem(item) {
    const name = String(item?.name || '');
    return GENERATED_PREFIXES.some(prefix => name.startsWith(prefix));
  }
  function itemTemplate(name, price, company) {
    return {
      qty: '1', name, unit: '式', price: String(Math.round(price)), company: norm(company),
      isWaste: false, disposalSite: '', disposerName: '', manifestType: 'none',
      manifestNumber: '', transporterName: '', disposerLicenseNo: '', transporterLicenseNo: ''
    };
  }
  function rateFor(asset, kind, rates) {
    const key = assetKey(asset, kind);
    const value = rates?.[kind]?.[key] ?? fallbackRates[kind]?.[key];
    return Number.isFinite(Number(value)) ? Number(value) : null;
  }
  function removeSelfUse(data, vehicles, machines) {
    const vehicleKeys = new Set(vehicles.map(row => assetKey(row, 'vehicle')).filter(Boolean));
    const machineKeys = new Set(machines.map(row => assetKey(row, 'machine')).filter(Boolean));
    data.vehicles = list(data.vehicles).filter(value => !vehicleKeys.has(assetKey(value, 'vehicle')));
    data.machines = list(data.machines).filter(value => !machineKeys.has(assetKey(value, 'machine')));
    if (data.usageHours && Array.isArray(data.usageHours.entries)) {
      data.usageHours.entries = data.usageHours.entries.filter(entry => {
        if (entry?.kind === 'vehicle') return !vehicleKeys.has(assetKey(entry.label, 'vehicle'));
        if (entry?.kind === 'equipment' || entry?.kind === 'machine') return !machineKeys.has(assetKey(entry.label, 'machine'));
        return true;
      });
    }
  }
  function applyCosts(data, rates = fallbackRates) {
    const vehicles = list(data?.otherCompanyVehicles).map(value => normalizeAsset(value, 'vehicle')).filter(Boolean);
    const machines = list(data?.otherCompanyMachines).map(value => normalizeAsset(value, 'machine')).filter(Boolean);
    const company = vehicles[0]?.company || machines[0]?.company || list(data?.subcontractWorkers)[0]?.company || '';
    const travel = normalizeTravel(data?.otherCompanyTravelExpense, {company});
    const generated = [], warnings = [];

    for (const asset of vehicles) {
      const rate = rateFor(asset, 'vehicle', rates);
      if (rate == null) {warnings.push(`${asset.name}の自社車両単価が未登録です。`); continue;}
      generated.push(itemTemplate(`他社車両使用料：${asset.name}`, round(rate * asset.count), asset.company));
    }
    for (const asset of machines) {
      const rate = rateFor(asset, 'machine', rates);
      if (rate == null) {warnings.push(`${asset.name}の自社重機単価が未登録です。`); continue;}
      generated.push(itemTemplate(`他社重機使用料：${asset.name}`, round(rate * asset.count), asset.company));
    }
    if (travel.enabled) {
      if (!travel.company) warnings.push('移動・燃料経費の会社名が未入力です。');
      else if (!travel.route) warnings.push('移動・燃料経費の経路が未入力です。');
      else generated.push(itemTemplate(`下請け移動・燃料経費：${travel.route}`, travel.unitPrice * travel.count, travel.company));
    }

    data.otherCompanyTravelExpense = travel;
    data.otherCompanyCostWarnings = warnings;
    data.items = list(data.items).filter(item => !isGeneratedItem(item)).concat(generated);
    removeSelfUse(data, vehicles, machines);
    return {data, generated, warnings, total: generated.reduce((sum, item) => sum + Number(item.price || 0), 0)};
  }

  const engine = Object.freeze({assetKey, normalizeTravel, isGeneratedItem, applyCosts, DEFAULT_TRAVEL, fallbackRates});
  if (typeof module === 'object' && module.exports) {module.exports = engine; return;}
  if (window.__toyaOtherCompanyCostsV1) return;
  window.__toyaOtherCompanyCostsV1 = true;
  window.ToyaOtherCompanyCosts = engine;

  const q = (selector, root = document) => root.querySelector(selector);
  const qa = (selector, root = document) => [...root.querySelectorAll(selector)];
  const setText = (element, text) => {if (element && element.textContent !== text) element.textContent = text;};
  const yen = value => Math.round(value).toLocaleString('ja-JP') + '円';
  const isAdmin = () => typeof cloudProfile !== 'undefined' && cloudProfile?.active === true && cloudProfile.role === 'admin';
  let rates = {vehicle: {...fallbackRates.vehicle}, machine: {...fallbackRates.machine}};
  let ratesLoaded = false;

  function currentSite() {return norm(q('#site')?.value);}
  function currentCompany() {
    const values = qa('.oca-company,.sca-company').map(input => norm(input.value)).filter(Boolean);
    return [...new Set(values)].length === 1 ? values[0] : (values[0] || '');
  }
  function rawRows(kind) {
    return qa(`.oca-row[data-kind="${kind}"]`).map(row => ({
      company: q('.oca-company', row)?.value || '', name: q('.oca-name', row)?.value || '',
      count: q('.oca-count', row)?.value || '', hours: q('.oca-hours', row)?.value || '', memo: q('.oca-memo', row)?.value || ''
    }));
  }
  function hasOtherCompanyWork() {
    return rawRows('vehicle').some(row => norm(row.name)) || rawRows('machine').some(row => norm(row.name)) || qa('.sca-company').some(input => norm(input.value));
  }
  function readTravel() {
    return normalizeTravel({
      enabled: q('#ocaTravelEnabled')?.checked,
      company: q('#ocaTravelCompany')?.value,
      route: q('#ocaTravelRoute')?.value,
      count: q('#ocaTravelCount')?.value,
      unitPrice: q('#ocaTravelUnitPrice')?.value,
      estimated: true
    }, {company: currentCompany()});
  }
  function fillTravel(value, data = {}) {
    const hasSaved = value && typeof value === 'object' && ('enabled' in value || 'route' in value || 'unitPrice' in value || 'amount' in value);
    const initial = hasSaved ? normalizeTravel(value, {company: currentCompany()}) : normalizeTravel({
      enabled: /今和泉/.test(norm(data.site)) && (list(data.otherCompanyVehicles).length || list(data.otherCompanyMachines).length || list(data.subcontractWorkers).length),
      company: list(data.otherCompanyVehicles)[0]?.company || list(data.otherCompanyMachines)[0]?.company || list(data.subcontractWorkers)[0]?.company || currentCompany(),
      route: DEFAULT_TRAVEL.route, count: 1, unitPrice: DEFAULT_TRAVEL.unitPrice, estimated: true
    });
    if (q('#ocaTravelEnabled')) q('#ocaTravelEnabled').checked = initial.enabled;
    if (q('#ocaTravelCompany')) q('#ocaTravelCompany').value = initial.company;
    if (q('#ocaTravelRoute')) q('#ocaTravelRoute').value = initial.route;
    if (q('#ocaTravelCount')) q('#ocaTravelCount').value = String(initial.count);
    if (q('#ocaTravelUnitPrice')) q('#ocaTravelUnitPrice').value = String(initial.unitPrice);
    if (q('#ocaTravelBox')) q('#ocaTravelBox').dataset.manual = hasSaved ? '1' : '';
    updatePreview();
  }
  function clearTravel() {
    if (q('#ocaTravelEnabled')) q('#ocaTravelEnabled').checked = false;
    if (q('#ocaTravelCompany')) q('#ocaTravelCompany').value = '';
    if (q('#ocaTravelRoute')) q('#ocaTravelRoute').value = DEFAULT_TRAVEL.route;
    if (q('#ocaTravelCount')) q('#ocaTravelCount').value = '1';
    if (q('#ocaTravelUnitPrice')) q('#ocaTravelUnitPrice').value = String(DEFAULT_TRAVEL.unitPrice);
    if (q('#ocaTravelBox')) q('#ocaTravelBox').dataset.manual = '';
    updatePreview();
  }
  function previewData() {
    return {
      otherCompanyVehicles: rawRows('vehicle'), otherCompanyMachines: rawRows('machine'),
      subcontractWorkers: qa('.sca-row').map(row => ({company: q('.sca-company', row)?.value || ''})),
      otherCompanyTravelExpense: readTravel(), items: [], vehicles: [], machines: [], usageHours: {entries: []}
    };
  }
  function autoEnableForImazumi() {
    const box = q('#ocaTravelBox'), checkbox = q('#ocaTravelEnabled');
    if (!box || !checkbox || box.dataset.manual === '1') return;
    if (/今和泉/.test(currentSite()) && hasOtherCompanyWork()) checkbox.checked = true;
  }
  function updatePreview() {
    autoEnableForImazumi();
    const company = q('#ocaTravelCompany');
    if (company && !norm(company.value)) company.value = currentCompany();
    const enabled = q('#ocaTravelEnabled')?.checked;
    for (const id of ['ocaTravelCompany','ocaTravelRoute','ocaTravelCount','ocaTravelUnitPrice']) {
      const input = q('#' + id); if (input) input.disabled = !enabled;
    }
    const priceWrap = q('#ocaTravelPriceWrap'); if (priceWrap) priceWrap.hidden = !isAdmin();
    const summary = q('#ocaTravelSummary'); if (!summary) return;
    const result = applyCosts(previewData(), rates);
    const assetTotal = result.generated.filter(item => !String(item.name).startsWith('下請け移動・燃料経費：')).reduce((sum, item) => sum + Number(item.price || 0), 0);
    const travel = readTravel();
    const lines = [];
    if (isAdmin()) {
      if (assetTotal) lines.push(`他社車両・重機は自社使用単価で ${yen(assetTotal)} を原価へ計上します。`);
      if (travel.enabled) lines.push(`${travel.route}：${yen(travel.unitPrice)} × ${travel.count}回 ＝ ${yen(travel.unitPrice * travel.count)}（概算・変更可）`);
      if (result.warnings.length) lines.push(result.warnings.join(' '));
    } else {
      if (assetTotal || travel.enabled) lines.push('他社車両・重機と移動経費は会社設定の単価で原価へ反映します。金額は管理者画面だけに表示します。');
    }
    setText(summary, lines.join(' ') || '今和泉で下請けが移動・燃料を負担した日は、この経費を有効にしてください。');
  }
  function mount() {
    if (q('#ocaTravelBox')) return true;
    const anchor = q('#ocaMachineBox') || q('#ocaVehicleBox');
    if (!anchor) return false;
    const box = document.createElement('div');
    box.id = 'ocaTravelBox'; box.className = 'row';
    box.innerHTML = `
      <div class="rowhead"><b>下請け移動・燃料経費</b></div>
      <p class="note">下請け・応援会社が鹿児島市内から今和泉へ移動し、燃料などを負担した日の概算経費です。実額が分かれば管理者が変更できます。</p>
      <label class="choice" style="margin-top:8px"><input id="ocaTravelEnabled" type="checkbox"> 鹿児島市内↔今和泉の移動・燃料経費を計上</label>
      <div class="grid2">
        <div><label>会社名</label><input id="ocaTravelCompany" type="text" placeholder="例：河野工業"></div>
        <div><label>経路</label><input id="ocaTravelRoute" type="text" value="鹿児島市内↔今和泉（往復）"></div>
      </div>
      <div class="grid2">
        <div><label>回数</label><input id="ocaTravelCount" type="number" inputmode="numeric" min="1" max="20" step="1" value="1"></div>
        <div id="ocaTravelPriceWrap"><label>1回の概算経費（税別）</label><input id="ocaTravelUnitPrice" type="number" inputmode="numeric" min="0" step="1000" value="5000"></div>
      </div>
      <p id="ocaTravelSummary" class="note" role="status"></p>`;
    anchor.insertAdjacentElement('afterend', box);
    box.addEventListener('input', event => {if (event.target.id === 'ocaTravelEnabled') box.dataset.manual = '1'; updatePreview();});
    box.addEventListener('change', event => {if (event.target.id === 'ocaTravelEnabled') box.dataset.manual = '1'; updatePreview();});
    document.addEventListener('input', event => {if (event.target.closest?.('.oca-row,.sca-row')) updatePreview();});
    document.addEventListener('change', event => {if (event.target.closest?.('.oca-row,.sca-row') || event.target?.id === 'site') updatePreview();});
    fillTravel(null, {site: currentSite()});
    return true;
  }
  function hideGeneratedRows() {
    for (const row of qa('#items .item')) {
      const name = q('.i-name', row)?.value || '';
      if (isGeneratedItem({name})) {
        row.dataset.otherCompanyGeneratedCost = '1';
        row.hidden = !isAdmin();
      }
    }
  }
  async function loadRates() {
    if (ratesLoaded || typeof cloudClient === 'undefined' || !cloudClient || typeof cloudProfile === 'undefined' || !cloudProfile?.company_id) return;
    ratesLoaded = true;
    try {
      const [vehicles, machines] = await Promise.all([
        cloudClient.from('vehicle_rate_master').select('label,daily_rate,active').eq('company_id', cloudProfile.company_id),
        cloudClient.from('equipment_rate_master').select('label,daily_rate,active').eq('company_id', cloudProfile.company_id)
      ]);
      if (vehicles.error) throw vehicles.error; if (machines.error) throw machines.error;
      const next = {vehicle: {...fallbackRates.vehicle}, machine: {...fallbackRates.machine}};
      for (const row of vehicles.data || []) if (row.active !== false && num(row.daily_rate) != null) next.vehicle[assetKey(row.label, 'vehicle')] = Number(row.daily_rate);
      for (const row of machines.data || []) if (row.active !== false && num(row.daily_rate) != null) next.machine[assetKey(row.label, 'machine')] = Number(row.daily_rate);
      rates = next; updatePreview();
    } catch (error) {ratesLoaded = false; console.warn('他社車両・重機の自社単価を取得できませんでした。既定単価を使用します。', error);}
  }
  function showProblem(message) {
    q('#ocaTravelBox')?.scrollIntoView({behavior: 'smooth', block: 'center'});
    if (typeof window.showStatus === 'function') window.showStatus(message);
    alert(message);
  }
  function installWrappers() {
    if (typeof window.collect === 'function' && !window.collect.__toyaOtherCompanyCosts) {
      const original = window.collect;
      const wrapped = function() {
        const data = original.apply(this, arguments);
        data.otherCompanyTravelExpense = readTravel();
        applyCosts(data, rates);
        return data;
      };
      wrapped.__toyaOtherCompanyCosts = true; window.collect = wrapped;
    }
    if (typeof window.validate === 'function' && !window.validate.__toyaOtherCompanyCosts) {
      const original = window.validate;
      const wrapped = function(data) {
        data.otherCompanyTravelExpense = readTravel();
        const result = applyCosts(data, rates);
        if (result.warnings.some(text => /会社名|経路/.test(text))) {showProblem(result.warnings.join(' ')); return false;}
        return original.apply(this, arguments);
      };
      wrapped.__toyaOtherCompanyCosts = true; window.validate = wrapped;
    }
    if (typeof window.clearReportFormDynamic === 'function' && !window.clearReportFormDynamic.__toyaOtherCompanyCosts) {
      const original = window.clearReportFormDynamic;
      const wrapped = function() {const result = original.apply(this, arguments); clearTravel(); return result;};
      wrapped.__toyaOtherCompanyCosts = true; window.clearReportFormDynamic = wrapped;
    }
    if (typeof window.fillReportForm === 'function' && !window.fillReportForm.__toyaOtherCompanyCosts) {
      const original = window.fillReportForm;
      const wrapped = function(data) {
        const result = original.apply(this, arguments);
        mount(); fillTravel(data?.otherCompanyTravelExpense, data || {}); hideGeneratedRows(); updatePreview();
        return result;
      };
      wrapped.__toyaOtherCompanyCosts = true; window.fillReportForm = wrapped;
    }
    if (typeof window.cloudNormalizeReport === 'function' && !window.cloudNormalizeReport.__toyaOtherCompanyCosts) {
      const original = window.cloudNormalizeReport;
      const wrapped = function(row) {
        const data = original.apply(this, arguments);
        data.otherCompanyTravelExpense = normalizeTravel(data.otherCompanyTravelExpense, {company: list(data.otherCompanyVehicles)[0]?.company || list(data.otherCompanyMachines)[0]?.company || ''});
        return data;
      };
      wrapped.__toyaOtherCompanyCosts = true; window.cloudNormalizeReport = wrapped;
    }
  }
  function init() {if (!mount()) return; installWrappers(); hideGeneratedRows(); updatePreview(); void loadRates();}
  function start() {
    init();
    document.addEventListener('click', event => {if (event.target.closest?.('nav [data-page="reportPage"]')) setTimeout(init, 0);});
    window.addEventListener('pageshow', init);
    setTimeout(init, 600);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
