// Saran perbaikan modul Gedung Control Room. Bila ada pemeriksaan gagal, modul dijalankan ulang dengan "tuas" per kelompok elemen
// (pelat: tebal/diameter; balok: tinggi/lebar; kolom: tulangan/ukuran/sengkang/sloof; atap: profil rafter & gording; sistem: SRPMK;
// pondasi: ukuran otomatis). Langkah bersama: tiap iterasi SEMUA kelompok yang masih gagal dinaikkan satu langkah lalu dihitung ulang sekali
// (jumlah hitungan ≈ langkah terbanyak, bukan jumlah semua langkah). Hasil: opsi gabungan (semua perbaikan) + opsi per kelompok, diurutkan
// lulus dulu lalu biaya material relatif (beton + tulangan + baja).
import { L, nf } from "./core.js"
import { HSEC, hName, secOf, props } from "./pipesup.js"
import { CSEC, cName } from "./gedung.js"
import { evalRun } from "./saran.js"
import { mtoKey } from "./mto.js"

const tick = () => new Promise((r) => setTimeout(r, 0))
const WF = Object.keys(HSEC).filter((k) => k.startsWith("WF")).sort((a, b) => props(secOf(a)).w - props(secOf(b)).w)
const CS = Object.keys(CSEC).sort((a, b) => { const A = CSEC[a], B = CSEC[b]; return (A[0] + 2 * A[1] + 2 * A[2]) * A[3] - (B[0] + 2 * B[1] + 2 * B[2]) * B[3] })
const BARS = [10, 13, 16, 19, 22, 25, 29, 32]
const nextBar = (d) => BARS.find((b) => b > d) || d

// kelompok pemeriksaan → kunci
const GROUPS = () => [
  { id: "sys", re: /Sistem penahan|seismic force-resisting/i, nm: L("Sistem penahan gempa", "Seismic system") },
  { id: "slab", re: /Pelat lantai|Floor slab/i, nm: L("Pelat lantai S1", "Floor slab S1") },
  { id: "b1", re: /Balok lantai B1|Floor beam B1/i, nm: L("Balok B1 (arah Y)", "Beam B1 (Y dir.)") },
  { id: "b2", re: /Balok lantai B2|Floor beam B2/i, nm: L("Balok B2 (arah X)", "Beam B2 (X dir.)") },
  { id: "rb", re: /Balok ring|Ring beam/i, nm: L("Balok ring RB", "Ring beam RB") },
  { id: "tb", re: /Sloof|Tie beam/i, nm: L("Sloof TB", "Tie beam TB") },
  { id: "col", re: /^(Kolom|Column) (?!stub)/i, nm: L("Kolom K1", "Column K1") },
  { id: "drift", re: /Simpangan|drift/i, nm: L("Simpangan antar tingkat", "Storey drift") },
  { id: "raf", re: /rafter/i, nm: L("Rafter & king post", "Rafter & king post") },
  { id: "pur", re: /Gording|Purlin/i, nm: L("Gording & trekstang", "Purlins & sag rods") },
  { id: "fd", re: /footing|Geoteknik|Geotechnical|pedestal|stub|pile cap|Tiang|Pile/i, nm: L("Pondasi F1", "Footing F1") },
]
const groupOf = (c) => { const g = GROUPS().find((x) => x.re.test(c.grp)); return g ? g.id : "other" }

