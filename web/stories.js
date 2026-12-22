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
  fakt: { nazev: "Rekord / číslo", popis: "nadpis po řádcích, hráč, obří číslo (jako „Nejvíce asistencí za sezónu – 163“)" },
  vyroci: { nazev: "Dnes před X lety", popis: "datum, kolik let zpět, co se stalo" },
  hook: { nazev: "Otevírák", popis: "hráč uprostřed + velký nadpis dole" },
  anketa: { nazev: "Anketa A/B", popis: "dvě fotky proti sobě + místo na anketu", nalepka: "Anketa" },
  kviz: { nazev: "Kvíz", popis: "rozmazaná fotka – uhodneš?", nalepka: "Kvíz" },
  odhaleni: { nazev: "Odhalení", popis: "odpověď na kvíz" },
  otazka: { nazev: "Otázka", popis: "místo na nálepku Otázky", nalepka: "Otázky" },
  odkaz: { nazev: "Odkaz na příspěvek", popis: "náhled postu + místo na odkaz", nalepka: "Odkaz" },
  profil: { nazev: "Poznej hráče", popis: "karta hráče: fotka, jméno, čísla kariéry" },
  uspechy: { nazev: "Úspěchy", popis: "seznam trofejí a rekordů po letech" },
  info: { nazev: "Info / zajímavost", popis: "nadpis a krátký čtivý text" },
  cta: { nazev: "ManyChat výzva", popis: "„Odpověz slovem JAGR“ → ManyChat pošle bonus do zpráv" },
};
// Co za stories chceš – nejen promo: obsah pro aktivitu a interakce.
const DRUHY = {
  poznej: { nazev: "🎲 Poznej hráče", popis: "náhodný (nebo zadaný) hokejista: kdo to je, čísla kariéry, úspěchy, zajímavost", web: true },
  rekord: { nazev: "🏆 Nepřekonatelné rekordy", popis: "rekord hráče nebo týmu: obří číslo, hráč, sezóna", web: true },
  vyroci: { nazev: "📅 Dnes před X lety", popis: "co se stalo v tento den v historii hokeje", web: true },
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
let st = Object.assign({ tema: "", cil: "post", druh: "rekord", pocet: 3, styl: "magazin", mc: true, slot: "foto", prvek: "", barva: "#e01e26", snimky: [novySnimek("hook", { nadpis: "Napiš *nadpis* otevíráku" })], vybrany: 0, zony: true }, nacti());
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
function nastavFoto(i, el, kredit = "", druha = false, kam = null) {
  const s = st.snimky[i];
  let data;
  try { data = naData(el); } catch { toast("Tenhle obrázek nejde použít (cizí web nepovolil). Ulož ho a nahraj jako soubor.", "chyba"); return; }
  const klic = kam || (druha ? "foto2" : "foto");
  s[klic] = { data, kredit, pohled: { cx: 0.5, cy: 0.4, zoom: 1 } };
  uloz(); prekresli(); vykresliSeznam();
  if (klic !== "pozadi" && s.typ !== "odkaz") vyriznoutHrace(s[klic]);
}
// Výřez hráče (stejné modely jako Promo hráče) – na pozadí, výsledek se znovu použije u stejné fotky.
const vyrezCache = new Map();
let vyrezFronta = Promise.resolve();
function vyriznoutHrace(foto) {
  if (!foto?.data || foto.vyrez || !window.DHVyrez) return;
  const klic = foto.data.length + ":" + foto.data.slice(-64);
  if (vyrezCache.has(klic)) { vyrezCache.get(klic).then((v) => { if (v) { foto.vyrez = v; uloz(); prekresli(); vykresliSeznam(); obnovEditor(); } }); return; }
  const slib = (vyrezFronta = vyrezFronta.then(async () => {
    zpravaVyrez(true);
    try {
      const img = await new Promise((ok, ch) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ch; i.src = foto.data; });
      const r = await window.DHVyrez.vyrizni(img, null, { presne: true });
      const c = r.plna ? window.DHVyrez.orizni(r.plna) : r;
      const k = Math.min(1, 1500 / Math.max(c.width, c.height));
      const o = document.createElement("canvas"); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k);
      o.getContext("2d").drawImage(c, 0, 0, o.width, o.height);
      return o.toDataURL("image/png");
    } catch (e) { console.warn("Výřez hráče:", e?.message); return null; }
    finally { zpravaVyrez(false); }
  }));
  vyrezCache.set(klic, slib);
  slib.then((v) => {
    if (!v) return;
    for (const s of st.snimky) for (const k of ["foto", "foto2"]) if (s[k] && s[k].data === foto.data) s[k].vyrez = v;
    foto.vyrez = v; uloz(); prekresli(); vykresliSeznam(); obnovEditor();
  });
}
let vyrezBezi = 0;
function zpravaVyrez(start) {
  vyrezBezi += start ? 1 : -1;
  const el = $("#stVyrezStav");
  if (el) { el.hidden = vyrezBezi <= 0; el.textContent = "✂️ Vyřezávám hráče z fotky… (poprvé se stahují modely ~110 MB, pak 20–40 s)"; }
}
const SLOTY = { foto: { nazev: "Hráč A", dotaz: "fotoDotaz" }, foto2: { nazev: "Hráč B", dotaz: "fotoDotazB" }, pozadi: { nazev: "Pozadí", dotaz: "pozadiDotaz" } };
async function najdiFoto(i, druha = false, slot = null) {
  const s = st.snimky[i];
  const kam = slot || (druha ? "foto2" : "foto");
  const dotaz = s[SLOTY[kam].dotaz] || (kam === "foto2" ? s.b : kam === "pozadi" ? `${s.fotoDotaz || st.tema} arena` : s.fotoDotaz) || st.tema;
  if (!dotaz) { toast("Napiš, co na fotce má být (pole „co hledat“).", "info"); return false; }
  const n = await AI().prvniFoto([dotaz, st.tema].filter(Boolean));
  if (!n) return false;
  nastavFoto(i, n.img, `Foto: ${n.foto.autor} / ${n.foto.zdroj}, ${n.foto.licence}`, false, kam);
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
  if (!st.kreditVObrazku) return;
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


// =====================================================================================================
// FIRE STYL (podle stories Deníku hokeje): tmavé rozmazané pozadí, vyříznutý hráč s rim-light září,
// nadpis po řádcích přes celou šířku (bílá / červená / barva týmu), šedý podtitul, obří čísla s přechodem.
// =====================================================================================================
const CERVENA = "#ff1a2e", MODRA = "#2f6bff";
const DOLE = SPODNI - 28; // obsah končí nad polem Odpovědět (bezpečná zóna)
const barvaTymu = (s) => (/^#[0-9a-f]{6}$/i.test(s.barva || "") ? s.barva : MODRA);
const vyrezy = new Map(); // dataURL výřezu → Image

function vyrezImg(foto) {
  if (!foto?.vyrez) return null;
  let img = vyrezy.get(foto.vyrez);
  if (!img) { img = new Image(); img.onload = () => prekresli(); img.src = foto.vyrez; vyrezy.set(foto.vyrez, img); }
  return img.complete && img.naturalWidth ? img : null;
}
// pozadí: fotka zvětšená, rozmazaná, ztmavená a tónovaná barvou týmu
function fireBg(ctx, s, foto = s.pozadi || s.foto, sila = 1) {
  const img = obrazek(foto);
  if (img) {
    const p = foto.pohled || { cx: 0.5, cy: 0.4, zoom: 1 };
    const { sx, sy, sw, sh } = G().vyrez(img, { ...p, zoom: (p.zoom || 1) * 1.12 }, W, H);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
    rozmaz(ctx, 7);
  } else {
    const g = ctx.createRadialGradient(W / 2, H * 0.45, 100, W / 2, H * 0.45, H * 0.8);
    g.addColorStop(0, "#1b2340"); g.addColorStop(1, "#05060a");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.fillStyle = `rgba(4,6,14,${Math.min(0.9, 0.66 * sila)})`; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = "soft-light"; ctx.globalAlpha = 0.55;
  ctx.fillStyle = barvaTymu(s); ctx.fillRect(0, 0, W, H); ctx.restore();
  let g = ctx.createLinearGradient(0, 0, 0, 760); g.addColorStop(0, "rgba(0,0,0,0.75)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 760);
  g = ctx.createLinearGradient(0, H - 700, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.85)");
  ctx.fillStyle = g; ctx.fillRect(0, H - 700, W, 700);
}
// hráč: výřez s tmavým stínem a barevným „rim light“; bez výřezu fotka s měkkým okrajem
function fireHrac(ctx, s, { x = W - 40, spodek = H, vyska = 1180, sirka = 900, kotva = "vpravo", silueta = false, foto = s.foto } = {}) {
  const v = vyrezImg(foto);
  if (v) {
    const k = Math.min(vyska / v.naturalHeight, sirka / v.naturalWidth);
    const w = v.naturalWidth * k, h = v.naturalHeight * k;
    const x0 = kotva === "vpravo" ? x - w : kotva === "stred" ? x - w / 2 : x;
    const y0 = spodek - h;
    ctx.save();
    ctx.shadowColor = silueta ? "rgba(255,255,255,0.9)" : barvaTymu(s); ctx.shadowBlur = silueta ? 40 : 55;
    ctx.drawImage(v, x0, y0, w, h);
    ctx.shadowColor = "rgba(0,0,0,0.85)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    if (silueta) {
      const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h);
      const g = c.getContext("2d"); g.drawImage(v, 0, 0, w, h); g.globalCompositeOperation = "source-in"; g.fillStyle = "#07080c"; g.fillRect(0, 0, w, h);
      ctx.shadowColor = "rgba(255,255,255,0.95)"; ctx.shadowBlur = 28; ctx.shadowOffsetY = 0;
      ctx.drawImage(c, x0, y0); ctx.drawImage(c, x0, y0);
    } else ctx.drawImage(v, x0, y0, w, h);
    ctx.restore();
    return { x0, y0, w, h };
  }
  const img = obrazek(foto);
  if (!img) return null;
  // bez výřezu: fotka v pravé části, do pozadí měkce vyblednutá
  const w = Math.min(sirka, W * 0.78), h = vyska;
  const x0 = kotva === "vpravo" ? x - w : kotva === "stred" ? x - w / 2 : x, y0 = spodek - h;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d");
  const { sx, sy, sw, sh } = G().vyrez(img, foto.pohled || { cx: 0.5, cy: 0.4, zoom: 1 }, w, h);
  g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  g.globalCompositeOperation = "destination-in";
  // eliptická maska: ke všem okrajům plynule do průhledna (žádný ostrý obdélník)
  g.save(); g.translate(w / 2, h * 0.46); g.scale(1, h / w);
  const m = g.createRadialGradient(0, 0, w * 0.16, 0, 0, w * 0.5);
  m.addColorStop(0, "rgba(0,0,0,1)"); m.addColorStop(0.6, "rgba(0,0,0,0.85)"); m.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = m; g.fillRect(-w / 2, -w, w, 2 * w); g.restore();
  if (silueta) { g.globalCompositeOperation = "source-atop"; g.fillStyle = "rgba(8,8,12,0.96)"; g.fillRect(0, 0, w, h); }
  ctx.drawImage(c, x0, y0);
  return { x0, y0, w, h };
}
// velikost písma, aby řádek vyplnil šířku
function fireVelikost(ctx, text, { max = 200, min = 50, sirka = W - 110, italic = false, pismo = PISMO, vaha = 900 } = {}) {
  ctx.font = `${italic ? "italic " : ""}${vaha} 100px ${pismo}`;
  return Math.max(min, Math.min(max, (100 * sirka) / (ctx.measureText(String(text || "").toUpperCase()).width || 1)));
}
const HACKY = /[ÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/;
// jeden řádek přes celou šířku (velikost se přizpůsobí šířce)
function fireRadek(ctx, text, y, { max = 200, min = 50, sirka = W - 110, barva = "#fff", italic = false, pismo = PISMO, vaha = 900, zare = null, prechod = null, zarovnani = "center", x = null } = {}) {
  const t = String(text || "").toUpperCase();
  if (!t.trim()) return 0;
  const f = (v) => `${italic ? "italic " : ""}${vaha} ${v}px ${pismo}`;
  ctx.font = f(100);
  const w100 = ctx.measureText(t).width || 1;
  const v = Math.max(min, Math.min(max, (100 * sirka) / w100));
  ctx.font = f(v);
  const w = ctx.measureText(t).width;
  const xx = x != null ? x : zarovnani === "center" ? (W - w) / 2 : 60;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.8)"; ctx.shadowBlur = 26; ctx.shadowOffsetY = 6;
  if (prechod) { const g = ctx.createLinearGradient(0, y - v * 0.78, 0, y); g.addColorStop(0, prechod[0]); g.addColorStop(1, prechod[1]); ctx.fillStyle = g; }
  else ctx.fillStyle = barva;
  ctx.fillText(t, xx, y);
  if (zare) { ctx.shadowColor = zare; ctx.shadowBlur = 34; ctx.shadowOffsetY = 0; ctx.globalAlpha = 0.85; ctx.fillText(t, xx, y); }
  ctx.restore();
  return v;
}
// víceřádkový nadpis: každý řádek přes šířku; řádek s *hvězdičkami* červeně, první z delšího nadpisu v barvě týmu
function fireNadpis(ctx, s, top, { max = 210, maxRadek = null, italic = false, barvy = true } = {}) {
  const radky = String(s.nadpis || "").split(/\n|\s\/\s/).map((r) => r.trim()).filter(Boolean).slice(0, 4);
  const pouzij = radky.length > 1 ? radky : rozdelNaRadky(radky[0] || "");
  let y = top;
  pouzij.forEach((r, i) => {
    const zv = /\*/.test(r), cist = r.replace(/\*/g, "").toUpperCase();
    const barva = !barvy ? "#fff" : zv ? CERVENA : i === 0 && pouzij.length > 2 ? barvaTymu(s) : "#fff";
    const vmax = Math.min(maxRadek || max, max * (pouzij.length > 2 ? 0.86 : 1));
    const v = fireVelikost(ctx, cist, { max: vmax, min: 56, italic });
    if (HACKY.test(cist)) y += v * 0.1;
    const base = y + v * 0.74;
    fireRadek(ctx, cist, base, { max: v, min: v, barva, italic, zare: barva !== "#fff" ? barva : null });
    y = base + v * 0.1;
  });
  return y;
}
function rozdelNaRadky(t) {
  const slova = t.split(/\s+/).filter(Boolean);
  if (slova.length <= 2) return slova.length ? [slova.join(" ")] : [];
  if (slova.length <= 4) return [slova.slice(0, Math.ceil(slova.length / 2)).join(" "), slova.slice(Math.ceil(slova.length / 2)).join(" ")];
  const a = Math.ceil(slova.length / 3);
  return [slova.slice(0, a).join(" "), slova.slice(a, 2 * a).join(" "), slova.slice(2 * a).join(" ")];
}
function firePodtitul(ctx, text, y) {
  if (!text) return y;
  const v = fireVelikost(ctx, text, { max: 64, min: 34, sirka: W - 260, pismo: UZKE, vaha: 700 });
  fireRadek(ctx, text, y + v * 0.85, { max: v, min: v, sirka: W - 260, pismo: UZKE, vaha: 700, prechod: ["#f2f2f2", "#8c8c8c"] });
  return y + v * 1.05;
}
// obří číslo (Anton) s přechodem nebo barvou
function fireCislo(ctx, cislo, x, y, { max = 360, sirka = 600, barva = null, italic = false } = {}) {
  if (!cislo) return 0;
  const t = String(cislo);
  ctx.font = `${italic ? "italic " : ""}400 100px Anton, ${PISMO}`;
  const v = Math.min(max, (100 * sirka) / (ctx.measureText(t).width || 1));
  ctx.font = `${italic ? "italic " : ""}400 ${v}px Anton, ${PISMO}`;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.85)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 10;
  if (barva) { ctx.fillStyle = barva; }
  else { const g = ctx.createLinearGradient(0, y - v * 0.9, 0, y); g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, "#e9e9e9"); g.addColorStop(1, "#8d8d8d"); ctx.fillStyle = g; }
  ctx.fillText(t, x, y);
  if (barva) { ctx.shadowColor = barva; ctx.shadowBlur = 45; ctx.shadowOffsetY = 0; ctx.globalAlpha = 0.6; ctx.fillText(t, x, y); }
  ctx.restore();
  return v;
}
// řádky pod číslem (SEZONA 1985/86 / WAYNE GRETZKY)
function fireSpodniText(ctx, text, y, { x = 60, max = 66, sirka = 560, italic = false } = {}) {
  const r = String(text || "").split("\n").map((t) => t.trim()).filter(Boolean).slice(0, 3);
  r.forEach((t, i) => fireRadek(ctx, t.replace(/\*/g, ""), y + i * max * 1.05, { max, min: 36, sirka, zarovnani: "left", x, italic, prechod: ["#ffffff", "#9b9b9b"] }));
  return y + r.length * max * 1.05;
}

