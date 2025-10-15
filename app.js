
/**
 * @module BourseCalculatorModule
 *
 * High-level calculator + DOM helper utilities for computing stop prices and
 * derived P&L statistics for long/short positions. Intended for a small UI
 * where inputs are read from DOM elements (IDs: "entry", "qty", "current",
 * "percent", "amount", "tick", "mode", radio name "side") and results are
 * rendered in a simple "rows" format.
 *
 * Usage summary:
 * - Instantiate BourseCalculator to perform calculation logic (pure JS).
 * - The DOM helpers (parseNum, show, updateVisibility, computeFromDOM,
 *   safeInit) wire the calculator to the page, validate inputs, display
 *   errors as badges and render a list of stat rows when computation succeeds.
 *
 * Types
 * @typedef {'long'|'short'} Side
 * @typedef {'amount'|'percent'|'trailing'} Mode
 *
 * @typedef {Object} ComputeOptions
 * @property {Side} [side='long'] - Position side; determines sign of P&L calculations.
 * @property {Mode} [mode='amount'] - Calculation mode: fixed amount, percentage or trailing.
 * @property {number|null} [P0=null] - Entry price (required, > 0).
 * @property {number|null} [Q=null] - Quantity (required, > 0).
 * @property {number|null} [Pc=null] - Current price (required for trailing mode, > 0).
 * @property {number|null} [perc=null] - Percent value (in percent, e.g. 10 for 10%).
 * @property {number|null} [G=null] - Absolute amount (positive to lock profit, negative to tolerate loss).
 * @property {number|null} [tick=null] - Tick size for rounding stop price (null/0 disables).
 *
 * @typedef {[string, string]} StatRow - A single display row: [label, formatted value].
 *
 * @typedef {Object} ComputeResult
 * @property {string[]} errors - If non-empty, contains human-readable validation error messages.
 * @property {number} [Pstop] - The computed (unrounded) stop price.
 * @property {number} [PstopRounded] - The stop price rounded to the provided tick (or same as Pstop if tick inactive).
 * @property {number|null} [tick] - The tick size used (may be null).
 * @property {number|null} [lockedGainAbs] - Absolute locked gain/loss in currency units (may be null for trailing w/o current).
 * @property {number|null} [lockedGainPct] - Locked gain as fraction of entry price (decimal, e.g. 0.1 == 10%).
 * @property {number|null} [stopDistFromEntryPct] - Distance from entry to stop as fraction of entry price.
 * @property {StatRow[]} rows - Preformatted rows for display; each row contains a label and a formatted value.
 *
 * Class: BourseCalculator
 *
 * Provides the pure calculation and formatting logic so it can be tested
 * independently of the DOM.
 *
 * Methods
 *
 * roundToTick(x, tick)
 * @param {number} x - Value to round.
 * @param {number|null} tick - Tick size. If null/0, return x unchanged.
 * @returns {number} - Value rounded to nearest multiple of tick (Math.round semantics).
 *
 * fmt(n, tick)
 * @param {number} n - Number to format.
 * @param {number|null} tick - Optional tick size. When tick > 0, uses the decimal precision implied by
 *   the tick (number of digits after decimal point in tick.toString()). Otherwise formats with 4 decimals.
 * @returns {string} - Human-friendly string or '—' for non-finite values.
 *
 * pct(n)
 * @param {number} n - Fractional value (e.g. 0.1).
 * @returns {string} - Percentage string with two decimals (e.g. '10.00%') or '—' for non-finite input.
 *
 * computeResult(options)
 * @param {ComputeOptions} [options={}] - Options object (see typedef above).
 * @returns {ComputeResult} - Object with either errors or computed values and a `rows` array ready for rendering.
 *
 * Behavioral notes for computeResult:
 * - Validates required inputs and returns descriptive messages in `errors` when invalid.
 * - Modes:
 *   - amount: interprets G as an absolute amount to lock; stop is entry ± (G / Q).
 *   - percent: interprets perc as percent; stop is entry * (1 ± perc/100).
 *   - trailing: interprets perc as trailing percentage away from current price Pc; stop is Pc * (1 ∓ perc/100).
 *     Trailing mode requires Pc > 0 and perc >= 0.
 * - `side` controls whether +/− applies as long (profit target above entry) or short (reverse).
 * - `lockedGainAbs` and `lockedGainPct` represent the P&L locked at the stop relative to the entry
 *   (for trailing mode, lockedGainAbs is estimated vs current price when Pc is provided).
 * - Returns `rows` that include formatted stop prices, P&L rows (absolute and percent), trailing distance when
 *   appropriate, and distance from entry to stop.
 *
 * DOM helpers (pure helpers that assume a particular DOM shape)
 *
 * parseNum(el)
 * @param {HTMLElement|null} el - Input element. Reads parseFloat(el.value).
 * @returns {number|null} - Parsed finite number or null when not a valid finite number.
 *
 * show(el, on)
 * @param {HTMLElement|null} el - Element to show/hide.
 * @param {boolean} on - When true, element is shown (removes 'hidden'), otherwise adds 'hidden'.
 * @returns {void}
 *
 * updateVisibility()
 * @description Toggle visibility of input rows depending on the selected mode (assumes an element with id "mode"
 *   and rows with ids "amount-row" and "current-row").
 * @returns {void}
 *
 * computeFromDOM()
 * @description Read all expected inputs from the DOM, call BourseCalculator.computeResult and update the UI:
 *   - Displays validation badges when errors occur.
 *   - Renders `rows` into the element with id "result".
 *   - Enables a copy button (id "copy") that writes the rounded stop price to the clipboard (if available).
 * @returns {void}
 *
 * safeInit()
 * @description Initialize UI wiring: attaches listeners to "mode" change, "calc" click and "reset" click.
 *   Resets default values when reset is clicked and toggles initial visibility.
 * @returns {boolean} - true when initialization succeeded (all required DOM elements found), false otherwise.
 */
