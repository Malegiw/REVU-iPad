// Gambar 2D & model 3D modul Sambungan Baja: pelat dasar (denah + tampak), kelompok las, kelompok baut.
import { L, nf, toDisp, uName } from "./core.js"
import { sv } from "./ui.js"
import { root, T, dim, R, path, arrow, PX, lim, scaled } from "./draw.js"

const LAY = { ink: "BAJA", mut: "UKURAN", fill: "BAJA", acc: "ANOTASI" }        // lapis DXF: pelat & profil digambar garis tinta
import { Scene } from "./view3d.js"

const halo = (s, x, y, txt, P, o = {}) => s.append(sv("text", { x, y, fill: o.c || P.ink, "font-size": ((o.fs || 11) * 1.18).toFixed(1), "font-weight": o.b ? 700 : 400, "text-anchor": o.a || "middle", "font-family": "Helvetica, Arial, sans-serif", stroke: P.bg, "stroke-width": 4, "stroke-linejoin": "round", "paint-order": "stroke" }, txt))
const mm = (v) => `${nf(toDisp("mm", v), uName("mm") === "mm" ? 0 : 2)} ${uName("mm")}`
const kN = (v) => `${nf(toDisp("F", v), 1)} ${uName("F")}`

// penampang kolom di denah (x = arah N / momen, y = arah B)
function colShape(s, col, X, Y, k, P, o = {}) {
  const st = { fill: o.fill || P.steel, stroke: P.ink, "stroke-width": 1.2, opacity: o.op ?? 0.9 }
  if (col.kind === "pipe") { s.append(sv("circle", { cx: X(0), cy: Y(0), r: col.d / 2 * k, ...st })); s.append(sv("circle", { cx: X(0), cy: Y(0), r: Math.max(col.d / 2 - col.tf, 1) * k, fill: P.bg, stroke: P.ink, "stroke-width": 1 })); return }
  if (col.kind === "box") { R(s, X(-col.d / 2), Y(col.bf / 2), col.d * k, col.bf * k, st.fill, P.ink, { op: st.opacity }); R(s, X(-col.d / 2 + col.tf), Y(col.bf / 2 - col.tf), (col.d - 2 * col.tf) * k, (col.bf - 2 * col.tf) * k, P.bg, P.ink, { sw: 1 }); return }
  const d = col.d, b = col.bf, tf = col.tf, tw = col.tw
  const pts = [[-d / 2, -b / 2], [-d / 2 + tf, -b / 2], [-d / 2 + tf, -tw / 2], [d / 2 - tf, -tw / 2], [d / 2 - tf, -b / 2], [d / 2, -b / 2], [d / 2, b / 2], [d / 2 - tf, b / 2], [d / 2 - tf, tw / 2], [-d / 2 + tf, tw / 2], [-d / 2 + tf, b / 2], [-d / 2, b / 2]]
  s.append(sv("polygon", { points: pts.map(([x, y]) => `${X(x).toFixed(PX.d)},${Y(y).toFixed(PX.d)}`).join(" "), ...st }))
}

