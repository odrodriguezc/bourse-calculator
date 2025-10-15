// Stop‑Loss Calculator — app.js
const $ = (id) => document.getElementById(id);

function parseNum(el) { const v = parseFloat(el?.value); return Number.isFinite(v) ? v : null; }
function roundToTick(x, tick) { if (!tick || tick <= 0) return x; return Math.round(x / tick) * tick; }
function fmt(n, tick) { if (!Number.isFinite(n)) return '—'; if (tick && tick > 0) { const dec = Math.max(0, (tick.toString().split('.')[1] || '').length); return n.toFixed(dec);} return n.toFixed(4); }
function pct(n) { return Number.isFinite(n) ? (n * 100).toFixed(2) + '%': '—'; }
function show(el, on) { if (el) el.classList.toggle('hidden', !on); }

function updateVisibility() {
  const modeEl = $('mode'); if (!modeEl) return;
  const mode = modeEl.value;
  show($('amount-row'), mode === 'amount');
  show($('current-row'), mode !== 'amount');
}

function compute() {
  const side = [...document.querySelectorAll('input[name="side"]')].find(i => i.checked)?.value || 'long';
  const mode = $('mode')?.value;
  const P0 = parseNum($('entry'));
  const Q  = parseNum($('qty'));
  const Pc = parseNum($('current'));
  const perc = parseNum($('percent'));
  const G = parseNum($('amount'));
  const tick = parseNum($('tick'));

  const errs = [];
  if (!P0 || P0 <= 0) errs.push('Entry price must be > 0');
  if (!Q || Q <= 0) errs.push('Quantity must be > 0');
  if (mode === 'amount'  && (G == null)) errs.push('Amount is required (can be negative to tolerate a loss)');
  if (mode === 'percent' && (perc == null)) errs.push('Percent is required (can be negative to tolerate a loss)');
  if (mode === 'trailing' && (!Pc || Pc <= 0)) errs.push('Current price is required for Trailing');
  if (mode === 'trailing' && (perc == null || perc < 0)) errs.push('Percent must be ≥ 0 for Trailing');
  if (tick != null && tick < 0) errs.push('Tick size cannot be negative');

  const badges = $('badges'); if (badges) badges.innerHTML = '';
  const resultEl = $('result');
  const copyBox = $('copy-actions');

  if (errs.length) {
    if (badges) badges.innerHTML = errs.map(e => `<span class="badge red">${e}</span>`).join(' ');
    if (resultEl) resultEl.innerHTML = '<div class="hint">Fix the errors above to compute results.</div>';
    if (copyBox) copyBox.classList.add('hidden');
    return;
  }

  const g = (perc ?? 0) / 100; // 10 → 0.10

  let Pstop;
  if (mode === 'amount') {
    if (side === 'long') Pstop = P0 + (G / Q); else Pstop = P0 - (G / Q);
  } else if (mode === 'percent') {
    if (side === 'long') Pstop = P0 * (1 + g); else Pstop = P0 * (1 - g);
  } else if (mode === 'trailing') {
    if (side === 'long') Pstop = Pc * (1 - g); else Pstop = Pc * (1 + g);
  }

  const PstopRounded = roundToTick(Pstop, tick);

  // Derived stats vs entry
  let lockedGainAbs = null;
  let lockedGainPct = null;
  let stopDistFromEntryPct = null;

  if (mode === 'amount' || mode === 'percent') {
    lockedGainAbs = (side === 'long') ? Q * (Pstop - P0) : Q * (P0 - Pstop);
    lockedGainPct = (side === 'long') ? (Pstop - P0) / P0 : (P0 - Pstop) / P0;
    stopDistFromEntryPct = (side === 'long') ? (Pstop - P0) / P0 : (P0 - Pstop) / P0;
  } else if (mode === 'trailing') {
    if (Pc) {
      lockedGainAbs = (side === 'long') ? Q * (Pc - Pstop) : Q * (Pstop - Pc);
    }
    stopDistFromEntryPct = (side === 'long') ? (Pstop - P0) / P0 : (P0 - Pstop) / P0;
  }

  const rows = [];
  rows.push([`Stop price${tick ? ' (rounded)' : ''}`, `<span>${fmt(PstopRounded, tick)}</span>`]);
  if (tick) rows.push(['Unrounded stop', `<span class="muted">${fmt(Pstop, null)}</span>`]);

  if (mode === 'trailing') {
    rows.push(['Trailing distance (from current)', pct(g)]);
    if (Number.isFinite(lockedGainAbs)) rows.push(['Estimated locked gain (vs current)', fmt(lockedGainAbs, null) + ' €']);
  } else {
    rows.push(['P&L at stop (absolute vs entry)', fmt(lockedGainAbs, null) + ' €']);
    rows.push(['P&L at stop (% of entry)', pct(lockedGainPct)]);
  }

  rows.push(['Distance from entry to stop', pct(stopDistFromEntryPct)]);

  const html = rows.map(([k,v]) => `<div class="stat"><div class="key">${k}</div><div class="val">${v}</div></div>`).join('');
  if (resultEl) resultEl.innerHTML = html + '<div class="help" style="margin-top:10px">Reminder: execution can slip on fast markets; a stop‑limit can bound fill price but may not fill.</div>';

  if (copyBox) copyBox.classList.remove('hidden');
  const copyBtn = $('copy');
  if (copyBtn) {
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(fmt(PstopRounded, tick));
        if (badges) { badges.innerHTML = '<span class="badge green">Stop price copied</span>'; setTimeout(() => { if (badges) badges.innerHTML = ''; }, 2000); }
      } catch (e) {
        if (badges) { badges.innerHTML = '<span class="badge yellow">Clipboard failed – select and copy manually</span>'; setTimeout(() => { if (badges) badges.innerHTML = ''; }, 3000); }
      }
    };
  }
}

function safeInit() {
  const modeEl = $('mode'); const calcBtn = $('calc'); const resetBtn = $('reset');
  if (!modeEl || !calcBtn || !resetBtn) return false;

  modeEl.addEventListener('change', updateVisibility);
  calcBtn.addEventListener('click', compute);
  resetBtn.addEventListener('click', () => {
    $('entry').value = 100;
    $('qty').value = 1;
    $('current').value = 120;
    $('percent').value = 10;
    $('amount').value = 10;
    $('tick').value = '';
    const longRadio = document.querySelector('input[name="side"][value="long"]'); if (longRadio) longRadio.checked = true;
    const modeSel = $('mode'); if (modeSel) modeSel.value = 'amount';
    updateVisibility();
    const res = $('result'); if (res) res.innerHTML = '<div class="hint">Fill the inputs and hit <strong>Calculate</strong> to see the stop price and derived stats.</div>';
    const badges = $('badges'); if (badges) badges.innerHTML = '';
    const copyBox = $('copy-actions'); if (copyBox) copyBox.classList.add('hidden');
  });

  updateVisibility();
  return true;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { safeInit(); });
} else {
  if (!safeInit()) setTimeout(() => safeInit(), 0);
}
