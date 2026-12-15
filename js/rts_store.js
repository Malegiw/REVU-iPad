// Penyimpanan & impor dokumen RTS di perangkat: IndexedDB ("ymd-rts"), pembaca PDF (pdf.js, js/vendor), DOCX/XLSX (unzip bawaan peramban),
// TXT/MD/CSV, paket JSON, dan paket lengkap ZIP (teks + berkas asli). Tidak ada yang dikirim ke server; isi standar perusahaan tetap di iPad pengguna.
import { detectDocMeta, detectCategory, detectDiscipline, DISCS, makeDisc, splitSections, textToPages, pdfItemsToLines } from "./rts.js"

const DB = "ymd-rts", VER = 1                                       // app YMD-RTS memakai "ymd-rts-app"; pindahkan lewat paket sinkron .zip
let dbp = null
function db() {
  if (dbp) return dbp
  dbp = new Promise((res, rej) => {
    if (!self.indexedDB) return rej(new Error("IndexedDB tidak tersedia"))
    const r = indexedDB.open(DB, VER)
    r.onupgradeneeded = () => {
      const d = r.result
      if (!d.objectStoreNames.contains("docs")) d.createObjectStore("docs", { keyPath: "id" })
      if (!d.objectStoreNames.contains("files")) d.createObjectStore("files", { keyPath: "id" })
    }
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error || new Error("IndexedDB gagal dibuka"))
  })
  dbp.catch(() => { dbp = null })
  return dbp
}
const tx = async (store, mode, fn) => {
  const d = await db()
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode), r = fn(t.objectStore(store))
    t.oncomplete = () => res(r ? r.result : undefined)
    t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("transaksi dibatalkan"))
  })
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })

export async function listDocs() {
  const d = await db()
  return req(d.transaction("docs").objectStore("docs").getAll())
}
// tulis dokumen; jejak hapusnya (bila ada) dibuang karena dokumen itu ada lagi
export async function putDoc(doc) { await tx("docs", "readwrite", (s) => s.put(doc)); unmarkDeleted([doc.id]) }
// berkas asli; at = kapan berkas masuk ke perangkat ini (paket sinkron "PDF baru saja")
export const putFile = (id, blob, name, type) => tx("files", "readwrite", (s) => s.put({ id, blob, name, type, at: Date.now() }))
export async function getFile(id) { const d = await db(); return req(d.transaction("files").objectStore("files").get(id)) }
// id dokumen yang berkas aslinya tersimpan (untuk tombol Lihat / Bagikan berkas asli)
export async function fileIds() { const d = await db(); return new Set(await req(d.transaction("files").objectStore("files").getAllKeys())) }
// id → { at, size } berkas asli (untuk memilih "PDF baru sejak ekspor terakhir")
export async function fileInfo() { const d = await db(); const all = await req(d.transaction("files").objectStore("files").getAll()); return new Map(all.map((f) => [f.id, { at: f.at || 0, size: f.blob ? f.blob.size : 0 }])) }
// hapus dokumen + berkas aslinya; dicatat sebagai jejak hapus (waktu t) agar ikut terhapus di perangkat lain lewat paket sinkron
export async function delDoc(id, t = Date.now()) { await tx("docs", "readwrite", (s) => s.delete(id)); await tx("files", "readwrite", (s) => s.delete(id)); markDeleted({ [id]: t }) }
export async function clearAll() {
  const d = await db(), ids = await req(d.transaction("docs").objectStore("docs").getAllKeys()), t = Date.now()
  await tx("docs", "readwrite", (s) => s.clear()); await tx("files", "readwrite", (s) => s.clear())
  markDeleted(Object.fromEntries(ids.map((id) => [id, t])))
}
export async function usage() { try { return navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null } catch (e) { return null } }
export async function persist() { try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false } catch (e) { return false } }

