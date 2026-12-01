// Saran perbaikan desain. Bila ada pemeriksaan yang tidak memenuhi, modul dijalankan ulang untuk variasi masukan ("tuas") dan dicari nilai
// terkecil yang membuat semua pemeriksaan memenuhi. Hasil: penyebab tiap pemeriksaan gagal + daftar opsi (perubahan masukan, hasil, berat baja)
// yang bisa langsung diterapkan. Power pole — tuas: profil pipa tiang & pole (OD sama untuk las CJP), mutu baja, panjang tertanam, tinggi stub,
// dan span kawat. Pencarian berurutan dari profil teringan (katalog pipa ASME B36.10 / API 5L) sehingga opsi pertama yang lulus = paling hemat baja.
import { L, nf } from "./core.js"
import { GRADES } from "./steel.js"
import { mtoKey } from "./mto.js"

export const PIPES = [[168.3, 7.11], [168.3, 10.97], [219.1, 8.18], [219.1, 12.7], [273.1, 9.27], [273.1, 12.7], [323.9, 9.53], [323.9, 12.7], [355.6, 9.53], [355.6, 12.7],
  [406.4, 9.53], [406.4, 12.7], [457, 9.53], [457, 12.7], [508, 9.53], [508, 12.7], [610, 9.53], [610, 12.7]].sort((a, b) => (a[0] - a[1]) * a[1] - (b[0] - b[1]) * b[1])
const NPSN = { 168.3: '6-5/8"', 219.1: '8-5/8"', 273.1: '10-3/4"', 323.9: '12-3/4"', 355.6: '14"', 406.4: '16"', 457: '18"', 508: '20"', 610: '24"' }
export const pipeLab = (D, t) => `${NPSN[D] ? NPSN[D] + " " : ""}Ø${nf(D, 1)} × ${nf(t, 2)} mm`
export const kgm = (D, t) => 7850 * Math.PI * (D - t) * t * 1e-6
const tick = () => new Promise((r) => setTimeout(r, 0))
const round05 = (v) => Math.ceil(v * 2 - 1e-9) / 2

// satu kali hitung: pemeriksaan gagal, UR maks, berat baja (MTO)
export function evalRun(run, s, ctx) {
  const out = run(s, ctx), real = out.checks.filter((c) => !c.info), bad = real.filter((c) => !c.ok)
  const urMax = real.filter((c) => c.mode !== "ge" && c.mode !== "bool" && !/Syarat|requirement/i.test(c.grp)).reduce((a, c) => Math.max(a, isFinite(c.ur) ? c.ur : 99), 0)   // UR kekuatan (tanpa syarat minimum)
  return { out, bad, nBad: bad.length, urMax, ok: !bad.length, kg: out.mto ? mtoKey(out.mto).steel : 0 }
}

