// Penurunan pondasi — TIDAK lagi tab sendiri. Penurunan tiap modul dihitung & ditampilkan sebagai langkah terakhir di halaman modul Desain
// (js/desain_ui.js + js/desain/settle_view.js). File ini menyediakan: kartu "Penurunan pondasi lain (kasus manual)" + kriteria proyek di halaman
// Desain, daftar semua kasus (modul + manual) untuk beranda & uji, dan bab kasus manual di Laporan. Mesin: js/penurunan.js lewat js/desain/soil.js.
import { L, lang, nf } from "./desain/core.js"
import { el, field, reveal, tableView, urClass } from "./desain/ui.js"
import { projLoad, projSave, soilDS, soilDSOf, modSoil, soilById, ptLabel } from "./project.js"
import { settleShallow, settleGroup, pileAxial } from "./desain/soil.js"
import { RIG, SHAPE, settleKpis, settleNote, settleDetail } from "./desain/settle_view.js"
import { card } from "./pj_ui.js"
import { ico, MOD_ICO, setLabel } from "./icons.js"

// ---------------------------------------------------------------- daftar kasus (modul Desain + manual)
export async function collectCases(P, lng) {
  const out = []
  try {
    const D = await import("./desain_ui.js")
    const { S, mods } = D.runAll(lng, { P })
    for (const { m, out: o, error } of mods) {
      if (error || !o || !o.settle) continue
      const sb = o.settle, st = S.m[m.id], ms = modSoil(st, P), ds = ms.kind === "ref" ? null : soilDSOf(ms.so, P)
      const sl = ms.kind === "own" ? `${L("data tanah modul", "module soil data")} (${ms.so.name || "–"})` : ms.kind === "pt" ? `${L("titik", "point")} ${ms.so.name}` : `★ ${P.soil.name}`
      out.push({ id: "mod:" + m.id, src: "mod", icon: MOD_ICO[m.id], title: m.title(), sub: `${o.sub} · ${sl}`, kind: sb.kind, foot: sb.foot, group: sb.group, allowOv: sb.allow, href: "#/desain/" + m.id, ds, soilLab: sl })
    }
  } catch (e) { console.error(e) }
  ;(P.settle.manual || []).forEach((c, i) => {
    const so = soilById(P, c.pt), ds = so && so !== P.soil ? soilDSOf(so, P) : null, sl = so ? `${L("titik", "point")} ${so.name}` : `★ ${P.soil.name}`
    out.push({ id: "man:" + i, src: "man", idx: i, icon: c.kind === "deep" ? "pile" : "found", title: c.label || `${L("Kasus manual", "Manual case")} ${i + 1}`, sub: `${c.kind === "deep" ? L("tiang (manual)", "piles (manual)") : L("dangkal (manual)", "shallow (manual)")} · ${sl}`, kind: c.kind, man: c, ds, soilLab: sl })
  })
  return out
}
// hitung satu kasus memakai kriteria proyek
export function computeCase(P, ds0, c) {
  const o = P.settle, ds = c.ds || ds0
  if (c.kind === "deep") {
    let g = c.group
    if (c.src === "man") {
      const m = c.man, D = m.D / 1000, ax = pileAxial(ds, { D, t: (m.t || 12.7) / 1000, Lp: m.Lp, open: true, method: m.method, kind: m.pk, z0: m.z0 })
      const Ap = m.pk === "bored" ? Math.PI * D * D / 4 : Math.PI / 4 * (D * D - (D - 2 * (m.t || 12.7) / 1000) ** 2)
      g = { D, Lp: m.Lp, n: Math.max(1, Math.round(m.n)), Bg: m.Bg, Lg: m.Lg, Q: m.Q, z0: m.z0, Qb: ax.Qb, Qu: ax.Qc, qb: ax.q, Ap, Ep: m.pk === "bored" ? 4700 * Math.sqrt(30) * 1000 : 2e8, driven: m.pk !== "bored" }
    }
    if (!g) return { error: L("data kelompok tiang tidak tersedia", "pile group data unavailable") }
    const st = settleGroup(ds, g, o)
    const allow = c.src === "mod" && c.allowOv ? c.allowOv : o.allowDeep
    return { kind: "deep", g, st, res: st.raft, layers: st.raftSoil ? st.raftSoil.layers : [], s: st.total * 1000, si: (st.se + st.si) * 1000, sc: st.sc * 1000, allow, error: st.error && !st.raft ? st.error : null }
  }
  const f = c.src === "man" ? { shape: c.man.shape, B: c.man.B, L: c.man.shape === "persegi" ? c.man.L : c.man.B, Df: c.man.Df, q: c.man.q } : c.foot
  if (!f) return { error: L("data pondasi tidak tersedia", "foundation data unavailable") }
  const r = settleShallow(ds, f, o)
  const allow = c.src === "mod" && c.allowOv ? c.allowOv : o.allow
  if (r.error) return { kind: "shallow", foot: f, error: r.error, allow }
  const x = r.res
  return { kind: "shallow", foot: f, res: x, layers: r.soil.layers, s: (x.s_life + (r.sf || 0)) * 1000, si: x.si * 1000, sc: (x.s_life - x.si) * 1000, sf: (r.sf || 0) * 1000, allow }
}

