// Pilihan tipe pondasi untuk modul peralatan (tangki, vessel, dinamis, trafo): DANGKAL (telapak/mat, qa dari data tanah N-SPT/CPT/Vesic atau
// manual) atau DALAM (kelompok tiang di bawah telapak yang menjadi pile cap). Untuk tiang: tata letak otomatis, kapasitas aksial dari tab Tanah
// (α/β, N-SPT, CPT), efisiensi kelompok, lateral (Broms umum + Winkler kepala jepit), struktur tiang (AISC 360 pipa / SNI 2847 bor), pons tiang
// pada cap, pelat tangki di atas tiang, kekakuan tiang (indikatif) untuk pondasi mesin, dan penurunan kelompok (rakit ekuivalen + pemendekan elastis).
import { L, chk, nf, toDisp, uName, barA, GAMMA_C, clamp, govern, esc } from "./core.js"
import { pileAxial, pileLayers, settleGroup, settleShallow, shallowQa, AXIAL_METHOD, QA_METHOD, soilBlocks, nsfModel, fillName, layerAt } from "./soil.js"
import { winkler, bromsGeneral, nhAuto, profile, pmGroup, convLab, topZone, axialHelical } from "./pile.js"
import { pipeCapacity, h1, E_STEEL } from "./steel.js"
import { pmCapacity, circlePoly, barsOnCircle, vcTwo, vcOne, asFlex, pickBars, phiMn, rhoTS, manBars, manChecks } from "./rc.js"
import { inside, planPoly, weights, resultant, pileGroup, pileReact, analyzeFooting, pedPoly } from "./footing.js"
import { root, T, R as Rect, dim, palette, PX, lim, scaled } from "./draw.js"
import { projLoad, projSave, soilDS, soilDSOf, soilCopy, modSoil, ptLabel, addSoil } from "../project.js"
import { sv, el } from "./ui.js"
import { soilEditor } from "../soil_ui.js"
import { siteClass } from "./soil.js"

// pSrc: "proj" = tiang rencana dari tab Tanah (acuan kapasitas) | "own" = diatur di modul; pLay: "auto" = jumlah tiang & ukuran cap dari kebutuhan
// beban | "grid" = tata letak manual (s, ce) di telapak yang diisi; psD/pceD: jarak tiang & tepi dalam kelipatan D; tAuto: tebal cap/pelat dari geser & pons
export const DEEP0 = { rbMan: "auto", bxD: 16, bxS: 200, byD: 16, byS: 200, txD: 16, txS: 0, tyD: 16, tyS: 0, soilSrc: "project", soilPt: "", soilOwn: null, fdType: "shallow", qaSrc: "soil", fSize: "auto", pSrc: "proj", pLay: "auto", psD: 3, pceD: 1, psMax: 0, tAuto: true,
  pk: "pipe", pD: 406.4, pt: 12.7, popen: true, pFy: 310, pL: 18, pmeth: "api", psx: 1.25, pce: 0.5,
  pfc: 30, pn: 8, pdb: 19, pfsC: 2.5, pfsT: 3.0, pfsL: 2.5, pyAllow: 12, sAllow: 0, pHel: [300, 350, 400], pKt: 23, pTq: 0, pPlate: 0, pBrk: 250 }
const BAR = { 13: "D13", 16: "D16", 19: "D19", 22: "D22", 25: "D25", 29: "D29", 32: "D32" }
export const isDeep = (s) => s.fdType === "deep"
// tiang helical (ulir baja): shaft pipa + pelat helix; kapasitas aksial metode tahanan helix individual (Perko 2009 / ICC-ES AC358)
export const isHel = (s) => s.pk === "helical"
export const helM = (s) => (Array.isArray(s.pHel) && s.pHel.length ? s.pHel : [300, 350, 400]).map((v) => Math.max(+v || 0, 0) / 1000).filter((v) => v > 0)
// diameter acuan jarak & tepi: helix terbesar (tiang helical) atau diameter tiang
export const pileDeff = (s) => (isHel(s) ? Math.max(...helM(s), s.pD / 1000) : s.pD / 1000)
export const axMeth = (s) => (isHel(s) ? L("Tahanan helix individual (Perko / AC358)", "Individual helix bearing (Perko / AC358)") : AXIAL_METHOD()[s.pmeth])
export function pileName(s, short) {
  if (s.pk === "bored") return short ? `${L("bor", "bored")} Ø${nf(s.pD, 0)}` : `${L("Bor beton", "Bored")} Ø${nf(s.pD, 0)} mm, fc' ${s.pfc} MPa, ${Math.round(s.pn)} D${s.pdb}`
  if (isHel(s)) return short ? `helical Ø${nf(s.pD, 1)} · helix ${helM(s).map((v) => nf(v * 1000, 0)).join("/")}` : `Helical ${L("shaft", "shaft")} Ø${nf(s.pD, 1)} × ${nf(s.pt, 1)} mm, Fy ${s.pFy} MPa, helix ${helM(s).map((v) => nf(v * 1000, 0)).join(" / ")} mm`
  return short ? `${L("pipa", "pipe")} Ø${nf(s.pD, 0)}` : `${L("Pipa baja", "Steel pipe")} Ø${nf(s.pD, 1)} × ${nf(s.pt, 1)} mm, Fy ${s.pFy} MPa, ${s.popen ? L("ujung terbuka", "open end") : L("ujung tertutup", "closed end")}`
}
// ---------------------------------------------------------------- formulir penulangan: otomatis (hasil desain) atau manual (diameter & jarak per lapis);
// saat beralih ke manual, isian diisi dari hasil otomatis terakhir (st.rbAuto) supaya cukup mengubah yang perlu
const RBB = { 10: "D10", 13: "D13", 16: "D16", 19: "D19", 22: "D22", 25: "D25", 29: "D29", 32: "D32" }
export const RB0 = { rbMan: "auto", bxD: 16, bxS: 200, byD: 16, byS: 200, txD: 16, txS: 0, tyD: 16, tyS: 0 }
export function rebarFields(o = {}) {
  const rows = o.rows || [["bx", L("Bawah arah X", "Bottom X")], ["by", L("Bawah arah Y", "Bottom Y")], ["tx", L("Atas arah X", "Top X")], ["ty", L("Atas arah Y", "Top Y")]]
  const on = (x) => !o.show || o.show(x), man = (x) => on(x) && x.rbMan === "man"
  return [
    { k: "rbMan", type: "seg", lab: o.lab || L("Penulangan", "Reinforcement"), opts: { auto: L("Otomatis (hasil desain)", "Automatic (design result)"), man: L("Manual — isi diameter & jarak sendiri", "Manual — enter bar size & spacing") }, wide: true, show: on,
      help: L("Manual: isian awal = hasil otomatis terakhir; ubah yang perlu (mis. D19-450 → D19-200). Lentur, geser, As,min & jarak maks dicek ulang dengan tulangan ini.", "Manual: prefilled with the last automatic result; change what you need (e.g. D19-450 → D19-200). Flexure, shear, As,min & max spacing are rechecked with these bars."),
      on: (st, v) => { if (v === "man" && st.rbAuto) rows.forEach(([k]) => { const b = st.rbAuto[k]; if (b) { st[k + "D"] = b.db; st[k + "S"] = b.s } else if (k[0] === "t") st[k + "S"] = 0 }) } },
    ...rows.flatMap(([k, lab]) => [
      { k: k + "D", type: "sel", lab: `${lab} — ${L("diameter", "bar size")}`, opts: RBB, show: man },
      { k: k + "S", lab: `${lab} — ${L("jarak s", "spacing s")}${k[0] === "t" && !o.topReq ? L(" (0 = tanpa)", " (0 = none)") : ""}`, u: "mm", lo: k[0] === "t" && !o.topReq ? 0 : 50, hi: 600, show: man, struct: true },
    ]),
  ]
}
export const rbOf = (rf) => { const f = (b) => (b ? { db: b.db, s: b.s } : null); return rf ? { bx: f(rf.x && rf.x.bot), by: f(rf.y && rf.y.bot), tx: f(rf.x && rf.x.top), ty: f(rf.y && rf.y.top) } : null }

// ---------------------------------------------------------------- formulir bersama: sumber data tanah
// "project" = bank data tanah tab Tanah: soilPt = id titik (BH-1…, S-1…), "" = titik acuan proyek ★ | "own" = data tanah diisi di modul ini.
// Titik / data modul dipakai untuk qa, kapasitas tiang, gesekan negatif, penurunan, dan kelas situs otomatis modul tersebut.
const ownOn = (x) => x.soilSrc === "own", bankOn = (x) => x.soilSrc !== "own" && x.soilSrc !== "manual"
export const SOIL_SRC = () => ({ project: L("Bank data tanah (tab Tanah)", "Soil data bank (Soil tab)"), own: L("Isi di modul ini", "Enter in this module") })
export function soilSection(s) {
  return { id: "soil", icon: "🧱", t: L("Data tanah", "Soil data"), badge: soilBadge(s), fields: soilFields() }
}
export function soilBadge(s) {
  if (ownOn(s)) return L("DATA MODUL", "MODULE DATA")
  if (s.soilSrc === "manual") return "MANUAL"
  try { const ms = modSoil(s, projLoad()); return (ms.kind === "pt" ? ms.so.name : "★ " + ms.so.name).toUpperCase() } catch (e) { return L("TAB TANAH", "SOIL TAB") }
}
// pilihan titik: titik acuan ★ (mengikuti acuan proyek) + semua titik bank
export function ptOpts(P) {
  const o = { "": L(`★ Titik acuan proyek — ${P.soil.name}`, `★ Project reference point — ${P.soil.name}`) }
  for (const so of P.soils) o[so.id] = ptLabel(so) + (so.id === P.soilRef ? " ★" : "")
  return o
}
export function soilFields(o = {}) {
  return [
    { k: "soilSrc", type: "seg", lab: L("Sumber data tanah", "Soil data source"), opts: { ...SOIL_SRC(), ...(o.extra || {}) }, wide: true, on: (st, v) => { if (v === "own" && !(st.soilOwn && st.soilOwn.layers)) st.soilOwn = soilCopy(null, st.soilPt) } },
    { k: "soilPt", type: "sel", lab: L("Titik bor / sondir yang dipakai", "Borehole / CPT point used"), opts: ptOpts(projLoad()), show: bankOn, wide: true,
      help: L("Daftar titik dari tab Tanah. ★ = titik acuan proyek (ikut bila acuan diganti).", "Points from the Soil tab. ★ = project reference point (follows when the reference changes).") },
    { type: "custom", show: bankOn, render: (st) => projSoilCard(st) },
    { type: "custom", show: ownOn, render: (st, oc) => ownSoilBox(st, oc) },
  ]
}
// buka titik di tab Tanah (titik yang diedit = titik ini)
const openPt = (id) => { const P = projLoad(); if (P.soils.some((x) => x.id === id)) { P.soilEdit = id; projSave(P) } }
// ringkasan titik bank yang dipakai modul (tab Tanah)
function projSoilCard(st) {
  const box = el("div", "pj-pilecard")
  try {
    const P = projLoad(), ms = modSoil(st, P), so = ms.so, ds = ms.kind === "ref" ? soilDS(P) : soilDSOf(so, P), sc = siteClass(ds)
    const loc = [so.x != null ? `X ${nf(so.x, 1)}` : "", so.y != null ? `Y ${nf(so.y, 1)}` : "", so.elev != null ? `${L("elev.", "elev.")} ${nf(so.elev, 2)} m` : ""].filter(Boolean).join(" · ")
    box.innerHTML = `<b>${ms.kind === "pt" ? L(`Titik ${esc(so.name)} dari tab Tanah`, `Point ${esc(so.name)} from the Soil tab`) : L(`Titik acuan proyek ★ ${esc(so.name)}`, `Project reference point ★ ${esc(so.name)}`)}</b><span>${ds.test === "cpt" ? "CPT" : "N-SPT"} · ${ds.layers.length} ${L("baris", "rows")} · ${nf(ds.depth, 1)} m · MAT ${nf(ds.gwt, 2)} m · ${L("kelas situs", "site class")} ${esc(sc.cls)}${ds.fill ? ` · ${L("timbunan", "fill")} ${nf(ds.fill.H, 1)} m` : ""}${loc ? " · " + esc(loc) : ""}</span>`
      + (ms.lost ? `<span class="pj-warn">${L("Titik yang dipilih sudah dihapus dari tab Tanah — sekarang memakai titik acuan.", "The selected point was deleted from the Soil tab — the reference point is used now.")}</span>` : "")
      + (so.tpl ? `<span class="pj-warn">${L("⚠︎ Titik ini masih berisi data contoh (belum diisi hasil penyelidikan).", "⚠︎ This point still holds sample data (no investigation results entered yet).")}</span>` : "")
      + `<a href="#/tanah">${L(`Ubah ${esc(so.name)} atau tambah titik di tab Tanah`, `Edit ${esc(so.name)} or add points in the Soil tab`)}</a><small class="hint">${L(`${P.soils.length} titik di bank data tanah proyek. Pilih <i>Isi di modul ini</i> bila data tanah hanya untuk modul ini.`, `${P.soils.length} point(s) in the project soil data bank. Choose <i>Enter in this module</i> for soil data used by this module only.`)}</small>`
    box.querySelector("a").onclick = () => openPt(so.id)
  } catch (e) { box.textContent = e.message }
  return box
}
// editor data tanah modul (sama dengan tab Tanah) + salin ulang dari titik bank (ketuk dua kali) + pindahkan ke bank data tanah
function ownSoilBox(st, oc) {
  if (!(st.soilOwn && Array.isArray(st.soilOwn.layers))) st.soilOwn = soilCopy(null, st.soilPt)
  const box = el("div", "pj-ownsoil"), bar = el("div", "pj-row pj-soilbar"), info = el("span", "hint pj-soilinfo")
  const upd = () => {
    try { const ds = soilDSOf(st.soilOwn, projLoad()), sc = siteClass(ds); info.textContent = `${ds.layers.length} ${L("baris", "rows")} · ${nf(ds.depth, 1)} m · MAT ${nf(ds.gwt, 2)} m · ${L("kelas situs", "site class")} ${sc.cls} (N̄ ${nf(sc.Nbar, 1)})` } catch (e) { info.textContent = "" }
  }
  const oc2 = (x) => { upd(); oc(x) }
  upd()
  const P0 = projLoad(), src = modSoil({ soilPt: st.soilPt }, P0).so
  const lab0 = L(`⟲ Salin ulang dari ${src.name} (tab Tanah)`, `⟲ Copy again from ${src.name} (Soil tab)`)
  const cp = el("button", "dz-add ghost", lab0); cp.type = "button"
  let armed = 0
  cp.onclick = () => {
    if (!armed) { armed = setTimeout(() => { armed = 0; cp.classList.remove("warn"); cp.textContent = lab0 }, 3500); cp.classList.add("warn"); cp.textContent = L("Ketuk lagi: timpa data modul", "Tap again: overwrite module data"); return }
    clearTimeout(armed); armed = 0; st.soilOwn = soilCopy(null, st.soilPt); oc(true)
  }
  // data modul → titik baru di bank data tanah; modul lalu memakai titik itu
  const mv = el("button", "dz-add ghost", L("⇪ Pindahkan ke bank data tanah", "⇪ Move to the soil data bank")); mv.type = "button"
  mv.onclick = () => {
    const P = projLoad(), so = addSoil(P, { from: st.soilOwn, name: st.soilOwn.name || "BH", tpl: false, keepLoc: true })
    if (!so) { info.textContent = L("Bank data tanah penuh (maks. titik tercapai).", "The soil data bank is full (max. points reached)."); return }
    if (!projSave(P)) { info.textContent = L("Penyimpanan iPad penuh — titik tidak tersimpan.", "iPad storage is full — the point was not saved."); return }
    st.soilSrc = "project"; st.soilPt = so.id; oc(true)
  }
  bar.append(cp, mv, info)
  box.append(el("p", "dz-note", L("Data tanah khusus modul ini (tidak mengubah tab Tanah). Isian, alat bantu, dan korelasinya sama dengan tab Tanah. Kelas situs gempa modul ini dihitung dari data ini bila kelas situs di tab Gempa otomatis. Agar bisa dipakai modul lain, pindahkan ke bank data tanah.", "Soil data for this module only (the Soil tab is unchanged). Inputs, tools and correlations are the same as the Soil tab. This module's seismic site class comes from this data when the Seismic tab site class is automatic. Move it to the soil data bank to use it in other modules.")), bar, soilEditor(st.soilOwn, oc2))
  return box
}

