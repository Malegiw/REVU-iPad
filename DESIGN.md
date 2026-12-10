# Design: YMD-CAL

The locked system. Every screen reads this first and all screens share it. Change it on purpose; the file is the rule. Product truth lives in PRODUCT.md.

## System
- Genre: modern-minimal · surface mode: Operate (a working tool; the world lends type, palette, density and one signature move, never the layout or the controls)
- Shape: app screen (top bar shell, routes Beranda, Alur Migas, Tanah, Gempa, Desain + modules, Laporan, RTS)
- Theme: **Stone & Ink** (custom, by request; replaced Blueprint), two sheets: **warm ivory** (light) and **warm charcoal** (dark)
- Axes: mid/editorial-serif + neutral-sans/warm · posture: quiet (the sheet is calm; graphite carries emphasis)

## World
A calm calculation sheet from the engineer's own document set: hairline boxes with soft corners, a title block for every page head, dimension strings for sequences, schedules as drawing registers. Warm ivory paper and graphite ink, no blue cast; the line and the graphite fill are the only accents. State colours (OK green, not-OK red, near-limit amber) sit on top only where they carry meaning.

## Tokens
`css/tokens.css` is the source of truth; legacy names (`--card`, `--field`, `--line`, `--dz-*` …) alias these roles.
```css
:root {            /* warm ivory + graphite */
  --color-paper: oklch(98.2% 0.0035 85); --color-paper-2: oklch(96.2% 0.005 80); --color-paper-3: oklch(93.6% 0.007 78);
  --color-ink: oklch(23% 0.012 60); --color-muted: oklch(50% 0.012 65);
  --color-rule: ink / 0.15; --color-rule-2: ink / 0.085; --color-rule-strong: ink / 0.4; --color-accent: = ink; --color-accent-ink: = paper;
  --color-ok: oklch(49% 0.1 155); --color-bad: oklch(53% 0.17 27); --color-warn: oklch(57% 0.12 68);
}
:root[data-theme="dark"] {   /* warm charcoal + ivory */
  --color-paper: oklch(19% 0.006 65); --color-paper-2: oklch(22.5% 0.007 65); --color-paper-3: oklch(26% 0.008 65);
  --color-ink: oklch(94.5% 0.006 85); --color-muted: oklch(71% 0.01 75);
}
--font-display: "Instrument Serif" 400; --font-body: "Instrument Sans" 400/500/600 (Inter as glyph fallback); --font-outlier: "Instrument Sans" 500 + tabular-nums;
--radius-box: 14px; --radius-ctl: 10px; --radius-sm: 6px; --radius-chip: 999px; --rule-hair: 1px; --rule-heavy: 1px; --shadow-card: none;
```
Fonts are self-hosted woff2 in `assets/fonts/` (SIL OFL) so the app stays offline: Instrument Serif (latin, latin-ext), Instrument Sans variable (latin, latin-ext) and Inter variable (latin, greek) kept only as a fallback for the glyphs Instrument Sans lacks: φ γ σ in formulas, superscripts, arrows.

## Type
- Instrument Serif 400 for h1/h2, sentence case, tracking -0.012em, line-height 1.05; page titles 2.281rem, section titles 1.602rem. Never on labels, buttons, card titles or data.
- Instrument Sans 600 for h3 and card titles; Instrument Sans 400 body, 500 labels and controls, 600 row titles, no extra tracking. It shares its family with the Instrument Serif headings, so the pairing reads as one voice. Type scale ratio 1.125, fixed rem.
- Measurements, UR values and drawing numbers use Instrument Sans 500 with `font-variant-numeric: tabular-nums` so columns align without a monospace face; codes and standard names (ASCE 7-22, ACI 318-19) stay proportional.
- Labels, table heads and captions: body face a step smaller, sentence case, never tracked capitals.

## Surfaces
- Hairlines only: 1px `--color-rule` around a region, 1px `--color-rule-2` dividers inside it, 1px `--color-rule-strong` under a title row or table head. No shadows, no gradients, no glass.
- One radius per nesting level: boxes 14px, controls and segmented groups 10px (their cells square, clipped by the group), tags and icon tiles 6px, chips and status pills fully round. Cell grids (title block cells, metrics, checks) stay square inside their box.
- Depth is a one-step darker ground (`paper-2` for fields and toolbars, `paper-3` for table heads and bands).
- The drawing grid (24px minor / 120px major) only under a drawing or sketch; drawings share the paper colour.