class BourseCalculator {
  roundToTick(x, tick) {
    if (!tick || tick <= 0) return x;
    return Math.round(x / tick) * tick;
  }

  fmt(n, tick) {
    if (!Number.isFinite(n)) return '—';
    if (tick && tick > 0) {
      const dec = Math.max(0, (tick.toString().split('.')[1] || '').length);
      return n.toFixed(dec);
    }
    return n.toFixed(4);
  }

  pct(n) {
    return Number.isFinite(n) ? (n * 100).toFixed(2) + '%' : '—';
  }

  computeResult({ side = 'long', mode = 'amount', P0 = null, Q = null, Pc = null, perc = null, G = null, tick = null } = {}) {
    const errs = [];
    if (!P0 || P0 <= 0) errs.push('Entry price must be > 0');
    if (!Q || Q <= 0) errs.push('Quantity must be > 0');
    if (mode === 'amount' && (G == null)) errs.push('Amount is required (can be negative to tolerate a loss)');
    if (mode === 'percent' && (perc == null)) errs.push('Percent is required (can be negative to tolerate a loss)');
    if (mode === 'trailing' && (!Pc || Pc <= 0)) errs.push('Current price is required for Trailing');
    if (mode === 'trailing' && (perc == null || perc < 0)) errs.push('Percent must be ≥ 0 for Trailing');
    if (tick != null && tick < 0) errs.push('Tick size cannot be negative');

    if (errs.length) {
      return { errors: errs };
    }

    const g = (perc ?? 0) / 100; // percent → decimal

    let Pstop;
    if (mode === 'amount') {
      if (side === 'long') Pstop = P0 + (G / Q); else Pstop = P0 - (G / Q);
    } else if (mode === 'percent') {
      if (side === 'long') Pstop = P0 * (1 + g); else Pstop = P0 * (1 - g);
    } else if (mode === 'trailing') {
      if (side === 'long') Pstop = Pc * (1 - g); else Pstop = Pc * (1 + g);
    }

    const PstopRounded = this.roundToTick(Pstop, tick);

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
    rows.push([`Stop price${tick ? ' (rounded)' : ''}`, this.fmt(PstopRounded, tick)]);
    if (tick) rows.push(['Unrounded stop', this.fmt(Pstop, null)]);

    if (mode === 'trailing') {
      rows.push(['Trailing distance (from current)', this.pct(g)]);
      if (Number.isFinite(lockedGainAbs)) rows.push(['Estimated locked gain (vs current)', this.fmt(lockedGainAbs, null) + ' €']);
    } else {
      rows.push(['P&L at stop (absolute vs entry)', this.fmt(lockedGainAbs, null) + ' €']);
      rows.push(['P&L at stop (% of entry)', this.pct(lockedGainPct)]);
    }

    rows.push(['Distance from entry to stop', this.pct(stopDistFromEntryPct)]);

    return {
      errors: [],
      Pstop,
      PstopRounded,
      tick,
      lockedGainAbs,
      lockedGainPct,
      stopDistFromEntryPct,
      rows
    };
  }
}

