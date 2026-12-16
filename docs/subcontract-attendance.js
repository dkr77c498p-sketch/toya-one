/* TOYA One subcontractor attendance v1.
 * Records subcontractor companies/people on a daily report without adding cost.
 * Outsourcing cost remains in the separate subcontract-outsource expense section.
 */
(() => {
  'use strict';

  const norm = value => String(value ?? '').normalize('NFKC').trim();
  const integer = value => {
    if (value == null || String(value).trim() === '') return null;
    const number = Number(value);
    return Number.isInteger(number) ? number : null;
  };
  function normalizeEntry(value) {
    const company = norm(value?.company);
    const count = integer(value?.count);
    const work = norm(value?.work);
    const names = norm(value?.names);
    if (!company && !work && !names && (count == null || count === 0)) return null;
    if (!company) return {ok: false, issue: '下請け会社名を入力してください。'};
    if (count == null || count < 1 || count > 100) return {ok: false, issue: '下請けの人数を1〜100名で入力してください。'};
    return {ok: true, company, count, work, names};
  }
  function normalizeList(values) {
    const rows = [];
    for (const value of Array.isArray(values) ? values : []) {
      const result = normalizeEntry(value);
      if (result?.ok) rows.push({company: result.company, count: result.count, work: result.work, names: result.names});
    }
    return rows;
  }
  function total(value) {
    const rows = Array.isArray(value) ? value : value?.subcontractWorkers;
    return normalizeList(rows).reduce((sum, row) => sum + row.count, 0);
  }

  const engine = Object.freeze({normalizeEntry, normalizeList, total});
  if (typeof module === 'object' && module.exports) {module.exports = engine; return;}
  if (window.__toyaSubcontractAttendanceV1) return;
  window.__toyaSubcontractAttendanceV1 = true;
  window.ToyaSubcontractAttendance = engine;

  const q = (selector, root = document) => root.querySelector(selector);
  const qa = (selector, root = document) => [...root.querySelectorAll(selector)];
  const setText = (element, text) => {if (element && element.textContent !== text) element.textContent = text;};

  function host() {return q('#scaRows');}
  function rowValues(row) {
    return {
      company: q('.sca-company', row)?.value || '',
      count: q('.sca-count', row)?.value || '',
      work: q('.sca-work', row)?.value || '',
      names: q('.sca-names', row)?.value || ''
    };
  }
  function readRows() {
    const entries = [];
    for (const row of qa('.sca-row')) {
      const result = normalizeEntry(rowValues(row));
      if (result == null) continue;
      if (!result.ok) return {...result, row};
      entries.push({company: result.company, count: result.count, work: result.work, names: result.names});
    }
    return {ok: true, entries};
  }
  function updateSummary() {
    const result = readRows();
    const status = q('#scaStatus');
    if (!status) return;
    if (!result.ok) {setText(status, result.issue); return;}
    const count = result.entries.reduce((sum, row) => sum + row.count, 0);
    setText(status, count ? `下請け ${result.entries.length}社・合計${count}名を日報へ記録します。` : '下請けが来ていない日は入力不要です。');
  }
  function addRow(value = {}) {
    if (!host()) mount();
    const row = document.createElement('div');
    row.className = 'row sca-row';
    row.innerHTML = `
      <div class="rowhead"><b>下請け入場者</b><button type="button" class="btn danger sca-remove">削除</button></div>
      <div class="grid2">
        <div><label>下請け会社</label><input class="sca-company" type="text" autocomplete="organization" placeholder="会社名"></div>
        <div><label>人数</label><input class="sca-count" type="number" inputmode="numeric" min="1" max="100" step="1" value="1"></div>
      </div>
      <label>作業内容</label><input class="sca-work" type="text" placeholder="例：足場組立、内装解体、斫り作業">
      <label>作業者名・担当者（任意）</label><input class="sca-names" type="text" placeholder="例：山田さんほか2名">
      <div class="quick-row sca-quick"><button type="button" class="quick-btn" data-count="1">1名</button><button type="button" class="quick-btn" data-count="2">2名</button><button type="button" class="quick-btn" data-count="3">3名</button><button type="button" class="quick-btn" data-count="4">4名</button></div>`;
    q('.sca-company', row).value = norm(value.company);
    q('.sca-count', row).value = integer(value.count) && integer(value.count) > 0 ? String(integer(value.count)) : '1';
    q('.sca-work', row).value = norm(value.work);
    q('.sca-names', row).value = norm(value.names);
    q('.sca-remove', row).addEventListener('click', () => {row.remove(); updateSummary();});
    row.addEventListener('input', updateSummary);
    row.addEventListener('change', updateSummary);
    row.addEventListener('click', event => {
      const button = event.target.closest('[data-count]');
      if (!button) return;
      q('.sca-count', row).value = button.dataset.count;
      updateSummary();
    });
    host().appendChild(row);
    q('.sca-company', row).focus({preventScroll: true});
    updateSummary();
    return row;
  }
  function clearRows() {host()?.replaceChildren(); updateSummary();}
  function fillRows(values) {
    clearRows();
    for (const value of normalizeList(values)) addRow(value);
    updateSummary();
  }
  function mount() {
    if (q('#subcontractAttendanceBox')) return true;
    const dispatch = q('#meikenCount')?.closest('.row');
    const workerCard = q('#companyWorkerChoices')?.closest('.card');
    if (!dispatch || !workerCard) return false;
    const box = document.createElement('div');
    box.id = 'subcontractAttendanceBox';
    box.className = 'row';
    box.innerHTML = `
      <div class="rowhead"><b>下請け入場者</b></div>
      <p class="note">下請け会社の人が現場へ来た日に、会社名・人数・作業内容を記録します。複数社ある場合は会社ごとに追加してください。</p>
      <div id="scaRows"></div>
      <button id="scaAdd" type="button" class="btn light" style="width:100%;margin-top:9px">＋ 下請け会社を追加</button>
      <p id="scaStatus" class="note" role="status">下請けが来ていない日は入力不要です。</p>
      <p class="note">ここは入場人数の記録です。外注金額は別の「下請け・外注費」へ入力するため、ここでは原価へ加算しません。</p>`;
    dispatch.insertAdjacentElement('afterend', box);
    q('#scaAdd').addEventListener('click', () => addRow());
    return true;
  }

  function showProblem(result) {
    const message = result?.issue || '下請け入場者の入力を確認してください。';
    result?.row?.scrollIntoView({behavior: 'smooth', block: 'center'});
    q('input', result?.row || document)?.focus?.({preventScroll: true});
    if (typeof window.showStatus === 'function') window.showStatus(message);
    alert(message);
  }

  function installWrappers() {
    if (typeof window.collect === 'function' && !window.collect.__toyaSubcontractAttendance) {
      const original = window.collect;
      const wrapped = function() {
        const data = original.apply(this, arguments);
        const result = readRows();
        data.subcontractWorkers = result.ok ? result.entries : [];
        return data;
      };
      wrapped.__toyaSubcontractAttendance = true;
      window.collect = wrapped;
    }
    if (typeof window.validate === 'function' && !window.validate.__toyaSubcontractAttendance) {
      const original = window.validate;
      const wrapped = function(data) {
        const result = readRows();
        if (!result.ok) {showProblem(result); return false;}
        data.subcontractWorkers = result.entries;
        return original.apply(this, arguments);
      };
      wrapped.__toyaSubcontractAttendance = true;
      window.validate = wrapped;
    }
    if (typeof window.clearReportFormDynamic === 'function' && !window.clearReportFormDynamic.__toyaSubcontractAttendance) {
      const original = window.clearReportFormDynamic;
      const wrapped = function() {
        const result = original.apply(this, arguments);
        clearRows();
        return result;
      };
      wrapped.__toyaSubcontractAttendance = true;
      window.clearReportFormDynamic = wrapped;
    }
    if (typeof window.fillReportForm === 'function' && !window.fillReportForm.__toyaSubcontractAttendance) {
      const original = window.fillReportForm;
      const wrapped = function(data) {
        const result = original.apply(this, arguments);
        mount();
        fillRows(data?.subcontractWorkers || []);
        return result;
      };
      wrapped.__toyaSubcontractAttendance = true;
      window.fillReportForm = wrapped;
    }
    if (typeof window.lineText === 'function' && !window.lineText.__toyaSubcontractAttendance) {
      const original = window.lineText;
      const wrapped = function(data) {
        const text = original.apply(this, arguments);
        const rows = normalizeList(data?.subcontractWorkers);
        if (!rows.length) return text;
        const lines = rows.map(row => `・${row.company} ${row.count}名${row.work ? `／${row.work}` : ''}${row.names ? `（${row.names}）` : ''}`).join('\n');
        const section = `■下請け入場者\n${lines}`;
        return text.includes('\n\n■作業内容') ? text.replace('\n\n■作業内容', `\n\n${section}\n\n■作業内容`) : `${text}\n\n${section}`;
      };
      wrapped.__toyaSubcontractAttendance = true;
      window.lineText = wrapped;
    }
    if (typeof window.cloudNormalizeReport === 'function' && !window.cloudNormalizeReport.__toyaSubcontractAttendance) {
      const original = window.cloudNormalizeReport;
      const wrapped = function(row) {
        const data = original.apply(this, arguments);
        data.subcontractWorkers = normalizeList(data.subcontractWorkers);
        data._workerTotal = Number(data._workerTotal || 0) + total(data.subcontractWorkers);
        return data;
      };
      wrapped.__toyaSubcontractAttendance = true;
      window.cloudNormalizeReport = wrapped;
    }
    if (typeof window.renderHome === 'function' && !window.renderHome.__toyaSubcontractAttendance) {
      const original = window.renderHome;
      const wrapped = async function() {
        const result = await original.apply(this, arguments);
        try {
          const reports = (typeof cloudProfile !== 'undefined' && cloudProfile)
            ? (typeof cloudReportsCache !== 'undefined' ? cloudReportsCache : [])
            : (typeof get === 'function' && typeof LS !== 'undefined' ? get(LS.reports, []) : []);
          const date = typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10);
          const count = reports.filter(report => report?.date === date).reduce((sum, report) => {
            if (!report?._hasFullData && report?._workerTotal != null) return sum + Number(report._workerTotal || 0);
            const dispatch = window.ToyaDispatchCatalog?.total?.(report) ?? (Number(report.meikenCount || 0) + Number(report.asahiCount || 0));
            return sum + (report.workers || []).length + Number(dispatch || 0) + (report.otherWorker ? 1 : 0) + total(report.subcontractWorkers);
          }, 0);
          setText(q('#todayWorkers'), String(count));
        } catch (error) {console.warn('下請け入場者の人数集計', error);}
        return result;
      };
      wrapped.__toyaSubcontractAttendance = true;
      window.renderHome = wrapped;
    }
  }

  function init() {
    mount();
    installWrappers();
    updateSummary();
  }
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
