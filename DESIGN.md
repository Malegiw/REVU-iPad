# Design: YMD-CAL

The locked system. Every screen reads this first and all screens share it. Change it on purpose; the file is the rule. Product truth lives in PRODUCT.md.

## System
- Genre: modern-minimal · surface mode: Operate (a working tool; the world lends type, palette, density and one signature move, never the layout or the controls)
- Shape: app screen (top bar shell, routes Beranda, Alur Migas, Tanah, Gempa, Desain + modules, Laporan, RTS)
- Theme: Blueprint (Hallmark deal 1/3), two sheets: **whiteprint** (light) and **cyanotype** (dark)
- Axes: mid/geometric-sans/neutral · posture: drenched (the sheet is the colour)

## World
A drawing sheet from the engineer's own document set: keylines instead of cards, a title block for every page head, dimension strings for sequences, schedules as drawing registers. Everything is a line on one ground; the line is the only accent. State colours (OK green, not-OK red, near-limit amber) sit on top only where they carry meaning.

## Tokens
`css/tokens.css` is the source of truth; legacy names (`--card`, `--field`, `--line`, `--dz-*` …) alias these roles.
```css
:root {            /* whiteprint */
  --color-paper: oklch(97.5% 0.006 240); --color-paper-2: oklch(95.2% 0.011 245); --color-paper-3: oklch(91.8% 0.018 248);
  --color-ink: oklch(35% 0.105 256); --color-muted: oklch(50% 0.07 255);
  --color-rule: ink / 0.62; --color-rule-2: ink / 0.2; --color-accent: = ink; --color-accent-ink: = paper;
  --color-ok: oklch(45% 0.12 150); --color-bad: oklch(50% 0.19 27); --color-warn: oklch(52% 0.12 70);
}
:root[data-theme="dark"] {   /* cyanotype */
  --color-paper: oklch(35% 0.105 256); --color-paper-2: oklch(31% 0.1 257); --color-paper-3: oklch(26.5% 0.095 258);
  --color-ink: oklch(97% 0.012 240); --color-muted: oklch(82% 0.045 244);
}
--font-display: "Plus Jakarta Sans" 600/700; --font-body: "Inter" 400/500/600; --font-outlier: "Inter" 500 + tabular-nums;
--radius-card: 0; --radius-pill: 0; --rule-hair: 1px; --rule-heavy: 2px; --shadow-card: none;
```
Fonts are self-hosted variable woff2 in `assets/fonts/` (SIL OFL) so the app stays offline. The pairing follows the reference libraries: bencho.dev (Inter UI + Plus Jakarta Sans heads, numbers in the UI face) and Arc (Inter for body and controls).

## Type
- Plus Jakarta Sans 600 for h1/h2/h3 and the wordmark (700 for the home title), sentence case, tracking -0.014em with word-spacing 0.06em, line-height 1.08. Never on labels, buttons or data.
- Inter 400 body, 500 labels and controls, 600 row titles, tracking -0.006em. Type scale ratio 1.125, fixed rem.
- Measurements, UR values, codes and drawing numbers use Inter 500 with `font-variant-numeric: tabular-nums` so columns align without a monospace face; codes and standard names (ASCE 7-22, ACI 318-19) stay proportional.
- Labels, table heads and captions: body face a step smaller, sentence case, never tracked capitals.

## Surfaces
- Lines only: 1px `--color-rule` keyline around a region, 1px `--color-rule-2` dividers inside it, a 2px heavy rule under a title row or table head. Radius 0, no shadows, no gradients, no glass.
- Depth is a second line or a one-step darker ground (`paper-2` for fields and toolbars, `paper-3` for table heads and bands).
- The drawing grid (24px minor / 120px major) only under a drawing or sketch.

## Signature
The **title block**: every page head is a keylined block of cells (label top-left, value below in mono), like the title block of a drawing sheet: project, document, codes, units, status and the governing UR. Sequences (the project flow) run along a dimension string with a tick per step.

## Controls
- Primary: ink fill, paper text, square, 44px. Secondary: 1px ink keyline, transparent. One primary per screen region.
- Inputs: square, 44px, 1px rule keyline on `paper-2`, unit cell on the right; focus is a 2px ink outline, instantly, never a glow.
- Tabs / segmented: text on paper-2 with the current one ink-filled; nav links are text with a 2px underline for the current route.
- Touch targets ≥ 44px; disabled = opacity 0.55 + not-allowed cursor + the native attribute.

## Motion
Static, drafted. Only state changes move (120–220 ms, ease-out); engineering animations inside drawings stay because they explain behaviour, and stop under reduced motion. No reveals, no hover lifts, no springs.

## Do-nots
Never a filled card, a card in a card, a rounded corner, a shadow, a gradient, an emoji as icon, an eyebrow label, gradient text, or an invented figure.
