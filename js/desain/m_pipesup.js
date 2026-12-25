// Modul halaman: Pipe Support — stanchion & goal post (1–2 tingkat), pipa di atasnya (berat, isi, uji hidro, gesek, angin, gempa), rangka 2D + AISC 360,
// base plate & baut angkur + pedestal & telapak / pile cap, atau kaki tiang pipa tertanam (Broms + Winkler).
import { L, nf, toDisp, uName, uFac, expandCombos, barA, chk } from "./core.js"
import { GRADES, ANCHOR, ANCHOR_D } from "./steel.js"
import { analyzeFooting, autoPedBars } from "./footing.js"
import { ldh, manBars } from "./rc.js"
import { el, layersEditor, loadsEditor, addUserLoads } from "./ui.js"
import { footFrom } from "./settle.js"
import { rebarFields, rbOf, DEEP0, fdSection, qaFor, qaNote, isDeep, deepBundle, shallowSettle, effPile, autoCap, autoFoot, singlePile, flowDeep, flowShallow, flowStep, maxLoad, soilSection, soilFields, soilBadge, pileLayout } from "./deep.js"
import { palette, footingPlan } from "./draw.js"
import { axialPipe } from "./pile.js"
import { pileAxial, pileLayers, AXIAL_METHOD } from "./soil.js"
import { pileModel } from "./pole.js"
import * as ps from "./pipesup.js"
import { fig3d } from "./view3d.js"
import { nameCells } from "../icons.js"
import { pipesup3d } from "./model3d.js"
import { skSupport, skPipes, skBase, skWeld, supportElev, supportSide, legProfile } from "./pipesup_draw.js"
import { mtoBag, mtoFooting, pileOf, steelMember, weldMto, plateKg, MTO_NOTE } from "./mto.js"

export const id = "pipesup"
export const icon = "pipesup"
export const title = () => L("Pipe Support (Stanchion & Goal Post)", "Pipe Support (Stanchion & Goal Post)")
export const blurb = () => L("Stanchion kepala T/L & goal post 1–2 tingkat dengan 1–8 pipa di atasnya: beban pipa dari span, gesek, angin, gempa; rangka 2D + AISC 360; las balok–kolom & base plate; base plate & baut angkur + telapak/pile cap, atau kaki tiang pipa tertanam.", "T/L-head stanchions & 1–2 tier goal posts carrying 1–8 pipes: pipe loads from spans, friction, wind, seismic; 2D frame + AISC 360; beam–column & base plate welds; base plate & anchors + footing/pile cap, or embedded pipe-pile legs.")
export const codes = "PIP STC01015 · ASCE 7-22 · SNI 1726:2019 · AISC 360-16 (J2 las) · AWS D1.1 · AISC DG1 · ACI 318 Bab 17 · SNI 2847:2019 · SNI 8460:2017 · API RP 2GEO"

const FLUID = { gas: 60, oil: 850, water: 1000, cond: 700, empty: 0 }
export const pipeRow = (nps, x, o = {}) => { const [OD, t] = ps.NPS[nps]; return { nps, sch: "S", OD, t, fluid: "oil", rho: 850, ti: 0, rhoI: 150, L: 6, x, tier: 1, fy: 0, fx: 0, ...o } }
export function defaults() {
  return {
    ...DEEP0, kind: "goalpost", H: 2.0, H1: 1.2, tiers: 1, S: 1.6, ov: 0.3, head: "T", aL: 0.4, aR: 0.4,
    colSec: "H150", beamSec: "H150", cD: 219.1, cT: 8.18, bD: 168.3, bT: 7.11, colAxis: "x", conn: "rigid", base: "fixed", grade: "BJ41", Fy: 250, Fu: 410, ca: 1,
    nP: 2, jDet: "side", wType: "fillet", wS: 6, wSb: 6, FEXX: 483,
    pipes: [pipeRow("8", -0.4), pipeRow("6", 0.4)], mu: 0.3, Cfp: 0.7, Cfs: 2.0, Gs: 0.85, R: 3.5, Ie: 1.0, method: "cs", limB: 240, limD: 100,
    fdn: "footing", pbx: 0.5, pby: 0.5, hp: 0.6, bpX: 300, bpY: 300, bpT: 20, bpFy: 250, nb: 4, bd: 20, bg: "F1554_36", gX: 200, gY: 200, hef: 400,
    fType: "comb", B: 2.6, Lf: 1.2, t: 0.4, Df: 1.0, fc: 25, fy: 420, cover: 75, db: 13, pBar: "auto", rhoP: 0.5, nBars: 8, dbP: 16,
    gs: 18, qa: 100, muB: 0.45, fsOT: 1.5, fsSL: 1.5, tempFac: 1, minContact: 0.5, sAllow: 0,
    lgL: 9, lgOpen: true, ameth: "api", layers: [{ h: 3, type: "clay", g: 16, cu: 20, phi: 0, nh: 0 }, { h: 6, type: "clay", g: 17, cu: 40, phi: 0, nh: 0 }, { h: 20, type: "sand", g: 19, cu: 0, phi: 32, nh: 0 }], gwt: 1,
    fsC: 2.5, fsT: 3.0, fsL: 2.5, yAllow: 25, thAllow: 1.0, extra: [],
  }
}
const BAR = { 13: "D13", 16: "D16", 19: "D19", 22: "D22", 25: "D25" }
const gradeOpts = () => ({ ...Object.fromEntries(Object.entries(GRADES).map(([k, g]) => [k, `${g.nm} (Fy ${g.fy})`])), custom: L("Lainnya (isi Fy)", "Other (enter Fy)") })
const secOpts = (pipeOnly) => Object.fromEntries(ps.SEC_KEYS.filter((k) => !pipeOnly || !ps.HSEC[k]).map((k) => [k, k === "pipeC" ? L("Pipa — isi D & t", "Pipe — enter D & t") : ps.secOf(k).nm]))

// ---------------------------------------------------------------- jumlah & susunan pipa
const r01 = (v) => Math.round(v * 100) / 100
// susun x pipa merata pada balok per tingkat: goal post di antara kolom (S), stanchion kepala T/L di sepanjang lengan, tanpa lengan → x = 0
export function arrangePipes(st) {
  const two = st.kind === "goalpost" && st.tiers === 2, [x0, x1] = st.kind === "goalpost" ? [-st.S / 2, st.S / 2] : ps.pipeRange(st)
  for (const t of two ? [1, 2] : [0]) {
    const grp = st.pipes.filter((p) => !two || (p.tier || 1) === t), n = grp.length
    grp.forEach((p, i) => { p.x = x1 - x0 < 1e-6 ? 0 : n === 1 && st.kind !== "goalpost" && ps.armsOf(st).aL > 0 ? 0 : r01(x0 + (i + 0.5) * (x1 - x0) / n) })
  }
}
export function setPipeCount(st, n) {
  n = Math.max(1, Math.min(8, Math.round(n)))
  if (n < st.pipes.length) st.pipes = st.pipes.slice(0, n)
  while (st.pipes.length < n) { const last = st.pipes[st.pipes.length - 1]; st.pipes.push(last ? { ...last } : pipeRow("6", 0)) }
  arrangePipes(st)
}
const noArm = (st) => st.kind === "stanchion" && !(ps.armsOf(st).aL > 0 || ps.armsOf(st).aR > 0)

// ---------------------------------------------------------------- editor tabel pipa
const pNum = (s) => { const v = parseFloat(String(s).trim().replace(",", ".")); return isFinite(v) ? v : NaN }
const fIn = (v) => (isFinite(v) ? String(+(+v).toPrecision(6)) : "")
function pipesEditor(st, onChange) {
  const box = el("div", "dz-tbl-wrap")
  const draw = () => {
    box.textContent = ""
    const two = st.kind === "goalpost" && st.tiers === 2, tb = el("table", "dz-edit"), hd = el("tr")
    ;["#", "NPS", "Sch", "OD (mm)", "t (mm)", L("Isi", "Contents"), "ρ (kg/m³)", L("Isolasi (mm)", "Insul. (mm)"), L("Span L (m)", "Span L (m)"), "x (m)", ...(two ? [L("Tingkat", "Tier")] : []), `${L("Angkur", "Anchor")} Fy (${uName("F")})`, `Guide Fx (${uName("F")})`, ""].forEach((h) => hd.append(el("th", null, h)))
    tb.append(hd)
    st.pipes.forEach((p, i) => {
      const tr = el("tr"); tr.append(el("td", "dz-zz", String(i + 1)))
      const sel = (opts, val, on) => { const td = el("td"), s = el("select"); Object.entries(opts).forEach(([k, v]) => { const o = el("option", null, v); o.value = k; if (String(val) === k) o.selected = true; s.append(o) }); s.onchange = () => { on(s.value); draw(); onChange(false) }; td.append(s); return td }
      const num = (k, lo, hi, dis, kind) => { const td = el("td"), inp = el("input"), fac = kind ? uFac(kind) : 1; inp.type = "text"; inp.inputMode = lo < 0 ? "text" : "decimal"; inp.value = fIn(p[k] / fac); inp.disabled = !!dis
        inp.oninput = () => { const v = pNum(inp.value), ok = !isNaN(v) && v >= lo / fac && v <= hi / fac; inp.classList.toggle("bad", !ok); if (ok) { p[k] = v * fac; onChange(false) } }
        td.append(inp); return td }
      tr.append(sel({ ...Object.fromEntries(Object.keys(ps.NPS).map((n) => [n, n + '"'])), custom: L("lain", "other") }, p.nps, (v) => { p.nps = v; if (ps.NPS[v]) { p.OD = ps.NPS[v][0]; p.t = ps.NPS[v][p.sch === "X" ? 2 : 1] } }))
      tr.append(sel({ S: "STD", X: "XS", custom: L("isi", "enter") }, p.sch, (v) => { p.sch = v; if (ps.NPS[p.nps] && v !== "custom") p.t = ps.NPS[p.nps][v === "X" ? 2 : 1] }))
      tr.append(num("OD", 20, 2000, p.nps !== "custom"), num("t", 1, 60, p.nps !== "custom" && p.sch !== "custom"))
      tr.append(sel({ gas: L("gas", "gas"), oil: L("minyak", "oil"), water: L("air", "water"), cond: L("kondensat", "condensate"), empty: L("kosong", "empty"), custom: L("isi ρ", "enter ρ") }, p.fluid, (v) => { p.fluid = v; if (v in FLUID) p.rho = FLUID[v] }))
      tr.append(num("rho", 0, 3000, p.fluid !== "custom"), num("ti", 0, 300), num("L", 0.5, 30), num("x", -20, 20))
      if (two) tr.append(sel({ 1: L("1 (atas)", "1 (top)"), 2: L("2 (bawah)", "2 (lower)") }, p.tier || 1, (v) => { p.tier = Number(v) }))
      tr.append(num("fy", -1e4, 1e4, false, "F"), num("fx", -1e4, 1e4, false, "F"))
      const del = el("button", "dz-x", "✕"); del.type = "button"; del.disabled = st.pipes.length <= 1; del.onclick = () => { st.pipes.splice(i, 1); draw(); onChange(true) }
      const td = el("td"); td.append(del); tr.append(td)
      tb.append(tr)
    })
    box.append(nameCells(tb, L("Hapus", "Remove")))
    const add = el("button", "dz-add", L("＋ Tambah pipa", "＋ Add pipe")); add.type = "button"; add.disabled = st.pipes.length >= 8 || noArm(st)
    add.onclick = () => { setPipeCount(st, st.pipes.length + 1); draw(); onChange(true) }
    const arr = el("button", "dz-add", L("↔ Susun posisi x otomatis", "↔ Auto-arrange x positions")); arr.type = "button"; arr.disabled = noArm(st)
    arr.onclick = () => { arrangePipes(st); draw(); onChange(true) }
    box.append(add, arr, el("p", "dz-note", L("x = posisi pipa dari sumbu rangka (goal post) atau dari sumbu kolom (stanchion). Span L = jarak antar tumpuan pipa (beban per tumpuan = w·L). Fy = gaya aksial angkur/termal sepanjang pipa; Fx = gaya lateral guide.", "x = pipe position from the frame centreline (goal post) or column axis (stanchion). Span L = pipe support spacing (load per support = w·L). Fy = anchor/thermal axial force along the pipe; Fx = guide lateral force.")))
  }
  draw()
  return box
}

