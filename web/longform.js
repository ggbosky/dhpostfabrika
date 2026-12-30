// Z LONGFORMU – rozhraní: nahrát → opravit přepis → vybrat háček → náhled A i B → upravit → export.
(() => {
"use strict";

const J = window.DHLongformJadro, O = window.DHLongformObraz, A = window.DHReelsHlas, R = window.DHReelsRender;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const toast = (t, d = "info") => window.DHToast?.(t, d);
const KROKY = [["nahrat", "Nahrát"], ["prepis", "Přepis"], ["hacek", "Háček"], ["nahled", "Náhled A i B"], ["upravit", "Upravit"], ["export", "Export"]];
const JMENA = { A: "Reelsko A · Začátek", B: "Reelsko B · Kontroverze" };
const TYPY = { cislo: "Číslo", mapa: "Mapa s cestou", porovnani: "Souboj dvou hráčů", zebricek: "Přehled čísel", osa: "Časová osa", petka: "Sestava na ledě" };
const GR = window.DHGrafika, VERZE = 2; // verze 2 = vždy celá výška, hook, CTA a nová grafika
const MIN = 25, MAX = 40;

let p = null, zdroj = null, url = "", V = [], krok = "nahrat", kt = "A", vybrane = null, prace = null, zrusit = false;
let vychoziHlas = null;                       // { blob, nazev, delka, buffer } – výchozí „Sledujte Deník hokeje“
const media = new Map();                      // mediaId → obrázek pro kreslení
const prehravace = {};                        // A / B → Prehravac
const vystupy = {};                           // hotové exporty v téhle relaci

// ------------------------------------------------------------- ukládání --

let casovac = null;
function uloz() { if (!p) return; p.upraveno = Date.now(); clearTimeout(casovac); casovac = setTimeout(ulozHned, 500); }
async function ulozHned() {
  clearTimeout(casovac); if (!p) return;
  try { await J.uloz("projekty", p); stavUlozeni(`Uloženo ${new Date().toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" })}`); }
  catch (e) {
    if (e.name === "DataCloneError" && p.handle) { p.handle = null; return ulozHned(); }
    stavUlozeni(`Uložení selhalo: ${e.message}`);
  }
}
const stavUlozeni = (t) => { const e = $("#lfUlozeno"); if (e) e.textContent = t; };
const rozsah = () => { const z = Math.max(4, vychoziHlas ? vychoziHlas.delka + 0.9 : 0); return { min: MIN - z, max: MAX - z - 0.5, cil: 27 }; };
const prepocti = () => { V = J.vety(p.slova); };
const vetaSlova = (id) => V.find((v) => v.slova.some((w) => w.id === id));
const idx = (id) => p.slova.findIndex((w) => w.id === id);

async function pracuj(nazev, fn) {
  if (prace) { toast(`Počkej, ještě běží: ${prace}`, "info"); return null; }
  prace = nazev; zrusit = false; stav(nazev);
  $("#lfKoren").classList.add("lf-pracuje");
  try { return await fn(); }
  catch (e) { if (!/zrušen/i.test(e.message)) { console.error(e); chyba = e.message; } else toast("Zrušeno."); return null; }
  finally { prace = null; $("#lfKoren").classList.remove("lf-pracuje"); $("#lfPrace").hidden = true; if (chyba) { hlaska(`⛔ ${chyba}`, "chyba"); chyba = ""; } }
}
let chyba = "";
function stav(text, cast = null) {
  const e = $("#lfPrace"); if (!e) return;
  e.hidden = false; $("#lfPraceText").textContent = text;
  const b = $("#lfPracePruh"); if (cast == null) b.removeAttribute("value"); else b.value = cast;
}
function hlaska(html, druh = "") { const e = $("#lfHlaska"); if (!e) return; e.textContent = html; e.className = `zprava ${druh}`; e.hidden = !html; if (druh === "chyba") e.scrollIntoView({ block: "center", behavior: "smooth" }); }

// ------------------------------------------------------ projekt a soubor --

const otisk = (f) => ({ jmeno: f.name, velikost: f.size, zmena: f.lastModified });
async function novy(soubor, handle = null) {
  const ok = await pracuj("Otevírám video…", async () => {
    const z = await J.Zdroj.otevri(soubor);
    zavriProjekt();
    p = { id: J.noveId(), nazev: soubor.name.replace(/\.[a-z0-9]+$/i, ""), soubor: otisk(soubor), handle, delka: z.delka, sirka: z.sirka, vyska: z.vyska, slova: [], prepsano: 0, barva: "cervena", vyber: null, vybranyHacek: 0, reely: {}, hudba: null, vytvoreno: Date.now(), upraveno: Date.now() };
    nastavZdroj(z, soubor); prepocti();
    await window.DHReelsUloziste?.pozadejTrvaleUloziste?.();
    await ulozHned();
    return true;
  });
  if (ok) vykresli();
}
function nastavZdroj(z, soubor) { zdroj = z; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(soubor); }
function zavriProjekt() { for (const k of ["A", "B"]) { prehravace[k]?.zavri(); delete prehravace[k]; delete vystupy[k]; } media.clear(); p = null; zdroj = null; V = []; vybrane = null; }
async function otevri(id) {
  const z = await J.nacti("projekty", id); if (!z) return;
  zavriProjekt(); p = z; prepocti();
  if (p.handle) {
    try {
      let pr = await p.handle.queryPermission({ mode: "read" });
      if (pr !== "granted") pr = await p.handle.requestPermission({ mode: "read" });
      if (pr === "granted") { const f = await p.handle.getFile(); if (f.size === p.soubor.velikost) nastavZdroj(await J.Zdroj.otevri(f), f); }
    } catch (e) { console.warn("Soubor nejde otevřít znovu:", e?.message); }
  }
  await pracuj("✂️ Připravuji fotky…", nactiMedia); uloz();
  krok = !zdroj ? "nahrat" : p.reely.A && p.reely.B ? "nahled" : p.vyber ? "hacek" : p.slova.length ? "prepis" : "nahrat";
  if (!zdroj) hlaska(`Vyber znovu soubor „${p.soubor.jmeno}“. Přepis i úpravy jsou uložené, prohlížeč si jen nesmí pamatovat cestu k videu.`, "varovani");
  vykresli();
}
async function pripojSoubor(f, handle) {
  if (f.size !== p.soubor.velikost) { hlaska(`Tohle je jiný soubor. Projekt patří k „${p.soubor.jmeno}“ (${(p.soubor.velikost / 1e6).toFixed(0)} MB).`, "chyba"); return; }
  await pracuj("Otevírám video…", async () => { nastavZdroj(await J.Zdroj.otevri(f), f); p.handle = handle; await ulozHned(); });
  if (!zdroj) return;
  hlaska(""); krok = p.reely.A && p.reely.B ? "nahled" : p.vyber ? "hacek" : p.slova.length ? "prepis" : "nahrat"; vykresli();
}
async function vyberVideo() {
  if (window.showOpenFilePicker) {
    try {
      const [h] = await window.showOpenFilePicker({ types: [{ description: "Video", accept: { "video/mp4": [".mp4", ".m4v"], "video/quicktime": [".mov"] } }] });
      return prijmiVideo(await h.getFile(), h);
    } catch (e) { if (e.name === "AbortError") return; }
  }
  $("#lfVideo").click();
}
function prijmiVideo(f, h = null) {
  if (!/\.(mp4|mov|m4v)$/i.test(f.name) && !/mp4|quicktime/.test(f.type)) { hlaska("Tohle není MP4 ani MOV.", "chyba"); return; }
  return p && !zdroj ? pripojSoubor(f, h) : novy(f, h);
}

// ---------------------------------------------------------------- média --

async function ulozMedia(blob, info = {}) { const id = J.noveId("m"); await J.uloz("media", { id, blob, ...info }); return id; }
// Malá hlava u celé postavy: detektor vidí jen detaily, proto se horní část projde po zvětšených čtvercích.
async function tvarPoCastech(c) {
  const a = Math.min(c.width, c.height) * 0.42, d = document.createElement("canvas"); d.width = d.height = 320; const x = d.getContext("2d"); let nej = null;
  for (let y = 0; y <= Math.max(0, c.height * 0.5 - a / 2); y += a / 2) for (let l = 0; l <= c.width - a + 1; l += a / 2) {
    x.fillStyle = "#8a8f98"; x.fillRect(0, 0, 320, 320); x.drawImage(c, l, y, a, a, 0, 0, 320, 320);
    const f = (await O.tvare(d))[0]; if (f && f.skore > (nej?.skore || 0.6)) nej = { skore: f.skore, x0: (l + f.x0 * a) / c.width, x1: (l + f.x1 * a) / c.width, y0: (y + f.y0 * a) / c.height, y1: (y + f.y1 * a) / c.height };
  }
  return nej;
}
// Výřez jako v předloze: hlava a ramena, ne celá postava. Bez nalezeného obličeje horní půlka těla.
async function vyrezHlavy(c) {
  const cista = jenPostava(c), pod = document.createElement("canvas"), k0 = Math.min(1, 640 / Math.max(c.width, c.height)); pod.width = Math.round(c.width * k0); pod.height = Math.round(c.height * k0);
  const px = pod.getContext("2d"); px.fillStyle = "#8a8f98"; px.fillRect(0, 0, pod.width, pod.height); px.drawImage(cista, 0, 0, pod.width, pod.height);
  const f = (await O.tvare(pod))[0] || (await tvarPoCastech(cista)); let x = 0, y = 0, w = c.width, h = c.height;
  if (f && (f.y1 - f.y0) * c.height > 40) {
    const v = (f.y1 - f.y0) * c.height, sx = ((f.x0 + f.x1) / 2) * c.width;
    x = Math.max(0, sx - v * 2.1); w = Math.min(c.width, sx + v * 2.1) - x; h = Math.min(c.height, f.y1 * c.height + v * 2.3); y = Math.max(0, f.y0 * c.height - v * 1.6); h -= y;
  } else if (h > w * 1.5) h = Math.round(h * 0.55);
  const k = Math.min(2, 900 / w), o = document.createElement("canvas"); o.width = Math.round(w * k); o.height = Math.round(h * k);
  o.getContext("2d").drawImage(cista, x, y, w, h, 0, 0, o.width, o.height);
  const s = window.DHVyrez.sObrysem(window.DHVyrez.orizni(jenPostava(o)), { tloustka: Math.max(8, Math.round(o.width * 0.016)) });
  return new Promise((ok) => s.toBlob(ok, "image/png"));
}
// Výřez pro styl Podcast: přesný model (ORMBG + SAM), postava velká od kraje ke kraji a bez obrysu. Hotová vrstva 1080 × 740.
// Když maska nevyšla (děravá, opar, chybí kus obličeje), vyhodí chybu a použije se celá fotka v rámečku.
const spatny = (t) => Object.assign(new Error(t), { kvalita: true }); // na rozdíl od výpadku sítě nemá cenu zkoušet znovu
async function vyrezBusta(blob) {
  const b = await createImageBitmap(blob), k0 = Math.min(1, 1500 / Math.max(b.width, b.height)), z = document.createElement("canvas"); z.width = Math.round(b.width * k0); z.height = Math.round(b.height * k0); z.getContext("2d").drawImage(b, 0, 0, z.width, z.height);
  if (jePruhledna(z)) return bustaZMasky(z); // už vyříznuté PNG
  const r = await window.DHVyrez.vyrizni(z, null, { presne: true });
  return bustaZMasky(r.plna || r);
}
function jePruhledna(z) {
  const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(z, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 20) n++; return n > 4096 * 0.08;
}
async function bustaZMasky(plna) {
  const c = jenPostava(plna), w = c.width, h = c.height, d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data, A8 = (x, y) => d[(Math.round(y) * w + Math.round(x)) * 4 + 3];
  let plne = 0, polo = 0, bx0 = w, bx1 = 0, by0 = h;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const a = A8(x, y); if (a > 215) plne++; else if (a > 40) polo++; if (a > 128) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; } }
  if (plne * 4 < w * h * 0.02 || polo > plne * 0.35) throw spatny("Výřez není čistý.");
  const pod = document.createElement("canvas"), kp = Math.min(1, 640 / Math.max(w, h)); pod.width = Math.round(w * kp); pod.height = Math.round(h * kp);
  const px = pod.getContext("2d"); px.fillStyle = "#8a8f98"; px.fillRect(0, 0, pod.width, pod.height); px.drawImage(c, 0, 0, pod.width, pod.height);
  const f = (await O.tvare(pod))[0] || (await tvarPoCastech(c)), VYS = O.H - O.Y_BUSTA;
  let sx = (bx0 + bx1) / 2, vrch = by0, k = Math.min(3, 960 / Math.max(1, bx1 - bx0));
  if (f) {
    const fw = (f.x1 - f.x0) * w, fh = (f.y1 - f.y0) * h, fy = f.y0 * h; sx = ((f.x0 + f.x1) / 2) * w;
    let n = 0, dobre = 0; for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { n++; if (A8(Math.min(w - 1, Math.max(0, f.x0 * w + (fw * i) / 10)), Math.min(h - 1, Math.max(0, fy + (fh * j) / 10))) > 200) dobre++; }
    if (dobre < n * 0.85) throw spatny("Výřezu chybí kus obličeje.");
    // vršek hlavy i s helmou: od čela nahoru, dokud je tam postava
    vrch = Math.max(0, fy); while (vrch > 0) { let je = false; for (let i = -6; i <= 6; i++) { const x = sx + (fw * i) / 10; if (x >= 0 && x < w - 1 && A8(x, vrch - 1) > 128) je = true; } if (!je) break; vrch--; }
    k = Math.min(3, 290 / fh);
  }
  const zbyva = () => (h - vrch) * k; if (zbyva() < VYS - 16) k = Math.min(k * 1.4, 3.4, (k * (VYS - 16)) / zbyva());
  const y0 = Math.max(16, VYS - zbyva()); if (y0 > 230) throw spatny("Na výřez je fotka moc malá.");
  let x0 = O.W / 2 - sx * k; const x1 = x0 + w * k;
  // postava uříznutá okrajem fotky: řez se posune na okraj videa, kde není vidět
  const rez = (x) => { let n = 0; for (let y = vrch; y < Math.min(h, vrch + (VYS - y0) / k); y += 3) if (A8(x, y) > 128) n++; return n * 3 * k > 90; }, vlevo = x0 > 0 && rez(1), vpravo = x1 < O.W && rez(w - 2);
  if (vlevo && !vpravo) x0 -= Math.min(x0, 240); else if (vpravo && !vlevo) x0 += Math.min(O.W - x1, 240);
  const v = document.createElement("canvas"); v.width = O.W; v.height = VYS; const x = v.getContext("2d"); x.imageSmoothingQuality = "high";
  x.drawImage(c, x0, y0 - vrch * k, w * k, h * k);
  x.globalCompositeOperation = "destination-out"; // zbylý řez uvnitř obrazu se jemně ztratí
  for (const [kraj, sm] of [[x0, 1], [x0 + w * k, -1]]) if (kraj > 0 && kraj < O.W) { const g = x.createLinearGradient(kraj, 0, kraj + sm * 110, 0); g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(sm > 0 ? kraj - 2 : kraj - 110, 0, 112, VYS); }
  return new Promise((ok) => v.toBlob(ok, "image/png"));
}
// Ve výřezu zůstane jen největší souvislá postava, cizí ruce a hráči z okraje fotky zmizí.
function jenPostava(c) {
  const W = 160, H = Math.max(1, Math.round((c.height / c.width) * W)), m = document.createElement("canvas"); m.width = W; m.height = H;
  const x = m.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0, W, H);
  const o = x.getImageData(0, 0, W, H), d = o.data, zn = new Int32Array(W * H), vel = [0];
  for (let i = 0; i < W * H; i++) {
    if (zn[i] || d[i * 4 + 3] < 110) continue;
    const id = vel.length, z = [i]; let n = 0; zn[i] = id;
    while (z.length) { const q = z.pop(); n++; const qx = q % W; for (const r of [qx ? q - 1 : -1, qx < W - 1 ? q + 1 : -1, q - W, q + W]) if (r >= 0 && r < W * H && !zn[r] && d[r * 4 + 3] >= 110) { zn[r] = id; z.push(r); } }
    vel.push(n);
  }
  const max = Math.max(...vel), nech = vel.map((n) => n === max);
  if (vel.length <= 2 || !max) return c;
  // maska: vyhozené kusy i s okrajem průhledné, hlavní postava beze změny
  for (let i = 0; i < W * H; i++) { const qx = i % W; let hl = false; for (const r of [i, qx ? i - 1 : i, qx < W - 1 ? i + 1 : i, i - W, i + W, qx > 1 ? i - 2 : i, qx < W - 2 ? i + 2 : i]) if (r >= 0 && r < W * H && zn[r] && nech[zn[r]]) hl = true; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = hl ? 255 : 0; }
  x.putImageData(o, 0, 0);
  const v = document.createElement("canvas"); v.width = c.width; v.height = c.height; const y = v.getContext("2d"); y.drawImage(c, 0, 0); y.globalCompositeOperation = "destination-in"; y.drawImage(m, 0, 0, c.width, c.height); return v;
}
async function nactiObraz(id, jakVyrez) {
  const busta = jakVyrez && O.jePodcast(p), klic = busta ? `b:${id}` : jakVyrez ? `v:${id}` : id;
  if (media.has(klic)) return media.get(klic);
  const z = await J.nacti("media", id); if (!z) return null;
  let img;
  if (!jakVyrez) img = await createImageBitmap(z.blob);
  else if (busta) {
    if (z.busta === false) throw spatny("Výřez se nepovedl.");
    if (!z.busta) { try { z.busta = await vyrezBusta(z.blob); } catch (e) { if (e.kvalita) { z.busta = false; await J.uloz("media", z); } throw e; } await J.uloz("media", z); }
    img = await createImageBitmap(z.busta);
  }
  else {
    if (!z.vyrez) {
      const c = await window.DHVyrez.vyrizni(z.blob, id);
      z.vyrez = await vyrezHlavy(c);
      await J.uloz("media", z);
    }
    img = await createImageBitmap(z.vyrez);
  }
  media.set(klic, img); return img;
}
// Kreslení hledá obrázek podle mediaId; výřez a celá fotka téhož souboru mají různé klíče.
const mediaReelu = (reel) => { const m = new Map(media); for (const f of reel.fotky || []) if (f.druh === "vyrez" && media.has(`v:${f.mediaId}`)) m.set(f.mediaId, media.get(`v:${f.mediaId}`)); for (const f of reel.fotky || []) if (f.druh === "plocha") m.set(f.mediaId, media.get(f.mediaId)); return m; };
// Nepovedený výřez: ve stylu Podcast celá fotka v rámečku, jinak přes celou plochu.
// Styl Podcast: fotka se sama nevyřezává (výřez umí vypadat hrozně), ukáže se celá v rámečku a zaostří na obličej.
// Výřez jen u už vyříznutého PNG, nebo když si ho člověk ručně zvolí.
async function zvolDruh(f) {
  if (f.druh !== "vyrez" || f.rucne || !O.jePodcast(p)) return;
  const b = await nactiObraz(f.mediaId, false).catch(() => null); if (b && !jePruhledna(b)) f.druh = "ramecek";
}
async function pripravFoto(f) {
  await zvolDruh(f); await nactiObraz(f.mediaId, f.druh === "vyrez");
  if (f.druh !== "ramecek" || f.ram) return;
  const b = await nactiObraz(f.mediaId, false); if (!b) return;
  const k = Math.min(1, 640 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  let tv = await O.tvare(c); if (!tv.length) { const t = await tvarPoCastech(c).catch(() => null); if (t) tv = [t]; }
  f.ram = O.ramPodleTvari(tv, b.width, b.height);
}
const bezVyrezu = async (f) => { if (O.jePodcast(p)) { f.druh = "ramecek"; await pripravFoto(f).catch(() => null); } else { f.druh = "plocha"; f.trvani = 2.4; await nactiObraz(f.mediaId, false).catch(() => null); } };
async function nactiMedia() {
  if (Object.values(p?.reely || {}).some((r) => r.karty?.some((c) => c.typ === "mapa"))) await GR.nactiMapu().catch((e) => console.warn("Mapa:", e?.message));
  if (p?.nahledYT) await nactiObraz(p.nahledYT.mediaId, false).catch(() => null);
  for (const reel of Object.values(p?.reely || {})) {
    for (const f of reel.fotky || []) if (f.mediaId) await pripravFoto(f).catch((e) => { if (e.kvalita) { console.warn(e); return bezVyrezu(f); } f.chyba = "Výřez se nepovedl, použij celou fotku nebo nahraj jinou."; console.warn(e); });
    for (const k of reel.karty || []) for (const id of [k.fotoL, k.fotoP]) if (id) await nactiObraz(id, false).catch(() => null);
  }
}
async function hudbaBuffer() {
  if (!p.hudba?.mediaId) return null;
  const buffer = await A.dekoduj(`lf-${p.hudba.mediaId}`, async () => (await J.nacti("media", p.hudba.mediaId)).blob);
  return { buffer, hlasitost: p.hudba.hlasitost ?? 0.12, start: 0 };
}
async function nactiHlas() {
  const z = await J.nacti("nastaveni", "zaverHlas").catch(() => null);
  if (!z) { vychoziHlas = null; return; }
  try { const buffer = await A.dekoduj(`lf-hlas-${z.vytvoreno}`, async () => z.blob); vychoziHlas = { ...z, buffer, delka: buffer.duration }; } catch { vychoziHlas = null; }
}
const hlasReelu = (reel) => (reel.zaver?.hlas !== false && vychoziHlas ? vychoziHlas.buffer : null);
const osa = (k) => O.osaReelu(p, p.reely[k], hlasReelu(p.reely[k])?.duration || 0);

// --------------------------------------------------------------- přepis --

async function prepis() {
  const hotovo = await pracuj("Připravuji přepis…", async () => {
    const ktery = $("#lfModel")?.value || "velky";
    const ok = await J.prepis(zdroj, {
      od: p.prepsano, ktery, stav, zruseno: () => zrusit,
      priBloku: async (nova, t) => {
        const max = p.slova.reduce((m, w) => Math.max(m, w.id), 0);
        p.slova.push(...J.ocisluj(nova, max)); p.prepsano = t; await ulozHned();
        const n = $("#lfZive"); if (n) n.textContent = p.slova.slice(-28).map((w) => w.text).join(" ");
      },
    });
    if (!ok) throw new Error("Přepis zrušen.");
    p.prepsano = p.delka;
    if (!p.slova.length) throw new Error("Ve videu jsem nenašel žádnou řeč.");
    prepocti();
    if (J.maAI()) await J.opravPrepis(p.slova, stav).then((n) => { p.aiOpravy = n; }).catch((e) => { toast(`AI oprava přepisu se nepovedla: ${e.message}`, "chyba"); });
    prepocti(); await ulozHned(); return true;
  });
  if (hotovo) { krok = "prepis"; toast("Přepis je hotový ✓", "ok"); } else if (p) prepocti();
  vykresli();
}
async function prijmiSrt(f) {
  if (!p) { hlaska("Nejdřív vyber video, potom SRT.", "varovani"); return; }
  const s = J.zSrt(await f.text());
  if (!s.length) { hlaska("V souboru jsem nenašel žádné titulky. Je to opravdu SRT?", "chyba"); return; }
  if (s[s.length - 1].od > p.delka + 5) { hlaska("Titulky jsou delší než video, patří nejspíš k jinému souboru.", "chyba"); return; }
  p.slova = J.ocisluj(s); p.prepsano = p.delka; p.vyber = null; p.reely = {}; prepocti(); await ulozHned();
  p.bezTecek = s.filter((w) => /[.!?…]$/.test(w.text)).length < s.length / 60; await ulozHned();
  krok = "prepis"; vykresli(); toast(`Načteno ${s.length} slov ze SRT ✓`, "ok");
}
// Úprava věty: první a poslední slovo si drží číslo, takže střih ani zvýraznění u ostatních slov se nerozbijí.
function upravVetu(i, text) {
  const v = V[i], nova = text.trim().split(/\s+/).filter(Boolean);
  if (!v || nova.join(" ") === v.text) return;
  if (!nova.length) {
    const ids = new Set(v.slova.map((w) => w.id));
    if (Object.values(p.reely).some((r) => r.useky.some((u) => ids.has(u.w0) || ids.has(u.w1)))) { toast("Věta je na kraji hotového reelu, nejdřív ho zkrať.", "chyba"); return vykresli(); }
  }
  const a = idx(v.slova[0].id), n = v.slova.length;
  let max = p.slova.reduce((m, w) => Math.max(m, w.id), 0);
  const zn = nova.reduce((s, x) => s + x.length + 1, 0); let t = v.od;
  const out = nova.map((x, k) => {
    if (nova.length === n) return { ...v.slova[k], text: x };
    const d = ((x.length + 1) / zn) * (v.do - v.od), stare = v.slova.find((w) => J.norm(w.text) === J.norm(x) && Math.abs(w.od - t) < 2);
    const w = { id: k === 0 ? v.slova[0].id : k === nova.length - 1 ? v.slova[n - 1].id : ++max, text: x, od: +t.toFixed(2), do: +(t + d).toFixed(2), odhad: true };
    if (stare) { w.od = stare.od; w.do = stare.do; delete w.odhad; }
    t += d; return w;
  });
  for (let k = 1; k < out.length; k++) if (out[k].od < out[k - 1].od) out[k].od = out[k - 1].od + 0.01;
  p.slova.splice(a, n, ...out); prepocti(); uloz(); zneplatni();
}
function nahradVse(co, cim) {
  if (!co.trim()) return 0;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${co.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu"); let n = 0;
  if (/\s/.test(co.trim())) { V.map((v) => v.i).forEach((i) => { const t = V[i].text.replace(re, () => { n++; return cim; }); if (t !== V[i].text) upravVetu(i, t); }); }
  else for (const w of p.slova) { const t = w.text.replace(re, () => { n++; return cim; }); if (t !== w.text && !/\s/.test(cim)) w.text = t; }
  prepocti(); uloz(); zneplatni(); return n;
}

// --------------------------------------------------------- výběr a reely --

const naIds = (useky) => useky.flatMap(([a, b]) => J.bezPauz(V, a, b)).map(([a, b]) => ({ w0: V[a].slova[0].id, w1: V[b].slova[V[b].slova.length - 1].id }));
async function najdiHacky() {
  const ok = await pracuj("Hledám začátek a kontroverzní háčky…", async () => {
    let r = null;
    if (J.maAI()) { try { r = await J.vyberAI(V, rozsah(), p.nazev); } catch (e) { toast(`AI výběr se nepovedl (${e.message}), vybírám podle pravidel.`, "chyba"); } }
    if (!r) { const a = J.zacatekPravidla(V, rozsah()); r = { A: a, hacky: J.hackyPravidla(V, rozsah(), a) }; }
    if (!r.A) throw new Error("Na začátku videa jsem nenašel souvislých aspoň 20 s řeči.");
    p.vyber = { A: { useky: naIds([[r.A.od, r.A.do]]), duvod: r.A.duvod }, hacky: r.hacky.map((h) => ({ ...h, veta: undefined, slovo: V[h.veta].slova[0].id, useky: naIds(h.useky) })) };
    p.vybranyHacek = 0; await ulozHned(); return true;
  });
  if (ok) krok = "hacek";
  vykresli();
}
const prekryva = (x, y) => x.some((a) => y.some((b) => idx(a.w0) <= idx(b.w1) && idx(b.w0) <= idx(a.w1)));

async function vytvorOba() {
  const h = p.vyber?.hacky[p.vybranyHacek]; if (!h) { hlaska("Vyber háček pro reelsko B.", "varovani"); return; }
  const ok = await pracuj("Stříhám reelsko A…", async () => {
    if (!p.reely.A) p.reely.A = await vytvorReel("A", p.vyber.A.useky);
    stav("Stříhám reelsko B…");
    if (!p.reely.B || p.reely.B.hacek !== h.slovo) { p.reely.B = await vytvorReel("B", h.useky); p.reely.B.hacek = h.slovo; }
    await ulozHned(); return true;
  });
  if (ok) krok = "nahled";
  vykresli();
}
const novyReel = (useky) => ({ useky, texty: {}, zvyrazneni: {}, zlomy: {}, fotky: [], karty: [], zabery: [], hook: { text: "" }, verze: VERZE, zaver: { delka: 3.5, hlas: true, text1: "Celý příběh na YT:", text2: "DENÍK HOKEJE", text3: "Sleduj pro další příběhy", hacek: "" }, nazev: "", popisek: "", hashtagy: [], chybiFoto: [] });
const slovaUseku = (useky) => useky.flatMap((u) => p.slova.slice(idx(u.w0), idx(u.w1) + 1));
async function vytvorReel(k, useky) {
  const reel = novyReel(useky.map((u) => ({ w0: u.w0, w1: u.w1 })));
  const pre = (t, c) => stav(`Reelsko ${k} · ${t}`, c);
  for (const u of reel.useky) await zpresniSlova(u, pre);
  reel.useky = reel.useky.flatMap(rozdelPauzy);
  await dorovnejDelku(reel, k, pre);
  await pripravStrih(reel, pre);
  pre("Vybírám slova, jména a čísla…");
  await obohat(k, reel, pre);
  return reel;
}
// Střih: přesné časy slov, řez v tichu a výřez podle hráčů. Texty, fotky a karty zůstanou, jak jsou.
async function pripravStrih(reel, pre) {
  for (const u of reel.useky) await zpresniSlova(u, pre);
  reel.useky = reel.useky.flatMap(rozdelPauzy);
  pre("Hledám místa střihu v tichu…");
  reel.useky = await Promise.all(reel.useky.map((u, i, v) => O.presneRezy(zdroj, p.slova, u, { tesne: i < v.length - 1 })));
  const stare = reel.zabery || [], nove = [];
  for (const [i, u] of reel.useky.entries()) {
    const konec = i === reel.useky.length - 1 ? u.do + 7 : u.do;
    for (const z of await O.analyzujZabery(zdroj, u.od, konec, pre, konec > u.do ? u.do : null)) {
      const s = stare.find((q) => q.rucne && Math.abs(q.od - z.od) < 0.3); // ruční výřez přežije posun konce
      if (s) z.rucne = s.rucne;
      nove.push(z);
    }
  }
  reel.zabery = nove;
  await nahradVyzvy(reel, pre);
  zaverBezTmy(reel);
}
// Reel často končí na konci kapitoly, kde longform zhasne a naběhne název další. Závěr pak dostane klidný záběr z téhož reelu.
function zaverBezTmy(reel) {
  const konec = reel.useky[reel.useky.length - 1].do, zav = reel.zabery.filter((z) => z.od >= konec - 0.03);
  const i = idx(reel.useky[reel.useky.length - 1].w1), pauza = p.slova[i + 1] ? p.slova[i + 1].od - p.slova[i].do : 9;
  if (pauza < 1.2 && !zav.some((z) => z.od < konec + 5 && (z.tma > 0.2 || z.vyzva || z.napis))) return;
  const dobre = reel.zabery.filter((z) => z.od < konec - 0.03 && !z.vyzva && !z.napis && z.tma < 0.1 && z.nahrada == null && z.auto.jiste !== false && z.do - z.od > 1).sort((a, b) => (b.detail > 0.08) - (a.detail > 0.08) || (b.do - b.od) - (a.do - a.od))[0];
  if (!dobre) return;
  const rychlost = +Math.max(0.35, Math.min(1, (dobre.do - dobre.od - 0.15) / 6.2)).toFixed(2), d = Math.max(...zav.map((z) => z.do));
  reel.zabery = [...reel.zabery.filter((z) => z.od < konec - 0.03), { od: konec, do: d, tma: 0, vyzva: false, zaver: true, nahrada: +(dobre.od + 0.05).toFixed(3), nahradaDo: +(dobre.do - 0.08).toFixed(3), rychlost, auto: { rezim: "vyplnit", draha: dobre.auto.draha.map(([t, x]) => [konec + (t - dobre.od) / rychlost, x]) } }];
}
// SRT pauzy neukáže, objeví se až po zpřesnění časů → teprve teď jdou znělky a předěly vystřihnout.
function rozdelPauzy(u) {
  const sl = p.slova.slice(idx(u.w0), idx(u.w1) + 1), out = []; let z = 0;
  for (let i = 1; i < sl.length; i++) if (sl[i].od - sl[i - 1].do > (vetaSlova(sl[i].id) !== vetaSlova(sl[i - 1].id) ? 0.65 : 1.2)) { out.push({ w0: sl[z].id, w1: sl[i - 1].id }); z = i; }
  out.push({ w0: sl[z].id, w1: sl[sl.length - 1].id }); return out;
}
// Vystřižené pauzy můžou reel zkrátit pod minimum → pokračuje dalšími celými větami.
async function dorovnejDelku(reel, k, pre) {
  const jiny = p.reely[k === "A" ? "B" : "A"]?.useky || (k === "A" ? p.vyber.hacky[p.vybranyHacek]?.useky : null) || [];
  for (let i = 0; i < 4 && delkaUseku(reel.useky) < rozsah().min; i++) {
    const posl = reel.useky[reel.useky.length - 1], v = V[vetaSlova(posl.w1).i + 1]; if (!v || J.POZDRAV.test(v.text) || (k === "B" && v.od - V[v.i - 1].do > 4)) break;
    const nove = { w0: v.slova[0].id, w1: v.slova[v.slova.length - 1].id }; if (prekryva([nove], jiny)) break;
    await zpresniSlova(nove, pre); reel.useky[reel.useky.length - 1] = { w0: posl.w0, w1: nove.w1 }; reel.useky = reel.useky.flatMap(rozdelPauzy);
  }
}
// Výzva „ODEBÍRAT“ ani široký nápis, který by výřez uřízl, do reelu nepatří → podloží se jiným záběrem z okolí.
async function nahradVyzvy(reel, pre) {
  const vyzvy = reel.zabery.filter((z) => (z.vyzva || z.siroky) && z.nahrada == null && z.rucne?.x == null); if (!vyzvy.length) return;
  const konec = Math.max(...reel.useky.map((u) => u.do)) + 7;
  const zasoba = (await O.analyzujZabery(zdroj, konec, konec + 20, pre).catch(() => [])).filter((z) => !z.vyzva && !z.napis && z.auto.jiste !== false);
  for (const z of vyzvy) {
    const d = z.do - z.od, n = zasoba.filter((q) => q.do - q.od >= d - 0.05).sort((a, b) => (a.do - a.od) - (b.do - b.od))[0] || zasoba.sort((a, b) => (b.do - b.od) - (a.do - a.od))[0];
    if (!n) continue;
    z.nahrada = +(n.od + 0.04).toFixed(3); const posun = z.od - n.od;
    z.auto = { ...n.auto, draha: n.auto.draha.map(([t, x]) => [t + posun, x]) }; zasoba.splice(zasoba.indexOf(n), 1);
  }
}
async function zpresniSlova(u, pre) {
  const a = idx(u.w0), b = idx(u.w1), sl = p.slova.slice(a, b + 1);
  if (!sl.some((w) => w.odhad)) return;
  pre("Dorovnávám titulky přesně podle zvuku…");
  try {
    const od = Math.max(0, sl[0].od - 1.5), doS = Math.min(p.delka, sl[sl.length - 1].do + 1.5), rec = [];
    await J.prepis(zdroj, { od, doCas: doS, stav: pre, priBloku: async (n) => { rec.push(...n); } });
    const z = window.DHPrepis.zarovnej(sl.map((w) => w.text), rec);
    if (!z || z.kvalita < 0.45) return;
    sl.forEach((w, i) => { w.od = +z.slova[i].od.toFixed(2); w.do = +z.slova[i].do.toFixed(2); delete w.odhad; }); prepocti();
  } catch (e) { console.warn("Zpřesnění časů:", e?.message); }
}
const zvyraznena = (slova) => {
  const out = {}; const jm = new Set(J.jmenaZeSlov(slova).flatMap((j) => j.slova.map((w) => w.id)));
  let posl = -9;
  slova.forEach((w, i) => {
    const h = J.holy(w.text), silne = h.length >= 5 && J.LEXIKON.slice(0, 4).some(([, re]) => { const m = re.exec(w.text); return m; });
    const rad = /\d/.test(h) || jm.has(w.id) ? 2 : silne || /^(nikdy|nikdo|jedin\p{L}*|poprvé|rekord\p{L}*|největší\p{L}*|nejlepší\p{L}*|legend\p{L}*)$/iu.test(h) ? 1 : 0;
    if (rad && (rad === 2 || i - posl > 3)) { out[w.id] = 1; posl = i; }
  });
  // zhruba každý třetí titulek má barevné slovo; kde nic silného není, vezme se nejdelší
  for (let i = 0; i < slova.length; i += 8) {
    const okno = slova.slice(i, i + 8); if (okno.some((w) => out[w.id])) continue;
    const w = okno.filter((q) => J.holy(q.text).length >= 6 && !/^(který|která|které|kterou|kterého|protože|někteří|některé|několik|později|přitom|vlastně|dokonce|rozhodně|samozřejmě|jelikož|zatímco|společně|následně|zároveň|existuje|během|nebyla|nebylo|nebyli)/iu.test(J.holy(q.text))).sort((a, b) => J.holy(b.text).length - J.holy(a.text).length)[0];
    if (w) out[w.id] = 1;
  }
  return out;
};
// Hook bez AI: název longformu, nebo nejsilnější krátká věta z reelu
function hookPravidla(k, vetyR) {
  const n = p.nazev.replace(/_+/g, " ").split(/\s[|•–-]\s/)[0].trim(), sl = n.split(/\s+/), nazev = sl.length >= 3 && sl.length <= 9 && !/(final|export|render|longform|sequence|sekvence|untitled|\bv\d|\d{4}-\d\d|\.\w{3}$)/iu.test(n) ? n : "";
  const silna = vetyR.filter((v) => v.slova.length >= 3 && v.slova.length <= 8).map((v) => ({ t: v.text.replace(/[.…]+$/, ""), s: J.skoreVety(v).skore })).filter((x) => x.s >= 45).sort((x, y) => y.s - x.s)[0]?.t || "";
  return (k === "A" ? nazev || silna : silna || nazev) || nazevZVety(vetyR[0]?.text || p.nazev);
}
// Hook, otázka do závěru a doplňková grafika. Každé číslo i místo musí v longformu zaznít, jinak grafika zůstane jen jako návrh.
async function grafika(k, reel, vetyR, r, pre) {
  const pravda = (t) => J.cisla(t).every((c) => vetyR.some((v) => J.cisloZazni(c, v.text))), h = String(r?.hook || "").trim();
  reel.hook = { text: h && h.length <= 60 && pravda(h) ? h : hookPravidla(k, vetyR) }; if (r?.otazka && r.otazka.length <= 40 && pravda(r.otazka)) reel.zaver.hacek = r.otazka.trim();
  const o = O.osaReelu(p, reel), cas = (id) => o.slova.find((w) => w.id === id)?.od ?? 0;
  let karty = r ? (r.karty || []).filter((x) => V[x.veta] && vetyR.includes(V[x.veta])).map((x) => { const v = V[x.veta], c = J.cisla(x.radky?.[0]?.hodnota || "")[0], T = window.DHTitulky, m = x.typ === "mapa" && T?.oznac(v.slova.map((w) => w.text)).findIndex((z) => z.misto); return { ...x, slovo: (x.typ === "mapa" ? v.slova[Math.max(0, m)] : v.slova.find((w) => c && J.cisloZazni(c, w.text)) || v.slova[0]).id }; }) : J.kartyPravidla(vetyR);
  // cestu, kterou text jasně říká, ukáže mapa, i když ji AI vynechá
  for (const v of vetyR) { const m = GR?.mapaVety(v); if (m?.mista.length === 2 && !karty.some((x) => x.typ === "mapa")) karty.push(m); }
  for (const x of karty) if (x.typ === "mapa") { pre("🗺️ Hledám místa na mapě…"); x.mista = (await Promise.all((x.mista || []).slice(0, 2).map((m) => (GR.bodMapy(m) ? m : GR.najdiMisto(m.nazev, m.clanek))))).filter(Boolean); }
  karty = karty.map((x) => ({ id: J.noveId("c"), typ: x.typ, slovo: x.slovo, trvani: GR?.VYCHOZI_TRVANI[x.typ] || 3.5, titul: x.typ === "zebricek" ? x.titul === "V číslech" ? x.jmeno || "" : x.titul || "" : "", levy: x.levy || "", pravy: x.pravy || "", mista: x.mista || [], radky: (x.radky || []).slice(0, x.typ === "petka" ? 6 : x.typ === "cislo" ? 1 : 5), pruhy: x.typ === "zebricek" && !!r && new Set((x.radky || []).map((q) => String(q.popisek).split(" ").pop())).size === 1, hlavni: 0 }));
  let posl = (GR?.HOOK_DO || 0) - 0.15; reel.karty = [];
  for (const c of karty.sort((a, b) => cas(a.slovo) - cas(b.slovo))) { overKartu(c, vetyR); let t = cas(c.slovo);
    if (t < posl) { const w = o.slova.find((x) => x.od >= posl); if (w && w.od - t <= 1.9) { c.slovo = w.id; t = w.od; } } // údaj zazněl ještě pod hookem nebo předchozí grafikou → ukáže se hned po ní
    if (c.prazdna || t < posl || t > o.konecReci - 1.6 || reel.karty.length >= 4) continue; reel.karty.push(c); posl = t + c.trvani + 1.8; }
  if (reel.karty.some((c) => c.typ === "mapa")) await GR.nactiMapu().catch((e) => console.warn("Mapa:", e?.message));
  return o;
}
const vetyReelu = (reel) => { const s = new Set(slovaUseku(reel.useky).map((w) => w.id)); return V.filter((v) => s.has(v.slova[0].id)); };
const zastarale = () => ["A", "B"].filter((k) => p?.reely[k] && (p.reely[k].verze || 0) < VERZE);
// Reelska vytvořená dřív: záběry na celou výšku, hook, CTA a nová grafika. Střih, titulky a fotky zůstanou, staré karty se schovají do zálohy.
async function aktualizuj() {
  await pracuj("Převádím reelska na nový vzhled…", async () => {
    for (const k of zastarale()) {
      const reel = p.reely[k], pre = (t, c) => stav(`Reelsko ${k} · ${t}`, c), nove = structuredClone(reel);
      for (const z of nove.zabery) if (z.auto?.rezim !== "vyplnit" && z.nahrada == null) { const q = (await O.analyzujZabery(zdroj, z.od, z.do, pre)).sort((a, b) => (b.do - b.od) - (a.do - a.od))[0]; if (q) Object.assign(z, { auto: q.auto, siroky: q.siroky, napis: q.napis, pruhy: q.pruhy, detail: q.detail }); }
      for (const z of nove.zabery) if (z.rucne?.rezim === "rozmazane") delete z.rucne;
      await nahradVyzvy(nove, pre); pre("Připravuji hook a grafiku…");
      let r = null; const slova = slovaUseku(nove.useky); if (J.maAI()) try { r = await J.obohatAI(V, slova, nove.useky.map((u) => [vetaSlova(u.w0).i, vetaSlova(u.w1).i]), p.nazev); } catch (e) { toast(`AI grafika pro reelsko ${k} se nepovedla: ${esc(e.message)}`, "chyba"); }
      nove.kartyPredtim = nove.karty; if (nove.zaver.delka === 4) nove.zaver.delka = 3.5; await grafika(k, nove, vetyReelu(nove), r, pre); nove.verze = VERZE; p.reely[k] = nove; delete vystupy[k]; zneplatni(k);
    }
    await ulozHned(); toast("Reelska mají nový vzhled. Zkontroluj hook a grafiku.", "ok");
  });
}
let zkouseno = null; // když se převod nepovede, nezkouší se dokola
async function obohat(k, reel, pre) {
  const slova = slovaUseku(reel.useky), vetyR = V.filter((v) => slova.some((w) => w.id === v.slova[0].id));
  let r = null;
  if (J.maAI()) try { r = await J.obohatAI(V, slova, reel.useky.map((u) => [vetaSlova(u.w0).i, vetaSlova(u.w1).i]), p.nazev); } catch (e) { toast(`AI grafika pro reelsko ${k} se nepovedla: ${e.message}`, "chyba"); }
  const o = await grafika(k, reel, vetyR, r, pre), cas = (id) => o.slova.find((w) => w.id === id)?.od ?? 0;
  reel.zvyrazneni = r ? Object.fromEntries((r.zvyraznit || []).filter((i) => slova[i]).map((i) => [slova[i].id, 1])) : zvyraznena(slova);
  const prvniVeta = vetyR[0]?.text || p.nazev;
  reel.nazev = (r?.nazev || nazevZVety(prvniVeta)).trim();
  reel.popisek = (r?.popisek || `${prvniVeta}\n\nCelý příběh najdeš na YouTube kanálu Deník hokeje.\n\nCo na to říkáš? Napiš do komentářů.`).trim();
  reel.hashtagy = window.DHAI?.cisteHashtagy ? window.DHAI.cisteHashtagy(r?.hashtagy?.length ? r.hashtagy : ["#denikhokeje", "#hokej", "#nhl"]) : ["#denikhokeje", "#hokej"];
  // jména → skutečné fotky z Wikipedie (jen volné licence, název článku musí jménu odpovídat)
  const jmena = r ? (r.jmena || []).filter((j) => slova[j.slovo]).map((j) => ({ text: j.jmeno, typ: j.typ, id: slova[j.slovo].id })) : J.jmenaZeSlov(slova).map((j) => ({ text: j.text, typ: j.typ, id: j.slova[0].id }));
  const nalezene = new Map(); let dalsi = 0;
  for (const j of jmena) {
    const t = cas(j.id), klic = J.norm(j.text);
    if (reel.fotky.length >= 6 || t < dalsi || t > o.konecReci - 1) continue;
    // velký detail obličeje v záběru: longform tu hráče nejspíš sám ukazuje, fotka přes něj by rušila
    const zdr = O.casZdroje(o, t + 0.6); if (j.typ !== "klub" && reel.zabery.some((z) => z.od <= zdr && zdr < z.do && z.detail > 0.13)) continue;
    if (!nalezene.has(klic)) {
      if (nalezene.size >= 7) continue;
      pre(`📷 Hledám skutečnou fotku: ${j.text}…`);
      const f = await vlastniFoto(j.text) || await J.fotkaJmena(j.text, j.typ).then(async (x) => (x ? { ...x, mediaId: await ulozMedia(await (await fetch(x.url)).blob(), { nazev: x.jmeno, autor: x.autor, licence: x.licence, stranka: x.stranka }) } : null)).catch(() => null);
      nalezene.set(klic, f);
      if (!f) reel.chybiFoto.push({ jmeno: j.text, slovo: j.id, typ: j.typ });
    }
    const f = nalezene.get(klic); if (!f) continue;
    const kolikrat = reel.fotky.filter((x) => x.mediaId === f.mediaId).length; if (kolikrat >= 2) continue;
    const foto = { id: J.noveId("f"), slovo: j.id, druh: j.typ === "klub" ? "logo" : kolikrat ? "plocha" : "vyrez", mediaId: f.mediaId, jmeno: f.jmeno || j.text, autor: f.autor || "", licence: f.licence || "", stranka: f.stranka || "", trvani: j.typ === "klub" ? 1.5 : kolikrat ? 2.4 : 1.7 };
    pre(`📷 Připravuji fotku: ${foto.jmeno}…`);
    try { await pripravFoto(foto); } catch (e) { console.warn("Výřez:", e); await bezVyrezu(foto); }
    if (foto.druh === "plocha") foto.fokus = await stredTvare(f.mediaId);
    reel.fotky.push(foto); dalsi = t + 3.2;
  }
}
// Název bez AI: celá krátká věta, jinak její první ucelená část. Nikdy nekončí předložkou ani v půlce spojení.
const nazevZVety = (t) => {
  t = String(t).replace(/[.…]+$/, "").trim(); if (t.length <= 62) return t;
  const cast = t.split(/,\s| ale | protože | a (?=\p{L}+ )/u)[0]; if (cast.length >= 16 && cast.length <= 62) return cast;
  const sl = zkrat(t, 58).split(" "); while (sl.length > 3 && (/^(v|ve|na|za|z|ze|do|o|u|k|s|se|si|a|i|po|pro|od|který|která|které|svého|jeho|ledním)$/iu.test(sl[sl.length - 1]) || /(ých|ého|ém|ým|ní)$/u.test(sl[sl.length - 1]))) sl.pop();
  return `${sl.join(" ")}…`;
};
const zkrat = (t, n) => { t = String(t).replace(/[.…]+$/, ""); if (t.length <= n) return t; return t.slice(0, n + 1).replace(/[\s,;:–-]+\S*$/, ""); };
// fotka nahraná v prvním kroku: spáruje se podle jména v názvu souboru („dominik-hasek.jpg“)
async function vlastniFoto(jmeno) { const f = (p.fotky || []).find((x) => J.shodaJmena(jmeno, x.nazev.replace(/[-_\d]+/g, " "))); return f ? { mediaId: f.mediaId, jmeno, autor: "", licence: "vlastní" } : null; }
function overKartu(c, vetyR = null) { const r = J.overKartu(c, V, vetyR); c.overeno = r.ok; c.kontrola = r.body; c.prazdna = r.prazdna; return r; }

async function prestrihni(k, useky) {
  const jiny = k === "A" ? "B" : "A";
  if (useky.some((u) => idx(u.w0) > idx(u.w1))) { toast("Konec je před začátkem.", "chyba"); return vykresli(); }
  if (p.reely[jiny] && prekryva(useky, p.reely[jiny].useky)) { toast(`Tahle část už je v reelsku ${jiny}.`, "chyba"); return vykresli(); }
  await pracuj(`Přestřihávám reelsko ${k}…`, async () => {
    const r = p.reely[k], zaloha = structuredClone(r);
    try { r.useky = useky.flatMap((u) => naIds([[vetaSlova(u.w0).i, vetaSlova(u.w1).i]])); await pripravStrih(r, (t, c) => stav(`Reelsko ${k} · ${t}`, c)); const byla = new Set(slovaUseku(zaloha.useky).map((w) => w.id)), zv = zvyraznena(slovaUseku(r.useky)); for (const i in zv) if (!byla.has(+i)) r.zvyrazneni[i] = 1; }
    catch (e) { p.reely[k] = zaloha; throw e; }
    delete vystupy[k]; await ulozHned();
  });
  vykresli();
}

// ------------------------------------------------------------- přehrávač --

class Prehravac {
  constructor(k) { this.k = k; this.t = 0; this.v = document.createElement("video"); this.v.muted = true; this.v.playsInline = true; this.v.preload = "auto"; this.v.src = url; this.fronta = Promise.resolve(); }
  get reel() { return p.reely[this.k]; }
  platno() { return $(`canvas[data-lf-platno="${this.k}"]`); }
  zneplatni() { this.mix = null; this.osa = null; }
  priprav() { this.osa = this.osa || osa(this.k); return this.osa; }
  kresli(t) {
    const c = this.platno(); if (!c || !p) return; const o = this.priprav();
    O.kresliSnimek(c.getContext("2d"), p, this.reel, o, t, this.v.readyState >= 2 ? this.v : null, mediaReelu(this.reel), { editor: true, sHlasem: !!hlasReelu(this.reel) });
    this.ukaz(t, o);
  }
  ukaz(t, o) { const s = $(`[data-lf-posuv="${this.k}"]`), c = $(`[data-lf-cas="${this.k}"]`); if (s) { s.max = o.celkem; s.value = t; } if (c) c.textContent = `${t.toFixed(1)} / ${o.celkem.toFixed(1)} s`; }
  ts(t) { return Math.min(p.delka - 0.05, O.casSNahradou(this.reel, O.casZdroje(this.osa, t))); }
  // skok na čas; rychlé posouvání zahodí mezikroky
  async na(t) {
    this.zastav(); const o = this.priprav(); this.t = Math.max(0, Math.min(o.celkem - 0.02, t)); const cil = this.t;
    this.fronta = this.fronta.then(async () => { if (this.t !== cil || !p) return; await O.nactiPisma(); if (this.v.readyState < 1) await new Promise((ok) => { this.v.addEventListener("loadedmetadata", ok, { once: true }); setTimeout(ok, 8000); }); await R.seekTo(this.v, this.ts(cil)); if (this.t === cil) this.kresli(cil); }).catch((e) => console.warn(e));
    return this.fronta;
  }
  async hraj() {
    if (this.bezi) { this.zastav(); return; }
    for (const x of Object.values(prehravace)) if (x !== this) x.zastav();
    const o = this.priprav(), tl = $$(`[data-lf-hraj="${this.k}"]`); this.bezi = true; tl.forEach((b) => { b.textContent = "⏸ Pauza"; });
    const podpis = JSON.stringify([o.popy, o.ceny, this.reel.sfxTitulky, this.reel.titulkyZap]); if (podpis !== this.podpis) { this.mix = null; this.podpis = podpis; } // úprava slov posune i pop
    try { this.mix = this.mix || await O.smichej(p, this.reel, o, zdroj, { hlas: hlasReelu(this.reel), hudba: await hudbaBuffer() }); }
    catch (e) { this.zastav(); toast(`Zvuk se nepodařilo připravit: ${e.message}`, "chyba"); return; }
    if (!this.bezi) return;
    if (this.t > o.celkem - 0.15) this.t = 0;
    await R.seekTo(this.v, this.ts(this.t));
    this.zvuk = A.prehraj(this.mix, this.t); this.v.play().catch(() => {});
    const smycka = () => {
      if (!this.bezi) return;
      const t = this.zvuk.cas();
      if (t >= o.celkem) { this.zastav(); this.t = 0; this.na(0); return; }
      this.t = t; const c = this.ts(t);
      if (Math.abs(this.v.currentTime - c) > 0.22 && !this.v.seeking) this.v.currentTime = c + 0.05;
      const rych = O.rychlostV(this.reel, O.casZdroje(this.osa, t)); if (this.v.playbackRate !== rych) this.v.playbackRate = rych;
      if (this.v.paused) this.v.play().catch(() => {});
      this.kresli(t); this.raf = requestAnimationFrame(smycka);
    };
    smycka();
  }
  zastav() { if (!this.bezi) return; this.bezi = false; cancelAnimationFrame(this.raf); this.zvuk?.zastav(); this.zvuk = null; this.v.pause(); $$(`[data-lf-hraj="${this.k}"]`).forEach((b) => { b.textContent = "▶ Přehrát"; }); }
  zavri() { this.zastav(); this.v.removeAttribute("src"); this.v.load(); }
}
const prehravac = (k) => (prehravace[k] = prehravace[k] || new Prehravac(k));
// Změna se týká jen daného reelu; druhý se nepřepočítává.
function zneplatni(k = null, zvuk = false) { for (const x of k ? [k] : ["A", "B"]) { delete vystupy[x]; const h = prehravace[x]; if (h) { h.osa = null; if (zvuk || !k) h.mix = null; } } }
function zmeneno(k, { zvuk = false, cas = null, znovu = true } = {}) { uloz(); prehravace[k]?.zastav(); zneplatni(k, zvuk); if (znovu) vykresliUpravy(); prehravac(k).na(cas ?? prehravac(k).t); }

// ---------------------------------------------------------- vykreslování --

function vykresli() {
  const kor = $("#lfKoren"); if (!kor) return;
  for (const h of Object.values(prehravace)) h.zastav();
  const mam = { nahrat: true, prepis: !!p?.slova.length && !!zdroj, hacek: !!p?.vyber && !!zdroj, nahled: !!(p?.reely.A && p?.reely.B) && !!zdroj }; mam.upravit = mam.export = mam.nahled;
  $("#lfKroky").innerHTML = KROKY.map(([k, n], i) => `<button type="button" class="r-krok${k === krok ? " on" : ""}" data-lf-krok="${k}"${mam[k] ? "" : " disabled"}>${i + 1} · ${n}</button>`).join("");
  if (["nahled", "upravit", "export"].includes(krok) && mam.nahled && !prace && zkouseno !== p.id && zastarale().length) { zkouseno = p.id; aktualizuj().then(vykresli); }
  $("#lfNazev").textContent = p ? `${p.nazev} · ${J.casText(p.delka)}` : "Žádné otevřené video";
  $("#lfObsah").innerHTML = ({ nahrat: htmlNahrat, prepis: htmlPrepis, hacek: htmlHacek, nahled: htmlNahled, upravit: htmlUpravit, export: htmlExport })[krok]();
  if (krok === "nahrat") vykresliProjekty();
  if (krok === "nahled") for (const k of ["A", "B"]) prehravac(k).na(prehravac(k).t);
  if (krok === "upravit") { vykresliUpravy(); prehravac(kt).na(prehravac(kt).t); }
}

const htmlNahrat = () => `<div class="card">
  <h2>${p && !zdroj ? "Připojit video k projektu" : "Hotový longform"}</h2>
  <button type="button" class="r-drop lf-drop" id="lfDrop" data-lf="video">${zdroj ? `🎬 <b>${esc(p.soubor.jmeno)}</b><br><small>${J.casText(p.delka)} · ${p.sirka}×${p.vyska} · ${(p.soubor.velikost / 1e6).toFixed(0)} MB · klikni pro jiné video</small>` : "📥 Přetáhni sem MP4 nebo MOV, nebo klikni<br><small>Video zůstává v počítači, čte se po částech. Klidně i několik GB.</small>"}</button>
  ${zdroj && p.vyska < 1080 ? `<p class="lf-tip">Video má jen ${p.vyska} řádků. Pro ostrý reel nahraj export v 1080p nebo 4K, výřez 9:16 z něj bere jen třetinu šířky.</p>` : ""}
  ${zdroj ? `<div class="lf-volitelne">
    <label class="btn small ghost">💬 SRT titulky<input type="file" id="lfSrt" accept=".srt" hidden></label>
    <label class="btn small ghost">📷 Fotky hráčů${p.fotky?.length ? ` (${p.fotky.length})` : ""}<input type="file" id="lfFotky" accept="image/*" multiple hidden></label>
    <label class="btn small ghost">🎵 Hudba${p.hudba ? `: ${esc(p.hudba.nazev)}` : ""}<input type="file" id="lfHudba" accept="audio/*" hidden></label>
    ${p.hudba ? '<button type="button" class="btn small ghost" data-lf="bezHudby">✕ Bez hudby</button>' : ""}
  </div><p class="muted lf-male">Všechno je nepovinné. Fotku pojmenuj podle hráče, třeba <code>dominik-hasek.jpg</code>, a sama se přiřadí.</p>
  ${p.slova.length && p.prepsano >= p.delka - 0.5 ? `<div class="akce"><button type="button" class="btn" data-lf-krok="prepis">Pokračovat na přepis →</button></div>` : `<div class="akce lf-spust"><label>Přepis<select id="lfModel"><option value="velky">Přesný (doporučeno)</option><option value="maly">Menší model, víc chyb</option></select></label>
    <button type="button" class="btn" data-lf="prepis">${p.prepsano > 0 ? `Dokončit přepis od ${J.casText(p.prepsano)}` : "Přepsat video"}</button></div><p class="lf-zive muted" id="lfZive"></p>`}` : ""}
</div><div class="card"><h2>Rozpracovaná videa</h2><div id="lfProjekty"></div></div>`;
async function vykresliProjekty() {
  const e = $("#lfProjekty"); if (!e) return; let v = [];
  try { v = await J.vsechny("projekty"); } catch (x) { e.textContent = x.message; return; }
  v.sort((a, b) => b.upraveno - a.upraveno);
  e.innerHTML = v.length ? v.map((x) => `<div class="r-projekt${p?.id === x.id ? " on" : ""}"><span><b>${esc(x.nazev)}</b><br><small class="muted">${J.casText(x.delka)} · ${x.reely?.B ? "2 reelska hotová k úpravě" : x.vyber ? "vybrané háčky" : x.slova?.length ? `přepsáno ${Math.round((x.prepsano / x.delka) * 100)} %` : "bez přepisu"}</small></span><span class="radek"><button type="button" class="btn small" data-lf-otevri="${esc(x.id)}">Otevřít</button><button type="button" class="btn small ghost" data-lf-smaz="${esc(x.id)}" aria-label="Smazat projekt">✕</button></span></div>`).join("") : '<p class="muted">Zatím nic. Nahraj první longform.</p>';
}

const htmlPrepis = () => `<div class="card"><h2>Oprav přepis <span class="muted">${p.slova.length} slov · ${V.length} vět</span></h2>
  <p class="muted lf-male">Klikni na čas a věta se přehraje. Text jde rovnou přepsat. Hlavně jména, z nich se hledají fotky.</p>
  ${p.prepsano < p.delka - 0.5 ? `<p class="lf-tip">Přepis je hotový jen do ${J.casText(p.prepsano)}. <button type="button" class="btn small" data-lf="prepis">Dokončit přepis</button></p>` : ""}
  ${p.bezTecek ? '<p class="lf-tip">Tyhle titulky nemají tečky, takže hranice vět jen odhaduju. Přesnější střih dá vlastní přepis. <button type="button" class="btn small" data-lf="znovuPrepis">Přepsat video znovu</button></p>' : ""}
  <div class="lf-nahrada"><input id="lfCo" placeholder="Najít, např. bytkař" aria-label="Najít"><input id="lfCim" placeholder="Nahradit za, např. bitkař" aria-label="Nahradit za"><button type="button" class="btn small ghost" data-lf="nahrad">Nahradit všude</button>${J.maAI() ? '<button type="button" class="btn small ghost" data-lf="aiOprav">✨ Opravit přeslechy AI</button>' : ""}</div>
  <video id="lfPoslech" src="${url}" preload="metadata" playsinline hidden></video>
  <div class="lf-vety">${V.map((v) => `<div class="lf-veta"><button type="button" data-lf-poslech="${v.i}" title="Přehrát větu">${J.casText(v.od)}</button><div contenteditable="plaintext-only" role="textbox" aria-label="Věta ${v.i + 1}" spellcheck="true" lang="cs" data-lf-veta="${v.i}">${esc(v.text)}</div>${p.vyber ? `<button type="button" class="lf-zhacku" data-lf-vlastni="${v.i}" title="Začít touhle větou reelsko B">→ B</button>` : ""}</div>`).join("")}</div>
  <div class="akce lf-lista"><button type="button" class="btn" data-lf="hacky">${p.vyber ? "Vybrat háčky znovu" : "Přepis sedí, vybrat háčky"} →</button>${p.vyber ? '<button type="button" class="btn ghost" data-lf-krok="hacek">Zpět k vybraným</button>' : ""}</div></div>`;

const textUseku = (u) => p.slova.slice(idx(u.w0), idx(u.w1) + 1).map((w) => w.text).join(" ");
const delkaUseku = (us) => us.reduce((s, u) => s + p.slova[idx(u.w1)].do - p.slova[idx(u.w0)].od, 0);
const htmlHacek = () => {
  const y = p.vyber;
  return `<div class="card"><h2>Reelsko A · Začátek</h2>
  <p class="lf-cit"><b>${esc(V.find((v) => v.slova[0].id === y.A.useky[0].w0)?.text || "")}</b> ${esc(textUseku(y.A.useky[0]).slice((V.find((v) => v.slova[0].id === y.A.useky[0].w0)?.text || "").length))}</p>
  <small class="muted">${J.casText(p.slova[idx(y.A.useky[0].w0)].od)} · řeč ${delkaUseku(y.A.useky).toFixed(0)} s · ${esc(y.A.duvod)}</small></div>
  <div class="card"><h2>Reelsko B · Vyber háček</h2>${J.maAI() ? "" : '<p class="lf-tip">Bez AI klíče vybírám podle slov a čísel v textu. S klíčem (Můj styl → AI pomocník) bude výběr chytřejší.</p>'}
  <div class="lf-hacky" role="radiogroup" aria-label="Háček pro reelsko B">${y.hacky.map((h, i) => { const v = vetaSlova(h.slovo); return `<label class="lf-hacek${i === p.vybranyHacek ? " on" : ""}"><input type="radio" name="lfHacek" value="${i}"${i === p.vybranyHacek ? " checked" : ""}><span class="lf-skore">${h.skore}</span><span><b>„${esc(v?.text)}“</b><small><i>${esc(h.kategorie)}</i> ${J.casText(v?.od)} · ${esc(h.duvod)}</small><details><summary>Celý text (${delkaUseku(h.useky).toFixed(0)} s${h.useky.length > 1 ? `, ${h.useky.length - 1}× střih uvnitř` : ", bez střihu uvnitř"})</summary>${h.useky.map((u) => `<p>${esc(textUseku(u))}</p>`).join('<p class="lf-strih">✂ střih</p>')}</details></span></label>`; }).join("") || '<p class="muted">Nenašel jsem dost silné věty. V přepisu klikni u věty na → B.</p>'}</div>
  <p class="muted lf-male">Žádný nesedí? V <a href="#" data-lf-krok="prepis">přepisu</a> klikni u kterékoliv věty na „→ B“.</p>
  <div class="akce lf-lista"><button type="button" class="btn" data-lf="vytvor"${y.hacky.length ? "" : " disabled"}>${p.reely.B ? "Použít tenhle háček" : "Vytvořit obě reelska"} →</button></div></div>`;
};

function kontrola(k) {
  const r = p.reely[k], o = osa(k), out = [];
  if (o.celkem < MIN) out.push(["varovani", `Reel má ${o.celkem.toFixed(1)} s, cíl je aspoň ${MIN} s. Přidej větu.`]);
  if (o.celkem > MAX) out.push(["varovani", `Reel má ${o.celkem.toFixed(1)} s, cíl je nejvýš ${MAX} s. Uber větu.`]);
  if (prekryva(p.reely.A.useky, p.reely.B.useky)) out.push(["chyba", "Reelska A a B se překrývají."]);
  if (r.vyznam && !r.vyznam.ok) out.push(["chyba", `Střih možná mění význam: ${r.vyznam.problem}`]);
  if (k === "B" && r.useky.some((u, i) => i && p.slova[idx(u.w0)].od - p.slova[idx(r.useky[i - 1].w1)].do > 4 && idx(u.w0) - idx(r.useky[i - 1].w1) === 1)) out.push(["varovani", "Uvnitř je předěl mezi kapitolami. Zkontroluj, že se obě části týkají stejného hráče, jinak konec zkrať."]);
  const neov = (r.karty || []).filter((c) => !c.overeno && !c.vypnuto); if (neov.length) out.push(["varovani", `${neov.length}× grafika s neověřeným údajem, do videa se nedostane.`]);
  if (!r.hook?.vypnuto && !r.hook?.text?.trim()) out.push(["varovani", "Chybí hook. Napiš ho v kroku Upravit."]);
  const sir = r.zabery.filter((z) => z.siroky && (z.nahrada == null || z.bezNahrady)); if (sir.length) out.push(["info", `${sir.length}× široký nápis ve videu, výřez ho ořízne. Záběr můžeš vyměnit v sekci Výřez.`]);
  if (r.chybiFoto?.length) out.push(["info", `Chybí fotka: ${r.chybiFoto.map((x) => x.jmeno).join(", ")}. Zůstal záběr z longformu.`]);
  const vyz = r.zabery.filter((z) => z.vyzva && z.nahrada != null && !z.bezNahrady); if (vyz.length) out.push(["info", `${vyz.length}× výzva k odběru překrytá jiným záběrem.`]);
  if (O.jePodcast(p) && !p.nahledYT) out.push(["info", "V závěru běží záběr z longformu. Thumbnail nahraješ v kroku Upravit, sekce Závěr."]);
  if (!hlasReelu(r)) out.push(["info", r.zaver.hlas === false ? "Závěr je bez voice-overu." : "Závěr čeká na voice-over, zatím je tam volné místo."]);
  return out;
}
const telefon = (k) => `<div class="lf-telefon"><div class="r-telefon"><canvas width="1080" height="1920" data-lf-platno="${k}" aria-label="Náhled ${JMENA[k]}"></canvas></div>
  <div class="radek lf-ovladani"><button type="button" class="btn small" data-lf-hraj="${k}">▶ Přehrát</button><span class="muted" data-lf-cas="${k}"></span></div><input type="range" min="0" max="30" step="0.01" value="0" data-lf-posuv="${k}" aria-label="Posun v ${JMENA[k]}"></div>`;
const htmlKontrola = (k) => `<ul class="lf-kontrola">${kontrola(k).map(([d, t]) => `<li class="${d}">${esc(t)}</li>`).join("") || '<li class="ok">Všechno sedí.</li>'}</ul>`;
const htmlNahled = () => `<div class="lf-dva">${["A", "B"].map((k) => `<div class="card"><h2>${JMENA[k]}</h2>${telefon(k)}${htmlKontrola(k)}<button type="button" class="btn ghost" data-lf-upravit="${k}">Upravit reelsko ${k}</button></div>`).join("")}</div>
  <div class="card lf-lista"><div class="radek"><span class="lf-prepinac" role="group" aria-label="Styl titulků, fotek a závěru">${styly()}</span><span class="lf-prepinac" role="group" aria-label="Barva zvýraznění">${barvy()}</span><button type="button" class="btn" data-lf-krok="export">Export →</button></div></div>`;
const styly = () => [["podcast", "🎙️ Podcast"], ["puvodni", "Původní"]].map(([a, n]) => `<button type="button" class="${(p.styl || "podcast") === a ? "on" : ""}" data-lf-styl="${a}">${n}</button>`).join("");
const barvy = () => [["cervena", "Červená"], ["zelena", "Zelená"]].map(([b, n]) => `<button type="button" class="${p.barva === b ? "on" : ""}" data-lf-barva="${b}"><i style="background:${O.BARVY[b].text}"></i>${n}</button>`).join("");

const htmlUpravit = () => `<div class="lf-prepinac lf-ab" role="group" aria-label="Které reelsko upravuji">${["A", "B"].map((k) => `<button type="button" class="${k === kt ? "on" : ""}" data-lf-kt="${k}">${JMENA[k]}</button>`).join("")}</div>
  <div class="r-mrizka"><div id="lfUpravy"></div><aside class="card r-nahled-panel">${telefon(kt)}<div id="lfStavReelu"></div><button type="button" class="btn" data-lf-krok="export">Export →</button></aside></div>`;
let otevrene = new Set(["hook", "titulky", "karty", "zaver"]);
const otevri2 = (id) => { otevrene.add(id); const d = $(`details[data-lf-sekce="${id}"]`); if (d) d.open = true; };
const sekce = (id, nazev, obsah) => `<details class="card lf-sekce" data-lf-sekce="${id}"${otevrene.has(id) ? " open" : ""}><summary><h2>${nazev}</h2></summary>${obsah}</details>`;
function vykresliUpravy() {
  const e = $("#lfUpravy"); if (!e) return;
  for (const d of $$("details[data-lf-sekce]", e)) if (d.open) otevrene.add(d.dataset.lfSekce); else otevrene.delete(d.dataset.lfSekce);
  const r = p.reely[kt], o = osa(kt);
  const w = vybrane && o.slova.find((x) => x.id === vybrane);
  e.innerHTML = [
    sekce("hook", "Hook přes první 3 vteřiny", `<label>Text hooku<input id="lfHook" value="${esc(r.hook?.text || "")}" maxlength="70" placeholder="Proč ho *NHL nechtěla?*"></label><p class="muted lf-male">Co dáš mezi *hvězdičky*, bude v červeném pruhu. Nejlíp funguje 3 až 7 slov.</p><label class="check"><input type="checkbox" id="lfHookZap"${r.hook?.vypnuto ? "" : " checked"}> Hook ve videu</label>`),
    sekce("usek", "Začátek a konec", htmlUseky(r)),
    sekce("titulky", "Titulky a zvýrazněná slova", `<div class="radek"><span class="lf-prepinac" role="group" aria-label="Styl titulků, fotek a závěru">${styly()}</span>${J.maAI() ? '<button type="button" class="btn small ghost" data-lf="aiPravopis">✨ AI zkontroluje pravopis</button>' : ""}</div>
      <p class="muted lf-male"><b>Oprava textu:</b> přepiš titulek a klikni jinam. Změna se hned uloží, video se kvůli ní znovu nestříhá.</p>
      ${htmlTitulky(r, o)}
      <p class="muted lf-male"><b>Zvýraznění a dělení:</b> klikni na slovo.</p>
      <div class="lf-slova">${htmlSlova(o)}</div>
      ${w ? `<div class="lf-slovo"><label>Text v titulku<input id="lfSlovoText" value="${esc(w.text)}"></label><button type="button" class="btn small${r.zvyrazneni[w.id] ? "" : " ghost"}" data-lf="zvyrazni">${r.zvyrazneni[w.id] ? "★ Zvýrazněné" : "☆ Zvýraznit"}</button><button type="button" class="btn small ghost" data-lf="zlom">${o.skupiny.some((g) => g.slova[0].id === w.id) ? "Spojit s předchozím" : "Začít nový titulek"}</button><label class="btn small ghost">📷 Fotka sem<input type="file" accept="image/*" id="lfFotoSem" hidden></label><button type="button" class="btn small ghost" data-lf="kartaSem">Grafika sem</button></div>` : ""}
      <label class="check"><input type="checkbox" id="lfTitulky"${r.titulkyZap !== false ? " checked" : ""}> Titulky ve videu</label>${O.jePodcast(p) ? `<label class="check"><input type="checkbox" id="lfSfx"${r.sfxTitulky !== false ? " checked" : ""}> Pop u každého slova (vlastní zvuk nahraješ v Reels → Střih → Vlastní zvuky)</label>` : ""}`),
    sekce("fotky", `Fotky a loga <span class="muted">${r.fotky.length}</span>`, htmlFotky(r, o)),
    sekce("karty", `Doplňková grafika <span class="muted">${r.karty.length}</span>`, htmlKarty(r)),
    sekce("vyrez", `Výřez 9:16 <span class="muted">${r.zabery.length} záběrů</span>`, htmlVyrez(r)),
    sekce("zaver", "CTA v závěru: thumbnail, hlas a hudba", htmlZaver(r, o)),
    sekce("popis", "Název a popisek", `<label>Název<input id="lfRNazev" value="${esc(r.nazev)}" maxlength="70"></label><label>Popisek<textarea id="lfRPopisek" rows="6">${esc(r.popisek)}</textarea></label><label>Hashtagy<input id="lfRTagy" value="${esc(r.hashtagy.join(" "))}"></label>`),
  ].join("");
  $("#lfStavReelu").innerHTML = htmlKontrola(kt);
  nahledyZaberu(r);
}
const htmlSlova = (o) => o.skupiny.map((g) => `<span class="lf-skupina">${g.slova.map((s) => `<button type="button" class="${s.zv || s.zlate ? "zv " : ""}${s.id === vybrane ? "on" : ""}" data-lf-slovo="${s.id}">${esc(s.text)}</button>`).join("")}</span>`).join("");
// Oprava textu: každý titulek je jeden řádek, píše se do něj normálně. Časy slov zůstávají, nic se nepřepisuje ani nestříhá znovu.
const htmlTitulky = (r, o) => `<div class="lf-tity">${o.skupiny.map((g) => { const ids = g.slova.map((w) => w.id), zm = ids.some((id) => r.texty[id] != null); return `<div class="lf-tit"><button type="button" class="lf-titcas" data-lf-naskok="${Math.max(0, g.od)}" title="Ukázat v náhledu">${g.od < 0 ? "0.0" : g.od.toFixed(1)} s</button><input value="${esc(g.slova.map((w) => w.text).join(" "))}" data-lf-tit="${ids.join(",")}" data-od="${g.od}" aria-label="Titulek v čase ${g.od.toFixed(1)} s" spellcheck="true" lang="cs">${zm ? `<button type="button" class="ikona" data-lf-titzpet="${ids.join(",")}" title="Vrátit původní text" aria-label="Vrátit původní text">↺</button>` : ""}</div>`; }).join("")}</div>
  ${Object.keys(r.texty).length ? '<button type="button" class="btn small ghost" data-lf-titzpet="vse">↺ Vrátit všechny původní texty</button>' : ""}`;
// Nový text titulku se rozdělí na slova podle původních časů: stejná slova zůstanou, změní se jen ta opravená.
function rozdelText(stare, text) {
  const n = String(text).trim().split(/\s+/).filter(Boolean), out = new Array(stare.length).fill("");
  if (n.length === stare.length) return n;
  let a = 0, b = 0; while (a < n.length && a < stare.length && n[a] === stare[a]) { out[a] = n[a]; a++; }
  while (b < n.length - a && b < stare.length - a && n[n.length - 1 - b] === stare[stare.length - 1 - b]) { out[stare.length - 1 - b] = n[n.length - 1 - b]; b++; }
  const nove = n.slice(a, n.length - b), mist = stare.length - a - b;
  if (!mist) { if (nove.length) { if (a) out[a - 1] = [out[a - 1], ...nove].join(" "); else out[0] = [...nove, out[0]].join(" "); } return out; }
  for (let i = 0; i < mist; i++) out[a + i] = i === mist - 1 ? nove.slice(i).join(" ") : nove[i] || "";
  return out;
}
function prepisTitulek(r, ids, pole) {
  const o = osa(kt), akt = ids.map((id) => o.slova.find((w) => w.id === id)?.text ?? ""), nove = rozdelText(akt, pole.value);
  // rozdělení na titulky zůstane, jak je teď vidět
  const gi = o.skupiny.findIndex((g) => g.slova.some((w) => w.id === ids[0])), dalsi = o.skupiny[gi + 1];
  r.zlomy[ids.find((id, i) => nove[i]) ?? ids[0]] = true; ids.forEach((id, i) => { if (nove[i] && ids.findIndex((_, j) => nove[j]) !== i) r.zlomy[id] = false; }); if (dalsi) r.zlomy[dalsi.slova[0].id] = true;
  ids.forEach((id, i) => { if (nove[i] === p.slova[idx(id)].text) delete r.texty[id]; else r.texty[id] = nove[i]; });
  zmeneno(kt, { znovu: false, cas: Math.min(osa(kt).konecReci - 0.05, (o.skupiny[gi]?.do ?? 0.5) - 0.06) });
  const s = $("#lfUpravy .lf-slova"); if (s) s.innerHTML = htmlSlova(osa(kt));
}
// Pauzy uvnitř reelu ho dělí na víc úseků, v úpravách se navazující věty ukazují jako jeden.
const spojene = (us) => us.reduce((o, u) => { const m = o[o.length - 1]; if (m && idx(u.w0) - idx(m.w1) === 1) m.w1 = u.w1; else o.push({ w0: u.w0, w1: u.w1 }); return o; }, []);
function htmlUseky(r) {
  return spojene(r.useky).map((u, i, us) => {
    const a = vetaSlova(u.w0)?.i ?? 0, b = vetaSlova(u.w1)?.i ?? a;
    const volby = (od, d, vyb) => V.slice(Math.max(0, od), Math.min(V.length, d + 1)).map((v) => `<option value="${v.i}"${v.i === vyb ? " selected" : ""}>${J.casText(v.od)} · ${esc(v.text.length > 90 ? `${v.text.slice(0, 90)}…` : v.text)}</option>`).join("");
    return `<div class="lf-usek">${us.length > 1 ? `<b>Úsek ${i + 1}</b>` : ""}<label>Začíná větou<select data-lf-od="${i}">${volby(a - 12, b, a)}</select></label><label>Končí větou<select data-lf-do="${i}">${volby(a, b + 12, b)}</select></label>${us.length > 1 ? `<button type="button" class="btn small ghost" data-lf-smazusek="${i}">Odebrat úsek</button>` : ""}</div>`;
  }).join("") + `<p class="muted lf-male">Stříhá se vždy po celých větách a v tichu mezi nimi.</p>`;
}
const casSlova = (id) => { const w = osa(kt).slova.find((x) => x.id === id); return w ? `${w.od.toFixed(1)} s` : "mimo reel"; };
function htmlFotky(r) {
  return `<div class="radek"><label class="check"><input type="checkbox" id="lfFotkyZap"${r.fotkyZap !== false ? " checked" : ""}> Fotky a loga ve videu</label><label class="btn small ghost">＋ Přidat fotku do tohoto místa<input type="file" accept="image/*" id="lfFotoZde" hidden></label></div>
  ${r.fotky.map((f, i) => `<div class="lf-polozka${f.vypnuto ? " vyp" : ""}"><canvas width="96" height="96" data-lf-mini="${i}"></canvas><div><b>${esc(f.jmeno || "Fotka")}</b><small class="muted">${casSlova(f.slovo)}${f.autor ? ` · ${esc(f.autor)}, ${esc(f.licence)}` : f.licence === "vlastní" ? " · vlastní fotka" : ""}${f.stranka ? ` · <a href="${esc(f.stranka)}" target="_blank" rel="noopener">zdroj</a>` : ""}</small>
    <span class="radek"><select data-lf-fdruh="${i}" aria-label="Jak fotku ukázat"><option value="vyrez"${f.druh === "vyrez" ? " selected" : ""}>Vyříznutá zespodu</option><option value="ramecek"${f.druh === "ramecek" ? " selected" : ""}>Celá v rámečku</option><option value="plocha"${f.druh === "plocha" ? " selected" : ""}>Přes celou plochu</option><option value="logo"${f.druh === "logo" ? " selected" : ""}>Logo</option></select>
    <label class="lf-cislo">drží <input type="number" min="0.8" max="6" step="0.1" value="${f.trvani}" data-lf-ftrv="${i}"> s</label>${f.druh === "plocha" ? `<label class="lf-cislo">střed <input type="range" min="0" max="1" step="0.02" value="${f.fokus ?? 0.5}" data-lf-ffok="${i}"></label>` : ""}
    <label class="btn small">📷 Nahrát svoji<input type="file" accept="image/*" data-lf-fzmen="${i}" hidden></label><button type="button" class="btn small ghost" data-lf-fnajdi="${i}">🔎 Najít jinou</button><button type="button" class="btn small ghost" data-lf-fsmaz="${i}">Odebrat</button></span>${f.chyba ? `<small class="err">${esc(f.chyba)}</small>` : ""}</div></div>`).join("")}
  ${(r.chybiFoto || []).map((x, i) => `<div class="lf-polozka chybi"><span class="lf-prazdno">?</span><div><b>${esc(x.jmeno)}</b><small class="muted">Volnou fotku jsem nenašel, zůstal záběr z longformu.</small><span class="radek"><label class="btn small">Nahrát fotku<input type="file" accept="image/*" data-lf-fchybi="${i}" hidden></label><button type="button" class="btn small ghost" data-lf-fskryt="${i}">Nechat záběr</button></span></div></div>`).join("")}
  <p class="muted lf-male">Nová fotka se přidá tam, kde máš zastavený náhled. Když nahraješ PNG s průhledným pozadím, hráč vyjede zespodu bez rámečku. Používej jen skutečné fotky.</p>`;
}
function htmlKarty(r) {
  return `${r.karty.map((c, i) => {
    const dva = c.typ === "porovnani", bez = c.typ === "petka";
    return `<div class="lf-karta ${c.overeno ? "ok" : "ne"}"><div class="radek"><select data-lf-k="${i}" data-pole="typ" aria-label="Typ karty">${Object.entries(TYPY).map(([k, n]) => `<option value="${k}"${c.typ === k ? " selected" : ""}>${n}</option>`).join("")}</select><small class="muted">${casSlova(c.slovo)}</small><label class="lf-cislo">drží <input type="number" min="1.5" max="8" step="0.1" value="${c.trvani}" data-lf-k="${i}" data-pole="trvani"> s</label><button type="button" class="btn small ghost" data-lf-ksmaz="${i}">Odebrat</button></div>
    ${c.typ === "zebricek" ? `<label>Nadpis<input value="${esc(c.titul)}" data-lf-k="${i}" data-pole="titul"></label>` : ""}
    ${c.typ === "mapa" ? `<div class="dva">${["Odkud (nebo jen místo)", "Kam"].map((n, j) => `<label>${n}<input value="${esc(c.mista?.[j]?.nazev || "")}" placeholder="${j ? "Pittsburgh" : "Kladno"}" data-lf-kmisto="${i}.${j}"></label>`).join("")}</div>` : ""}
    ${dva ? `<div class="dva">${[["levy", "fotoL", "Hráč vlevo"], ["pravy", "fotoP", "Hráč vpravo"]].map(([a, b, n]) => `<label>${n}<span class="radek"><input value="${esc(c[a])}" data-lf-k="${i}" data-pole="${a}"><span class="btn small ghost lf-vstup">📷${c[b] ? " ✓" : ""}<input type="file" accept="image/*" data-lf-kfoto="${i}" data-pole="${b}" aria-label="Fotka: ${n}"></span></span></label>`).join("")}</div>` : ""}
    <div class="lf-radky">${c.radky.map((x, j) => `<div class="${dva ? "tri" : ""}">${dva ? `<input value="${esc(x.hodnota)}" placeholder="24" data-lf-kr="${i}.${j}.hodnota" aria-label="Hodnota vlevo"><input value="${esc(x.popisek)}" placeholder="Góly" data-lf-kr="${i}.${j}.popisek" aria-label="Popisek"><input value="${esc(x.hodnota2)}" placeholder="29" data-lf-kr="${i}.${j}.hodnota2" aria-label="Hodnota vpravo">` : `<input value="${esc(x.popisek)}" placeholder="${bez ? "LK" : "góly"}" data-lf-kr="${i}.${j}.popisek" aria-label="Popisek"${bez ? " readonly" : ""}><input value="${esc(x.hodnota)}" placeholder="${bez ? "Příjmení" : "24"}" data-lf-kr="${i}.${j}.hodnota" aria-label="Hodnota">`}${bez || c.typ === "cislo" ? "" : `<button type="button" class="ikona" data-lf-krsmaz="${i}.${j}" aria-label="Odebrat řádek">✕</button>`}</div>`).join("")}</div>
    <div class="radek">${bez || c.typ === "cislo" || c.typ === "mapa" || c.radky.length >= 5 ? "" : `<button type="button" class="btn small ghost" data-lf-krpridej="${i}">＋ Řádek</button>`}${c.typ === "zebricek" ? `<label class="check"><input type="checkbox" data-lf-k="${i}" data-pole="pruhy"${c.pruhy ? " checked" : ""}> Pruhy (jen stejné jednotky)</label>` : ""}</div>
    <div class="lf-zdroje"><b>${c.overeno ? "✓ Ověřeno, bude ve videu" : c.prazdna ? "Doplň údaje" : "Neověřeno, ve videu nebude"}</b>${(c.kontrola || []).map((b) => `<small class="${b.ok ? "ok" : "err"}">${esc(b.cislo)}: ${/^https?:/.test(b.kde) ? `<a href="${esc(b.kde)}" target="_blank" rel="noopener">${esc(b.kde)}</a>` : esc(b.kde)}</small>`).join("")}
    ${c.typ !== "mapa" && (c.kontrola || []).some((b) => !b.kde.startsWith("longform") && !b.kde.startsWith("zaznělo")) || c.zdrojUrl ? `<label>Odkaz na zdroj<input type="url" value="${esc(c.zdrojUrl || "")}" placeholder="https://www.hockey-reference.com/…" data-lf-k="${i}" data-pole="zdrojUrl"></label><label class="check"><input type="checkbox" data-lf-k="${i}" data-pole="zdrojOvereno"${c.zdrojOvereno ? " checked" : ""}> Údaj jsem na odkazu zkontroloval</label>` : ""}</div></div>`;
  }).join("") || '<p class="muted">V téhle části nezaznělo nic, co by stálo za grafiku.</p>'}
  <p class="muted lf-male">Další přidáš v titulcích: klikni na slovo (číslo nebo město) a pak „Grafika sem“.</p>`;
}
function htmlVyrez(r) {
  return `<p class="muted lf-male">Každý záběr vyplní celou výšku a výřez sleduje hráče sám. Když ti nesedí, posuň ho.</p><label class="check"><input type="checkbox" id="lfPohyb"${r.pohyb === false ? "" : " checked"}> Pohyb kamery (střídání celku a přiblížení)</label><div class="lf-zabery">${r.zabery.map((z, i) => { const m = z.rucne?.rezim; return `<div class="lf-zaber"><canvas width="160" height="90" data-lf-znahled="${i}"></canvas><small class="muted">${J.casText(z.od)} · ${(z.do - z.od).toFixed(1)} s${z.nahrada != null && !z.bezNahrady ? " · náhradní záběr" : ""}</small><select data-lf-zrezim="${i}" aria-label="Výřez záběru"><option value="">Auto</option><option value="vyplnit"${z.rucne?.rezim === "vyplnit" ? " selected" : ""}>Posunu sám</option></select>${m === "vyplnit" ? `<input type="range" min="0.1" max="0.9" step="0.01" value="${z.rucne?.x ?? z.auto?.draha?.[0]?.[1] ?? 0.5}" data-lf-zx="${i}" aria-label="Posun výřezu">` : ""}<label class="lf-cislo">jiný záběr od <input value="${z.nahrada != null && !z.bezNahrady ? J.casText(z.nahrada) : ""}" placeholder="m:ss" data-lf-znahrada="${i}" size="5"></label></div>`; }).join("")}</div>`;
}
function htmlZaver(r, o) {
  return `${O.jePodcast(p) ? `<div class="lf-polozka lf-thumb">${p.nahledYT ? '<canvas width="192" height="108" data-lf-thumbmini></canvas>' : '<span class="lf-prazdno">🖼️</span>'}<div><b>Thumbnail videa</b><small class="muted">${p.nahledYT ? `${esc(p.nahledYT.nazev || "Nahraný obrázek")} · v závěru obou reelsek` : "Zatím v závěru běží záběr z longformu. Nahraj thumbnail z YouTube (nejlépe 1280 × 720)."}</small><span class="radek"><label class="btn small">${p.nahledYT ? "Vyměnit" : "🖼️ Nahrát thumbnail"}<input type="file" accept="image/*" id="lfThumb" hidden></label>${p.nahledYT ? '<button type="button" class="btn small ghost" data-lf-thumb-smaz="1">Odebrat</button>' : ""}</span></div></div>` : ""}
  <label>Otázka nad obrázkem<input id="lfZHacek" value="${esc(r.zaver.hacek || "")}" maxlength="40" placeholder="Proč nakonec odešel?"></label>
  <div class="dva"><label>Malý text<input id="lfZ1" value="${esc(r.zaver.text1)}"></label><label>Velký text<input id="lfZ2" value="${esc(r.zaver.text2)}"></label></div><label>Text pod tlačítkem<input id="lfZ3" value="${esc(r.zaver.text3 ?? "Sleduj pro další příběhy")}" maxlength="45"></label>
  <label>Délka závěru <b>${r.zaver.delka.toFixed(1)} s</b>${o.zaver > r.zaver.delka ? ` <span class="muted">prodloužený nahrávkou na ${o.zaver.toFixed(1)} s</span>` : ""}<input type="range" id="lfZDelka" min="3" max="6" step="0.5" value="${r.zaver.delka}"></label>
  ${htmlHlas()}<label class="check"><input type="checkbox" id="lfZHlas"${r.zaver.hlas !== false ? " checked" : ""}> Použít voice-over v tomhle reelsku</label>
  <label class="btn small ghost">🎵 ${p.hudba ? `Hudba: ${esc(p.hudba.nazev)}` : "Přidat hudbu"}<input type="file" id="lfHudba" accept="audio/*" hidden></label>${p.hudba ? `<label>Hlasitost hudby (v obou reelskách)<input type="range" id="lfHlasitost" min="0" max="0.4" step="0.01" value="${p.hudba.hlasitost}"></label><button type="button" class="btn small ghost" data-lf="bezHudby">✕ Bez hudby</button>` : ""}`;
}
const htmlHlas = () => `<div class="lf-hlas"><b>🎙 Voice-over „Sledujte Deník hokeje“</b>${vychoziHlas ? `<small class="ok">✓ ${esc(vychoziHlas.nazev)} · ${vychoziHlas.delka.toFixed(1)} s · použije se i u dalších reelsek</small>` : '<small class="muted">Zatím chybí. V závěru je pro něj volné místo.</small>'}<span class="radek"><button type="button" class="btn small" data-lf="nahravej">${nahravka ? "⏹ Zastavit a uložit" : "Namluvit"}</button><label class="btn small ghost">Nahrát soubor<input type="file" id="lfHlasSoubor" accept="audio/*" hidden></label>${vychoziHlas ? '<button type="button" class="btn small ghost" data-lf="poslechHlas">▶ Poslech</button><button type="button" class="btn small ghost" data-lf="smazHlas">Smazat</button>' : ""}</span></div>`;

const htmlExport = () => `<div class="lf-dva">${["A", "B"].map((k) => { const r = p.reely[k], blok = kontrola(k).some(([d]) => d === "chyba"), v = vystupy[k]; return `<div class="card"><h2>${JMENA[k]}</h2>${htmlKontrola(k)}
    ${v ? `<video src="${v[0].url}" controls playsinline class="lf-video"></video><div class="akce">${v.map((x) => `<a class="btn${x.bez ? " ghost" : ""}" href="${x.url}" download="${esc(x.jmeno)}">⬇️ ${x.popis}</a>`).join("")}</div><p class="muted lf-male">${v[0].delka.toFixed(1)} s · 1080×1920 · 30 fps · H.264 + AAC · ${(v[0].blob.size / 1e6).toFixed(1)} MB · uložené i v Historii reels</p><button type="button" class="btn small ghost" data-lf-upravit="${k}">✏️ Opravit titulek nebo fotku</button><button type="button" class="btn small ghost" data-lf-viral="${k}">🧠 Virální potenciál</button>` : ""}
    <button type="button" class="btn${v ? " ghost" : ""}" data-lf-export="${k}"${blok ? " disabled" : ""}>${v ? "Exportovat znovu" : `Exportovat reelsko ${k}`}</button>
    <label>Název<input value="${esc(r.nazev)}" data-lf-en="${k}"></label><label>Popisek<textarea rows="7" readonly data-lf-ep="${k}">${esc(popisek(k))}</textarea></label>
    <div class="radek"><button type="button" class="btn small ghost" data-lf-kopir="${k}">📋 Kopírovat popisek</button><button type="button" class="btn small ghost" data-lf-srt="${k}">💬 Titulky SRT</button></div></div>`; }).join("")}</div>
  <div class="card lf-lista"><button type="button" class="btn" data-lf="exportOba"${["A", "B"].some((k) => kontrola(k).some(([d]) => d === "chyba")) ? " disabled" : ""}>Exportovat obě reelska</button>${htmlHlas()}</div>`;
function popisek(k) {
  const r = p.reely[k], kr = [...new Map((r.fotky || []).filter((f) => f.autor && !f.vypnuto).map((f) => [f.stranka || f.autor, `${f.autor} (${f.licence})`])).values()];
  return [r.popisek, r.hashtagy.join(" "), kr.length ? `📸 Foto: ${kr.join(", ")}` : ""].filter(Boolean).join("\n\n");
}

// ---------------------------------------------------------------- export --

async function exportuj(klice) {
  for (const h of Object.values(prehravace)) h.zastav();
  const start = Date.now();
  await pracuj("Připravuji export…", async () => {
    const hudba = await hudbaBuffer();
    for (const k of klice) {
      const reel = p.reely[k], hlas = hlasReelu(reel), verze = hlas ? [[hlas, "S voice-overem", false], [null, "Bez voice-overu", true]] : [[null, "Stáhnout MP4", false]], out = [];
      for (const [h, popis, bez] of verze) {
        const r = await O.exportuj(p, reel, zdroj, mediaReelu(reel), { hlas: h, hudba, zruseno: () => zrusit, pokrok: (x, t) => stav(`Reelsko ${k}${hlas ? (bez ? " bez voice-overu" : " s voice-overem") : ""} · ${t}`, x) });
        const jmeno = `denik-hokeje-${window.DHG.slug(reel.nazev || p.nazev)}-${k.toLowerCase()}${bez && hlas ? "-bez-hlasu" : ""}.mp4`;
        out.push({ ...r, popis, bez, jmeno, url: URL.createObjectURL(r.blob) });
        await window.DHReelsUloziste.uloz("rendery", { id: window.DHReelsUloziste.noveId("render"), projektId: p.id, nazev: `${reel.nazev} · ${JMENA[k]}${bez && hlas ? " (bez voice-overu)" : ""}`, blob: r.blob, cas: Date.now(), delka: r.delka, velikost: r.blob.size, format: r.format }).catch((e) => toast(`Do historie se video neuložilo: ${e.message}`, "chyba"));
      }
      vystupy[k] = out;
    }
    window.DHReels?.vykresliHistorii?.();
    toast(`Export hotový za ${Math.round((Date.now() - start) / 1000)} s ✓`, "ok");
  });
  vykresli();
}

// ----------------------------------------------------------- miniatury --

let davka = 0;
async function nahledyZaberu(r) {
  const tm = $("[data-lf-thumbmini]"), ti = p.nahledYT && media.get(p.nahledYT.mediaId); if (tm && ti) { const m = Math.max(192 / ti.width, 108 / ti.height); tm.getContext("2d").drawImage(ti, 96 - (ti.width * m) / 2, 54 - (ti.height * m) / 2, ti.width * m, ti.height * m); }
  $$("[data-lf-mini]").forEach((c) => { const f = r.fotky[+c.dataset.lfMini], mm = mediaReelu(r), m = (f?.druh === "vyrez" && mm.get(`${O.jePodcast(p) ? "b" : "v"}:${f.mediaId}`)) || mm.get(f?.mediaId); if (!m) return; const s = f.druh === "plocha" ? Math.max(96 / m.width, 96 / m.height) : Math.min(96 / m.width, 96 / m.height); c.getContext("2d").drawImage(m, 48 - (m.width * s) / 2, f.druh === "plocha" ? 0 : 96 - m.height * s, m.width * s, m.height * s); });
  const moje = ++davka, zab = $$("[data-lf-znahled]"); if (!zab.length || !zdroj || !otevrene.has("vyrez")) return;
  for (const c of zab) {
    if (moje !== davka) return; const z = r.zabery[+c.dataset.lfZnahled]; if (!z) continue;
    try { for await (const f of zdroj.snimky([Math.min(p.delka - 0.1, O.casSNahradou(r, z.od + 0.05))], { width: 320 })) if (f) {
      const x = c.getContext("2d"); x.drawImage(f.canvas, 0, 0, 160, 90); const v = O.vyrezVCase(r, z.od + 0.05);
      if (v.rezim === "vyplnit") { const w = 160 * Math.min(1, (p.vyska * 9) / 16 / p.sirka), l = Math.max(0, Math.min(160 - w, v.x * 160 - w / 2)); x.fillStyle = "rgba(0,0,0,.6)"; x.fillRect(0, 0, l, 90); x.fillRect(l + w, 0, 160 - l - w, 90); }
    } } catch { /* náhled není nutný */ }
  }
}

// ------------------------------------------------------------- události --

let nahravka = null;
async function nahravej() {
  if (nahravka) { const b = await nahravka.zastav(); nahravka = null; return ulozHlas(b, "Vlastní nahrávka"); }
  try { nahravka = await A.nahravkaZMikrofonu(); toast("🔴 Nahrávám. Řekni: Sledujte Deník hokeje."); } catch (e) { toast(`Mikrofon nejde spustit: ${e.message}`, "chyba"); }
  obnovHlas();
}
async function ulozHlas(blob, nazev) {
  try {
    const surovy = await A.dekoduj(`lf-tmp-${Date.now()}`, async () => blob);
    // ticho na začátku a na konci pryč, ať výzva zazní hned a závěr se zbytečně neprodlužuje
    const d = surovy.getChannelData(0), sr = surovy.sampleRate; let a = 0, b = d.length - 1;
    while (a < b && Math.abs(d[a]) < 0.015) a++; while (b > a && Math.abs(d[b]) < 0.015) b--;
    if (b - a < sr * 0.3) throw new Error("v nahrávce není slyšet hlas");
    const wav = A.naWav(A.vyrizni(surovy, Math.max(0, a / sr - 0.06), Math.min(surovy.duration, b / sr + 0.15)));
    await J.uloz("nastaveni", { id: "zaverHlas", blob: wav, nazev, vytvoreno: Date.now() }); await nactiHlas();
    toast(`Voice-over uložený jako výchozí ✓ (${vychoziHlas.delka.toFixed(1)} s)`, "ok");
  } catch (e) { toast(`Nahrávku nejde použít: ${e.message}`, "chyba"); }
  obnovHlas();
}
function obnovHlas() { zneplatni(); if (krok === "upravit") { vykresliUpravy(); prehravac(kt).na(prehravac(kt).t); } else vykresli(); }
async function pridejHudbu(f) { p.hudba = { mediaId: await ulozMedia(f), nazev: f.name, hlasitost: 0.12 }; zneplatni(); uloz(); vykresli(); }
async function stredTvare(id) {
  const b = await nactiObraz(id, false).catch(() => null); if (!b) return 0.5;
  const k = Math.min(1, 640 / b.width), c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  const f = (await O.tvare(c))[0]; if (!f) return 0.5;
  const w = Math.min(1, (b.height * 9) / 16 / b.width); return w >= 1 ? 0.5 : +Math.max(0, Math.min(1, ((f.x0 + f.x1) / 2 - w / 2) / (1 - w))).toFixed(2);
}
async function vymenFoto(o, soubor, zdroj = {}) {
  await pracuj("📷 Připravuji fotku…", async () => {
    const mediaId = await ulozMedia(soubor); Object.assign(o, { mediaId, autor: "", licence: "vlastní", stranka: "", chyba: "", ram: null, rucne: false, druh: o.druh === "ramecek" ? "vyrez" : o.druh, ...zdroj });
    try { await pripravFoto(o); if (o.druh === "plocha") o.fokus = await stredTvare(mediaId); } catch (e) { console.warn(e); await bezVyrezu(o); }
  });
  zmeneno(kt, { cas: (osa(kt).slova.find((w) => w.id === o.slovo)?.od || 0) + 0.5 });
}
// Jiná skutečná fotka z Wikimedia Commons / Openverse (volné licence), vybírá člověk.
async function najdiFoto(jmeno) {
  const v = await window.DHAI.vyberFoto(jmeno ? `${jmeno} ice hockey` : ""); if (!v) return null;
  const c = document.createElement("canvas"); c.width = v.img.naturalWidth; c.height = v.img.naturalHeight; c.getContext("2d").drawImage(v.img, 0, 0);
  return { soubor: await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92)), zdroj: { autor: v.foto.autor, licence: v.foto.licence, stranka: v.foto.stranka } };
}
async function pridejFoto(f, slovo, jmeno, druh = "vyrez") {
  const r = p.reely[kt], mediaId = await ulozMedia(f), foto = { id: J.noveId("f"), slovo, druh, mediaId, jmeno, autor: "", licence: "vlastní", stranka: "", trvani: druh === "plocha" ? 2.4 : 1.7 };
  await pracuj("📷 Připravuji fotku…", async () => { try { await pripravFoto(foto); } catch (e) { console.warn(e); await bezVyrezu(foto); toast("Výřez se nepovedl, dávám celou fotku.", "info"); } if (foto.druh === "plocha") foto.fokus = await stredTvare(mediaId); r.fotky.push(foto); });
  otevri2("fotky"); zmeneno(kt, { cas: (osa(kt).slova.find((w) => w.id === slovo)?.od || 0) + 0.5 });
}
const parseCas = (t) => { const m = /^\s*(?:(\d+):)?(\d+):(\d{1,2}(?:[.,]\d+)?)\s*$/.exec(t); return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3].replace(",", ".") : NaN; };

