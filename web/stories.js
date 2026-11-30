// Stories 1080×1920: AI naplánuje sérii (otevírák → fakta → interakce → jedna výzva), najde fotky,
// vykreslí snímky ve stylu Deníku hokeje a řekne, kam v Instagramu dát nálepky (anketa, kvíz, otázka, odkaz).
// Nálepky se do obrázku nekreslí – musí být skutečné (interaktivní) z Instagramu; v náhledu je jen vyznačené místo.
// Postup série podle skillu „story-sequencer“ (Ootto-AI/claude-content-skills, MIT).
(() => {
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const AI = () => window.DHAI;
const G = () => window.DHG;
const toast = (t, d) => window.DHToast?.(t, d);

const W = 1080, H = 1920;
const HORNI = 250, SPODNI = 1580; // zóny Instagramu (profil/průběh nahoře, odpověď dole)
const PISMO = '"Montserrat", "Arial Black", sans-serif';
const UZKE = '"Oswald", "Roboto Condensed", sans-serif';
const ZLUTA = "#ffc000";
const KLIC = "dhpf_stories";

const TYPY = {
  hook: { nazev: "Otevírák", popis: "fotka přes celou plochu + silný nadpis" },
  fakt: { nazev: "Fakt / číslo", popis: "obří číslo a jedna věta" },
  anketa: { nazev: "Anketa A/B", popis: "dvě fotky proti sobě + místo na anketu", nalepka: "Anketa" },
  kviz: { nazev: "Kvíz", popis: "rozmazaná fotka – uhodneš?", nalepka: "Kvíz" },
  odhaleni: { nazev: "Odhalení", popis: "odpověď na kvíz" },
  otazka: { nazev: "Otázka", popis: "místo na nálepku Otázky", nalepka: "Otázky" },
  odkaz: { nazev: "Odkaz na příspěvek", popis: "náhled postu + místo na odkaz", nalepka: "Odkaz" },
  profil: { nazev: "Poznej hráče", popis: "karta hráče: fotka, jméno, čísla kariéry" },
  uspechy: { nazev: "Úspěchy", popis: "seznam trofejí a rekordů po letech" },
  info: { nazev: "Info / zajímavost", popis: "nadpis a krátký čtivý text" },
};
// Co za stories chceš – nejen promo: obsah pro aktivitu a interakce.
const DRUHY = {
  poznej: { nazev: "🎲 Poznej hráče", popis: "náhodný (nebo zadaný) hokejista: kdo to je, čísla kariéry, úspěchy, zajímavost", web: true },
  info: { nazev: "ℹ️ Info / zajímavost", popis: "zajímavost z historie hokeje, rekord, příběh v pár snímcích", web: true },
  kviz: { nazev: "🧠 Kvíz / hádanka", popis: "uhodni hráče / rok / klub, odpověď na dalším snímku", web: true },
  anketa: { nazev: "📊 Anketa / názor", popis: "porovnání dvou hráčů nebo otázka pro fanoušky", web: true },
  post: { nazev: "📣 Upoutávka na post", popis: "pár faktů a odkaz na nový příspěvek" },
  reel: { nazev: "🎬 Upoutávka na reel", popis: "pár faktů a odkaz na nový reel" },
};
const KLIC_HRACI = "dhpf_stories_hraci";
const CILE = {
  post: "dostat lidi na nový příspěvek (poslední story = náhled postu + nálepka Odkaz / sdílený příspěvek)",
  reel: "dostat lidi na nový reel (poslední story = náhled reelu + nálepka Odkaz)",
  sledovat: "aby lidi začali sledovat a zapnuli upozornění",
  zapojeni: "co nejvíc odpovědí v anketě / kvízu (dosah stories roste s interakcemi)",
};

const novySnimek = (typ = "hook", x = {}) => ({ id: Math.random().toString(36).slice(2, 9), typ, nadpis: "", text: "", cislo: "", a: "", b: "", moznosti: [], spravna: 0, statistiky: [], polozky: [], nalepka: "", pokyn: "", fotoDotaz: "", foto: null, foto2: null, ...x });
let st = Object.assign({ tema: "", cil: "post", druh: "poznej", pocet: 3, barva: "#e01e26", snimky: [novySnimek("hook", { nadpis: "Napiš *nadpis* otevíráku" })], vybrany: 0, zony: true }, nacti());
const obrazky = new Map(); // dataURL → Image
let vykresleno = false;

function nacti() { try { return JSON.parse(localStorage.getItem(KLIC) || "null") || {}; } catch { return {}; } }
let ukladani = null;
function uloz() {
  clearTimeout(ukladani);
  ukladani = setTimeout(() => {
    try { localStorage.setItem(KLIC, JSON.stringify(st)); }
    catch { try { localStorage.setItem(KLIC, JSON.stringify({ ...st, snimky: st.snimky.map((s) => ({ ...s, foto: null, foto2: null })) })); } catch { /* plné úložiště */ } }
  }, 400);
}
function zprava(text, druh = "") { const el = $("#stZprava"); if (!el) return; el.innerHTML = text; el.className = "zprava " + druh; el.hidden = !text; }

// ------------------------------------------------------------- fotky --

function obrazek(foto) {
  if (!foto?.data) return null;
  let img = obrazky.get(foto.data);
  if (!img) {
    img = new Image();
    img.onload = () => prekresli();
    img.src = foto.data;
    obrazky.set(foto.data, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}
// libovolný obrázek → zmenšený JPEG dataURL (do úložiště), max 1600 px na výšku
function naData(el, max = 1600) {
  const w = el.naturalWidth || el.width, h = el.naturalHeight || el.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d").drawImage(el, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.86);
}
function nastavFoto(i, el, kredit = "", druha = false) {
  const s = st.snimky[i];
  let data;
  try { data = naData(el); } catch { toast("Tenhle obrázek nejde použít (cizí web nepovolil). Ulož ho a nahraj jako soubor.", "chyba"); return; }
  s[druha ? "foto2" : "foto"] = { data, kredit, pohled: { cx: 0.5, cy: 0.4, zoom: 1 } };
  uloz(); prekresli(); vykresliSeznam();
}
async function najdiFoto(i, druha = false) {
  const s = st.snimky[i];
  const dotaz = (druha ? s.b : s.fotoDotaz) || s.fotoDotaz || st.tema;
  if (!dotaz) { toast("Napiš, co na fotce má být (pole Fotka – co hledat).", "info"); return false; }
  const n = await AI().prvniFoto([dotaz, st.tema]);
  if (!n) return false;
  nastavFoto(i, n.img, `Foto: ${n.foto.autor} / ${n.foto.zdroj}, ${n.foto.licence}`, druha);
  return true;
}

// ------------------------------------------------------------- kreslení --

function pozadi(ctx, s, foto = s.foto, oblast = [0, 0, W, H]) {
  const img = obrazek(foto);
  const [x, y, w, h] = oblast;
  if (img) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    const { sx, sy, sw, sh } = G().vyrez(img, foto.pohled || { cx: 0.5, cy: 0.4, zoom: 1 }, w, h);
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    ctx.restore();
    return true;
  }
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#1a1a1a"); g.addColorStop(1, "#050505");
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  return false;
}
// rozmazání bez ctx.filter (funguje i v Safari): zmenšit a zvětšit
function rozmaz(ctx, sila = 24) {
  const c = document.createElement("canvas"); c.width = Math.ceil(W / sila); c.height = Math.ceil(H / sila);
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(ctx.canvas, 0, 0, c.width, c.height);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(c, 0, 0, W, H); ctx.restore();
}
function prechod(ctx, od, plne, max = 0.92) {
  const g = ctx.createLinearGradient(0, od, 0, plne);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.55, `rgba(0,0,0,${max * 0.7})`); g.addColorStop(1, `rgba(0,0,0,${max})`);
  ctx.fillStyle = g; ctx.fillRect(0, od, W, plne - od);
  ctx.fillStyle = `rgba(0,0,0,${max})`; ctx.fillRect(0, plne - 1, W, H - plne + 1);
}
function stitek(ctx, text, x, y, barva = st.barva) {
  ctx.font = `800 34px ${UZKE}`;
  const t = text.toUpperCase(), w = ctx.measureText(t).width + 44;
  ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -0.2, 1, 0, 0);
  ctx.fillStyle = barva; ctx.fillRect(0, 0, w, 56); ctx.restore();
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.fillText(t, x + 20, y + 30); ctx.textBaseline = "alphabetic";
  return w;
}
// nadpis s *zvýrazněním*, zarovnaný ke spodní hraně (spodek) nebo od horní (vrch); vrací [horní, dolní] y
function nadpis(ctx, text, { spodek = null, vrch = null, max = 112, min = 64, sirka = W - 140, radku = 4, zarovnani = "left", barvaZv = ZLUTA, verzalky = true } = {}) {
  const t = verzalky ? String(text || "").toUpperCase() : String(text || "");
  let v = max, r;
  for (; v >= min; v -= 4) { ctx.font = `900 ${v}px ${PISMO}`; r = G().zalomBohaty(ctx, t, sirka); if (r.length <= radku) break; }
  const lh = v * 1.04;
  const y0 = spodek != null ? spodek - (r.length - 1) * lh : (vrch ?? 400) + v * 0.82;
  r.forEach((radek, i) => {
    const w = G().sirkaRadku(ctx, radek);
    const x = zarovnani === "center" ? W / 2 - w / 2 : 70;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 18;
    G().kresliBohatyRadek(ctx, radek, x, y0 + i * lh, barvaZv);
    ctx.restore();
  });
  return [y0 - v * 0.82, y0 + (r.length - 1) * lh];
}
function odstavec(ctx, text, y, { velikost = 42, sirka = W - 140, zarovnani = "left", barva = "rgba(255,255,255,0.92)", radku = 5 } = {}) {
  if (!text) return y;
  ctx.font = `600 ${velikost}px Inter, sans-serif`;
  const r = G().zalomBohaty(ctx, String(text), sirka).slice(0, radku);
  const lh = velikost * 1.36;
  r.forEach((radek, i) => {
    const w = G().sirkaRadku(ctx, radek);
    G().kresliBohatyRadek(ctx, radek, zarovnani === "center" ? W / 2 - w / 2 : 70, y + i * lh, ZLUTA, barva);
  });
  return y + r.length * lh;
}
function logo(ctx) { G().kresliLogo(ctx, "bila", { x: 70, y: HORNI + 24, sirka: 130 }); }
function kredit(ctx, s) {
  const k = [s.foto?.kredit, s.foto2?.kredit].filter(Boolean).join(" · ").replace(/^📸\s*/, "");
  if (!k) return;
  ctx.font = `500 21px Inter, sans-serif`; ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText(k.slice(0, 110), 70, SPODNI - 18, W - 140);
}
// místo pro nálepku (jen v náhledu)
function misto(ctx, s, x, y, w, h, popis) {
  ctx.save();
  ctx.setLineDash([18, 14]); ctx.lineWidth = 5; ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 34); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = `800 38px ${PISMO}`;
  ctx.fillText(`＋ ${popis}`, x + w / 2, y + h / 2 + 4);
  if (s.nalepka) { ctx.font = `500 28px Inter, sans-serif`; ctx.fillText(s.nalepka.slice(0, 60), x + w / 2, y + h / 2 + 46, w - 40); }
  ctx.restore();
}

