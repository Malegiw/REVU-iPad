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
import { effPile } from "./deep.js"

const tick = () => new Promise((r) => setTimeout(r, 0))
const WF = Object.keys(HSEC).filter((k) => k.startsWith("WF")).sort((a, b) => props(secOf(a)).w - props(secOf(b)).w)
const CS = Object.keys(CSEC).sort((a, b) => { const A = CSEC[a], B = CSEC[b]; return (A[0] + 2 * A[1] + 2 * A[2]) * A[3] - (B[0] + 2 * B[1] + 2 * B[2]) * B[3] })
const BARS = [10, 13, 16, 19, 22, 25, 29, 32]
const nextBar = (d) => BARS.find((b) => b > d) || d

// kelompok pemeriksaan → kunci
const GROUPS = () => [
  { id: "sys", re: /Sistem penahan|seismic force-resisting/i, nm: L("Sistem penahan gempa", "Seismic system") },
  { id: "slab", re: /Pelat lantai|Floor slab/i, nm: L("Pelat lantai S1", "Floor slab S1") },
  { id: "bp", re: /dudukan panel|Panel support beam/i, nm: L("Balok dudukan panel BP", "Panel support beam BP") },
  { id: "void", re: /Void kabel|Cable void/i, nm: L("Void kabel", "Cable voids") },
  { id: "b1", re: /Balok lantai B1|Floor beam B1/i, nm: L("Balok B1 (arah Y)", "Beam B1 (Y dir.)") },
  { id: "b2", re: /Balok lantai B2|Floor beam B2/i, nm: L("Balok B2 (arah X)", "Beam B2 (X dir.)") },
  { id: "rb", re: /Balok ring|Ring beam/i, nm: L("Balok ring RB", "Ring beam RB") },
  { id: "tb", re: /Sloof|Tie beam/i, nm: L("Sloof TB", "Tie beam TB") },
  { id: "col", re: /^(Kolom|Column) (?!stub)/i, nm: L("Kolom K1", "Column K1") },
  { id: "drift", re: /Simpangan|drift/i, nm: L("Simpangan antar tingkat", "Storey drift") },
  { id: "raf", re: /rafter/i, nm: L("Rafter & king post", "Rafter & king post") },
  { id: "pur", re: /Gording|Purlin/i, nm: L("Gording & trekstang", "Purlins & sag rods") },
  { id: "stair", re: /Tangga|Stairs/i, nm: L("Tangga & bordes", "Stairs & landings") },
  { id: "fd", re: /footing|Geoteknik|Geotechnical|pedestal|stub|pile cap|Tiang|Pile|Penurunan|Settlement/i, nm: L("Pondasi F1", "Footing F1") },
]
const groupOf = (c) => { const g = GROUPS().find((x) => x.re.test(c.grp)); return g ? g.id : "other" }