// ================================================================= PELAT DASAR — denah
export function bpPlan(I, col, G, r, a, P, o = {}) {
  const W = o.W || 760, H = o.H || 560, s = root(W, H, P, L("Denah pelat dasar & baut angkur", "Base plate & anchor plan"))
  const k = o.small ? Math.min((W - 120) / I.N2, (H - 40) / I.B2) : Math.min((W - 290) / I.N2, (H - 150) / I.B2), cx = o.small ? W / 2 : 40 + I.N2 * k / 2, cy = o.small ? H / 2 : H / 2 + 14
  const X = (x) => cx + x * k, Y = (y) => cy - y * k
  scaled(s, k * 1000, { lay: LAY, cap: L("Denah pelat dasar & baut angkur", "Base plate & anchor plan") })
  if (!o.small) T(s, 20, 30, L("Denah pelat dasar & baut angkur", "Base plate & anchor plan"), { c: P.ink, fs: 14, b: true })
  // pedestal
  R(s, X(-I.N2 / 2), Y(I.B2 / 2), I.N2 * k, I.B2 * k, P.concL, P.concD, { sw: 1.4 })
  // area proyeksi jebol tarik (baris tarik, kombinasi penentu)
  if (a && a.brk && r && r.Tg > 0 && !P.cad) {
    const c = 1.5 * a.hefT, both = r.kind === "tension", x0 = Math.max(both ? -G.f - c : G.f - c, -I.N2 / 2), x1 = Math.min(G.f + c, I.N2 / 2), y0 = Math.max(G.ys[0] - c, -I.B2 / 2), y1 = Math.min(G.ys[G.ys.length - 1] + c, I.B2 / 2)
    const z = sv("rect", { x: X(x0), y: Y(y1), width: (x1 - x0) * k, height: (y1 - y0) * k, fill: P.acc, opacity: 0.16, stroke: P.acc, "stroke-dasharray": "6 4", "stroke-width": 1.2, class: "dz-fade" }); s.append(z)
    if (!o.small) halo(s, X(x1) - 6, Y(y0) - 8, `A_Nc = ${nf(a.brk.ANc / 1e6, 3)} m²`, P, { c: P.acc, a: "end", b: true })
  }
  // pelat
  R(s, X(-I.N / 2), Y(I.B / 2), I.N * k, I.B * k, P.fill || P.bg, P.ink, { sw: 2 })
  // bidang tekan (blok tegangan Y) pada pelat
  if (r && r.Y > 0 && !P.cad) { const z = sv("rect", { x: X(-I.N / 2), y: Y(I.B / 2), width: Math.min(r.Y, I.N) * k, height: I.B * k, fill: P.bad, opacity: 0.12, class: "dz-fade" }); s.append(z) }
  colShape(s, col, X, Y, k, P)
  // baut angkur
  const rp = lim(P, I.da / 2 * k, 3.2)
  for (const q of G.anchors) {
    const tens = r && ((q.row === "T" && r.T > 0) || (q.row === "C" && r.T2 > 0))
    s.append(sv("circle", { cx: X(q.x), cy: Y(q.y), r: rp * 1.7, fill: "none", stroke: P.mut, "stroke-width": 1 }))
    s.append(sv("circle", { cx: X(q.x), cy: Y(q.y), r: rp, fill: tens && !P.cad ? P.acc : P.steel, stroke: P.ink, "stroke-width": 1 }))
  }
  if (o.small) return s
  // ukuran
  dim(s, X(-I.N / 2), Y(I.B / 2) - 30, X(I.N / 2), Y(I.B / 2) - 30, `N = ${mm(I.N)}`, P)
  dim(s, X(-I.N2 / 2), Y(I.B2 / 2) - 12, X(I.N2 / 2), Y(I.B2 / 2) - 12, `N₂ = ${mm(I.N2)}`, P)
  dim(s, X(I.N2 / 2) + 20, Y(I.B / 2), X(I.N2 / 2) + 20, Y(-I.B / 2), `B ${mm(I.B)}`, P, 0, true)
  dim(s, X(I.N2 / 2) + 128, Y(I.B2 / 2), X(I.N2 / 2) + 128, Y(-I.B2 / 2), `B₂ ${mm(I.B2)}`, P, 0, true)
  dim(s, X(G.f), Y(-I.B / 2) + 26, X(I.N / 2), Y(-I.B / 2) + 26, `ed ${mm(I.ed)}`, P, 30)
  dim(s, X(-I.N / 2) - 26, Y(-I.B / 2), X(-I.N / 2) - 26, Y(G.ys[0]), "", P, 0, true)
  T(s, X(-I.N / 2) - 32, (Y(-I.B / 2) + Y(G.ys[0])) / 2 + 4, `eg ${mm(I.eg)}`, { c: P.mut, fs: 11, a: "end" })
  const ly = H - 34
  T(s, 20, ly, `${G.anchors.length} × M${I.da} · hef ${mm(I.hef)} · ${L("pelat", "plate")} ${mm(I.N)} × ${mm(I.B)} × ${mm(I.tp)}`, { c: P.ink, fs: 12, b: true })
  if (!P.cad) T(s, 20, ly + 18, L("oranye = angkur tarik · arsir merah = bidang tekan Y · kotak putus-putus = proyeksi jebol beton A_Nc (1,5·hef)", "orange = anchors in tension · red tint = bearing zone Y · dashed box = concrete breakout projection A_Nc (1.5·hef)"), { c: P.mut, fs: 11 })
  return s
}
// ================================================================= PELAT DASAR — tampak (potongan arah momen)
export function bpElev(I, col, G, r, P) {
  const W = 760, H = 560, s = root(W, H, P, L("Tampak pelat dasar: tekanan tumpu & tarik angkur", "Base plate elevation: bearing & anchor tension"))
  const ttl = L("Tampak pelat dasar, grout & angkur", "Base plate, grout & anchor elevation")
  T(s, 20, 30, P.cad ? ttl : L("Tampak — tekanan tumpu & tarik angkur (kombinasi penentu)", "Elevation — bearing & anchor tension (governing combination)"), { c: P.ink, fs: 14, b: true })
  const hv = Math.min(I.ha, I.hef + 200), tg = I.tg, tp = I.tp
  // susunan tegak: judul · panah beban (60–140) · potongan kolom 110 px · pelat & grout · pedestal sampai H − 64
  const k = Math.min((W - 340) / I.N2, (H - 64 - 262) / (hv + tg + tp)), cx = 150 + I.N2 * k / 2
  const X = (x) => cx + x * k, zTop = 262 + (tg + tp) * k, Z = (z) => zTop - z * k       // z = 0 muka pedestal, ke atas positif
  scaled(s, k * 1000, { lay: LAY, cap: ttl })
  // pedestal (dipotong bawah)
  R(s, X(-I.N2 / 2), Z(0), I.N2 * k, hv * k, P.conc, P.concD)
  R(s, X(-I.N2 / 2), Z(0), I.N2 * k, hv * k, s.hatch, null)
  path(s, `M${X(-I.N2 / 2) - 8},${Z(-hv)} l12,-6 l8,12 l12,-6`, { stroke: P.mut, "stroke-width": 1 })
  // grout & pelat
  if (tg > 0) R(s, X(-I.N / 2 - 10), Z(tg), (I.N + 20) * k, tg * k, P.sand, P.concD, { sw: 1 })
  R(s, X(-I.N / 2), Z(tg + tp), I.N * k, tp * k, P.steel, P.ink, { sw: 1.2 })
  // kolom (potongan pendek)
  const hc = 110 / k, wc = col.d
  R(s, X(-wc / 2), Z(tg + tp + hc), wc * k, hc * k, P.fill || P.bg, P.ink, { sw: 1.4 })
  if (col.kind === "I") for (const xx of [-wc / 2 + col.tf, wc / 2 - col.tf]) path(s, `M${X(xx)},${Z(tg + tp)} V${Z(tg + tp + hc)}`, { stroke: P.ink, "stroke-width": 1 })
  // baut angkur
  for (const x of [-G.f, G.f]) {
    const tens = r && ((x > 0 && r.T > 0) || (x < 0 && r.T2 > 0))
    path(s, `M${X(x)},${Z(tg + tp + 60)} V${Z(-I.hef)}`, { stroke: tens && !P.cad ? P.acc : P.steel, "stroke-width": lim(P, I.da * k, 3), "data-w": 1 })
    const wn = lim(P, I.da * 3.2 * k, 14)
    R(s, X(x) - wn / 2, Z(tg + tp + 24), wn, lim(P, 18 * k, 5), P.ink, null)
    R(s, X(x) - wn / 2, Z(-I.hef) - (P.cad ? 0 : 1), wn, lim(P, 20 * k, 5), P.ink, null)
  }
  dim(s, X(-I.N2 / 2) - 30, Z(0), X(-I.N2 / 2) - 30, Z(-I.hef), "", P, 0, true)
  T(s, X(-I.N2 / 2) - 38, (Z(0) + Z(-I.hef)) / 2 + 4, `hef = ${mm(I.hef)}`, { c: P.mut, fs: 12, a: "end" })
  dim(s, X(-I.N / 2), Z(-hv) + 30, X(I.N / 2), Z(-hv) + 30, `N = ${mm(I.N)}`, P)
  T(s, X(I.N2 / 2) + 12, Z(tg + tp / 2) - 4, `tp ${mm(I.tp)}`, { c: P.mut, fs: 11.5 })
  if (tg > 0) T(s, X(I.N2 / 2) + 12, Z(tg / 2) + 12, `grout ${mm(tg)}`, { c: P.mut, fs: 11.5 })
  if (!r || P.cad) return s
  // blok tegangan tumpu di bawah pelat (tepi tekan = kiri)
  if (r.Y > 0) {
    const hq = 46 * Math.min(r.fp / Math.max(r.fpmax, 1e-9), 1) + 10
    const g = sv("g", { class: "dz-fade" })
    g.append(sv("rect", { x: X(-I.N / 2), y: Z(0), width: Math.min(r.Y, I.N) * k, height: hq, fill: P.bad, opacity: 0.25 }))
    for (let i = 0; i <= 4; i++) { const xx = X(-I.N / 2) + Math.min(r.Y, I.N) * k * i / 4; g.append(sv("line", { x1: xx, y1: Z(0) + hq, x2: xx, y2: Z(0) + 2, stroke: P.bad, "stroke-width": 1.4 })) }
    s.append(g)
    halo(s, X(-I.N / 2) + Math.min(r.Y, I.N) * k / 2, Z(0) + hq + 16, `Y ${mm(r.Y)} · fp ${nf(r.fp, 2)} MPa`, P, { c: P.bad, b: true })
  }
  // tarik angkur: panah ke atas di ujung baut (baut ditarik pelat), dibagi per baris
  const yAn = Z(tg + tp + 60)
  if (r.T > 0) { arrow(s, X(G.f), yAn - 4, X(G.f), yAn - 54, P.acc, 3); halo(s, X(G.f) + 10, yAn - 36, `Tu ${kN(r.T)}`, P, { c: P.acc, a: "start", b: true }) }
  if (r.T2 > 0) { arrow(s, X(-G.f), yAn - 4, X(-G.f), yAn - 54, P.acc, 3); halo(s, X(-G.f) - 10, yAn - 36, kN(r.T2), P, { c: P.acc, a: "end", b: true }) }
  // beban kolom
  const yTopC = Z(tg + tp + hc)
  if (Math.abs(r.ld.P) > 1e-9) { const dn = r.ld.P > 0; arrow(s, X(0), dn ? yTopC - 66 : yTopC - 4, X(0), dn ? yTopC - 6 : yTopC - 64, P.arw || P.ink, 3); halo(s, X(0) + 10, yTopC - 50, `Pu ${kN(r.ld.P)}`, P, { a: "start", b: true }) }
  if (Math.abs(r.ld.M) > 1e-9) { path(s, `M${X(wc / 2) + 24},${yTopC + 70} A44,44 0 0 0 ${X(wc / 2) + 24},${yTopC + 4}`, { stroke: P.arw || P.ink, "stroke-width": 2.4 }); halo(s, X(wc / 2) + 44, yTopC - 6, `Mu ${nf(toDisp("M", Math.abs(r.ld.M)), 1)} ${uName("M")}`, P, { a: "start", b: true }) }
  if (Math.abs(r.ld.V) > 1e-9) { const yv = yTopC + 22; arrow(s, X(-wc / 2) - 90, yv, X(-wc / 2) - 8, yv, P.arw || P.ink, 2.6); halo(s, X(-wc / 2) - 12, yv - 12, `Vu ${kN(Math.abs(r.ld.V))}`, P, { a: "end" }) }
  const kd = { small: L("eksentrisitas kecil (tanpa tarik angkur)", "small eccentricity (no anchor tension)"), large: L("eksentrisitas besar (angkur tarik)", "large eccentricity (anchors in tension)"), tension: L("tarik murni / angkat", "net tension / uplift") }[r.kind]
  T(s, 20, H - 22, `${r.ld.id || ""} · ${kd} · e = ${isFinite(r.e) ? mm(r.e) : "∞"} · e_crit = ${isFinite(r.ecrit) ? mm(r.ecrit) : "–"}`, { c: P.mut, fs: 12 })
  return s
}