const KRESLENI = {
  hook(ctx, s) {
    pozadi(ctx, s);
    prechod(ctx, 760, 1500, 0.9);
    logo(ctx);
    const [vrch] = nadpis(ctx, s.nadpis, { spodek: s.text ? 1300 : 1450, max: 120, radku: 4 });
    stitek(ctx, s.stitek || "Deník hokeje", 70, vrch - 96);
    odstavec(ctx, s.text, 1370, { radku: 3 });
  },
  fakt(ctx, s) {
    if (pozadi(ctx, s)) { ctx.fillStyle = "rgba(0,0,0,0.62)"; ctx.fillRect(0, 0, W, H); }
    logo(ctx);
    ctx.textAlign = "center";
    let v = 360; ctx.font = `900 ${v}px ${PISMO}`;
    while (ctx.measureText(s.cislo || "").width > W - 120 && v > 140) { v -= 10; ctx.font = `900 ${v}px ${PISMO}`; }
    ctx.fillStyle = ZLUTA; ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 30;
    ctx.fillText(s.cislo || "", W / 2, 880); ctx.shadowBlur = 0; ctx.textAlign = "left";
    const [, dolni] = nadpis(ctx, s.nadpis, { vrch: 950, max: 84, min: 52, radku: 3, zarovnani: "center" });
    odstavec(ctx, s.text, dolni + 90, { zarovnani: "center", radku: 4 });
  },
  anketa(ctx, s, nahled) {
    ctx.fillStyle = "#0a0a0a"; ctx.fillRect(0, 0, W, H);
    const yF = 640, hF = 900;
    pozadi(ctx, s, s.foto, [0, yF, W / 2 - 4, hF]);
    pozadi(ctx, s, s.foto2, [W / 2 + 4, yF, W / 2 - 4, hF]);
    let g = ctx.createLinearGradient(0, yF + hF - 300, 0, yF + hF);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.85)");
    ctx.fillStyle = g; ctx.fillRect(0, yF + hF - 300, W, 300);
    g = ctx.createLinearGradient(0, yF, 0, yF + 160); g.addColorStop(0, "rgba(10,10,10,1)"); g.addColorStop(1, "rgba(10,10,10,0)");
    ctx.fillStyle = g; ctx.fillRect(0, yF, W, 160);
    logo(ctx);
    nadpis(ctx, s.nadpis, { vrch: 400, max: 92, min: 56, radku: 3, zarovnani: "center" });
    ctx.font = `900 54px ${PISMO}`; ctx.fillStyle = "#fff"; ctx.textAlign = "center";
    ctx.fillText(String(s.a || "").toUpperCase(), W / 4, yF + hF - 50, W / 2 - 60);
    ctx.fillText(String(s.b || "").toUpperCase(), (3 * W) / 4, yF + hF - 50, W / 2 - 60);
    ctx.font = `900 70px ${PISMO}`; ctx.fillStyle = st.barva; ctx.fillText("VS", W / 2, yF + 120);
    ctx.textAlign = "left";
    if (nahled) misto(ctx, s, 190, 1000, 700, 200, "nálepka Anketa");
  },
  kviz(ctx, s, nahled) {
    pozadi(ctx, s); rozmaz(ctx, 26);
    ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(0, 0, W, H);
    logo(ctx);
    stitek(ctx, "Kvíz", 70, 440);
    nadpis(ctx, s.nadpis || "Uhodneš?", { vrch: 540, max: 104, radku: 3 });
    if (nahled) misto(ctx, s, 120, 980, 840, 420, "nálepka Kvíz");
  },
  odhaleni(ctx, s) {
    pozadi(ctx, s);
    prechod(ctx, 820, 1480, 0.9);
    logo(ctx);
    stitek(ctx, "Správně", 70, 1010, "#1f9d55");
    nadpis(ctx, s.nadpis, { vrch: 1100, max: 104, radku: 3 });
    odstavec(ctx, s.text, 1400, { radku: 2 });
  },
  otazka(ctx, s, nahled) {
    if (pozadi(ctx, s)) { rozmaz(ctx, 18); ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(0, 0, W, H); }
    logo(ctx);
    nadpis(ctx, s.nadpis, { vrch: 480, max: 96, radku: 4, zarovnani: "center" });
    odstavec(ctx, s.text, 900, { zarovnani: "center", radku: 2 });
    if (nahled) misto(ctx, s, 160, 1060, 760, 330, "nálepka Otázky");
  },
  odkaz(ctx, s, nahled) {
    if (pozadi(ctx, s)) { rozmaz(ctx, 22); ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(0, 0, W, H); }
    logo(ctx);
    stitek(ctx, s.stitek || "Nový příspěvek", W / 2 - 170, HORNI + 140);
    // karta s náhledem příspěvku
    const kw = 600, kh = 750, kx = (W - kw) / 2, ky = 480;
    ctx.save(); ctx.translate(W / 2, ky + kh / 2); ctx.rotate(-0.025); ctx.translate(-W / 2, -(ky + kh / 2));
    ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 50; ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.roundRect(kx - 12, ky - 12, kw + 24, kh + 24, 26); ctx.fill(); ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.roundRect(kx, ky, kw, kh, 16); ctx.clip();
    pozadi(ctx, s, s.foto, [kx, ky, kw, kh]);
    ctx.restore();
    nadpis(ctx, s.nadpis, { vrch: 1290, max: 68, min: 46, radku: 2, zarovnani: "center" });
    if (nahled) misto(ctx, s, 270, 1440, 540, 110, "nálepka Odkaz");
  },
};

