/* TOYA One other-company vehicles and machines v1.
 * Records equipment owned by a subcontractor/support company separately from
 * TOYA-owned and leased assets. These rows are operational records only and
 * are never added to TOYA vehicle/equipment cost automatically.
 */
(() => {
  'use strict';

  const norm = value => String(value ?? '').normalize('NFKC').trim();
  const numberOrNull = value => {
    if (value == null || String(value).trim() === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  };
  function normalizeEntry(value, kind = 'vehicle') {
    const company = norm(value?.company);
    const name = norm(value?.name);
    const countRaw = numberOrNull(value?.count);
    const hoursRaw = numberOrNull(value?.hours);
    const memo = norm(value?.memo);
    if (!company && !name && countRaw == null && hoursRaw == null && !memo) return null;
    if (!company) return {ok: false, issue: '他社の会社名を入力してください。'};
    if (!name) return {ok: false, issue: kind === 'machine' ? '他社重機の名称を入力してください。' : '他社車両の名称を入力してください。'};
    const count = countRaw == null ? 1 : countRaw;
    if (!Number.isInteger(count) || count < 1 || count > 100) return {ok: false, issue: '台数を1〜100台で入力してください。'};
    if (hoursRaw != null && (hoursRaw < 0 || hoursRaw > 24)) return {ok: false, issue: '使用時間を0〜24時間で入力してください。'};
    return {ok: true, company, name, count, hours: hoursRaw, memo};
  }
  function normalizeList(values, kind = 'vehicle') {
    const rows = [];
    for (const value of Array.isArray(values) ? values : []) {
      const result = normalizeEntry(value, kind);
      if (result?.ok) rows.push({company: result.company, name: result.name, count: result.count, hours: result.hours, memo: result.memo});
    }
    return rows;
  }
  function total(values, kind = 'machine') {
    return normalizeList(values, kind).reduce((sum, row) => sum + row.count, 0);
  }

  const engine = Object.freeze({normalizeEntry, normalizeList, total});
  if (typeof module === 'object' && module.exports) {module.exports = engine; return;}
  if (window.__toyaOtherCompanyAssetsV1) return;
  window.__toyaOtherCompanyAssetsV1 = true;
  window.ToyaOtherCompanyAssets = engine;

  const q = (selector, root = document) => root.querySelector(selector);
  const qa = (selector, root = document) => [...root.querySelectorAll(selector)];
  const setText = (element, text) => {if (element && element.textContent !== text) element.textContent = text;};

  const config = {
    vehicle: {field: 'otherCompanyVehicles', title: '他社車両', button: '＋ 他社車両を追加', nameLabel: '車両名', placeholder: '例：4tダンプ'},
    machine: {field: 'otherCompanyMachines', title: '他社重機', button: '＋ 他社重機を追加', nameLabel: '重機名', placeholder: '例：0.2BH、SK55SR'}
  };

  function rowsHost(kind) {return q(`#oca${kind === 'machine' ? 'Machine' : 'Vehicle'}Rows`);}
  function currentSubcontractCompany() {
    const names = qa('.sca-company').map(input => norm(input.value)).filter(Boolean);
    return [...new Set(names)].length === 1 ? names[0] : '';
  }
  function rowValues(row) {
    return {
      company: q('.oca-company', row)?.value || '',
      name: q('.oca-name', row)?.value || '',
      count: q('.oca-count', row)?.value || '',
      hours: q('.oca-hours', row)?.value || '',
      memo: q('.oca-memo', row)?.value || ''
    };
  }
  function readRows(kind) {
    const entries = [];
    for (const row of qa(`.oca-row[data-kind="${kind}"]`)) {
      const result = normalizeEntry(rowValues(row), kind);
      if (result == null) continue;
      if (!result.ok) return {...result, row};
      entries.push({company: result.company, name: result.name, count: result.count, hours: result.hours, memo: result.memo});
    }
    return {ok: true, entries};
  }
  function updateSummary(kind) {
    const result = readRows(kind);
    const status = q(`#oca${kind === 'machine' ? 'Machine' : 'Vehicle'}Status`);
    if (!status) return;
    if (!result.ok) {setText(status, result.issue); return;}
    const count = result.entries.reduce((sum, row) => sum + row.count, 0);
    setText(status, count ? `${result.entries.length}件・合計${count}台を他社所有として日報へ記録します。` : '他社所有の車両・重機を使っていない日は入力不要です。');
  }
  function addRow(kind, value = {}) {
    if (!rowsHost(kind)) mount();
    const cfg = config[kind];
    const row = document.createElement('div');
    row.className = 'row oca-row';
    row.dataset.kind = kind;
    row.innerHTML = `
      <div class="rowhead"><b>${cfg.title}</b><button type="button" class="btn danger oca-remove">削除</button></div>
      <div class="grid2">
        <div><label>所有会社</label><input class="oca-company" type="text" autocomplete="organization" placeholder="例：河野工業"></div>
        <div><label>${cfg.nameLabel}</label><input class="oca-name" type="text" placeholder="${cfg.placeholder}"></div>
      </div>
      <div class="grid2">
        <div><label>台数</label><input class="oca-count" type="number" inputmode="numeric" min="1" max="100" step="1" value="1"></div>
        <div><label>使用時間（任意）</label><input class="oca-hours" type="number" inputmode="decimal" min="0" max="24" step="0.5" placeholder="例：8"></div>
      </div>
      <label>備考（任意）</label><input class="oca-memo" type="text" placeholder="運転者・用途など">
      <div class="quick-row"><button type="button" class="quick-btn" data-count="1">1台</button><button type="button" class="quick-btn" data-count="2">2台</button><button type="button" class="quick-btn" data-count="3">3台</button></div>`;
    q('.oca-company', row).value = norm(value.company) || currentSubcontractCompany();
    q('.oca-name', row).value = norm(value.name);
    q('.oca-count', row).value = Number.isInteger(Number(value.count)) && Number(value.count) > 0 ? String(Number(value.count)) : '1';
    q('.oca-hours', row).value = numberOrNull(value.hours) == null ? '' : String(numberOrNull(value.hours));
    q('.oca-memo', row).value = norm(value.memo);
    q('.oca-remove', row).addEventListener('click', () => {row.remove(); updateSummary(kind);});
    row.addEventListener('input', () => updateSummary(kind));
    row.addEventListener('change', () => updateSummary(kind));
    row.addEventListener('click', event => {
      const button = event.target.closest('[data-count]');
      if (!button) return;
      q('.oca-count', row).value = button.dataset.count;
      updateSummary(kind);
    });
    rowsHost(kind).appendChild(row);
    q('.oca-company', row).focus({preventScroll: true});
    updateSummary(kind);
    return row;
  }
  function clearRows(kind) {rowsHost(kind)?.replaceChildren(); updateSummary(kind);}
  function fillRows(kind, values) {
    clearRows(kind);
    for (const value of normalizeList(values, kind)) addRow(kind, value);
    updateSummary(kind);
  }
  function createBox(kind) {
    const cfg = config[kind];
    const box = document.createElement('div');
    const cap = kind === 'machine' ? 'Machine' : 'Vehicle';
    box.id = `oca${cap}Box`;
    box.className = 'row';
    box.innerHTML = `
      <div class="rowhead"><b>${cfg.title}（下請け・応援会社所有）</b></div>
      <p class="note">自社またはリースではない、現場へ来た会社所有の${kind === 'machine' ? '重機' : '車両'}を記録します。</p>
      <div id="oca${cap}Rows"></div>
      <button id="oca${cap}Add" type="button" class="btn light" style="width:100%;margin-top:9px">${cfg.button}</button>
      <p id="oca${cap}Status" class="note" role="status">他社所有の車両・重機を使っていない日は入力不要です。</p>
      <p class="note">この欄は使用記録です。TOYAの自社車両・重機使用料には加算しません。支払う費用は「下請け・外注費」へ入力してください。</p>`;
    q(`#oca${cap}Add`, box).addEventListener('click', () => addRow(kind));
    return box;
  }
  function mount() {
    if (!q('#ocaVehicleBox')) {
      const host = q('#leaseVehicles')?.closest('.row');
      if (host) host.insertAdjacentElement('afterend', createBox('vehicle'));
    }
    if (!q('#ocaMachineBox')) {
      const host = q('#leaseMachines')?.closest('.row');
      if (host) host.insertAdjacentElement('afterend', createBox('machine'));
    }
    return Boolean(q('#ocaVehicleBox') && q('#ocaMachineBox'));
  }

  function showProblem(result) {
    const message = result?.issue || '他社車両・重機の入力を確認してください。';
    result?.row?.scrollIntoView({behavior: 'smooth', block: 'center'});
    q('input', result?.row || document)?.focus?.({preventScroll: true});
    if (typeof window.showStatus === 'function') window.showStatus(message);
    alert(message);
  }
  function formatRows(values, kind) {
    return normalizeList(values, kind).map(row => `・${row.company}／${row.name} ${row.count}台${row.hours == null ? '' : ` ${row.hours}時間`}${row.memo ? `（${row.memo}）` : ''}`).join('\n');
  }

  function installWrappers() {
    if (typeof window.collect === 'function' && !window.collect.__toyaOtherCompanyAssets) {
      const original = window.collect;
      const wrapped = function() {
        const data = original.apply(this, arguments);
        for (const kind of ['vehicle', 'machine']) {
          const result = readRows(kind);
          data[config[kind].field] = result.ok ? result.entries : [];
        }
        return data;
      };
      wrapped.__toyaOtherCompanyAssets = true;
      window.collect = wrapped;
    }
    if (typeof window.validate === 'function' && !window.validate.__toyaOtherCompanyAssets) {
      const original = window.validate;
      const wrapped = function(data) {
        for (const kind of ['vehicle', 'machine']) {
          const result = readRows(kind);
          if (!result.ok) {showProblem(result); return false;}
          data[config[kind].field] = result.entries;
        }
        return original.apply(this, arguments);
      };
      wrapped.__toyaOtherCompanyAssets = true;
      window.validate = wrapped;
    }
    if (typeof window.clearReportFormDynamic === 'function' && !window.clearReportFormDynamic.__toyaOtherCompanyAssets) {
      const original = window.clearReportFormDynamic;
      const wrapped = function() {
        const result = original.apply(this, arguments);
        clearRows('vehicle'); clearRows('machine');
        return result;
      };
      wrapped.__toyaOtherCompanyAssets = true;
      window.clearReportFormDynamic = wrapped;
    }
    if (typeof window.fillReportForm === 'function' && !window.fillReportForm.__toyaOtherCompanyAssets) {
      const original = window.fillReportForm;
      const wrapped = function(data) {
        const result = original.apply(this, arguments);
        mount();
        fillRows('vehicle', data?.otherCompanyVehicles || []);
        fillRows('machine', data?.otherCompanyMachines || []);
        return result;
      };
      wrapped.__toyaOtherCompanyAssets = true;
      window.fillReportForm = wrapped;
    }
    if (typeof window.lineText === 'function' && !window.lineText.__toyaOtherCompanyAssets) {
      const original = window.lineText;
      const wrapped = function(data) {
        let text = original.apply(this, arguments);
        const vehicles = formatRows(data?.otherCompanyVehicles, 'vehicle');
        const machines = formatRows(data?.otherCompanyMachines, 'machine');
        if (vehicles) {
          const section = `■他社車両\n${vehicles}`;
          text = text.includes('\n\n■使用重機') ? text.replace('\n\n■使用重機', `\n\n${section}\n\n■使用重機`) : `${text}\n\n${section}`;
        }
        if (machines) {
          const section = `■他社重機\n${machines}`;
          text = text.includes('\n\n■使用アタッチメント') ? text.replace('\n\n■使用アタッチメント', `\n\n${section}\n\n■使用アタッチメント`) : `${text}\n\n${section}`;
        }
        return text;
      };
      wrapped.__toyaOtherCompanyAssets = true;
      window.lineText = wrapped;
    }
    if (typeof window.cloudNormalizeReport === 'function' && !window.cloudNormalizeReport.__toyaOtherCompanyAssets) {
      const original = window.cloudNormalizeReport;
      const wrapped = function(row) {
        const data = original.apply(this, arguments);
        data.otherCompanyVehicles = normalizeList(data.otherCompanyVehicles, 'vehicle');
        data.otherCompanyMachines = normalizeList(data.otherCompanyMachines, 'machine');
        return data;
      };
      wrapped.__toyaOtherCompanyAssets = true;
      window.cloudNormalizeReport = wrapped;
    }
    if (typeof window.renderHome === 'function' && !window.renderHome.__toyaOtherCompanyAssets) {
      const original = window.renderHome;
      const wrapped = async function() {
        const result = await original.apply(this, arguments);
        try {
          const reports = (typeof cloudProfile !== 'undefined' && cloudProfile)
            ? (typeof cloudReportsCache !== 'undefined' ? cloudReportsCache : [])
            : (typeof get === 'function' && typeof LS !== 'undefined' ? get(LS.reports, []) : []);
          const date = typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10);
          const count = reports.filter(report => report?.date === date).reduce((sum, report) => {
            const own = Array.isArray(report.machines) ? report.machines.length : 0;
            const leased = (Array.isArray(report.leaseMachines) ? report.leaseMachines : []).reduce((n, row) => n + (Number(row.count) || 1), 0);
            return sum + own + leased + total(report.otherCompanyMachines, 'machine');
          }, 0);
          setText(q('#todayMachines'), String(count));
        } catch (error) {console.warn('他社重機の台数集計', error);}
        return result;
      };
      wrapped.__toyaOtherCompanyAssets = true;
      window.renderHome = wrapped;
    }
  }

  function init() {mount(); installWrappers(); updateSummary('vehicle'); updateSummary('machine');}
  function start() {
    init();
    document.addEventListener('click', event => {
      if (event.target.closest?.('nav [data-page="reportPage"]')) window.setTimeout(init, 0);
    });
    window.addEventListener('pageshow', init);
    window.setTimeout(init, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