// penyebab pemeriksaan gagal (power pole) — teks penjelas & tuas yang efektif
const WHY = () => [
  [/Lateral muka tanah|Ground-line lateral/, L("Gaya angin pada kawat, pole & perlengkapan bekerja tinggi di atas tanah (e = M/H besar), sehingga kapasitas lateral Broms kepala bebas kecil. Pada tiang panjang kapasitas ini dibatasi momen leleh tiang (My): menambah panjang tidak membantu — perbesar diameter/tebal atau mutu tiang, kurangi beban (span), atau pakai guy wire.",
    "Wind on wires, pole & equipment acts high above grade (large e = M/H), so the free-head Broms lateral capacity is small. For a long pile it is limited by the pile yield moment (My): more length does not help — increase diameter/wall or grade, reduce load (span), or add a guy wire.")],
  [/Rotasi|Defleksi|rotation|deflection/i, L("Kekakuan lateral tiang (EI) terhadap tanah kurang: perbesar diameter tiang (EI naik ≈ D³) atau kurangi momen di muka tanah.", "Pile lateral stiffness (EI) against the soil is insufficient: increase the pile diameter (EI ≈ D³) or reduce the ground-line moment.")],
  [/Tiang: tekan|Pile: compression/, L("Momen maks tiang (muka tanah sampai di bawah tanah, Winkler) dengan amplifikasi P-Δ (B1) melebihi kapasitas H1-1 penampang tiang: perbesar diameter/tebal atau mutu baja.", "The maximum pile moment (ground line to below grade, Winkler) with P-Δ amplification (B1) exceeds the H1-1 capacity of the pile section: increase diameter/wall or steel grade.")],
  [/Pole di sambungan|Pole at stub/, L("Momen pada elevasi sambungan las stub (z = hs) melebihi kapasitas pole; makin rendah hs makin besar momennya: perbesar/pertebal pole, mutu lebih tinggi, atau naikkan hs.", "The moment at the stub weld level (z = hs) exceeds the pole capacity; the lower hs, the larger the moment: enlarge/thicken the pole, raise the grade, or raise hs.")],
  [/Las CJP|CJP weld/, L("Las CJP dihitung sebagai logam dasar dengan tegangan elastis f = Pu/A + Mu/S ≤ 0,9Fy (S elastis, bukan Z plastis), jadi ± 1,3× lebih ketat dari H1-1: perbesar/pertebal pole & tiang (OD sama), mutu lebih tinggi, atau naikkan hs.", "The CJP weld is checked as base metal with elastic stress f = Pu/A + Mu/S ≤ 0.9Fy (elastic S, not plastic Z), about 1.3× stricter than H1-1: enlarge/thicken pole & pile (same OD), raise the grade, or raise hs.")],
  [/Las PJP|PJP weld|Las sudut|fillet/i, L("Throat las kurang untuk momen di sambungan: perbesar ukuran las, pakai CJP, atau naikkan hs.", "Weld throat too small for the joint moment: increase the weld size, use CJP, or raise hs.")],
  [/Tekan aksial|axial compression|Tarik|uplift/i, L("Kapasitas aksial tiang (gesek + ujung) kurang: tambah panjang tertanam atau diameter.", "Pile axial capacity (shaft + tip) is insufficient: increase embedment or diameter.")],
  [/Span kawat|span/i, L("Span melebihi batas syarat proyek: perkecil span atau tambah pole antara.", "Span exceeds the project limit: shorten the span or add an intermediate pole.")],
  [/Kedalaman tertanam|embedment/i, L("Panjang tertanam kurang dari syarat gambar (min. 40 ft): perpanjang tiang.", "Embedded length below the drawing requirement (min. 40 ft): lengthen the pile.")],
  [/guy|angkur|anchor/i, L("Kapasitas guy/angkur kurang: kawat guy lebih kuat, sudut β lebih besar, atau angkur lebih panjang/besar.", "Guy/anchor capacity insufficient: stronger guy wire, larger β, or a longer/larger anchor.")],
]
export const whyOf = (c) => { const w = WHY().find(([re]) => re.test(c.item)); return w ? w[1] : "" }