// ================================================================= KELOMPOK LAS
export function weldDraw(I, lines, res, P, o = {}) {
  const W = o.W || 760, H = o.H || 520, s = root(W, H, P, L("Kelompok las: tegangan per satuan panjang", "Weld group: force per unit length"))
  const xs = lines.flatMap((l) => [l[0], l[2]]), ys = lines.flatMap((l) => [l[1], l[3]])
  const x0 = Math.min(...xs, I.ex), x1 = Math.max(...xs, I.ex), y0 = Math.min(...ys), y1 = Math.max(...ys)
  // bidang gambar: atas 120 px untuk panah Py, bawah 120 px untuk ukuran & legenda
  const top = o.small ? 20 : 120, bot = o.small ? 20 : 120
  const k = Math.min((W - (o.small ? 80 : 300)) / Math.max(x1 - x0, 50), (H - top - bot) / Math.max(y1 - y0, 50)), cx = (o.small ? W / 2 : 320) - (x0 + x1) / 2 * k, cy = top + (H - top - bot) / 2 + (y0 + y1) / 2 * k
  const X = (x) => cx + x * k, Y = (y) => cy - y * k
  if (!o.small) T(s, 20, 30, P.cad ? L("Kelompok las sudut", "Fillet weld group") : L("Kelompok las sudut — metode elastis", "Fillet weld group — elastic method"), { c: P.ink, fs: 14, b: true })
  scaled(s, k * 1000, { lay: { ...LAY, concL: "BAJA", acc: "LAS" }, cap: L("Kelompok las sudut", "Fillet weld group") })
  // profil I (bila bentuk I) sebagai latar
  if (I.shape === "I") colShape(s, { kind: "I", d: I.cd, bf: I.cbf, tf: I.ctf, tw: I.ctw }, (x) => X(x), (y) => Y(y), k, P, { fill: P.concL, op: 0.6 })
  if (I.shape === "circ") s.append(sv("circle", { cx: X(0), cy: Y(0), r: I.wD / 2 * k, fill: P.concL, opacity: 0.6 }))
  for (const [a, b, c, d] of lines) s.append(sv("line", { x1: X(a), y1: Y(b), x2: X(c), y2: Y(d), stroke: P.acc, "stroke-width": Math.max(5, I.w * k * 0.9), "stroke-linecap": "round" }))
  if (!res) return s
  if (P.cad) {
    const xm = Math.max(...xs), xn = Math.min(...xs)
    dim(s, X(xn), Y(y0) + 22, X(xm), Y(y0) + 22, I.shape === "circ" ? `D = ${mm(I.wD)}` : mm(xm - xn), P)
    if (y1 - y0 > 1) dim(s, X(xm) + 28, Y(y1), X(xm) + 28, Y(y0), mm(y1 - y0), P, 0, true)
    T(s, X(xn), Y(y0) + 56, `${L("Las sudut", "Fillet weld")} ${mm(I.w)} · E${Math.round(I.Fexx / 6.895)}XX`, { c: P.ink, fs: 12, b: true })
    return s
  }
  const W0 = res.W, gx = X(W0.xc), gy = Y(W0.yc)
  s.append(sv("line", { x1: gx - 9, y1: gy, x2: gx + 9, y2: gy, stroke: P.ink, "stroke-width": 1.4 })); s.append(sv("line", { x1: gx, y1: gy - 9, x2: gx, y2: gy + 9, stroke: P.ink, "stroke-width": 1.4 }))
  s.append(sv("circle", { cx: gx, cy: gy, r: 5, fill: "none", stroke: P.ink, "stroke-width": 1.2 }))
  if (o.small) return s
  halo(s, gx - 10, gy - 12, L("titik berat las", "weld centroid"), P, { a: "end", c: P.mut })
  // beban
  const ld = res.ld || {}
  if (Math.abs(ld.Py || 0) > 1e-9) { const up = ld.Py > 0, xL = X(I.ex), yA = Y(y1) - 18; arrow(s, xL, up ? yA + 4 : yA - 70, xL, up ? yA - 66 : yA, P.arw || P.ink, 3); halo(s, xL + 10, yA - 50, `Py ${kN(Math.abs(ld.Py))}`, P, { a: "start", b: true }); if (Math.abs(I.ex - W0.xc) > 1) dim(s, gx, Y(y0) + 44, xL, Y(y0) + 44, `ex ${mm(I.ex - W0.xc)}`, P) }
  if (Math.abs(ld.Px || 0) > 1e-9) { const yL = Y(I.ey), rt = ld.Px > 0; arrow(s, rt ? X(x0) - 90 : X(x0) - 20, yL, rt ? X(x0) - 20 : X(x0) - 90, yL, P.arw || P.ink, 3); halo(s, X(x0) - 92, yL - 10, `Px ${kN(Math.abs(ld.Px))}`, P, { a: "start" }) }
  // titik kritis & vektor resultan bidang
  const wv = res.worst, px = X(wv.x + W0.xc), py = Y(wv.y + W0.yc), vm = Math.hypot(wv.fx, wv.fy), kk = 60 / Math.max(vm, 1e-9)
  if (vm > 1e-6) arrow(s, px, py, px + wv.fx * kk, py - wv.fy * kk, P.bad, 2.6)
  s.append(sv("circle", { cx: px, cy: py, r: 6, fill: P.bad, stroke: P.bg, "stroke-width": 1.5 }))
  halo(s, px + 10, py + 22, `f = ${nf(wv.fr, 0)} N/mm`, P, { c: P.bad, a: "start", b: true })
  dim(s, X(x0), Y(y0) + 22, X(Math.max(...xs)), Y(y0) + 22, I.shape === "circ" ? `D = ${mm(I.wD)}` : `${mm(Math.max(...xs) - x0)}`, P)
  if (y1 - y0 > 1) dim(s, X(Math.max(...xs)) + 28, Y(y1), X(Math.max(...xs)) + 28, Y(y0), mm(y1 - y0), P, 0, true)
  const lyy = H - 34
  T(s, 20, lyy, `${L("Las sudut", "Fillet weld")} ${mm(I.w)} · te = 0,707·w = ${nf(res.te, 2)} mm · Lw = ${mm(W0.Lw)} · E${Math.round(I.Fexx / 6.895)}XX`, { c: P.ink, fs: 12, b: true })
  T(s, 20, lyy + 18, L("oranye = garis las · merah = titik dengan resultan gaya terbesar (vektor = komponen bidang)", "orange = weld lines · red = point of largest resultant (vector = in-plane component)"), { c: P.mut, fs: 11 })
  return s
}