// ---------------------------------------------------------------- disiplin tambahan pengguna (di perangkat ini, localStorage)
const DKEY = "ymd.rts.discs.v1"
let discCache = null, allCache = null
// [{ id, name, codes }]
export function customDiscs() {
  if (discCache) return discCache
  try { const a = JSON.parse(localStorage.getItem(DKEY) || "[]"); discCache = (Array.isArray(a) ? a : []).filter((d) => d && d.id && d.name).map((d) => ({ id: String(d.id), name: String(d.name), codes: Array.isArray(d.codes) ? d.codes.map(String) : [] })) } catch (e) { discCache = [] }
  return discCache
}
export function saveCustomDiscs(list) { discCache = list; allCache = null; try { localStorage.setItem(DKEY, JSON.stringify(list)) } catch (e) { /* tanpa penyimpanan */ } }
// semua disiplin: bawaan (Civil) lalu tambahan pengguna, bentuk seragam untuk deteksi & tampilan
export function allDiscs() { if (!allCache) allCache = [...DISCS, ...customDiscs().map(makeDisc)]; return allCache }

// ---------------------------------------------------------------- jejak hapus dokumen (id → waktu hapus), dibawa paket sinkron
const TKEY = "ymd.rts.deleted.v1"
export function deletedDocs() {
  try { const o = JSON.parse(localStorage.getItem(TKEY) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {} } catch (e) { return {} }
}
const saveDeleted = (o) => { try { localStorage.setItem(TKEY, JSON.stringify(o)) } catch (e) { /* tanpa penyimpanan */ } }
export function markDeleted(map) { const o = deletedDocs(); let ch = false; for (const [id, t] of Object.entries(map)) { if (!((o[id] || 0) >= t)) { o[id] = t; ch = true } } if (ch) saveDeleted(o) }
export function unmarkDeleted(ids) { const o = deletedDocs(); let ch = false; for (const id of ids) { if (id in o) { delete o[id]; ch = true } } if (ch) saveDeleted(o) }

// ---------------------------------------------------------------- pembaca berkas
const ext = (n) => (String(n).match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || ""
export const ACCEPT = ".pdf,.docx,.xlsx,.txt,.md,.csv,.json,.zip"
let pdfjs = null
export async function loadPdfjs() {
  if (pdfjs) return pdfjs
  pdfjs = await import("./vendor/pdf.min.mjs")
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.min.mjs", import.meta.url).href
  return pdfjs
}
async function pdfPages(buf, onProg, max = Infinity) {
  const lib = await loadPdfjs()
  const doc = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: true }).promise
  const pages = []
  for (let i = 1; i <= Math.min(doc.numPages, max); i++) {
    const pg = await doc.getPage(i)
    const tc = await pg.getTextContent()
    pages.push(pdfItemsToLines(tc.items))
    pg.cleanup()
    if (onProg) onProg(i / doc.numPages, `${i}/${doc.numPages}`)
  }
  await doc.destroy()
  return pages
}
// baris beberapa halaman pertama PDF tersimpan (untuk memperbaiki judul dokumen yang sudah diimpor)
export const pdfHeadPages = async (blob, n = 3) => pdfPages(await blob.arrayBuffer(), null, n)
// ZIP (DOCX/XLSX): direktori pusat → isi berkas; deflate dibuka dengan DecompressionStream("deflate-raw")
export async function unzip(buf, want) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
  let e = u8.length - 22
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0) throw new Error("bukan berkas ZIP")
  const n = dv.getUint16(e + 10, true)
  let p = dv.getUint32(e + 16, true)
  const out = {}
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true)
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl))
    p += 46 + nl + xl + cl
    if (want && !want(name)) continue
    const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true)
    const data = u8.subarray(ds, ds + csize)
    if (method === 0) out[name] = data
    else if (method === 8) {
      if (!self.DecompressionStream) throw new Error("peramban belum mendukung DecompressionStream (perbarui iPadOS ≥ 16.4)")
      const st = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))
      out[name] = new Uint8Array(await new Response(st).arrayBuffer())
    }
  }
  return out
}
const xmlText = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, "&")
// DOCX: paragraf → baris; gaya Heading N diberi nomor otomatis "5.2.1" agar dikenali sebagai judul pasal; tabel → sel dipisah " | "
export function docxLines(xml) {
  const lines = [], cnt = [0, 0, 0, 0, 0, 0]
  const body = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (tbl) => {
    const rows = (tbl.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map((tr) => (tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((tc) => paraText(tc).trim()).join(" | "))
    return `<w:p><w:r><w:t>${rows.join("\u2029")}</w:t></w:r></w:p>`
  })
  for (const p of body.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g) || []) {
    const sty = (p.match(/<w:pStyle w:val="([^"]+)"/) || [])[1] || ""
    const t = paraText(p)
    const hm = sty.match(/^(?:Heading|Judul)\s*([1-6])$/i)
    if (hm && t.trim()) {
      // judul bergaya Heading: nomor otomatis Word tidak ada di teks → beri nomor urut; tandai "§§no<TAB>judul" (judul pasti)
      const lv = Number(hm[1]) - 1, own = t.trim().match(/^((?:\d+\.)*\d+)\.?\s+(.*)$/)
      cnt[lv]++; for (let k = lv + 1; k < cnt.length; k++) cnt[k] = 0
      lines.push(own ? `\u00A7\u00A7${own[1]}\t${own[2]}` : `\u00A7\u00A7${cnt.slice(0, lv + 1).map((x) => x || 1).join(".")}\t${t.trim()}`)
    } else lines.push(...t.split("\u2029"))
  }
  return lines
  function paraText(x) { return xmlText((x.match(/<w:t[^>]*>[^<]*<\/w:t>|<w:tab\/>|<w:br\/>/g) || []).map((r) => (r === "<w:tab/>" ? "\t" : r === "<w:br/>" ? "\n" : r.replace(/<[^>]+>/g, ""))).join("")) }
}
// XLSX: tiap lembar = satu "halaman"; baris = sel dipisah " | "
export function xlsxPages(files) {
  const dec = new TextDecoder()
  const ss = files["xl/sharedStrings.xml"] ? (dec.decode(files["xl/sharedStrings.xml"]).match(/<si>[\s\S]*?<\/si>/g) || []).map((si) => xmlText((si.match(/<t[^>]*>[^<]*<\/t>/g) || []).map((t) => t.replace(/<[^>]+>/g, "")).join(""))) : []
  const names = Object.keys(files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))
  return names.map((n) => (dec.decode(files[n]).match(/<row[ >][\s\S]*?<\/row>/g) || []).map((row) => (row.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).map((c) => {
    const tt = (c.match(/ t="(\w+)"/) || [])[1], v = (c.match(/<v>([^<]*)<\/v>/) || [])[1], is = (c.match(/<t[^>]*>([^<]*)<\/t>/) || [])[1]
    return tt === "s" ? ss[Number(v)] ?? "" : tt === "inlineStr" ? xmlText(is || "") : xmlText(v || "")
  }).filter((x) => x !== "").join(" | ")).filter(Boolean))
}
const uid = () => "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