// ---------------------------------------------------------------- kriteria penurunan proyek (dipakai semua modul & kasus manual)
export function critFields(o, onChange) {
  return [field({ k: "life", lab: L("Umur rencana", "Design life"), u: L("tahun", "years"), lo: 0.1, hi: 100, struct: true, obj: o }, o, onChange),
    field({ k: "allow", lab: L("Batas penurunan pondasi dangkal", "Shallow foundation limit"), u: "mm", lo: 5, hi: 1000, struct: true, obj: o }, o, onChange),
    field({ k: "allowDeep", lab: L("Batas penurunan pondasi tiang", "Pile foundation limit"), u: "mm", lo: 5, hi: 500, struct: true, obj: o }, o, onChange),
    field({ k: "method", type: "seg", lab: L("Distribusi tegangan Δσ", "Stress distribution Δσ"), opts: { boussinesq: "Boussinesq", "2:1": "2V : 1H" }, obj: o }, o, onChange),
    field({ k: "rig", type: "seg", lab: L("Kekakuan pondasi (penurunan segera)", "Foundation rigidity (immediate)"), opts: RIG(), obj: o, wide: true }, o, onChange),
    field({ k: "dz", lab: L("Tebal sublapis konsolidasi", "Consolidation sublayer"), u: "m", lo: 0.1, hi: 2, struct: true, obj: o }, o, onChange)]
}
export const CRIT_NOTE = () => L("Batas umum: telapak terpisah 25–50 mm, mat/rakit 50–100 mm, tangki timbun 150–300 mm (seragam), tiang 10–25 mm. Batas khusus per modul (isian 'Batas penurunan izin' di modul) diutamakan.", "Typical limits: isolated footings 25–50 mm, mats/rafts 50–100 mm, storage tanks 150–300 mm (uniform), piles 10–25 mm. A module-specific limit (its 'Allowable settlement' field) takes precedence.")

// rincian satu kasus sebagai elemen (angka utama, catatan, gambar, tabel, langkah)
export function settleBody(r, ds, o, ttl, soilLab, opt = {}) {
  const body = []
  if (r.error) { body.push(el("p", "dz-note", r.error)); return body }
  if (opt.kpi !== false) {                                  // di halaman modul ringkasan angka sudah ada di kepala bagian → tidak diulang
    const k = el("div", "pj-kpis")
    settleKpis(r, o).forEach(([lab, v], i) => { const d = el("div", "pj-kpi dz-in" + (i === 3 ? " hi" : "")); d.style.setProperty("--i", i); d.append(el("span", null, lab), el("b", null, `${nf(v, 1)} mm`)); k.append(d) })
    body.push(k)
  }
  const nt = settleNote(r); if (nt) body.push(el("p", "dz-note", nt))
  const det = settleDetail(r, ds, o, ttl, soilLab), figs = el("div", "pj-figs")
  det.drawings.forEach((d) => { const f = el("figure", "dz-fig pj-fig"); try { f.append(d.make("screen")) } catch (e) { f.append(el("div", "err", e.message)) } f.append(el("figcaption", "dz-cap", d.cap)); figs.append(f) })
  body.push(figs)
  det.tables.forEach((t) => {
    if (!t.fold) { body.push(tableView(t)); return }
    const d = el("details", "dz-tdet"); const sm = el("summary", null, t.title); sm.append(el("span", "dz-badge", String(t.rows.length))); d.append(sm, tableView({ ...t, title: "" })); body.push(d)
  })
  det.steps.forEach((st) => { const t = tableView({ title: st.h, cols: [L("Besaran", "Quantity"), L("Rumus", "Formula"), L("Substitusi", "Substitution"), L("Hasil", "Result")], rows: st.rows, align: ["l", "l", "l", "r"] }); t.classList.add("dz-steptbl"); body.push(t) })
  return body
}

