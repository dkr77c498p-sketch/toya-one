/* TOYA One: transport selectors are previews only until the black add button is pressed. */
(() => {
  'use strict';
  if (window.__toyaExplicitAddOnlyR1) return;
  window.__toyaExplicitAddOnlyR1 = true;

  const q = (selector, root = document) => root.querySelector(selector);
  const schedule = (fn, delay = 0) => window.setTimeout(fn, delay);

  function notice(card, id) {
    let node = q('#' + id, card);
    if (node) return node;
    node = document.createElement('div');
    node.id = id;
    node.className = 'note';
    node.style.cssText = 'margin-top:9px;padding:9px 10px;border-radius:9px;background:#fff3cd;color:#604800;font-weight:800;line-height:1.6';
    const firstButton = card.querySelector('button');
    if (firstButton) firstButton.before(node); else card.appendChild(node);
    return node;
  }

  function setNotice(card, id, text, added = false) {
    const node = notice(card, id);
    node.textContent = text;
    node.style.background = added ? '#edffd1' : '#fff3cd';
    node.style.color = added ? '#14532d' : '#604800';
  }

  function resetTransport(message = '未追加です。運搬会社・重機・距離・回数を選び、黒い「この回送を日報へ追加」を押した分だけ原価へ入ります。') {
    const card = q('#etCard');
    if (!card) return false;
    card.dataset.explicitResetting = '1';
    const carrier = q('#etCarrier');
    const machine = q('#etMachine');
    const distance = q('#etDistance');
    const count = q('#etCount');
    const add = q('#etAdd');
    const preview = q('#etPreview');
    const messageNode = q('#etMessage');
    if (carrier) carrier.value = '';
    if (machine) machine.value = '';
    if (distance) distance.value = '';
    if (count) count.value = '';
    if (add) add.disabled = true;
    if (preview) preview.textContent = 'まだ日報へ追加されていません。黒い追加ボタンを押した回送だけが保存・加算されます。';
    if (messageNode) messageNode.textContent = '';
    card.dataset.explicitUserTouched = '0';
    setNotice(card, 'etExplicitStatus', message, message.startsWith('追加しました'));
    schedule(() => { delete card.dataset.explicitResetting; }, 0);
    return true;
  }

  function prepareTransport() {
    const card = q('#etCard');
    if (!card || card.dataset.explicitAddOnly === '1') return !!card;
    card.dataset.explicitAddOnly = '1';
    const intro = card.querySelector('.note');
    if (intro) intro.innerHTML = '<b>選択肢が表示されているだけでは加算されません。</b><br>黒い「この回送を日報へ追加」を押した回送だけが日報と原価へ入ります。';
    const carrier = q('#etCarrier');
    const machine = q('#etMachine');
    const distance = q('#etDistance');
    const count = q('#etCount');
    const add = q('#etAdd');
    const touched = () => {
      if (card.dataset.explicitResetting === '1') return;
      card.dataset.explicitUserTouched = '1';
      setNotice(card, 'etExplicitStatus', '選択中です。まだ原価には入っていません。黒い追加ボタンを押すと日報へ追加されます。');
    };
    [carrier, machine, distance, count].forEach(element => {
      element?.addEventListener('change', touched);
      element?.addEventListener('input', touched);
    });
    card.querySelectorAll('[data-et-count]').forEach(button => button.addEventListener('click', touched));
    add?.addEventListener('click', () => {
      if (add.disabled) return;
      schedule(() => resetTransport('追加しました。日報の「材料・処分・経費」に入った回送だけが、保存後に原価へ反映されます。'), 80);
    });
    const observer = new MutationObserver(() => {
      if (card.dataset.explicitUserTouched !== '1' && card.dataset.explicitResetting !== '1') schedule(() => resetTransport(), 0);
    });
    [carrier, machine, distance].forEach(element => element && observer.observe(element, {childList: true, subtree: true}));
    [0, 250, 900, 1800, 3600].forEach(delay => schedule(() => {
      if (card.dataset.explicitUserTouched !== '1') resetTransport();
    }, delay));
    return true;
  }

  function resetPickers() {
    schedule(() => { resetTransport(); }, 0);
    schedule(() => { resetTransport(); }, 250);
  }

  function wrapFormFunction(name) {
    const original = window[name];
    if (typeof original !== 'function' || original.__toyaExplicitAddOnlyReset) return;
    const wrapped = function() {
      const result = original.apply(this, arguments);
      if (result && typeof result.finally === 'function') result.finally(resetPickers);
      else resetPickers();
      return result;
    };
    wrapped.__toyaExplicitAddOnlyReset = true;
    window[name] = wrapped;
  }

  function install() {
    prepareTransport();
    wrapFormFunction('clearReportFormDynamic');
    wrapFormFunction('fillReportForm');
  }

  function start() {
    install();
    let attempts = 0;
    const timer = window.setInterval(() => {
      install();
      if (++attempts >= 30 && q('#etCard')) window.clearInterval(timer);
    }, 400);
    document.addEventListener('click', event => {
      if (event.target.closest?.('nav [data-page="reportPage"]')) schedule(install, 0);
    });
    window.addEventListener('pageshow', install);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