// karta hráče: fotka nahoře, jméno, podtitulek (pozice · země · roky), až 4 čísla kariéry
KRESLENI.profil = (ctx, s, nahled) => {
  ctx.fillStyle = "#0a0a0a"; ctx.fillRect(0, 0, W, H);
  const yF = HORNI - 10, hF = 900;
  pozadi(ctx, s, s.foto, [0, yF, W, hF]);
  const g = ctx.createLinearGradient(0, yF + hF - 420, 0, yF + hF);
  g.addColorStop(0, "rgba(10,10,10,0)"); g.addColorStop(1, "rgba(10,10,10,1)");
  ctx.fillStyle = g; ctx.fillRect(0, yF + hF - 420, W, 420);
  logo(ctx);
  stitek(ctx, s.stitek || "Poznej hráče", 70, yF + hF - 250);
  const [, dolni] = nadpis(ctx, s.nadpis, { vrch: yF + hF - 160, max: 104, min: 60, radku: 2 });
  ctx.font = `600 36px Inter, sans-serif`; ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText(String(s.text || "").replace(/\*/g, ""), 70, dolni + 64, W - 140);
  const st4 = (s.statistiky || []).filter((x) => x?.cislo).slice(0, 4);
  if (st4.length) {
    const top = dolni + 110, mez = 18, sl = st4.length > 2 ? 2 : st4.length;
    const bw = (W - 140 - mez * (sl - 1)) / sl, bh = 168;
    st4.forEach((x, i) => {
      const bx = 70 + (i % sl) * (bw + mez), by = top + Math.floor(i / sl) * (bh + mez);
      if (by + bh > SPODNI - 30) return;
      ctx.fillStyle = "rgba(255,255,255,0.07)"; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 18); ctx.fill();
      ctx.fillStyle = st.barva; ctx.fillRect(bx, by + 22, 6, bh - 44);
      let v = 76; ctx.font = `900 ${v}px ${PISMO}`;
      while (ctx.measureText(String(x.cislo)).width > bw - 60 && v > 40) { v -= 4; ctx.font = `900 ${v}px ${PISMO}`; }
      ctx.fillStyle = ZLUTA; ctx.fillText(String(x.cislo), bx + 32, by + 92);
      ctx.font = `600 29px Inter, sans-serif`; ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(String(x.popis || ""), bx + 32, by + 138, bw - 50);
    });
  }
  if (nahled && s.nalepka) misto(ctx, s, 240, SPODNI - 150, 600, 120, "nálepka");
};
// úspěchy: rok + úspěch, zlaté body na časové ose
KRESLENI.uspechy = (ctx, s, nahled) => {
  if (pozadi(ctx, s)) { rozmaz(ctx, 14); ctx.fillStyle = "rgba(0,0,0,0.72)"; ctx.fillRect(0, 0, W, H); }
  logo(ctx);
  stitek(ctx, s.stitek || "Úspěchy", 70, HORNI + 150);
  const [, dolni] = nadpis(ctx, s.nadpis, { vrch: HORNI + 250, max: 92, min: 56, radku: 2 });
  const pol = (s.polozky || []).filter((x) => x?.text).slice(0, 7);
  const top = dolni + 90, krok = Math.min(150, (SPODNI - 80 - top) / Math.max(1, pol.length));
  ctx.strokeStyle = "rgba(255,192,0,0.45)"; ctx.lineWidth = 4;
  if (pol.length > 1) { ctx.beginPath(); ctx.moveTo(96, top + 10); ctx.lineTo(96, top + krok * (pol.length - 1) + 10); ctx.stroke(); }
  pol.forEach((x, i) => {
    const y = top + i * krok;
    ctx.fillStyle = ZLUTA; ctx.beginPath(); ctx.arc(96, y + 10, 14, 0, Math.PI * 2); ctx.fill();
    ctx.font = `900 40px ${PISMO}`; ctx.fillStyle = ZLUTA; ctx.fillText(String(x.rok || ""), 140, y + 24);
    const odsaz = x.rok ? 140 + ctx.measureText(String(x.rok)).width + 26 : 140;
    ctx.font = `700 38px Inter, sans-serif`; ctx.fillStyle = "#fff";
    const r = G().zalomBohaty(ctx, String(x.text), W - 70 - odsaz).slice(0, 2);
    r.forEach((radek, j) => G().kresliBohatyRadek(ctx, radek, odsaz, y + 24 + j * 46, ZLUTA));
  });
  if (nahled && s.nalepka) misto(ctx, s, 240, SPODNI - 150, 600, 120, "nálepka");
};
// info: nadpis nahoře, čtivý text, fotka dole
KRESLENI.info = (ctx, s, nahled) => {
  const ma = pozadi(ctx, s);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(0,0,0,0.94)"); g.addColorStop(0.5, `rgba(0,0,0,${ma ? 0.7 : 0.94})`); g.addColorStop(0.75, `rgba(0,0,0,${ma ? 0.25 : 0.94})`); g.addColorStop(1, "rgba(0,0,0,0.6)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  logo(ctx);
  stitek(ctx, s.stitek || "Víš, že…", 70, HORNI + 150);
  const [, dolni] = nadpis(ctx, s.nadpis, { vrch: HORNI + 250, max: 92, min: 56, radku: 3 });
  ctx.fillStyle = st.barva; ctx.fillRect(70, dolni + 50, 120, 8);
  odstavec(ctx, s.text, dolni + 130, { velikost: 44, radku: 7 });
  if (nahled && s.nalepka) misto(ctx, s, 240, SPODNI - 150, 600, 120, "nálepka");
};