// berkas → dokumen siap simpan { id, docNo, title, rev, cat, fileName, size, type, pages, secs, addedAt, warn }
export async function parseFile(file, onProg) {
  const e = ext(file.name), buf = await file.arrayBuffer()
  let pages, warn = ""
  if (e === "pdf") pages = await pdfPages(buf, onProg)
  else if (e === "docx") { const f = await unzip(buf, (n) => n === "word/document.xml"); if (!f["word/document.xml"]) throw new Error("word/document.xml tidak ditemukan"); pages = [docxLines(new TextDecoder().decode(f["word/document.xml"]))] }
  else if (e === "xlsx") pages = xlsxPages(await unzip(buf, (n) => n.startsWith("xl/sharedStrings") || n.startsWith("xl/worksheets/sheet")))
  else if (["txt", "md", "csv"].includes(e)) pages = textToPages(new TextDecoder().decode(buf))
  else throw new Error(`format .${e || "?"} belum didukung (PDF, DOCX, XLSX, TXT, MD, CSV, JSON)`)
  const chars = pages.reduce((a, p) => a + p.join("").length, 0)
  if (e === "pdf" && chars < 40 * pages.length) warn = "scan"            // PDF hasil pindai tanpa lapisan teks
  const meta = detectDocMeta(pages, file.name)
  const secs = splitSections(pages)
  return { id: uid(), ...meta, disc: detectDiscipline(meta.docNo, meta.title, file.name, allDiscs()), fileName: file.name, size: file.size, type: e, pages: pages.length, chars, secs, addedAt: Date.now(), warn }
}
// paket JSON (ekspor dari perangkat lain / hasil tools): { format: "ymd-rts-pack", docs: [...] }
export function parsePack(txt) {
  const o = JSON.parse(txt)
  const docs = Array.isArray(o) ? o : o && Array.isArray(o.docs) ? o.docs : null
  if (!docs) throw new Error("bukan paket RTS (butuh { docs: [...] })")
  return docs.filter((d) => d && Array.isArray(d.secs)).map((d) => ({ id: d.id || uid(), docNo: d.docNo || d.fileName || "RTS", title: d.title || "", rev: d.rev || "", fileName: d.fileName || "", size: d.size || 0, type: d.type || "json", pages: d.pages || 0, chars: d.chars || 0, cat: d.cat || detectCategory(d.docNo || d.fileName || "", d.title || "", d.fileName || ""), disc: d.disc || detectDiscipline(d.docNo || d.fileName || "", d.title || "", d.fileName || "", allDiscs()), ...(d.catManual ? { catManual: true } : {}), ...(d.discManual ? { discManual: true } : {}), ...(d.titleManual ? { titleManual: true } : {}), ...(Number(d.upd) > 0 ? { upd: Number(d.upd) } : {}),
    secs: d.secs.map((s) => ({ no: String(s.no ?? ""), title: String(s.title ?? ""), page: Number(s.page) || 1, text: String(s.text ?? ""), ...(s.parent ? { parent: String(s.parent) } : {}), ...(s.part ? { part: s.part } : {}) })), addedAt: d.addedAt || Date.now(), warn: d.warn || "", tags: d.tags || [] }))
}
// v2: + upd (waktu ubah dokumen), docDel (jejak hapus) dan sync (parameter, pasal tersimpan, catatan, data proyek; lihat stateOut)
export const makePack = (docs, sync = null) => JSON.stringify({ format: "ymd-rts-pack", v: 2, made: new Date().toISOString(), discs: customDiscs(), docDel: deletedDocs(), ...(sync ? { sync } : {}), docs: docs.map(({ id, docNo, title, rev, cat, catManual, disc, discManual, titleManual, fileName, size, type, pages, chars, secs, addedAt, upd, warn, tags }) => ({ id, docNo, title, rev, cat, catManual, disc, discManual, titleManual, fileName, size, type, pages, chars, secs, addedAt, upd, warn, tags })) })
// definisi disiplin tambahan di dalam paket (agar disiplin ikut pindah ke perangkat lain)
export function packDiscs(txt) {
  try { const o = JSON.parse(txt); return (o && Array.isArray(o.discs) ? o.discs : []).filter((d) => d && d.id && d.name).map((d) => ({ id: String(d.id), name: String(d.name), codes: Array.isArray(d.codes) ? d.codes.map(String) : [] })) } catch (e) { return [] }
}

