// Persyaratan RTS (Rokan Technical Standard) untuk semua modul Desain.
// Nilai yang ditetapkan di tab RTS → Parameter (localStorage "ymd.rts.v1", disimpan di perangkat) dibandingkan dengan masukan tiap modul,
// menjadi pemeriksaan "Persyaratan RTS" di hasil (ikut status, lembar hitung, PDF & Excel), dan bisa "diterapkan" ke masukan dengan satu ketukan.
// Fungsi murni kecuali loadPins (membaca localStorage). Arah pembanding:
//   fc', selimut, kedalaman, FS, kecepatan angin, pemadatan, CBR, jagaan, V min, kemiringan saluran: nilai desain ≥ syarat RTS
//   fy tulangan, Fy baja / tiang, FEXX las, batas penurunan izin, V maks: nilai desain ≤ nilai RTS (memakai mutu lebih tinggi dari yang disyaratkan = tidak aman)
//   baut angkur: mutu harus sama dengan yang disyaratkan.
import { L, nf, chk } from "./core.js"
import { PARAMS, pinNumber, fold } from "../rts.js"
import { ANCHOR, GRADES } from "./steel.js"
import { STEEL } from "./sections.js"

export const RTS_KEY = "ymd.rts.v1"
export function loadPins() {
  try { const o = JSON.parse(localStorage.getItem(RTS_KEY) || "null"); return o && o.pins && typeof o.pins === "object" ? o.pins : {} } catch (e) { return {} }
}
const PAR = (id) => PARAMS.find((p) => p.id === id)
export const hasPins = (pins) => !!pins && Object.keys(pins).some((k) => pins[k] && PAR(k))

// ---------------------------------------------------------------- nilai syarat RTS
const ksi = (n) => n * 6.89476
// Fy (MPa) dari nama mutu baja / tiang pipa
export function gradeFy(t) {
  const s = String(t || "").toUpperCase().replace(/\s+/g, " ")
  const gr = (s.match(/\b(?:GRADE|GR\.?)\s*([A-Z]?\d{0,3}[A-Z]?)\b/) || [])[1] || ""
  if (/A ?992/.test(s)) return 345
  if (/A ?572/.test(s)) { const n = parseInt(gr, 10); return n >= 30 && n <= 70 ? Math.round(ksi(n)) : 345 }
  if (/\bA ?36\b/.test(s)) return 250
  if (/A ?252/.test(s)) return gr === "1" ? 207 : gr === "3" ? 310 : 241
  if (/A ?53\b/.test(s)) return gr === "A" ? 207 : 241
  if (/A ?106/.test(s)) return 241
  if (/A ?500/.test(s)) return gr === "C" ? 317 : gr === "D" ? 345 : 290
  const x = s.match(/\bX ?(42|46|52|56|60|65|70)\b/); if (x) return Math.round(ksi(Number(x[1])))
  const bj = s.match(/\bBJ ?(34|37|41|50|55)\b/); if (bj) return { 34: 210, 37: 240, 41: 250, 50: 290, 55: 410 }[bj[1]]
  if (/SS ?400/.test(s)) return 245
  const en = s.match(/\bS ?(235|275|355|420|460)\b/); if (en) return Number(en[1])
  return null
}
// FEXX (MPa) dari elektroda E60XX / E70XX / E7018 …
export function weldMPa(t) { const m = String(t || "").toUpperCase().match(/\bE ?(60|70|80|90|100|110)(?:\d{2}|XX)?\b/); return m ? Math.round(ksi(Number(m[1]))) : null }
// angka syarat dalam satuan pembanding baris
export function limOf(pid, pin) {
  if (!pin) return null
  const t = String(pin.txt || "")
  if (pid === "steel" || pid === "pile") { const g = gradeFy(t); if (g) return g; const n = pinNumber(pin, { unit: "MPa" }); return n != null && n >= 150 && n <= 900 ? n : null }
  if (pid === "weld") { const w = weldMPa(t); if (w) return w; const n = pinNumber(pin, { unit: "MPa" }); return n != null && n >= 350 && n <= 900 ? n : null }
  if (pid === "dslope") { const n = pinNumber(pin, PAR(pid)); return n == null ? null : /%/.test(t) ? n / 100 : n }
  if (pid === "freeboard" && /%/.test(t)) return null
  if (pid === "bolt") return null
  const n = pinNumber(pin, PAR(pid))
  return n != null && isFinite(n) ? n : null
}
// kunci tabel mutu yang cocok dengan teks RTS
const ANCH_RX = { F1554_105: /F ?1554.*\b105\b/, F1554_55: /F ?1554.*\b55\b/, F1554_36: /F ?1554/, A307: /A ?307/, ISO88: /\b8\.8\b/, ISO46: /\b4\.6\b/ }
export function anchorKey(t) { const s = String(t || "").toUpperCase(); return Object.keys(ANCH_RX).find((k) => ANCH_RX[k].test(s)) || null }
const STEEL_RX = { A992: /A ?992/, A572: /A ?572/, A36: /\bA ?36\b/, BJ37: /\bBJ ?37\b/, BJ41: /\bBJ ?41\b/, BJ50: /\bBJ ?50\b/ }
const PIPE_RX = { A252_3: /A ?252.*\b(?:GRADE|GR\.?) ?3\b/, A252_2: /A ?252/, X52: /\bX ?52\b/, A53B: /A ?53\b/, A500C: /A ?500/, BJ41: /\bBJ ?41\b/ }
// kunci mutu untuk diterapkan: nama cocok, atau mutu dengan Fy terbesar ≤ syarat (konservatif)
export function gradeKey(table, rx, t, lim, fyOf) {
  const s = String(t || "").toUpperCase()
  const k = Object.keys(rx).find((x) => rx[x].test(s) && table[x])
  if (k) return k
  if (lim == null) return null
  const c = Object.keys(table).filter((x) => fyOf(table[x]) <= lim + 0.5).sort((a, b) => fyOf(table[b]) - fyOf(table[a]))
  return c[0] || null
}

