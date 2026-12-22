// Komponen antarmuka bersama untuk tab proyek (Tanah, Gempa, Penurunan, Laporan): kepala halaman, kartu lipat, satuan, footer.
import { L, AUTHOR, setUnits } from "./desain/core.js"
import { el } from "./desain/ui.js"
import { ico } from "./icons.js"

export function initUnits() {
  try { const o = JSON.parse(localStorage.getItem("ymd.desain.v1") || "null"); setUnits(o && o.units) } catch (e) { setUnits("si") }
}
export function hero(kicker, title, text, cells = []) {
  // blok judul lembar (DESIGN.md, Signature): judul + satu kalimat di kiri, sel bergaris [label, isi] di kanan. Nomor langkah (kicker) sudah tampil
  // di stepper di atasnya, jadi hanya dipakai sebagai label aksesibel bagian ini.
  const h = el("section", "dz-hero pj-hero dz-in")
  if (kicker) h.setAttribute("aria-label", `${title}: ${kicker}`)
  const t = el("div", "dz-hero-tx")
  t.append(el("h1", null, title), el("p", null, text))
  h.append(t)
  if (cells.length) {
    const d = el("dl", "pj-cells")
    cells.forEach(([k, v, wide]) => { const c = el("div", "hm-cell" + (wide ? " wide" : "")); c.append(el("dt", null, k), el("dd", null, v || "–")); d.append(c) })
    h.append(d)
  }
  return h
}
// kartu lipat dengan status buka tersimpan per id
const openState = {}
export function card(id, icon, title, badge, body, open = true) {
  const d = el("details", "dz-sec dz-in")
  d.open = openState[id] ?? open
  d.addEventListener("toggle", () => { openState[id] = d.open })
  const sm = el("summary"); const ic = el("span", "dz-ico"); ic.append(ico(icon)); sm.append(ic, el("span", "dz-st", title))
  if (badge) sm.append(el("span", "dz-badge", badge))
  d.append(sm)
  if (body) d.append(...[].concat(body))
  return d
}
export const footer = () => el("p", "dz-foot", `© ${AUTHOR}. YMD-CAL ${L("adalah pembanding desain; ikuti Design Basis dan kode yang berlaku.", "is a design cross-check; follow the Design Basis and governing codes.")}`)
export function nextBtn(href, label, sub) {
  const a = el("a", "pj-next dz-in"); a.href = href
  a.append(el("span", null, label), el("small", null, sub || ""), ico("chevR"))
  return a
}