// ---------------------------------------------------------------- formulir bersama: tipe pondasi
// o: { tank, autoShallow (vessel/trafo), block (pondasi mesin: ukuran blok tetap) }
export function fdSection(s, o = {}) {
  const sh = (x) => !isDeep(x), dp = (x) => isDeep(x), man = (x) => !isDeep(x) && x.qaSrc === "manual"
  const own = (x) => isDeep(x) && x.pSrc === "own", pipe = (x) => own(x) && x.pk === "pipe", bor = (x) => own(x) && x.pk === "bored", hel = (x) => own(x) && isHel(x), stl = (x) => pipe(x) || hel(x)
  const grid = (x) => isDeep(x) && x.pLay === "grid", auto = (x) => isDeep(x) && x.pLay !== "grid"
  const projCard = { type: "custom", show: (x) => isDeep(x) && x.pSrc !== "own", render: (st) => projPileCard(st) }
  return { id: "fdt", icon: isDeep(s) ? "📍" : "🧱", sketch: (st) => skFound(st, o), badge: isDeep(s) ? L("DALAM · TIANG", "DEEP · PILES") : L("DANGKAL", "SHALLOW"),
    t: L("Tipe pondasi & alur desain", "Foundation type & design flow"),
    note: isDeep(s)
      ? L(`Alur: <b>kapasitas tiang tunggal</b> (tiang rencana tab Tanah) → <b>beban</b> → <b>jumlah tiang</b> n ≥ P/(Qa·Eg) dicek dengan momen → <b>ukuran pile cap</b> dari jarak s & tepi ce${o.tank ? " (tangki: susunan <b>radial</b> cincin konsentris)" : ""} → <b>tebal & tulangan</b> → pemeriksaan → penurunan.`, `Flow: <b>single pile capacity</b> (Soil tab design pile) → <b>loads</b> → <b>number of piles</b> n ≥ P/(Qa·Eg) checked with moments → <b>pile cap size</b> from spacing s & edge ce${o.tank ? " (tank: <b>radial</b> concentric rings)" : ""} → <b>depth & reinforcement</b> → checks → settlement.`)
      : L(`Alur: <b>qa dari data tanah</b> (N-SPT / CPT / Vesic) → <b>beban</b> → <b>ukuran telapak</b> A ≥ P/qa${o.autoShallow ? " (otomatis)" : ""} → <b>tebal & tulangan</b> → pemeriksaan → penurunan.`, `Flow: <b>qa from soil data</b> (N-SPT / CPT / Vesic) → <b>loads</b> → <b>footing size</b> A ≥ P/qa${o.autoShallow ? " (automatic)" : ""} → <b>depth & reinforcement</b> → checks → settlement.`),
    fields: [
      { k: "fdType", type: "seg", lab: L("Tipe pondasi", "Foundation type"), opts: { shallow: L("Dangkal (telapak/mat)", "Shallow (footing/mat)"), deep: L("Dalam (tiang)", "Deep (piles)") }, wide: true },
      { k: "qaSrc", type: "seg", lab: L("Sumber daya dukung qa", "Bearing capacity source"), opts: { soil: L("Data tanah (N-SPT / CPT)", "Soil data (SPT / CPT)"), manual: L("Manual", "Manual") }, show: sh },
      { k: "qa", lab: L("Daya dukung izin qa", "Allowable bearing qa"), u: "Q", lo: 20, hi: 2000, show: man },
      ...(o.autoShallow ? [{ k: "fSize", type: "seg", lab: L("Ukuran telapak", "Footing size"), opts: { auto: L("Otomatis dari beban & qa", "Automatic from loads & qa"), manual: L("Manual (isian B, L, t)", "Manual (B, L, t inputs)") }, show: sh, wide: true, struct: true }] : []),
      { k: "pSrc", type: "seg", lab: L("Tiang", "Pile"), opts: { proj: L("Tiang rencana (tab Tanah)", "Design pile (Soil tab)"), own: L("Atur di modul ini", "Set in this module") }, show: dp, wide: true, struct: true },
      projCard,
      { k: "pk", type: "seg", lab: L("Jenis tiang", "Pile type"), opts: { pipe: L("Pipa baja (pancang)", "Steel pipe (driven)"), bored: L("Bor beton (cast in situ)", "Bored (cast in situ)"), helical: L("Helical (ulir baja)", "Helical (steel screw)") }, show: own, wide: true,
        on: (st, v) => { if (v === "bored") Object.assign(st, { pD: 600, psx: 1.8, pce: 0.6 }); else if (v === "helical") Object.assign(st, { pD: 141.3, pt: 9.5, pFy: 345, pHel: [300, 350, 400], pL: 9, psx: 1.25, pce: 0.45 }); else Object.assign(st, { pD: 406.4, pt: 12.7, psx: 1.25, pce: 0.5 }) } },
      { k: "pD", lab: isHel(s) ? L("Diameter shaft pipa", "Pipe shaft diameter") : L("Diameter tiang D", "Pile diameter D"), u: "mm", lo: isHel(s) ? 60 : 150, hi: 2000, show: own },
      { k: "pt", lab: L("Tebal dinding t", "Wall thickness t"), u: "mm", lo: 4, hi: 50, show: stl },
      { k: "popen", type: "seg", lab: L("Ujung tiang", "Pile tip"), opts: { true: L("Terbuka", "Open"), false: L("Tertutup", "Closed") }, show: pipe, on: (st, v) => { st.popen = v === "true" } },
      { k: "pFy", lab: "Fy", u: "MPa", lo: 200, hi: 600, show: stl },
      { k: "pHel", type: "list", lab: L("Diameter helix dari bawah (mm, pisah koma)", "Helix diameters from the bottom (mm, comma-separated)"), show: hel, wide: true, help: L("Jarak antar helix 3 × diameter helix di bawahnya (AC358). Umum 200–600 mm.", "Helix spacing 3 × the diameter of the helix below (AC358). Typically 200–600 mm.") },
      { k: "pKt", lab: L("Faktor torsi Kt", "Torque factor Kt"), u: "1/m", lo: 5, hi: 60, show: hel, help: L("Perko: Kt ≈ 1433/d^0,92 (d mm) → Ø89: 23, Ø114: 18, Ø141: 15 m⁻¹.", "Perko: Kt ≈ 1433/d^0.92 (d in mm) → Ø89: 23, Ø114: 18, Ø141: 15 m⁻¹.") },
      { k: "pTq", lab: L("Torsi instalasi akhir T (0 = abaikan)", "Final installation torque T (0 = ignore)"), u: "kN·m", lo: 0, hi: 500, show: hel, help: L("Qu ≤ Kt·T (korelasi torsi, dicek saat instalasi).", "Qu ≤ Kt·T (torque correlation, verified during installation).") },
      { k: "pPlate", lab: L("Kapasitas pelat helix pabrikan (0 = abaikan)", "Manufacturer helix plate capacity (0 = ignore)"), u: "F", lo: 0, hi: 5000, show: hel },
      { k: "pBrk", lab: L("Pelat kepala (bracket) helical — sisi", "Helical head (bracket) plate — side"), u: "mm", lo: 100, hi: 600, show: hel, help: L("Pelat baja di ujung shaft yang tertanam di beton; menentukan keliling pons.", "Steel plate at the shaft top embedded in the concrete; sets the punching perimeter.") },
      { k: "pfc", lab: L("fc' tiang bor", "Bored pile fc'"), u: "MPa", lo: 20, hi: 50, show: bor },
      { k: "pn", lab: L("Jumlah tulangan memanjang", "Longitudinal bars"), u: "", lo: 6, hi: 40, show: bor },
      { k: "pdb", type: "sel", lab: L("Diameter tulangan", "Bar size"), opts: BAR, show: bor },
      { k: "pL", lab: L("Panjang tiang di bawah cap Lp", "Pile length below cap Lp"), u: "m", lo: 3, hi: 80, show: own },
      { k: "pmeth", type: "seg", lab: L("Metode kapasitas aksial", "Axial capacity method"), opts: { api: "α/β", spt: "N-SPT", cpt: "CPT" }, show: (x) => own(x) && !isHel(x), help: L("α/β: API RP 2GEO (pancang) / FHWA GEC 10 (bor); N-SPT: Meyerhof; CPT: LCPC.", "α/β: API RP 2GEO (driven) / FHWA GEC 10 (bored); N-SPT: Meyerhof; CPT: LCPC.") },
      { k: "pfsC", lab: L("FS tekan", "FS compression"), u: "", lo: 1.5, hi: 4, show: own }, { k: "pfsT", lab: L("FS tarik", "FS tension"), u: "", lo: 1.5, hi: 5, show: own },
      { k: "pfsL", lab: L("FS lateral", "FS lateral"), u: "", lo: 1.5, hi: 4, show: own }, { k: "pyAllow", lab: L("Defleksi izin kepala", "Allowable head deflection"), u: "mm", lo: 3, hi: 100, show: own },
      { type: "hr", lab: L("Jumlah & susunan tiang", "Number & layout of piles"), show: dp },
      { k: "pLay", type: "seg", lab: o.tank ? L("Susunan radial", "Radial layout") : L("Jumlah tiang & ukuran cap", "Pile count & cap size"), opts: { auto: L("Otomatis dari kebutuhan beban", "Automatic from load demand"), grid: o.tank ? L("Jarak manual", "Manual spacing") : L("Grid manual di telapak", "Manual grid in footing") }, show: dp, wide: true, struct: true },
      { k: "psD", lab: L("Jarak tiang minimum s", "Minimum pile spacing s"), u: "×D", lo: 2.5, hi: 8, show: auto, help: L("Praktik 3D (gesek) – 2,5D (ujung). Helical: D = helix terbesar, minimum 3D.", "Practice 3D (friction) – 2.5D (end bearing). Helical: D = largest helix, minimum 3D.") },
      { k: "pceD", lab: L("Pusat tiang ke tepi cap ce", "Pile centre to cap edge ce"), u: "×D", lo: 0.75, hi: 3, show: auto, help: L("≥ D/2 + 150 mm (diambil otomatis bila lebih besar).", "≥ D/2 + 150 mm (applied automatically if larger).") },
      ...(o.tank ? [] : [{ k: "psMax", lab: L("Jarak tiang maksimum", "Maximum pile spacing"), u: "m", lo: 0, hi: 8, show: auto, help: L("0 = otomatis maks(8D; 3 m). Jarak lebih besar → tiang lebih sedikit, cap lebih tebal.", "0 = automatic max(8D; 3 m). Larger spacing → fewer piles, thicker cap.") }]),
      { k: "psx", lab: o.tank ? L("Jarak radial & keliling s", "Radial & circumferential spacing s") : L("Jarak tiang s (grid)", "Pile spacing s (grid)"), u: "m", lo: 0.5, hi: 6, show: grid, struct: true },
      { k: "pce", lab: L("Pusat tiang ke tepi cap ce", "Pile centre to cap edge ce"), u: "m", lo: 0.2, hi: 2, show: grid, struct: true },
      ...(o.block ? [] : [{ k: "tAuto", type: "chk", lab: o.tank ? L("Tebal pelat otomatis (lentur, geser, pons)", "Automatic slab depth (flexure, shear, punching)") : L("Tebal pile cap otomatis (geser satu arah & pons)", "Automatic pile cap depth (one-way & punching shear)"), show: dp }]),
    ] }
}
// ringkasan tiang rencana proyek (tab Tanah) di formulir modul
function projPileCard(st) {
  const box = document.createElement("div"); box.className = "pj-pilecard"
  try {
    const P = projLoad(), ms = modSoil(st, P), ds = ms.kind === "ref" ? soilDS(P) : soilDSOf(ms.so, P), p = P.pile, own = ms.kind === "own"
    const I = effPile({ pSrc: "proj" }, { pile: p }), sp = singlePile(I, ds, p.z0)
    box.innerHTML = `<b>${L("Tiang rencana dari tab Tanah", "Design pile from Soil tab")}</b><span>${p.kind === "bored" ? L("Bor beton", "Bored") : L("Pipa baja", "Steel pipe")} Ø${nf(p.D, 0)}${p.kind === "pipe" ? " × " + nf(p.t, 1) : ""} mm · L ${nf(p.L, 1)} m · ${AXIAL_METHOD()[p.method].split(" (")[0]}</span>`
      + `<span class="pj-kv"><i>Qa ${L("tekan", "comp.")}</i> ${F_(sp.Qad)} <i>${L("tarik", "tension")}</i> ${F_(sp.Qat)} <i>${L("lateral", "lateral")}</i> ${F_(sp.Ha, 1)}</span><a href="#/tanah">${L("Ubah di tab Tanah →", "Edit in Soil tab →")}</a>`
      + `<small class="hint">${L(`Nilai di atas pada kepala tiang z0 = ${nf(p.z0, 2)} m, ${own ? "memakai data tanah modul ini" : `titik ${esc(ms.so.name)} (tab Tanah)`}. Modul ini menghitung ulang Qa pada dasar pondasinya sendiri — lihat langkah 1 di Alur perhitungan.`, `Values above at pile head z0 = ${nf(p.z0, 2)} m, ${own ? "using this module's soil data" : `point ${esc(ms.so.name)} (Soil tab)`}. This module recomputes Qa at its own foundation base — see step 1 of the Calculation flow.`)}</small>`
  } catch (e) { box.textContent = e.message }
  return box
}
// ---------------------------------------------------------------- qa dari tab Tanah
export function qaFor(s, ctx, B, Lf, Df) {
  if (s.qaSrc === "manual" || !ctx.soil) return { qa: s.qa, src: "manual" }
  const r = shallowQa(ctx.soil, B, Lf, Df, ctx.bear.method, ctx.bear.FS)
  return { qa: r.qa, src: "soil", r }
}
export function qaNote(q) {
  return q.src === "soil" ? L(`qa = ${nf(toDisp("Q", q.qa), 1)} ${uName("Q")} dari data tanah — ${q.r.txt}, FS ${nf(q.r.FS, 1)} (${q.r.gov}).`, `qa = ${nf(toDisp("Q", q.qa), 1)} ${uName("Q")} from soil data — ${q.r.txt}, FS ${nf(q.r.FS, 1)} (${q.r.gov}).`)
    : L("qa diisi manual.", "qa entered manually.")
}