function kresliSnimek(c, s, nahled = false) {
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  ctx.save();
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  (KRESLENI[s.typ] || KRESLENI.hook)(ctx, s, nahled);
  kredit(ctx, s);
  ctx.restore();
  if (nahled && st.zony) {
    ctx.fillStyle = "rgba(255,40,60,0.18)"; ctx.fillRect(0, 0, W, HORNI); ctx.fillRect(0, SPODNI, W, H - SPODNI);
    ctx.font = `600 26px Inter, sans-serif`; ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.textAlign = "center";
    ctx.fillText("zde Instagram ukazuje profil a průběh – nic důležitého", W / 2, HORNI / 2);
    ctx.fillText("zde je pole Odpovědět – nic důležitého", W / 2, SPODNI + 80);
    ctx.textAlign = "left";
  }
}

// ------------------------------------------------------------- AI série --

const SCHEMA = {
  type: "object",
  properties: {
    snimky: { type: "array", items: { type: "object", properties: {
      typ: { type: "string", enum: Object.keys(TYPY) },
      nadpis: { type: "string" }, text: { type: "string" }, cislo: { type: "string" },
      a: { type: "string" }, b: { type: "string" },
      moznosti: { type: "array", items: { type: "string" } }, spravna: { type: "integer" },
      statistiky: { type: "array", items: { type: "object", properties: { cislo: { type: "string" }, popis: { type: "string" } }, required: ["cislo", "popis"] } },
      polozky: { type: "array", items: { type: "object", properties: { rok: { type: "string" }, text: { type: "string" } }, required: ["rok", "text"] } },
      stitek: { type: "string" },
      nalepka: { type: "string" }, pokyn: { type: "string" }, foto_dotaz: { type: "string" }, foto_dotaz_b: { type: "string" },
    }, required: ["typ", "nadpis", "text", "cislo", "a", "b", "moznosti", "spravna", "statistiky", "polozky", "stitek", "nalepka", "pokyn", "foto_dotaz", "foto_dotaz_b"] } },
    hrac: { type: "string" },
    k_overeni: { type: "array", items: { type: "string" } },
  },
  required: ["snimky", "hrac", "k_overeni"],
};

const STAVBA = {
  poznej: (n) => n === 1
    ? `JEDEN snímek typu "profil": nadpis = jméno hráče, text = „pozice · země · roky kariéry“ (např. „útočník · Česko · 1990–2018“), "statistiky" = 3–4 nejsilnější čísla kariéry (cislo krátce: „1 921“, „2×“, „766“; popis: „zápasů v NHL“, „Stanley Cup“, „gólů“), "stitek" = „Poznej hráče“.`
    : `Snímek 1 typu "profil" (jméno, „pozice · země · roky“, 3–4 čísla kariéry). Pak ${n >= 3 ? `snímek "uspechy" (nadpis např. „Co všechno vyhrál“, "polozky" = 4–6 úspěchů s rokem: rok „1998“, text „Olympijské zlato, *Nagano*“)` : ""}${n >= 4 ? `, snímek "info" se zajímavostí, kterou málokdo ví (nadpis + 2–3 věty)` : ""}${n >= 5 ? `, případně "fakt" s jedním výrazným číslem` : ""}. Poslední snímek může mít interakci pro fanoušky: "anketa" (např. „Patří do top 5 všech dob?“ ano/ne) nebo nálepku Posuvník s emoji 🏒 na snímku "info" (nalepka = „Jak moc ho máš rád?“). Žádný odkaz na post.`,
  info: (n) => n === 1
    ? `JEDEN snímek typu "info" (nebo "fakt", když je hlavní věc číslo): stitek „Víš, že…“, nadpis max 8 slov, text 2–4 věty s konkrétním faktem, jménem a rokem.`
    : `Snímek 1 "info" nebo "fakt" jako háček, další snímky rozvádí příběh (info / fakt / uspechy), poslední může mít interakci (nálepka Posuvník s emoji nebo Otázky na "info"/"otazka"). Žádný odkaz na post.`,
  kviz: (n) => n === 1
    ? `JEDEN snímek "kviz" (otázka + 3 "moznosti", "spravna" index) – odpověď dá Instagram sám přes nálepku Kvíz.`
    : `"kviz" snímky (každý otázka + 3 možnosti) a po každém nebo na konci "odhaleni" s odpovědí a jednou zajímavostí. Hádanky typu: poznej hráče podle indicií, který rok, který klub, kolik gólů.`,
  anketa: (n) => n === 1
    ? `JEDEN snímek "anketa": dvě možnosti a/b (dva hráči / dvě varianty), nadpis = otázka, nalepka = „A / B“.`
    : `Na začátku 1–${Math.max(1, n - 2)} snímky s fakty o obou možnostech ("fakt"/"profil"/"info"), pak "anketa" s otázkou, případně "otazka" pro názory fanoušků.`,
  post: (n) => `${n === 1 ? `JEDEN snímek "odkaz" (nadpis = proč kliknout).` : `Otevírák "hook", ${n > 2 ? "1–2 snímky s fakty, " : ""}poslední "odkaz" (nadpis = proč kliknout, nalepka = text nálepky Odkaz).`}`,
  reel: (n) => `${n === 1 ? `JEDEN snímek "odkaz" s náhledem reelu.` : `Otevírák "hook", ${n > 2 ? "1–2 snímky s fakty, " : ""}poslední "odkaz" na nový reel (nalepka = „Celé video“).`}`,
};