// ---------------------------------------------------------------- peta masukan modul
const CONC = ["tangki", "vessel", "dinamis", "trafo", "pipesup", "gedung"]
const DEEPM = ["tangki", "vessel", "dinamis", "trafo", "pipesup", "gedung"]
const WINDM = ["tangki", "vessel", "trafo", "pipesup", "pole", "gedung"]
const isDeep = (s, out) => (out && out.fdType ? out.fdType === "deep" : s.fdType === "deep")
// f: { pid, m, key, lab, k (pengali masukan → satuan pembanding), when(st,out), type, noApply, nd (desimal tampilan) }
const FIELDS = () => [
  ...CONC.map((m) => ({ pid: "fc", m, key: "fc", lab: "fc'" })),
  { pid: "fc", m: "sambungan", key: "fc", lab: L("fc' pedestal (angkur)", "pedestal fc' (anchors)"), when: (s) => s.ctype === "base" },
  { pid: "fc", m: "jalan", key: "fc", lab: L("fc' pelat beton", "slab fc'"), when: (s) => s.pv === "rigid" },
  ...[["dinding", (s) => s.type !== "grav"], ["tanggul", (s) => s.wt === "conc"]].flatMap(([m, when]) => [{ pid: "fc", m, key: "fc", lab: L("fc' dinding", "wall fc'"), when }, { pid: "fy", m, key: "fy", lab: L("fy dinding", "wall fy"), when }, { pid: "cover", m, key: "cover", lab: L("selimut batang dinding", "wall stem cover"), when }]),
  { pid: "fc", m: "tiang", key: "fcc", lab: "fc' pile cap" }, { pid: "fc", m: "tiang", key: "fcp", lab: L("fc' beton isi tiang", "pile infill fc'") },
  ...DEEPM.map((m) => ({ pid: "fc", m, key: "pfc", lab: L("fc' tiang bor (tiang modul)", "bored pile fc' (module pile)"), when: (s, o) => isDeep(s, o) && s.pSrc === "own" && s.pk === "bored" })),
  ...CONC.map((m) => ({ pid: "fy", m, key: "fy", lab: "fy" })),
  { pid: "fy", m: "gedung", key: "fyt", lab: L("fy sengkang", "fy stirrups") }, { pid: "fy", m: "tiang", key: "fyc", lab: "fy pile cap" }, { pid: "fy", m: "tiang", key: "fyd", lab: "fy dowel" },
  ...CONC.map((m) => ({ pid: "cover", m, key: "cover", lab: L("selimut", "cover") })),
  ...["vessel", "trafo", "gedung", "pipesup"].map((m) => ({ pid: "depth", m, key: "Df", lab: L("kedalaman dasar Df", "base depth Df"), k: 1000, when: (s, o) => !isDeep(s, o) })),
  { pid: "depth", m: "dinamis", key: "emb", lab: L("kedalaman tertanam", "embedment"), k: 1000, when: (s, o) => !isDeep(s, o) },
  { pid: "bolt", m: "vessel", key: "bg", lab: L("baut angkur", "anchor bolts"), type: "anchor" },
  { pid: "bolt", m: "pipesup", key: "bg", lab: L("baut angkur", "anchor bolts"), type: "anchor" },
  { pid: "bolt", m: "sambungan", key: "agrade", lab: L("angkur base plate", "base plate anchors"), type: "anchor", when: (s) => s.ctype === "base" },
  { pid: "steel", m: "rangka", key: "grade", lab: L("mutu baja rangka", "frame steel grade"), type: "steel" },
  { pid: "steel", m: "sambungan", key: "pg", lab: L("mutu base plate", "base plate grade"), type: "steel", when: (s) => s.ctype === "base" },
  { pid: "steel", m: "sambungan", key: "wpg", lab: L("mutu baja (las)", "steel grade (weld)"), type: "steel", when: (s) => s.ctype === "weld" },
  { pid: "steel", m: "sambungan", key: "bpg", lab: L("mutu pelat (baut)", "plate grade (bolts)"), type: "steel", when: (s) => s.ctype === "bolt" },
  { pid: "steel", m: "pipesup", key: "grade", fy: "Fy", lab: L("mutu baja penyangga", "support steel grade"), type: "pipe" },
  { pid: "pile", m: "tiang", key: "grade", fy: "Fy", lab: L("mutu baja tiang", "pile steel grade"), type: "pipe" },
  { pid: "pile", m: "pole", key: "grade", fy: "Fy", lab: L("mutu baja pole & tiang", "pole & pile steel grade"), type: "pipe" },
  ...DEEPM.map((m) => ({ pid: "pile", m, key: "pFy", lab: L("Fy tiang pipa (tiang modul)", "pipe pile Fy (module pile)"), when: (s, o) => isDeep(s, o) && s.pSrc === "own" && (s.pk || "pipe") === "pipe" })),
  { pid: "weld", m: "sambungan", key: "Fexx", lab: L("elektroda las", "weld electrode"), type: "fexx", when: (s) => s.ctype === "weld" },
  { pid: "weld", m: "pipesup", key: "FEXX", lab: "FEXX" }, { pid: "weld", m: "pole", key: "FEXX", lab: "FEXX" },
  ...DEEPM.map((m) => ({ pid: "fs", m, key: "pfsC", lab: L("FS tekan tiang (tiang modul)", "pile compression FS (module pile)"), nd: 2, when: (s, o) => isDeep(s, o) && s.pSrc === "own" })),
  { pid: "wind", m: "angin", key: "V", lab: L("kecepatan angin V (modul)", "wind speed V (module)"), nd: 1, when: (s) => s.wsrc === "own" },
  { pid: "cbr", m: "jalan", key: "cbr", lab: L("CBR tanah dasar rencana", "design subgrade CBR"), nd: 1, noApply: true },
  { pid: "compact", m: "galian", key: "comp", lab: L("pemadatan timbunan", "fill compaction"), nd: 0 },
  { pid: "compact", m: "jalan", key: "comp", lab: L("pemadatan tanah dasar", "subgrade compaction"), nd: 0 },
  { pid: "vmin", m: "drainase", key: "vmin", lab: L("kriteria V minimum", "minimum V criterion"), nd: 2 },
  { pid: "freeboard", m: "drainase", key: "W", lab: L("tinggi jagaan W", "freeboard W"), k: 1000 },
]
const UNIT = { fc: "MPa", fy: "MPa", cover: "mm", depth: "mm", steel: "MPa", pile: "MPa", weld: "MPa", fs: "", wind: "m/s", cbr: "%", compact: "%", vmin: "m/s", vmax: "m/s", freeboard: "mm", settle: "mm", dslope: "%" }
const CMP = { fy: "max", steel: "max", pile: "max", weld: "max", settle: "max", vmax: "max", bolt: "spec" }
const cmpOf = (pid) => CMP[pid] || "min"
const pidLab = (pid) => { const p = PAR(pid); return p ? L(...p.lab) : pid }