// penyebab (teks penjelas) per pemeriksaan gagal
const WHY = () => [
  [/Sistem penahan|seismic force-resisting/i, /./, L("Di KDS D–F rangka beton pemikul momen wajib SRPMK (SNI 1726 Tabel 12): R 8, Ω0 3, Cd 5,5 dengan detail sendi plastis.", "In SDC D–F an RC moment frame must be an SMF (SNI 1726 Table 12): R 8, Ω0 3, Cd 5.5 with plastic-hinge detailing.")],
  [/Pelat/i, /Tebal pelat|thickness/i, L("Tebal minimum pelat dua arah (SNI 2847 §8.3.1.2) untuk ℓn & β panel terbesar tidak terpenuhi: pertebal pelat atau perkecil bentang (tambah as / balok anak).", "Minimum two-way slab thickness (SNI 2847 §8.3.1.2) for the largest ℓn & β is not met: thicken the slab or shorten the span (extra grid line / secondary beam).")],
  [/Pelat/i, /Geser|shear/i, L("Geser satu arah di muka balok — termasuk beban tapak panel di dekat tepi — melebihi φVc: pertebal pelat; peralatan berat lebih baik diletakkan rapat as balok.", "One-way shear at the beam face — including panel footprint loads near the edge — exceeds φVc: thicken the slab; heavy equipment is better placed against a beam line.")],
  [/Pelat/i, /./, L("Momen pelat (beban merata + momen lokal tapak peralatan) melebihi kapasitas tulangan pada jarak terkecil: pakai D13 atau pertebal pelat (d naik). Momen lokal tapak turun bila panel diletakkan rapat as balok.", "Slab moment (uniform + local equipment footprint moment) exceeds the bar capacity at the minimum spacing: use D13 or a thicker slab (larger d). Local footprint moments drop when panels sit against a beam line.")],
  [/Balok|beam|Sloof/i, /Ve|Geser|shear|Vs/i, L("Geser kapasitas SRPMK Ve = (Mpr,a + Mpr,b)/ℓn + Vg dengan Vc = 0 melebihi φVs maksimum: perlebar/pertinggi balok (Vs,maks = 0,66√fc'·b·d) atau sengkang lebih besar.", "SMF capacity shear Ve = (Mpr,a + Mpr,b)/ℓn + Vg with Vc = 0 exceeds the maximum φVs: widen/deepen the beam (Vs,max = 0.66√fc'·b·d) or larger stirrups.")],
  [/Balok|beam|Sloof/i, /Lendutan|deflection|Δ/i, L("Lendutan jangka panjang melebihi batas (ℓ/480 bila menumpu dinding / ℓ/360 hidup): pertinggi balok — kekakuan ≈ h³.", "Long-term deflection exceeds the limit (ℓ/480 supporting walls / ℓ/360 live): deepen the beam — stiffness ≈ h³.")],
  [/Balok|beam|Sloof/i, /Torsi|torsion/i, L("Torsi kompatibilitas balok tepi (dari pelat & peralatan) melebihi batas penampang: perlebar dan/atau pertinggi balok tepi.", "Compatibility torsion in the edge beam (from slab & equipment) exceeds the section limit: widen and/or deepen the edge beam.")],
  [/Balok|beam|Sloof/i, /./, L("Momen balok (gravitasi + peralatan + gempa ρ·QE) melebihi φMn atau batas regangan/tulangan maksimum: pertinggi balok (paling efektif, lengan momen naik) atau perlebar.", "Beam moment (gravity + equipment + seismic ρ·QE) exceeds φMn or the strain/maximum-steel limit: deepen the beam (most effective, larger lever arm) or widen it.")],
  [/Kolom|Column/i, /Kolom kuat|Strong column/i, L("Kolom kuat–balok lemah ΣMnc ≥ 1,2ΣMnb (termasuk tulangan pelat dalam lebar efektif): tambah tulangan kolom atau perbesar kolom — jangan memperbesar balok berlebihan karena ΣMnb ikut naik.", "Strong column–weak beam ΣMnc ≥ 1.2ΣMnb (including slab bars within the effective width): add column bars or enlarge the column — do not oversize beams, which raises ΣMnb.")],
  [/Kolom|Column/i, /kolom pendek|short column/i, L("Kolom pendek di bawah lantai (ℓu kecil antara sloof dan balok lantai) menarik geser kapasitas besar: turunkan sloof (dTB) agar ℓu lebih panjang, perbesar kolom, atau sengkang lebih besar.", "The short column below the floor (small ℓu between tie beam and floor beam) attracts a large capacity shear: lower the tie beam (dTB) to lengthen ℓu, enlarge the column, or use larger ties.")],
  [/Kolom|Column/i, /Ash|Kekangan|confinement|Spasi sengkang|hoop spacing|hx/i, L("Tulangan kekangan/sengkang di daerah sendi plastis kurang: diameter sengkang lebih besar (D13) atau kaki pengikat silang tambahan.", "Confinement/hoop steel in the plastic-hinge zone is insufficient: larger hoops (D13) or extra crossties.")],
  [/Kolom|Column/i, /Interaksi|interaction/i, L("Gaya aksial + momen biaksial melebihi diagram interaksi kolom: tambah tulangan (ρ praktis ≤ 3 %) atau perbesar kolom.", "Axial force + biaxial moment exceed the column interaction diagram: add bars (practical ρ ≤ 3 %) or enlarge the column.")],
  [/Kolom|Column/i, /./, L("Syarat dimensi/joint kolom SRPMK (dimensi ≥ 20db tulangan balok, kait di joint tepi, rasio sisi) tidak terpenuhi: perbesar kolom.", "SMF column dimension/joint requirements (≥ 20db of beam bars, hooks at exterior joints, aspect ratio) are not met: enlarge the column.")],
  [/Simpangan|drift/i, /./, L("Simpangan antar tingkat Cd·δe/Ie melebihi Δa/ρ (kategori risiko IV: 0,010hsx): perbesar kolom (kekakuan ≈ b·h³) dan/atau balok.", "Storey drift Cd·δe/Ie exceeds Δa/ρ (risk category IV: 0.010hsx): enlarge the columns (stiffness ≈ b·h³) and/or beams.")],
  [/rafter/i, /./, L("Rafter: interaksi H1-1 (momen negatif di kolom, flens bawah tekan dengan Lb = jarak fly brace) melebihi 1: profil WF lebih besar atau fly brace lebih rapat.", "Rafter: H1-1 interaction (negative moment at the column, bottom flange in compression with Lb = fly-brace spacing) exceeds 1: larger WF or closer fly braces.")],
  [/Gording|Purlin/i, /./, L("Gording: lentur biaksial akibat angin isap/tekan & berat melebihi kapasitas, atau lendutan: profil C lebih besar, jarak gording lebih kecil, atau trekstang tambahan.", "Purlin: biaxial bending from wind suction/pressure & self-weight exceeds capacity, or deflection: larger C section, closer purlins, or extra sag rods.")],
  [/footing|Geoteknik|Geotechnical|pedestal|stub|pile cap/i, /./, L("Pondasi F1 (satu tipe untuk semua kolom) kurang untuk kolom & kombinasi kritis: pakai ukuran otomatis dari beban & qa, perbesar/pertebal telapak, atau perdalam Df.", "Footing F1 (one type for all columns) is insufficient for the critical column & combination: use automatic sizing from loads & qa, enlarge/thicken the footing, or deepen Df.")],
]
export const gedungWhy = (c) => { const w = WHY().find(([g, i]) => g.test(c.grp) && i.test(c.item)); return w ? w[2] : "" }
export const gedungHint = () => L("menghitung ulang variasi pelat, balok, kolom, sloof, profil atap & pondasi", "re-runs variations of slab, beams, columns, tie beam, roof sections & footing")