async function navrhni() {
  st.tema = $("#stTema").value.trim(); st.druh = $("#stDruh").value; st.pocet = +$("#stPocet").value || 3;
  const druh = DRUHY[st.druh] || DRUHY.poznej;
  if (!st.tema && !["poznej", "info", "kviz", "anketa"].includes(st.druh)) { zprava("Napiš, o jakém příspěvku jsou stories.", "chyba"); $("#stTema").focus(); return; }
  if (!AI()?.maKlic()) { zprava('Potřebuje AI klíč (Claude nebo Gemini). <a href="#" data-jdi-na-ai>Nastavit</a>', "chyba"); return; }
  const b = $("#stNavrhni"); b.disabled = true; b.textContent = "Připravuji…";
  const start = Date.now();
  let hist = []; try { hist = JSON.parse(localStorage.getItem(KLIC_HRACI) || "[]"); } catch { hist = []; }
  const tik = setInterval(() => zprava(`${druh.web ? "AI hledá a ověřuje fakta na webu" : "AI plánuje stories"}… ${Math.round((Date.now() - start) / 1000)} s`), 1000);
  try {
    // 1) fakta z webu (u obsahu, kde jde o čísla a úspěchy) – texty pak smí použít jen tohle
    let podklady = "", zdroje = [];
    if (druh.web) {
      try {
        const w = await AI().hledatNaWebu({
          casovyLimit: 60000,
          system: `Jsi rešeršista českého hokejového Instagramu Deník hokeje. Najdi přesná, ověřitelná fakta na webu (Wikipedie, NHL.com, Elite Prospects, Hockey-Reference, eliteprospects, IIHF). Dnešní datum: ${AI().dnes?.() || ""}. Čísla a roky piš jen ta, která jsi našel.`,
          zadani: st.druh === "poznej"
            ? `${st.tema ? `Hráč: ${st.tema}.` : `Vyber NÁHODNĚ jednoho známého hokejistu, kterého fanoušci znají (mix: české a slovenské legendy, současní Češi v NHL, světové hvězdy NHL všech dob, brankáři i obránci). Pokaždé někoho jiného${hist.length ? `; NEVYBÍREJ tyto: ${hist.slice(0, 40).join(", ")}` : ""}.`}
Vypiš: celé jméno, pozice, národnost, roky kariéry, kluby, klíčová čísla kariéry (zápasy, góly, body, u brankářů nuly / úspěšnost), trofeje a ocenění s roky (Stanley Cup, olympiáda, MS, Hart, Vezina…), 2 méně známé zajímavosti. Uveď zdroje.`
            : `Téma: ${st.tema || "náhodná zajímavost z historie hokeje, kterou málokdo zná"}. Najdi přesná fakta (jména, roky, čísla, místa) pro ${druh.popis}. ${st.tema ? "" : `Vyhni se tématům: ${hist.slice(0, 20).join(", ")}.`} Uveď zdroje.`,
        });
        podklady = w.text || ""; zdroje = w.zdroje || [];
      } catch (e) { console.warn("Stories – hledání na webu selhalo:", e?.message); }
    }
    // 2) snímky
    const r = await AI().gemini({
      system: `Jsi editor Instagram stories účtu Deník hokeje (česky, hokej, historie, legendy). Stories mají udržet aktivitu a interakce – nejen propagovat příspěvky.
DRUH: ${druh.nazev.replace(/^\S+\s/, "")} – ${druh.popis}.
POČET SNÍMKŮ: přesně ${st.pocet}.
STAVBA: ${STAVBA[st.druh](st.pocet)}
TYPY SNÍMKŮ: ${Object.entries(TYPY).map(([k, t]) => `"${k}" = ${t.popis}`).join("; ")}.
PRAVIDLA TEXTU: česky, krátce (čitelné za 3 sekundy; nadpis max 8 slov, text max 160 znaků), *hvězdičkami* zvýrazni 1–2 slova v nadpisu (ne u jména na kartě hráče). Žádné AI fráze (nejen… ale, legendární, ikonický, zapsal se do historie, neuvěřitelný), žádné pomlčky, žádné emoji v nadpisech.
FAKTA: ${podklady ? "používej JEN fakta z PODKLADŮ níže; co v nich není, nepiš." : "jen fakta, kterými si jsi jistý; čísla a data, kde jistý nejsi, dej do k_overeni."}
"hrac" = jméno hlavního hráče (nebo krátký název tématu). "pokyn" = co přesně udělat v Instagramu u snímku (nálepka a její text), jinak prázdné.
"foto_dotaz" = co hledat na Wikimedia Commons (celé jméno hráče, případně klub/rok); u ankety "foto_dotaz_b" = možnost B.
Nevyužitá pole vyplň prázdným řetězcem / prázdným polem.`,
      zadani: `${st.tema ? `TÉMA: ${st.tema}\n` : ""}${podklady ? `PODKLADY Z WEBU:\n${podklady.slice(0, 6000)}\n` : ""}Dnes je ${AI().dnes?.() || new Date().toLocaleDateString("cs-CZ")}.`,
      schema: SCHEMA,
      teplota: 0.7,
    });
    clearInterval(tik);
    const nove = (r.snimky || []).slice(0, Math.max(1, st.pocet)).map((x) => novySnimek(TYPY[x.typ] ? x.typ : "hook", {
      nadpis: x.nadpis || "", text: x.text || "", cislo: x.cislo || "", a: x.a || "", b: x.b || "",
      moznosti: x.moznosti || [], spravna: x.spravna || 0, statistiky: x.statistiky || [], polozky: x.polozky || [],
      stitek: x.stitek || "", nalepka: x.nalepka || "", pokyn: x.pokyn || "",
      fotoDotaz: x.foto_dotaz || r.hrac || "", fotoDotazB: x.foto_dotaz_b || "",
    }));
    if (!nove.length) throw new Error("AI nevrátila žádné snímky, zkus to znovu.");
    st.snimky = nove; st.vybrany = 0;
    if (r.hrac) { try { localStorage.setItem(KLIC_HRACI, JSON.stringify([r.hrac, ...hist.filter((h) => h !== r.hrac)].slice(0, 80))); } catch { /* nic */ } }
    if (!st.tema && r.hrac) { st.tema = ""; }
    uloz(); vykresliVse();
    const overit = (r.k_overeni || []).filter(Boolean);
    const zdrojeHtml = zdroje.length ? `<br><small class="muted">Zdroje: ${zdroje.slice(0, 4).map((z) => z.uri ? `<a href="${esc(z.uri)}" target="_blank" rel="noopener">${esc(z.titulek)}</a>` : esc(z.titulek)).join(" · ")}</small>` : "";
    const seznam = (overit.length ? `<br><b>Před zveřejněním ověř:</b><ul>${overit.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>` : "") + zdrojeHtml;
    zprava(`${r.hrac ? `<b>${esc(r.hrac)}</b> – ` : ""}hledám fotky…${seznam}`, "varovani");
    let n = 0;
    const pouzite = new Set();
    for (let i = 0; i < st.snimky.length; i++) {
      const s = st.snimky[i];
      try {
        if (s.typ === "odkaz" && !s.fotoDotaz) continue;
        const m = await AI().prvniFoto([s.fotoDotaz, r.hrac, st.tema].filter(Boolean), pouzite);
        if (m) { pouzite.add(m.foto.url); nastavFoto(i, m.img, `Foto: ${m.foto.autor} / ${m.foto.zdroj}, ${m.foto.licence}`); n++; }
        if (s.typ === "anketa" && s.fotoDotazB) { const m2 = await AI().prvniFoto([s.fotoDotazB], pouzite); if (m2) { pouzite.add(m2.foto.url); nastavFoto(i, m2.img, `Foto: ${m2.foto.autor} / ${m2.foto.zdroj}, ${m2.foto.licence}`, true); n++; } }
      } catch { /* další */ }
    }
    zprava(`Hotovo ✓ ${r.hrac ? `<b>${esc(r.hrac)}</b> · ` : ""}${st.snimky.length} ${st.snimky.length === 1 ? "story" : "stories"}, ${n} ${n === 1 ? "fotka" : n < 5 && n ? "fotky" : "fotek"} (volné licence, autor je v rohu). Chceš jiného? Klikni znovu na ✨.${seznam}`, overit.length ? "varovani" : "ok");
  } catch (e) {
    zprava(esc(e.message), "chyba");
  } finally { clearInterval(tik); b.disabled = false; b.textContent = "✨ Vytvořit stories"; }
}