// ---------------------------------------------------------------- paket lengkap (.zip)
// Isi: ymd-rts-pack.json (teks & pasal, sama dengan paket .json) + files/<id>/<nama asli> (PDF/DOCX/XLSX asli). Tanpa kompresi (PDF sudah
// terkompresi) agar cepat dan bisa dibuka juga di app Files / komputer. ZIP lain (mis. folder PDF yang di-zip) = impor tiap berkas di dalamnya.
export const PACK_JSON = "ymd-rts-pack.json"
const MIME = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json", zip: "application/zip" }
export const mimeOf = (name) => MIME[ext(name)] || "application/octet-stream"
const ORIG = ["pdf", "docx", "xlsx"]                                  // jenis yang berkas aslinya disimpan
const base = (n) => String(n).split("/").pop()
export const safeName = (s) => String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").replace(/^[.\s]+/, "").trim().slice(0, 140) || "berkas"
let CRCT = null
function crcUpd(c, u8) {
  if (!CRCT) { CRCT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let k = n; for (let j = 0; j < 8; j++) k = k & 1 ? 0xEDB88320 ^ (k >>> 1) : k >>> 1; CRCT[n] = k >>> 0 } }
  for (let i = 0; i < u8.length; i++) c = CRCT[(c ^ u8[i]) & 0xFF] ^ (c >>> 8)
  return c
}
// CRC-32 dibaca per potongan 8 MB agar PDF besar tidak dimuat sekaligus
export async function crc32Blob(b) { let c = 0xFFFFFFFF; const CH = 8 << 20; for (let o = 0; o < b.size; o += CH) c = crcUpd(c, new Uint8Array(await b.slice(o, o + CH).arrayBuffer())); return (c ^ 0xFFFFFFFF) >>> 0 }
// [{ name, blob }] → Blob ZIP (metode simpan, nama UTF-8); onProg(i, n)
export async function zipBlob(entries, onProg, date = new Date()) {
  if (entries.length > 65535) throw new Error("terlalu banyak berkas untuk satu paket (> 65535)")
  const enc = new TextEncoder(), parts = [], cds = []
  const tm = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xFFFF
  const dd = (((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xFFFF
  let off = 0, i = 0
  for (const e of entries) {
    const nm = enc.encode(e.name), size = e.blob.size
    if (off + 30 + nm.length + size > 0xFFFFFFFF) throw new Error("paket lebih dari 4 GB: ekspor per disiplin")
    const crc = await crc32Blob(e.blob)
    const h = new DataView(new ArrayBuffer(30))
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, tm, true); h.setUint16(12, dd, true)
    h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, nm.length, true)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, tm, true); c.setUint16(14, dd, true)
    c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true)
    parts.push(h.buffer, nm, e.blob); cds.push(c.buffer, nm)
    off += 30 + nm.length + size
    if (onProg) onProg(++i, entries.length)
  }
  const cdSize = cds.reduce((a, x) => a + x.byteLength, 0)
  if (off + cdSize > 0xFFFFFFFF) throw new Error("paket lebih dari 4 GB: ekspor per disiplin")
  const z = new DataView(new ArrayBuffer(22))
  z.setUint32(0, 0x06054b50, true); z.setUint16(8, entries.length, true); z.setUint16(10, entries.length, true); z.setUint32(12, cdSize, true); z.setUint32(16, off, true)
  return new Blob([...parts, ...cds, z.buffer], { type: "application/zip" })
}
// daftar isi ZIP; hanya ekor & direktori pusat yang dibaca (berkas besar tidak dimuat ke memori)
export async function zipEntries(blob) {
  const tl = Math.min(blob.size, 22 + 65535)
  const t = new Uint8Array(await blob.slice(blob.size - tl).arrayBuffer()), tv = new DataView(t.buffer)
  let e = t.length - 22
  while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0) throw new Error("bukan berkas ZIP")
  const n = tv.getUint16(e + 10, true), cs = tv.getUint32(e + 12, true), co = tv.getUint32(e + 16, true)
  if (n === 0xFFFF || co === 0xFFFFFFFF) throw new Error("ZIP64 (> 4 GB) belum didukung")
  const cd = new Uint8Array(await blob.slice(co, co + cs).arrayBuffer()), dv = new DataView(cd.buffer)
  const dec = new TextDecoder(), out = []
  let p = 0
  for (let i = 0; i < n && p + 46 <= cd.length; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break
    const nl = dv.getUint16(p + 28, true), name = dec.decode(cd.subarray(p + 46, p + 46 + nl))
    out.push({ name, method: dv.getUint16(p + 10, true), csize: dv.getUint32(p + 20, true), size: dv.getUint32(p + 24, true), lo: dv.getUint32(p + 42, true), dir: name.endsWith("/"), locked: !!(dv.getUint16(p + 8, true) & 1) })
    p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true)
  }
  return out
}
// satu isi ZIP → Blob (metode simpan: potongan berkas tanpa salin; deflate: DecompressionStream)
export async function zipRead(blob, e) {
  if (e.locked) throw new Error("ZIP bersandi tidak didukung")
  const lh = new DataView(await blob.slice(e.lo, e.lo + 30).arrayBuffer())
  if (lh.byteLength < 30 || lh.getUint32(0, true) !== 0x04034b50) throw new Error("ZIP rusak")
  const ds = e.lo + 30 + lh.getUint16(26, true) + lh.getUint16(28, true), raw = blob.slice(ds, ds + e.csize), type = mimeOf(e.name)
  if (e.method === 0) return new Blob([raw], { type })
  if (e.method === 8) {
    if (!self.DecompressionStream) throw new Error("peramban belum mendukung DecompressionStream (perbarui iPadOS ≥ 16.4)")
    return new Blob([await new Response(raw.stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()], { type })
  }
  throw new Error(`metode kompresi ZIP ${e.method} belum didukung`)
}
const skipZ = (n) => /(^|\/)(__MACOSX\/|\._)|(^|\/)\.DS_Store$/.test(n)
// isi ZIP → paket lengkap { txt, files: Map(id → isi) } atau ZIP biasa { loose: [isi] }
export async function readZip(blob) {
  const ents = (await zipEntries(blob)).filter((e) => !e.dir && !skipZ(e.name))
  const pj = ents.find((e) => base(e.name) === PACK_JSON)
  if (!pj) return { loose: ents.filter((e) => ["pdf", "docx", "xlsx", "txt", "md", "csv", "json"].includes(ext(e.name))) }
  const files = new Map()
  for (const e of ents) { const m = e.name.match(/(?:^|\/)files\/([^/]+)\/[^/]+$/); if (m) { try { files.set(decodeURIComponent(m[1]), e) } catch (er) { /* nama rusak */ } } }
  return { txt: await (await zipRead(blob, pj)).text(), files }
}
// paket sinkron: dokumen + berkas asli + keadaan pengguna (opts.sync). opts.since: hanya berkas asli yang masuk ke perangkat ini setelah waktu itu
// (teks, parameter, pasal & jejak hapus selalu lengkap; ukurannya kecil). onProg(i, n) saat menghitung CRC tiap berkas
export async function makeZipPack(docs, onProg, getF = getFile, opts = {}) {
  const ents = [{ name: PACK_JSON, blob: new Blob([makePack(docs, opts.sync || null)], { type: "application/json" }) }]
  let files = 0, bytes = 0, missing = 0, held = 0
  for (const d of docs) {
    const f = await getF(d.id).catch(() => null)
    if (!f || !f.blob) { if (ORIG.includes(d.type)) missing++; continue }
    if (opts.since && !((f.at || 0) > opts.since)) { held++; continue }
    ents.push({ name: `files/${encodeURIComponent(d.id)}/${safeName(f.name || d.fileName || `${d.docNo}.${d.type || "pdf"}`)}`, blob: f.blob })
    files++; bytes += f.blob.size
  }
  return { blob: await zipBlob(ents, onProg), docs: docs.length, files, bytes, missing, held }
}
const addPackDiscs = (txt) => { const have = customDiscs(), add = packDiscs(txt).filter((x) => !have.some((h) => h.id === x.id) && !DISCS.some((b) => b.id === x.id)); if (add.length) saveCustomDiscs([...have, ...add]) }

// ---------------------------------------------------------------- sinkron keadaan pengguna (parameter, pasal tersimpan, catatan, data proyek)
// Isi paket berasal dari perangkat lain: semua nilai dibersihkan (jenis & panjang) sebelum dipakai.
const num0 = (v) => (Number.isFinite(+v) ? +v : 0)
const str = (v, n = 400) => String(v ?? "").slice(0, n)
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {})
export const cleanPin = (p) => (p && typeof p === "object" ? { txt: str(p.txt, 120), num: p.num == null || p.num === "" || !Number.isFinite(+p.num) ? null : +p.num, src: str(p.src, 400), doc: str(p.doc, 80), at: num0(p.at) } : null)
export const cleanSaved = (x) => (x && typeof x === "object" && x.key ? { key: str(x.key, 800), doc: str(x.doc, 80), docNo: str(x.docNo, 160), rev: str(x.rev, 30), docT: str(x.docT, 400), no: str(x.no, 60), title: str(x.title, 400), page: num0(x.page), text: str(x.text, 4000), q: str(x.q, 300), note: str(x.note, 4000), at: num0(x.at), ...(x.mt ? { mt: num0(x.mt) } : {}) } : null)
const cleanProj = (p) => Object.fromEntries(Object.entries(obj(p)).filter(([k, v]) => k.length <= 24 && typeof v === "string").slice(0, 16).map(([k, v]) => [k, v.slice(0, 300)]))
const cleanTimes = (o) => Object.fromEntries(Object.entries(obj(o)).filter(([k, t]) => k.length <= 800 && Number.isFinite(+t) && +t > 0).map(([k, t]) => [k, +t]))
// keadaan di perangkat ini → bagian "sync" paket
export const stateOut = (S, app = "") => ({ app, pins: obj(S.pins), saved: Array.isArray(S.saved) ? S.saved : [], ord: (S.saved || []).map((x) => x.key), ordT: S.ordT || 0, proj: obj(S.proj), projT: S.projT || 0, del: { pins: { ...obj(S.del && S.del.pins) }, saved: { ...obj(S.del && S.del.saved) } } })
const mtOf = (x) => x.mt || x.at || 0
// gabung keadaan dari paket ke keadaan perangkat ini; per butir, yang lebih baru menang; hapusan (jejak hapus) ikut bila lebih baru dari butirnya
export function mergeState(S0, inc0) {
  const inc = obj(inc0), idel = obj(inc.del)
  const S = { pins: { ...obj(S0.pins) }, saved: (Array.isArray(S0.saved) ? S0.saved : []).slice(), proj: { ...obj(S0.proj) }, projT: S0.projT || 0, ordT: S0.ordT || 0, del: { pins: { ...obj(S0.del && S0.del.pins) }, saved: { ...obj(S0.del && S0.del.saved) } } }
  const n = { pins: 0, unpins: 0, saved: 0, unsaved: 0, notes: 0, proj: 0 }
  for (const [id, p0] of Object.entries(obj(inc.pins))) {
    const p = cleanPin(p0); if (!p || id.length > 80) continue
    if (p.at <= (S.del.pins[id] || 0)) continue
    const cur = S.pins[id]
    if (!cur || p.at > (cur.at || 0)) { S.pins[id] = p; delete S.del.pins[id]; n.pins++ }
  }
  for (const [id, t] of Object.entries(cleanTimes(idel.pins))) {
    if (t > (S.del.pins[id] || 0)) S.del.pins[id] = t
    const cur = S.pins[id]
    if (cur && (cur.at || 0) < t) { delete S.pins[id]; n.unpins++ }
  }
  const pos = new Map(S.saved.map((x, i) => [x.key, i])), add = []
  for (const x0 of Array.isArray(inc.saved) ? inc.saved : []) {
    const x = cleanSaved(x0); if (!x || mtOf(x) <= (S.del.saved[x.key] || 0)) continue
    const i = pos.get(x.key)
    if (i == null) { if (!add.some((y) => y.key === x.key)) { add.push(x); n.saved++ } }
    else if (mtOf(x) > mtOf(S.saved[i])) { if ((x.note || "") !== (S.saved[i].note || "")) n.notes++; S.saved[i] = x }
  }
  S.saved = [...add, ...S.saved]
  for (const [k, t] of Object.entries(cleanTimes(idel.saved))) {
    if (t > (S.del.saved[k] || 0)) S.del.saved[k] = t
    const i = S.saved.findIndex((x) => x.key === k)
    if (i >= 0 && mtOf(S.saved[i]) < t) { S.saved.splice(i, 1); n.unsaved++ }
  }
  if (num0(inc.ordT) > S.ordT && Array.isArray(inc.ord)) {
    const o = new Map(inc.ord.map((k, i) => [String(k), i]))
    S.saved = [...S.saved.filter((x) => !o.has(x.key)), ...S.saved.filter((x) => o.has(x.key)).sort((a, b) => o.get(a.key) - o.get(b.key))]
    S.ordT = num0(inc.ordT)
  }
  if (num0(inc.projT) > S.projT) { S.proj = cleanProj(inc.proj); S.projT = num0(inc.projT); n.proj = 1 }
  return { state: S, n }
}

