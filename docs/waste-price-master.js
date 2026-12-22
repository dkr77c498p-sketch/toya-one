/* TOYA One 廃材処分単価マスター（税別） 手動追加のみ */
(() => {
  'use strict';

  let wpmRows = [];
  let wpmLoaded = false;
  let wpmLoading = false;

  const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const yen = (n) => '¥' + Math.round(Number(n || 0)).toLocaleString();
  const unitYen = (n) => '¥' + Number(n || 0).toLocaleString('ja-JP', {maximumFractionDigits: 6});
  function wpmFindWasteCard(){
    const cards = [...document.querySelectorAll('#reportPage .card')];
    return cards.find(c => (c.querySelector('h2')?.textContent || '').includes('産業廃棄物')) || null;
  }

  function wpmEnsureUI(){
    const wasteCard = wpmFindWasteCard();
    if(!wasteCard) return;

    wasteCard.style.display = 'none';
    wasteCard.setAttribute('aria-hidden','true');

    if(document.getElementById('wastePriceCard')) return;

    const card = document.createElement('div');
    card.className = 'card no-print';
    card.id = 'wastePriceCard';
    card.innerHTML = `
      <h2>廃材処分単価（税別）</h2>
      <div class="note">処分場・品目・数量を入力し、「この廃材を日報へ追加」を押した分だけ日報に入ります。</div>
      <div class="grid2" style="margin-top:10px">
        <div><label>処分場</label><select autocomplete="off" id="wpmFacility"><option value="">読込中…</option></select></div>
        <div><label>品目・単価</label><select autocomplete="off" id="wpmRate" disabled><option value="">処分場を選択</option></select></div>
      </div>
      <div class="grid2" style="margin-top:8px">
        <div><label>数量</label><input id="wpmQty" type="number" min="0" step="0.1" autocomplete="off" disabled></div>
        <div><label>入力単位</label><select autocomplete="off" id="wpmQtyUnit" disabled></select></div>
      </div>
      <div id="wpmCalc" class="row" style="margin-top:10px"><b>単価を選択してください。</b></div>
      <button id="wpmAdd" type="button" class="btn dark" style="width:100%;margin-top:10px" disabled>＋ この廃材を日報へ追加</button>
      <div class="note" style="margin-top:8px">追加後は処分場・品目・単価・金額を日報へ自動反映します。金額は税別。kg単価はt入力にも自動換算します（1t＝1,000kg）。</div>`;
    wasteCard.insertAdjacentElement('afterend', card);

    const fac = document.getElementById('wpmFacility');
    const rate = document.getElementById('wpmRate');
    const qty = document.getElementById('wpmQty');
    const unit = document.getElementById('wpmQtyUnit');
    const add = document.getElementById('wpmAdd');
    fac.addEventListener('change', wpmRenderRates);
    rate.addEventListener('change', wpmResetQuantity);
    qty.addEventListener('input', wpmRenderCalc);
    unit.addEventListener('change', wpmRenderCalc);
    add.addEventListener('click', wpmAddToReport);
    card.addEventListener('reset-waste-picker', wpmReset);
    window.addEventListener('pageshow', wpmReset);
    wpmReset();
  }
  function wpmRateLabel(r){
    const vehicle = r.vehicle_class ? ` ${r.vehicle_class}` : '';
    return `${r.waste_type}${vehicle}｜${unitYen(r.unit_price)} / ${r.display_unit}`;
  }

  function wpmRenderFacilities(){
    const fac = document.getElementById('wpmFacility');
    if(!fac) return;
    const names = [...new Set(wpmRows.map(r => r.facility).filter(Boolean))];
    fac.innerHTML = '<option value="">処分場を選択</option>' + names.map(n => `<option value="${escHtml(n)}">${escHtml(n)}</option>`).join('');
    wpmReset();
  }

  function wpmReset(){
    document.getElementById('wpmFacility').value = '';
    wpmRenderRates();
  }

  function wpmRenderRates(){
    const fac = document.getElementById('wpmFacility');
    const rate = document.getElementById('wpmRate');
    if(!fac || !rate) return;
    const rows = wpmRows.filter(r => r.facility === fac.value && r.active !== false);
    rate.innerHTML = rows.length
      ? '<option value="">品目を選択</option>' + rows.map(r => `<option value="${escHtml(r.id)}">${escHtml(wpmRateLabel(r))}</option>`).join('')
      : '<option value="">品目を選択</option>';
    rate.value = '';
    rate.disabled = !fac.value;
    wpmResetQuantity();
  }

  function wpmResetQuantity(){
    const qty = document.getElementById('wpmQty');
    const unit = document.getElementById('wpmQtyUnit');
    qty.value = '';
    unit.replaceChildren();
    delete unit.dataset.rateBasis;
    qty.disabled = unit.disabled = !wpmSelected();
    wpmRenderCalc();
  }

  function wpmSelected(){
    const facility = document.getElementById('wpmFacility').value;
    const id = document.getElementById('wpmRate').value;
    if(!facility || !id) return null;
    return wpmRows.find(r => r.active !== false && r.facility === facility && String(r.id) === id) || null;
  }

  function wpmSetAllowedUnit(r){
    const unit = document.getElementById('wpmQtyUnit');
    const qty = document.getElementById('wpmQty');
    if(!unit || !r) return;
    const allowed = r.rate_basis === 'kg' ? [['kg','kg'],['t','t']]
      : r.rate_basis === 'm3' ? [['m3','m³']]
      : r.rate_basis === 'piece' ? [['piece','枚']]
      : r.rate_basis === 'vehicle' ? [['vehicle','台']] : [];
    const previous = unit.value;
    const html = allowed.map(([value,label]) => `<option value="${value}">${label}</option>`).join('');
    if(unit.dataset.rateBasis !== r.rate_basis){
      unit.innerHTML = html;
      unit.dataset.rateBasis = r.rate_basis;
    }
    unit.value = allowed.some(([value]) => value === previous) ? previous : (allowed[0]?.[0] || '');
    if(qty) qty.step = r.rate_basis === 'piece' ? '1' : '0.1';
  }

  function wpmCalcAmount(r, qty, inputUnit){
    if(!r || !Number.isFinite(qty)) return 0;
    if(r.rate_basis === 'kg'){
      const kg = inputUnit === 't' ? qty * 1000 : qty;
      return kg * Number(r.unit_price || 0);
    }
    return qty * Number(r.unit_price || 0);
  }

  function wpmRenderCalc(){
    const r = wpmSelected();
    const box = document.getElementById('wpmCalc');
    const add = document.getElementById('wpmAdd');
    const qtyEl = document.getElementById('wpmQty');
    const unitEl = document.getElementById('wpmQtyUnit');
    if(!box || !add || !qtyEl || !unitEl) return;
    if(!r){
      box.innerHTML = '<b>単価を選択してください。</b>';
      add.disabled = true;
      return;
    }
    wpmSetAllowedUnit(r);
    const qty = Number(qtyEl.value || 0);
    const amount = wpmCalcAmount(r, qty, unitEl.value);
    const basisText = r.rate_basis === 'kg' ? 'kg' : r.rate_basis === 'm3' ? 'm³' : r.rate_basis === 'piece' ? '1枚' : (r.vehicle_class ? `${r.vehicle_class} 1台` : '1台');
    box.innerHTML = `<div><b>${escHtml(r.facility)}｜${escHtml(r.waste_type)}</b></div><div class="meta" style="margin-top:5px">単価：${unitYen(r.unit_price)} / ${escHtml(basisText)}（税別）</div><div style="font-size:20px;font-weight:900;margin-top:7px">処分費（未追加）：${yen(amount)} <span style="font-size:12px;font-weight:700">税別</span></div>`;
    const valid = Number.isFinite(qty) && qty > 0 && !!unitEl.value && (r.rate_basis !== 'piece' || Number.isInteger(qty));
    add.disabled = !valid;
    if(r.rate_basis === 'piece' && qty > 0 && !Number.isInteger(qty)) box.innerHTML += '<div class="cloud-bad">枚数は1枚単位で入力してください。</div>';
  }

  function wpmAddToReport(){
    const r = wpmSelected();
    const qtyEl = document.getElementById('wpmQty');
    const unitEl = document.getElementById('wpmQtyUnit');
    if(!r || !qtyEl || !unitEl) return;
    const qty = Number(qtyEl.value || 0);
    if(!Number.isFinite(qty) || !(qty > 0) || !unitEl.value) return alert('数量を入力してください。');
    if(r.rate_basis === 'piece' && !Number.isInteger(qty)) return alert('枚数は1枚単位で入力してください。');
    const amount = wpmCalcAmount(r, qty, unitEl.value);
    const reportUnit = unitEl.value === 'm3' ? 'm³' : unitEl.value === 'vehicle' ? '台' : unitEl.value === 'piece' ? '枚' : unitEl.value;
    const name = r.vehicle_class ? `${r.waste_type}（${r.vehicle_class}）` : r.waste_type;
    if(typeof addItem !== 'function') return alert('日報入力を初期化できませんでした。');
    addItem({
      name: '産廃：' + name,
      unit: reportUnit,
      qty,
      price: Math.round(amount),
      company: r.facility,
      // The rate-master facility is a pricing label, not necessarily the
      // legal manifest disposal-site address; do not fabricate that field.
      isWaste: true,
      manifestType: 'none'
    });
    wpmReset();
    const rows = [...document.querySelectorAll('#items .item')];
    const last = rows[rows.length - 1];
    if(last){
      last.dataset.wpmRateBasis = r.rate_basis;
      last.dataset.wpmUnitPrice = String(r.unit_price);
      last.dataset.wpmFacility = r.facility || '';
      last.dataset.wpmRateId = String(r.id);
      const nameInput=last.querySelector('.i-name'),companyInput=last.querySelector('.i-company'),qtyInput=last.querySelector('.i-qty'),unitInput=last.querySelector('.i-unit'),priceInput=last.querySelector('.i-price');
      const recalc=()=>{
        if(!qtyInput||!unitInput||!priceInput)return;
        const q=Number(qtyInput.value||0),u=unitInput.value;
        const auto=wpmCalcAmount(r,q,u==='m³'?'m3':u==='台'?'vehicle':u==='枚'?'piece':u);
        priceInput.value=Number.isFinite(auto)?String(Math.round(auto)):'';
      };
      qtyInput?.addEventListener('input',recalc);
      unitInput?.addEventListener('input',recalc);
      for(const input of [nameInput,companyInput])if(input){input.readOnly=true;input.style.background='#f3f3f3';input.setAttribute('aria-label',(input===nameInput?'品目':'処分場')+'（単価マスターから自動反映）');}
      if(priceInput){priceInput.readOnly=true;priceInput.setAttribute('aria-label','処分金額（単価マスターから自動計算）');priceInput.style.background='#f3f3f3';}
      const tag = document.createElement('div');
      tag.className = 'note wpm-auto-note';
      tag.style.marginTop = '7px';
      tag.textContent = `自動反映｜処分場：${r.facility}｜品目：${name}｜単価：${unitYen(r.unit_price)}/${r.display_unit}（税別）｜数量変更で金額も自動変更`;
      last.appendChild(tag);
      recalc();
      last.scrollIntoView({behavior:'smooth', block:'center'});
    }
  }

  async function wpmLoad(){
    if(wpmLoading || wpmLoaded) return;
    wpmEnsureUI();
    try{
      if(typeof cloudClient === 'undefined' || !cloudClient || typeof cloudProfile === 'undefined' || !cloudProfile){
        setTimeout(wpmLoad, 1200);
        return;
      }
      wpmLoading = true;
      const {data, error} = await cloudClient.from('waste_price_master')
        .select('id,facility,waste_type,rate_basis,unit_price,vehicle_class,display_unit,notes,active,sort_order')
        .eq('company_id', cloudProfile.company_id)
        .eq('active', true)
        .order('facility')
        .order('sort_order');
      if(error) throw error;
      wpmRows = data || [];
      wpmLoaded = true;
      wpmRenderFacilities();
    }catch(e){
      console.error('廃材単価マスター読込エラー', e);
      const fac = document.getElementById('wpmFacility');
      if(fac) fac.innerHTML = '<option value="">単価表を読み込めませんでした</option>';
    }finally{
      wpmLoading = false;
    }
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => {wpmEnsureUI(); wpmLoad();});
  else {wpmEnsureUI(); wpmLoad();}

  setTimeout(wpmLoad, 1500);
  setTimeout(wpmLoad, 3500);
})();