// Instantiate the calculator
let calculator = null;
try {
  calculator = new BourseCalculator();
} catch (e) {
  console.error('Failed to initialize calculator:', e);
  calculator = null;
}

const $ = (id) => document.getElementById(id);

function parseNum(el) { const v = parseFloat(el?.value); return Number.isFinite(v) ? v : null; }
function show(el, on) { if (el) el.classList.toggle('hidden', !on); }

function updateVisibility() {
  const modeEl = $('mode'); if (!modeEl) return;
  const mode = modeEl.value;
  show($('amount-row'), mode === 'amount');
  show($('current-row'), mode !== 'amount');
}

// DOM wrapper: reads form inputs, calls computeResult and updates DOM similar to original behavior.
function computeFromDOM() {
  const side = [...document.querySelectorAll('input[name="side"]')].find(i => i.checked)?.value || 'long';
  const mode = $('mode')?.value;
  const P0 = parseNum($('entry'));
  const Q  = parseNum($('qty'));
  const Pc = parseNum($('current'));
  const perc = parseNum($('percent'));
  const G = parseNum($('amount'));
  const tick = parseNum($('tick'));

  const badges = $('badges'); if (badges) badges.innerHTML = '';
  const resultEl = $('result');
  const copyBox = $('copy-actions');

  const res = calculator.computeResult({ side, mode, P0, Q, Pc, perc, G, tick });

  if (res.errors && res.errors.length) {
    if (badges) badges.innerHTML = res.errors.map(e => `<span class="badge red">${e}</span>`).join(' ');
    if (resultEl) resultEl.innerHTML = '<div class="hint">Fix the errors above to compute results.</div>';
    if (copyBox) copyBox.classList.add('hidden');
    return;
  }

  const html = res.rows.map(([k,v]) => `<div class="stat"><div class="key">${k}</div><div class="val">${v}</div></div>`).join('');
  if (resultEl) resultEl.innerHTML = html + '<div class="help" style="margin-top:10px">Reminder: execution can slip on fast markets; a stop‑limit can bound fill price but may not fill.</div>';

  if (copyBox) copyBox.classList.remove('hidden');
  const copyBtn = $('copy');
  if (copyBtn) {
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(calculator.fmt(res.PstopRounded, res.tick));
        if (badges) { badges.innerHTML = '<span class="badge green">Stop price copied</span>'; setTimeout(() => { if (badges) badges.innerHTML = ''; }, 2000); }
      } catch (e) {
        if (badges) { badges.innerHTML = '<span class="badge yellow">Clipboard failed – select and copy manually</span>'; setTimeout(() => { if (badges) badges.innerHTML = ''; }, 3000); }
      }
    };
  }
}

// Safe initialization: set up event handlers and reset form.
function safeInit() {
  const modeEl = $('mode'); const calcBtn = $('calc'); const resetBtn = $('reset');
  if (!modeEl || !calcBtn || !resetBtn) return false;

  modeEl.addEventListener('change', updateVisibility);
  calcBtn.addEventListener('click', computeFromDOM);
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

// Initialize once the DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  safeInit();
});

