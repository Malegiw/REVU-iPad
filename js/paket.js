// Paket proyek: satu file .json berisi seluruh pekerjaan (data proyek, bank data tanah, masukan semua modul, susut & harga satuan), semua simpanan
// bernama, dan nilai parameter RTS yang ditetapkan. Dipakai untuk memindahkan proyek ke perangkat atau orang lain, dan sebagai cadangan.
// Bagian atas file berbentuk simpanan biasa ({ P, S }), jadi versi app yang lebih lama tetap bisa membuka pekerjaan utamanya.
// Fungsi murni: tidak menyentuh penyimpanan (lihat simpan.js). Isi file berasal dari luar: nama, id, waktu, dan nilai RTS dibersihkan dulu.
import { L } from "./desain/core.js"
import { cleanPin } from "./rts_store.js"

export const PACK_V = 1
export const MAX_FILE = 25e6                      // batas ukuran file yang dibaca (byte)
const isObj = (o) => !!(o && typeof o === "object" && !Array.isArray(o))
export const isSnap = (o) => isObj(o) && isObj(o.P) && isObj(o.S)
export const isPack = (o) => isSnap(o) && o.kind === "pack"
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const okId = (v) => typeof v === "string" && /^[a-z0-9]{4,32}$/.test(v)
const okTs = (v) => (typeof v === "number" && isFinite(v) && v > 0 && v < 1e14 ? v : 0)
const okMod = (v) => (typeof v === "string" && /^[a-z]{2,16}$/.test(v) ? v : "")
const nameOf = (v, d) => String(typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, 80) || d
const projOf = (P) => (P.info && typeof P.info.name === "string" ? P.info.name.slice(0, 80) : "")

// kunci prototipe dibuang saat membaca file dari luar (tidak pernah dipakai app)
export function parseFile(txt) {
  let o
  try { o = JSON.parse(txt, (k, v) => (k === "__proto__" || k === "constructor" || k === "prototype" ? undefined : v)) } catch (e) { throw new Error(L("File bukan JSON yang valid.", "The file is not valid JSON.")) }
  if (!isSnap(o)) throw new Error(L("File ini bukan simpanan atau paket YMD-CAL (tidak ada data proyek & desain).", "This file is not a YMD-CAL save or pack (no project & design data)."))
  return o
}
// snap = { P, S } pekerjaan saat ini; saves = daftar simpanan; pins = parameter RTS; cur = id simpanan yang sedang dibuka
export const packOf = ({ name, mod, snap, saves = [], pins = {}, cur = "", ts = Date.now() }) => ({ app: "YMD-CAL", kind: "pack", v: PACK_V, name, mod: mod || "", ts, proj: projOf(snap.P), P: snap.P, S: snap.S, cur,
  pins, saves: saves.map(({ id, name: n, mod: m, ts: t, P, S }) => ({ id, name: n, mod: m, ts: t, P, S })) })
// isi file → paket bersih; bad = jumlah simpanan rusak yang dilewati
export function readPack(o) {
  const src = Array.isArray(o.saves) ? o.saves : [], ids = new Set(), saves = []
  for (const s of src) {
    if (!isSnap(s)) continue
    const id = okId(s.id) && !ids.has(s.id) ? s.id : uid(); ids.add(id)
    saves.push({ id, name: nameOf(s.name, L("Tanpa nama", "Untitled")), mod: okMod(s.mod), ts: okTs(s.ts) || 1, proj: projOf(s.P), P: s.P, S: s.S })
  }
  const pins = {}
  for (const [k, p] of Object.entries(isObj(o.pins) ? o.pins : {}).slice(0, 400)) { const c = k.length <= 80 && cleanPin(p); if (c) pins[k] = c }
  return { name: nameOf(o.name, projOf(o.P) || L("Paket proyek", "Project pack")), mod: okMod(o.mod), ts: okTs(o.ts) || 1, proj: projOf(o.P), P: o.P, S: o.S, cur: ids.has(o.cur) ? o.cur : "", pins, saves, bad: src.length - saves.length }
}
const same = (a, b) => JSON.stringify([a.P, a.S]) === JSON.stringify([b.P, b.S])
// simpanan paket dibandingkan dengan daftar di perangkat ini: baru, lebih baru dari yang di sini, sama, atau lebih lama (dilewati).
// withWork: pekerjaan utama paket ikut ditambahkan sebagai simpanan (mode "tambah simpanan saja")
export function planPack(pack, list, withWork = false) {
  const R = { add: [], upd: [], same: 0, old: 0 }, byId = new Map(list.map((x) => [x.id, x]))
  const inc = withWork && !pack.saves.some((s) => same(s, pack)) ? [{ id: "pk" + Math.round(pack.ts).toString(36), name: pack.name, mod: pack.mod, ts: pack.ts, proj: pack.proj, P: pack.P, S: pack.S }, ...pack.saves] : pack.saves
  for (const s of inc) {
    const c = byId.get(s.id)
    if (c) { if (s.ts > c.ts) R.upd.push(s); else if (s.ts === c.ts) R.same++; else R.old++ }
    else if (list.some((x) => x.ts === s.ts && same(x, s))) R.same++          // pernah diimpor satuan (id berbeda)
    else R.add.push(s)
  }
  return R
}
// daftar simpanan sesudah paket digabung; tidak ada simpanan di perangkat ini yang dihapus. Nama kembar diberi akhiran.
export function mergeList(list, plan) {
  const upd = new Map(plan.upd.map((s) => [s.id, s])), out = list.map((x) => upd.get(x.id) || x)
  const used = new Set(out.map((x) => x.name.toLowerCase())), add = []
  for (const s of plan.add) {
    let nm = s.name
    for (let i = 1; used.has(nm.toLowerCase()); i++) nm = `${s.name.slice(0, 66)} (${L("paket", "pack")}${i > 1 ? " " + i : ""})`
    used.add(nm.toLowerCase()); add.push({ ...s, name: nm })
  }
  return [...add.sort((a, b) => b.ts - a.ts), ...out]
}
// parameter RTS paket → parameter di sini: per butir yang lebih baru menang; yang sudah dihapus di sini sesudahnya tidak dihidupkan lagi
export function mergePins(cur, inc, del = {}) {
  const out = { ...cur }; let n = 0
  for (const [k, p] of Object.entries(inc)) if (p.at > (del[k] || 0) && (!out[k] || p.at > (out[k].at || 0))) { out[k] = p; n++ }
  return { pins: out, n }
}
