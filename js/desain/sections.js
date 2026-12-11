// Pustaka profil baja canai panas (SNI/JIS WF & H, pipa Sch 40, SHS/RHS) dengan properti dihitung dari dimensi.
// Satuan: mm, mm², mm⁴, mm³. Fillet profil I dihitung (luas & inersia) supaya mendekati tabel pabrik.

// [nama, d, bf, tw, tf, r]
const WF = [
  ["WF 150×75", 150, 75, 5, 7, 8], ["WF 200×100", 200, 100, 5.5, 8, 11], ["WF 250×125", 250, 125, 6, 9, 12], ["WF 300×150", 300, 150, 6.5, 9, 13],
  ["WF 350×175", 350, 175, 7, 11, 14], ["WF 400×200", 400, 200, 8, 13, 16], ["WF 450×200", 450, 200, 9, 14, 18], ["WF 500×200", 500, 200, 10, 16, 20],
  ["WF 600×200", 600, 200, 11, 17, 22], ["WF 194×150", 194, 150, 6, 9, 13], ["WF 244×175", 244, 175, 7, 11, 16], ["WF 294×200", 294, 200, 8, 12, 18],
  ["WF 340×250", 340, 250, 9, 14, 20], ["WF 390×300", 390, 300, 10, 16, 22], ["WF 440×300", 440, 300, 11, 18, 24], ["WF 488×300", 488, 300, 11, 18, 26],
  ["WF 588×300", 588, 300, 12, 20, 28],
  ["H 100×100", 100, 100, 6, 8, 10], ["H 125×125", 125, 125, 6.5, 9, 10], ["H 150×150", 150, 150, 7, 10, 11], ["H 175×175", 175, 175, 7.5, 11, 12],
  ["H 200×200", 200, 200, 8, 12, 13], ["H 250×250", 250, 250, 9, 14, 16], ["H 300×300", 300, 300, 10, 15, 18], ["H 350×350", 350, 350, 12, 19, 20],
  ["H 400×400", 400, 400, 13, 21, 22],
]
// [nama, D, t]
const PIPE = [["Pipa 2\" Sch 40", 60.3, 3.91], ["Pipa 3\" Sch 40", 88.9, 5.49], ["Pipa 4\" Sch 40", 114.3, 6.02], ["Pipa 6\" Sch 40", 168.3, 7.11],
  ["Pipa 8\" Sch 40", 219.1, 8.18], ["Pipa 10\" Sch 40", 273.1, 9.27], ["Pipa 12\" Sch 40", 323.9, 9.53]]
// [nama, H (tinggi), B (lebar), t]
const BOX = [["SHS 100×100×4", 100, 100, 4], ["SHS 100×100×6", 100, 100, 6], ["SHS 150×150×6", 150, 150, 6], ["SHS 150×150×8", 150, 150, 8],
  ["SHS 200×200×8", 200, 200, 8], ["SHS 200×200×10", 200, 200, 10], ["SHS 250×250×10", 250, 250, 10], ["RHS 150×100×6", 150, 100, 6],
  ["RHS 200×100×6", 200, 100, 6], ["RHS 250×150×8", 250, 150, 8], ["RHS 300×200×10", 300, 200, 10]]

// profil I/H: sayap ganda + badan + 4 fillet (seperempat lingkaran cekung, luas (1 − π/4)r², pusat 0,2234r dari sudut)
export function iProps(d, bf, tw, tf, r = 0) {
  const hw = d - 2 * tf, af = (1 - Math.PI / 4) * r * r, yf = d / 2 - tf - 0.2234 * r, xf = tw / 2 + 0.2234 * r
  const A = 2 * bf * tf + hw * tw + 4 * af
  const Ix = (bf * d ** 3 - (bf - tw) * hw ** 3) / 12 + 4 * af * yf * yf
  const Iy = 2 * tf * bf ** 3 / 12 + hw * tw ** 3 / 12 + 4 * af * xf * xf
  const Zx = bf * tf * (d - tf) + tw * hw * hw / 4 + 4 * af * yf
  const Zy = bf * bf * tf / 2 + hw * tw * tw / 4 + 4 * af * xf
  const ho = d - tf, J = (2 * bf * tf ** 3 + ho * tw ** 3) / 3, Cw = Iy * ho * ho / 4
  const Sx = 2 * Ix / d, Sy = 2 * Iy / bf
  return { kind: "I", d, bf, tw, tf, r, A, Ix, Iy, Zx, Zy, Sx, Sy, rx: Math.sqrt(Ix / A), ry: Math.sqrt(Iy / A), J, Cw, ho, rts: Math.sqrt(Math.sqrt(Iy * Cw) / Sx), Aw: d * tw }
}
export function pipeProps2(D, t) {
  const Di = D - 2 * t, A = Math.PI / 4 * (D * D - Di * Di), I = Math.PI / 64 * (D ** 4 - Di ** 4), Z = (D ** 3 - Di ** 3) / 6
  return { kind: "pipe", D, t, d: D, bf: D, A, Ix: I, Iy: I, Zx: Z, Zy: Z, Sx: 2 * I / D, Sy: 2 * I / D, rx: Math.sqrt(I / A), ry: Math.sqrt(I / A), J: 2 * I, Cw: 0, Aw: A / 2 }
}
export function boxProps(H, B, t) {
  const hi = H - 2 * t, bi = B - 2 * t, A = B * H - bi * hi
  const Ix = (B * H ** 3 - bi * hi ** 3) / 12, Iy = (H * B ** 3 - hi * bi ** 3) / 12
  const Zx = B * H * H / 4 - bi * hi * hi / 4, Zy = H * B * B / 4 - hi * bi * bi / 4
  const J = 2 * t * (B - t) ** 2 * (H - t) ** 2 / ((B - t) + (H - t))
  return { kind: "box", d: H, bf: B, t, A, Ix, Iy, Zx, Zy, Sx: 2 * Ix / H, Sy: 2 * Iy / B, rx: Math.sqrt(Ix / A), ry: Math.sqrt(Iy / A), J, Cw: 0, Aw: 2 * (H - 2 * t) * t }
}

export const SECTIONS = (() => {
  const o = {}
  for (const [n, d, bf, tw, tf, r] of WF) o[n] = { name: n, ...iProps(d, bf, tw, tf, r) }
  for (const [n, D, t] of PIPE) o[n] = { name: n, ...pipeProps2(D, t) }
  for (const [n, H, B, t] of BOX) o[n] = { name: n, ...boxProps(H, B, t) }
  for (const k in o) o[k].kgm = o[k].A * 7.85e-3                       // kg/m (ρ = 7850 kg/m³)
  return o
})()
export const SEC_NAMES = Object.keys(SECTIONS)
export const secOf = (name) => SECTIONS[name] || SECTIONS["WF 300×150"]
export const STEEL = { BJ37: { nm: "BJ 37 (Fy 240)", Fy: 240, Fu: 370 }, BJ41: { nm: "BJ 41 (Fy 250)", Fy: 250, Fu: 410 }, BJ50: { nm: "BJ 50 (Fy 290)", Fy: 290, Fu: 500 },
  A36: { nm: "ASTM A36", Fy: 250, Fu: 400 }, A572: { nm: "ASTM A572 Gr.50", Fy: 345, Fu: 450 }, A992: { nm: "ASTM A992", Fy: 345, Fu: 450 } }
export const steelOpts = () => Object.fromEntries(Object.entries(STEEL).map(([k, v]) => [k, v.nm]))
export const secOpts = (f) => Object.fromEntries(SEC_NAMES.filter((n) => !f || f(SECTIONS[n])).map((n) => [n, n]))
