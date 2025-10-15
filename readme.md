# Stop‑Loss Calculator

A small client‑side tool to compute stop prices and derived P&L statistics for long and short positions.
This is a browser-only HTML+JS app — open index.html in a web browser to use it (no server or build step).

## Features
- Compute stop price for Long or Short positions.
- Three modes: Lock an absolute amount (amount), lock a percent from entry (percent), or set a trailing stop from current price (trailing).
- Optional tick rounding for the stop price.
- Displays P&L at stop (absolute and percent), distance from entry and trailing distance when applicable.
- Copy the rounded stop price to clipboard from the UI.

## How to use
1. Open the project `index.html` in a web browser.
2. Fill the form controls:
   - Side: Long (buy) or Short (sell).
   - Mode: 
     - "Lock a P&L amount (€)" — use the Amount field.
     - "Lock a P&L percent (from entry)" — use the Percent field.
     - "Trailing stop (% from current price)" — use Current price and Percent.
   - Entry price (P₀): entry price per unit.
   - Quantity (Q): number of units.
   - Current price (Pc): required for Trailing mode.
   - Percent (%): percent value (10 → 10%). In Percent mode it may be negative; in Trailing it must be ≥ 0.
   - Amount (G€): absolute amount to lock (can be negative to tolerate a loss) — used in Amount mode.
   - Price tick size (optional): round stop to nearest multiple of this tick.
3. Click "Calculate" to compute and display results.
4. Use "Copy stop price" to copy the rounded stop price to clipboard (if the browser allows it).
5. Click "Reset" to restore the form defaults shown in the page.

## Formulas
(Shown in the app footer)
- Long, Amount: Pstop = P0 + (G / Q)
- Long, Percent: Pstop = P0 × (1 + g)
- Trailing (Long): Pstop = Pc × (1 − t)
- For Short, the signs invert accordingly.

## Validation (as implemented)
- Entry price must be > 0.
- Quantity must be > 0.
- Amount is required in Amount mode (can be negative).
- Percent is required in Percent mode (can be negative).
- Trailing mode requires a valid current price (Pc > 0) and percent ≥ 0.
- Tick size, if provided, must be non‑negative.

## Notes & limitations
- Purely client‑side; works by opening index.html in a browser.
- Does not model fees, slippage or gap risk; actual execution prices may differ.
- Clipboard access depends on browser permissions.

## Contributing
Small changes and bug reports are welcome. Open an issue or submit a PR.

## License
This project is licensed under the MIT License — see the accompanying LICENSE file for the full text.