// ---------------------------------------------------------------- kartu di halaman Desain: kriteria proyek + kasus manual (pondasi lain)
export function mountManualSettle(box, ctx) {
  lang.cur = ctx.lang
  const P = projLoad(), o = P.settle
  if (!o.manual) o.manual = []
  box.textContent = ""
  const critBox = el("div"), manBox = el("div"), resBox = el("div")
  box.append(critBox, manBox, resBox)
  let timer = 0
  const changed = (structural) => { projSave(P); if (structural) { drawCrit(); drawManual() } clearTimeout(timer); timer = setTimeout(drawRes, structural ? 0 : 200) }
  function drawCrit() {
    critBox.textContent = ""
    const g = el("div", "dz-grid"); g.append(...critFields(o, (x) => changed(x)))
    critBox.append(card("s-crit", "⚙️", L("Kriteria penurunan proyek (dipakai semua modul Desain)", "Project settlement criteria (used by all Design modules)"), `${nf(o.life, 0)} ${L("th", "yr")} · ${nf(o.allow, 0)} / ${nf(o.allowDeep, 0)} mm`, [g, el("p", "dz-note", CRIT_NOTE()),
      el("p", "dz-note", L("Penurunan tiap modul dihitung otomatis sebagai langkah terakhir di halaman modulnya (di bawah pemeriksaan desain).", "Each module's settlement is computed automatically as the last step on its page (below the design checks)."))], false))
  }
  function drawManual() {
    manBox.textContent = ""
    const list = el("div")
    o.manual.forEach((c, i) => {
      const g = el("div", "dz-grid pj-man")
      g.append(field({ k: "label", type: "txt", lab: L("Nama", "Name"), obj: c }, c, () => changed(false)))
      if (c.pt === undefined) c.pt = ""
      const po = { "": L(`★ Titik acuan: ${P.soil.name}`, `★ Reference point: ${P.soil.name}`) }; P.soils.forEach((so) => { po[so.id] = ptLabel(so) })
      if (P.soils.length > 1 || c.pt) g.append(field({ k: "pt", type: "sel", lab: L("Titik bor / sondir", "Borehole / CPT point"), opts: po, obj: c }, c, changed))
      if (c.kind === "deep") {
        g.append(field({ k: "pk", type: "seg", lab: L("Tiang", "Pile"), opts: { pipe: L("Pipa", "Pipe"), bored: L("Bor", "Bored") }, obj: c }, c, changed),
          field({ k: "method", type: "seg", lab: L("Metode", "Method"), opts: { api: "α/β", spt: "N-SPT", cpt: "CPT" }, obj: c }, c, changed),
          field({ k: "D", lab: "D", u: "mm", lo: 150, hi: 2000, obj: c }, c, changed), field({ k: "Lp", lab: "Lp", u: "m", lo: 3, hi: 80, obj: c }, c, changed),
          field({ k: "n", lab: L("Jumlah tiang n", "Number of piles n"), u: "", lo: 1, hi: 500, obj: c }, c, changed), field({ k: "z0", lab: L("Kepala tiang z0", "Pile head z0"), u: "m", lo: 0, hi: 10, obj: c }, c, changed),
          field({ k: "Bg", lab: L("Lebar kelompok Bg", "Group width Bg"), u: "m", lo: 0.3, hi: 100, obj: c }, c, changed), field({ k: "Lg", lab: L("Panjang kelompok Lg", "Group length Lg"), u: "m", lo: 0.3, hi: 100, obj: c }, c, changed),
          field({ k: "Q", lab: L("Beban layan tetap Q", "Sustained service load Q"), u: "F", lo: 1, hi: 1e6, obj: c }, c, changed))
      } else {
        g.append(field({ k: "shape", type: "seg", lab: L("Bentuk", "Shape"), opts: SHAPE(), obj: c }, c, changed),
          field({ k: "B", lab: c.shape === "lingkaran" ? L("Diameter", "Diameter") : "B", u: "m", lo: 0.3, hi: 100, obj: c }, c, changed),
          ...(c.shape === "persegi" ? [field({ k: "L", lab: "L", u: "m", lo: 0.3, hi: 200, obj: c }, c, changed)] : []),
          field({ k: "Df", lab: "Df", u: "m", lo: 0, hi: 10, obj: c }, c, changed), field({ k: "q", lab: L("q bruto (tetap)", "Gross q (sustained)"), u: "Q", lo: 1, hi: 2000, obj: c }, c, changed))
      }
      const del = setLabel(el("button", "dz-x"), "✕"); del.type = "button"; del.title = L("Hapus kasus", "Remove case"); del.onclick = () => { o.manual.splice(i, 1); if (o.sel === "man:" + i) o.sel = ""; changed(true) }
      const w = el("div", "pj-manrow"); w.append(el("span", "pj-tag", c.kind === "deep" ? L("DALAM", "DEEP") : L("DANGKAL", "SHALLOW")), g, del)
      list.append(w)
    })
    const bar = el("div", "pj-row")
    const a1 = el("button", "dz-add", L("＋ Kasus dangkal", "＋ Shallow case")); a1.type = "button"
    a1.onclick = () => { o.manual.push({ kind: "shallow", label: L("Telapak manual", "Manual footing"), shape: "persegi", B: 3, L: 3, Df: 1.5, q: 150 }); changed(true) }
    const a2 = el("button", "dz-add", L("＋ Kasus tiang", "＋ Pile case")); a2.type = "button"
    a2.onclick = () => { o.manual.push({ kind: "deep", label: L("Kelompok tiang manual", "Manual pile group"), pk: "pipe", method: "api", D: 406.4, t: 12.7, Lp: 18, n: 9, z0: 1.5, Bg: 3.0, Lg: 3.0, Q: 3000 }); changed(true) }
    bar.append(a1, a2)
    manBox.append(card("s-man", "✍️", L("Penurunan pondasi lain (kasus manual, di luar modul)", "Other foundations' settlement (manual cases, outside the modules)"), `${o.manual.length}`, [list, bar], o.manual.length > 0))
  }
  function drawRes() {
    resBox.textContent = ""
    if (!o.manual.length) return
    const ds = soilDS(P)
    const res = o.manual.map((m, i) => { const so = soilById(P, m.pt), dsm = so && so !== P.soil ? soilDSOf(so, P) : null, c = { id: "man:" + i, src: "man", kind: m.kind, man: m, ds: dsm, title: m.label || `${L("Kasus manual", "Manual case")} ${i + 1}`, soilLab: so ? `${L("titik", "point")} ${so.name}` : `★ ${P.soil.name}` }; return { c, r: computeCase(P, ds, c) } })
    if (!res.find((x) => x.c.id === o.sel)) o.sel = res[0].c.id
    const grid = el("div", "pj-cases")
    res.forEach(({ c, r }, i) => {
      const a = el("button", "pj-case dz-in" + (c.id === o.sel ? " on" : "")); a.type = "button"; a.style.setProperty("--i", i)
      const top = el("div", "pj-case-top"); const icC = el("span", "pj-case-ic"); icC.append(ico(c.kind === "deep" ? "pile" : "found")); top.append(icC, el("b", null, c.title), el("span", "pj-tag" + (c.kind === "deep" ? " deep" : ""), c.kind === "deep" ? L("DALAM", "DEEP") : L("DANGKAL", "SHALLOW")))
      a.append(top)
      if (r.error) a.append(el("small", "pj-err", r.error))
      else { const ur = r.s / r.allow, v = el("div", "pj-case-v"); v.append(el("b", urClass(ur), `${nf(r.s, 1)} mm`), el("span", null, `/ ${nf(r.allow, 0)} mm`)); a.append(v, el("small", null, `si ${nf(r.si, 1)} · sc ${nf(r.sc, 1)} mm · ${c.soilLab}`)) }
      a.onclick = () => { o.sel = c.id; projSave(P); drawRes() }
      grid.append(a)
    })
    const it = res.find((x) => x.c.id === o.sel)
    resBox.append(card("s-mres", "🔬", L("Hasil kasus manual", "Manual case results"), `${res.length}`, [grid, ...(it ? settleBody(it.r, it.c.ds || ds, o, it.c.title, it.c.soilLab) : [])]))
    reveal(box)
  }
  drawCrit(); drawManual(); drawRes()
}