// ---------------------------------------------------------------- tata letak tiang (grid di dalam denah, jarak tepi ce)
export function pileLayout(shape, B, Lf, s, ce) {
  const out = [], Lr = shape === "rect" ? Lf : B
  const nx = Math.max(1, Math.floor((B - 2 * ce) / s + 1e-9) + 1), ny = Math.max(1, Math.floor((Lr - 2 * ce) / s + 1e-9) + 1)
  const sh = shape === "rect" ? null : planPoly(shape, Math.max(B - 2 * ce, 0.01))
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = (i - (nx - 1) / 2) * s, y = (j - (ny - 1) / 2) * s
    if (!sh || inside(sh, x, y) || (nx === 1 && ny === 1)) out.push({ x, y })
  }
  if (!out.length) out.push({ x: 0, y: 0 })
  return out
}
// grid nx × ny merata di dalam B × L dengan jarak tepi ce (jarak antar tiang mengisi cap)
export function gridLayout(nx, ny, B, Lf, ce) {
  const sx = nx > 1 ? (B - 2 * ce) / (nx - 1) : 0, sy = ny > 1 ? (Lf - 2 * ce) / (ny - 1) : 0, piles = []
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) piles.push({ x: (i - (nx - 1) / 2) * sx, y: (j - (ny - 1) / 2) * sy })
  return { piles, sx, sy }
}
// susunan RADIAL untuk pelat bundar (tangki): cincin luar di bawah shell pada R1 = Ds/2 − ce, cincin dalam tiap s ke arah pusat,
// jumlah tiang tiap cincin = ⌊2πR/s⌋ (selang-seling setengah langkah antar cincin), ditambah satu tiang pusat
export function ringLayout(Ds, ce, s) {
  const piles = [], rings = []
  let R = Ds / 2 - ce
  while (R > 0.6 * s) {
    const n = Math.max(3, Math.floor(2 * Math.PI * R / s + 1e-9)), off = rings.length % 2 ? Math.PI / n : 0
    for (let k = 0; k < n; k++) { const a = off + 2 * Math.PI * k / n; piles.push({ x: R * Math.cos(a), y: R * Math.sin(a), ring: rings.length }) }
    rings.push({ R, n }); R -= s
  }
  piles.push({ x: 0, y: 0, ring: rings.length }); rings.push({ R: 0, n: 1 })
  return { piles, rings }
}
// jarak antar tiang & jarak tepi dari kelipatan D (min 2,5D; tepi ≥ D/2 + 150 mm)
export function spacing(I) { const D = pileDeff(I); return { s: Math.max(I.psD || 3, isHel(I) ? 3 : 2.5) * D, ce: Math.max((I.pceD || 1) * D, D / 2 + 0.15), D } }
// parameter tiang efektif: tiang rencana proyek (tab Tanah) atau milik modul
export function effPile(s, ctx) {
  const p = ctx && ctx.pile
  if (s.pSrc === "own" || !p) return { ...s }
  return { ...s, pk: p.kind, pD: p.D, pt: p.t, popen: p.open, pFy: p.Fy, pfc: p.fc, pn: p.n, pdb: p.db, pL: p.L, pmeth: p.method, pfsC: p.fsC, pfsT: p.fsT, pfsL: p.fsL, pyAllow: p.yAllow }
}
// ---------------------------------------------------------------- kapasitas TIANG TUNGGAL (acuan): geoteknik tekan/tarik, lateral (Broms & batas defleksi), struktur (ASD)
export function singlePile(s, ds, z0) {
  const pp = pileProps(s, ds, z0)
  const lt = lateral({ ...s, psx: 3 * pp.D }, ds, pp, { piles: [{ x: 0, y: 0 }], Df: z0 })
  const Hd = s.pyAllow / 1000 / Math.max(lt.uH.y0, 1e-12)
  const Ha = Math.min(lt.Hal, Hd)
  const { Pstr, strTxt, ns } = lt
  const Qac = pp.ax.Qc / s.pfsC, Qat = pp.ax.Qt / s.pfsT, Q0 = Math.min(Qac, Pstr), Qad = ns ? Math.min(ns.Qad, Q0) : Q0
  return { pp, ax: pp.ax, D: pp.D, Qac, Qat, Hal: lt.Hal, Hd, Ha, Pstr, strTxt, Qad, govStr: Pstr < Qac && !(ns && ns.Qad < Q0 - 1e-6), govNsf: !!(ns && ns.Qad < Q0 - 1e-6), ns, lt, z0 }
}
// kapasitas struktur izin tiang (ASD): bor 0,33·fc'·Ag + 0,4·fy·As; pipa Pn/Ω (AISC, panjang tekuk dari titik jepit Lf)
function pileStr(s, pp, Lf) {
  if (pp.bored) { const Ag = Math.PI * s.pD ** 2 / 4; return { Pstr: (0.33 * s.pfc * Ag + 0.4 * 420 * pp.rc.Ast) / 1000, strTxt: "0,33·fc'·Ag + 0,4·fy·As" } }
  const Le = Math.max(Lf, 0.5), cs = pipeCapacity(s.pD, s.pt, s.pFy, 1.2 * Le * 1000, Le * 1000)
  return { Pstr: cs.phiPn / 0.9 / 1.67, strTxt: "Pn/Ω (AISC, Ω = 1,67)" }
}
// ---------------------------------------------------------------- Qa tiang tunggal dengan GESEKAN NEGATIF (timbunan / penurunan MAT di tab Tanah)
// Bidang netral dihitung pada beban tetap Qd = qd·Qa (iterasi, karena NP bergantung pada beban).
// unified (Fellenius 2004; AASHTO LRFD §3.11.8/§10.7.3.7; FHWA GEC 12): gaya seret TIDAK mengurangi kapasitas geoteknik (Qa,geo = Qu/FS),
//   tetapi struktur di NP harus memikul Qd + Qn ≤ Pa, dan penurunan downdrag diperiksa (masuk penurunan kelompok).
// conv (konvensional, Tomlinson / FHWA lama): gesek di atas NP tidak dihitung dan Qn dianggap beban: Qa = (Qu − Rs,atas NP)/FS − Qn,
//   Qa + Qn ≤ Pa.
export function nsfDesign(ds, pp, s, Pstr) {
  const f = ds.fill
  const md = f ? nsfModel(ds, pp.ax, { EA: pp.Ap * pp.Ep }) : null
  if (!md) return null
  const FS = s.pfsC, Qu = pp.ax.Qc, Q0 = Math.min(Qu / FS, Pstr), run = (Qa) => md.solve(f.qd * Qa)
  // akar terbesar Qa ∈ [0, Q0] dengan h(Qa) ≤ 0 (h naik monoton)
  const bis = (h) => { if (h(Q0) <= 0) return Q0; if (h(0) > 0) return 0; let lo = 0, hi = Q0; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (h(m) <= 0) lo = m; else hi = m } return lo }
  const qU = bis((Qa) => run(Qa).Qmax - Pstr), rU = run(qU)
  const capC = (r) => Math.min((Qu - r.RsAbove) / FS - r.Qn, Pstr - r.Qn)
  const qC = bis((Qa) => Qa - capC(run(Qa))), rC = run(qC)
  const uni = { Qa: qU, r: rU, Qgeo: Qu / FS, gov: qU < Q0 - 1e-6 ? "str" : Qu / FS <= Pstr ? "geo" : "pa" }
  const conv = { Qa: qC, r: rC, Qgeo: (Qu - rC.RsAbove) / FS - rC.Qn, gov: (Qu - rC.RsAbove) / FS <= Pstr ? "geo" : "str" }
  const use = f.meth === "conv" ? conv : uni
  // Qa kelompok (efisiensi Eg hanya pada bagian kapasitas, bukan pada gaya seret)
  const QacEg = (Eg) => (f.meth === "conv" ? Math.min(Eg * (Qu - rC.RsAbove) / FS - rC.Qn, Pstr - rC.Qn) : Math.min(Eg * Qu / FS, qU))
  return { uni, conv, meth: f.meth, Qad: use.Qa, r: use.r, model: md, fsl: md.fsl, Pstr, QacEg, qd: f.qd, beta: [f.bC, f.bS] }
}
// pons tiang ke atas menembus cap (tiang tepi: keliling terpotong) — rasio terburuk dari kombinasi LRFD
function pilePunch(m, r, D, fc) {
  let wP = null
  const dmm = r.d, dm = dmm / 1000
  for (const lr of r.lrfd) {
    if (!lr.pk) continue
    m.piles.forEach((p, j) => {
      const R = lr.pk.Pi[j]; if (R <= 0) return
      const e = edgeDist(m.shape, m.B, m.L, p), full = Math.PI * (D + dm) * 1000
      const b0 = Math.min(full, Math.PI * (D + dm) * 500 + 2 * e * 1000)
      const v = R * 1000 / (b0 * dmm), cap = 0.75 * vcTwo(fc, 1, b0 < full ? 20 : 40, b0, dmm)
      if (!wP || v / cap > wP.ur) wP = { ur: v / cap, v, cap, combo: lr.c.id, R, b0, edge: b0 < full }
    })
  }
  return wP
}
const capConcreteOk = (r) => r.checks.filter((c) => /pile cap|footing/i.test(c.grp) && /geser|shear|pons|punching|≥ 300|≥ 150/i.test(c.item)).every((c) => c.ok || c.info)
const up = (v, st = 0.05) => Math.ceil(v / st - 1e-9) * st
// ---------------------------------------------------------------- DESAIN KELOMPOK TIANG OTOMATIS (modul berbasis telapak)
// Alur: kapasitas tiang tunggal (tab Tanah) → beban terbesar dari kombinasi ASD → jumlah tiang n (grid nx × ny terkecil yang reaksi tiangnya
// ≤ Qa·Eg, ≥ −Qa tarik, H ≤ Ha) → ukuran cap B × L = (n−1)s + 2ce (≥ denah peralatan) → tebal cap dari geser satu arah, pons kolom & pons tiang.
// o: { m0, combos, I, ctx, crit, rc, prc, minB, minL, fixB?, fixL?, tAuto }
const smaxOf = (I, D, s) => (I.psMax > 0 ? Math.max(I.psMax, s) : Math.max(8 * D, 3.0))
export function autoCap(o) {
  const { m0, combos, I, ctx } = o, ds = ctx.soil
  const sp1 = singlePile(I, ds, m0.Df), D = sp1.D, Dsp = sp1.pp.Dsp, { s, ce } = spacing(I)
  const asd = combos.filter((c) => c.kind === "ASD"), tf = (o.crit && o.crit.tempFac) ?? 1
  const tB = o.fixB ?? o.minB, tL = o.fixL ?? o.minL, asp = tB / tL
  const cand = []
  // minimal 2 baris di tiap arah: momen dua arah (angin/gempa X & Y) harus dipikul kopel reaksi tiang, bukan jepitan kepala tiang
  for (let nx = 2; nx <= 14; nx++) for (let ny = 2; ny <= 14; ny++) cand.push({ nx, ny, n: nx * ny })
  const dimOf = (c) => [o.fixB ?? Math.max((c.nx - 1) * s + 2 * ce, o.minB), o.fixL ?? Math.max((c.ny - 1) * s + 2 * ce, o.minL)]
  cand.sort((a, b) => a.n - b.n || Math.abs(Math.log(dimOf(a)[0] / dimOf(a)[1] / asp)) - Math.abs(Math.log(dimOf(b)[0] / dimOf(b)[1] / asp)))
  let best = null, last = null, idx = -1
  const tGuess = o.tAuto ? Math.max(0.6, up(D + 0.3)) : m0.t
  for (const c of cand) {
    const [B, Lc] = dimOf(c), g = gridLayout(c.nx, c.ny, B, Lc, ce)
    const smin = Math.min(c.nx > 1 ? g.sx : 99, c.ny > 1 ? g.sy : 99), smax = smaxOf(I, D, s)
    if (smin < (sp1.pp.helical ? 3 : 2.5) * Dsp - 1e-9) continue
    if (Math.max(g.sx, g.sy) > smax + 1e-9) continue                     // jarak maksimum: bentang cap/pelat antar tiang wajar (≤ maks(8D; 3 m))
    const m = { ...m0, shape: "rect", B, L: Lc, t: tGuess, Df: Math.max(m0.Df, tGuess), piles: g.piles, pileD: D }
    const W = weights(m, { A: B * Lc }), pg = pileGroup(g.piles)
    const sEg = smin === 99 ? s : smin, Eg = c.n > 1 && !sp1.pp.helical ? convLab(c.nx, c.ny, D, sEg) : 1
    const pmF = c.n > 1 ? Math.min(pmGroup(c.nx, sEg / D), pmGroup(c.ny, sEg / D)) : 1
    let worst = 0, Pmax = 0, cP = "", gov = ""
    for (const cb of asd) {
      const R = resultant(m, W, cb.vec, cb.fD), pk = pileReact(pg, R), fac = cb.temp ? tf : 1
      const u = [[pk.max / (sp1.Qad * Eg * fac), L("tekan tiang", "pile compression")], [-pk.min / (sp1.Qat * fac), L("tarik tiang", "pile tension")], [pk.H / (sp1.Ha * pmF * fac), L("lateral tiang", "pile lateral")]]
      for (const [v, t] of u) if (v > worst) { worst = v; gov = `${t} (${cb.id})` }
      if (R.P > Pmax) { Pmax = R.P; cP = cb.id }
    }
    idx++
    last = { ...c, B, L: Lc, ...g, smin: sEg, Eg, pmF, m, worst, Pmax, cP, gov: idx === 0 && worst <= 1 ? (c.n > 4 ? `${L(`jarak maks. tiang ≤ ${nf(smaxOf(I, D, s), 2)} m pada denah minimum`, `max. pile spacing ≤ ${nf(smaxOf(I, D, s), 2)} m over minimum footprint`)} (UR ${nf(worst, 2)})` : `${L("jumlah minimum 2 × 2", "minimum 2 × 2")} (UR ${nf(worst, 2)})`) : `${gov} (UR ${nf(worst, 2)})` }
    if (worst <= 1) { best = last; break }
  }
  const pick = best || last
  // tebal cap dari geser & pons (grid kasar selama iterasi)
  let t = o.tAuto ? Math.max(0.5, up(D + 0.2)) : m0.t, r = null, wP = null, tries = 0
  const runT = (tt, grid) => { const mt = { ...pick.m, t: tt, Df: Math.max(m0.Df, tt), grid }; const rr = analyzeFooting(mt, combos, { qa: 1, mu: 0.5 }, o.crit, o.rc, o.prc); return { mt, rr, wp: pilePunch(mt, rr, sp1.pp.Dhead, o.rc.fc) } }
  for (; tries < 60; tries++) {
    const x = runT(t, 30); r = x.rr; wP = x.wp
    if (!o.tAuto || (capConcreteOk(r) && (!wP || wP.ur <= 1))) break
    t = Math.round((t + 0.05) * 100) / 100
  }
  // verifikasi dengan grid penuh (hasil akhir), tambah tebal bila perlu
  if (o.tAuto) for (let k = 0; k < 12; k++) { const x = runT(t, undefined); if (capConcreteOk(x.rr) && (!x.wp || x.wp.ur <= 1)) break; t = Math.round((t + 0.05) * 100) / 100 }
  const mFinal = { ...pick.m, t, Df: Math.max(m0.Df, t) }
  return { m: mFinal, sp1, nx: pick.nx, ny: pick.ny, n: pick.n, sx: pick.sx, sy: pick.sy, smin: pick.smin, Eg: pick.Eg, worst: pick.worst, gov: pick.gov, Pmax: pick.Pmax, cP: pick.cP, nAx: pick.Pmax / sp1.Qad, ok: !!best, t, s, ce }
}
// ---------------------------------------------------------------- UKURAN TELAPAK OTOMATIS (pondasi dangkal)
// Alur: qa dari tab Tanah (tergantung B, L, Df) → telapak terkecil (tambah δ pada denah minimum) yang memenuhi tekanan ≤ qa, kontak, guling, geser
// → tebal dari geser satu arah & pons. o: { m0, combos, qaFn(B, L, Df), mu, crit, rc, prc, minB, minL, tAuto }
export function autoFoot(o) {
  const tryD = (dl, t) => {
    const B = up(o.minB + dl), Lc = up(o.minL + dl), m = { ...o.m0, B, L: o.m0.shape === "rect" ? Lc : B, t, Df: Math.max(o.m0.Df, t), grid: 30 }
    const qa = o.qaFn(B, m.L, m.Df), r = analyzeFooting(m, o.combos, { qa, mu: o.mu }, o.crit, o.rc, o.prc)
    return { ok: r.checks.filter((c) => /Geoteknik|Geotechnical/.test(c.grp)).every((c) => c.ok || c.info), m, qa, r }
  }
  const t0 = o.tAuto ? Math.max(0.4, o.m0.t * 0 + 0.4) : o.m0.t
  let dl = 0, hit = null
  for (; dl <= 25; dl += 0.25) { const x = tryD(dl, t0); if (x.ok) { hit = x; break } }
  if (hit) for (let k = 0; k < 5 && dl > 0; k++) { const x = tryD(Math.max(dl - 0.05, 0), t0); if (!x.ok) break; dl = Math.max(dl - 0.05, 0); hit = x }
  if (!hit) hit = tryD(Math.min(dl, 25), t0)
  let t = t0, r = hit.r
  const concOk = (rr) => rr.checks.filter((c) => /footing|telapak/i.test(c.grp) && /geser|shear|pons|punching|≥ 150/i.test(c.item)).every((c) => c.ok || c.info)
  if (o.tAuto) for (let k = 0; k < 80; k++) {
    const x = tryD(dl, t); r = x.r
    if (!x.ok) { dl += 0.1; continue }                          // telapak lebih tebal = lebih berat: perbesar denah bila geoteknik tidak lagi memenuhi
    if (concOk(r)) { hit = x; break }
    t = Math.round((t + 0.05) * 100) / 100
  }
  // verifikasi grid penuh
  const full = (dd, tt) => { const B = up(o.minB + dd), Lc = up(o.minL + dd), m = { ...o.m0, B, L: o.m0.shape === "rect" ? Lc : B, t: tt, Df: Math.max(o.m0.Df, tt) }; const qa = o.qaFn(B, m.L, m.Df), rr = analyzeFooting(m, o.combos, { qa, mu: o.mu }, o.crit, o.rc, o.prc); return { ok: rr.checks.filter((c) => /Geoteknik|Geotechnical/.test(c.grp)).every((c) => c.ok || c.info), m, qa, r: rr } }
  for (let k = 0; k < 15; k++) { const x = full(dl, t); hit = x; if (!x.ok) { dl += 0.1; continue } if (!o.tAuto || concOk(x.r)) break; t = Math.round((t + 0.05) * 100) / 100 }
  const gch = hit.r.checks.filter((c) => /Geoteknik|Geotechnical/.test(c.grp) && !c.info), gw = gch.reduce((a, b) => (!a || b.ur > a.ur ? b : a), null)
  const gov = dl < 1e-9 ? `${o.minTxt || L("ukuran minimum denah peralatan", "minimum equipment footprint")}${gw ? ` (UR ${L("geoteknik", "geotech.")} ${nf(gw.ur, 2)})` : ""}` : gw ? `${gw.item} (UR ${nf(gw.ur, 2)})` : ""
  return { m: { ...hit.m, t, Df: Math.max(o.m0.Df, t), grid: undefined }, qa: hit.qa, ok: !!hit, t, B: hit.m.B, L: hit.m.L, gov }
}
const edgeDist = (shape, B, Lf, p) => {
  if (shape === "rect") return Math.min(B / 2 - Math.abs(p.x), Lf / 2 - Math.abs(p.y))
  if (shape === "circle") return B / 2 - Math.hypot(p.x, p.y)
  return B / 2 - Math.max(Math.abs(p.x), Math.abs(p.y), (Math.abs(p.x) + Math.abs(p.y)) / Math.SQRT2)
}
const distinct = (a) => [...new Set(a.map((v) => Math.round(v * 1000)))].length

