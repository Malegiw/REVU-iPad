// Modul halaman: Pondasi tangki Wash Tank / Surge Tank — pelat penuh atau ringwall (otomatis dari diameter), API 650 + SNI.
import { L, nf, toDisp, uName, expandCombos } from "./core.js"
import { PRESETS, tankLoads, tankCases, analyzeTank } from "./tank.js"
import { palette, tankDraw } from "./draw.js"
import { skTank, skTankFound } from "./sketch.js"
import { tankSteps } from "./steps.js"
import { mtoBag, layerLen, lapAdd, barKgM, offArea, pileMto, pileOf, MTO_NOTE } from "./mto.js"
import { rhoTS, pickBars } from "./rc.js"
import { planPoly } from "./footing.js"
import { fig3d } from "./view3d.js"
import { tank3d } from "./model3d.js"
import { rebarFields, DEEP0, fdSection, qaFor, qaNote, isDeep, settleOf, settleTable, deepTables, deepKv, pilePlan, pileSection, effPile, flowDeep, flowShallow, flowStep, maxLoad, soilSection } from "./deep.js"

export const id = "tangki"
export const icon = "🛢️"
export const title = () => L("Pondasi Tangki (Wash / Surge)", "Tank Foundation (Wash / Surge)")
export const blurb = () => L("Wash Tank atau Surge Tank: pelat penuh atau ringwall, di atas tanah atau tiang (pipa, bor, helical). Angin, gempa API 650 Annex E, daya dukung, tulangan, hoop, geser satu arah & pons tiang/kolom.", "Wash or Surge Tank: full slab or ringwall, on soil or on piles (pipe, bored, helical). Wind, API 650 Annex E seismic, bearing, reinforcement, hoop, one-way shear & pile/column punching.")
export const codes = "API 650 (Annex B & E) · PIP STE03020 · SNI 1727:2020 · SNI 1726:2019 · SNI 2847:2019 · SNI 8460:2017"

