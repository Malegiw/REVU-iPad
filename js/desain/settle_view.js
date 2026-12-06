// Rincian penurunan pondasi — dipakai sebagai LANGKAH TERAKHIR perhitungan di halaman tiap modul Desain (dan kasus manual di halaman Desain):
// angka utama (segera, konsolidasi, sekunder, total umur rencana), kurva penurunan–waktu, profil tegangan, potongan pondasi & profil tanah,
// tabel per lapis / strata lempung / sublapis, dan langkah hitung. r = hasil satu kasus { kind, foot | g, st, res, layers, s, si, sc, sf, allow }.
import { L, nf, toDisp, uName } from "./core.js"
import { palette, root, T, R as Rect } from "./draw.js"
import { lineChart } from "./chart.js"
import { typeName, soilBlocks } from "./soil.js"
import { TV90 } from "../penurunan.js"

export const RIG = () => ({ fleksibel_tengah: L("Fleksibel, tengah", "Flexible, centre"), fleksibel_rata: L("Fleksibel, rata-rata", "Flexible, average"), kaku: L("Kaku (×0,93)", "Rigid (×0.93)") })
export const SHAPE = () => ({ persegi: L("Persegi/panjang", "Rectangular"), lingkaran: L("Lingkaran", "Circular"), lajur: L("Lajur", "Strip") })

// hasil modul (settleOf di deep.js) → format satu kasus
export function asCase(sb) {
  if (!sb || sb.error) return null
  if (sb.kind === "deep") return sb.group && sb.st ? { kind: "deep", g: sb.group, st: sb.st, res: sb.st.raft, layers: sb.st.raftSoil ? sb.st.raftSoil.layers : [], s: sb.s, si: sb.si, sc: sb.sc, allow: sb.allow } : null
  return sb.res ? { kind: "shallow", foot: sb.foot, res: sb.res, layers: sb.layers || [], s: sb.s, si: sb.si, sc: sb.sc, sf: sb.sf || 0, allow: sb.allow } : null
}
// angka utama: [label, mm]; indeks 3 = total umur rencana (disorot)
export function settleKpis(r, o) {
  const life = o.life ?? 20
  return r.kind === "deep"
    ? [[L("Pemendekan elastis se", "Elastic shortening se"), r.st.se * 1000], [L("Segera (rakit) si", "Immediate (raft) si"), r.st.si * 1000], [L("Konsolidasi sc", "Consolidation sc"), r.st.sc * 1000], [L(`Total ${nf(life, 0)} th`, `Total ${nf(life, 0)} yr`), r.s], [L("Izin", "Allowable"), r.allow], [L("Vesic (pembanding)", "Vesic (comparison)"), r.st.sgV * 1000], ...(r.st.sdd ? [[L("Downdrag di NP (timbunan/MAT)", "Downdrag at NP (fill/groundwater)"), r.st.sdd * 1000]] : [])]
    : [[L("Segera si", "Immediate si"), r.res.si * 1000], [L("Konsolidasi primer sc", "Primary consolidation sc"), r.res.sc * 1000], [L("Sekunder", "Secondary"), r.res.ss_life * 1000], [L(`Total ${nf(life, 0)} th`, `Total ${nf(life, 0)} yr`), r.s], [L("Total akhir", "Final total"), r.res.s_final * 1000 + r.res.ss_life * 1000], [L("Izin", "Allowable"), r.allow], ...(r.sf ? [[L("Sisa penurunan akibat timbunan/MAT", "Remaining settlement from fill/groundwater"), r.sf]] : [])]
}
export function settleNote(r) {
  if (!r.res) return ""
  return `t50 = ${r.res.t50 == null ? "–" : nf(r.res.t50, 2)} · t90 = ${r.res.t90 == null ? "–" : nf(r.res.t90, 2)} ${L("tahun", "years")} · q ${L("bersih", "net")} = ${nf(toDisp("Q", r.res.q_net), 1)} ${uName("Q")}${r.kind === "deep" ? ` · ${L("rakit ekuivalen", "equivalent raft")} ${nf(r.st.Br, 2)} × ${nf(r.st.Lr, 2)} m @ z = ${nf(r.st.zr, 2)} m` : ""}`
}

