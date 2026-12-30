# Design: YMD-CAL

The locked system. Every screen reads this first and all screens share it. Change it on purpose; the file is the rule. Product truth lives in PRODUCT.md.

## System
- Genre: modern-minimal, surface mode Operate (a working tool; the subject lends palette, density and one signature, never the layout or the controls).
- Shape: app screen. Top bar, routes Beranda, Alur Migas, Tanah, Gempa, Desain + 16 modules, Laporan, Code Finding (the RTS tab).
- Four styles, one structure. A style changes tokens only: colour, typeface, corners and the few material tokens listed below. Layout, type scale, spacing, control height, icons and states are the same in all four.
- One stylesheet: `css/ymd.css`. Never add a second override layer. Tokens sit in the `:root` blocks at the top; no loose colour, font, radius or shadow below them.

## World
The engineer's own section drawing: ground, soil layers, a water line, and foundations drawn to scale in it. The interface around the drawing is a quiet work register: neutral surfaces, one accent for the action, status colours only where they carry a meaning.

## Signature: the project's soil section
`js/section.js` draws the project's reference bore log to scale at the top of Beranda: layers with their hatch, N-SPT, water level, and each calculator's foundation at its real width and depth. A foundation that does not pass is red and named; a tap opens its calculator. It is the one bright element of the app and appears on Beranda only. It draws the user's data and nothing else.

## The four styles
Storage stays as it was (`ymd.skin`, `data-scheme` on `<html>`; `stone` has no attribute). `beton` and `matcha` were added in December 2026; a saved `coral` reads as `beton` and `onyx` as `matcha` (`SKIN_OLD` in `js/app.js`). The stored value is only read, never rewritten, because YMD-RTS shares the key.

| Id | Name (ID / EN) | Surface | Accent | Face | Radii (box / control / button) |
|---|---|---|---|---|---|
| `beton` (default) | Beton & Jingga / Concrete & Orange | concrete plate `#E0DEDA` on a speckled concrete page `#C0BDB8` | safety orange `#F65311` | Archivo, page titles in Oswald capitals | 0 / 0 / 0 |
| `stone` | Kertas & Tinta / Paper & Ink | one white sheet, ink lines, soil in greys | ink | Sofia Sans | 2 / 2 / 2 |
| `poppy` | Kalkir & Sepia / Tracing & Sepia | milky tracing paper | sepia `oklch(39% 0.066 46)` | Sofia Sans | 4 / 4 / 4 |
| `matcha` | Matcha & Krem / Matcha & Cream | white cards on cream `#F0F0E0` | moss green `#3E481D` | DM Sans | 18 / 12 / pill |

- Each style has a light and a dark sheet (`ymd.theme`: auto, light, dark); auto follows the system in all four.
- **Beton & Jingga** (tokens adapted from the Hallmark theme *Formwork*, MIT, `js/vendor/LICENSE-hallmark.txt`). Its material exceptions, allowed here only: the speck grain on the page (`assets/beton-butir.png`), capitals for page titles only (section titles, buttons and labels carry units such as kN and mm, so they stay in sentence case), the 3px frame with a hard 6px shadow on the soil section and on dialogs, and the hard edge under the primary button that it presses into. Orange is a fill or a bar, never text: as text on the page it reaches only 3.8:1, so `--accent-ink` is the ink. Checkboxes use the ink too (`--check`), so a long list does not turn orange.
- **Matcha & Krem** (palette and radii adapted from the Astryx theme *Matcha*, MIT, `js/vendor/LICENSE-astryx.txt`). Buttons are pills, fields 12px, cards 18px. The theme's cursive headings are not used.
- Token roles: `--page`, `--card`, `--well`, `--pop`, `--field` (surfaces); `--ink`, `--ink-2`, `--ink-3` (text); `--line`, `--line-2` (region, control); `--accent`, `--accent-2` (fill, hover), `--on-accent`, `--accent-ink` (accent as text or line), `--accent-soft` (selected ground), `--accent-edge` (button border); `--check`, `--on-check`; `--ok`, `--warn`, `--bad` with `-soft`; `--head*` (top bar, `--head-bar` for the current page, `--head-w` for its rule); `--mark-*` (emblem); `--soil-*`, `--water` (section only).
- Material tokens a style may set: `--font`, `--font-head`, `--font-title`, `--title-w`, `--title-case`, `--page-img`, `--frame`, `--frame-drop`, `--btn-drop`, `--btn-push`, `--r-*`. Print resets them.
- Text is 4.5:1 or better on its surface in all eight themes, soil labels included; control borders and the water line 3:1.
- Drawings and charts follow the style on screen (`palette()` in `js/desain/draw.js`); PDF and print always use the print palette, DXF the `cad` palette.