// druhý hráč (B): menší, vlevo za hlavním hráčem – na všech šablonách kromě ankety (tam je proti němu)
function fireHracB(ctx, s, { vyska = 980, spodek = H + 30 } = {}) {
  if (!s.foto2) return;
  ctx.save(); ctx.globalAlpha = 0.95;
  fireHrac(ctx, s, { x: -120, kotva: "vlevo", spodek, vyska, sirka: 760, foto: s.foto2 });
  ctx.restore();
  const g = ctx.createLinearGradient(0, H - 520, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = g; ctx.fillRect(0, H - 520, W / 2, 520);
}

// ------------------------------------------------------------- vrstvy --
// Každý prvek (nadpis, číslo, hráč…) se kreslí do vlastní vrstvy → jde ho v náhledu chytit, posunout
// a zvětšit. Texty a nálepky se vždy udrží v bezpečné zóně (mimo profil nahoře a pole Odpovědět dole).
const PRVKY = {
  nadpis: "Nadpis", podtitul: "Podtitul", cislo: "Velké číslo", jmeno: "Jméno", text: "Text", datum: "Datum",
  let: "Let zpět", dnes: "Dnes před X lety", statistiky: "Čísla kariéry", polozky: "Úspěchy", vs: "VS",
  a: "Jméno A", b: "Jméno B", hracA: "Hráč A", hracB: "Hráč B", nalepka: "Místo pro nálepku",
};
const ZONA = { x0: 16, x1: W - 16, y0: HORNI + 10, y1: SPODNI - 10 };
let PR = null; // příprava právě kresleného snímku
const pracovni = document.createElement("canvas"); pracovni.width = W; pracovni.height = H;
const mala = document.createElement("canvas"); mala.width = W / 4; mala.height = H / 4;

function ohraniceni(c) {
  const g = mala.getContext("2d", { willReadFrequently: true });
  g.clearRect(0, 0, mala.width, mala.height); g.drawImage(c, 0, 0, mala.width, mala.height);
  const d = g.getImageData(0, 0, mala.width, mala.height).data;
  let x0 = mala.width, y0 = mala.height, x1 = -1, y1 = -1;
  for (let y = 0; y < mala.height; y++) for (let x = 0; x < mala.width; x++) {
    if (d[(y * mala.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const m = 3;
  const bx = Math.max(0, (x0 - m) * 4), by = Math.max(0, (y0 - m) * 4);
  return { x: bx, y: by, w: Math.min(W, (x1 + m + 1) * 4) - bx, h: Math.min(H, (y1 + m + 1) * 4) - by };
}
// V(id, druh, fn): fn kreslí do vlastní vrstvy; druh "text" = drží se v zóně, "obraz" = hráč (smí přes okraj)
function V(id, druh, fn) {
  if (!PR) return fn(PR_ctx);
  const g = pracovni.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  g.save(); const r = fn(g); g.restore();
  const box = ohraniceni(pracovni);
  if (box) {
    const c = document.createElement("canvas"); c.width = Math.max(1, box.w); c.height = Math.max(1, box.h);
    c.getContext("2d").drawImage(pracovni, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
    PR.vrstvy.push({ id, druh, c, box });
  }
  return r;
}
let PR_ctx = null;
// posun + měřítko prvku; texty se drží v zóně
function transformace(s, v) {
  const o = (s.posun || {})[v.id] || {};
  let dx = o.dx || 0, dy = o.dy || 0, k = o.k || 1;
  const { x, y, w, h } = v.box;
  if (v.druh === "text") {
    k = Math.min(k, (ZONA.x1 - ZONA.x0) / w, (ZONA.y1 - ZONA.y0) / h);
    const cx = x + w / 2, cy = y + h / 2;
    let fx0 = cx + dx - (w * k) / 2, fy0 = cy + dy - (h * k) / 2;
    if (fx0 < ZONA.x0) dx += ZONA.x0 - fx0; else if (fx0 + w * k > ZONA.x1) dx -= fx0 + w * k - ZONA.x1;
    fx0 = cx + dx - (w * k) / 2;
    if (fy0 < ZONA.y0) dy += ZONA.y0 - fy0; else if (fy0 + h * k > ZONA.y1) dy -= fy0 + h * k - ZONA.y1;
  }
  const cx = x + w / 2, cy = y + h / 2;
  return { dx, dy, k, rect: { x: cx + dx - (w * k) / 2, y: cy + dy - (h * k) / 2, w: w * k, h: h * k } };
}

const FIRE_KRESLENI = {
  // rekord / fakt: nadpis nahoře, podtitul, hráč vpravo, obří číslo vlevo dole
  fakt(ctx, s) {
    fireBg(ctx, s);
    const yN = V("nadpis", "text", (c) => fireNadpis(c, s, HORNI + 10));
    const y = V("podtitul", "text", (c) => firePodtitul(c, s.stitek, yN + 14));
    V("hracB", "obraz", (c) => fireHracB(c, s, { vyska: Math.max(900, H - y - 260) }));
    V("hracA", "obraz", (c) => fireHrac(c, s, { x: W + 120, spodek: H + 40, vyska: Math.max(1100, H - y - 60), sirka: s.foto2 ? 820 : 1050 }));
    const radku = String(s.text || "").split("\n").filter(Boolean).length;
    const yC = DOLE - radku * 70 - 20;
    const v = V("cislo", "text", (c) => fireCislo(c, s.cislo, 55, yC, { max: 300, sirka: 620, barva: s.cisloBarva || null }));
    if (s.jmeno) V("jmeno", "text", (c) => fireRadek(c, s.jmeno, yC - v * 0.98, { max: 74, sirka: 600, zarovnani: "left", x: 60, barva: barvaTymu(s), zare: barvaTymu(s) }));
    V("text", "text", (c) => fireSpodniText(c, s.text, yC + 80));
  },
  // Dnes před X lety
  vyroci(ctx, s) {
    fireBg(ctx, s);
    V("dnes", "text", (c) => { fireRadek(c, "Dnes před", HORNI + 150, { max: 175, italic: true }); fireRadek(c, "X lety", HORNI + 330, { max: 210, italic: true, sirka: W - 250 }); });
    V("text", "text", (c) => {
      c.save(); c.font = `italic 800 46px ${PISMO}`; c.textAlign = "center"; c.fillStyle = "#fff"; c.shadowColor = "rgba(0,0,0,0.9)"; c.shadowBlur = 18;
      G().zalomBohaty(c, String(s.text || ""), W - 160).slice(0, 4).forEach((r, i) => { const t = r.map((sl) => sl.map((u) => u.t).join("")).join(" "); c.fillText(t, W / 2, HORNI + 450 + i * 56); });
      c.restore();
    });
    V("hracB", "obraz", (c) => fireHracB(c, s, { vyska: 1000 }));
    V("hracA", "obraz", (c) => fireHrac(c, s, { x: W + 110, spodek: H + 30, vyska: 1220, sirka: 860 }));
    const let_ = (s.cislo && +s.cislo < 200 ? s.cislo : "") || (() => { const m = String(s.datum || "").match(/(\d{4})/); return m ? String(new Date().getFullYear() - +m[1]) : ""; })();
    V("datum", "text", (c) => fireRadek(c, s.datum || "", 1190, { max: 66, sirka: 480, zarovnani: "left", x: 80, italic: true }));
    V("let", "text", (c) => { fireCislo(c, let_, 90, 1430, { max: 250, sirka: 380, barva: CERVENA, italic: true }); fireRadek(c, "let zpět", DOLE, { max: 110, sirka: 520, zarovnani: "left", x: 70, italic: true, prechod: ["#ffffff", "#9a9a9a"] }); });
  },
  // poznej hráče: štítek, jméno přes šířku, hráč, čísla kariéry vlevo
  profil(ctx, s) {
    fireBg(ctx, s);
    V("podtitul", "text", (c) => firePodtitul(c, s.stitek || "Poznej hráče", HORNI + 40));
    const radky = String(s.nadpis || "").replace(/\*/g, "").trim().split(/\s+/);
    const jm = radky.length > 1 ? [radky.slice(0, -1).join(" "), radky[radky.length - 1]] : radky;
    let y = V("nadpis", "text", (c) => {
      let yy = HORNI + 150;
      jm.forEach((r, i) => {
        const t = r.toUpperCase(), v = fireVelikost(c, t, { max: i ? 230 : 130, min: 56 });
        if (HACKY.test(t)) yy += v * 0.1;
        const base = yy + v * 0.74;
        fireRadek(c, t, base, { max: v, min: v, barva: i ? CERVENA : "#fff", zare: i ? CERVENA : null });
        yy = base + v * 0.1;
      });
      return yy;
    });
    if (s.text) { const yt = y; V("text", "text", (c) => fireRadek(c, s.text, yt + 58, { max: 40, min: 26, sirka: W - 200, pismo: UZKE, vaha: 700, prechod: ["#eaeaea", "#9a9a9a"] })); y += 70; }
    if (s.foto2) V("hracB", "obraz", (c) => fireHrac(c, s, { x: W - 330, kotva: "stred", spodek: H + 30, vyska: Math.max(900, H - y - 200), sirka: 700, foto: s.foto2 }));
    V("hracA", "obraz", (c) => fireHrac(c, s, { x: W + 140, spodek: H + 40, vyska: Math.max(1050, H - y - 20), sirka: s.foto2 ? 760 : 1000 }));
    const st4 = (s.statistiky || []).filter((x) => x?.cislo).slice(0, 3);
    V("statistiky", "text", (c) => {
      let yy = DOLE - 40 - (st4.length - 1) * 240;
      st4.forEach((x) => {
        fireCislo(c, x.cislo, 58, yy - 46, { max: 170, sirka: 440 });
        fireRadek(c, x.popis || "", yy + 8, { max: 42, min: 26, sirka: 440, zarovnani: "left", x: 62, pismo: UZKE, vaha: 700, barva: ZLUTA });
        yy += 240;
      });
    });
  },
  uspechy(ctx, s) {
    fireBg(ctx, s, s.pozadi || s.foto, 1.2);
    if (s.foto2) V("hracB", "obraz", (c) => { c.globalAlpha = 0.75; fireHrac(c, s, { x: W - 380, kotva: "stred", spodek: H + 30, vyska: 1050, sirka: 700, foto: s.foto2 }); });
    V("hracA", "obraz", (c) => { c.globalAlpha = 0.78; fireHrac(c, s, { x: W + 160, spodek: H + 40, vyska: 1250, sirka: 950 }); });
    const yN = V("nadpis", "text", (c) => fireNadpis(c, s, HORNI + 10, { max: 160 }));
    const y = V("podtitul", "text", (c) => firePodtitul(c, s.stitek, yN + 14));
    const pol = (s.polozky || []).filter((x) => x?.text).slice(0, 7);
    V("polozky", "text", (c) => {
      const top = y + 40, krok = Math.min(160, (DOLE - top) / Math.max(1, pol.length));
      pol.forEach((x, i) => {
        const yy = top + i * krok;
        fireCislo(c, x.rok || "", 60, yy + 70, { max: 92, sirka: 210, barva: ZLUTA });
        c.save(); c.font = `900 40px ${PISMO}`; c.fillStyle = "#fff"; c.shadowColor = "rgba(0,0,0,0.9)"; c.shadowBlur = 14;
        G().zalomBohaty(c, String(x.text).toUpperCase(), W - 330).slice(0, 2).forEach((r, j) => G().kresliBohatyRadek(c, r, 290, yy + 40 + j * 46, CERVENA));
        c.restore();
      });
    });
  },
  info(ctx, s) {
    fireBg(ctx, s);
    const yN = V("nadpis", "text", (c) => fireNadpis(c, s, HORNI + 10, { max: 180 }));
    const y = V("podtitul", "text", (c) => firePodtitul(c, s.stitek, yN + 14));
    if (s.foto2) V("hracB", "obraz", (c) => fireHrac(c, s, { x: W - 380, kotva: "stred", spodek: H + 30, vyska: 950, sirka: 700, foto: s.foto2 }));
    V("hracA", "obraz", (c) => fireHrac(c, s, { x: W + 150, spodek: H + 40, vyska: 1150, sirka: 950 }));
    V("text", "text", (c) => {
      c.save(); c.font = `800 46px ${PISMO}`; c.shadowColor = "rgba(0,0,0,0.95)"; c.shadowBlur = 20;
      G().zalomBohaty(c, String(s.text || ""), 600).slice(0, 7).forEach((r, i) => G().kresliBohatyRadek(c, r, 60, y + 90 + i * 60, ZLUTA));
      c.restore();
    });
  },
  hook(ctx, s) {
    fireBg(ctx, s);
    V("hracB", "obraz", (c) => fireHracB(c, s, { vyska: 1050 }));
    V("hracA", "obraz", (c) => fireHrac(c, s, { x: s.foto2 ? W - 330 : W / 2, kotva: "stred", spodek: H, vyska: 1250, sirka: s.foto2 ? 800 : 1000 }));
    const y = V("nadpis", "text", (c) => fireNadpis(c, s, 1010, { max: 160 }));
    V("podtitul", "text", (c) => firePodtitul(c, s.stitek || s.text, Math.min(DOLE - 60, y + 30)));
  },
  kviz(ctx, s, nahled) {
    fireBg(ctx, s, s.pozadi || s.foto, 1.3);
    const yN = V("nadpis", "text", (c) => fireNadpis(c, { ...s, nadpis: s.nadpis || "Kdo je *to*?" }, HORNI + 10, { max: 190 }));
    const y = V("podtitul", "text", (c) => firePodtitul(c, s.stitek || "Hádanka", yN + 14));
    V("hracA", "obraz", (c) => fireHrac(c, s, { x: W / 2, kotva: "stred", spodek: H, vyska: H - y - 140, sirka: 1000, silueta: true }));
    if (nahled) V("nalepka", "text", (c) => misto(c, s, 120, 1100, 840, 420, "nálepka Kvíz"));
  },
  odhaleni(ctx, s) {
    fireBg(ctx, s);
    const yP = V("podtitul", "text", (c) => firePodtitul(c, s.stitek || "Správná odpověď", HORNI + 30));
    const y = V("nadpis", "text", (c) => fireNadpis(c, s, yP + 10, { max: 190 }));
    V("hracB", "obraz", (c) => fireHracB(c, s, { vyska: Math.max(800, H - y - 260) }));
    V("hracA", "obraz", (c) => fireHrac(c, s, { x: s.foto2 ? W - 330 : W / 2, kotva: "stred", spodek: H, vyska: H - y - 60, sirka: s.foto2 ? 800 : 1000 }));
    V("text", "text", (c) => fireSpodniText(c, s.text, DOLE - 80, { x: 60, sirka: 700 }));
  },
  anketa(ctx, s, nahled) {
    fireBg(ctx, s, s.pozadi || s.foto, 1.2);
    const y = V("nadpis", "text", (c) => fireNadpis(c, s, HORNI + 10, { max: 150 }));
    V("hracA", "obraz", (c) => fireHrac(c, s, { x: -60, kotva: "vlevo", spodek: H - 90, vyska: 1300, sirka: 700 }));
    V("hracB", "obraz", (c) => fireHrac(c, s, { x: W + 60, kotva: "vpravo", spodek: H - 90, vyska: 1300, sirka: 700, foto: s.foto2 }));
    V("vs", "text", (c) => fireRadek(c, "VS", y + 250, { max: 190, sirka: 260, italic: true, barva: CERVENA, zare: CERVENA }));
    V("a", "text", (c) => fireRadek(c, s.a || "", DOLE, { max: 70, sirka: 470, zarovnani: "left", x: 40, prechod: ["#ffffff", "#a0a0a0"] }));
    V("b", "text", (c) => {
      c.save(); c.font = `900 70px ${PISMO}`; const wb = c.measureText(String(s.b || "").toUpperCase()).width; c.restore();
      fireRadek(c, s.b || "", DOLE, { max: 70, sirka: 470, zarovnani: "left", x: Math.max(W / 2 + 20, W - 40 - Math.min(470, wb)), prechod: ["#ffffff", "#a0a0a0"] });
    });
    if (nahled) V("nalepka", "text", (c) => misto(c, s, 190, 1050, 700, 200, "nálepka Anketa"));
  },
  otazka(ctx, s, nahled) {
    fireBg(ctx, s, s.pozadi || s.foto, 1.2);
    const yN = V("nadpis", "text", (c) => fireNadpis(c, s, HORNI + 10, { max: 170 }));
    V("podtitul", "text", (c) => firePodtitul(c, s.stitek || s.text, yN + 14));
    V("hracB", "obraz", (c) => fireHracB(c, s, { vyska: 850 }));
    V("hracA", "obraz", (c) => fireHrac(c, s, { x: W + 100, spodek: H + 30, vyska: 1000, sirka: 760 }));
    if (nahled) V("nalepka", "text", (c) => misto(c, s, 80, 1050, 640, 330, "nálepka Otázky"));
  },
};


// =====================================================================================================
// MAGAZÍN (výchozí styl): ostrá fotka přes celý snímek, filmové barvy, text dole na tmavém přechodu
// (nikdy přes obličej), jasná hierarchie: štítek → nadpis → text. Jedna typografická soustava pro celou sérii.
// Podle skillů: social (háček, ukládání/sdílení), better-typography (stupnice, řádkování), better-layout
// (mřížka, okraje, bezpečné zóny), better-colors (2 barvy značky + barva týmu jako akcent).
// =====================================================================================================
const M = 72;                       // boční okraj
const SPOD = SPODNI - 34;           // spodní hrana textového bloku (nad polem Odpovědět)
const VRCH = HORNI + 96;            // horní hrana obsahu pod logem
const CERV_Z = "#e01e26", ZELENA = "#22c55e";
// písma: Montserrat (nadpisy, čísla, štítky) + Helvetica na text (Windows: Arial)
const HELV = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const FONT_N = (v, vaha = 900) => `${vaha >= 850 ? 900 : 800} ${v}px ${PISMO}`;
const FONT_C = (v) => `900 ${v}px ${PISMO}`;
const FONT_L = (v) => `800 ${v}px ${PISMO}`;
const FONT_T = (v, vaha = 500) => `${vaha >= 650 ? 700 : 500} ${v}px ${HELV}`;
// Bez typických AI prvků: žádné pomlčky (— –), spojovníky mezi slovy, tři tečky ani tečky mezi údaji (·).
function cisty(t) {
  return String(t ?? "")
    .replace(/(\d{4})\s*[–—-]\s*(\d{2,4})/g, "$1 až $2")      // 1990–2018 → 1990 až 2018
    .replace(/\b(\d{1,2})\s*[–—-]\s*(\d{1,2})\b/g, "$1:$2")     // skóre 6-0 → 6:0
    .replace(/\s+[–—-]+\s+/g, ", ")                               // slovo – slovo → slovo, slovo
    .replace(/[–—]/g, ", ")
    .replace(/\s*·\s*/g, ", ")
    .replace(/\s*(…|\.\.\.)\s*$/gm, "")
    .replace(/…|\.\.\./g, " ")
    .replace(/,\s*,/g, ",").replace(/ {2,}/g, " ")
    .replace(/,\s*$/gm, "").trim();
}
const akcent = (s) => (/^#[0-9a-f]{6}$/i.test(s.barva || "") ? s.barva : CERV_Z);

// --- foto a světlo ---
function mFoto(ctx, foto, [x, y, w, h]) {
  const img = obrazek(foto);
  if (!img) return false;
  const p = foto.pohled || { cx: 0.5, cy: 0.35, zoom: 1 };
  const { sx, sy, sw, sh } = G().vyrez(img, p, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
  return true;
}
function mPrazdne(ctx, s, [x, y, w, h] = [0, 0, W, H]) {
  const g = ctx.createRadialGradient(x + w * 0.7, y + h * 0.25, 60, x + w * 0.5, y + h * 0.4, Math.max(w, h));
  g.addColorStop(0, "#232a3d"); g.addColorStop(0.55, "#0d1018"); g.addColorStop(1, "#040507");
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  // diagonální pruhy značky
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.globalAlpha = 0.07; ctx.fillStyle = akcent(s);
  for (let i = -4; i < 10; i++) { ctx.beginPath(); ctx.moveTo(x + i * 220, y); ctx.lineTo(x + i * 220 + 90, y); ctx.lineTo(x + i * 220 - 600, y + h); ctx.lineTo(x + i * 220 - 690, y + h); ctx.fill(); }
  ctx.restore();
}
// barevné ladění: lehké ztmavení, tón týmu do stínů, vinětace
function mLadeni(ctx, s, [x, y, w, h] = [0, 0, W, H], tma = 0.12) {
  ctx.save();
  ctx.fillStyle = `rgba(6,8,14,${tma})`; ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = "soft-light"; ctx.globalAlpha = 0.28; ctx.fillStyle = akcent(s); ctx.fillRect(x, y, w, h);
  ctx.restore();
  const v = ctx.createRadialGradient(x + w / 2, y + h * 0.42, Math.min(w, h) * 0.35, x + w / 2, y + h * 0.5, Math.max(w, h) * 0.78);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = v; ctx.fillRect(x, y, w, h);
}
// přechod do černé (plynulý, bez „schodu“) – od `od` průhledně, v `plne` plně, pod tím plná černá
function mPrechod(ctx, od, plne, max = 0.96, barva = "5,6,9") {
  const g = ctx.createLinearGradient(0, od, 0, plne);
  [[0, 0], [0.25, 0.18], [0.5, 0.48], [0.75, 0.8], [1, 1]].forEach(([t, a]) => g.addColorStop(t, `rgba(${barva},${a * max})`));
  ctx.fillStyle = g; ctx.fillRect(0, od, W, plne - od);
  ctx.fillStyle = `rgba(${barva},${max})`; ctx.fillRect(0, plne - 1, W, H - plne + 1);
}
function mHorniStin(ctx, vyska = 560, max = 0.62) {
  const g = ctx.createLinearGradient(0, 0, 0, vyska);
  g.addColorStop(0, `rgba(0,0,0,${max})`); g.addColorStop(0.6, `rgba(0,0,0,${max * 0.35})`); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, vyska);
}
let zrnoDlazdice = null;
function mZrno(ctx) {
  if (!zrnoDlazdice) {
    zrnoDlazdice = document.createElement("canvas"); zrnoDlazdice.width = zrnoDlazdice.height = 220;
    const g = zrnoDlazdice.getContext("2d"), d = g.createImageData(220, 220);
    for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 200; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  ctx.save(); ctx.globalAlpha = 0.05; ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = ctx.createPattern(zrnoDlazdice, "repeat"); ctx.fillRect(0, 0, W, H); ctx.restore();
}
function mMozaika(ctx, foto, blok = 60) {
  const img = obrazek(foto);
  if (!img) return false;
  const c = document.createElement("canvas"); c.width = Math.ceil(W / blok); c.height = Math.ceil(H / blok);
  const g = c.getContext("2d");
  const p = foto.pohled || { cx: 0.5, cy: 0.35, zoom: 1 };
  const { sx, sy, sw, sh } = G().vyrez(img, p, W, H);
  g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, 0, 0, W, H); ctx.restore();
  return true;
}
function mRozmaz(ctx, s, foto, tma = 0.6) {
  if (mFoto(ctx, foto, [0, 0, W, H])) { rozmaz(ctx, 16); ctx.fillStyle = `rgba(4,5,9,${tma})`; ctx.fillRect(0, 0, W, H); }
  else mPrazdne(ctx, s);
}

// --- značka a kredit ---
function mZnacka(ctx) {
  G().kresliLogo(ctx, "bila", { x: M, y: HORNI + 4, sirka: 112 });
}
// kredit fotky do obrázku jen na přání (jinak je v postupu, viz kredityText)
function mKredit(ctx, s) {
  if (!st.kreditVObrazku) return;
  const k = [s.foto?.kredit, s.foto2?.kredit, s.pozadi?.kredit].filter(Boolean).join(" · ").replace(/^📸\s*/, "");
  if (!k) return;
  ctx.save(); ctx.translate(W - 26, SPODNI - 20); ctx.rotate(-Math.PI / 2);
  ctx.font = FONT_T(19, 500); ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.fillText(k.slice(0, 120), 0, 0, 1150); ctx.restore();
}

// --- typografie ---
// štítek: krátká barevná linka + text verzálkami s prostrkem
function mStitek(ctx, text, x, y, { barva = CERV_Z, zarovnani = "left" } = {}) {
  if (!text) return y;
  ctx.save(); ctx.font = FONT_L(28); if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
  const t = cisty(text).replace(/\*/g, "").toUpperCase(), tw = ctx.measureText(t).width, bw = tw + 34;
  const x0 = zarovnani === "center" ? W / 2 - bw / 2 : x;
  ctx.fillStyle = barva; ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 16;
  ctx.fillRect(x0, y, bw, 50); ctx.shadowBlur = 0;
  ctx.fillStyle = "#fff"; ctx.fillText(t, x0 + 17 + 1.5, y + 35);
  ctx.restore();
  return y + 50;
}
// nadpis: verzálky, jedna velikost pro celý blok (vejde se do šířky i počtu řádků), *slovo* = žlutě
function mRozvrh(ctx, text, { sirka = W - 2 * M, max = 130, min = 56, radku = 4, font = FONT_N, verzalky = true } = {}) {
  const t = verzalky ? cisty(text).toUpperCase() : cisty(text);
  let v = max, r = [];
  for (; v >= min; v -= 3) {
    ctx.font = font(v); r = G().zalomBohaty(ctx, t, sirka);
    if (r.length <= radku && r.every((x) => G().sirkaRadku(ctx, x) <= sirka + 1)) break;
  }
  v = Math.max(min, v); ctx.font = font(v); r = G().zalomBohaty(ctx, t, sirka).slice(0, radku);
  // vyvážené řádky (bez osamělého slova na konci): nejužší šířka se stejným počtem řádků
  if (r.length > 1 && !t.includes("\n")) {
    let lo = sirka * 0.5, hi = sirka;
    for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (G().zalomBohaty(ctx, t, mid).length <= r.length) hi = mid; else lo = mid; }
    const rv = G().zalomBohaty(ctx, t, hi + 1);
    if (rv.length === r.length) r = rv;
  }
  const lh = v * 1.06;
  const txt = (x) => (x || []).map((sl) => sl.map((u) => u.t).join("")).join(" ");
  const m0 = ctx.measureText(txt(r[0])), m1 = ctx.measureText(txt(r[r.length - 1]));
  const hore = Math.max(v * 0.72, m0.actualBoundingBoxAscent || v * 0.8), dole = Math.max(v * 0.02, m1.actualBoundingBoxDescent || 0);
  return { r, v, lh, hore, font: font(v), vyska: r.length ? hore + (r.length - 1) * lh + dole : 0 };
}
function mKresliRozvrh(ctx, R, x, y, { barvaZv = ZLUTA, zaklad = "#fff", zarovnani = "left", stin = true } = {}) {
  ctx.save(); ctx.font = R.font;
  if (stin) { ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 4; }
  R.r.forEach((radek, i) => {
    const w = G().sirkaRadku(ctx, radek);
    const xx = zarovnani === "center" ? W / 2 - w / 2 : zarovnani === "right" ? x - w : x;
    G().kresliBohatyRadek(ctx, radek, xx, y + R.hore + i * R.lh, barvaZv, zaklad);
  });
  ctx.restore();
  return y + R.vyska;
}
function mTextRozvrh(ctx, text, { sirka = W - 2 * M, v = 40, radku = 4, vaha = 600, font = null } = {}) {
  const f = font ? font(v) : FONT_T(v, vaha);
  ctx.font = f;
  const r = G().zalomBohaty(ctx, cisty(text), sirka).slice(0, radku);
  const lh = v * 1.34;
  return { r, v, lh, font: f, hore: v * 0.95, vyska: r.length ? v * 0.95 + (r.length - 1) * lh + v * 0.3 : 0 };
}
function mKresliText(ctx, R, x, y, { barva = "rgba(255,255,255,0.9)", barvaZv = ZLUTA, zarovnani = "left" } = {}) {
  ctx.save(); ctx.font = R.font; ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 14;
  R.r.forEach((radek, i) => {
    const w = G().sirkaRadku(ctx, radek);
    G().kresliBohatyRadek(ctx, radek, zarovnani === "center" ? W / 2 - w / 2 : x, y + R.hore + i * R.lh, barvaZv, barva);
  });
  ctx.restore();
  return y + R.vyska;
}
// obří číslo (Anton) – výška ≈ 0,74 velikosti
function mCisloRozvrh(ctx, cislo, { sirka = W - 2 * M, max = 330, min = 120 } = {}) {
  const t = String(cislo || "");
  ctx.font = FONT_C(100);
  const v = Math.max(min, Math.min(max, (100 * sirka) / (ctx.measureText(t).width || 1)));
  ctx.font = FONT_C(v);
  const m = ctx.measureText(t);
  const hore = m.actualBoundingBoxAscent || v * 0.86, dole = m.actualBoundingBoxDescent || 0;
  return { t, v, hore, vyska: t ? hore + dole : 0 };
}
function mKresliCislo(ctx, R, x, y, { barva = ZLUTA, zarovnani = "left" } = {}) {
  if (!R.t) return y;
  ctx.save(); ctx.font = FONT_C(R.v); ctx.textAlign = zarovnani;
  ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 36; ctx.shadowOffsetY = 8;
  ctx.fillStyle = barva; ctx.fillText(R.t, zarovnani === "center" ? W / 2 : x, y + R.hore);
  ctx.restore();
  return y + R.vyska;
}
// Skládání bloku odspodu: [{id, vyska, mezera, kresli(c, y)}] → kreslí shora dolů tak, aby končil na `spodek`.
function mStoh(prvky, spodek = SPOD, { stred = null } = {}) {
  const p = prvky.filter((x) => x && x.vyska > 0);
  const celkem = p.reduce((a, x, i) => a + x.vyska + (i ? x.mezera || 0 : 0), 0);
  let y = stred ? Math.max(stred[0], (stred[0] + stred[1]) / 2 - celkem / 2) : spodek - celkem;
  const zacatek = y;
  p.forEach((x, i) => { if (i) y += x.mezera || 0; const yy = y; V(x.id, "text", (c) => x.kresli(c, yy)); y += x.vyska; });
  return zacatek;
}
// prvky bloku
const pStitek = (ctx, text, o = {}) => text ? { id: "podtitul", vyska: 50, mezera: o.mezera ?? 0, kresli: (c, y) => mStitek(c, text, M, y, o) } : null;
const pNadpis = (ctx, text, o = {}) => { if (!String(text || "").trim()) return null; const R = mRozvrh(ctx, text, o); return { id: o.id || "nadpis", vyska: R.vyska, mezera: o.mezera ?? 24, kresli: (c, y) => mKresliRozvrh(c, R, o.x ?? M, y, o) }; };
const pText = (ctx, text, o = {}) => { if (!String(text || "").trim()) return null; const R = mTextRozvrh(ctx, text, o); return { id: o.id || "text", vyska: R.vyska, mezera: o.mezera ?? 22, kresli: (c, y) => mKresliText(c, R, o.x ?? M, y, o) }; };
const pCislo = (ctx, cislo, o = {}) => { if (!cislo) return null; const R = mCisloRozvrh(ctx, cislo, o); return { id: o.id || "cislo", vyska: R.vyska, mezera: o.mezera ?? 14, kresli: (c, y) => mKresliCislo(c, R, M, y, o) }; };

// nálepka (jen náhled) – samo si najde volné místo
function mNalepka(nahled, s, x, y, w, h, popis) { if (nahled) V("nalepka", "text", (c) => misto(c, s, x, y, w, h, popis)); }
// pozadí s fotkou přes celý snímek + přechod dole
function mCelaFotka(ctx, s, od = 760, plne = 1380, max = 0.95) {
  if (mFoto(ctx, s.foto, [0, 0, W, H])) mLadeni(ctx, s); else mPrazdne(ctx, s);
  mHorniStin(ctx);
  mPrechod(ctx, od, plne, max);
}
// fotka jen nahoře (do výšky `vyska`), pod ní tma
function mHorniFotka(ctx, s, vyska, od) {
  ctx.fillStyle = "#050609"; ctx.fillRect(0, 0, W, H);
  if (mFoto(ctx, s.foto, [0, 0, W, vyska])) mLadeni(ctx, s, [0, 0, W, vyska]); else mPrazdne(ctx, s, [0, 0, W, vyska]);
  mHorniStin(ctx);
  mPrechod(ctx, od, vyska, 1, "5,6,9");
}

const MAG_KRESLENI = {
  hook(ctx, s) {
    mCelaFotka(ctx, s, 720, 1360);
    mStoh([
      pStitek(ctx, s.stitek),
      pNadpis(ctx, s.nadpis, { max: 150, min: 64, radku: 4, mezera: 22 }),
      pText(ctx, s.text, { v: 42, radku: 3, mezera: 26 }),
    ]);
  },
  fakt(ctx, s) {
    mHorniFotka(ctx, s, 1240, 600);
    const meta = String(s.text || "").split("\n").map((t) => t.trim()).filter(Boolean).slice(0, 2).join(", ");
    mStoh([
      pStitek(ctx, s.stitek || "Rekord"),
      pCislo(ctx, s.cislo, { max: 300, mezera: 18 }),
      pNadpis(ctx, s.nadpis, { max: 88, min: 50, radku: 3, mezera: 10 }),
      s.jmeno ? { id: "jmeno", vyska: 46, mezera: 26, kresli: (c, y) => { c.save(); c.font = FONT_L(40); if ("letterSpacing" in c) c.letterSpacing = "1px"; c.fillStyle = ZLUTA; c.fillText(cisty(s.jmeno).toUpperCase(), M, y + 40, W - 2 * M); c.restore(); } } : null,
      pText(ctx, meta, { v: 34, radku: 1, font: (v) => FONT_T(v, 500), id: "datum", mezera: 10, barva: "rgba(255,255,255,0.72)" }),
    ]);
  },
  profil(ctx, s) {
    mCelaFotka(ctx, s, 620, 1180);
    const slova = String(s.nadpis || "").replace(/\*/g, "").trim().split(/\s+/).filter(Boolean);
    const krestni = slova.length > 1 ? slova.slice(0, -1).join(" ") : "", prijmeni = slova[slova.length - 1] || "";
    const st4 = (s.statistiky || []).filter((x) => x?.cislo).slice(0, 3);
    const n = st4.length, mez = 28, sw = n ? (W - 2 * M - mez * (n - 1)) / n : 0;
    ctx.font = FONT_C(100);
    const vC = n ? Math.min(100, ...st4.map((x) => (100 * (sw - 8)) / (ctx.measureText(String(x.cislo)).width || 1))) : 0;
    const statistiky = n ? { id: "statistiky", vyska: 20 + vC * 0.76 + 16 + 70, mezera: 40, kresli: (c, y) => {
      st4.forEach((x, i) => {
        const bx = M + i * (sw + mez);
        c.fillStyle = i ? "rgba(255,255,255,0.35)" : akcent(s); c.fillRect(bx, y, 56, 6);
        c.save(); c.font = FONT_C(vC); c.fillStyle = i ? "#fff" : ZLUTA; c.shadowColor = "rgba(0,0,0,0.5)"; c.shadowBlur = 20;
        c.fillText(String(x.cislo), bx, y + 20 + vC * 0.76); c.restore();
        c.font = FONT_T(30, 500); c.fillStyle = "rgba(255,255,255,0.8)";
        G().zalomBohaty(c, cisty(x.popis).toUpperCase(), sw - 6).slice(0, 2).forEach((r, j) => G().kresliBohatyRadek(c, r, bx, y + 20 + vC * 0.76 + 44 + j * 34, ZLUTA, "rgba(255,255,255,0.78)"));
      });
    } } : null;
    mStoh([
      pStitek(ctx, s.stitek || "Poznej hráče"),
      krestni ? pNadpis(ctx, krestni, { id: "jmeno", max: 70, min: 44, radku: 1, mezera: 18, font: (v) => FONT_N(v, 800) }) : null,
      pNadpis(ctx, `*${prijmeni}*`, { max: 210, min: 80, radku: 1, mezera: krestni ? 6 : 18 }),
      pText(ctx, cisty(s.text).replace(/\*/g, "").toUpperCase(), { v: 30, radku: 1, font: (v) => FONT_L(v), mezera: 16, barva: "rgba(255,255,255,0.75)" }),
      statistiky,
    ]);
  },
  uspechy(ctx, s) {
    mHorniFotka(ctx, s, 960, 380);
    let pol = (s.polozky || []).filter((x) => x?.text).slice(0, 6);
    const radek = (c, x) => { c.font = FONT_T(40, 700); return Math.min(2, G().zalomBohaty(c, cisty(x.text), W - 2 * M - 200).length); };
    const vyskaRadku = (x) => 30 + radek(ctx, x) * 48 + 4;
    const N = pNadpis(ctx, s.nadpis, { max: 108, min: 56, radku: 2, mezera: 20 });
    const volno = SPOD - VRCH - 42 - (N?.vyska || 0) - 60;
    while (pol.length > 2 && pol.reduce((a, x) => a + vyskaRadku(x), 0) > volno) pol = pol.slice(0, -1);
    const seznam = pol.length ? { id: "polozky", vyska: pol.reduce((a, x) => a + vyskaRadku(x), 0), mezera: 40, kresli: (c, y) => {
      let yy = y;
      pol.forEach((x, i) => {
        const h = vyskaRadku(x);
        if (i) { c.fillStyle = "rgba(255,255,255,0.12)"; c.fillRect(M, yy - 2, W - 2 * M, 2); }
        c.save(); c.font = FONT_C(54); c.fillStyle = ZLUTA; c.fillText(String(x.rok || ""), M, yy + 22 + 42, 180); c.restore();
        c.font = FONT_T(40, 700); c.save(); c.shadowColor = "rgba(0,0,0,0.5)"; c.shadowBlur = 10;
        G().zalomBohaty(c, cisty(x.text), W - 2 * M - 200).slice(0, 2).forEach((r, j) => G().kresliBohatyRadek(c, r, M + 200, yy + 22 + 40 + j * 48, ZLUTA));
        c.restore();
        yy += h;
      });
    } } : null;
    mStoh([pStitek(ctx, s.stitek || "Úspěchy"), N, seznam]);
  },
  info(ctx, s, nahled) {
    mHorniFotka(ctx, s, 1150, 520);
    const T = s.text ? mTextRozvrh(ctx, s.text, { v: 42, radku: 7, sirka: W - 2 * M - 34 }) : null;
    mStoh([
      pStitek(ctx, s.stitek || "Víš, že"),
      pNadpis(ctx, s.nadpis, { max: 116, min: 56, radku: 3, mezera: 22 }),
      T ? { id: "text", vyska: T.vyska + 8, mezera: 34, kresli: (c, y) => { c.fillStyle = akcent(s); c.fillRect(M, y + 6, 8, T.vyska - 6); mKresliText(c, T, M + 34, y); } } : null,
    ], nahled && s.nalepka ? SPOD - 170 : SPOD);
    if (s.nalepka) mNalepka(nahled, s, 240, SPOD - 140, 600, 120, "nálepka");
  },
  kviz(ctx, s, nahled) {
    const v = vyrezImg(s.foto);
    if (v) {
      mRozmaz(ctx, s, s.pozadi || s.foto, 0.7);
      V("hracA", "obraz", (c) => fireHrac(c, s, { x: W / 2, kotva: "stred", spodek: H, vyska: 1150, sirka: 1000, silueta: true }));
    } else if (mMozaika(ctx, s.foto, 54)) { mLadeni(ctx, s, undefined, 0.3); }
    else mPrazdne(ctx, s);
    mHorniStin(ctx, 900, 0.8);
    mPrechod(ctx, 1300, SPODNI + 120, 0.7);
    const yN = mStoh([
      pStitek(ctx, s.stitek || "Hádanka"),
      pNadpis(ctx, s.nadpis || "Kdo je *to*?", { max: 160, min: 70, radku: 3, mezera: 22 }),
    ], 0, { stred: [VRCH, VRCH] });
    mNalepka(nahled, s, 120, Math.max(980, yN + 560), 840, 400, "nálepka Kvíz");
  },
  odhaleni(ctx, s) {
    mCelaFotka(ctx, s, 760, 1360);
    mStoh([
      pStitek(ctx, s.stitek || "Správná odpověď", { barva: ZELENA }),
      pNadpis(ctx, s.nadpis, { max: 156, min: 64, radku: 3, mezera: 22 }),
      pText(ctx, String(s.text || "").replace(/\n/g, ", "), { v: 40, radku: 3, mezera: 24 }),
    ]);
  },
  anketa(ctx, s, nahled) {
    const pul = (W - 8) / 2;
    ctx.fillStyle = "#050609"; ctx.fillRect(0, 0, W, H);
    [[s.foto, 0], [s.foto2, pul + 8]].forEach(([f, x]) => { if (mFoto(ctx, f, [x, 0, pul, H])) mLadeni(ctx, s, [x, 0, pul, H]); else mPrazdne(ctx, s, [x, 0, pul, H]); });
    mHorniStin(ctx, 980, 0.86);
    mPrechod(ctx, 1180, SPODNI + 40, 0.92);
    ctx.fillStyle = "#050609"; ctx.fillRect(pul, 0, 8, H);
    const yN = mStoh([pNadpis(ctx, s.nadpis, { max: 126, min: 60, radku: 3, zarovnani: "center", mezera: 0 })], 0, { stred: [VRCH + 10, VRCH + 10] });
    const N = mRozvrh(ctx, s.nadpis, { max: 126, min: 60, radku: 3 });
    const yVs = yN + N.vyska + 150;
    V("vs", "text", (c) => {
      c.save(); c.fillStyle = CERV_Z; c.shadowColor = "rgba(0,0,0,0.6)"; c.shadowBlur = 30;
      c.beginPath(); c.arc(W / 2, yVs, 82, 0, Math.PI * 2); c.fill(); c.shadowBlur = 0;
      c.lineWidth = 6; c.strokeStyle = "#fff"; c.stroke();
      c.font = FONT_C(70); c.fillStyle = "#fff"; c.textAlign = "center"; c.fillText("VS", W / 2, yVs + 25); c.restore();
    });
    [["a", s.a, pul / 2], ["b", s.b, pul + 8 + pul / 2]].forEach(([id, t, cx]) => V(id, "text", (c) => {
      if (!t) return;
      const R = mRozvrh(c, t, { sirka: pul - 70, max: 76, min: 40, radku: 2 });
      c.save(); c.font = R.font; c.textAlign = "center"; c.fillStyle = "#fff"; c.shadowColor = "rgba(0,0,0,0.7)"; c.shadowBlur = 20;
      R.r.forEach((r, i) => c.fillText(r.map((sl) => sl.map((u) => u.t).join("")).join(" "), cx, SPOD - (R.r.length - 1 - i) * R.lh));
      c.restore();
      c.fillStyle = id === "a" ? ZLUTA : CERV_Z; c.fillRect(cx - 40, SPOD + 18, 80, 7);
    }));
    mNalepka(nahled, s, 190, Math.min(SPOD - 380, yVs + 130), 700, 200, "nálepka Anketa");
  },
  otazka(ctx, s, nahled) {
    mHorniFotka(ctx, s, 1100, 440);
    const kon = 1010;
    mStoh([
      pStitek(ctx, s.stitek || "Napiš nám"),
      pNadpis(ctx, s.nadpis, { max: 124, min: 60, radku: 3, mezera: 22 }),
    ], kon);
    mNalepka(nahled, s, 140, 1060, 800, 330, "nálepka Otázky");
    if (s.text) V("text", "text", (c) => mKresliText(c, mTextRozvrh(c, s.text, { v: 36, radku: 2 }), M, 1420, { zarovnani: "center", barva: "rgba(255,255,255,0.7)" }));
  },
  vyroci(ctx, s) {
    mCelaFotka(ctx, s, 640, 1260);
    const rok = (String(s.datum || "").match(/(\d{4})/) || [])[1];
    const let_ = (s.cislo && +s.cislo < 200 ? String(s.cislo) : "") || (rok ? String(new Date().getFullYear() - +rok) : "");
    const slovo = +let_ === 1 ? "rokem" : "lety";
    const C = mCisloRozvrh(ctx, let_, { max: 300, sirka: 560 });
    mStoh([
      pStitek(ctx, "Dnes před"),
      let_ ? { id: "let", vyska: C.vyska, mezera: 16, kresli: (c, y) => {
        mKresliCislo(c, C, M, y);
        c.font = FONT_C(100); const wc = c.measureText(C.t).width * (C.v / 100);
        c.save(); c.font = FONT_N(Math.min(120, C.v * 0.4)); c.fillStyle = "#fff"; c.shadowColor = "rgba(0,0,0,0.5)"; c.shadowBlur = 20;
        c.fillText(slovo.toUpperCase(), M + wc + 26, y + C.hore); c.restore();
      } } : null,
      s.datum ? { id: "datum", vyska: 46, mezera: 22, kresli: (c, y) => { c.save(); c.font = FONT_L(40); if ("letterSpacing" in c) c.letterSpacing = "1px"; c.fillStyle = ZLUTA; c.fillText(cisty(s.datum).toUpperCase(), M, y + 40, W - 2 * M); c.restore(); } } : null,
      pText(ctx, s.text, { v: 42, radku: 4, mezera: 22 }),
    ]);
  },
  odkaz(ctx, s, nahled) {
    mRozmaz(ctx, s, s.pozadi || s.foto, 0.62);
    mHorniStin(ctx);
    V("podtitul", "text", (c) => mStitek(c, s.stitek || "Nový příspěvek", M, VRCH + 10, { zarovnani: "center" }));
    const kw = 620, kh = 776, kx = (W - kw) / 2, ky = VRCH + 90;
    ctx.save(); ctx.translate(W / 2, ky + kh / 2); ctx.rotate(-0.03); ctx.translate(-W / 2, -(ky + kh / 2));
    ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = 60; ctx.shadowOffsetY = 20; ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.roundRect(kx - 14, ky - 14, kw + 28, kh + 28, 30); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.beginPath(); ctx.roundRect(kx, ky, kw, kh, 18); ctx.clip();
    if (!mFoto(ctx, s.foto, [kx, ky, kw, kh])) mPrazdne(ctx, s, [kx, ky, kw, kh]);
    ctx.restore();
    mStoh([pNadpis(ctx, s.nadpis, { max: 86, min: 48, radku: 2, zarovnani: "center", mezera: 0 })], 0, { stred: [ky + kh + 70, ky + kh + 70] });
    mNalepka(nahled, s, 270, SPOD - 120, 540, 110, "nálepka Odkaz");
  },
  // ManyChat: „Odpověz na story slovem …“ – ManyChat (trigger Story Reply) pošle bonus do zpráv
  cta(ctx, s) {
    mRozmaz(ctx, s, s.pozadi || s.foto, 0.7);
    mHorniStin(ctx);
    const slovo = (window.DHManyChat?.cisteSlovo?.(s.slovo) || String(s.slovo || "").toUpperCase()) || "SLOVO";
    ctx.font = FONT_N(100);
    const vS = Math.min(170, (100 * (W - 2 * M - 140)) / (ctx.measureText(slovo).width || 1));
    const box = { id: "cislo", vyska: vS * 0.74 + 110, mezera: 46, kresli: (c, y) => {
      c.save(); c.font = FONT_N(vS); const tw = c.measureText(slovo).width, bw = tw + 120, bh = vS * 0.74 + 110;
      c.translate(W / 2, y + bh / 2); c.rotate(-0.025);
      c.shadowColor = "rgba(0,0,0,0.6)"; c.shadowBlur = 50; c.shadowOffsetY = 16; c.fillStyle = ZLUTA;
      c.beginPath(); c.roundRect(-bw / 2, -bh / 2, bw, bh, 30); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.fillStyle = "#0b0b0d"; c.textAlign = "center"; c.fillText(slovo, 0, vS * 0.37); c.restore();
    } };
    mStoh([
      pStitek(ctx, s.stitek || "Bonus do zpráv", { zarovnani: "center" }),
      pNadpis(ctx, s.nadpis || "Odpověz na story slovem", { max: 100, min: 54, radku: 3, zarovnani: "center", mezera: 26 }),
      box,
      pText(ctx, "a pošlu ti do zpráv", { v: 38, radku: 1, zarovnani: "center", id: "datum", mezera: 34, barva: "rgba(255,255,255,0.7)" }),
      pNadpis(ctx, s.odmena || s.text || "", { id: "text", max: 64, min: 40, radku: 3, zarovnani: "center", mezera: 10, font: (v) => FONT_N(v, 800) }),
    ], 0, { stred: [VRCH + 40, SPOD - 200] });
    V("let", "text", (c) => {
      c.save(); c.font = FONT_L(30); if ("letterSpacing" in c) c.letterSpacing = "4px"; c.fillStyle = ZLUTA; c.textAlign = "center";
      c.fillText("ODPOVĚZ TADY DOLE", W / 2, SPOD - 40);
      c.strokeStyle = ZLUTA; c.lineWidth = 8; c.lineCap = "round"; c.lineJoin = "round";
      c.beginPath(); c.moveTo(W / 2 - 30, SPOD - 4); c.lineTo(W / 2, SPOD + 24); c.lineTo(W / 2 + 30, SPOD - 4); c.stroke(); c.restore();
    });
  },
};
// společné: značka nahoře, kredit a zrno navrch
function magazin(typ) {
  const fn = MAG_KRESLENI[typ] || MAG_KRESLENI.hook;
  return (ctx, s, nahled) => { fn(ctx, s, nahled); mZnacka(ctx); mKredit(ctx, s); mZrno(ctx); };
}

// 1) příprava: pozadí + vrstvy prvků (dražší; při tažení se znovu nepočítá)
function pripravSnimek(s, nahled) {
  const bg = document.createElement("canvas"); bg.width = W; bg.height = H;
  const ctx = bg.getContext("2d");
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  const fire = st.styl === "fire";
  const fn = fire ? (FIRE_KRESLENI[s.typ] || (s.typ === "cta" ? magazin("cta") : null)) : magazin(s.typ);
  PR = fn ? { vrstvy: [] } : null; PR_ctx = ctx;
  try { (fn || KRESLENI[s.typ] || FIRE_KRESLENI.hook)(ctx, s, nahled); }
  catch (e) { console.warn("Story se nepodařilo vykreslit:", e); }
  finally { const pr = PR; PR = null; if (fire && s.typ !== "cta") kredit(ctx, s); return { bg, vrstvy: pr ? pr.vrstvy : [] }; }
}
// 2) složení: pozadí + vrstvy s posunem/měřítkem (rychlé)
let posledniBoxy = [];
function slozSnimek(c, s, pr, nahled = false) {
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  ctx.drawImage(pr.bg, 0, 0);
  const boxy = [];
  // hráči dospod, texty a nálepky navrch (vždy čitelné)
  const poradi = [...pr.vrstvy.filter((v) => v.druh === "obraz"), ...pr.vrstvy.filter((v) => v.druh !== "obraz")];
  const trans = new Map(poradi.map((v) => [v, transformace(s, v)]));
  // místo pro nálepku: když ho nikdo neposunul ručně, samo si najde místo mimo hlavy hráčů a texty
  const nal = poradi.find((v) => v.id === "nalepka");
  if (nal && !(s.posun || {}).nalepka) trans.set(nal, volneMisto(nal, trans.get(nal), poradi, trans));
  for (const v of poradi) {
    const t = trans.get(v);
    ctx.save();
    ctx.translate(t.rect.x, t.rect.y); ctx.scale(t.k, t.k);
    ctx.drawImage(v.c, 0, 0);
    ctx.restore();
    boxy.push({ id: v.id, druh: v.druh, ...t.rect, tdx: t.dx, tdy: t.dy, tk: t.k });
  }
  if (nahled) {
    posledniBoxy = boxy;
    if (st.zony) {
      ctx.fillStyle = "rgba(255,40,60,0.18)"; ctx.fillRect(0, 0, W, HORNI); ctx.fillRect(0, SPODNI, W, H - SPODNI);
      ctx.font = `600 26px Inter, sans-serif`; ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.textAlign = "center";
      ctx.fillText("zde Instagram ukazuje profil a průběh – texty sem nejdou", W / 2, HORNI / 2);
      ctx.fillText("zde je pole Odpovědět – texty sem nejdou", W / 2, SPODNI + 80);
      ctx.textAlign = "left";
    }
    const b = boxy.find((x) => x.id === st.prvek);
    if (b) {
      ctx.save(); ctx.setLineDash([16, 10]); ctx.lineWidth = 4; ctx.strokeStyle = "#ff5fa2";
      ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.setLineDash([]);
      ctx.fillStyle = "#ff5fa2"; ctx.font = `800 28px Inter, sans-serif`;
      const t = PRVKY[b.id] || b.id, tw = ctx.measureText(t).width + 20;
      ctx.fillRect(b.x, Math.max(0, b.y - 40), tw, 40); ctx.fillStyle = "#fff"; ctx.fillText(t, b.x + 10, Math.max(28, b.y - 11));
      ctx.restore();
    }
  }
}
// průhlednost hráče (zmenšená maska) – pro hledání volného místa
function maska(v) {
  if (v.maska) return v.maska;
  const mw = Math.max(1, Math.round(v.c.width / 8)), mh = Math.max(1, Math.round(v.c.height / 8));
  const c = document.createElement("canvas"); c.width = mw; c.height = mh;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(v.c, 0, 0, mw, mh);
  const d = g.getImageData(0, 0, mw, mh).data, a = new Uint8Array(mw * mh);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return (v.maska = { a, mw, mh });
}
function alfaHrace(v, t, x, y) {
  const r = t.rect;
  if (x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h) return 0;
  const m = maska(v);
  const mx = Math.floor(((x - r.x) / r.w) * m.mw), my = Math.floor(((y - r.y) / r.h) * m.mh);
  return m.a[my * m.mw + mx] / 255;
}
// nejlepší svislá (a případně vodorovná) poloha nálepky: hlavy hráčů a texty co nejméně zakryté
function volneMisto(v, t0, vrstvy, trans) {
  const hraci = vrstvy.filter((x) => x.druh === "obraz").map((x) => [x, trans.get(x)]);
  const texty = vrstvy.filter((x) => x.druh === "text" && x !== v).map((x) => trans.get(x).rect);
  const { w, h } = t0.rect;
  let nej = t0, nejSkore = Infinity;
  const xs = [t0.rect.x, (W - w) / 2, ZONA.x0, ZONA.x1 - w].filter((x, i, a) => x >= ZONA.x0 - 1 && x + w <= ZONA.x1 + 1 && a.indexOf(x) === i);
  for (let y = ZONA.y0; y + h <= ZONA.y1; y += 20) {
    for (const x of xs) {
      let skore = 0;
      for (let iy = 0; iy < 8; iy++) for (let ix = 0; ix < 12; ix++) {
        const px = x - 30 + ((ix + 0.5) / 12) * (w + 60), py = y - 30 + ((iy + 0.5) / 8) * (h + 60); // s odstupem 30 px
        for (const [hv, ht] of hraci) {
          const al = alfaHrace(hv, ht, px, py);
          if (!al) continue;
          const hlava = (py - ht.rect.y) / ht.rect.h < 0.32; // horní třetina výřezu = hlava a ramena
          skore += al * (hlava ? 6 : 1);
        }
        for (const r of texty) if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) skore += 8;
      }
      skore += Math.abs(y - t0.rect.y) * 0.004 + Math.abs(x - t0.rect.x) * 0.002;
      if (skore < nejSkore) { nejSkore = skore; nej = { ...t0, dx: t0.dx + (x - t0.rect.x), dy: t0.dy + (y - t0.rect.y), rect: { x, y, w, h } }; }
    }
  }
  return nej;
}

function kresliSnimek(c, s, nahled = false) {
  slozSnimek(c, s, pripravSnimek(s, nahled), nahled);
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
      stitek: { type: "string" }, jmeno: { type: "string" }, datum: { type: "string" },
      barva: { type: "string" },
      nalepka: { type: "string" }, pokyn: { type: "string" }, foto_dotaz: { type: "string" }, foto_dotaz_b: { type: "string" },
    }, required: ["typ", "nadpis", "text", "cislo", "a", "b", "moznosti", "spravna", "statistiky", "polozky", "stitek", "jmeno", "datum", "barva", "nalepka", "pokyn", "foto_dotaz", "foto_dotaz_b"] } },
    hrac: { type: "string" },
    k_overeni: { type: "array", items: { type: "string" } },
    manychat: { type: "object", properties: { slovo: { type: "string" }, odmena: { type: "string" }, dm: { type: "string" }, verejne: { type: "array", items: { type: "string" } } }, required: ["slovo", "odmena", "dm", "verejne"] },
  },
  required: ["snimky", "hrac", "k_overeni", "manychat"],
};

const STAVBA = {
  rekord: (n) => `${n === 1 ? "JEDEN snímek" : `${n} snímků, každý jeden rekord (typ`} "fakt"${n === 1 ? "" : ")"}: nadpis = co je to za rekord ve 2–3 řádcích (např. „Nejvíce\n*asistencí*\nza sezónu“), stitek „Nepřekonatelné rekordy“, cislo = hodnota rekordu, jmeno = držitel, text = „Sezona 1985/86\nWayne Gretzky“ nebo podobně. Jen skutečné rekordy NHL / reprezentace / extraligy s přesnými čísly.`,
  vyroci: (n) => `${n === 1 ? "JEDEN snímek" : `${n} snímků`} typu "vyroci": událost, která se stala v DNEŠNÍ den (${new Date().getDate()}. ${new Date().getMonth() + 1}.) v historii hokeje (NHL, reprezentace, čeští hráči). datum = přesné datum, text = co se stalo (1–2 věty, konkrétně: kdo, s kým, skóre), cislo = kolik let uplynulo.`,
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
  if (!st.tema && !["poznej", "info", "kviz", "anketa", "rekord", "vyroci"].includes(st.druh)) { zprava("Napiš, o jakém příspěvku jsou stories.", "chyba"); $("#stTema").focus(); return; }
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
GRAFIKA (fire styl účtu): obří VERZÁLKY přes celou šířku, každý řádek zvlášť. "nadpis" = 2–3 krátké řádky oddělené \n, každý 1–2 slova (např. „Nejvíce\n*asistencí*\nza sezónu“, „Nejproduktivnější\nEvropan“). Řádek s *hvězdičkami* bude červený, první řádek třířádkového nadpisu v barvě týmu.
"stitek" = šedý podtitul pod nadpisem / nad jménem (např. „Nepřekonatelné rekordy“, „Poznej hráče“, „Hádanka“), max 3 slova.
"cislo" = obří číslo bez mezer kde to jde („163“, „1921“, „6:0“, „2×“). "jmeno" = jméno hráče nad číslem (u typu "fakt"). "text" u typu "fakt" = 1–2 krátké řádky pod číslem oddělené \n („Sezona 1985/86\nWayne Gretzky“).
"vyroci": "datum" = „26. dubna 2012“, "text" = co se stalo, 1–2 věty, "cislo" = kolik let zpět (nebo prázdné, dopočítá se).
"barva" = hlavní barva týmu hráče v hex (Rangers #0038a8, Pittsburgh #fcb514, Florida #c8102e, Edmonton #ff4c00, Česko #11457e…), čitelná na tmavém pozadí.
"foto_dotaz" = fotka JEDNOHO hráče (nejlépe akční záběr nebo portrét v dresu), z ní se vyřízne.
PRAVIDLA TEXTU: česky, krátce, žádné AI fráze (nejen… ale, legendární, ikonický, zapsal se do historie, neuvěřitelný), žádné emoji.
ZAKÁZANÉ ZNAKY (vypadají jako text od AI): pomlčky – a —, spojovník mezi slovy, tři tečky …, tečka uprostřed ·, středníky.
Místo nich čárka, tečka nebo nová věta. Rozsah let piš „1990 až 2018“, skóre „6:0“.
${AI().MARKETING || ""}
STORIES, KTERÉ ROSTOU (social skill): 1. snímek je háček (otevřená smyčka, kontrast, konkrétní jméno), ať lidi ťukají dál.
Každý další snímek přinese jednu novou informaci. V sérii od 3 snímků aspoň jedna interakce (anketa, kvíz, posuvník, otázka),
protože odpovědi zvedají dosah stories. Obsah musí být nadčasový (žádné „tento týden“, „letos“).
${st.mc && st.pocet >= 2 && !["post", "reel"].includes(st.druh) ? `POSLEDNÍ SNÍMEK je typ "cta" (ManyChat, odpověď na story): "nadpis" = „Odpověz na story slovem“, "stitek" = „Bonus do zpráv“,
"text" = odměna (co přijde do zpráv, 3 až 8 slov). Slovo a odměnu dej i do pole "manychat" (slovo z tématu, verzálky bez diakritiky).` : ""}
"manychat" = klíčové slovo k tématu (verzálky bez diakritiky), odměna, text zprávy do DM s celou odměnou (max 850 znaků, na konci prosba o sledování) a 3 krátké veřejné odpovědi. ${window.DHManyChat?.PRAVIDLA_MC ? "" : ""}
FAKTA: ${podklady ? "používej JEN fakta z PODKLADŮ níže; co v nich není, nepiš." : "jen fakta, kterými si jsi jistý; čísla a data, kde jistý nejsi, dej do k_overeni."}
"hrac" = jméno hlavního hráče (nebo krátký název tématu). "pokyn" = co přesně udělat v Instagramu u snímku (nálepka a její text), jinak prázdné.
"foto_dotaz" = co hledat na Wikimedia Commons (celé jméno hráče, případně klub/rok); u ankety "foto_dotaz_b" = možnost B.
Nevyužitá pole vyplň prázdným řetězcem / prázdným polem.`,
      zadani: `${st.tema ? `TÉMA: ${st.tema}\n` : ""}${podklady ? `PODKLADY Z WEBU:\n${podklady.slice(0, 6000)}\n` : ""}Dnes je ${AI().dnes?.() || new Date().toLocaleDateString("cs-CZ")}.`,
      schema: SCHEMA,
      teplota: 0.7,
    });
    clearInterval(tik);
    const c = (t) => cisty(t || "");
    const MC = window.DHManyChat, mc = r.manychat?.slovo ? { ...r.manychat, slovo: MC?.cisteSlovo?.(r.manychat.slovo) || r.manychat.slovo } : null;
    const nove = (r.snimky || []).slice(0, Math.max(1, st.pocet)).map((x) => novySnimek(TYPY[x.typ] ? x.typ : "hook", {
      nadpis: c(x.nadpis), text: c(x.text), cislo: x.cislo || "", a: c(x.a), b: c(x.b),
      moznosti: (x.moznosti || []).map(c), spravna: x.spravna || 0, statistiky: (x.statistiky || []).map((y) => ({ cislo: y.cislo, popis: c(y.popis) })), polozky: (x.polozky || []).map((y) => ({ rok: y.rok, text: c(y.text) })),
      stitek: c(x.stitek), nalepka: c(x.nalepka), pokyn: x.pokyn || "", jmeno: c(x.jmeno), datum: c(x.datum), barva: x.barva || "",
      fotoDotaz: x.foto_dotaz || r.hrac || "", fotoDotazB: x.foto_dotaz_b || "",
      ...(x.typ === "cta" ? { slovo: mc?.slovo || "", odmena: c(mc?.odmena || x.text) } : {}),
    }));
    if (mc && MC?.uloz) MC.uloz({ ...mc, tema: r.hrac || st.tema }, "stories");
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
    sc.integrity = "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG"; sc.crossOrigin = "anonymous"; // kontrola, že CDN nepodstrčilo jiný kód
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
// autoři fotek (licence CC BY / BY-SA vyžadují uvedení autora – když není v obrázku, dej ho do textu story nebo do zvýraznění)
function kredityText() {
  const k = new Set();
  for (const s of st.snimky) for (const f of [s.foto, s.foto2, s.pozadi]) if (f?.kredit) k.add(String(f.kredit).replace(/^📸\s*/, "").replace(/^Foto:\s*/, ""));
  return [...k];
}
function postupText() {
  const kr = kredityText();
  return (kr.length ? `Foto: ${kr.join(", ")}\n\n` : "") + st.snimky.map((s, i) => `Story ${i + 1} (${TYPY[s.typ]?.nazev}): ${s.pokyn || (TYPY[s.typ]?.nalepka ? `přidej nálepku ${TYPY[s.typ].nalepka}${s.nalepka ? `: ${s.nalepka}` : ""}` : "bez nálepky")}${s.typ === "kviz" && s.moznosti?.length ? ` · možnosti: ${s.moznosti.map((m, j) => `${j === s.spravna ? "✔ " : ""}${m}`).join(" / ")}` : ""}`).join("\n");
}

// ------------------------------------------------------------- UI --

let priprava = null, miniCekani = null;
function prekresli(jenSlozit = false) {
  const c = $("#stPlatno");
  if (!c) return;
  const s = st.snimky[st.vybrany];
  if (!s) return;
  if (!jenSlozit || !priprava) priprava = pripravSnimek(s, true);
  slozSnimek(c, s, priprava, true);
  vykresliPrvky();
  // miniatura vybraného (s odstupem, ať tažení neseká)
  clearTimeout(miniCekani);
  miniCekani = setTimeout(() => {
    const m = $(`[data-st-mini="${st.vybrany}"]`);
    if (m) { const t = document.createElement("canvas"); kresliSnimek(t, s, false); m.getContext("2d").drawImage(t, 0, 0, m.width, m.height); }
  }, 250);
}
// lišta pro vybraný prvek
function vykresliPrvky() {
  const el = $("#stPrvky");
  if (!el) return;
  const s = st.snimky[st.vybrany];
  const ids = posledniBoxy.map((b) => b.id);
  if (!ids.includes(st.prvek)) st.prvek = "";
  const o = (s?.posun || {})[st.prvek] || {};
  el.innerHTML = `<select id="stPrvek"><option value="">– vyber prvek (nebo na něj klikni v náhledu) –</option>${ids.map((id) => `<option value="${id}" ${id === st.prvek ? "selected" : ""}>${PRVKY[id] || id}</option>`).join("")}</select>
    <button type="button" class="btn small ghost" data-st-prvek="mensi" ${st.prvek ? "" : "disabled"} title="Zmenšit">−</button>
    <span class="muted st-prvek-k">${st.prvek ? `${Math.round((o.k || 1) * 100)} %` : ""}</span>
    <button type="button" class="btn small ghost" data-st-prvek="vetsi" ${st.prvek ? "" : "disabled"} title="Zvětšit">+</button>
    <button type="button" class="btn small ghost" data-st-prvek="vychozi" ${st.prvek && (o.dx || o.dy || (o.k && o.k !== 1)) ? "" : "disabled"}>↺ Prvek</button>
    <button type="button" class="btn small ghost" data-st-prvek="vse" ${s?.posun && Object.keys(s.posun).length ? "" : "disabled"}>↺ Vše</button>`;
}
function zmenPrvek(akce) {
  const s = st.snimky[st.vybrany];
  if (!s) return;
  s.posun = s.posun || {};
  if (akce === "vse") { s.posun = {}; }
  else if (st.prvek) {
    const o = s.posun[st.prvek] = s.posun[st.prvek] || { dx: 0, dy: 0, k: 1 };
    if (akce === "vetsi") o.k = Math.min(3, (o.k || 1) * 1.08);
    if (akce === "mensi") o.k = Math.max(0.3, (o.k || 1) / 1.08);
    if (akce === "vychozi") delete s.posun[st.prvek];
  }
  uloz(); prekresli(true);
}
function vykresliSeznam() {
  $("#stSeznam").innerHTML = st.snimky.map((s, i) => `
    <button type="button" class="st-mini ${i === st.vybrany ? "on" : ""}" data-st-i="${i}" title="${esc(TYPY[s.typ]?.nazev)}">
      <canvas data-st-mini="${i}" width="108" height="192"></canvas><span>${i + 1}. ${esc(TYPY[s.typ]?.nazev || "")}</span>
    </button>`).join("") + `<button type="button" class="st-mini st-pridat" data-st-pridat title="Přidat snímek">＋</button>`;
  st.snimky.forEach((s, i) => { const m = $(`[data-st-mini="${i}"]`); const t = document.createElement("canvas"); kresliSnimek(t, s, false); m.getContext("2d").drawImage(t, 0, 0, m.width, m.height); });
  const kr = kredityText();
  $("#stKredity").innerHTML = kr.length && !st.kreditVObrazku ? `<b>Autoři fotek:</b> ${esc(kr.join(", "))}<br><small class="muted">U fotek s licencí CC BY / CC BY-SA je potřeba autora uvést. Když není v obrázku, napiš ho malým textem do story v Instagramu (nebo zapni volbu níže). U „Public domain“ to nutné není.</small> <button type="button" class="btn small ghost" data-kopiruj-text="${esc("Foto: " + kr.join(", "))}">📋 Kopírovat</button>` : "";
  $("#stKredity").hidden = !$("#stKredity").innerHTML;
  $("#stPostup").innerHTML = st.snimky.map((s, i) => {
    if (s.typ === "cta") return `<li><b>Story ${i + 1}</b> · ManyChat výzva – v ManyChatu: Automation → trigger <b>„User replies to your Story“</b> → keyword <b>${esc(s.slovo || "SLOVO")}</b> → zpráva z Růst a ManyChat.</li>`;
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
    ${["hook", "fakt", "otazka", "odhaleni", "info", "profil", "vyroci"].includes(s.typ) ? pole("text", s.typ === "profil" ? "Pod jménem (pozice, země, roky)" : "Text pod nadpisem", s.text, "textarea") : ""}
    ${["profil", "uspechy", "info", "hook", "odkaz", "kviz", "fakt", "odhaleni", "otazka", "cta"].includes(s.typ) ? pole("stitek", "Štítek (červený)", s.stitek || "") : ""}
    ${s.typ === "cta" ? `<div class="dva">${pole("slovo", "Klíčové slovo (ManyChat)", s.slovo || "")}${pole("odmena", "Co pošleš do zpráv", s.odmena || "")}</div>` : ""}
    ${s.typ === "profil" ? pole("statistikyText", "Čísla kariéry (každé na řádek: číslo | popis)", (s.statistiky || []).map((x) => `${x.cislo} | ${x.popis}`).join("\n"), "textarea", 'rows="4"') : ""}
    ${s.typ === "uspechy" ? pole("polozkyText", "Úspěchy (každý na řádek: rok | úspěch)", (s.polozky || []).map((x) => `${x.rok} | ${x.text}`).join("\n"), "textarea", 'rows="6"') : ""}
    ${["profil", "uspechy", "info"].includes(s.typ) ? pole("nalepka", "Nálepka navíc (např. Posuvník: Jak moc ho máš rád? 🏒) – nepovinné", s.nalepka) : ""}
    ${["fakt", "vyroci"].includes(s.typ) ? pole("cislo", s.typ === "vyroci" ? "Kolik let zpět (prázdné = dopočítá se)" : "Velké číslo", s.cislo) : ""}
    ${s.typ === "fakt" ? pole("jmeno", "Jméno nad číslem", s.jmeno || "") : ""}
    ${s.typ === "vyroci" ? pole("datum", "Datum (např. 26. dubna 2012)", s.datum || "") : ""}
    <label>Barva týmu (záře a první řádek)<input type="color" data-st-pole="barva" value="${/^#[0-9a-f]{6}$/i.test(s.barva || "") ? s.barva : "#2f6bff"}"></label>
    ${s.typ === "anketa" ? `<div class="dva">${pole("a", "Možnost A", s.a)}${pole("b", "Možnost B", s.b)}</div>` : ""}
    ${s.typ === "kviz" ? pole("moznostiText", "Možnosti kvízu (oddělené /, správná první)", (s.moznosti || []).map((m, j) => (j === s.spravna ? m : null)).filter(Boolean).concat((s.moznosti || []).filter((_, j) => j !== s.spravna)).join(" / ")) : ""}
    ${TYPY[s.typ]?.nalepka ? pole("nalepka", `Text na nálepku ${TYPY[s.typ].nalepka}`, s.nalepka) : ""}
    <div class="st-sloty-hlava"><b>Fotky</b><small class="muted">Klikni na místo a dej <kbd>Ctrl</kbd>+<kbd>V</kbd> (třeba obrázek zkopírovaný z Googlu: pravé tlačítko → Kopírovat obrázek)</small></div>
    <div class="st-sloty">${Object.entries(SLOTY).map(([k, d]) => {
      const f = s[k];
      const nahled = f ? (f.vyrez || f.data) : "";
      const stav = !f ? "prázdné" : k === "pozadi" ? "rozmazané pozadí" : f.vyrez ? "✂️ vyříznutý" : window.DHVyrez ? "vyřezávám…" : "celá fotka";
      return `<div class="st-slot ${st.slot === k ? "on" : ""}" data-slot="${k}" tabindex="0">
        <div class="st-slot-nahled ${f?.vyrez ? "vyrez" : ""}">${nahled ? `<img src="${nahled}" alt="">` : `<span>${k === "pozadi" ? "🌆" : "👤"}</span>`}</div>
        <b>${d.nazev}${st.slot === k ? ' <em class="st-ctrlv">Ctrl+V sem</em>' : ""}</b><small class="muted">${stav}</small>
        <input class="st-slot-dotaz" data-st-pole="${d.dotaz}" value="${esc(s[d.dotaz] || (k === "foto2" ? s.b || "" : ""))}" placeholder="co hledat (jméno, klub, rok)">
        <div class="st-slot-akce">
          <button type="button" class="btn small" data-st-slot-akce="najit" title="Najít volnou fotku">🔍</button>
          <label class="btn small ghost" title="Nahrát z počítače / telefonu">📷<input type="file" accept="image/*" data-st-soubor="${k}" hidden></label>
          <button type="button" class="btn small ghost" data-st-slot-akce="vlozit" title="Vložit ze schránky">📋</button>
          ${f && k !== "pozadi" && !f.vyrez && window.DHVyrez ? `<button type="button" class="btn small ghost" data-st-slot-akce="vyriznout" title="Vyříznout hráče">✂️</button>` : ""}
          ${f ? `<button type="button" class="btn small ghost" data-st-slot-akce="smazat" title="Odebrat">✕</button>` : ""}
        </div>
      </div>`;
    }).join("")}</div>
    <div class="akce st-foto-akce"><span class="muted" style="font-size:12.5px">Obrázek z hotové grafiky:</span>
      <button type="button" class="btn small ghost" data-st-z="#platno">🖼️ Z postu</button>
      <button type="button" class="btn small ghost" data-st-z="#cPlatno">🖼️ Z carouselu</button>
      <button type="button" class="btn small ghost" data-st-z="#vPlatno">🖼️ Z výročí</button>
      <button type="button" class="btn small ghost" data-st-z="#prPlatno">🖼️ Z promo</button>
    </div>
    <p class="muted" style="font-size:12.5px;margin:4px 0 0">Fotku posuneš tažením v náhledu. ${TYPY[s.typ]?.nalepka ? `Čárkovaný rámeček = místo pro skutečnou nálepku ${TYPY[s.typ].nalepka} z Instagramu (do staženého obrázku se nekreslí).` : ""}</p>
    <div class="akce"><button type="button" class="btn small ghost" data-st-akce="nahoru">↑ Dřív</button><button type="button" class="btn small ghost" data-st-akce="dolu">↓ Později</button><button type="button" class="btn small ghost" data-st-akce="duplikovat">⧉ Duplikovat</button><button type="button" class="btn small ghost" data-st-akce="smazat">🗑 Smazat</button></div>`;
}
// editor po dokončení výřezu – jen když v něm zrovna nepíšeš (aby neutekl kurzor)
function obnovEditor() {
  const a = document.activeElement;
  if (a && a.closest?.("#stEditor") && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
  if ($("#stEditor")) vykresliEditor();
}
function vykresliVse() { vykresliSeznam(); vykresliEditor(); prekresli(); }

async function akceSlotu(kam, a) {
  const i = st.vybrany, s = st.snimky[i];
  if (a === "najit") { zprava("Hledám fotku…"); const ok = await najdiFoto(i, false, kam).catch(() => false); zprava(ok ? "" : "Fotku jsem nenašel – zkus jiný popis, nebo ji zkopíruj z Googlu a dej Ctrl+V.", ok ? "" : "varovani"); }
  else if (a === "smazat") { s[kam] = null; uloz(); prekresli(); vykresliSeznam(); }
  else if (a === "vyriznout") vyriznoutHrace(s[kam]);
  else if (a === "vlozit") await vlozZeSchranky(kam);
}
// schránka: obrázek (Kopírovat obrázek) nebo adresa obrázku (Kopírovat adresu obrázku)
async function vlozZeSchranky(kam) {
  const i = st.vybrany;
  try {
    if (navigator.clipboard?.read) {
      const polozky = await navigator.clipboard.read();
      for (const p of polozky) {
        const t = p.types.find((x) => x.startsWith("image/"));
        if (t) { nastavFoto(i, await G().nactiObrazek(new File([await p.getType(t)], "schranka", { type: t })), "", false, kam); toast(`Vloženo: ${SLOTY[kam].nazev} ✓`); return; }
      }
    }
    const text = (await navigator.clipboard.readText?.() || "").trim();
    if (/^https?:\/\/\S+$/i.test(text) || /^data:image\//i.test(text)) {
      const soubor = await window.DHSchranka.stahni(text);
      nastavFoto(i, await G().nactiObrazek(soubor), "", false, kam); toast(`Vloženo: ${SLOTY[kam].nazev} ✓`); return;
    }
    toast("Ve schránce není obrázek. V Googlu klikni na fotku pravým tlačítkem → Kopírovat obrázek.", "info");
  } catch { toast("Schránku nejde přečíst – klikni na místo a dej Ctrl+V (nebo 📷 nahraj soubor).", "info"); }
}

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
  else if (a === "bezfoto") { s.foto = null; s.foto2 = null; s.pozadi = null; uloz(); vykresliVse(); }
  else if (a === "vyriznout") { vyriznoutHrace(s.foto); if (s.foto2) vyriznoutHrace(s.foto2); }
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
      <label>Téma <small class="muted" id="stTemaPozn">${st.druh === "poznej" ? "(prázdné = AI vybere náhodného hokejistu)" : ["info", "kviz", "anketa", "rekord", "vyroci"].includes(st.druh) ? "(prázdné = AI vybere sama)" : ""}</small><textarea id="stTema" rows="2" placeholder="např. Jaromír Jágr · brankáři 90. let · Nagano 1998 · nový post o Haškovi">${esc(st.tema)}</textarea></label>
      <div class="dva"><label>Počet snímků<select id="stPocet">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option ${n === st.pocet ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <label>Vzhled<select id="stStyl"><option value="magazin" ${st.styl !== "fire" ? "selected" : ""}>Magazín (ostrá fotka, sportovní písmo)</option><option value="fire" ${st.styl === "fire" ? "selected" : ""}>Fire (vyříznutý hráč, záře)</option></select></label></div>
      <label class="check"><input type="checkbox" id="stMc" ${st.mc !== false ? "checked" : ""}> Poslední story = výzva ManyChat („Odpověz slovem JAGR“ → bonus do zpráv)</label>
      <div class="akce"><button type="button" class="btn" id="stNavrhni">✨ Vytvořit stories</button><button type="button" class="btn ghost" id="stPrazdna">Začít prázdné</button></div>
      <div class="zprava" id="stZprava" hidden></div>
      <div class="zprava" id="stVyrezStav" hidden></div>
      <h3 class="pf-h3">Snímky</h3>
      <div class="st-seznam" id="stSeznam"></div>
      <h3 class="pf-h3">Upravit snímek</h3>
      <div id="stEditor" class="st-editor"></div>
      <h3 class="pf-h3">Postup v Instagramu</h3>
      <ol class="st-postup" id="stPostup"></ol>
      <div class="zprava" id="stKredity" hidden style="font-size:13px"></div>
      <p class="muted" style="font-size:12.5px">Nahraj obrázky jako stories v tomhle pořadí. Nálepky (anketa, kvíz, otázka, odkaz) přidej v Instagramu – jen tak jsou klikací a zvednou dosah.</p>
    </div>
    <div class="card st-nahled-karta">
      <div class="st-telefon"><canvas id="stPlatno" width="${W}" height="${H}"></canvas></div>
      <div class="st-prvky" id="stPrvky"></div>
      <p class="muted" style="font-size:12px;margin:4px 0 0">Klikni na text, číslo nebo hráče v náhledu a táhni. Velikost: − / + (nebo kolečko myši). Texty a nálepky se vždy udrží v bezpečné zóně.</p>
      <label class="check" style="margin-top:8px"><input type="checkbox" id="stZony" ${st.zony ? "checked" : ""}> Ukázat zóny Instagramu a místa pro nálepky</label>
      <label class="check"><input type="checkbox" id="stKreditObr" ${st.kreditVObrazku ? "checked" : ""}> Autora fotky napsat do obrázku (drobně u okraje)</label>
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
    $("#stTemaPozn").textContent = st.druh === "poznej" ? "(prázdné = AI vybere náhodného hokejistu)" : ["info", "kviz", "anketa", "rekord", "vyroci"].includes(st.druh) ? "(prázdné = AI vybere sama)" : "";
  }));
  $("#stZony").addEventListener("change", (e) => { st.zony = e.target.checked; uloz(); prekresli(); });
  $("#stStyl").addEventListener("change", (e) => { st.styl = e.target.value; priprava = null; uloz(); vykresliVse(); });
  $("#stMc").addEventListener("change", (e) => { st.mc = e.target.checked; uloz(); });
  $("#stKreditObr").addEventListener("change", (e) => { st.kreditVObrazku = e.target.checked; priprava = null; uloz(); vykresliVse(); });
  $("#stKredity").addEventListener("click", async (e) => { const b = e.target.closest("[data-kopiruj-text]"); if (!b) return; try { await navigator.clipboard.writeText(b.dataset.kopirujText); toast("Zkopírováno ✓"); } catch { /* nic */ } });
  $("#stStahni").addEventListener("click", stahniVse);
  $("#stSdilet")?.addEventListener("click", sdilet);
  $("#stJeden").addEventListener("click", () => { const c = document.createElement("canvas"); kresliSnimek(c, st.snimky[st.vybrany], false); G().stahniPlatno(c, nazevSouboru(st.vybrany)); });
  $("#stSeznam").addEventListener("click", (e) => {
    if (e.target.closest("[data-st-pridat]")) { st.snimky.push(novySnimek("hook")); st.vybrany = st.snimky.length - 1; uloz(); vykresliVse(); return; }
    const b = e.target.closest("[data-st-i]");
    if (b) { st.vybrany = +b.dataset.stI; st.prvek = ""; uloz(); vykresliVse(); }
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
    const kam = f === "2" ? "foto2" : f === "1" ? "foto" : f;
    try { nastavFoto(st.vybrany, await G().nactiObrazek(e.target.files[0]), "", false, SLOTY[kam] ? kam : "foto"); st.slot = SLOTY[kam] ? kam : "foto"; vykresliEditor(); } catch (er) { toast(esc(er.message), "chyba"); }
    e.target.value = "";
  });
  ed.addEventListener("click", (e) => {
    const sa = e.target.closest("[data-st-slot-akce]");
    const slot = e.target.closest(".st-slot");
    if (slot && st.slot !== slot.dataset.slot) { st.slot = slot.dataset.slot; uloz(); if (!sa && !e.target.closest("input,label")) { vykresliEditor(); return; } }
    if (sa && slot) { sa.disabled = true; akceSlotu(slot.dataset.slot, sa.dataset.stSlotAkce).finally(() => { vykresliEditor(); vykresliSeznam(); }); return; }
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
  // tažení: prvek pod prstem/myší se posouvá; mimo prvky se posouvá fotka pozadí
  const pl = $("#stPlatno");
  let tah = null;
  const naPlatno = (e) => { const r = pl.getBoundingClientRect(); return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) }; };
  pl.addEventListener("pointerdown", (e) => {
    const s = st.snimky[st.vybrany];
    if (!s) return;
    const p = naPlatno(e);
    // nejvrchnější prvek pod bodem (texty mají přednost před hráči)
    const zasahy = posledniBoxy.filter((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    const hit = zasahy.reverse().find((b) => b.druh === "text") || zasahy.find((b) => b.druh === "obraz");
    if (hit) {
      st.prvek = hit.id;
      s.posun = s.posun || {};
      const o = s.posun[hit.id] || { dx: hit.tdx || 0, dy: hit.tdy || 0, k: hit.tk || 1 }; // i automaticky umístěná nálepka se táhne odtud, kde je
      tah = { prvek: hit.id, x: p.x, y: p.y, dx: o.dx || 0, dy: o.dy || 0, k: o.k || 1 };
    } else {
      const foto = s.pozadi || s.foto, img = obrazek(foto);
      if (img) tah = { foto, img, x: p.x, y: p.y, cx: foto.pohled.cx, cy: foto.pohled.cy };
      st.prvek = "";
    }
    pl.setPointerCapture(e.pointerId);
    prekresli(true);
  });
  pl.addEventListener("pointermove", (e) => {
    if (!tah) return;
    const s = st.snimky[st.vybrany], p = naPlatno(e);
    if (tah.prvek) {
      s.posun[tah.prvek] = { dx: tah.dx + (p.x - tah.x), dy: tah.dy + (p.y - tah.y), k: tah.k };
      prekresli(true);
    } else {
      const { meritko, iw, ih } = G().vyrez(tah.img, { ...tah.foto.pohled, zoom: (tah.foto.pohled.zoom || 1) * (st.styl === "fire" ? 1.12 : 1) }, W, H);
      tah.foto.pohled.cx = Math.min(1, Math.max(0, tah.cx - (p.x - tah.x) / meritko / iw));
      tah.foto.pohled.cy = Math.min(1, Math.max(0, tah.cy - (p.y - tah.y) / meritko / ih));
      prekresli();
    }
  });
  const konec = () => { if (tah) { tah = null; uloz(); } };
  pl.addEventListener("pointerup", konec);
  pl.addEventListener("pointercancel", konec);
  pl.addEventListener("wheel", (e) => { if (!st.prvek) return; e.preventDefault(); zmenPrvek(e.deltaY < 0 ? "vetsi" : "mensi"); }, { passive: false });
  $("#stPrvky").addEventListener("change", (e) => { if (e.target.id === "stPrvek") { st.prvek = e.target.value; prekresli(true); } });
  $("#stPrvky").addEventListener("click", (e) => { const b = e.target.closest("[data-st-prvek]"); if (b) zmenPrvek(b.dataset.stPrvek); });
}

document.addEventListener("dh:zalozka", (e) => { if (e.detail === "stories") vykresli(); });
window.DHStories = {
  vykresli, kresliSnimek, get stav() { return st; },
  navrhni: (tema) => { window.DHShell?.jdi("stories"); setTimeout(() => { $("#stTema").value = tema || ""; if (tema && AI()?.maKlic()) navrhni(); }, 60); },
  vlozFoto: (el) => { if (vykresleno) nastavFoto(st.vybrany, el); },
};
})();