// tabel, gambar & langkah hitung satu kasus (ikut tampilan, lembar hitung, PDF & Excel)
export function settleDetail(r, ds, o, ttl = "", soilLab = "") {
  const uQ = uName("Q"), x = r.res, tables = [], drawings = [], steps = []
  if (x) {
    tables.push({ title: L("Penurunan segera per lapis (Steinbrenner)", "Immediate settlement per layer (Steinbrenner)"), cols: [L("Lapis", "Layer"), "H (m)", "E (MPa)", "ν", "si (mm)"],
      rows: (x.si_layers || []).map((si, i) => { const ly = (r.layers || [])[i] || {}; return [`${i + 1} · ${ly.name || ""}`, ly.H ?? "", ly.E != null ? ly.E / 1000 : "", ly.nu ?? "", si * 1000] }), dec: [null, 2, 1, 2, 2], align: ["l", "r", "r", "r", "r"] })
    tables.push({ title: L("Konsolidasi per lapis lempung (Terzaghi)", "Consolidation per clay layer (Terzaghi)"), cols: [L("Lapis", "Layer"), "H (m)", "Hdr (m)", "cv (m²/th)", "sc (mm)", "t90 (th)"],
      rows: consStrata(x.cons || []).map((k) => [k.lapis, k.H, k.Hdr, k.cv, k.sc * 1000, k.t90 == null ? "–" : k.t90]), dec: [null, 2, 2, 2, 1, 2], align: ["l", "r", "r", "r", "r", "r"],
      note: L("Baris kohesif yang bersambung dihitung sebagai satu strata lempung: Hdr = ½ tebal strata (drainase atas & bawah).", "Contiguous cohesive rows are treated as one clay stratum: Hdr = ½ stratum thickness (top & bottom drainage).") })
    tables.push({ fold: true, title: L("Sublapis konsolidasi", "Consolidation sublayers"), cols: [L("Lapis", "Layer"), "z (m)", `σ'v0 (${uQ})`, `σ'p (${uQ})`, `Δσ (${uQ})`, "sc (mm)"],
      rows: (x.subs || []).map((k) => [k.lapis, k.z_tengah, toDisp("Q", k.s0), toDisp("Q", k.sp), toDisp("Q", k.ds), k.sc * 1000]), dec: [null, 2, 1, 1, 1, 2], align: ["l", "r", "r", "r", "r", "r"] })
    drawings.push({ make: (m) => { const Pp = palette(m); return lineChart(Pp, { title: L("Penurunan vs waktu", "Settlement vs time"), xLog: true, xLab: L("waktu (tahun, log)", "time (years, log)"), yLab: "s (mm)", yDown: true, yMin: 0,
      series: [{ c: Pp.acc, w: 3, pts: x.curve.map(([t, s]) => [t, (s + (r.kind === "deep" ? r.st.se : 0)) * 1000]), fill: true }], hlines: [{ y: r.allow, label: `${L("izin", "allow.")} ${nf(r.allow, 0)} mm`, c: Pp.bad }], vlines: [{ x: o.life ?? 20, label: `${nf(o.life ?? 20, 0)} ${L("th", "yr")}` }] }) }, cap: L("Kurva penurunan terhadap waktu (segera + konsolidasi + sekunder)", "Settlement–time curve (immediate + consolidation + secondary)"), maxH: 300 })
    drawings.push({ make: (m) => { const Pp = palette(m); return lineChart(Pp, { title: L("Tegangan di bawah pusat pondasi", "Stress below foundation centre"), xLab: uQ, yLab: L("kedalaman di bawah dasar (m)", "depth below base (m)"), yDown: true, legendRight: true,
      series: [{ name: "Δσ", c: Pp.bad, w: 3, pts: x.stress.map(([z, d]) => [toDisp("Q", d), z]) }, { name: "σ'v0", c: Pp.steel, dash: "6 4", pts: x.stress.map(([z, , s0]) => [toDisp("Q", s0), z]) }, { name: "0,1σ'v0", c: Pp.mut, dash: "2 4", w: 1.6, pts: x.stress.map(([z, , s0]) => [toDisp("Q", 0.1 * s0), z]) }] }) }, cap: L("Distribusi Δσ dan σ'v0 di bawah pusat (kedalaman pengaruh: Δσ ≈ 0,1σ'v0)", "Δσ and σ'v0 below the centre (influence depth: Δσ ≈ 0.1σ'v0)"), maxH: 300 })
  }
  if (ds) drawings.push({ make: (m) => sectionDraw(ds, ttl, r, palette(m)), cap: `${L("Potongan pondasi & profil tanah", "Foundation section & soil profile")} — ${ds.name || "–"}${soilLab ? ` (${soilLab})` : ""}`, maxH: 300 })
  if (r.kind === "deep") steps.push({ h: L("Penurunan kelompok tiang", "Pile group settlement"), rows: [
    [L("Beban per tiang", "Load per pile"), "Q/n", `${nf(r.g.Q, 1)} / ${r.g.n}`, `${nf(r.st.Qpile, 1)} kN`],
    [L("Bagian ujung / selimut", "Tip / shaft share"), "Qp = Q·Qb/Qu ; Qs = Q − Qp", `Qb/Qu = ${nf(r.st.ratioB, 3)}`, `${nf(r.st.Qp, 1)} / ${nf(r.st.Qs, 1)} kN`],
    [L("Pemendekan elastis", "Elastic shortening"), "se = (Qp + 0,5·Qs)·L/(Ap·Ep)", `L ${nf(r.g.Lp, 2)} m, Ap·Ep ${nf(r.g.Ap * r.g.Ep / 1000, 0)} MN`, `${nf(r.st.se * 1000, 2)} mm`],
    [L("Rakit ekuivalen", "Equivalent raft"), r.st.endB ? L("di ujung tiang (dukung ujung)", "at pile tip (end bearing)") : "z = z0 + 2L/3 ; B' = Bg + 2·(2L/3)/4", `Bg × Lg = ${nf(r.g.Bg, 2)} × ${nf(r.g.Lg, 2)} m`, `${nf(r.st.Br, 2)} × ${nf(r.st.Lr, 2)} m @ ${nf(r.st.zr, 2)} m`],
    [L("Tekanan bersih rakit", "Raft net pressure"), "q = Q/(B'·L')", "", `${nf(toDisp("Q", r.st.qnet), 1)} ${uQ}`],
    [L("Penurunan rakit", "Raft settlement"), "si (Steinbrenner) + sc (Terzaghi)", r.res ? `si ${nf(r.res.si * 1000, 1)} + sc ${nf(r.res.sc * 1000, 1)}` : "", r.res ? `${nf(r.res.s_life * 1000, 1)} mm` : "–"],
    ...(r.st.dd ? [[L("Downdrag (timbunan / MAT)", "Downdrag (fill / groundwater)"), L("s_tanah sisa pada bidang netral", "remaining soil settlement at neutral plane"), `NP ${nf(r.st.dd.zn, 2)} m`, `${nf(r.st.sdd * 1000, 1)} mm`]] : []),
    [L("Total", "Total"), r.st.dd ? "s = se + s,rakit + s,downdrag" : "s = se + s,rakit", "", `${nf(r.s, 1)} mm`],
    [L("Batas izin", "Allowable"), "s ≤ s,izin", "", `${nf(r.s, 1)} ${r.s <= r.allow ? "≤" : ">"} ${nf(r.allow, 0)} mm → ${r.s <= r.allow ? "OK" : "NOT OK"}`],
    [L("Pembanding Vesic", "Vesic comparison"), "s1 = se + Cp·Qp/(D·qp) + Qs/(pL)·D/Es·(1 − ν²)·Iws ; sg = s1·√(Bg/D)", `s1 ${nf(r.st.s1 * 1000, 2)} mm`, `${nf(r.st.sgV * 1000, 1)} mm`]] })
  else steps.push({ h: L("Penurunan pondasi dangkal", "Shallow foundation settlement"), rows: [
    [L("Pondasi", "Foundation"), SHAPE()[r.foot.shape] || r.foot.shape, `B ${nf(r.foot.B, 2)}${r.foot.shape === "persegi" ? ` × L ${nf(r.foot.L, 2)}` : ""} m, Df ${nf(r.foot.Df, 2)} m`, ""],
    [L("Tekanan bersih", "Net pressure"), "q = q bruto − σv0(Df)", `${nf(toDisp("Q", x.q_gross), 1)} − ${nf(toDisp("Q", x.overburden), 1)}`, `${nf(toDisp("Q", x.q_net), 1)} ${uQ}`],
    [L("Penurunan segera", "Immediate settlement"), "si = Σ q·B'·(1 − ν²)/E·(Is,bawah − Is,atas)·4·Fr", `${RIG()[o.rig] || ""}`, `${nf(x.si * 1000, 1)} mm`],
    [L("Konsolidasi primer", "Primary consolidation"), "sc = Σ H/(1 + e0)·[Cs·log(σ'p/σ'0) + Cc·log((σ'0 + Δσ)/σ'p)]", `Δσ ${o.method === "2:1" ? "2V:1H" : "Boussinesq"}`, `${nf(x.sc * 1000, 1)} mm`],
    [L("Derajat konsolidasi", "Degree of consolidation"), "Tv = cv·t/Hdr² → U(Tv)", `t = ${nf(o.life ?? 20, 1)} ${L("th", "yr")}`, `t90 = ${x.t90 == null ? "–" : nf(x.t90, 2)} ${L("th", "yr")}`],
    [L("Sekunder", "Secondary"), "ss = Cα/(1 + e0)·H·log(t/tp)", "", `${nf(x.ss_life * 1000, 1)} mm`],
    ...(r.sf ? [[L("Sisa penurunan tanah akibat timbunan / MAT", "Remaining ground settlement from fill / groundwater"), L("Σ s_i·[U(t2) − U(t1)] di bawah Df (tab Tanah)", "Σ s_i·[U(t2) − U(t1)] below Df (Soil tab)"), "", `${nf(r.sf, 1)} mm`]] : []),
    [L("Total pada umur rencana", "Total at design life"), r.sf ? "s = si + U·sc + ss + s,timbunan" : "s = si + U·sc + ss", "", `${nf(r.s, 1)} mm`],
    [L("Batas izin", "Allowable"), "s ≤ s,izin", "", `${nf(r.s, 1)} ${r.s <= r.allow ? "≤" : ">"} ${nf(r.allow, 0)} mm → ${r.s <= r.allow ? "OK" : "NOT OK"}`]] })
  return { tables, drawings, steps }
}