// baris perubahan masukan untuk ditampilkan (lama → baru)
function chRows(s0, ch, hel) {
  const rows = [], has = (k) => k in ch && ch[k] !== s0[k]
  const pk = hel ? ["ds", "ts"] : ["D", "t"]
  if (has(pk[0]) || has(pk[1])) rows.push([hel ? L("Shaft helical & pole", "Helical shaft & pole") : L("Tiang & pole (OD sama, las CJP)", "Pile & pole (same OD, CJP weld)"), `${pipeLab(s0[pk[0]], s0[pk[1]])} → ${pipeLab(ch[pk[0]], ch[pk[1]])}`])
  else if (has("Dp") || has("tp")) rows.push([L("Pole", "Pole"), `${pipeLab(s0.Dp, s0.tp)} → ${pipeLab(ch.Dp, ch.tp)}`])
  if (has("grade")) rows.push([L("Mutu baja", "Steel grade"), `${GRADES[s0.grade] ? GRADES[s0.grade].nm : `Fy ${nf(s0.Fy, 0)}`} → ${GRADES[ch.grade].nm} (Fy ${nf(GRADES[ch.grade].fy, 0)} MPa)`])
  for (const k of ["L", "zTip"]) if (has(k)) rows.push([k === "L" ? L("Panjang tertanam L", "Embedded length L") : L("Kedalaman helix zTip", "Helix depth zTip"), `${nf(s0[k], 2)} → ${nf(ch[k], 2)} m`])
  if (has("hs")) rows.push([L("Tinggi stub hs (tinggi total tetap)", "Stub height hs (total height kept)"), `${nf(s0.hs, 2)} → ${nf(ch.hs, 2)} m · ${L("pole", "pole")} ${nf(ch.Lpole, 2)} m`])
  if (has("L1") || has("L2")) rows.push([L("Span kawat", "Wire span"), `${nf(s0.L1, 0)}${s0.L2 != null ? " / " + nf(s0.L2, 0) : ""} → ${nf(ch.L1, 0)}${ch.L2 != null ? " / " + nf(ch.L2, 0) : ""} m`])
  return rows
}