## Wordmark and icon
- **Wordmark** `YMD-CAL` (`.wm`, top bar and the home title): Instrument Sans 700, tracking -0.035em, filled with one warm metal ramp (bronze, gold, champagne, rose gold; tokens `--wm-1..4`, hues within 40°) that drifts slowly across the letters (14 s, alternate). The 3D side is a stack of 1px `drop-shadow`s in darker bronze (`--wm-d1..4`) plus one soft shadow. The home title (`.wm-xl`, 4.1rem, 3.2rem on phones) also sways in perspective (±9° rotateY, 10 s). Reduced motion stops both; forced colours and print fall back to solid ink. This is the one gradient and the one shadow in the app, by request; nothing else copies it.
- **Icon** (`icons/logo.svg`, master 1024): liquid-glass style. An amber glass oil drop rests on a frosted glass pile cap; three piles sink into a frosted soil layer. Background: warm charcoal with a jade glow top-left and a copper glow bottom-right. PNGs are rendered from the SVG: `app-icon-v2-192/512` (rounded, transparent corners), `app-icon-v2-maskable-512` (full bleed, glyph at 80% for the safe zone), `app-icon-v2-180` (apple-touch-icon, full bleed; iOS applies the mask). The PNG names carry a version (`v2`) because iOS and the service worker cache icons by URL: a new icon needs a new filename, and an icon already on the home screen only changes when the user removes it and adds it again from Safari.

## Second skin: Raven & Poppy
A user-selectable alternative (header button with the two-circle swatch; stored as `ymd.skin`, set as `data-scheme="poppy"` on `<html>`). Same layout, radii, controls and states; only tokens change, in `css/tokens.css`.
- **Colours** (from the user's reference): Raven Black `#090303`, Powder Blue `#BEDDF3`, Poppy Red `#CF2F2E`. Light: powder paper `#E4F0F9` / `#D5E8F5` / `#C3DFF3`, raven ink `#0E0707`, slate muted `#4D5A66`. Dark: raven paper `#0B0707`, cool white ink `#F2F7FB`, selected cells filled powder blue with raven text.
- **Accent takes the least space:** Poppy red only on `--color-cta` (the primary action of a region, the current nav underline, the current project step, the save tile) and on the wordmark and logo. Selected segments and tabs use `--color-accent` (raven in light, powder in dark), never red. Status "not OK" keeps its own deeper red (`#A11D1B` light, `#FF7A70` dark) and always carries its cross icon and words, so it never relies on hue alone.
- **Type:** the Helvetica family. Headings Helvetica Neue 700, tracking -0.025em; body, controls and results Helvetica Neue 400/500 with tabular numbers. It is built into iPad, iPhone and Mac, so no font files ship; other systems fall back to Arial (same metrics).
- **Wordmark and logo:** the wordmark ramp runs raven to poppy to coral (dark: poppy to coral to near-white), with a dark crimson 3D side. The header logo swaps to `icons/logo-poppy.svg`: a white-to-powder glass drop over a poppy-to-black gradient. The home-screen icon stays the main icon (iOS fixes it when the app is added).
- Drawings follow the skin's paper, ink and grid on screen (`palette()` in `js/desain/draw.js`); PDF and print always use the print palette.
- Token roles added for both skins: `--color-cta`, `--color-cta-2` (hover), `--color-cta-ink`. In Stone & Ink they equal the ink, so that skin looks unchanged.

## Signature
The **title block**: every page head is a hairline block of cells (label top-left, value below), like the title block of a drawing sheet: project, document, codes, units, status and the governing UR. Sequences (the project flow) run along a dimension string with a tick per step.

## Controls
- Primary: graphite fill, ivory text, 10px radius, 44px. Secondary: 1px rule, transparent, same radius. One primary per screen region.
- Inputs: 10px radius, 44px, 1px rule on `paper-2`, unit cell on the right; focus is a 2px ink outline, instantly, never a glow.
- Tabs / segmented: one 10px group with square cells, the current one graphite-filled; nav links are text with a 2px rounded underline for the current route.
- Touch targets ≥ 44px; disabled = opacity 0.55 + not-allowed cursor + the native attribute.

## Motion
Static, drafted, except the wordmark (see above). Only state changes move (120–220 ms, ease-out); engineering animations inside drawings stay because they explain behaviour, and stop under reduced motion. No reveals, no hover lifts, no springs.

## Do-nots
Never a filled card, a card in a card, a radius outside the four steps (or the same radius on a box and the cell inside it), a shadow, a gradient, a blue cast on the paper, an emoji as icon, an eyebrow label, gradient text (the wordmark is the single exception), or an invented figure.
