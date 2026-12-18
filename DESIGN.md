# Design: YMD-CAL

The locked system. Every screen reads this first and all screens share it. Change it on purpose; the file is the rule. Product truth lives in PRODUCT.md.

## System
- Genre: modern-minimal · surface mode: Operate (a working tool; the world lends type, palette, density and one signature move, never the layout or the controls)
- Shape: app screen (top bar shell, routes Beranda, Alur Migas, Tanah, Gempa, Desain + modules, Laporan, Code Finding (the RTS tab))
- Theme: **Koral & Grafit** is the default skin in YMD-CAL (by request, from the user's reference salesmore.pl; see "Skins 3 and 4" and its YMD-CAL layer). **Stone & Ink** (custom, by request; replaced Blueprint), two sheets: **warm ivory** (light) and **warm charcoal** (dark), stays selectable, and the rules below describe it unless a skin section says otherwise.
- Axes: neutral system sans (Primer-like controls) + warm palette · posture: quiet (the sheet is calm; graphite carries emphasis)

## World
A calm calculation sheet from the engineer's own document set: hairline boxes with soft corners, a title block for every page head, dimension strings for sequences, schedules as drawing registers. Warm ivory paper and graphite ink, no blue cast; the line and the graphite fill are the only accents. State colours (OK green, not-OK red, near-limit amber) sit on top only where they carry meaning.

## Tokens
`css/tokens.css` is the source of truth; legacy names (`--card`, `--field`, `--line`, `--dz-*` …) alias these roles.
```css
:root {            /* warm ivory + graphite */
  --color-paper: oklch(98.2% 0.0035 85); --color-paper-2: oklch(96.2% 0.005 80); --color-paper-3: oklch(93.6% 0.007 78);
  --color-ink: oklch(23% 0.012 60); --color-muted: oklch(50% 0.012 65);
  --color-rule: ink / 0.15; --color-rule-2: ink / 0.085; --color-rule-strong: ink / 0.4; --color-accent: = ink; --color-accent-ink: = paper;
  --color-ok: oklch(49% 0.1 155); --color-bad: oklch(53% 0.17 27); --color-warn: oklch(54% 0.12 68);
}
:root[data-theme="dark"] {   /* warm charcoal + ivory */
  --color-paper: oklch(19% 0.006 65); --color-paper-2: oklch(22.5% 0.007 65); --color-paper-3: oklch(26% 0.008 65);
  --color-ink: oklch(94.5% 0.006 85); --color-muted: oklch(71% 0.01 75);
}
--font-display = --font-body = --font-outlier = --font-sys (-apple-system, "SF Pro Text", "Segoe UI", "Noto Sans", Helvetica, Arial);
--radius-box: 6px; --radius-ctl: 6px; --radius-sm: 4px; --radius-lg: 12px (dialogs); --radius-chip: 2em; --ctl: 36px; --ctl-s: 32px; --ctl-l: 40px;
/* control colours per skin and theme: --c-btn, --c-btn-hover, --c-btn-active, --c-btn-border, --c-track, --c-knob, --c-knob-border, --c-input, --c-box-head, --c-counter */
```
The base tokens still live in `css/tokens.css`; `css/primer.css` (loaded last, identical in YMD-CAL and YMD-RTS) overrides the font, radius and control tokens and the control classes. The type is the system face, so no font loads and the app stays offline; the old Instrument/Inter woff2 files in `assets/fonts/` are no longer used.

## Type
- One family, the system sans (SF Pro on iPad), in the manner of GitHub Primer. Headings 600, sentence case: page titles 2rem, section titles 1.5rem. Body 14px/1.5, controls 14px 500, labels and counters 12px.
- Measurements, UR values and drawing numbers use `font-variant-numeric: tabular-nums` so columns align without a monospace face; codes and standard names (ASCE 7-22, ACI 318-19) stay proportional. `kbd` hints use the mono stack.
- Labels, table heads and captions: body face a step smaller, sentence case, never tracked capitals.

## Surfaces
- Hairlines: 1px `--color-rule` around a region, 1px `--color-rule-2` dividers inside it. Boxes (collapsible sections, export, saved clauses) have a gray head row (`--c-box-head`). Buttons carry a 1px base shadow; the command palette and toasts carry the only overlay shadow. No gradients, no glass.
- Radii: boxes and controls 6px, small tags 4px, dialogs 12px, labels and counters pill-shaped. Cell grids (title block cells, metrics, checks) stay square inside their box.
- Depth is a one-step darker ground (`paper-2` for fields and toolbars, `paper-3` for table heads and bands).
- The drawing grid (24px minor / 120px major) only under a drawing or sketch; drawings share the paper colour.

## Wordmark and icon
- **Wordmark** `YMD-CAL` (`.wm`, top bar and the home title): Instrument Sans 700, tracking -0.035em, filled with one warm metal ramp (bronze, gold, champagne, rose gold; tokens `--wm-1..4`, hues within 40°) that drifts slowly across the letters (14 s, alternate). The 3D side is a stack of 1px `drop-shadow`s in darker bronze (`--wm-d1..4`) plus one soft shadow. The home title (`.wm-xl`, 4.1rem, 3.2rem on phones) also sways in perspective (±9° rotateY, 10 s). Reduced motion stops both; forced colours and print fall back to solid ink. This is the one gradient and the one shadow in the app, by request; nothing else copies it.
- **Icon** (`icons/logo.svg`, master 1024): liquid-glass style. An amber glass oil drop rests on a frosted glass pile cap; three piles sink into a frosted soil layer. Background: warm charcoal with a jade glow top-left and a copper glow bottom-right. PNGs are rendered from the SVG: `app-icon-v2-192/512` (rounded, transparent corners), `app-icon-v2-maskable-512` (full bleed, glyph at 80% for the safe zone), `app-icon-v2-180` (apple-touch-icon, full bleed; iOS applies the mask). The PNG names carry a version (`v2`) because iOS and the service worker cache icons by URL: a new icon needs a new filename, and an icon already on the home screen only changes when the user removes it and adds it again from Safari.

## Live brand (header) and Code Finding
- **Header** (`js/brand_cal.js`, `css/brand_cal.css`, by request): the header logo and wordmark are live. Emblem = the icon's motif drawn in SVG: an oil drop above a pile cap with three piles in a soil band. The drop follows the pointer; on load and on tap it falls, the cap settles 1.4 px, the pile tips light in the accent and a pressure bulb pulses under each pile, then a new drop forms. Wordmark = "YMD-" in the mono stack (letters lift up to 3 px near the pointer) + "CAL" in the metal ramp (`--wm-*`, the same tokens as the home title), whose highlight follows the pointer, with a **dimension string** (the signature) drawn under it once the drop lands. Colours per skin via `--yc-*`. The home title keeps the 3D metal wordmark and the home-screen icon is unchanged.
- **Code Finding** (`js/brand.js`, `css/brand.css`, identical in YMD-RTS): the RTS tab is named Code Finding (nav, page title, palette group) and its hero carries the Code Finding emblem (code lines + magnifying lens that scans and finds one line) and wordmark ("Code" mono + "Finding" with the search-match highlight).
- Both stop under reduced motion and show their final state.

## Skins 3 and 4: Koral & Grafit, Onyx & Perak
Selectable with the skin button / ⌘K (`ymd.skin` = `coral` / `onyx`); files `css/coral.css` and `css/onyx.css`, identical in YMD-RTS, loaded after `css/primer.css`. Logos, images and commercial fonts of the reference sites are not used.
- **Koral & Grafit** (reference style: salesmore.pl): white paper, graphite ink `#28272D`, coral accent (`#D23C18` on buttons for contrast, `#F8502C` light accent), coral hero card, soft coral tiles, Barlow Condensed (OFL, bundled) for headings and big figures, Instrument Sans for text, pill controls (radius 999px) and 16–20px boxes. Its radii are outside the base steps on purpose.
- **Koral & Grafit, YMD-CAL layer** (`css/coral_cal.css`, YMD-CAL only, loaded last; `coral.css` stays identical to YMD-RTS). Koral is the default skin here: `<html>` carries `data-scheme="coral"` for the first paint, and after this change every device switches to it once (marker `ymd.skin.coral`), then the user's choice is kept.
  - Header: a floating bar 8px from the top and sides (6px on phones), 28px radius (22px on phones), 1px hairline and a soft float shadow (`--cc-float`, the only non-overlay shadow, separating the bar from content scrolling under it); `--hh` includes its top margin. The current route is a filled coral pill with white text.
  - Home: the title block becomes two 28px panels: a deep coral panel `#D63E1A` (white text 4.5:1 or better, in both themes) with the wordmark at 6rem in a white-to-blush ramp with a dark coral 3D side, a 1.375rem lede, a white pill primary and white outline pills; and a lilac panel (`--cc-panel` `#EDEDF7`, dark `#1F1E26`) with the project cells and horizontal hairlines only. Section heads 2.5rem without a rule; the register counts are Barlow Condensed 3.25rem in coral ink (not-OK counts keep the not-OK colour), each in its own hairline box; the oil & gas flow link is a lilac panel with a coral pill.
  - The Hairline terrain figure in the coral panel takes the panel as its plate (`--hl-bg: #D63E1A`) and white ink, the same way coral.css tints the Code Finding loupe; print gives it paper and ink again.
  - Code Finding head: the "by YMD" signature (brand.css) takes the coral card ink `--coral-on` for both words (4.6:1 light, 5.25:1 dark), weight alone sets "by" apart; the muted grey would sit at 1.2:1 on coral. The same fix belongs in coral.css in both repos.
  - Desain, Tanah and Gempa page heads (`.dz-hero`) are lilac panels without a border; module icons sit in lilac circles; the current project step and its dimension line are coral. The sidebar group labels stay 0.75rem body type (coral.css enlarges every `h2`).
  - Drawings follow the skin on screen (`palette()` in `js/desain/draw.js`: white or night background, lilac grid); print and PDF keep the print palette, and print drops the coloured panels and the float shadow.
- **Onyx & Perak** (reference style: resend.com): dark-first (the *auto* theme is always dark; *light* gives a white-paper version). Pure black paper, ink `#F0F0F0`, Instrument Serif headings, light Inter section titles with a silver gradient, 24px hairline cards with a soft top-edge glow, 16px buttons, a translucent blurred header, blue/violet/green accents on the meter and chart. These gradients, the gradient text and the glass header are this skin's deliberate exceptions to the do-nots.

## bencho.dev blocks
`js/bencho.js` + `css/bencho.css` (free MIT blocks, rewritten in vanilla JS, identical in YMD-RTS; licence `js/vendor/LICENSE-bencho.txt`), coloured by the skin tokens:
- **Slide to confirm** replaces "tap again" on Delete document and Delete all documents (Code Finding → Library); Cancel / Esc; Undo stays.
- **Storage meter** (original files · text & clauses · offline app) and **library chart** (discipline × type, Documents / Clauses, tap a column to filter) in Code Finding → Library.
- **Toast stack** for every notification (up to three, opens on tap/hover). **Interface sounds** (Web Audio, off by default, `ymd.sound`).
- These blocks move with springs (the one place motion overshoots slightly); all of it stops under reduced motion.

## Hairline figures
`js/figure.js` + `css/figure.css` + `js/vendor/hairline.mjs` (`@lucasmarkes/hairline` 0.5.1, MIT, three figures only; identical in YMD-RTS). Isometric line drawings in one stroke that answer the finger or pointer; the drawing is the moment, the chrome around it stays quiet.
- **Where:** Home title block (terrain: 81 pillars on a plinth that rise around the finger, read as a pile group in the ground); Code Finding head (loupe on a ruled sheet); Code Finding empty library (a tray of document cards, arrow keys walk the cards). One figure per region, never decoration elsewhere.
- **Colour:** no colours of their own. `--hairline-hi` is the text colour of the host, edge / mid / lo are `color-mix` steps of that ink into the host background (`--hl-bg`), and plates are filled with the host background, so the figure sits in every skin and theme (coral head: on coral; Onyx head: on its lifted grey).
- **Motion:** springs and tweens from the library only; frames stop when the figure is off screen and under reduced motion. Figures whose element leaves the page are destroyed on the next mount.
- **Phone:** the figure moves above the text (Code Finding) or below the actions (Home), at most 190 to 220 px wide.

## Second skin: Raven & Poppy
A user-selectable alternative (header button with the two-circle swatch; stored as `ymd.skin`, set as `data-scheme="poppy"` on `<html>`). Same layout, radii, controls and states; only tokens change, in `css/tokens.css`.
- **Colours** (from the user's reference): Raven Black `#090303`, Powder Blue `#BEDDF3`, Poppy Red `#CF2F2E`. Light: powder paper `#E4F0F9` / `#D5E8F5` / `#C3DFF3`, raven ink `#0E0707`, slate muted `#4D5A66`. Dark: raven paper `#0B0707`, cool white ink `#F2F7FB`, selected cells filled powder blue with raven text.
- **Accent takes the least space:** Poppy red only on `--color-cta` (the primary action of a region, the current nav underline, the current project step, the save tile) and on the wordmark and logo. Selected segments and tabs use `--color-accent` (raven in light, powder in dark), never red. Status "not OK" keeps its own deeper red (`#A11D1B` light, `#FF7A70` dark) and always carries its cross icon and words, so it never relies on hue alone.
- **Type:** the same system face as Stone & Ink (it replaced Helvetica Neue); only colours differ between the skins.
- **Wordmark and logo:** the wordmark ramp runs raven to poppy to coral (dark: poppy to coral to near-white), with a dark crimson 3D side. The header logo swaps to `icons/logo-poppy.svg`: a white-to-powder glass drop over a poppy-to-black gradient. The home-screen icon stays the main icon (iOS fixes it when the app is added).
- Drawings follow the skin's paper, ink and grid on screen (`palette()` in `js/desain/draw.js`); PDF and print always use the print palette.
- Token roles added for both skins: `--color-cta`, `--color-cta-2` (hover), `--color-cta-ink`. In Stone & Ink they equal the ink, so that skin looks unchanged.

## Signature
The **title block**: every page head is a hairline block of cells (label top-left, value below), like the title block of a drawing sheet: project, document, codes, units, status and the governing UR. Sequences (the project flow) run along a dimension string with a tick per step.

## Controls
- Default button: 36px, 6px radius, 1px border, light gray fill (`--c-btn`), darker on hover and press. Primary: `--color-cta` fill. Danger: red text on the default button, solid red on hover. A saved/pinned toggle stays a default button with its icon filled in the accent (like "Starred"). One primary per screen region.
- Inputs and selects: 36px (16px text on phones so iOS does not zoom), 6px radius, custom chevron; focus = ink border plus a 1px inset ring, instantly, never a glow. Checkbox and radio are drawn: the ink fill grows from the centre, then the tick is revealed.
- Segmented: a gray track with a raised light knob for the selected cell (weight 600), dividers between unselected cells. RTS tabs are an underline nav with pill counters. Nav links are text with an underline for the current route.
- Header: a "Search…" trigger with a ⌘K hint opens the command palette (`js/cmdk.js`). Desain modules have a sidebar nav (232px, or 52px icons only) at ≥ 68.75rem with a 4px bar on the current module.
- Touch targets: 36px controls inside 44px rows where space allows; disabled = opacity 0.55 + not-allowed cursor + the native attribute.

## Motion
Static, drafted, except the wordmark, the live header brand and the bencho blocks (see above). Only state changes move (120–260 ms, ease-out): the palette grows from its trigger, the sidebar bar scales in, checkboxes fill and tick, the loading skeleton shimmers. Engineering animations inside drawings stay because they explain behaviour. Everything stops under reduced motion. No hover lifts.

## Do-nots
Never a filled card, a card in a card, a radius outside the steps above, a decorative shadow, a gradient, a blue cast on the paper, an emoji as icon, an eyebrow label, gradient text (the wordmark is the single exception), or an invented figure.
