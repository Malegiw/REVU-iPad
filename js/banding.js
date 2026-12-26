// Bandingkan dua simpanan (A → B): masukan yang berubah, pemeriksaan yang naik / turun, serta selisih material dan biaya per modul Desain.
// Kedua simpanan dihitung ulang dengan mesin yang sama dan satuan yang sedang dipakai; pekerjaan yang sedang dibuka tidak disentuh.
import { L, nf, grp0, toDisp, uName, govern, setCode, stamp } from "./desain/core.js"
import { el, urClass, isConv, fmtCheck } from "./desain/ui.js"
import { W0, mtoKey, costRows } from "./desain/mto.js"
import { MODS, designFrom, designCtx, runMod, loadDesign } from "./desain_ui.js"
import { projFrom, projLoad } from "./project.js"
import { saveList, autoBackup } from "./simpan.js"
import { ico, MOD_ICO } from "./icons.js"

const J = (x) => JSON.stringify(x ?? null), cp = (x) => JSON.parse(J(x))
const isArr = Array.isArray, isObj = (o) => !!(o && typeof o === "object")
// angka apa adanya (maks. 5 angka penting) dengan pemisah desimal bahasa aktif
const num = (v) => { const n = +(+v).toPrecision(5), d = (String(n).split(".")[1] || "").length; return Math.abs(n) >= 1e6 ? grp0(n) : nf(n, Math.min(d, 6)) }
const yes = (v) => (v ? L("ya", "yes") : L("tidak", "no"))
const plain = (v) => (v == null || v === "" ? "–" : typeof v === "number" ? num(v) : typeof v === "boolean" ? yes(v) : isArr(v) ? v.map(plain).join(", ") : String(v))
function valTxt(f, v) {
  if (!f || v == null || v === "") return plain(v)
  if (f.opts && Object.hasOwn(f.opts, String(v))) return f.opts[String(v)]
  if (f.type === "chk") return yes(v)
  if (typeof v !== "number") return plain(v)
  return isConv(f.u) ? `${num(toDisp(f.u, v))} ${uName(f.u)}` : f.u ? `${num(v)} ${f.u}` : num(v)
}
// nama daftar yang diisi lewat tabel sendiri (bukan kolom formulir)
const LISTS = () => ({ loads: L("Beban pengguna", "User loads"), extra: L("Beban tambahan", "Additional loads"), layers: L("Lapisan tanah modul", "Module soil layers"), pipes: L("Pipa", "Pipes"), eq: L("Peralatan", "Equipment"), open: L("Bukaan", "Openings"),
  spans: L("Bentang", "Spans"), bays: L("Bentang", "Bays"), tiers: L("Tingkat", "Tiers"), nodes: L("Titik simpul", "Nodes"), mems: L("Batang", "Members"), nLoads: L("Beban titik", "Nodal loads"), mLoads: L("Beban batang", "Member loads"), bpLoads: L("Beban pelat dasar", "Base plate loads"),
  wLoads: L("Beban las", "Weld loads"), bLoads: L("Beban baut", "Bolt loads"), lv: L("Level", "Levels"), segs: L("Ruas", "Segments"), plats: L("Platform", "Platforms"), zg: L("Elevasi grid", "Grid elevations"), tanks: L("Tangki", "Tanks"), veh: L("Kendaraan", "Vehicles"), soilOwn: L("Data tanah modul", "Module soil data") })
// keluaran yang disimpan bersama masukan (bukan isian pengguna)
const SKIP = new Set(["rbAuto"])