// baris persyaratan untuk satu modul: [{ pid, plab, lab, cmp, unit, val, valTxt, lim, limTxt, ok, src, tgt, key, apply, note }]
// st: masukan modul; out: hasil modul (penurunan, jenis pondasi, kecepatan drainase); c: konteks (bear, pile, wind); pins: nilai RTS
export function reqRows(modId, st, out, c, pins) {
  const rows = []
  if (!hasPins(pins) || !st) return rows
  const add = (pid, o) => {
    const pin = pins[pid]; if (!pin) return
    const cmp = o.cmp || cmpOf(pid), unit = o.unit ?? UNIT[pid] ?? "", lim = o.lim !== undefined ? o.lim : limOf(pid, pin)
    let ok = o.ok
    if (ok === undefined) ok = lim == null || o.val == null || !isFinite(o.val) ? null : cmp === "max" ? o.val <= lim * (1 + 1e-6) + 1e-9 : o.val >= lim * (1 - 1e-6) - 1e-9
    rows.push({ ...o, pid, plab: pidLab(pid), cmp, unit, lim, limTxt: o.limTxt || pin.txt, src: pin.src || "", ok, nd: o.nd ?? (unit === "mm" || unit === "MPa" || unit === "%" ? 0 : 2) })
  }
  for (const f of FIELDS()) {
    if (f.m !== modId || !(f.key in st) || (f.when && !f.when(st, out))) continue
    const pin = pins[f.pid]; if (!pin) continue
    const base = { lab: f.lab, key: f.key, tgt: "mod", nd: f.nd }
    if (f.type === "anchor") {
      const want = anchorKey(pin.txt), cur = st[f.key], g = ANCHOR[cur]
      const ok = want ? cur === want : g ? (fold(pin.txt).replace(/\W/g, "").includes(fold(g.nm).replace(/\W/g, "").slice(0, 6)) || null) : null
      add(f.pid, { ...base, val: null, valTxt: g ? g.nm : String(cur), cmp: "spec", unit: "", lim: null, ok, apply: want && !ok ? (t) => { t.st[f.key] = want } : null, toTxt: want ? ANCHOR[want].nm : "" })
      continue
    }
    if (f.type === "steel" || f.type === "pipe") {
      const tbl = f.type === "steel" ? STEEL : GRADES, rx = f.type === "steel" ? STEEL_RX : PIPE_RX, fyOf = (g) => g.Fy ?? g.fy
      const lim = limOf(f.pid, pin), g = tbl[st[f.key]], val = f.fy ? Number(st[f.fy]) : g ? fyOf(g) : null
      const key = gradeKey(tbl, rx, pin.txt, lim, fyOf)
      add(f.pid, { ...base, val, valTxt: `${g ? g.nm : st[f.key]}${f.fy ? ` · Fy ${nf(val, 0)} MPa` : ""}`, lim, unit: "MPa",
        apply: key || (f.fy && lim) ? (t) => { if (key) { t.st[f.key] = key; if (f.fy) t.st[f.fy] = fyOf(tbl[key]) } else t.st[f.fy] = lim } : null,
        toTxt: key ? tbl[key].nm : lim ? `Fy ${nf(lim, 0)} MPa` : "" })
      continue
    }
    if (f.type === "fexx") {
      const lim = limOf("weld", pin), val = Number(st[f.key]), opts = [413, 482, 551]
      const pick = lim ? opts.filter((x) => x <= lim + 2).pop() || 413 : null
      add("weld", { ...base, val, valTxt: `E${Math.round(val / 6.895)}XX`, lim, unit: "MPa", ok: lim == null ? null : val <= lim + 2, apply: pick ? (t) => { t.st[f.key] = pick } : null, toTxt: pick ? `E${Math.round(pick / 6.895)}XX` : "" })
      continue
    }
    const k = f.k || 1, val = Number(st[f.key]) * k, lim = limOf(f.pid, pin)
    add(f.pid, { ...base, val, lim, apply: f.noApply || lim == null ? null : (t) => { t.st[f.key] = Math.round((lim / k) * 1e4) / 1e4 } })
  }
  // tingkat proyek: kecepatan angin (kartu Desain), FS (tab Tanah), batas penurunan (kriteria penurunan)
  const W = c && c.wind
  if (pins.wind && W && W.V != null && (WINDM.includes(modId) || (modId === "angin" && st.wsrc !== "own")))
    add("wind", { lab: L("kecepatan angin dasar V (data proyek)", "basic wind speed V (project data)"), val: W.V, tgt: "site", key: "V", nd: 1, apply: (t) => { const l = limOf("wind", pins.wind); if (l != null) t.site.V = Math.round(l * 10) / 10 } })
  if (pins.fs && c) {
    if (isDeep(st, out) && st.pSrc !== "own" && c.pile && (DEEPM.includes(modId) || modId === "tiang"))
      add("fs", { lab: L("FS tekan tiang (tiang rencana, tab Tanah)", "pile compression FS (design pile, Soil tab)"), val: c.pile.fsC, tgt: "proj", key: "pile.fsC", nd: 2, apply: (t) => { const l = limOf("fs", pins.fs); if (l != null) t.P.pile.fsC = l } })
    else if (modId === "tiang" && c.pile) add("fs", { lab: L("FS tekan tiang (tab Tanah)", "pile compression FS (Soil tab)"), val: c.pile.fsC, tgt: "proj", key: "pile.fsC", nd: 2, apply: (t) => { const l = limOf("fs", pins.fs); if (l != null) t.P.pile.fsC = l } })
    else if (!isDeep(st, out) && CONC.includes(modId) && c.bear && st.qaSrc !== "manual")
      add("fs", { lab: L("FS daya dukung dangkal (tab Tanah)", "shallow bearing FS (Soil tab)"), val: c.bear.FS, tgt: "proj", key: "bear.FS", nd: 2, apply: (t) => { const l = limOf("fs", pins.fs); if (l != null) t.P.bear.FS = l } })
  }
  const sc = out && (out.settleCase || out.settle)
  if (pins.settle && sc && sc.allow != null && !sc.error) {
    const own = st.sAllow > 0, deep = sc.kind === "deep", tank = modId === "tangki"
    // tangki: kriteria penurunan sendiri (API 650/653 — tepi & dasar fleksibel), bukan batas pondasi peralatan → periksa manual
    if (tank) { add("settle", { lab: L("batas penurunan izin tangki (API 653)", "tank allowable settlement (API 653)"), val: sc.allow, tgt: own ? "mod" : "proj", key: own ? "sAllow" : "settle.allow", nd: 0, ok: null, apply: null }) }
    else add("settle", { lab: own ? L("batas penurunan izin (modul)", "allowable settlement (module)") : deep ? L("batas penurunan izin tiang (kriteria proyek)", "piled allowable settlement (project criteria)") : L("batas penurunan izin dangkal (kriteria proyek)", "shallow allowable settlement (project criteria)"),
      val: sc.allow, tgt: own ? "mod" : "proj", key: own ? "sAllow" : deep ? "settle.allowDeep" : "settle.allow", nd: 0,
      apply: (t) => { const l = limOf("settle", pins.settle); if (l == null) return; if (own) t.st.sAllow = l; else if (deep) t.P.settle.allowDeep = l; else t.P.settle.allow = l } })
  }
  // drainase: kecepatan aktual jaringan & kemiringan ruas
  if (modId === "drainase" && out && out.res && Array.isArray(out.res.rows)) {
    const rs = out.res.rows.filter((r) => r.Q > 0)
    if (rs.length) {
      const lo = rs.reduce((a, r) => (r.V < a.V ? r : a)), hi = rs.reduce((a, r) => (r.V > a.V ? r : a))
      add("vmin", { lab: `${L("V terkecil", "lowest V")} (${L("ruas", "segment")} ${lo.s.id})`, val: Math.round(lo.V * 100) / 100, tgt: "res", nd: 2 })
      add("vmax", { lab: `${L("V terbesar", "highest V")} (${L("ruas", "segment")} ${hi.s.id})`, val: Math.round(hi.V * 100) / 100, tgt: "res", nd: 2 })
    }
    const sg = (st.segs || []).filter((s) => s.S > 0)
    if (sg.length) { const m = sg.reduce((a, s) => (s.S < a.S ? s : a)); add("dslope", { lab: `${L("kemiringan terkecil", "flattest slope")} (${L("ruas", "segment")} ${m.id})`, val: m.S, valTxt: `${nf(m.S * 100, 2)} %`, unit: "", lim: limOf("dslope", pins.dslope), limTxt: pins.dslope ? pins.dslope.txt : "", tgt: "res", nd: 4 }) }
  }
  return rows
}

