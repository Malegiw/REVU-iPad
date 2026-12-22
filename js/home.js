import { ico, MOD_ICO } from "./icons.js"
import { badge } from "./fx.js"
import { soilFigure } from "./figure_soil.js"
import { projLoad } from "./project.js"
import { typeName } from "./desain/soil.js"
import { lang } from "./desain/core.js"
// Beranda YMD-CAL: blok judul (seperti title block gambar kerja), alur proyek, register status semua kalkulator (dihitung dari masukan tersimpan), dan Alur Produksi Migas.
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }
const nf = (x, d = 1) => (x == null || !isFinite(x) ? "–" : Number(x).toFixed(d))
const link = (cls, txt, href, title) => { const a = el("a", cls, txt); a.href = href; if (title) a.title = title; return a }

export function mountHome(app, ctx) {
  const L = (id, en) => (ctx.lang === "en" ? en : id)
  app.textContent = ""
  // ---- blok judul: identitas + aksi di kiri, sel data proyek di kanan
  const tb = el("section", "hm-tb"); tb.setAttribute("aria-labelledby", "hm-title")
  const main = el("div", "hm-tb-main")
  const h1 = el("h1", "wm wm-xl", "YMD-CAL"); h1.id = "hm-title"
  main.append(h1, el("p", "hm-lede", L("Kalkulator desain pondasi dan sipil migas yang berjalan penuh di iPad tanpa internet.", "Oil & gas foundation and civil design calculator that runs entirely on the iPad, offline.")))
  const cta = el("div", "hm-cta")
  cta.append(link("hm-btn pri", L("Mulai dari data tanah", "Start with soil data"), "#/tanah"), link("hm-btn", L("Buka desain", "Open design"), "#/desain"))
  main.append(cta)
  // figur (js/figure_soil.js): penampang tanah titik acuan proyek + tiang rencana, kedalaman sesuai skala
  lang.cur = ctx.lang
  try { const P = projLoad(); main.append(soilFigure(P.soil, P.pile, { L, nf, typeName })); main.classList.add("has-fig") } catch (e) { console.warn("figur tanah", e) }
  const cells = el("dl", "hm-tb-cells")
  const cell = (k, v, cls) => { const d = el("div", "hm-cell" + (cls ? " " + cls : "")); d.append(el("dt", null, k), el("dd", null, v)); cells.append(d); return d }
  const CELLS = [["project", L("Proyek", "Project")], ["doc", L("Dokumen", "Document")], ["codes", L("Kode acuan", "Codes"), "wide"], ["site", L("Kelas situs", "Site class")], ["sds", "SDS"], ["wind", L("Angin", "Wind")], ["units", L("Satuan", "Units")]]
  const C = {}; CELLS.forEach(([k, lab, cls]) => { C[k] = cell(lab, "–", cls).lastChild })
  tb.append(main, cells)
  // yang perlu diperbaiki tampil lebih dulu, tepat di bawah blok judul (diisi setelah semua modul dihitung)
  const fix = el("section", "hm-fix"); fix.hidden = true; fix.setAttribute("aria-label", L("Perbaiki dulu", "Fix these first"))
  app.append(tb, fix)

  // ---- alur proyek (garis ukur bertitik per langkah)
  const wf = el("section", "hm-sec"); wf.setAttribute("aria-label", L("Alur proyek", "Project workflow"))
  const wfh = el("div", "hm-sech"); wfh.append(el("h2", null, L("Alur proyek", "Project workflow")), el("span", "hm-meta", L("Tanah, gempa, desain dengan penurunan, lalu laporan", "Soil, seismic, design with settlement, then report")))
  const wfBox = el("div", "hm-wf")
  wf.append(wfh, wfBox)
  app.append(wf)

  // ---- register kalkulator
  const reg = el("section", "hm-sec")
  const dh = el("div", "hm-sech"); dh.append(el("h2", null, L("Register kalkulator", "Calculator register")), el("span", "hm-meta", L("Dihitung dari masukan terakhir", "Computed from your latest inputs")))
  const stats = el("div", "hm-stats")
  for (let i = 0; i < 3; i++) stats.append(el("div", "hm-stat sk"))
  const tw = el("div", "hm-regwrap"), table = el("table", "hm-reg"), thead = el("thead"), tbody = el("tbody")
  const hr = el("tr")
  ;[L("Kalkulator", "Calculator"), L("Pondasi", "Foundation"), L("Status", "Status"), L("UR penentu", "Governing UR"), L("Pemeriksaan penentu", "Governing check"), L("Kombinasi", "Combinations")].forEach((t, i) => { const th = el("th", i === 3 || i === 5 ? "r" : null, t); th.scope = "col"; hr.append(th) })
  thead.append(hr); table.append(thead, tbody); tw.append(table)
  for (let i = 0; i < 6; i++) { const r = el("tr", "sk-row"); for (let j = 0; j < 6; j++) r.append(el("td", null, "")); tbody.append(r) }
  reg.append(dh, stats, tw)
  app.append(reg)

  // ---- alur migas
  const fl = el("a", "hm-flow"); fl.href = "#/alur"
  const ft = el("div", "hm-flow-tx")
  ft.append(el("h2", null, L("Alur Produksi Migas", "Oil & Gas Production Flow")),
    el("p", null, L("Dari sumur sampai gathering station: PFD, dua P&ID bergerak, 12 animasi alat dengan narasi suara, dan catatan sipil/struktur yang terhubung ke kalkulator desain tiap peralatan.",
      "From the well to the gathering station: PFD, two animated P&IDs, 12 equipment animations with voice narration, and civil/structural notes linked to each equipment's design calculator.")),
    el("span", "hm-go", L("Jelajahi alur", "Explore the flow")))
  const fig = el("div", "hm-flow-fig")
  const img = el("img", "hm-flow-img"); img.alt = L("Ilustrasi alur produksi migas", "Oil & gas production flow illustration"); img.loading = "lazy"; img.width = 1200; img.height = 420
  img.src = `assets/hero_${ctx.dark ? "dark" : "cloud"}${ctx.lang === "en" ? "_en" : ""}.svg`
  fig.append(img); fl.append(ft, fig)
  app.append(fl)

  // ---- pasang & kaki
  const ins = el("details", "hm-install")
  const sm = el("summary"); sm.append(ico("download"), el("span", null, L("Pasang di iPad (offline)", "Install on iPad (offline)")))
  ins.append(sm)
  const ol = el("ol")
  ;[L("Buka alamat ini di Safari sekali saat ada internet.", "Open this address in Safari once while online."), L("Ketuk Bagikan, lalu Tambah ke Layar Utama.", "Tap Share, then Add to Home Screen."),
    L("Buka dari ikon YMD-CAL: layar penuh dan jalan tanpa internet. Saat ada versi baru, ketuk Muat ulang.", "Open from the YMD-CAL icon: full screen and works offline. When a new version arrives, tap Reload.")].forEach((x) => ol.append(el("li", null, x)))
  ins.append(ol)
  app.append(ins, el("p", "hm-foot", `© Yan Malegi Diardi. ${L("YMD-CAL adalah alat bantu desain; ikuti Design Basis dan kode yang berlaku.", "YMD-CAL is a design aid; follow the Design Basis and governing codes.")}`))

  // isi register setelah halaman tampil (perhitungan semua modul ± 0,3 detik)
  setTimeout(async () => {
    let D
    try {
      const [dm, pj] = await Promise.all([import("./desain_ui.js"), import("./project.js")])
      D = dm.dashboard(ctx.lang)
      const steps = pj.stepper("", pj.projLoad()); steps.classList.add("on"); wfBox.append(steps)
    } catch (e) { tbody.textContent = ""; const r = el("tr"), td = el("td"); td.colSpan = 6; td.append(el("div", "err", L("Register gagal dihitung: ", "Register could not be computed: ") + e.message)); r.append(td); tbody.append(r); stats.textContent = ""; return }
    if (!app.isConnected) return
    // sel blok judul
    C.project.textContent = D.project.name || "–"; C.doc.textContent = D.project.doc || "–"; C.codes.textContent = D.codes.replace(/ · /g, ", ")
    C.site.textContent = D.ss.cls; C.sds.textContent = nf(D.sp.SDS, 3); C.wind.textContent = `${nf(D.site.V, 0)} m/s, ${L("eksposur", "exposure")} ${D.site.exp}`
    C.units.textContent = ({ t: "ton, t/m²", us: "kip, ft, in" })[D.units] || "kN, kPa"
    // angka ringkas
    const okMods = D.mods.filter((m) => m.ok).length, nChk = D.mods.reduce((a, m) => a + (m.nChk || 0), 0), nBad = D.mods.reduce((a, m) => a + (m.nBad || 0), 0)
    const sMax = D.mods.filter((m) => m.settle).reduce((a, m) => (!a || m.settle.s > a.settle.s ? m : a), null)
    stats.textContent = ""
    const stat = (lab, val, sub, cls) => { const c = el("div", "hm-stat " + (cls || "")); c.append(el("span", null, lab), el("b", null, val), el("small", null, sub)); return c }
    stats.append(stat(L("Kalkulator memenuhi", "Calculators passing"), `${okMods} / ${D.mods.length}`, okMods === D.mods.length ? L("semua pemeriksaan OK", "all checks OK") : `${D.mods.length - okMods} ${L("perlu diperbaiki", "need fixing")}`, okMods === D.mods.length ? "ok" : "bad"),
      stat(L("Pemeriksaan OK", "Checks OK"), `${nChk - nBad} / ${nChk}`, nBad ? `${nBad} ${L("tidak OK", "not OK")}` : L("tanpa kegagalan", "no failures"), nBad ? "bad" : "ok"),
      stat(L("Penurunan terbesar", "Largest settlement"), sMax ? `${nf(sMax.settle.s, 1)} mm` : "–", sMax ? `${sMax.title.split(" (")[0]}, ${L("izin", "limit")} ${nf(sMax.settle.allow, 0)} mm` : L("belum ada hasil", "no results yet"), sMax && sMax.settle.s > sMax.settle.allow ? "bad" : "ok"))
    // yang perlu diperbaiki lebih dulu: pemeriksaan penentunya, dan tautan langsung ke daftar pemeriksaan yang gagal
    const bad = D.mods.filter((m) => m.error || m.ok === false)
    fix.hidden = !bad.length
    if (bad.length) {
      const ul = el("ul")
      bad.sort((a, b) => (b.gov ? b.gov.ur : 99) - (a.gov ? a.gov.ur : 99)).forEach((m) => {
        const li = el("li"), a = el("a", "hm-fix-a"); a.href = "#/desain/" + m.id + "/gagal"
        const ic = el("span", "hm-ic"); ic.append(ico(MOD_ICO[m.id]))
        const tx = el("span", "hm-mod-tx"); tx.append(el("b", null, m.title), el("small", null, m.error || (m.gov ? m.gov.item : "")))
        a.append(ic, tx, el("span", "hm-fix-n", m.error ? L("Gagal dihitung", "Failed to compute") : `${m.nBad} ${L("tidak OK", "not OK")}`), el("span", "hm-fix-ur", m.gov ? `UR ${isFinite(m.gov.ur) ? m.gov.ur.toFixed(3) : "∞"}` : ""), ico("chevR"))
        li.append(a); ul.append(li)
      })
      fix.append(el("h3", null, L("Perbaiki dulu", "Fix these first")), ul)
    }
    tbody.textContent = ""
    D.mods.forEach((m) => tbody.append(row(m, L)))
    // baris penurunan (semua pondasi dari modul Desain)
    const st = D.mods.filter((m) => m.settle)
    const tr = el("tr"), w = st.reduce((a, m) => (!a || m.settle.s / m.settle.allow > a.settle.s / a.settle.allow ? m : a), null)
    const t0 = el("td", "hm-mod"); t0.append(modLink(w ? "#/desain/" + w.id : "#/desain", "settle", L("Penurunan Pondasi", "Foundation Settlement"), w ? `${st.length} ${L("pondasi", "foundations")}, ${st.filter((m) => m.settle.kind === "deep").length} ${L("bertiang", "piled")}` : L("Belum ada hasil penurunan.", "No settlement results yet.")))
    tr.append(t0, el("td", null, "–"))
    if (w) {
      const ok = w.settle.s <= w.settle.allow
      tr.append(stCell(ok, ok ? "OK" : L("melebihi izin", "exceeds limit"), "hm|settle"), urCell(w.settle.s / w.settle.allow, `${nf(w.settle.s, 1)} / ${nf(w.settle.allow, 0)} mm`), el("td", "hm-gov", `${L("Penentu", "Governing")}: ${w.title.split(" (")[0]}`), el("td", "r", "–"))
    } else for (let j = 0; j < 4; j++) tr.append(el("td", null, "–"))
    tbody.append(tr)
  }, 60)
}