// ------------------------------------------------------------- export --

let jszip = null;
function nactiJSZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  if (jszip) return jszip;
  jszip = new Promise((ok, chyba) => {
    const sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    sc.onload = () => ok(window.JSZip);
    sc.onerror = () => { jszip = null; chyba(new Error("Nepodařilo se načíst knihovnu pro ZIP (jsi online?).")); };
    document.head.appendChild(sc);
  });
  return jszip;
}
const nazevSouboru = (i) => `stories-${G().slug(st.tema || "denik-hokeje")}-${String(i + 1).padStart(2, "0")}.jpg`;
function platnaExport() { return st.snimky.map((s) => { const c = document.createElement("canvas"); kresliSnimek(c, s, false); return c; }); }
async function stahniVse() {
  const b = $("#stStahni"); b.disabled = true;
  try {
    const platna = platnaExport();
    if (platna.length === 1) { await G().stahniPlatno(platna[0], nazevSouboru(0)); return; }
    const JSZip = await nactiJSZip();
    const zip = new JSZip();
    for (let i = 0; i < platna.length; i++) zip.file(nazevSouboru(i), await G().naBlob(platna[i]));
    zip.file("postup-instagram.txt", postupText());
    G().stahniBlob(await zip.generateAsync({ type: "blob" }), nazevSouboru(0).replace(/-01\.jpg$/, ".zip"));
  } catch (e) { toast(esc(e.message), "chyba"); } finally { b.disabled = false; }
}
async function sdilet() { const platna = platnaExport(); await G().sdilej(platna, platna.map((_, i) => nazevSouboru(i))); }
function postupText() {
  return st.snimky.map((s, i) => `Story ${i + 1} (${TYPY[s.typ]?.nazev}): ${s.pokyn || (TYPY[s.typ]?.nalepka ? `přidej nálepku ${TYPY[s.typ].nalepka}${s.nalepka ? `: ${s.nalepka}` : ""}` : "bez nálepky")}${s.typ === "kviz" && s.moznosti?.length ? ` · možnosti: ${s.moznosti.map((m, j) => `${j === s.spravna ? "✔ " : ""}${m}`).join(" / ")}` : ""}`).join("\n");
}

// ------------------------------------------------------------- UI --

