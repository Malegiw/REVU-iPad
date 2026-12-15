// Kelompok uji pencarian RTS (js/rts.js, js/rts_store.js): token & sinonim Indonesia–Inggris, nilai teknis (MPa, mm, %, K-xxx, ASTM Grade),
// judul pasal, pembuangan kepala/kaki halaman, penyambungan baris PDF, nomor dokumen, peringkat BM25, cuplikan, parameter kunci,
// cek kepatuhan, baris dari item teks PDF, DOCX/XLSX, paket JSON, paket lengkap ZIP (teks + berkas asli), dan penggabungan paket sinkron. Dokumen uji di sini fiktif (bukan isi RTS sebenarnya).
import * as R from "../js/rts.js"
import { docxLines, xlsxPages, parsePack, makePack, unzip, packDiscs, customDiscs, saveCustomDiscs, allDiscs, zipBlob, zipEntries, zipRead, readZip, makeZipPack, crc32Blob, safeName, PACK_JSON, mergeState, stateOut } from "../js/rts_store.js"
import { zipStore } from "../js/desain/xlsx.js"

export async function run({ check }) {
  const truthy = (name, cond, msg) => check(name, cond ? [] : [msg || "gagal"])
  const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want) ? [] : [`${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`])
  const near = (name, got, want, tol = 1e-6) => check(name, Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)) ? [] : [`${got} ≠ ${want}`])

  // ---- token, kata umum, stemer
  eq("tokens: kata umum dibuang, fc' → fc, desimal koma → titik", R.tokens("Beton pondasi pakai mutu berapa? fc' 28,5 MPa"), ["beton", "pondasi", "mutu", "fc", "28.5", "mpa"])
  eq("stemer: jamak Inggris, kata Indonesia berakhiran -as tetap", ["bolts", "piles", "kelas", "batas", "areas", "processes"].map(R.stem), ["bolt", "pile", "kelas", "batas", "area", "process"])

  // ---- kueri & sinonim
  const g1 = R.parseQuery("baut angkur")
  truthy("frasa 'baut angkur' jadi satu kelompok berisi 'anchor bolt'", g1.length === 1 && g1[0].terms.has("§anchor bolt") && g1[0].terms.has("bolt"))
  const g2 = R.parseQuery("beton concrete selimut")
  truthy("kata sekonsep digabung (beton + concrete = 1 kelompok)", g2.length === 2 && g2[0].terms.has("concrete") && g2[1].terms.has("cover"))
  truthy("lantai kerja → lean concrete / blinding", R.parseQuery("lantai kerja")[0].terms.has("§lean concrete") && R.parseQuery("lantai kerja")[0].terms.has("blinding"))

  // ---- nilai teknis
  const v = R.extractValues("min. 28 MPa (4000 psi) at 28 days; cover 75 mm; 3 in. clear; K-300; ASTM A615 Grade 60; BJTS 420; 95% MDD; 85 µm; V = 33 m/s; Section 4 in this")
  const by = (t) => v.find((x) => x.txt === t)
  truthy("28 MPa → tegangan", by("28 MPa") && by("28 MPa").kind === "stress" && by("28 MPa").v === 28)
  near("4000 psi → 27,58 MPa", R.toBase(by("4000 psi").v, "psi"), 27.579, 1e-4)
  truthy("28 days → waktu; 75 mm & 3 in. → panjang", by("28 days").kind === "time" && by("75 mm").kind === "length" && by("3 in.").kind === "length")
  near("3 in. → 76,2 mm", R.toBase(3, "in."), 76.2, 1e-12)
  near("K-300 → fc' ≈ 0,083·300 = 24,9 MPa", by("K-300").v, 24.9, 1e-9)
  near("ASTM A615 Grade 60 → 60 ksi ≈ 413,7 MPa", by("ASTM A615 Grade 60").v, 60 * 6.89476, 1e-9)
  truthy("BJTS 420 → 420 MPa", by("BJTS 420").v === 420)
  truthy("95% → persen; 85 µm → film; 33 m/s → kecepatan (bukan 33 m)", by("95%").kind === "percent" && by("85 µm").kind === "film" && by("33 m/s").kind === "speed")
  truthy("'4 in this' tidak dibaca sebagai 4 inci", !v.some((x) => x.txt.startsWith("4 in")))
  const vp = R.extractValues("factor of safety shall be 3.0 and w/c 0.45; clause 5.2.1 applies", { plain: true }).filter((x) => x.kind === "num").map((x) => x.v)
  eq("angka tanpa satuan hanya bila diminta; nomor pasal 5.2.1 bukan angka", vp, [3, 0.45])
  truthy("tanpa opsi plain, angka polos tidak disorot", !R.extractValues("shall be 3.0").length)

  // ---- judul pasal
  const H = (l) => R.isHeading(l)
  truthy("'5.2.1 Concrete Strength' & '5.2.1. Mutu Beton' = judul", H("5.2.1 Concrete Strength").no === "5.2.1" && H("5.2.1. Mutu Beton").no === "5.2.1")
  truthy("'SECTION 3 – MATERIALS' = judul", H("SECTION 3 – MATERIALS").no === "SECTION 3")
  truthy("butir daftar '1. The contractor shall provide' bukan judul", H("1. The contractor shall provide") === null)
  truthy("'2.5 MPa minimum' bukan judul; baris daftar isi bukan judul", H("2.5 MPa minimum") === null && H("3. CONCRETE ......... 12") === null)
  truthy("kalimat bernomor panjang bukan judul", H("4.3 Concrete shall be placed within 90 minutes after batching.") === null)

  // ---- halaman → bagian
  const pages = [
    ["RTS-CIV-901   Rev. 1", "SAMPLE CONCRETE SPECIFICATION", "1. GENERAL", "This sample covers foundations.", "2. MATERIALS", "2.1 Reinforcing Steel", "Bars shall be ASTM A615 Grade 60.", "Page 1 of 3"],
    ["RTS-CIV-901   Rev. 1", "SAMPLE CONCRETE SPECIFICATION", "3. CONCRETE", "3.1 Concrete Strength", "Structural concrete for foundations shall have a minimum compressive", "strength of 28 MPa at 28 days.", "a) Lean concrete shall be 50 mm thick.", "Page 2 of 3"],
    ["RTS-CIV-901   Rev. 1", "SAMPLE CONCRETE SPECIFICATION", "3.2 Concrete Cover", "Minimum cover for concrete cast against earth is 75 mm.", "4. EARTHWORK", "Backfill shall be compacted to 95% of maximum dry density.", "The factor of safety against bearing failure shall be 3.0.", "Page 3 of 3"],
  ]
  const meta = R.detectDocMeta(pages, "x.pdf")
  eq("nomor dokumen, revisi, judul", [meta.docNo, meta.rev, meta.title], ["RTS-CIV-901", "1", "SAMPLE CONCRETE SPECIFICATION"])
  // judul bukan teks klasifikasi / kop perusahaan / tabel pengesahan (sampul fiktif bergaya dokumen standar perusahaan)
  const cls = "Intended for internal use XYZ or other area as per guidance or permit"
  const cover = (title, extra = []) => [[cls, "PT PERTAMINA HULU ROKAN", ...extra, title, "Document No. ABC-CIV-PRC-900001", "Rev. xx", "Prepared by   Checked by   Approved by"], [cls, "ABC-CIV-PRC-900001   Rev. xx", "REVISION HISTORY"], [cls, "TABLE OF CONTENTS"]]
  truthy("teks klasifikasi, nama perusahaan & tabel pengesahan = bukan judul", R.isBoilerplate(cls) && R.isBoilerplate("PT PERTAMINA HULU ROKAN") && R.isBoilerplate("Prepared by") && !R.isBoilerplate("Work Permit Procedure") && !R.isBoilerplate("Pertamina Pipeline Design Standard"))
  eq("judul Huruf Judul di sampul, bukan baris klasifikasi yang berulang", R.detectDocMeta(cover("Sample Concrete Works Procedure"), "a.pdf").title, "Sample Concrete Works Procedure")
  eq("judul huruf besar di sampul", [R.detectDocMeta(cover("SAMPLE DESIGN CRITERIA"), "a.pdf").docNo, R.detectDocMeta(cover("SAMPLE DESIGN CRITERIA"), "a.pdf").rev, R.detectDocMeta(cover("SAMPLE DESIGN CRITERIA"), "a.pdf").title], ["ABC-CIV-PRC-900001", "xx", "SAMPLE DESIGN CRITERIA"])
  eq("baris 'Title: …' diutamakan", R.detectDocMeta(cover("", ["Title: Sample Steel Fabrication"]), "a.pdf").title, "Sample Steel Fabrication")
  eq("tanpa judul di sampul → sisa nama berkas setelah nomor dokumen", R.detectDocMeta(cover(""), "ABC-CIV-PRC-900001 Sample Earthwork Spec.pdf").title, "Sample Earthwork Spec")
  // jenis dokumen (Specification / Procedure): dari kode pada nomor dokumen, lalu judul, lalu nama berkas
  eq("jenis dari kode nomor dokumen: PRC = Procedure, SP = Specification", [R.detectCategory("ABC-CIV-PRC-900001", "", ""), R.detectCategory("ABC-SP-CI-GG-002", "", "")], ["proc", "spec"])
  eq("nomor dokumen tanpa kode → jenis dari judul, lalu nama berkas", [R.detectCategory("RTS-901", "Concrete Works Specification", ""), R.detectCategory("RTS-901", "Prosedur Pekerjaan Beton", ""), R.detectCategory("RTS-901", "Beton", "Spec_Earthwork.pdf")], ["spec", "proc", "spec"])
  eq("kode pada nomor dokumen menang atas kata di judul", R.detectCategory("ABC-CIV-PRC-1", "Foundation Specification", ""), "proc")
  eq("tanpa petunjuk → other; 'SPARE' bukan kode SP", [R.detectCategory("RTS-901", "Concrete", "x.pdf"), R.detectCategory("ABC-SPARE-1", "", "")], ["other", "other"])
  eq("detectDocMeta menyertakan jenis (PRC pada sampul fiktif)", R.detectDocMeta(cover("SAMPLE DESIGN CRITERIA"), "a.pdf").cat, "proc")
  eq("label jenis", [R.catLab("spec")[0], R.catLab("proc")[0], R.catLab("other")[0]], ["Specification", "Procedure", "Lainnya"])
  // disiplin (Civil, …): dari kode pada nomor dokumen, lalu judul / nama berkas; disiplin tambahan pengguna dari kodenya
  eq("disiplin dari kode nomor dokumen: CIV dan CI = Civil", [R.detectDiscipline("ABC-CIV-PRC-104841", "", ""), R.detectDiscipline("ABC-SP-CI-GG-002", "", "")], ["civil", "civil"])
  eq("tanpa kode → disiplin dari judul / nama berkas; tidak dikenali → other", [R.detectDiscipline("RTS-901", "Civil Works Specification", ""), R.detectDiscipline("RTS-901", "", "Pekerjaan Sipil.pdf"), R.detectDiscipline("ABC-MEC-PRC-1", "Pump", "x.pdf")], ["civil", "civil", "other"])
  eq("kode disiplin: huruf kecil, tanpa duplikat; kode jenis dokumen (SP, PRC) dan simbol dilewati", R.normDiscCodes("MEC, ME; mec sp prc x!"), { codes: ["mec", "me"], skipped: ["sp", "prc", "x!"] })
  const mechD = R.makeDisc({ name: "Mechanical", codes: R.normDiscCodes("MEC, ME").codes }), dl2 = [...R.DISCS, mechD]
  eq("disiplin tambahan dikenali dari kode nomor dokumen dan dari kata pada judul", [R.detectDiscipline("ABC-MEC-PRC-1", "", "", dl2), R.detectDiscipline("ABC-CIV-PRC-1", "", "", dl2), R.detectDiscipline("RTS-1", "Mechanical Pump Specification", "", dl2), R.detectDiscipline("ABC-MEC-PRC-1", "", "")], ["d-mechanical", "civil", "d-mechanical", "other"])
  eq("label disiplin (dan 'Lainnya' untuk yang tidak dikenal)", [R.discLab("civil")[0], R.discLab("d-mechanical", dl2)[0], R.discLab("zzz")[0]], ["Civil", "Mechanical", "Lainnya"])
  eq("detectDocMeta menyertakan disiplin dan jenis (sampul fiktif)", [R.detectDocMeta(cover("SAMPLE DESIGN CRITERIA"), "a.pdf").disc, R.detectDocMeta(cover("SAMPLE DESIGN CRITERIA"), "a.pdf").cat], ["civil", "proc"])
  const secs = R.splitSections(pages)
  eq("pasal terbaca berurutan", secs.map((s) => s.no), ["1", "2.1", "3.1", "3.2", "4"])
  truthy("kepala/kaki halaman berulang dibuang", !secs.some((s) => /Page \d|SAMPLE CONCRETE|RTS-CIV-901/.test(s.text)))
  const s31 = secs.find((s) => s.no === "3.1")
  truthy("baris PDF terpotong disambung; butir a) tetap baris baru", s31.text.includes("minimum compressive strength of 28 MPa") && /\na\) Lean/.test(s31.text))
  truthy("judul kosong menjadi induk ('3 CONCRETE') dan halaman tercatat", s31.parent === "3 CONCRETE" && s31.page === 2)
  eq("reflow", R.reflow(["one two", "three.", "1. item", "x   y", "z"]), "one two three.\n1. item\nx   y\nz")

  // ---- pencarian
  const ix = R.buildIndex([{ id: "a", ...meta, secs }])
  const top = (q, o) => R.search(ix, q, o)[0]
  const r1 = top("beton pondasi pakai mutu berapa")
  truthy("“beton pondasi pakai mutu berapa” → §3.1 (Inggris), semua kata cocok", r1 && r1.sec.no === "3.1" && r1.hit === r1.of, r1 && r1.sec.no)
  truthy("jawaban cepat memuat 28 MPa", r1.values.some((x) => x.txt === "28 MPa"))
  truthy("“selimut beton” → §3.2", top("selimut beton").sec.no === "3.2")
  truthy("“lantai kerja” → §3.1 dengan cuplikan lean concrete", top("lantai kerja").sec.no === "3.1" && /Lean concrete/.test(top("lantai kerja").best))
  truthy("“pemadatan timbunan” → §4 (95%)", top("pemadatan timbunan").sec.no === "4")
  truthy("“mutu tulangan” → §2.1", top("mutu tulangan").sec.no === "2.1")
  truthy("filter dokumen lain → kosong", R.search(ix, "beton", { docId: "zzz" }).length === 0)
  truthy("kata tak dikenal → kosong", R.search(ix, "helikopter").length === 0)
  const sp = R.termSpans("The factor of safety shall be 3.0", R.parseQuery("faktor keamanan"))
  truthy("frasa dengan kata umum di tengah ('factor of safety') tersorot utuh", sp.length && sp[0][0] === 4 && sp[0][1] === 20)
  const sn = R.snippet("Intro text. The factor of safety shall be 3.0. Other.", R.parseQuery("faktor keamanan"), ["num"])
  truthy("titik desimal bukan akhir kalimat (cuplikan memuat 3.0)", sn.best === "The factor of safety shall be 3.0." && sn.values[0].v === 3)

  // ---- parameter kunci & kepatuhan
  const P = (id) => R.PARAMS.find((p) => p.id === id)
  const cand = (id) => R.findParam(ix, P(id), 3)[0]
  truthy("parameter fc' → 28 MPa", cand("fc") && cand("fc").vals.some((x) => x.txt === "28 MPa"))
  truthy("parameter selimut → 75 mm", cand("cover") && cand("cover").vals[0].txt === "75 mm")
  truthy("parameter FS → 3.0", cand("fs") && cand("fs").vals.some((x) => x.v === 3))
  truthy("parameter pemadatan → 95%", cand("compact") && cand("compact").vals[0].txt === "95%")
  near("pinNumber: 4000 psi → MPa", R.pinNumber({ txt: "4000 psi" }, P("fc")), 27.579, 1e-4)
  near("pinNumber: 3 in. → mm", R.pinNumber({ txt: "3 in." }, P("cover")), 76.2, 1e-9)
  near("pinNumber: Grade 60 → MPa", R.pinNumber({ txt: "ASTM A615 Grade 60" }, P("fy")), 413.6856, 1e-6)
  const rows = R.complianceRows({ fc: { txt: "28 MPa" }, cover: { txt: "75 mm" }, settle: { txt: "25 mm" }, bolt: { txt: "ASTM F1554 Grade 36" }, lean: { txt: "50 mm" } },
    [{ param: "fc", val: 30 }, { param: "fc", val: 25 }, { param: "cover", val: 50 }, { param: "settle", val: 50 }, { param: "bolt", val: "ASTM F1554 Gr.36" }, { param: "bolt", val: "ASTM A307 Gr.A" }, { param: "lean", val: 10 }])
  eq("kepatuhan: min/maks/spesifikasi; parameter info tidak dicek", rows.map((r) => [r.p.id, r.ok]), [["fc", true], ["fc", false], ["cover", false], ["bolt", true], ["bolt", false], ["settle", false]])
  // saringan kandidat per parameter: spesifikasi milik elemen lain tidak boleh tersaran
  const okv = (id, txt) => R.extractValues(txt, { plain: P(id).kinds.includes("num") }).filter((x) => P(id).kinds.includes(x.kind) && P(id).ok(x)).map((x) => x.grade || x.txt)
  const pipe = "Closed end concrete filled pipe piles shall conform to ASTM A252 Grade 2."
  eq("ASTM A252 Grade 2 (tiang pipa) bukan kandidat fy / semen / gempa / baut / baja", ["fy", "cement", "seis", "bolt", "steel"].map((id) => okv(id, pipe).length), [0, 0, 0, 0, 0])
  eq("ASTM A252 Grade 2 tetap kandidat tiang pancang", okv("pile", pipe), ["ASTM A252 Grade 2"])
  eq("fy: A615 Grade 60, BJTS 420, 420 MPa diterima; fc' 28 MPa ditolak", okv("fy", "Reinforcing bars ASTM A615 Grade 60 or BJTS 420, fy = 420 MPa; concrete 28 MPa"), ["ASTM A615 Grade 60", "BJTS 420", "420 MPa"])
  eq("fc': 28 MPa & K-300 diterima; fy 420 MPa ditolak", okv("fc", "Concrete fc' 28 MPa, K-300, reinforcement fy 420 MPa"), ["28 MPa", "K-300"])
  eq("semen: C150, Type II, SNI 2049", okv("cement", "Portland cement ASTM C150 Type II or SNI 2049"), ["ASTM C150", "Type II", "SNI 2049"])
  eq("gempa: SNI 1726, kelas situs, Ie; ASTM A36 ditolak", okv("seis", "Seismic design per SNI 1726:2019, Site Class D, importance factor 1.5, ASTM A36"), ["SNI 1726:2019", "Class D", "1.5"])
  eq("elektroda las: E70XX & E7018 diterima, baut/tulangan ditolak", okv("weld", "Welding electrodes shall be AWS E70XX or E7018; reinforcing bars ASTM A615 Grade 60"), ["E70XX", "E7018"])
  truthy("E70XX → 70 ksi ≈ 483 MPa", Math.abs(R.extractValues("electrode E70XX")[0].v - 482.6) < 0.5)
  eq("CBR tanah dasar: 6 % diterima", okv("cbr", "Subgrade shall have a minimum soaked CBR of 6 %."), ["6 %"])
  eq("arah pembanding: fy/baja/las ≤ RTS, pemadatan & CBR ≥ RTS", ["fy", "steel", "weld", "compact", "cbr"].map((id) => P(id).cmp), ["max", "max", "max", "min", "min"])
  eq("baut angkur: F1554 diterima, A615 ditolak", okv("bolt", "Anchor bolts ASTM F1554 Grade 36, dowels ASTM A615 Grade 60"), ["ASTM F1554 Grade 36"])
  eq("drainase: periode ulang (tahun), koefisien C, kecepatan min.", [okv("rp", "return period of 25 years or 10 tahun"), okv("runoff", "runoff coefficient C = 0.9 paved, 0.3 gravel, section 4.2"), okv("vmin", "minimum velocity 0.6 m/s, maximum 3 m/s")], [["25 years", "10 tahun"], ["0.9", "0.3"], ["0.6 m/s"]])
  truthy("pinNumber: jagaan '20 %' tidak dibandingkan dengan mm (periksa manual)", R.pinNumber({ txt: "20 %" }, P("freeboard")) === null && R.pinNumber({ txt: "300 mm" }, P("freeboard")) === 300)
  {
    const ixD = R.buildIndex([{ id: "dr", docNo: "X-CIV-PRC-9", title: "Drainage", secs: R.splitSections([["4.1 Drainage Design", "Minimum velocity 0.6 m/s, maximum velocity 3 m/s for concrete ditches."]]) }])
    eq("drainase: kandidat V maks. = nilai dekat 'maximum', V min. = dekat 'minimum'", [R.findParam(ixD, P("vmax"), 1)[0].vals[0].txt, R.findParam(ixD, P("vmin"), 1)[0].vals[0].txt], ["3 m/s", "0.6 m/s"])
  }
  eq("drainase: kecepatan maks. hanya rentang wajar", okv("vmax", "velocity 0.1 m/s, maximum 3 m/s"), ["3 m/s"])

  // ---- PDF: item teks → baris
  const items = [{ str: "3.1", transform: [1, 0, 0, 10, 50, 700], width: 12, height: 10 }, { str: "Concrete", transform: [1, 0, 0, 10, 70, 700.5], width: 40, height: 10 },
    { str: "Strength", transform: [1, 0, 0, 10, 112, 700], width: 40, height: 10 }, { str: "Next line", transform: [1, 0, 0, 10, 50, 680], width: 40, height: 10 }, { str: "col B", transform: [1, 0, 0, 10, 300, 680], width: 20, height: 10 }]
  eq("item PDF → baris (urut y lalu x, kolom berjauhan dipisah 3 spasi)", R.pdfItemsToLines(items), ["3.1 Concrete Strength", "Next line   col B"])

  // ---- DOCX / XLSX / ZIP
  const dx = '<w:document><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>General</w:t></w:r></w:p><w:p><w:r><w:t>Body &amp; text</w:t></w:r></w:p>' +
    '<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Compaction</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Lift</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>200 mm</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'
  const dl = docxLines(dx)
  eq("DOCX: Heading diberi nomor & ditandai, tabel → sel ' | '", dl, ["§§1\tGeneral", "Body & text", "§§1.1\tCompaction", "Lift | 200 mm"])
  eq("DOCX: judul bertanda selalu jadi pasal", R.splitSections([dl]).map((s) => [s.no, s.title]), [["1", "General"], ["1.1", "Compaction"]])
  const enc = (s) => new TextEncoder().encode(s)
  const zip = zipStore([["xl/sharedStrings.xml", enc('<sst><si><t>Item</t></si><si><t>fc&apos;</t></si></sst>')], ["xl/worksheets/sheet1.xml", enc('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Beton</t></is></c><c r="B2"><v>28</v></c></row></sheetData></worksheet>')]])
  const files = await unzip(zip.buffer)
  eq("XLSX: lembar → baris sel ' | '", xlsxPages(files), [["Item | fc'", "Beton | 28"]])

  if (self.CompressionStream) {
    const raw = enc("<w:document><w:body><w:p><w:r><w:t>Deflate OK</w:t></w:r></w:p></w:body></w:document>")
    const def = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer())
    const z = zipStore([["word/document.xml", def]])
    new DataView(z.buffer).setUint16(8, 8, true)                                      // metode 8 (deflate) di kepala lokal
    const cd = z.length - 22 - 46 - "word/document.xml".length; new DataView(z.buffer).setUint16(cd + 10, 8, true)   // dan di direktori pusat
    const f2 = await unzip(z.buffer)
    eq("ZIP deflate dibuka dengan DecompressionStream", docxLines(new TextDecoder().decode(f2["word/document.xml"])), ["Deflate OK"])
  }

  // ---- paket JSON
  const pk = parsePack(makePack([{ id: "a", ...meta, secs, fileName: "x.pdf", pages: 3 }]))
  truthy("paket JSON ekspor → impor utuh", pk.length === 1 && pk[0].docNo === "RTS-CIV-901" && pk[0].secs.length === secs.length && pk[0].secs[1].text === secs[1].text)
  const pk2 = parsePack(makePack([{ id: "b", docNo: "ABC-SP-CI-GG-002", title: "T", secs, fileName: "y.pdf", pages: 1, cat: "proc", catManual: true, titleManual: true }, { id: "c", docNo: "ABC-CIV-PRC-9", title: "U", secs, fileName: "z.pdf", pages: 1 }]))
  eq("paket JSON menyimpan jenis & penanda manual; tanpa jenis → dikenali dari nomor dokumen", [pk2[0].cat, pk2[0].catManual, pk2[0].titleManual, pk2[1].cat, pk2[1].catManual], ["proc", true, true, "proc", undefined])
  // disiplin di paket JSON (disiplin tambahan disimpan di localStorage; dipulihkan setelah uji agar tidak mengubah pengaturan perangkat)
  const prevDiscs = customDiscs()
  try {
    saveCustomDiscs([{ id: "d-mechanical", name: "Mechanical", codes: ["mec"] }])
    const txt = makePack([{ id: "e", docNo: "ABC-MEC-PRC-7", title: "T", secs, fileName: "e.pdf", pages: 1, disc: "d-mechanical", discManual: true }, { id: "f", docNo: "ABC-CIV-PRC-8", title: "U", secs, fileName: "f.pdf", pages: 1 }])
    const pk3 = parsePack(txt)
    eq("paket JSON menyimpan disiplin & penanda manual; tanpa disiplin → dikenali dari nomor dokumen", [pk3[0].disc, pk3[0].discManual, pk3[1].disc, pk3[1].discManual], ["d-mechanical", true, "civil", undefined])
    eq("paket JSON membawa definisi disiplin tambahan", packDiscs(txt), [{ id: "d-mechanical", name: "Mechanical", codes: ["mec"] }])
    eq("allDiscs = Civil bawaan + disiplin tambahan", allDiscs().map((d) => d.id), ["civil", "d-mechanical"])
  } finally { saveCustomDiscs(prevDiscs) }
  let bad = ""
  try { parsePack('{"x":1}') } catch (e) { bad = e.message }
  truthy("paket tidak sah ditolak", /paket RTS/.test(bad))

  // ---- paket lengkap (.zip): tulis → baca, kompatibel dengan pembaca ZIP lama, deflate, nama UTF-8, pemetaan berkas asli
  const bytes = async (b) => new Uint8Array(await b.arrayBuffer())
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
  truthy("CRC-32 nilai uji standar (\"123456789\" → CBF43926)", (await crc32Blob(new Blob(["123456789"]))) === 0xCBF43926)
  const big = new Uint8Array(300000).map((_, i) => (i * 7 + (i >> 9)) & 255)
  const zb = await zipBlob([{ name: "a.txt", blob: new Blob(["halo"]) }, { name: "files/d1/Dokumen Ü·beton.pdf", blob: new Blob([big]) }], null, new Date(2026, 11, 14, 9, 30))
  const ze = await zipEntries(zb)
  truthy("ZIP: 2 isi, nama UTF-8 utuh, metode simpan", ze.length === 2 && ze[1].name === "files/d1/Dokumen Ü·beton.pdf" && ze.every((e) => e.method === 0) && ze[1].size === big.length)
  truthy("ZIP: isi dibaca kembali sama persis (300 kB)", same(await bytes(await zipRead(zb, ze[1])), big) && (await (await zipRead(zb, ze[0])).text()) === "halo")
  const old = await unzip(await zb.arrayBuffer())
  truthy("ZIP: terbaca juga oleh pembaca ZIP DOCX/XLSX", same(old["files/d1/Dokumen Ü·beton.pdf"], big) && new TextDecoder().decode(old["a.txt"]) === "halo")
  const xz = new Blob([zipStore([["x/y.xml", "<a/>"]])]), xe = await zipEntries(xz)
  truthy("ZIP: berkas ZIP lain (penulis XLSX) terbaca", xe.length === 1 && (await (await zipRead(xz, xe[0])).text()) === "<a/>")
  if (self.CompressionStream) {
    const plain = "beton fc' 28 MPa ".repeat(500), comp = await bytes(await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream("deflate-raw"))).blob())
    const dz = new Uint8Array(await (await zipBlob([{ name: "folder/catatan.txt", blob: new Blob([comp]) }])).arrayBuffer()), dv = new DataView(dz.buffer)
    const co = dv.getUint32(dz.length - 22 + 16, true); dv.setUint16(8, 8, true); dv.setUint16(co + 10, 8, true)
    const de = await zipEntries(new Blob([dz]))
    truthy("ZIP: isi terkompresi (deflate, dari komputer) dibuka", de[0].method === 8 && (await (await zipRead(new Blob([dz]), de[0])).text()) === plain)
  }
  let notZip = ""
  try { await zipEntries(new Blob(["%PDF-1.4 bukan zip"])) } catch (e) { notZip = e.message }
  truthy("berkas bukan ZIP ditolak", /bukan berkas ZIP/.test(notZip))
  eq("nama berkas aman di dalam ZIP", [safeName("a/b:c?.pdf"), safeName(""), safeName("..rahasia.pdf")], ["a_b_c_.pdf", "berkas", "rahasia.pdf"])
  const pdocs = [{ id: "d/1", docNo: "ABC-CIV-SP-0001", title: "Beton", secs, fileName: "A.pdf", size: big.length, type: "pdf", pages: 3 }, { id: "d2", docNo: "ABC-CIV-PRC-0002", title: "Tanah", secs, fileName: "B.pdf", size: 10, type: "pdf", pages: 1 }]
  const zp = await makeZipPack(pdocs, null, async (id) => (id === "d/1" ? { blob: new Blob([big], { type: "application/pdf" }), name: "A:1.pdf" } : null))
  const rz = await readZip(zp.blob)
  truthy("paket lengkap: 2 dokumen, 1 berkas asli, dibaca kembali", zp.docs === 2 && zp.files === 1 && parsePack(rz.txt).length === 2 && rz.files.size === 1 && rz.files.has("d/1"))
  const fe = rz.files.get("d/1"), fb = await zipRead(zp.blob, fe)
  truthy("paket lengkap: PDF asli utuh, nama aman, jenis application/pdf", same(await bytes(fb), big) && fe.name === "files/d%2F1/A_1.pdf" && fb.type === "application/pdf")
  truthy("paket lengkap: berisi " + PACK_JSON + " (bisa dibuka di app Files)", (await zipEntries(zp.blob))[0].name === PACK_JSON)
  const loose = await readZip(await zipBlob([{ name: "RTS/", blob: new Blob([]) }, { name: "RTS/PHR-CIV-1.pdf", blob: new Blob(["%PDF"]) }, { name: "__MACOSX/RTS/._PHR-CIV-1.pdf", blob: new Blob(["x"]) }, { name: "RTS/.DS_Store", blob: new Blob(["x"]) }, { name: "RTS/foto.jpg", blob: new Blob(["x"]) }, { name: "RTS/Spek.docx", blob: new Blob(["x"]) }]))
  eq("ZIP biasa (folder PDF): hanya PDF/DOCX/XLSX/TXT, tanpa __MACOSX/.DS_Store", loose.loose.map((e) => e.name), ["RTS/PHR-CIV-1.pdf", "RTS/Spek.docx"])

  // ---- paket sinkron: gabung keadaan pengguna (yang lebih baru menang, jejak hapus, urutan, pembersihan)
  const pinA = { txt: "28 MPa", num: 28, src: "SP §2.1", doc: "d1", at: 100 }
  const base0 = { pins: { conc: pinA, cover: { txt: "75 mm", num: 75, src: "", doc: "", at: 100 } }, saved: [{ key: "k1", doc: "d1", text: "A", note: "", at: 100 }, { key: "k2", doc: "d1", text: "B", note: "", at: 100 }], proj: { name: "Lama" }, projT: 100, del: { pins: {}, saved: {} } }
  const m1 = mergeState(base0, { pins: { conc: { ...pinA, txt: "30 MPa", num: 30, at: 200 }, cover: { txt: "50 mm", num: 50, at: 50 }, grout: { txt: "50 MPa", num: "x", at: 150 } } })
  truthy("sinkron parameter: lebih baru menang, lebih lama diabaikan, angka rusak jadi kosong", m1.state.pins.conc.txt === "30 MPa" && m1.state.pins.cover.txt === "75 mm" && m1.state.pins.grout.num === null && m1.n.pins === 2)
  const m2 = mergeState(base0, { del: { pins: { conc: 150, cover: 50 } } })
  truthy("sinkron parameter: dilepas di perangkat lain (lebih baru) ikut dilepas; jejak lama tidak", !m2.state.pins.conc && m2.state.pins.cover && m2.state.del.pins.conc === 150 && m2.n.unpins === 1)
  const m3 = mergeState({ ...base0, del: { pins: { grout: 300 }, saved: {} } }, { pins: { grout: { txt: "40 MPa", at: 250 } } })
  truthy("sinkron parameter: yang sudah dilepas di sini setelahnya tidak kembali", !m3.state.pins.grout && m3.n.pins === 0)
  const m4 = mergeState(base0, { saved: [{ key: "k3", text: "C", at: 300 }, { key: "k1", text: "A", note: "Berlaku T-101", at: 100, mt: 250 }, { key: "k2", text: "B", note: "lama", at: 90 }] })
  truthy("sinkron pasal: baru masuk di atas, catatan lebih baru menang, yang lebih lama diabaikan", m4.state.saved.map((x) => x.key).join() === "k3,k1,k2" && m4.state.saved[1].note === "Berlaku T-101" && m4.state.saved[2].note === "" && m4.n.saved === 1 && m4.n.notes === 1)
  const m5 = mergeState(base0, { del: { saved: { k1: 200, k2: 50 } }, saved: [{ key: "k9", text: "Z", at: 10 }] })
  truthy("sinkron pasal: dihapus di perangkat lain ikut terhapus bila lebih baru", m5.state.saved.map((x) => x.key).join() === "k9,k2" && m5.n.unsaved === 1)
  const m6 = mergeState({ ...base0, del: { pins: {}, saved: { k3: 400 } } }, { saved: [{ key: "k3", text: "C", at: 300 }] })
  truthy("sinkron pasal: yang dihapus di sini setelahnya tidak kembali", m6.state.saved.length === 2 && m6.n.saved === 0)
  const m7 = mergeState(base0, { ord: ["k2", "k1"], ordT: 500, proj: { name: "Proyek Baru", client: 7, ["x".repeat(40)]: "y" }, projT: 400 })
  truthy("sinkron urutan & data proyek: lebih baru menang, isi bukan teks dibuang", m7.state.saved.map((x) => x.key).join() === "k2,k1" && m7.state.proj.name === "Proyek Baru" && !("client" in m7.state.proj) && Object.keys(m7.state.proj).length === 1 && m7.n.proj === 1)
  const out = stateOut({ ...base0, ordT: 7 }, "YMD-RTS"), back = mergeState({ pins: {}, saved: [] }, JSON.parse(JSON.stringify(out)))
  truthy("stateOut → mergeState: perangkat kosong menerima semuanya", out.app === "YMD-RTS" && Object.keys(back.state.pins).length === 2 && back.state.saved.length === 2 && back.state.proj.name === "Lama" && back.n.pins === 2 && back.n.saved === 2)
  const again = mergeState(back.state, JSON.parse(JSON.stringify(out)))
  truthy("sinkron dua kali dengan paket sama: tidak ada perubahan", Object.values(again.n).every((v) => v === 0) && JSON.stringify(again.state.saved) === JSON.stringify(back.state.saved))
  const junk = mergeState(base0, { pins: { a: "bukan objek", b: null }, saved: ["x", { text: "tanpa kunci" }, { key: "k5", text: "y".repeat(9000), at: 1 }], del: "rusak", proj: "rusak", projT: "abc" })
  truthy("paket rusak/berlebihan: dibersihkan, tidak merusak keadaan", Object.keys(junk.state.pins).length === 2 && junk.state.saved[0].key === "k5" && junk.state.saved[0].text.length === 4000 && junk.state.proj.name === "Lama")
  const pk2v = JSON.parse(makePack([{ id: "u1", docNo: "ABC-CIV-SP-1", title: "T", secs, fileName: "u.pdf", pages: 1, addedAt: 10, upd: 99 }], { app: "YMD-RTS", pins: {} }))
  truthy("paket v2: upd, jejak hapus & keadaan ikut; upd terbaca kembali", pk2v.v === 2 && pk2v.docs[0].upd === 99 && typeof pk2v.docDel === "object" && pk2v.sync.app === "YMD-RTS" && parsePack(JSON.stringify(pk2v))[0].upd === 99)
}