export function sectionDraw(ds, ttl, r, P) {
  const W = 760, H = 420, s = root(W, H, P, L("Potongan pondasi", "Foundation section"))
  const deep = r.kind === "deep", B = deep ? r.g.Bg : r.foot.B, Df = deep ? r.g.z0 : r.foot.Df
  const zr = deep ? (r.st.zr + Math.max(r.st.Br, 2) * 1.5) : Df + Math.max(B, 1) * 2.5, depth = Math.min(Math.max(zr, deep ? r.g.z0 + r.g.Lp + 3 : 6), ds.depth + 5)
  const top = 50, ky = (H - top - 26) / depth, kx = deep ? (W - 380) / Math.max(r.st.Br, B * 1.3, 1) : Math.min((W - 300) / Math.max(B * 1.6, 1), ky * 2), cx = 330, Y = (z) => top + z * ky, X = (x) => cx + x * kx
  T(s, 16, 28, `${ttl ? ttl.split(" (")[0] + " — " : ""}${deep ? L("kelompok tiang & rakit ekuivalen", "pile group & equivalent raft") : L("pondasi dangkal", "shallow foundation")}`, { c: P.ink, fs: 14, b: true })
  for (const l of soilBlocks(ds)) { if (l.z0 > depth) break; const hh = (Math.min(l.z1, depth) - l.z0) * ky; Rect(s, 16, Y(l.z0), W - 32, hh, l.fill ? P.fillS : l.coh ? P.clay : P.sand, null, { op: l.fill ? 0.8 : 0.45 }); if (hh >= 18) T(s, W - 22, Y(l.z0) + 15, `${l.fill ? L("Timbunan", "Fill") + " · " : ""}${typeName(l.type)}${l.n > 1 ? " (" + L("rata-rata", "avg.") + ")" : ""} · ${l.coh ? "cu " + nf(l.cu, 0) + " · Cc " + nf(l.Cc, 2) : "φ " + nf(l.phi, 0) + "°"} · E ${nf(l.E / 1000, 1)} MPa`, { c: P.ink, fs: 10.5, a: "end" }) }
  if (ds.gwt < depth) { s.append(sv2("line", { x1: 16, x2: W - 16, y1: Y(ds.gwt), y2: Y(ds.gwt), stroke: P.water, "stroke-width": 2, "stroke-dasharray": "8 5" })); T(s, 22, Y(ds.gwt) - 5, `▽ MAT ${nf(ds.gwt, 1)} m`, { c: P.water, fs: 11 }) }
  s.append(sv2("line", { x1: 16, x2: W - 16, y1: Y(0), y2: Y(0), stroke: P.ink, "stroke-width": 2 }))
  if (deep) {
    Rect(s, X(-B / 2), Y(Df - 0.8), B * kx, 0.8 * ky, P.conc, P.ink, { sw: 2 })
    const n = Math.min(Math.round(Math.sqrt(r.g.n)), 8), w = Math.max(r.g.D * kx, 4)
    for (let i = 0; i < n; i++) { const x = -B / 2 + r.g.D / 2 + (B - r.g.D) * (n > 1 ? i / (n - 1) : 0.5); Rect(s, X(x) - w / 2, Y(Df), w, r.g.Lp * ky, P.steel, P.ink, { sw: 1, cls: "dz-grow" }) }
    const Br = r.st.Br
    s.append(sv2("path", { d: `M${X(-B / 2)},${Y(Df)} L${X(-Br / 2)},${Y(r.st.zr)} L${X(Br / 2)},${Y(r.st.zr)} L${X(B / 2)},${Y(Df)}`, fill: "none", stroke: P.acc, "stroke-width": 1.6, "stroke-dasharray": "6 4" }))
    Rect(s, X(-Br / 2), Y(r.st.zr) - 4, Br * kx, 8, P.acc, null, { op: 0.85 })
    T(s, X(Br / 2) + 10, Y(r.st.zr) + 4, `${L("rakit ekuivalen", "equivalent raft")} ${nf(Br, 2)} m @ ${nf(r.st.zr, 2)} m`, { c: P.acc, fs: 11.5, b: true })
  } else {
    Rect(s, X(-B / 2), Y(Df - Math.min(0.6, Df || 0.6)), B * kx, Math.min(0.6, Df || 0.6) * ky, P.conc, P.ink, { sw: 2 })
    s.append(sv2("path", { d: `M${X(-B / 2)},${Y(Df)} L${X(-B / 2 - (depth - Df) / 2)},${Y(depth)} M${X(B / 2)},${Y(Df)} L${X(B / 2 + (depth - Df) / 2)},${Y(depth)}`, stroke: P.acc, "stroke-width": 1.4, "stroke-dasharray": "6 4" }))
    T(s, X(B / 2) + 10, Y(Df) + 16, `B ${nf(B, 2)} m · Df ${nf(Df, 2)} m · q ${nf(toDisp("Q", r.foot.q ?? (r.res ? r.res.q_gross : 0)), 0)} ${uName("Q")}`, { c: P.ink, fs: 11.5, b: true })
  }
  T(s, 16, H - 8, `${L("Total", "Total")} ${nf(r.s, 1)} mm ${L("dari izin", "of allowable")} ${nf(r.allow, 0)} mm`, { c: r.s <= r.allow ? P.ok : P.bad, fs: 12, b: true })
  return s
}
const sv2 = (tag, a) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in a) e.setAttribute(k, a[k]); return e }

// gabungkan baris konsolidasi per strata lempung (grp): H & sc dijumlah, cv rata-rata tebal, t90 dari Hdr strata
export function consStrata(cons) {
  const out = []
  for (const k of cons) {
    const g = k.grp && out.length && out[out.length - 1].grp === k.grp ? out[out.length - 1] : null
    if (!g) { out.push({ ...k, lapis: k.grp || k.lapis, cvH: k.cv * k.H }); continue }
    g.H += k.H; g.sc += k.sc; g.cvH += k.cv * k.H
  }
  return out.map((g) => { const cv = g.H > 0 ? g.cvH / g.H : g.cv; return { ...g, cv, t90: cv > 0 ? TV90 * g.Hdr ** 2 / cv : null } })
}