export function defaults() {
  return {
    ...DEEP0, psx: 1.6, pce: 0.5, preset: "wash", ...PRESETS.wash, anchored: true, Ie: 1.25, z0: 0.3,
    found: "auto", dLim: 9, pRows: 0, proj: 0.6, sh: 0.5, rb: 0.6, rh: 1.2, rbf: 1.4, rtf: 0.4, K0: 0.5, gpad: 19, hpad: 0.6, padB: 1.5, padT: 0.45,
    qa: 150, tempFac: 1, minContact: 0.5, muB: 0.5, sAllow: 300, fc: 30, fy: 420, cover: 75, db: 16, dbH: 19,
  }
}
const BAR = { 13: "D13", 16: "D16", 19: "D19", 22: "D22", 25: "D25", 29: "D29", 32: "D32" }
// sistem pondasi terpilih: "ring" / "slab" (dalam: otomatis = pelat di atas tiang)
const sysOf = (x) => (x.found === "auto" ? (isDeep(x) ? "slab" : x.D <= x.dLim ? "slab" : "ring") : x.found)
export function form(s) {
  const ring = (x) => sysOf(x) === "ring", slab = (x) => !ring(x), dp = (x) => isDeep(x), shR = (x) => ring(x) && !isDeep(x)
  const sysBadge = isDeep(s) ? (ring(s) ? L("RINGWALL DI ATAS TIANG", "RINGWALL ON PILES") : L("PELAT DI ATAS TIANG", "SLAB ON PILES")) : ring(s) ? "RINGWALL" : L("PELAT PENUH", "FULL SLAB")
  return [
    { id: "tk", sketch: skTank, icon: "🛢️", t: L("Jenis & data tangki", "Tank type & data"), fields: [
      { k: "preset", type: "seg", lab: L("Jenis tangki", "Tank type"), opts: { wash: "Wash Tank (gun barrel)", surge: "Surge Tank" }, wide: true, on: (st, v) => Object.assign(st, PRESETS[v]) },
      { k: "D", lab: L("Diameter D", "Diameter D"), u: "m", lo: 2, hi: 60, struct: true }, { k: "Hs", lab: L("Tinggi shell Hs", "Shell height Hs"), u: "m", lo: 2, hi: 25 },
      { k: "H", lab: L("Tinggi cairan operasi H", "Operating liquid height H"), u: "m", lo: 0.5, hi: 25 }, { k: "SG", lab: L("Berat jenis cairan (SG)", "Liquid specific gravity (SG)"), u: "", lo: 0.5, hi: 1.5 },
      { k: "Ht", lab: L("Tinggi air uji hidrostatik Ht", "Hydrotest water height Ht"), u: "m", lo: 0.5, hi: 25 },
      { k: "tShell", lab: L("Tebal shell rata-rata", "Average shell thickness"), u: "mm", lo: 4, hi: 30 }, { k: "tBot", lab: L("Tebal pelat dasar/annular", "Bottom/annular plate thickness"), u: "mm", lo: 5, hi: 25 },
      { k: "tRoof", lab: L("Tebal pelat atap", "Roof plate thickness"), u: "mm", lo: 4, hi: 12 }, { k: "slope", lab: L("Kemiringan atap kerucut θ", "Cone roof slope θ"), u: "°", lo: 2, hi: 37 },
      { k: "roof", type: "seg", lab: L("Atap", "Roof"), opts: { self: L("Swa-dukung", "Self-supported"), col: L("Didukung kolom", "Column-supported") }, struct: true },
      { k: "nCol", lab: L("Jumlah kolom atap", "Number of roof columns"), u: "", lo: 1, hi: 12, show: (x) => x.roof === "col" }, { k: "colFrac", lab: L("Fraksi atap dipikul kolom", "Roof fraction carried by columns"), u: "", lo: 0, hi: 0.9, show: (x) => x.roof === "col" },
      { k: "colB", lab: L("Pelat dasar kolom (sisi)", "Column base plate (side)"), u: "m", lo: 0.15, hi: 1.5, show: (x) => x.roof === "col" },
      { k: "Wacc", lab: L("Berat aksesori (tangga, platform, nozzle)", "Accessories (stairs, platform, nozzles)"), u: "F", lo: 0, hi: 1e4 }, { k: "Lr", lab: L("Beban hidup atap", "Roof live load"), u: "Q", lo: 0, hi: 5, help: L("API 650: minimum 1,0 kPa.", "API 650: minimum 1.0 kPa.") },
      { k: "anchored", type: "chk", lab: L("Tangki diangkur mekanis (Rwi = 4)", "Mechanically anchored tank (Rwi = 4)") }, { k: "Ie", lab: L("Faktor keutamaan Ie (API E)", "Importance factor Ie (API E)"), u: "", lo: 1, hi: 1.5 },
      { k: "z0", lab: L("Elevasi dasar tangki di atas tanah z0", "Tank base above grade z0"), u: "m", lo: 0, hi: 3 },
    ] },
    soilSection(s),
    fdSection(s, { tank: true }),
    { id: "fd", sketch: skTankFound, icon: "🏗️", t: L("Sistem pondasi: ringwall atau pelat penuh", "Foundation system: ringwall or full slab"), badge: sysBadge,
      note: isDeep(s) ? L("Pondasi dalam: <b>pelat penuh di atas tiang</b> (tiang radial di bawah seluruh dasar, pelat = pile cap) atau <b>ringwall di atas tiang</b> (balok cincin di atas 1–2 baris tiang di keliling shell, lantai dalam di atas urugan pad). Jenis tiang (pipa, bor, helical) dipilih di kartu <b>Tipe pondasi</b>.",
        "Deep foundation: <b>full slab on piles</b> (radial piles under the whole base, slab = pile cap) or <b>ringwall on piles</b> (ring beam on 1–2 pile rows along the shell, interior floor on pad fill). Pile type (pipe, bored, helical) is chosen in the <b>Foundation type</b> card.")
        : L(`Otomatis: D ≤ <b>${nf(s.dLim, 1)} m</b> → pelat penuh (mat); D > batas → ringwall beton (PIP STE03020 / API 650 Annex B). Untuk tiang (pipa, bor, helical) pilih <b>Dalam (tiang)</b> di kartu Tipe pondasi.`, `Auto: D ≤ <b>${nf(s.dLim, 1)} m</b> → full slab (mat); D > limit → concrete ringwall (PIP STE03020 / API 650 Annex B). For piles (pipe, bored, helical) choose <b>Deep (piles)</b> in the Foundation type card.`), fields: [
      { k: "found", type: "seg", lab: L("Sistem pondasi", "Foundation system"), opts: isDeep(s) ? { auto: L("Otomatis (pelat di atas tiang)", "Auto (slab on piles)"), slab: L("Pelat penuh di atas tiang", "Full slab on piles"), ring: L("Ringwall di atas tiang", "Ringwall on piles") } : { auto: L("Otomatis dari D", "Auto from D"), slab: L("Pelat penuh", "Full slab"), ring: "Ringwall" }, wide: true },
      { k: "dLim", lab: L("Batas D untuk pelat penuh", "D limit for full slab"), u: "m", lo: 4, hi: 30, struct: true, show: (x) => !isDeep(x) && x.found === "auto" },
      { k: "proj", lab: L("Tonjolan pelat di luar shell a", "Slab projection beyond shell a"), u: "m", lo: 0.2, hi: 2, show: slab }, { k: "sh", lab: L("Tebal pelat h", "Slab thickness h"), u: "m", lo: 0.25, hi: 2, show: (x) => slab(x) && !(isDeep(x) && x.tAuto !== false) },
      { k: "rb", lab: isDeep(s) ? L("Lebar ringwall b (min.; dilebarkan bila 2 baris tiang)", "Ringwall width b (min.; widened for 2 pile rows)") : L("Lebar ringwall b", "Ringwall width b"), u: "m", lo: 0.25, hi: 3, show: ring }, { k: "rh", lab: L("Tinggi ringwall h", "Ringwall height h"), u: "m", lo: 0.5, hi: 4, show: ring },
      { k: "pRows", type: "seg", lab: L("Baris tiang di bawah ringwall", "Pile rows under ringwall"), opts: { 0: L("Otomatis", "Auto"), 1: L("1 baris", "1 row"), 2: L("2 baris zig-zag", "2 staggered rows") }, show: (x) => ring(x) && dp(x), wide: true },
      { k: "rbf", lab: L("Lebar telapak ringwall bf (0 = tanpa)", "Ringwall footing width bf (0 = none)"), u: "m", lo: 0, hi: 4, show: shR }, { k: "rtf", lab: L("Tebal telapak ringwall tf", "Ringwall footing thickness tf"), u: "m", lo: 0.25, hi: 1.5, show: (x) => shR(x) && x.rbf > x.rb },
      { k: "K0", lab: L("Koef. tekanan lateral urugan K", "Fill lateral pressure coefficient K"), u: "", lo: 0.3, hi: 1, show: ring, help: L("PIP: 0,5 (diam) untuk ringwall.", "PIP: 0.5 (at-rest) for ringwalls.") },
      { k: "hpad", lab: L("Tebal urugan/pad hpad", "Pad/fill thickness hpad"), u: "m", lo: 0, hi: 3 }, { k: "gpad", lab: L("γ urugan", "Fill γ"), u: "G", lo: 15, hi: 23 },
      { k: "padB", lab: L("Pad kolom atap (sisi)", "Roof-column pad (side)"), u: "m", lo: 0.5, hi: 4, show: (x) => ring(x) && x.roof === "col" }, { k: "padT", lab: L("Tebal pad kolom", "Column pad thickness"), u: "m", lo: 0.25, hi: 1.5, show: (x) => ring(x) && x.roof === "col" },
      { k: "fc", lab: "fc'", u: "MPa", lo: 17, hi: 60 }, { k: "fy", lab: "fy", u: "MPa", lo: 280, hi: 550 }, { k: "cover", lab: L("Selimut", "Cover"), u: "mm", lo: 40, hi: 100 },
      { k: "db", type: "sel", lab: L("Tulangan pelat/telapak", "Slab/footing bars"), opts: BAR, show: (x) => !(ring(x) && isDeep(x)) }, ...(ring(s) && isDeep(s) ? [] : rebarFields({ lab: L("Penulangan pelat / telapak ringwall", "Slab / ringwall footing reinforcement"), topReq: true, rows: ring(s) ? [["bx", L("Telapak ringwall (melintang)", "Ringwall footing (transverse)")]] : [["bx", L("Bawah (dua arah)", "Bottom (both ways)")], ["tx", L("Atas (dua arah)", "Top (both ways)")]] })),
      { k: "dbH", type: "sel", lab: isDeep(s) ? L("Tulangan memanjang & hoop ringwall", "Ringwall longitudinal & hoop bars") : L("Tulangan hoop", "Hoop bars"), opts: BAR, show: ring },
    ] },
    { id: "soil", icon: "✅", t: L("Kriteria", "Criteria"), fields: [
      { k: "tempFac", lab: L("Pengali qa beban sementara", "qa multiplier, temporary loads"), u: "", lo: 1, hi: 1.5, help: L("SNI 1727 ASD (0,6W; 0,7E) umumnya tanpa kenaikan (1,0).", "SNI 1727 ASD (0.6W; 0.7E) normally without increase (1.0).") },
      { k: "sAllow", lab: L("Batas penurunan izin (0 = ikut kriteria penurunan proyek)", "Allowable settlement (0 = use project settlement criteria)"), u: "mm", lo: 0, hi: 1000, help: L("Tangki timbun umumnya 150–300 mm penurunan seragam; kemiringan & pusat–tepi dicek terpisah (API 653 Annex B).", "Storage tanks typically allow 150–300 mm uniform settlement; tilt & centre–edge checked separately (API 653 Annex B).") },
      { k: "muB", lab: L("μ gesek dasar–tanah", "Base–soil friction μ"), u: "", lo: 0.2, hi: 0.8 }, { k: "minContact", lab: L("Kontak minimum beban sementara", "Minimum contact, temporary loads"), u: "", lo: 0.3, hi: 1 },
    ] },
  ]
}