// beda isi dua daftar: jumlah baris, lalu kolom yang berubah per baris (maks. 4 baris ditulis)
function listDiff(a, b) {
  const A = isArr(a) ? a : [], B = isArr(b) ? b : [], n = Math.min(A.length, B.length), rows = []
  for (let i = 0; i < n; i++) {
    if (J(A[i]) === J(B[i])) continue
    if (!isObj(A[i]) || !isObj(B[i])) { rows.push([i, plain(A[i]), plain(B[i])]); continue }
    const ks = [...new Set([...Object.keys(A[i]), ...Object.keys(B[i])])].filter((k) => J(A[i][k]) !== J(B[i][k]) && k !== "id")
    const t = (o) => ks.slice(0, 4).map((k) => `${k} ${isObj(o[k]) ? "…" : plain(o[k])}`).join(", ") + (ks.length > 4 ? ", …" : "")
    if (ks.length) rows.push([i, t(A[i]), t(B[i])])
  }
  const side = (X, j) => [A.length !== B.length ? L(`${X.length} baris`, `${X.length} rows`) : "", ...rows.slice(0, 4).map((r) => `#${r[0] + 1}: ${r[j]}`), rows.length > 4 ? L(`dan ${rows.length - 4} baris lain`, `and ${rows.length - 4} more rows`) : ""].filter(Boolean).join("; ")
  return [side(A, 1) || "–", side(B, 2) || "–"]
}
const fieldsOf = (m, st) => { const out = []; const walk = (a) => a.forEach((x) => { if (!x) return; if (isArr(x.fields)) walk(x.fields); if (x.k && (!x.obj || x.obj === st)) out.push(x) }); try { walk(m.form(st, () => {})) } catch (e) { /* formulir khusus: tanpa label */ } return out }
// masukan modul yang berbeda: [{ lab, a, b }]; isian yang tersembunyi di kedua simpanan tidak dipakai perhitungan, jadi dilewati
export function inputDiff(m, a0, b0) {
  const a = cp(a0), b = cp(b0), keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !SKIP.has(k) && J(a[k]) !== J(b[k]))
  if (!keys.length) return []
  const fa = fieldsOf(m, a), fb = fieldsOf(m, b), vis = (F, st, k) => F.find((f) => f.k === k && (!f.show || f.show(st))), LS = LISTS(), out = []
  const order = new Map([...fb, ...fa].map((f, i) => [f.k, i]))
  for (const k of keys.sort((x, y) => (order.get(x) ?? 999) - (order.get(y) ?? 999))) {
    const f = vis(fb, b, k) || vis(fa, a, k)
    if (!f && (fa.some((x) => x.k === k) || fb.some((x) => x.k === k))) continue
    if (isObj(a[k]) || isObj(b[k])) {
      if (k === "soilOwn") { out.push({ lab: LS[k], a: a[k] ? a[k].name || L("diisi", "entered") : "–", b: b[k] ? b[k].name || L("diisi", "entered") : "–" }); continue }
      const [ta, tb] = f && f.type === "list" ? [plain(a[k]), plain(b[k])] : listDiff(a[k], b[k])
      out.push({ lab: f && f.lab ? f.lab : LS[k] || k, a: ta, b: tb })
    } else out.push({ lab: f ? f.lab : L(`Isian ${k}`, `Entry ${k}`), a: valTxt(f, a[k]), b: valTxt(f, b[k]) })
  }
  return out
}
// data proyek yang dipakai bersama semua modul
export function sharedDiff(A, B) {
  const out = [], R = (lab, get, u) => { const a = get(A), b = get(B); if (J(a) !== J(b)) out.push({ lab, a: u && typeof a === "number" ? `${num(a)} ${u}` : plain(a), b: u && typeof b === "number" ? `${num(b)} ${u}` : plain(b) }) }
  R(L("Nama proyek", "Project name"), (x) => x.P.info.name); R(L("No. dokumen", "Document no."), (x) => x.P.info.doc); R("Rev.", (x) => x.P.info.rev)
  R(L("Edisi beban angin", "Wind load edition"), (x) => x.P.codes.wind); R(L("Edisi ACI 318", "ACI 318 edition"), (x) => x.P.codes.aci)
  R(L("Kecepatan angin V", "Wind speed V"), (x) => x.S.site.V, "m/s"); R(L("Eksposur angin", "Wind exposure"), (x) => x.S.site.exp); R("Kzt", (x) => x.S.site.Kzt); R("Kd", (x) => x.S.site.Kd)
  R("Ss (g)", (x) => x.P.seis.Ss); R("S1 (g)", (x) => x.P.seis.S1); R("TL", (x) => x.P.seis.TL, "s"); R(L("Kategori risiko", "Risk category"), (x) => x.P.seis.risk)
  R(L("Kelas situs", "Site class"), (x) => (x.P.seis.clsMode === "manual" ? x.P.seis.cls : L("otomatis", "automatic")))
  R(L("Titik acuan tanah", "Soil reference point"), (x) => x.P.soil.name)
  const byId = (x) => new Map(x.P.soils.map((s) => [s.id, s])), a = byId(A), b = byId(B), t = (s) => (s ? L(`${s.layers.length} lapis, MAT ${num(s.gwt)} m`, `${s.layers.length} layers, GWT ${num(s.gwt)} m`) : "–")
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(id), y = b.get(id); if (J(x) === J(y)) continue
    const s = t(x) === t(y); out.push({ lab: `${L("Data tanah", "Soil data")} ${(y || x).name}`, a: t(x), b: s ? L("isi lapisan berubah", "layer values changed") : t(y) })
  }
  const obj = (lab, get) => { const x = get(A) || {}, y = get(B) || {}, ks = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => J(x[k]) !== J(y[k]) && !["manual", "sel"].includes(k)); if (ks.length) out.push({ lab, a: ks.map((k) => `${k} ${plain(x[k])}`).join(", "), b: ks.map((k) => `${k} ${plain(y[k])}`).join(", ") }) }
  obj(L("Daya dukung", "Bearing"), (x) => x.P.bear); obj(L("Tiang rencana", "Design pile"), (x) => x.P.pile); obj(L("Kriteria penurunan", "Settlement criteria"), (x) => x.P.settle); obj(L("Susut MTO (%)", "MTO waste (%)"), (x) => x.S.mto)
  const c = (x) => x.S.cost || { r: {} }, nr = [...new Set([...Object.keys(c(A).r), ...Object.keys(c(B).r)])].filter((k) => c(A).r[k] !== c(B).r[k]).length
  if (nr) out.push({ lab: L("Harga satuan", "Unit rates"), a: L(`${Object.keys(c(A).r).length} terisi`, `${Object.keys(c(A).r).length} filled`), b: L(`${Object.keys(c(B).r).length} terisi, ${nr} berbeda`, `${Object.keys(c(B).r).length} filled, ${nr} different`) })
  return out
}
const evalMod = (X, m) => { try { return { out: runMod(m, cp(X.S.m[m.id]), designCtx(X.S, X.P, X.S.cmb[m.id], X.S.m[m.id])) } } catch (e) { return { error: e.message || String(e) } } }
// pasangkan pemeriksaan A dan B: teks sama persis dulu, lalu teks yang hanya beda angkanya (mis. "D13-200" menjadi "D16-100") dalam kelompok yang sama
export function pairChecks(ca, cb) {
  const A = ca.filter((c) => !c.info), B = cb.filter((c) => !c.info), out = [], used = new Set(), left = []
  const pass = (list, key, miss) => { const M = new Map(); B.forEach((c, i) => { if (!used.has(i)) { const k = key(c); if (!M.has(k)) M.set(k, []); M.get(k).push(i) } }); list.forEach((c) => { const q = M.get(key(c)); if (q && q.length) { const i = q.shift(); used.add(i); out.push([c, B[i]]) } else miss.push(c) }) }
  pass(A, (c) => `${c.grp}|${c.item}`, left)
  const only = []; pass(left, (c) => `${c.grp}|${String(c.item).replace(/\d+(?:[.,]\d+)*/g, "#")}`, only)
  return [...out, ...only.map((c) => [c, null]), ...B.filter((c, i) => !used.has(i)).map((c) => [null, c])]
}
const near = (a, b) => a === b || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))
// bandingkan dua isi simpanan { P, S }
export function compare(a, b) {
  const A = { S: designFrom(cp(a.S)), P: projFrom(cp(a.P)) }, B = { S: designFrom(cp(b.S)), P: projFrom(cp(b.P)) }
  const mods = MODS.map((m) => {
    const ra = evalMod(A, m), rb = evalMod(B, m), inputs = inputDiff(m, A.S.m[m.id], B.S.m[m.id])
    if (J(A.S.cmb[m.id]) !== J(B.S.cmb[m.id])) inputs.push({ lab: L("Kombinasi beban", "Load combinations"), a: L("setelan A", "settings A"), b: L("setelan B", "settings B") })
    const checks = []
    for (const [x, y] of pairChecks(ra.out ? ra.out.checks : [], rb.out ? rb.out.checks : [])) {
      if (x && y && x.ok === y.ok && (near(x.ur, y.ur) || Math.abs(x.ur - y.ur) < 5e-4)) continue
      checks.push({ item: (y || x).item, grp: (y || x).grp, a: x, b: y })
    }
    // urutan: tidak OK di B dulu, lalu yang paling dekat batas di B
    const w = (c) => (c.b ? (c.b.ok ? 0 : 2e3) + Math.min(c.b.ur, 1e3) : -1)
    checks.sort((p, q) => w(q) - w(p))
    const g = (r) => { const x = r.out && govern(r.out.checks); return x ? x.ur : null }, bad = (r) => (r.out ? r.out.checks.filter((c) => !c.ok && !c.info).length : 0)
    const mto = (r, X) => (r.out && r.out.mto ? mtoKey(r.out.mto, { ...W0, ...X.S.mto }) : null), cost = (r, X) => { const c = r.out && r.out.mto && costRows(r.out.mto, { ...W0, ...X.S.mto }, X.S.cost); return c ? c.sub : 0 }
    const qa = mto(ra, A), qb = mto(rb, B), qty = qa && qb ? Object.keys(qa).filter((k) => !near(qa[k], qb[k])).map((k) => [k, qa[k], qb[k]]) : []
    const ca = cost(ra, A), cb = cost(rb, B)
    if (!near(ca, cb)) qty.push(["cost", ca, cb])
    return { m, id: m.id, title: m.title().split(" (")[0], inputs, checks, qty, ur: [g(ra), g(rb)], bad: [bad(ra), bad(rb)], err: [ra.error, rb.error], changed: !!(inputs.length || checks.length || qty.length || ra.error !== rb.error) }
  })
  return { shared: sharedDiff(A, B), mods, cur: [A.S.cost.cur, B.S.cost.cur], worse: mods.reduce((n, x) => n + x.checks.filter((c) => c.b && !c.b.ok && (!c.a || c.a.ok)).length, 0), fixed: mods.reduce((n, x) => n + x.checks.filter((c) => c.a && !c.a.ok && (!c.b || c.b.ok)).length, 0) }
}
// sesudah membandingkan: satuan, edisi kode, dan ukuran otomatis terakhir modul yang sedang dibuka dikembalikan ke pekerjaan saat ini
export function restoreCurrent() {
  const S = loadDesign(), P = projLoad(), m = MODS.find((x) => x.id === location.hash.split("/")[2])
  setCode(P.codes)
  if (m) evalMod({ S, P }, m)
}