// satu langkah tuas untuk kelompok g, dari keadaan s & pemeriksaan gagal kelompok itu. null = tuas habis.
function bump(g, s, bad) {
  const has = (re) => bad.some((c) => re.test(c.item))
  switch (g) {
    case "sys": return s.sys !== "smf" ? { sys: "smf" } : null
    case "slab":
      if (has(/Lentur|flexure|φMn|As,min|Jarak/i) && !has(/Tebal|thickness|Geser|shear/i) && s.dbS < 13) return { dbS: 13 }
      return s.ts < 250 ? { ts: s.ts + 10 } : null
    case "b1": case "b2": case "rb": case "tb": {
      const kb = { b1: "b1b", b2: "b2b", rb: "rbb", tb: "tbb" }[g], kh = { b1: "b1h", b2: "b2h", rb: "rbh", tb: "tbh" }[g]
      if (has(/Geser|shear|Vs|Torsi|torsion/i) && s[kh] / s[kb] >= 1.6 && s[kb] < 500) return { [kb]: s[kb] + 50 }
      if (s[kh] < 900) return { [kh]: s[kh] + 50, ...(s[kh] + 50 > 2.5 * s[kb] ? { [kb]: s[kb] + 50 } : {}) }
      return s[kb] < 600 ? { [kb]: s[kb] + 50 } : null
    }
    case "col": {
      const ag = s.cB * s.cH, rho = s.nbC * Math.PI / 4 * s.dbC ** 2 / ag
      if (has(/kolom pendek|short column/i) && s.dTB < 1.5 - 1e-9) return { dTB: +(s.dTB + 0.25).toFixed(2) }
      if (has(/Ash|Kekangan|confinement|Spasi sengkang|hoop spacing/i) && s.dsC < 13) return { dsC: 13 }
      if (has(/Kolom kuat|Strong column|Interaksi|interaction|ρ ≥/i) && rho < 0.025) return s.nbC < 16 ? { nbC: s.nbC + 4 } : { dbC: nextBar(s.dbC) }
      return s.cB < 900 ? { cB: s.cB + 50, cH: s.cH + 50 } : null
    }
    case "drift": return s.cB < 900 ? { cB: s.cB + 50, cH: s.cH + 50 } : null
    case "raf": { const i = WF.indexOf(s.rafSec); return i >= 0 && i < WF.length - 1 ? { rafSec: WF[i + 1] } : s.fly > 1.2 ? { fly: +(s.fly - 0.6).toFixed(1) } : null }
    case "pur": {
      const i = CS.indexOf(s.pur)
      if (i >= 0 && i < CS.length - 1) return { pur: CS[i + 1] }
      if (s.nSag < 2) return { nSag: s.nSag + 1 }
      return s.pSp > 0.8 ? { pSp: +(s.pSp - 0.1).toFixed(2) } : null
    }
    case "fd":
      if (s.fdType !== "deep" && s.fSize === "manual") return { fSize: "auto" }
      if (s.fdType !== "deep" && s.fSize === "auto") return s.Df < 3 ? { Df: +(s.Df + 0.25).toFixed(2) } : null
      return null
    default: return null
  }
}
const KEYS = { sys: ["sys"], slab: ["ts", "dbS"], b1: ["b1b", "b1h"], b2: ["b2b", "b2h"], rb: ["rbb", "rbh"], tb: ["tbb", "tbh"], col: ["cB", "cH", "nbC", "dbC", "dsC", "dTB"], drift: ["cB", "cH"], raf: ["rafSec", "fly"], pur: ["pur", "nSag", "pSp"], fd: ["fSize", "Df"] }

