// Kelompok uji modul Desain (js/desain/*.js) terhadap nilai acuan teori/tertutup (bukan Python): tekanan tanah, ACI/SNI 2847, AISC 360, Winkler vs
// Matlock–Reese & Hetenyi, Broms, API RP 2GEO, API 650 Annex E, SNI 1726/1727, kombinasi beban, Richart–Whitman, serta penulis XLSX/PDF.
import * as core from "../js/desain/core.js"
import * as rc from "../js/desain/rc.js"
import * as st from "../js/desain/steel.js"
import * as ft from "../js/desain/footing.js"
import * as pl from "../js/desain/pile.js"
import * as tk from "../js/desain/tank.js"
import * as dy from "../js/desain/dynamic.js"
import { crc32, buildXlsx } from "../js/desain/xlsx.js"
import { winAnsi, textWidth, reportPdf } from "../js/desain/pdf.js"
import { footFrom } from "../js/desain/settle.js"
import { settleShallow, deriveSoil, defaultSoil, SETTLE_OPT } from "../js/desain/soil.js"
import { analyze } from "../js/penurunan.js"
import * as dp from "../js/desain/deep.js"
import * as dui from "../js/desain/ui.js"
import * as rw from "../js/desain/rows.js"
import { projDefaults } from "../js/project.js"
import * as mVessel from "../js/desain/m_vessel.js"
import { PRESETS as PRESETS_V } from "../js/desain/vessel.js"
import * as mTrafo from "../js/desain/m_trafo.js"
import * as mTangki from "../js/desain/m_tangki.js"
import * as mDinamis from "../js/desain/m_dinamis.js"
import * as mPole from "../js/desain/m_pole.js"
import * as po from "../js/desain/pole.js"
import * as mPs from "../js/desain/m_pipesup.js"
import * as psu from "../js/desain/pipesup.js"
import * as mGd from "../js/desain/m_gedung.js"
import * as gd from "../js/desain/gedung.js"
import * as gdu from "../js/desain/gedung_ui.js"
import * as gsk from "../js/desain/gedung_sketch.js"
import * as mt from "../js/desain/mto.js"
import * as mTiang from "../js/desain/m_tiang.js"
import * as kb from "../js/desain/kombinasi.js"
import * as sar from "../js/desain/saran.js"
import * as svw from "../js/desain/settle_view.js"
import { runMod, costOk, parseMoney } from "../js/desain_ui.js"
import { planPoly as fPoly, pedArea as fPedA } from "../js/desain/footing.js"
import { hashText, sentences, stageTexts } from "../js/voice.js"
import * as sim from "../js/simpan.js"
import * as pkt from "../js/paket.js"
import * as bdg from "../js/banding.js"
import * as dr from "../js/desain/drainase.js"
import * as mDr from "../js/desain/m_drainase.js"
import * as v3 from "../js/desain/view3d.js"
import * as m3 from "../js/desain/model3d.js"
import * as sec from "../js/desain/sections.js"
import * as cn from "../js/desain/conn.js"
import * as mSb from "../js/desain/m_sambungan.js"
import * as f2 from "../js/desain/frame2d.js"
import * as ai from "../js/desain/aisc.js"
import * as mRk from "../js/desain/m_rangka.js"
import * as an from "../js/desain/angin.js"
import * as mAn from "../js/desain/m_angin.js"
import * as gl from "../js/desain/galian.js"
import * as mGl from "../js/desain/m_galian.js"
import * as jl from "../js/desain/jalan.js"
import * as mJl from "../js/desain/m_jalan.js"
import * as dw from "../js/desain/dinding.js"
import * as mDw from "../js/desain/m_dinding.js"
import * as tg from "../js/desain/tanggul.js"
import * as mTg from "../js/desain/m_tanggul.js"
import * as rq from "../js/desain/rtsreq.js"