const QL = () => ({ conc: [L("Beton", "Concrete"), "m³", 2], rebar: [L("Tulangan", "Rebar"), "kg", 0], steel: [L("Baja, tiang & baut", "Steel, piles & bolts"), "kg", 0], weld: [L("Las", "Welds"), "m", 1], exc: [L("Galian", "Excavation"), "m³", 1] })
const urT = (c) => (c ? fmtCheck(c).urTxt : "–")
const diffT = (a, b, d) => { const x = b - a; return `${x > 0 ? "+" : x < 0 ? "−" : ""}${d === "g0" ? grp0(Math.abs(x)) : nf(Math.abs(x), d)}${Math.abs(a) > 1e-9 ? ` (${x > 0 ? "+" : x < 0 ? "−" : ""}${nf(Math.abs(x / a) * 100, 1)} %)` : ""}` }
const qtyRow = ([k, a, b], cur) => { const [lab, u, d] = k === "cost" ? [`${L("Biaya", "Cost")} (${cur})`, "", "g0"] : QL()[k], f = (v) => `${d === "g0" ? grp0(v) : nf(v, d)}${u ? " " + u : ""}`; return [lab, f(a), f(b), diffT(a, b, d)] }
// ringkasan teks untuk uraian revisi
export function compareText(r, na, nb) {
  const t = [`${na} → ${nb}`], pair = (x) => `${x.lab}: ${x.a} → ${x.b}`
  if (r.shared.length) t.push(`${L("Data proyek", "Project data")}: ${r.shared.map(pair).join("; ")}`)
  r.mods.filter((x) => x.changed).forEach((x) => t.push(`${x.title}: UR ${x.ur[0] == null ? "–" : nf(x.ur[0], 3)} → ${x.ur[1] == null ? "–" : nf(x.ur[1], 3)}${x.bad[1] ? L(`, ${x.bad[1]} tidak OK`, `, ${x.bad[1]} not OK`) : ""}${x.inputs.length ? `; ${x.inputs.slice(0, 8).map(pair).join("; ")}` : ""}`))
  return t.join("\n")
}