const AKCE = {
  znovuPrepis: () => { if (Object.keys(p.reely).length && !confirm("Nový přepis smaže hotová reelska z tohohle videa. Pokračovat?")) return; Object.assign(p, { slova: [], prepsano: 0, vyber: null, reely: {}, bezTecek: false }); prepocti(); krok = "nahrat"; vykresli(); prepis(); },
  video: vyberVideo, prepis, hacky: najdiHacky, vytvor: vytvorOba, nahravej, exportOba: () => exportuj(["A", "B"]),
  bezHudby: () => { p.hudba = null; zneplatni(); uloz(); vykresli(); },
  nahrad: () => { const n = nahradVse($("#lfCo").value, $("#lfCim").value.trim()); vykresli(); toast(n ? `Nahrazeno ${n}×` : "Nic takového v přepisu není."); },
  aiOprav: async () => { await pracuj("✨ AI opravuje přepis…", async () => { const n = await J.opravPrepis(p.slova, stav); prepocti(); zneplatni(); await ulozHned(); toast(`Opraveno ${n} slov.`, "ok"); }); vykresli(); },
  aiPravopis: async () => {
    await pracuj("✨ AI kontroluje titulky…", async () => {
      const r = p.reely[kt], sl = osa(kt).slova.map((w) => ({ id: w.id, text: w.text })), pred = sl.map((w) => w.text);
      const n = await J.opravPrepis(sl, stav); sl.forEach((w, i) => { if (w.text !== pred[i]) r.texty[w.id] = w.text; });
      toast(n ? `Opraveno ${n} slov, zkontroluj je.` : "AI žádnou chybu nenašla.", "ok");
    });
    zmeneno(kt);
  },
  zvyrazni: () => { const z = p.reely[kt].zvyrazneni; if (z[vybrane]) delete z[vybrane]; else z[vybrane] = 1; zmeneno(kt); },
  zlom: () => { p.reely[kt].zlomy[vybrane] = !osa(kt).skupiny.some((g) => g.slova[0].id === vybrane); zmeneno(kt); },
  kartaSem: async () => {
    const o = osa(kt), i = o.slova.findIndex((w) => w.id === vybrane), w = o.slova[i], misto = w?.misto, c = { id: J.noveId("c"), typ: misto ? "mapa" : "cislo", slovo: vybrane, trvani: misto ? 3.6 : 2.6, titul: "", levy: "", pravy: "", mista: [], radky: misto ? [] : [{ popisek: J.holy(o.slova[i + 1]?.text), hodnota: J.cisla(w?.text || "")[0] || "" }], hlavni: 0 };
    if (misto) { const m = await GR.najdiMisto(misto.nazev); if (m) c.mista = [m]; await GR.nactiMapu().catch(() => null); }
    overKartu(c); p.reely[kt].karty.push(c); otevri2("karty"); zmeneno(kt, { cas: casKarty(c) }); toast("Grafika je níž v sekci Doplňková grafika.");
  },
  poslechHlas: () => { const z = A.prehraj(vychoziHlas.buffer); setTimeout(() => z.zastav(), vychoziHlas.delka * 1000 + 400); },
  smazHlas: async () => { await J.smaz("nastaveni", "zaverHlas"); vychoziHlas = null; obnovHlas(); },
  zrusit: () => { zrusit = true; stav("Ruším…"); },
};
async function klik(e) {
  const t = e.target.closest("button, a"); if (!t || !$("#lfKoren").contains(t)) return; const d = t.dataset;
  if (prace && d.lf !== "zrusit" && !d.lfHraj) return;
  if (d.lfKrok) { e.preventDefault(); if (t.disabled) return; krok = d.lfKrok; hlaska(""); vykresli(); window.scrollTo({ top: 0 }); return; }
  if (d.lf) return AKCE[d.lf]?.();
  if (d.lfOtevri) return otevri(d.lfOtevri);
  if (d.lfSmaz) { if (!confirm("Smazat projekt i s přepisem a úpravami? Video v počítači zůstane.")) return; await J.smaz("projekty", d.lfSmaz); if (p?.id === d.lfSmaz) zavriProjekt(); return vykresli(); }
  if (d.lfPoslech) { const v = $("#lfPoslech"), s = V[+d.lfPoslech]; v.currentTime = Math.max(0, s.od - 0.1); v.play().catch(() => {}); clearTimeout(v._t); v._t = setTimeout(() => v.pause(), (s.do - s.od + 0.3) * 1000); return; }
  if (d.lfVlastni) {
    const i = +d.lfVlastni, a = vetaSlova(p.vyber.A.useky[0].w0).i, b = vetaSlova(p.vyber.A.useky[0].w1).i, konec = J.nejlepsiKonec(V, i, { ...rozsah(), zakaz: (x) => x >= a && x <= b });
    if (konec == null) { toast("Od téhle věty nejde poskládat dost dlouhý reel, který se nepřekrývá s A.", "chyba"); return; }
    p.vyber.hacky.unshift({ slovo: V[i].slova[0].id, useky: naIds([[i, konec]]), kategorie: "vlastní výběr", skore: J.skoreVety(V[i]).skore, duvod: "Vybráno ručně z přepisu.", zdroj: "ručně" }); p.vybranyHacek = 0; uloz(); krok = "hacek"; return vykresli();
  }
  if (d.lfNaskok) return prehravac(kt).na(+d.lfNaskok + 0.6);
  if (d.lfHraj) return prehravac(d.lfHraj).hraj();
  if (d.lfUpravit) { kt = d.lfUpravit; vybrane = null; krok = "upravit"; vykresli(); return window.scrollTo({ top: 0 }); }
  if (d.lfKt) { kt = d.lfKt; vybrane = null; return vykresli(); }
  if (d.lfStyl) { p.styl = d.lfStyl; uloz(); delete vystupy.A; delete vystupy.B; await pracuj("✂️ Připravuji fotky pro nový styl…", nactiMedia); uloz(); return vykresli(); }
  if (d.lfBarva) { p.barva = d.lfBarva; uloz(); delete vystupy.A; delete vystupy.B; return vykresli(); }
  const r = p?.reely[kt];
  if (d.lfSlovo) { vybrane = +d.lfSlovo; vykresliUpravy(); prehravac(kt).na((osa(kt).slova.find((w) => w.id === vybrane)?.od || 0) + 0.12); return; }
  if (d.lfFnajdi) { const o2 = r.fotky[+d.lfFnajdi], n = await najdiFoto(o2.jmeno); if (n) await vymenFoto(o2, n.soubor, n.zdroj); return; }
  if (d.lfThumbSmaz) { p.nahledYT = null; zneplatni(); uloz(); return zmeneno(kt, { cas: osa(kt).konecReci + 1.5 }); }
  if (d.lfTitzpet) { if (d.lfTitzpet === "vse") { r.texty = {}; r.zlomy = {}; } else for (const id of d.lfTitzpet.split(",")) delete r.texty[id]; return zmeneno(kt); }
  if (d.lfFsmaz) { r.fotky.splice(+d.lfFsmaz, 1); return zmeneno(kt); }
  if (d.lfFskryt) { r.chybiFoto.splice(+d.lfFskryt, 1); return zmeneno(kt); }
  if (d.lfKsmaz) { r.karty.splice(+d.lfKsmaz, 1); return zmeneno(kt); }
  if (d.lfKrsmaz) { const [i, j] = d.lfKrsmaz.split(".").map(Number); r.karty[i].radky.splice(j, 1); overKartu(r.karty[i]); return zmeneno(kt); }
  if (d.lfKrpridej) { const c = r.karty[+d.lfKrpridej]; c.radky.push({ popisek: "", hodnota: "", hodnota2: "" }); return zmeneno(kt); }
  if (d.lfSmazusek) return prestrihni(kt, spojene(r.useky).filter((_, i) => i !== +d.lfSmazusek));
  if (d.lfExport) return exportuj([d.lfExport]);
  if (d.lfKopir) { try { await navigator.clipboard.writeText(popisek(d.lfKopir)); toast("Popisek zkopírovaný 📋", "ok"); } catch { toast("Kopírování nejde, označ text ručně.", "chyba"); } return; }
  if (d.lfSrt) return window.DHG.stahniBlob(new Blob([O.srt(osa(d.lfSrt))], { type: "text/plain" }), `${window.DHG.slug(p.reely[d.lfSrt].nazev)}.srt`);
  if (d.lfViral) { const x = vystupy[d.lfViral][0]; window.DHViral?.otestuj?.(new File([x.blob], x.jmeno, { type: "video/mp4" })); }
}
async function zmena(e) {
  const t = e.target, d = t.dataset, f = t.files?.[0];
  if (t.id === "lfVideo") { if (f) await prijmiVideo(f); t.value = ""; return; }
  if (!p) return;
  if (t.id === "lfSrt" && f) return prijmiSrt(f);
  if (t.id === "lfHudba" && f) return pridejHudbu(f);
  if (t.id === "lfHlasSoubor" && f) return ulozHlas(f, f.name);
  if (t.id === "lfFotky") { p.fotky = p.fotky || []; for (const x of t.files) p.fotky.push({ nazev: x.name.replace(/\.[a-z0-9]+$/i, ""), mediaId: await ulozMedia(x) }); uloz(); return vykresli(); }
  if (t.name === "lfHacek") { p.vybranyHacek = +t.value; uloz(); $$(".lf-hacek").forEach((x, i) => x.classList.toggle("on", i === p.vybranyHacek)); return; }
  if (d.lfEn) { p.reely[d.lfEn].nazev = t.value.trim(); return uloz(); }
  const r = p.reely[kt]; if (!r) return;
  if (d.lfOd != null || d.lfDo != null) { const u = spojene(r.useky), v = V[+t.value]; if (d.lfOd != null) u[+d.lfOd].w0 = v.slova[0].id; else u[+d.lfDo].w1 = v.slova[v.slova.length - 1].id; return prestrihni(kt, u); }
  if (t.id === "lfSlovoText") { r.texty[vybrane] = t.value.trim(); return zmeneno(kt); }
  if (d.lfTit) return prepisTitulek(r, d.lfTit.split(",").map(Number), t);
  if (t.id === "lfFotkyZap") { r.fotkyZap = t.checked; return zmeneno(kt); }
  if (t.id === "lfFotoZde" && f) { const o2 = osa(kt), cas = prehravac(kt).t, w = o2.slova.reduce((a, b) => (!a || Math.abs(b.od - cas) < Math.abs(a.od - cas) ? b : a), null); if (w) return pridejFoto(f, w.id, w.text.replace(/[.,!?]+$/, "")); }
  if (t.id === "lfThumb" && f) { const mediaId = await ulozMedia(f); try { await nactiObraz(mediaId, false); } catch { return toast("Tenhle obrázek nejde otevřít, zkus JPG nebo PNG.", "chyba"); } p.nahledYT = { mediaId, nazev: f.name }; zneplatni(); return zmeneno(kt, { cas: osa(kt).konecReci + 1.5 }); }
  if (t.id === "lfSfx") { r.sfxTitulky = t.checked; return zmeneno(kt); }
  if (t.id === "lfTitulky") { r.titulkyZap = t.checked; return zmeneno(kt); }
  if (t.id === "lfFotoSem" && f) return pridejFoto(f, vybrane, osa(kt).slova.find((w) => w.id === vybrane)?.text.replace(/[.,!?]+$/, "") || "Fotka");
  if (d.lfFchybi && f) { const [x] = r.chybiFoto.splice(+d.lfFchybi, 1); return pridejFoto(f, x.slovo, x.jmeno, x.typ === "klub" ? "logo" : "vyrez"); }
  if (d.lfFzmen && f) return vymenFoto(r.fotky[+d.lfFzmen], f);
  if (d.lfFdruh) { const o = r.fotky[+d.lfFdruh]; await pracuj("✂️ Připravuji fotku…", async () => { o.druh = t.value; o.rucne = true; try { await pripravFoto(o); } catch (e) { console.warn(e); await bezVyrezu(o); toast("Z téhle fotky čistý výřez nejde, dávám ji celou.", "info"); } }); return zmeneno(kt); }
  if (d.lfFtrv) { r.fotky[+d.lfFtrv].trvani = Math.max(0.8, Math.min(6, +t.value || 1.7)); return zmeneno(kt, { znovu: false }); }
  if (d.lfFfok) { r.fotky[+d.lfFfok].fokus = +t.value; return zmeneno(kt, { znovu: false }); }
  if (d.lfK) {
    const c = r.karty[+d.lfK], k = d.pole; c[k] = t.type === "checkbox" ? t.checked : k === "trvani" ? Math.max(1.5, Math.min(8, +t.value || 4)) : t.value.trim();
    if (k === "typ") { if (c.typ === "petka") c.radky = ["LK", "C", "PK", "LO", "PO", "B"].map((x) => ({ popisek: x, hodnota: "" })); else { c.radky = c.radky.filter((x) => !/^(LK|C|PK|LO|PO|B)$/.test(x.popisek)); if (!c.radky.length) c.radky = [{ popisek: "", hodnota: "" }]; if (c.typ === "cislo") c.radky.length = 1; } }
    if (c.typ === "mapa") { c.mista = c.mista || []; c.radky = []; await GR.nactiMapu().catch(() => null); } if (k === "typ") c.trvani = GR.VYCHOZI_TRVANI[c.typ]; overKartu(c); return zmeneno(kt, { cas: casKarty(c) });
  }
  if (d.lfKr) { const [i, j, k] = d.lfKr.split("."); r.karty[i].radky[j][k] = t.value.trim(); overKartu(r.karty[i]); return zmeneno(kt, { cas: casKarty(r.karty[i]) }); }
  if (d.lfKfoto && f) { const id = await ulozMedia(f); await nactiObraz(id, false); r.karty[+d.lfKfoto][d.pole] = id; return zmeneno(kt); }
  if (d.lfZrezim != null) { const z = r.zabery[+d.lfZrezim]; if (t.value) z.rucne = { ...(z.rucne || {}), rezim: t.value }; else delete z.rucne; return zmeneno(kt, { cas: casZaberu(r, z) }); }
  if (d.lfZnahrada != null) { const z = r.zabery[+d.lfZnahrada], c = parseCas(t.value); if (!t.value.trim()) { z.bezNahrady = true; } else if (Number.isFinite(c) && c < p.delka - 1) { await pracuj("Připravuji náhradní záběr…", async () => { const [n] = await O.analyzujZabery(zdroj, c, c + (z.do - z.od), stav); z.nahrada = c; z.bezNahrady = false; delete z.nahradaDo; delete z.rychlost; if (n) z.auto = { ...n.auto, draha: n.auto.draha.map(([a, b]) => [a + z.od - c, b]) }; }); } else toast("Čas napiš jako 3:25.", "chyba"); return zmeneno(kt, { cas: casZaberu(r, z) }); }
  if (t.id === "lfZHlas") { r.zaver.hlas = t.checked; return zmeneno(kt, { zvuk: true }); }
  if (t.id === "lfZDelka") { r.zaver.delka = +t.value; return zmeneno(kt, { zvuk: true, cas: osa(kt).konecReci + 0.6 }); }
  if (t.id === "lfHook") { r.hook = { ...(r.hook || {}), text: t.value.trim() }; return zmeneno(kt, { cas: 0.7 }); }
  if (t.id === "lfHookZap") { r.hook = { text: "", ...(r.hook || {}), vypnuto: !t.checked }; return zmeneno(kt, { cas: 0.7 }); }
  if (t.id === "lfPohyb") { r.pohyb = t.checked; return zmeneno(kt); }
  if (t.id === "lfZHacek" || t.id === "lfZ3") { r.zaver[t.id === "lfZ3" ? "text3" : "hacek"] = t.value.trim(); return zmeneno(kt, { cas: osa(kt).konecReci + 1.4 }); }
  if (d.lfKmisto) { const [i, j] = d.lfKmisto.split(".").map(Number), c = r.karty[i], m = [...(c.mista || [])]; if (!t.value.trim()) m.splice(j, 1); else { const q = await GR.najdiMisto(t.value.trim()); if (!q) return toast(`„${esc(t.value)}“ jsem na mapě nenašel. Zkus celý název města.`, "chyba"); m[j] = { ...q, rucne: true }; } c.mista = m.filter(Boolean); await GR.nactiMapu(); overKartu(c); return zmeneno(kt, { cas: casKarty(c) }); }
  if (t.id === "lfZ1" || t.id === "lfZ2") { r.zaver[t.id === "lfZ1" ? "text1" : "text2"] = t.value.trim(); return zmeneno(kt, { cas: osa(kt).konecReci + 0.6 }); }
  if (t.id === "lfHlasitost") { p.hudba.hlasitost = +t.value; uloz(); return zneplatni(); }
  if (t.id === "lfRNazev") { r.nazev = t.value.trim(); return uloz(); }
  if (t.id === "lfRPopisek") { r.popisek = t.value.trim(); return uloz(); }
  if (t.id === "lfRTagy") { r.hashtagy = t.value.split(/\s+/).filter(Boolean); return uloz(); }
}
const casKarty = (c) => { const o = osa(kt), w = o.slova.find((x) => x.id === c.slovo); return Math.min(o.konecReci - 0.05, (w?.od || 0) + c.trvani * 0.85); };
const casZaberu = (r, z) => { const o = osa(kt), u = o.useky.find((x) => z.od < x.do && z.do > x.od) || o.useky[o.useky.length - 1]; return Math.max(0, Math.max(z.od, u.od) - u.od + u.t0 + 0.05); };

