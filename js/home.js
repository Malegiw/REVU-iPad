import { ico, MOD_ICO } from "./icons.js"
import { badge } from "./fx.js"
import { soilSection, fdName } from "./section.js"
// Beranda YMD-CAL: penampang tanah proyek dengan pondasi berskala, lalu register yang mendahulukan kalkulator bermasalah (dihitung dari masukan tersimpan),
// masukan proyek, dan Alur Produksi Migas.
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }
const nf = (x, d = 1) => (x == null || !isFinite(x) ? "0" : Number(x).toFixed(d))
const link = (cls, txt, href) => { const a = el("a", cls, txt); a.href = href; return a }
const short = (m) => m.title.split(" (")[0]
const ratio = (m) => (m.error ? Infinity : m.gov ? m.gov.ur : 0)

export function mountHome(app, ctx) {
  const en = ctx.lang === "en", L = (id, e) => (en ? e : id)
  app.textContent = ""
  // ---- kepala: nama proyek, keadaannya dalam satu kalimat, dan dua tindakan
  const head = el("section", "hm-head"); head.setAttribute("aria-labelledby", "hm-title")
  const tx = el("div"), h1 = el("h1", null, L("Proyek", "Project")), lede = el("p", "hm-lede", L("Menghitung semua kalkulator dari masukan terakhir", "Running every calculator from your latest inputs")), cta = el("div", "hm-cta")
  h1.id = "hm-title"; lede.setAttribute("role", "status")
  tx.append(h1, lede); head.append(tx, cta); app.append(head)

  // ---- penampang tanah proyek
  const site = el("figure", "hm-site"), sect = el("div", "hm-sect"), capt = el("figcaption"), cells = el("dl", "hm-cells")
  site.append(sect, capt, cells); app.append(site)

  // ---- register kalkulator: yang bermasalah tampil dulu, yang memenuhi dilipat
  const reg = el("section", "hm-sec"), regH = el("div", "hm-sech"), regB = el("div")
  regH.append(el("h2", null, L("Register kalkulator", "Calculator register")))
  regB.append(skeleton()); reg.append(regH, regB); app.append(reg)

  // ---- masukan proyek (empat langkah)
  const wf = el("section", "hm-sec"), wfB = el("div")
  const wfH = el("div", "hm-sech"); wfH.append(el("h2", null, L("Langkah proyek", "Project steps")), el("span", "hm-meta", L("Isian tiap langkah dipakai semua kalkulator", "Every calculator uses what you enter in these steps")))
  wf.append(wfH, wfB); app.append(wf)

  // ---- alur migas
  const fl = link("hm-flow", null, "#/alur"), ft = el("div", "hm-flow-tx")
  ft.append(el("h2", null, L("Alur produksi migas", "Oil & gas production flow")),
    el("p", null, L("Dari sumur sampai gathering station: PFD, dua P&ID bergerak, 12 animasi alat dengan narasi suara, dan catatan sipil yang terhubung ke kalkulator tiap peralatan.",
      "From the well to the gathering station: PFD, two animated P&IDs, 12 equipment animations with voice narration, and civil notes linked to each equipment's calculator.")),
    el("span", "hm-go", L("Jelajahi alur", "Explore the flow")))
  const fig = el("div", "hm-flow-fig"), img = el("img", "hm-flow-img")
  img.alt = L("Ilustrasi alur produksi migas", "Oil & gas production flow illustration"); img.loading = "lazy"; img.width = 1200; img.height = 420
  img.src = `assets/hero_${ctx.dark ? "dark" : "cloud"}${en ? "_en" : ""}.svg`
  fig.append(img); fl.append(ft, fig); app.append(fl)

  // ---- pasang dan kaki
  const ins = el("details", "hm-install"), sm = el("summary"), ol = el("ol")
  sm.append(ico("download"), el("span", null, L("Pasang di iPad supaya jalan tanpa internet", "Install on the iPad to use it offline")))
  ;[L("Buka alamat ini di Safari sekali saat ada internet.", "Open this address in Safari once while online."), L("Ketuk Bagikan, lalu Tambah ke Layar Utama.", "Tap Share, then Add to Home Screen."),
    L("Buka dari ikon YMD-CAL: layar penuh dan jalan tanpa internet. Saat ada versi baru, ketuk Muat ulang.", "Open from the YMD-CAL icon: full screen and works offline. When a new version arrives, tap Reload.")].forEach((x) => ol.append(el("li", null, x)))
  ins.append(sm, ol)
  app.append(ins, el("p", "hm-foot", `© Yan Malegi Diardi. ${L("YMD-CAL adalah alat bantu desain; ikuti Design Basis dan kode yang berlaku.", "YMD-CAL is a design aid; follow the Design Basis and governing codes.")}`))

  // isi setelah halaman tampil (perhitungan semua modul sekitar 0,3 detik)
  setTimeout(async () => {
    let D, P, pj, core, soil
    try {
      const dm = await import("./desain_ui.js"); [pj, core, soil] = await Promise.all([import("./project.js"), import("./desain/core.js"), import("./desain/soil.js")])
      D = dm.dashboard(ctx.lang); P = pj.projLoad()
      const steps = pj.stepper("", P); steps.classList.add("on"); wfB.append(steps)
    } catch (e) {
      lede.textContent = L("Kalkulator gagal dihitung", "The calculators could not run"); regB.textContent = ""; site.remove()
      regB.append(el("div", "err", `${L("Register gagal dihitung", "Register could not be computed")}: ${e.message}`)); return
    }
    if (!app.isConnected) return
    const bad = D.mods.filter((m) => !m.ok).sort((a, b) => ratio(b) - ratio(a)), okM = D.mods.filter((m) => m.ok)
    const nChk = D.mods.reduce((a, m) => a + (m.nChk || 0), 0), nBad = D.mods.reduce((a, m) => a + (m.nBad || 0), 0)
    // kepala
    h1.textContent = D.project.name || L("Proyek tanpa nama", "Untitled project")
    const names = bad.slice(0, 3).map((m) => short(m).replace("Pondasi ", "").replace(" Foundation", "")), more = bad.length - names.length
    const list = names.length > 1 && !more ? `${names.slice(0, -1).join(", ")} ${L("dan", "and")} ${names[names.length - 1]}` : names.join(", ") + (more > 0 ? L(`, dan ${more} lagi`, `, and ${more} more`) : "")
    lede.textContent = bad.length ? L(`${bad.length} dari ${D.mods.length} kalkulator belum memenuhi: ${list}`, `${bad.length} of ${D.mods.length} calculators do not pass yet: ${list}`) : L(`Semua ${D.mods.length} kalkulator memenuhi`, `All ${D.mods.length} calculators pass`)
    cta.append(bad.length ? link("hm-btn pri", L(`Perbaiki ${names[0]}`, `Fix ${names[0]}`), "#/desain/" + bad[0].id + "/gagal") : link("hm-btn pri", L("Buka laporan proyek", "Open the project report"), "#/laporan"), link("hm-btn", L("Isi data tanah", "Enter soil data"), "#/tanah"))
    // penampang
    const ds = pj.soilDS(P), fd = D.mods.filter((m) => m.geo && !m.error), q = (kPa) => `${core.nf(core.toDisp("Q", kPa), core.units.sys === "si" ? 0 : 1)} ${core.uName("Q")}`
    const T = { L, en, type: soil.typeName, par: (l) => (l.coh ? `cu ${q(l.cu)}` : `φ ${core.nf(l.phi, 0)}°`) }
    let lastW = 0
    const draw = () => { const w = Math.max(Math.floor(sect.clientWidth), 720); if (w === lastW) return; lastW = w; sect.textContent = ""; sect.append(soilSection(ds, fd, w, T)); sect.style.minHeight = "0" }
    if (fd.length && ds.layers.length) {
      draw(); if (self.ResizeObserver) new ResizeObserver(draw).observe(sect)
      const failing = fd.filter((m) => !m.ok).map((m) => fdName(m, en))
      capt.textContent = L(`Penampang tanah ${ds.name}. Lebar dan kedalaman dasar pondasi sesuai skala; ketuk pondasi untuk membuka kalkulatornya.`, `Soil section at ${ds.name}. Foundation width and base depth are to scale; tap a foundation to open its calculator.`) + (failing.length ? " " + L(`Merah: ${failing.join(", ")} belum memenuhi.`, `Red: ${failing.join(", ")} not passing.`) : "")
    } else sect.remove()
    const sMax = D.mods.filter((m) => m.settle).reduce((a, m) => (!a || m.settle.s > a.settle.s ? m : a), null)
    const cell = (k, v) => { const d = el("div"); d.append(el("dt", null, k), el("dd", null, v)); cells.append(d); return d.lastChild }
    cell(L("Dokumen", "Document"), D.project.doc || L("belum diisi", "not set"))
    cell(L("Pemeriksaan OK", "Checks OK"), `${nChk - nBad} ${L("dari", "of")} ${nChk}`)
    if (sMax) cell(L("Penurunan terbesar", "Largest settlement"), `${nf(sMax.settle.s, 1)} ${L("dari izin", "of")} ${nf(sMax.settle.allow, 0)} mm`)
    cell(L("Kelas situs", "Site class"), `${D.ss.cls}, SDS ${nf(D.sp.SDS, 3)}`)
    cell(L("Angin", "Wind"), `${nf(D.site.V, 0)} m/s, ${L("eksposur", "exposure")} ${D.site.exp}`)
    // tiap nama kode utuh dalam satu baris ("ACI 318-19" tidak terpotong di tanda hubung)
    const code = D.codes.split(" · "); cell(L("Kode acuan", "Codes"), "").append(...code.flatMap((c, i) => [el("span", "hm-code", c + (i < code.length - 1 ? "," : "")), " "]))
    // register
    const rows = D.mods.map((m) => ({ ok: m.ok, ur: ratio(m), tr: row(m, L) }))
    const st = D.mods.filter((m) => m.settle), w = st.reduce((a, m) => (!a || m.settle.s / m.settle.allow > a.settle.s / a.settle.allow ? m : a), null)
    if (w) {
      const u = w.settle.s / w.settle.allow, ok = u <= 1, tr = el("tr", ok ? null : "bad"), deep = st.filter((m) => m.settle.kind === "deep").length
      tr.append(modCell("#/desain/" + w.id, "settle", L("Penurunan pondasi", "Foundation settlement"), `${st.length} ${L("pondasi", "foundations")}${deep ? `, ${deep} ${L("bertiang", "piled")}` : ""}`),
        stCell(ok, ok ? "OK" : L("Melebihi izin", "Over the limit"), "hm|settle"), urCell(u, `${nf(w.settle.s, 1)} / ${nf(w.settle.allow, 0)} mm`), el("td", "hm-gov", `${L("Terbesar terhadap izin", "Largest against its limit")}: ${short(w)}`))
      rows.push({ ok, ur: u, tr })
    }
    const fail = rows.filter((r) => !r.ok).sort((a, b) => b.ur - a.ur), pass = rows.filter((r) => r.ok)
    regB.textContent = ""
    regH.append(el("span", "hm-meta", fail.length ? L(`${fail.length} perlu diperbaiki, ${okM.length} kalkulator memenuhi`, `${fail.length} to fix, ${okM.length} calculators passing`) : L("Tidak ada yang perlu diperbaiki", "Nothing to fix")))
    if (fail.length) regB.append(table(fail.map((r) => r.tr), L))
    if (pass.length) {
      const d = el("details", "hm-pass"), s = el("summary"); d.open = !fail.length
      s.append(ico("check"), el("span", null, pass.length > okM.length ? L(`${okM.length} kalkulator dan penurunan pondasi memenuhi`, `${okM.length} calculators and foundation settlement pass`) : L(`${okM.length} kalkulator memenuhi`, `${okM.length} calculators pass`))); d.append(s, table(pass.map((r) => r.tr), L)); regB.append(d)
    }
  }, 60)
}

