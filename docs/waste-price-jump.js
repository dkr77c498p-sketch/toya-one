/* TOYA One: materials/expense -> waste disposal rate shortcut.
 * The existing blank item button becomes the waste-price shortcut.
 * Manual materials and other expenses remain available on a separate button.
 */
(() => {
  'use strict';
  if (window.__toyaWastePriceJumpV1) return;
  window.__toyaWastePriceJumpV1 = true;

  const q = (selector, root = document) => root.querySelector(selector);
  const qa = (selector, root = document) => [...root.querySelectorAll(selector)];

  function materialsCard() {
    return qa('#reportPage .card').find(card =>
      String(q('h2', card)?.textContent || '').includes('材料・処分・経費')
    ) || null;
  }

  function showNote(card, message) {
    let note = q('[data-wpj-note]', card);
    if (!note) {
      note = document.createElement('p');
      note.className = 'note no-print';
      note.dataset.wpjNote = '1';
      note.setAttribute('role', 'status');
      card.appendChild(note);
    }
    if (note.textContent !== message) note.textContent = message;
  }

  function focusWasteInput(target) {
    const facility = q('#wpmFacility');
    const rate = q('#wpmRate');
    const qty = q('#wpmQty');
    const next = !facility?.value ? facility : !rate?.value ? rate : qty;
    target.classList.add('wpj-highlight');
    window.setTimeout(() => target.classList.remove('wpj-highlight'), 1800);
    window.setTimeout(() => next?.focus({preventScroll: true}), 450);
  }

  function jumpToWastePrice() {
    const card = materialsCard();
    const target = q('#wastePriceCard');
    if (!target) {
      showNote(card, '廃材処分単価を読み込んでいます。少ししてからもう一度押してください。');
      window.setTimeout(install, 300);
      return false;
    }
    showNote(card, '上の「廃材処分単価」で処分場・品目・数量を選んでください。');
    target.scrollIntoView({behavior: 'smooth', block: 'start'});
    focusWasteInput(target);
    return true;
  }

  function addManualItem() {
    if (typeof window.addItem !== 'function') {
      const card = materialsCard();
      showNote(card, '品目入力を読み込めませんでした。画面を開き直してください。');
      return;
    }
    window.addItem();
    const rows = qa('#items .item');
    rows.at(-1)?.scrollIntoView({behavior: 'smooth', block: 'center'});
  }

  function installStyles() {
    if (q('#wpjStyles')) return;
    const style = document.createElement('style');
    style.id = 'wpjStyles';
    style.textContent = `
      #wastePriceCard{scroll-margin-top:145px}
      #wastePriceCard.wpj-highlight{outline:4px solid var(--lime,#b8ff00);box-shadow:0 0 0 7px rgba(184,255,0,.22);transition:box-shadow .2s ease}
      .wpj-actions{display:grid;gap:8px;margin-top:9px}
      .wpj-actions .btn{width:100%}
    `;
    document.head.appendChild(style);
  }

  function install() {
    installStyles();
    const card = materialsCard();
    if (!card) return;

    const original = qa('button', card).find(button =>
      String(button.textContent || '').includes('品目を追加') &&
      String(button.getAttribute('onclick') || '').includes('addItem')
    ) || q('[data-wpj-primary]', card);
    if (!original || original.dataset.wpjPrimary === '1') return;

    const actions = document.createElement('div');
    actions.className = 'wpj-actions no-print';
    actions.dataset.wpjActions = '1';

    original.dataset.wpjPrimary = '1';
    original.removeAttribute('onclick');
    original.onclick = null;
    original.classList.remove('light');
    original.classList.add('dark');
    original.textContent = '↑ 廃材処分単価から追加';
    original.style.marginTop = '0';
    original.addEventListener('click', jumpToWastePrice);

    const manual = document.createElement('button');
    manual.type = 'button';
    manual.className = 'btn light';
    manual.dataset.wpjManual = '1';
    manual.textContent = '＋ その他の材料・経費を手入力';
    manual.addEventListener('click', addManualItem);

    original.replaceWith(actions);
    actions.append(original, manual);
    showNote(card, '廃材は「廃材処分単価」から追加すると、処分場・品目・金額を自動反映します。');
  }

  window.ToyaWastePriceJump = Object.freeze({install, jump: jumpToWastePrice});

  function start() {
    install();
    document.addEventListener('click', event => {
      if (event.target.closest?.('nav [data-page="reportPage"]')) window.setTimeout(install, 0);
    });
    window.addEventListener('pageshow', install);
    window.setTimeout(install, 500);
    window.setTimeout(install, 1600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {once: true});
  } else {
    start();
  }
})();