export function form(s) {
  const goal = (x) => x.kind === "goalpost", stan = (x) => x.kind === "stanchion", ftg = (x) => x.fdn !== "pile", pil = (x) => x.fdn === "pile"
  const arm = (x) => { const a = ps.armsOf(x); return a.aL > 0 || a.aR > 0 }, hasB = (x) => goal(x) || arm(x)
  const setGrade = (st, v) => { if (GRADES[v]) { st.Fy = GRADES[v].fy; st.Fu = GRADES[v].fu } }
  s.nP = s.pipes.length
  const fdSec = fdSection(s, { autoShallow: true })
  return [
    { id: "geo", sketch: skSupport, icon: "🏗️", t: L("Tipe support & geometri", "Support type & geometry"), badge: `${s.kind === "goalpost" ? "GOAL POST" : "STANCHION"} · H ${nf(s.H, 2)} m`, fields: [
      { k: "kind", type: "seg", lab: L("Tipe pipe support", "Pipe support type"), opts: { stanchion: L("Stanchion (1 kolom)", "Stanchion (1 column)"), goalpost: L("Goal post (2 kolom + balok)", "Goal post (2 columns + beam)") }, wide: true,
        on: (st, v) => {
          if (v === "stanchion") { Object.assign(st, { R: 1.25, base: "fixed", jDet: "top" }); if (st.head === "none") st.pipes = st.pipes.slice(0, 1); else { if (!(st.aR > 0)) st.aR = 0.4; if (st.head !== "L" && !(st.aL > 0)) st.aL = 0.4 } }
          else Object.assign(st, { R: 3.5, jDet: "side" })
          arrangePipes(st)
        } },
      { k: "head", type: "seg", lab: L("Kepala stanchion (balok di atas kolom)", "Stanchion head (beam on the column)"), opts: { T: L("Kepala T — balok 2 sisi", "T-head — beam both sides"), L: L("Kepala L — balok 1 sisi", "L-head — beam one side"), none: L("Tanpa balok — pipa di atas kolom", "No beam — pipe on column top") }, wide: true, show: stan,
        on: (st, v) => { if (v === "T") { if (!(st.aL > 0)) st.aL = 0.4; if (!(st.aR > 0)) st.aR = 0.4 } else if (v === "L") { if (!(st.aR > 0)) st.aR = 0.5 } else st.pipes = st.pipes.slice(0, 1); arrangePipes(st) } },
      { k: "fdn", type: "seg", lab: L("Sistem pondasi", "Foundation system"), opts: { footing: L("Kolom baja di atas pedestal + telapak / pile cap", "Steel column on pedestal + footing / pile cap"), pile: L("Tiang pipa langsung jadi kolom", "Pipe pile continues as the column") }, wide: true,
        on: (st, v) => { if (v === "pile" && ps.HSEC[st.colSec]) st.colSec = "P8S" } },
      { k: "H", lab: L("Tinggi puncak balok / kolom H (TOS)", "Top of steel height H (TOS)"), u: "m", lo: 0.3, hi: 12, struct: true, help: L("Diukur dari puncak pedestal (TOC) untuk kolom di atas pedestal, dari muka tanah untuk kaki tiang.", "From the pedestal top (TOC) for columns on pedestals, from grade for pile legs.") },
      { k: "S", lab: L("Jarak kolom S (as–as)", "Column spacing S (c/c)"), u: "m", lo: 0.3, hi: 15, show: goal, struct: true },
      { k: "ov", lab: L("Overhang balok di luar kolom", "Beam overhang beyond columns"), u: "m", lo: 0, hi: 3, show: goal, struct: true },
      { k: "tiers", type: "seg", lab: L("Jumlah tingkat balok", "Beam tiers"), opts: { 1: L("1 tingkat", "1 tier"), 2: L("2 tingkat", "2 tiers") }, show: goal, wide: true },
      { k: "H1", lab: L("Tinggi balok bawah H1", "Lower beam height H1"), u: "m", lo: 0.2, hi: 10, show: (x) => goal(x) && x.tiers === 2, struct: true },
      { k: "aL", lab: L("Panjang balok kiri aL (dari sumbu kolom)", "Left beam length aL (from column axis)"), u: "m", lo: 0.1, hi: 3, show: (x) => stan(x) && x.head !== "L" && x.head !== "none", struct: true },
      { k: "aR", lab: s.head === "L" ? L("Panjang balok kepala L, a (dari sumbu kolom)", "L-head beam length a (from column axis)") : L("Panjang balok kanan aR (dari sumbu kolom)", "Right beam length aR (from column axis)"), u: "m", lo: 0.1, hi: 3, show: (x) => stan(x) && x.head !== "none", struct: true, help: L("Balok kepala dianalisis sebagai kantilever dari kolom (lentur sumbu kuat oleh berat pipa, sumbu lemah oleh gesek/angkur/gempa arah pipa).", "The head beam is analysed as a cantilever from the column (strong-axis bending from pipe weight, weak-axis from friction/anchor/seismic along the pipes).") },
      { k: "colSec", type: "sel", lab: L("Profil kolom", "Column section"), opts: secOpts(s.fdn === "pile"), wide: true },
      { k: "cD", lab: L("Kolom pipa D", "Pipe column D"), u: "mm", lo: 40, hi: 1500, show: (x) => x.colSec === "pipeC" }, { k: "cT", lab: L("Kolom pipa t", "Pipe column t"), u: "mm", lo: 2, hi: 50, show: (x) => x.colSec === "pipeC" },
      { k: "colAxis", type: "seg", lab: L("Orientasi kolom H/WF", "H/WF column orientation"), opts: { x: L("Sumbu kuat di bidang rangka", "Strong axis in frame plane"), y: L("Sumbu kuat searah pipa", "Strong axis along pipes") }, wide: true, show: (x) => !!ps.HSEC[x.colSec] },
      { k: "beamSec", type: "sel", lab: L("Profil balok / lengan", "Beam / arm section"), opts: secOpts(false), wide: true, show: hasB },
      { k: "bD", lab: L("Balok pipa D", "Pipe beam D"), u: "mm", lo: 40, hi: 1500, show: (x) => x.beamSec === "pipeC" }, { k: "bT", lab: L("Balok pipa t", "Pipe beam t"), u: "mm", lo: 2, hi: 50, show: (x) => x.beamSec === "pipeC" },
      { k: "conn", type: "seg", lab: L("Sambungan balok–kolom", "Beam–column connection"), opts: { rigid: L("Jepit (momen)", "Rigid (moment)"), pinned: L("Sendi (geser)", "Pinned (shear)") }, show: goal },
      { k: "base", type: "seg", lab: L("Dasar kolom di bidang rangka", "In-plane column base"), opts: { fixed: L("Jepit", "Fixed"), pinned: L("Sendi", "Pinned") }, show: (x) => goal(x) && ftg(x), help: L("Arah Y (sepanjang pipa) selalu kantilever (dasar jepit).", "The Y direction (along pipes) is always a cantilever (fixed base).") },
      { k: "grade", type: "sel", lab: L("Mutu baja", "Steel grade"), opts: gradeOpts(), on: setGrade }, { k: "Fy", lab: "Fy", u: "MPa", lo: 200, hi: 700, struct: true },
      { k: "Fu", lab: L("Fu (kuat tarik baja)", "Fu (steel tensile strength)"), u: "MPa", lo: 300, hi: 900, show: (x) => x.grade === "custom" },
      { k: "ca", lab: L("Korosi (dikurangi dari tebal)", "Corrosion (deducted from thickness)"), u: "mm", lo: 0, hi: 6 },
    ] },
    { id: "pipes", sketch: skPipes, icon: "🛢", t: L("Pipa di atas support", "Pipes on the support"), badge: `${s.pipes.length} ${L("PIPA", "PIPES")}`, fields: [
      { k: "nP", type: "seg", lab: L("Jumlah pipa yang ditumpu", "Number of pipes supported"), opts: noArm(s) ? { 1: "1" } : Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, String(n)])), wide: true, on: (st, v) => setPipeCount(st, Number(v)),
        help: noArm(s) ? L("Stanchion tanpa balok menumpu 1 pipa. Pilih kepala T atau L untuk 2 pipa atau lebih.", "A stanchion without a beam carries 1 pipe. Choose a T- or L-head for 2 or more pipes.") : L("Posisi x disusun merata otomatis; ukuran, isi, span & posisi tiap pipa bisa diubah di tabel.", "x positions are spread evenly; each pipe's size, contents, span & position can be edited in the table.") },
      { type: "custom", render: (st, oc) => pipesEditor(st, oc) },
      { k: "mu", lab: L("Koefisien gesek pipa–support μ", "Pipe–support friction μ"), u: "", lo: 0, hi: 0.8, help: L("0,3 baja–baja; 0,1 pelat PTFE (PIP STC01015).", "0.3 steel–steel; 0.1 PTFE slide plate (PIP STC01015).") },
      { k: "Cfp", lab: L("Cf angin pipa", "Pipe wind Cf"), u: "", lo: 0.5, hi: 1.5 }, { k: "Cfs", lab: L("Cf angin profil baja", "Steel shape wind Cf"), u: "", lo: 1, hi: 2.5 },
      { k: "Gs", lab: L("Faktor gust G", "Gust factor G"), u: "", lo: 0.8, hi: 1.2 },
      { k: "method", type: "seg", lab: L("Metode gempa", "Seismic method"), opts: { cs: "Cs = SDS/(R/Ie)", rigid: L("Kaku 0,3·SDS·Ie", "Rigid 0.3·SDS·Ie") } },
      { k: "R", lab: L("Koef. modifikasi respons R", "Response modification R"), u: "", lo: 1, hi: 8, show: (x) => x.method === "cs", help: L("SNI 1726: kolom kantilever baja R = 1,25; rangka momen biasa baja R = 3,5.", "ASCE 7: steel cantilever column R = 1.25; steel ordinary moment frame R = 3.5.") },
      { k: "Ie", lab: L("Faktor keutamaan Ie", "Importance factor Ie"), u: "", lo: 1, hi: 1.5 },
      { k: "limB", lab: L("Batas lendutan balok S/…", "Beam deflection limit S/…"), u: "", lo: 100, hi: 600 }, { k: "limD", lab: L("Batas drift puncak H/…", "Top drift limit H/…"), u: "", lo: 50, hi: 500 },
    ] },
    { id: "weld", sketch: skWeld, icon: "🔥", t: L("Las sambungan balok–kolom & base plate", "Beam–column & base plate welds"), show: (x) => hasB(x) || ftg(x), badge: hasB(s) ? (s.wType === "cjp" ? "CJP" : `${L("LAS SUDUT", "FILLET")} ${nf(s.wS, 0)} mm`) : `BASE ${nf(s.wSb, 0)} mm`,
      note: L("Gaya las dari analisis rangka per kombinasi LRFD di sambungan: aksial, geser, momen bidang rangka, plus geser & momen arah pipa (gesek/angkur/gempa) dan torsi kolom stanchion. Kelompok las dihitung dengan metode elastis (AISC Manual Bag. 8).", "Weld forces from the frame analysis per LRFD combination at the joint: axial, shear, in-plane moment, plus shear & moment along the pipes (friction/anchor/seismic) and stanchion column torsion. Weld groups by the elastic method (AISC Manual Part 8)."), fields: [
      { k: "jDet", type: "seg", lab: L("Detail sambungan balok–kolom", "Beam–column joint detail"), opts: { top: L("Balok di atas kolom — ujung kolom dilas ke sayap bawah balok", "Beam on top of column — column end welded to beam bottom flange"), side: L("Ujung balok dilas keliling ke muka kolom", "Beam end welded all round to the column face") }, wide: true, show: (x) => hasB(x) && !(goal(x) && x.conn === "pinned"),
        help: L("Goal post 2 tingkat: balok bawah selalu dilas ke muka kolom. Sambungan sendi: balok di atas kolom.", "2-tier goal post: the lower beam is always welded to the column face. Pinned connection: beam on top of the column.") },
      { k: "wType", type: "seg", lab: L("Jenis las balok–kolom", "Beam–column weld type"), opts: { fillet: L("Las sudut keliling", "All-round fillet"), cjp: L("Tumpul penetrasi penuh CJP", "Complete-penetration CJP") }, wide: true, show: hasB },
      { k: "wS", lab: L("Ukuran las sudut balok–kolom w", "Beam–column fillet size w"), u: "mm", lo: 3, hi: 25, show: (x) => hasB(x) && x.wType !== "cjp" },
      { k: "wSb", lab: L("Ukuran las sudut kolom–base plate", "Column–base plate fillet size"), u: "mm", lo: 3, hi: 25, show: ftg },
      { k: "FEXX", lab: L("Kuat tarik elektroda FEXX", "Electrode strength FEXX"), u: "MPa", lo: 400, hi: 700, show: (x) => ftg(x) || x.wType !== "cjp", help: L("E70XX (E7018) = 483 MPa.", "E70XX (E7018) = 483 MPa.") },
    ] },
    { id: "bp", sketch: skBase, icon: "🔩", t: L("Base plate, baut angkur, pedestal & telapak", "Base plate, anchor bolts, pedestal & footing"), show: ftg, fields: [
      { k: "bpX", lab: L("Base plate arah X", "Base plate X"), u: "mm", lo: 100, hi: 1500 }, { k: "bpY", lab: L("Base plate arah Y", "Base plate Y"), u: "mm", lo: 100, hi: 1500 },
      { k: "bpT", lab: L("Tebal base plate", "Base plate thickness"), u: "mm", lo: 6, hi: 100 }, { k: "bpFy", lab: L("Fy base plate", "Base plate Fy"), u: "MPa", lo: 200, hi: 500 },
      { k: "nb", lab: L("Jumlah baut angkur", "Number of anchor bolts"), u: "", lo: 2, hi: 12, struct: true },
      { k: "bd", type: "sel", lab: L("Diameter baut", "Bolt diameter"), opts: Object.fromEntries(ANCHOR_D.map((d) => [d, "M" + d])) },
      { k: "bg", type: "sel", lab: L("Mutu baut", "Bolt grade"), opts: Object.fromEntries(Object.entries(ANCHOR).map(([k, g]) => [k, g.nm])) },
      { k: "gX", lab: L("Jarak baut arah X gX", "Bolt spacing X gX"), u: "mm", lo: 50, hi: 1400 }, { k: "gY", lab: L("Jarak baut arah Y gY", "Bolt spacing Y gY"), u: "mm", lo: 50, hi: 1400 },
      { k: "hef", lab: L("Panjang tanam hef", "Embedment hef"), u: "mm", lo: 100, hi: 2000 },
      { type: "hr", lab: L("Pedestal & telapak", "Pedestal & footing") },
      { k: "pbx", lab: L("Pedestal arah X", "Pedestal X"), u: "m", lo: 0.2, hi: 3 }, { k: "pby", lab: L("Pedestal arah Y", "Pedestal Y"), u: "m", lo: 0.2, hi: 3 },
      { k: "hp", lab: L("Tinggi pedestal di atas telapak hp", "Pedestal height above footing hp"), u: "m", lo: 0.15, hi: 3 },
      { k: "fType", type: "seg", lab: L("Telapak goal post", "Goal post footing"), opts: { comb: L("Gabungan (satu telapak)", "Combined (one footing)"), iso: L("Terpisah per kolom", "Isolated per column") }, show: goal },
      { k: "B", lab: L("Telapak arah X, B", "Footing X, B"), u: "m", lo: 0.5, hi: 20 }, { k: "Lf", lab: L("Telapak arah Y, L", "Footing Y, L"), u: "m", lo: 0.5, hi: 20 },
      { k: "t", lab: L("Tebal telapak t", "Footing thickness t"), u: "m", lo: 0.2, hi: 2 }, { k: "Df", lab: L("Kedalaman dasar Df", "Base depth Df"), u: "m", lo: 0.3, hi: 4 },
      { k: "fc", lab: "fc'", u: "MPa", lo: 17, hi: 60 }, { k: "fy", lab: "fy", u: "MPa", lo: 280, hi: 550 }, { k: "db", type: "sel", lab: L("Tulangan telapak", "Footing bars"), opts: BAR }, ...rebarFields({ lab: L("Penulangan telapak / pile cap", "Footing / pile cap reinforcement") }),
      { k: "pBar", type: "seg", lab: L("Tulangan pedestal", "Pedestal bars"), opts: { auto: L("Otomatis (ρmin·Ag + angkur + P–M)", "Automatic (ρmin·Ag + anchors + P–M)"), manual: L("Manual", "Manual") }, wide: true },
      { k: "nBars", lab: L("Jumlah tulangan pedestal", "Pedestal bar count"), u: "", lo: 4, hi: 80, show: (x) => x.pBar === "manual" }, { k: "dbP", type: "sel", lab: L("Diameter tulangan pedestal", "Pedestal bar size"), opts: BAR },
    ] },
    { ...soilSection(s), show: ftg },
    { ...fdSec, show: ftg },
    { id: "leg", sketch: null, icon: "📍", t: L("Kaki tiang pipa & data tanah", "Pipe-pile legs & soil data"), badge: soilBadge(s), show: pil,
      note: L("Kolom = tiang pipa yang menerus ke dalam tanah. Model rangka memakai titik jepit setara Lf (Davisson–Robinson) di bawah muka tanah; tiap kaki dicek aksial, lateral Broms (e = M/H), defleksi & rotasi muka tanah (Winkler) dan lentur di bawah tanah.",
        "The column is a pipe pile continuing into the ground. The frame model uses the equivalent fixity depth Lf (Davisson–Robinson) below grade; each leg is checked for axial, Broms lateral (e = M/H), ground-line deflection & rotation (Winkler) and below-grade flexure."), fields: [
      ...soilFields({ extra: { manual: L("Manual (cu, φ per lapis)", "Manual (cu, φ per layer)") } }),
      { k: "ameth", type: "seg", lab: L("Metode kapasitas aksial", "Axial capacity method"), opts: { api: "α/β API", spt: "N-SPT", cpt: "CPT" }, show: (x) => x.soilSrc !== "manual" },
      { k: "lgL", lab: L("Panjang tertanam kaki tiang", "Leg embedded length"), u: "m", lo: 1, hi: 60, struct: true },
      { k: "lgOpen", type: "seg", lab: L("Ujung tiang", "Pile tip"), opts: { true: L("Terbuka", "Open"), false: L("Tertutup", "Closed") }, on: (st, v) => { st.lgOpen = v === "true" } },
      { k: "gwt", lab: L("Muka air tanah zw", "Groundwater zw"), u: "m", lo: 0, hi: 99, show: (x) => x.soilSrc === "manual" },
      { type: "layers", render: (st, oc) => layersEditor(st, "layers", oc), show: (x) => x.soilSrc === "manual" },
    ] },
    { id: "crit", icon: "✅", t: L("Kriteria stabilitas & tiang", "Stability & pile criteria"), open: false, fields: [
      { k: "sAllow", lab: L("Batas penurunan izin (0 = ikut kriteria penurunan proyek)", "Allowable settlement (0 = use project settlement criteria)"), u: "mm", lo: 0, hi: 500, show: ftg },
      { k: "muB", lab: L("μ dasar–tanah", "Base–soil μ"), u: "", lo: 0.2, hi: 0.8, show: ftg }, { k: "gs", lab: L("γ tanah urug", "Backfill γ"), u: "G", lo: 12, hi: 23, show: ftg },
      { k: "fsOT", lab: L("FS guling", "FS overturning"), u: "", lo: 1, hi: 3, show: ftg }, { k: "fsSL", lab: L("FS geser", "FS sliding"), u: "", lo: 1, hi: 3, show: ftg },
      { k: "fsC", lab: L("FS tekan kaki tiang", "Leg FS compression"), u: "", lo: 1.5, hi: 4, show: pil }, { k: "fsT", lab: L("FS tarik kaki tiang", "Leg FS tension"), u: "", lo: 1.5, hi: 5, show: pil }, { k: "fsL", lab: L("FS lateral (Broms)", "FS lateral (Broms)"), u: "", lo: 1.5, hi: 4, show: pil },
      { k: "yAllow", lab: L("Defleksi izin muka tanah", "Allowable ground-line deflection"), u: "mm", lo: 3, hi: 100, show: pil }, { k: "thAllow", lab: L("Rotasi izin muka tanah", "Allowable ground-line rotation"), u: "°", lo: 0.1, hi: 5, show: pil },
      { k: "tempFac", lab: L("Pengali kapasitas beban sementara", "Capacity multiplier, temporary loads"), u: "", lo: 1, hi: 1.5 },
    ] },
    { id: "loads", icon: "⬇️", t: L("Beban tambahan di dasar kolom (opsional)", "Additional loads at column base (optional)"), open: false, note: L("Beban pipa, struktur, angin, gempa & gesek dihitung otomatis. Tambahkan beban lain di dasar kolom (puncak pedestal / muka tanah) di sini.", "Pipe, structure, wind, seismic & friction loads are automatic. Add other loads at the column base (pedestal top / grade) here."), fields: [
      { type: "loads", render: (st, oc) => loadsEditor(st, "extra", st.kind === "goalpost" ? [L("Kolom 1", "Column 1"), L("Kolom 2", "Column 2")] : [L("Kolom", "Column")], oc, { defKey: "L" }) },
    ] },
  ].filter((sec) => !sec.show || sec.show(s)).map(({ show, ...rest }) => rest)
}