// ---------------------------------------------------------------- laporan: bab kasus manual (penurunan modul ada di bab modulnya)
export async function settleReport(P, lng) {
  const ds = soilDS(P), cases = await collectCases(P, lng)
  const results = cases.map((c) => ({ c, r: computeCase(P, ds, c) }))
  const man = results.filter((x) => x.c.src === "man")
  return { out: man.length ? buildManOut(P, ds, man) : null, results }
}
function buildManOut(P, ds, results) {
  const o = P.settle
  const sum = { title: L("Penurunan pondasi lain (kasus manual)", "Other foundations' settlement (manual cases)"), cols: [L("Pondasi", "Foundation"), L("Tipe", "Type"), "si (mm)", "sc (mm)", `${L("Total", "Total")} ${nf(o.life, 0)} ${L("th", "yr")} (mm)`, L("Izin (mm)", "Allow. (mm)"), "UR", "Status"],
    rows: results.map(({ c, r }) => (r.error ? [c.title, c.kind === "deep" ? L("dalam", "deep") : L("dangkal", "shallow"), "–", "–", "–", "–", "–", r.error] : { cells: [c.title, c.kind === "deep" ? L("dalam (tiang)", "deep (piles)") : L("dangkal", "shallow"), r.si, r.sc, r.s, r.allow, r.s / r.allow, r.s <= r.allow ? "OK" : "NOT OK"], cls: r.s <= r.allow ? "" : "bad" })),
    dec: [null, null, 1, 1, 1, 0, 3, null], align: ["l", "l", "r", "r", "r", "r", "r", "l"] }
  const checks = results.filter(({ r }) => !r.error).map(({ c, r }) => ({ grp: L("Penurunan", "Settlement"), item: `${c.title} — ${c.kind === "deep" ? L("kelompok tiang", "pile group") : L("pondasi dangkal", "shallow foundation")}`, ref: c.kind === "deep" ? "SNI 8460 §10 · Tomlinson" : "SNI 8460 §9 · Steinbrenner + Terzaghi", dem: r.s, cap: r.allow, unit: "mm", ur: r.s / r.allow, ok: r.s <= r.allow + 1e-9, d: 1, note: `si ${nf(r.si, 1)} + sc ${nf(r.sc, 1)} mm` }))
  const tables = [sum], drawings = [], steps = []
  results.filter(({ r }) => !r.error).forEach(({ c, r }) => { const d = settleDetail(r, c.ds || ds, o, c.title, c.soilLab); tables.push(...d.tables.map((t) => ({ ...t, title: `${c.title} · ${t.title}` }))); drawings.push(...d.drawings.map((x) => ({ ...x, cap: `${c.title} — ${x.cap}` }))); steps.push(...d.steps.map((x) => ({ ...x, h: `${c.title} · ${x.h}` }))) })
  return { title: sum.title, sub: `${results.length} ${L("kasus", "cases")} · ${L("umur", "life")} ${nf(o.life, 0)} ${L("th", "yr")}`, refs: "SNI 8460:2017 §9–10 · Steinbrenner · Terzaghi · Tomlinson", metrics: [], checks, kv: [], tables, drawings, steps, combos: [], cases: {}, notes: [] }
}
// ringkasan untuk beranda
export async function settleSummary(lng) {
  const P = projLoad(), ds = soilDS(P), cases = await collectCases(P, lng)
  const res = cases.map((c) => ({ c, r: computeCase(P, ds, c) })).filter((x) => !x.r.error)
  const worst = res.reduce((a, b) => (!a || b.r.s / b.r.allow > a.r.s / a.r.allow ? b : a), null)
  return { n: res.length, nBad: res.filter((x) => x.r.s > x.r.allow).length, worst: worst ? { title: worst.c.title, s: worst.r.s, allow: worst.r.allow, kind: worst.r.kind, href: worst.c.href || "#/desain" } : null }
}