// paket (.json / isi .zip) → dokumen digabung ke pustaka: dokumen baru ditambah; versi yang lebih baru (upd) menggantikan; dokumen yang dihapus di
// perangkat ini setelah versi paket tidak dihidupkan lagi; jejak hapus dari paket menghapus dokumen yang lebih lama di sini (bisa diurungkan).
// fileOf(id) → { name, read() } berkas asli di dalam paket (atau null)
const tOf = (d) => d.upd || d.addedAt || 0
async function applyPack(txt, fileOf, R, prog) {
  addPackDiscs(txt)
  let o = {}
  try { o = obj(JSON.parse(txt)) } catch (e) { /* parsePack di bawah memberi pesan galat */ }
  const docs = parsePack(txt)
  const local = new Map((await listDocs().catch(() => [])).map((d) => [d.id, d]))
  const have = await fileIds().catch(() => new Set())
  let k = 0
  for (const d of docs) {
    k++
    const cur = local.get(d.id)
    if (!cur && (deletedDocs()[d.id] || 0) >= tOf(d)) { R.skip.push(d); continue }
    if (cur && tOf(cur) >= tOf(d)) R.same.push(cur)
    else { await putDoc(d); local.set(d.id, d); (cur ? R.upd : R.done).push(d) }
    const fe = fileOf && !have.has(d.id) ? fileOf(d.id) : null
    if (fe) { try { const b = await fe.read(); await putFile(d.id, b, fe.name, b.type); have.add(d.id); R.files++ } catch (er) { R.errs.push({ name: fe.name, msg: er.message || String(er) }) } }
    if (prog) prog(k / Math.max(1, docs.length), `${k}/${docs.length}`)
  }
  const dd = cleanTimes(o.docDel)
  for (const [id, t] of Object.entries(dd)) {
    const cur = local.get(id)
    if (cur && tOf(cur) < t) { const f = await getFile(id).catch(() => null); await delDoc(id, t); local.delete(id); R.gone.push([cur, f]) }
    else markDeleted({ [id]: t })
  }
  if (o.sync) R.syncs.push({ ...obj(o.sync), made: str(o.made, 40) })
}