// ---------------------------------------------------------------- pondasi telapak (pola modul vessel: gabungan / terpisah)
const pick = (vec, map) => map.flatMap((k) => vec.slice(5 * k, 5 * k + 5))
function fdModels(I, nC) {
  const ped = (x) => ({ x, y: 0, shape: "rect", bx: I.pbx, by: I.pby, h: I.hp })
  if (nC === 1) return [{ label: "", shape: "rect", B: I.B, L: I.Lf, t: I.t, Df: I.Df, gs: I.gs, peds: [ped(0)], map: [0], cx: 0 }]
  if (I.fType === "comb") return [{ label: "", shape: "rect", B: I.B, L: I.Lf, t: I.t, Df: I.Df, gs: I.gs, peds: [ped(-I.S / 2), ped(I.S / 2)], map: [0, 1], cx: 0 }]
  return [0, 1].map((k) => ({ label: L(`Kolom ${k + 1}`, `Column ${k + 1}`), shape: "rect", B: I.B, L: I.Lf, t: I.t, Df: I.Df, gs: I.gs, peds: [ped(0)], map: [k], cx: (k ? 1 : -1) * I.S / 2 }))
}
function analyzeFdn(I, combos, nC) {
  const models = I.autoModels || fdModels(I, nC)
  if (I.fdType === "deep" && !I.autoModels) models.forEach((m) => { m.piles = pileLayout(m.shape, m.B, m.L, I.psx, I.pce); m.pileD = I.pD / 1000 })
  const res = models.map((m) => {
    const cb = combos.map((c) => ({ ...c, vec: pick(c.vec, m.map) }))
    const r = analyzeFooting(m, cb, { qa: I.qa, mu: I.muB }, I.crit, { fc: I.fc, fy: I.fy, cover: I.cover, db: I.db, man: manBars(I) }, { fc: I.fc, fy: I.fy, n: I.nBars, db: I.dbP, cover: 50, tie: 10, rhoMin: I.rhoMin })
    return { m, r }
  })
  const checks = []
  res.forEach(({ m, r }) => r.checks.forEach((c) => checks.push(m.label ? { ...c, grp: `${c.grp} · ${m.label}` } : c)))
  return { res, checks }
}