export function run(s, ctx) {
  let I = { ...s, wind: ctx.wind, seis: { ...ctx.seisBase, Ie: s.Ie, anchored: s.anchored }, nCol: Math.round(s.nCol), soilDS: ctx.soil, settleOpt: ctx.settle }
  const deep = isDeep(s) && !!ctx.soil
  if (deep) I = effPile(I, ctx)
  else I.fdType = "shallow"
  const ringS = !deep && sysOf(I) === "ring"
  const qs = deep ? null : ringS ? qaFor(s, ctx, Math.max(I.rbf || 0, I.rb), Math.PI * I.D, Math.max(I.rh - I.z0, 0.3)) : qaFor(s, ctx, I.D + 2 * I.proj, I.D + 2 * I.proj, Math.max(I.sh, 0.3))
  if (qs) I.qa = qs.qa
  const T = tankLoads(I)
  const cases = tankCases(I, T)
  const combos = expandCombos(cases, 6, { ...ctx.cmbOpts, dirs: "x" })
  const out = analyzeTank(I, combos)
  const Rr = out.R, pring = out.type === "pring", ring = out.type === "ring", piled = out.type === "piled", dpx = piled || pring
  if (piled) Object.assign(I, { sh: Rr.sh, psx: Rr.sUse, pce: Rr.ce })                 // tebal pelat & jarak radial hasil desain otomatis
  if (pring) Object.assign(I, { psx: Rr.sArc, pce: Rr.ce })
  const uF = uName("F"), uM = uName("M"), uQ = uName("Q"), uW = uName("W")
  const s0 = T.s
  const metrics = [
    { lab: L("Pondasi", "Foundation"), val: pring ? `${L("Ringwall + tiang", "Ringwall + piles")} ×${Rr.n}` : ring ? "Ringwall" : piled ? `${L("Pelat + tiang", "Slab + piles")} ×${Rr.n}` : L("Pelat penuh", "Full slab") },
    dpx ? { lab: L("P maks / Qa tiang", "Max P / Qa pile"), val: `${nf(toDisp("F", Rr.wC ? Rr.wC.a.pk.max : 0), 0)} / ${nf(toDisp("F", Rr.Qac), 0)} ${uF}` } : { lab: L("q maks (ASD)", "Max q (ASD)"), val: toDisp("Q", ring ? Rr.wq.q : Rr.wq.pr.qmax), d: 1, unit: uQ },
    { lab: L("Berat operasi total", "Total operating weight"), val: toDisp("F", T.Ws + T.Wr + T.Wb + I.Wacc + T.Wp), d: 0, unit: uF },
    { lab: "Mw " + L("angin", "wind"), val: toDisp("M", T.Mw), d: 0, unit: uM },
    { lab: "Mrw " + L("gempa (API)", "seismic (API)"), val: s0 ? toDisp("M", s0.Mrw) : "–", d: 0, unit: s0 ? uM : "" },
    { lab: L("Rasio angkur J", "Anchorage ratio J"), val: s0 ? s0.J : "–", d: 3 },
  ]
  const kv = [
    { title: L("Tangki", "Tank"), rows: [[L("Jenis", "Type"), I.preset === "wash" ? "Wash Tank" : "Surge Tank"], ["D × Hs", `${nf(I.D, 2)} × ${nf(I.Hs, 2)} m`], [L("Cairan operasi", "Operating liquid"), `H ${nf(I.H, 2)} m, SG ${nf(I.SG, 2)}`], [L("Uji hidrostatik", "Hydrotest"), `${nf(I.Ht, 2)} m`],
      [L("Berat shell", "Shell weight"), toDisp("F", T.Ws), uF, 1], [L("Berat atap", "Roof weight"), toDisp("F", T.Wr), uF, 1], [L("Berat pelat dasar", "Bottom weight"), toDisp("F", T.Wb), uF, 1], [L("Aksesori", "Accessories"), toDisp("F", I.Wacc), uF, 1],
      [L("Berat cairan operasi", "Operating liquid weight"), toDisp("F", T.Wp), uF, 0], [L("Berat air uji", "Test water weight"), toDisp("F", T.Wt), uF, 0], [L("Atap", "Roof"), I.roof === "col" ? `${L("kolom", "columns")} ×${I.nCol}, ${nf(I.colFrac * 100, 0)}%` : L("swa-dukung", "self-supported")]] },
    { title: L("Angin & gempa", "Wind & seismic"), rows: [["V", ctx.wind.V, "m/s", 1], [L("Eksposur", "Exposure"), ctx.wind.exp], ["Cf", T.Cf, "", 2], ["Fw", toDisp("F", T.Fw), uF, 1], ["Mw", toDisp("M", T.Mw), uM, 1], ["SDS / SD1", `${nf(ctx.sp.SDS, 3)} / ${nf(ctx.sp.SD1, 3)}`],
      ...(s0 ? [["Wi / Wc", `${nf(toDisp("F", s0.Wi), 0)} / ${nf(toDisp("F", s0.Wc), 0)} ${uF}`], ["Xi / Xc", `${nf(s0.Xi, 2)} / ${nf(s0.Xc, 2)} m`], ["Tc", s0.Tc, "s", 2], ["Ai / Ac", `${nf(s0.Ai, 3)} / ${nf(s0.Ac, 3)}`], ["V", toDisp("F", s0.V), uF, 1], ["Mrw / Ms", `${nf(toDisp("M", s0.Mrw), 0)} / ${nf(toDisp("M", s0.Ms), 0)} ${uM}`], ["Av", s0.Av, "g", 3], [L("Sloshing δs", "Sloshing δs"), s0.slosh, "m", 2]] : [])] },
    { title: L("Pondasi", "Foundation"), rows: pring ? [[L("Ringwall b × h", "Ringwall b × h"), `${nf(Rr.b, 2)} × ${nf(I.rh, 2)} m`], [L("Tiang", "Piles"), `${Rr.n} (${Rr.nRows} ${L("baris", "row(s)")}, s ${L("busur", "arc")} ${nf(Rr.sArc, 2)} m)`],
        [L("Tulangan atas / bawah", "Top / bottom bars"), `${Rr.nTop} D${I.dbH} / ${Rr.nBot} D${I.dbH}`], [L("Tulangan hoop (sisi)", "Hoop bars (sides)"), `${Rr.nb} D${I.dbH}`], [L("Sengkang", "Stirrups"), `D13-${Rr.sSt} (2 ${L("kaki", "legs")})`], ["fc' / fy", `${I.fc} / ${I.fy} MPa`]]
      : ring ? [[L("Ringwall b × h", "Ringwall b × h"), `${nf(I.rb, 2)} × ${nf(I.rh, 2)} m`], [L("Telapak", "Footing"), I.rbf > I.rb ? `${nf(I.rbf, 2)} × ${nf(I.rtf, 2)} m` : "–"], ["K", I.K0, "", 2], [L("Tarik hoop T / Tu", "Hoop tension T / Tu"), `${nf(toDisp("F", Rr.Th), 1)} / ${nf(toDisp("F", Rr.Tu), 1)} ${uF}`], [L("Tulangan hoop", "Hoop steel"), `${Rr.nb} D${I.dbH} (${nf(Rr.AsP, 0)} mm²)`], ["fc' / fy", `${I.fc} / ${I.fy} MPa`]]
      : [[L("Pelat Ø × tebal", "Slab Ø × thickness"), `${nf(Rr.Ds, 2)} × ${nf(I.sh, 2)} m`], [L("Berat pelat", "Slab weight"), toDisp("F", Rr.Wsl), uF, 0], [L("Tulangan bawah", "Bottom bars"), `${Rr.bot.txt} ${L("dua arah", "both ways")}`], [L("Tulangan atas", "Top bars"), `${Rr.top.txt} ${L("dua arah", "both ways")}`], ["d", Rr.d, "mm", 0], ["fc' / fy", `${I.fc} / ${I.fy} MPa`]].concat(qs ? [["qa", toDisp("Q", I.qa), uQ, 1], [L("Sumber qa", "qa source"), qaNote(qs)]] : []) },
    ...(dpx ? [deepKv(I, Rr)] : []),
  ]
  if (ring && qs) kv[2].rows.push(["qa", toDisp("Q", I.qa), uQ, 1], [L("Sumber qa", "qa source"), qaNote(qs)])
  const ab = (k) => (k ? cases[k] : null)
  const caseRows = [["D", ab("D")], ["Do", ab("Do")], ["Dt", ab("Dt")], ["L", ab("L")], ["Wx", ab("Wx")], ["Ex", ab("Ex")]].filter(([, v]) => v).map(([k, v]) => [k, toDisp("W", v[0]), toDisp("M", v[1]), toDisp("M", v[2]), toDisp("F", v[3]), toDisp("Q", v[4]), toDisp("F", v[5])])
  const tables = [
    { title: L("Kasus beban dasar tangki", "Basic tank load cases"), cols: [L("Kasus", "Case"), `w shell (${uW})`, `M ring (${uM})`, `M ${L("pelat", "slab")} (${uM})`, `V (${uF})`, `p ${L("cairan", "liquid")} (${uQ})`, `P ${L("kolom", "column")} (${uF})`], rows: caseRows, dec: [null, 2, 1, 1, 1, 1, 1], align: ["l", "r", "r", "r", "r", "r", "r"],
      note: L("E disimpan sebagai gaya API 650 Annex E / 0,7 (API bertaraf ASD), sehingga kombinasi 0,7E = nilai API.", "E stored as API 650 Annex E force / 0.7 (API is ASD-level), so the 0.7E combination equals the API value.") },
    pring ? null : ring ? { title: L("Kombinasi ASD — tekanan di bawah ringwall", "ASD combinations — pressure under ringwall"), cols: [L("Kode", "Code"), L("Rumus", "Formula"), `w ${L("maks", "max")} (${uW})`, `w ${L("min", "min")} (${uW})`, `q ring (${uQ})`, `q ${L("dalam", "interior")} (${uQ})`, `qa (${uQ})`, "Status"],
      rows: Rr.asd.map((r) => ({ cells: [r.c.id, r.c.formula, toDisp("W", r.lineMax), toDisp("W", r.lineMin), toDisp("Q", r.q), toDisp("Q", r.qin), toDisp("Q", r.qa), r.ok ? "OK" : "NOT OK"], cls: r.ok ? "" : "bad" })), dec: [null, null, 1, 1, 1, 1, 0, null], align: ["l", "l", "r", "r", "r", "r", "r", "l"] }
      : piled ? null : { title: L("Kombinasi ASD — tekanan tanah pelat penuh", "ASD combinations — full-slab soil pressure"), cols: [L("Kode", "Code"), L("Rumus", "Formula"), `P (${uF})`, `M (${uM})`, `q ${L("maks", "max")} (${uQ})`, L("Kontak", "Contact"), "FS " + L("guling", "OT"), "FS " + L("geser", "slide"), "Status"],
        rows: Rr.asd.map((r) => { const ok = r.pr.qmax <= r.qa && r.fsOT >= r.reqOT && r.fsSL >= r.reqSL && r.pr.contact >= r.reqC - 1e-6; return { cells: [r.c.id, r.c.formula, toDisp("F", r.P), toDisp("M", r.M), toDisp("Q", r.pr.qmax), `${nf(r.pr.contact * 100, 0)}%`, r.fsOT, r.fsSL, ok ? "OK" : "NOT OK"], cls: ok ? "" : "bad" } }), dec: [null, null, 0, 0, 1, null, 2, 2, null], align: ["l", "l", "r", "r", "r", "r", "r", "r", "l"] },
  ]
  if (pring) tables.push(...deepTables(I, Rr), { title: L("Desain ringwall di atas tiang (balok cincin, LRFD)", "Ringwall-on-piles design (ring beam, LRFD)"), cols: [L("Bagian", "Part"), L("Rumus", "Formula"), L("Gaya", "Force"), L("Tulangan / kapasitas", "Bars / capacity")],
    rows: [[L("Beban garis ekuivalen", "Equivalent line load"), "wu = Ru,maks·nbaris/s", `${nf(toDisp("W", Rr.wu), 1)} ${uW}`, `Ru ${nf(toDisp("F", Rr.Ru), 1)} ${uF} (${Rr.cR})`],
      [L("Negatif di atas tiang (atas)", "Negative over piles (top)"), "wu·ln²/11", `${nf(toDisp("M", Rr.Mneg), 1)} ${uM}`, `${Rr.nTop} D${I.dbH}`], [L("Positif lapangan (bawah)", "Positive span (bottom)"), "wu·ln²/16", `${nf(toDisp("M", Rr.Mpos), 1)} ${uM}`, `${Rr.nBot} D${I.dbH}`],
      [L("Geser pada d dari muka tiang", "Shear at d from pile face"), "wu·(s/2 − Dh/2 − d)", `${nf(toDisp("F", Rr.Vu), 1)} ${uF}`, `φ(Vc + Vs) = ${nf(toDisp("F", 0.75 * (Rr.Vc + Rr.Vs)), 1)} ${uF} · D13-${Rr.sSt}`],
      [L("Tarik hoop terfaktor", "Factored hoop tension"), "1,6·K(γh²/2 + p·h)·D/2", `${nf(toDisp("F", Rr.Tu), 1)} ${uF}`, `${Rr.nb} D${I.dbH}`]], dec: [null, null, null, null], align: ["l", "l", "r", "l"] })
  if (piled) tables.push(...deepTables(I, Rr), { title: L("Desain pelat di atas tiang (LRFD)", "Slab-on-piles design (LRFD)"), cols: [L("Bagian", "Part"), `Mu (${uName("Mm")})`, L("Tulangan", "Bars")], rows: [[L("Negatif di atas tiang (atas)", "Negative over piles (top)"), toDisp("Mm", Rr.Mneg), Rr.top.txt], [L("Positif lapangan (bawah)", "Positive span (bottom)"), toDisp("Mm", Rr.Mpos), Rr.bot.txt]], dec: [null, 1, null], align: ["l", "r", "l"] })
  else if (!ring && !pring) tables.push({ title: L("Desain pelat (LRFD, pelat lingkaran kaku)", "Slab design (LRFD, rigid circular slab)"), cols: [L("Bagian", "Part"), `Mu (${uName("Mm")})`, `Vu (${uW})`, L("Tulangan", "Bars")], rows: [[L("Kantilever di luar shell (bawah)", "Cantilever outside shell (bottom)"), toDisp("Mm", Rr.Mc), toDisp("W", Rr.Vc), Rr.bot.txt], [L("Interior (bawah)", "Interior (bottom)"), toDisp("Mm", Rr.Mbi), toDisp("W", Rr.Vi), Rr.bot.txt], [L("Interior (atas)", "Interior (top)"), toDisp("Mm", Rr.Mt), "", Rr.top.txt]], dec: [null, 1, 1, null], align: ["l", "r", "r", "l"] })
  // geser dua arah (pons): kolom atap (pelat/pad), tiang (pelat atau ringwall di atas tiang)
  const pnz = [Rr.punchCol, Rr.pad && Rr.pad.punch, Rr.punchPile].filter(Boolean)
  if (pnz.length) tables.push({ title: L("Geser dua arah (pons) — SNI 2847 §22.6", "Two-way (punching) shear — SNI 2847 §22.6"), cols: [L("Beban terpusat", "Concentrated load"), `Pu (${uF})`, "d (mm)", "b0 (mm)", "αs", "vu (MPa)", "φvc (MPa)", "UR", "Status"],
    rows: pnz.map((p) => ({ cells: [p.lab, toDisp("F", p.Pu), p.d, p.b0, p.aS, p.vu, p.phiVc, p.ur, p.ur <= 1 ? "OK" : "NOT OK"], cls: p.ur <= 1 ? "" : "bad" })), dec: [null, 1, 0, 0, 0, 3, 3, 2, null], align: ["l", "r", "r", "r", "r", "r", "r", "r", "l"],
    note: L("vc = min(0,33 ; 0,17(1 + 2/β) ; 0,083(2 + αs·d/b0))·λs·√fc'; penampang kritis pada d/2 dari muka beban, dipotong tepi bila dekat sisi (αs 30 tepi, 20 sudut).", "vc = min(0.33 ; 0.17(1 + 2/β) ; 0.083(2 + αs·d/b0))·λs·√fc'; critical section at d/2 from the load face, truncated near edges (αs 30 edge, 20 corner).") })
  const nmT = I.preset === "wash" ? "Wash Tank" : "Surge Tank"
  const a1 = Rr.asd.find((r) => r.c.base === "A1") || Rr.asd[0]
  const settle = dpx ? settleOf("deep", ctx, { st: Rr.st }, I.sAllow, nmT, "tangki")
    : settleOf("shallow", ctx, ring ? { shape: "lingkaran", B: I.D, L: I.D, Df: 0, q: a1.qin, mod: "tangki", label: nmT } : { shape: "lingkaran", B: Rr.Ds, L: Rr.Ds, Df: 0, q: a1.P / Rr.geo.A, mod: "tangki", label: nmT }, I.sAllow, nmT, "tangki")
  if (dpx) settle.group = { D: Rr.D, Lp: I.pL, n: Rr.n, Bg: Rr.Bg, Lg: Rr.Lg, Q: Rr.a1 ? Rr.a1.R.P : 0, z0: pring ? Rr.zp : I.sh, Qb: Rr.ax.Qb, Qu: Rr.ax.Qc, qb: Rr.ax.q, Ap: Rr.pp.ApSt, Ep: Rr.pp.bored ? Rr.pp.Ep : 2e8, driven: !Rr.pp.bored }
  out.checks.push(settle.check)
  const stT = settleTable(settle); if (stT) tables.push(stT)
  const notes = [
    L("Pemilihan pondasi otomatis dari diameter (dapat diganti). Ringwall: PIP STE03020 — tekanan di bawah ringwall, kesesuaian dengan tekanan area dalam, tarik melingkar Tu = 1,6·K(γh²/2 + p·h)·D/2.", "Foundation type is chosen from the diameter (can be overridden). Ringwall: PIP STE03020 — pressure under ringwall, compatibility with interior pressure, hoop tension Tu = 1.6·K(γh²/2 + p·h)·D/2."),
    L("Pelat penuh: pelat lingkaran kaku (tekanan linear tanpa tarik); momen kantilever di luar shell, momen interior dengan rumus pelat lingkaran tumpuan sederhana (beban merata + beban linear dari momen guling, Timoshenko).", "Full slab: rigid circular slab (linear no-tension pressure); cantilever moment outside the shell, interior moment from simply supported circular plate formulas (uniform + linearly varying load from overturning, Timoshenko)."),
    L("Gempa: API 650 Annex E (massa impulsif & konvektif, Mrw untuk ringwall, Ms untuk pelat), Ev = 0,14SDS (ASD) / 0,2SDS (LRFD). Angin: SNI 1727:2020 Bab 29 dengan Cf penampang bulat.", "Seismic: API 650 Annex E (impulsive & convective masses, Mrw for ringwall, Ms for slab), Ev = 0.14SDS (ASD) / 0.2SDS (LRFD). Wind: SNI 1727:2020 Ch. 29 with round-section Cf."),
    L("Penurunan tangki dihitung sebagai langkah terakhir dengan profil tanah modul & kriteria penurunan proyek (pusat tangki, q = tekanan kontak operasi). Batas: tidak mencakup desain shell/annular plate, baut angkur tangki (bila J > 1,54), penurunan tepi/miring API 653 Annex B, dan pelat di atas tanah elastis (Winkler).", "Tank settlement is computed as the final step with the module soil profile & project settlement criteria (tank centre, q = operating contact pressure). Limits: shell/annular plate design, tank anchor bolts (if J > 1.54), API 653 Annex B edge/tilt settlement and plate-on-elastic-foundation analysis are not covered."),
  ]
  if (pring) notes.push(L("Ringwall di atas tiang: balok cincin menerus di atas tiang (koefisien momen ACI wu·ln²/11 negatif, wu·ln²/16 positif), tarik hoop dipikul tulangan sisi tambahan, pons tiang dengan penampang kritis terpotong tepi dalam/luar. Lantai dalam bertumpu pada urugan pad — penurunan tengah tangki (API 653 Annex B) diperiksa terpisah.", "Ringwall on piles: continuous ring beam over the piles (ACI moment coefficients wu·ln²/11 negative, wu·ln²/16 positive), hoop tension carried by additional side bars, pile punching with the critical section truncated at the inner/outer faces. The interior floor bears on the pad fill — tank-centre settlement (API 653 Annex B) is checked separately."))
  if (I.pk === "helical" && dpx) notes.push(L("Tiang helical: kapasitas aksial = Σ tahanan helix individual (9cu lempung, σ'v·Nq' pasir), gesek shaft diabaikan; tarik = tekan; Kt·T dan kapasitas pelat pabrikan membatasi Qu. Jarak tiang ≥ 3 × helix terbesar, helix teratas ≥ 5D di bawah kepala. Kepala tiang memakai pelat bracket tertanam (keliling pons = 4·(c + d)).", "Helical piles: axial capacity = Σ individual helix bearing (9cu clay, σ'v·Nq' sand), shaft friction ignored; tension = compression; Kt·T and manufacturer plate capacity cap Qu. Pile spacing ≥ 3 × largest helix, top helix ≥ 5D below the head. Pile head uses an embedded bracket plate (punching perimeter = 4·(c + d))."))
  notes.push(pring ? L("Kapasitas tiang dari data tanah modul (tab Tanah); reaksi tiang Pi = P/n ± M·x/Σx² dengan P = Σ beban garis × πD.", "Pile capacity from the module soil data (Soil tab); pile reactions Pi = P/n ± M·x/Σx² with P = Σ line load × πD.") : piled ? L("Pondasi dalam: pelat penuh kaku di atas kelompok tiang (reaksi Pi = P/n ± M·x/Σx²), lentur pelat datar terbalik (metode desain langsung, panel s × s), pons tiang; kapasitas dari data tanah.", "Deep foundation: rigid full slab on a pile group (Pi = P/n ± M·x/Σx²), inverted flat-plate flexure (direct design, s × s panels), pile punching; capacity from the soil data.") : qaNote(qs))
  const drawings = [{ make: (m) => tankDraw(I, out, palette(m)), cap: L("Gambar 1 — Tangki, pondasi, dan tekanan tanah", "Figure 1 — Tank, foundation and soil pressure") }]
  if (pring) drawings.push({ make: (m) => pilePlan(Rr.m, Rr, palette(m), L("Denah tiang di bawah ringwall · reaksi ASD penentu", "Pile layout under ringwall · governing ASD reactions")), cap: L("Gambar 2 — Denah tiang ringwall & reaksi (ASD penentu)", "Figure 2 — Ringwall pile layout & reactions (governing ASD)"), maxH: 320 },
    { make: (m) => pileSection({ ...Rr.m, B: I.D + Rr.b }, I, Rr, ctx.soil, palette(m)), cap: L("Gambar 3 — Potongan tiang & profil tanah", "Figure 3 — Pile section & soil profile"), maxH: 300 })
  if (piled) drawings.push({ make: (m) => pilePlan(Rr.m, Rr, palette(m), L("Denah tiang di bawah pelat tangki", "Pile layout under tank slab")), cap: L("Gambar 2 — Denah tiang & reaksi (ASD penentu)", "Figure 2 — Pile layout & reactions (governing ASD)"), maxH: 320 },
    { make: (m) => pileSection(Rr.m, I, Rr, ctx.soil, palette(m)), cap: L("Gambar 3 — Potongan tiang & profil tanah", "Figure 3 — Pile section & soil profile"), maxH: 300 })
  drawings.push(fig3d(() => tank3d(I, out), `${L("Gambar", "Figure")} ${drawings.length + 1} — ${L("Model 3D tangki, pondasi & cairan operasi (putar, zoom, mode isi cairan)", "3D model of the tank, foundation & operating liquid (orbit, zoom, liquid mode)")}`, { id: "tk3d", tab: "3D" }))
  // ---- alur perhitungan
  const ml = dpx ? maxLoad(Rr.asd) : ring ? { P: Math.max(...Rr.asd.map((r) => r.lineMax)) * Math.PI * I.D, M: 0, cP: Rr.wq ? Rr.wq.c.id : "" } : maxLoad(Rr.asd.map((r) => ({ ...r, R: { P: r.P, Mx: 0, My: r.M } })))
  const We = T.Ws + T.Wr + T.Wb + I.Wacc
  const loadSub = `${L("tangki kosong", "empty tank")} ${nf(toDisp("F", We), 0)} + ${L("cairan", "liquid")} ${nf(toDisp("F", T.Wp), 0)} (${L("uji", "test")} ${nf(toDisp("F", T.Wt), 0)}) ${uF}${s0 ? ` · Mrw ${nf(toDisp("M", s0.Mrw), 0)} ${uM}` : ""}`
  const flow = pring ? flowDeep({ sp1: Rr.sp1, I, P: ml.P, M: ml.M, cP: ml.cP, loadSub, n: Rr.n, nAx: Rr.nAx, auto: I.pLay !== "grid", gov: "",
      capTitle: L("Ringwall di atas tiang", "Ringwall on piles"), capF: L("tiang pada keliling shell, jarak busur s terbesar yang memenuhi; lebar b muat baris tiang + tepi 150 mm", "piles along the shell, the largest arc spacing s that works; width b fits the pile rows + 150 mm edge"), cap: `b ${nf(Rr.b, 2)} × h ${nf(I.rh, 2)} m`, capSub: `${Rr.n} ${L("tiang", "piles")} · ${Rr.nRows} ${L("baris", "row(s)")} · s ${nf(Rr.sArc, 2)} m`,
      rebar: `${L("atas", "top")} ${Rr.nTop} D${I.dbH} · ${L("bawah", "bottom")} ${Rr.nBot} D${I.dbH} · hoop ${Rr.nb} D${I.dbH}`, rebarSub: `${L("sengkang", "stirrups")} D13-${Rr.sSt}`, checks: out.checks, settle })
    : piled ? flowDeep({ sp1: Rr.sp1, I, P: ml.P, M: ml.M, cP: ml.cP, loadSub, n: Rr.n, nAx: Rr.nAx, auto: I.pLay !== "grid", gov: "",
      layout: `${L("radial", "radial")} ${Rr.rings.map((g) => g.n).join(" + ")} (${Rr.rings.length - 1} ${L("cincin + pusat", "rings + centre")})`,
      capTitle: L("Pelat di atas tiang", "Slab on piles"), capF: L("Ø pelat dari Ø tangki; cincin tiang dari tepi (R − ce) ke pusat tiap s; tebal dari pons & lentur", "slab Ø from tank Ø; pile rings from the edge (R − ce) inward every s; depth from punching & flexure"), cap: `Ø${nf(Rr.Ds, 2)} × ${nf(I.sh, 2)} m`, capSub: `s = ${nf(Rr.sUse, 2)} m (${L("radial & keliling", "radial & circumferential")}) · ce = ${nf(Rr.ce, 2)} m${I.tAuto !== false ? " · " + L("tebal otomatis", "automatic depth") : ""}`,
      rebar: `${L("atas", "top")} ${Rr.top.txt} · ${L("bawah", "bottom")} ${Rr.bot.txt}`, rebarSub: L("dua arah", "both ways"), checks: out.checks, settle })
    : flowShallow({ q: qs, P: ml.P, M: ml.M, cP: ml.cP, loadSub, A: ring ? Math.PI * I.D * Math.max(I.rbf || 0, I.rb) : Rr.geo.A, size: ring ? `Ringwall ${nf(I.rb, 2)} × ${nf(I.rh, 2)} m${I.rbf > I.rb ? ` · ${L("telapak", "footing")} ${nf(I.rbf, 2)} m` : ""}` : `${L("pelat", "slab")} Ø${nf(Rr.Ds, 2)} × ${nf(I.sh, 2)} m`, sizeNote: L("ukuran dari diameter tangki", "size from tank diameter"),
      rebar: ring ? `hoop ${Rr.nb} D${I.dbH}` : `${L("bawah", "bottom")} ${Rr.bot.txt} · ${L("atas", "top")} ${Rr.top.txt}`, rebarSub: "", checks: out.checks, settle })
  // ---- MTO
  const mto = tankMto(I, Rr, ring || pring, piled, pring)
  return { mto, rbAuto: pring ? {} : ring ? { bx: Rr.foot ? { db: Rr.foot.bars.db, s: Rr.foot.bars.s } : null } : { bx: { db: Rr.bot.db, s: Rr.bot.s }, tx: { db: Rr.top.db, s: Rr.top.s } }, cmbView: { cols: [L("w shell", "w shell"), L("M ring", "M ring"), L("M pelat", "M slab"), "V", L("p cairan", "p liquid"), L("P kolom", "P column")], units: ["W", "M", "M", "F", "Q", "F"], f: (v) => v.slice(0, 6) }, cmbNote: L("Gaya = beban kombinasi tangki: beban garis shell, momen guling ringwall/pelat, geser dasar, tekanan cairan, beban kolom atap.", "Forces = combined tank loads: shell line load, ringwall/slab overturning moment, base shear, liquid pressure, roof-column load."), file: I.preset === "wash" ? "Pondasi_WashTank" : "Pondasi_SurgeTank", title: `${L("Desain Pondasi", "Foundation Design")} ${I.preset === "wash" ? "Wash Tank" : "Surge Tank"} — ${pring ? L("Ringwall di atas Tiang", "Ringwall on Piles") : ring ? "Ringwall" : piled ? L("Pelat di atas Tiang", "Slab on Piles") : L("Pelat Penuh", "Full Slab")}`,
    sub: `Ø${nf(I.D, 2)} × ${nf(I.Hs, 2)} m · SG ${nf(I.SG, 2)} · ${I.anchored ? L("diangkur", "anchored") : L("tanpa angkur", "unanchored")}`, refs: codes, metrics, checks: out.checks, kv, tables: tables.filter(Boolean), notes,
    drawings, cases, combos, out, settle, fdType: dpx ? "deep" : "shallow", flow, steps: [flowStep(flow), ...(qs && qs.r ? [{ h: L("Daya dukung izin dari data tanah", "Allowable bearing from soil data"), rows: qs.r.rows }] : []), ...tankSteps(I, T, out)] }
}