function prekresli() {
  const c = $("#stPlatno");
  if (!c) return;
  const s = st.snimky[st.vybrany];
  if (s) kresliSnimek(c, s, true);
  // miniatura vybraného
  const m = $(`[data-st-mini="${st.vybrany}"]`);
  if (m && s) { const t = document.createElement("canvas"); kresliSnimek(t, s, false); m.getContext("2d").drawImage(t, 0, 0, m.width, m.height); }
}
function vykresliSeznam() {
  $("#stSeznam").innerHTML = st.snimky.map((s, i) => `
    <button type="button" class="st-mini ${i === st.vybrany ? "on" : ""}" data-st-i="${i}" title="${esc(TYPY[s.typ]?.nazev)}">
      <canvas data-st-mini="${i}" width="108" height="192"></canvas><span>${i + 1}. ${esc(TYPY[s.typ]?.nazev || "")}</span>
    </button>`).join("") + `<button type="button" class="st-mini st-pridat" data-st-pridat title="Přidat snímek">＋</button>`;
  st.snimky.forEach((s, i) => { const m = $(`[data-st-mini="${i}"]`); const t = document.createElement("canvas"); kresliSnimek(t, s, false); m.getContext("2d").drawImage(t, 0, 0, m.width, m.height); });
  $("#stPostup").innerHTML = st.snimky.map((s, i) => {
    const nal = s.pokyn || (TYPY[s.typ]?.nalepka ? `Přidej nálepku <b>${TYPY[s.typ].nalepka}</b>${s.nalepka ? `: „${esc(s.nalepka)}“` : ""}` : "");
    return `<li><b>Story ${i + 1}</b> · ${esc(TYPY[s.typ]?.nazev)}${nal ? ` – ${s.pokyn ? esc(s.pokyn) : nal}` : " – bez nálepky"}${s.typ === "kviz" && s.moznosti?.length ? `<br><small class="muted">Možnosti kvízu: ${s.moznosti.map((m, j) => `${j === s.spravna ? "✔ " : ""}${esc(m)}`).join(" / ")}</small>` : ""}</li>`;
  }).join("");
}
function vykresliEditor() {
  const s = st.snimky[st.vybrany];
  if (!s) return;
  const pole = (id, label, hodnota, typ = "input", extra = "") => typ === "textarea"
    ? `<label>${label}<textarea data-st-pole="${id}" rows="2" ${extra}>${esc(hodnota)}</textarea></label>`
    : `<label>${label}<input data-st-pole="${id}" value="${esc(hodnota)}" ${extra}></label>`;
  $("#stEditor").innerHTML = `
    <label>Typ snímku<select data-st-pole="typ">${Object.entries(TYPY).map(([k, t]) => `<option value="${k}" ${k === s.typ ? "selected" : ""}>${t.nazev} – ${t.popis}</option>`).join("")}</select></label>
    ${pole("nadpis", "Nadpis (*slovo* = žlutě)", s.nadpis, "textarea")}
    ${["hook", "fakt", "otazka", "odhaleni", "info", "profil"].includes(s.typ) ? pole("text", s.typ === "profil" ? "Pod jménem (pozice · země · roky)" : "Text pod nadpisem", s.text, "textarea") : ""}
    ${["profil", "uspechy", "info", "hook", "odkaz", "kviz"].includes(s.typ) ? pole("stitek", "Štítek (červený)", s.stitek || "") : ""}
    ${s.typ === "profil" ? pole("statistikyText", "Čísla kariéry (každé na řádek: číslo | popis)", (s.statistiky || []).map((x) => `${x.cislo} | ${x.popis}`).join("\n"), "textarea", 'rows="4"') : ""}
    ${s.typ === "uspechy" ? pole("polozkyText", "Úspěchy (každý na řádek: rok | úspěch)", (s.polozky || []).map((x) => `${x.rok} | ${x.text}`).join("\n"), "textarea", 'rows="6"') : ""}
    ${["profil", "uspechy", "info"].includes(s.typ) ? pole("nalepka", "Nálepka navíc (např. Posuvník: Jak moc ho máš rád? 🏒) – nepovinné", s.nalepka) : ""}
    ${s.typ === "fakt" ? pole("cislo", "Velké číslo", s.cislo) : ""}
    ${s.typ === "anketa" ? `<div class="dva">${pole("a", "Možnost A", s.a)}${pole("b", "Možnost B", s.b)}</div>` : ""}
    ${s.typ === "kviz" ? pole("moznostiText", "Možnosti kvízu (oddělené /, správná první)", (s.moznosti || []).map((m, j) => (j === s.spravna ? m : null)).filter(Boolean).concat((s.moznosti || []).filter((_, j) => j !== s.spravna)).join(" / ")) : ""}
    ${TYPY[s.typ]?.nalepka ? pole("nalepka", `Text na nálepku ${TYPY[s.typ].nalepka}`, s.nalepka) : ""}
    ${pole("fotoDotaz", "Fotka – co hledat", s.fotoDotaz, "input", 'placeholder="např. Dominik Hašek Nagano 1998"')}
    <div class="akce st-foto-akce">
      <button type="button" class="btn small" data-st-akce="najit">🔍 Najít fotku</button>
      <label class="btn small ghost">📷 Nahrát<input type="file" accept="image/*" data-st-soubor="1" hidden></label>
      <button type="button" class="btn small ghost" data-st-akce="vlozit">📋 Vložit</button>
      ${s.typ === "anketa" ? `<button type="button" class="btn small ghost" data-st-akce="najit2">🔍 Fotka B</button><label class="btn small ghost">📷 Nahrát B<input type="file" accept="image/*" data-st-soubor="2" hidden></label>` : ""}
      ${s.foto ? `<button type="button" class="btn small ghost" data-st-akce="bezfoto">✕ Bez fotky</button>` : ""}
    </div>
    <div class="akce st-foto-akce"><span class="muted" style="font-size:12.5px">Obrázek z hotové grafiky:</span>
      <button type="button" class="btn small ghost" data-st-z="#platno">🖼️ Z postu</button>
      <button type="button" class="btn small ghost" data-st-z="#cPlatno">🖼️ Z carouselu</button>
      <button type="button" class="btn small ghost" data-st-z="#vPlatno">🖼️ Z výročí</button>
      <button type="button" class="btn small ghost" data-st-z="#prPlatno">🖼️ Z promo</button>
    </div>
    <p class="muted" style="font-size:12.5px;margin:4px 0 0">Fotku posuneš tažením v náhledu. ${TYPY[s.typ]?.nalepka ? `Čárkovaný rámeček = místo pro skutečnou nálepku ${TYPY[s.typ].nalepka} z Instagramu (do staženého obrázku se nekreslí).` : ""}</p>
    <div class="akce"><button type="button" class="btn small ghost" data-st-akce="nahoru">↑ Dřív</button><button type="button" class="btn small ghost" data-st-akce="dolu">↓ Později</button><button type="button" class="btn small ghost" data-st-akce="duplikovat">⧉ Duplikovat</button><button type="button" class="btn small ghost" data-st-akce="smazat">🗑 Smazat</button></div>`;
}
function vykresliVse() { vykresliSeznam(); vykresliEditor(); prekresli(); }

async function akce(a) {
  const i = st.vybrany, s = st.snimky[i];
  if (a === "najit") { zprava("Hledám fotku…"); const ok = await najdiFoto(i).catch(() => false); zprava(ok ? "" : "Fotku jsem nenašel – zkus jiný popis nebo nahraj vlastní.", ok ? "" : "varovani"); }
  else if (a === "najit2") { const ok = await najdiFoto(i, true).catch(() => false); if (!ok) toast("Fotku B jsem nenašel.", "info"); }
  else if (a === "vlozit") {
    try {
      const polozky = await navigator.clipboard.read();
      for (const p of polozky) { const t = p.types.find((x) => x.startsWith("image/")); if (t) { const img = await G().nactiObrazek(new File([await p.getType(t)], "schranka", { type: t })); nastavFoto(i, img); return; } }
      toast("Ve schránce není obrázek.", "info");
    } catch { toast("Schránku nejde přečíst – použij Ctrl+V nebo 📷 Nahrát.", "info"); }
  }
  else if (a === "bezfoto") { s.foto = null; s.foto2 = null; uloz(); vykresliVse(); }
  else if (a === "smazat") { if (st.snimky.length > 1) { st.snimky.splice(i, 1); st.vybrany = Math.max(0, i - 1); uloz(); vykresliVse(); } }
  else if (a === "duplikovat") { st.snimky.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(s)), id: Math.random().toString(36).slice(2, 9) }); st.vybrany = i + 1; uloz(); vykresliVse(); }
  else if (a === "nahoru" && i > 0) { [st.snimky[i - 1], st.snimky[i]] = [st.snimky[i], st.snimky[i - 1]]; st.vybrany = i - 1; uloz(); vykresliVse(); }
  else if (a === "dolu" && i < st.snimky.length - 1) { [st.snimky[i + 1], st.snimky[i]] = [st.snimky[i], st.snimky[i + 1]]; st.vybrany = i + 1; uloz(); vykresliVse(); }
}

