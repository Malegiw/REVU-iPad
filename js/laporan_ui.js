// Tab "Laporan": data proyek, status alur (Tanah → Gempa → Desain → Penurunan) dan laporan proyek gabungan PDF/Excel dengan bab:
// A. Data tanah, B. Parameter gempa, C. Ringkasan desain, D… modul desain terpilih, terakhir Penurunan. Hak cipta & cap waktu pada tiap halaman.
import { L, lang, nf, govern, AUTHOR, edLabel } from "./desain/core.js"
import { el, field, exportBar, reveal, tableView, fmtCheck, urClass } from "./desain/ui.js"
import { projLoad, projSave, soilDS, seisSite, stepper } from "./project.js"
import { siteClass, QA_METHOD } from "./desain/soil.js"
import { initUnits, hero, card, footer } from "./pj_ui.js"
import { revEditor } from "./desain/rows.js"
import { palette } from "./desain/draw.js"
import { ico, MOD_ICO } from "./icons.js"
import { W0, mtoKey, costRows } from "./desain/mto.js"
import { governBy, comboTxt, KSHORT } from "./desain/kombinasi.js"

const OPT = { mods: {}, detail: "full", img: true, soils: "used" }
export function mountLaporan(box, ctx) {
  lang.cur = ctx.lang
  initUnits()
  const P = projLoad()
  box.textContent = ""
  const infoBox = el("div"), stBox = el("div"), optBox = el("div"), expBox = el("div", "dz-expbox dz-in")
  box.append(stepper("laporan", P), hero(L("Langkah 4 · keluaran", "Step 4 · output"), L("Laporan Proyek", "Project Report"),
    L("Satu laporan untuk seluruh proyek, dari data tanah sampai penurunan, lengkap dengan lembar perhitungan tiap pondasi.",
      "One report for the whole project, from soil data to settlement, with the calculation sheets of every foundation."),
    [[L("Format", "Format"), "PDF, Excel"], [L("Cap waktu", "Timestamp"), L("saat ekspor", "at export")], [L("Hak cipta", "Copyright"), `© ${AUTHOR}`, true]]), infoBox, stBox, optBox, expBox, footer())
  // ---- data proyek
  const g = el("div", "dz-grid"), sv = () => projSave(P)
  const fRev = {}
  ;[["name", L("Nama proyek", "Project name")], ["client", L("Klien", "Client")], ["loc", L("Lokasi", "Location")], ["doc", L("No. dokumen", "Document no.")], ["rev", "Rev."], ["eng", L("Dihitung oleh", "Prepared by")], ["chk", L("Diperiksa oleh", "Checked by")], ["app", L("Disetujui oleh", "Approved by")]]
    .forEach(([k, lab]) => { const f = field({ k, lab, type: "txt", obj: P.info }, P.info, sv); if (k === "rev") fRev.box = f; g.append(f) })
  const rvb = el("div"); rvb.append(el("div", "dz-sub", L("Riwayat revisi", "Revision history")), revEditor(P.info, sv, (r) => { const i = fRev.box && fRev.box.querySelector("input"); if (i) i.value = r }))
  infoBox.append(card("r-info", "📁", L("Data proyek (kepala laporan)", "Project data (report header)"), P.info.name || "", [g, rvb]))
  let built = null
  const state = el("div", "pj-flow"); stBox.append(card("r-flow", "🧭", L("Status alur proyek", "Project workflow status"), null, state))
  state.append(el("p", "hint", L("Menghitung semua modul…", "Computing all modules…")))
  setTimeout(async () => {
    built = await collect(P, ctx.lang)
    if (!box.isConnected) return
    drawStatus(); drawOpts()
    exportBar(expBox, () => compose(P, built), { project: P.info })
    const pk = el("button", "sv-b pj-pack"); pk.type = "button"; pk.append(ico("save"), el("span", null, L("Simpanan & paket proyek", "Saves & project pack")))
    pk.onclick = () => import("./desain_ui.js").then((d) => d.openSaves(ctx.lang))
    const pw = el("div", "pj-packrow"); pw.append(pk, el("span", "dz-note", L("Kirim seluruh proyek dalam satu file, atau bandingkan dua simpanan.", "Send the whole project in one file, or compare two saves."))); expBox.append(pw)
    reveal(box)
  }, 30)
  function drawStatus() {
    state.textContent = ""
    const { soil, seis, mods, settle } = built
    const row = (n, ic, t, sub, ok, href) => { const a = el("a", "pj-frow dz-in " + (ok === true ? "ok" : ok === false ? "bad" : "")); a.href = href; const icw = el("span", "pj-ic"); icw.append(ico(ic)); a.append(el("span", "pj-n", n), icw); const x = el("span", "pj-tx"); x.append(el("b", null, t), el("small", null, sub)); a.append(x, (() => { const st = el("span", "pj-st"); if (ok == null) st.textContent = "–"; else st.append(ico(ok ? "tick" : "warn")); return st })()); return a }
    const sc = soil.sc
    const tpl = P.soils.filter((x) => x.tpl && soil.used.has(x.id))
    state.append(row("1", "🧱", L("Data tanah", "Soil data"), `${P.soils.length > 1 ? `${P.soils.length} ${L("titik", "points")} (${soil.used.size} ${L("dipakai", "used")}) · ★ ` : ""}${P.soil.name} · ${P.soil.test === "cpt" ? "CPT" : "N-SPT"} · ${soil.ds.layers.length} ${L("lapis", "layers")} · ${L("kelas situs", "site class")} ${sc.cls} · qa: ${QA_METHOD()[P.bear.method]}${tpl.length ? ` · ⚠︎ ${L("data contoh", "sample data")}: ${tpl.map((x) => x.name).join(", ")}` : ""}`, !tpl.length, "#/tanah"))
    state.append(row("2", "🌐", L("Parameter gempa", "Seismic parameters"), `SDS ${nf(seis.sp.SDS, 3)} · SD1 ${nf(seis.sp.SD1, 3)} · ${L("kelas", "class")} ${seis.cls} · KDS ${seis.SDC}`, true, "#/gempa"))
    const okN = mods.filter((m) => m.out && m.out.checks.every((c) => c.ok || c.info)).length
    const sb = settle.results.filter((x) => !x.r.error), bad = sb.filter((x) => x.r.s > x.r.allow).length
    const worst = sb.reduce((a, b) => (!a || b.r.s / b.r.allow > a.r.s / a.r.allow ? b : a), null)
    state.append(row("3", "🏗️", L("Desain pondasi & penurunan", "Foundation design & settlement"), `${okN}/${mods.length} ${L("kalkulator memenuhi", "calculators passing")}${worst ? `. ${L("Penurunan paling dekat ke batas", "Settlement closest to its limit")}: ${nf(worst.r.s, 1)} mm (${worst.c.title.split(" (")[0]})` : ""}`, okN === mods.length && !bad, "#/desain"))
    // kalkulator yang gagal: satu baris masing-masing, langsung ke pemeriksaannya
    mods.filter((m) => !m.out || m.out.checks.some((c) => !c.ok && !c.info)).forEach((m) => {
      const n = m.out ? m.out.checks.filter((c) => !c.ok && !c.info).length : 0
      const a = row("", MOD_ICO[m.m.id], short(m.m.title()), n ? `${n} ${L("pemeriksaan tidak OK", "checks not OK")}` : L("Gagal dihitung", "Failed to compute"), false, "#/desain/" + m.m.id + "/gagal")
      a.classList.add("sub"); state.append(a)
    })
  }
  function drawOpts() {
    optBox.textContent = ""
    const g2 = el("div", "dz-grid")
    g2.append(field({ k: "detail", type: "seg", lab: L("Isi bab desain", "Design chapter content"), opts: { full: L("Lengkap (lembar hitung, tabel, gambar)", "Full (calc sheets, tables, figures)"), sum: L("Ringkas (ringkasan & pemeriksaan)", "Summary (key results & checks)") }, obj: OPT, wide: true }, OPT, () => drawOpts()),
      field({ k: "img", type: "chk", lab: L("Sertakan gambar", "Include figures"), obj: OPT }, OPT, () => {}),
      ...(P.soils.length > 1 ? [field({ k: "soils", type: "seg", lab: L("Titik tanah di laporan", "Soil points in the report"), opts: { used: L(`Yang dipakai (${built.soil.used.size})`, `Used (${built.soil.used.size})`), all: L(`Semua titik (${P.soils.length})`, `All points (${P.soils.length})`) }, obj: OPT, wide: true }, OPT, () => drawOpts())] : []))
    const list = el("div", "pj-modsel")
    built.mods.forEach(({ m, out, error }) => {
      if (OPT.mods[m.id] == null) OPT.mods[m.id] = true
      const lb = el("label", "pj-chk"), c = el("input"); c.type = "checkbox"; c.checked = !!OPT.mods[m.id] && !error; c.disabled = !!error
      c.onchange = () => { OPT.mods[m.id] = c.checked }
      const ok = out && out.checks.every((k) => k.ok || k.info)
      const icm = el("span", "pj-chk-ic"); icm.append(ico(MOD_ICO[m.id])); lb.append(c, icm, el("span", null, m.title()), el("small", ok ? "uok" : "ubad", error ? error : ok ? "OK" : L("tidak OK", "not OK")))
      list.append(lb)
    })
    optBox.append(card("r-opt", "🧾", L("Isi laporan", "Report content"), null, [g2, el("div", "dz-sub", L("Modul desain yang disertakan", "Design modules to include")), list]))
  }
}