// ---------------------------------------------------------------- MTO pondasi tangki: ringwall (hoop + sengkang, telapak, pad dalam) / pelat penuh / pelat di atas tiang
function tankMto(I, Rr, ring, piled, pring) {
  const mto = mtoBag(), o = mto.o, cF = o.coverF, hk = (db) => o.hook * db / 1000, fc = `fc' ${nf(I.fc, 0)} MPa`
  const slabBars = (Ds, t, bot, top, nm) => {
    const poly = planPoly("circle", Ds)
    for (const [lay, b] of [[L("bawah", "bottom"), bot], [L("atas", "top"), top]]) if (b) for (const ax of ["x", "y"]) {
      const q = layerLen(poly, ax, b.s / 1000, cF, hk(b.db)), each = q.n ? q.len / q.n : 0
      mto.add("rebar", `${L("Tulangan", "Bars")} ${nm} ${lay} ${L("arah", "dir.")} ${ax.toUpperCase()} D${b.db}`, `${b.txt} · ${q.n} ${L("btg", "bars")}`, barKgM(b.db) * (q.len + q.n * lapAdd(each, b.db, o)), "kg", { n: q.n, db: b.db })
    }
  }
  if (pring) {
    const b = Rr.b, h = I.rh, Lc = Math.PI * I.D, Ab = barKgM(I.dbH)
    mto.add("conc", `${L("Ringwall di atas tiang", "Ringwall on piles")} ${fc}`, `b ${nf(b, 2)} × h ${nf(h, 2)} m · π·${nf(I.D, 2)} = ${nf(Lc, 2)} m`, Lc * b * h, "m³")
    mto.add("lean", `${L("Lantai kerja", "Lean concrete")} ${nf(o.lean * 1000, 0)} mm`, L("melebar 100 mm tiap sisi", "100 mm wider each side"), Lc * (b + 0.2) * o.lean, "m³")
    mto.add("form", L("Bekisting ringwall (muka dalam & luar)", "Ringwall formwork (inner & outer faces)"), "", 2 * Lc * h, "m²")
    const nL = Rr.nTop + Rr.nBot + Rr.nb, lap = lapAdd(Lc, I.dbH, o)
    mto.add("rebar", `${L("Tulangan memanjang & hoop ringwall", "Ringwall longitudinal & hoop bars")} D${I.dbH}`, `${Rr.nTop} ${L("atas", "top")} + ${Rr.nBot} ${L("bawah", "bottom")} + ${Rr.nb} hoop × ${nf(Lc + lap, 2)} m`, Ab * nL * (Lc + lap), "kg", { n: nL, db: I.dbH })
    const cP = 0.05, nS = Math.ceil(Lc / (Rr.sSt / 1000)), Ls = 2 * (b - 2 * cP) + 2 * (h - 2 * cP) + 2 * 0.1
    mto.add("rebar", `${L("Sengkang ringwall", "Ringwall stirrups")} D13`, `@${Rr.sSt} mm · ${nS} ${L("bh", "pcs")} × ${nf(Ls, 2)} m`, barKgM(13) * nS * Ls, "kg", { n: nS, db: 13 })
    mto.add("misc", L("Timbunan pad di dalam ringwall (dipadatkan)", "Compacted pad fill inside ringwall"), `${L("tebal", "thickness")} ${nf(I.hpad, 2)} m`, Math.PI / 4 * Math.max(I.D - b, 0) ** 2 * I.hpad, "m³")
    const dEx = Math.max(h - (I.z0 || 0), 0) + o.lean, Vex = Lc * (b + 2 * o.ws) * dEx
    mto.add("earth", L("Galian parit ringwall", "Ringwall trench excavation"), `${L("lebar", "width")} ${nf(b + 2 * o.ws, 2)} m × ${nf(dEx, 2)} m`, Vex, "m³")
    mto.add("earth", L("Urugan kembali dipadatkan", "Compacted backfill"), "", Math.max(Vex - Lc * (b * Math.max(h - (I.z0 || 0), 0) + (b + 0.2) * o.lean), 0), "m³", { tag: "fill" })
    pileMto(mto, pileOf(I), Rr.n)
  } else if (ring) {
    const b = I.rb, h = I.rh, Lc = Math.PI * I.D, bf = Math.max(I.rbf || 0, b), tf = bf > b ? I.rtf : 0, cP = 0.05
    mto.add("conc", `Ringwall ${fc}`, `b ${nf(b, 2)} × h ${nf(h, 2)} m · ${L("keliling as", "centreline")} π·${nf(I.D, 2)} = ${nf(Lc, 2)} m`, Lc * b * h, "m³")
    if (tf > 0) mto.add("conc", `${L("Telapak ringwall", "Ringwall footing")} ${fc}`, `${nf(bf, 2)} × ${nf(tf, 2)} m`, Lc * (bf - b) * tf, "m³")
    mto.add("lean", `${L("Lantai kerja", "Lean concrete")} ${nf(o.lean * 1000, 0)} mm`, L("melebar 100 mm tiap sisi", "100 mm wider each side"), Lc * (bf + 0.2) * o.lean, "m³")
    mto.add("form", L("Bekisting ringwall (muka dalam & luar)", "Ringwall formwork (inner & outer faces)"), "", 2 * Lc * h, "m²")
    const each = Lc, lapH = lapAdd(Lc, I.dbH, o)
    mto.add("rebar", `${L("Tulangan hoop", "Hoop bars")} D${I.dbH}`, `${Rr.nb} ${L("btg melingkar", "circular bars")} × ${nf(each + lapH, 2)} m (${L("+ lewatan", "+ laps")})`, barKgM(I.dbH) * Rr.nb * (each + lapH), "kg", { n: Rr.nb, db: I.dbH })
    const AsV = rhoTS(I.fy) * b * 1e6, sv = pickBars(AsV / 2, 300, 13), nS = Math.ceil(Lc / (sv.s / 1000)), Ls = 2 * (b - 2 * cP) + 2 * (h - 2 * cP) + 2 * Math.max(6 * sv.db, 75) / 1000
    mto.add("rebar", `${L("Sengkang/vertikal ringwall", "Ringwall stirrups/verticals")} D${sv.db}`, `${sv.txt} · ${nS} ${L("bh", "pcs")} × ${nf(Ls, 2)} m`, barKgM(sv.db) * nS * Ls, "kg", { n: nS, db: sv.db })
    if (Rr.foot) { const fb = Rr.foot.bars, nF = Math.ceil(Lc / (fb.s / 1000)), Lf = bf - 2 * cF + 2 * hk(fb.db); mto.add("rebar", `${L("Tulangan telapak ringwall", "Ringwall footing bars")} D${fb.db}`, `${fb.txt} · ${nF} ${L("btg", "bars")} × ${nf(Lf, 2)} m`, barKgM(fb.db) * nF * Lf, "kg", { n: nF, db: fb.db }) }
    mto.add("misc", L("Timbunan pad di dalam ringwall (dipadatkan)", "Compacted pad fill inside ringwall"), `${L("tebal", "thickness")} ${nf(I.hpad, 2)} m`, Math.PI / 4 * Math.max(I.D - b, 0) ** 2 * I.hpad, "m³")
    const dEx = Math.max(h - (I.z0 || 0), 0) + o.lean, Vex = Lc * (bf + 2 * o.ws) * dEx, below = Lc * (b * Math.max(h - (I.z0 || 0), 0) + (bf - b) * tf + (bf + 0.2) * o.lean)
    mto.add("earth", L("Galian parit ringwall", "Ringwall trench excavation"), `${L("lebar", "width")} ${nf(bf + 2 * o.ws, 2)} m × ${nf(dEx, 2)} m`, Vex, "m³")
    mto.add("earth", L("Urugan kembali dipadatkan", "Compacted backfill"), "", Math.max(Vex - below, 0), "m³", { tag: "fill" })
    if (Rr.pad) { const pd = Rr.pad, n = I.nCol || 0, q = layerLen(planPoly("rect", pd.B, pd.B), "x", pd.bars.s / 1000, cF, hk(pd.bars.db))
      mto.add("conc", `${L("Pad kolom atap", "Roof-column pads")} ${fc}`, `${nf(pd.B, 2)} × ${nf(pd.B, 2)} × ${nf(pd.t, 2)} m × ${n}`, pd.B * pd.B * pd.t * n, "m³", { n })
      mto.add("rebar", `${L("Tulangan pad kolom", "Column pad bars")} D${pd.bars.db}`, `${pd.bars.txt} ${L("dua arah", "both ways")} × ${n}`, barKgM(pd.bars.db) * 2 * q.len * n, "kg", { db: pd.bars.db }) }
  } else {
    const Ds = Rr.Ds, t = I.sh, A = Math.PI / 4 * Ds * Ds, P = Math.PI * Ds, nm = piled ? L("pelat di atas tiang", "slab on piles") : L("pelat", "slab")
    mto.add("conc", `${piled ? L("Pelat di atas tiang", "Slab on piles") : L("Pelat penuh", "Full slab")} ${fc}`, `Ø${nf(Ds, 2)} × ${nf(t, 2)} m`, A * t, "m³")
    mto.add("lean", `${L("Lantai kerja", "Lean concrete")} ${nf(o.lean * 1000, 0)} mm`, L("melebar 100 mm tiap sisi", "100 mm wider each side"), offArea(A, P, 0.1) * o.lean, "m³")
    mto.add("form", L("Bekisting tepi pelat", "Slab edge formwork"), "", P * t, "m²")
    slabBars(Ds, t, Rr.bot, Rr.top, nm)
    const Vex = offArea(A, P, o.ws) * (t + o.lean)
    mto.add("earth", L("Galian tanah", "Excavation"), `${L("kedalaman", "depth")} ${nf(t + o.lean, 2)} m`, Vex, "m³")
    mto.add("earth", L("Urugan kembali dipadatkan", "Compacted backfill"), "", Math.max(Vex - A * t - offArea(A, P, 0.1) * o.lean, 0), "m³", { tag: "fill" })
    if (piled) pileMto(mto, pileOf(I), Rr.n)
  }
  mto.notes.push(MTO_NOTE(), L("Tangki: material shell, pelat dasar tangki dan baut angkur tangki tidak termasuk (lingkup mekanikal).", "Tank: shell, tank bottom plates and tank anchor bolts are excluded (mechanical scope)."))
  return mto
}