// baris perubahan (lama → baru)
function chRows(s0, ch) {
  const rows = [], has = (k) => k in ch && ch[k] !== s0[k], mm = (a, b) => `${a}×${b}`
  if (has("sys")) rows.push([L("Sistem", "System"), `${s0.sys.toUpperCase()} → ${ch.sys.toUpperCase()}`])
  if (has("ts")) rows.push([L("Tebal pelat", "Slab thickness"), `${s0.ts} → ${ch.ts} mm`])
  if (has("dbS")) rows.push([L("Tulangan pelat", "Slab bars"), `D${s0.dbS} → D${ch.dbS}`])
  for (const [kb, kh, nm] of [["b1b", "b1h", "B1"], ["b2b", "b2h", "B2"], ["rbb", "rbh", L("Balok ring", "Ring beam")], ["tbb", "tbh", L("Sloof", "Tie beam")]]) if (has(kb) || has(kh)) rows.push([nm, `${mm(s0[kb], s0[kh])} → ${mm(ch[kb] ?? s0[kb], ch[kh] ?? s0[kh])} mm`])
  if (has("cB") || has("cH")) rows.push([L("Kolom K1", "Column K1"), `${mm(s0.cB, s0.cH)} → ${mm(ch.cB ?? s0.cB, ch.cH ?? s0.cH)} mm`])
  if (has("nbC") || has("dbC")) rows.push([L("Tulangan kolom", "Column bars"), `${s0.nbC} D${s0.dbC} → ${ch.nbC ?? s0.nbC} D${ch.dbC ?? s0.dbC}`])
  if (has("dsC")) rows.push([L("Sengkang kolom", "Column hoops"), `D${s0.dsC} → D${ch.dsC}`])
  if (has("dTB")) rows.push([L("Puncak sloof di bawah tanah dTB", "Tie-beam top below grade dTB"), `${nf(s0.dTB, 2)} → ${nf(ch.dTB, 2)} m`])
  if (has("rafSec")) rows.push([L("Rafter", "Rafter"), `${hName(s0.rafSec)} → ${hName(ch.rafSec)}`])
  if (has("fly")) rows.push([L("Jarak fly brace", "Fly-brace spacing"), `${nf(s0.fly, 1)} → ${nf(ch.fly, 1)} m`])
  if (has("pur")) rows.push([L("Gording", "Purlin"), `${cName(s0.pur)} → ${cName(ch.pur)}`])
  if (has("nSag")) rows.push([L("Baris trekstang", "Sag-rod rows"), `${s0.nSag} → ${ch.nSag}`])
  if (has("pSp")) rows.push([L("Jarak gording", "Purlin spacing"), `${nf(s0.pSp, 2)} → ${nf(ch.pSp, 2)} m`])
  if (has("fSize")) rows.push([L("Ukuran telapak", "Footing size"), L("manual → otomatis", "manual → automatic")])
  if (has("Df")) rows.push([L("Kedalaman telapak Df", "Footing depth Df"), `${nf(s0.Df, 2)} → ${nf(ch.Df, 2)} m`])
  return rows
}
// biaya relatif material (indeks): beton 1 m³ ≈ 75 kg baja tulangan ≈ 60 kg baja profil
const costOf = (r) => { const k = mtoKey(r.out.mto); return { conc: k.conc, rebar: k.rebar, steel: k.steel, idx: k.conc * 75 + k.rebar + k.steel * 1.25 } }

