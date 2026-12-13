# Waterline design system

Waterline reads like the morning weather forecast: today's conditions, the next seven days, and a warning colour when trouble is ahead. Operate surface: familiar controls, one family, flat panels; the world shows in palette, density and one signature move.

## Signature move: the conditions band
The Overview's Today card is a full-colour band whose colour states what's ahead within the forecast window:
- **Clear** (lowest point stays at or above the spending buffer): `--wx-clear` #1257aa, white text.
- **Tight** (lowest point under the buffer, never below zero): `--wx-tight` #f2a93b, ink text #2a1a00.
- **Under** (goes below zero): `--wx-under` #a8231c, white text.
It holds today's balance, one condition sentence ("Clear for the next 6 months.", "Tight around Sun, Dec 27.", "Under on Sat, Dec 26."), and a seven-day strip of each day's lowest balance, the lowest day inverted (solid cell). Detail lists open on a white sheet inside the band. Nothing else on any page uses a full-colour field except the navy shell bar.

## Colour (light / dark)
| Token | Light | Dark | Job |
| --- | --- | --- | --- |
| --bg | #f3f6fa | #0b1220 | page ground |
| --panel | #ffffff | #111a2c | panels |
| --paper | #e9eef5 | #18233a | inputs, segmented tracks |
| --ink / --ink-soft / --ink-faint | #0e1b2b / #3d4b5e / #566376 | #e8eef7 / #aab6c8 / #8f9cb2 | text |
| --line / --hair | #d6dee9 / #e4eaf2 | #26334c / #1d2942 | borders, rules |
| --accent / --accent-deep / --accent-wash | #1764c4 / #0f4e9e / #e7f0fc | #62a8ff / #93c3ff / #12284a | actions, selection, chart line |
| --accent-900 | #0d2e57 | #0a1a33 | shell bar |
| --signal / --signal-wash | #b3261e / #fcecea | #ff8a80 / #2c1416 | below zero, lowest point |
| --gain | #137a4d | #52d39c | income, positive |
| --amber | #8a5a00 | #f2b85c | stale / caution text |
| --wx-clear / --wx-tight / --wx-under | #1257aa / #f2a93b / #a8231c | #164a8f / #6e4508 / #8f1f19 | conditions band |
Categories: need #1764c4, want #6aa3e8, debt #b3261e, save #0d2e57.

## Type
Inter only (self-hosted variable, /fonts/inter-latin.woff2), tabular figures everywhere numbers appear. Fixed rem scale, ratio about 1.2: h1 2.25rem/650 (1.875rem on phones), h2 1.5rem/650, card titles 1.125rem/600, body 1rem/400, labels .875rem/500, small .75rem. Big numbers 2.5–3rem/650, tracking -0.035em. No display or serif faces.

## Shape and depth
Panels: white, 1px `--line`, radius 12px, shadow 0 1px 2px rgba(14,27,43,.05) (none in dark). Controls radius 8px; chips and pills fully round. Overlays: 0 6px 16px -4px. No side-stripe accents, no glass, no gradients.

## Shell
Navy bar (`--accent-900`) on every page, white links at 72%, active link white with a #8cc0ff underline. Theme and account buttons are white-outline on navy.

## Motion
State changes only: 150–250ms, ease-out cubic-bezier(.16,1,.3,1). Band colour cross-fades in 300ms. Page switch fades 180ms. No orchestrated page-load sequences. Reduced motion respected.
Transitions (3.14.0, from Transitions.dev, tokens in the "High-craft transitions" block at the end of the stylesheet): number pop-in on Balance today and Spending money, success check + undo toast after logging spending, error shake on empty or invalid fields, icon swap on the theme button, text swap on the week fold, learn-more chevron on "Full forecast", shimmer on pending sign-in messages. None plays on first paint.

## Charts
Forecast: blue step line, red dashed marker and dot for the lowest point, a labelled "Today" line with a dot on today's balance, zero line in ink.