// ---------------------------------------------------------------- properti & kapasitas satu tiang
// helical: tahanan helix individual (q = 9cu lempung, σ'v·Nq' pasir, Nq' = 1 + 0,56(12φ)^(φ/54)); helix teratas ≥ 5D dari kepala;
// gesek shaft diabaikan (konservatif, AC358). Tarik = tekan (pelat helix bekerja dua arah); dibatasi Kt·T & kapasitas pelat pabrikan.
function helAxial(ds, s, z0) {
  const D = s.pD / 1000, hel = helM(s), lay = pileLayers(ds, z0), gw = Math.max(ds.gwt - z0, 0)
  const a = axialHelical({ layers: lay, gwt: gw, ds: D, helices: hel, zTip: s.pL, ratio: 3, Kt: s.pKt || 23, T: s.pTq || 0, plateCap: s.pPlate || 0, shaft: false })
  const Qb = a.hel.reduce((x, h) => x + h.Q, 0), h0 = a.hel[0], tipL = layerAt(ds, z0 + s.pL - 1e-6)
  return { Qso: 0, Qsi: 0, q: h0.q, Qb, plugged: true, Qc: a.Qc, Qt: a.Qt, Wp: 0, prof: [], tip: { type: tipL.type, coh: tipL.coh, z: z0 + s.pL }, method: "helical", Ag: Math.PI / 4 * h0.Dh * h0.Dh, Aan: Math.PI / 4 * h0.Dh * h0.Dh,
    D: h0.Dh, Lp: s.pL, z0, bored: false, seg: null, helical: true, hel: a.hel, Qtq: a.Qtq, Qbear: a.Qbear, ztop: a.ztop, deep: a.deep }
}
export function pileProps(s, ds, z0) {
  const D = s.pD / 1000, bored = s.pk === "bored", helical = isHel(s)
  const ax = helical ? helAxial(ds, s, z0) : pileAxial(ds, { D, t: (s.pt || 0) / 1000, Lp: s.pL, open: s.popen, method: s.pmeth, kind: s.pk, z0 })
  let EI, Ap, Ep, sec = null, rc = null
  if (bored) {
    Ep = 4700 * Math.sqrt(s.pfc) * 1000; Ap = Math.PI * D * D / 4
    EI = 0.7 * Ep * Math.PI * D ** 4 / 64                                              // penampang retak ≈ 0,7Ig (SNI 2847 Tabel 6.6.3.1.1)
    const ab = barA(s.pdb), Dc = s.pD - 2 * (75 + 13 + s.pdb / 2)
    rc = { poly: circlePoly(s.pD, 40), bars: barsOnCircle(Math.round(s.pn), Dc, ab), Ast: Math.round(s.pn) * ab, Dc }
    const c0 = pmCapacity(rc.poly, rc.bars, s.pfc, 420, 0)
    rc.My0 = c0.ok ? c0.phiMn / 0.9 : 0
  } else {
    sec = pipeCapacity(s.pD, s.pt, s.pFy, 1000, 1000)
    Ep = E_STEEL * 1000; Ap = sec.A * 1e-6
    EI = E_STEEL * 1000 * sec.I * 1e-12
  }
  // helical: kepala pelat bracket persegi c → diameter ekivalen keliling pons πDe = 4c; ujung = helix terbawah (penurunan)
  const Dhead = helical ? Math.max(D, 4 * (s.pBrk || 250) / 1000 / Math.PI) : D
  return { D, bored, helical, ax, EI, Ap: bored ? Ap : Math.PI * D * D / 4, ApSt: Ap, Ep: bored ? Ep : Ep * Ap / (Math.PI * D * D / 4), sec, rc, z0, Dhead, Dtip: helical ? ax.D : D, Dsp: pileDeff(s) }
}

// kapasitas kelompok & lateral (Winkler kepala jepit, Broms umum, titik jepit Davisson–Robinson)
function lateral(s, ds, pp, m) {
  const D = pp.D, n = m.piles.length, z0 = pp.z0
  const nx = m.eqGrid ? m.eqGrid[0] : distinct(m.piles.map((p) => p.x)), ny = m.eqGrid ? m.eqGrid[1] : distinct(m.piles.map((p) => p.y))
  // helical (tahanan ujung helix, jarak ≥ 3D): tanpa reduksi kelompok (Perko 2009 / AC358); lainnya Converse–Labarre
  const Eg = n > 1 && !pp.helical ? convLab(nx, ny, D, s.psx) : 1
  const Qat = pp.ax.Qt / s.pfsT
  const lay = pileLayers(ds, z0), gw = Math.max(ds.gwt - z0, 0), P0 = profile(lay, gw)
  const pmF = n > 1 ? Math.min(pmGroup(Math.max(nx, 1), s.psx / D), pmGroup(Math.max(ny, 1), s.psx / D)) : 1
  const kD = (z) => { const l = P0.at(z); return pmF * (l.type === "clay" ? 67 * l.cu : nhAuto(l.phi, z > gw) * z) }
  const uH = winkler(pp.EI, 0, s.pL, kD, "fixed", 1, 0)
  const top = topZone(lay, D), nhT = top.type === "sand" ? nhAuto(top.phi, gw <= 1) * pmF : 0
  const Tch = top.type === "sand" ? Math.pow(pp.EI / nhT, 0.2) : 0, Rch = top.type === "clay" ? Math.pow(pp.EI / (67 * top.cu * pmF), 0.25) : 0
  const Lf = top.type === "sand" ? 1.8 * Tch : 1.4 * Rch
  const My = pp.bored ? pp.rc.My0 : pp.sec.Mp
  const br = bromsGeneral(lay, gw, D, s.pL, 0, My, pmF), Hal = br.fixed / s.pfsL
  const { Pstr, strTxt } = pileStr(s, pp, Lf), ns = ds.fill && !pp.helical ? nsfDesign(ds, pp, s, Pstr) : null
  const Qac = ns ? ns.QacEg(Eg) : pp.ax.Qc * Eg / s.pfsC
  return { nx, ny, Eg, Qac, Qat, lay, gw, pmF, uH, Tch, Rch, Lf, br, Hal, Pstr, strTxt, ns }
}
const groupDims = (m, D) => { const xs = m.piles.map((p) => p.x), ys = m.piles.map((p) => p.y); return [Math.max(...xs) - Math.min(...xs) + D, Math.max(...ys) - Math.min(...ys) + D] }
// Kekakuan kelompok tiang (indikatif, untuk pondasi mesin): vertikal dari penurunan tiang tunggal (Vesic) dengan rasio kelompok √(Bg/D),
// horizontal dari Winkler kepala jepit (dengan p-multiplier), rocking & torsi dari penjumlahan per tiang. Q = beban statik layan.
export function groupStiffness(s, ctx, m, Q) {
  const ds = ctx.soil, pp = pileProps(s, ds, m.Df), lt = lateral(s, ds, pp, m), n = m.piles.length
  const [Bg, Lg] = groupDims(m, pp.D)
  const st = settleGroup(ds, { D: pp.Dtip || pp.D, Lp: s.pL, Ap: pp.ApSt, Ep: pp.bored ? pp.Ep : E_STEEL * 1000, n, Bg, Lg, Q: Math.max(Q, n), Qb: pp.ax.Qb, Qu: pp.ax.Qc, qb: pp.ax.q, z0: m.Df, driven: !pp.bored, ax: pp.ax }, ctx.settle)
  return { ...pileStiffness({ st, Bg, D: pp.D, n, uH: lt.uH }, m), pp, lt }
}

// ---------------------------------------------------------------- analisis kelompok tiang di bawah telapak (hasil footing.js dengan m.piles)
// r: hasil analyzeFooting (piled), m: model telapak, s: masukan modul, ctx: { soil, settle }, crit: { tempFac }
export function deepFooting(s, ctx, m, r, crit = {}) {
  const ds = ctx.soil, z0 = m.Df, pp = pileProps(s, ds, z0), D = pp.D, n = m.piles.length
  const g = { checks: [], warn: [] }
  const gG = L("Tiang — geoteknik (ASD)", "Piles — geotechnical (ASD)"), gS = L("Tiang — struktur (LRFD)", "Piles — structural (LRFD)"), gC = L("Pile cap — pons tiang (LRFD)", "Pile cap — pile punching (LRFD)")
  const { nx, ny, Eg, Qac, Qat, lay, gw, pmF, uH, Tch, Rch, Lf, br, Hal, Pstr, ns } = lateral(s, ds, pp, m)
  // ASD
  const tf = crit.tempFac ?? 1
  const rows = r.asd.map((a) => { const fac = a.c.temp ? tf : 1; return { a, fac, y: a.pk.H * uH.y0 * 1000, okC: a.pk.max <= Qac * fac + 1e-9, okT: a.pk.min >= -Qat * fac - 1e-9, okH: a.pk.H <= Hal * fac + 1e-9 } })
  const W = (f) => rows.reduce((x, y) => (f(y) > f(x) ? y : x), rows[0])
  if (rows.length) {
    const wC = W((x) => x.a.pk.max / x.fac), wT = W((x) => -x.a.pk.min / x.fac), wH = W((x) => x.a.pk.H / x.fac), wY = W((x) => x.y)
    g.checks.push(chk(gG, L(`Tekan per tiang ≤ Qa (${n} tiang, Eg ${nf(Eg, 2)})`, `Compression per pile ≤ Qa (${n} piles, Eg ${nf(Eg, 2)})`), "SNI 8460:2017 §10", wC.a.pk.max, Qac * wC.fac, "F", { note: wC.a.c.id, d: 1 }))
    if (wT.a.pk.min < 0) g.checks.push(chk(gG, L("Tarik (cabut) per tiang ≤ Qa tarik", "Tension (uplift) per pile ≤ Qa tension"), "SNI 8460:2017", -wT.a.pk.min, Qat * wT.fac, "F", { note: wT.a.c.id, d: 1 }))
    else g.checks.push(chk(gG, L("Tidak ada tiang tertarik (semua kombinasi ASD)", "No pile in tension (all ASD combinations)"), "—", 0, Qat, "F", { info: true, d: 1 }))
    g.checks.push(chk(gG, L("Lateral per tiang ≤ Hu/FS (Broms, kepala jepit)", "Lateral per pile ≤ Hu/FS (Broms, fixed head)"), "Broms (1964)", wH.a.pk.H, Hal * wH.fac, "F", { note: wH.a.c.id, d: 2 }))
    g.checks.push(chk(gG, L("Defleksi lateral kepala tiang (layan)", "Pile-head lateral deflection (service)"), L("kriteria proyek", "project criteria"), wY.y, s.pyAllow, "mm", { note: wY.a.c.id, d: 1 }))
    Object.assign(g, { wC, wT, wH })
    if (ns) g.nsfC = nsfCheck(ns, wC.a.pk.max, gG, wC.a.c.id, g.checks)
  }
  if (n > 1) g.checks.push(pp.helical ? chk(gG, L("Jarak tiang helical ≥ 3 × helix terbesar", "Helical pile spacing ≥ 3 × largest helix"), "ICC-ES AC358 / Perko (2009)", s.psx / pp.Dsp, 3, "D", { mode: "ge", d: 2 })
    : chk(gG, L("Jarak tiang ≥ 2,5D", "Pile spacing ≥ 2.5D"), "SNI 8460 / AASHTO", s.psx / D, 2.5, "D", { mode: "ge", d: 2 }))
  const minEdge = Math.min(...m.piles.map((p) => edgeDist(m.shape, m.B, m.L, p)))
  g.checks.push(chk(gG, pp.helical ? L("Tepi cap dari sisi pelat bracket ≥ 150 mm", "Cap edge beyond bracket plate ≥ 150 mm") : L("Tepi cap dari sisi tiang ≥ 150 mm", "Cap edge beyond pile face ≥ 150 mm"), "PIP STC01015 / IBC 1810", (minEdge - (pp.helical ? (s.pBrk || 250) / 2000 : D / 2)) * 1000, 150, "mm", { mode: "ge", d: 0 }))
  if (pp.helical) {
    const ax = pp.ax, top = ax.hel[ax.hel.length - 1]
    g.checks.push(chk(gG, L("Helix teratas tertanam ≥ 5 × diameternya (keruntuhan dalam)", "Top helix embedment ≥ 5 × its diameter (deep failure mode)"), "ICC-ES AC358 §3.13 / Perko", (top.z) / top.Dh, 5, "D", { mode: "ge", d: 1 }))
    if (isFinite(ax.Qtq)) g.checks.push(chk(gG, L("Qu bearing ≤ korelasi torsi Kt·T (verifikasi instalasi)", "Bearing Qu ≤ torque correlation Kt·T (installation verification)"), "ICC-ES AC358 / Perko", ax.Qbear, ax.Qtq, "F", { d: 1, info: ax.Qbear <= ax.Qtq }))
  }
  // struktur tiang (LRFD) & pons tiang pada cap
  let wS = null, wP = null
  const dmm = r.d, dm = dmm / 1000, fcCap = ctx.capFc || 30
  for (const lr of r.lrfd) {
    if (!lr.pk) continue
    const Hp = lr.pk.H, Mu = Hp * Math.max(uH.Mmax, Math.abs(uH.Mhead)), Pc = Math.max(lr.pk.max, 0), Tu = Math.max(-lr.pk.min, 0)
    let ur, info
    if (pp.bored) {
      const cP = pmCapacity(pp.rc.poly, pp.rc.bars, s.pfc, 420, Pc), cT = Tu > 0 ? pmCapacity(pp.rc.poly, pp.rc.bars, s.pfc, 420, -Tu) : null
      ur = Math.max(cP.ok ? Mu / Math.max(cP.phiMn, 1e-9) : 99, cT ? (cT.ok ? Mu / Math.max(cT.phiMn, 1e-9) : 99) : 0, Pc / cP.phiPmax)
      info = { Pu: Pc, Tu, Mu, cap: cP.phiMn }
    } else {
      const Le = Math.max(Lf, 0.5), cs = pipeCapacity(s.pD, s.pt, s.pFy, 1.2 * Le * 1000, Le * 1000)
      const Pe = Math.PI ** 2 * pp.EI / (1.2 * Le) ** 2, B1 = Pc < Pe ? 1 / (1 - Pc / Pe) : 99
      ur = Math.max(h1(Pc, cs.phiPn, B1 * Mu, cs.phiMn), Tu > 0 ? h1(Tu, cs.phiPt, Mu, cs.phiMn) : 0, Hp / cs.phiVn)
      info = { Pu: Pc, Tu, Mu, cap: cs.phiMn, B1 }
    }
    if (!wS || ur > wS.ur) wS = { ur, combo: lr.c.id, ...info }
  }
  wP = pilePunch(m, r, pp.Dhead || D, fcCap)
  if (wS) g.checks.push(chk(gS, pp.bored ? L(`Tiang bor Ø${nf(s.pD, 0)}: P–M (${Math.round(s.pn)} D${s.pdb}), Mu = H·Mmaks Winkler`, `Bored pile Ø${nf(s.pD, 0)}: P–M (${Math.round(s.pn)} D${s.pdb}), Mu = H·Mmax Winkler`)
    : L(`Pipa Ø${nf(s.pD, 1)}×${nf(s.pt, 1)}: H1-1 (tekan/tarik + lentur, B1) & geser`, `Pipe Ø${nf(s.pD, 1)}×${nf(s.pt, 1)}: H1-1 (compression/tension + flexure, B1) & shear`), pp.bored ? "SNI 2847 §22.4" : "AISC 360-16 §H1, G5", wS.ur, 1, "", { note: wS.combo, d: 3 }))
  if (wP) g.checks.push(chk(gC, L(`Pons tiang ${wP.edge ? "tepi " : ""}menembus pile cap (b0 = ${nf(wP.b0, 0)} mm)`, `Punching of ${wP.edge ? "edge " : ""}pile through cap (b0 = ${nf(wP.b0, 0)} mm)`), "SNI 2847 §22.6, §13.4.2", wP.v, wP.cap, "MPa", { note: wP.combo, d: 3 }))
  // penurunan kelompok (A1 = D + Do, beban tetap)
  const a1 = r.asd.find((a) => a.c.base === "A1") || r.asd[0]
  const [Bg, Lg] = groupDims(m, D)
  const st = settleGroup(ds, { D: pp.Dtip || D, Lp: s.pL, Ap: pp.ApSt, Ep: pp.bored ? pp.Ep : E_STEEL * 1000, n, Bg, Lg, Q: a1 ? a1.R.P : 0, Qb: pp.ax.Qb, Qu: pp.ax.Qc, qb: pp.ax.q, z0, driven: !pp.bored, ax: pp.ax }, ctx.settle)
  Object.assign(g, { pp, ax: pp.ax, Eg, Qac, Qat, Hal, br, uH, Lf, Tch, Rch, pmF, n, nx, ny, Bg, Lg, st, wS, wP, rows, a1, D, minEdge, Pstr, ns })
  return g
}