function vykresli() {
  if (vykresleno) { vykresliVse(); return; }
  vykresleno = true;
  $("#storiesObsah").innerHTML = `
  <div class="st-mrizka">
    <div class="card">
      <h2>✨ Série stories od AI</h2>
      <label>Co chceš<select id="stDruh">${Object.entries(DRUHY).map(([k, d]) => `<option value="${k}" ${k === st.druh ? "selected" : ""}>${d.nazev} – ${d.popis}</option>`).join("")}</select></label>
      <label>Téma <small class="muted" id="stTemaPozn">${st.druh === "poznej" ? "(prázdné = AI vybere náhodného hokejistu)" : ["info", "kviz", "anketa"].includes(st.druh) ? "(prázdné = AI vybere sama)" : ""}</small><textarea id="stTema" rows="2" placeholder="např. Jaromír Jágr · brankáři 90. let · Nagano 1998 · nový post o Haškovi">${esc(st.tema)}</textarea></label>
      <label style="max-width:220px">Počet snímků<select id="stPocet">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option ${n === st.pocet ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <div class="akce"><button type="button" class="btn" id="stNavrhni">✨ Vytvořit stories</button><button type="button" class="btn ghost" id="stPrazdna">Začít prázdné</button></div>
      <div class="zprava" id="stZprava" hidden></div>
      <h3 class="pf-h3">Snímky</h3>
      <div class="st-seznam" id="stSeznam"></div>
      <h3 class="pf-h3">Upravit snímek</h3>
      <div id="stEditor" class="st-editor"></div>
      <h3 class="pf-h3">Postup v Instagramu</h3>
      <ol class="st-postup" id="stPostup"></ol>
      <p class="muted" style="font-size:12.5px">Nahraj obrázky jako stories v tomhle pořadí. Nálepky (anketa, kvíz, otázka, odkaz) přidej v Instagramu – jen tak jsou klikací a zvednou dosah.</p>
    </div>
    <div class="card st-nahled-karta">
      <div class="st-telefon"><canvas id="stPlatno" width="${W}" height="${H}"></canvas></div>
      <label class="check" style="margin-top:10px"><input type="checkbox" id="stZony" ${st.zony ? "checked" : ""}> Ukázat zóny Instagramu a místa pro nálepky</label>
      <div class="akce">
        <button type="button" class="btn" id="stStahni">⬇️ Stáhnout vše</button>
        ${G().lzeSdilet() ? '<button type="button" class="btn ghost" id="stSdilet">📤 Uložit do telefonu</button>' : ""}
        <button type="button" class="btn ghost" id="stJeden">⬇️ Jen tenhle</button>
      </div>
    </div>
  </div>`;
  vykresliVse();
  $("#stNavrhni").addEventListener("click", navrhni);
  $("#stPrazdna").addEventListener("click", () => { st.snimky = [novySnimek("hook")]; st.vybrany = 0; uloz(); vykresliVse(); });
  ["#stTema", "#stDruh", "#stPocet"].forEach((s) => $(s).addEventListener("change", () => {
    st.tema = $("#stTema").value; st.druh = $("#stDruh").value; st.pocet = +$("#stPocet").value; uloz();
    $("#stTemaPozn").textContent = st.druh === "poznej" ? "(prázdné = AI vybere náhodného hokejistu)" : ["info", "kviz", "anketa"].includes(st.druh) ? "(prázdné = AI vybere sama)" : "";
  }));
  $("#stZony").addEventListener("change", (e) => { st.zony = e.target.checked; uloz(); prekresli(); });
  $("#stStahni").addEventListener("click", stahniVse);
  $("#stSdilet")?.addEventListener("click", sdilet);
  $("#stJeden").addEventListener("click", () => { const c = document.createElement("canvas"); kresliSnimek(c, st.snimky[st.vybrany], false); G().stahniPlatno(c, nazevSouboru(st.vybrany)); });
  $("#stSeznam").addEventListener("click", (e) => {
    if (e.target.closest("[data-st-pridat]")) { st.snimky.push(novySnimek("hook")); st.vybrany = st.snimky.length - 1; uloz(); vykresliVse(); return; }
    const b = e.target.closest("[data-st-i]");
    if (b) { st.vybrany = +b.dataset.stI; uloz(); vykresliVse(); }
  });
  const ed = $("#stEditor");
  ed.addEventListener("input", (e) => {
    const k = e.target.dataset.stPole; if (!k) return;
    const s = st.snimky[st.vybrany];
    if (k === "moznostiText") { s.moznosti = e.target.value.split("/").map((x) => x.trim()).filter(Boolean); s.spravna = 0; }
    else if (k === "statistikyText") s.statistiky = e.target.value.split("\n").map((r) => r.split("|")).filter((x) => x[0]?.trim()).map(([c, p]) => ({ cislo: c.trim(), popis: (p || "").trim() }));
    else if (k === "polozkyText") s.polozky = e.target.value.split("\n").map((r) => r.split("|")).filter((x) => x.join("").trim()).map((x) => (x.length > 1 ? { rok: x[0].trim(), text: x.slice(1).join("|").trim() } : { rok: "", text: x[0].trim() }));
    else s[k] = e.target.value;
    if (k === "typ") { vykresliEditor(); vykresliSeznam(); }
    uloz(); prekresli();
  });
  ed.addEventListener("change", async (e) => {
    const f = e.target.dataset.stSoubor;
    if (!f || !e.target.files?.[0]) return;
    try { nastavFoto(st.vybrany, await G().nactiObrazek(e.target.files[0]), "", f === "2"); } catch (er) { toast(esc(er.message), "chyba"); }
    e.target.value = "";
  });
  ed.addEventListener("click", (e) => {
    const b = e.target.closest("[data-st-akce]");
    if (b) { b.disabled = true; akce(b.dataset.stAkce).finally(() => { b.disabled = false; vykresliEditor(); vykresliSeznam(); }); return; }
    const z = e.target.closest("[data-st-z]");
    if (z) {
      const c = $(z.dataset.stZ);
      if (!c || !c.width) { toast("Tahle grafika ještě není vytvořená.", "info"); return; }
      nastavFoto(st.vybrany, c);
      const s = st.snimky[st.vybrany];
      if (s.foto) s.foto.pohled = { cx: 0.5, cy: 0.5, zoom: 1 };
      uloz(); prekresli(); vykresliEditor();
      toast("Obrázek vložen ✓ (nejlíp sedí na snímek typu „Odkaz na příspěvek“)");
    }
  });
  G().tahani($("#stPlatno"), W, H, () => {
    const s = st.snimky[st.vybrany];
    const img = obrazek(s?.foto);
    if (!img) return null;
    return { img, pohled: s.foto.pohled, w: s.typ === "odkaz" ? 600 : s.typ === "anketa" ? W / 2 : W, h: s.typ === "odkaz" ? 750 : s.typ === "anketa" ? 900 : H };
  }, () => { uloz(); prekresli(); });
}

document.addEventListener("dh:zalozka", (e) => { if (e.detail === "stories") vykresli(); });
window.DHStories = {
  vykresli, kresliSnimek, get stav() { return st; },
  navrhni: (tema) => { window.DHShell?.jdi("stories"); setTimeout(() => { $("#stTema").value = tema || ""; if (tema && AI()?.maKlic()) navrhni(); }, 60); },
  vlozFoto: (el) => { if (vykresleno) nastavFoto(st.vybrany, el); },
};
})();