async function collect(P, lng) {
  const [T, G, D, S] = await Promise.all([import("./tanah_ui.js"), import("./gempa_ui.js"), import("./desain_ui.js"), import("./penurunan_ui.js")])
  const B = await import("./bank_ui.js")
  const ds = soilDS(P)
  const run = D.runAll(lng, { P })
  // titik yang dipakai: titik acuan ★ + titik pilihan modul Desain + titik kasus manual penurunan
  const u = B.usage(P), used = new Set([P.soilRef, ...u.keys()])
  const pts = P.soils.map((so) => ({ so, users: u.get(so.id) || [], out: so === P.soil ? T.soilReport(P) : T.soilReport(P, so) }))
  const bank = P.soils.length > 1 ? { table: B.bankTable(P), plan: B.hasPlan(P) ? (m) => B.planDraw(P, palette(m)) : null, overlay: (m) => B.overlayDraw(P, palette(m)) } : null
  return { soil: { ds, sc: siteClass(ds), out: pts.find((x) => x.so === P.soil).out, pts, used, bank }, seis: { ...seisSite(P), out: G.seisReport(P) }, mods: run.mods, mtoW: { ...W0, ...(run.S.mto || {}) }, mtoC: run.S.cost || null, settle: await S.settleReport(P, lng) }
}
const short = (t) => t.split(" (")[0].replace("Pondasi ", "").replace(" Foundation", "")
function summaryOf(o) {
  return { ...o, kv: [{ title: L("Ringkasan hasil", "Key results"), rows: o.metrics.map((m) => [m.lab, typeof m.val === "number" ? nf(m.val, m.d ?? 1) : m.val, m.unit || ""]) }, ...o.kv.slice(0, 1)], tables: [], steps: [], notes: [], drawings: (o.drawings || []).slice(0, 1) }
}
function compose(P, B) {
  const mods = B.mods.filter(({ m, out }) => out && OPT.mods[m.id] !== false)
  const gTxt = (out, k) => { const G = governBy(out.checks, out.combos)[k]; if (!G.g) return "–"; const ct = comboTxt(G.g, out.combos, false); return `${G.g.item} · UR ${fmtCheck(G.g).urTxt}${ct ? " · " + ct : ""}` }
  const sum = { title: L("Ringkasan desain pondasi — penentu tak terfaktor (ASD) & terfaktor (LRFD)", "Foundation design summary — governing unfactored (ASD) & factored (LRFD)"), cols: [L("Modul", "Module"), L("Tipe pondasi", "Foundation type"), L("Pemeriksaan", "Checks"), L("Penentu tak terfaktor (ASD / layan)", "Governing unfactored (ASD / service)"), L("Penentu terfaktor (LRFD / kuat)", "Governing factored (LRFD / strength)"), L("Penurunan", "Settlement"), "Status"],
    rows: mods.map(({ m, out }) => { const bad = out.checks.filter((c) => !c.ok && !c.info).length, n = out.checks.filter((c) => !c.info).length
      return { cells: [short(m.title()), out.fdType === "deep" ? L("Dalam (tiang)", "Deep (piles)") : out.fdType ? L("Dangkal", "Shallow") : L("Saluran terbuka", "Open channel"), `${n - bad}/${n}`, gTxt(out, "ASD"), gTxt(out, "LRFD"), out.settle && out.settle.s != null ? `${nf(out.settle.s, 1)} / ${nf(out.settle.allow, 0)} mm` : "–", bad ? "NOT OK" : "OK"], cls: bad ? "bad" : "" } }),
    align: ["l", "l", "r", "l", "l", "r", "l"], note: L("Penentu = pemeriksaan dengan UR terbesar pada jenis kriterianya, beserta kode kombinasinya (A… tak terfaktor, U… terfaktor). Rumus tiap kombinasi ada di bab modul (Rincian kombinasi).", "Governing = check with the largest UR in its criteria type, with its combination code (A… unfactored, U… factored). Each combination formula is in the module chapter (Combination breakdown).") }
  const sumOut = { title: "", metrics: [], checks: [], kv: [], tables: [sum], steps: [], notes: [], drawings: [] }
  // bab data tanah: ringkasan bank (bila > 1 titik) + lembar data tiap titik (yang dipakai / semua)
  const pts = B.soil.pts.filter((x) => OPT.soils === "all" || B.soil.used.has(x.so.id)), multi = P.soils.length > 1
  const ptSub = (x) => `${x.out.sub}${x.so.id === P.soilRef ? ` · ★ ${L("titik acuan", "reference point")}` : ""}${x.users.length ? ` · ${L("dipakai", "used by")}: ${x.users.join(", ")}` : ""}${x.so.tpl ? ` · ⚠︎ ${L("data contoh, belum diisi", "sample data, not entered yet")}` : ""}`
  const bankOut = B.soil.bank ? { title: "", metrics: [], checks: [], kv: [], tables: [B.soil.bank.table], steps: [], notes: [], drawings: [...(B.soil.bank.plan ? [{ make: B.soil.bank.plan, cap: L("Denah titik penyelidikan", "Investigation point plan"), maxH: 360 }] : []), { make: B.soil.bank.overlay, cap: L("Perbandingan N60 (bor) dan qc (sondir) semua titik", "N60 (boreholes) and qc (CPT) of all points"), maxH: 340 }] } : null
  const soilCh = [...(bankOut ? [{ title: L("Bank Data Tanah — Ringkasan Titik", "Soil Data Bank — Points Summary"), sub: L(`${P.soils.length} titik penyelidikan · titik acuan ★ ${P.soil.name}`, `${P.soils.length} investigation points · reference point ★ ${P.soil.name}`), out: bankOut, noImg: !OPT.img }] : []),
    ...pts.map((x) => ({ title: multi ? `${L("Data Tanah", "Soil Data")} — ${x.so.name}` : L("Data Tanah", "Soil Data"), sub: ptSub(x), out: x.out, noImg: !OPT.img }))]
  // MTO proyek: gabungan item semua modul yang disertakan + tabel per modul
  const W = B.mtoW || W0, withM = mods.filter(({ out }) => out.mto && out.mto.items.length)
  const mtoAgg = { items: withM.flatMap(({ m, out }) => out.mto.items.map((it) => ({ ...it, per: it.item, item: `${short(m.title())} · ${it.item}` }))), notes: withM.length ? [withM[0].out.mto.notes[0]] : [] }
  const kOf = withM.map(({ m, out }) => ({ nm: short(m.title()), k: mtoKey(out.mto, W) })), kT = kOf.reduce((a, { k }) => { for (const x in k) a[x] = (a[x] || 0) + k[x]; return a }, {})
  const perMod = { title: L("MTO per modul (termasuk susut)", "MTO per module (incl. waste)"), cols: [L("Modul", "Module"), L("Beton m³", "Concrete m³"), L("Tulangan kg", "Rebar kg"), L("Baja kg", "Steel kg"), L("Las m", "Welds m"), L("Galian m³", "Excavation m³")],
    rows: kOf.map(({ nm, k }) => [nm, k.conc, k.rebar, k.steel, k.weld, k.exc]).concat(kOf.length > 1 ? [{ cells: [L("TOTAL PROYEK", "PROJECT TOTAL"), kT.conc, kT.rebar, kT.steel, kT.weld, kT.exc], cls: "tot" }] : []), dec: [null, 2, 0, 0, 1, 1], align: ["l", "r", "r", "r", "r", "r"] }
  // biaya per modul (bila ada harga satuan): jumlah sebelum overhead & PPN, lalu total proyek seperti tabel BOQ berharga
  const C = B.mtoC, cost = withM.map(({ out }) => costRows(out.mto, W, C)), cAll = costRows(mtoAgg, W, C)
  if (cAll && cAll.total > 0) {
    perMod.cols.push(`${L("Biaya", "Cost")} (${C.cur})`); perMod.dec.push("g0"); perMod.align.push("r")
    perMod.rows.forEach((r, i) => { if (r.cells) r.cells.push(Math.round(cAll.sub)); else r.push(Math.round(cost[i] ? cost[i].sub : 0)) })
    perMod.note = L("Biaya per modul = jumlah volume × harga satuan, sebelum overhead & PPN (lihat tabel Estimasi biaya).", "Cost per module = quantity × unit rate, before overhead & VAT (see the Cost estimate table).")
  }
  const mtoOut = { title: "", metrics: [], checks: [], kv: [], tables: [], steps: [], notes: [], drawings: [], mto: mtoAgg, mtoW: W, mtoC: C, mtoExtra: [perMod] }
  const chapters = [
    ...soilCh,
    { title: L("Parameter Gempa", "Seismic Parameters"), sub: B.seis.out.sub, out: B.seis.out, noImg: !OPT.img },
    { title: L("Ringkasan Desain Pondasi", "Foundation Design Summary"), sub: L("Status semua modul desain yang disertakan", "Status of all included design modules"), out: sumOut, noImg: true },
    ...mods.map(({ m, out }) => ({ title: out.title, sub: out.sub, out: OPT.detail === "sum" ? summaryOf(out) : out, noImg: !OPT.img })),
    ...(withM.length ? [{ title: L("Material Take-Off (MTO) Proyek", "Project Material Take-Off (MTO)"), sub: L(`Gabungan ${withM.length} modul desain · susut beton ${W.c}% · tulangan ${W.r}% · baja ${W.s}% · las ${W.w}%`, `${withM.length} design modules combined · waste concrete ${W.c}% · rebar ${W.r}% · steel ${W.s}% · welds ${W.w}%`), out: mtoOut, noImg: true }] : []),
    ...(B.settle.out ? [{ title: B.settle.out.title, sub: B.settle.out.sub, out: B.settle.out, noImg: !OPT.img }] : []),        // penurunan modul ada di bab modulnya (langkah terakhir)
  ]
  const allChecks = mods.flatMap(({ m, out }) => out.checks.map((c) => ({ ...c, grp: `${short(m.title())} · ${c.grp}` })))
  const ok = allChecks.every((c) => c.ok || c.info)
  const g = govern(allChecks)
  return {
    file: "Laporan_Proyek", suite: L("LAPORAN PROYEK", "PROJECT REPORT"), title: `${L("Laporan Proyek", "Project Report")} — ${P.info.name || "Project"}`, sub: `${L("Data tanah", "Soil")} ${multi ? `${P.soils.length} ${L("titik", "points")} · ★ ` : ""}${P.soil.name} · ${L("kelas situs", "site class")} ${B.seis.cls} · SDS ${nf(B.seis.sp.SDS, 3)} · ${mods.length} ${L("modul desain", "design modules")} · ${L("penurunan", "settlement")} ${B.settle.results.length} ${L("pondasi", "foundations")}`,
    refs: edLabel("SNI 8460:2017 · SNI 1726:2019 · SNI 1727:2020 · SNI 2847:2019 · AISC 360-16 · API 650 · API RP 2GEO · ACI 351.3R · PIP · IEEE 980 · IEEE 693"),
    metrics: [{ lab: L("Kelas situs / SDS", "Site class / SDS"), val: `${B.seis.cls} / ${nf(B.seis.sp.SDS, 3)}` }, { lab: L("Modul memenuhi", "Modules passing"), val: `${mods.filter(({ out }) => out.checks.every((c) => c.ok || c.info)).length} / ${mods.length}` }, { lab: L("Pemeriksaan", "Checks"), val: String(allChecks.filter((c) => !c.info).length) }, { lab: L("Penurunan terbesar", "Largest settlement"), val: (() => { const x = B.settle.results.filter((r) => !r.r.error).reduce((a, b) => (!a || b.r.s > a.r.s ? b : a), null); return x ? `${nf(x.r.s, 1)} mm` : "–" })() }],
    checks: allChecks, banner: allChecks.length ? null : undefined, govTxt: "",
    kv: [{ title: L("Proyek", "Project"), rows: [[L("Nama", "Name"), P.info.name], [L("Klien", "Client"), P.info.client || "–"], [L("Lokasi", "Location"), P.info.loc || "–"], [L("No. dokumen", "Doc no."), P.info.doc || "–"], ["Rev.", P.info.rev || "–"], [L("Dihitung", "Prepared"), P.info.eng || "–"], [L("Diperiksa", "Checked"), P.info.chk || "–"], [L("Disetujui", "Approved"), P.info.app || "–"]] },
      ...pts.flatMap((x) => x.out.kv.map((k) => (multi ? { ...k, title: `${x.so.name} · ${k.title}` } : k))), ...B.seis.out.kv],
    tables: [...(bankOut ? bankOut.tables : []), ...pts.flatMap((x) => x.out.tables.map((t) => (multi ? { ...t, title: `${x.so.name} · ${t.title}` } : t))), ...B.seis.out.tables, sum, ...(B.settle.out ? B.settle.out.tables : [])],
    steps: [...pts.flatMap((x) => x.out.steps.map((t) => (multi ? { ...t, h: `${x.so.name} · ${t.h}` } : t))), ...B.seis.out.steps, ...mods.flatMap(({ out }) => out.steps || [])],
    notes: [L("Laporan ini disusun otomatis dari data proyek (tab Tanah, Gempa, Desain — penurunan dihitung di akhir tiap modul) pada saat ekspor. Verifikasi oleh engineer yang berwenang tetap diperlukan.", "This report is compiled automatically from the project data (Soil, Seismic, Design, Settlement tabs) at export time. Verification by a responsible engineer is still required.")],
    drawings: [], chapters, combos: [], cases: {}, ok, g, mto: mtoAgg, mtoW: W, mtoC: C, mtoExtra: [perMod],
    cmbTables: mods.flatMap(({ m, out }) => (out.cmbTables || []).map((t) => ({ ...t, kind: undefined, title: `${short(m.title())} · ${t.title}` }))),
  }
}