// teks nilai untuk tabel
export function valTxt(r) { return r.valTxt != null ? r.valTxt : r.val == null ? "–" : `${nf(r.val, r.nd)}${r.unit ? " " + r.unit : ""}` }
export function limTxt(r) {
  const sg = r.cmp === "min" ? "≥ " : r.cmp === "max" ? "≤ " : ""
  if (r.cmp === "spec" || r.lim == null) return String(r.limTxt || "–")
  if (r.pid === "dslope") return `${sg}${nf(r.lim * 100, 2)} %`
  return `${sg}${nf(r.lim, Number.isInteger(r.lim) ? 0 : Math.max(1, r.nd))}${r.unit ? " " + r.unit : ""}`
}
// keterangan perubahan bila diterapkan
export function applyTxt(r) {
  if (!r.apply) return ""
  if (r.toTxt) return `${valTxt(r)} → ${r.toTxt}`
  return `${valTxt(r)} → ${r.pid === "dslope" ? nf(r.lim * 100, 2) + " %" : `${nf(r.lim, Number.isInteger(r.lim) ? 0 : Math.max(1, r.nd))}${r.unit ? " " + r.unit : ""}`}`
}

// pemeriksaan untuk daftar cek modul (grup "Persyaratan RTS"); nilai yang tak bisa dibandingkan → info "periksa manual"
export const RTS_GRP = () => L("Persyaratan RTS", "RTS requirements")
export function rtsChecks(rows) {
  return rows.map((r) => {
    const item = `${r.plab} — ${r.lab}`, ref = r.src ? `RTS ${r.src}` : L("RTS (isi manual)", "RTS (entered manually)")
    let c
    if (r.ok == null) c = chk(RTS_GRP(), item, ref, 0, 1, "", { info: true, note: `${L("desain", "design")} ${valTxt(r)} · RTS ${r.limTxt} — ${L("periksa manual", "check manually")}` })
    else if (r.cmp === "spec") c = chk(RTS_GRP(), item, ref, r.ok, 1, "", { mode: "bool", note: `${L("desain", "design")} ${valTxt(r)} · RTS ${r.limTxt}` })
    else if (r.pid === "dslope") c = chk(RTS_GRP(), item, ref, r.val * 100, r.lim * 100, "%", { mode: "ge", d: 2 })
    else c = chk(RTS_GRP(), item, ref, r.val, r.lim, r.unit, { mode: r.cmp === "max" ? "le" : "ge", d: r.nd, note: r.valTxt ? `${L("desain", "design")} ${r.valTxt}` : "" })
    c.kind = "none"; c.rts = true
    return c
  })
}

// terapkan baris yang tidak sesuai (atau semua baris yang bisa diterapkan) → daftar perubahan [teks]
export function applyRows(rows, t, all = false) {
  const done = []
  for (const r of rows) if (r.apply && (all || r.ok === false)) { r.apply(t); done.push(`${r.plab}: ${applyTxt(r)}`) }
  return done
}
// masukan awal modul baru diambil dari nilai RTS (hanya isian modul itu sendiri)
export function seedModule(modId, st, pins) {
  if (!hasPins(pins)) return 0
  const rows = reqRows(modId, st, null, null, pins).filter((r) => r.tgt === "mod" && r.apply && r.ok !== true && r.pid !== "settle")
  rows.forEach((r) => r.apply({ st }))
  return rows.length
}