// impor banyak berkas sekaligus; onProg(i, n, frac, note, name).
// Hasil { done, upd, same, skip, gone, files, att, syncs, errs }: done = dokumen baru, upd = diperbarui dari paket, same = sudah sama/lebih baru di sini,
// skip = sudah dihapus di sini, gone = [dokumen, berkas] yang dihapus mengikuti paket, files = berkas asli dari paket, att = berkas asli yang dilampirkan
// ke dokumen tanpa berkas (nama & ukuran sama), syncs = bagian "sync" paket (digabung ke keadaan pengguna oleh tampilan, lihat mergeState).
// Paket (.json/.zip) diproses lebih dulu daripada berkas lepas.
export async function importFiles(files, onProg, keepOriginal = true) {
  const R = { done: [], upd: [], same: [], skip: [], gone: [], files: 0, att: [], syncs: [], errs: [] }
  const rank = (f) => (ext(f.name) === "json" ? 0 : ext(f.name) === "zip" ? 1 : 2)
  files = [...files].sort((a, b) => rank(a) - rank(b))
  let bare = []
  const refresh = async () => { try { const have = await fileIds(); bare = (await listDocs()).filter((d) => ORIG.includes(d.type) && !have.has(d.id)) } catch (e) { bare = [] } }
  if (keepOriginal) await refresh()
  const attach = async (f) => {
    const k = bare.findIndex((d) => d.fileName === f.name && d.size === f.size)
    if (k < 0) return false
    const d = bare[k]
    await putFile(d.id, f, f.name, f.type || mimeOf(f.name)); bare.splice(k, 1); R.att.push(d)
    return true
  }
  const one = async (f, prog) => {
    if (ext(f.name) === "json") { await applyPack(await f.text(), null, R, prog); if (keepOriginal) await refresh(); return }
    if (keepOriginal && ORIG.includes(ext(f.name)) && await attach(f)) return
    const d = await parseFile(f, prog)
    await putDoc(d)
    if (keepOriginal && ORIG.includes(d.type)) { try { await putFile(d.id, f, f.name, f.type || mimeOf(f.name)) } catch (e) { /* tanpa berkas asli */ } }
    R.done.push(d)
  }
  let i = 0
  for (const f of files) {
    i++
    const prog = (fr, note, name = f.name) => onProg && onProg(i, files.length, fr, note, name)
    try {
      if (ext(f.name) === "zip") {
        const z = await readZip(f)
        if (z.txt != null) {
          await applyPack(z.txt, keepOriginal ? (id) => { const e = z.files.get(id); return e ? { name: base(e.name), read: () => zipRead(f, e) } : null } : null, R, (fr, note) => prog(fr, "", `${f.name} · ${note}`))
          if (keepOriginal) await refresh()
        } else {
          if (!z.loose.length) throw new Error("ZIP tidak berisi PDF, DOCX, XLSX, TXT, atau paket RTS")
          let k = 0
          for (const e of z.loose) {
            const nm = base(e.name), kk = k++
            try { const b = await zipRead(f, e); await one(new File([b], nm, { type: b.type }), (fr, note) => prog((kk + fr) / z.loose.length, note, `${f.name} › ${nm}`)) }
            catch (er) { R.errs.push({ name: `${f.name} › ${nm}`, msg: er.message || String(er) }) }
          }
        }
      } else await one(f, prog)
    } catch (e) { R.errs.push({ name: f.name, msg: e.message || String(e) }) }
    if (onProg) onProg(i, files.length, 1, "", f.name)
  }
  return R
}