function table(cols, rows, cls = "") {
  const w = el("div", "dz-tw bd-tw"), t = el("table", "dz-res bd-t " + cls), th = el("thead"), hr = el("tr"), tb = el("tbody")
  cols.forEach((c, i) => { const h = el("th", i && cls === "num" ? "r" : null, c); h.scope = "col"; hr.append(h) }); th.append(hr)
  rows.forEach((r) => { const tr = el("tr", r.cls || null); (r.cells || r).forEach((c, i) => { const td = el("td", i && cls === "num" ? "r" : null); if (c instanceof Node) td.append(c); else td.textContent = c; if (i) td.dataset.l = cols[i]; tr.append(td) }); tb.append(tr) })
  t.append(th, tb); w.append(t); return w
}
// o: { a, b: id simpanan | "now" | "auto", snap() → { P, S } pekerjaan saat ini, after() }
export function openCompare(o) {
  const prevFocus = document.activeElement, sh = el("div", "rt-sheet bd-sheet"), pan = el("div", "rt-pan bd-pan"); pan.setAttribute("role", "dialog"); pan.setAttribute("aria-modal", "true"); pan.setAttribute("aria-label", L("Bandingkan simpanan", "Compare saves")); pan.tabIndex = -1
  const onKey = (e) => { if (e.key === "Escape") close() }
  const close = () => { sh.remove(); document.documentElement.classList.remove("rt-lock"); removeEventListener("keydown", onKey); if (o.after) o.after(); if (prevFocus && prevFocus.isConnected) prevFocus.focus() }
  addEventListener("keydown", onKey); sh.onclick = (e) => { if (e.target === sh) close() }
  const now = o.snap(), ab = autoBackup(), src = [{ id: "now", name: L("Pekerjaan saat ini", "Current work"), ts: 0, P: now.P, S: now.S }, ...saveList(), ...(ab ? [{ ...ab, id: "auto" }] : [])]
  const has = (id) => src.some((x) => x.id === id), pick = { a: has(o.a) ? o.a : (src[1] || src[0]).id, b: has(o.b) ? o.b : "now" }
  const h = el("div", "rt-pan-h"), hx = el("div"), x = el("button", "rt-x"); hx.append(el("b", null, L("Bandingkan simpanan", "Compare saves")), el("small", null, L("Kedua sisi dihitung ulang sekarang. Pekerjaan yang sedang dibuka tidak berubah.", "Both sides are recalculated now. The open work does not change.")))
  x.type = "button"; x.append(ico("close")); x.setAttribute("aria-label", L("Tutup", "Close")); x.onclick = close; h.append(hx, x)
  const bar = el("div", "bd-bar"), body = el("div", "rt-pan-b plain bd-body")
  const sel = {}
  for (const [k, lab] of [["a", L("A, sebelum", "A, before")], ["b", L("B, sesudah", "B, after")]]) {
    const w = el("label", "bd-pick"), s = el("select"); w.append(el("span", null, lab), s); sel[k] = s
    src.forEach((e) => { const op = el("option", null, e.ts ? `${e.name} · ${stamp(new Date(e.ts))}` : e.name); op.value = e.id; s.append(op) })
    s.value = pick[k]; s.onchange = () => { pick[k] = s.value; run() }
    bar.append(w)
    if (k === "a") { const sw = el("button", "sv-b bd-swap"); sw.type = "button"; sw.append(ico("sort")); sw.setAttribute("aria-label", L("Tukar A dan B", "Swap A and B")); sw.onclick = () => { [pick.a, pick.b] = [pick.b, pick.a]; sel.a.value = pick.a; sel.b.value = pick.b; run() }; bar.append(sw) }
  }
  pan.append(h, bar, body); sh.append(pan); document.body.append(sh); document.documentElement.classList.add("rt-lock")
  function run() {
    body.textContent = ""; body.setAttribute("aria-busy", "true"); body.append(el("p", "dz-note", L("Menghitung kedua simpanan…", "Calculating both saves…")))
    setTimeout(() => { if (!sh.isConnected) return; let r; try { r = compare(src.find((e) => e.id === pick.a), src.find((e) => e.id === pick.b)) } catch (e) { console.error(e); body.textContent = ""; body.append(el("div", "err", `${L("Tidak bisa dibandingkan", "Cannot compare")}: ${e.message}`)); return } finally { restoreCurrent(); body.removeAttribute("aria-busy") } draw(r) }, 30)
  }
  function draw(r) {
    body.textContent = ""
    const ch = r.mods.filter((m) => m.changed), nm = (k) => src.find((e) => e.id === pick[k]).name
    if (!ch.length && !r.shared.length) { body.append(el("p", "bd-sum", L("Tidak ada perbedaan: masukan dan hasil kedua simpanan sama.", "No differences: the inputs and results of both saves are the same."))); return }
    const s = el("p", "bd-sum"); s.setAttribute("role", "status")
    s.textContent = [L(`${ch.length} modul berubah.`, `${ch.length} module${ch.length === 1 ? "" : "s"} changed.`), r.worse ? L(`${r.worse} pemeriksaan menjadi tidak OK.`, `${r.worse} check${r.worse === 1 ? " is" : "s are"} now not OK.`) : "", r.fixed ? L(`${r.fixed} pemeriksaan menjadi OK.`, `${r.fixed} check${r.fixed === 1 ? " is" : "s are"} now OK.`) : "", !r.worse && !r.fixed ? L("Tidak ada pemeriksaan yang berganti status.", "No check changed status.") : ""].filter(Boolean).join(" ")
    const cpB = el("button", "sv-b"); cpB.type = "button"; cpB.append(ico("copy"), el("span", null, L("Salin ringkasan", "Copy summary")))
    cpB.onclick = async () => { let ok = true; try { await navigator.clipboard.writeText(compareText(r, nm("a"), nm("b"))) } catch (e) { ok = false } cpB.lastChild.textContent = ok ? L("Tersalin", "Copied") : L("Gagal menyalin", "Copy failed") }
    const top = el("div", "bd-top"); top.append(s, cpB); body.append(top)
    const cIn = [L("Masukan", "Input"), "A", "B"]
    if (r.shared.length) { const d = el("details", "bd-mod"); d.open = true; const su = el("summary"); const w = el("span", "bd-ic"); w.append(ico("project")); su.append(w, el("b", null, L("Data proyek", "Project data")), el("span", "bd-n", L(`${r.shared.length} berubah`, `${r.shared.length} changed`))); d.append(su, table(cIn, r.shared.map((q) => [q.lab, q.a, q.b]))); body.append(d) }
    ch.forEach((q) => {
      const d = el("details", "bd-mod"); d.open = ch.length <= 2
      const su = el("summary"), w = el("span", "bd-ic"); w.append(ico(MOD_ICO[q.id]))
      const ur = el("span", "bd-ur"), one = (v) => el("b", v == null ? "" : urClass(v), v == null ? "–" : isFinite(v) ? nf(v, 3) : "∞"); ur.append("UR ", one(q.ur[0]), " → ", one(q.ur[1]))
      su.append(w, el("b", null, q.title), el("span", "bd-n", [q.inputs.length ? L(`${q.inputs.length} masukan`, `${q.inputs.length} input${q.inputs.length === 1 ? "" : "s"}`) : L("masukan sama", "same inputs"), q.bad[0] === q.bad[1] ? (q.bad[1] ? L(`${q.bad[1]} tidak OK di keduanya`, `${q.bad[1]} not OK in both`) : "") : L(`tidak OK ${q.bad[0]} → ${q.bad[1]}`, `not OK ${q.bad[0]} → ${q.bad[1]}`)].filter(Boolean).join(", ")), ur); d.append(su)
      if (q.err[0] || q.err[1]) d.append(el("p", "err", `${L("Gagal dihitung", "Failed to calculate")}: ${q.err[0] ? "A, " + q.err[0] : ""} ${q.err[1] ? "B, " + q.err[1] : ""}`))
      if (q.inputs.length) d.append(table(cIn, q.inputs.map((i) => [i.lab, i.a, i.b])))
      if (q.checks.length) {
        const st = (c) => { const b = el("b", c ? (c.ok ? urClass(c.ur) : "ubad") : "", urT(c)); if (c && !c.ok) b.append(el("small", null, " " + L("tidak OK", "not OK"))); return b }
        const row = (c) => ({ cells: [c.grp && c.grp !== c.item ? `${c.item} · ${c.grp}` : c.item, st(c.a), st(c.b), c.a && c.b && isFinite(c.a.ur) && isFinite(c.b.ur) ? diffT(c.a.ur, c.b.ur, 3).split(" (")[0] : c.a ? L("hanya di A", "A only") : L("hanya di B", "B only")] })
        const cols = [L("Pemeriksaan (UR)", "Check (UR)"), "A", "B", L("Selisih", "Change")]
        d.append(table(cols, q.checks.slice(0, 12).map(row), "num"))
        if (q.checks.length > 12) { const more = el("button", "sv-b"); more.type = "button"; more.textContent = L(`Tampilkan ${q.checks.length - 12} pemeriksaan lain`, `Show ${q.checks.length - 12} more checks`); more.onclick = () => more.replaceWith(table(cols, q.checks.slice(12).map(row), "num")); d.append(more) }
      }
      if (q.qty.length) d.append(table([L("Material (termasuk susut)", "Material (incl. waste)"), "A", "B", L("Selisih", "Change")], q.qty.map((z) => qtyRow(z, r.cur[1])), "num"))
      body.append(d)
    })
    const rest = r.mods.length - ch.length
    if (rest) body.append(el("p", "dz-note", L(`${rest} modul lain sama di kedua simpanan.`, `${rest} other modules are the same in both saves.`)))
  }
  pan.focus(); run()
}