// ---------------------------------------------------------------- pelat tangki di atas tiang (pelat lingkaran Ø Ds, beban dari tank.js)
// tot(c) → { P, M, V } di dasar pelat; I: masukan tangki (sh, proj, fc, fy, cover, db, D, colB, nCol)
// Tiang disusun RADIAL (cincin konsentris di bawah shell → pusat). pLay "auto": jarak s terbesar (jumlah tiang terkecil) yang reaksinya memenuhi;
// "grid"/manual: s = psx, tepi = pce.
export function piledSlab(I, Tk, combos, tot, ctx) {
  const Ds = I.D + 2 * I.proj, sp = spacing(I), auto = I.pLay !== "grid", D = sp.D
  const ce = auto ? sp.ce : I.pce, sp1 = singlePile(I, ctx.soil, I.sh)
  const asdC = combos.filter((c) => c.kind === "ASD"), tf = I.tempFac ?? 1
  const evalLay = (lay, sv) => {
    const n = lay.piles.length, Sx2 = lay.piles.reduce((a, p) => a + p.x * p.x, 0), k = Math.max(1, Math.round(Math.sqrt(n))), Eg = n > 1 && !sp1.pp.helical ? convLab(k, k, D, sv) : 1
    let worst = 0, Pmax = 0, cP = ""
    for (const c of asdC) { const t = tot(c), fac = c.temp ? tf : 1, mx = t.P / n + (Sx2 > 0 ? Math.abs(t.M) * (Ds / 2 - ce) / Sx2 : 0), mn = t.P / n - (Sx2 > 0 ? Math.abs(t.M) * (Ds / 2 - ce) / Sx2 : 0)
      worst = Math.max(worst, mx / (sp1.Qad * Eg * fac), -mn / (sp1.Qat * fac)); if (t.P > Pmax) { Pmax = t.P; cP = c.id } }
    return { worst, Pmax, cP, Eg }
  }
  let lay, sUse, ev
  if (auto) {
    for (let sv = Math.max(sp.s, up(Ds / 2 - ce)); sv >= sp.s - 1e-9; sv = Math.round((sv - 0.05) * 100) / 100) {
      lay = ringLayout(Ds, ce, sv); sUse = sv; ev = evalLay(lay, sv)
      if (ev.worst <= 1) break
    }
  } else { sUse = I.psx; lay = ringLayout(Ds, ce, sUse); ev = evalLay(lay, sUse) }
  const nP = lay.piles.length, kq = Math.max(1, Math.round(Math.sqrt(nP)))
  const m = { shape: "circle", B: Ds, L: Ds, Df: I.sh, t: I.sh, piles: lay.piles, rings: lay.rings, eqGrid: [kq, kq] }
  I = { ...I, psx: sUse, pce: ce }
  const n = m.piles.length, Sx2 = m.piles.reduce((a, p) => a + p.x * p.x, 0)
  const react = (t) => { const Pi = m.piles.map((p) => t.P / n + (Sx2 > 0 ? t.M * p.x / Sx2 : 0)); return { Pi, max: Math.max(...Pi), min: Math.min(...Pi), H: t.V / n, P: t.P } }
  const asd = combos.filter((c) => c.kind === "ASD").map((c) => { const t = tot(c); return { c, R: { P: t.P, Mx: 0, My: t.M, H: t.V }, pk: react(t) } })
  const lrfd = combos.filter((c) => c.kind === "LRFD").map((c) => { const t = tot(c); return { c, R: { P: t.P, Mx: 0, My: t.M, H: t.V }, pk: react(t) } })
  const h = I.sh * 1000, d = h - I.cover - I.db
  const r = { asd, lrfd, d }
  const out = deepFooting(I, { ...ctx, capFc: I.fc }, m, r, { tempFac: I.tempFac })
  Object.assign(out, { sp1, sUse, ce, rings: lay.rings, nAx: ev.Pmax / sp1.Qad, Pmax: ev.Pmax, cP: ev.cP, autoOk: ev.worst <= 1 })
  // lentur pelat datar terbalik (metode desain langsung, panel s × s): Mo = wu·s·ln²/8; lajur kolom s/2
  const Dh = out.pp.Dhead || D, s = I.psx, ln = Math.max(s - 0.89 * Dh, 0.3)
  let Rm = 0, cR = ""
  for (const lr of lrfd) if (lr.pk.max > Rm) { Rm = lr.pk.max; cR = lr.c.id }
  const wu = Rm / (s * s), Mo = wu * s * ln * ln / 8
  const Mneg = 0.65 * 0.75 * Mo / (s / 2), Mpos = 0.35 * 0.6 * Mo / (s / 2)
  const smax = Math.min(3 * h, 450), half = 0.5 * rhoTS(I.fy) * 1000 * h
  const mbP = manBars(I)
  const top = (mbP && mbP.x.top) || pickBars(Math.max(asFlex(Mneg, 1000, d, I.fc, I.fy).As || 0, half), smax, I.db), bot = (mbP && mbP.x.bot) || pickBars(Math.max(asFlex(Mpos, 1000, d, I.fc, I.fy).As || 0, half), smax, I.db)
  const Vu = wu * Math.max(s / 2 - Dh / 2 - d / 1000, 0)
  const gS = L("Pelat di atas tiang (LRFD)", "Slab on piles (LRFD)")
  out.checks.push(chk(gS, L(`Lentur negatif di atas tiang (atas, ${top.txt} dua arah)`, `Negative moment over piles (top, ${top.txt} both ways)`), L("SNI 2847 §8.10 (metode desain langsung)", "SNI 2847 §8.10 (direct design)"), Mneg, phiMn(top.As, 1000, d, I.fc, I.fy), "Mm", { note: cR, d: 1 }))
  out.checks.push(chk(gS, L(`Lentur positif lapangan (bawah, ${bot.txt} dua arah)`, `Positive span moment (bottom, ${bot.txt} both ways)`), L("SNI 2847 §8.10", "SNI 2847 §8.10"), Mpos, phiMn(bot.As, 1000, d, I.fc, I.fy), "Mm", { note: cR, d: 1 }))
  out.checks.push(chk(gS, L("Geser satu arah pada d dari muka tiang", "One-way shear at d from pile face"), "SNI 2847 §22.5", Vu, 0.75 * vcOne(I.fc, 1, top.As / (1000 * d), d) * d, "W", { note: cR, d: 1 }))
  out.checks.push(chk(gS, L("Tebal pelat d ≥ 300 mm (pile cap)", "Slab depth d ≥ 300 mm (pile cap)"), "SNI 2847 §13.4.2.1", d, 300, "mm", { mode: "ge", d: 0 }))
  out.checks.push(...manChecks(gS, L("Tulangan atas (dua arah)", "Top bars (both ways)"), top, half, smax), ...manChecks(gS, L("Tulangan bawah (dua arah)", "Bottom bars (both ways)"), bot, half, smax))
  return { ...out, kind: "piled", m, asd, lrfd, Ds, d, top, bot, Mneg, Mpos, Vu, wu, geo: { A: Math.PI * Ds * Ds / 4 }, Wsl: Math.PI * Ds * Ds / 4 * I.sh * GAMMA_C }
}

// pemeriksaan gesekan negatif untuk reaksi tiang terbesar P (ASD): unified → struktur di NP qd·P + Qn ≤ Pa;
// konvensional → P + Qn ≤ Pa (struktur). Kapasitas geoteknik sudah tercakup di Qa. Mengembalikan hasil NP pada beban itu.
export function nsfCheck(ns, P, grp, note, checks) {
  const r = ns.model.solve(ns.qd * Math.max(P, 0)), conv = ns.meth === "conv"
  const dem = conv ? Math.max(P, 0) + r.Qn : r.Qmax
  checks.push(chk(grp, conv ? L(`Struktur tiang: P + Qn ≤ Pa (gesekan negatif, NP ${nf(r.zn, 2)} m)`, `Pile structure: P + Qn ≤ Pa (negative skin friction, NP ${nf(r.zn, 2)} m)`)
    : L(`Struktur tiang di bidang netral: Qd + Qn ≤ Pa (NP ${nf(r.zn, 2)} m, Qd = ${nf(ns.qd, 2)}·P)`, `Pile structure at neutral plane: Qd + Qn ≤ Pa (NP ${nf(r.zn, 2)} m, Qd = ${nf(ns.qd, 2)}·P)`),
    conv ? "Tomlinson / FHWA" : "Fellenius (2004) · AASHTO LRFD §3.11.8", dem, ns.Pstr, "F", { note, d: 1 }))
  return { ...r, P, dem }
}
// ---------------------------------------------------------------- KOEFISIEN PEGAS TIANG TUNGGAL (model struktur SAP2000 / ETABS / STAAD)
// Vertikal: kv = Q/s1 dengan s1 = se + sp + ss (Vesic, pada Q = Qa desain) dan pembanding EA/L (pemendekan saja, batas atas dukung ujung).
// Lateral (Winkler, 120 elemen; kD = 67cu lempung (Davisson), nh·z pasir (Terzaghi); p-multiplier pm untuk kelompok):
//  - kepala jepit: Kh = H/y;  kepala bebas: fleksibilitas [[y_H, y_M], [θ_H, θ_M]] → matriks kekakuan K = F⁻¹ (y searah H, θ = dy/dz, z ke bawah)
//  - pegas per titik sepanjang tiang (Δz): k_i = ∫ kD dz pada daerah pengaruh titik (kN/m); kh = kD/D (kN/m³).
export function pileSprings(s, ds, z0, o = {}) {
  const pp = pileProps(s, ds, z0), D = pp.D, pm = o.pm ?? 1, Lp = s.pL
  const lay = pileLayers(ds, z0), gw = Math.max(ds.gwt - z0, 0), P0 = profile(lay, gw)
  const kD = (z) => { const l = P0.at(z); return pm * (l.type === "clay" ? 67 * l.cu : nhAuto(l.phi, z > gw) * z) }
  const uF = winkler(pp.EI, 0, Lp, kD, "fixed", 1, 0), uH = winkler(pp.EI, 0, Lp, kD, "free", 1, 0), uM = winkler(pp.EI, 0, Lp, kD, "free", 0, 1)
  const f11 = uH.y0, f12 = uM.y0, f21 = uH.th0, f22 = uM.th0, det = f11 * f22 - f12 * f21
  const K = det !== 0 ? [[f22 / det, -f12 / det], [-f21 / det, f11 / det]] : [[0, 0], [0, 0]]
  const Q = o.Q > 0 ? o.Q : pp.ax.Qc / (s.pfsC || 2.5), EA = pp.Ap * pp.Ep
  const st = settleGroup(ds, { D, Lp, Ap: pp.ApSt, Ep: pp.bored ? pp.Ep : E_STEEL * 1000, n: 1, Bg: D, Lg: D, Q, Qb: pp.ax.Qb, Qu: pp.ax.Qc, qb: pp.ax.q, z0, driven: !pp.bored }, o.settle || {})
  const dz = o.dz > 0 ? o.dz : 1, N = Math.max(1, Math.round(Lp / dz)), h = Lp / N, nodes = []
  for (let i = 0; i <= N; i++) {
    const a = Math.max(0, (i - 0.5) * h), b = Math.min(Lp, (i + 0.5) * h), m = 8
    let k = 0
    for (let j = 0; j < m; j++) k += kD(a + (b - a) * (j + 0.5) / m) * (b - a) / m
    const z = i * h, zi = clamp(z, 1e-6, Lp - 1e-6), l = P0.at(zi), dl = layerAt(ds, z0 + zi)   // titik di batas lapis: sifat lapis di dalam tiang
    nodes.push({ z, zAbs: z0 + z, type: l.type, name: fillName(dl), trib: b - a, kD: kD(i === N ? zi : z), kh: kD(i === N ? zi : z) / D, k })
  }
  return { pp, D, Lp, z0, pm, EA, Q, s1: st.s1, se: st.se, sp: st.sp, ss: st.ss, kv: Q / Math.max(st.s1, 1e-6), kEA: EA / Lp,
    KhFix: 1 / Math.max(uF.y0, 1e-12), MfixH: uF.Mhead, KhFree: 1 / Math.max(f11, 1e-12), KthFree: 1 / Math.max(Math.abs(f22), 1e-12), K, F: [[f11, f12], [f21, f22]], nodes, dz: h }
}
// ---------------------------------------------------------------- kekakuan kelompok tiang (indikatif) untuk pondasi mesin
export function pileStiffness(g, m) {
  const s1 = g.st.s1 > 0 ? g.st.s1 : 1e-3, k1 = g.st.Qpile / s1, Rs = Math.sqrt(Math.max(g.Bg, g.D) / g.D)
  const kz = g.n * k1 / Rs, kx = g.n / Math.max(g.uH.y0, 1e-9)
  const kp = m.piles.reduce((a, p) => a + k1 / Rs * p.y * p.y, 0), kq = m.piles.reduce((a, p) => a + k1 / Rs * p.x * p.x, 0)
  const kt = m.piles.reduce((a, p) => a + (1 / Math.max(g.uH.y0, 1e-9)) * (p.x * p.x + p.y * p.y), 0)
  return { kz, kx, kp: Math.max(kp, kq), kt, k1, Rs }
}