function init() {
  const sek = $("#zalozkaReels"), kor = $("#lfKoren"); if (!sek || !kor) return;
  const prepni = (rezim) => { const lf = rezim === "longform"; sek.classList.toggle("lf-on", rezim !== "novy"); kor.hidden = !lf; $("#voKoren").hidden = rezim !== "voiceover"; $$("[data-lf-rezim]").forEach((b) => { b.classList.toggle("on", b.dataset.lfRezim === rezim); b.setAttribute("aria-pressed", String(b.dataset.lfRezim === rezim)); }); document.dispatchEvent(new CustomEvent("dh:reels-rezim", { detail: rezim })); if (lf) { vykresli(); if (!vychoziHlas) nactiHlas().then(() => { if (p) { zneplatni(); vykresli(); } }); } else for (const h of Object.values(prehravace)) h.zastav(); };
  $$("[data-lf-rezim]").forEach((b) => b.addEventListener("click", () => prepni(b.dataset.lfRezim)));
  kor.addEventListener("click", klik);
  kor.addEventListener("change", (e) => { zmena(e).catch((x) => { console.error(x); hlaska(`⛔ ${x.message}`, "chyba"); }); });
  kor.addEventListener("input", (e) => {
    const d = e.target.dataset;
    if (d.lfPosuv) prehravac(d.lfPosuv).na(+e.target.value);
    if (d.lfZx) { const r = p.reely[kt], z = r.zabery[+d.lfZx]; z.rucne = { ...(z.rucne || {}), rezim: "vyplnit", x: +e.target.value }; delete vystupy[kt]; uloz(); prehravac(kt).na(casZaberu(r, z)); }
  });
  kor.addEventListener("focusout", (e) => { const i = e.target.dataset?.lfVeta; if (i != null) { upravVetu(+i, e.target.textContent); const n = V.length; if ($$("[data-lf-veta]").length !== n) vykresli(); } });
  kor.addEventListener("focusin", (e) => { if (e.target.dataset?.lfTit && !prace) prehravac(kt).na(Math.max(0, +e.target.dataset.od) + 0.6); });
  kor.addEventListener("keydown", (e) => { if (e.target.dataset?.lfTit && e.key === "Enter") { e.preventDefault(); e.target.blur(); } if (e.target.dataset?.lfVeta != null && e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
  kor.addEventListener("toggle", (e) => { const s = e.target.dataset?.lfSekce; if (!s) return; if (e.target.open) { otevrene.add(s); if (s === "vyrez") nahledyZaberu(p.reely[kt]); } else otevrene.delete(s); }, true);
  kor.addEventListener("dragover", (e) => { if (e.target.closest("#lfDrop")) { e.preventDefault(); $("#lfDrop").classList.add("drop"); } });
  kor.addEventListener("dragleave", (e) => e.target.closest("#lfDrop")?.classList.remove("drop"));
  kor.addEventListener("drop", async (e) => { if (!e.target.closest("#lfDrop")) return; e.preventDefault(); const it = e.dataTransfer.items?.[0], f = e.dataTransfer.files[0]; const h = await it?.getAsFileSystemHandle?.().catch(() => null); if (f && !prace) prijmiVideo(f, h?.kind === "file" ? h : null); });
  window.addEventListener("beforeunload", (e) => { if (prace) e.preventDefault(); });
  document.addEventListener("dh:zalozka", (e) => { if (e.detail !== "reels") for (const h of Object.values(prehravace)) h.zastav(); });
}
window.DHLongform = { zvyraznena, rozdelText, bustaZMasky, otevri, media: mediaReelu, get projekt() { return p; }, get zdroj() { return zdroj; } };
init();
})();
