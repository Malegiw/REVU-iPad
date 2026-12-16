# Design: YMD-CAL

The locked system. Every screen reads this first and all screens share it. Change it on purpose; the file is the rule. Product truth lives in PRODUCT.md.

## System
- Genre: modern-minimal · surface mode: Operate (a working tool; the world lends type, palette, density and one signature move, never the layout or the controls)
- Shape: app screen (top bar shell, routes Beranda, Alur Migas, Tanah, Gempa, Desain + modules, Laporan, RTS)
- Theme: **Ember & Lilac** is the default skin (by request, from the user's visual reference salesmore.pl; see its section below). **Stone & Ink** (custom, by request; replaced Blueprint), two sheets: **warm ivory** (light) and **warm charcoal** (dark), and **Raven & Poppy** stay selectable. The rules below describe Stone & Ink unless a skin section says otherwise.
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
  --color-ok: oklch(49% 0.1 155); --color-bad: oklch(53% 0.17 27); --color-warn: oklch(57% 0.12 68);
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

## Second skin: Raven & Poppy
A user-selectable alternative (header button with the two-circle swatch; stored as `ymd.skin`, set as `data-scheme="poppy"` on `<html>`). Same layout, radii, controls and states; only tokens change, in `css/tokens.css`.
- **Colours** (from the user's reference): Raven Black `#090303`, Powder Blue `#BEDDF3`, Poppy Red `#CF2F2E`. Light: powder paper `#E4F0F9` / `#D5E8F5` / `#C3DFF3`, raven ink `#0E0707`, slate muted `#4D5A66`. Dark: raven paper `#0B0707`, cool white ink `#F2F7FB`, selected cells filled powder blue with raven text.
- **Accent takes the least space:** Poppy red only on `--color-cta` (the primary action of a region, the current nav underline, the current project step, the save tile) and on the wordmark and logo. Selected segments and tabs use `--color-accent` (raven in light, powder in dark), never red. Status "not OK" keeps its own deeper red (`#A11D1B` light, `#FF7A70` dark) and always carries its cross icon and words, so it never relies on hue alone.
- **Type:** the same system face as Stone & Ink (it replaced Helvetica Neue); only colours differ between the skins.
- **Wordmark and logo:** the wordmark ramp runs raven to poppy to coral (dark: poppy to coral to near-white), with a dark crimson 3D side. The header logo swaps to `icons/logo-poppy.svg`: a white-to-powder glass drop over a poppy-to-black gradient. The home-screen icon stays the main icon (iOS fixes it when the app is added).
- Drawings follow the skin's paper, ink and grid on screen (`palette()` in `js/desain/draw.js`); PDF and print always use the print palette.
- Token roles added for both skins: `--color-cta`, `--color-cta-2` (hover), `--color-cta-ink`. In Stone & Ink they equal the ink, so that skin looks unchanged.

## Default skin: Ember & Lilac
Selected by default (`data-scheme="ember"`, also set statically on `<html>` so the first paint is right). The header style button cycles Ember & Lilac → Stone & Ink → Raven & Poppy. After this skin shipped, the app switches every device to it once (marker `ymd.skin.ember`), then respects the user's choice. All rules live in `css/ember.css`, loaded after `primer.css` and scoped to `[data-scheme="ember"]`, so `primer.css` stays identical to YMD-RTS.
- **Source**: the user's reference site salesmore.pl. Only its visual language is used (palette, condensed display type, pill controls, big soft panels, floating header); never its brand, logo, images, copy or layout.
- **Colours, light**: white paper `#FFFFFF` / `#F6F6FB` / lilac `#EDEDF7`, ink `#28272D`, muted `#5F6472` (5.1:1 on lilac). Ember `#D63C1A` (`--color-cta`; white on it 4.65:1) is the one accent: primary buttons, the current nav pill, the current project step, the sidebar bar, the save tile, checkbox fills, big home figures and the Home hero panel. Selected rows and the palette highlight use a blush tint of ember (`--color-select`). State colours: OK `#1A7F4B`, not OK `#A8173A` (a crimson that stays clearly apart from the orange ember, always with its cross icon and words), near-limit `#9A6100`.
- **Colours, dark**: night paper `#141318` / `#1C1B21` / `#26252C`, ink `#F3F3F8`, muted `#A4A6B3`, coral ember `#FF6A4A` with night text (6.5:1); the Home hero panel stays a deep ember `#C93A1A` with white text (5.1:1). OK `#5FD394`, not OK `#FF7A8E`, near-limit `#F2C14E`.
- **Type**: page and section titles (`h1`, `h2`) and the wordmark use **Barlow Condensed** 500 (wordmark 600), sentence case, tracking -0.005em: page titles 2.75rem (2.25rem on phones), section titles 2rem, Home section heads 2.5rem, the Home wordmark 6rem (4.5rem below 54rem). Body, labels, controls, tables and `h3` stay the system sans of Stone & Ink. Font files are local woff2 (`assets/fonts/barlow-condensed-*`, SIL OFL 1.1 in `assets/fonts/OFL.txt`) and only load while this skin is active; fallbacks are Avenir Next Condensed and Arial Narrow.
- **Shape**: buttons, segmented tracks and knobs, header tools, the search trigger and the nav highlight are pills (they set `--radius-ctl: 999px` on themselves, so no `!important` is needed); text inputs and the section jump bar keep 12px / 10px; boxes 20px; page-head panels 28px; checkboxes 5px. Controls are 40px tall (34px small).
- **Surfaces**: page heads (`.dz-hero`, `.rt-hero`, the Home data panel, the oil & gas flow link) are filled lilac panels without a border, the one place this skin uses a filled surface; boxes inside the page stay white with 1px hairlines and a light lilac head row. Never a panel inside a panel. The Home title block becomes two panels side by side: ember (wordmark in a white-to-blush ramp with a dark ember 3D side, lede 1.375rem, a white pill primary and white outline pills) and lilac (project cells with horizontal hairlines only).
- **Header**: a floating bar, 8px from the top and sides (6px on phones), 28px radius (22px on phones), 1px hairline and a soft float shadow (`--c-float`), which is this skin's only shadow besides overlays. `--hh` includes the bar's top margin so sticky status bars sit under it. The current route is an ember pill with white text.
- **Big figures**: the Home register counts are Barlow Condensed 600, 3.25rem, ember (not-OK counts keep the not-OK colour), each in its own 20px hairline box.
- **Drawings** follow the skin on screen (`palette()` in `js/desain/draw.js`: white or night background, lilac grid); PDF and print always use the print palette, and print drops the coloured panels.
- **Logo**: the header logo swaps to `icons/logo-ember.svg` (the Raven & Poppy glass drop recoloured to ink, ember and lilac). The home-screen icon stays the main icon.

## Signature
The **title block**: every page head is a hairline block of cells (label top-left, value below), like the title block of a drawing sheet: project, document, codes, units, status and the governing UR. Sequences (the project flow) run along a dimension string with a tick per step.

## Controls
- Default button: 36px, 6px radius, 1px border, light gray fill (`--c-btn`), darker on hover and press. Primary: `--color-cta` fill. Danger: red text on the default button, solid red on hover. A saved/pinned toggle stays a default button with its icon filled in the accent (like "Starred"). One primary per screen region.
- Inputs and selects: 36px (16px text on phones so iOS does not zoom), 6px radius, custom chevron; focus = ink border plus a 1px inset ring, instantly, never a glow. Checkbox and radio are drawn: the ink fill grows from the centre, then the tick is revealed.
- Segmented: a gray track with a raised light knob for the selected cell (weight 600), dividers between unselected cells. RTS tabs are an underline nav with pill counters. Nav links are text with an underline for the current route.
- Header: a "Search…" trigger with a ⌘K hint opens the command palette (`js/cmdk.js`). Desain modules have a sidebar nav (232px, or 52px icons only) at ≥ 68.75rem with a 4px bar on the current module.
- Touch targets: 36px controls inside 44px rows where space allows; disabled = opacity 0.55 + not-allowed cursor + the native attribute.

## Motion
Static, drafted, except the wordmark (see above). Only state changes move (120–260 ms, ease-out): the palette grows from its trigger, the sidebar bar scales in, checkboxes fill and tick, the loading skeleton shimmers. Engineering animations inside drawings stay because they explain behaviour. Everything stops under reduced motion. No hover lifts.

## Do-nots
Never a filled card (Ember & Lilac allows filled lilac page-head panels only), a card in a card, a radius outside the steps above (each skin lists its own), a decorative shadow (the Ember & Lilac floating header shadow is functional: it separates the bar from content scrolling under it), a gradient, a blue cast on the paper, an emoji as icon, an eyebrow label, gradient text (the wordmark is the single exception), or an invented figure.