// ---------------------------------------------------------------- tabel, ringkasan & langkah perhitungan
export function deepTables(s, g) {
  const uF = uName("F"), uQ = uName("Q"), F = (v, d = 1) => nf(toDisp("F", v), d)
  const ax = g.ax, t = []
  t.push({ title: L("Kapasitas aksial tiang dari data tanah", "Pile axial capacity from soil data"), cols: [L("Komponen", "Component"), L("Nilai", "Value"), L("Satuan", "Unit")], rows: [
    [L("Metode", "Method"), axMeth(s), ""], [L("Kepala tiang (dasar cap) z0 / ujung", "Pile head (cap base) z0 / tip"), `${nf(ax.z0, 2)} / ${nf(ax.tip.z, 2)}`, "m"],
    [L("Gesek selimut Qs", "Shaft friction Qs"), toDisp("F", ax.Qso), uF], ...(ax.Qsi ? [[L("Gesek dalam Qs,in", "Inner friction Qs,in"), toDisp("F", ax.Qsi), uF]] : []),
    ...(ax.helical ? ax.hel.map((h, i) => [`Helix ${i + 1} Ø${nf(h.Dh * 1000, 0)} @ z ${nf(ax.z0 + h.z, 2)} m — q ${nf(toDisp("Q", h.q), 0)} ${uQ} (${h.type === "clay" ? "9·cu" : "σ'v·Nq'"})${h.capped ? " · " + L("dibatasi pelat", "plate-capped") : ""}`, toDisp("F", h.Q), uF])
      .concat(isFinite(ax.Qtq) ? [[L("Korelasi torsi Kt·T", "Torque correlation Kt·T"), toDisp("F", ax.Qtq), uF]] : [])
      : [[L("Tahanan ujung satuan q", "Unit end bearing q"), toDisp("Q", ax.q), uQ]]), [ax.helical ? L("Σ tahanan helix Qb", "Σ helix bearing Qb") : L("Tahanan ujung Qb", "End bearing Qb"), toDisp("F", ax.Qb), uF], [L("Qu tekan", "Qu compression"), toDisp("F", ax.Qc), uF],
    [L("Qu tarik (+ berat tiang)", "Qu tension (+ pile weight)"), toDisp("F", ax.Qt), uF], [L("Efisiensi kelompok Eg (Converse–Labarre)", "Group efficiency Eg (Converse–Labarre)"), g.Eg, "–"],
    [`Qa ${L("tekan", "comp.")} = Qu·Eg/${nf(s.pfsC, 1)}`, toDisp("F", g.Qac), uF], [`Qa ${L("tarik", "tension")} = Qu,t/${nf(s.pfsT, 1)}`, toDisp("F", g.Qat), uF],
    [`Ha = Hu/${nf(s.pfsL, 1)} (Broms ${L("jepit", "fixed")})`, toDisp("F", g.Hal), uF], [L("Defleksi kepala per 1 kN (Winkler jepit)", "Head deflection per 1 kN (fixed Winkler)"), g.uH.y0 * 1000, "mm"],
    [L("Titik jepit Lf (Davisson–Robinson)", "Fixity depth Lf (Davisson–Robinson)"), g.Lf, "m"],
    ...(g.ns && g.nsfC ? [[L("Gesekan negatif — metode", "Negative skin friction — method"), g.ns.meth === "conv" ? L("konvensional (Qn = beban)", "conventional (Qn as load)") : L("terpadu Fellenius (NP)", "Fellenius unified (NP)"), ""],
      [L("Bidang netral NP (pada P maks)", "Neutral plane NP (at max P)"), g.nsfC.zn, "m"], [L("Gaya seret Qn", "Drag force Qn"), toDisp("F", g.nsfC.Qn), uF], [L("Gaya aksial maks di NP", "Max axial force at NP"), toDisp("F", g.nsfC.dem), uF],
      [L("Pa struktur tiang", "Pile structural Pa"), toDisp("F", g.Pstr), uF], [L("Penurunan downdrag kepala tiang", "Pile-head downdrag settlement"), g.nsfC.sHead * 1000, "mm"]] : [])], dec: [null, 3, null], align: ["l", "r", "l"] })
  t.push({ title: L("Reaksi tiang per kombinasi ASD (cap kaku)", "Pile reactions per ASD combination (rigid cap)"), cols: [L("Kode", "Code"), L("Rumus", "Formula"), `P ${L("total", "total")} (${uF})`, `P ${L("maks", "max")} (${uF})`, `P ${L("min", "min")} (${uF})`, `H/${L("tiang", "pile")} (${uF})`, "y (mm)", "Status"],
    rows: g.rows.map((x) => { const ok = x.okC && x.okT && x.okH; return { cells: [x.a.c.id, x.a.c.formula, toDisp("F", x.a.pk.P), toDisp("F", x.a.pk.max), toDisp("F", x.a.pk.min), toDisp("F", x.a.pk.H), x.y, ok ? "OK" : "NOT OK"], cls: ok ? "" : "bad" } }),
    dec: [null, null, 1, 1, 1, 2, 2, null], align: ["l", "l", "r", "r", "r", "r", "r", "l"] })
  return t
}
export function deepKv(s, g) {
  return { title: L("Pondasi dalam (tiang)", "Deep foundation (piles)"), rows: [[L("Jenis tiang", "Pile type"), pileName(s)],
    [L("Panjang di bawah cap", "Length below cap"), s.pL, "m", 2], [L("Jumlah & tata letak", "Number & layout"), `${g.n} (${g.nx} × ${g.ny} grid, s ${nf(s.psx, 2)} m, ce ${nf(s.pce, 2)} m)`],
    [L("Metode aksial", "Axial method"), axMeth(s)], ["FS " + L("tekan/tarik/lateral", "comp./tension/lateral"), `${s.pfsC} / ${s.pfsT} / ${s.pfsL}`],
    ...(g.st && g.st.s1 > 0 ? (() => { const k1 = g.st.Qpile / g.st.s1, Rs = Math.sqrt(Math.max(g.Bg, g.D) / g.D); return [
      [L("Pegas vertikal tiang kv = Q/s1 (Vesic)", "Pile vertical spring kv = Q/s1 (Vesic)"), `${nf(k1, 0)} kN/m (Q ${nf(toDisp("F", g.st.Qpile), 0)} ${uName("F")}, s1 ${nf(g.st.s1 * 1000, 2)} mm)`],
      [L("kv per tiang dalam kelompok (÷ √(Bg/D))", "kv per pile in group (÷ √(Bg/D))"), `${nf(k1 / Rs, 0)} kN/m`]] })() : []),
    ...(g.uH ? [[L("Pegas lateral kepala jepit kh = H/y (dengan p-multiplier)", "Fixed-head lateral spring kh = H/y (with p-multiplier)"), `${nf(1 / Math.max(g.uH.y0, 1e-12), 0)} kN/m (pm ${nf(g.pmF ?? 1, 2)})`]] : [])] }
}
export function deepSteps(s, g) {
  const F = (v) => `${nf(toDisp("F", v), 1)} ${uName("F")}`, ax = g.ax
  const helRows = ax.helical ? [
    ...ax.hel.map((h, i) => [`Helix ${i + 1} Ø${nf(h.Dh * 1000, 0)} mm`, h.type === "clay" ? "Qh = Ah·9·cu, Ah = π(Dh² − d²)/4" : "Qh = Ah·σ'v·Nq', Nq' = 1 + 0,56(12φ)^(φ/54)", `z ${nf(ax.z0 + h.z, 2)} m · Ah ${nf(h.Ah, 4)} m² · q ${nf(toDisp("Q", h.q), 0)} ${uName("Q")}`, F(h.Q)]),
    ["Qu", L("Σ Qh (gesek shaft diabaikan)", "Σ Qh (shaft friction ignored)") + (isFinite(ax.Qtq) ? " ≤ Kt·T" : ""), isFinite(ax.Qtq) ? `Kt·T = ${F(ax.Qtq)}` : "", F(ax.Qc)]] : null
  const rows = [
    ...(helRows || [[L("Luas ujung Ag", "Tip area Ag"), "π·D²/4", `D = ${nf(g.D, 3)} m`, `${nf(ax.Ag, 4)} m²`],
    [L("Gesek selimut", "Shaft friction"), s.pmeth === "spt" ? (s.pk === "bored" ? "fs = N60 ≤ 70 kPa (pasir); α·cu (lempung)" : "fs = 2·N60 ≤ 100 kPa (pasir); α·cu (lempung)") : s.pmeth === "cpt" ? "fs = qc/α_LCPC ≤ fs,maks" : (s.pk === "bored" ? "fs = 0,55cu; β·σ'v (β = 1,5 − 0,245√z)" : "fs = α·cu; K·σ'v·tan(φ − 5°) ≤ flim"), `z = ${nf(ax.z0, 2)} … ${nf(ax.tip.z, 2)} m`, F(ax.Qso)],
    [L("Tahanan ujung satuan", "Unit end bearing"), s.pmeth === "spt" ? "q = 40·N60·L/D ≤ 400·N60 (pancang); 9cu" : s.pmeth === "cpt" ? "q = kc·qc" : "q = Nq·σ'v ≤ qlim; 9cu", `${L("lapis ujung", "tip layer")}: ${ax.tip.type}`, `${nf(toDisp("Q", ax.q), 0)} ${uName("Q")}`],
    ["Qu", "Qs + q·Ag", "", F(ax.Qc)]]), ["Eg", "1 − θ·[(n−1)m + (m−1)n]/(90·m·n), θ = atan(D/s)", `m ${g.nx}, n ${g.ny}, s ${nf(s.psx, 2)}`, nf(g.Eg, 3)],
    ["Qa", "Qu·Eg/FS", `FS ${s.pfsC}`, F(g.Qac)], ["Pi", "P/n ± My·x/Σx² ± Mx·y/Σy²", `n = ${g.n}`, g.wC ? `${L("maks", "max")} ${F(g.wC.a.pk.max)} (${g.wC.a.c.id})` : "–"],
    [L("Lateral", "Lateral"), "Hu Broms (jepit) / FS", `FS ${s.pfsL}`, F(g.Hal)],
    ...(g.ns && g.nsfC ? [
      [L("Gesek negatif satuan", "Unit negative skin friction"), "qn = β·σ'v (σ'v " + L("sesudah timbunan", "after fill") + ")", `β ${nf(g.ns.beta[0], 2)} (${L("kohesif", "cohesive")}) / ${nf(g.ns.beta[1], 2)} (${L("granular", "granular")})`, ""],
      [L("Bidang netral NP", "Neutral plane NP"), L("Qd + Qn(zn) = Rs(zn→ujung) + Rt; s_tiang = s_tanah", "Qd + Qn(zn) = Rs(zn→toe) + Rt; s_pile = s_soil"), `Qd ${F(g.nsfC.Qd)}`, `${nf(g.nsfC.zn, 2)} m`],
      [L("Gaya seret Qn", "Drag force Qn"), "Σ qn·πD·Δz (z0 → NP)", "", F(g.nsfC.Qn)],
      [L("Pemeriksaan struktur", "Structural check"), g.ns.meth === "conv" ? "P + Qn ≤ Pa" : "Qd + Qn ≤ Pa", `Pa ${F(g.Pstr)}`, F(g.nsfC.dem)]] : []),
  ]
  const st = g.st, srows = [
    [L("Beban layan (A1)", "Service load (A1)"), "Q = D + Do + berat cap", "", F(g.a1 ? g.a1.R.P : 0)],
    [L("Pemendekan elastis", "Elastic shortening"), "se = (Qp + 0,5Qs)·L/(Ap·Ep)", `Qp ${nf(st.Qp, 1)}, Qs ${nf(st.Qs, 1)} kN`, `${nf(st.se * 1000, 2)} mm`],
    [L("Rakit ekuivalen", "Equivalent raft"), st.endB ? L("di ujung tiang", "at pile tip") : "z = z0 + 2L/3, 1H:4V", `B×L = ${nf(st.Br, 2)} × ${nf(st.Lr, 2)} m @ z ${nf(st.zr, 2)} m`, `q = ${nf(st.qnet, 1)} kPa`],
    [L("Penurunan rakit (segera + konsolidasi)", "Raft settlement (immediate + consolidation)"), "Steinbrenner + Terzaghi", st.raft ? `si ${nf(st.raft.si * 1000, 1)} + sc ${nf(st.raft.sc * 1000, 1)} mm` : st.error || "", st.raft ? `${nf(st.raft.s_life * 1000, 1)} mm` : "–"],
    ...(st.dd ? [[L("Downdrag (timbunan / MAT)", "Downdrag (fill / groundwater)"), L("s_tanah sisa pada bidang netral", "remaining soil settlement at neutral plane"), `NP ${nf(st.dd.zn, 2)} m (${st.dd.how === "np" ? L("analisis terpadu", "unified analysis") : st.dd.how})`, `${nf(st.sdd * 1000, 1)} mm`]] : []),
    [L("Total kelompok", "Group total"), st.dd ? "se + s,rakit + s,downdrag" : "se + s,rakit", "", `${nf(st.total * 1000, 1)} mm`], [L("Pembanding Vesic", "Vesic comparison"), "sg = s1·√(Bg/D)", `s1 ${nf(st.s1 * 1000, 2)} mm`, `${nf(st.sgV * 1000, 1)} mm`]]
  return [{ h: L("Pondasi dalam — kapasitas & reaksi tiang", "Deep foundation — pile capacity & reactions"), rows }, { h: L("Pondasi dalam — penurunan kelompok tiang", "Deep foundation — pile group settlement"), rows: srows }]
}