// ================================================================= KELOMPOK BAUT
export function boltDraw(I, Ly, res, P, o = {}) {
  const W = o.W || 760, H = o.H || 540, s = root(W, H, P, L("Kelompok baut: gaya per baut", "Bolt group: force per bolt"))
  const top = o.small ? 20 : 130, bot = o.small ? 20 : 110
  const k = Math.min((W - (o.small ? 80 : 300)) / Math.max(Ly.Wp + Math.abs(I.ex), 60), (H - top - bot) / Math.max(Ly.Hp, 60)), cx = o.small ? W / 2 - I.ex * k / 2 : 280, cy = top + (H - top - bot) / 2
  const X = (x) => cx + x * k, Y = (y) => cy - y * k
  scaled(s, k * 1000, { lay: LAY, cap: L("Kelompok baut", "Bolt group") })
  if (!o.small) T(s, 20, 30, P.cad ? L("Kelompok baut", "Bolt group") : L("Kelompok baut — metode elastis (gaya per baut)", "Bolt group — elastic method (force per bolt)"), { c: P.ink, fs: 14, b: true })
  R(s, X(Ly.x0), Y(Ly.y1), Ly.Wp * k, Ly.Hp * k, P.fill || P.bg, P.ink, { sw: 2 })
  const dh = res ? res.dh : I.bd + 2
  // jalur geser blok (kolom kiri ke tepi kanan)
  if (res && !o.small && !P.cad) {
    const xl = Math.min(...Ly.bolts.map((b) => b.x)), yb = Math.min(...Ly.bolts.map((b) => b.y))
    path(s, `M${X(xl)},${Y(Ly.y1)} V${Y(yb)} H${X(Ly.x1)}`, { stroke: P.acc, "stroke-width": 1.8, "stroke-dasharray": "7 5", class: "dz-fade" })
    halo(s, X(Ly.x1) + 6, Y(yb) + 4, L("geser blok", "block shear"), P, { c: P.acc, a: "start" })
  }
  const rmax = res ? Math.max(...res.per.map((b) => b.r), 1e-9) : 1
  for (const b of res ? res.per : Ly.bolts) {
    const crit = res && b === res.crit
    s.append(sv("circle", { cx: X(b.x), cy: Y(b.y), r: lim(P, dh / 2 * k, 4), fill: crit && !P.cad ? P.bad : P.steel, stroke: P.ink, "stroke-width": 1 }))
    if (res && b.r > 1e-6 && !P.cad) { const L0 = 55 * b.r / rmax; arrow(s, X(b.x), Y(b.y), X(b.x) + b.rx / b.r * L0, Y(b.y) - b.ry / b.r * L0, crit ? P.bad : P.acc, 2) }
  }
  if (o.small) return s
  const bx = Ly.bolts, xr = Math.max(...bx.map((b) => b.x)), xl = Math.min(...bx.map((b) => b.x)), yt = Math.max(...bx.map((b) => b.y)), ybm = Math.min(...bx.map((b) => b.y))
  if (I.nr > 1) dim(s, X(Ly.x0) - 26, Y(yt), X(Ly.x0) - 26, Y(yt - I.p), "", P, 0, true)
  if (I.nr > 1) T(s, X(Ly.x0) - 32, (Y(yt) + Y(yt - I.p)) / 2 + 4, `p ${mm(I.p)}`, { c: P.mut, fs: 11, a: "end" })
  dim(s, X(Ly.x0) - 26, Y(Ly.y1), X(Ly.x0) - 26, Y(yt), "", P, 0, true)
  T(s, X(Ly.x0) - 32, (Y(Ly.y1) + Y(yt)) / 2 + 4, `Lev ${mm(I.Lev)}`, { c: P.mut, fs: 11, a: "end" })
  dim(s, X(xr), Y(Ly.y0) + 24, X(Ly.x1), Y(Ly.y0) + 24, `Leh ${mm(I.Leh)}`, P, 32)
  if (I.nc > 1) dim(s, X(xl), Y(Ly.y0) + 24, X(xl + I.g), Y(Ly.y0) + 24, `g ${mm(I.g)}`, P, 32)
  // beban Vy pada eksentrisitas ex
  if (res && Math.abs(res.ld.Vy) > 1e-9 && !P.cad) {
    const xL = X(I.ex), yA = Y(Ly.y1) - 16, dn = res.ld.Vy > 0
    arrow(s, xL, dn ? yA - 70 : yA, xL, dn ? yA - 2 : yA - 68, P.arw || P.ink, 3); halo(s, xL + 10, yA - 52, `Vy ${kN(Math.abs(res.ld.Vy))}`, P, { a: "start", b: true })
    if (Math.abs(I.ex) > 1) { path(s, `M${X(0)},${Y(Ly.y1) - 4} V${Y(Ly.y1) - 28}`, { stroke: P.mut, "stroke-width": 1, "stroke-dasharray": "3 3" }); dim(s, X(0), Y(Ly.y1) - 24, xL, Y(Ly.y1) - 24, `ex ${mm(I.ex)}`, P) }
  }
  if (res && !P.cad) { const c = res.crit, rr = Math.max(dh / 2 * k, 4); halo(s, X(c.x) - rr - 8, Y(c.y) - rr - 4, `${kN(c.r / 1e3)}`, P, { c: P.bad, a: "end", b: true }) }
  T(s, 20, H - 34, `${Ly.bolts.length} × M${I.bd} ${res ? res.g.nm : ""} · ${L("lubang", "hole")} ${nf(dh, 0)} mm · ${L("pelat", "plate")} ${mm(Ly.Wp)} × ${mm(Ly.Hp)} × ${mm(I.tp)}`, { c: P.ink, fs: 12, b: true })
  if (!P.cad) T(s, 20, H - 16, L("panah = gaya geser tiap baut (∝ besar) · merah = baut kritis · putus-putus = jalur geser blok pelat", "arrows = shear on each bolt (∝ magnitude) · red = critical bolt · dashed = plate block-shear path"), { c: P.mut, fs: 11 })
  return s
}