export async function gedungSuggest(s0, ctx, run, onProg = () => {}) {
  let n = 0
  const ev = async (ch) => { n++; onProg(n); await tick(); return evalRun(run, { ...s0, ...ch }, ctx) }
  const base = evalRun(run, s0, ctx), c0 = costOf(base)
  const causes = base.bad.map((c) => ({ item: c.item, ur: c.ur, note: c.note, why: gedungWhy(c) }))
  if (base.ok) return { base, causes, options: [], runs: 0 }
  const failG = [...new Set(base.bad.map(groupOf))]
  // langkah bersama: semua kelompok yang masih gagal naik satu langkah per hitungan
  let cur = {}, r = base, stuck = new Set()
  const hist = []
  for (let it = 0; it < 14 && !r.ok; it++) {
    const byG = new Map(); r.bad.forEach((c) => { const g = groupOf(c); if (!byG.has(g)) byG.set(g, []); byG.get(g).push(c) })
    let step = {}
    byG.forEach((bad, g) => { if (stuck.has(g)) return; const b = bump(g, { ...s0, ...cur, ...step }, bad); if (b) Object.assign(step, b); else stuck.add(g) })
    if (!Object.keys(step).length) break
    cur = { ...cur, ...step }; r = await ev(cur); hist.push({ ch: { ...cur }, r })
  }
  const options = []
  const opt = (id, title, why, ch, rr, partial) => { const c = costOf(rr); options.push({ id, title, why, changes: ch, rows: chRows(s0, ch), ok: rr.ok, nBad: rr.nBad, urMax: rr.urMax, kg: rr.kg, dKg: rr.kg - base.kg, cost: c, partial: !!partial, bad: rr.bad.map((c) => c.item),
    costTxt: `${L("beton", "concrete")} ${nf(c.conc, 1)} m³ (${c.conc - c0.conc >= 0 ? "+" : ""}${nf(c.conc - c0.conc, 1)}) · ${L("tulangan", "rebar")} ${nf(c.rebar, 0)} kg (${c.rebar - c0.rebar >= 0 ? "+" : ""}${nf(c.rebar - c0.rebar, 0)}) · ${L("baja", "steel")} ${nf(c.steel, 0)} kg` }) }
  if (hist.length) {
    const fin = hist[hist.length - 1]
    opt("all", fin.r.ok ? L("Perbaiki semua kelompok sekaligus", "Fix all groups at once") : L("Perbaikan gabungan (belum lulus semua)", "Combined fix (not all passing yet)"),
      fin.r.ok ? L(`Langkah terkecil per kelompok yang gagal (${failG.length} kelompok), dihitung ulang bersama hingga semua pemeriksaan memenuhi.`, `Smallest steps per failing group (${failG.length} groups), re-computed together until every check passes.`)
        : L("Tuas otomatis sudah di batas praktis untuk sebagian kelompok — lihat penyebab di atas (mis. bentang terlalu besar: tambah as).", "Automatic levers hit practical limits for some groups — see the causes above (e.g. span too long: add a grid line)."), fin.ch, fin.r, !fin.r.ok)
    // opsi per kelompok: tuas kelompok itu saja (nilai dari langkah bersama)
    if (failG.length > 1) for (const g of failG) {
      const ks = KEYS[g]; if (!ks) continue
      const ch = Object.fromEntries(Object.entries(fin.ch).filter(([k]) => ks.includes(k))); if (!Object.keys(ch).length) continue
      const rr = await ev(ch), nm = (GROUPS().find((x) => x.id === g) || {}).nm || g
      opt(g, L(`Hanya ${nm}`, `${nm} only`), rr.ok ? L("Cukup sendiri — kelompok lain ikut memenuhi.", "Enough alone — the other groups pass too.") : L("Memperbaiki kelompok ini saja; kelompok lain masih perlu diperbaiki.", "Fixes this group only; other groups still need fixing."), ch, rr, !rr.ok)
    }
  }
  // alternatif kolom: perbesar penampang (bukan tambah tulangan) bila langkah bersama memakai tulangan
  if (failG.includes("col") || failG.includes("drift")) {
    let ch = null, rr = null
    for (let c = s0.cB + 50; c <= Math.min(s0.cB + 300, 900); c += 50) { const t = { cB: c, cH: Math.max(s0.cH, c - s0.cB + s0.cH) }; const x = await ev({ ...Object.fromEntries(Object.entries(hist.length ? hist[hist.length - 1].ch : {}).filter(([k]) => !KEYS.col.includes(k))), ...t }); if (x.ok) { ch = { ...Object.fromEntries(Object.entries(hist.length ? hist[hist.length - 1].ch : {}).filter(([k]) => !KEYS.col.includes(k))), ...t }; rr = x; break } }
    if (ch && !options.some((o) => o.ok && JSON.stringify(o.changes) === JSON.stringify(ch))) opt("colsize", L("Kolom lebih besar (tulangan awal tetap)", "Larger columns (starting bars kept)"), L("Alternatif: penampang kolom diperbesar alih-alih menambah tulangan — kekakuan (simpangan) & geser ikut naik, beton bertambah.", "Alternative: enlarge the column section instead of adding bars — stiffness (drift) & shear improve, more concrete."), ch, rr)
  }
  options.sort((a, b) => (b.ok - a.ok) || (a.partial - b.partial) || (a.cost.idx - b.cost.idx))
  const best = options.find((o) => o.ok)
  if (best) best.best = true
  return { base, causes, options, runs: n, sortTxt: L("Opsi diurutkan: lulus semua dulu, lalu biaya material relatif (beton + tulangan + baja).", "Options sorted: all-pass first, then relative material cost (concrete + rebar + steel)."),
    notes: [L("Di luar pencarian otomatis: menambah as / balok anak untuk memperpendek bentang, memindah peralatan berat ke dekat as balok, atau mutu beton lebih tinggi. Beban, data tanah, gempa & angin mengikuti data proyek — tidak diubah oleh saran.", "Outside the automatic search: add grid lines / secondary beams to shorten spans, move heavy equipment next to beam lines, or a higher concrete grade. Loads, soil, seismic & wind data follow the project — not changed by the suggestions.")] }
}