// ---------------------------------------------------------------- penurunan → blok hasil untuk modul (dangkal / dalam)
export function settleOf(kind, ctx, data, allowMm, label, mod) {
  const o = ctx.settle || {}
  const grp = L("Penurunan (langkah akhir, data tanah modul)", "Settlement (final step, module soil data)")
  if (kind === "deep") {
    const st = data.st, allow = allowMm > 0 ? allowMm : (o.allowDeep ?? 25)
    const check = chk(grp, L(`Penurunan kelompok tiang (${nf(o.life ?? 20, 0)} th) ≤ izin`, `Pile group settlement (${nf(o.life ?? 20, 0)} yr) ≤ allowable`), L("SNI 8460:2017 §10 · rakit ekuivalen", "SNI 8460:2017 §10 · equivalent raft"), st.total * 1000, allow, "mm",
      { d: 1, note: `se ${nf(st.se * 1000, 1)} + si ${nf(st.si * 1000, 1)} + sc ${nf(st.sc * 1000, 1)}${st.sdd ? ` + downdrag ${nf(st.sdd * 1000, 1)}` : ""} mm` })
    return { kind, label, mod, allow, life: o.life ?? 20, s: st.total * 1000, si: (st.se + st.si) * 1000, sc: st.sc * 1000, check, st, group: data.group }
  }
  const r = settleShallow(ctx.soil, data, o), allow = allowMm > 0 ? allowMm : (o.allow ?? 50)
  if (r.error) return { kind, label, mod, allow, life: o.life ?? 20, error: r.error, check: chk(grp, L("Penurunan pondasi", "Foundation settlement"), "SNI 8460:2017", 0, 1, "", { info: true, note: r.error }), foot: data }
  const x = r.res, sf = r.sf || 0
  const check = chk(grp, L(`Penurunan total (${nf(o.life ?? 20, 0)} th) ≤ izin`, `Total settlement (${nf(o.life ?? 20, 0)} yr) ≤ allowable`), "SNI 8460:2017 §9 · Steinbrenner + Terzaghi", (x.s_life + sf) * 1000, allow, "mm",
    { d: 1, note: `si ${nf(x.si * 1000, 1)} + sc ${nf((x.s_life - x.si) * 1000, 1)}${sf ? ` + ${L("timbunan", "fill")} ${nf(sf * 1000, 1)}` : ""} mm` })
  return { kind, label, mod, allow, life: o.life ?? 20, s: (x.s_life + sf) * 1000, si: x.si * 1000, sc: (x.s_life - x.si) * 1000, sf: sf * 1000, check, res: x, foot: data, layers: r.soil ? r.soil.layers : [] }
}
export function settleTable(sb) {
  if (sb.error) return null
  const rows = sb.kind === "deep" ? [
    [L("Pemendekan elastis tiang se", "Pile elastic shortening se"), `${nf(sb.st.se * 1000, 1)} mm`], [L("Rakit ekuivalen", "Equivalent raft"), `${nf(sb.st.Br, 2)} × ${nf(sb.st.Lr, 2)} m @ z = ${nf(sb.st.zr, 2)} m`],
    [L("Segera si (rakit)", "Immediate si (raft)"), `${nf(sb.st.si * 1000, 1)} mm`], [L("Konsolidasi sc (rakit)", "Consolidation sc (raft)"), `${nf(sb.st.sc * 1000, 1)} mm`],
    ...(sb.st.dd ? [[L("Downdrag di bidang netral", "Downdrag at neutral plane"), `${nf(sb.st.sdd * 1000, 1)} mm (NP ${nf(sb.st.dd.zn, 2)} m)`]] : []),
    [L("Total kelompok", "Group total"), `${nf(sb.s, 1)} mm`], [L("Pembanding Vesic", "Vesic comparison"), `${nf(sb.st.sgV * 1000, 1)} mm`], [L("Batas izin", "Allowable"), `${nf(sb.allow, 0)} mm`]]
    : [[L("Bentuk & ukuran", "Shape & size"), sb.foot.shape === "lingkaran" ? `Ø ${nf(sb.foot.B, 2)} m` : `${nf(sb.foot.B, 2)} × ${nf(sb.foot.L, 2)} m`], [L("Kedalaman dasar Df", "Base depth Df"), `${nf(sb.foot.Df, 2)} m`],
      [L("q bruto / bersih", "Gross / net q"), `${nf(toDisp("Q", sb.res.q_gross), 1)} / ${nf(toDisp("Q", sb.res.q_net), 1)} ${uName("Q")}`], [L("Penurunan segera si", "Immediate settlement si"), `${nf(sb.res.si * 1000, 1)} mm`],
      [L("Konsolidasi sc (+ sekunder)", "Consolidation sc (+ secondary)"), `${nf(sb.sc, 1)} mm`], ...(sb.sf ? [[L("Sisa penurunan tanah akibat timbunan / MAT", "Remaining ground settlement from fill / groundwater"), `${nf(sb.sf, 1)} mm`]] : []),
      [L(`Total ${nf(sb.life, 0)} tahun`, `Total ${nf(sb.life, 0)} years`), `${nf(sb.s, 1)} mm`], ["t90", sb.res.t90 == null ? "–" : `${nf(sb.res.t90, 2)} ${L("tahun", "yr")}`], [L("Batas izin", "Allowable"), `${nf(sb.allow, 0)} mm`],
      ...(sb.res.si > 1e-6 ? [[L("Koefisien reaksi tanah ks = q_net/s (segera / jangka panjang)", "Subgrade modulus ks = q_net/s (immediate / long-term)"), `${nf(sb.res.q_net / sb.res.si, 0)} / ${nf(sb.res.q_net / Math.max(sb.res.s_life, 1e-6), 0)} kN/m³`]] : [])]
  return { title: L("Penurunan pondasi — ringkasan", "Foundation settlement — summary"), cols: [L("Besaran", "Quantity"), L("Nilai", "Value")], rows, align: ["l", "r"],
    note: L("Profil & parameter tanah dari data tanah modul; umur rencana, metode tegangan dan batas izin dari kriteria penurunan proyek (bagian Penurunan di halaman modul).", "Soil profile & parameters from the module soil data; design life, stress method and limits from the project settlement criteria (Settlement section on the module page).") }
}

// ---------------------------------------------------------------- paket untuk modul berbasis telapak (vessel, trafo, dinamis)
// res: [{ m, r }] hasil analyzeFooting dengan m.piles
export function deepBundle(s, ctx, res, crit, mod, nm, sAllow) {
  const gs = res.map(({ m, r }) => deepFooting(s, ctx, m, r, crit))
  const lab = (i) => res[i].m.label
  const checks = []
  gs.forEach((g, i) => g.checks.forEach((c) => checks.push(lab(i) ? { ...c, grp: `${c.grp} · ${lab(i)}` } : c)))
  const g0 = gs.reduce((a, b) => (b.wC && (!a.wC || b.wC.a.pk.max > a.wC.a.pk.max) ? b : a), gs[0])
  const settle = settleOf("deep", ctx, { st: g0.st }, sAllow, nm, mod)
  settle.group = { D: g0.D, Lp: s.pL, n: g0.n, Bg: g0.Bg, Lg: g0.Lg, Q: g0.a1 ? g0.a1.R.P : 0, z0: res[0].m.Df, Qb: g0.ax.Qb, Qu: g0.ax.Qc, qb: g0.ax.q, Ap: g0.pp.ApSt, Ep: g0.pp.bored ? g0.pp.Ep : E_STEEL * 1000, driven: !g0.pp.bored }
  checks.push(settle.check)
  const tables = gs.flatMap((g, i) => deepTables(s, g).map((t) => (lab(i) ? { ...t, title: `${t.title} · ${lab(i)}` } : t)))
  const stt = settleTable(settle); if (stt) tables.push(stt)
  const drawings = res.map(({ m }, i) => ({ make: (md) => pilePlan(m, gs[i], palette(md), lab(i) ? `${L("Denah pile cap", "Pile cap plan")} · ${lab(i)}` : undefined), cap: `${L("Denah tiang & reaksi (ASD penentu)", "Pile layout & reactions (governing ASD)")}${lab(i) ? " · " + lab(i) : ""}`, maxH: 300 }))
  drawings.push({ make: (md) => pileSection(res[0].m, s, g0, ctx.soil, palette(md)), cap: L("Potongan tiang & profil tanah", "Pile section & soil profile"), maxH: 300 })
  const uF = uName("F")
  const metrics = [
    { lab: L("Qa tekan / tiang", "Qa compression / pile"), val: toDisp("F", g0.Qac), d: 0, unit: uF },
    { lab: L("P maks / tiang (ASD)", "Max P / pile (ASD)"), val: toDisp("F", g0.wC ? g0.wC.a.pk.max : 0), d: 0, unit: uF },
    { lab: L("Jumlah tiang", "Number of piles"), val: `${gs.reduce((a, g) => a + g.n, 0)} × Ø${nf(s.pD, 0)}` },
    { lab: L("Penurunan kelompok", "Group settlement"), val: settle.s ?? 0, d: 1, unit: "mm" },
  ]
  return { gs, g0, checks, tables, kv: deepKv(s, g0), steps: deepSteps(s, g0), drawings, settle, metrics, draw: { s, D: g0.D, nTot: gs.reduce((a, g) => a + g.n, 0), n: g0.n } }
}
export function shallowSettle(ctx, foot, sAllow) {
  const settle = settleOf("shallow", ctx, foot, sAllow, foot.label, foot.mod)
  return { settle, table: settleTable(settle) }
}

// ---------------------------------------------------------------- ALUR PERHITUNGAN (ditampilkan di atas hasil, ikut lembar hitung & PDF)
const F_ = (v, d = 0) => `${nf(toDisp("F", v), d)} ${uName("F")}`, Q_ = (v, d = 0) => `${nf(toDisp("Q", v), d)} ${uName("Q")}`
const chkSum = (checks) => { const real = checks.filter((c) => !c.info), bad = real.filter((c) => !c.ok).length, g = govern(checks); return { n: real.length, bad, g } }
// o: { sp1, I, P, M, cP, loadSub, n, layout, cap, rebar, checks, settle, auto, nAx }
export function flowDeep(o) {
  const sp = o.sp1, I = o.I, cs = chkSum(o.checks)
  const govN = o.gov ? ` · ${L("penentu", "governing")}: ${o.gov}` : ""
  return [
    { ic: "pile", t: L("Kapasitas tiang tunggal", "Single pile capacity"), v: `Qa ${F_(sp.Qad)}`, f: sp.ns ? (sp.ns.meth === "conv" ? L("Qa = (Qu − Rs,atas NP)/FS − Qn ≤ Pa − Qn", "Qa = (Qu − Rs,above NP)/FS − Qn ≤ Pa − Qn") : L("Qa = min(Qu/FS; Pa), Qd + Qn ≤ Pa di NP", "Qa = min(Qu/FS; Pa), Qd + Qn ≤ Pa at NP")) : L("Qa = min(Qu/FS; Pa struktur)", "Qa = min(Qu/FS; structural Pa)"), sub: `${pileName(I, true)} · L ${nf(I.pL, 1)} m · ${axMeth(I).split(" (")[0]} · ${L("tarik", "tension")} ${F_(sp.Qat)} · ${L("lateral", "lateral")} ${F_(sp.Ha, 1)}${sp.ns ? ` · ${L("gesekan negatif", "neg. skin friction")}: NP ${nf(sp.ns.r.zn, 1)} m, Qn ${F_(sp.ns.r.Qn)}` : ""}${I.pSrc !== "own" ? " · " + L("tab Tanah", "Soil tab") : ""}` },
    { ic: "loads", t: L("Beban struktur atas", "Superstructure loads"), v: `P ${F_(o.P)}`, f: L("P = Σ beban + berat cap & urugan (ASD terbesar)", "P = Σ loads + cap & backfill weight (max ASD)"), sub: `${o.loadSub || ""}${o.cP ? ` · ${o.cP}` : ""}${o.M ? ` · M ${nf(toDisp("M", o.M), 0)} ${uName("M")}` : ""}` },
    { ic: "group", t: L("Kebutuhan tiang", "Required piles"), v: `n = ${o.n}`, f: L("n ≥ P/(Qa·Eg), cek momen: Pi = P/n ± M·x/Σx²", "n ≥ P/(Qa·Eg), moment check: Pi = P/n ± M·x/Σx²"), sub: `P/Qa = ${nf(o.nAx, 2)} → ${o.layout}${o.auto ? govN : " (" + L("manual", "manual") + ")"}` },
    { ic: "found", t: o.capTitle || L("Ukuran pile cap", "Pile cap size"), v: o.cap, f: o.capF || L("B = (nx−1)s + 2ce ≥ denah peralatan; tebal dari geser & pons", "B = (nx−1)s + 2ce ≥ equipment footprint; depth from shear & punching"), sub: o.capSub || "" },
    { ic: "ruler", t: L("Penulangan", "Reinforcement"), v: o.rebar, f: L("As dari Mu (reaksi tiang), ≥ As min", "As from Mu (pile reactions), ≥ As min"), sub: o.rebarSub || "" },
    { ic: "check", t: L("Pemeriksaan", "Checks"), v: cs.bad ? `${cs.bad} ${L("tidak OK", "not OK")}` : `${cs.n}/${cs.n} OK`, f: L("UR = demand/kapasitas ≤ 1", "UR = demand/capacity ≤ 1"), sub: cs.g ? `UR ${L("maks", "max")} ${nf(cs.g.ur, 3)} — ${cs.g.item}` : "", ok: !cs.bad },
    { ic: "settle", t: L("Penurunan", "Settlement"), v: o.settle && o.settle.s != null ? `${nf(o.settle.s, 1)} mm` : "–", f: L("se + si + sc ≤ s izin", "se + si + sc ≤ s allow"), sub: o.settle && o.settle.s != null ? `${L("izin", "allow.")} ${nf(o.settle.allow, 0)} mm` : "", ok: o.settle && o.settle.s != null ? o.settle.s <= o.settle.allow : undefined },
  ]
}
// o: { q (hasil qaFor), P, M, cP, loadSub, A, size, auto, rebar, checks, settle }
export function flowShallow(o) {
  const cs = chkSum(o.checks)
  return [
    { ic: "soil", t: L("Daya dukung izin tanah", "Allowable soil bearing"), v: `qa ${Q_(o.q.qa)}`, f: o.q.src === "soil" ? o.q.r.txt : L("manual", "manual"), sub: o.q.src === "soil" ? `${L("data tanah", "soil data")} · FS ${nf(o.q.r.FS, 1)} · ${o.q.r.gov}` : L("diisi manual", "entered manually") },
    { ic: "loads", t: L("Beban struktur atas", "Superstructure loads"), v: `P ${F_(o.P)}`, f: L("P = Σ beban + berat pondasi & urugan (ASD terbesar)", "P = Σ loads + foundation & backfill weight (max ASD)"), sub: `${o.loadSub || ""}${o.cP ? ` · ${o.cP}` : ""}${o.M ? ` · M ${nf(toDisp("M", o.M), 0)} ${uName("M")}` : ""}` },
    { ic: "found", t: L("Ukuran telapak", "Footing size"), v: o.size, f: L("A ≥ P/qa, lalu cek eksentrisitas, kontak, guling, geser", "A ≥ P/qa, then eccentricity, contact, overturning, sliding"), sub: `A ${L("perlu", "req.")} ≈ ${nf(o.P / Math.max(o.q.qa, 1), 2)} m² · A ${L("pakai", "used")} ${nf(o.A, 2)} m²${o.sizeNote ? " · " + o.sizeNote : o.auto ? ` · ${L("otomatis", "automatic")}${o.gov ? ` · ${L("penentu", "governing")}: ${o.gov}` : ""}` : " · " + L("manual", "manual")}` },
    { ic: "ruler", t: L("Tebal & penulangan", "Depth & reinforcement"), v: o.rebar, f: L("tebal dari geser satu arah & pons; As dari Mu", "depth from one-way & punching shear; As from Mu"), sub: o.rebarSub || "" },
    { ic: "check", t: L("Pemeriksaan", "Checks"), v: cs.bad ? `${cs.bad} ${L("tidak OK", "not OK")}` : `${cs.n}/${cs.n} OK`, f: L("UR = demand/kapasitas ≤ 1", "UR = demand/capacity ≤ 1"), sub: cs.g ? `UR ${L("maks", "max")} ${nf(cs.g.ur, 3)} — ${cs.g.item}` : "", ok: !cs.bad },
    { ic: "settle", t: L("Penurunan", "Settlement"), v: o.settle && o.settle.s != null ? `${nf(o.settle.s, 1)} mm` : "–", f: L("si + sc ≤ s izin", "si + sc ≤ s allow"), sub: o.settle && o.settle.s != null ? `${L("izin", "allow.")} ${nf(o.settle.allow, 0)} mm` : "", ok: o.settle && o.settle.s != null ? o.settle.s <= o.settle.allow : undefined },
  ]
}
export const flowStep = (flow) => ({ h: L("Alur perhitungan (ringkas)", "Calculation flow (summary)"), rows: flow.map((f, i) => [`${i + 1}. ${f.t}`, f.f || "", f.sub || "", f.v]) })
// beban vertikal ASD terbesar di dasar pondasi (termasuk berat pondasi)
export function maxLoad(rows) {
  let w = null
  for (const a of rows) if (!w || a.R.P > w.R.P) w = a
  return w ? { P: w.R.P, M: Math.hypot(w.R.Mx || 0, w.R.My || 0), cP: w.c.id } : { P: 0, M: 0, cP: "" }
}