// penyebab (teks penjelas) per pemeriksaan gagal
const WHY = () => [
  [/Sistem penahan|seismic force-resisting/i, /./, L("Di KDS D–F rangka beton pemikul momen wajib SRPMK (SNI 1726 Tabel 12): R 8, Ω0 3, Cd 5,5 dengan detail sendi plastis.", "In SDC D–F an RC moment frame must be an SMF (SNI 1726 Table 12): R 8, Ω0 3, Cd 5.5 with plastic-hinge detailing.")],
  [/Pelat/i, /Tebal pelat|thickness/i, L("Tebal minimum pelat dua arah (SNI 2847 §8.3.1.2) untuk ℓn & β panel terbesar tidak terpenuhi: pertebal pelat atau perkecil bentang (tambah as / balok anak).", "Minimum two-way slab thickness (SNI 2847 §8.3.1.2) for the largest ℓn & β is not met: thicken the slab or shorten the span (extra grid line / secondary beam).")],
  [/Pelat/i, /Geser|shear/i, L("Geser satu arah di muka balok — termasuk beban tapak panel di dekat tepi — melebihi φVc: pertebal pelat; peralatan berat lebih baik diletakkan rapat as balok.", "One-way shear at the beam face — including panel footprint loads near the edge — exceeds φVc: thicken the slab; heavy equipment is better placed against a beam line.")],
  [/Pelat/i, /./, L("Momen pelat (beban merata + momen lokal tapak peralatan) melebihi kapasitas tulangan pada jarak terkecil: pakai D13 atau pertebal pelat (d naik). Momen lokal tapak turun bila panel diletakkan rapat as balok.", "Slab moment (uniform + local equipment footprint moment) exceeds the bar capacity at the minimum spacing: use D13 or a thicker slab (larger d). Local footprint moments drop when panels sit against a beam line.")],
  [/dudukan panel|Panel support beam/i, /Lendutan|deflection/i, L("Lendutan balok dudukan BP (tumpuan sederhana, menumpu pelat tributari + ½ panel) melebihi ℓ/480: pertinggi BP — kekakuan ≈ h³ — atau letakkan panel rapat as balok induk sehingga satu sisinya duduk di balok induk.", "BP support beam deflection (simply supported, carrying tributary slab + ½ panel) exceeds ℓ/480: deepen the BP — stiffness ≈ h³ — or place the panel against a main-beam line so one side sits on the main beam.")],
  [/dudukan panel|Panel support beam/i, /./, L("Momen/geser balok dudukan BP (pelat tributari + ½ berat panel, tumpuan sederhana) melebihi kapasitas: pertinggi BP (paling efektif) atau perlebar.", "BP support beam moment/shear (tributary slab + ½ panel weight, simply supported) exceeds capacity: deepen the BP (most effective) or widen it.")],
  [/Void kabel|Cable void/i, /Lebar|width/i, L("Void di antara dua BP terlalu sempit karena panel dangkal: perkecil lebar BP, letakkan panel rapat balok induk, atau pakai kotak kabel / trench untuk panel ini (hapus centang Void).", "The void between two BPs is too narrow because the panel is shallow: reduce the BP width, place the panel against a main beam, or use a cable box / trench for this panel (untick Void).")],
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
  [/Tangga|Stairs/i, /optrede|Riser|antrede|Tread|Blondel/i, L("Ukuran anak tangga di luar batas: optrede ≤ 178 mm dan antrede ≥ 279 mm (IBC 1011.5.2); nyaman bila 2R + T = 600–650 mm.", "Step size outside the limits: riser ≤ 178 mm and tread ≥ 279 mm (IBC 1011.5.2); comfortable when 2R + T = 600–650 mm.")],
  [/Tangga|Stairs/i, /bordes|Landing depth|Lebar tangga|Stair width/i, L("Bordes di depan pintu harus cukup dalam untuk ayunan daun pintu & jalur keluar (≥ 1,12 m, ≥ lebar tangga s/d 1,22 m); lebar tangga ≥ 914 mm dan ≥ pintu + 300 mm.", "The landing at the door must be deep enough for the door swing & egress (≥ 1.12 m, ≥ stair width up to 1.22 m); stair width ≥ 914 mm and ≥ door + 300 mm.")],
  [/Tangga|Stairs/i, /Railing|Guard/i, L("Beda tinggi lantai panggung > 760 mm: pagar pengaman / railing wajib di sisi terbuka tangga & bordes.", "Raised-floor drop > 760 mm: guards / handrails are required on the open sides of stairs & landings.")],
  [/Penurunan|Settlement/i, /kelompok tiang|pile group/i, L("Penurunan kelompok tiang (rakit ekuivalen di 2/3 panjang tiang + konsolidasi lapisan di bawahnya) melebihi izin: perpanjang tiang agar rakit ekuivalen masuk lapisan lebih kaku, atau tambah jumlah tiang.", "Pile group settlement (equivalent raft at 2/3 pile length + consolidation of the layers below) exceeds the allowable: lengthen the piles so the equivalent raft reaches stiffer soil, or add piles.")],
  [/Penurunan|Settlement/i, /./, L("Penurunan jangka panjang telapak (segera + konsolidasi lempung selama umur rencana) melebihi izin: perlebar telapak (tekanan bersih turun), perdalam Df, perbaikan tanah (preloading / PVD), atau pondasi tiang yang menembus lapisan lunak. Telapak yang makin besar mendekati jarak kolom → tegangan saling tumpang tindih; saat itu tiang lebih efektif.", "Long-term footing settlement (immediate + clay consolidation over the design life) exceeds the allowable: widen the footing (lower net pressure), deepen Df, improve the ground (preloading / PVD), or use piles through the soft layer. As footings approach the column spacing their stresses overlap — piles are then more effective.")],
  [/footing|Geoteknik|Geotechnical|pedestal|stub|pile cap/i, /./, L("Pondasi F1 (satu tipe untuk semua kolom) kurang untuk kolom & kombinasi kritis: pakai ukuran otomatis dari beban & qa, perbesar/pertebal telapak, atau perdalam Df.", "Footing F1 (one type for all columns) is insufficient for the critical column & combination: use automatic sizing from loads & qa, enlarge/thicken the footing, or deepen Df.")],
]
export const gedungWhy = (c) => { const w = WHY().find(([g, i]) => g.test(c.grp) && i.test(c.item)); return w ? w[2] : "" }
export const gedungHint = () => L("menghitung ulang variasi pelat, balok, balok dudukan panel, kolom, sloof, profil atap & pondasi (ukuran, kedalaman, tiang)", "re-runs variations of slab, beams, panel support beams, columns, tie beam, roof sections & foundation (size, depth, piles)")

