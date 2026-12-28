// Z LONGFORMU – obraz a zvuk: časová osa reelu, výřez 9:16 podle hráčů, titulky, fotky, karty, závěr a export MP4.
(() => {
"use strict";

const W = 1080, H = 1920, FPS = 30;
const J = () => window.DHLongformJadro, R = () => window.DHReelsRender, A = () => window.DHReelsHlas;
const BARVY = { cervena: { text: "#ff2f37", zaver: "#ff2f37", karta: "#e01e26", na: "#fff" }, zelena: { text: "#63ff62", zaver: "#16e062", karta: "#17a34a", na: "#fff" } };
const PISMO = '"Rubik", "Arial Black", sans-serif', PISMO_Z = '"Montserrat", "Arial Black", sans-serif';
const Y_TITULKY = 1243;            // střed titulků = 65 % výšky (nad ovládáním Instagramu, TikToku i Shorts)
const SIRKA_TITULKU = 840;         // 78 % šířky, vpravo zůstává místo na tlačítka
const orez = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ven = (k) => 1 - (1 - orez(k)) ** 3;
const skok = (k) => { k = orez(k); const c = 1.4; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };

let pisma = null;
const nactiPisma = () => (pisma = pisma || Promise.all([window.DHTitulky?.nactiPisma?.(), ...[`900 100px "Rubik"`, `700 40px "Rubik"`, `500 40px "Rubik"`, `900 100px "Montserrat"`].map((f) => document.fonts.load(f, "ĚŠČŘŽÝÁÍÉÚŮŤĎŇ 0123456789 abc ěščř"))]).catch(() => null));

// ---------------------------------------------------------- časová osa --

const jePodcast = (p) => (p.styl || "podcast") === "podcast" && !!window.DHTitulky?.kresliPodcast;
const slovoText = (reel, w) => reel.texty?.[w.id] ?? w.text;
// Přesná místa střihu: od ticha před prvním slovem do ticha za posledním. Nikdy uvnitř slova.
async function presneRezy(zdroj, slova, usek) {
  const i0 = slova.findIndex((w) => w.id === usek.w0), i1 = slova.findIndex((w) => w.id === usek.w1);
  if (i0 < 0 || i1 < 0) throw new Error("Vybraná věta v přepisu chybí, vyber začátek a konec znovu.");
  const prvni = slova[i0], posl = slova[i1], pred = slova[i0 - 1], po = slova[i1 + 1];
  const nejtissi = async (a, b, vychozi) => {
    a = Math.max(0, a); b = Math.min(zdroj.delka, b);
    if (b - a < 0.05) return vychozi;
    const pcm = await zdroj.pcm16(a, b), SR = J().SR, okno = Math.round(0.03 * SR);
    let min = Infinity, nej = vychozi;
    for (let t = 0; t + 0.03 <= b - a; t += 0.01) { const r = J().rms(pcm, Math.round(t * SR), Math.round(t * SR) + okno); if (r < min * 0.98) { min = r; nej = a + t + 0.015; } }
    return nej;
  };
  const od = await nejtissi(Math.max(pred ? pred.do - 0.08 : 0, prvni.od - 0.3), prvni.od + 0.03, Math.max(0, prvni.od - 0.08));
  const doS = await nejtissi(posl.do - 0.03, Math.min(po ? po.od + 0.05 : posl.do + 0.45, posl.do + 0.45), posl.do + 0.12);
  return { ...usek, od: +Math.max(0, od, prvni.od - 0.14).toFixed(3), do: +doS.toFixed(3) };
}
function osaReelu(p, reel, hlasDelka = 0) {
  let t = 0;
  const useky = reel.useky.map((u) => { const s = { ...u, t0: t, t1: t + (u.do - u.od) }; t = s.t1; return s; });
  const konecReci = t;
  const zaver = reel.bezZaveru ? 0 : Math.max(orez(reel.zaver?.delka ?? 4, 3, 6), hlasDelka ? hlasDelka + 0.9 : 0); // reel z voiceoveru závěr nemá
  const slova = [];
  for (const u of useky) {
    const a = p.slova.findIndex((w) => w.id === u.w0), b = p.slova.findIndex((w) => w.id === u.w1);
    for (let i = a; i >= 0 && i <= b; i++) {
      const w = p.slova[i], text = slovoText(reel, w);
      if (text) slova.push({ id: w.id, text, od: orez(w.od - u.od + u.t0, u.t0, u.t1), do: orez(w.do - u.od + u.t0, u.t0, u.t1), zdroj: w.od });
    }
  }
  const osa = { useky, konecReci, celkem: konecReci + zaver, zaver, slova };
  // ceny zeleně + cinknutí, místa jako štítek s vlaječkou / špendlíkem (sdílené s Reels: titulky-styly.js)
  const T = window.DHTitulky;
  osa.stitky = []; osa.ceny = [];
  if (T && reel.cenyMista !== false) {
    const zn = T.oznac(slova.map((w) => w.text));
    slova.forEach((w, i) => { w.typ = zn[i].typ; w.misto = zn[i].misto; });
    osa.stitky = T.stitkyMist(slova.filter((w, i) => w.misto && (i === 0 || slova[i - 1].misto?.nazev !== w.misto.nazev)).map((w) => ({ misto: w.misto, od: w.od })), { konec: konecReci });
    slova.forEach((w, i) => { if (w.typ === "cena" && slova[i - 1]?.typ !== "cena" && !osa.ceny.some((c) => Math.abs(c - w.od) < 0.6)) osa.ceny.push(w.od); });
  }
  osa.skupiny = skupiny(reel, slova, konecReci, jePodcast(p));
  if (jePodcast(p)) pripravPodcast(osa, reel);
  const kdy = (x, vychozi) => { const w = slova.find((q) => q.id === x.slovo); return w ? { ...x, od: Math.max(0, w.od - 0.05), do: Math.min(konecReci, Math.max(0, w.od - 0.05) + (x.trvani || vychozi)) } : null; };
  osa.fotky = (reel.fotkyZap === false ? [] : reel.fotky || []).filter((f) => !f.vypnuto && f.mediaId).map((f) => kdy(f, f.druh === "plocha" ? 2.4 : 1.6)).filter(Boolean);
  osa.karty = (reel.karty || []).filter((k) => !k.vypnuto && k.overeno).map((k) => kdy(k, 4)).filter(Boolean);
  // karta má přednost před fotkou, dvě karty přes sebe nejdou
  osa.karty.sort((a, b) => a.od - b.od).forEach((k, i, v) => { if (v[i + 1]) k.do = Math.min(k.do, v[i + 1].od); });
  osa.fotky = osa.fotky.filter((f) => !osa.karty.some((k) => f.od < k.do && f.do > k.od && f.druh === "plocha"));
  // titulek, pod kterým je fotka, stojí celou dobu nad ní (během čtení neposkočí)
  for (const g of osa.skupiny) if (g.kus) { const f = osa.fotky.find((q) => q.druh !== "plocha" && q.od < g.do && q.do > g.od); g.dole = f ? DOLE[f.druh] ?? null : null; }
  return osa;
}
// čas reelu → čas v longformu
function casZdroje(osa, t) {
  const u = osa.useky.find((x) => t < x.t1) || osa.useky[osa.useky.length - 1];
  return u.od + (t - u.t0); // v závěru obraz běží dál za posledním úsekem
}

// ------------------------------------------------------------- titulky --

const PREDLOZKY = /^(a|i|k|o|s|u|v|z|ke|ku|se|si|ve|ze|na|do|od|po|za|že|to|je|by|ale|nad|pod|pro|při|aby|než)$/iu;
// volne = styl Podcast: titulek má víc řádků, takže snese delší celky a neroztrhne jméno ani spojení
function skupiny(reel, slova, konecReci, volne = false) {
  const maxZ = volne ? 31 : 21, maxS = volne ? 5 : 4, velke = (w) => /^\p{Lu}/u.test(w.text);
  const zv = (w) => !!reel.zvyrazneni?.[w.id];
  const out = []; let k = [];
  const zavri = () => { if (k.length) out.push({ slova: k }); k = []; };
  const znaku = (v) => v.reduce((s, w) => s + w.text.length + 1, 0);
  slova.forEach((w, i) => {
    const pred = slova[i - 1], zlom = reel.zlomy?.[w.id];
    const silne = zv(w) && J().holy(w.text).length >= 5;
    const drzi = pred && pred.typ && pred.typ === w.typ && (w.typ === "cena" || pred.misto?.nazev === w.misto?.nazev) && k.length < 7 // cenu / místo nerozdělit
      || volne && pred && k.length < 6 && velke(pred) && velke(w) && !/[.!?…,;:]$/.test(pred.text) && !(i === 1 || /[.!?…]$/.test(slova[i - 2]?.text || "")); // jméno
    // cena / víceslovné místo začne nový titulek, když by se do rozepsaného nevešlo celé
    let beh = 1; if (w.typ && !drzi) while (slova[i + beh]?.typ === w.typ && (w.typ === "cena" || slova[i + beh].misto?.nazev === w.misto?.nazev)) beh++;
    if (k.length && zlom !== false && beh > 1 && k.length + beh > maxS + 1) { const pr = volne && k.length > 1 && PREDLOZKY.test(k[k.length - 1].text) ? k.pop() : null; zavri(); if (pr) k.push(pr); }
    if (k.length && (zlom === true || (zlom !== false && !drzi && (
      k.length >= maxS || znaku(k) + w.text.length > maxZ || w.od - pred.do > 0.35 || /[.!?…]$/.test(pred.text) || (/[,;:]$/.test(pred.text) && k.length >= 2)
      || (silne && !volne && k.length >= 2 && !PREDLOZKY.test(J().holy(pred.text))) || (zv(k[k.length - 1]) && !zv(w) && k.length >= 2))))) zavri();
    k.push(w);
  });
  zavri();
  // osamocená předložka patří k dalšímu slovu
  for (let i = 0; i < out.length - 1; i++) {
    const s = out[i].slova;
    if (s.length === 1 && PREDLOZKY.test(J().holy(s[0].text)) && out[i + 1].slova.length < 4 && znaku(out[i + 1].slova) < 19 && !/[.!?]$/.test(s[0].text) && reel.zlomy?.[out[i + 1].slova[0].id] !== true) { out[i + 1].slova = [...s, ...out[i + 1].slova]; out.splice(i, 1); }
  }
  // styl Podcast: titulek nekončí předložkou, ta jde k dalšímu
  if (volne) for (let i = 0; i < out.length - 1; i++) { const a = out[i].slova, b = out[i + 1].slova; while (a.length > 1 && b.length < 6 && PREDLOZKY.test(a[a.length - 1].text) && reel.zlomy?.[b[0].id] !== true) b.unshift(a.pop()); }
  // první titulek svítí od prvního snímku: obraz bez textu by v kanálu vypadal prázdně
  if (out[0] && out[0].slova[0].od < 0.5) out[0].slova[0] = { ...out[0].slova[0], od: -0.2 };
  return out.map((g, i) => {
    const od = g.slova[0].od, posl = g.slova[g.slova.length - 1], dalsi = out[i + 1]?.slova[0].od ?? konecReci;
    return { slova: g.slova.map((w) => ({ ...w, zv: zv(w), t: w.text.replace(/[„“”"]/g, "").replace(/[.,;:…]+$/, "").toUpperCase() })), od, do: Math.min(dalsi, posl.do + 0.5) };
  });
}
// styl Podcast: stejné titulky jako v Reels (titulky-styly.js) + časy popu u každého slova
const Y_BUSTA = 1180, DOLE = { vyrez: 1262, ramecek: 1172, logo: 1310 };
function pripravPodcast(osa, reel) {
  const T = window.DHTitulky; osa.popy = [];
  for (const g of osa.skupiny) {
    const tok = [], casy = [], ci = [];
    g.slova.forEach((w, wi) => { for (const q of w.text.replace(/[*„“”"]/g, "").replace(/[.,;:…]+$/, "").split(/\s+/).filter(Boolean)) { tok.push(w.zv ? `*${q}*` : q); casy.push(w.od); ci.push(wi); } });
    g.kus = { text: tok.join(" "), od: g.od, do: g.do, slova: casy.map((od) => ({ od })) };
    T.zlataSlova(tok, T.oznac(tok), true).forEach((z, i) => { if (z) g.slova[ci[i]].zlate = true; });
    for (const w of g.slova) osa.popy.push(Math.max(0.03, w.od));
  }
  const n = radkyZaveru(reel).length;
  if (reel.titulkyZap === false) osa.popy = [];
  for (let i = 0; i <= n; i++) osa.popy.push(osa.konecReci + 0.3 + i * 0.13);
  osa.popy = osa.popy.filter((x, i, v) => x < osa.celkem && !osa.ceny.some((c) => Math.abs(c - x) < 0.06) && (!i || x - v[i - 1] > 0.05));
}
function kresliTitulky(ctx, g, t, barvy) {
  if (g.kus) return window.DHTitulky.kresliPodcast(ctx, g.kus, t, true, { dole: g.dole });
  const sl = g.slova, jedno = sl.length === 1;
  const mez = 0.24;
  const sirka = (v) => { ctx.font = `900 ${v}px ${PISMO}`; return sl.reduce((s, w, i) => s + ctx.measureText(w.t).width + (i ? v * mez : 0), 0); };
  const strop = jedno && sl[0].zv ? 196 : jedno ? 132 : sl.some((w) => w.zv) ? 142 : 124;
  const v = Math.round(orez((SIRKA_TITULKU / sirka(100)) * 100, 46, strop));
  const cel = sirka(v);
  let x = W / 2 - cel / 2;
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  const y = Y_TITULKY + v * 0.35;
  for (const w of sl) {
    const sw = ctx.measureText(w.t).width, d = t - w.od;
    if (d >= -0.001) {
      const e = ven((d + 1 / FPS) / 0.1), sk = w.zv ? 0.93 + 0.07 * e : 1;
      ctx.save();
      ctx.globalAlpha = e;
      ctx.translate(x + sw / 2, y - v * 0.35); ctx.scale(sk, sk); ctx.translate(-(x + sw / 2), -(y - v * 0.35));
      ctx.shadowColor = "rgba(0,0,0,.85)"; ctx.shadowBlur = v * 0.2; ctx.shadowOffsetY = v * 0.05;
      ctx.lineWidth = v * 0.1; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeText(w.t, x, y);
      ctx.shadowBlur = v * 0.08; ctx.shadowOffsetY = v * 0.03;
      ctx.fillStyle = w.typ === "cena" ? window.DHTitulky.ZELENA : w.typ === "misto" ? window.DHTitulky.KREMOVA : w.zv ? barvy.text : "#fff"; ctx.fillText(w.t, x, y);
      ctx.restore();
    }
    x += sw + v * mez;
  }
  ctx.restore();
}

// ------------------------------------------------------- hlavní záběr --

function vyrezVCase(reel, ts) {
  const z = (reel.zabery || []).find((q) => ts >= q.od && ts < q.do);
  if (!z) return { rezim: "rozmazane", x: 0.5 };
  const rezim = z.rucne?.rezim || z.auto?.rezim || "rozmazane";
  if (z.rucne?.x != null) return { rezim, x: z.rucne.x, z };
  const d = z.auto?.draha || [];
  if (!d.length) return { rezim, x: 0.5, z };
  let x = d[0][1];
  for (let i = 0; i < d.length - 1; i++) if (ts >= d[i][0]) { const k = orez((ts - d[i][0]) / Math.max(0.01, d[i + 1][0] - d[i][0])); x = d[i][1] + (d[i + 1][1] - d[i][1]) * (k * k * (3 - 2 * k)); }
  return { rezim, x, z };
}
let maly = null;
// levné silné rozmazání: zmenšit → rozmazat → zvětšit (stejný výsledek v náhledu i exportu, desetkrát rychlejší než filtr na 1080p)
function rozmaz(ctx, zdroj, sx, sy, sw, sh, jas) {
  maly = maly || Object.assign(document.createElement("canvas"), { width: 108, height: 192 });
  const m = maly.getContext("2d");
  m.filter = "blur(3.5px)"; m.drawImage(zdroj, sx, sy, sw, sh, -6, -10, 120, 212); m.filter = "none";
  ctx.drawImage(maly, 0, 0, W, H);
  ctx.fillStyle = `rgba(0,0,0,${1 - jas})`; ctx.fillRect(0, 0, W, H);
}
function vypln(el, fx = 0.5, fy = 0.5, zoom = 1) {
  const sw = el.videoWidth || el.naturalWidth || el.width, sh = el.videoHeight || el.naturalHeight || el.height;
  const m = Math.max(W / sw, H / sh) * zoom, vw = W / m, vh = H / m;
  return [orez(fx * sw - vw / 2, 0, sw - vw), orez(fy * sh - vh / 2, 0, sh - vh), vw, vh];
}
function kresliZaber(ctx, el, v) {
  const sw = el.videoWidth || el.width, sh = el.videoHeight || el.height;
  if (!sw || !sh) return;
  ctx.imageSmoothingQuality = "high";
  if (v.rezim === "vyplnit" || sw / sh < 0.7) { ctx.drawImage(el, ...vypln(el, v.x), 0, 0, W, H); return; }
  rozmaz(ctx, el, ...vypln(el, 0.5), 0.45);
  // celý záběr, jen o kousek přiblížený; končí nad titulky
  const zoom = 1.18, w = W / zoom / (W / sw), h = sh / 1.06, vys = h * (W / w);
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 40;
  ctx.drawImage(el, (sw - w) / 2, (sh - h) / 2, w, h, 0, 1150 - vys, W, vys);
  ctx.restore();
}

// --------------------------------------------------------------- karty --

function obdelnik(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function vejde(ctx, text, max, v, vaha = 700) { for (; v > 18; v -= 1) { ctx.font = `${vaha} ${v}px ${PISMO}`; if (ctx.measureText(text).width <= max) break; } return v; }
const cislo = (h) => { const m = /^(\D*)(\d[\d \u00a0.]*(?:,\d+)?)(.*)$/.exec(String(h ?? "")); if (!m) return null; const n = +m[2].replace(/[ \u00a0.]/g, "").replace(",", "."); return Number.isFinite(n) ? { pred: m[1], n, za: m[3], des: (m[2].split(",")[1] || "").length } : null; };
const jeRok = (c) => c && !c.za.trim() && !c.des && c.n >= 1850 && c.n <= 2050;
function dobiha(h, k) {
  const c = cislo(h); if (!c) return String(h ?? "");
  if (jeRok(c)) return `${c.pred}${Math.round(c.n - (1 - ven(k)) * 12)}`;
  const x = c.n * ven(k);
  return `${c.pred}${c.des ? x.toFixed(c.des).replace(".", ",") : Math.round(x).toLocaleString("cs-CZ").replace(/\s/g, "\u00a0")}${c.za}`;
}
function kruhFoto(ctx, img, x, y, r, popis) {
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = "#2a2d36"; ctx.fill();
  if (img) { ctx.clip(); const s = Math.min(img.width, img.height), sy = Math.min(img.height - s, img.height * 0.02); ctx.drawImage(img, (img.width - s) / 2, sy, s, s, x - r, y - r, r * 2, r * 2); }
  else { ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `900 ${r * 0.8}px ${PISMO}`; ctx.fillText((popis || "?").trim()[0]?.toUpperCase() || "?", x, y + r * 0.06); }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
}
function vyskaKarty(k) {
  const hlava = k.titul ? (k.podtitul ? 150 : 112) : 40, n = (k.radky || []).length;
  return { cislo: hlava + 400, zebricek: hlava + n * (k.pruhy ? 108 : 86) + 34, porovnani: hlava + 200 + n * 82 + 30, osa: hlava + n * 104 + 34, petka: hlava + 560 }[k.typ] || 300;
}
function kresliKartu(ctx, k, t, barvy, media) {
  const d = t - k.od, konec = orez((k.do - t) / 0.2), e = ven(d / 0.24);
  const x = 95, w = W - 190, h = vyskaKarty(k), y = Math.max(228, 500 - h / 2);
  const P = 44, pravy = x + w - P;
  ctx.save();
  ctx.globalAlpha = Math.min(e, konec); ctx.translate(0, (1 - e) * 46);
  ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 50; ctx.shadowOffsetY = 16;
  ctx.fillStyle = "rgba(17,18,23,.95)"; obdelnik(ctx, x, y, w, h, 34); ctx.fill();
  ctx.shadowColor = "transparent"; ctx.strokeStyle = "rgba(255,255,255,.11)"; ctx.lineWidth = 2; ctx.stroke();
  let yy = y + 40;
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  if (k.titul) {
    ctx.fillStyle = "#fff"; vejde(ctx, k.titul, w - 2 * P, 46, 900); ctx.fillText(k.titul, x + P, y + 74);
    if (k.podtitul) { ctx.fillStyle = "#a2a7b3"; vejde(ctx, k.podtitul, w - 2 * P, 27, 500); ctx.fillText(k.podtitul, x + P, y + 114); }
    yy = y + (k.podtitul ? 138 : 100);
    ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(x + P, yy, w - 2 * P, 2); yy += 12;
  }
  const radky = k.radky || [], beh = orez((d - 0.18) / 0.75), hotovo = beh >= 1;
  if (k.typ === "cislo") {
    const r = radky[0] || {}, cil = String(dobiha(r.hodnota, 1));
    ctx.textAlign = "center"; vejde(ctx, cil, w - 2 * P, 290, 900);
    ctx.fillStyle = hotovo ? barvy.text : "#fff"; ctx.fillText(dobiha(r.hodnota, beh), W / 2, yy + 240);
    const pop = String(r.popisek || "").toUpperCase(); ctx.fillStyle = "#fff"; vejde(ctx, pop, w - 2 * P, 74, 900); ctx.fillText(pop, W / 2, yy + 350);
  } else if (k.typ === "zebricek") {
    const max = Math.max(1, ...radky.map((r) => cislo(r.hodnota)?.n || 0)), vr = k.pruhy ? 108 : 86;
    radky.forEach((r, i) => {
      const di = orez((d - 0.12 - i * 0.12) / 0.2), b = orez((d - 0.2 - i * 0.12) / 0.7), ry = yy + i * vr, hl = i === (k.hlavni ?? 0);
      ctx.save(); ctx.globalAlpha *= di;
      if (hl && !k.pruhy) { ctx.fillStyle = barvy.karta; ctx.globalAlpha *= orez((d - 0.8) / 0.2); obdelnik(ctx, x + 20, ry + 7, w - 40, vr - 12, 16); ctx.fill(); ctx.globalAlpha = Math.min(e, konec) * di; }
      const cil = String(dobiha(r.hodnota, 1));
      ctx.textAlign = "right"; ctx.font = `900 54px ${PISMO}`; const sc = ctx.measureText(cil).width;
      ctx.fillStyle = hl && k.pruhy && b >= 1 ? barvy.text : "#fff"; ctx.fillText(dobiha(r.hodnota, b), pravy, ry + 62);
      ctx.textAlign = "left"; ctx.fillStyle = "#fff"; vejde(ctx, r.popisek || "", w - 2 * P - sc - 30, 38, 700); ctx.fillText(r.popisek || "", x + P, ry + 57);
      if (k.pruhy) {
        ctx.fillStyle = "rgba(255,255,255,.14)"; obdelnik(ctx, x + P, ry + 78, w - 2 * P, 16, 8); ctx.fill();
        ctx.fillStyle = hl ? barvy.karta : "#e9eaee"; obdelnik(ctx, x + P, ry + 78, Math.max(16, (w - 2 * P) * ((cislo(r.hodnota)?.n || 0) / max) * ven(b)), 16, 8); ctx.fill();
      } else if (i < radky.length - 1 && !hl) { ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(x + P, ry + vr, w - 2 * P, 2); }
      ctx.restore();
    });
  } else if (k.typ === "porovnani") {
    const xl = x + 170, xp = x + w - 170;
    kruhFoto(ctx, media.get(k.fotoL), xl, yy + 76, 62, k.levy); kruhFoto(ctx, media.get(k.fotoP), xp, yy + 76, 62, k.pravy);
    ctx.textAlign = "center"; ctx.fillStyle = "#8d93a0"; ctx.font = `900 40px ${PISMO}`; ctx.fillText("VS", W / 2, yy + 92);
    ctx.fillStyle = "#fff"; vejde(ctx, k.levy || "", 290, 34, 700); ctx.fillText(k.levy || "", xl, yy + 180); vejde(ctx, k.pravy || "", 290, 34, 700); ctx.fillText(k.pravy || "", xp, yy + 180);
    radky.forEach((r, i) => {
      const ry = yy + 206 + i * 82, b = orez((d - 0.25 - i * 0.13) / 0.6), a = cislo(r.hodnota)?.n ?? 0, c = cislo(r.hodnota2)?.n ?? 0;
      ctx.save(); ctx.globalAlpha *= orez((d - 0.18 - i * 0.13) / 0.18);
      ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(x + P, ry, w - 2 * P, 2);
      ctx.textAlign = "center"; ctx.fillStyle = "#c3c7d0"; vejde(ctx, r.popisek || "", 330, 32, 500); ctx.fillText(r.popisek || "", W / 2, ry + 53);
      for (const [cx, h2, vyh] of [[xl, r.hodnota, a > c], [xp, r.hodnota2, c > a]]) {
        ctx.font = `900 46px ${PISMO}`; const s = Math.max(130, ctx.measureText(String(dobiha(h2, 1))).width + 50);
        if (vyh && b >= 1) { ctx.fillStyle = barvy.karta; obdelnik(ctx, cx - s / 2, ry + 10, s, 62, 31); ctx.fill(); }
        ctx.fillStyle = "#fff"; ctx.fillText(dobiha(h2, b), cx, ry + 57);
      }
      ctx.restore();
    });
  } else if (k.typ === "osa") {
    const ox = x + P + 14;
    ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fillRect(ox - 3, yy + 48, 6, (radky.length - 1) * 104);
    ctx.fillStyle = barvy.karta; ctx.fillRect(ox - 3, yy + 48, 6, (radky.length - 1) * 104 * orez((d - 0.2) / (0.35 * Math.max(1, radky.length))));
    radky.forEach((r, i) => {
      const b = orez((d - 0.2 - i * 0.35) / 0.3), ry = yy + i * 104 + 48;
      ctx.save(); ctx.globalAlpha *= 0.25 + 0.75 * b;
      ctx.fillStyle = b > 0.4 ? barvy.karta : "#50545f"; ctx.beginPath(); ctx.arc(ox, ry, 14, 0, 7); ctx.fill();
      ctx.textAlign = "left"; ctx.fillStyle = "#fff"; ctx.font = `900 50px ${PISMO}`; const s = String(r.hodnota || ""); ctx.fillText(s, ox + 40, ry + 18);
      const sw = ctx.measureText(s).width; ctx.fillStyle = "#c9ccd5"; vejde(ctx, r.popisek || "", w - 2 * P - sw - 90, 36, 500); ctx.fillText(r.popisek || "", ox + 40 + sw + 24, ry + 14);
      ctx.restore();
    });
  } else if (k.typ === "petka") {
    // půlka hřiště: mantinel se zaoblením, modrá čára, kruhy na vhazování, brankoviště
    const kx = x + 60, ky = yy + 18, kw = w - 120, kh = 520;
    ctx.save(); obdelnik(ctx, kx, ky, kw, kh, [16, 16, 130, 130]); ctx.fillStyle = "rgba(214,232,255,.07)"; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.32)"; ctx.lineWidth = 4; ctx.stroke(); ctx.clip();
    ctx.fillStyle = "rgba(70,130,255,.75)"; ctx.fillRect(kx, ky + 150, kw, 8);
    ctx.fillStyle = "rgba(230,50,60,.6)"; ctx.fillRect(kx, ky + kh - 62, kw, 5);
    ctx.strokeStyle = "rgba(230,50,60,.45)"; for (const q of [0.22, 0.78]) { ctx.beginPath(); ctx.arc(kx + kw * q, ky + 330, 82, 0, 7); ctx.stroke(); }
    ctx.fillStyle = "rgba(90,150,255,.35)"; ctx.beginPath(); ctx.arc(kx + kw / 2, ky + kh - 62, 58, Math.PI, 0); ctx.fill(); ctx.restore();
    const mista = { LK: [0.18, 74], C: [0.5, 60], PK: [0.82, 74], LO: [0.28, 262], PO: [0.72, 262], B: [0.5, 412] };
    radky.forEach((r, i) => {
      const m = mista[String(r.popisek || "").toUpperCase()] || Object.values(mista)[i]; if (!m) return;
      const b = skok((d - 0.15 - i * 0.12) / 0.25), cx = kx + kw * m[0], cy = ky + m[1], hl = i === k.hlavni;
      if (b <= 0) return;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(b, b);
      ctx.fillStyle = hl ? barvy.karta : "#f2f3f6"; ctx.beginPath(); ctx.arc(0, 0, 38, 0, 7); ctx.fill();
      ctx.fillStyle = hl ? "#fff" : "#111217"; ctx.textAlign = "center"; ctx.font = `900 32px ${PISMO}`; ctx.fillText(r.popisek || "", 0, 11);
      ctx.font = `700 32px ${PISMO}`; const s = vejde(ctx, r.hodnota || "", 250, 32, 700), sw = ctx.measureText(r.hodnota || "").width;
      ctx.fillStyle = hl ? barvy.karta : "rgba(8,9,12,.85)"; obdelnik(ctx, -sw / 2 - 16, 46, sw + 32, s + 18, 12); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(r.hodnota || "", 0, 46 + s + 3);
      ctx.restore();
    });
  }
  ctx.restore();
}

// ------------------------------------------------------- jeden snímek --

// media: Map mediaId → obrázek / výřez s obrysem. editor: true = v závěru bez nahrávky ukáže volné místo (v exportu nikdy).
function kresliSnimek(ctx, p, reel, osa, t, el, media, { editor = false, sHlasem = false } = {}) {
  const podcast = jePodcast(p), barvy = BARVY[p.barva] || BARVY.cervena, zaver = t >= osa.konecReci;
  ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  const plocha = !zaver && osa.fotky.find((f) => f.druh === "plocha" && t >= f.od && t < f.do);
  const img = plocha && media.get(plocha.mediaId);
  if (zaver && podcast) { kresliZaverPodcast(ctx, reel, t - osa.konecReci, el, vyrezVCase(reel, casZdroje(osa, t)), osa, editor && !sHlasem, p.nahledYT && media.get(p.nahledYT.mediaId)); return ctx.restore(); }
  if (zaver) ctx.filter = "grayscale(1) contrast(1.05) brightness(.82)";
  if (img) {
    const k = (t - plocha.od) / (plocha.do - plocha.od), sirokaFotka = img.width / img.height > 1.25;
    const z = 1.03 + 0.09 * k;
    if (sirokaFotka && plocha.cela) {
      rozmaz(ctx, img, ...vypln(img), 0.45); const s = (W / img.width) * 1.15 * z; ctx.drawImage(img, W / 2 - (img.width * s) / 2, 800 - (img.height * s) / 2, img.width * s, img.height * s);
    } else ctx.drawImage(img, ...vypln(img, plocha.fokus ?? 0.5, plocha.fokusY ?? 0.35, z), 0, 0, W, H);
    const bl = 1 - (t - plocha.od) / 0.15; if (bl > 0) { ctx.fillStyle = `rgba(255,255,255,${0.7 * bl})`; ctx.fillRect(0, 0, W, H); }
  } else if (el) kresliZaber(ctx, el, vyrezVCase(reel, casZdroje(osa, t)));
  ctx.filter = "none";
  if (!zaver) {
    if (podcast) { const g = ctx.createLinearGradient(0, 860, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.35, "rgba(0,0,0,.42)"); g.addColorStop(1, "rgba(0,0,0,.72)"); ctx.fillStyle = g; ctx.fillRect(0, 860, W, H - 860); } // titulky čitelné i na světlém záběru
    const karta = osa.karty.find((k) => t >= k.od && t < k.do);
    if (karta) {
      const a = Math.min(ven((t - karta.od) / 0.2), orez((karta.do - t) / 0.2));
      if (el) { ctx.save(); ctx.globalAlpha = a; rozmaz(ctx, el, ...vypln(el, vyrezVCase(reel, casZdroje(osa, t)).x), 0.42); ctx.restore(); }
      kresliKartu(ctx, karta, t, barvy, media);
    }
    for (const f of osa.fotky) {
      if (f.druh === "plocha" || t < f.od || t >= f.do) continue;
      const m = (f.druh === "vyrez" && (podcast ? media.get(`b:${f.mediaId}`) : media.get(`v:${f.mediaId}`))) || (podcast && f.druh === "vyrez" ? null : media.get(f.mediaId)); if (!m) continue;
      const vj = skok((t - f.od) / 0.22), od = orez((f.do - t) / 0.16);
      if (f.druh === "logo") {
        const s = Math.min(360 / m.width, 330 / m.height), k = Math.max(0, vj) * od; ctx.save(); ctx.globalAlpha = Math.min(1, od * 1.4); ctx.translate(W / 2, 1500); ctx.scale(k, k);
        ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 30; ctx.drawImage(m, (-m.width * s) / 2, (-m.height * s) / 2, m.width * s, m.height * s); ctx.restore();
      } else if (podcast && f.druh === "vyrez") {
        // připravený výřez přes celou šířku: vyjede zespodu, bez obrysu, jméno je nad hlavou
        ctx.save(); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 46;
        ctx.drawImage(m, 0, Y_BUSTA + ((1 - Math.min(1, vj)) + (1 - od)) * (H - Y_BUSTA)); ctx.restore();
      } else if (f.druh === "ramecek") kresliRamecek(ctx, m, vj, od, f.ram);
      else {
        // hlava těsně pod titulky, tělo pokračuje pod spodní okraj
        const s = Math.min(760 / m.width, 900 / m.height), horni = 1318, vidi = H - horni;
        ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 36;
        ctx.drawImage(m, W / 2 - (m.width * s) / 2, Math.max(horni, H - m.height * s + 14) + (1 - vj) * vidi + (1 - od) * vidi, m.width * s, m.height * s); ctx.restore();
      }
    }
    const st = !karta && reel.stitekNahore === true && (osa.stitky || []).find((x) => t >= x.od && t < x.do);
    if (st) window.DHTitulky.kresliMisto(ctx, st.misto, t - st.od, st.do - t, 430);
    if (reel.titulkyZap !== false) { const g = osa.skupiny.find((q) => t >= q.od - 0.001 && t < q.do); if (g) kresliTitulky(ctx, g, t, barvy); }
  } else kresliZaver(ctx, reel, t - osa.konecReci, barvy, osa, editor && !sHlasem);
  ctx.restore();
}
// celá fotka v rámečku, nic se nevyřezává
function kresliRamecek(ctx, m, vj, od, ram) {
  const v = ram || celaVRamecku(m.width, m.height), ar = (v.w * m.width) / (v.h * m.height), h = 560, w = h * ar, k = Math.max(0, vj) * od;
  ctx.save(); ctx.globalAlpha = Math.min(1, od * 1.4); ctx.translate(W / 2, 1200 + h / 2); ctx.rotate(-0.018); ctx.scale(k, k);
  ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 44; ctx.shadowOffsetY = 12; ctx.fillStyle = "#fff"; obdelnik(ctx, -w / 2 - 7, -h / 2 - 7, w + 14, h + 14, 34); ctx.fill();
  ctx.shadowColor = "transparent"; obdelnik(ctx, -w / 2, -h / 2, w, h, 28); ctx.clip(); ctx.imageSmoothingQuality = "high";
  ctx.drawImage(m, v.x * m.width, v.y * m.height, v.w * m.width, v.h * m.height, -w / 2, -h / 2, w, h); ctx.restore();
}
const celaVRamecku = (mw, mh) => { const ar = orez(mw / mh, 0.8, 1.5), w = Math.min(1, (mh * ar) / mw), h = Math.min(1, mw / ar / mh); return { x: (1 - w) / 2, y: orez(0.35 - h / 2, 0, 1 - h), w, h }; };
// Výřez fotky do rámečku podle obličejů (0–1): hlava nikdy uříznutá, malý hráč se přiblíží, dva vedle sebe zůstanou oba.
function ramPodleTvari(tv, mw, mh) {
  const cela = celaVRamecku(mw, mh), v = (tv || []).filter((f) => f.x1 > f.x0 && f.y1 > f.y0); if (!v.length) return cela;
  const nej = v.reduce((a, b) => (b.y1 - b.y0 > a.y1 - a.y0 ? b : a)), s = v.filter((f) => f.y1 - f.y0 > (nej.y1 - nej.y0) * 0.65);
  const x0 = Math.min(...s.map((f) => f.x0)), x1 = Math.max(...s.map((f) => f.x1)), y0 = Math.min(...s.map((f) => f.y0)), y1 = Math.max(...s.map((f) => f.y1)), fh = nej.y1 - nej.y0;
  // obličej má mít asi 27 % výšky rámečku; přiblíží se nejvýš tak, aby zůstalo aspoň 420 bodů fotky
  let h = Math.min(cela.h, Math.max(fh / 0.27, (y1 - y0) + fh * 1.6, 420 / mh)); let w = (h * mh * ((cela.w * mw) / (cela.h * mh))) / mw;
  const potreba = x1 - x0 + ((nej.x1 - nej.x0) * 0.8); if (potreba > w) { const z = Math.min(cela.w / w, potreba / w); w *= z; h *= z; }
  return { x: +orez((x0 + x1) / 2 - w / 2, 0, 1 - w).toFixed(4), y: +orez(Math.min((y0 + y1) / 2 - h * 0.4, y0 - fh * 0.75), 0, 1 - h).toFixed(4), w: +w.toFixed(4), h: +h.toFixed(4) };
}
// Závěr ve stylu Podcast: červené pozadí z loga se vzorem z loga Deník hokeje, video dál běží v kartě, pod ním výzva a kanál
const zaverText = (reel) => String(reel.zaver?.text1 ?? "Celý příběh na YT:").replace(/\bYT\b/gi, "YouTube").replace(/[\s:]+$/, "").toUpperCase();
function radkyZaveru(reel) {
  const s = zaverText(reel).split(/\s+/).filter(Boolean); if (s.length < 3) return s.length ? [s.join(" ")] : [];
  let nej = null; for (let i = 1; i < s.length; i++) { const a = s.slice(0, i).join(" "), b = s.slice(i).join(" "), m = Math.max(a.length, b.length) + (PREDLOZKY.test(s[i - 1]) ? 6 : 0); if (!nej || m < nej.m) nej = { m, r: [a, b] }; }
  return nej.r;
}
let vzorek = null;
const DLAZDICE = [430, 480]; // dvě řady log, druhá posunutá o půl (cihlová vazba), navazuje na všechny strany
function vzorZaveru() {
  if (vzorek) return vzorek;
  const [w, h] = DLAZDICE, c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d"), G = window.DHG;
  if (!G?.logoCesty) return c;
  const m = 250 / G.LOGO_W, logo = (px, py) => { x.save(); x.translate(px, py); x.rotate(-0.2); x.scale(m, m); x.translate(-G.LOGO_W / 2, -G.LOGO_H / 2); x.fillStyle = "#000"; for (const q of G.logoCesty) x.fill(q); x.restore(); };
  for (const [px, py] of [[w / 2, h / 4], [0, (h * 3) / 4], [w, (h * 3) / 4]]) for (const dy of [-h, 0, h]) logo(px, py + dy);
  return (vzorek = c);
}
// thumbnail = nahraný náhled videa z YouTube; bez něj v kartě běží záběr z longformu
function kresliZaverPodcast(ctx, reel, d, el, vyrez, osa, volno, thumbnail) {
  const vjezd = ven((d + 1 / FPS) / 0.28), x0 = (1 - vjezd) * (W + 320);
  if (vjezd < 1 && el) kresliZaber(ctx, el, vyrez);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(W + 400, 0); ctx.lineTo(W + 400, H); ctx.lineTo(x0 - 320 * (1 - vjezd), H); ctx.closePath(); ctx.clip();
  const g = ctx.createRadialGradient(W / 2, 820, 80, W / 2, 900, 1250); g.addColorStop(0, "#b3171b"); g.addColorStop(0.5, "#8f1114"); g.addColorStop(1, "#4d0507"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.2; const vz = vzorZaveru(), [dw, dh] = DLAZDICE, px = (d * 24) % dw, py = (d * 24) % dh; for (let y = py - dh; y < H; y += dh) for (let x = px - dw; x < W; x += dw) ctx.drawImage(vz, x, y); ctx.globalAlpha = 1;
  // karta s běžícím videem
  const kv = skok((d - 0.12) / 0.32), kw = 860, kh = 484;
  if (d > 0.12) {
    ctx.save(); ctx.translate(W / 2 + (1 - kv) * 700, 610); ctx.rotate(-0.02 + (1 - kv) * 0.16 + Math.sin(d * 1.6) * 0.006);
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 60; ctx.shadowOffsetY = 22; ctx.fillStyle = "#fff"; obdelnik(ctx, -kw / 2 - 12, -kh / 2 - 12, kw + 24, kh + 24, 30); ctx.fill(); ctx.shadowColor = "transparent";
    obdelnik(ctx, -kw / 2, -kh / 2, kw, kh, 20); ctx.clip(); ctx.fillStyle = "#111"; ctx.fillRect(-kw / 2, -kh / 2, kw, kh);
    const vk = thumbnail || el;
    if (vk) { const sw = vk.videoWidth || vk.width, sh = vk.videoHeight || vk.height; if (sw && sh) { const m = Math.max(kw / sw, kh / sh), vw = kw / m, vh = kh / m; ctx.imageSmoothingQuality = "high"; ctx.drawImage(vk, (sw - vw) / 2, (sh - vh) / 2, vw, vh, -kw / 2, -kh / 2, kw, kh); } }
    ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.fillRect(-kw / 2, kh / 2 - 10, kw, 10); ctx.fillStyle = "#f00"; ctx.fillRect(-kw / 2, kh / 2 - 10, kw * (0.12 + 0.5 * orez(d / osa.zaver)), 10);
    ctx.restore();
  }
  // výzva: řádky vyjedou zespodu
  const radky = radkyZaveru(reel); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.font = `900 100px ${PISMO_Z}`; const v = Math.min(128, ...radky.map((q) => (900 / Math.max(1, ctx.measureText(q).width)) * 100));
  radky.forEach((q, i) => {
    const e = ven((d - 0.3 - i * 0.13) / 0.14); if (d < 0.3 + i * 0.13) return;
    ctx.save(); ctx.globalAlpha = 0.4 + 0.6 * e; ctx.font = `900 ${v}px ${PISMO_Z}`; ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = v * 0.16; ctx.shadowOffsetY = v * 0.06;
    ctx.fillText(q, W / 2, 1080 + i * v * 1.04 + (1 - e) * v * 0.32); ctx.restore();
  });
  // bílé tlačítko s názvem kanálu (červené by na červeném pozadí zaniklo)
  const t0 = 0.3 + radky.length * 0.13, kanal = String(reel.zaver?.text2 ?? "DENÍK HOKEJE").toUpperCase();
  if (d >= t0 && kanal) {
    const k = skok((d - t0) / 0.22), y = 1080 + (radky.length - 1) * v * 1.04 + 130; let vk = 66; ctx.font = `900 ${vk}px ${PISMO_Z}`; vk = Math.min(vk, (690 / ctx.measureText(kanal).width) * vk); ctx.font = `900 ${vk}px ${PISMO_Z}`;
    const tw = ctx.measureText(kanal).width, sir = tw + 176, vys = 124, puls = 1 + 0.018 * Math.sin((d - t0) * 5.2);
    ctx.save(); ctx.translate(W / 2, y); ctx.scale(k * puls, k * puls); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 10; ctx.fillStyle = "#fff"; obdelnik(ctx, -sir / 2, -vys / 2, sir, vys, 26); ctx.fill(); ctx.shadowColor = "transparent";
    ctx.fillStyle = "#f4111d"; obdelnik(ctx, -sir / 2 + 34, -31, 86, 62, 17); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(-sir / 2 + 65, -17); ctx.lineTo(-sir / 2 + 65, 17); ctx.lineTo(-sir / 2 + 95, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#141414"; ctx.textAlign = "left"; ctx.fillText(kanal, -sir / 2 + 142, vk * 0.36); ctx.restore();
  }
  ctx.restore();
  if (volno) kresliVolno(ctx, osa, 130);
}
function kresliVolno(ctx, osa, y) {
  ctx.save(); ctx.setLineDash([18, 14]); ctx.lineWidth = 4; ctx.strokeStyle = "#ffd400"; ctx.fillStyle = "rgba(0,0,0,.6)"; obdelnik(ctx, 110, y, W - 220, 150, 24); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ffd400"; ctx.textAlign = "center"; ctx.font = `700 38px ${PISMO}`; ctx.fillText(`🎙 Místo pro voice-over · ${osa.zaver.toFixed(1)} s`, W / 2, y + 66);
  ctx.fillStyle = "#fff"; ctx.font = `500 28px ${PISMO}`; ctx.fillText("Jen v editoru, v exportu nebude", W / 2, y + 114); ctx.restore();
}
function kresliZaver(ctx, reel, d, barvy, osa, volno) {
  const k = skok((d + 1 / FPS) / 0.13), z = reel.zaver || {};
  ctx.save(); ctx.translate(W / 2, 1230); ctx.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); ctx.translate(-W / 2, -1230);
  ctx.globalAlpha = orez((d + 1 / FPS) / 0.08);
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  const text = (s, y, v, barva) => { ctx.font = `900 ${v}px ${PISMO_Z}`; ctx.lineWidth = v * 0.2; ctx.strokeStyle = "#000"; ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = v * 0.15; ctx.strokeText(s, W / 2, y); ctx.shadowColor = "transparent"; ctx.fillStyle = barva; ctx.fillText(s, W / 2, y); };
  const maly = String(z.text1 ?? "Celý příběh na YT:").toUpperCase(), velky = String(z.text2 ?? "DENÍK HOKEJE").toUpperCase().split(/\s+/);
  const radky = velky.length > 1 ? [velky.slice(0, Math.ceil(velky.length / 2)).join(" "), velky.slice(Math.ceil(velky.length / 2)).join(" ")] : velky;
  ctx.font = `900 100px ${PISMO_Z}`;
  const v = Math.min(172, ...radky.map((r) => (880 / ctx.measureText(r).width) * 100)), vm = Math.min(56, (820 / ctx.measureText(maly).width) * 100);
  text(maly, 1118, vm, "#fff");
  radky.forEach((r, i) => text(r, 1118 + v * 0.98 + i * v * 0.94, v, barvy.zaver));
  ctx.restore();
  if (volno) kresliVolno(ctx, osa, 300);
}

// ------------------------------------------------- výřez podle hráčů --

let detektor = null;
function nactiDetektor() {
  detektor = detektor || (async () => { // YOLOS-tiny, Apache-2.0, 6–13 MB
    const { pipeline, env } = await import(J().TRANSFORMERS); env.useWasmCache = false;
    // na grafice 30 ms na snímek, na procesoru 0,4 s
    const d = (await J().grafika()) ? await pipeline("object-detection", "Xenova/yolos-tiny", { dtype: "fp16", device: "webgpu" }).catch(() => null) : null;
    const v = d || await pipeline("object-detection", "Xenova/yolos-tiny", { dtype: "q8", device: "wasm" });
    (v.processor.image_processor || v.processor).size = { shortest_edge: 320, longest_edge: 570 };
    return v;
  })();
  detektor.catch(() => { detektor = null; });
  return detektor;
}
// Obličeje v detailu: MediaPipe BlazeFace (Apache-2.0, 230 kB). Jen hledá polohu, nikoho nepoznává.
let hledacTvari = null;
async function tvare(platno) {
  hledacTvari = hledacTvari || (async () => {
    const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21", { FaceDetector, FilesetResolver } = await import(`${CDN}/vision_bundle.mjs`);
    return FaceDetector.createFromOptions(await FilesetResolver.forVisionTasks(`${CDN}/wasm`), { baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite" }, runningMode: "IMAGE", minDetectionConfidence: 0.55 });
  })();
  hledacTvari.catch(() => { hledacTvari = null; });
  try {
    const d = (await hledacTvari).detect(platno).detections, w = platno.width, h = platno.height;
    return d.map((q) => ({ x0: q.boundingBox.originX / w, x1: (q.boundingBox.originX + q.boundingBox.width) / w, y0: q.boundingBox.originY / h, y1: (q.boundingBox.originY + q.boundingBox.height) / h, skore: q.categories[0]?.score || 0 })).sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0));
  } catch (e) { console.warn("Hledání obličeje:", e?.message); return []; }
}
// Výřez posune tak, aby největší obličej (a sousední, pokud se vejde) nebyl uříznutý.
function sObliceji(o, ob, cw, osoby = []) {
  // když jsou v záběru postavy, obličej musí ležet v horní části některé z nich
  const v = ob.filter((f) => f.x1 - f.x0 > 0.055 && (!osoby.length || osoby.some((q) => { const x = (f.x0 + f.x1) / 2, y = (f.y0 + f.y1) / 2; return q.skore > 0.6 && x > q.x0 && x < q.x1 && y > q.y0 - 0.03 && y < q.y0 + (q.y1 - q.y0) * 0.8; }))); if (!v.length) return o;
  let a = v[0].x0, b = v[0].x1;
  for (const f of v.slice(1)) { const n0 = Math.min(a, f.x0), n1 = Math.max(b, f.x1); if (n1 - n0 < cw * 0.9 && f.x1 - f.x0 > (v[0].x1 - v[0].x0) * 0.55) { a = n0; b = n1; } }
  if (b - a > cw * 1.05) return null;                       // obličej širší než výřez → celý záběr
  const okraj = Math.min(cw * 0.12, (cw - (b - a)) / 2), stred = o ? o.x : (a + b) / 2;
  const x = orez(orez(stred, b + okraj - cw / 2, a - okraj + cw / 2), cw / 2, 1 - cw / 2);
  return { x, pokryti: 1, velikost: Math.max(o?.velikost || 0, 0.5) };
}
const vyrezSirka = (sw, sh) => Math.min(1, (sh * 9) / 16 / sw);
// Nejlepší okno 9:16 pro nalezené osoby. null = nikdo, kdo by se do výřezu vešel.
function okno(osoby, cw) {
  const os = osoby.filter((o) => o.skore > 0.6 && (o.x1 - o.x0) * (o.y1 - o.y0) > 0.015);
  if (!os.length) return null;
  const vaha = (o) => Math.sqrt((o.x1 - o.x0) * (o.y1 - o.y0)) ** 1.6 * o.skore;
  const nej = os.reduce((a, b) => (vaha(b) > vaha(a) ? b : a));
  let best = null;
  for (let x = cw / 2; x <= 1 - cw / 2 + 1e-6; x += 0.01) {
    let s = 0; for (const o of os) s += vaha(o) * (Math.max(0, Math.min(o.x1, x + cw / 2) - Math.max(o.x0, x - cw / 2)) / (o.x1 - o.x0));
    s -= Math.abs(x - (nej.x0 + nej.x1) / 2) * 0.12; // při shodě drž největší postavu uprostřed
    if (!best || s > best.s) best = { s, x };
  }
  const celk = os.reduce((a, o) => a + vaha(o), 0);
  // největší postava sama přes půl záběru: střed na ni
  if (nej.x1 - nej.x0 > cw) best.x = orez((nej.x0 + nej.x1) / 2, cw / 2, 1 - cw / 2);
  return { x: best.x, pokryti: Math.max(best.s / celk, nej.x1 - nej.x0 > cw ? 0.6 : 0), velikost: nej.y1 - nej.y0 };
}
// Velký jednobarevný nápis přímo ve videu (rok, body, jméno). Výřez by ho uřízl. d = RGBA 128 × 72.
function napis(d) {
  const W0 = 128, H0 = 72, barvy = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b); if (mx <= 120 || mx - Math.min(r, g, b) <= 110) continue;
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4), o = barvy.get(k) || [0, 0, 0, 0]; o[0]++; o[1] += r; o[2] += g; o[3] += b; barvy.set(k, o);
  }
  const zkus = [...barvy.values()].sort((a, b) => b[0] - a[0]).slice(0, 2).filter((o) => o[0] > 60).map((o) => [o[1] / o[0], o[2] / o[0], o[3] / o[0]]);
  for (const [r, g, b, tol] of [...zkus.map((q) => [...q, 7]), [255, 255, 255, 7], ...zkus.map((q) => [...q, 16])]) {
    const radky = [];
    for (let y = 4; y < H0 - 4; y++) {
      let beh = 0, n = 0, l = -1, p = -1, v = false;
      for (let x = 0; x < W0; x++) { const i = (y * W0 + x) * 4, m = Math.abs(d[i] - r) <= tol && Math.abs(d[i + 1] - g) <= tol && Math.abs(d[i + 2] - b) <= tol; if (m) { n++; if (!v) beh++; if (l < 0) l = x; p = x; } v = m; }
      const s = p - l; radky.push(beh >= 3 && beh <= 22 && s > W0 * 0.2 && n > s * 0.22 && n < s * 0.85 && n / beh >= 2 ? [l, p] : null);
    }
    let nej = null, a = -1;
    for (let i = 0; i <= radky.length; i++) { if (radky[i]) { if (a < 0) a = i; } else if (a >= 0) { if (!nej || i - a > nej[1] - nej[0]) nej = [a, i]; a = -1; } }
    if (!nej || nej[1] - nej[0] < H0 * 0.13 || nej[1] - nej[0] > H0 * 0.75) continue;
    const u = radky.slice(...nej), l = u.map((q) => q[0]).sort((m, n) => m - n), pr = u.map((q) => q[1]).sort((m, n) => m - n);
    const roz = (q) => q[Math.floor(q.length * 0.85)] - q[Math.floor(q.length * 0.15)];
    if (roz(l) > W0 * 0.05 || roz(pr) > W0 * 0.05) continue; // kraje nápisu jsou svislé
    return { x0: l[u.length >> 1] / W0, x1: pr[u.length >> 1] / W0, v: (nej[1] - nej[0]) / H0, presna: tol === 7 };
  }
  return null;
}
// Najde střihy (snímek po snímku) a v každém záběru dráhu výřezu.
async function analyzujZabery(zdroj, od, doCas, stav = () => {}, deleni = null) {
  doCas = Math.min(zdroj.delka, doCas);
  const det = await nactiDetektor().catch((e) => { console.warn("Detekce hráčů nejde načíst:", e?.message); return null; });
  const c = document.createElement("canvas"); c.width = 48; c.height = 27; const x = c.getContext("2d", { willReadFrequently: true });
  const c2 = document.createElement("canvas"); c2.width = 128; c2.height = 72; const x2 = c2.getContext("2d", { willReadFrequently: true });
  const zabery = []; let pred = null, akt = null, posledni = od;
  const sirka = Math.min(512, zdroj.sirka), cw = vyrezSirka(zdroj.sirka, zdroj.vyska);
  for await (const f of zdroj.snimkyRozsahu(od, doCas, { width: sirka })) {
    const ts = Math.max(od, f.timestamp);
    x.drawImage(f.canvas, 0, 0, 48, 27); const d = x.getImageData(0, 0, 48, 27).data;
    let rozdil = 0, cervena = 0, jas = 0;
    for (let i = 0; i < d.length; i += 4) { if (pred) rozdil += Math.abs(d[i] - pred[i]) + Math.abs(d[i + 1] - pred[i + 1]) + Math.abs(d[i + 2] - pred[i + 2]); jas += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; if (d[i] > 80 && d[i] > 2.1 * d[i + 1] && d[i] > 2.1 * d[i + 2]) cervena++; }
    rozdil /= (d.length / 4) * 3; cervena /= d.length / 4; jas = jas / (d.length / 4);
    // střih = náhlá změna; „klid“ záběru se počítá průběžně, aby rychlá kamera nebyla střih
    if (!akt || (deleni != null && akt.od < deleni - 0.02 && ts >= deleni) || (rozdil > 26 && rozdil > akt.klid * 3.2 && ts - akt.od > 0.12)) { if (akt) akt.do = ts; akt = { od: ts, do: doCas, klid: 6, snimky: [], napisy: [], cervena: 0, n: 0, tma: 0 }; zabery.push(akt); }
    else akt.klid = akt.klid * 0.85 + rozdil * 0.15;
    akt.n++; akt.cervena += cervena > 0.72 ? 1 : 0; akt.tma += jas < 48 ? 1 : 0;
    if (akt.n % 4 === 1) { x2.drawImage(f.canvas, 0, 0, 128, 72); const q = napis(x2.getImageData(0, 0, 128, 72).data); if (q) akt.napisy.push({ ...q, ts, cerveny: cervena > 0.35 }); }
    const dalsi = akt.snimky.length ? akt.snimky[akt.snimky.length - 1].ts + 0.55 : akt.od + 0.08;
    if (ts >= dalsi) akt.snimky.push({ ts, url: await naUrl(f.canvas), tvare: await tvare(f.canvas) });
    pred = d.slice(); posledni = f.timestamp;
  }
  if (!zabery.length) return [];
  zabery[0].od = od;
  const celkem = zabery.reduce((s, z) => s + z.snimky.length, 0); let hotovo = 0;
  for (const z of zabery) {
    const body = [];
    for (const s of z.snimky) {
      if (det) {
        try {
          const r = await det(s.url, { threshold: 0.5, percentage: true });
          const osoby = r.filter((q) => q.label === "person").map((q) => ({ x0: q.box.xmin, x1: q.box.xmax, y0: q.box.ymin, y1: q.box.ymax, skore: q.score }));
          body.push({ ts: s.ts, o: sObliceji(okno(osoby, cw), s.tvare, cw, osoby) });
        } catch (e) { console.warn("Detekce:", e?.message); }
      }
      URL.revokeObjectURL(s.url);
      hotovo++; stav(`🎯 Hledám hráče v záběrech… ${hotovo} / ${celkem}`, hotovo / celkem);
    }
    z.auto = drahaVyrezu(body, z, cw);
    z.osoby = z.auto;
    // nápis stojí na místě, dres s podobnou barvou se mezi vzorky pořád mění
    let rada = [], nejRada = [];
    for (const q of z.napisy) { const m = rada[rada.length - 1]; rada = m && m.presna === q.presna && Math.abs(m.x0 - q.x0) < 0.016 && (Math.abs(m.x1 - q.x1) < 0.016 || (q.presna && q.x1 > m.x1)) && Math.abs(m.v - q.v) < 0.015 && q.ts - m.ts < 0.4 ? [...rada, q] : [q]; if (rada.length > nejRada.length) nejRada = rada; }
    if (nejRada.length >= (nejRada[0]?.presna ? 3 : 6) && nejRada[0].x0 > 0.02 && nejRada[nejRada.length - 1].x1 < 0.985) {
      const x0 = nejRada[0].x0, x1 = nejRada[nejRada.length - 1].x1;
      z.auto = x1 - x0 < cw * 0.92 ? { rezim: "vyplnit", draha: [[z.od, +orez((x0 + x1) / 2, cw / 2, 1 - cw / 2).toFixed(3)]] } : { rezim: "rozmazane", draha: [] };
      z.napis = true;
    }
    if (z.tma > 0.5 && z.auto.rezim === "vyplnit" && !z.detail) z.auto = { rezim: "rozmazane", draha: [] }; // titulková stránka
    z.cerveny = Math.max(0, ...z.napisy.filter((q) => q.cerveny).map((q) => q.ts)); delete z.napisy; z.vyzva = z.cervena / z.n > 0.6; z.detail = +(z.snimky.map((q) => (q.tvare[0] ? q.tvare[0].x1 - q.tvare[0].x0 : 0)).sort((a, b) => a - b)[Math.floor((z.snimky.length - 1) / 2)] || 0).toFixed(2); // medián: jeden planý nález nestačí z.tma = +(z.tma / z.n).toFixed(2);
    delete z.snimky; delete z.klid; delete z.cervena; delete z.n;
    z.od = +z.od.toFixed(3); z.do = +z.do.toFixed(3);
  }
  // „ODEBÍRAT“ se po kliknutí změní na „ODEBÍRÁNO“: i tahle část záběru patří k výzvě
  for (let i = 1; i < zabery.length; i++) {
    const z = zabery[i], konec = z.cerveny + 0.35;
    if (!zabery[i - 1].vyzva || z.vyzva || !z.cerveny || z.cerveny > z.od + 4) continue;
    if (z.do - konec < 0.5) z.vyzva = true;
    else { zabery.splice(i, 1, { ...z, do: +konec.toFixed(3), vyzva: true }, { ...z, od: +konec.toFixed(3), cerveny: 0, auto: z.osoby }); }
  }
  for (const z of zabery) { delete z.cerveny; delete z.osoby; }
  // zlomky přechodů (bliknutí, prolnutí) převezmou výřez delšího souseda, ať obraz neposkakuje
  zabery.forEach((z, i) => {
    if (z.do - z.od >= 0.7 || z.vyzva || z.napis) return;
    const s = [...zabery.slice(i + 1), ...zabery.slice(0, i).reverse()].find((q) => q.do - q.od >= 0.7 && !q.vyzva); if (!s || (z.do - z.od >= 0.35 && s.auto.rezim === "vyplnit")) return;
    z.auto = { rezim: s.auto.rezim, draha: s.auto.rezim === "vyplnit" ? [[z.od, (s.od > z.od ? s.auto.draha[0] : s.auto.draha[s.auto.draha.length - 1])[1]]] : [] };
  });
  return zabery;
}
const naUrl = async (c) => URL.createObjectURL(c.convertToBlob ? await c.convertToBlob({ type: "image/jpeg", quality: 0.8 }) : await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.8)));
function drahaVyrezu(body, z, cw) {
  if (cw >= 0.95) return { rezim: "vyplnit", draha: [[z.od, 0.5]] };
  let dobre = body.filter((b) => b.o && b.o.pokryti >= 0.5 && b.o.velikost > 0.28);
  // skok o víc než půl výřezu za půl vteřiny není pohyb hráče, ale jiná postava → drží se nejdéle sledovaná
  const rady = []; for (const b of dobre) { const r = rady[rady.length - 1], m = r?.[r.length - 1]; if (m && Math.abs(m.o.x - b.o.x) < cw * 0.55) r.push(b); else rady.push([b]); }
  const hlavni = rady.sort((a, b) => b.length - a.length)[0]; if (hlavni && hlavni.length >= dobre.length * 0.4) { const byloDobrych = dobre.length; dobre = hlavni; if (byloDobrych >= body.length * 0.5 && dobre.length < body.length * 0.5) body = hlavni; }
  if (!body.length || dobre.length < Math.max(1, body.length * 0.5)) return { rezim: "rozmazane", draha: [] };
  // medián ze tří + malé pohyby se ignorují: kamera nesmí „plavat“
  const xs = dobre.map((b, i) => { const o = [dobre[i - 1], b, dobre[i + 1]].filter(Boolean).map((q) => q.o.x).sort((a, c) => a - c); return o[Math.floor(o.length / 2)]; });
  const draha = [[dobre[0].ts, xs[0]]];
  dobre.forEach((b, i) => { const p = draha[draha.length - 1]; if (Math.abs(xs[i] - p[1]) > cw * 0.22) { if (b.ts - p[0] > 0.6) draha.push([b.ts - 0.6, p[1]]); draha.push([b.ts, xs[i]]); } });
  return { rezim: "vyplnit", draha: draha.map(([t, x]) => [+t.toFixed(2), +x.toFixed(3)]) };
}

// ---------------------------------------------------------------- zvuk --

async function smichej(p, reel, osa, zdroj, { hlas = null, hudba = null } = {}) {
  const stopy = [];
  for (const [i, u] of osa.useky.entries()) {
    const posl = i === osa.useky.length - 1, buf = await zdroj.zvuk(u.od, u.do);
    stopy.push({ buffer: buf, od: u.t0, delka: u.t1 - u.t0, hlas: true, nabeh: 0.02, dobeh: posl ? 0.1 : 0.03 });
  }
  if (hlas) stopy.push({ buffer: hlas, od: osa.konecReci + 0.45, delka: hlas.duration, hlas: true, nabeh: 0.02, dobeh: 0.05 });
  // cinknutí peněz u cen
  if (osa.ceny?.length && reel.cinknuti !== false && window.DHTitulky) {
    try { const cink = await window.DHTitulky.cinknuti(48000); for (const t of osa.ceny) stopy.push({ buffer: cink, od: Math.max(0, t - 0.03), delka: Math.min(cink.duration, osa.celkem - t), hlasitost: 0.6, nabeh: 0.001, dobeh: 0.08 }); } catch { /* bez cinknutí */ }
  }
  // pop u každého slova (stejný zvuk jako v Reels, včetně vlastního nahraného)
  if (osa.popy?.length && reel.sfxTitulky !== false && window.DHTitulky?.hraje("pop")) {
    try { const pop = await window.DHTitulky.zvukTitulku("pop", 48000); for (const t of osa.popy) stopy.push({ buffer: pop, od: t, delka: Math.min(pop.duration, osa.celkem - t), hlasitost: 0.32, nabeh: 0.001, dobeh: 0.03 }); } catch { /* bez popu */ }
  }
  return A().smichej({ celkem: osa.celkem, stopy, hudba: hudba ? { ...hudba, utlumOd: osa.konecReci, utlum: 0.45 } : null });
}

// -------------------------------------------------------------- export --

async function exportuj(p, reel, zdroj, media, { hlas = null, hudba = null, pokrok = () => {}, zruseno = () => false } = {}) {
  const format = await R().zjistiFormat();
  if (!format.video || !format.audio) throw new Error(format.poznamka);
  if (format.audio.mux !== "aac") throw new Error("Tenhle prohlížeč neumí zvuk AAC, který chce Instagram. Otevři aplikaci v Chrome nebo Edge na Macu či Windows.");
  const Mp4Muxer = await R().nactiMuxer(); await nactiPisma();
  const osa = osaReelu(p, reel, hlas?.duration || 0);
  await window.DHTitulky?.pripravTexty([osa.slova.map((w) => w.text).join(" ")]);
  pokrok(0, "Míchám zvuk…");
  const mix = await smichej(p, reel, osa, zdroj, { hlas, hudba });
  const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: W, height: H, frameRate: FPS }, audio: { codec: "aac", sampleRate: 48000, numberOfChannels: 2 }, fastStart: "in-memory", firstTimestampBehavior: "offset" });
  let chyba = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { chyba = e; } });
  venc.configure({ codec: format.video, width: W, height: H, bitrate: 12_000_000, framerate: FPS, latencyMode: "quality", avc: { format: "avc" } });
  const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { chyba = e; } });
  aenc.configure({ codec: format.audio.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
  try {
    const NABEH = 2112; // kodér AAC přidá na začátek 44 ms ticha; o tolik se zvuk posune dopředu, ať sedí s obrazem
    for (let i = NABEH; i < mix.length; i += 4096) {
      const n = Math.min(4096, mix.length - i), data = new Float32Array(n * 2);
      data.set(mix.getChannelData(0).subarray(i, i + n), 0); data.set(mix.getChannelData(mix.numberOfChannels > 1 ? 1 : 0).subarray(i, i + n), n);
      const ad = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(((i - NABEH) / 48000) * 1e6), data });
      aenc.encode(ad); ad.close();
    }
    const platno = document.createElement("canvas"); platno.width = W; platno.height = H;
    const ctx = platno.getContext("2d", { alpha: false });
    const snimku = Math.round(osa.celkem * FPS), posledniCas = zdroj.delka - 0.06;
    // snímky čte dekodér po úsecích, v každém čase přesně ten správný (žádné přeskakování jako u <video>)
    let n = 0, drzeny = null;
    const kopie = document.createElement("canvas"); kopie.width = zdroj.sirka; kopie.height = zdroj.vyska; const kctx = kopie.getContext("2d");
    for (const [ui, u] of osa.useky.entries()) {
      const konec = ui === osa.useky.length - 1 ? snimku : Math.min(snimku, Math.ceil(u.t1 * FPS - 1e-6)), casy = [];
      for (let k = n; k < konec; k++) casy.push(casSNahradou(reel, Math.min(posledniCas, u.od + (k / FPS - u.t0) + 0.001)));
      for await (const el of poUsecich(zdroj, casy)) {
        if (zruseno()) throw new Error("Export zrušen.");
        if (chyba) throw chyba;
        if (el) { kctx.drawImage(el.canvas, 0, 0, kopie.width, kopie.height); drzeny = kopie; }
        kresliSnimek(ctx, p, reel, osa, n / FPS, drzeny, media);
        const vf = new VideoFrame(platno, { timestamp: Math.round((n / FPS) * 1e6), duration: Math.round(1e6 / FPS) });
        venc.encode(vf, { keyFrame: n % (FPS * 2) === 0 }); vf.close();
        while (venc.encodeQueueSize > 6) await new Promise((ok) => setTimeout(ok, 3));
        if (n % 10 === 0) { pokrok(0.03 + 0.95 * (n / snimku), `Skládám snímky ${n} / ${snimku}`); await new Promise((ok) => setTimeout(ok, 0)); }
        n++;
      }
    }
    await venc.flush(); await aenc.flush();
    if (chyba) throw chyba;
    muxer.finalize();
  } finally { if (venc.state !== "closed") venc.close(); if (aenc.state !== "closed") aenc.close(); }
  pokrok(1, "Hotovo");
  return { blob: new Blob([muxer.target.buffer], { type: "video/mp4" }), delka: osa.celkem, format };
}
// Záběr vyměněný za jiné místo longformu (např. přes výzvu k odběru)
function casSNahradou(reel, ts) {
  const z = (reel.zabery || []).find((q) => ts >= q.od && ts < q.do);
  if (z?.nahrada == null || z.bezNahrady) return ts;
  const t = z.nahrada + (ts - z.od) * (z.rychlost || 1); // závěr může běžet zpomaleně, když je záběr kratší
  return z.nahradaDo ? Math.min(z.nahradaDo, t) : t;
}
const rychlostV = (reel, ts) => { const z = (reel.zabery || []).find((q) => ts >= q.od && ts < q.do); return z?.nahrada != null && !z.bezNahrady ? z.rychlost || 1 : 1; };
// Dekodér chce časy vzestupně → náhrady (skoky zpět) se čtou v samostatných dávkách.
async function* poUsecich(zdroj, casy) {
  let a = 0;
  for (let i = 1; i <= casy.length; i++) if (i === casy.length || casy[i] < casy[i - 1] || casy[i] - casy[i - 1] > 1) { yield* zdroj.snimky(casy.slice(a, i)); a = i; }
}

function srt(osa) {
  const c = (x) => { const ms = Math.round(x * 1000); return `${String(Math.floor(ms / 3600000)).padStart(2, "0")}:${String(Math.floor(ms / 60000) % 60).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`; };
  return osa.skupiny.map((g, i) => `${i + 1}\n${c(g.od)} --> ${c(g.do)}\n${g.slova.map((w) => w.text).join(" ")}\n`).join("\n");
}

window.DHLongformObraz = { ramPodleTvari, Y_BUSTA, jePodcast, W, H, FPS, BARVY, nactiPisma, presneRezy, osaReelu, casZdroje, casSNahradou, rychlostV, skupiny, kresliSnimek, kresliZaber, vypln, kresliKartu, analyzujZabery, tvare, okno, drahaVyrezu, vyrezVCase, smichej, exportuj, srt };
})();