// ================================================================= 3D
const m = (v) => v / 1000
export function bp3d(I, col, G) {
  const S = new Scene({ title: `${L("Pelat dasar", "Base plate")} ${nf(I.N, 0)}×${nf(I.B, 0)}×${nf(I.tp, 0)} · ${G.anchors.length}×M${I.da}`, view: { yaw: 34, pitch: 22 } })
  const N2 = m(I.N2), B2 = m(I.B2), hv = m(Math.min(I.ha, I.hef + 250)), tg = m(I.tg), tp = m(I.tp), N = m(I.N), B = m(I.B)
  // y = arah N (momen), x = arah B
  S.box(-B2 / 2, -N2 / 2, -hv, B2 / 2, N2 / 2, 0, "conc", { g: "fdn", seg: 99, op: 0.42 })       // tembus pandang: angkur tertanam terlihat
  if (tg > 0) S.box(-B / 2 - 0.01, -N / 2 - 0.01, 0, B / 2 + 0.01, N / 2 + 0.01, tg, "lean", { g: "fdn", seg: 99 })
  S.box(-B / 2, -N / 2, tg, B / 2, N / 2, tg + tp, "steel", { g: "s", seg: 99 })
  const z0 = tg + tp, hc = Math.max(m(col.d) * 1.8, 0.45)
  if (col.kind === "pipe") S.cyl([0, 0, z0], [0, 0, z0 + hc], m(col.d) / 2, "steelL", { n: 24, seg: 99 })
  else if (col.kind === "box") S.box(-m(col.bf) / 2, -m(col.d) / 2, z0, m(col.bf) / 2, m(col.d) / 2, z0 + hc, "steelL", { seg: 99 })
  else S.ibar([0, 0, z0], [0, 0, z0 + hc], m(col.d), m(col.bf), m(col.tf), m(col.tw), "steelL", { seg: 99 })
  const ra = m(I.da) / 2
  for (const q of G.anchors) {
    const x = m(q.y), y = m(q.x)
    S.cyl([x, y, -m(I.hef)], [x, y, z0 + 0.06], ra, "galv", { n: 10, seg: 99 })
    S.cyl([x, y, z0], [x, y, z0 + m(I.da) * 0.9], ra * 1.9, "ink", { n: 6, seg: 99 })
    S.cyl([x, y, -m(I.hef) - 0.02], [x, y, -m(I.hef) + 0.01], ra * 2.4, "ink", { n: 6, seg: 99 })
  }
  S.label([B / 2, N / 2, z0], `${L("Pelat", "Plate")} ${nf(I.N, 0)}×${nf(I.B, 0)}×${nf(I.tp, 0)} mm`, { g: "lab" })
  S.label([0, -m(col.d) / 2, z0 + hc * 0.8], `${L("Kolom", "Column")} ${col.name || ""}`, { g: "lab" })
  S.label([m(G.anchors[0].y), m(G.anchors[0].x), -m(I.hef) * 0.6], `${G.anchors.length} × M${I.da} hef ${nf(I.hef, 0)} mm`, { g: "lab" })
  S.label([B2 / 2, -N2 / 2, -hv * 0.5], `Pedestal ${nf(I.N2, 0)}×${nf(I.B2, 0)} fc' ${nf(I.fc, 0)} MPa`, { g: "lab" })
  return S
}
// las: pelat tumpuan tegak (bidang x–z, di belakang y ≥ 0) + batang/pelat tersambung menonjol ke depan (−y), manik las di kedua sisi tiap pelat.
// Seluruh model diangkat di atas z = 0 supaya tidak dipotong bidang tanah mesin 3D.
export function weld3d(I, lines) {
  const S = new Scene({ title: `${L("Kelompok las", "Weld group")} · ${L("las sudut", "fillet")} ${nf(I.w, 0)} mm`, view: { yaw: 40, pitch: 18 } })
  const xs = lines.flatMap((l) => [l[0], l[2]]), zs = lines.flatMap((l) => [l[1], l[3]])
  const pad = 80, zo = m(-Math.min(...zs) + pad) + 0.05, Z = (z) => m(z) + zo
  const x0 = m(Math.min(...xs) - pad), x1 = m(Math.max(...xs) + pad), z0 = Z(Math.min(...zs) - pad), z1 = Z(Math.max(...zs) + pad), tw = m(Math.max(I.tp, 10)), Lm = Math.max((x1 - x0) * 0.8, 0.25)
  S.box(x0, 0, z0, x1, tw, z1, "steel", { seg: 99, dz: [0, 0.6, 0] })
  const bead = m(Math.max(I.w, 4)) * 1.5, t2 = m(Math.max(I.tp, 8))
  if (I.shape === "I") S.ibar([0, 0, zo], [0, -Lm, zo], m(I.cd), m(I.cbf), m(I.ctf), m(I.ctw), "steelL", { seg: 99 })
  else if (I.shape === "circ") S.cyl([0, 0, zo], [0, -Lm, zo], m(I.wD) / 2, "steelL", { n: 28, seg: 99 })
  for (const [a, b, c, d] of lines) {
    const dx = c - a, dz = d - b, Ls = Math.hypot(dx, dz), nx = -dz / Ls, nz = dx / Ls
    if (I.shape !== "I" && I.shape !== "circ") {
      // pelat tersambung tebal t2 sepanjang garis las, menonjol Lm ke depan
      const p = (u, v, y) => [m(a + dx * u) + nx * v, y, Z(b + dz * u) + nz * v]
      const q = [[0, -t2 / 2], [1, -t2 / 2], [1, t2 / 2], [0, t2 / 2]]
      const near = q.map(([u, v]) => p(u, v, 0)), far = q.map(([u, v]) => p(u, v, -Lm))
      S.face(far, "steelL"); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; S.face([near[i], near[j], far[j], far[i]], "steelL") }
      for (const sg of [-1, 1]) { const o = sg * (t2 / 2 + bead / 2); S.bar([m(a) + nx * o, -bead / 2, Z(b) + nz * o], [m(c) + nx * o, -bead / 2, Z(d) + nz * o], bead, bead, "acc", { seg: 99 }) }
    } else S.bar([m(a), -bead / 2, Z(b)], [m(c), -bead / 2, Z(d)], bead, bead, "acc", { seg: 99 })
  }
  S.label([x1, 0, z1], `${L("Las sudut", "Fillet weld")} ${nf(I.w, 0)} mm · Lw ${nf(lines.reduce((s0, l) => s0 + Math.hypot(l[2] - l[0], l[3] - l[1]), 0), 0)} mm`, { g: "lab" })
  S.label([x0, 0, z0], `${L("Pelat tumpuan", "Support plate")} t ${nf(Math.max(I.tp, 10), 0)} mm`, { g: "lab" })
  return S
}
// baut: pelat tersambung (bidang x–z) di depan pelat tumpuan, baut menembus keduanya (sumbu y)
export function bolt3d(I, Ly) {
  const S = new Scene({ title: `${Ly.bolts.length} × M${I.bd} · ${L("pelat", "plate")} ${nf(Ly.Wp, 0)}×${nf(Ly.Hp, 0)}×${nf(I.tp, 0)}`, view: { yaw: 36, pitch: 16 } })
  const tp = m(I.tp), pad = 0.08, zo = -m(Ly.y0) + pad + 0.05       // diangkat di atas z = 0
  // pelat tumpuan di belakang (y ≥ 0), pelat tersambung di depan (−y), kepala baut menghadap penonton
  S.box(m(Ly.x0) - pad, 0, m(Ly.y0) - pad + zo, m(Ly.x1) + pad + 0.08, tp * 1.2, m(Ly.y1) + pad + zo, "steel", { seg: 99, dz: [0, 0.6, 0] })
  S.box(m(Ly.x0), -tp, m(Ly.y0) + zo, m(Ly.x1), 0, m(Ly.y1) + zo, "steelL", { seg: 99, dz: [0, 0.08, 0] })
  const rb = m(I.bd) / 2
  for (const b of Ly.bolts) {
    const x = m(b.x), z = m(b.y) + zo
    S.cyl([x, tp * 1.2 + m(I.bd) * 0.9, z], [x, -tp - 0.002, z], rb, "galv", { n: 10, seg: 99 })
    S.cyl([x, -tp, z], [x, -tp - m(I.bd) * 0.65, z], rb * 1.8, "galv", { n: 6, seg: 99 })
    S.cyl([x, tp * 1.2, z], [x, tp * 1.2 + m(I.bd) * 0.8, z], rb * 1.8, "ink", { n: 6, seg: 99 })
  }
  S.label([m(Ly.x1), -tp, m(Ly.y1) + zo], `${L("Pelat", "Plate")} ${nf(Ly.Wp, 0)}×${nf(Ly.Hp, 0)}×${nf(I.tp, 0)} mm`, { g: "lab" })
  S.label([m(Ly.bolts[0].x), -tp - m(I.bd) * 0.65, m(Ly.bolts[0].y) + zo], `${Ly.bolts.length} × M${I.bd} (${I.nr}×${I.nc}) p ${nf(I.p, 0)}${I.nc > 1 ? ` g ${nf(I.g, 0)}` : ""}`, { g: "lab" })
  return S
}