export async function run({ check }) {
  const near = (name, got, want, rel = 1e-6, abs = 1e-9) => check(name, Math.abs(got - want) <= Math.max(abs, rel * Math.abs(want)) ? [] : [`${got} ≠ ${want} (toleransi ${rel})`])
  const truthy = (name, cond, msg) => check(name, cond ? [] : [msg || "gagal"])
  core.setCode({ wind: "7-16", aci: "14" })            // nilai acuan di bawah diverifikasi untuk SNI 1727:2020/ASCE 7-16 & SNI 2847:2019/ACI 318-14

  // ---- tekanan tanah
  const g6 = ft.makeGeo(ft.planPoly("rect", 6, 6))
  let p = ft.pressure(g6, 1000, 0, 1000)
  near("tekanan: e = B/6 → q maks = 2P/A, q min = 0", p.qmax, 2000 / 36); near("tekanan: q min di batas kern", p.qmin, 0, 0, 1e-9)
  p = ft.pressure(g6, 1000, 0, 1500)
  near("tekanan satu arah di luar kern: q maks = 2P/(3L(B/2 − e))", p.qmax, 2000 / (3 * 6 * 1.5), 2e-3); near("tekanan satu arah: kontak = 3(B/2 − e)/B", p.contact, 0.75, 1e-2)
  p = ft.pressure(g6, 1000, 900, 1200)
  near("tekanan dua arah: kesetimbangan gaya terpenuhi (residu)", p.err, 0, 0, 1e-8)
  truthy("tekanan: resultan di luar dasar → guling", ft.pressure(g6, 100, 0, 400).mode === "overturn")
  truthy("tekanan: P ≤ 0 → terangkat", ft.pressure(g6, -5, 0, 0).mode === "uplift")
  const go = ft.makeGeo(ft.planPoly("oct", 5))
  near("oktagon: luas = 0,8284·F²", go.A, 0.828427 * 25, 1e-4)

  // ---- beton SNI 2847 / ACI 318M-14
  near("asFlex: Mu 200 kN·m, b 1000, d 500, fc 30, fy 420", rc.asFlex(200, 1000, 500, 30, 420).As, 1077.317, 1e-5)
  near("φMn dari As kembali ke Mu", rc.phiMn(1077.317, 1000, 500, 30, 420), 200, 1e-4)
  near("β1 fc' 40 MPa = 0,764", rc.beta1(40), 0.85 - 0.05 * 12 / 7, 1e-9)
  near("ρ susut fy 420 = 0,0018", rc.rhoTS(420), 0.0018); near("ρ susut fy 280 = 0,0020", rc.rhoTS(280), 0.0020)
  near("ld D16 fy 420 fc 30 = fy/(2,1√fc)·db", rc.ld(16, 420, 30), 420 / (2.1 * Math.sqrt(30)) * 16, 1e-9)
  near("ldh D19 = 0,24·fy·0,7/√fc·db", rc.ldh(19, 420, 30), 0.24 * 420 * 0.7 / Math.sqrt(30) * 19, 1e-9)
  near("vc dua arah bujur sangkar interior = 0,33√fc", rc.vcTwo(30, 1, 40, 4000, 500), 0.33 * Math.sqrt(30), 1e-9)
  const sq = rc.rectPoly(400, 400), bars = rc.barsRect(400, 400, 8, 59.5, core.barA(19))
  near("P–M: tarik murni φPt = 0,9·fy·As", rc.pmCapacity(sq, bars, 30, 420, 0, 0).phiPt, -0.9 * 420 * 8 * core.barA(19) / 1000, 1e-9)
  near("P–M: φPn maks = 0,8·0,65·Po", rc.pmCapacity(sq, bars, 30, 420, 0, 0).phiPmax, 0.52 * (0.85 * 30 * (160000 - 8 * core.barA(19)) + 420 * 8 * core.barA(19)) / 1000, 1e-9)
  const c0 = rc.pmCapacity(sq, bars, 30, 420, 0, 0)
  truthy("P–M: lentur murni 400×400 8D19 dalam rentang wajar (110–160 kN·m)", c0.phiMn > 110 && c0.phiMn < 160, String(c0.phiMn))

  // ---- baja AISC 360-16
  const pp = st.pipeCapacity(406.4, 12.7, 241, 8000, 4000)
  near("pipa kompak: φMn = 0,9·Fy·Z", pp.phiMn, 0.9 * 241 * (406.4 ** 3 - 381 ** 3) / 6 / 1e6, 1e-9)
  truthy("pipa D/t = 32 kompak (λp = 0,07E/Fy)", pp.fclass === "kompak")
  near("tarik leleh φPt = 0,9·Fy·A", pp.phiPt, 0.9 * 241 * Math.PI / 4 * (406.4 ** 2 - 381 ** 2) / 1000, 1e-9)
  near("H1-1a: Pr/Pc ≥ 0,2", st.h1(50, 100, 30, 100), 0.5 + 8 / 9 * 0.3, 1e-12); near("H1-1b: Pr/Pc < 0,2", st.h1(10, 100, 30, 100), 0.05 + 0.3, 1e-12)
  near("Ase M24 = 0,7854(d − 0,9382p)²", st.anchorAse(24), 0.7854 * (24 - 0.9382 * 3) ** 2, 1e-4)

  // ---- lateral Winkler vs Matlock–Reese (nh) dan Hetenyi (k tetap)
  const EI = 200e6 * Math.PI / 64 * (0.4064 ** 4 - 0.381 ** 4), nh = 5000, T = Math.pow(EI / nh, 0.2)
  const fr = pl.winkler(EI, 0, 25, (z) => nh * z, "free", 1, 0), fx = pl.winkler(EI, 0, 25, (z) => nh * z, "fixed", 1, 0)
  near("Matlock–Reese kepala bebas: y0 = 2,435·H·T³/EI", fr.y0 * EI / T ** 3, 2.435, 5e-3)
  near("Matlock–Reese kepala bebas: Mmax = 0,772·H·T", fr.Mmax / T, 0.772, 5e-3)
  near("Matlock–Reese kepala jepit: y0 = 0,93·H·T³/EI", fx.y0 * EI / T ** 3, 0.93, 5e-3)
  near("Matlock–Reese kepala jepit: M kepala = 0,93·H·T", Math.abs(fx.Mhead) / T, 0.93, 5e-3)
  const k = 20000, be = Math.pow(k / (4 * EI), 0.25)
  near("Hetenyi kepala bebas: y0 = 2Hβ/k", pl.winkler(EI, 0, 30, () => k, "free", 1, 0).y0, 2 * be / k, 1e-2)
  near("Hetenyi kepala jepit: M0 = H/(2β)", Math.abs(pl.winkler(EI, 0, 30, () => k, "fixed", 1, 0).Mhead), 1 / (2 * be), 1e-2)
  // ---- Broms
  const D = 0.4064, Mu = 400, Kp = 3, gs = 18
  let H1 = 100; for (let i = 0; i < 200; i++) H1 = Mu / (0.544 * Math.sqrt(H1 / (gs * D * Kp)))
  let H2 = 100; for (let i = 0; i < 200; i++) H2 = 2 * Mu / (0.544 * Math.sqrt(H2 / (gs * D * Kp)))
  const bs = pl.bromsGeneral([{ h: 30, type: "sand", g: 18, phi: 30, cu: 0, nh: 0 }], 99, D, 20, 0, Mu)
  near("Broms pasir, tiang panjang kepala bebas", bs.freeLong, H1, 1e-2); near("Broms pasir, tiang panjang kepala jepit", bs.fixLong, H2, 1e-2)
  near("Broms pasir, tiang pendek kepala jepit = 1,5γDL²Kp", bs.fixShort, 1.5 * gs * 400 * D * Kp, 1e-3)
  const bc = pl.bromsGeneral([{ h: 30, type: "clay", g: 17, phi: 0, cu: 50, nh: 0 }], 99, D, 20, 0, Mu)
  let H3 = 100; for (let i = 0; i < 300; i++) H3 = Mu / (1.5 * D + 0.5 * H3 / (9 * 50 * D))
  near("Broms lempung, tiang panjang kepala bebas", bc.freeLong, H3, 1e-2); near("Broms lempung, pendek kepala jepit = 9cuD(L − 1,5D)", bc.fixShort, 9 * 50 * D * (20 - 1.5 * D), 1e-3)
  // ---- API RP 2GEO & helical
  near("API pasir φ 35 → δ 30: Nq 40, qlim 9,6 MPa", pl.apiSand(35).Nq, 40); near("API α lempung ψ = 0,25 → α = 1,0", pl.alphaClay(25, 100), 1.0)
  near("API α lempung ψ = 4 → 0,5·ψ^−0,25", pl.alphaClay(400, 100), 0.5 * Math.pow(4, -0.25), 1e-12)
  near("AC358: Nq = 1 + 0,56(12φ)^(φ/54) pada φ 30", pl.nqHelix(30), 1 + 0.56 * Math.pow(360, 30 / 54), 1e-12)
  near("Converse–Labarre 2×2, s = 3D", pl.convLab(2, 2, 1, 3), 1 - Math.atan(1 / 3) * 180 / Math.PI * 4 / 360, 1e-12)
  near("p-multiplier AASHTO 3 baris s = 3D", pl.pmGroup(3, 3), (0.8 + 0.4 + 0.3) / 3, 1e-12)
  const ax = pl.axialPipe(0.4064, 0.0127, 10, false, [{ h: 20, type: "clay", g: 18, cu: 50, phi: 0, nh: 0 }], 99)
  truthy("aksial ujung tertutup lempung: Qb = 9cu·A", Math.abs(ax.Qb - 9 * 50 * Math.PI * 0.4064 ** 2 / 4) < 1e-6)

  // ---- SNI 1726 / 1727
  const sp = core.seismicParams(0.8, 0.35, "SD")
  near("Fa kelas SD, Ss 0,8 (interpolasi)", sp.Fa, 1.18, 1e-9); near("Fv kelas SD, S1 0,35", sp.Fv, 1.95, 1e-9); near("SDS = 2/3·Fa·Ss", sp.SDS, 2 / 3 * 1.18 * 0.8, 1e-12)
  near("Cs = SDS/(R/Ie)", core.seismicCoef({ SDS: 0.6, SD1: 0.4, S1: 0.35, R: 2, Ie: 1.25, method: "cs" }).Cs, 0.375, 1e-12)
  near("Cs min struktur nongedung 0,03", core.seismicCoef({ SDS: 0.2, SD1: 0.1, S1: 0.1, R: 8, Ie: 1, method: "cs" }).Cs, 0.03, 1e-12)
  near("Kz eksposur C, z 10 m", core.kz(10, "C"), 2.01 * Math.pow(10 / 274.32, 2 / 9.5), 1e-12)
  near("qz = 0,613·Kz·Kd·V²", core.qz(40, 10, { exp: "C", Kd: 0.95 }), 0.613 * core.kz(10, "C") * 0.95 * 1600 / 1000, 1e-12)
  // ---- kombinasi
  const cb = core.expandCombos({ D: [100], Do: [50], Wx: [5], Wy: [3], Ex: [7], Ey: [7] }, 1, { SDS: 0.6 })
  near("kombinasi A6: (1 + 0,14·SDS)(D + Do) + 0,7E", cb.find((c) => c.id === "A6 +x").vec[0], 1.084 * 150 + 0.7 * 7, 1e-12)
  near("kombinasi U7: (0,9 − 0,2·SDS)(D + Do) − E", cb.find((c) => c.id === "U7 −x").vec[0], 0.78 * 150 - 7, 1e-12)
  truthy("kombinasi tanpa L/T/Dt tidak dibentuk", !cb.some((c) => ["A2", "A3", "A10", "U2", "U8"].includes(c.base)))
  near("ortogonal 100–30 menambah varian gempa", core.expandCombos({ D: [1], Ex: [1], Ey: [1] }, 1, { SDS: 0.5, ortho: true }).filter((c) => c.base === "A6").length, 12)

  // ---- API 650 Annex E (D/H = 1)
  const s = tk.seismicAPI({ D: 10, H: 10, SG: 1, Hs: 11, tBot: 8, seis: { SDS: 0.6, SD1: 0.3, S1: 0.3, Ie: 1, TL: 8, anchored: false } }, 100, 20, 30, 1000, 0.5)
  near("API E: Wi/Wp = 1 − 0,218·D/H (D/H < 1,333)", s.Wi / 1000, 1 - 0.218, 1e-12)
  near("API E: Wc/Wp = 0,230·D/H·tanh(3,67·H/D)", s.Wc / 1000, 0.23 * Math.tanh(3.67), 1e-12)
  near("API E: Xi = (0,5 − 0,094·D/H)·H", s.Xi, 0.406 * 10, 1e-12)
  near("API E: Tc = 1,8·Ks·√D", s.Tc, 1.8 * 0.578 / Math.sqrt(Math.tanh(3.68)) * Math.sqrt(10), 1e-12)
  near("API E: Ai = SDS·Ie/Rwi (swa-angkur 3,5)", s.Ai, 0.6 / 3.5, 1e-12)

  // ---- Richart–Whitman
  const I = { ...dy.PRESETS.wtp, exm: 0, eym: 0, Gmode: "G", Gsoil: 50000, Vs: 0, red: 1, nu: 0.3, gs: 18, emb: 0, Fo: 0 }
  const Dd = dy.dynamics(I), r0 = Math.sqrt(I.Bx * I.By / Math.PI), kz = 4 * 50000 * r0 / 0.7
  near("Richart: Kz = 4Gr0/(1 − ν) (tanpa tanam)", Dd.modes[0].K, kz, 1e-12)
  near("Richart: fn = √(K/m)/2π", Dd.modes[0].f, Math.sqrt(kz / Dd.m) / (2 * Math.PI), 1e-12)
  near("ISO 1940: Fo = mr·(G/ω)·ω²", Dd.FoAuto, I.Wr / core.G * I.Gq / 1000 * 2 * Math.PI * I.rpm / 60, 1e-12)

  // ---- penautan Desain ↔ Penurunan
  const fo = footFrom("oct", 4, 4, 0.82843 * 16, 1.5, 80, "vessel", "uji")
  near("telapak oktagon → lingkaran luas sama", Math.PI * fo.B ** 2 / 4, 0.82843 * 16, 1e-9)
  const dsT = deriveSoil(defaultSoil())
  const sf = settleShallow(dsT, { shape: "persegi", B: 3, L: 4, Df: 1.0, q: 120 })
  truthy("penurunan dari modul Desain dihitung dengan mesin tab Penurunan (data tab Tanah)", sf.res && sf.res.s_life > 0 && Math.abs(sf.res.q_gross - 120) < 1e-9)
  const sf2 = settleShallow(dsT, { shape: "persegi", B: 3, L: 4, Df: 1.0, q: 240 })
  truthy("penurunan naik bila tekanan naik", sf2.res.s_life > sf.res.s_life)

  // ---- penulis berkas
  near("CRC32('123456789') = 0xCBF43926", crc32(new TextEncoder().encode("123456789")), 0xCBF43926)
  const xl = buildXlsx([{ name: "Uji", rows: [["a", 1.5]] }], { title: "t", author: "Yan Malegi Diardi" })
  truthy("XLSX: tanda tangan ZIP PK\\x03\\x04", xl[0] === 0x50 && xl[1] === 0x4B && xl[2] === 3 && xl[3] === 4)
  truthy("WinAnsi idempoten untuk —, •, …", winAnsi(winAnsi("a—b•c…")) === winAnsi("a—b•c…") && winAnsi("φ ≤ γ") === "phi <= gamma")
  near("lebar teks Helvetica 'Helvetica' 10 pt", textWidth("Helvetica", 10, false), (722 + 556 + 222 + 500 + 556 + 278 + 222 + 500 + 556) / 100, 1e-12)
  const pdf = reportPdf({ title: "Uji", sub: "s", refs: "r", project: {}, stamp: "01/01/2026 - 00:00", copy: "© Yan Malegi Diardi (01/01/2026 - 00:00)", author: "Yan Malegi Diardi", units: "SI", ok: true, gov: "", metrics: [], sections: [{ h: "1", kv: [["a", "1", "m"]] }] },
    { suite: "", project: "", client: "", doc: "", rev: "", eng: "", chk: "", date: "", units: "", codes: "", allOk: "OK", notOk: "X", param: "", value: "", check: "", ref: "", dem: "", cap: "", unit: "", status: "", combo: "", foot: "", page: "" })
  const head = String.fromCharCode(...pdf.slice(0, 8)), tail = String.fromCharCode(...pdf.slice(-6))
  truthy("PDF: kepala %PDF-1.4 dan akhir %%EOF", head === "%PDF-1.4" && tail.includes("%%EOF"))
  // kendali dokumen: Rev berikutnya, riwayat revisi di PDF & lembar Ringkasan, nama Disetujui di blok judul
  truthy("Rev berikutnya: kosong → A, A → B, 0 → 1, 9 → 10", rw.nextRev("") === "A" && rw.nextRev("A") === "B" && rw.nextRev("b") === "c" && rw.nextRev("0") === "1" && rw.nextRev("9") === "10")
  const pjR = { name: "Uji", rev: "B", eng: "Penyusun", chk: "Pemeriksa", app: "Penyetuju", revs: [{ rev: "A", date: "01/12/2026", desc: "Issued for review", by: "P1", chk: "C1", app: "" }, { rev: "", date: "", desc: "", by: "", chk: "", app: "" }, { rev: "B", date: "20/12/2026", desc: "Issued for approval", by: "P1", chk: "C1", app: "A1" }] }
  const rvR = dui.revRows(pjR)
  truthy("riwayat revisi: baris kosong dibuang, sel kosong jadi –", rvR.length === 2 && rvR[0][5] === "–" && rvR[1].join("|") === "B|20/12/2026|Issued for approval|P1|C1|A1")
  const pdfTxt = (u8) => { let t = ""; for (let i = 0; i < u8.length; i++) t += String.fromCharCode(u8[i]); return t }
  const pdfR = pdfTxt(reportPdf({ title: "Uji", sub: "s", refs: "r", project: pjR, stamp: "01/01/2026 - 00:00", copy: "©", author: "a", units: "SI", ok: true, gov: "", metrics: [],
    sections: [{ h: "Riwayat revisi", table: { cols: ["Rev.", "Tanggal", "Uraian", "Dibuat", "Diperiksa", "Disetujui"], rows: rvR } }] }, { suite: "", project: "P", client: "", doc: "", rev: "Rev.", eng: "", chk: "", app: "Disetujui", loc: "Lokasi", date: "", units: "", codes: "", allOk: "OK", notOk: "X" }))
  truthy("PDF blok judul memuat Disetujui + nama, tabel revisi memuat uraian revisi", /Disetujui/.test(pdfR) && /Penyetuju/.test(pdfR) && /Issued for approval/.test(pdfR))
  truthy("data proyek bawaan: isian Disetujui & riwayat revisi kosong", projDefaults().info.app === "" && Array.isArray(projDefaults().info.revs) && !projDefaults().info.revs.length)

  // ---- edisi terbaru: ASCE 7-22 & ACI 318-19
  core.setCode({ wind: "7-22", aci: "19" })
  near("ASCE 7-22: Kz eksposur C, z 10 m = 2,41(z/zg)^(2/9,8), zg 750 m", core.kz(10, "C"), 2.41 * Math.pow(10 / 749.81, 2 / 9.8), 1e-12)
  near("ASCE 7-22: Kz(C, 4,6 m) ≈ 0,85 (Tabel 26.10-1)", core.kz(4.6, "C"), 0.85, 5e-3)
  near("ASCE 7-22: Kz(B, 4,6 m) = 0,57 (dibulatkan)", Math.round(core.kz(4.6, "B") * 100) / 100, 0.57, 1e-12)
  near("ASCE 7-22: Kz(D, 4,6 m) ≈ 1,03", core.kz(4.6, "D"), 1.03, 6e-3)
  near("ASCE 7-22: qz tanpa Kd", core.qz(40, 10, { exp: "C", Kd: 0.95 }), 0.613 * core.kz(10, "C") * 1600 / 1000, 1e-12)
  const wf = core.windOnBody({ V: 40, exp: "C", Kd: 0.95, G: 0.85 }, 1, 0, 10, 1, 1)
  near("ASCE 7-22: F = qz·Kd·G·Cf·Af (§29.4)", wf.F, core.qz(40, 5, { exp: "C" }) * 0.95 * 0.85 * 10, 1e-12)
  near("ACI 318-19: λs = √(2/(1 + 0,004d))", rc.lamS(500), Math.sqrt(2 / 3), 1e-12)
  near("ACI 318-19: vc satu arah = 0,66λsρw^(1/3)√fc'", rc.vcOne(30, 1, 0.002, 500), 0.66 * Math.sqrt(2 / 3) * Math.cbrt(0.002) * Math.sqrt(30), 1e-12)
  near("ACI 318-19: λs ≤ 1 untuk d kecil", rc.lamS(100), 1, 1e-12)
  near("ACI 318-19: vc dua arah dikali λs", rc.vcTwo(30, 1, 40, 4000, 500), 0.33 * Math.sqrt(30) * Math.sqrt(2 / 3), 1e-12)
  near("ACI 318-19: ldh = fy·ψr·ψc/(23√fc')·db^1,5", rc.ldh(19, 420, 30), 420 * 1.6 * (30 / 105 + 0.6) / (23 * Math.sqrt(30)) * Math.pow(19, 1.5), 1e-12)
  truthy("label acuan mengikuti edisi", core.edLabel("SNI 2847 §22.5 · SNI 1727:2020 · AISC 360-16") === "ACI 318-19 §22.5 · ASCE 7-22 · AISC 360-22")
  core.setCode({ wind: "7-16", aci: "14" })
  truthy("label lama dipertahankan bila edisi SNI", core.edLabel("SNI 2847 §22.5 · SNI 1727:2020") === "SNI 2847 §22.5 · SNI 1727:2020")
  core.setCode({ wind: "7-22", aci: "19" })

  // ---- alur desain: kapasitas tiang tunggal (tab Tanah) → beban → jumlah tiang → ukuran & tebal cap → tulangan → cek
  const g32 = dp.gridLayout(3, 2, 5, 3, 0.5)
  truthy("grid 3 × 2 pada 5 × 3 m, ce 0,5: sx = sy = 2 m, pusat di titik berat", g32.sx === 2 && g32.sy === 2 && Math.abs(g32.piles.reduce((a, q) => a + q.x + q.y, 0)) < 1e-12 && g32.piles.length === 6)
  const spc = dp.spacing({ pD: 406.4, psD: 3, pceD: 1 })
  near("jarak tiang s = 3D", spc.s, 3 * 0.4064, 1e-12); near("tepi ce = maks(1·D; D/2 + 0,15)", spc.ce, 0.4064, 1e-12)
  near("tepi ce minimum D/2 + 150 mm", dp.spacing({ pD: 406.4, psD: 3, pceD: 0.75 }).ce, 0.2032 + 0.15, 1e-12)
  const rl = dp.ringLayout(11.2, 0.41, 2.1)
  let dmin = Infinity
  rl.piles.forEach((a, i) => rl.piles.slice(i + 1).forEach((b) => { dmin = Math.min(dmin, Math.hypot(a.x - b.x, a.y - b.y)) }))
  truthy("tangki: susunan radial (cincin konsentris + pusat), bukan grid", rl.rings.length >= 2 && rl.rings[0].R === 11.2 / 2 - 0.41 && rl.rings[rl.rings.length - 1].n === 1 && rl.piles.length === rl.rings.reduce((a, g) => a + g.n, 0))
  truthy("tangki: jarak antar tiang radial ≥ s", dmin >= 2.1 - 1e-9, `jarak min ${dmin}`)
  truthy("tangki: n tiap cincin = ⌊2πR/s⌋", rl.rings.slice(0, -1).every((g) => g.n === Math.max(3, Math.floor(2 * Math.PI * g.R / 2.1))))
  const dsx = deriveSoil(defaultSoil())
  const pPipe = dp.singlePile(dp.effPile({ pSrc: "proj" }, { pile: projDefaults().pile }), dsx, 1.5)
  near("tiang tunggal: Qa desain = min(Qu/FS; Pa struktur)", pPipe.Qad, Math.min(pPipe.Qac, pPipe.Pstr), 1e-12)
  near("tiang tunggal: Qa geoteknik = Qu/FS tekan", pPipe.Qac, pPipe.ax.Qc / projDefaults().pile.fsC, 1e-12)
  near("tiang tunggal: Ha = min(Hu Broms/FS; H defleksi izin)", pPipe.Ha, Math.min(pPipe.Hal, pPipe.Hd), 1e-12)
  truthy("tiang modul = tiang rencana tab Tanah bila pSrc = proj", dp.effPile({ pSrc: "proj", pD: 999 }, { pile: { ...projDefaults().pile, D: 600 } }).pD === 600 && dp.effPile({ pSrc: "own", pD: 999 }, { pile: projDefaults().pile }).pD === 999)
  const sc = dui.siteCtx({ V: 32, exp: "C", Kzt: 1, Kd: 0.95, Ss: 0.8, S1: 0.35, cls: "SD", TL: 8 })
  const mctx = { ...sc, cmbOpts: { SDS: sc.sp.SDS, wpFrac: 0.5, ortho: false, enabled: {}, factors: {} }, soil: dsx, bear: { method: "spt", FS: 3 }, settle: { ...SETTLE_OPT }, pile: projDefaults().pile }
  const runM = (M, o) => { const st = { ...M.defaults(), ...o }; if (M.form) M.form(st, () => {}); return M.run(st, mctx) }
  for (const [nm, M] of [["vessel", mVessel], ["trafo", mTrafo], ["tangki", mTangki], ["dinamis", mDinamis]]) {
    for (const fd of ["shallow", "deep"]) {
      const o = runM(M, { fdType: fd }), bad = o.checks.filter((c) => !c.ok && !c.info)
      truthy(`${nm} ${fd === "deep" ? "dalam" : "dangkal"} otomatis: semua pemeriksaan OK`, !bad.length, bad.map((c) => c.item).join("; "))
      truthy(`${nm} ${fd === "deep" ? "dalam" : "dangkal"}: alur perhitungan ${fd === "deep" ? 7 : 6} langkah, diawali ${fd === "deep" ? "kapasitas tiang tunggal" : "daya dukung qa"}`, o.flow && o.flow.length === (fd === "deep" ? 7 : 6) && o.flow[0].ic === (fd === "deep" ? "pile" : o.flow[0].ic) && o.flow[o.flow.length - 2].ok === true)
    }
  }
  const vd = runM(mVessel, { fdType: "deep" }), vf = vd.flow
  truthy("vessel dalam: n ≥ P/Qa dan minimal 2 × 2", Number(String(vf[2].v).replace(/\D/g, "")) >= Math.max(4, Math.ceil(Number(String(vf[2].sub).match(/= ([\d.,]+)/)[1].replace(",", ".")))))
  const nOf = (o) => Number(String(o.flow[2].v).replace(/\D/g, ""))
  truthy("trafo dalam: jarak maks tiang lebih besar → tiang tidak bertambah", nOf(runM(mTrafo, { fdType: "deep", psMax: 5 })) <= nOf(runM(mTrafo, { fdType: "deep" })))
  truthy("tangki dalam: denah tiang radial", /radial/.test(runM(mTangki, { fdType: "deep" }).flow[2].sub))
  // ---- tangki: pilihan sistem (pelat penuh / ringwall) juga di atas tiang, tiang helical, cek pons
  {
    const tR = runM(mTangki, { fdType: "deep", found: "ring" }), bR = tR.checks.filter((c) => !c.ok && !c.info)
    truthy("tangki ringwall di atas tiang: semua pemeriksaan OK, judul & alur 7 langkah", !bR.length && /Ringwall di atas Tiang/.test(tR.title) && tR.flow.length === 7, bR.map((c) => c.item).join("; "))
    truthy("tangki ringwall di atas tiang: tabel balok cincin + reaksi tiang + pons", ["ringwall di atas tiang", "Reaksi tiang", "pons"].every((k) => tR.tables.some((t) => t.title.includes(k))))
    truthy("tangki ringwall di atas tiang: pons tiang menembus ringwall & pad kolom diperiksa", tR.checks.some((c) => /Pons tiang menembus ringwall/.test(c.item)) && tR.checks.some((c) => /pons.*pad kolom/i.test(c.item)))
    const t2 = runM(mTangki, { fdType: "deep", found: "ring", pRows: 2 }), R2 = t2.checks.find((c) => /Jarak/.test(c.item) && /tiang/i.test(c.item))
    truthy("tangki ringwall 2 baris zig-zag: jumlah tiang genap per baris, jarak ≥ s minimum", /×\d*[02468]$/.test(t2.metrics[0].val) && R2 && R2.ok, t2.metrics[0].val)
    const tS = runM(mTangki, { fdType: "deep", found: "slab" })
    truthy("tangki pelat penuh di atas tiang: judul pelat + pons tiang & kolom atap", /Pelat di atas Tiang/.test(tS.title) && tS.checks.some((c) => /Pons tiang/.test(c.item)) && tS.checks.some((c) => /pons\) kolom atap/.test(c.item)))
    const tD = runM(mTangki, { fdType: "shallow", found: "slab", D: 8 })
    truthy("tangki pelat penuh dangkal: pons kolom atap pada pelat diperiksa", tD.checks.some((c) => /pons\) kolom atap pada pelat/.test(c.item)) && tD.tables.some((t) => /pons/.test(t.title)))
    const HEL = { fdType: "deep", pSrc: "own", pk: "helical", pD: 141.3, pt: 9.5, pFy: 345, pHel: [300, 350, 400], pL: 9, pTq: 30 }
    const tH = runM(mTangki, { ...HEL, preset: "surge", D: 6, Hs: 7.32, H: 6.2, SG: 0.9, Ht: 7, roof: "self", nCol: 0, found: "ring" })
    truthy("tangki tiang helical: nama & jumlah helix tampil, cek jarak 3D + benam helix + korelasi torsi", /helical/i.test(tH.sub + JSON.stringify(tH.kv)) && ["3 × helix", "tertanam", "Kt"].every((k) => tH.checks.some((c) => c.item.includes(k))), tH.checks.map((c) => c.item).filter((x) => /helix|Kt/.test(x)).join("; "))
    const hp = tH.tables.find((t) => /Kapasitas aksial/.test(t.title))
    truthy("tangki tiang helical: tabel kapasitas memuat baris per helix", hp && hp.rows.filter((r) => /helix/i.test(JSON.stringify(r))).length >= 3)
    const hel3 = tH.drawings.find((d) => d.d3), hs = hel3 && hel3.make("print")
    truthy("tangki tiang helical: 3D & gambar potongan tergambar", hs && hs.querySelectorAll("polygon").length > 40 && tH.drawings.length >= 4)
    const tk = await import("../js/desain/tank.js"), pz = tk.punch(500, 0.4, 400, 30, {})
    const v0 = 0.75 * 0.33 * Math.sqrt(30), pe = tk.punch(500, 0.4, 400, 30, { eOut: 0.2 })
    truthy("pons: b0 = 4(c+d) interior, φvc = 0,75·0,33·λs·√fc (λs ≤ 1)", Math.abs(pz.b0 - 4 * 800) < 1e-6 && pz.phiVc <= v0 + 1e-9 && pz.phiVc >= v0 * Math.sqrt(2 / (1 + 0.004 * 400)) - 1e-9 && pz.aS === 40, JSON.stringify(pz))
    truthy("pons tepi: penampang kritis terpotong → b0 lebih kecil, αs 30", pe.b0 < pz.b0 && pe.aS === 30 && pe.cut && pe.ur > pz.ur)
  }

  // ---- power pole: beban kawat dari span, guy tarik-saja, superposisi Winkler, modul lengkap (Type A/C/D/TP, pipa & helical)
  {
    const w = sc.wind, sA = po.applyPreset({ ...mPole.defaults() }, "A"), th = sA.theta * Math.PI / 180
    const setsA = po.wireSets(sA), ph = setsA.find((x) => x.id === "ph")
    near("pole: T = %RTS × RTS (ACSR Linnet 15%)", ph.T, 0.15 * 62.7, 1e-12)
    truthy("pole: span angin tangen = (L1 + L2)/2, dead-end = L1/2", po.spans({ ...sA, L1: 80, L2: 120 }).Lw === 100 && po.spans({ ...sA, fn: "deadend", L1: 80 }).Lw === 40)
    const cA = po.poleCases(sA, w)
    near("pole tangen: Hx tegangan = Σ n·2T·sin(θ/2)", cA.C.Do[1], setsA.reduce((a, x) => a + x.n * 2 * x.T * Math.sin(th / 2), 0), 1e-12)
    near("pole tangen: My tegangan = Σ n·2T·sin(θ/2)·z", cA.C.Do[4], setsA.reduce((a, x) => a + x.n * 2 * x.T * Math.sin(th / 2) * x.z, 0), 1e-12)
    const fw = ph.n * core.qz(w.V, ph.z, w) * core.kdF(w) * sA.Gw * sA.Cfw * ph.w.d / 1000 * po.spans(sA).Lw * Math.cos(th / 2)
    near("pole: angin konduktor = n·qz·Kd·Gw·Cf·d·Lw·cos(θ/2)", cA.items.find((it) => it.k === "Wx" && it.z === ph.z && it.Hx > 0 && /Konduktor|Phase/.test(it.lab)).Hx, fw, 1e-12)
    near("pole: berat kawat = n·w·g·Lv", cA.items.filter((it) => it.k === "D" && it.z === ph.z && /×/.test(it.lab)).reduce((a, it) => a + it.P, 0), ph.n * ph.w.w * po.KG * po.spans(sA).Lv, 1e-12)
    const sD = po.applyPreset({ ...mPole.defaults() }, "D"), cD = po.poleCases(sD, w), setsD = po.wireSets(sD)
    truthy("pole dead-end: tarikan penuh Σ n·T arah Y, tanpa resultan X", Math.abs(cD.C.Do[2] - setsD.reduce((a, x) => a + x.n * x.T, 0)) < 1e-9 && Math.abs(cD.C.Do[1]) < 1e-12)
    // guy dead-end ψ = 0: F = Mx/hG, T = F/sinβ, pondasi tanpa momen arah Y, P bertambah T·cosβ
    const gD = po.guyGeom(sD), v = [10, 0, 30, 400, 0], r1 = po.guySolve(v, gD), F1 = 400 / sD.hG
    near("guy dead-end: T = (Mx/hG)/sinβ", r1.Tg, F1 / Math.sin(Math.PI / 4), 1e-12)
    truthy("guy dead-end: Mx pondasi = 0, Hy = Hy − F, P = P + T·cosβ", Math.abs(r1.Mx) < 1e-9 && Math.abs(r1.Hy - (30 - F1)) < 1e-9 && Math.abs(r1.P - (10 + r1.Tg * Math.cos(Math.PI / 4))) < 1e-9)
    const r2 = po.guySolve([10, 0, -5, -60, 0], gD)
    truthy("guy tarik-saja: beban berbalik → guy kendur (pre-tension), momen ke tiang", r2.slack && Math.abs(r2.Tg - sD.Tpre) < 1e-12 && Math.abs(r2.Mx + 60) < 1e-9)
    // 2 guy searah kawat (Type C): beban simetris X dibagi rata; tarikan satu sisi → satu guy, sisa = F·sin δ·hG
    const sC = po.applyPreset({ ...mPole.defaults() }, "C"), gC = po.guyGeom(sC), psi = (90 - sC.theta / 2 - sC.gOff) * Math.PI / 180
    const r3 = po.guySolve([0, 20, 0, 0, 200], gC)
    truthy("guy sudut: resultan X dibagi 2 guy, Th = F/(2cosψ), tanpa sisa momen", Math.abs(r3.guys[0].Th - 200 / sC.hG / (2 * Math.cos(psi))) < 1e-9 && Math.abs(r3.guys[1].Th - r3.guys[0].Th) < 1e-9 && Math.hypot(r3.Mx, r3.My) < 1e-9)
    const d1 = [Math.sin(sC.theta / 2 * Math.PI / 180), Math.cos(sC.theta / 2 * Math.PI / 180)], Fm = 300 / sC.hG
    const r4 = po.guySolve([0, 0, 0, Fm * d1[1] * sC.hG, Fm * d1[0] * sC.hG], gC)
    near("guy sudut, tarikan satu sisi: satu guy memikul F·cos δ, sisa momen F·sin δ·hG ke tiang", Math.hypot(r4.Mx, r4.My), Fm * Math.sin(sC.gOff * Math.PI / 180) * sC.hG, 1e-9)
    const cC = po.poleCases({ ...sC, bwMode: "all" }, w), setsC = po.wireSets(sC), thC = sC.theta * Math.PI / 180
    truthy("kasus satu sisi: B = Σ n·T·(−sin θ/2, cos θ/2)", Math.abs(cC.C.B[1] + setsC.reduce((a, x) => a + x.n * x.T * Math.sin(thC / 2), 0)) < 1e-9 && Math.abs(cC.C.B[2] - setsC.reduce((a, x) => a + x.n * x.T * Math.cos(thC / 2), 0)) < 1e-9)
    // Winkler: respons H & M di muka tanah = tiang dengan panjang bebas e (H di atas tanah)
    const lay = [{ h: 3, type: "sand", g: 17, cu: 0, phi: 30, nh: 0 }, { h: 30, type: "sand", g: 19, cu: 0, phi: 34, nh: 0 }]       // pasir: kD(0) = 0 → diskretisasi muka tanah identik
    const pmd = po.pileModel({ Dmm: 219.1, tmm: 7.18, Fy: 241, Lp: 12, layers: lay, gwt: 1 }), we = pl.winkler(pmd.EI, 2, 12, pmd.kD, "free", 1, 0, 140)
    near("Winkler: y(H, M = H·e) superposisi = tiang dengan panjang bebas e", pmd.resp(1, 2).y, we.y[we.z.findIndex((z) => Math.abs(z) < 1e-9)], 1e-6)
    // modul lengkap
    const pA = runM(mPole, {}), pC = runM(mPole, po.applyPreset({ ...mPole.defaults() }, "C")), pTP = runM(mPole, po.applyPreset({ ...mPole.defaults() }, "TP"))
    truthy("modul pole Type A: tanpa guy, alur 5 langkah, ada cek syarat gambar (40 ft, 5 T, sudut ≤ 3°)", pA.flow.length === 5 && !pA.checks.some((c) => /guy/i.test(c.item)) && pA.checks.filter((c) => /40 ft|5 T|3°/.test(c.item)).length === 3, pA.flow.length + "")
    truthy("modul pole Type C: 2 guy searah kawat + kasus satu sisi (AB/UB) + cek angkur", pC.flow.length === 7 && pC.combos.some((c) => c.id === "AB") && pC.checks.some((c) => /angkur|anchor/i.test(c.item)) && pC.R.rows[0].g.guys.length === 2)
    truthy("modul pole TP: riser menambah berat & angin", pTP.tables[1].rows.some((r) => /riser/i.test(r[1])))
    truthy("Type A dengan sudut 5° → cek sudut tangen tidak OK", runM(mPole, { theta: 5 }).checks.some((c) => /3°/.test(c.item) && !c.ok))
    const pH = runM(mPole, { ...po.applyPreset({ ...mPole.defaults() }, "D"), type: "helical", ds: 323.9, ts: 9.53, aType: "helical", fsC: 2, fsT: 2 })
    truthy("modul pole helical: tiang & angkur helical, cek 12D angkur, tanpa cek 40 ft", pH.checks.some((c) => /12D/.test(c.item)) && !pH.checks.some((c) => /40 ft/.test(c.item)) && pH.tables.some((t) => /helical/i.test(t.title)))
    truthy("modul pole: kombinasi ASD ± angin X/Y lengkap", ["A4 +x", "A4 −x", "A4 +y", "A4 −y"].every((id) => pA.combos.some((c) => c.id === id)))
    const rx = runM(mPole, { lsrc: "react", loads: [{ k: "D", P: 20 }, { k: "Wx", Vx: 8, My: 100 }] })
    // reaksi manual di dasar pole → muka tanah: M = M_dasar + V·hs, ditambah berat & angin stub; isi otomatis → hasil sama dengan mode otomatis
    const sBase = { lsrc: "react", rRef: "base", loads: [{ k: "D", P: 20 }, { k: "Wx", Vx: 8, My: 100 }] }, rb = runM(mPole, sBase), stA = po.stubCases(po.poleCases({ ...mPole.defaults(), ...sBase }, w))
    truthy("reaksi manual di dasar pole: My tanah = My + Vx·hs + angin stub, P = P + berat stub", Math.abs(rb.cases.Wx[4] - (100 + 8 * mPole.defaults().hs + stA.Wx[4])) < 1e-9 && Math.abs(rb.cases.D[0] - (20 + stA.D[0])) < 1e-9)
    const aM = (o) => o.R.asd.find((r) => r.c.id === "A4 +x").M
    const fillG = runM(mPole, { lsrc: "react", rRef: "ground", loads: mPole.autoRows(mPole.defaults(), w, "ground") }), fillB = runM(mPole, { lsrc: "react", rRef: "base", loads: mPole.autoRows(mPole.defaults(), w, "base") })
    truthy("isi dari hasil otomatis (muka tanah / dasar pole) → momen muka tanah sama dengan mode otomatis", Math.abs(aM(fillG) - aM(pA)) < 1e-6 && Math.abs(aM(fillB) - aM(pA)) < 1e-6, `${aM(fillG)} ${aM(fillB)} ${aM(pA)}`)
    truthy("isi dari hasil otomatis → UR struktur (B1 P-Δ) sama dengan mode otomatis", Math.abs(fillG.R.wS.urS - pA.R.wS.urS) < 1e-6 && Math.abs(fillB.R.wS.urS - pA.R.wS.urS) < 1e-6)
    // las sambungan pole – kepala tiang: CJP = logam dasar; PJP & las sudut pada cincin las tipis
    const Wc = po.weldGeom({ ...sA, wType: "cjp" }, 219.1, 7.18), wc = po.weldUR(Wc, 12, 7, 90)
    near("las CJP: f = Pu/A + Mu/S pipa tertipis, kapasitas 0,9Fy", wc.fn, 12000 / Wc.base.A + 90e6 / Wc.base.S, 1e-12)
    const Wf = po.weldGeom({ ...sA, wType: "fillet", wS: 8, FEXX: 483 }, 219.1, 7.18), wf = po.weldUR(Wf, 12, 7, 90), te = 0.707 * 8, Dw = sA.Dp + te
    near("las sudut keliling: fr = √((P/Aw + M/Sw)² + (2V/Aw)²), Aw = π·Dw·0,707w", wf.fr, Math.hypot(12000 / (Math.PI * Dw * te) + 90e6 / (Math.PI * Dw * Dw * te / 4), 2 * 7000 / (Math.PI * Dw * te)), 1e-12)
    const Wp = po.weldGeom({ ...sA, wType: "pjp", wE: 5, FEXX: 483 }, 219.1, 7.18), wpp = po.weldUR(Wp, 12, 7, 90)
    near("las PJP: tarik normal = M/Sw − P/Aw ≤ 0,80·0,6FEXX", wpp.fn / wpp.cn, (90e6 / Wp.Sw - 12000 / Wp.Aw) / (0.8 * 0.6 * 483), 1e-12)
    truthy("las: minimum PJP (J2.3) & las sudut (J2.4) menurut tebal tertipis", po.minPJP(7.18) === 5 && po.minFillet(7.18) === 5 && po.minFillet(12) === 5 && po.minFillet(14) === 6)
    truthy("modul pole: cek las CJP (OD sama) ada, OD beda → CJP tidak OK", pA.checks.some((c) => /CJP/.test(c.item) && c.ok) && runM(mPole, { D: 323.9, t: 9.53 }).checks.some((c) => /CJP butt/.test(c.item) && !c.ok))
    truthy("modul pole: kepala tiang 1 m di atas tanah → momen di las lebih besar dari stub 2,59 m", runM(mPole, { hs: 1, Lpole: 14.39 }).R.wWd.Mw > pA.R.wWd.Mw)
    truthy("modul pole: input reaksi langsung dipakai apa adanya (P 20, H 0,6×8)", Math.abs(rx.R.asd.find((r) => r.c.id === "A4 +x").g.P - 20) < 1e-9 && Math.abs(rx.R.asd.find((r) => r.c.id === "A4 +x").H - 4.8) < 1e-9)
  }

  // ---- pipe support: rangka 2D (hitungan tangan), beban pipa, kapasitas AISC, base plate, modul lengkap
  {
    const col = psu.secOf("H150"), bm = psu.secOf("WF200")
    const mkF = (kind, o = {}) => { const G = { kind, H: 3, H1: 2, tiers: 1, S: 2.4, ov: 0.4, aL: 0, aR: 0, zb: 0, col: { sec: col, p: psu.props(col) }, beam: { sec: bm, p: psu.props(bm) }, colAxis: "x", conn: "rigid", base: "fixed", pipes: [], ...o }; const M = psu.buildModel(G); return { G, M, fr: psu.frame2d(M.nodes, M.elems, M.supports) } }
    const a = mkF("stanchion"), va = psu.caseVectors(a.M, a.G, { A: { n: [{ x: 0, z: 3, fx: 10, fz: -20 }], y: [{ x: 0, z: 3, fy: 5 }] } }, a.fr)
    const v0 = va.vec.A, top = a.M.cols[0].ids[a.M.cols[0].ids.length - 1]
    truthy("pipe support stanchion: P = 20, Vx = 10, My = F·H = 30, Vy = 5, Mx = 15", [[v0[0], 20], [v0[1], 10], [v0[4], 30], [v0[2], 5], [v0[3], 15]].every(([g, w]) => Math.abs(g - w) < 1e-9))
    near("pipe support stanchion: lendutan puncak = PL³/3EI", va.vec.A[va.lay.disp + 2 * top], 10 * 27 / (3 * 200000 * psu.props(col).Ix * 1e-9), 1e-9)
    const g = mkF("goalpost"), vg = psu.caseVectors(g.M, g.G, { V: { n: [{ x: -0.6, z: 3, fz: -30 }, { x: 0.6, z: 3, fz: -30 }], y: [] }, H: { n: [{ x: 0, z: 3, fx: 10 }], y: [] } }, g.fr)
    truthy("goal post: beban simetris terbagi rata (P1 = P2 = 30), ΣVx = F lateral, ΣP = 0 akibat lateral", Math.abs(vg.vec.V[0] - 30) < 1e-9 && Math.abs(vg.vec.V[5] - 30) < 1e-9 && Math.abs(vg.vec.H[1] + vg.vec.H[6] - 10) < 1e-9 && Math.abs(vg.vec.H[0] + vg.vec.H[5]) < 1e-9)
    const gp = mkF("goalpost", { conn: "pinned", pipes: [{ x: -0.6 }, { x: 0.6 }] }), vp = psu.caseVectors(gp.M, gp.G, { V: { n: [{ x: -0.6, z: 3, fz: -30 }, { x: 0.6, z: 3, fz: -30 }], y: [] } }, gp.fr)
    near("goal post sambungan sendi: momen balok = balok sederhana P·a = 30 × 0,6", psu.memberForces(gp.M, vp.lay, vp.vec.V, "b1").M, 18, 1e-9)
    truthy("goal post sambungan sendi: dasar jepit tanpa momen akibat beban vertikal simetris", Math.abs(vp.vec.V[4]) < 1e-9)
    near("momen arah Y balok: beban di tengah → F·S/4", psu.beamMy([-1.2, 1.2], 0, 0, 10), 6, 1e-12)
    near("momen arah Y balok: beban di overhang 0,4 m → −F·0,4 di kolom", psu.beamMy([-1.2, 1.2], 1.2, 1.6, 10), -4, 1e-12)
    const pl = psu.pipeLoads({ OD: 219.1, t: 8.18, rho: 850, ti: 50, rhoI: 150, L: 6 }), ID = (219.1 - 2 * 8.18) / 1000
    near("beban pipa: isi = ρ·g·π/4·ID²·L", pl.PDo, 850 * 9.80665 / 1000 * Math.PI / 4 * ID * ID * 6, 1e-12)
    near("beban pipa: baja = 77·π/4·(OD² − ID²)·L (+ isolasi)", pl.PD, (77 * Math.PI / 4 * (0.2191 ** 2 - ID * ID) + 150 * 9.80665 / 1000 * Math.PI / 4 * (0.3191 ** 2 - 0.2191 ** 2)) * 6, 1e-12)
    const pc = psu.props(col), cap = psu.memberCap(col, pc, 250, { KLx: 6300, KLy: 6300, Lb: 3000, Cb: 1 })
    const Mp = 250 * pc.Zx, Mltb = Mp - (Mp - 0.7 * 250 * pc.Sx) * (3000 - cap.Lp) / (cap.Lr - cap.Lp)
    near("AISC F2: Lp < Lb ≤ Lr → Mn = Cb[Mp − (Mp − 0,7FySx)(Lb − Lp)/(Lr − Lp)]", cap.phiMnx, 0.9 * Mltb / 1e6, 1e-12)
    const Fe = Math.PI ** 2 * 200000 / (6300 / pc.ry) ** 2
    near("AISC E3: φPn = 0,9·Fcr·A, Fcr = 0,877Fe bila Fy/Fe > 2,25 (KL/r = 168, sumbu lemah)", cap.phiPn, 0.9 * (250 / Fe > 2.25 ? 0.877 * Fe : Math.pow(0.658, 250 / Fe) * 250) * pc.A / 1000, 1e-12)
    const capS = psu.memberCap(col, pc, 250, { KLx: 2000, KLy: 2000, Lb: 1000, Cb: 1 }), FeS = Math.PI ** 2 * 200000 / (2000 / pc.ry) ** 2
    near("AISC E3: inelastis Fy/Fe ≤ 2,25 → Fcr = 0,658^(Fy/Fe)·Fy", capS.phiPn, 0.9 * Math.pow(0.658, 250 / FeS) * 250 * pc.A / 1000, 1e-12)
    truthy("H1-1 biaksial: Pr/Pc ≥ 0,2 dan < 0,2", Math.abs(psu.h1b(50, 100, 10, 40, 5, 20) - (0.5 + 8 / 9 * 0.5)) < 1e-12 && Math.abs(psu.h1b(10, 100, 10, 40, 5, 20) - (0.05 + 0.5)) < 1e-12)
    const bpr = psu.basePlate({ X: 300, Y: 300, t: 20, Fy: 250, nb: 4, bd: 20, bg: "F1554_36", gX: 200, gY: 200, fc: 25, A2: 250000 }, pc, "x", [10, 2, 1, 4, 8])
    near("base plate: Tu = |My|/gX/(n/2) + |Mx|/gY/(n/2) − P/n", bpr.Tu, 8e3 / 200 / 2 + 4e3 / 200 / 2 - 10 / 4, 1e-12)
    const r1 = runM(mPs, {}), bad1 = r1.checks.filter((c) => !c.ok && !c.info)
    truthy("modul pipe support goal post + telapak: semua pemeriksaan OK", !bad1.length, bad1.map((c) => c.item).join("; "))
    truthy("pipe support: kombinasi gesek (A3/U3) & uji hidro (A10/U8) ikut", ["A3", "U3", "A10", "U8"].every((b) => r1.combos.some((c) => c.base === b)))
    const r2 = runM(mPs, { fdn: "pile", colSec: "P8S" })
    truthy("pipe support kaki tiang: rangka dijepit di −Lf, ada cek Broms/Winkler kaki", r2.R.pileRows && r2.checks.some((c) => /Broms/.test(c.item)) && r2.fdType === "deep")
    const r3 = runM(mPs, { kind: "stanchion", aL: 0.5, aR: 0.5, pipes: [mPs.pipeRow("6", -0.4), mPs.pipeRow("4", 0.4)], R: 1.25 })
    truthy("stanchion kepala T dengan 2 pipa: kolom + lengan dicek, alur ≥ 6 langkah", r3.R.wB && r3.R.wC && r3.flow.length >= 6)
    const r4 = runM(mPs, { tiers: 2, pipes: [mPs.pipeRow("8", -0.4), mPs.pipeRow("6", 0.4, { tier: 2 })] })
    truthy("goal post 2 tingkat: dua balok dianalisis", new Set(r4.R.beamRows.map((r) => r.tier)).size === 2)
    const r5 = runM(mPs, { kind: "stanchion", aL: 0, aR: 0, fdType: "deep" })
    truthy("stanchion di atas pile cap (pondasi dalam): ada cek tiang", r5.fdType === "deep" && r5.checks.some((c) => /tiang|pile/i.test(c.grp)))
    // ---- las sambungan: kelompok las (metode elastis), batas logam dasar, cincin pipa, CJP
    const sH = psu.secOf("H150"), pH = psu.props(sH), Wg = psu.weldGroup(sH, pH, "all"), hwW = 150 - 20 - 22, liW = (150 - 7) / 2 - 11
    near("kelompok las H150 keliling: Lw = 2bf + 4((bf − tw)/2 − r) + 2(d − 2tf − 2r)", Wg.Lw, 2 * 150 + 4 * liW + 2 * hwW, 1e-12)
    near("kelompok las H150: Ix = Σl·y² (sayap) + 2·hw³/12 (badan)", Wg.Ix, 2 * 150 * 75 ** 2 + 4 * liW * 65 ** 2 + 2 * hwW ** 3 / 12, 1e-12)
    const wBig = psu.weldCheck(Wg, { N: 0, Vs: 0, Vw: 0, Ms: 5, Mw: 0, T: 0 }, { type: "fillet", w: 6, FEXX: 483, Fu: 5000, Fy: 250 })
    near("las sudut: fn sayap luar = Ms·(d/2)/Ix ; φRn = 0,75·0,6·FEXX·0,707·w", wBig.fr / wBig.cap, 5e6 * 75 / Wg.Ix / (0.75 * 0.6 * 483 * 0.707 * 6), 1e-12)
    const wBm = psu.weldCheck(Wg, { N: 0, Vs: 20, Vw: 0, Ms: 0, Mw: 0, T: 0 }, { type: "fillet", w: 6, FEXX: 483, Fu: 410, Fy: 250 })
    near("las badan dua sisi: w,ef = Fu·tw/(2·0,707·FEXX) (pecah geser logam dasar J4.2)", wBm.capW, 0.75 * 0.6 * 410 * pH.tw / 2, 1e-12)
    near("las badan saja memikul geser: fw = Vs/(2·hw)", wBm.fweb, 20000 / (2 * hwW), 1e-12)
    const sP = psu.secOf("P8S"), pP = psu.props(sP), Wr = psu.weldGroup(sP, pP), Rr = 219.1 / 2, wr = psu.weldCheck(Wr, { N: 10, Vs: 0, Vw: 0, Ms: 10, Mw: 0, T: 0 }, { type: "fillet", w: 6, FEXX: 483, Fu: 5000, Fy: 250 })
    near("las cincin pipa: fn = N/(2πR) + M·R/(πR³)", wr.fn, 1e4 / (2 * Math.PI * Rr) + 1e7 * Rr / (Math.PI * Rr ** 3), 1e-12)
    const wc = psu.weldCheck(Wg, { N: 10, Vs: 20, Vw: 0, Ms: 5, Mw: 1, T: 0 }, { type: "cjp", Fy: 250, p: pH })
    near("las CJP = logam dasar: f = N/A + Ms/Sx + Mw/Sy ≤ 0,9Fy", wc.fn, 1e4 / pH.A + 5e6 / pH.Sx + 1e6 / pH.Sy, 1e-12)
    truthy("las sudut minimum Tabel J2.4: t ≤ 6 → 3, ≤ 13 → 5, ≤ 19 → 6, > 19 → 8", psu.minFillet(6) === 3 && psu.minFillet(9) === 5 && psu.minFillet(16) === 6 && psu.minFillet(25) === 8)
    // ---- gaya di sambungan: stanchion kepala T (vertikal & arah pipa), goal post (geser arah Y)
    const sT = mkF("stanchion", { aL: 0.6, aR: 0.6, pipes: [{ x: 0.5 }] }), vT = psu.caseVectors(sT.M, sT.G, { V: { n: [{ x: 0.5, z: 3, fz: -10 }], y: [] }, Y: { n: [], y: [{ x: 0.5, z: 3, fy: 4 }] } }, sT.fr)
    const jo = vT.lay.jt, jV = vT.vec.V.slice(jo, jo + 15), jY = vT.vec.Y.slice(jo, jo + 15)
    near("sambungan stanchion: momen ujung kolom = P·x (10 × 0,5)", Math.abs(jV[2]), 5, 1e-9)
    truthy("sambungan stanchion: lengan kanan V = P, M = P·x; lengan kiri 0", Math.abs(Math.abs(jV[11]) - 10) < 1e-9 && Math.abs(Math.abs(jV[12]) - 5) < 1e-9 && Math.abs(jV[7]) < 1e-9)
    truthy("sambungan stanchion arah pipa: Vy = F, torsi kolom T = F·x, momen lemah lengan = F·x", Math.abs(jY[3] - 4) < 1e-12 && Math.abs(jY[4] - 2) < 1e-12 && Math.abs(jY[13] - 4) < 1e-12 && Math.abs(Math.abs(jY[14]) - 2) < 1e-12 && Math.abs(jY[8]) < 1e-12)
    const gY = mkF("goalpost", { pipes: [{ x: 0 }] }), vGY = psu.caseVectors(gY.M, gY.G, { Y: { n: [], y: [{ x: 0, z: 3, fy: 6 }] } }, gY.fr), jg = gY.M.joints.findIndex((j) => j.ci === 0), oG = vGY.lay.jt + 15 * jg
    truthy("sambungan goal post arah pipa: geser balok di muka kolom = F/2, kolom menerima F/2", Math.abs(vGY.vec.Y[oG + 13] - 3) < 1e-12 && Math.abs(vGY.vec.Y[oG + 3] - 3) < 1e-12 && Math.abs(vGY.vec.Y[oG + 8]) < 1e-12)
    // ---- modul: stanchion berbalok, jumlah pipa, jarak bersih, las
    const stS = { ...mPs.defaults(), pipes: mPs.defaults().pipes.map((p) => ({ ...p })) }; stS.kind = "stanchion"; mPs.form(stS, () => {}).find((x) => x.id === "geo").fields.find((f) => f.k === "kind").on(stS, "stanchion")
    truthy("pilih stanchion: kepala T dengan balok 0,4 m kiri/kanan, pipa disusun merata", stS.head === "T" && stS.aL === 0.4 && stS.aR === 0.4 && Math.abs(stS.pipes[0].x + 0.2) < 1e-12 && Math.abs(stS.pipes[1].x - 0.2) < 1e-12)
    const r6 = mPs.run(stS, mctx), bad6 = r6.checks.filter((c) => !c.ok && !c.info)
    truthy("stanchion kepala T default: balok dicek, las balok–kolom & base plate ada, semua OK", r6.R.wB && r6.checks.some((c) => /Las balok–kolom/.test(c.item)) && r6.checks.some((c) => /base plate/.test(c.item) && /Las/.test(c.grp)) && !bad6.length, bad6.map((c) => c.item).join("; "))
    const st3p = { ...mPs.defaults(), pipes: mPs.defaults().pipes.map((p) => ({ ...p })) }; mPs.setPipeCount(st3p, 4)
    truthy("jumlah pipa 4 pada goal post S 1,6: x = −0,6 / −0,2 / 0,2 / 0,6", st3p.pipes.length === 4 && [-0.6, -0.2, 0.2, 0.6].every((x, i) => Math.abs(st3p.pipes[i].x - x) < 1e-12))
    const fNone = mPs.form({ ...mPs.defaults(), kind: "stanchion", head: "none" }, () => {}).find((x) => x.id === "pipes").fields.find((f) => f.k === "nP")
    truthy("stanchion tanpa balok: pilihan jumlah pipa hanya 1", Object.keys(fNone.opts).join() === "1")
    const r7 = runM(mPs, { pipes: [mPs.pipeRow("8", -0.1), mPs.pipeRow("6", 0.1)] })
    truthy("jarak bersih pipa < 25 mm → tidak OK", r7.checks.some((c) => /Jarak bersih/.test(c.item) && !c.ok))
    truthy("goal post sendi: las balok di atas kolom (momen ujung kolom ≈ 0)", runM(mPs, { conn: "pinned" }).R.weldGroups.some((w) => w.det === "top" && Math.abs(w.w.f.Ms) < 1e-6))
  }

  // ---- MTO (material take-off): berat satuan, lapis tulangan, telapak + pedestal, susut, semua modul
  {
    near("MTO: berat tulangan D16 = 7850·π/4·0,016² = 1,578 kg/m", mt.barKgM(16), 7850 * Math.PI / 4 * 0.016 ** 2, 1e-12)
    near("MTO: berat pipa 8\" STD = 7850·π·(D − t)·t = 42,55 kg/m", mt.pipeKgM(219.1, 8.18), 42.55, 2e-3)
    const ly = mt.layerLen(fPoly("rect", 2, 3), "x", 0.2, 0.075, 0)
    truthy("MTO: lapis tulangan arah X pada 2 × 3 m, s 200, selimut 75 → 15 batang × 1,85 m", ly.n === 15 && Math.abs(ly.len - 15 * 1.85) < 1e-9)
    const bag = mt.mtoBag(), mF = { shape: "rect", B: 2, L: 2, t: 0.5, Df: 1.2, peds: [{ x: 0, y: 0, shape: "rect", bx: 0.6, by: 0.6, h: 1.0 }] }
    const rF = { geo: { poly: fPoly("rect", 2, 2), A: 4 }, reinf: { x: { bot: { db: 16, s: 200, txt: "D16-200" } }, y: { bot: { db: 16, s: 200, txt: "D16-200" } } }, pedRes: [] }
    mt.mtoFooting(bag, mF, rF, { fc: 30, nBars: 8, dbP: 19, bolts: { n: 4, d: 20, L: 0.6 } })
    const q = (re) => bag.items.filter((i) => re.test(i.item)).reduce((a, i) => a + i.qty, 0)
    near("MTO telapak: beton = B·L·t = 2 × 2 × 0,5", q(/^Telapak/), 2, 1e-12)
    near("MTO pedestal: beton = 0,6 × 0,6 × 1,0", q(/^Pedestal/), 0.36, 1e-12)
    near("MTO lantai kerja: (A + P·0,1 + π·0,1²) × 0,05", q(/Lantai kerja|Lean/), (4 + 8 * 0.1 + Math.PI * 0.01) * 0.05, 1e-12)
    near("MTO tulangan telapak: 10 btg × (2 − 0,15 + 2·12·0,016) × 1,578 × 2 arah", q(/Tulangan telapak|Bars footing/), 2 * 10 * (1.85 + 2 * 0.192) * mt.barKgM(16), 1e-9)
    near("MTO tulangan pedestal: 8 × (h + t − 0,125 + 12db) × berat D19", q(/Tulangan pedestal|Pedestal bars/), 8 * (1.0 + 0.5 - 0.125 + 0.228) * mt.barKgM(19), 1e-9)
    near("MTO baut angkur: 4 × 0,6 m × berat M20", q(/Baut angkur|Anchor bolts/), 4 * 0.6 * mt.barKgM(20), 1e-12)
    near("MTO galian: (A + P·0,3 + π·0,3²) × (Df + 0,05)", q(/^Galian|^Excavation/), (4 + 8 * 0.3 + Math.PI * 0.09) * 1.25, 1e-12)
    const tot = mt.mtoTotals(bag.items, { ...mt.W0, c: 10 }).find((x) => x.grp === "conc")
    near("MTO susut: total beton = bersih × (1 + 10 %)", tot.gross, 2.36 * 1.1, 1e-12)
    // estimasi biaya: volume total (+ susut) × harga satuan, lalu overhead & PPN
    const cb = mt.mtoBag(); cb.add("conc", "Telapak", "", 2, "m³"); cb.add("rebar", "D16", "", 100, "kg", { db: 16 }); cb.add("form", "Sisi", "", 8, "m²")
    truthy("biaya: tanpa harga satuan → tidak ada tabel BOQ berharga", mt.costTable(cb, mt.W0, mt.C0()) === null && mt.mtoTables(cb, mt.W0, "", mt.C0()).length === 2)
    const cC = { cur: "Rp", r: { "conc|m³||": 1000000, "rebar|kg||": 15000 }, oh: 10, ppn: 11 }, cR = mt.costRows(cb, mt.W0, cC)
    near("biaya: jumlah = 2·1,05·1.000.000 + 100·1,07·15.000", cR.sub, 2 * 1.05 * 1e6 + 100 * 1.07 * 15000, 1e-12)
    near("biaya: total = jumlah × 1,10 (overhead) × 1,11 (PPN)", cR.total, cR.sub * 1.1 * 1.11, 1e-12)
    const cT = mt.mtoTables(cb, mt.W0, "", cC)
    truthy("biaya: tabel BOQ berharga di antara ringkasan & rincian, baris TOTAL, bekisting tercatat belum berharga", cT.length === 3 && cT[1].cost && cT[1].rows.at(-1).cells[4] === Math.round(cR.total) && /Bekisting|Formwork/.test(cT[1].note))
    truthy("angka uang: pemisah ribuan menurut bahasa", core.grp0(1650000) === (core.lang.cur === "en" ? "1,650,000" : "1.650.000") && core.grp0(999) === "999")
    truthy("isian harga: 1.650.000 · 1,650,000.50 · 1.650.000,50 · 12,5", parseMoney("1.650.000") === 1650000 && parseMoney("1,650,000.50") === 1650000.5 && parseMoney("1.650.000,50") === 1650000.5 && parseMoney("12,5") === 12.5)
    const cO = costOk({ cur: "  USD  ", r: { a: -5, b: 12, c: "x" }, oh: 250, ppn: -1 })
    truthy("harga tersimpan dibersihkan: negatif/teks dibuang, % dibatasi 0–100", cO.cur === "USD" && Object.keys(cO.r).join() === "b" && cO.oh === 100 && cO.ppn === 0 && costOk(null).cur === "Rp")
    const wb = mt.mtoBag(); mt.weldMto(wb, "uji", 1000, 6, 2)
    near("MTO las sudut: logam las = L·w²/2·7850 (2 × 1 m, w 6)", wb.items.find((i) => i.unit === "kg").qty, 2 * 1000 * 18 * 1e-9 * 7850, 1e-12)
    const tbs = mt.mtoTables(bag, mt.W0)
    truthy("MTO: tabel ringkasan + rincian, tulangan per diameter D16 & D19", tbs.length === 2 && tbs[0].rows.some((r) => /D16/.test(r[0])) && tbs[0].rows.some((r) => /D19/.test(r[0])))
    for (const [nm, M, o] of [["vessel", mVessel, {}], ["trafo", mTrafo, {}], ["tangki", mTangki, {}], ["dinamis", mDinamis, {}], ["tiang", mTiang, {}], ["pole", mPole, {}], ["pipe support", mPs, {}], ["vessel dalam", mVessel, { fdType: "deep" }], ["pipe support kaki tiang", mPs, { fdn: "pile", colSec: "P8S" }]]) {
      const out = runM(M, o), k = mt.mtoKey(out.mto)
      truthy(`MTO modul ${nm}: ada item & kuantitas utama > 0`, out.mto && out.mto.items.length > 3 && (k.conc > 0 || k.steel > 0))
    }
    const ov = runM(mVessel, {}), rv = ov.out.res[0], mv = rv.m
    near("MTO vessel: beton telapak = luas denah × t (dari hasil desain)", ov.mto.items.find((i) => /^Telapak/.test(i.item)).qty, rv.r.geo.A * mv.t, 1e-12)
    near("MTO vessel: beton pedestal = Ag oktagon × hp", ov.mto.items.find((i) => /^Pedestal/.test(i.item)).qty, mv.peds.reduce((a, p) => a + fPedA(p) * p.h, 0), 1e-12)
    const op = runM(mPole, {})
    near("MTO pole: berat pole = 7850·π(Dp − tp)tp·Lpole", op.mto.items.find((i) => i.grp === "steel").qty, mt.pipeKgM(219.1, 8.18) * mPole.defaults().Lpole, 1e-9)
  }

  // ---- kombinasi: kriteria tak terfaktor (ASD) vs terfaktor (LRFD), kombinasi penentu, rincian per kombinasi
  {
    const ids = ["A10 +x", "A4 +x", "A1", "A4"]
    truthy("kombinasi: kode terpanjang yang utuh di catatan (A4 +x · K1 → A4 +x; A10 +x bukan A1)", kb.comboIn("A4 +x · K1", ids) === "A4 +x" && kb.comboIn("A10 +x", ["A1"]) === null && kb.comboIn("se 0,1 mm", ids) === null)
    const cmbs = [{ id: "A1", base: "A1", kind: "ASD", name: "Operasi", formula: "D + Do", fD: 1, vec: [10, 0, 0, 0, 0, 12, 1, 0, 0, 2] }, { id: "U1", base: "U1", kind: "LRFD", name: "1,4D", formula: "1,4D + 1,4Do", fD: 1.4, vec: [14, 0, 0, 0, 0, 16.8, 1.4, 0, 0, 2.8] }]
    const ck = [core.chk("Geoteknik (ASD)", "q maks ≤ qa", "", 80, 100, "Q", { note: "A1" }), core.chk("Beton (LRFD)", "Lentur", "", 30, 100, "Mm", { note: "U1" }), core.chk("Penurunan", "Penurunan total ≤ izin", "", 20, 50, "mm", { note: "si 2 + sc 18 mm" }),
      core.chk("Beton (LRFD)", "Geser satu arah", "", 60, 100, "W"), core.chk("Beton (LRFD)", "Tebal d ≥ 150 mm", "", 400, 150, "mm", { mode: "ge" })]
    const oK = kb.tagChecks({ combos: cmbs, checks: ck, nSup: 2 })
    truthy("kombinasi: jenis pemeriksaan dari kode (A1 → ASD, U1 → LRFD), penurunan → ASD A1, LRFD tanpa kode → selubung, syarat ≥ → tanpa kombinasi",
      ck[0].kind === "ASD" && ck[0].combo === "A1" && ck[1].kind === "LRFD" && ck[1].combo === "U1" && ck[2].kind === "ASD" && ck[2].combo === "A1" && ck[3].kind === "LRFD" && ck[3].env && ck[4].kind === "none")
    const Gk = kb.governBy(ck, cmbs)
    truthy("kombinasi: penentu per jenis — ASD q 0,80 (A1), LRFD geser 0,60 (selubung)", Gk.ASD.g === ck[0] && Gk.ASD.cb === cmbs[0] && Gk.LRFD.g === ck[3] && Gk.none.g === ck[4])
    const Tk = kb.comboTables(oK)
    truthy("kombinasi: tabel ringkasan + ASD + LRFD; ★ pada kombinasi penentu tak terfaktor", Tk.length === 3 && Tk[1].rows[0].cells[0] === "A1 ★" && Tk[1].rows[0].cls === "gov")
    near("kombinasi: ΣP dua tumpuan pada A1 = 10 + 12", Tk[1].rows[0].cells[4], 22, 1e-12)
    near("kombinasi: momen maks antar tumpuan (My A1 = 2)", Tk[1].rows[0].cells[8], 2, 1e-12)
    for (const [nm, M] of [["vessel", mVessel], ["pipe support", mPs], ["tangki", mTangki], ["pole", mPole], ["tiang", mTiang]]) {
      const o = runM(M, {}); kb.tagChecks(o); const G = kb.governBy(o.checks, o.combos)
      truthy(`kombinasi ${nm}: semua pemeriksaan berjenis; penentu ASD memakai kombinasi ASD, penentu LRFD kombinasi LRFD`, o.checks.every((c) => ["ASD", "LRFD", "none"].includes(c.kind)) && (!G.ASD.cb || G.ASD.cb.kind === "ASD") && (!G.LRFD.cb || G.LRFD.cb.kind === "LRFD") && kb.comboTables(o).length >= 2)
    }
    const op = runM(mPs, {}); kb.tagChecks(op)
    const a1 = op.combos.find((c) => c.id === "A1"), rA1 = kb.comboTables(op)[1].rows.find((r) => r.cells[0].startsWith("A1"))
    near("kombinasi pipe support: ΣP A1 = jumlah P dasar kedua kolom", rA1.cells[4], a1.vec[0] + a1.vec[5], 1e-9)
  }

  // ---- penulangan manual: menggantikan pilihan otomatis, dicek ulang (lentur, As,min, jarak maks)
  {
    near("tulangan manual D19-200: As = 1000·π/4·19²/200", rc.barsOf(19, 200).As, 1000 * Math.PI / 4 * 361 / 200, 1e-12)
    truthy("manBars: otomatis → null; manual atas jarak 0 → tanpa tulangan atas", rc.manBars({ rbMan: "auto" }) === null && rc.manBars({ rbMan: "man", bxD: 19, bxS: 200, byD: 16, byS: 250, txD: 16, txS: 0, tyD: 16, tyS: 300 }).x.top === null)
    const vA = runM(mVessel, {}), vM = runM(mVessel, { rbMan: "man", bxD: 19, bxS: 200, byD: 16, byS: 275, txD: 16, txS: 450, tyD: 16, tyS: 450 })
    const rA = vA.out.res[0].r, rM = vM.out.res[0].r
    truthy("vessel manual: tulangan bawah X = D19-200 dipakai di desain & pemeriksaan lentur", rM.reinf.x.bot.txt === "D19-200" && rM.reinf.x.bot.man && vM.checks.some((c) => /Lentur bawah arah X.*D19-200/.test(c.item)))
    near("vessel manual: d = h − selimut − db manual (19 mm)", rM.d, rM.h - 75 - 19, 1e-9)
    near("vessel manual: φMn bawah X = φMn(As D19-200, d)", rM.reinf.x.phiMnB, rc.phiMn(rc.barsOf(19, 200).As, 1000, rM.d, 30, 420), 1e-9)
    truthy("vessel manual: cek As ≥ As,min & jarak s ≤ min(3h; 450) ditambahkan, semua OK", vM.checks.filter((c) => /manual/.test(c.item)).length === 8 && vM.checks.filter((c) => /manual/.test(c.item)).every((c) => c.ok))
    truthy("vessel otomatis: tanpa cek tulangan manual", !vA.checks.some((c) => /manual/.test(c.item)) && rA.reinf.x.bot.txt !== "D19-200")
    const vS = runM(mVessel, { rbMan: "man", bxD: 13, bxS: 500, byD: 16, byS: 275, txD: 16, txS: 0, tyD: 16, tyS: 450 })
    truthy("tulangan manual terlalu jarang (D13-500): As,min & jarak maks TIDAK OK", vS.checks.some((c) => /D13-500: As ≥ As,min/.test(c.item) && !c.ok) && vS.checks.some((c) => /D13-500: jarak/.test(c.item) && !c.ok))
    truthy("tulangan atas manual dikosongkan padahal ada momen negatif → lentur atas TIDAK OK", vS.checks.some((c) => /Lentur atas arah X.*tanpa tulangan atas/.test(c.item) && !c.ok))
    const tM = runM(mTiang, { rbMan: "man", bxD: 22, bxS: 150, byD: 19, byS: 200 })
    truthy("tiang: pile cap manual D22-150 / D19-200 dipakai", tM.R.capd.bx.txt === "D22-150" && tM.R.capd.by.txt === "D19-200" && tM.checks.some((c) => /D22-150/.test(c.item)))
    const kM = runM(mTangki, { D: 8, rbMan: "man", bxD: 19, bxS: 200, txD: 16, txS: 250 })
    truthy("tangki pelat penuh: manual bawah D19-200 & atas D16-250 dua arah", kM.out.R.bot.txt === "D19-200" && kM.out.R.top.txt === "D16-250")
    const stP = { ...mVessel.defaults(), rbAuto: { bx: { db: 16, s: 275 }, by: { db: 16, s: 275 }, tx: { db: 16, s: 450 }, ty: null } }
    mVessel.form(stP, () => {}).flatMap((x) => x.fields || []).find((f) => f.k === "rbMan").on(stP, "man")
    truthy("beralih ke manual: isian diisi dari hasil otomatis (D16-275, atas 450, atas Y tanpa)", stP.bxD === 16 && stP.bxS === 275 && stP.txS === 450 && stP.tyS === 0)
  }

  // ---- saran perbaikan power pole: cari inputan yang membuat semua pemeriksaan memenuhi
  {
    truthy("saran: katalog pipa urut berat (kg/m naik)", sar.PIPES.every((p, i) => !i || sar.kgm(...p) >= sar.kgm(...sar.PIPES[i - 1]) - 1e-9))
    const sP = { ...mPole.defaults(), hs: 1, Lpole: mPole.defaults().Lpole + mPole.defaults().hs - 1 }
    const sg = await mPole.suggest(sP, mctx, () => {})
    truthy("saran pole: penyebab untuk tiap pemeriksaan gagal (lateral, H1-1, las CJP)", sg.base.nBad > 0 && sg.causes.length === sg.base.nBad && sg.causes.every((c) => c.why) && sg.causes.some((c) => /Lateral/.test(c.item)))
    const best = sg.options.find((o) => o.best)
    truthy("saran pole: ada opsi ★ yang lulus semua, OD pole = tiang (las CJP)", best && best.ok && best.changes.D === best.changes.Dp && best.changes.t === best.changes.tp)
    const after = runM(mPole, { ...sP, ...best.changes })
    truthy("saran pole: setelah diterapkan semua pemeriksaan OK", after.checks.every((c) => c.ok || c.info), after.checks.filter((c) => !c.ok && !c.info).map((c) => c.item).join("; "))
    const sec = sg.options.find((o) => o.id === "sec")
    truthy("saran pole: profil (mutu tetap) = pipa teringan yang lulus — profil satu tingkat lebih ringan masih gagal", sec && sec.ok && (() => { const i = sar.PIPES.findIndex(([D, t]) => D === sec.changes.D && t === sec.changes.t), [D0, t0] = sar.PIPES[i - 1]; return D0 === sP.D && t0 === sP.t || runM(mPole, { ...sP, D: D0, t: t0, Dp: D0, tp: t0 }).checks.some((c) => !c.ok && !c.info) })())
    truthy("saran pole: memperpanjang tiang saja ditandai tidak cukup (tiang panjang)", sg.options.some((o) => o.id === "len0" && !o.ok && o.partial))
    const ok0 = await mPole.suggest({ ...sP, ...best.changes }, mctx, () => {})
    truthy("saran pole: desain yang sudah OK tidak menghasilkan opsi", ok0.base.ok && !ok0.options.length)
  }

  // ---- penurunan = langkah terakhir di halaman modul (bukan tab sendiri): rincian ikut hasil modul, lembar hitung & ekspor
  {
    const oT = runM(mTangki, {}), rT = svw.asCase(oT.settle)
    truthy("penurunan tangki: hasil modul → kasus (dangkal) dengan s = total modul", rT && rT.kind === "shallow" && Math.abs(rT.s - oT.settle.s) < 1e-9 && rT.layers.length > 0)
    const dT = svw.settleDetail(rT, mctx.soil, mctx.settle, oT.title, "")
    truthy("penurunan tangki: tabel per lapis, strata lempung, sublapis + kurva waktu, tegangan, potongan", dT.tables.length === 3 && dT.drawings.length === 3 && dT.steps.length === 1)
    const lastRow = dT.steps[0].rows[dT.steps[0].rows.length - 1]
    truthy("penurunan: langkah hitung diakhiri cek s ≤ s,izin dengan status", /s ≤ s,izin/.test(lastRow[1]) && /OK/.test(lastRow[3]))
    const kp = svw.settleKpis(rT, mctx.settle)
    near("penurunan: angka utama total = si + U·sc + ss (+ timbunan)", kp[3][1], rT.s, 1e-9)
    const oV = runM(mVessel, { fdType: "deep" }), rV = svw.asCase(oV.settle)
    truthy("penurunan vessel tiang: kasus kelompok tiang dengan rakit ekuivalen & pembanding Vesic", rV && rV.kind === "deep" && rV.g && svw.settleKpis(rV, mctx.settle).some(([l]) => /Vesic/.test(l)))
    const stT = { ...mTangki.defaults() }; mTangki.form(stT, () => {})
    const oR = runMod(mTangki, stT, { ...mctx, ss: { cls: "SD", auto: false } })
    truthy("runMod: rincian penurunan ditempel ke hasil modul (tabel, gambar, langkah akhir) untuk PDF/Excel/laporan", oR.settleCase && oR.tables.filter((t) => t.settle).length === 3 && oR.drawings.filter((d) => d.settle).length === 3 && oR.steps[oR.steps.length - 1].settle && /Langkah akhir|Final step/.test(oR.steps[oR.steps.length - 1].h))
    const secs = dui.pdfSections(oR, []), stepSecs = secs.filter((x) => x.table && x.table.cols.length === 4 && /^(Rumus|Formula)$/.test(x.table.cols[1]))
    truthy("PDF: semua langkah lembar hitung ikut (bukan hanya langkah pertama), diakhiri langkah penurunan", stepSecs.length === oR.steps.length && stepSecs.length > 1 && /Langkah akhir|Final step/.test(stepSecs[stepSecs.length - 1].note))
    truthy("runMod: gambar penurunan diberi nomor lanjutan setelah gambar modul", oR.drawings.filter((d) => d.settle).every((d, i) => new RegExp(`${oR.drawings.filter((x) => !x.settle).length + i + 1} —`).test(d.cap)))
  }

  // ---- pedestal: luas sesuai bentuk, tulangan minimum ρmin·Ag (0,5 %), heksagon
  const F0 = 2.0, prc0 = { fc: 30, fy: 420, db: 19, cover: 50, tie: 10 }
  near("pedestal oktagon: Ag = 2(√2−1)·F²", ft.pedSection({ shape: "oct", bx: F0 }, prc0, 8).Ag, 2 * (Math.SQRT2 - 1) * 4e6, 1e-9)
  near("pedestal heksagon: Ag = (√3/2)·F²", ft.pedSection({ shape: "hex", bx: F0 }, prc0, 6).Ag, Math.sqrt(3) / 2 * 4e6, 1e-9)
  near("pedestal heksagon: pedArea (m²) = (√3/2)·F²", ft.pedArea({ shape: "hex", bx: F0 }), Math.sqrt(3) / 2 * 4, 1e-12)
  near("pedestal lingkaran: Ag poligon 32 sisi ≈ π/4·D² (0,7 %)", ft.pedSection({ shape: "circle", bx: F0 }, prc0, 8).Ag, Math.PI * 1e6, 7e-3)
  near("pedestal persegi: Ag = bx·by", ft.pedSection({ shape: "rect", bx: 0.5, by: 1.6 }, prc0, 8).Ag, 0.8e6, 1e-12)
  const hx = rc.hexPoly(1000)
  near("heksagon: lintas sisi = F (arah y)", Math.max(...hx.map((q) => q[1])) - Math.min(...hx.map((q) => q[1])), 1000, 1e-12)
  near("heksagon: lintas sudut = 2F/√3 (arah x)", Math.max(...hx.map((q) => q[0])) - Math.min(...hx.map((q) => q[0])), 2000 / Math.sqrt(3), 1e-12)
  const hs = ft.pedSection({ shape: "hex", bx: F0 }, prc0, 36), rIn = (2000 - 2 * hs.cc) / Math.sqrt(3)
  truthy("heksagon 36 tulangan: 6 di sudut heksagon dalam (inset selimut), sisanya di sisi", hs.bars.length === 36 && [0, 6, 12, 18, 24, 30].every((i) => Math.abs(Math.hypot(hs.bars[i].x, hs.bars[i].y) - rIn) < 1e-6) && hs.bars.every((b) => Math.hypot(b.x, b.y) <= rIn + 1e-6))
  const amO = ft.pedAsMin({ shape: "oct", bx: F0 }, prc0), abO = core.barA(19)
  near("As,min pedestal = 0,005·Ag (oktagon 2,0 m)", amO.AsMin, 0.005 * 2 * (Math.SQRT2 - 1) * 4e6, 1e-12)
  truthy("jumlah minimum = ⌈As,min/Ab⌉ = 59 D19; otomatis kelipatan 8 = 64", amO.nRaw === Math.ceil(amO.AsMin / abO) && amO.nRaw === 59 && amO.n === 64)
  truthy("heksagon: jumlah otomatis kelipatan 6 (≥ ⌈0,005·Ag/Ab⌉)", (() => { const a = ft.pedAsMin({ shape: "hex", bx: F0 }, prc0); return a.n % 6 === 0 && a.n >= a.nRaw && a.nRaw === Math.ceil(0.005 * Math.sqrt(3) / 2 * 4e6 / abO) })())
  truthy("ρmin dapat diubah (1 % → As,min dua kali lipat)", Math.abs(ft.pedAsMin({ shape: "oct", bx: F0 }, { ...prc0, rhoMin: 0.01 }).AsMin - 2 * amO.AsMin) < 1e-6)
  // P–M menentukan: pedestal kecil dengan momen besar → jumlah tulangan naik dari As,min sampai UR ≤ 1
  const pk = { x: 0, y: 0, shape: "oct", bx: 0.9, by: 0.9, h: 0.5 }, cbP = [{ kind: "LRFD", id: "T", fD: 1.2, vec: [300, 0, 0, 900, 0] }]
  const apb = ft.autoPedBars([pk], cbP, prc0), apm = ft.pedAsMin(pk, prc0)
  truthy("autoPedBars: P–M menentukan → n > n(As,min), UR ≤ 1, dan n − 8 tidak cukup", apb.gov === "pm" && apb.n > apm.n && apb.ws[0].ur <= 1 && ft.pedWorst(pk, ft.pedSection(pk, prc0, apb.n - 8), [{ c: cbP[0], Pb: 300 + 1.2 * ft.pedArea(pk) * 0.5 * core.GAMMA_C, Mxb: 900, Myb: 0 }], prc0).ur > 1)
  const vO = runM(mVessel, {}), cO = vO.checks.find((c) => /As ≥ 0[.,]50%·Ag/.test(c.item))
  truthy("vessel otomatis: pemeriksaan As ≥ 0,5%·Ag ada & OK (Gas Boot oktagon)", cO && cO.ok && Math.abs(cO.cap - amO.AsMin) < 1e-6)
  const vM = runM(mVessel, { pBar: "manual", nBars: 32 }), cM = vM.checks.find((c) => /As ≥ 0[.,]50%·Ag/.test(c.item))
  truthy("vessel manual 32 D19 (ρ 0,27 %) → tidak OK, catatan perlu ≥ 59 D19", cM && !cM.ok && /59 D19/.test(cM.note))
  for (const fd of ["shallow", "deep"]) {
    const vh = runM(mVessel, { pedShape: "hex", fdType: fd }), bad = vh.checks.filter((c) => !c.ok && !c.info)
    const ch = vh.checks.find((c) => /As ≥/.test(c.item))
    truthy(`vessel heksagon ${fd === "deep" ? "dalam" : "dangkal"}: semua OK, Ag heksagon, tulangan kelipatan 6`, !bad.length && ch && Math.abs(ch.cap - 0.005 * Math.sqrt(3) / 2 * 4e6) < 1e-6 && /(\d+) D19/.test(ch.note) && Number(ch.note.match(/(\d+) D19/)[1]) % 6 === 0, bad.map((c) => c.item).join("; "))
  }

  // ---- gedung control room / MCC: pelat beda hingga vs Timoshenko (ν 0,3), reduksi Lr, KDS, ELF, kesetimbangan, desain default
  {
    const SS = { l: "S", r: "S", b: "S", t: "S" }, CC = { l: "C", r: "C", b: "C", t: "C" }
    const pS = gd.plate(4, 4, SS, 0.3), pR = gd.plate(4, 8, SS, 0.3), pC = gd.plate(4, 4, CC, 0.3)
    near("pelat bujur sangkar tumpuan sederhana: w = 0,00406·qa⁴/D", pS.w / 256, 0.00406, 0.01)
    near("pelat bujur sangkar tumpuan sederhana: Mx = 0,0479·qa²", pS.mx / 16, 0.0479, 0.015)
    near("pelat b/a = 2 tumpuan sederhana: Mx = 0,1017·qa², My = 0,0464·qa²", pR.mx / 16 + pR.my / 16, 0.1017 + 0.0464, 0.015)
    near("pelat bujur sangkar terjepit: M tengah = 0,0231·qa²", pC.mx / 16, 0.0231, 0.02)
    near("pelat bujur sangkar terjepit: M tepi = −0,0513·qa²", pC.mxL / 16, -0.0513, 0.05)
    truthy("bentang: '4; 4; 4,5' · '3x4' · '4,5 5,5' · teks salah → kosong", JSON.stringify([gd.parseSpans("4; 4; 4,5"), gd.parseSpans("3x4"), gd.parseSpans("4,5 5,5"), gd.parseSpans("abc")]) === "[[4,4,4.5],[4,4,4],[4.5,5.5],[]]")
    const lr = gd.lrRed(0.96, 12, 20 * Math.PI / 180), lr2 = gd.lrRed(0.96, 30, 20 * Math.PI / 180)
    near("Lr θ 20°, At 12 m²: R1 = 1, R2 = 1,2 − 0,05·12·tan20° → Lr = 0,96·R2", lr.Lr, 0.96 * (1.2 - 0.05 * 12 * Math.tan(20 * Math.PI / 180)), 1e-12)
    near("Lr At 30 m²: R1 = 1,2 − 0,011·30 = 0,87 (luas tributari elemen, bukan atap total)", lr2.R1, 0.87, 1e-12)
    truthy("KDS: SDS 0,63 / SD1 0,455 → D; SDS 0,30 / SD1 0,10 → B (II) / C (IV)", gd.sdcOf(0.629, 0.455, 0.35, "IV") === "D" && gd.sdcOf(0.3, 0.1, 0.1, "II") === "B" && gd.sdcOf(0.3, 0.1, 0.1, "IV") === "C")
    const E1 = gd.elf({ hn: 4.8, SDS: 0.629, SD1: 0.455, S1: 0.35, R: 8, Ie: 1.5, TL: 8, levels: [{ z: 1.3, W: 1000 }, { z: 4.8, W: 500 }] })
    near("ELF: Ta = 0,0466·4,8^0,9; Cs = SDS/(R/Ie)", E1.Cs, 0.629 / (8 / 1.5), 1e-12)
    near("ELF: ΣFx = V, k = 1 (T ≤ 0,5 s)", E1.F[0].F + E1.F[1].F, E1.V, 1e-12)
    truthy("kombinasi gedung: A9 memuat 0,75L, U2 memuat 0,5Lr, U3 memakai fL = 0,5 (L ≤ 4,79 kPa)", /0[,.]75L/.test(gd.bldFormula(gd.bldTpls(0.5).find((t) => t.id === "A9").f, 0.105, 1.3)) && gd.bldTpls(0.5).find((t) => t.id === "U2").f.Lr === 0.5 && gd.bldTpls(0.5).find((t) => t.id === "U3").f.L === 0.5)
    const oG = runM(mGd, {}), B = oG.out.bld, bad = oG.checks.filter((c) => !c.ok && !c.info)
    truthy("gedung default: semua pemeriksaan OK (struktur atas + pondasi F1)", !bad.length && oG.checks.length > 100, bad.map((c) => `${c.item} ${c.ur}`).join("; "))
    truthy("gedung default: KDS D, SRPMK R 8, ρ 1,3, Ie 1,5", B.sdc === "D" && B.sys.R === 8 && B.rho === 1.3 && B.Ie === 1.5)
    const sumC = (k, o) => B.cases[k].reduce((a, v, i) => a + (i % 5 === o ? v : 0), 0)
    // lantai kaku: tiap rangka menerima 1/n + 0,05·L·|x − c|/Σ(x − c)² dari gaya lantai (torsi tak terduga hanya menambah); atap lentur: tributari
    const tAdd = (pos, Lt) => { const c = Lt / 2, d2 = pos.reduce((a, x) => a + (x - c) ** 2, 0); return 0.05 * Lt * pos.reduce((a, x) => a + Math.abs(x - c), 0) / d2 }
    const Ff = B.EL.F.find((f) => Math.abs(f.z - B.geo.hF) < 1e-9).F
    near("kesetimbangan gempa X: Σ geser dasar kolom = V + torsi tak terduga lantai (rangka as A–C)", Math.abs(sumC("Ex", 1)), B.EL.V + Ff * tAdd(B.Y, B.Ly), 1e-6)
    near("kesetimbangan gempa Y: Σ geser dasar kolom = V + torsi tak terduga lantai (rangka as 1–4)", Math.abs(sumC("Ey", 2)), B.EL.V + Ff * tAdd(B.X, B.Lx), 1e-6)
    truthy("kesetimbangan gempa: tanpa geser tegak lurus arah gempa (torsi seimbang)", Math.abs(sumC("Ex", 2)) < 1e-6 * B.EL.V && Math.abs(sumC("Ey", 1)) < 1e-6 * B.EL.V)
    truthy("simpangan memakai tinggi tingkat hsx (bukan bentang): bawah = hF + dTB, atas = hE − hF", Math.abs(B.drift[0].hsx - 1.8) < 1e-9 && Math.abs(B.drift[1].hsx - 3.5) < 1e-9)
    truthy("kombinasi pondasi ‘kode · kolom’ ikut di daftar kombinasi & ada pemeriksaan F1", oG.combos.some((c) => / · [A-Z]\d+$/.test(c.id)) && oG.checks.some((c) => / · F1$/.test(c.grp)))
    const oS = runM(mGd, { dTB: 0 }), sc = oS.checks.find((c) => /Geser kapasitas/.test(c.item) && /kolom pendek|short column/.test(c.item))
    truthy("sloof di muka tanah (contoh acuan): kolom pendek ℓu 0,8 m gagal geser kapasitas SRPMK", sc && !sc.ok)
    truthy("SRPMM di KDS D ditolak (Tabel 12)", runM(mGd, { sys: "imf" }).checks.some((c) => /SRPMM|IMF/.test(c.item) && !c.ok))
    // peralatan per panel lantai: konservasi beban ke balok & dasar kolom, berat seismik, letak tapak, momen pelat lokal
    // (tanpa void kabel: panel duduk di pelat, jadi pembanding eq:[] memakai pelat & balok yang sama persis)
    const oV = runM(mGd, { cvOn: false }), V0 = oV.out.bld, o0 = runM(mGd, { eq: [] }).out.bld, sumD = (Bx) => Bx.cases.D.reduce((a, v, i) => a + (i % 5 === 0 ? v : 0), 0)
    const sumK = (Bx, k) => Bx.cases[k].reduce((a, v, i) => a + (i % 5 === 0 ? v : 0), 0)
    truthy("peralatan: Σ bagian ke balok = berat tiap peralatan (W = kg·g)", B.EQ.length === 5 && B.EQ.every((e) => Math.abs(Object.values(e.edge).reduce((a, g) => a + g.P, 0) - e.W) < 1e-9 && Math.abs(e.W - e.kg * 9.80665e-3) < 1e-12))
    near("peralatan (tanpa void): Σ reaksi D dasar kolom naik tepat ΣW peralatan", Math.abs(sumD(V0) - sumD(o0)), V0.WeqT, 1e-6)
    near("peralatan (tanpa void): berat seismik W naik tepat ΣW peralatan", V0.EL.W - o0.EL.W, V0.WeqT, 1e-9)
    const mcc = B.EQ.find((e) => e.k === "mcc"), mc0 = V0.EQ.find((e) => e.k === "mcc")
    near("tapak 'rapat as C': tepi atas = as C − (½ b balok B2 + 0,1 m)", mcc.y1, B.Y[2] - (B.B2.b / 2000 + 0.1), 1e-12)
    truthy("MCC rapat as C (tanpa void): > 85 % beban ke balok B2 as C", mc0.edge.t && mc0.edge.t.P > 0.85 * mc0.W && /B2 as C/.test(mc0.edge.t.beam))
    const oM = runM(mGd, { eq: [{ k: "mcc", nm: "X", kg: 3000, L: 1.2, D: 1.2, bay: "1,0", rot: "x", pos: "c", vd: false }] }).out.bld, oN = runM(mGd, { eq: [] }).out.bld
    truthy("panel di tengah panel lantai (tanpa void) menaikkan momen lapangan pelat", oM.EQ[0].slab.mxP > 0 && oM.EQ[0].slab.myP > 0)
    // void kabel di bawah panel + balok dudukan panel BP
    {
      const BL = B.BPL, lenBP = BL.lines.reduce((a, q) => a + q.L, 0), A = B.Lx * B.Ly
      truthy("void kabel default: MCC/SWG/UPS/DCS ber-void, baterai tidak; 4 balok BP", BL.voids.length === 4 && BL.lines.length === 4 && B.EQ.every((e) => !!e.vo === (e.k !== "bat")) && BL.lines.every((q, k) => q.id === `BP-${k + 1}`))
      truthy("void: lebar bersih ≥ 150 mm & di antara muka BP / 0,1 m dari tepi tapak di balok induk", BL.voids.every((v) => v.w >= 0.15 && v.len > 0) && B.EQ.filter((e) => e.vo).every((e) => e.sup.length === 2 && e.vo.w < (e.dir === "x" ? e.b : e.a)))
      near("MCC rapat as C + void: ½W ke B2 as C, ½W ke balok dudukan BP", mcc.edge.t.P, mcc.W / 2, 1e-9)
      truthy("MCC: sisi lain duduk di BP (bukan di pelat — pelat lokal tidak dihitung)", Object.values(mcc.edge).some((g) => g.bp && /^BP-\d+$/.test(g.bp) && Math.abs(g.P - mcc.W / 2) < 1e-9) && mcc.slab === null)
      near("berat seismik: pelat = qFD·(LxLy − ΣA void)", B.WF.slab, B.load.qFD * (A - BL.Avoid), 1e-9)
      near("berat seismik: balok + wBP·ΣℓBP", B.WF.beams - V0.WF.beams, B.wtBP * lenBP, 1e-9)
      near("konservasi D: ΔΣ reaksi = −ΣA void·qFD + wBP·ΣℓBP (galat kuadratur garis leleh ≤ 0,05 kN)", sumD(B) - sumD(V0), -BL.Avoid * B.load.qFD + B.wtBP * lenBP, 0.05)
      near("konservasi L: ΔΣ reaksi = −ΣA void·qL", Math.abs(sumK(B, "L")) - Math.abs(sumK(V0, "L")), -BL.Avoid * B.load.qFL, 0.05)
      truthy("BP: Σ reaksi D tumpuan = beban D total BP; ΣPD ≥ ½W panel di atasnya", B.bpDes.length === 4 && B.bpDes.every((r) => Math.abs(r.R.D[0] + r.R.D[1] - r.PDt) < 1e-6 && r.PDt > r.wsw * r.L))
      const gB = oG.checks.filter((c) => c.grp === B.gBP), gV = oG.checks.filter((c) => c.grp === B.gVO)
      truthy("pemeriksaan BP (lentur, geser, sengkang, lendutan, h min) ada & lulus", gB.length >= 10 && gB.every((c) => c.ok || c.info), gB.filter((c) => !c.ok).map((c) => c.item).join("; "))
      truthy("pemeriksaan void (lebar, tulangan ujung & sisi, luas — yang menentukan) ada & lulus", gV.length >= 4 && gV.every((c) => c.ok || c.info), gV.filter((c) => !c.ok).map((c) => c.item).join("; "))
      truthy("tulangan tambahan ujung void ≥ ½·As terpotong (SNI 2847 §8.5.4.2)", B.voDes.every((x) => x.AsEnd > 0 && x.nEnd * core.barA(x.db) >= x.AsEnd - 1e-9))
      truthy("tanpa void (cvOn off): tanpa BP, MCC kembali dihitung di pelat", V0.BPL.lines.length === 0 && V0.BPL.voids.length === 0 && mc0.slab && !oV.checks.some((c) => c.grp === V0.gBP || c.grp === V0.gVO))
      const oT = runM(mGd, { eq: [{ k: "mcc", nm: "TIPIS", kg: 600, L: 2.0, D: 0.4, bay: "1,0", rot: "x", pos: "c" }] }).out.bld
      truthy("panel tipis (D 0,4 m < b BP + 150 mm): tanpa void + peringatan", oT.BPL.voids.length === 0 && oT.warn.some((w) => /TIPIS/.test(w) && /void/.test(w)))
      const mo = (O, re) => O.mto.items.find((x) => re.test(x.item))
      near("MTO beton pelat berkurang ΣA void·ts", mo(oV, /^(Pelat lantai|Floor slab)/).qty - mo(oG, /^(Pelat lantai|Floor slab)/).qty, BL.Avoid * B.tS / 1000, 1e-9)
      near("MTO beton BP = b·(h − ts)·ΣℓBP bersih", mo(oG, /^(Balok dudukan panel|Panel support beam)/).qty, B.BP.b * (B.BP.h - B.tS) / 1e6 * B.bpDes.reduce((a, r) => a + Math.max(r.L - 2 * r.face, 0.3), 0), 1e-9)
      near("MTO penutup firestop = ΣA void", mo(oG, /firestop/i).qty, BL.Avoid, 1e-9)
      truthy("MTO: siku bingkai void L50.50.5 & tulangan tepi/diagonal void", !!mo(oG, /L50\.50\.5/) && !!mo(oG, /(tepi void|void edge)/i) && !!mo(oG, /(diagonal sudut void|void corner)/i))
      truthy("gambar detail void kabel & BP ada; denah struktur memuat BP-1", oG.drawings.some((d) => /Detail void kabel|Cable void detail/.test(d.cap)) && /BP-1/.test(oG.drawings[0].make("light").outerHTML || ""))
      const sgB0 = { ...mGd.defaults(), bph: 350 }; mGd.form(sgB0, () => {})
      const sgB = await mGd.suggest(sgB0, mctx, () => {})
      truthy("saran: BP 300×350 gagal lendutan → BP dipertinggi & lulus", sgB.options[0].ok && sgB.options[0].changes.bph > 350)
    }
    // bukaan: beban dinding di balok tepi berkurang qw·A bukaan
    const oO = runM(mGd, { open: [] }).out.bld
    near("bukaan: Σ reaksi D berkurang qw·ΣA bukaan (dinding di atas lantai)", sumD(oO) - sumD(B), B.load.qWall * B.AopT, 1e-6)
    truthy("bukaan: lebar melebihi bentang bersih dibatasi + peringatan", (() => { const w = []; const r = gd.openLayout([{ k: "d2", side: "S", bay: 0, n: 3, w: 1.8, h: 2.4, sill: 0 }], 3, 2, [4, 4, 4.5], [5, 5], 3.1, w); return w.length === 1 && Math.abs(r[0].w * 3 - 3.4) < 1e-9 })())
    // MTO arsitektur: dinding bersih = panjang antar kolom × tinggi − bukaan; ringkasan per item (bukan dijumlah antar item)
    const wl = oG.mto.items.find((x) => x.grp === "arch" && /AAC/.test(x.item)), Lw = 2 * (B.Lx - 4 * B.C.b / 1000) + 2 * (B.Ly - 3 * B.C.h / 1000)
    near("MTO dinding AAC bersih = ΣL antar kolom × (Hup + Hsub) − A bukaan", wl.qty, Lw * (B.geo.Hup + B.geo.Hsub) - B.AopT, 1e-9)
    truthy("MTO ringkasan: grup arsitektur dirinci per item", mt.mtoTables(oG.mto)[0].rows.filter((r) => /Arsitektur|Architectural/.test(r[0])).length >= 10)
    truthy("tangga tiap pintu: optrede ≤ 175 mm, beton & railing masuk MTO", oG.mto.items.some((x) => x.grp === "conc" && /Tangga|stairs/i.test(x.item)) && oG.tables.some((t) => /^(Tangga & bordes beton di pintu|Concrete stairs & landings at doors)/.test(t.title) && t.rows.every((r) => parseFloat(String(r[3])) <= 175)))
    // tangga & bordes: desain struktur (hitung tangan), pemeriksaan, MTO tulangan dari takeoff, gambar detail
    {
      const SD = oG.out.stair, ca = Math.cos(SD.al), W = SD.W
      const wD = 24 * W.t / 1000 / ca + 24 * SD.R / 2 + 1.2, wu = Math.max(1.4 * wD, 1.2 * wD + 1.6 * 4.79)
      near("pelat tangga: Mu = wu·ℓ²/8, wu = 1,2(24t/cos α + 24R/2 + 1,2) + 1,6·4,79", W.Mu, wu * W.l * W.l / 8, 1e-9)
      truthy("pelat tangga: t ≥ ℓmiring/20, As ≥ 0,0018·b·h, φMn ≥ Mu, φVc ≥ Vu", W.t >= W.li * 1000 / 20 && W.Asp >= 0.0018 * 1000 * W.t - 1e-9 && W.phiMn >= W.Mu && W.phiVc >= W.Vu)
      const gS = oG.checks.filter((c) => /^(Tangga|Stairs)/.test(c.grp))
      truthy("tangga: pemeriksaan geometri + struktur ada & lulus (default)", gS.length >= 14 && gS.every((c) => c.ok || c.info), gS.filter((c) => !c.ok).map((c) => c.item).join("; "))
      const kgT = oG.out.arch.stairs.reduce((a, x) => a + x.kg, 0), rb = oG.mto.items.find((x) => x.grp === "rebar" && /Tulangan tangga|Stair & landing rebar/.test(x.item))
      near("MTO tulangan tangga = Σ takeoff daftar tulangan (bukan rasio kg/m³)", rb.qty, kgT, 1e-9)
      truthy("gambar detail tangga & bordes ada", oG.drawings.some((d) => /Detail tangga|Stair & landing detail/.test(d.cap)))
      const o15 = runM(mGd, { stRmax: 150 }).out.arch.stairs[0]
      truthy("optrede maks 150 mm → n = ⌈1300/150⌉ = 9", o15.n === 9 && Math.abs(o15.R - 1.3 / 9) < 1e-12)
      const oR = runM(mGd, { rail: false }), gR = oR.checks.find((c) => /Railing|Guard/.test(c.item))
      truthy("tanpa railing pada hF 1,3 m > 0,76 m → pemeriksaan pagar pengaman gagal", gR && !gR.ok)
      const sgR0 = { ...mGd.defaults(), rail: false }; mGd.form(sgR0, () => {})
      const sgR = await mGd.suggest(sgR0, mctx, () => {})
      truthy("saran: tangga tanpa railing → opsi terbaik memasang railing", sgR.options[0].ok && sgR.options[0].changes.rail === true)
    }
    // MEP: lumen, beban pendinginan & AC, talang/pipa tegak, saluran, MTO
    {
      const M = oG.out.mep, li = M.lit, ac = M.ac, dr = M.dr
      near("penerangan: E = N·Φ·UF·MF / A", li.Eavg, li.N * li.lp.lm * li.UF * li.MF / M.Ain, 1e-9)
      truthy("penerangan: E ≥ target & jarak armatur ≤ 1,5·hm", li.Eavg >= li.E && li.sxL <= 1.5 * li.hm + 1e-9 && li.syL <= 1.5 * li.hm + 1e-9)
      near("AC: Qt = 1,1·(ΣQs + ΣQl)", ac.Qt, 1.1 * (ac.loads.reduce((a, r) => a + r[2] + r[3], 0)), 1e-9)
      truthy("AC: kapasitas unit bekerja ≥ beban, + 1 cadangan (N+1)", ac.nReq * ac.Qu >= ac.Qt && ac.n === ac.nReq + 1)
      truthy("AC: unit dalam tidak di atas panel listrik (rapat dinding)", ac.units.every((u) => !oG.out.bld.EQ.some((e) => { const hz = u.in.side === "S" || u.in.side === "N", a0 = hz ? e.x0 : e.y0, a1 = hz ? e.x1 : e.y1, gap = u.in.side === "S" ? e.y0 : u.in.side === "N" ? oG.out.bld.Ly - e.y1 : u.in.side === "W" ? e.x0 : oG.out.bld.Lx - e.x1; return gap < 1.0 && u.in.t > a0 - 0.5 && u.in.t < a1 + 0.5 })))
      near("drainase: Q per sisi = i·A/3600", dr.Qside, dr.i * dr.Aside / 3600, 1e-12)
      truthy("drainase: luas atap per pipa tegak ≤ kapasitas IPC; saluran ≥ debit", dr.Aper <= dr.Aallow && dr.dcap >= dr.Qtot)
      truthy("MTO grup ME memuat armatur, AC, talang/pipa tegak, APAR", ["armatur|luminaire", "AC split|split AC", "talang|gutter", "APAR|extinguisher"].every((k) => oG.mto.items.some((x) => x.grp === "mep" && new RegExp(k, "i").test(x.item + " " + x.spec))))
      truthy("gambar ME, tata udara, atap & drainase ada", ["Denah ME|ME plan", "tata udara|HVAC", "drainase|drainage"].every((k) => oG.drawings.some((d) => new RegExp(k).test(d.cap))))
    }
    // sketsa grid: 5 tampilan tergambar (denah, 2 potongan, tampak, 3D); ketuk ukuran → fokus input bentang
    {
      const stk = mGd.defaults(); mGd.form(stk, () => {})
      const w = gsk.skGedung(stk), tabs = [...w.querySelectorAll(".gd-skt [data-v]")], ok = []
      for (const b of tabs) { b.click(); const sv0 = w.querySelector(".gd-skb svg"), cv0 = w.querySelector(".gd-skb .v3d canvas"); ok.push(b.dataset.v === "iso" ? !!cv0 && w.querySelectorAll(".gd-skb .v3d [data-vw]").length === 5 : !!sv0 && sv0.querySelectorAll("line,path,rect").length > 20) }
      truthy("sketsa grid: 5 tampilan (denah, potongan I–I & II–II, tampak, 3D interaktif dengan 5 arah pandang) tergambar", tabs.length === 5 && ok.every(Boolean))
      tabs[0].click()
      truthy("sketsa denah: ukuran bentang bisa diketuk (data-ax sx/sy)", w.querySelectorAll('.gd-skb [data-ax="sx"]').length >= 2 && w.querySelectorAll('.gd-skb [data-ax="sy"]').length >= 2)
    }
    // ukuran awal otomatis & saran perbaikan
    const pz = gdu.prelimSize(mGd.defaults())
    truthy("ukuran awal: balok h ≥ ℓ/11 (SRPMK), b ≥ 0,3h & 250, kolom ≥ b balok + 100, pelat ≥ 125", pz.ch.b1h >= 5000 / 11 && pz.ch.b1b >= Math.max(250, 0.3 * pz.ch.b1h) && pz.ch.cB >= pz.ch.b1b + 100 && pz.ch.ts >= 125)
    truthy("ukuran awal default → semua pemeriksaan OK", runM(mGd, pz.ch).checks.every((c) => c.ok || c.info), runM(mGd, pz.ch).checks.filter((c) => !c.ok && !c.info).map((c) => c.item).join("; "))
    const sg0 = { ...mGd.defaults(), sys: "imf", ts: 110, pur: "C100" }; mGd.form(sg0, () => {})
    const sg = await mGd.suggest(sg0, mctx, () => {})
    truthy("saran gedung: penyebab tiap pemeriksaan gagal terisi", sg.causes.length >= 3 && sg.causes.every((c) => c.why))
    truthy("saran gedung: opsi terbaik lulus semua (SRPMK + pelat lebih tebal + gording lebih besar)", sg.options[0].ok && sg.options[0].best && sg.options[0].changes.sys === "smf" && sg.options[0].changes.ts > 110 && sg.options[0].changes.pur !== "C100")
    // penurunan gagal → telapak diperlebar (fMin) atau tiang
    const sAl = Math.max(5, Math.floor(oG.settle.s * 0.8)), st1 = { ...mGd.defaults(), sAllow: sAl }; mGd.form(st1, () => {})
    const sgS = await mGd.suggest(st1, mctx, () => {}), b1 = sgS.options.find((o) => o.best)
    truthy("saran penurunan: penyebab terisi & opsi terbaik lulus (telapak lebih lebar atau tiang)", sgS.causes.some((c) => /Penurunan|Settlement/.test(c.item) && c.why) && b1 && b1.ok && (b1.changes.fMin > 0 || b1.changes.fdType === "deep"), JSON.stringify(sgS.options.map((o) => [o.title, o.ok, o.changes])))
    truthy("saran penurunan: alternatif pondasi tiang ditawarkan", sgS.options.some((o) => o.changes.fdType === "deep"))
    const oF = runM(mGd, { fMin: 2.5 }).out.res[0].m
    truthy("lebar telapak minimum fMin 2,5 m dipakai ukuran otomatis", oF.B >= 2.5 - 1e-9 && oF.L >= 2.5 - 1e-9)
  }
  // ---- satuan inci (kip · ft · in): faktor & masukan panjang bersatuan
  {
    const k0 = core.units.sys
    try {
      core.setUnits("us")
      near("US: 1 kip = 4,4482216 kN; 1 ksf = 47,880 kPa", core.uFac("F") + core.uFac("Q") / 1000, 4.4482216 + 0.04788026, 1e-6)
      near("US: 1 in = 25,4 mm; 1 ft = 0,3048 m", core.uFac("mm") + core.uFac("m"), 25.4 + 0.3048, 1e-12)
    } finally { core.setUnits(k0) }
    truthy("panjang bersatuan: 6\" · 6-5/8\" · 2'-6\" · 15 cm · 0,5 m → mm", JSON.stringify(['6"', '6-5/8"', "2'-6\"", "15 cm", "0,5 m"].map((t) => +dui.lenMM(t).toFixed(3))) === JSON.stringify([152.4, 168.275, 762, 150, 500]))
    truthy("setUnits menolak sistem tak dikenal → si", (() => { const r = core.setUnits("xx"); core.setUnits(k0); return r })() === "si")
  }

  // ---- simpan perhitungan (localStorage; kunci asli dipulihkan setelah uji)
  const keep = Object.fromEntries(["ymd.saved.v1", "ymd.saved.cur", "ymd.saved.auto", "ymd.project.v1", "ymd.desain.v1", "ymd.rts.v1"].map((k) => [k, localStorage.getItem(k)]))
  try {
    ;["ymd.saved.v1", "ymd.saved.cur", "ymd.saved.auto"].forEach((k) => localStorage.removeItem(k))
    const snapA = { P: { info: { name: "Uji" }, soil: { layers: [1] } }, S: { m: { vessel: { Dp: 2 } } } }, snapB = { P: { info: { name: "Uji" } }, S: { m: { vessel: { Dp: 2.6 } } } }
    const e1 = sim.saveNow("GB-01", "vessel", snapA)
    snapA.S.m.vessel.Dp = 9
    truthy("simpan: salinan mandiri (perubahan sesudahnya tidak ikut)", sim.saveList()[0].S.m.vessel.Dp === 2 && sim.curId() === e1.id)
    sim.saveNow("gb-01", "vessel", snapB)
    truthy("simpan: nama sama (abaikan huruf besar) menimpa entri, id tetap", sim.saveList().length === 1 && sim.saveList()[0].id === e1.id && sim.saveList()[0].S.m.vessel.Dp === 2.6)
    const e2 = sim.saveNow("GB-02", "vessel", { P: { info: {} }, S: { m: { vessel: { Dp: 3 } } } })
    sim.openSave(sim.saveList().find((x) => x.id === e1.id), { P: { info: { name: "Kini" } }, S: { m: { vessel: { Dp: 7 } } } })
    truthy("buka: data kerja diganti, cadangan otomatis berisi data sebelumnya", JSON.parse(localStorage.getItem("ymd.desain.v1")).m.vessel.Dp === 2.6 && sim.autoBackup().S.m.vessel.Dp === 7 && sim.curId() === e1.id)
    const txt = sim.fileOf(e2), imp = sim.importText(txt)
    truthy("file .json: unduh → impor menghasilkan entri baru bernama (impor)", JSON.parse(txt).app === "YMD-CAL" && /GB-02 \((impor|imported)\)/.test(imp.name) && imp.S.m.vessel.Dp === 3 && sim.saveList().length === 3)
    truthy("impor menolak file bukan simpanan", (() => { try { sim.importText('{"a":1}'); return false } catch (e) { return true } })())
    sim.delSave(imp.id)
    truthy("hapus: entri hilang dari daftar", sim.saveList().length === 2 && !sim.saveList().some((x) => x.id === imp.id))
    truthy("nama file unduhan aman: YMD-CAL_<nama>_YYYYMMDD-HHMM.json", /^YMD-CAL_GB-02_\d{8}-\d{4}\.json$/.test(sim.fileName(e2)))
    // ---- paket proyek (satu file: pekerjaan + semua simpanan + parameter RTS)
    localStorage.setItem("ymd.rts.v1", JSON.stringify({ tab: "cari", pins: { conc: { txt: "30 MPa", num: 30, src: "uji", at: 100 }, cover: { txt: "75 mm", num: 75, src: "uji", at: 500 } } }))
    const work = { P: { info: { name: "Lapangan Uji" }, soil: { layers: [1] } }, S: { m: { vessel: { Dp: 4 } } } }
    const pj = JSON.parse(JSON.stringify(sim.packNow("Paket uji", "vessel", work)))
    truthy("paket: memuat pekerjaan, semua simpanan & parameter RTS; tetap terbaca sebagai simpanan biasa", pkt.isPack(pj) && sim.isSnap(pj) && pj.saves.length === 2 && Object.keys(pj.pins).length === 2 && pj.S.m.vessel.Dp === 4 && /^YMD-CAL_Paket_Lapangan_Uji_\d{8}-\d{4}\.json$/.test(sim.packName(pj)))
    const same0 = pkt.planPack(pkt.readPack(pj), sim.saveList())
    truthy("paket dibuka di perangkat asal: semua simpanan dikenali sama, tidak ada salinan ganda", same0.same === 2 && !same0.add.length && !same0.upd.length)
    // perangkat lain: satu simpanan lama, satu bernama sama tapi beda isi
    const idA = pj.saves[0].id, idB = pj.saves[1].id, nmB = pj.saves[1].name
    const list2 = [{ id: idA, name: pj.saves[0].name, mod: "", ts: pj.saves[0].ts - 1000, P: { info: {} }, S: { m: {} } }, { id: "lain1", name: nmB.toUpperCase(), mod: "", ts: 5, P: { info: {} }, S: { m: { x: 1 } } }]
    const pl = pkt.planPack(pkt.readPack(pj), list2, true), ml = pkt.mergeList(list2, pl)
    truthy("paket digabung: yang lebih baru menggantikan, yang baru ditambah, tidak ada yang dihapus", pl.upd.length === 1 && pl.upd[0].id === idA && pl.add.length === 2 && ml.length === 4 && ml.some((x) => x.id === "lain1") && ml.find((x) => x.id === idA).ts === pj.saves[0].ts)
    truthy("paket: nama kembar diberi akhiran", new Set(ml.map((x) => x.name.toLowerCase())).size === 4 && /\((paket|pack)\)$/.test(ml.find((x) => x.id === idB).name))
    localStorage.setItem("ymd.saved.v1", JSON.stringify(list2)); localStorage.setItem("ymd.desain.v1", JSON.stringify({ m: { vessel: { Dp: 1 } } }))
    localStorage.setItem("ymd.rts.v1", JSON.stringify({ tab: "cari", pins: { conc: { txt: "35 MPa", num: 35, src: "uji", at: 200 } } }))
    const r1 = sim.applyPack(pkt.readPack(pj), "add")
    truthy("paket, tambah simpanan saja: pekerjaan saat ini & parameter RTS tetap", r1.add.length === 2 && JSON.parse(localStorage.getItem("ymd.desain.v1")).m.vessel.Dp === 1 && JSON.parse(localStorage.getItem("ymd.rts.v1")).pins.conc.num === 35 && sim.saveList().length === 4)
    const r2 = sim.applyPack(pkt.readPack(pj), "open", { P: { info: { name: "Kini" } }, S: { m: { vessel: { Dp: 1 } } } }), rp = JSON.parse(localStorage.getItem("ymd.rts.v1"))
    truthy("paket, buka di sini: pekerjaan diganti, yang lama masuk cadangan otomatis", JSON.parse(localStorage.getItem("ymd.desain.v1")).m.vessel.Dp === 4 && sim.autoBackup().S.m.vessel.Dp === 1 && sim.saveList().length === 4)
    truthy("paket: parameter RTS yang lebih baru menang, isi tab RTS lain tidak berubah", r2.pins === 1 && rp.pins.conc.num === 35 && rp.pins.cover.num === 75 && rp.tab === "cari")
    // file dari luar: id, nama, waktu, dan nilai aneh dibersihkan
    const ev = pkt.readPack(pkt.parseFile('{"kind":"pack","P":{"info":{"name":"X"}},"S":{"__proto__":{"a":1}},"name":7,"mod":"../x","ts":"kemarin","cur":"zz","pins":{"conc":{"txt":"' + "9".repeat(500) + '","num":"abc"},"b":5},"saves":[{"id":"<img>","name":"' + "n".repeat(300) + '","ts":-1,"mod":4,"P":{},"S":{}},{"id":"aaaa","P":1},null]}'))
    truthy("paket dari luar dibersihkan: id, nama, modul, waktu, parameter; simpanan rusak dilewati", ev.name === "X" && ev.mod === "" && ev.ts === 1 && ev.cur === "" && ev.saves.length === 1 && ev.bad === 2 && /^[a-z0-9]+$/.test(ev.saves[0].id) && ev.saves[0].name.length === 80 && ev.saves[0].mod === "" && ev.pins.conc.num === null && ev.pins.conc.txt.length === 120 && !ev.pins.b && !("a" in ev.S))
    // penyimpanan penuh: tidak ada yang berubah setengah jalan
    const bf = ["ymd.saved.v1", "ymd.saved.cur", "ymd.saved.auto", "ymd.project.v1", "ymd.desain.v1", "ymd.rts.v1"].map((k) => localStorage.getItem(k)), set0 = Storage.prototype.setItem
    let nSet = 0, threw = false
    Storage.prototype.setItem = function (k, v) { if (++nSet === 3) throw new DOMException("penuh", "QuotaExceededError"); return set0.call(this, k, v) }
    try { sim.applyPack({ ...pkt.readPack(pj), S: { m: { vessel: { Dp: 99 } } }, saves: [] }, "open", work) } catch (e) { threw = e.name === "QuotaExceededError" } finally { Storage.prototype.setItem = set0 }
    truthy("paket saat penyimpanan penuh: semua dikembalikan seperti semula", threw && ["ymd.saved.v1", "ymd.saved.cur", "ymd.saved.auto", "ymd.project.v1", "ymd.desain.v1", "ymd.rts.v1"].every((k, i) => localStorage.getItem(k) === bf[i]))
    // ---- bandingkan dua simpanan
    ;["ymd.project.v1", "ymd.desain.v1", "ymd.rts.v1"].forEach((k) => localStorage.removeItem(k))
    const DU = await import("../js/desain_ui.js"), PR = await import("../js/project.js"), cp = (x) => JSON.parse(JSON.stringify(x)), cA = { S: DU.loadDesign(), P: PR.projLoad() }, cB = cp(cA)
    const eq = bdg.compare(cp(cA), cp(cA))
    truthy("bandingkan: simpanan yang sama → tanpa perbedaan", !eq.shared.length && eq.mods.length === DU.MODS.length && eq.mods.every((m) => !m.changed) && eq.worse === 0 && eq.fixed === 0)
    cB.S.m.dinding.Hr = 5; cB.S.m.dinding.dim = "man"; cB.S.m.dinding.B = 1.6; cB.S.m.dinding.Bg = 9; cB.S.cost = { cur: "Rp", r: {}, oh: 0, ppn: 0 }
    const bd = bdg.compare(cp(cA), cp(cB)), dw = bd.mods.find((m) => m.id === "dinding"), qB = DU.runMod(DU.MODS.find((m) => m.id === "dinding"), cp(cB.S.m.dinding), DU.designCtx(cB.S, cB.P, cB.S.cmb.dinding, cB.S.m.dinding))
    truthy("bandingkan: hanya modul yang diubah yang berbeda; UR B = hasil hitung modul", bd.mods.filter((m) => m.changed).map((m) => m.id).join() === "dinding" && dw.ur[1] === Math.max(...qB.checks.filter((c) => !c.info).map((c) => c.ur)) && dw.bad[1] === qB.checks.filter((c) => !c.ok && !c.info).length && dw.bad[1] > 0 && bd.worse > 0)
    truthy("bandingkan: masukan berlabel + satuan; isian yang tidak dipakai (gravitasi) dilewati", dw.inputs.some((x) => /Hr/.test(x.lab) && x.a === "3 m" && x.b === "5 m") && dw.inputs.length === 3 && !dw.inputs.some((x) => /9 m/.test(x.b)), JSON.stringify(dw.inputs))
    truthy("bandingkan: pemeriksaan tidak OK di B ditaruh paling atas; selisih material ada", dw.checks[0].b && !dw.checks[0].b.ok && dw.qty.some((q) => q[0] === "conc" && q[2] !== q[1]))
    cB.P.seis.Ss = 1.2; cB.S.m.dinding = cp(cA.S.m.dinding)
    const bs = bdg.compare(cp(cA), cp(cB))
    truthy("bandingkan: data proyek (Ss) berubah → modul bergempa ikut berubah", bs.shared.length === 1 && bs.shared[0].a === "0.8" && bs.shared[0].b === "1.2" && bs.mods.find((m) => m.id === "vessel").changed && !bs.mods.find((m) => m.id === "drainase").changed)
    const prs = bdg.pairChecks([{ grp: "g", item: "Lentur — D13-200", ur: 1 }, { grp: "g", item: "Geser", ur: 1 }], [{ grp: "g", item: "Lentur — D16-100", ur: 2 }, { grp: "h", item: "Geser", ur: 1 }])
    truthy("bandingkan: pemeriksaan dengan tulangan berbeda tetap berpasangan, kelompok lain tidak", prs.length === 3 && prs.some(([a, b]) => a && b && b.ur === 2) && prs.filter(([a, b]) => !a || !b).length === 2)
    truthy("ringkasan bandingkan memuat modul & UR", /UR \d/.test(bdg.compareText(bd, "A", "B")) && bdg.compareText(bd, "A", "B").startsWith("A → B"))
  } finally {
    for (const [k, v] of Object.entries(keep)) { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v) }
  }

  // ---- keamanan: data proyek/impor tidak boleh menjadi markup (XSS tersimpan lewat file .json bersama)
  const PAY = '<img src=x onerror="window.__xssT=1">'
  truthy("esc: & < > \" ' di-escape", core.esc(`a&b<c>"d'`) === "a&amp;b&lt;c&gt;&quot;d&#39;" && core.esc(null) === "" && core.esc(3) === "3")
  truthy("safeNote: <b>/<i> polos tetap, tag lain & atribut jadi teks", core.safeNote("<b>x</b> <i>y</i>" + PAY) === "<b>x</b> <i>y</i>&lt;img src=x onerror=&quot;window.__xssT=1&quot;&gt;" && core.safeNote('<b onclick="z">q</b>').startsWith("&lt;b onclick"))
  {
    const box = document.createElement("div")
    dui.renderForm(box, [{ id: "sx", t: "Uji", note: "Catatan <b>tebal</b> " + PAY, fields: [] }], {}, () => {})
    const n = box.querySelector(".dz-note")
    truthy("catatan bagian: <b> dirender, <img onerror> tetap teks", !!n && n.querySelector("b") && !n.querySelector("img") && n.textContent.includes("<img src=x"))
  }
  {
    const keepS = localStorage.getItem("ymd.saved.v1")
    try {
      const imp = sim.importText('{"name":"P","P":{"info":{},"__proto__":{"polluted":1},"soils":[{"name":"BH<x>"}]},"S":{"m":{},"constructor":{"prototype":{"polluted":1}}}}')
      truthy("impor: kunci __proto__/constructor dibuang, nama tetap data mentah", !("polluted" in imp.P) && !Object.prototype.hasOwnProperty.call(imp.P, "__proto__") && !Object.prototype.hasOwnProperty.call(imp.S, "constructor") && imp.P.soils[0].name === "BH<x>" && ({}).polluted === undefined)
    } finally { if (keepS == null) localStorage.removeItem("ymd.saved.v1"); else localStorage.setItem("ymd.saved.v1", keepS) }
  }

  // ---- drainase permukaan: rasional + Kirpich + Mononobe + Manning (acuan: hitungan tangan & sel lembar Drainase_Calculation.xlsx yang benar)
  {
    const sc = dr.section(0.3, 0.5, 0.1)
    near("trapesium b 0,3 m 0,5 y 0,1: A = (b + m·y)·y = 0,035 m² (lembar Excel: 0,3025 — salah)", sc.A, 0.035, 1e-12)
    near("trapesium: P = b + 2·y·√(1 + m²) = 0,5236 m (lembar Excel: 1,618 — salah)", sc.P, 0.3 + 0.2 * Math.sqrt(1.25), 1e-12)
    near("trapesium: lebar muka air T = b + 2·m·y = 0,40 m", sc.T, 0.4, 1e-12)
    const rect = dr.section(0.6, 0, 0.35)
    truthy("persegi (m = 0): A = b·h 0,21, P = b + 2h 1,30 (sama dengan lembar Excel)", Math.abs(rect.A - 0.21) < 1e-12 && Math.abs(rect.P - 1.3) < 1e-12)
    const mn = dr.manning(0.3, 0.5, 0.1, 0.001, 0.014)
    near("Manning V = R^(2/3)·√S / n = 0,3720 m/s", mn.V, Math.pow(0.035 / (0.3 + 0.2 * Math.sqrt(1.25)), 2 / 3) * Math.sqrt(0.001) / 0.014, 1e-12)
    near("Manning Qo = V·A = 0,01302 m³/s (lembar Excel 0,2234 — 17× terlalu besar)", mn.Q, 0.0130211, 1e-4)
    near("Kirpich To (L 50,5 m, Δh 0,03 m) = 6,966 menit (sel L8)", dr.kirpich(50.5, 0.03 / 50.5), 6.965877137083157, 1e-12)
    near("Mononobe I (R24 342,7 mm, tc 8,1055 menit) = 451,26 mm/jam (sel O8)", dr.mononobe(342.7, 8.105539845209906), 451.25624729478574, 1e-12)
    near("rasional Q = 0,278·C·I·A (A m² → km²) = 0,04125 m³/s (sel P8)", dr.rational(0.77 * 427.00573510000004, 451.25624729478574), 0.041247008537575236, 1e-12)
    const yn = dr.normalDepth(0.05, 0.3, 0.5, 0.001, 0.014)
    near("kedalaman normal: Manning(yn) = Q", dr.manning(0.3, 0.5, yn, 0.001, 0.014).Q, 0.05, 1e-9)
    near("Froude = V/√(g·A/T) (lembar Excel memakai R/√(g·L), salah)", mn.V / Math.sqrt(dr.G * sc.A / sc.T), 0.37203 / Math.sqrt(9.81 * 0.0875), 1e-4)
    // jaringan Y: X & Y bermuara ke J, J → OUT (tanpa tangkapan sendiri)
    const seg = (id, to, A, o = {}) => ({ id, to, A, C: 1, Lca: 40, dH: 0.4, L: 10, S: 0.002, b: 0.4, H: 0.6, m: 0, mat: "concrete", top: 0, ...o })
    const net = [seg("X", "J", 1500), seg("Y", "J", 1500), seg("J", "OUT", 0, { L: 0.1 })]
    const sum = dr.analyzeDrain({ segs: net, R24: 120, fos: 1.25, acc: "sum", tcMin: 0, W: 0.15 }), rat = dr.analyzeDrain({ segs: net, R24: 120, fos: 1.25, acc: "rational", tcMin: 0, W: 0.15 })
    const [sx, sy, sj] = sum.rows, [rx, ry, rj] = rat.rows
    near("akumulasi cara Excel: Q hilir = Σ Q puncak hulu", sj.Q, sx.Q + sy.Q, 1e-12)
    truthy("akumulasi rasional: ΣC·A = 3000 m², Q hilir ≈ jumlah dua cabang identik (tc sama)", Math.abs(rj.CA - 3000) < 1e-9 && rj.Q <= rx.Q + ry.Q + 1e-12 && rj.Q > 0.99 * (rx.Q + ry.Q))
    near("Q·FoS = 1,25·Q; UR = Q·FoS / Qo pada y = H − W", rj.ur, 1.25 * rj.Q / dr.manning(0.4, 0, 0.45, 0.002, 0.014).Q, 1e-12)
    truthy("elevasi dasar: hilir = hulu − L·S; ruas hilir tidak lebih tinggi dari dasar yang masuk", Math.abs(rx.invDn - (-0.6 - 0.02)) < 1e-12 && Math.abs(rj.invUp - (-0.62)) < 1e-12)
    // luas parsial: cabang pendek (tc kecil, I besar) + daerah luas ber-tc panjang → Q hilir ≥ Q cabang pendek
    const net2 = [seg("P", "K", 400, { Lca: 10, dH: 0.2 }), seg("K", "OUT", 4000, { Lca: 400, dH: 0.4 })]
    const p2 = dr.analyzeDrain({ segs: net2, R24: 120, fos: 1, acc: "rational", tcMin: 0, W: 0.1 })
    const fullOnly = dr.rational(4400, dr.mononobe(120, p2.rows[1].To + p2.rows[1].Td))
    truthy("cek luas parsial: Q hilir ≥ Q cabang hulu ber-tc pendek dan ≥ rasional penuh tc terpanjang", p2.rows[1].Q >= p2.rows[0].Q - 1e-12 && p2.rows[1].Q >= fullOnly - 1e-12)
    let eLoop = "", eDup = ""
    try { dr.network([seg("A", "B", 1), seg("B", "A", 1)]) } catch (e) { eLoop = e.message }
    try { dr.network([seg("A", "B", 1), seg("A", "C", 1)]) } catch (e) { eDup = e.message }
    truthy("jaringan berputar & node hulu ganda ditolak", /berputar/.test(eLoop) && /lebih dari satu/.test(eDup))
    // modul: contoh lembar Excel (21 ruas) — saluran 0,3 × 0,3 m dengan jagaan 0,2 m tidak cukup
    const d0 = mDr.defaults(), out = mDr.run(d0, null)
    const a1 = out.res.rows.find((r) => r.s.id === "A1")
    truthy("modul drainase: 21 ruas, 4 pemeriksaan per ruas, gambar & tabel lengkap", out.res.rows.length === 21 && out.checks.length === 84 && out.drawings.length === 4 && out.drawings.some((d) => d.d3) && out.tables.length === 3 && out.combos.length === 0)
    truthy("contoh Excel ruas A1 → A3: kapasitas TIDAK OK (UR > 3; lembar Excel menyatakan OK 0,18)", a1.badCap && a1.ur > 3)
    const sg = await mDr.suggest(d0)
    const best = sg.options.find((o) => o.best), out2 = best && mDr.run({ ...d0, ...best.changes }, null)
    truthy("saran drainase: ukuran baru membuat semua kapasitas OK", !!out2 && out2.res.rows.every((r) => r.Qd <= r.Qo + 1e-12))
    let eH = ""
    try { mDr.run({ ...d0, segs: [{ ...d0.segs[0], H: 0.1 }] }, null) } catch (e) { eH = e.message }
    truthy("modul drainase: H ≤ jagaan ditolak dengan pesan jelas", /jagaan|freeboard/.test(eH))
  }

  // ---- sambungan baja: profil, pelat dasar DG1, angkur ACI 318-19 Bab 17, las & baut elastis (acuan: hitungan tangan)
  {
    const wf = sec.secOf("WF 300×150")
    truthy("profil WF 300×150: A 46,8 cm², Ix 7210 cm⁴, Zx 542 cm³ (tabel pabrik 46,78 / 7210 / 522 tanpa fillet)", Math.abs(wf.A / 100 - 46.78) < 0.3 && Math.abs(wf.Ix / 1e4 - 7210) < 40 && Math.abs(wf.Zx / 1e3 - 542) < 6)
    near("profil: berat = A·7850 kg/m³", wf.kgm, wf.A * 7.85e-3, 1e-12)
    const col = { kind: "I", d: 300, bf: 300, tf: 15, tw: 10 }
    const I = { N: 500, B: 500, tp: 30, Fyp: 250, N2: 800, B2: 800, ha: 900, fc: 25, tg: 30, mu: 0.55, fric: true, da: 24, grade: "F1554_36", hef: 400, nps: 2, ed: 50, eg: 50, cracked: true, condA: false, washer: 0 }
    const G = cn.bpGeom(I, col)
    truthy("pelat dasar: 4 angkur, f = N/2 − ed = 200, m = (N − 0,95d)/2, n = (B − 0,8bf)/2", G.anchors.length === 4 && G.f === 200 && Math.abs(G.m - 107.5) < 1e-9 && Math.abs(G.n - 130) < 1e-9)
    const r1 = cn.bpLoad(I, col, { P: 800, M: 20, V: 50 }, G)
    truthy("DG1 eksentrisitas kecil: e 25 mm, Y = N − 2e = 450, fp = P/(Y·B) = 3,556 MPa", r1.kind === "small" && Math.abs(r1.Y - 450) < 1e-9 && Math.abs(r1.fp - 800e3 / (450 * 500)) < 1e-9 && r1.T === 0)
    near("DG1 φfp,maks = 0,65·0,85·fc'·√(A2/A1), √(A2/A1) = 1,6 (pedestal serupa)", r1.fpmax, 0.65 * 0.85 * 25 * 1.6, 1e-12)
    const r2 = cn.bpLoad(I, col, { P: 150, M: 80, V: 40 }, G)
    truthy("DG1 eksentrisitas besar: ΣV: qmaks·Y = Pu + Tu", r2.kind === "large" && Math.abs(r2.qmax * r2.Y - (150e3 + r2.T * 1e3)) < 1e-6)
    near("DG1 eksentrisitas besar: ΣM terhadap angkur tarik: qmaks·Y·(f + N/2 − Y/2) = Mu + Pu·f", r2.qmax * r2.Y * (200 + 250 - r2.Y / 2), 80e6 + 150e3 * 200, 1e-9)
    near("DG1 tebal pelat tarik: 2,11·√(Tu·x/(B·Fy)), x = f − d/2 + tf/2", r2.tTen, 2.11 * Math.sqrt(r2.T * 1e3 * (200 - 150 + 7.5) / (500 * 250)), 1e-12)
    const r3 = cn.bpLoad(I, col, { P: -80, M: 10, V: 20 }, G)
    truthy("tarik murni: T = −P/2 ± M/(2f) = 65 / 15 kN; tarik baut terbesar 32,5 kN", r3.kind === "tension" && Math.abs(r3.T - 65) < 1e-9 && Math.abs(r3.T2 - 15) < 1e-9 && Math.abs(r3.Nmax - 32.5) < 1e-9 && Math.abs(r3.Tg - 80) < 1e-9)
    const a3 = cn.anchorGroup(I, G, r3.Tg, r3.Vanch, true, r3.Nmax, r3.eN)
    near("ACI 17.6.1: φNsa M24 F1554-36 = 0,75·Ase·futa (Ase 352,5 mm², futa 400)", a3.phiNsa, 0.75 * Math.PI / 4 * (24 - 0.9382 * 3) ** 2 * 400 / 1e3, 1e-9)
    near("ACI 17.6.3: φNpn = 0,70·8·Abrg·fc' (mur heks M24)", a3.phiNpn, 0.70 * 8 * a3.Abrg * 25 / 1e3, 1e-12)
    truthy("ACI 17.6.2.1.2: 4 tepi < 1,5hef → hef' = maks(ca,maks/1,5; s/3) = 133 mm; A_Nc ≤ n·A_Nco", a3.hefRed && Math.abs(a3.hefT - 400 / 3) < 1e-9 && a3.brk.ANc <= 4 * a3.brk.ANco + 1e-9)
    near("ACI 17.6.2.3: ψec = 1/(1 + e'N/(1,5hef)), e'N dari tarik tak seimbang", a3.brk.psiEc, 1 / (1 + a3.brk.eN / (1.5 * a3.hefT)), 1e-12)
    truthy("ACI 17.8: interaksi (N/φN + V/φV)/1,2 bila keduanya > 0,2", a3.rn > 0.2 && a3.rv > 0.2 && Math.abs(a3.inter - (a3.rn + a3.rv) / 1.2) < 1e-12)
    near("ACI 17.7.1: φVsa = 0,65·0,6·Ase·futa·0,8 (grout)", a3.phiVsa, 0.65 * 0.6 * a3.Ase * 400 * 0.8 / 1e3, 1e-12)
    // las 2 garis tegak b 120 h 250, Py 120 kN pada ex 150
    const wI = { shape: "2v", wb: 120, wh: 250, ex: 150, ey: 0, w: 6, Fexx: 482, tp: 10, Fy: 250, Fu: 410 }
    const W = cn.weldProps(cn.weldLines(wI))
    near("las: Ip = 2·h³/12 + Lw·(b/2)²", W.Ip, 2 * 250 ** 3 / 12 + 500 * 60 ** 2, 1e-3)
    const wg = cn.weldGroup(wI, { Px: 0, Py: 120, N: 0, Mx: 0 }, W), Ip = 2 * 250 ** 3 / 12 + 500 * 3600, M0 = 120e3 * 150
    near("las: titik sudut f = √((Mz·y/Ip)² + (Py/Lw + Mz·x/Ip)²) = 705 N/mm", wg.worst.fr, Math.hypot(M0 * 125 / Ip, 240 + M0 * 60 / Ip), 2e-3)
    near("las: φRw = 0,75·0,6·FEXX·0,707·w = 920 N/mm", wg.phiRw, 0.75 * 0.6 * 482 * 0.707 * 6, 1e-12)
    truthy("las: ukuran min J2.4 (t 10 → 5 mm), maks t − 2", wg.wMin === 5 && wg.wMax === 8)
    // baut 3 × 1 M20 A325-N, p 75, ex 60, Vy 110 kN
    const bI = { bgrade: "A325", bd: 20, thr: "N", ns: 1, slip: false, mu: 0.3, nr: 3, nc: 1, p: 75, g: 75, Lev: 40, Leh: 40, tp: 10, Fy: 250, Fu: 410, ex: 60 }
    const bg = cn.boltGroup(bI, { Vy: 110, Vx: 0, T: 0 })
    near("baut: Σr² = 2·75² ; baut atas rv = √((Vy·ex·y/Σr²)² + (Vy/n)²) = 57,3 kN", bg.crit.r, Math.hypot(110e3 * 60 * 75 / 11250, 110e3 / 3), 1e-9)
    near("baut: φRnv = 0,75·Fnv·Ab (A325-N 372 MPa)", bg.phiRnv, 0.75 * 372 * Math.PI * 100, 1e-12)
    truthy("baut: lc searah gaya ke tepi = 40/cosθ − dh/2 = 41,1 mm; tumpu 1,2·lc·t·Fu ≤ 2,4·d·t·Fu", Math.abs(bg.crit.lc - (40 / (44000 / bg.crit.r) - 11)) < 1e-6 && bg.crit.Rbr <= 2.4 * 20 * 10 * 410 + 1e-9)
    const bgT = cn.boltGroup(bI, { Vy: 70, Vx: 0, T: 30 })
    near("baut J3-3a: F'nt = 1,3Fnt − Fnt/(φFnv)·frv ≤ Fnt", bgT.Fnt2, Math.min(620, 1.3 * 620 - 620 / (0.75 * 372) * bgT.frv), 1e-12)
    // modul
    const runSb = (o) => { const st = { ...mSb.defaults(), ...o }; mSb.form(st, () => {}); return mSb.run(st, null) }
    for (const ct of ["base", "weld", "bolt"]) {
      const o = runSb({ ctype: ct }), bad = o.checks.filter((c) => !c.ok && !c.info)
      truthy(`modul sambungan ${ct}: bawaan semua OK, ada gambar 2D + 3D, tabel, langkah, MTO`, !bad.length && o.drawings.some((d) => d.d3) && o.drawings.filter((d) => !d.d3).every((d) => d.make("print").querySelectorAll("*").length > 20) && o.tables.length >= 1 && o.steps.length >= 1 && o.mto.items.length >= 1, bad.map((c) => c.item).join("; "))
    }
    const oT = runSb({ ctype: "base", tp: 20, bpLoads: [{ id: "M", P: 150, M: 80, V: 40 }] })
    truthy("modul pelat dasar: tp 20 mm pada Mu 80 kN·m → tebal pelat TIDAK OK", oT.checks.some((c) => /Tebal pelat/.test(c.item) && !c.ok))
    const oW = runSb({ ctype: "weld", w: 10 })
    truthy("modul las: w 10 mm pada pelat 10 mm melampaui maksimum t − 2", oW.checks.some((c) => /maksimum/.test(c.item) && !c.ok))
    let eSl = ""
    try { runSb({ ctype: "bolt", bgrade: "A307", slip: true }) } catch (e) { eSl = e.message }
    truthy("modul baut: slip-critical dengan A307 ditolak (tanpa pratarik)", /pratarik|pretension/.test(eSl))
    const oS = runSb({ ctype: "bolt", slip: true, sclass: "B" })
    truthy("modul baut: slip-critical menambah pemeriksaan slip", oS.checks.some((c) => /Slip-critical/.test(c.item)))
  }

  // ---- analisis struktur baja: rangka 2D orde-1/orde-2 (acuan: rumus balok klasik), kekuatan AISC 360-22 (acuan: tabel AISC Manual 16th ed.)
  {
    const E = 2e8, A = 5e-3, I = 1e-4, EI = E * I
    const ss = f2.analyze([{ x: 0, y: 0, sup: "pin" }, { x: 6, y: 0, sup: "rolly" }], [{ i: 0, j: 1, E, A, I }], { udl: [{ m: 0, wx: 0, wy: -10 }] })
    const sm = f2.sampleMem(ss.mem[0], 32), iMid = sm.s.findIndex((x) => Math.abs(x - 3) < 1e-9)
    near("rangka 2D: balok sederhana w 10 kN/m, L 6 m → M tengah = wL²/8 = 45 kN·m", sm.M[iMid], 45, 1e-9)
    near("rangka 2D: reaksi = wL/2 = 30 kN", ss.R[0][1], 30, 1e-9)
    near("rangka 2D: lendutan tengah = 5wL⁴/384EI (integrasi M/EI)", sm.v[iMid], -5 * 10 * 6 ** 4 / (384 * EI), 2e-3)
    const ff = f2.analyze([{ x: 0, y: 0, sup: "fix" }, { x: 6, y: 0, sup: "fix" }], [{ i: 0, j: 1, E, A, I }], { udl: [{ m: 0, wx: 0, wy: -10 }] })
    truthy("rangka 2D: jepit–jepit → M ujung −wL²/12 = −30, tengah +wL²/24 = 15", Math.abs(f2.forcesAt(ff.mem[0], 0).M + 30) < 1e-9 && Math.abs(f2.forcesAt(ff.mem[0], 3).M - 15) < 1e-9)
    const ct = f2.analyze([{ x: 0, y: 0, sup: "fix" }, { x: 0, y: 4, sup: "free" }], [{ i: 0, j: 1, E, A, I }], { nodal: [{ n: 1, Fx: 10, Fy: 0, M: 0 }] })
    near("rangka 2D: kolom kantilever H 10 kN, L 4 m → Δ puncak = HL³/3EI", ct.u[3], 10 * 64 / (3 * EI), 1e-9)
    near("rangka 2D: momen dasar kantilever = −H·L = −40 kN·m", f2.forcesAt(ct.mem[0], 0).M, -40, 1e-9)
    const Pe = Math.PI ** 2 * EI / (4 * 16), Pd = 0.3 * Pe
    const pd = f2.analyze([{ x: 0, y: 0, sup: "fix" }, { x: 0, y: 4, sup: "free" }], [{ i: 0, j: 1, E, A, I }], { nodal: [{ n: 1, Fx: 10, Fy: -Pd, M: 0 }] }, { pd: true })
    const amp = pd.u[3] / (10 * 64 / (3 * EI)), exact = 3 * (Math.tan(Math.sqrt(Pd / EI) * 4) - Math.sqrt(Pd / EI) * 4) / (Math.sqrt(Pd / EI) * 4) ** 3
    near("rangka 2D orde-2: kantilever P = 0,3·Pe → amplifikasi Δ sesuai solusi eksak 3(tan u − u)/u³ (±0,3 %)", amp, exact, 3e-3)
    const rl = f2.analyze([{ x: 0, y: 0, sup: "fix" }, { x: 6, y: 0, sup: "rolly" }], [{ i: 0, j: 1, E, A, I, rel: "j" }], { udl: [{ m: 0, wx: 0, wy: -10 }] })
    truthy("rangka 2D: sendi momen di ujung j → M ujung j = 0, M jepit = −wL²/8 = −45", Math.abs(f2.forcesAt(rl.mem[0], 6).M) < 1e-9 && Math.abs(f2.forcesAt(rl.mem[0], 0).M + 45) < 1e-9)
    const pt = f2.analyze([{ x: 0, y: 0, sup: "pin" }, { x: 6, y: 0, sup: "rolly" }], [{ i: 0, j: 1, E, A, I }], { pt: [{ m: 0, a: 2, Px: 0, Py: -12 }] })
    truthy("rangka 2D: beban titik 12 kN di a = 2 m → M = Pab/L = 16, reaksi 8 / 4", Math.abs(f2.forcesAt(pt.mem[0], 2 + 1e-9).M - 16) < 1e-6 && Math.abs(pt.R[0][1] - 8) < 1e-9 && Math.abs(pt.R[1][1] - 4) < 1e-9)
    let eM = ""; try { f2.analyze([{ x: 0, y: 0, sup: "pin" }, { x: 0, y: 4, sup: "free" }], [{ i: 0, j: 1, E, A, I }], { nodal: [{ n: 1, Fx: 1 }] }) } catch (e) { eM = e.message }
    truthy("rangka 2D: kolom sendi tanpa pengekang lateral → galat mekanisme", /tidak stabil/.test(eM))
    // AISC Manual: W16×26 (A992) & W14×90
    const W16 = sec.iProps(398.8, 139.7, 6.35, 8.76, 10.2), KF = 1.3558
    near("AISC: W16×26 φMp = 166 kip-ft (Tabel 3-2)", ai.flexure(W16, 345, 1000).phiMn / KF, 166, 0.01)
    near("AISC: W16×26 Lp = 3,96 ft, Lr = 11,2 ft (Tabel 3-2)", ai.flexure(W16, 345, 1000).Lp / 304.8 + ai.flexure(W16, 345, 1000).Lr / 304.8, 3.96 + 11.2, 0.012)
    near("AISC: W16×26 φMn pada Lb 15 ft, Cb 1 ≈ 60 kip-ft (Tabel 6-2, LTB elastis)", ai.flexure(W16, 345, 15 * 304.8, 1).phiMn / KF, 60, 0.03)
    near("AISC: W16×26 φVn = 106 kip (Tabel 3-2, φ 1,0)", ai.shear(W16, 345).phiVn / 4.4482, 106, 0.01)
    const W14 = sec.iProps(355.6, 368.3, 11.18, 18.03, 15.2)
    near("AISC: W14×90 φPn pada Lc 15 ft ≈ 1000 kip (Tabel 4-1)", ai.compression(W14, 345, 15 * 304.8, 15 * 304.8).phiPn / 4.4482, 1000, 0.02)
    truthy("AISC: Cb momen seragam = 1,0; momen segitiga terjepit (0 di ujung) = 1,67 (F1-1)", Math.abs(ai.cbOf(1, 1, 1, 1) - 1) < 1e-9 && Math.abs(ai.cbOf(1, 0.25, 0.5, 0.75) - 1.667) < 2e-3)
    truthy("AISC H1: Pr/Pc ≥ 0,2 → H1-1a, < 0,2 → H1-1b", ai.h1(50, 100, 40, 100).eq === "H1-1a" && Math.abs(ai.h1(50, 100, 40, 100).ur - (0.5 + 8 / 9 * 0.4)) < 1e-12 && ai.h1(10, 100, 40, 100).eq === "H1-1b")
    // modul
    const runRk = (o) => { const st = { ...mRk.defaults(), ...o }; mRk.form(st, () => {}); return mRk.run(st, null) }
    for (const tpl of ["beam", "cant", "frame", "custom"]) {
      const o = runRk({ tpl }), bad = o.checks.filter((c) => !c.ok && !c.info)
      truthy(`modul rangka ${tpl}: bawaan semua OK, gambar 2D + 3D, tabel reaksi, langkah, MTO`, !bad.length && o.drawings.some((d) => d.d3) && o.drawings.filter((d) => !d.d3).every((d) => d.make("print").querySelectorAll("*").length > 12) && o.tables.some((t) => /Reaksi tumpuan per kasus/.test(t.title)) && o.steps.length === 4 && o.mto.items.length >= 2, bad.map((c) => c.grp + " " + c.item).join("; "))
    }
    const oB = runRk({ tpl: "beam", sw: false, mLoads: [], spans: [{ id: "S1", L: 6 }], wD: 10, wL: 0 })
    const rB = oB.tables.find((t) => /per kasus/.test(t.title)).rows
    truthy("modul rangka balok 6 m, wD 10: reaksi D = 30 kN tiap tumpuan, Vu (1,4D) = 42 kN", rB.every((r) => Math.abs(r[3] - 30) < 1e-6) && oB.checks.some((c) => /Geser/.test(c.item) && Math.abs(c.dem - 42) < 1e-6))
    truthy("modul rangka balok: lendutan D = 5wL⁴/384EI", oB.checks.some((c) => /Lendutan D \+ L/.test(c.item) && Math.abs(c.dem - 5 * 10 * 6 ** 4 / (384 * 2e8 * sec.secOf("WF 300×150").Ix * 1e-12) * 1000) < 0.01))
    const oF = runRk({ tiers: [{ id: "T1", h: 5, wD: 14, wL: 4, W: 20, E: 10 }] })
    truthy("modul rangka portal: angin & gempa → 12 kombinasi (4 gravitasi ± notional + 4 W + 4 E), cek simpangan angin & gempa", oF.tables[0].rows.length === 12 && oF.checks.some((c) => /Simpangan gempa/.test(c.item)) && oF.checks.some((c) => /angin layan/.test(c.item)))
    const rF = oF.tables.find((t) => /per kasus/.test(t.title)).rows.filter((r) => /^W/.test(r[1]))
    near("modul rangka portal: ΣRx angin = −W (keseimbangan)", rF.reduce((a, r) => a + r[2], 0), -20, 1e-9)
    const oX = runRk({ tiers: [{ id: "T1", h: 5, wD: 120, wL: 60, W: 20, E: 0 }] })
    truthy("modul rangka portal: beban balok 180 kN/m → balok TIDAK OK", oX.checks.some((c) => /^B1\.1/.test(c.grp) && /Interaksi/.test(c.item) && !c.ok))
    let eMk = ""; try { runRk({ tpl: "custom", mems: [{ id: "K1", i: "N1", j: "N3", typ: "col", rel: "none" }, { id: "K2", i: "N2", j: "N4", typ: "col", rel: "none" }, { id: "B1", i: "N3", j: "N4", typ: "beam", rel: "both" }] }) } catch (e) { eMk = e.message }
    truthy("modul rangka bebas: portal sendi tanpa bresing → pesan mekanisme", /mekanisme|mechanism/.test(eMk))
    const oW = runRk({ tpl: "custom", mLoads: [{ id: "P1", c: "D", mem: "XX", dir: "g", w: 5, P: 0, a: 0 }] })
    truthy("modul rangka: beban ke batang yang tidak ada → diabaikan dengan peringatan", oW.notes.some((n) => /XX/.test(n)))
  }

  // ---- beban angin (angin.js + m_angin.js): Cf Gambar 29.4-1/29.3-1, Gf §26.11, n1 Rayleigh, SPGAU gedung, rak pipa PIP
  {
    const W0 = { V: 32, exp: "C", Kzt: 1, Kd: 0.85, G: 0.85 }, qAt = (w, z) => core.qz(w.V, z, w) * core.kdF(w)
    near("angin Cf bulat halus h/D 15,9 = 0,6 + 0,1·(8,9/18) (Gambar 29.4-1)", an.cfFig("round", 15.9, 1.9, 0.535, "s").Cf, 0.6 + 0.1 * 8.9 / 18, 1e-9)
    truthy("angin Cf bulat D√qz ≤ 5,3 → baris semua permukaan (h/D 7 = 0,8); kasar/sangat kasar 0,8/1,0", an.cfFig("round", 7, 0.1, 0.5).k === "rl" && Math.abs(an.cfFig("round", 7, 0.1, 0.5).Cf - 0.8) < 1e-12 && Math.abs(an.cfFig("round", 7, 2, 0.5, "r").Cf - 0.8) < 1e-12 && Math.abs(an.cfFig("round", 7, 2, 0.5, "v").Cf - 1.0) < 1e-12)
    truthy("angin Cf persegi h/D 1 = 1,3, 25 = 2,0; rangka terbuka ε 0,05/0,2/0,5 = 2,0/1,8/1,6", Math.abs(an.cfFig("sq", 1).Cf - 1.3) < 1e-12 && Math.abs(an.cfFig("sq", 30).Cf - 2.0) < 1e-12 && an.cfOpen(0.05) === 2.0 && an.cfOpen(0.2) === 1.8 && an.cfOpen(0.5) === 1.6)
    near("angin papan Cf: B/s 1, s/h 1 → 1,45 (Gambar 29.3-1)", an.cfSign(1, 1), 1.45, 1e-12); near("angin papan Cf: B/s ≤ 0,05, s/h ≤ 0,16 → 1,95", an.cfSign(0.01, 0.1), 1.95, 1e-12)
    const sg = an.signWind({ B: 3, s: 3, h: 3, eps: 1 }, W0)
    near("angin papan dinding di tanah (s/h 1): F = qh·G·1,45·(1,8 − 1)·B·s", sg.F, qAt(W0, 3) * 0.85 * 1.45 * 0.8 * 9, 1e-9)
    // faktor tiupan
    const gR = an.gust({ exp: "C", V: 32, h: 30, B: 2, Ld: 2, n1: 2, beta: 0.01 }), gF = an.gust({ exp: "C", V: 32, h: 60, B: 2, Ld: 2, n1: 0.4, beta: 0.005 })
    truthy("angin Gf: n1 ≥ 1 Hz → kaku G 0,85; n1 0,4 Hz β 0,005 → fleksibel, Gf > G kaku hitung", !gR.flex && gR.G === 0.85 && gF.flex && gF.Gf > gF.Gr && gF.Gf > 0.85 && gF.Gf < 2.5)
    near("angin Iz̄ eksposur C: c·(10/z̄)^(1/6), z̄ = 0,6h", gR.Iz, 0.2 * Math.pow(10 / 18, 1 / 6), 1e-12)
    // n1 kantilever seragam: Rayleigh terkalibrasi = 0,5596·√(EI/mH⁴)
    const EI = 200e6 * Math.PI / 8 * 1 ** 3 * 0.01, mL = 200 / 9.81 / 20
    near("angin n1 Rayleigh kantilever seragam = 0,5596·√(EI/mH⁴)", an.stackN1([{ D: 1, H: 20, t: 10 }], 200), 0.5596 * Math.sqrt(EI / (mL * 20 ** 4)), 3e-3)
    // gedung atap datar 10×10×4 m: dinding datang Cp 0,8 + belakang 0,5 (L/B 1), qz konstan di bawah 4,6 m
    const bw = an.bldWind({ Bx: 10, By: 10, lv: [4], roof: "flat", th: 0, encl: "c" }, W0), q4 = qAt(W0, 4)
    near("angin gedung datar 10×10×4: V = qh·G·(0,8 + 0,5)·B·H", bw.dirs[0].V, q4 * 0.85 * 1.3 * 10 * 4, 1e-6)
    near("angin gedung: beban minimum §27.1.5 = 0,77·B·He (atap datar)", bw.dirs[0].Vmin, 0.77 * 10 * 4, 1e-9)
    truthy("angin gedung datar: zona atap 0–h/2, h/2–h, h–2h, > 2h; angkat (+GCpi) > 0", bw.dirs[0].roof.length === 4 && bw.dirs[0].roof[0].Cp === -0.9 && bw.dirs[0].U > 0)
    const bg = an.bldWind({ Bx: 24, By: 12, lv: [4.5], roof: "gable", th: 15, encl: "c" }, W0)
    truthy("angin gedung pelana 15°: arah Y Cp atap angin datang dari Gambar 27.3-1, ada komponen datar atap; arah X zona", bg.dirs[0].roof.length === 2 && bg.dirs[0].Fh > 0 && bg.dirs[1].roof.length >= 3 && Math.abs(bg.h - (4.5 + 6 * Math.tan(15 * Math.PI / 180) / 2)) < 1e-9)
    // rak pipa: pipa = q·G·0,7·(D + 0,1W)·S
    const rk = an.rackWind({ W: 6, S: 6, tiers: [{ id: "T1", z: 5, D: 0.3, tr: 0 }], bc: 0.3, db: 0.3, ds: 0, Cfp: 0.7, Cft: 2, Cfs: 1.8 }, W0)
    near("angin rak pipa PIP: F pipa = q(z + D/2)·G·0,7·(D + 0,1·W)·S", rk.rows[0].Fp, qAt(W0, 5.15) * 0.85 * 0.7 * (0.3 + 0.6) * 6, 1e-9)
    near("angin rak pipa: geser per kolom = V/2", rk.Vcol, rk.V / 2, 1e-12)
    const ebox = an.equipWind({ id: "B", sh: "box", B: 2, H: 2, L: 2, z0: 0, eps: 1 }, W0)
    near("angin peralatan kotak 2×2×2 di tanah: F = q(4,6)·G·1,3·4", ebox.FT, qAt(W0, 1) * 0.85 * 1.3 * 4, 1e-9)
    // modul
    const runAn = (o) => { const st = { ...mAn.defaults(), ...o }; mAn.form(st, () => {}); return mAn.run(st, mctx) }
    for (const type of ["bld", "stack", "rack", "equip", "sign"]) {
      const o = runAn({ type })
      truthy(`modul angin ${type}: hasil, tabel profil qz, langkah, gambar 2D + 3D`, o.metrics.length >= 4 && /Profil|profile/.test(o.tables[0].title) && o.steps.length >= 1 && o.drawings.some((d) => d.d3) && o.drawings.filter((d) => !d.d3).every((d) => d.make("print").querySelectorAll("*").length > 12))
    }
    const oS = runAn({}), sV = oS.tables.find((t) => /segmen|segment/.test(t.title)).rows
    truthy("modul angin cerobong: V dasar = Σ F segmen + Σ F platform; defleksi ≤ h/200", Math.abs(sV[0][9] - (sV.reduce((a, r) => a + r[8], 0) + oS.tables.find((t) => /platform/i.test(t.title)).rows.reduce((a, r) => a + r[5], 0))) < 1e-6 && oS.checks.some((c) => /h\/200/.test(c.item) && c.ok))
    const oFx = runAn({ segs: [{ id: "S", D: 0.8, H: 45, t: 8, sf: "s" }], Wop: 150, plats: [] })
    truthy("modul angin cerobong ramping 45 m: n1 < 1 Hz → G = Gf > 0,85, cek pusaran ditampilkan", oFx.metrics.find((m) => /tiupan|Gust/.test(m.lab)).val > 0.85 && oFx.checks.some((c) => /vortex/i.test(c.item)))
    const oKd = runAn({ type: "equip", kdm: "man", Kd: 0.5 }), oKa = runAn({ type: "equip" })
    truthy("modul angin: Kd manual dipakai untuk semua item", oKd.tables[1].rows.every((r) => r[2] === 0.5) && oKa.tables[1].rows[0][2] === 1)
    let eAn = ""; try { runAn({ type: "rack", tiers: [] }) } catch (e) { eAn = e.message }
    truthy("modul angin: rak tanpa tingkat → pesan jelas", /tingkat|tier/.test(eAn))
  }

  // ---- pekerjaan tanah (galian.js + m_galian.js): metode grid, sel transisi, lereng tepi, susut/kembang, elevasi seimbang
  {
    const base = { nx: 3, ny: 3, dx: 10, dy: 10, mode: "man", Sx: 0, Sy: 0, tTop: 0, tSurf: 0, mc: 0, mf: 0, shr: 10, swl: 25, use: 100, truck: 8, lift: 0.3, aTest: 1000 }
    const flat = (z) => Array.from({ length: 3 }, () => [z, z, z])
    const g1 = gl.earthwork({ ...base, zg: flat(101), z0: 100 })
    truthy("galian datar 20×20 m, tebal 1 m: galian 400 m³, buang 400 m³, ritase ⌈400·1,25/8⌉ = 63", Math.abs(g1.Vc - 400) < 1e-9 && g1.Vf === 0 && Math.abs(g1.Bexp - 400) < 1e-9 && g1.tr.exp === 63 && g1.tr.imp === 0)
    const cm = gl.cellVol([1, 1, -1, -1], 100), hs = [0.7, -0.2, 0.35, -0.9], cr = gl.cellVol(hs, 50)
    truthy("galian sel transisi: Vc = A·(Σh⁺)²/(4Σ|h|) dan Vc − Vf = A·Σh/4", cm.c === 25 && cm.f === 25 && cm.kind === "m" && Math.abs(cr.c - cr.f - 50 * (0.7 - 0.2 + 0.35 - 0.9) / 4) < 1e-12)
    const g2 = gl.earthwork({ ...base, zg: flat(101), z0: 100, mc: 1 })
    near("galian lereng tepi 1:1, h = 1 m, keliling 80 m: ½·m·h²·P + 4·π·m²·h³/12", g2.Vbc, 40 + Math.PI / 3, 1e-12)
    near("galian luas kaki lereng = P·m·h + π·m²·h²", g2.Abat, 80 + Math.PI, 1e-12)
    const g3 = gl.earthwork({ ...base, zg: flat(101), z0: 100.5, tTop: 0.2, tSurf: 0.3 })
    truthy("galian kupas 0,2 m + lapis permukaan 0,3 m: h = (101 − 0,2) − (100,5 − 0,3) = 0,6 → 240 m³; pucuk 80 m³; agregat 120 m³", Math.abs(g3.Vc - 240) < 1e-9 && Math.abs(g3.VTop - 80) < 1e-9 && Math.abs(g3.Vsurf - 120) < 1e-9)
    const g4 = gl.earthwork({ ...base, zg: flat(100), z0: 101 })
    truthy("galian timbunan saja 400 m³ padat, susut 10 %: kebutuhan asli 444,4, impor lepas 555,6, ritase 70", Math.abs(g4.Bf - 400 / 0.9) < 1e-9 && Math.abs(g4.Bimp - 400 / 0.9) < 1e-9 && Math.abs(g4.lo(g4.Bimp) - 400 / 0.9 * 1.25) < 1e-9 && g4.tr.imp === 70 && g4.nLay === 4)
    const zp = Array.from({ length: 4 }, (_, j) => Array.from({ length: 5 }, (_, i) => 50 + 0.01 * (i * 10 - 20) - 0.02 * (j * 10 - 15) + 0.5))
    const g5 = gl.earthwork({ ...base, nx: 5, ny: 4, zg: zp, z0: 50, Sx: 1, Sy: -2 })
    truthy("galian platform miring sejajar tanah (+0,5 m): h = 0,5 di semua titik, Vc = 0,5·luas", g5.h.every((r) => r.every((v) => Math.abs(v - 0.5) < 1e-9)) && Math.abs(g5.Vc - 0.5 * 40 * 30) < 1e-9 && g5.zero.length === 0)
    const ex = { ...base, nx: 9, ny: 7, zg: gl.exampleGrid(), mode: "bal", Sx: -0.5, tTop: 0.15, tSurf: 0.2, mc: 1, mf: 1.5, use: 80 }, g6 = gl.earthwork(ex)
    truthy("galian elevasi seimbang: galian layak = kebutuhan timbunan, impor ≈ 0", g6.bal.ok && Math.abs(g6.Bu - g6.Bf) < 0.01 && g6.Bimp < 0.01 && g6.zero.length > 0)
    near("galian kurva angkut massa: ujung = Σ (galian·layak·(1 − susut) − timbunan) platform", g6.mass[g6.mass.length - 1][1], g6.Vc * 0.8 * 0.9 - g6.Vf, 1e-9)
    const gz = gl.fitGrid([[1, 2], [3, 4]], 3, 3)
    truthy("galian ubah ukuran grid: baris/kolom baru menyalin tepi terakhir", JSON.stringify(gz) === JSON.stringify([[1, 2, 2], [3, 4, 4], [3, 4, 4]]))
    const pg = mGl.parseGrid("x\ty\n100,5\t101\n99;98,5"), pb = mGl.parseGrid("1 2 3\n4 5")
    truthy("galian tempel Excel: tab/titik koma, koma desimal, baris teks dilewati; jumlah kolom beda → pesan", pg.nx === 2 && pg.ny === 2 && pg.rows[0][0] === 100.5 && pg.rows[1][1] === 98.5 && !!pb.err)
    const runGl = (o) => { const st = { ...mGl.defaults(), ...o }; mGl.form(st, () => {}); return mGl.run(st, mctx) }
    const oG = runGl({})
    truthy("modul galian: neraca, 5 gambar (peta, potongan, neraca, angkut massa, 3D), cek drainase OK", oG.tables[0].rows.length >= 12 && oG.drawings.length === 5 && oG.checks.find((c) => /Drainase|Drainage/.test(c.grp)).ok && oG.mto.items.length >= 4)
    const oF = runGl({ mode: "man", z0: 99.8, chkF: true, hfl: 100, fb: 0.5, Sx: 0, Sy: 0 })
    truthy("modul galian manual: FGL di bawah HFL + jagaan → cek banjir gagal; datar → cek kemiringan gagal", oF.checks.some((c) => /HFL/.test(c.item) && !c.ok) && oF.checks.some((c) => /√/.test(c.item) && !c.ok))
    let eG = ""; try { runGl({ dx: 0 }) } catch (e) { eG = e.message }
    truthy("modul galian: jarak grid 0 → pesan jelas", /dx/.test(eG))
  }

  // ---- dinding penahan tanah & tanggul tangki (dinding.js, tanggul.js, m_dinding.js, m_tanggul.js)
  {
    near("dinding Ka Rankine φ 30°, β 0 = 1/3", dw.kRankine(30, 0), 1 / 3, 1e-12)
    near("dinding Rankine timbunan miring = Coulomb δ = β, θ = 0 (φ 30°, β 10°)", dw.kRankine(30, 10), dw.kCoulomb(30, 10, 0, 10), 1e-9)
    near("dinding Kp Rankine φ 30° = 3", dw.kPassive(30), 3, 1e-12)
    near("dinding K0 Jaky φ 30° = 0,5", dw.kRest(30, 0), 0.5, 1e-12)
    near("dinding Mononobe–Okabe ψ = 0 → Coulomb (φ 35°, δ 17,5°)", dw.kMO(35, 17.5, 0, 0, 0).K, dw.kCoulomb(35, 17.5, 0, 0), 1e-9)
    near("dinding KAE φ 35°, δ 17,5°, kh 0,2 ≈ 0,380 (Kramer 1996)", dw.kMO(35, 17.5, 0, 0, dw.psiOf(0.2, 0)).K, 0.3797, 3e-3)
    truthy("dinding MO: φ − β − ψ < 0 → ditandai (tanpa solusi)", dw.kMO(30, 0, 0, 25, dw.psiOf(0.2, 0)).lim === true)
    const t1 = dw.thrust({ y0: 0, y1: 6, K: 1 / 3, c: 0, g: 18, gs: 18, q: 10, hw: -1 })
    truthy("dinding gaya tanah ½·Ka·γ·H² = 108 kN/m di H/3; beban merata Ka·q·H = 20 di H/2", Math.abs(t1.Ps - 108) < 0.05 && Math.abs(t1.ys - 2) < 0.01 && Math.abs(t1.Pq - 20) < 0.01 && Math.abs(t1.yq - 3) < 0.01)
    const t2 = dw.thrust({ y0: 0, y1: 6, K: 1 / 3, c: 0, g: 18, gs: 20, q: 0, hw: 2 })
    truthy("dinding muka air 2 m: Pw = ½·γw·hw², tanah memakai γ' di bawah MAT", Math.abs(t2.Pw - 0.5 * 9.81 * 4) < 0.02 && Math.abs(t2.Ps - (48 + 48 + 0.5 * (20 - 9.81) * 4 / 3)) < 0.1)
    const bp = dw.basePress(100, 1.0, 3)
    truthy("dinding tekanan dasar e = B/6: q maks = 2N/B, q min = 0", Math.abs(bp.qmax - 200 / 3) < 1e-9 && Math.abs(bp.qmin) < 1e-9)
    const bp2 = dw.basePress(100, 0.6, 3)
    truthy("dinding tekanan dasar e > B/6: segitiga q maks = 2N / (3·x̄)", Math.abs(bp2.qmax - 200 / 1.8) < 1e-9)
    const Il = { g: { type: "cant", H: 1.8, Hb: 1.8, Df: 0.6, B: 1.4, tb: 0.3, toe: 0.4, tt: 0.2, tbs: 0.2, hk: 0, bk: 0, keyAt: "stem" }, gc: 24,
      ret: { kind: "liquid", gL: 9.81, g: 18, gs: 19, yG: 0.6 }, fd: { mu: 0.5, ca: 0, gF: 18, phiF: 30, cF: 0, pass: false, pIgn: 0.5, pRed: 1, hwf: 0, qa: 150, fqaE: 1.33 }, seis: null,
      crit: { fsOT: 1.5, fsSL: 1.5, fsOTe: 1.5, fsSLe: 1.1, eS: 6, eE: 4 }, rc: { fc: 28, fy: 420, cover: 50, coverB: 75, sD: 13, bD: 13, hD: 10, man: "auto", Sd: 1 }, mas: null }
    const Rl = dw.analyzeWall(Il)
    near("tanggul beton: Mu batang = 1,4·γL·h³/6 (cairan sampai puncak, F1)", Rl.st.stem.Mu, 1.4 * 9.81 * 1.5 ** 3 / 6, 1e-3)
    let eW = ""; try { dw.analyzeWall({ ...Il, g: { ...Il.g, Hb: 2.2 } }) } catch (e) { eW = e.message }
    truthy("dinding: muka isi di atas puncak → pesan jelas", /puncak|top of/.test(eW))
    const runDw = (o) => runM(mDw, o)
    for (const [nm, o] of [["kantilever (otomatis)", {}], ["kantilever H 6 m + MAT + lereng", { Hr: 5, hw: 3, beta: 15, q: 15 }], ["gravitasi pasangan batu", { type: "grav" }], ["kantilever tanpa gempa", { khSrc: "off", Hr: 2 }]]) {
      const out = runDw(o), bad = out.checks.filter((c) => !c.ok && !c.info)
      truthy(`modul dinding ${nm}: semua pemeriksaan OK, ada gambar, tabel & MTO`, !bad.length && out.drawings.length >= 2 && out.tables.length >= 2 && out.mto.items.length >= 6, bad.map((c) => c.item).join("; "))
    }
    const oS = runDw({ dim: "man", B: 1.2, toe: 0.3 })
    truthy("modul dinding manual B terlalu kecil → stabilitas gagal", oS.checks.some((c) => /Stabilitas|Stability/.test(c.grp) && !c.ok))
    const oK = runDw({}), stK = oK.wall.st
    truthy("modul dinding: penulangan batang/tumit/kaki ≥ As min dan φMn ≥ Mu", ["stem", "heel", "toe"].every((k) => stK[k].bars.As >= stK[k].Amin - 1e-6 && stK[k].phiMn >= stK[k].Mu - 1e-6))
    // tanggul: tata letak, kapasitas, pindahan
    near("tanggul jarak tangki NFPA 30: ⅙(20 + 12) m", tg.spNfpa(20, 12), 32 / 6, 1e-12); near("tanggul jarak tangki minimum 0,9 m", tg.spNfpa(2, 2), 0.9, 1e-12)
    const s1 = { tanks: [{ id: "A", D: 10, Hs: 10, HL: 8, hp: 0 }], c: 2, spR: "nfpa", nr: 0, lay: "auto", basis: "nfpa", padX: 0, rain: 0, fb: 0, hMode: "auto" }
    const l1 = tg.layoutBund(s1), c1 = tg.capOf(l1, s1, 0)
    truthy("tanggul 1 tangki Ø10, jarak 2 m: dalam 14 × 14 m, h = V/(L·W)", l1.L === 14 && l1.W === 14 && Math.abs(c1.hReq - Math.PI / 4 * 100 * 8 / 196) < 1e-6)
    near("tanggul volume kotor lereng 1:1 (10 × 10, h 1) = frustum 121,33 m³", tg.capOf({ L: 10, W: 10, tanks: [{ id: "a", D: 1, HL: 1, hp: 0 }] }, s1, 1).gross(1), (100 + 144 + 120) / 3, 1e-9)
    const s2 = { ...s1, tanks: [{ id: "A", D: 10, Hs: 10, HL: 10, hp: 0.5 }, { id: "B", D: 8, Hs: 8, HL: 5, hp: 0.5 }], padX: 0.5 }
    const c2 = tg.capOf(tg.layoutBund(s2), s2, 0)
    near("tanggul pindahan h 1,5: pad semua tangki + tangki lain di atas pad (bukan terbesar)", c2.disp(1.5), Math.PI / 4 * (121 * 0.5 + 81 * 0.5 + 64 * 1.0), 1e-9)
    near("tanggul 110 % tangki terbesar", tg.capOf(tg.layoutBund(s2), { ...s2, basis: "p110" }, 0).Vreq, 1.1 * Math.PI / 4 * 100 * 10, 1e-9)
    const lay3 = { L: 30, W: 20 }, ed = tg.earthDike(lay3, 2, { m: 1.5, mo: 2, cw: 1 })
    truthy("tanggul tanah: luas penampang H·(b + (m + mo)·H/2) = 9 m², kaki luar = L + 2·(m·H + b + mo·H)", Math.abs(ed.A - 9) < 1e-9 && Math.abs(ed.Lout - (30 + 2 * 8)) < 1e-9)
    let eT = ""; try { tg.layoutBund({ ...s1, tanks: [] }) } catch (e) { eT = e.message }
    truthy("tanggul tanpa tangki → pesan jelas", /tangki|tank/.test(eT))
    for (const [nm, o] of [["tanah", {}], ["beton kantilever", { wt: "conc", type: "cant" }], ["pasangan batu", { wt: "mas", type: "grav", mat: "mas" }]]) {
      const out = runM(mTg, o), bad = out.checks.filter((c) => !c.ok && !c.info)
      truthy(`modul tanggul ${nm}: semua pemeriksaan OK, kapasitas bersih ≥ perlu, gambar & MTO`, !bad.length && out.drawings.length >= 4 && out.mto.items.length >= 4 && out.kv.length >= 4, bad.map((c) => c.item).join("; "))
    }
    const oM = runM(mTg, { lay: "man", Lm: 30, Wm: 15 })
    truthy("modul tanggul L × W manual terlalu kecil → cek tata letak gagal", oM.checks.some((c) => /Panjang dalam|Inside length/.test(c.item) && !c.ok))
    const oH = runM(mTg, { hMode: "man", Hw: 0.8 })
    truthy("modul tanggul tinggi manual terlalu rendah → kapasitas gagal", oH.checks.some((c) => /Kapasitas tampung|Net containment/.test(c.item) && !c.ok))
    const bC = mTg.solveBund({ ...mTg.defaults(), wt: "conc", type: "cant" }, mctx)
    near("tanggul beton ACI 350 Sd = 0,9·fy/(1,4·138) (paparan normal)", bC.Sd, 0.9 * 420 / (1.4 * 138), 1e-9)
  }

  // ---- jalan & perkerasan (jalan.js + m_jalan.js): ESAL pangkat 4, AASHTO 1993 lentur & kaku, metode CBR kerikil
  {
    near("jalan LEF sumbu standar STRT 5,4 t = 1", jl.lef("STRT", 5.4 * jl.G0), 1, 1e-12)
    near("jalan LEF dua kali beban standar STRG = 2⁴", jl.lef("STRG", 2 * jl.STD.STRG), 16, 1e-12)
    truthy("jalan LEF jenis sumbu kosong / beban 0 = 0", jl.lef("", 100) === 0 && jl.lef("STRT", 0) === 0)
    near("jalan ZR keandalan 90 % (AASHTO Tabel 4.1)", jl.zr(90), -1.282, 1e-12)
    const t0 = jl.traffic([{ id: "T", adt: 100, ax: [["STRG", jl.STD.STRG]] }], { n: 20, i: 0, DD: 0.5, DL: 1 })
    near("jalan W18 tanpa pertumbuhan: 100 kend × 1 ESAL × 365 × 0,5 × 20 th", t0.W18, 365000, 1e-9)
    const t1 = jl.traffic([{ id: "T", adt: 100, ax: [["STRG", jl.STD.STRG]] }], { n: 20, i: 4, DD: 0.5, DL: 1 })
    near("jalan faktor pertumbuhan ((1,04)²⁰ − 1)/0,04", t1.Rg, (1.04 ** 20 - 1) / 0.04, 1e-12)
    const sn = jl.snReq(5e6, jl.zr(95), 0.35, 1.9, 5000)
    truthy("jalan AASHTO 1993 contoh nomogram lentur (W18 5·10⁶, R 95 %, S0 0,35, MR 5000 psi, ΔPSI 1,9): SN ≈ 5,0", sn > 4.9 && sn < 5.05)
    near("jalan persamaan lentur kembali ke log W18 pada SN hasil", jl.logW18flex(sn, jl.zr(95), 0.35, 1.9, 5000), Math.log10(5e6), 1e-6)
    const din = jl.dReq(5.1e6, jl.zr(95), 0.29, 1.7, 2.5, 650, 1, 3.2, 5e6, 72)
    truthy("jalan AASHTO 1993 contoh nomogram kaku (k 72 pci, Ec 5·10⁶, Sc 650, J 3,2, Cd 1, ΔPSI 1,7, R 95 %, S0 0,29, W18 5,1·10⁶): D ≈ 10 in", din > 9.5 && din < 10.2)
    const fx = { W18: 1e6, R: 90, S0: 0.45, p0: 4.2, pt: 2, cbr: 5, a1: 0.4, a2: 0.14, a3: 0.11, m2: 1, m3: 1 }, fa = jl.flexDesign(fx)
    truthy("jalan lentur otomatis: SNp ≥ SN3, sn1 ≥ SN1, sn1 + sn2 ≥ SN2; aspal kelipatan 10 mm, agregat kelipatan 50 mm", fa.SNp >= fa.SN3 && fa.sn1 >= fa.SN1 && fa.sn1 + fa.sn2 >= fa.SN2 && fa.D1 % 10 === 0 && fa.D2 % 50 === 0 && fa.D3 % 50 === 0 && fa.D1 >= fa.mn.ac)
    const fm = jl.flexDesign({ ...fx, man: true, D1: 50, D2: 100, D3: 0 })
    truthy("jalan lentur manual tipis (50/100/0 mm): SN terpasang < SN perlu", fm.SNp < fm.SN3 && Math.abs(fm.SNp - (0.4 * 50 + 0.14 * 100) / 25.4) < 1e-12)
    const rg = (o) => jl.rigidDesign({ W18: 1e6, R: 90, S0: 0.35, p0: 4.5, pt: 2, cbr: 5, kMode: "cbr", fc: 30, Sc: 4.5, J: 3.2, Cd: 1, Ljt: 4, wl: 3.5, ...o })
    const r1 = rg({}), r2 = rg({ man: true, D: 300 }), r3 = rg({ kMode: "man", k: 80 })
    truthy("jalan kaku: D ≥ 150 mm kelipatan 10, dowel ≥ D/8 dari {25, 32, 38}, Lmax = min(24·D, 4,5 m)", r1.D >= 150 && r1.D % 10 === 0 && r1.D >= r1.Dreq && r1.dowel.d >= r1.D / 8 && r2.dowel.d === 38 && Math.abs(r1.Lmax - Math.min(0.024 * r1.D, 4.5)) < 1e-12 && r2.Lmax === 4.5)
    truthy("jalan kaku: k lebih besar → D perlu lebih kecil; k CBR 5 ≈ 39 MPa/m", r3.Dreq < r1.Dreq && Math.abs(jl.kOfCbr(5) - (2.55 + 52.5 * Math.log10(5))) < 1e-12 && r1.k > 38 && r1.k < 40)
    const gv = jl.gravelDesign({ W18: 8e5, P: 40, p: 550, cbr: 5, cbrSb: 20 })
    truthy("jalan kerikil: tebal terpasang ≥ perlu, lapis aus ≥ 150 mm & ≥ perlu di atas timbunan pilihan, kelipatan 50 mm", gv.Tp >= gv.Ttot && gv.Twc >= Math.max(150, gv.Twr) && gv.Twc % 50 === 0 && gv.Tsb % 50 === 0)
    truthy("jalan metode CBR: CBR naik → tebal turun; CBR sangat tinggi → 0", jl.cbrThick(1e6, 40, 550, 10) < jl.cbrThick(1e6, 40, 550, 5) && jl.cbrThick(1e6, 40, 550, 1000) === 0)
    const runJl = (o) => { const st = { ...mJl.defaults(), ...o }; mJl.form(st, () => {}); return mJl.run(st, mctx) }
    const oL = runJl({}), oK = runJl({ pv: "rigid" }), oV = runJl({ pv: "gravel", cf: 4 })
    truthy("modul jalan lentur bawaan: semua cek lolos (CBR 5 % = info), 4 gambar, tabel ESAL dulu", oL.checks.every((c) => c.ok || c.info) && oL.drawings.length === 4 && /ESAL/.test(oL.tables[0].title) && oL.mto.items.length >= 4)
    truthy("modul jalan kaku bawaan: semua cek lolos, 5 gambar (denah sambungan), nomor gambar urut", oK.checks.every((c) => c.ok || c.info) && oK.drawings.length === 5 && oK.drawings.every((d, i) => new RegExp(`(Gambar|Figure) ${i + 1} `).test(d.cap)))
    truthy("modul jalan kerikil (kemiringan 4 %): semua cek lolos", oV.checks.every((c) => c.ok || c.info) && oV.drawings.length === 4)
    const oT = runJl({ manF: true, D1: 50, D2: 100, D3: 0 })
    truthy("modul jalan lentur manual tipis: cek SN gagal", oT.checks.some((c) => /SN/.test(c.item) && !c.ok))
    const stG = { ...mJl.defaults() }, fPv = mJl.form(stG, () => {}).flatMap((x) => x.fields).find((f) => f.k === "pv")
    fPv.on(stG, "gravel")
    truthy("modul jalan: pilih kerikil → kemiringan lajur dinaikkan ke 4 %, bahu ≥ lajur", stG.cf === 4 && stG.cs >= 4)
    truthy("modul jalan: bagian formulir hanya untuk jenis terpilih", mJl.form({ ...mJl.defaults(), pv: "rigid" }, () => {}).some((x) => x.id === "rigid") && !mJl.form({ ...mJl.defaults(), pv: "rigid" }, () => {}).some((x) => x.id === "flex"))
    let eJ = ""; try { runJl({ veh: [{ id: "x", adt: 0, a1: "STRT", p1: 50 }] }) } catch (e) { eJ = e.message }
    truthy("modul jalan: tanpa kendaraan berbeban → pesan jelas", /kendaraan|vehicle/i.test(eJ))
  }

  // ---- persyaratan RTS (rtsreq.js): nilai yang ditetapkan di tab RTS → pemeriksaan "Persyaratan RTS" + terapkan di semua modul
  {
    const J = (x) => JSON.stringify(x)
    truthy("RTS Fy dari nama mutu: A992 345, A36 250, A572 Gr50 345, A252 Gr3 310, X52 359, BJ 41 250, A500 C 317, SS400 245, beton → null",
      J(["ASTM A992", "ASTM A36", "ASTM A572 Grade 50", "ASTM A252 Grade 3", "API 5L X52", "BJ 41", "ASTM A500 Grade C", "JIS SS400", "Concrete 28 MPa"].map(rq.gradeFy)) === J([345, 250, 345, 310, 359, 250, 317, 245, null]))
    truthy("RTS elektroda: E70XX & E7018 → 483 MPa, E60XX → 414 MPa", rq.weldMPa("AWS E70XX") === 483 && rq.weldMPa("E7018") === 483 && rq.weldMPa("E60XX") === 414 && rq.weldMPa("A325") === null)
    truthy("RTS baut angkur: F1554 Gr 36/55, A307, 8.8 dikenali", J(["ASTM F1554 Grade 36", "ASTM F1554 Gr. 55", "ASTM A307", "ISO 898 class 8.8", "A615"].map(rq.anchorKey)) === J(["F1554_36", "F1554_55", "A307", "ISO88", null]))
    const pins = { fc: { txt: "28 MPa", num: 28, src: "RTS-X Rev.0 · §5.2" }, fy: { txt: "BJTS 420", num: 420 }, cover: { txt: "75 mm", num: 75 }, bolt: { txt: "ASTM F1554 Grade 36" } }
    const sv = { ...mVessel.defaults(), fdType: "shallow", fc: 25, fy: 420, cover: 50, bg: "A307" }
    const rv = rq.reqRows("vessel", sv, null, null, pins), by = (id) => rv.find((r) => r.pid === id)
    truthy("RTS vessel: fc' 25 < 28 gagal, fy 420 ≤ 420 lolos, selimut 50 < 75 gagal, angkur A307 ≠ F1554 gagal",
      by("fc").ok === false && by("fc").lim === 28 && by("fy").ok === true && by("cover").ok === false && by("bolt").ok === false && by("bolt").cmp === "spec" && by("fc").src === "RTS-X Rev.0 · §5.2")
    const cv = rq.rtsChecks(rv)
    truthy("RTS pemeriksaan: grup Persyaratan RTS, jenis none, fc' UR = 28/25, angkur bool", cv.every((c) => c.rts && c.kind === "none" && /RTS/.test(c.grp)) && Math.abs(cv[0].ur - 28 / 25) < 1e-9 && !cv[0].ok && cv.find((c) => c.mode === "bool" && !c.ok))
    truthy("RTS: pemeriksaan sesuai tidak menjadi 'menentukan'; yang tidak sesuai tetap", core.govern([{ ur: 0.5, ok: true }, { ur: 0.9, ok: true, rts: true }]).ur === 0.5 && core.govern([{ ur: 0.5, ok: true }, { ur: 1.12, ok: false, rts: true }]).ur === 1.12)
    const s2 = { ...sv }, ch = rq.applyRows(rq.reqRows("vessel", s2, null, null, pins), { st: s2, P: {}, site: {} })
    truthy("RTS terapkan: fc' → 28, selimut → 75, angkur → F1554 Gr 36, fy tetap; 3 perubahan", s2.fc === 28 && s2.cover === 75 && s2.bg === "F1554_36" && s2.fy === 420 && ch.length === 3)
    const s3 = { ...sv, fy: 420 }, r3 = rq.reqRows("vessel", s3, null, null, { fy: { txt: "BJTP 280", num: 280 } })
    truthy("RTS fy: desain 420 > RTS 280 → tidak sesuai (mutu lebih tinggi dari spesifikasi)", r3[0].ok === false && r3[0].cmp === "max")
    const sr = { ...mRk.defaults(), grade: "A572" }, rr = rq.reqRows("rangka", sr, null, null, { steel: { txt: "ASTM A36" } })
    rq.applyRows(rr, { st: sr })
    truthy("RTS baja rangka: A572 (345) > A36 (250) → gagal, diterapkan → A36", rr[0].ok === false && rr[0].lim === 250 && sr.grade === "A36")
    const stg = { ...mTiang.defaults() }, rt = rq.reqRows("tiang", stg, null, null, { pile: { txt: "ASTM A252 Grade 2" } }); rq.applyRows(rt, { st: stg })
    truthy("RTS tiang baja: A252 Gr3 (310) > Gr2 (241) → gagal, diterapkan → A252_2 & Fy 241", rt[0].ok === false && stg.grade === "A252_2" && stg.Fy === 241)
    const P = { settle: { allow: 50, allowDeep: 25 }, bear: { FS: 2.5 }, pile: { fsC: 2.5 } }
    const rs = rq.reqRows("vessel", { ...sv, sAllow: 0, qaSrc: "soil" }, { fdType: "shallow", settleCase: { allow: 50, kind: "shallow" } }, { bear: P.bear, pile: P.pile }, { settle: { txt: "25 mm", num: 25 }, fs: { txt: "3.0", num: 3 } })
    rq.applyRows(rs, { st: {}, P, site: {} })
    truthy("RTS proyek: penurunan izin 50 > 25 & FS 2,5 < 3 → gagal; diterapkan ke kriteria proyek & tab Tanah", rs.length === 2 && rs.every((r) => r.ok === false && r.tgt === "proj") && P.settle.allow === 25 && P.bear.FS === 3)
    const rw = rq.reqRows("trafo", { ...mTrafo.defaults() }, null, { wind: { V: 30 } }, { wind: { txt: "36 m/s", num: 36 } }), site = { V: 30 }
    rq.applyRows(rw, { st: {}, P: {}, site })
    truthy("RTS angin: V proyek 30 < 36 → gagal, diterapkan ke data lokasi", rw[0].ok === false && rw[0].tgt === "site" && site.V === 36)
    const dOut = mDr.run(mDr.defaults(), null), rd = rq.reqRows("drainase", mDr.defaults(), dOut, null, { vmin: { txt: "0.6 m/s", num: 0.6 }, vmax: { txt: "3 m/s", num: 3 }, freeboard: { txt: "150 mm", num: 150 } })
    truthy("RTS drainase: kriteria V min + V terkecil + V terbesar + jagaan; V aktual tidak bisa diterapkan", rd.filter((r) => r.pid === "vmin").length === 2 && rd.filter((r) => r.pid === "vmax" && r.tgt === "res" && !r.apply).length === 1 && rd.some((r) => r.pid === "freeboard"))
    const sg = { ...mGl.defaults() }, sj = { ...mJl.defaults() }
    truthy("RTS awal modul baru: pemadatan galian 95 → 98 %, jalan 100 % tetap", rq.seedModule("galian", sg, { compact: { txt: "98 %", num: 98 } }) === 1 && sg.comp === 98 && rq.seedModule("jalan", sj, { compact: { txt: "98 %", num: 98 } }) === 0 && sj.comp === 100)
    truthy("RTS tanpa nilai ditetapkan → tidak ada baris", rq.reqRows("vessel", sv, null, null, {}).length === 0 && !rq.hasPins({ xx: { txt: "1" } }))
    const om = mVessel.run({ ...sv, rbAuto: { bx: { db: 16, s: 275 }, by: { db: 16, s: 275 }, tx: { db: 16, s: 450 }, ty: null } }, mctx)
    truthy("RTS modul: limOf teks manual tak terbaca → info 'periksa manual'", rq.rtsChecks(rq.reqRows("vessel", sv, om, mctx, { cover: { txt: "sesuai gambar" } })).every((c) => c.info))
  }
  // ---- model 3D (view3d.js + model3d.js + gedung_3d.js): mesin proyeksi & gambar 3D tiap modul
  {
    const Pp = { conc: "#bbbbbb", concL: "#dddddd", concD: "#888888", liq: "#3366aa", machine: "#445566", machine2: "#334455", acc: "#cc8833", bad: "#cc3333", ok: "#33aa55", reb: "#aa3333", ink: "#111111", mut: "#666666", bg: "#ffffff" }
    const S0 = new v3.Scene(); S0.box(-1, -1, -0.5, 3, 1, 0.5, "conc")
    truthy("3D: kotak mendatar yang menembus muka tanah dipotong di z = 0 (bawah tanah & atas tanah terpisah)", S0.F.length > 0 && S0.F.every((f) => f.p.every((q) => q[2] <= 1e-9) || f.p.every((q) => q[2] >= -1e-9)))
    const S1 = new v3.Scene(); S1.cyl([0, 0, 0], [0, 0, 1], 5, "conc", { n: 24 }); const S2 = new v3.Scene(); S2.cyl([0, 0, 0], [0, 0, 1], 0.5, "conc", { n: 24 })
    truthy("3D: tutup lingkaran besar dibagi sektor/cincin, kecil tetap satu poligon", S1.F.length > 24 + 2 * 24 && S2.F.length === 24 + 2)
    const S3 = new v3.Scene(); S3.cyl([0, 0, 0], [0, 0, -3], 0.2, "steel", { n: 12, seg: 99, cap0: false })
    truthy("3D: cap0 = false menghilangkan tutup awal (kepala tiang di dalam pile cap)", S3.F.length === 12 + 1)
    const S4 = new v3.Scene(); S4.box(-1, -1, -1, 1, 1, 1, "conc"); S4.plane(-3, -3, 3, 3, 0, "grass"); S4.veil = [-3, -3, 3, 3, "soil", 0.3]
    const dl = v3.project(S4, { yaw: 35, pitch: 27 }, 800, 500, Pp, {})
    truthy("3D: urutan gambar lapis bawah tanah → selubung tanah → atas tanah, kedalaman menurun dalam lapis", dl.items.every((it, i, a) => !i || a[i - 1].ly < it.ly || (a[i - 1].ly === it.ly && a[i - 1].d >= it.d - 1e-9)) && dl.items.some((it) => it.ly === 1))
    const views = v3.VIEWS()
    truthy("3D: 5 arah pandang (3D, depan, samping, belakang, atas)", views.length === 5 && views.map((v) => v.id).join() === "iso,front,right,back,top")
    // tiap modul: ada gambar 3D bertab, SVG cetak berisi poligon & judul, label komponen ada
    const mods = [["vessel", mVessel, {}], ["trafo", mTrafo, {}], ["tangki", mTangki, {}], ["dinamis", mDinamis, {}], ["tiang", mTiang, {}], ["pole", mPole, {}], ["pipe support", mPs, {}], ["gedung", mGd, {}],
      ["tangki pelat + tiang", mTangki, { fdType: "deep" }], ["vessel separator", mVessel, { preset: "sep", kind: "h", D: 1.8, Ltt: 6, Ls: 3.6, hc: 1.4, bx: 0.5, by: 1.6, fType: "comb", B: 6, Lf: 2.6 }],
      ["pipe support kaki tiang", mPs, { fdn: "pile" }], ["pole Type C", mPole, po.applyPreset({ ...mPole.defaults() }, "C")], ["sambungan pelat dasar", mSb, {}], ["rangka pipe rack", mRk, {}],
      ["angin gedung", mAn, { type: "bld" }], ["angin cerobong", mAn, {}], ["angin rak pipa", mAn, { type: "rack" }], ["angin peralatan", mAn, { type: "equip" }], ["angin papan", mAn, { type: "sign" }], ["galian timbunan", mGl, {}], ["jalan lentur", mJl, {}], ["jalan kaku", mJl, { pv: "rigid" }], ["jalan kerikil", mJl, { pv: "gravel", cf: 4 }], ["dinding kantilever", mDw, {}], ["dinding gravitasi", mDw, { type: "grav" }], ["tanggul tanah", mTg, {}], ["tanggul beton", mTg, { wt: "conc", type: "cant" }]]
    for (const [nm, M, o] of mods) {
      const out = runM(M, o), d3 = out.drawings.filter((d) => d.d3)
      const svg = d3.length ? d3[0].make("print") : null, nPoly = svg ? svg.querySelectorAll("polygon").length : 0
      truthy(`3D modul ${nm}: gambar 3D bertab + SVG cetak (${nPoly} muka) dengan judul & label`, d3.length >= 1 && d3.every((d) => d.tab && /3D/.test(d.cap)) && nPoly > 40 && /\S/.test(svg.querySelector("text").textContent) && svg.querySelectorAll("rect").length >= 2)
    }
    const dOut = mDr.run(mDr.defaults(), null), dS = m3.drain3d(dOut.res, { tl: 0.15 })
    truthy("3D drainase: saluran gagal diwarnai merah, lainnya air biru; label per ruas", dS.F.some((f) => f.m === "bad") && dS.F.some((f) => f.m === "water") && dOut.res.rows.every((r) => dS.Tx.some((t) => t.t.startsWith(r.s.id + " "))))
    const pC3 = m3.pole3d(po.applyPreset({ ...mPole.defaults() }, "C"), { Lp: 12, layers: [{ h: 30, type: "sand", phi: 32 }], gwt: 2 })
    truthy("3D pole Type C: 2 cross-arm + 2 guy dengan angkur", pC3.Tx.some((t) => /^2 cross-arm/.test(t.t)) && pC3.Ln.filter((l) => l.m === "steel" && l.w === 1.8).length === 2)
    const tk3 = runM(mTangki, { fdType: "deep" }).drawings.find((d) => d.d3)
    const sgs = [4.88, 7.32, 9.76, 12.2, 14.63].map((h) => m3.stairGeom(h, 6))
    truthy("tangga putar tangki (API 650 Tabel 5.19): naik ≤ 200 mm, injak 250 mm, sudut 35–40° (≤ 50°), 2·naik + injak 610–660 mm", sgs.every((g) => g.hR <= 0.2 + 1e-9 && g.run === 0.25 && g.deg >= 35 && g.deg <= 40 && g.blondel >= 0.61 && g.blondel <= 0.66 && g.rO - g.rI >= 0.71))
    const tkS = m3.tank3d({ ...mTangki.defaults(), z0: 0.3 }, { type: "ring", T: { hr: 0.8 } })
    truthy("3D tangki: label tangga menyebut sudut & naik/injak, ada bordes atas", tkS.Tx.some((t) => /3\d°.*250 mm/.test(t.t)) && tkS.F.filter((f) => f.g === "acc").length > 100)
    const gbS = m3.vessel3d({ ...mVessel.defaults() }, { res: [] }), has = (sc, re) => sc.Tx.some((t) => re.test(t.t))
    truthy("3D gas boot: cangkang dicat, skirt dengan bukaan akses, pipa inlet gooseneck, ven gas, outlet cairan, platform baca level + gelas penduga + tangga monyet",
      gbS.F.some((f) => f.m === "paint") && [/Skirt h 1[.,]50 m/, /inlet/, /Ven gas|Gas vent/, /wash tank/, /(Platform baca level|Level-reading platform) \+2[.,]40/, /Gelas penduga|Level gauge/, /^(Tangga monyet|Fixed ladder)$/].every((re) => has(gbS, re)))
    truthy("3D gas boot: tanpa platform atas, bordes istirahat, atau kurungan (lantai +2,40 < 6,1 m)", ![/Platform atas|Top platform/, /istirahat|Rest/, /berkurungan|Caged/].some((re) => has(gbS, re)))
    const gbHi = m3.vessel3d({ ...mVessel.defaults(), H: 14, zpl: 7.5 }, { res: [] }), gb0 = m3.vessel3d({ ...mVessel.defaults(), zpl: 0 }, { res: [] })
    truthy("3D gas boot: platform +7,5 m (> 6,1 m) → tangga berkurungan; zpl = 0 → tanpa platform & tangga", has(gbHi, /berkurungan|Caged/) && !has(gb0, /Platform baca|Level-reading|Tangga monyet|Fixed ladder|Caged/))
    const gbK = m3.vessel3d({ ...mVessel.defaults(), hsk: 0.6 }, { res: [] }), zMin = (sc) => Math.min(...sc.F.filter((f) => f.m === "paint").flatMap((f) => f.p.map((p) => p[2])))
    truthy("3D gas boot: skirt pendek (0,6 m) tanpa bukaan akses; cat skirt mulai di base ring (puncak pedestal + 0,03)", !has(gbK, /bukaan akses|access opening/) && Math.abs(zMin(gbS) - (mVessel.defaults().t + mVessel.defaults().hp - mVessel.defaults().Df + 0.03)) < 1e-9)
    truthy("preset gas boot & IAR: puncak pedestal di atas muka tanah", ["gasboot", "iar"].every((k) => { const d = { ...mVessel.defaults(), ...PRESETS_V[k] }; return d.t + d.hp - d.Df > 0.15 }))
    const iar3 = m3.vessel3d({ ...mVessel.defaults(), ...PRESETS_V.iar, preset: "iar" }, { res: [] })
    truthy("Instrument Air Receiver: tidak dicat merah, tanpa gelas penduga level & tanpa platform", !iar3.F.some((f) => f.m === "paint") && !has(iar3, /Gelas penduga|Level gauge|Platform|Tangga|ladder/))
    truthy("3D tangki: mode tampak & isi cairan; mode cairan menampilkan grup liq", (() => { const sc = m3.tank3d({ ...mTangki.defaults(), z0: 0.3 }, { type: "ring", T: { hr: 0.8 } }); return sc.modes.length === 2 && sc.modes[1].show.includes("liq") && !sc.modes[0].show.includes("liq") && sc.F.some((f) => f.g === "liq") })() && !!tk3)
  }

  // ---- narasi suara: nama berkas rekaman = FNV-1a 32-bit dari kalimat (sama di aplikasi & tools/tts_elevenlabs.mjs)
  truthy("FNV-1a: '' → 811c9dc5, 'a' → e40c292c, 'foobar' → bf9cf968", hashText("") === "811c9dc5" && hashText("a") === "e40c292c" && hashText("foobar") === "bf9cf968")
  truthy("hash mengabaikan spasi berlebih", hashText("  Rig   mengebor ") === hashText("Rig mengebor"))
  truthy("pemecah kalimat mempertahankan angka desimal", JSON.stringify(sentences("Satu dua. Tiga 0,5 m. Empat")) === JSON.stringify(["Satu dua.", "Tiga 0,5 m.", "Empat"]))
  const stx = stageTexts({ name: "Sumur", fn: "Fungsi.", story: "A b. C d.", steps: ["x", "y"] })
  truthy("teks tahap: judul + kalimat cerita + langkah bernomor", JSON.stringify(stx) === JSON.stringify(["Sumur. Fungsi.", "A b.", "C d.", "1. x", "2. y"]))
}