function skeleton() { const t = el("div", "pm-skel"); t.setAttribute("aria-hidden", "true"); t.append(el("i"), el("i"), el("i")); return t }
function table(trs, L) {
  const wrap = el("div", "hm-regwrap"), t = el("table", "hm-reg"), h = el("thead"), hr = el("tr"), b = el("tbody")
  ;[L("Kalkulator", "Calculator"), "Status", L("UR penentu", "Governing UR"), L("Pemeriksaan penentu", "Governing check")].forEach((x) => { const th = el("th", null, x); th.scope = "col"; hr.append(th) })
  h.append(hr); b.append(...trs); t.append(h, b); wrap.append(t); return wrap
}
function modCell(href, icon, title, sub) {
  const td = el("td", "hm-mod"), a = link("hm-mod-a", null, href), ic = el("span", "hm-ic"), tx = el("span", "hm-mod-tx")
  ic.append(ico(icon)); tx.append(el("b", null, title)); if (sub) { const s = el("small", null, sub); s.title = sub; tx.append(s) }
  a.append(ic, tx); td.append(a); return td
}
function stCell(ok, label, key) { const td = el("td", "hm-stc"); td.append(badge(el("span", "hm-pill"), ok ? "ok" : "bad", label, key)); return td }
function urCell(ur, label) {
  const td = el("td", "hm-urc"), cls = !isFinite(ur) || ur > 1 ? "bad" : ur > 0.9 ? "warn" : "ok"
  td.append(el("b", "hm-ur " + cls, label))
  const bar = el("span", "hm-bar"), f = el("i", cls); f.style.setProperty("--f", Math.min(isFinite(ur) ? ur : 1.2, 1.2) / 1.2)
  bar.append(f, el("em")); td.append(bar)
  return td
}
function row(m, L) {
  const tr = el("tr", m.ok ? null : "bad")
  tr.append(modCell("#/desain/" + m.id + (m.ok === false ? "/gagal" : ""), MOD_ICO[m.id], m.title, String(m.error || m.sub || "").replace(/ · /g, ", ")))
  if (m.error) { tr.append(stCell(false, L("Gagal dihitung", "Failed to compute"), "hm|" + m.id), el("td"), el("td")); return tr }
  tr.append(stCell(m.ok, m.ok ? "OK" : `${m.nBad} ${L("tidak OK", "not OK")}`, "hm|" + m.id),
    urCell(m.gov ? m.gov.ur : 0, m.gov ? (isFinite(m.gov.ur) ? m.gov.ur.toFixed(3) : "∞") : L("tidak ada", "none")),
    el("td", "hm-gov", (m.gov ? m.gov.item : L("tidak ada", "none")) + (m.nCmb ? `, ${m.nCmb} ${L("kombinasi", "combinations")}` : "")))
  return tr
}
