// GRAFIKA V REELU – žádné krabice s textem. Každý druh něco ukáže: kudy cesta vedla, jak dlouho to trvalo, kolik toho bylo, kdo vyhrál.
// Kreslí se do horní části obrazu (180–1010), pod ní zůstávají titulky. Mapa: Natural Earth (volné dílo), souřadnice měst: Wikipedie.
(() => {
"use strict";

const W = 1080, L = 84, CERVENA = "#ff2f37";
const PISMO = (v, vaha = 900) => `${vaha} ${Math.round(v)}px "Montserrat", "Arial Black", sans-serif`;
const orez = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ven = (k) => 1 - (1 - orez(k)) ** 3;
const obe = (k) => { k = orez(k); return k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; };
const skok = (k) => { k = orez(k); const c = 1.4; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };
const vejde = (ctx, text, max, v, vaha = 900) => { ctx.font = PISMO(100, vaha); const s = ctx.measureText(text).width; v = Math.min(v, s ? (max / s) * 100 : v); ctx.font = PISMO(v, vaha); return Math.round(v); };
const cislo = (h) => { const m = /^(\D*)(\d[\d \u00a0.]*(?:,\d+)?)(.*)$/.exec(String(h ?? "")); if (!m) return null; const n = +m[2].replace(/[ \u00a0.]/g, "").replace(",", "."); return Number.isFinite(n) ? { pred: m[1], n, za: m[3], des: (m[2].split(",")[1] || "").length } : null; };
const jeRok = (c) => !!c && !c.za.trim() && !c.des && c.n >= 1850 && c.n <= 2050;
const JEDNOTKA = /^(gól|bran|asist|bod|zápas|divák|minut|hodin|kilomet|km|met|hráč|dolar|korun|let|rok|sez[oó]n|start|trestn|titul|pohár|medail|střel|zákrok|vítěz|proh|výh)/iu;
const rokR = (r, c) => jeRok(c) && !JEDNOTKA.test(String(r?.popisek || "").trim()); // „1998 zlato v Naganu“ je rok, „1921 bodů“ je počet
const formatuj = (n) => Math.round(n).toLocaleString("cs-CZ").replace(/\s/g, "\u00a0");

// ------------------------------------------------------- společné kusy --

// ztmaví horní část záběru, video pod grafikou běží dál
function ztmav(ctx, a, sila = 0.82) { const g = ctx.createLinearGradient(0, 0, 0, 1420); g.addColorStop(0, `rgba(6,7,10,${sila})`); g.addColorStop(0.6, `rgba(6,7,10,${sila})`); g.addColorStop(0.8, `rgba(6,7,10,${sila * 0.5})`); g.addColorStop(1, "rgba(6,7,10,0)"); ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, 0, W, 1420); ctx.restore(); }
function popis(ctx, text, x, y, max, v, d, { barva = "#fff", vaha = 900, zarovnat = "left" } = {}) {
  const e = ven(d / 0.26); if (e <= 0 || !text) return; ctx.save(); ctx.globalAlpha *= e; ctx.textAlign = zarovnat; ctx.fillStyle = barva; vejde(ctx, text, max, v, vaha); ctx.fillText(text, x, y + (1 - e) * 26); ctx.restore();
}
const linka = (ctx, x, y, w, d, v = 10) => { const e = ven(d / 0.45); if (e > 0) { ctx.fillStyle = CERVENA; ctx.fillRect(x, y, w * e, v); } };
// Mechanické počítadlo: číslice se otáčejí jako na tachometru. hodnota může být mezi dvěma čísly.
const sirkaCislic = (ctx, cil, pred = "", za = "") => ctx.measureText(pred).width + [...cil].reduce((s, q) => s + ctx.measureText(q).width, 0) + ctx.measureText(za).width;
function cislice(ctx, hodnota, x, y, v, { cil = formatuj(hodnota), barva = "#fff", pred = "", za = "" } = {}) {
  ctx.save(); ctx.textAlign = "left"; ctx.fillStyle = barva; ctx.textBaseline = "alphabetic"; const n0 = ctx.measureText("0").width, ciln = +cil.replace(/\D/g, ""), klid = orez(1 - Math.abs(ciln - hodnota) / Math.max(1, ciln * 0.12)), vys = v; // za otáčení mají číslice stejnou šířku, v klidu svou vlastní
  if (pred) { ctx.fillText(pred, x, y); x += ctx.measureText(pred).width; }
  let rad = [...cil].filter((q) => /\d/.test(q)).length;
  for (const q of cil) {
    if (!/\d/.test(q)) { ctx.fillText(q, x, y); x += ctx.measureText(q).width; continue; }
    rad--; const w0 = n0 + (ctx.measureText(q).width - n0) * klid, m = 10 ** rad, a = Math.floor(hodnota / m) % 10, zb = rad ? orez((hodnota % m) - (m - 1)) : hodnota % 1, z = hodnota < m && rad ? null : a; // nuly na začátku se neukazují
    ctx.save(); ctx.beginPath(); ctx.rect(x - v * 0.05, y - v * 0.78, w0 + v * 0.1, v * 0.85); ctx.clip();
    const kresli = (c, yy) => ctx.fillText(String(c), x + (w0 - ctx.measureText(String(c)).width) / 2, yy);
    if (z != null) kresli(z, y - zb * vys); if (zb > 0.001) kresli((a + 1) % 10, y + (1 - zb) * vys);
    ctx.restore(); x += w0;
  }
  if (za) ctx.fillText(za, x, y); ctx.restore(); return x;
}
// ------------------------------------------------------------- čísla --

const DRUHY = [["hodiny", /^hodin/iu, 72], ["minuty", /^minut/iu, 60], ["pohar", /^(titul|pohár|cup|stanley|medail|troféj|trofej|prvenstv)/iu, 40], ["puk", /^(gól|branek|brank|asistenc|bod|tref|zásah)/iu, 120], ["dres", /^(zápas|hráč|utkán|start)/iu, 120], ["roky", /^(let|rok|sezon|sezón)/iu, 30]];
// podle jednotky se vybere obraz, který číslo opravdu ukáže; jinak zůstane velké počítadlo
function druhCisla(r) {
  const c = cislo(r?.hodnota); if (!c || c.des || c.n < 2 || c.pred.trim() || c.za.trim()) return "velke";
  const s = String(r.popisek || "").trim().split(/\s+/); if (/^trestn/iu.test(s[0])) return "velke";
  for (const [d, re, max] of DRUHY) if (s.slice(0, 2).some((x) => re.test(x)) && c.n <= max) return d; return "velke";
}
function kresliZnak(ctx, druh, x, y, v, barva) {
  ctx.save(); ctx.translate(x, y); ctx.scale(v / 100, v / 100); ctx.fillStyle = barva; ctx.beginPath();
  if (druh === "puk") { ctx.ellipse(0, 14, 46, 21, 0, 0, Math.PI); ctx.lineTo(-46, -10); ctx.lineTo(46, -10); ctx.closePath(); ctx.globalAlpha *= 0.62; ctx.fill(); ctx.globalAlpha /= 0.62; ctx.beginPath(); ctx.ellipse(0, -10, 46, 21, 0, 0, 7); ctx.fill(); }
  else if (druh === "pohar") { ctx.moveTo(-27, -44); ctx.lineTo(27, -44); ctx.bezierCurveTo(27, -8, 18, 6, 7, 10); ctx.lineTo(7, 26); ctx.lineTo(24, 32); ctx.lineTo(24, 44); ctx.lineTo(-24, 44); ctx.lineTo(-24, 32); ctx.lineTo(-7, 26); ctx.lineTo(-7, 10); ctx.bezierCurveTo(-18, 6, -27, -8, -27, -44); ctx.fill(); ctx.strokeStyle = barva; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(-29, -22, 13, 1.2, 4.9); ctx.stroke(); ctx.beginPath(); ctx.arc(29, -22, 13, -1.76, 1.94); ctx.stroke(); }
  else { ctx.moveTo(-14, -42); ctx.quadraticCurveTo(0, -30, 14, -42); ctx.lineTo(30, -36); ctx.lineTo(48, 6); ctx.lineTo(30, 14); ctx.lineTo(25, 2); ctx.lineTo(25, 44); ctx.lineTo(-25, 44); ctx.lineTo(-25, 2); ctx.lineTo(-30, 14); ctx.lineTo(-48, 6); ctx.lineTo(-30, -36); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
function kresliCislo(ctx, k, d, zbyva) {
  const r = k.radky?.[0] || {}, c = cislo(r.hodnota), pop = String(r.popisek || "").toUpperCase(), druh = druhCisla(r), beh = ven((d - 0.08) / 0.95);
  if (!c) return popis(ctx, String(r.hodnota || ""), L, 640, W - 2 * L, 180, d);
  const cil = c.des ? c.n.toFixed(c.des).replace(".", ",") : rokR(r, c) ? String(c.n) : formatuj(c.n), hod = rokR(r, c) ? c.n - (1 - beh) * 14 : c.n <= 12 ? Math.ceil(c.n * beh - 0.02) || 1 : c.n * beh; // malé číslo přeskakuje po jedné, větší se přetáčí
  if (druh === "hodiny" || druh === "minuty") {
    const x = W / 2, y = 590, R = 318, kolo = druh === "hodiny" ? 12 : 60, ot = (c.n / kolo) * beh, zbytek = c.n % kolo === 0 && beh >= 1 ? 1 : ot % 1, vj = skok(d / 0.35);
    ctx.save(); ctx.translate(x, y); ctx.scale(0.86 + 0.14 * vj, 0.86 + 0.14 * vj); ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 30; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
    if (ot >= 1) { ctx.strokeStyle = "rgba(255,47,55,.45)"; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke(); }
    ctx.strokeStyle = CERVENA; ctx.beginPath(); ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + zbytek * Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 60; i++) { const u = (i / 60) * Math.PI * 2, h = i % 5 === 0; ctx.fillStyle = h ? "#fff" : "rgba(255,255,255,.38)"; ctx.save(); ctx.rotate(u); ctx.fillRect(h ? -3.5 : -1.5, -R + 34, h ? 7 : 3, h ? 34 : 18); ctx.restore(); }
    ctx.save(); ctx.rotate(ot * Math.PI * 2); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(-9, -R + 92); ctx.lineTo(0, -R - 26); ctx.lineTo(9, -R + 92); ctx.closePath(); ctx.fill(); ctx.restore(); ctx.restore();
    let v = vejde(ctx, cil, 330, 236); const n0 = ctx.measureText("0").width, vid = String(Math.floor(Math.max(1, hod))).length, kl = orez(1 - (c.n - hod) / Math.max(1, c.n * 0.12)), s = sirkaCislic(ctx, cil) * kl + n0 * cil.length * (1 - kl), pr = n0 * (cil.length - vid); cislice(ctx, hod, x - s / 2 - pr / 2, y + v * 0.28, v, { cil }); popis(ctx, pop, x, y + 138, 390, 50, d - 0.25, { zarovnat: "center" }); return;
  }
  const sada = ["puk", "pohar", "dres", "roky"].includes(druh);
  if (!sada) { // velké počítadlo
    let v = vejde(ctx, `${c.pred}${cil}${c.za}`, W - 2 * L - 10, 400); while (sirkaCislic(ctx, cil.replace(/\d/g, "0"), c.pred, c.za) > W - 2 * L + 20 && v > 60) { v -= 6; ctx.font = PISMO(v); }
    const y = 620; if (c.des) popis(ctx, `${c.pred}${cil}${c.za}`, L - v * 0.04, y, W - 2 * L, v, d); else cislice(ctx, hod, L - v * 0.04, y, v, { cil, pred: c.pred, za: c.za });
    linka(ctx, L, y + 44, 190, d - 0.2, 12); popis(ctx, pop, L, y + 158, W - 2 * L, 88, d - 0.22); return;
  }
  // číslo a pod ním přesně tolik puků / pohárů / dresů, kolik jich bylo
  const v = 230; ctx.font = PISMO(v); const xk = cislice(ctx, hod, L - 8, 420, v, { cil }); popis(ctx, pop, xk + 34, 420, W - L - xk - 34, 84, d - 0.18);
  const n = c.n, bw = W - 2 * L, bh = 480, y0 = 500;
  if (druh === "roky") { const m = 10, sw = (bw - (n - 1) * m) / n; for (let i = 0; i < n; i++) { const e = ven((beh * n - i) / 1); if (e <= 0) break; ctx.fillStyle = i === n - 1 ? CERVENA : "#fff"; ctx.fillRect(L + i * (sw + m), y0 + 60 + 150 * (1 - e), sw, 150 * e); } return; }
  let sl = 1, vel = 0; for (let q = 1; q <= n; q++) { const u = Math.min(bw / q, bh / Math.ceil(n / q), 270); if (n <= 5 ? q === n : u > vel + 0.01) { vel = u; sl = q; } }
  for (let i = 0; i < n; i++) { const e = skok(beh * n - i); if (beh * n - i <= 0) break; kresliZnak(ctx, druh, L + vel * ((i % sl) + 0.5), y0 + vel * (Math.floor(i / sl) + 0.5) - (1 - e) * 34, vel * (druh === "puk" ? 0.84 : 0.92) * (0.6 + 0.4 * e), i === n - 1 && n > 1 ? CERVENA : "#fff"); }
}
function kresliZebricek(ctx, k, d) {
  const r = (k.radky || []).slice(0, 5), n = r.length, vr = n > 4 ? 138 : 162, y0 = Math.max(k.titul ? 330 : 270, 590 - (n * vr) / 2), max = Math.max(1, ...r.map((x) => cislo(x.hodnota)?.n || 0));
  if (k.titul) { popis(ctx, k.titul, L, y0 - 40, W - 2 * L, 66, d); linka(ctx, L, y0 - 12, 120, d - 0.1, 8); }
  r.forEach((x, i) => {
    const di = d - 0.12 - i * 0.22; if (di <= 0) return; const c = cislo(x.hodnota), y = y0 + (i + 1) * vr - 28, cil = c ? (c.des ? c.n.toFixed(c.des).replace(".", ",") : rokR(x, c) ? String(c.n) : formatuj(c.n)) : String(x.hodnota), hl = i === (k.hlavni ?? 0);
    ctx.save(); ctx.globalAlpha *= ven(di / 0.2); vejde(ctx, cil, 430, 124); const w = c && !c.des ? sirkaCislic(ctx, cil, c.pred, c.za) : ctx.measureText(cil).width, v = parseFloat(/(\d+)px/.exec(ctx.font)[1]);
    if (c && !c.des) cislice(ctx, c.n * ven(di / 0.6), L - 4, y, v, { cil, barva: hl ? CERVENA : "#fff", pred: c.pred, za: c.za }); else { ctx.textAlign = "left"; ctx.fillStyle = hl ? CERVENA : "#fff"; ctx.fillText(cil, L - 4, y); }
    if (k.pruhy && c) { const x1 = L + Math.max(w, 300) + 36; popis(ctx, x.popisek, x1, y - 52, W - L - x1, 46, di - 0.05, { vaha: 800 }); ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(x1, y - 26, W - L - x1, 18); ctx.fillStyle = hl ? CERVENA : "#fff"; ctx.fillRect(x1, y - 26, (W - L - x1) * (c.n / max) * ven(di / 0.7), 18); }
    else popis(ctx, x.popisek, L + w + 28, y, W - 2 * L - w - 28, 62, di - 0.05, { vaha: 800 });
    ctx.restore();
  });
}
function kruhFoto(ctx, img, x, y, r) { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip(); const s = Math.min(img.width, img.height); ctx.drawImage(img, (img.width - s) / 2, Math.min(img.height - s, img.height * 0.02), s, s, x - r, y - r, r * 2, r * 2); ctx.restore(); }
// souboj: pruhy rostou od středu k tomu, kdo má víc
function kresliPorovnani(ctx, k, d, media) {
  const r = (k.radky || []).slice(0, 4), fL = media.get(k.fotoL), fP = media.get(k.fotoP), foto = fL && fP, y0 = foto ? 560 : 400, P = W - L, vr = Math.min(196, (1040 - y0) / Math.max(1, r.length)), e = ven(d / 0.3);
  if (foto) for (const [m, x, s] of [[fL, 254, -1], [fP, W - 254, 1]]) kruhFoto(ctx, m, x + s * (1 - e) * 300, 310, 126);
  ctx.font = PISMO(100); const v = Math.min(88, ...[k.levy, k.pravy].map((q) => (420 / Math.max(1, ctx.measureText(q || "").width)) * 100));
  ctx.save(); ctx.globalAlpha *= e; ctx.font = PISMO(v); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(k.levy || "", L - (1 - e) * 120, y0 - 40); ctx.textAlign = "right"; ctx.fillText(k.pravy || "", P + (1 - e) * 120, y0 - 40); ctx.restore();
  r.forEach((x, i) => {
    const di = d - 0.25 - i * 0.24; if (di <= 0) return; const a = cislo(x.hodnota), b = cislo(x.hodnota2), y = y0 + i * vr, m = Math.max(a?.n || 0, b?.n || 0, 1), g = ven(di / 0.65), h = W / 2 - L - 6;
    popis(ctx, x.popisek, W / 2, y + 74, 330, 40, di, { vaha: 700, zarovnat: "center", barva: "#d5d8df" });
    for (const [q, vyh, vlevo] of [[a, (a?.n || 0) > (b?.n || 0), true], [b, (b?.n || 0) > (a?.n || 0), false]]) {
      if (!q) continue; const cil = q.des ? q.n.toFixed(q.des).replace(".", ",") : formatuj(q.n); vejde(ctx, cil, 260, 92); const fv = parseFloat(/(\d+)px/.exec(ctx.font)[1]), s = sirkaCislic(ctx, cil);
      if (q.des) { ctx.textAlign = vlevo ? "left" : "right"; ctx.fillStyle = vyh ? CERVENA : "#fff"; ctx.fillText(cil, vlevo ? L : P, y + 90); } else cislice(ctx, q.n * g, vlevo ? L - 3 : P - s, y + 90, fv, { cil, barva: vyh ? CERVENA : "#fff" });
      ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fillRect(vlevo ? L : W / 2 + 6, y + 110, h, 14); ctx.fillStyle = vyh ? CERVENA : "#fff"; const w = h * (q.n / m) * g; ctx.fillRect(vlevo ? W / 2 - 6 - w : W / 2 + 6, y + 110, w, 14);
    }
  });
}
// časová osa: letopočet se přetáčí, dole běží skutečné rozestupy mezi roky
function kresliOsu(ctx, k, d, delka) {
  const r = (k.radky || []).slice(0, 5), n = r.length; if (!n) return; const krokT = Math.max(0.5, (delka - 0.35) / n), i = Math.min(n - 1, Math.floor(d / krokT)), di = d - i * krokT, c = r.map((x) => cislo(x.hodnota)), roky = c.every(jeRok);
  if (roky) { const a = i ? c[i - 1].n : c[0].n - 6, h = a + (c[i].n - a) * obe(di / Math.min(0.6, krokT * 0.6)), v = 330; ctx.font = PISMO(v); cislice(ctx, h, W / 2 - sirkaCislic(ctx, "0000") / 2, 600, v, { cil: String(c[i].n) }); }
  else popis(ctx, String(r[i].hodnota || ""), W / 2, 600, W - 2 * L, 250, di, { zarovnat: "center" });
  popis(ctx, r[i].popisek, W / 2, 716, W - 2 * L, 70, di - 0.12, { zarovnat: "center", vaha: 800 });
  const min = roky ? c[0].n : 0, max = roky ? c[n - 1].n : n - 1, X = (j) => (n < 2 ? W / 2 : 130 + (W - 260) * ((roky ? c[j].n - min : j) / Math.max(1, max - min))), y = 880, ted = i ? X(i - 1) + (X(i) - X(i - 1)) * obe(di / 0.6) : X(0);
  if (n > 1) { ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(130, y - 3, W - 260, 6); ctx.fillStyle = CERVENA; ctx.fillRect(130, y - 3, ted - 130, 6); r.forEach((_, j) => { ctx.fillStyle = X(j) <= ted + 1 ? CERVENA : "#fff"; ctx.beginPath(); ctx.arc(X(j), y, j === i ? 20 : 12, 0, 7); ctx.fill(); }); }
}
// sestava na ledě: útočné pásmo shora
function kresliPetku(ctx, k, d) {
  const x = L, y = 220, w = W - 2 * L, h = 770, e = ven(d / 0.35); ctx.save(); ctx.globalAlpha *= e; ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, [18, 18, 190, 190]); const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, "#e9eff4"); g.addColorStop(1, "#cfdae3"); ctx.fillStyle = g; ctx.fill(); ctx.clip();
  ctx.fillStyle = "#2457a7"; ctx.fillRect(x, y + 214, w, 18); ctx.fillStyle = "#c8202b"; ctx.fillRect(x, y + h - 88, w, 7); ctx.strokeStyle = "rgba(200,32,43,.75)"; ctx.lineWidth = 6;
  for (const q of [0.22, 0.78]) { ctx.beginPath(); ctx.arc(x + w * q, y + 480, 116, 0, 7); ctx.stroke(); ctx.fillStyle = "#c8202b"; ctx.beginPath(); ctx.arc(x + w * q, y + 480, 11, 0, 7); ctx.fill(); }
  ctx.fillStyle = "rgba(74,144,226,.45)"; ctx.beginPath(); ctx.arc(W / 2, y + h - 88, 84, Math.PI, 0); ctx.fill(); ctx.restore(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 9; ctx.beginPath(); ctx.roundRect(x, y, w, h, [18, 18, 190, 190]); ctx.stroke();
  const M = { LK: [0.19, 82], C: [0.5, 82], PK: [0.81, 82], LO: [0.28, 330], PO: [0.72, 330], B: [0.5, 570] };
  (k.radky || []).forEach((r, i) => { const m = M[String(r.popisek || "").toUpperCase()] || Object.values(M)[i], b = skok((d - 0.25 - i * 0.14) / 0.24); if (!m || d < 0.25 + i * 0.14) return; ctx.save(); ctx.translate(x + w * m[0], y + m[1]); ctx.scale(b, b); kresliZnak(ctx, "dres", 0, 0, 112, "#c8202b"); ctx.lineJoin = "round"; ctx.lineWidth = 12; ctx.strokeStyle = "#e2eaf0"; ctx.textAlign = "center"; vejde(ctx, r.hodnota || "", 290, 50); ctx.strokeText(r.hodnota || "", 0, 104); ctx.fillStyle = "#12151b"; ctx.fillText(r.hodnota || "", 0, 104); ctx.restore(); });
  ctx.restore();
}

// -------------------------------------------------------------- glóbus --

const BODY = {
  "Praha": [50.09, 14.42], "Brno": [49.19, 16.61], "Ostrava": [49.84, 18.29], "Pardubice": [50.04, 15.78], "Plzeň": [49.75, 13.38], "Kladno": [50.14, 14.11], "Liberec": [50.77, 15.07],
  "Litvínov": [50.6, 13.61], "Zlín": [49.23, 17.67], "Vsetín": [49.34, 18.0], "Třinec": [49.68, 18.67], "Jihlava": [49.4, 15.59], "Olomouc": [49.59, 17.25], "Karlovy Vary": [50.23, 12.87],
  "Hradec Králové": [50.21, 15.83], "České Budějovice": [48.97, 14.47], "Mladá Boleslav": [50.41, 14.9], "Bratislava": [48.14, 17.11], "Košice": [48.72, 21.25], "Vídeň": [48.21, 16.37], "Nagano": [36.65, 138.19],
  "Moskva": [55.76, 37.62], "Petrohrad": [59.94, 30.31], "Stockholm": [59.33, 18.07], "Helsinky": [60.17, 24.94], "Riga": [56.95, 24.11], "Berlín": [52.52, 13.4], "Mnichov": [48.14, 11.57],
  "Paříž": [48.86, 2.35], "Londýn": [51.51, -0.13], "Řím": [41.89, 12.48], "Davos": [46.8, 9.83], "Soči": [43.59, 39.72], "Peking": [39.91, 116.4], "Turín": [45.08, 7.68],
  "Milán": [45.47, 9.19], "Cortina": [46.54, 12.14], "Lillehammer": [61.12, 10.47], "Montreal": [45.51, -73.55], "Toronto": [43.65, -79.38], "Boston": [42.36, -71.06], "Pittsburgh": [40.44, -79.98],
  "New York": [40.71, -74.01], "Chicago": [41.88, -87.63], "Detroit": [42.33, -83.05], "Los Angeles": [34.05, -118.25], "Vancouver": [49.26, -123.11], "Edmonton": [53.53, -113.49], "Calgary": [51.05, -114.06],
  "Ottawa": [45.42, -75.69], "Philadelphia": [39.95, -75.16], "Washington": [38.9, -77.02], "Tampa": [27.95, -82.46], "Dallas": [32.78, -96.81], "Denver": [39.74, -104.99], "Buffalo": [42.89, -78.88],
  "Québec": [46.81, -71.21], "Las Vegas": [36.17, -115.14], "Seattle": [47.6, -122.33], "San Jose": [37.34, -121.89], "Winnipeg": [49.9, -97.14], "Nashville": [36.16, -86.77], "Columbus": [39.96, -83.0],
  "Anaheim": [33.84, -117.89], "Miami": [25.77, -80.19], "Salt Lake City": [40.76, -111.89], "San Francisco": [37.78, -122.42], "Yosemite": [37.85, -119.52], "Hollywood": [34.1, -118.33], "Kanada": [57.93, -102.37],
  "USA": [39.52, -99.15], "Česko": [49.73, 15.31], "Slovensko": [48.71, 19.49], "Švédsko": [62.82, 16.73], "Finsko": [64.5, 26.29], "Rusko": [61, 94], "Německo": [51.08, 10.37],
  "Švýcarsko": [46.8, 8.2], "Rakousko": [47.59, 14.13], "Lotyšsko": [56.85, 24.93], "Dánsko": [56.23, 9.35], "Norsko": [64.22, 13.88], "Bělorusko": [53.53, 28.03], "Kazachstán": [48.16, 67.28],
  "Slovinsko": [46.12, 14.81], "Polsko": [52.13, 19.39], "Maďarsko": [47.16, 19.4], "Francie": [46.62, 2.46], "Itálie": [43.53, 12.16], "Japonsko": [36.65, 137.99], "Velká Británie": [53.93, -2.5],
  "Ukrajina": [49.16, 31.25], "Čína": [36.62, 103.8], "Jižní Korea": [36.45, 127.87], "Nizozemsko": [52.28, 5.65], "Španělsko": [40.4, -3.56], "Austrálie": [-25.57, 134.36], "Mexiko": [23.94, -102.5],
};
let svet = null, nacitani = null;
const RAD = Math.PI / 180, vektor = (lat, lon) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const skalar = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], uhel = (a, b) => Math.acos(orez(skalar(a, b), -1, 1));
const mezi = (a, b, k) => { const u = uhel(a, b); if (u < 1e-5) return a; const s = Math.sin(u), p = Math.sin((1 - k) * u) / s, q = Math.sin(k * u) / s; return [0, 1, 2].map((i) => a[i] * p + b[i] * q); };
const vzdalenost = (a, b) => 6371 * uhel(vektor(...a), vektor(...b));
const SIT = [...Array.from({ length: 24 }, (_, i) => Array.from({ length: 33 }, (_, j) => vektor(j * 5 - 80, i * 15))), ...Array.from({ length: 11 }, (_, i) => Array.from({ length: 73 }, (_, j) => vektor(i * 15 - 75, j * 5)))];
// obrysy zemí (Natural Earth 1 : 50 mil., zjednodušené) se načtou jednou, jen když je v reelu mapa
function nactiMapu() {
  nacitani = nacitani || fetch("brand/svet.json").then((r) => { if (!r.ok) throw new Error(`mapa ${r.status}`); return r.json(); }).then((d) => {
    const ob = d.a.map((a) => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([y / d.q, x / d.q]); } return o; });
    const zeme = d.z.map(([jmeno, kruhy]) => ({ jmeno, kruhy: kruhy.map((r) => { const b = []; for (const i of r) { const u = i >= 0 ? ob[i] : [...ob[~i]].reverse(); b.push(...(b.length ? u.slice(1) : u)); } const xyz = new Float32Array(b.length * 3); b.forEach((q, i) => xyz.set(vektor(...q), i * 3)); return { b, xyz }; }) }));
    svet = { zeme, hranice: ob.map((a) => { const f = new Float32Array(a.length * 3); a.forEach((q, i) => f.set(vektor(...q), i * 3)); return f; }) }; return svet;
  }); nacitani.catch(() => { nacitani = null; }); return nacitani;
}
function zemeBodu([lat, lon]) { return svet?.zeme.find((z) => { let v = false; for (const { b } of z.kruhy) for (let i = 1; i < b.length; i++) { const [y1, x1] = b[i - 1], [y2, x2] = b[i]; if ((y1 > lat) !== (y2 > lat) && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) v = !v; } return v; }) || null; }
function kresliGlobus(ctx, stred, R, cy, zvyrazni) {
  const h = Math.hypot(stred[0], stred[1]) || 1e-6, vych = [-stred[1] / h, stred[0] / h, 0], sev = [-stred[2] * vych[1], stred[2] * vych[0], stred[0] * vych[1] - stred[1] * vych[0]], cx = W / 2;
  const na = (p) => [cx + R * skalar(p, vych), cy - R * skalar(p, sev), skalar(p, stred)];
  ctx.fillStyle = "#07080b"; ctx.fillRect(0, 0, W, 1920);
  const g = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.35, R * 0.1, cx, cy, R); g.addColorStop(0, "#191e28"); g.addColorStop(1, "#10131a"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.055)"; ctx.lineWidth = 1.5; ctx.beginPath(); // zeměpisná síť
  for (const f of SIT) { let pero = false; for (const q of f) { const [x, y, z] = na(q); if (z < 0) { pero = false; continue; } if (pero) ctx.lineTo(x, y); else ctx.moveTo(x, y); pero = true; } } ctx.stroke();
  const cesta = ({ xyz }) => { // body za obzorem se přitáhnou na okraj koule
    let vidi = false; const n = xyz.length, X = new Float32Array(n / 3), Y = new Float32Array(n / 3);
    for (let i = 0, j = 0; i < n; i += 3, j++) { const a = xyz[i], b = xyz[i + 1], c = xyz[i + 2]; let x = a * vych[0] + b * vych[1], y = a * sev[0] + b * sev[1] + c * sev[2]; if (a * stred[0] + b * stred[1] + c * stred[2] < 0) { const m = Math.hypot(x, y) || 1; x /= m; y /= m; } else vidi = true; X[j] = cx + R * x; Y[j] = cy - R * y; }
    if (!vidi) return; ctx.moveTo(X[0], Y[0]); for (let j = 1; j < X.length; j++) ctx.lineTo(X[j], Y[j]); ctx.closePath();
  };
  for (const [vyber, barva] of [[(z) => !zvyrazni.has(z), "#3b4351"], [(z) => zvyrazni.has(z), "#a81a22"]]) { ctx.fillStyle = barva; ctx.beginPath(); for (const z of svet.zeme) if (vyber(z)) z.kruhy.forEach(cesta); ctx.fill("evenodd"); }
  ctx.strokeStyle = "rgba(10,12,16,.85)"; ctx.lineWidth = Math.min(3, 1 + R / 1800); ctx.lineJoin = "round"; ctx.beginPath();
  for (const f of svet.hranice) { let pero = false; for (let i = 0; i < f.length; i += 3) { const p = [f[i], f[i + 1], f[i + 2]]; if (skalar(p, stred) < 0) { pero = false; continue; } const x = cx + R * skalar(p, vych), y = cy - R * skalar(p, sev); if (pero) ctx.lineTo(x, y); else ctx.moveTo(x, y); pero = true; } }
  ctx.stroke(); return na;
}
const bodMapy = (m) => (Number.isFinite(m?.lat) && Number.isFinite(m?.lon) ? [m.lat, m.lon] : BODY[m?.nazev] || null);
function stitek(ctx, text, x, y, d, nad) {
  const e = ven(d / 0.22); if (e <= 0) return; ctx.save(); ctx.globalAlpha *= e; const v = vejde(ctx, text, 440, 58, 900), s = ctx.measureText(text).width, X = orez(x, 60 + s / 2, W - 60 - s / 2), Y = nad ? y - 34 : y + 34 + v * 0.74; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 12; ctx.strokeStyle = "rgba(7,8,11,.8)"; ctx.strokeText(text, X, Y); ctx.fillStyle = "#fff"; ctx.fillText(text, X, Y); ctx.restore();
}
const tecka = (ctx, x, y, d) => { const e = skok(d / 0.28); if (d <= 0) return; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 17 * e, 0, 7); ctx.fill(); ctx.fillStyle = CERVENA; ctx.beginPath(); ctx.arc(x, y, 10 * e, 0, 7); ctx.fill(); };
function kresliMapu(ctx, k, d, delka) {
  const m = (k.mista || []).filter(bodMapy).slice(0, 2); if (!svet || !m.length) return false; const b = m.map(bodMapy), v = b.map((q) => vektor(...q)), CY = 530;
  k._zeme = k._zeme?.klic === JSON.stringify(b) ? k._zeme : { klic: JSON.stringify(b), v: new Set(b.map(zemeBodu).filter(Boolean)) };
  if (m.length === 1) { const e = obe(d / Math.min(1.5, delka * 0.6)), na = kresliGlobus(ctx, v[0], 620 * (3.6 ** e), CY, k._zeme.v), [x, y] = na(v[0]); tecka(ctx, x, y, d - 0.35); stitek(ctx, m[0].nazev, x, y, d - 0.5, true); }
  else {
    // přiblížení podle skutečného tvaru cesty: vejde se do šířky 740 a výšky 400, pod ní zbude místo na vzdálenost
    const stred = mezi(v[0], v[1], 0.5), h = Math.hypot(stred[0], stred[1]) || 1e-6, vy = [-stred[1] / h, stred[0] / h, 0], se = [-stred[2] * vy[1], stred[2] * vy[0], h], rx = Math.abs(skalar(v[0], vy) - skalar(v[1], vy)), ry = Math.abs(skalar(v[0], se) - skalar(v[1], se));
    const Rk = orez(Math.min(740 / Math.max(rx, 1e-4), 400 / Math.max(ry, 1e-4)), 600, 15000), Rz = Math.min(15000, Rk * 1.8), konec = Math.max(0.9, delka * 0.58), e = obe((d - 0.1) / konec);
    const na = kresliGlobus(ctx, mezi(v[0], stred, e), Rz * (Rk / Rz) ** e, CY, k._zeme.v), kp = obe((d - 0.3) / konec), N = 72, [ax, ay] = na(v[0]), [bx, by] = na(v[1]), dl = Math.hypot(bx - ax, by - ay) || 1;
    let nx = (by - ay) / dl, ny = -(bx - ax) / dl; if (ny > 0 || (Math.abs(ny) < 0.05 && nx < 0)) { nx = -nx; ny = -ny; } const vyska = Math.min(120, dl * 0.2); // oblouk letu nad povrchem
    const bod = (q) => { const [x, y] = na(mezi(v[0], v[1], q)), o = vyska * Math.sin(Math.PI * q); return [x + nx * o, y + ny * o]; }, cara = (fn, barva, sirka) => { ctx.strokeStyle = barva; ctx.lineWidth = sirka; ctx.beginPath(); for (let i = 0; i <= N; i++) { const q = Math.min(kp, i / N), [x, y] = fn(q); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); if (q === kp) break; } ctx.stroke(); };
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round"; cara((q) => na(mezi(v[0], v[1], q)), "rgba(0,0,0,.45)", 10); cara(bod, "#fff", 10); ctx.restore(); const hl = bod(kp);
    tecka(ctx, ax, ay, d - 0.02); if (kp > 0.02 && kp < 0.995) { ctx.fillStyle = CERVENA; ctx.beginPath(); ctx.arc(hl[0], hl[1], 17, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 6; ctx.stroke(); }
    const svisle = Math.abs(ax - bx) < 300, dorazil = 0.3 + konec * 0.86; stitek(ctx, m[0].nazev, ax, ay, d - 0.08, svisle && ay < by); if (d > dorazil) { tecka(ctx, bx, by, d - dorazil); stitek(ctx, m[1].nazev, bx, by, d - dorazil - 0.05, svisle && by < ay); }
    // skutečná vzdálenost z obou souřadnic; mezi státy by jedno číslo nic neznamenalo
    if (!m.some((q) => q.stat)) { const km = vzdalenost(b[0], b[1]), z = km < 200 ? 10 : 100, cil = formatuj(Math.round(km / z) * z), a = ven((d - 0.45) / 0.3); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; const fv = 92; ctx.font = PISMO(fv); const s = sirkaCislic(ctx, cil, "", " km"), x = W / 2 - s / 2; const g = ctx.createLinearGradient(0, 780, 0, 1000); g.addColorStop(0, "rgba(7,8,11,0)"); g.addColorStop(1, "rgba(7,8,11,.62)"); ctx.fillStyle = g; ctx.fillRect(0, 780, W, 1140); ctx.font = PISMO(fv); cislice(ctx, Math.round(km / z) * z * kp, x, 960, fv, { cil, za: " km" }); popis(ctx, "vzdušnou čarou", W / 2, 1008, 500, 34, d - 0.6, { zarovnat: "center", vaha: 700, barva: "#c9ccd5" }); ctx.restore(); } }
  }
  const g = ctx.createLinearGradient(0, 960, 0, 1500); g.addColorStop(0, "rgba(7,8,11,0)"); g.addColorStop(1, "rgba(7,8,11,.45)"); ctx.fillStyle = g; ctx.fillRect(0, 960, W, 960); return true;
}

