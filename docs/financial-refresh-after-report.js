/* TOYA One: refresh per-site financial totals after daily-report data changes.
 * Keeps the financial read cache from showing a pre-save 0 yen total.
 */
(() => {
  'use strict';
  if (window.__toyaFinancialRefreshAfterReportV1) return;
  window.__toyaFinancialRefreshAfterReportV1 = true;

  let timer = 0;
  const q = selector => document.querySelector(selector);

  function invalidateFinancialCache() {
    if (!q('#companyMonthlySummary')) return;
    let button = q('#cmRefresh');
    let temporary = false;
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.id = 'cmRefresh';
      button.hidden = true;
      button.setAttribute('aria-hidden', 'true');
      document.body.appendChild(button);
      temporary = true;
    }
    // company-per-site-sales-r1.js listens for this delegated click and clears
    // fullData, summaryMap and the selected-site cache before re-reading Supabase.
    button.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
    if (temporary) button.remove();
  }

  function schedule(delay = 120) {
    clearTimeout(timer);
    timer = window.setTimeout(invalidateFinancialCache, delay);
  }

  function wrapCloudLoadReports() {
    const original = window.cloudLoadReports;
    if (typeof original !== 'function' || original.__toyaFinancialRefreshWrapped) return false;
    const wrapped = async function(...args) {
      try {
        return await original.apply(this, args);
      } finally {
        schedule();
      }
    };
    wrapped.__toyaFinancialRefreshWrapped = true;
    window.cloudLoadReports = wrapped;
    return true;
  }

  function install() {
    wrapCloudLoadReports();
  }

  document.addEventListener('toya-daily-report-changed', () => schedule());
  document.addEventListener('click', event => {
    if (event.target.closest?.('#lcSave')) schedule(1500);
  });
  window.addEventListener('pageshow', install);
  window.ToyaFinancialRefresh = Object.freeze({refresh: () => schedule(0), install});

  install();
  window.setTimeout(install, 500);
  window.setTimeout(install, 1800);
})();