// ---------------------------------------------------------------- hitung
const F = (v, d = 1) => `${nf(toDisp("F", v), d)} ${uName("F")}`, Mo = (v, d = 2) => `${nf(toDisp("M", v), d)} ${uName("M")}`, m_ = (v, d = 2) => `${nf(v, d)} m`
export function run(s0, ctx) {
  const s = { ...s0, ...ps.armsOf(s0), Fu: GRADES[s0.grade] ? GRADES[s0.grade].fu : s0.Fu || 410 }
  const warn = [], goal = s.kind === "goalpost", pileT = s.fdn === "pile"
  let colKey = s.colSec
  if (pileT && ps.HSEC[colKey]) { colKey = "P8S"; warn.push(L("Kaki tiang harus pipa: profil kolom diganti pipa 8\" STD.", "Pile legs must be pipes: column section replaced by 8\" STD pipe.")) }
  const colSec = ps.secOf(colKey, { D: s.cD, t: s.cT }), beamSec = ps.secOf(s.beamSec, { D: s.bD, t: s.bT })
  const colP = ps.props(colSec, s.ca), beamP = ps.props(beamSec, s.ca)
  // kaki tiang: tanah, kapasitas aksial, titik jepit
  let pile = null, ds = null
  if (pileT) {
    const man = s.soilSrc === "manual" || !ctx.soil
    ds = man ? null : ctx.soil
    const layers = man ? s.layers : pileLayers(ds, 0), gwt = man ? s.gwt : ds.gwt
    const pm = pileModel({ Dmm: colSec.D, tmm: colP.t, Fy: s.Fy, Lp: s.lgL, layers, gwt })
    const ax = man ? axialPipe(colSec.D / 1000, colSec.t / 1000, s.lgL, s.lgOpen, layers, gwt) : pileAxial(ds, { D: colSec.D / 1000, t: colSec.t / 1000, Lp: s.lgL, open: s.lgOpen, method: s.ameth, kind: "pipe", z0: 0 })
    pile = { pm, ax, layers, gwt, Lf: Math.min(Math.max(pm.Lf, 0.5), s.lgL), Lp: s.lgL, man }
  }
  // sambungan sendi + dasar sendi = mekanisme
  let conn = s.conn, baseC = pileT || !goal ? "fixed" : s.base
  if (goal && conn === "pinned" && baseC === "pinned") { conn = "rigid"; warn.push(L("Sambungan sendi + dasar sendi tidak stabil: sambungan balok–kolom dianggap jepit.", "Pinned connection + pinned base is unstable: the beam–column connection is taken as rigid.")) }
  const tiers = goal ? Number(s.tiers) || 1 : 1
  if (tiers === 2 && !(s.H1 < s.H - 0.1)) warn.push(L("H1 harus lebih kecil dari H.", "H1 must be smaller than H."))
  const onBeam = goal || s.aL > 0 || s.aR > 0, [xr0, xr1] = ps.pipeRange(s)
  const pipes = s.pipes.map((p) => ({ ...p, x: onBeam ? Math.min(Math.max(p.x, xr0), xr1) : 0, tier: tiers === 2 ? p.tier || 1 : 1 }))
  if (onBeam && pipes.some((p, i) => Math.abs(p.x - s.pipes[i].x) > 1e-9)) warn.push(L("Ada posisi pipa di luar balok: dipindah ke ujung balok.", "Some pipe positions are outside the beam: moved to the beam end."))
  if (!onBeam && pipes.length > 1) warn.push(L("Stanchion tanpa balok: semua pipa dianggap di atas kolom (x = 0). Pilih kepala T/L untuk menumpu beberapa pipa.", "Stanchion without a beam: all pipes taken on the column top (x = 0). Choose a T/L head to carry several pipes."))
  const G = { kind: s.kind, H: s.H, H1: s.H1, tiers, S: s.S, ov: s.ov, aL: s.aL, aR: s.aR, zb: pileT ? -pile.Lf : 0, col: { sec: colSec, p: colP }, beam: { sec: beamSec, p: beamP }, colAxis: ps.HSEC[colKey] ? s.colAxis : "x", conn, base: baseC, pipes }
  const M = ps.buildModel(G), fr = ps.frame2d(M.nodes, M.elems, M.supports), nC = M.cols.length
  // beban, kasus, kombinasi
  let I = { ...s, pipes, wind: ctx.wind, seis: { ...ctx.seisBase, R: s.R, Ie: s.Ie, method: s.method }, crit: { fsOT: s.fsOT, fsSL: s.fsSL, fsOTs: 1.0, fsSLs: 1.0, tempFac: s.tempFac, minContact: s.minContact }, nb: Math.round(s.nb), nBars: Math.round(s.nBars), zTOC: pileT ? 0 : Math.max(s.hp + s.t - s.Df, 0) }
  const sl = ps.supportLoads(I, M, G, ctx.wind, I.seis)
  const { vec: cases, lay } = ps.caseVectors(M, G, sl.loads, fr)
  addUserLoads(cases, s.extra, nC)
  const combos = expandCombos(cases, lay.n, ctx.cmbOpts)
  const bp = { X: s.bpX, Y: s.bpY, t: s.bpT, Fy: s.bpFy, nb: I.nb, bd: s.bd, bg: s.bg, gX: s.gX, gY: s.gY, fc: s.fc, A2: s.pbx * s.pby * 1e6 }
  const A = ps.analyzeSupport({ I: { ...I, pbx: s.pbx, pby: s.pby, php: s.hp }, M, G, lay, combos, bp, pile })
  const checks = [...A.checks], uF = uName("F"), uM = uName("M"), uQ = uName("Q")
  const wName = (it) => (it.kind === "bp" ? L("kolom–base plate", "column–base plate") : `${L("balok–kolom", "beam–column")}${M.beams.length > 1 ? " T" + it.tier : ""}${it.side ? (it.side < 0 ? L(" kiri", " left") : L(" kanan", " right")) : ""}`)
  // ---- tata letak pipa: jarak bersih antar permukaan luar (termasuk isolasi) pipa bersebelahan pada tingkat sama
  const gap = (() => { let w = null; for (const t of [1, 2]) { const g = pipes.map((p, i) => ({ ...p, i })).filter((p) => p.tier === t).sort((a, b) => a.x - b.x); for (let k = 1; k < g.length; k++) { const a = g[k - 1], b = g[k], c = Math.abs(b.x - a.x) * 1000 - (a.OD + 2 * (a.ti || 0)) / 2 - (b.OD + 2 * (b.ti || 0)) / 2; if (!w || c < w.c) w = { c, a: a.i + 1, b: b.i + 1 } } } return w })()
  if (gap && onBeam) checks.push(chk(L("Tata letak pipa", "Pipe layout"), L(`Jarak bersih pipa ${gap.a}–${gap.b} (permukaan luar termasuk isolasi) ≥ 25 mm`, `Clear gap pipes ${gap.a}–${gap.b} (outer surface incl. insulation) ≥ 25 mm`), L("praktik PIP / jarak minimum 1\"", "PIP practice / 1\" minimum"), gap.c, 25, "mm", { mode: "ge", d: 0 }))
  // ---- pondasi telapak / pile cap
  let FD = null, DB = null, settle = null, stTable = null, deep = false, auto = null, sizing = null, qs = null, pb = null
  if (!pileT) {
    deep = isDeep(s) && !!ctx.soil
    if (deep) I = effPile(I, ctx); else I.fdType = "shallow"
    I.rhoMin = (s.rhoP ?? 0.5) / 100
    const pedsAll = fdModels(I, nC).flatMap((m) => m.peds).slice(0, nC).map((p, k) => ({ ...p, x: nC === 1 ? 0 : (k ? 1 : -1) * I.S / 2 }))
    const AsAnc = A.bpW ? Math.max(A.bpW.b.Tu, 0) * (I.nb / 2) * 1000 / (0.75 * I.fy) : 0
    if (s.pBar !== "manual") { pb = autoPedBars(pedsAll, combos, { fc: I.fc, fy: I.fy, db: I.dbP, cover: 50, tie: 10, rhoMin: I.rhoMin }, { nReq: 2 * Math.ceil(AsAnc / barA(I.dbP) - 1e-9) }); I.nBars = pb.n }
    const rc = { fc: I.fc, fy: I.fy, cover: I.cover, db: I.db, man: manBars(I) }, prc = { fc: I.fc, fy: I.fy, n: I.nBars, db: I.dbP, cover: 50, tie: 10, rhoMin: I.rhoMin }
    const hk = ldh(I.db, I.fy, I.fc) / 1000 + 0.075, r05 = (v) => Math.ceil(v * 20 - 1e-6) / 20
    const mins = () => (nC === 2 && I.fType === "comb" ? [r05(Math.max(I.S + I.pbx + 0.6, I.S + I.pbx + 2 * hk)), r05(Math.max(I.pby + 0.6, I.pby + 2 * hk))] : [r05(Math.max(I.pbx + 0.6, I.pbx + 2 * hk)), r05(Math.max(I.pby + 0.6, I.pby + 2 * hk))])
    const cbOf = (m) => combos.map((c) => ({ ...c, vec: pick(c.vec, m.map) }))
    if (deep && I.pLay !== "grid") {
      const ms = fdModels(I, nC)
      auto = ms.map((m) => { const [minB, minL] = mins(); return autoCap({ m0: { ...m, t: I.t }, combos: cbOf(m), I, ctx, crit: I.crit, rc, prc, minB, minL, tAuto: I.tAuto !== false }) })
      I.autoModels = ms.map((m, k) => ({ ...auto[k].m, label: m.label, map: m.map, cx: m.cx, grid: undefined }))
      const a0 = auto.reduce((a, b) => (b.n > a.n ? b : a))
      Object.assign(I, { B: a0.m.B, Lf: a0.m.L, t: a0.m.t, Df: a0.m.Df, psx: a0.smin, pce: a0.ce })
    } else if (!deep && I.fSize !== "manual") {
      const ms = fdModels(I, nC)
      sizing = ms.map((m) => { const [minB, minL] = mins(); return autoFoot({ minTxt: L("ukuran minimum pedestal + maks(300 mm; ldh + 75 mm)", "minimum pedestal + max(300 mm; ldh + 75 mm)"), m0: m, combos: cbOf(m), qaFn: (B, Lx, Df) => qaFor(s, ctx, B, Lx, Df).qa, mu: I.muB, crit: I.crit, rc, prc, minB, minL, tAuto: true }) })
      const big = sizing.reduce((a, b) => (b.B * b.L > a.B * a.L ? b : a))
      Object.assign(I, { B: big.B, Lf: big.L, t: big.t, Df: big.m.Df })
    }
    const m00 = fdModels(I, nC)[0]
    qs = deep ? null : qaFor(s, ctx, m00.B, m00.L, m00.Df)
    if (qs) I.qa = qs.qa
    FD = analyzeFdn(I, combos, nC)
    checks.push(...FD.checks)
    const r0 = FD.res[0].r, a1 = r0.asd.find((a) => a.c.base === "A1") || r0.asd[0], m0 = FD.res[0].m, nm = goal ? "Goal post" : "Stanchion"
    if (deep) { DB = deepBundle(I, ctx, FD.res, I.crit, "pipesup", nm, I.sAllow || 0); checks.push(...DB.checks); settle = DB.settle }
    else { const sh = shallowSettle(ctx, footFrom(m0.shape, m0.B, m0.L, r0.geo.A, m0.Df, a1.R.P / r0.geo.A, "pipesup", nm), I.sAllow || 0); settle = sh.settle; stTable = sh.table; checks.push(settle.check) }
  }
  // ---- metrik
  const wP = sl.pls.reduce((a, p) => a + p.PD + p.PDo, 0), Ff = sl.pls.reduce((a, p) => a + p.Ff, 0)
  const metrics = [
    { lab: L("Beban pipa operasi (D + Do)", "Operating pipe load (D + Do)"), val: toDisp("F", wP), d: 2, unit: uF },
    { lab: L("UR kolom (H1-1)", "Column UR (H1-1)"), val: A.wC ? A.wC.ur : 0, d: 3, sub: A.wC ? A.wC.c.id : "" },
    ...(A.wB ? [{ lab: L("UR balok", "Beam UR"), val: A.wB.ur, d: 3, sub: A.wB.c.id }] : []),
    ...(A.wW ? [{ lab: L("UR las sambungan", "Weld UR"), val: A.wW.w.r.ur, d: 3, sub: `${wName(A.wW)} · ${A.wW.w.c.id}` }] : []),
    { lab: L("Drift puncak X / Y", "Top drift X / Y"), val: `${nf(A.dmax.dx, 1)} / ${nf(A.dmax.dy, 1)} mm` },
    { lab: L("Gesek pipa total μ·W", "Total pipe friction μ·W"), val: toDisp("F", Ff), d: 2, unit: uF },
    ...(pileT ? [{ lab: L("Qa tekan kaki tiang", "Leg Qa compression"), val: toDisp("F", A.Qac), d: 0, unit: uF }, { lab: L("Titik jepit Lf", "Fixity depth Lf"), val: pile.Lf, d: 2, unit: "m" }, { lab: L("Defleksi muka tanah", "Ground-line deflection"), val: A.wY ? A.wY.y : 0, d: 1, unit: "mm" }]
      : [{ lab: L("Baut angkur interaksi", "Anchor interaction"), val: A.bpW ? A.bpW.b.ac.inter : 0, d: 3 }, ...(deep ? DB.metrics.slice(0, 2) : (() => { const r0 = FD.res[0].r, gq = r0.asd.reduce((a, b) => (b.pr.qmax / b.qa > a.pr.qmax / a.qa ? b : a), r0.asd[0]); return [{ lab: L("q maks (ASD)", "Max q (ASD)"), val: toDisp("Q", gq.pr.qmax), d: 1, unit: uQ }, { lab: L("Telapak", "Footing"), val: `${nf(I.B, 2)} × ${nf(I.Lf, 2)} × ${nf(I.t, 2)} m${FD.res.length > 1 ? " ×2" : ""}` }] })())]),
  ]
  // ---- ringkasan masukan
  const FL = { gas: L("gas", "gas"), oil: L("minyak", "oil"), water: L("air", "water"), cond: L("kondensat", "condensate"), empty: L("kosong", "empty"), custom: L("isian", "custom") }
  const kv = [
    { title: L("Rangka", "Frame"), rows: [[L("Tipe", "Type"), goal ? `Goal post · ${tiers} ${L("tingkat", "tier(s)")} · ${conn === "rigid" ? L("sambungan jepit", "rigid connection") : L("sambungan sendi", "pinned connection")} · ${L("dasar", "base")} ${baseC === "fixed" ? L("jepit", "fixed") : L("sendi", "pinned")}` : `Stanchion · ${s.aL > 0 && s.aR > 0 ? L("kepala T", "T-head") : s.aL > 0 || s.aR > 0 ? L("kepala L", "L-head") : L("pipa di atas kolom", "pipe on column top")}`],
      ["H", s.H, "m", 2], ...(goal ? [["S", s.S, "m", 2], [L("Overhang", "Overhang"), s.ov, "m", 2], ...(tiers === 2 ? [["H1", s.H1, "m", 2]] : [])] : [["aL / aR", `${nf(s.aL, 2)} / ${nf(s.aR, 2)} m`]]),
      [L("Kolom", "Column"), `${colSec.nm}${ps.HSEC[colKey] ? " · " + (G.colAxis === "y" ? L("sumbu kuat searah pipa", "strong axis along pipes") : L("sumbu kuat di bidang rangka", "strong axis in frame plane")) : ""}`], [L("Balok", "Beam"), M.beams.length ? beamSec.nm : "–"], ["Fy / Fu · " + L("korosi", "corrosion"), `${nf(s.Fy, 0)} / ${nf(s.Fu, 0)} MPa · ${nf(s.ca, 1)} mm`],
      ...(A.weldGroups.length ? [[L("Las", "Welds"), [M.beams.length ? `${L("balok–kolom", "beam–column")} ${s.wType === "cjp" ? "CJP" : L("las sudut", "fillet") + " " + nf(s.wS, 0) + " mm"} (${A.DET[A.weldGroups.find((w) => w.kind === "bc") ? A.weldGroups.find((w) => w.kind === "bc").det : "top"]})` : "", pileT ? "" : `base plate ${L("las sudut", "fillet")} ${nf(s.wSb, 0)} mm`, `FEXX ${nf(s.FEXX, 0)} MPa`].filter(Boolean).join(" · ")]] : [])] },
    { title: L("Pipa", "Pipes"), rows: pipes.map((p, i) => [`${L("Pipa", "Pipe")} ${i + 1}`, `${p.nps !== "custom" ? p.nps + '" ' : ""}Ø${nf(p.OD, 1)} × ${nf(p.t, 2)} · ${FL[p.fluid] || p.fluid} ${nf(p.rho, 0)} kg/m³ · ${L("isolasi", "insul.")} ${nf(p.ti, 0)} mm · L ${nf(p.L, 2)} m · x ${nf(p.x, 2)} m${tiers === 2 ? " · T" + p.tier : ""}`]).concat([["μ · Cf " + L("pipa", "pipe"), `${nf(s.mu, 2)} · ${nf(s.Cfp, 2)}`]]) },
    { title: L("Angin & gempa", "Wind & seismic"), rows: [["V", ctx.wind.V, "m/s", 1], [L("Eksposur", "Exposure"), ctx.wind.exp], ["SDS", ctx.sp.SDS, "", 3], ["R / Ie", `${nf(s.R, 2)} / ${nf(s.Ie, 2)}`], ["Cs", sl.cs, "", 4], [L("Berat seismik W", "Seismic weight W"), toDisp("F", sl.Wtot), uF, 2]] },
    ...(pileT ? [{ title: L("Kaki tiang pipa", "Pipe-pile legs"), rows: [[L("Tiang", "Pile"), `${colSec.nm} · L ${nf(s.lgL, 2)} m · ${s.lgOpen ? L("ujung terbuka", "open end") : L("ujung tertutup", "closed end")}`], ["Lf", pile.Lf, "m", 2], ["Qu / Qt", `${F(pile.ax.Qc)} / ${F(pile.ax.Qt)}`], [L("Tanah", "Soil"), pile.man ? L("manual", "manual") : `${ds.name || "BH"} · ${ds.test === "cpt" ? "CPT" : "N-SPT"}${pileT ? " · " + AXIAL_METHOD()[s.ameth] : ""}`]] }]
      : [{ title: L("Base plate & pondasi", "Base plate & foundation"), rows: [[L("Base plate", "Base plate"), `${nf(s.bpX, 0)} × ${nf(s.bpY, 0)} × ${nf(s.bpT, 0)} mm · Fy ${nf(s.bpFy, 0)}`], [L("Baut", "Bolts"), `${I.nb} × M${s.bd} ${ANCHOR[s.bg] ? ANCHOR[s.bg].nm : s.bg} · gX ${nf(s.gX, 0)} · gY ${nf(s.gY, 0)} · hef ${nf(s.hef, 0)} mm`],
        [L("Pedestal", "Pedestal"), `${nf(s.pbx, 2)} × ${nf(s.pby, 2)} × ${nf(s.hp, 2)} m · ${I.nBars} D${I.dbP}${pb ? " (" + L("otomatis", "auto") + ")" : ""}`], [deep ? L("Pile cap", "Pile cap") : L("Telapak", "Footing"), `${nf(I.B, 2)} × ${nf(I.Lf, 2)} × ${nf(I.t, 2)} m · Df ${nf(I.Df, 2)} m${FD.res.length > 1 ? " ×2" : ""}`], ...(deep ? [] : [["qa", toDisp("Q", I.qa), uQ, 1], [L("Sumber qa", "qa source"), qaNote(qs)]])] }, ...(deep ? [DB.kv] : [])]),
  ]
  // ---- tabel
  const KL = { D: L("D — berat pipa, isolasi & struktur", "D — pipe, insulation & structure weight"), Do: L("Do — isi operasi", "Do — operating contents"), Dt: L("Dt — air uji hidro", "Dt — hydrotest water"), T: L("T — gesek pipa / angkur / guide", "T — pipe friction / anchor / guide"), Wx: "Wx", Wy: "Wy", Ex: "Ex", Ey: "Ey", L: "L" }
  const tables = [
    { title: L("Beban pipa per tumpuan", "Pipe loads per support"), cols: [L("Pipa", "Pipe"), "x (m)", "z (m)", `${L("pipa+isolasi", "pipe+insul.")} (${uF})`, `${L("isi", "contents")} (${uF})`, `${L("air uji", "test water")} (${uF})`, `μW + Fy (${uF})`, `${L("angin", "wind")} (${uF})`],
      rows: sl.pls.map((p, i) => [`${i + 1}: Ø${nf(pipes[i].OD, 1)}`, p.x, p.z, toDisp("F", p.PD), toDisp("F", p.PDo), toDisp("F", p.PDt), toDisp("F", p.Ff), toDisp("F", p.Fw)]), dec: [null, 2, 2, 2, 2, 2, 2, 3], align: ["l", "r", "r", "r", "r", "r", "r", "r"],
      note: L("Berat per tumpuan = w·L: pipa ρs·π/4(OD² − ID²), isolasi ρi·π/4(De² − OD²), isi ρ·π/4·ID², air uji 1000·π/4·ID². Angin = qz·Kd·G·Cf·De·L.", "Load per support = w·L: pipe ρs·π/4(OD² − ID²), insulation ρi·π/4(De² − OD²), contents ρ·π/4·ID², test water 1000·π/4·ID². Wind = qz·Kd·G·Cf·De·L.") },
    { title: L("Rincian beban per kasus", "Load breakdown per case"), cols: [L("Kasus", "Case"), L("Komponen", "Component"), "z (m)", `Fz (${uF})`, `Fx (${uF})`, `Fy (${uF})`], rows: sl.items.map((it) => [it.k, it.lab, it.z, toDisp("F", -it.fz), toDisp("F", it.fx), toDisp("F", it.fy)]), dec: [null, null, 2, 3, 3, 3], align: ["l", "l", "r", "r", "r", "r"] },
    { title: L("Kasus beban dasar di dasar kolom", "Basic load cases at column base"), cols: [L("Kasus", "Case"), ...(nC > 1 ? [L("Kolom", "Column")] : []), `P (${uF})`, `Vx (${uF})`, `Vy (${uF})`, `Mx (${uM})`, `My (${uM})`],
      rows: Object.entries(cases).filter(([, v]) => v.slice(0, 5 * nC).some((x) => Math.abs(x) > 1e-9)).flatMap(([k, v]) => Array.from({ length: nC }, (_, ci) => [KL[k] || k, ...(nC > 1 ? [ci + 1] : []), ...[0, 1, 2].map((j) => toDisp("F", v[5 * ci + j])), toDisp("M", v[5 * ci + 3]), toDisp("M", v[5 * ci + 4])])),
      dec: [null, ...(nC > 1 ? [0] : []), 2, 2, 2, 2, 2], align: ["l", ...(nC > 1 ? ["r"] : []), "r", "r", "r", "r", "r"], note: L("Gaya ke pondasi di dasar kolom (puncak pedestal / muka tanah): P tekan +, Mx = momen dari gaya arah Y, My = dari gaya arah X.", "Forces to the foundation at the column base (pedestal top / grade): P compression +, Mx = moment from Y forces, My = from X forces.") },
    { title: L("Kolom — gaya LRFD & UR per kombinasi", "Column — LRFD forces & UR per combination"), cols: [L("Kode", "Code"), ...(nC > 1 ? [L("Kolom", "Column")] : []), `Pu (${uF})`, `Mu ${L("bidang", "in-plane")} (${uM})`, `Mu ${L("luar bidang", "out-of-plane")} (${uM})`, `Vu (${uF})`, ...(A.wT ? [`Tu (${uM})`] : []), "B1x / B1y", "UR"],
      rows: A.colRows.map((r) => ({ cells: [r.c.id, ...(nC > 1 ? [r.ci + 1] : []), toDisp("F", r.Pc > 0 ? r.Pc : -r.Pt), toDisp("M", r.M), toDisp("M", r.Mout), toDisp("F", Math.hypot(r.V, r.Vout)), ...(A.wT ? [toDisp("M", r.Tu)] : []), `${nf(r.B1x, 3)} / ${nf(r.B1y, 3)}`, r.ur], cls: r.ur > 1 ? "bad" : "" })),
      dec: [null, ...(nC > 1 ? [0] : []), 2, 2, 2, 2, ...(A.wT ? [2] : []), null, 3], align: ["l", ...(nC > 1 ? ["r"] : []), "r", "r", "r", "r", ...(A.wT ? ["r"] : []), "r", "r"] },
  ]
  if (A.beamRows.length) tables.push({ title: L("Balok — gaya LRFD & UR per kombinasi", "Beam — LRFD forces & UR per combination"), cols: [L("Kode", "Code"), ...(M.beams.length > 1 ? [L("Tingkat", "Tier")] : []), `Mu ${L("kuat", "strong")} (${uM})`, `Mu ${L("lemah", "weak")} (${uM})`, `Vu (${uF})`, `Pu (${uF})`, "UR"],
    rows: A.beamRows.map((r) => ({ cells: [r.c.id, ...(M.beams.length > 1 ? [r.tier] : []), toDisp("M", r.M), toDisp("M", r.My), toDisp("F", r.V), toDisp("F", r.Pc > 0 ? r.Pc : -r.Pt), r.ur], cls: r.ur > 1 ? "bad" : "" })), dec: [null, ...(M.beams.length > 1 ? [0] : []), 2, 2, 2, 2, 3], align: ["l", ...(M.beams.length > 1 ? ["r"] : []), "r", "r", "r", "r", "r"] })
  const cC = A.capC, cB = A.capB
  tables.push({ title: L("Kapasitas batang (AISC 360-16, LRFD)", "Member capacities (AISC 360-16, LRFD)"), cols: [L("Besaran", "Quantity"), L("Kolom", "Column"), L("Balok", "Beam")], rows: [
    [L("Profil", "Section"), colSec.nm, cB ? beamSec.nm : "–"], ["φPn", F(cC.phiPn), cB ? F(cB.phiPn) : "–"], ["φMn " + L("kuat / lemah", "strong / weak"), `${Mo(cC.phiMnx)} / ${Mo(cC.phiMny)}`, cB ? `${Mo(cB.phiMnx)} / ${Mo(cB.phiMny)}` : "–"],
    ["φVn", F(cC.phiVx), cB ? F(cB.phiVx) : "–"], ["K " + L("bidang / luar", "in / out"), `${nf(A.Kin, 2)} / ${nf(A.Kout, 2)} · L ${nf(A.Hc, 2)} m`, "–"], ["Pe x / y", `${F(cC.Pex, 0)} / ${F(cC.Pey, 0)}`, "–"],
    ...(cC.kind === "I" ? [["LTB", `${cC.mode} (Lp ${nf(cC.Lp / 1000, 2)} · Lr ${nf(cC.Lr / 1000, 2)} m)`, cB && cB.kind === "I" ? `${cB.mode} (Lp ${nf(cB.Lp / 1000, 2)} · Lr ${nf(cB.Lr / 1000, 2)} m)` : "–"]] : []),
  ], align: ["l", "r", "r"] })
  if (A.weldGroups.length) tables.push({ title: L("Las sambungan — gaya LRFD penentu & tegangan las", "Welded connections — governing LRFD forces & weld stress"),
    cols: [L("Sambungan", "Joint"), L("Kode", "Code"), `N (${uF})`, `Vs (${uF})`, `Vw (${uF})`, `Ms (${uM})`, `Mw (${uM})`, `T (${uM})`, L("Tegangan", "Stress"), L("Kapasitas", "Capacity"), "UR"],
    rows: A.weldGroups.map((it) => { const f = it.w.f, r = it.w.r, cj = it.opt.type === "cjp", web = !cj && !it.Wg.ring && r.urWeb >= r.ur - 1e-12 && r.urWeb > (r.fr / r.cap)
      return { cells: [`${wName(it)}${M.cols.length > 1 ? " · K" + (it.ci + 1) : ""}`, it.w.c.id, toDisp("F", Math.abs(f.N)), toDisp("F", Math.abs(f.Vs)), toDisp("F", Math.abs(f.Vw)), toDisp("M", Math.abs(f.Ms)), toDisp("M", Math.abs(f.Mw)), toDisp("M", Math.abs(f.T || 0)),
        cj ? `${nf(r.fn, 1)} / ${nf(r.fv, 1)} MPa` : web ? `${nf(r.fweb, 1)} N/mm (${L("badan", "web")})` : `${nf(r.fr, 1)} N/mm`, cj ? `${nf(r.cn, 0)} / ${nf(r.cv, 0)} MPa` : `${nf(web ? r.capW : r.cap, 0)} N/mm`, r.ur], cls: r.ur > 1 ? "bad" : "" } }),
    dec: [null, null, 2, 2, 2, 2, 2, 2, null, null, 3], align: ["l", "l", "r", "r", "r", "r", "r", "r", "r", "r", "r"],
    note: L("Ms/Vs = momen/geser sejajar badan (sumbu kuat), Mw/Vw = sumbu lemah, T = torsi. Las sudut: gaya per panjang (N/mm) di titik kritis kelompok las; kapasitas φ0,75·0,6FEXX·0,707·w,ef dengan w,ef dibatasi pecah geser logam dasar Fu·t/(2·0,707FEXX). CJP: tegangan normal / geser logam dasar ≤ 0,9Fy / 0,6Fy.", "Ms/Vs = moment/shear parallel to the web (strong axis), Mw/Vw = weak axis, T = torsion. Fillet: force per length (N/mm) at the critical point of the weld group; capacity φ0.75·0.6FEXX·0.707·w,eff with w,eff limited by base-metal shear rupture Fu·t/(2·0.707FEXX). CJP: base-metal normal / shear stress ≤ 0.9Fy / 0.6Fy.") })
  if (pileT && A.pileRows) tables.push({ title: L("Kaki tiang — kombinasi ASD", "Pile legs — ASD combinations"), cols: [L("Kode", "Code"), ...(nC > 1 ? [L("Kaki", "Leg")] : []), `P (${uF})`, `H (${uF})`, `M (${uM})`, "e (m)", `Ha (${uF})`, "y (mm)", "θ (°)"],
    rows: A.pileRows.map((r) => [r.c.id, ...(nC > 1 ? [r.ci + 1] : []), toDisp("F", r.P), toDisp("F", r.H), toDisp("M", r.M), r.e >= 199 ? "∞" : r.e, toDisp("F", r.Ha * r.fac), r.y, r.th]), dec: [null, ...(nC > 1 ? [0] : []), 2, 2, 2, 2, 2, 1, 3], align: ["l", ...(nC > 1 ? ["r"] : []), "r", "r", "r", "r", "r", "r", "r"] })
  if (!pileT) {
    if (A.bpW) { const b = A.bpW.b; tables.push({ title: L("Base plate & baut angkur (penentu)", "Base plate & anchor bolts (governing)"), cols: [L("Besaran", "Quantity"), L("Nilai", "Value"), L("Keterangan", "Note")], rows: [
      [L("Kombinasi", "Combination"), `${A.bpW.c.id}${nC > 1 ? " · K" + (A.bpW.ci + 1) : ""}`, ""], [L("Tarik per baut Tu", "Tension per bolt Tu"), F(b.Tu, 2), "Tu = |My|/gX/(n/2) + |Mx|/gY/(n/2) − P/n"], [L("Geser per baut Vu", "Shear per bolt Vu"), F(b.Vu, 2), "Vu = √(Vx² + Vy²)/n"],
      ["φNsa / φNpn / φVsa", `${F(b.ac.phiNsa, 1)} / ${F(b.ac.phiNpn, 1)} / ${F(b.ac.phiVsa, 1)}`, "ACI 318 §17.6, 17.7"], [L("Tumpu fp / batas", "Bearing fp / limit"), `${nf(b.fp, 2)} / ${nf(b.fpMax, 2)} MPa`, "P/A + 6M/(BN²)"],
      [L("Kantilever m / n", "Cantilever m / n"), `${nf(b.m, 0)} / ${nf(b.n, 0)} mm`, "DG1"], [L("Tebal perlu (tumpu / tarik)", "Required t (bearing / tension)"), `${nf(b.tb, 1)} / ${nf(b.tt, 1)} mm`, `${L("pasang", "provided")} ${nf(s.bpT, 0)} mm`]], align: ["l", "r", "l"] }) }
    FD.res.forEach(({ m, r }) => {
      if (!deep) tables.push({ title: `${L("Kombinasi ASD — tekanan & stabilitas", "ASD combinations — pressure & stability")}${m.label ? " · " + m.label : ""}`, cols: [L("Kode", "Code"), L("Rumus", "Formula"), `P (${uF})`, "ex (m)", "ey (m)", `q ${L("maks", "max")} (${uQ})`, L("Kontak", "Contact"), "FS OT", "FS SL", "Status"],
        rows: r.asd.map((a) => ({ cells: [a.c.id, a.c.formula, toDisp("F", a.R.P), a.pr.ex, a.pr.ey, isFinite(a.pr.qmax) ? toDisp("Q", a.pr.qmax) : "∞", `${nf(a.pr.contact * 100, 0)}%`, a.fsOT, a.fsSL, a.ok ? "OK" : "NOT OK"], cls: a.ok ? "" : "bad" })), dec: [null, null, 1, 3, 3, 1, null, 2, 2, null], align: ["l", "l", "r", "r", "r", "r", "r", "r", "r", "l"] })
      tables.push({ title: `${deep ? L("Desain pile cap (LRFD)", "Pile cap design (LRFD)") : L("Desain telapak (LRFD)", "Footing design (LRFD)")}${m.label ? " · " + m.label : ""}`, cols: [L("Arah", "Direction"), `Mu+ (${uName("Mm")})`, `Mu− (${uName("Mm")})`, L("Bawah", "Bottom"), L("Atas", "Top"), `Vu (${uName("W")})`, `φVc (${uName("W")})`],
        rows: ["x", "y"].map((ax) => { const q = r.reinf[ax]; return [ax.toUpperCase(), toDisp("Mm", q.Mpos), toDisp("Mm", q.Mneg), q.bot.txt, q.top ? q.top.txt : "–", toDisp("W", q.Vu), toDisp("W", q.phiVc)] }), dec: [null, 1, 1, null, null, 1, 1], align: ["l", "r", "r", "l", "l", "r", "r"] })
    })
    if (deep) tables.push(...DB.tables); else if (stTable) tables.push(stTable)
  }
  // ---- gambar
  const govM = A.wB && (!A.wC || A.wB.ur >= A.wC.ur) ? A.wB : A.wC
  const govY = (() => { let w = null; combos.filter((c) => c.kind === "LRFD").forEach((c) => M.cols.forEach((_, ci) => { const v = c.vec.slice(5 * ci, 5 * ci + 5); if (!w || Math.abs(v[3]) > Math.abs(w.v[3])) w = { c, v } })); return w })()
  const draw = { M, G, lay, gov: govM, govY, sl, pile: pileT ? { ...pile, res: A } : null, models: pileT ? [] : FD.res.map(({ m }) => m), welds: A.welds.items }
  const outD = { draw }
  const drawings = [
    { make: (md) => supportElev({ ...s, ...(pileT ? {} : { B: I.B, t: I.t, Df: I.Df }), pipes }, outD, palette(md)), cap: L("Gambar 1 — Elevasi pipe support, pipa, diagram momen LRFD penentu, dan pondasi", "Figure 1 — Pipe support elevation, pipes, governing LRFD moment diagram and foundation") },
    { make: (md) => supportSide(s, outD, palette(md)), cap: L("Gambar 2 — Tampak samping arah pipa (gesek, angin & gempa arah Y)", "Figure 2 — Side view along the pipes (friction, wind & seismic in Y)"), maxH: 300 },
  ]
  if (pileT) drawings.push({ make: (md) => legProfile(outD, palette(md)), cap: L("Gambar 3 — Profil defleksi & momen kaki tiang di bawah tanah", "Figure 3 — Pile-leg deflection & moment below grade") })
  else if (deep) DB.drawings.forEach((d, i) => drawings.push({ ...d, cap: `${L("Gambar", "Figure")} ${i + 3} — ${d.cap}` }))
  else FD.res.forEach(({ m, r }, i) => drawings.push({ make: (md) => footingPlan(r, m, palette(md), `${L("Denah tekanan tanah", "Soil pressure plan")}${m.label ? " · " + m.label : ""}`), cap: `${L("Gambar", "Figure")} ${i + 3} — ${L("Denah telapak, pedestal & tekanan (ASD penentu)", "Footing plan, pedestals & pressure (governing ASD)")}`, maxH: 300 }))
  // ---- alur perhitungan
  const okG = (re) => { const c = checks.filter((x) => re.test(x.grp) && !x.info); return c.length ? c.every((x) => x.ok) : null }
  const loadSub = `${L("pipa", "pipes")} ${nf(toDisp("F", wP), 1)} ${uF} · μW ${nf(toDisp("F", Ff), 2)} · Cs ${nf(sl.cs, 3)}`
  let flow = [
    { ic: "loads", t: L("Beban pipa", "Pipe loads"), v: F(wP), f: "W = (ws + wi + wo)·L", sub: loadSub },
    { ic: "calc", t: L("Analisis rangka 2D", "2D frame analysis"), v: `${M.elems.length} ${L("elemen", "elements")}`, f: L("kekakuan langsung + kantilever arah Y", "direct stiffness + Y cantilever"), sub: `${combos.length} ${L("kombinasi", "combinations")}` },
    { ic: "bolt", t: L("Kolom & balok AISC", "Columns & beams AISC"), v: `UR ${nf(Math.max(A.wC ? A.wC.ur : 0, A.wB ? A.wB.ur : 0), 2)}`, f: "H1-1 · F2 LTB · G2", sub: `${colSec.nm}${A.wB ? " · " + beamSec.nm : ""}`, ok: okG(/Batang|members/) },
    ...(A.wW ? [{ ic: "bolt", t: L("Las sambungan", "Welded joints"), v: `UR ${nf(A.wW.w.r.ur, 2)}`, f: L("AISC J2 · metode elastis", "AISC J2 · elastic method"), sub: `${wName(A.wW)} · ${A.wW.opt.type === "cjp" ? "CJP" : "w " + nf(A.wW.opt.w, 0) + " mm"}`, ok: okG(/^Las|^Welded/) }] : []),
    { ic: "ruler", t: L("Lendutan & drift", "Deflection & drift"), v: `${nf(Math.max(A.dmax.dx, A.dmax.dy), 1)} mm`, f: `H/${nf(s.limD, 0)} · S/${nf(s.limB, 0)}`, sub: `X ${nf(A.dmax.dx, 1)} · Y ${nf(A.dmax.dy, 1)} mm`, ok: okG(/Lendutan|Deflection/) },
  ]
  if (pileT) flow.push({ ic: "pile", t: L("Kaki tiang tertanam", "Embedded pile legs"), v: A.wY ? `y ${nf(A.wY.y, 1)} mm` : "–", f: "Qa = Qu/FS ; Ha = Hu/FS ; y, θ", sub: `Lf ${nf(pile.Lf, 2)} m · Qa ${F(A.Qac, 0)}`, ok: okG(/Kaki tiang|pile legs/) })
  else {
    flow.push({ ic: "bolt", t: L("Base plate & angkur", "Base plate & anchors"), v: A.bpW ? `${nf(A.bpW.b.tReq, 1)} mm` : "–", f: "DG1 · ACI 318 Bab 17", sub: A.bpW ? `${I.nb} × M${s.bd} · ζ ${nf(A.bpW.b.ac.inter, 2)}` : "", ok: okG(/Base plate/) })
    const ml = maxLoad(FD.res.flatMap((x) => x.r.asd)), r0 = FD.res[0].r
    const fl = deep ? flowDeep({ sp1: auto ? auto[0].sp1 : singlePile(I, ctx.soil, I.Df), I, P: ml.P, M: ml.M, cP: ml.cP, loadSub, n: DB.gs.reduce((a, g) => a + g.n, 0), nAx: auto ? Math.max(...auto.map((a) => a.nAx)) : ml.P / singlePile(I, ctx.soil, I.Df).Qad,
        layout: auto ? auto.map((a) => `${a.nx} × ${a.ny}`).join(" + ") + ` ${L("tiang", "piles")}` : `${DB.g0.nx} × ${DB.g0.ny} grid`, auto: !!auto, gov: auto ? auto[0].gov : "", cap: `${nf(I.B, 2)} × ${nf(I.Lf, 2)} × ${nf(I.t, 2)} m${FD.res.length > 1 ? " ×2" : ""}`, capSub: `s = ${nf(I.psx, 2)} m · ce = ${nf(I.pce, 2)} m`,
        rebar: `X ${r0.reinf.x.bot.txt} · Y ${r0.reinf.y.bot.txt}`, rebarSub: L("tulangan bawah pile cap", "pile cap bottom bars"), checks, settle })
      : flowShallow({ q: qs, P: ml.P, M: ml.M, cP: ml.cP, loadSub, A: r0.geo.A * FD.res.length, gov: sizing ? sizing[0].gov : "", size: `${nf(I.B, 2)} × ${nf(I.Lf, 2)} × ${nf(I.t, 2)} m${FD.res.length > 1 ? " ×2" : ""}`, auto: !!sizing, rebar: `X ${r0.reinf.x.bot.txt} · Y ${r0.reinf.y.bot.txt}`, rebarSub: `d = ${nf(r0.d, 0)} mm`, checks, settle })
    flow = [...flow, ...fl.slice(0, 1), ...fl.slice(2)]
  }
  // ---- catatan
  drawings.push(fig3d(() => pipesup3d(s, draw), `${L("Gambar", "Figure")} ${drawings.length + 1} — ${L("Model 3D pipe support, pipa & pondasi/kaki tiang", "3D model of the pipe support, pipes & foundation/pile legs")}`, { id: "ps3d", tab: "3D" }))
  const notes = [
    L("Beban pipa per tumpuan = berat per meter × span L. Gesek μ·(D + Do) bekerja sepanjang pipa (arah Y) dan tidak digabung dengan angin/gempa; gaya angkur/guide diisi per pipa (kasus T). Uji hidro: D + air uji (kombinasi A10/U8/U9).", "Pipe load per support = weight per metre × span L. Friction μ·(D + Do) acts along the pipe (Y) and is not combined with wind/seismic; anchor/guide forces are entered per pipe (case T). Hydrotest: D + test water (combinations A10/U8/U9)."),
    L("Angin ASCE 7: pipa Cf ≈ 0,7 pada diameter termasuk isolasi; profil baja Cf ≈ 2,0 (PIP STC01015) — semua pipa terkena angin penuh (tanpa pelindung). Gempa: Cs·W pada setiap massa (pipa operasi + struktur), Ev otomatis pada kombinasi.", "ASCE 7 wind: pipes Cf ≈ 0.7 on the diameter incl. insulation; steel shapes Cf ≈ 2.0 (PIP STC01015) — every pipe takes full wind (no shielding). Seismic: Cs·W at each mass (operating pipes + structure), Ev automatic in the combinations."),
    L("Rangka 2D elemen hingga di bidang X–Z (beban terpusat di nodal); arah Y sebagai kantilever dari dasar jepit (beban dibagi ke kolom dengan aturan tuas). AISC 360-16: tekan E3, lentur F2 (LTB, Cb = 1), F3/F6, geser G2/G6, H1-1 dengan B1 = 1/(1 − Pu/Pe) (Cm = 1); pipa: F8, G5, H3 untuk torsi.", "2D finite-element frame in the X–Z plane (point loads at nodes); the Y direction as a cantilever from a fixed base (loads shared to the columns by the lever rule). AISC 360-16: compression E3, flexure F2 (LTB, Cb = 1), F3/F6, shear G2/G6, H1-1 with B1 = 1/(1 − Pu/Pe) (Cm = 1); pipes: F8, G5, H3 for torsion."),
    pileT ? L("Kaki tiang: model rangka dijepit pada kedalaman Lf (Davisson–Robinson); gaya di muka tanah dipakai untuk Broms (e = M/H), Winkler (y, θ, momen di bawah tanah) dan kapasitas aksial tiang.", "Pile legs: the frame is fixed at depth Lf (Davisson–Robinson); ground-line forces are used for Broms (e = M/H), Winkler (y, θ, below-grade moment) and the pile axial capacity.")
      : L("Base plate: AISC DG1 (tumpu beton dengan √(A2/A1) ≤ 2, kantilever m/n, tarik baut); baut: tarik = momen/jarak baris + gaya aksial, ACI 318 Bab 17 (baja, cabut, geser dengan grout, interaksi 5/3). Breakout beton dianggap dipikul tulangan angkur pedestal.", "Base plate: AISC DG1 (concrete bearing with √(A2/A1) ≤ 2, cantilever m/n, bolt tension); bolts: tension = moment/row spacing + axial force, ACI 318 Ch. 17 (steel, pull-out, shear with grout, 5/3 interaction). Concrete breakout taken by pedestal anchor reinforcement."),
    L("Las (AISC 360-16 §J2): kelompok las di ujung batang yang dipotong — detail balok di atas kolom memakai keliling kolom (momen arah pipa = Vy × tinggi balok, torsi stanchion = ΣFy·x), detail ujung balok memakai keliling balok (atau badan saja untuk sambungan sendi). Metode elastis dengan tegangan resultan tanpa kenaikan arah (konservatif); ukuran minimum Tabel J2.4; batas logam dasar J4.2. Las CJP harus diuji UT/RT sesuai AWS D1.1.", "Welds (AISC 360-16 §J2): weld group at the end of the member cut at the joint — the beam-on-column detail uses the column perimeter (moment along the pipes = Vy × beam depth, stanchion torsion = ΣFy·x), the beam-end detail uses the beam perimeter (web only for pinned joints). Elastic method with resultant stress and no directional increase (conservative); minimum size per Table J2.4; base metal per J4.2. CJP welds to be UT/RT tested per AWS D1.1."),
    L("Batas: tanpa torsi profil terbuka, sambungan baut, cap plate/stiffener & stabilitas pelat, efek pelindung angin antar pipa, dan getaran. Verifikasi dengan stress analysis pipa (gaya angkur/guide) dan gambar standar proyek.", "Limits: no open-section torsion, bolted connections, cap plate/stiffeners & plate stability, wind shielding between pipes, or vibration. Verify with the pipe stress analysis (anchor/guide forces) and the project standard drawings."),
    ...(pileT ? [] : [deep ? L("Pondasi dalam: telapak menjadi pile cap kaku; kapasitas tiang dari data tanah.", "Deep foundation: the footing acts as a rigid pile cap; pile capacity from the soil data.") : qaNote(qs)]),
    ...warn, ...A.warn,
  ]
  // ---- MTO: kolom, balok, base plate, baut, grout, las, cat, pondasi (telapak/pile cap) atau kaki tiang
  const mto = mtoBag()
  {
    const kgM = (sec) => ps.props(sec, 0).w * 1000 / 9.80665, per = (sec) => (sec.kind === "pipe" ? Math.PI * sec.D : 2 * sec.d + 4 * sec.bf - 2 * sec.tw) / 1000
    if (pileT) steelMember(mto, L("Kolom + kaki tiang pipa (menerus)", "Column + pipe-pile leg (continuous)"), colSec.nm, kgM(colSec), s.H + s.lgL, nC, 0)
    else steelMember(mto, L("Kolom", "Column"), colSec.nm, kgM(colSec), s.H, nC, per(colSec))
    if (pileT) mto.add("misc", `${L("Luas cat / coating", "Paint / coating area")} — ${L("kolom di atas tanah", "columns above grade")}`, L("keliling × panjang", "perimeter × length"), per(colSec) * s.H * nC, "m²")
    M.beams.forEach((b) => steelMember(mto, `${L("Balok", "Beam")}${M.beams.length > 1 ? " " + L("tingkat", "tier") + " " + b.tier : ""}`, beamSec.nm, kgM(beamSec), b.x1 - b.x0, 1, per(beamSec)))
    if (!pileT) mto.add("steel", L("Base plate", "Base plates"), `${nf(s.bpX, 0)} × ${nf(s.bpY, 0)} × ${nf(s.bpT, 0)} mm × ${nC}`, plateKg(s.bpX, s.bpY, s.bpT) * nC, "kg", { n: nC })
    const wg = new Map()
    A.welds.items.forEach((it) => { const k = it.kind + "|" + (it.opt.type === "cjp" ? 0 : it.opt.w), o = wg.get(k) || { it, Lw: 0, n: 0 }; o.Lw += it.Wg.Lw; o.n++; wg.set(k, o) })
    for (const { it, Lw, n } of wg.values()) weldMto(mto, it.kind === "bp" ? L("kolom – base plate", "column – base plate") : L("balok – kolom", "beam – column"), Lw / n, it.opt.type === "cjp" ? 0 : it.opt.w, n)
    if (!pileT) FD.res.forEach(({ m, r }) => mtoFooting(mto, m, r, { fc: I.fc, nBars: I.nBars, dbP: I.dbP, bolts: { n: I.nb, d: s.bd, L: s.hef / 1000 + 0.15 + s.bpT / 1000, grade: ANCHOR[s.bg] ? ANCHOR[s.bg].nm : "" }, bp: { X: s.bpX, Y: s.bpY, grout: 25 }, pile: deep ? pileOf(I) : null }))
    mto.notes.push(MTO_NOTE(), L("Pipe support: cap plate, stiffener, clamp/U-bolt pipa, shoe dan guide tidak termasuk. Berat profil dari penampang nominal (tanpa korosi).", "Pipe support: cap plates, stiffeners, pipe clamps/U-bolts, shoes and guides are excluded. Section weights from nominal sections (no corrosion)."))
  }
  const steps = supportSteps(s, sl, A, M, G, pileT ? pile : null, { colSec, beamSec, pipes, colIn: colP.kind === "pipe" || G.colAxis !== "y" })
  return { mto, nSup: nC, rbAuto: pileT ? null : rbOf(FD.res[0].r.reinf), cmbNote: L("Gaya = beban kombinasi di dasar kolom (puncak pedestal / muka tanah); ΣP & ΣV semua kolom, momen maks satu kolom; P tekan +.", "Forces = combined loads at the column base (pedestal top / grade); ΣP & ΣV over columns, max moment of one column; P compression +."), file: "Pipe_Support_" + (goal ? "GoalPost" : "Stanchion"), title: `${L("Desain Pipe Support", "Pipe Support Design")} — ${goal ? "Goal Post" : "Stanchion"}`,
    sub: `H ${nf(s.H, 2)} m${goal ? ` · S ${nf(s.S, 2)} m · ${tiers} ${L("tingkat", "tier(s)")}` : ""} · ${colSec.nm}${M.beams.length ? " / " + beamSec.nm : ""} · ${pipes.length} ${L("pipa", "pipe(s)")} · ${pileT ? L("kaki tiang pipa", "pipe-pile legs") : deep ? L("pile cap", "pile cap") : L("telapak", "footing")}`,
    refs: codes, metrics, checks, kv, tables, notes, drawings, cases, combos, R: A, settle, fdType: pileT || deep ? "deep" : "shallow", flow,
    steps: [flowStep(flow), ...(!pileT && !deep && qs && qs.r ? [{ h: L("Daya dukung izin dari data tanah", "Allowable bearing from soil data"), rows: qs.r.rows }] : []), ...steps, ...(deep && DB ? DB.steps : [])] }
}