// --------------------------------------------------------- hlavní vstup --

const VYCHOZI_TRVANI = { cislo: 2.6, mapa: 3.6, osa: 4.2, porovnani: 4, zebricek: 3.8, petka: 4 };
function kresli(ctx, k, t, media) {
  const d = t - k.od + 1 / 30, a = Math.min(ven(d / 0.18), orez((k.do - t) / 0.18)), delka = k.do - k.od; ctx.save(); ctx.globalAlpha = a; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  if (k.typ === "mapa") kresliMapu(ctx, k, d, delka);
  else { ctx.globalAlpha = 1; ztmav(ctx, a); ctx.globalAlpha = a; ({ cislo: kresliCislo, zebricek: kresliZebricek, porovnani: (c, q, x) => kresliPorovnani(c, q, x, media), osa: (c, q, x) => kresliOsu(c, q, x, delka), petka: kresliPetku })[k.typ]?.(ctx, k, d); }
  ctx.restore();
}
// HOOK: velký titulek přes první vteřiny, pointa v červeném pruhu. *hvězdičky* = co má být v pruhu, jinak poslední slova.
const HOOK_DO = 2.9;
function radkyHooku(ctx, text) {
  let zv = false; const sl = []; let t = String(text).replace(/\s+/g, " ").trim(); if (!/\*/.test(t)) { const q = t.split(" "), n = q.length <= 3 ? 1 : 2; t = `${q.slice(0, -n).join(" ")} *${q.slice(-n).join(" ")}*`; }
  for (const kus of t.split(/(\*)/)) { if (kus === "*") { zv = !zv; continue; } for (const w of kus.split(" ").filter(Boolean)) sl.push({ w: w.toUpperCase(), zv }); }
  for (const max of [3, 4]) for (let v = 122; v >= (max === 3 ? 92 : 56); v -= 6) { ctx.font = PISMO(v); const r = []; for (const x of sl) { const p = r[r.length - 1]; if (p && p.zv === x.zv && ctx.measureText(`${p.t} ${x.w}`).width <= 900) p.t += ` ${x.w}`; else r.push({ t: x.w, zv: x.zv }); } if ((r.length <= max && r.every((q) => ctx.measureText(q.t).width <= 900)) || v <= 58) return { v, r }; }
}
function kresliHook(ctx, text, t) {
  if (!String(text || "").trim() || t >= HOOK_DO) return; const pryc = orez((HOOK_DO - t) / 0.2); ctx.save(); ctx.globalAlpha = pryc; const g = ctx.createLinearGradient(0, 0, 0, 860); g.addColorStop(0, "rgba(0,0,0,.78)"); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 860);
  const { v, r } = radkyHooku(ctx, text), vr = v * 1.17; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; ctx.font = PISMO(v);
  const usad = 1 + 0.07 * (1 - ven(t / 0.3)); ctx.translate(L, 300); ctx.scale(usad, usad); ctx.translate(-L, -300); // první snímek = náhled na profilu, text na něm musí být celý
  r.forEach((q, i) => {
    const y = 316 + i * vr, s = ctx.measureText(q.t).width;
    if (q.zv) { ctx.fillStyle = "#e01e26"; ctx.fillRect(L - 20, y - v * 0.87, s + 40, v * 1.04); ctx.fillStyle = "#fff"; ctx.fillText(q.t, L, y); }
    else { ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 22; ctx.fillStyle = "#fff"; ctx.fillText(q.t, L, y); ctx.restore(); }
  }); ctx.restore();
}