function modLink(href, icon, title, sub) {
  const a = el("a", "hm-mod-a"); a.href = href
  const ic = el("span", "hm-ic"); ic.append(ico(icon))
  const tx = el("span", "hm-mod-tx"); tx.append(el("b", null, title)); if (sub) tx.append(el("small", null, sub))
  a.append(ic, tx); return a
}
function stCell(ok, label, key) { const td = el("td"); td.append(badge(el("span", "hm-pill"), ok ? "ok" : "bad", label, key)); return td }
function urCell(ur, label) {
  const td = el("td", "r hm-urc"), cls = !isFinite(ur) || ur > 1 ? "bad" : ur > 0.9 ? "warn" : "ok"
  td.append(el("b", "hm-ur " + cls, label))
  const bar = el("span", "hm-bar"), f = el("i", cls); f.style.setProperty("--f", Math.min(isFinite(ur) ? ur : 1.2, 1.2) / 1.2)
  bar.append(f, el("em")); td.append(bar)
  return td
}
function row(m, L) {
  const tr = el("tr" , m.ok === false ? "bad" : null)
  const t0 = el("td", "hm-mod"); t0.append(modLink("#/desain/" + m.id + (m.ok === false ? "/gagal" : ""), MOD_ICO[m.id], m.title, String(m.error || m.sub || "").replace(/ · /g, ", "))); tr.append(t0)
  if (m.error) { const td = el("td"); td.colSpan = 5; td.append(el("span", "hm-pill bad", L("Gagal dihitung", "Failed to compute"))); tr.append(td); return tr }
  tr.append(el("td", "hm-fd", m.fdType === "deep" ? L("Dalam, tiang", "Deep, piles") : m.fdType ? L("Dangkal", "Shallow") : "–"))
  tr.append(stCell(m.ok, m.ok ? "OK" : `${m.nBad} ${L("tidak OK", "not OK")}`, "hm|" + m.id))
  tr.append(urCell(m.gov ? m.gov.ur : 0, m.gov ? (isFinite(m.gov.ur) ? m.gov.ur.toFixed(3) : "∞") : "–"))
  tr.append(el("td", "hm-gov", m.gov ? m.gov.item : "–"), el("td", "r", String(m.nCmb)))
  return tr
}