// ---------------------------------------------------------------- power pole
export async function poleSuggest(s0, ctx, run, onProg = () => {}) {
  let n = 0
  const ev = async (ch) => { n++; if (n % 3 === 0) { onProg(n); await tick() } return evalRun(run, { ...s0, ...ch }, ctx) }
  const base = evalRun(run, s0, ctx)
  const causes = base.bad.map((c) => ({ item: c.item, ur: c.ur, note: c.note, why: whyOf(c) }))
  if (base.ok) return { base, causes, options: [], runs: 0 }
  const hel = s0.type === "helical", pk = hel ? ["ds", "ts"] : ["D", "t"]
  const curD = s0[pk[0]], curT = s0[pk[1]], curKg = kgm(curD, curT)
  const secCh = (D, t) => ({ [pk[0]]: D, [pk[1]]: t, Dp: D, tp: t })
  const higher = ["A252_3", "X52"].filter((g) => GRADES[g].fy > (s0.Fy || 0) + 1e-9)
  const Lk = hel ? "zTip" : "L", Lcur = s0[Lk], Lhi = Math.max(Lcur, hel ? 20 : 30)
  const minL = async (ch) => {
    const a = await ev({ ...ch, [Lk]: Lcur }); if (a.ok) return { ch, r: a }
    if (!a.bad.every((c) => /Geoteknik|Geotechnical|Kedalaman|embedment/i.test(c.grp + " " + c.item))) return null      // gagal struktur: panjang tidak menolong
    const hiR = await ev({ ...ch, [Lk]: Lhi }); if (!hiR.ok) return null
    let lo = Lcur, hi = Lhi, best = hiR
    while (hi - lo > 0.5) { const mid = round05((lo + hi) / 2); if (mid >= hi) break; const r = await ev({ ...ch, [Lk]: mid }); if (r.ok) { hi = mid; best = r } else lo = mid }
    return { ch: { ...ch, [Lk]: hi }, r: best }
  }
  const options = []
  const opt = (id, title, why, ch, r, partial) => options.push({ id, title, why, changes: ch, rows: chRows(s0, ch, hel), ok: r.ok, nBad: r.nBad, urMax: r.urMax, kg: r.kg, dKg: r.kg - base.kg, partial: !!partial, bad: r.bad.map((c) => c.item) })
  const pipes = PIPES.filter(([D, t]) => kgm(D, t) > curKg + 1e-6)
  // 1. profil lebih besar, mutu tetap
  let A = null
  for (const [D, t] of pipes) { const m = await minL(secCh(D, t)); if (m) { A = { D, t, ...m }; break } }
  if (A) opt("sec", L("Perbesar profil tiang & pole (mutu tetap)", "Larger pile & pole section (same grade)"), L("Profil teringan dari katalog pipa yang membuat semua pemeriksaan memenuhi; OD pole = tiang agar las CJP butt tetap berlaku.", "Lightest catalogue pipe that satisfies all checks; pole OD = pile OD so the CJP butt weld remains valid."), A.ch, A.r)
  // 2. mutu lebih tinggi (profil sekarang, atau profil lebih ringan dari opsi 1)
  let B = null
  for (const [D, t] of [[curD, curT], ...pipes]) {
    if (A && kgm(D, t) >= kgm(A.D, A.t) - 1e-6) break
    for (const g of higher) { const m = await minL({ ...(D === curD && t === curT ? {} : secCh(D, t)), grade: g, Fy: GRADES[g].fy }); if (m) { B = { D, t, ...m }; break } }
    if (B) break
  }
  if (B) opt("grade", B.D === curD && B.t === curT ? L("Mutu baja lebih tinggi (profil tetap)", "Higher steel grade (same section)") : L("Profil + mutu baja lebih tinggi (lebih ringan)", "Section + higher grade (lighter)"), B.D === curD && B.t === curT ? L("Mutu lebih tinggi menaikkan kapasitas lentur & las tanpa menambah berat; pastikan tersedia di pasaran (API 5L X52 / ASTM A252 Gr.3).", "A higher grade raises flexural & weld capacity without extra weight; check market availability (API 5L X52 / ASTM A252 Gr.3).") : L("Dengan mutu lebih tinggi cukup profil yang lebih kecil dari opsi mutu tetap — lebih hemat baja; pastikan mutu tersedia di pasaran (API 5L X52 / ASTM A252 Gr.3).", "With a higher grade a smaller section than the same-grade option suffices — less steel; check grade availability (API 5L X52 / ASTM A252 Gr.3)."), B.ch, B.r)
  else if (higher.length) { const g = higher[higher.length - 1], r = await ev({ grade: g, Fy: GRADES[g].fy }); opt("grade0", L("Mutu baja tertinggi saja (profil tetap)", "Highest grade only (same section)"), L("Tidak cukup sendiri — masih ada pemeriksaan gagal; kombinasikan dengan profil lebih besar.", "Not enough alone — checks still fail; combine with a larger section."), { grade: g, Fy: GRADES[g].fy }, r, true) }
  // 3. tinggi stub hs (memperbaiki pole di sambungan & las saja)
  const poleBad = base.bad.some((c) => /Pole di sambungan|Pole at stub|Las CJP|CJP weld|Las PJP|PJP|Las sudut|fillet/i.test(c.item))
  if (poleBad && !hel) {
    const Htot = s0.hs + s0.Lpole, hMax = Math.min(4, Htot - 3)
    let hit = null
    for (let h = round05(s0.hs + 0.25); h <= hMax + 1e-9; h += 0.25) {
      const ch = { hs: +h.toFixed(2), Lpole: +(Htot - h).toFixed(3) }, r = await ev(ch)
      if (!r.bad.some((c) => /Pole di sambungan|Pole at stub|Las CJP|CJP weld|Las PJP|PJP|Las sudut|fillet/i.test(c.item))) { hit = { ch, r }; break }
    }
    if (hit) opt("hs", L("Naikkan sambungan stub hs (tinggi total tetap)", "Raise the stub joint hs (total height kept)"), L("Momen di elevasi las berkurang bila sambungan lebih tinggi; hanya memperbaiki pole & las — tiang di bawah tidak berubah. Gambar standar memakai stub 8'-6\" (2,59 m).", "The moment at the weld drops when the joint is higher; this only fixes the pole & weld — the pile below is unchanged. The standard drawing uses an 8'-6\" (2.59 m) stub."), hit.ch, hit.r, !hit.r.ok)
    else { const h = Math.max(round05(s0.hs + 0.25), Math.min(2.59, hMax)), ch = { hs: +h.toFixed(2), Lpole: +(Htot - h).toFixed(3) }; opt("hs0", L("Naikkan sambungan stub saja", "Raise the stub joint only"), L(`Tidak cukup sendiri: walau stub dinaikkan sampai ${nf(hMax, 2)} m, pole/las masih gagal — perlu pole lebih besar/tebal. Hasil ditampilkan untuk stub ${nf(h, 2)} m.`, `Not enough alone: even with the stub raised to ${nf(hMax, 2)} m the pole/weld still fails — a larger/thicker pole is needed. Result shown for a ${nf(h, 2)} m stub.`), ch, await ev(ch), true) }
  }
  // 4. span kawat maksimum dengan profil sekarang
  if (s0.lsrc !== "react") {
    const dead = s0.L2 == null || /dead/i.test(s0.fn || ""), spanCh = (v) => (dead ? { L1: v } : { L1: v, L2: v }), cur = Math.max(s0.L1 || 0, s0.L2 || 0)
    const lo0 = await ev(spanCh(10))
    if (lo0.ok) {
      let lo = 10, hi = cur, best = lo0
      while (hi - lo > 5) { const mid = Math.round((lo + hi) / 2 / 5) * 5; if (mid <= lo || mid >= hi) break; const r = await ev(spanCh(mid)); if (r.ok) { lo = mid; best = r } else hi = mid }
      opt("span", L("Perkecil span kawat (profil tetap)", "Shorter wire span (same section)"), L("Span maksimum (kelipatan 5 m) yang masih memenuhi dengan profil sekarang; berarti jumlah pole bertambah.", "Maximum span (5 m steps) that still passes with the current section; means more poles."), spanCh(lo), best)
    } else opt("span0", L("Perkecil span kawat saja", "Shorter span only"), L("Tidak cukup: walau span 10 m masih gagal — angin pada pole & perlengkapan sendiri sudah menentukan. Perlu profil lebih besar.", "Not enough: even a 10 m span still fails — wind on the pole & equipment governs. A larger section is needed."), spanCh(10), lo0, true)
  }
  // 5. panjang tertanam (profil sekarang)
  if (base.bad.some((c) => /Geoteknik|Geotechnical/.test(c.grp))) {
    const m = await minL({})
    if (m && m.ch[Lk] !== Lcur) opt("len", L("Perpanjang tiang (profil tetap)", "Longer pile (same section)"), L("Panjang minimum (kelipatan 0,5 m) yang membuat semua pemeriksaan memenuhi.", "Minimum length (0.5 m steps) that satisfies all checks."), m.ch, m.r)
    else if (!m) { const r = await ev({ [Lk]: Lhi }); opt("len0", L("Perpanjang tiang saja", "Longer pile only"), L(`Tidak membantu: walau ${nf(Lhi, 0)} m, pemeriksaan masih gagal — tiang sudah berperilaku tiang panjang (kapasitas lateral dibatasi momen leleh, bukan panjang).`, `Does not help: even at ${nf(Lhi, 0)} m checks still fail — the pile already behaves as a long pile (lateral capacity limited by yield moment, not length).`), { [Lk]: Lhi }, r, true) }
  }
  options.sort((a, b) => (b.ok - a.ok) || (a.partial - b.partial) || (a.kg - b.kg))
  const best = options.find((o) => o.ok)
  if (best) best.best = true
  return { base, causes, options, runs: n, notes: [L("Alternatif lain (di luar pencarian otomatis): pasang guy wire / pakai konfigurasi Type C/D bila sudut atau dead-end, tiang helical berdiameter besar, atau pondasi pole beton. Kecepatan angin V & data tanah mengikuti data proyek — tidak diubah oleh saran.", "Other alternatives (outside the automatic search): add a guy wire / use a Type C/D configuration for angles or dead-ends, a large-diameter helical pile, or a concrete pole foundation. Wind speed V & soil data follow the project data — not changed by the suggestions.")] }
}