// ------------------------------------------------- mapa z textu (bez AI) --

const POHYB = /^(ode|od|při|pře|pro|vy|za|do|po|u)?(jel|jela|jeli|jet|jede|letěl\p{L}*|let[íě]\p{L}*|šel|šla|šli|jít|cestoval\p{L}*|stěhoval\p{L}*|stoupil\p{L}*|mířil\p{L}*|putoval\p{L}*|vrátil\p{L}*|utekl\p{L}*|emigroval\p{L}*|dorazil\p{L}*|poslal\p{L}*|vyměnil\p{L}*|prchl\p{L}*)$/iu;
function mapaVety(veta) { // jen když věta sama říká odkud a kam; pouhá zmínka města mapu nedělá
  const T = window.DHTitulky; if (!T) return null; const sl = veta.slova, zn = T.oznac(sl.map((w) => w.text)); let z = null, kam = null;
  zn.forEach((q, i) => { if (!q.misto || (i && zn[i - 1].misto?.nazev === q.misto.nazev) || !BODY[q.misto.nazev]) return; const pred = String(sl[i - 1]?.text || "").toLowerCase(), m = { nazev: q.misto.nazev, stat: q.misto.druh === "stat", slovo: sl[i].id }; if (/^(z|ze)$/.test(pred)) z = z || m; else if (/^(do|na)$/.test(pred)) kam = kam || m; });
  if (z && kam && z.nazev !== kam.nazev) return { typ: "mapa", slovo: [z, kam].sort((a, b) => a.slovo - b.slovo)[0].slovo, mista: [z, kam], radky: [] };
  if (kam && !kam.stat && sl.some((w) => POHYB.test(w.text.replace(/[^\p{L}]/gu, "")))) return { typ: "mapa", slovo: kam.slovo, mista: [kam], radky: [] }; return null;
}
// Místo mimo slovník: souřadnice z článku na Wikipedii. Bez nich mapa nevznikne, nic se neodhaduje.
async function najdiMisto(nazev, clanek = "") {
  nazev = String(nazev || "").trim(); if (!nazev) return null; const zn = window.DHTitulky?.oznac(nazev.split(/\s+/))[0]?.misto; if (BODY[nazev] || BODY[zn?.nazev]) { const n = BODY[nazev] ? nazev : zn.nazev; return { nazev: n, stat: zn?.druh === "stat" }; }
  for (const [jazyk, titul] of [["en", clanek], ["cs", nazev], ["en", nazev]]) {
    if (!titul) continue; try { const q = new URLSearchParams({ action: "query", format: "json", origin: "*", prop: "coordinates", redirects: "1", titles: titul }), d = await (await fetch(`https://${jazyk}.wikipedia.org/w/api.php?${q}`)).json(), s = Object.values(d.query?.pages || {})[0], c = s?.coordinates?.[0]; if (c) return { nazev, lat: +c.lat.toFixed(2), lon: +c.lon.toFixed(2), zdroj: `https://${jazyk}.wikipedia.org/wiki/${encodeURIComponent(s.title)}` }; } catch { /* další možnost */ }
  } return null;
}

window.DHGrafika = { kresli, kresliHook, HOOK_DO, VYCHOZI_TRVANI, nactiMapu, najdiMisto, mapaVety, bodMapy, druhCisla, vzdalenost, zemeBodu, cislo, jeRok, BODY };
})();