// ---------------------------------------------------------------- gambar: denah tiang & reaksi
export function pilePlan(m, g, P, title) {
  const W = 760, H = 520, s = root(W, H, P, L("Denah tiang", "Pile plan"))
  const poly = planPoly(m.shape, m.B, m.L), xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const k = Math.min((W - 220) / (x1 - x0), (H - 120) / (y1 - y0)), cx = (W - 140) / 2 + 20, cy = H / 2 + 14
  const X = (x) => cx + x * k, Y = (y) => cy - y * k
  const ttl = L("Denah pile cap & letak tiang", "Pile cap plan & pile layout") + (m.label ? ` · ${m.label}` : "")
  scaled(s, k, { cap: ttl })
  T(s, 20, 30, P.cad ? ttl : title || L("Denah pile cap · reaksi tiang kombinasi ASD penentu", "Pile cap plan · pile reactions, governing ASD combination"), { c: P.ink, fs: 14, b: true })
  s.append(sv("polygon", { points: poly.map(([x, y]) => `${X(x).toFixed(PX.d)},${Y(y).toFixed(PX.d)}`).join(" "), fill: P.concL, stroke: P.ink, "stroke-width": 2.5 }))
  // ringwall di atas tiang: lubang dalam (lantai di atas urugan pad)
  if (m.ring && m.ringIn > 0) s.append(sv("circle", { cx: X(0), cy: Y(0), r: m.ringIn * k, fill: P.sand, stroke: P.ink, "stroke-width": 2.5, opacity: 0.9 }))
  for (const p of m.peds || []) {
    const pp = pedPoly(p)
    if (!pp) s.append(sv("circle", { cx: X(p.x), cy: Y(p.y), r: p.bx * k / 2, fill: "none", stroke: P.ink, "stroke-width": 2, "stroke-dasharray": "6 4" }))
    else s.append(sv("polygon", { points: pp.map(([x, y]) => `${X(x).toFixed(PX.d)},${Y(y).toFixed(PX.d)}`).join(" "), fill: "none", stroke: P.ink, "stroke-width": 2, "stroke-dasharray": "6 4" }))
  }
  const gv = g.wC ? g.wC.a : null, Qa = g.Qac
  const col = (f) => (f > 1 ? P.bad : f > 0.85 ? P.acc : P.ok)
  m.piles.forEach((p, j) => {
    const R = gv ? gv.pk.Pi[j] : 0, f = R / Qa
    const c = sv("circle", { cx: X(p.x), cy: Y(p.y), r: lim(P, g.D * k / 2, 7), fill: P.pile || (R < 0 ? P.water : col(f)), stroke: "#fff", "stroke-width": 2, class: "dz-pop" })
    c.style.setProperty("--i", j); s.append(c)
    if (m.piles.length <= 40) T(s, X(p.x), Y(p.y) - lim(P, g.D * k / 2, 7) - 5, P.cad ? `P${j + 1}` : nf(toDisp("F", R), 0), { c: P.ink, fs: 10.5, a: "middle" })
  })
  if (m.piles.length > 1) {
    const sorted = [...m.piles].sort((a, b) => a.y - b.y || a.x - b.x), a = sorted[0], b = sorted.find((q) => Math.abs(q.y - a.y) < 1e-6 && q.x > a.x + 1e-6)
    if (b) dim(s, X(a.x), Y(a.y) + 34, X(b.x), Y(a.y) + 34, `s = ${nf(b.x - a.x, 2)} m`, P)
  }
  const lx = W - 120
  if (P.cad) { dim(s, X(x0), Y(y0) + 60, X(x1), Y(y0) + 60, `${nf(x1 - x0, 2)} m`, P); dim(s, X(x1) + 24, Y(y1), X(x1) + 24, Y(y0), `${nf(y1 - y0, 2)} m`, P, 0, true) }
  else [[P.ok, "≤ 0,85 Qa"], [P.acc, "0,85–1,0 Qa"], [P.bad, "> Qa"], [P.water, L("tarik", "tension")]].forEach(([c, t], i) => { s.append(sv("circle", { cx: lx, cy: 80 + i * 26, r: 8, fill: c })); T(s, lx + 14, 84 + i * 26, t, { c: P.ink, fs: 11 }) })
  T(s, 20, H - 16, P.cad ? `${g.n} × Ø${nf(g.D * 1000, 0)} mm` : gv ? `${gv.c.id} · ${g.n} ${L("tiang", "piles")} · P ${L("maks", "max")} ${nf(toDisp("F", gv.pk.max), 0)} / Qa ${nf(toDisp("F", Qa), 0)} ${uName("F")}` : "", { c: P.mut, fs: 12 })
  return s
}
// potongan sederhana: telapak/cap + tiang + lapisan tanah
export function pileSection(m, s0, g, ds, P) {
  const W = 760, H = 460, s = root(W, H, P, L("Potongan pondasi tiang", "Pile foundation section"))
  const Bx = m.B, depth = m.Df + s0.pL + 2, k1 = (H - 70) / depth, k2 = (W - 320) / Math.max(Bx, 1), kx = P.cad ? Math.min(k1, k2) : k2, ky = P.cad ? kx : k1, cx = (W - 120) / 2 + 30, top = 40
  const X = (x) => cx + x * kx, Y = (z) => top + z * ky
  if (P.cad) scaled(s, kx)
  T(s, 20, 26, L("Potongan · tiang & profil tanah", "Section · piles & soil profile"), { c: P.ink, fs: 14, b: true })
  for (const l of soilBlocks(ds)) { if (l.z0 > depth) break; const hh = (Math.min(l.z1, depth) - l.z0) * ky; Rect(s, 20, Y(l.z0), W - 40, hh, l.fill ? P.fillS || P.sand : l.coh ? P.clay : P.sand, null, { op: l.fill ? 0.8 : 0.45 }); if (hh >= 18) T(s, W - 26, Y(l.z0) + 16, `${l.fill ? L("Timbunan", "Fill") + " · " : ""}${l.n > 1 ? "≈ " : ""}${l.coh ? "cu " + nf(l.cu, 0) : "φ " + nf(l.phi, 0) + "°"} · N60 ${nf(l.N60, 0)}`, { c: P.ink, fs: 10.5, a: "end" }) }
  if (ds.gwt < depth) { s.append(sv("line", { x1: 20, x2: W - 20, y1: Y(ds.gwt), y2: Y(ds.gwt), stroke: P.water, "stroke-width": 2, "stroke-dasharray": "8 5" })); T(s, 26, Y(ds.gwt) - 5, `▽ MAT ${nf(ds.gwt, 1)} m`, { c: P.water, fs: 11 }) }
  s.append(sv("line", { x1: 20, x2: W - 20, y1: Y(0), y2: Y(0), stroke: P.ink, "stroke-width": 2 }))
  // ringwall di atas tiang: dua potongan balok cincin, hanya tiang di dekat garis potong
  const bw = m.ring ? Math.max(m.B / 2 - (m.ringIn || 0), 0.3) : 0
  if (m.ring) for (const x0 of [-Bx / 2, Bx / 2 - bw]) Rect(s, X(x0), Y(m.Df - m.t), bw * kx, m.t * ky, P.conc, P.ink, { sw: 2 })
  else Rect(s, X(-Bx / 2), Y(m.Df - m.t), Bx * kx, m.t * ky, P.conc, P.ink, { sw: 2 })
  // ringwall: per baris & sisi, tiang terdekat garis potong (y = 0)
  const near = new Map(); if (m.ring) for (const p of m.piles) { const k = `${p.row || 0}${p.x < 0 ? "L" : "R"}`, q = near.get(k); if (!q || Math.abs(p.y) < Math.abs(q.y)) near.set(k, p) }
  const pcut = m.ring ? [...near.values()] : m.piles
  const xsU = [...new Set((pcut.length ? pcut : m.piles).map((p) => Math.round(p.x * 1000) / 1000))]
  const hel = isHel(s0), wP = lim(P, (hel ? s0.pD / 1000 : g.D) * kx, 4), hs = hel ? helM(s0) : []
  xsU.forEach((x, i) => {
    const r = Rect(s, X(x) - wP / 2, Y(m.Df), wP, s0.pL * ky, P.pile || (s0.pk === "bored" ? P.concD : P.steel), P.ink, { sw: 1, cls: "dz-grow" }); r.style.setProperty("--i", i)
    let z = s0.pL; for (const Dh of hs) { s.append(sv("ellipse", { cx: X(x), cy: Y(m.Df + z), rx: lim(P, Dh * kx / 2, 6), ry: 3, fill: "none", stroke: P.steel, "stroke-width": 2.5 })); z -= 3 * Dh }
  })
  dim(s, X(-Bx / 2) - 22, Y(m.Df), X(-Bx / 2) - 22, Y(m.Df + s0.pL), `Lp = ${nf(s0.pL, 1)} m`, P, -94, true)
  T(s, X(Bx / 2) + 10, Y(m.Df) + 4, `Df ${nf(m.Df, 2)} m`, { c: P.mut, fs: 11 })
  T(s, 20, H - 12, `${g.n} × ${pileName(s0, true)} · Qa ${nf(toDisp("F", g.Qac), 0)} ${uName("F")} · ${axMeth(s0)}`, { c: P.mut, fs: 12 })
  return s
}

// ---------------------------------------------------------------- sketsa parameter tipe pondasi
export function skFound(st, o = {}) {
  const P = palette("screen"), W = 620, H = 270, title = isDeep(st) ? L("Pondasi dalam — tiang di bawah pile cap", "Deep foundation — piles under pile cap") : L("Pondasi dangkal — telapak/mat", "Shallow foundation — footing/mat")
  const s = root(W, H, P, title)
  T(s, 14, 22, title, { c: P.ink, fs: 12.5, b: true }); T(s, W - 14, 22, L("sketsa tidak berskala", "not to scale"), { c: P.mut, fs: 10, a: "end" })
  const gy = 74, fx = 190, fw = 240, ft = 34, fy = gy + 30
  Rect(s, 14, gy, W - 28, H - gy - 6, P.sand, null, { op: 0.35 })
  s.append(sv("line", { x1: 14, y1: gy, x2: W - 14, y2: gy, stroke: P.ink, "stroke-width": 2 }))
  Rect(s, fx + fw / 2 - 34, gy - 30, 68, fy - gy + 30, P.conc, P.concD)
  Rect(s, fx, fy, fw, ft, P.conc, P.concD, { sw: 2 })
  const dv = (x, y1, y2, t, left) => { s.append(sv("line", { x1: x, y1, x2: x, y2, stroke: P.mut, "stroke-width": 1.3 })); [y1, y2].forEach((y) => s.append(sv("line", { x1: x - 6, x2: x + 6, y1: y, y2: y, stroke: P.mut }))); T(s, x + (left ? -8 : 8), (y1 + y2) / 2 + 4, t, { c: P.acc, fs: 11.5, b: true, a: left ? "end" : "start" }) }
  dv(fx + fw + 26, gy, fy + ft, "Df")
  if (isDeep(st)) {
    const n = 4, x0 = fx + 40, sp = (fw - 80) / (n - 1), py = fy + ft, ph = H - py - 40, pw = 12
    for (let i = 0; i < n; i++) Rect(s, x0 + i * sp - pw / 2, py, pw, ph, st.pk === "bored" ? P.concD : P.steel, P.ink, { sw: 1 })
    const tick = (x, y) => s.append(sv("line", { x1: x, x2: x, y1: y - 5, y2: y + 5, stroke: P.mut, "stroke-width": 1.3 }))
    // ce: tepi cap ke pusat tiang pertama (di atas cap)
    const yc = fy - 12
    s.append(sv("line", { x1: fx, x2: x0, y1: yc, y2: yc, stroke: P.mut, "stroke-width": 1.3 })); tick(fx, yc); tick(x0, yc)
    s.append(sv("line", { x1: x0, x2: x0, y1: yc, y2: fy, stroke: P.mut, "stroke-width": 1, "stroke-dasharray": "3 3" }))
    T(s, (fx + x0) / 2, yc - 7, `ce ${nf(st.pce, 2)} m`, { c: P.acc, fs: 11, b: true, a: "middle" })
    // s: jarak antar tiang (di bawah)
    const ys = H - 26
    s.append(sv("line", { x1: x0, x2: x0 + sp, y1: ys, y2: ys, stroke: P.mut, "stroke-width": 1.3 })); tick(x0, ys); tick(x0 + sp, ys)
    T(s, x0 + sp / 2, ys + 17, `s = ${nf(st.psx, 2)} m`, { c: P.acc, fs: 11.5, b: true, a: "middle" })
    dv(fx - 22, py, py + ph, `Lp = ${nf(st.pL, 1)} m`, true)
    const xl = x0 + 3 * sp
    s.append(sv("line", { x1: xl - pw / 2, x2: xl + pw / 2, y1: py + ph * 0.45, y2: py + ph * 0.45, stroke: P.ink, "stroke-width": 1.2 }))
    T(s, xl + pw / 2 + 8, py + ph * 0.45 + 4, isHel(st) ? `helix ${helM(st).map((v) => nf(v * 1000, 0)).join("/")} mm` : `D = ${nf(st.pD, 0)} mm${st.pk === "pipe" ? ` · t ${nf(st.pt, 1)}` : ""}`, { c: P.acc, fs: 11.5, b: true })
    T(s, 14, 44, `${st.pk === "bored" ? L("Tiang bor beton", "Bored concrete piles") : isHel(st) ? L("Tiang helical (ulir baja)", "Helical piles (steel screw)") : L("Tiang pipa baja", "Steel pipe piles")} · ${axMeth(st)} · ${L("data tab Tanah", "Soil tab data")}`, { c: P.mut, fs: 11 })
  } else {
    for (let i = 0; i <= 8; i++) { const x = fx + 8 + i * (fw - 16) / 8; s.append(sv("line", { x1: x, y1: fy + ft + 34, x2: x, y2: fy + ft + 8, stroke: P.arw, "stroke-width": 2 })); s.append(sv("polygon", { points: `${x},${fy + ft + 4} ${x - 4},${fy + ft + 12} ${x + 4},${fy + ft + 12}`, fill: P.arw })) }
    s.append(sv("line", { x1: fx, x2: fx + fw, y1: fy + ft + 34, y2: fy + ft + 34, stroke: P.arw, "stroke-width": 2 }))
    T(s, fx + fw / 2, fy + ft + 56, st.qaSrc === "manual" ? `qa = ${nf(toDisp("Q", st.qa), 0)} ${uName("Q")} (manual)` : L("qa dari data tanah — memakai B, L, Df pondasi ini", "qa from soil data — using this footing's B, L, Df"), { c: P.acc, fs: 11.5, b: true, a: "middle" })
    s.append(sv("line", { x1: fx, x2: fx + fw, y1: fy - 12, y2: fy - 12, stroke: P.mut })); T(s, fx + fw / 2 + 52, fy - 16, "B × L", { c: P.acc, fs: 11.5, b: true, a: "middle" })
    T(s, 14, 44, L("Tekanan kontak q ≤ qa (tanpa tarik), stabilitas guling/geser", "Contact pressure q ≤ qa (no tension), overturning/sliding stability"), { c: P.mut, fs: 11 })
  }
  return s
}
export { QA_METHOD }