// ---------------------------------------------------------------- lembar hitung
function supportSteps(s, sl, A, M, G, pile, o) {
  const st = [], sec = (h, rows) => st.push({ h, rows: rows.filter(Boolean) })
  sec(L("Beban pipa per tumpuan", "Pipe loads per support"), o.pipes.flatMap((p, i) => {
    const q = sl.pls[i], Di = p.OD - 2 * p.t
    return [[`${L("Pipa", "Pipe")} ${i + 1} Ø${nf(p.OD, 1)} × ${nf(p.t, 2)}`, "ws = 77·π/4·(OD² − ID²) ; wo = ρ·g·π/4·ID²", `ID ${nf(Di, 1)} mm · L ${nf(p.L, 2)} m`, `D ${F(q.PD, 2)} · Do ${F(q.PDo, 2)} · Dt ${F(q.PDt, 2)}`],
      [L("Gesek & angkur", "Friction & anchor"), "T = μ·(D + Do) + |Fy|", `μ ${nf(s.mu, 2)}`, F(q.Ff, 2)], [L("Angin", "Wind"), "F = qz·Kd·G·Cf·De·L", `De ${nf(q.De * 1000, 0)} mm · Cf ${nf(s.Cfp, 2)}`, F(q.Fw, 3)]]
  }))
  sec(L("Gempa", "Seismic"), [["Cs", s.method === "rigid" ? "0,3·SDS·Ie" : "Cs = SDS/(R/Ie) ≥ Cs,min", `R ${nf(s.R, 2)} · Ie ${nf(s.Ie, 2)}`, nf(sl.cs, 4)], [L("Gaya gempa total", "Total seismic force"), "V = Cs·ΣW", F(sl.Wtot), F(sl.cs * sl.Wtot, 2)]])
  const c = A.wC
  if (c) sec(L(`Kolom ${o.colSec.nm} — ${c.c.id}`, `Column ${o.colSec.nm} — ${c.c.id}`), [
    [L("Gaya desain", "Design forces"), "Pu ; Mu,bidang ; Mu,luar ; Vu", "", `${F(c.Pc > 0 ? c.Pc : -c.Pt)} ; ${Mo(c.M)} ; ${Mo(c.Mout)} ; ${F(Math.hypot(c.V, c.Vout), 2)}`],
    [L("Panjang tekuk", "Buckling length"), "K·L (bidang / luar bidang)", `L = ${m_(A.Hc)}`, `${nf(A.Kin, 2)} / ${nf(A.Kout, 2)}`],
    [L("Kapasitas", "Capacity"), "φPn (E3) ; φMn,x (F2/F3) ; φMn,y (F6)", A.capC.kind === "I" ? A.capC.mode : "F8", `${F(A.capC.phiPn)} ; ${Mo(A.capC.phiMnx)} ; ${Mo(A.capC.phiMny)}`],
    [L("Amplifikasi", "Amplification"), "B1 = 1/(1 − Pu/Pe)", `Pe ${F(A.capC.Pex, 0)} / ${F(A.capC.Pey, 0)}`, `${nf(c.B1x, 3)} / ${nf(c.B1y, 3)}`],
    ["H1-1", "Pr/Pc ≥ 0,2: Pr/Pc + 8/9·ΣMr/Mc ; < 0,2: Pr/2Pc + ΣMr/Mc", "", nf(c.ur, 3)],
  ])
  const b = A.wB
  if (b) sec(L(`Balok ${o.beamSec.nm} — ${b.c.id}`, `Beam ${o.beamSec.nm} — ${b.c.id}`), [
    [L("Gaya desain", "Design forces"), "Mu,kuat ; Mu,lemah ; Vu", "", `${Mo(b.M)} ; ${Mo(b.My)} ; ${F(b.V, 2)}`],
    [L("Kapasitas", "Capacity"), "φMn,x (F2 LTB) ; φMn,y ; φVn", A.capB.kind === "I" ? A.capB.mode : "F8", `${Mo(A.capB.phiMnx)} ; ${Mo(A.capB.phiMny)} ; ${F(A.capB.phiVx)}`],
    ["H1-1", "Mu,x/φMn,x + Mu,y/φMn,y (+ aksial)", "", nf(b.ur, 3)],
  ])
  for (const it of A.weldGroups) {
    const W = it.Wg, r = it.w.r, f = it.w.f, cj = it.opt.type === "cjp", nm = it.kind === "bp" ? L("Las kolom–base plate", "Column–base plate weld") : `${L("Las balok–kolom", "Beam–column weld")}${M.beams.length > 1 ? " T" + it.tier : ""}${it.side ? (it.side < 0 ? L(" kiri", " left") : L(" kanan", " right")) : ""}`
    sec(`${nm} — ${A.DET[it.det]}`, [
      [L("Kelompok las", "Weld group"), W.ring ? "Lw = 2πR ; Ix = πR³ ; Ip = 2πR³" : "Lw = Σl ; Ix = Σl(yc² + ly²/12) ; Iy = Σl(xc² + lx²/12) ; Ip = Ix + Iy", `${it.sec.nm}${W.mode === "web" ? " · " + L("badan saja", "web only") : ""}`, `Lw ${nf(W.Lw, 0)} mm · Ix ${nf(W.Ix / 1e6, 3)} · Iy ${nf(W.Iy / 1e6, 3)} · Ip ${nf(W.Ip / 1e6, 3)} ×10⁶ mm³`],
      [L("Gaya desain", "Design forces"), "N ; Vs ; Vw ; Ms ; Mw ; T", it.w.c.id, `${F(Math.abs(f.N), 2)} ; ${F(Math.abs(f.Vs), 2)} ; ${F(Math.abs(f.Vw), 2)} ; ${Mo(Math.abs(f.Ms))} ; ${Mo(Math.abs(f.Mw))} ; ${Mo(Math.abs(f.T || 0))}`],
      ...(it.det === "top" ? [[L("Momen arah pipa di las", "Moment along pipes at the weld"), "Mx = Vy · d balok", `d ${nf(A.welds.dB, 0)} mm`, Mo(Math.abs(it.kind === "bc" ? (o.colIn ? f.Mw : f.Ms) : 0))]] : []),
      ...(cj ? [[L("Tegangan logam dasar (CJP)", "Base-metal stress (CJP)"), it.p.kind === "pipe" ? "f = N/A + M/S ; v = 2V/A + T/(2S)" : "f = N/A + Ms/Sx + Mw/Sy ; v = Vs/(d·tw)", "", `${nf(r.fn, 1)} / ${nf(r.fv, 1)} MPa`],
        [L("Batas", "Limit"), "0,9Fy ; 1,0·0,6Fy", "", `${nf(r.cn, 0)} / ${nf(r.cv, 0)} MPa → UR ${nf(r.ur, 3)}`]]
        : [[L("Tegangan resultan las", "Resultant weld stress"), W.ring ? "fn = N/Lw + M·R/Ix ; fv = V/(πR) + T·R/Ip ; fr = √(fn² + fv²)" : "fn = N/Lw + Ms·|y|/Ix + Mw·|x|/Iy ; fv = V/Lw + T·r/Ip ; fr = √(fn² + fvx² + fvy²)", W.ring ? "" : `${L("titik", "point")} (${nf(r.x, 1)}; ${nf(r.y, 1)}) mm`, `${nf(r.fr, 1)} N/mm`],
          [L("Kapasitas las per panjang", "Weld capacity per length"), "φRn = 0,75·0,6·FEXX·0,707·w,ef ; w,ef = min(w, Fu·t/(n·0,707·FEXX))", `w ${nf(it.opt.w, 0)} · w,ef ${nf(r.wEff, 1)} mm · FEXX ${nf(it.opt.FEXX, 0)}`, `${nf(r.cap, 0)} N/mm`],
          ...(W.ring ? [] : [[L("Geser oleh las badan saja", "Shear by web welds only"), "fw = Vs / (2·hw) ≤ φRn badan", `hw ${nf(W.hw, 0)} mm`, `${nf(r.fweb, 1)} ≤ ${nf(r.capW, 0)} N/mm`]]),
          ["UR", L("maks(fr/φRn ; fw/φRn,badan)", "max(fr/φRn ; fw/φRn,web)"), "", nf(r.ur, 3)]]),
    ])
  }
  sec(L("Lendutan & drift (ASD)", "Deflection & drift (ASD)"), [
    [L("Drift puncak X / Y", "Top drift X / Y"), "δ ≤ H/" + nf(s.limD, 0), `${A.dC.dx || ""} / ${A.dC.dy || ""}`, `${nf(A.dmax.dx, 1)} / ${nf(A.dmax.dy, 1)} mm`],
    ...(M.beams.length ? [[L("Lendutan balok bentang / overhang", "Beam span / overhang deflection"), `δ ≤ S/${nf(s.limB, 0)} ; 2L/${nf(s.limB, 0)}`, "", `${nf(A.dmax.span, 1)} / ${nf(A.dmax.cant, 1)} mm`]] : []),
  ])
  if (A.bpW) { const w = A.bpW.b; sec(L("Base plate & baut angkur", "Base plate & anchor bolts"), [
    [L("Tarik per baut", "Tension per bolt"), "Tu = |My|/gX/(n/2) + |Mx|/gY/(n/2) − P/n", `${A.bpW.c.id}`, F(w.Tu, 2)],
    [L("Interaksi baut", "Bolt interaction"), "(Tu/φNn)^(5/3) + (Vu/φVsa)^(5/3) ≤ 1", "", nf(w.ac.inter, 3)],
    [L("Tumpu beton", "Concrete bearing"), "fp = P/A1 + 6My/(B·N²) + 6Mx/(N·B²) ≤ 0,65·0,85fc'√(A2/A1)", "", `${nf(w.fp, 2)} ≤ ${nf(w.fpMax, 2)} MPa`],
    [L("Tebal pelat perlu", "Required plate thickness"), "t = l·√(2fp/(0,9Fy)) ; t = √(4T·x/(0,9Fy·B))", `l = max(m, n) = ${nf(w.l, 0)} mm`, `${nf(w.tReq, 1)} mm`],
  ]) }
  if (pile && A.wL) sec(L("Kaki tiang tertanam", "Embedded pile legs"), [
    [L("Titik jepit", "Fixity depth"), pile.pm.Tch ? "Lf = 1,8·(EI/nh)^(1/5)" : "Lf = 1,4·(EI/67cu)^(1/4)", `EI ${nf(pile.pm.EI, 0)} kN·m²`, m_(pile.Lf)],
    [L("Kapasitas aksial", "Axial capacity"), "Qa = Qu/FS", `Qu ${F(pile.ax.Qc)}`, F(A.Qac)],
    [L("Lateral Broms", "Broms lateral"), "Hu(e), e = M/H", `${A.wL.c.id} · e ${A.wL.e >= 199 ? "∞" : m_(A.wL.e)}`, `H ${F(A.wL.H, 2)} ≤ ${F(A.wL.Ha * A.wL.fac, 2)}`],
    [L("Defleksi & rotasi", "Deflection & rotation"), "y = H·yH − M·yM ; θ (Winkler)", A.wY.c.id, `${nf(A.wY.y, 1)} mm · ${nf(A.wR.th, 3)}°`],
  ])
  return st
}