// satu langkah tuas untuk kelompok g, dari keadaan s & pemeriksaan gagal kelompok itu. null = tuas habis.
const PILE_K = ["pk", "pD", "pt", "popen", "pFy", "pfc", "pn", "pdb", "pL", "pmeth", "pfsC", "pfsT", "pfsL", "pyAllow"]
function bump(g, s, bad, r, ctx) {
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
    case "bp":
      if (has(/Geser|shear|Vs/i) && s.bph / s.bpb >= 1.6 && s.bpb < 400) return { bpb: s.bpb + 50 }
      if (s.bph < 900) return { bph: s.bph + 50 }
      return s.bpb < 400 ? { bpb: s.bpb + 50 } : null
    case "void": return has(/Lebar|width/i) && s.bpb > 200 ? { bpb: s.bpb - 50 } : null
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
    case "stair": {
      const ch = {}
      if (has(/optrede|Riser/i) && !(s.stRmax <= 175)) ch.stRmax = 175
      if (has(/antrede|Tread/i) && !(s.stT >= 280)) ch.stT = 280
      if (has(/Lebar tangga|Stair width/i)) ch.stW = Math.max(+s.stW || 0, 1.2)
      if (has(/bordes di pintu|Landing depth/i)) ch.stLd = Math.max(+s.stLd || 0, 1.5)
      if (has(/Railing|Guard/i) && s.rail === false) ch.rail = true
      return Object.keys(ch).some((k) => ch[k] !== s[k]) ? ch : null
    }
    case "fd": {
      const deep = s.fdType === "deep", setl = /Penurunan|Settlement/i, hasS = bad.some((c) => setl.test(c.item)), other = bad.some((c) => !setl.test(c.item))
      if (!deep && s.fSize === "manual") return { fSize: "auto" }
      if (!deep && other) return s.Df < 3 ? { Df: +(s.Df + 0.25).toFixed(2) } : null
      if (!deep && hasS) {
        // perlebar telapak (fMin) selama jarak bersih antar telapak ≥ 0,5 m; lalu pindah ke tiang
        const fo = r && r.out && r.out.out, m = fo && fo.res ? fo.res[0].m : null, b = fo && fo.bld
        const B = m ? Math.max(m.B, m.L) : Math.max(+s.fMin || 0, 1), cap = b ? Math.min(...b.sx, ...b.sy) - 0.5 : 4
        const nb = Math.ceil((Math.max(B, +s.fMin || 0) + 0.5) * 4 - 1e-6) / 4
        if (nb <= cap + 1e-9) return { fMin: nb }
        return ctx && ctx.soil ? { fdType: "deep", fMin: 0 } : null
      }
      if (deep && hasS) {
        const p = effPile(s, ctx), Lp = +p.pL || 0
        if (Lp + 3 > 40) return null
        return s.pSrc === "own" || !(ctx && ctx.pile) ? { pL: Lp + 3 } : { pSrc: "own", ...Object.fromEntries(PILE_K.map((k) => [k, p[k]])), pL: Lp + 3 }
      }
      return null
    }
    default: return null
  }
}
const KEYS = { sys: ["sys"], slab: ["ts", "dbS"], bp: ["bpb", "bph"], void: ["bpb"], b1: ["b1b", "b1h"], b2: ["b2b", "b2h"], rb: ["rbb", "rbh"], tb: ["tbb", "tbh"], col: ["cB", "cH", "nbC", "dbC", "dsC", "dTB"], drift: ["cB", "cH"], raf: ["rafSec", "fly"], pur: ["pur", "nSag", "pSp"], stair: ["stRmax", "stT", "stW", "stLd", "rail"], fd: ["fSize", "Df", "fMin", "fdType", "pSrc", ...PILE_K] }