## Type
- Kertas & Tinta and Kalkir & Sepia: Sofia Sans for text and figures, Sofia Sans Semi Condensed for headings. Beton & Jingga: Archivo, with Oswald 700 for page titles. Matcha & Krem: DM Sans. All OFL 1.1 in `assets/fonts/`, bundled so the app stays offline; a style loads only its own faces.
- Scale: 13, 15, 16 (body and controls), 18, 22, 28, 36 px as `--t-xs` to `--t-3xl`. Weights 400, 500 and 600.
- Figures use `tabular-nums`. Sentence case everywhere, except page titles in Beton & Jingga; never tracked capitals.

## Space, controls, corners
- 4px grid: `--s-1` 4, `--s-2` 8, `--s-3` 12, `--s-4` 16, `--s-5` 24, `--s-6` 32, `--s-7` 48. Gutter 24px, 16px on phones. Content is capped at 1360px and the top bar lines up with it.
- Controls in one row share one height: `--ctl` 40px with a pointer, 44px on touch. Inputs are 16px so Safari does not zoom. Every input, select and row button in an editable table has an accessible name ("column · row", `nameCells()` in `js/icons.js`).
- Inner radius = outer radius minus padding (the segment track and its knob).
- One primary button per region. Danger is red text, solid only at the last step.
- Labels in a form row line up, and so do the controls under them (subgrid in `.dz-grid`).
- Focus: a 2px `--focus` outline, at once, never a glow.

## Problems first
- Beranda states what does not pass, and its main button leads to the calculator that fixes it. The register lists failing calculators first; passing ones follow.
- Every link to a failing calculator uses `#/desain/<id>/gagal`: the page opens at its fix suggestions with only the failing checks listed. A tap on a red status strip does the same.
- Check lists open the failing groups first and fold the passed ones (`checksView` in `js/desain/ui.js`). The status strip names the governing check, its combination type and UR.
- Status always has an icon and a word, never colour alone.

## Words
- Indonesian and English for every string (`L(id, en)` or `SHELL`). No long dash, no middle dot joining interface text (calculation sheets may still use one between values), no emoji, no exclamation mark, no arrow glyph on a button. Icons come from `js/icons.js`, one stroke.
- Say what a thing is and what to do next. Never an invented figure.

## Motion
- Only colour, opacity and transform move (120 to 420 ms, `--ease`). Engineering animations inside drawings stay because they explain behaviour. Everything stops under reduced motion.
- Kept from the free bencho.dev blocks (`js/bencho.js`, MIT): slide to confirm for deletes, the storage meter, the library chart, the toast stack, interface sounds (off by default).

## Emblems and figures
- App emblem (`js/brand_cal.js`): an oil drop over a pile cap with three piles, in one tile colour. A tap makes the drop fall and the cap settle. The wordmark is plain type. Home-screen icons in `icons/` are unchanged.
- Code Finding emblem (`js/brand.js`): code lines and a lens that finds one line.
- Hairline figures (`js/figure.js`, `js/vendor/hairline.mjs`, MIT): the loupe at the head of Code Finding and the document tray in its empty library. Not on Beranda: the soil section is the figure there.
- Isometric soil block (`js/figure_soil.js`, `js/vendor/hairline-kernel.mjs`, MIT) at the head of Tanah: the layers of the point being edited and the design pile, to depth scale. It redraws with the form; a touch names the layer.

## Layout by screen
- Page heads (`hero()` in `js/pj_ui.js`): title, one sentence, then the sheet data as plain label and value pairs in one row. No box, no icon tile.
- Code Finding: tabs first, then the search box right under the title. A query hides the summary and the figure so results follow at once.
- iPad landscape (1180): Desain modules have a sidebar; forms run in two to four columns.
- iPad portrait (820): the nav takes its own row; the register keeps its columns.
- Phone (390): one column, technical drawings scroll sideways at a readable size, the nav scrolls to the active tab. The page itself never scrolls sideways.

## Do-nots
A second stylesheet, a glow, gradient text, a stack of pills, a card in a card, a coloured surface, an eyebrow label, the soil section as decoration elsewhere, a style that changes the layout, or grain, capitals and hard shadows outside Beton & Jingga.

## Relation to YMD-RTS
The sister app (repo `Malegiw/YMD-RTS`) still uses the earlier stylesheets. Shared scripts stay identical (see CLAUDE.md); the stylesheets no longer are.
