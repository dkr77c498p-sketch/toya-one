from pathlib import Path

path = Path("docs/subcontract-outsource.js")
source = path.read_text()

replacements = [
    (
        """  function unitOptions(select, value) {
    select.replaceChildren(...UNITS.map(unit => {
      const option = document.createElement('option');
      option.value = unit;
      option.textContent = unit;
      return option;
    }));
    select.value = UNITS.includes(value) ? value : '式';
  }
""",
        """  function unitOptions(select, value) {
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
""",
    ),
    (
        """    const update = () => {
      name.value = encode(workInput.value);
      unit.value = unitSelect.value;
""",
        """    const update = () => {
      const work = norm(workInput.value);
      name.value = work ? encode(work) : PREFIX;
      unit.value = unitSelect.value;
""",
    ),
    (
        """      if (work != null) name.value = encode(work);
""",
        """      if (work != null) name.value = norm(work) ? encode(work) : PREFIX;
""",
    ),
    (
        """  function preview() {
    const value = pending();
    const button = q('#soAdd');
    if (button) button.disabled = !value.ok || value.empty;
    const text = q('#soPreview');
    if (!text) return;
    if (value.empty) {text.textContent = '外注先と作業内容を入力してください。'; return;}
    if (!value.ok) {text.textContent = value.issue; return;}
    const amount = value.amount === null ? '金額未入力' : yen(Math.round(value.amount));
    text.textContent = isAdmin()
      ? `${value.company} ／ ${value.work} ／ ${value.qty}${value.unit} ／ ${amount}（税別）`
      : `${value.company} ／ ${value.work} ／ ${value.qty}${value.unit}を日報へ追加します。`;
    const amountWrap = q('#soAmountWrap');
    if (amountWrap) amountWrap.hidden = !isAdmin();
  }
""",
        """  function preview() {
    const amountWrap = q('#soAmountWrap');
    if (amountWrap) amountWrap.hidden = !isAdmin();
    const value = pending();
    const button = q('#soAdd');
    if (button) button.disabled = !value.ok || value.empty;
    const text = q('#soPreview');
    if (!text) return;
    if (value.empty) {text.textContent = '外注先と作業内容を入力してください。'; return;}
    if (!value.ok) {text.textContent = value.issue; return;}
    const amount = value.amount === null ? '金額未入力' : yen(Math.round(value.amount));
    text.textContent = isAdmin()
      ? `${value.company} ／ ${value.work} ／ ${value.qty}${value.unit} ／ ${amount}（税別）`
      : `${value.company} ／ ${value.work} ／ ${value.qty}${value.unit}を日報へ追加します。`;
  }
""",
    ),
]

changed = False
for old, new in replacements:
    if old in source:
        source = source.replace(old, new, 1)
        changed = True
    elif new not in source:
        raise SystemExit("Expected subcontract patch target was not found")

if changed:
    path.write_text(source)