// baris perubahan (lama → baru)
function chRows(s0, ch, ctx) {
  const rows = [], has = (k) => k in ch && ch[k] !== s0[k], mm = (a, b) => `${a}×${b}`
  if (has("sys")) rows.push([L("Sistem", "System"), `${s0.sys.toUpperCase()} → ${ch.sys.toUpperCase()}`])
  if (has("ts")) rows.push([L("Tebal pelat", "Slab thickness"), `${s0.ts} → ${ch.ts} mm`])
  if (has("dbS")) rows.push([L("Tulangan pelat", "Slab bars"), `D${s0.dbS} → D${ch.dbS}`])
  for (const [kb, kh, nm] of [["b1b", "b1h", "B1"], ["b2b", "b2h", "B2"], ["rbb", "rbh", L("Balok ring", "Ring beam")], ["tbb", "tbh", L("Sloof", "Tie beam")]]) if (has(kb) || has(kh)) rows.push([nm, `${mm(s0[kb], s0[kh])} → ${mm(ch[kb] ?? s0[kb], ch[kh] ?? s0[kh])} mm`])
  if (has("bpb") || has("bph")) rows.push([L("Balok dudukan panel BP", "Panel support beam BP"), `${mm(s0.bpb, s0.bph)} → ${mm(ch.bpb ?? s0.bpb, ch.bph ?? s0.bph)} mm`])
  if (has("cB") || has("cH")) rows.push([L("Kolom K1", "Column K1"), `${mm(s0.cB, s0.cH)} → ${mm(ch.cB ?? s0.cB, ch.cH ?? s0.cH)} mm`])
  if (has("nbC") || has("dbC")) rows.push([L("Tulangan kolom", "Column bars"), `${s0.nbC} D${s0.dbC} → ${ch.nbC ?? s0.nbC} D${ch.dbC ?? s0.dbC}`])
  if (has("dsC")) rows.push([L("Sengkang kolom", "Column hoops"), `D${s0.dsC} → D${ch.dsC}`])
  if (has("dTB")) rows.push([L("Puncak sloof di bawah tanah dTB", "Tie-beam top below grade dTB"), `${nf(s0.dTB, 2)} → ${nf(ch.dTB, 2)} m`])
  if (has("rafSec")) rows.push([L("Rafter", "Rafter"), `${hName(s0.rafSec)} → ${hName(ch.rafSec)}`])
  if (has("fly")) rows.push([L("Jarak fly brace", "Fly-brace spacing"), `${nf(s0.fly, 1)} → ${nf(ch.fly, 1)} m`])
  if (has("pur")) rows.push([L("Gording", "Purlin"), `${cName(s0.pur)} → ${cName(ch.pur)}`])
  if (has("nSag")) rows.push([L("Baris trekstang", "Sag-rod rows"), `${s0.nSag} → ${ch.nSag}`])
  if (has("pSp")) rows.push([L("Jarak gording", "Purlin spacing"), `${nf(s0.pSp, 2)} → ${nf(ch.pSp, 2)} m`])
  if (has("stRmax")) rows.push([L("Optrede maksimum", "Maximum riser"), `${nf(s0.stRmax, 0)} → ${nf(ch.stRmax, 0)} mm`])
  if (has("stT")) rows.push([L("Antrede", "Tread"), `${nf(s0.stT, 0)} → ${nf(ch.stT, 0)} mm`])
  if (has("stW")) rows.push([L("Lebar tangga minimum", "Minimum stair width"), `${nf(s0.stW, 2)} → ${nf(ch.stW, 2)} m`])
  if (has("stLd")) rows.push([L("Kedalaman bordes", "Landing depth"), `${nf(s0.stLd, 2)} → ${nf(ch.stLd, 2)} m`])
  if (has("rail")) rows.push([L("Railing tangga & bordes", "Stair & landing railing"), L("tidak → ya", "no → yes")])
  if (has("fSize")) rows.push([L("Ukuran telapak", "Footing size"), L("manual → otomatis", "manual → automatic")])
  if (has("Df")) rows.push([L("Kedalaman telapak Df", "Footing depth Df"), `${nf(s0.Df, 2)} → ${nf(ch.Df, 2)} m`])
  if (has("fMin") && ch.fdType !== "deep") rows.push([L("Lebar telapak minimum", "Minimum footing width"), `${+s0.fMin > 0 ? nf(s0.fMin, 2) + " m" : L("dari beban", "from loads")} → ${nf(ch.fMin, 2)} m`])
  if (has("fdType")) rows.push([L("Tipe pondasi", "Foundation type"), ch.fdType === "deep" ? L("telapak dangkal → tiang (tiang rencana tab Tanah)", "shallow footing → piles (Soil-tab design pile)") : L("tiang → telapak dangkal", "piles → shallow footing")])
  if (has("pSrc")) rows.push([L("Tiang", "Pile"), L("tiang rencana tab Tanah → diatur di modul (jenis & diameter sama)", "Soil-tab design pile → set in module (same type & diameter)")])
  if (has("pL")) { const p0 = effPile({ ...s0, ...(ch.fdType ? { fdType: ch.fdType } : {}) }, ctx); rows.push([L("Panjang tiang Lp", "Pile length Lp"), `${nf(p0.pL, 1)} → ${nf(ch.pL, 1)} m`]) }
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
    byG.forEach((bad, g) => { if (stuck.has(g)) return; const b = bump(g, { ...s0, ...cur, ...step }, bad, r, ctx); if (b) Object.assign(step, b); else stuck.add(g) })
    if (!Object.keys(step).length) break
    cur = { ...cur, ...step }; r = await ev(cur); hist.push({ ch: { ...cur }, r })
  }
  const options = []
  const opt = (id, title, why, ch, rr, partial) => { const c = costOf(rr); options.push({ id, title, why, changes: ch, rows: chRows(s0, ch, ctx), ok: rr.ok, nBad: rr.nBad, urMax: rr.urMax, kg: rr.kg, dKg: rr.kg - base.kg, cost: c, partial: !!partial, bad: rr.bad.map((c) => c.item),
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
  // telapak terlebar yang dicoba sebelum pindah ke tiang (informasi: seberapa dekat ke izin)
  const wide = [...hist].reverse().find((h) => h.ch.fMin > 0 && h.ch.fdType !== "deep")
  if (wide && hist.length && hist[hist.length - 1].ch.fdType === "deep") opt("wide", L(`Telapak diperlebar ${nf(wide.ch.fMin, 2)} m (batas jarak antar telapak)`, `Footing widened to ${nf(wide.ch.fMin, 2)} m (footing clearance limit)`), wide.r.ok ? L("Lulus dengan telapak lebih lebar.", "Passes with a wider footing.") : L("Telapak sudah selebar mungkin (jarak bersih antar telapak ≥ 0,5 m) tetapi penurunan masih melebihi izin — perlu tiang, perbaikan tanah, atau pondasi rakit.", "The footing is as wide as the spacing allows (≥ 0.5 m clear) but settlement still exceeds the limit — piles, ground improvement or a raft are needed."), wide.ch, wide.r, !wide.r.ok)
  // alternatif pondasi: langsung tiang (tiang rencana) bila telapak dangkal gagal penurunan
  if (s0.fdType !== "deep" && ctx.soil && base.bad.some((c) => /Penurunan|Settlement/i.test(c.grp))) {
    const keep = Object.fromEntries(Object.entries(hist.length ? hist[hist.length - 1].ch : {}).filter(([k]) => !KEYS.fd.includes(k)))
    const ch = { ...keep, fdType: "deep" }, rr = await ev(ch)
    if (!options.some((o) => JSON.stringify(o.rows) === JSON.stringify(chRows(s0, ch, ctx)))) opt("piles", L("Pondasi tiang (tiang rencana tab Tanah)", "Pile foundation (Soil-tab design pile)"), rr.ok ? L("Alternatif: tiang menembus lapisan lunak — penurunan kelompok dihitung dengan rakit ekuivalen.", "Alternative: piles through the soft layer — group settlement by the equivalent raft.") : L("Tiang rencana saat ini belum cukup — perpanjang tiang atau ubah tiang rencana di tab Tanah.", "The current design pile is not enough — lengthen it or change the design pile in the Soil tab."), ch, rr, !rr.ok)
  }
  options.sort((a, b) => (b.ok - a.ok) || (a.partial - b.partial) || (a.cost.idx - b.cost.idx))
  const best = options.find((o) => o.ok)
  if (best) best.best = true
  return { base, causes, options, runs: n, sortTxt: L("Opsi diurutkan: lulus semua dulu, lalu biaya material relatif (beton + tulangan + baja).", "Options sorted: all-pass first, then relative material cost (concrete + rebar + steel)."),
    notes: [L("Di luar pencarian otomatis: menambah as / balok anak untuk memperpendek bentang, memindah peralatan berat ke dekat as balok, atau mutu beton lebih tinggi. Beban, data tanah, gempa & angin mengikuti data proyek — tidak diubah oleh saran.", "Outside the automatic search: add grid lines / secondary beams to shorten spans, move heavy equipment next to beam lines, or a higher concrete grade. Loads, soil, seismic & wind data follow the project — not changed by the suggestions.")] }
}
