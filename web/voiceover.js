// Z VOICEOVERU – vybrat nahrávku → odpověď → záběry → náhled → export.
// Titulky, SFX, míchání a export jsou stejné funkce jako u longformu (DHLongformObraz). Tady se jen místo jednoho
// dlouhého videa podá „skládaný zdroj“: zvuk = voiceover, obraz = střih z víc klipů.
(() => {
"use strict";

const V = window.DHVoiceoverJadro, J = window.DHLongformJadro, O = window.DHLongformObraz, A = window.DHReelsHlas, R = window.DHReelsRender, U = window.DHReelsUloziste, Z = window.DHReelsZabery;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const toast = (t, d = "info") => window.DHToast?.(t, d);
const KROKY = [["hlas", "Voiceover"], ["odpoved", "Odpověď"], ["zabery", "Záběry"], ["nahled", "Náhled"], ["export", "Export"]];
const W = 1080, H = 1920;

const prazdny = () => ({ id: "voiceover-projekt", nahravka: null, odpoved: "", vybrane: [], prirazene: [], rucni: [], rezim: null, podklad: null, pauza: 4, sfx: true, schvaleno: false, nalezy: [], aiKontrola: "", exportovano: false });
let p = prazdny(), knihovna = { id: "voiceover-klipy", klipy: {} }, historie = [], krok = "hlas", hlasy = {}, moje = [], navrhy = null, prace = null, zrusit = false, vymena = null, vystup = null, nacteno = null, hraje = null;
const zdroje = new Map(), miniatury = new Map(); // klip → { zdroj } nebo { img }, záběr → obrázek

// ------------------------------------------------------------- ukládání --
// Knihovna klipů, rozpracované video i historie jsou ve stejné databázi jako longform, soubory ve stejném úložišti jako Reels.
let casovac = null;
const uloz = () => { clearTimeout(casovac); casovac = setTimeout(() => J.uloz("nastaveni", p).catch((e) => toast(`Uložení selhalo: ${esc(e.message)}`, "chyba")), 400); };
const ulozKlipy = () => J.uloz("nastaveni", knihovna);
async function nacti() {
  const [a, b, c] = await Promise.all(["voiceover-projekt", "voiceover-klipy", "voiceover-historie"].map((id) => J.nacti("nastaveni", id).catch(() => null)));
  if (a) p = { ...prazdny(), ...a }; if (b) knihovna = b; historie = c?.polozky || [];
  await Promise.all(V.NAHRAVKY.map(nactiNahravku));
  // vlastní záběry z projektů v Reels: jen klipy, které jde rovnou použít
  const projekty = await U.vsechny("projekty").catch(() => []), videno = new Set(Object.values(knihovna.klipy).map((k) => k.vysledekId || k.souborId || k.url));
  moje = projekty.flatMap((x) => Object.values(x.klipy || {})).filter((k) => { const klic = k.vysledekId || k.souborId || k.url; if (!klic || videno.has(klic) || !["video", "foto"].includes(k.typ) || k.licence?.stav === "chranena") return false; videno.add(klic); return true; });
}
async function nactiNahravku(n) {
  try {
    const blob = n.soubor ? await fetch(`brand/${n.soubor}`).then((r) => { if (!r.ok) throw new Error("soubor chybí"); return r.blob(); }) : (await J.nacti("nastaveni", `voiceover-nahravka-${n.id}`))?.blob;
    if (!blob) throw new Error("není nahraná"); A.zapomen?.(`vo-${n.id}`);
    const buffer = await A.dekoduj(`vo-${n.id}`, async () => blob); hlasy[n.id] = { buffer, vada: V.vadaNahravky(n, buffer.duration) };
  } catch { hlasy[n.id] = { buffer: null, vada: "Chybí nahrávka" }; }
}

// ------------------------------------------------------- skládaný zdroj --
const nahravka = () => V.nahravka(p.nahravka), pauza = () => (nahravka()?.pauzaV ? p.pauza : 0);
const vsechnyKlipy = () => [...Object.values(knihovna.klipy), ...moje];
const klip = (id) => knihovna.klipy[id], zabery = () => p.vybrane.flatMap((id) => klip(id)?.zabery || []), zaber = (id) => zabery().find((z) => z.id === id);
// Dva způsoby: střídat záběry, nebo jedno video (fotka) pod celým voiceoverem. Když je vybrané jediné, je to rovnou podklad.
const ANALYZA = 2; // 2 = výřez vždy na celou výšku; starší uložené záběry se projdou znovu
const rezim = () => p.rezim || (p.vybrane.length === 1 ? "podklad" : "strih"), jePodklad = () => rezim() === "podklad";
function zaberPodkladu() { // null = ještě není připravený
  const b = p.podklad, k = b && p.vybrane.includes(b.klip) && klip(b.klip); if (!k || b.verze !== ANALYZA) return null;
  if (b.foto) return { ...b.foto, id: `podklad:${b.klip}`, podklad: true }; const u = V.podklad(b.delka, b.od, celkem()); if (b.pokryto[0] > u.od + 0.01 || b.pokryto[1] < u.do - 0.1) return null;
  return { ...u, id: `podklad:${b.klip}:${u.od}`, klip: b.klip, scena: b.klip, podklad: true, zabery: b.zabery, napis: b.zabery.some((z) => (z.napis || z.vyzva) && z.do > u.od && z.od < u.do) };
}
// jeden snímek každé 3 s: pro miniaturu a kontrolu, že v obraze není odpověď
const vzorkyPodkladu = () => { const z = zaberPodkladu(); return !z ? [] : z.foto ? [z] : Array.from({ length: Math.max(1, Math.min(6, Math.floor((z.do - z.od) / 3))) }, (_, i) => ({ ...z, id: `${z.id}@${i}`, od: +(z.od + i * 3).toFixed(2), do: z.do, smycka: 0, vReelu: i * 3 })); };
const kUkazce = () => (jePodklad() ? vzorkyPodkladu() : p.prirazene.map((id) => id && zaber(id)).filter(Boolean));
const celkem = () => hlasy[p.nahravka].buffer.duration + pauza();
const sloty = () => (jePodklad() ? [{ od: 0, do: celkem(), zaber: zaberPodkladu() }] : slotyStrihu());
const slotyStrihu = () => V.planStrihu(V.zacatkyVet(nahravka(), pauza()), celkem()).map((s, i) => ({ ...s, zaber: zaber(p.prirazene[i]) || null }));
const slotV = (s, t) => s.find((x) => t < x.do) || s.at(-1);
const casVKlipu = (s, t) => (s.zaber.podklad && !s.zaber.foto ? V.casPodkladu(s.zaber, t - s.od) : Math.min(s.zaber.do - 0.02, s.zaber.od + Math.max(0, t - s.od)));

async function otevriKlip(id) {
  if (zdroje.has(id)) return zdroje.get(id); const k = klip(id); if (!k) throw new Error("Klip v knihovně chybí, vyber ho znovu.");
  const blob = k.souborId ? await U.souborBlob(k.souborId) : await fetch(k.url).then((r) => { if (!r.ok) throw new Error(`Záběr „${k.nazev}“ se nepodařilo stáhnout (${r.status}).`); return r.blob(); });
  const url = URL.createObjectURL(blob), z = k.typ === "foto" ? { url, img: await createImageBitmap(blob) } : { url, zdroj: await J.Zdroj.otevri(new File([blob], k.nazev || "klip", { type: blob.type }), { bezZvuku: true }) };
  zdroje.set(id, z); return z;
}
const platno = () => Object.assign(document.createElement("canvas"), { width: W, height: H });
// Jeden snímek 9:16 z klipu: výřez podle hráčů stejný jako u longformu, fotka se pomalu přibližuje.
function kresliKlip(ctx, s, el, t) {
  if (!el) return; const z = s.zaber;
  if (z.foto) { const k = (t - s.od) / Math.max(0.1, s.do - s.od), x = z.x ?? 0.5; ctx.drawImage(el, ...O.vypln(el, x, 0.35, 1.02 + 0.07 * k), 0, 0, W, H); return; }
  O.kresliZaber(ctx, el, O.vyrezVCase({ zabery: z.zabery || [z] }, casVKlipu(s, t)));
}
class Skladany {
  constructor(hlas, n, pauzaS, slotyS) { Object.assign(this, { hlas, n, pauzaS, sloty: slotyS, delka: hlas.duration + pauzaS, sirka: W, vyska: H }); }
  // voiceover s případnou pauzou; původní zvuk klipů se vůbec nečte
  async zvuk(od, doCas) {
    const h = this.hlas, sr = h.sampleRate, out = new AudioBuffer({ length: Math.max(1, Math.round((doCas - od) * sr)), numberOfChannels: h.numberOfChannels, sampleRate: sr }), rez = Math.round((this.pauzaS ? this.n.pauzaV : this.delka) * sr), dira = Math.round(this.pauzaS * sr), o = Math.round(od * sr);
    for (let c = 0; c < h.numberOfChannels; c++) { const a = h.getChannelData(c), b = out.getChannelData(c); for (let i = 0; i < b.length; i++) { const t = i + o; b[i] = t < rez ? a[t] || 0 : t < rez + dira ? 0 : a[t - dira] || 0; } }
    return out;
  }
  async* snimky(casy) {
    const c = platno(), ctx = c.getContext("2d", { alpha: false });
    for (let a = 0; a < casy.length;) {
      const s = slotV(this.sloty, casy[a]); let b = a; while (b < casy.length && slotV(this.sloty, casy[b]) === s && (b === a || !s.zaber.smycka || casVKlipu(s, casy[b]) >= casVKlipu(s, casy[b - 1]))) b++; // u opakovaného videa se na začátku smyčky čte znovu
      const davka = casy.slice(a, b), k = await otevriKlip(s.zaber.klip); let i = 0, posl = null;
      if (k.img) for (const t of davka) { kresliKlip(ctx, s, k.img, t); yield { canvas: c }; }
      else for await (const f of k.zdroj.snimky(davka.map((t) => casVKlipu(s, t)))) { if (f) posl = f; if (posl) kresliKlip(ctx, s, posl.canvas, davka[i]); i++; yield { canvas: c }; }
      a = b;
    }
  }
}
// Projekt a reel ve tvaru, který znají funkce longformu: jeden úsek přes celou nahrávku, bez závěru s odkazem na YouTube.
function sestava() {
  const n = nahravka(), slova = V.slova(n, pauza()), D = celkem(), s = sloty();
  const projekt = { styl: "podcast", barva: "cervena", slova, delka: D, nazev: n.nazev };
  const reel = { useky: [{ w0: slova[0].id, w1: slova.at(-1).id, od: 0, do: D }], texty: {}, zlomy: V.zlomy(n), zvyrazneni: window.DHLongform.zvyraznena(slova), fotky: [], karty: [], zabery: [], strihy: jePodklad() ? V.zacatkyVet(n, pauza()) : s.map((x) => x.od), bezZaveru: true, zaver: { hlas: false }, sfxTitulky: p.sfx };
  return { projekt, reel, sloty: s, zdroj: new Skladany(hlasy[p.nahravka].buffer, n, pauza(), s), osa: O.osaReelu(projekt, reel, 0) };
}

// ------------------------------------------------------------------ práce --
async function pracuj(nazev, fn) {
  if (prace) { toast(`Počkej, ještě běží: ${esc(prace)}`); return null; }
  prace = nazev; zrusit = false; hlaska(""); stav(nazev); $("#voKoren").classList.add("lf-pracuje");
  try { return await fn(); } catch (e) { if (/zrušen/i.test(e.message)) toast("Zrušeno."); else { console.error(e); hlaska(e.message, "chyba"); } return null; }
  finally { prace = null; $("#voKoren").classList.remove("lf-pracuje"); $("#voPrace").hidden = true; }
}
function stav(text, cast = null) { $("#voPrace").hidden = false; $("#voPraceText").textContent = text; const b = $("#voPracePruh"); if (cast == null) b.removeAttribute("value"); else b.value = cast; if (zrusit) throw new Error("Práce zrušena."); }
function hlaska(text, druh = "") { const e = $("#voHlaska"); e.textContent = text; e.className = `zprava ${druh}`; e.hidden = !text; }
function zmena({ prirad = false } = {}) { p.schvaleno = false; p.exportovano = false; if (vystup) { URL.revokeObjectURL(vystup.url); vystup = null; } if (prirad && p.nahravka && hlasy[p.nahravka]?.buffer) p.prirazene = V.prirad(slotyStrihu(), zabery(), p.prirazene); prehravac.zneplatni(); uloz(); }

// ----------------------------------------------------------------- záběry --
// Z dlouhého videa stačí šest vzorků po 7 s rozložených po celé délce, krátké se projde celé.
function vzorky(delka) { if (delka <= 45) return [[0, delka]]; return Array.from({ length: 6 }, (_, i) => { const a = delka * (0.06 + 0.15 * i); return [+a.toFixed(2), +Math.min(delka, a + 7).toFixed(2)]; }); }
async function analyzuj(id) {
  const k = klip(id); if (k.zabery?.length && k.analyza === ANALYZA) return; const o = await otevriKlip(id); k.analyza = ANALYZA;
  if (o.img) { const m = Math.min(1, 640 / Math.max(o.img.width, o.img.height)), c = Object.assign(document.createElement("canvas"), { width: Math.round(o.img.width * m), height: Math.round(o.img.height * m) }); c.getContext("2d").drawImage(o.img, 0, 0, c.width, c.height); const f = (await O.tvare(c).catch(() => []))[0]; k.zabery = [{ x: f ? +((f.x0 + f.x1) / 2).toFixed(3) : 0.5, id: `${id}:0:0`, klip: id, scena: `${id}:0`, od: 0, do: 60, foto: true, sila: 45, napis: false }]; return; }
  k.delka = o.zdroj.delka; const nalez = [], v = vzorky(o.zdroj.delka);
  for (const [i, [a, b]] of v.entries()) nalez.push(...await O.analyzujZabery(o.zdroj, a, b, (t, c) => stav(`${k.nazev}: hledám hráče v záběrech`, c == null ? null : (i + c) / v.length)));
  k.zabery = nalez.flatMap((z, i) => V.kousky(id, z, i));
}
async function pripravPodklad() {
  const id = p.vybrane.includes(p.podklad?.klip) ? p.podklad.klip : p.vybrane.find((x) => klip(x)?.typ !== "foto") || p.vybrane[0], k = klip(id), o = await otevriKlip(id), od = p.podklad?.klip === id ? p.podklad.od : 0;
  if (o.img) { await analyzuj(id); p.podklad = { klip: id, od: 0, verze: ANALYZA, foto: k.zabery[0] }; return; }
  k.delka = o.zdroj.delka; if (k.delka < 1) throw new Error("Tohle video je kratší než vteřina. Vyber delší."); p.podklad = { ...(p.podklad?.klip === id ? p.podklad : {}), klip: id, od, delka: k.delka }; if (zaberPodkladu()) return;
  const u = V.podklad(k.delka, od, celkem()), z = await O.analyzujZabery(o.zdroj, u.od, u.do, (t, c) => stav(`${k.nazev}: hledám hráče v obraze`, c)); p.podklad = { klip: id, od: u.od, delka: k.delka, verze: ANALYZA, pokryto: [u.od, u.do], zabery: z.map(({ od: a, do: b, auto, napis, vyzva, pruhy }) => ({ od: a, do: b, auto, napis, vyzva, pruhy })) };
}
// podklad se po každé změně (video, začátek, pauza) dopočítá a náhled se překreslí
async function obnovPodklad(cas = 0) {
  const ok = await pracuj("Připravuji video pod celý voiceover", async () => { await pripravPodklad(); await ulozKlipy(); zmena(); await miniaturyZaberu(vzorkyPodkladu()); return true; }); prehravac.t = cas; if (!ok) krok = "zabery"; vykresli(); if (ok) kontrolaAI();
}
async function sestav() {
  if (jePodklad()) { krok = "nahled"; vymena = null; return obnovPodklad(); }
  const ok = await pracuj("Procházím vybraná videa", async () => {
    for (const [i, id] of p.vybrane.entries()) { stav(`Otevírám video ${i + 1} z ${p.vybrane.length}`); await analyzuj(id); }
    await ulozKlipy(); p.prirazene = p.prirazene.map((id) => (p.rucni.includes(id) ? id : null)); zmena({ prirad: true }); if (!p.prirazene.some(Boolean)) throw new Error(`Ve vybraných videích není ani jeden nepřerušený záběr dlouhý aspoň ${V.MIN_ZABER.toLocaleString("cs-CZ")} s. Vyber jiné video.`);
    await miniaturyZaberu(kUkazce()); return true;
  });
  if (!ok) return vykresli(); krok = "nahled"; vykresli(); kontrolaAI();
}
async function miniaturyZaberu(seznam) {
  const c = platno(), ctx = c.getContext("2d", { alpha: false }), m = Object.assign(document.createElement("canvas"), { width: 360, height: 640 });
  for (const z of seznam) { const id = z.id; if (miniatury.has(id)) continue; const k = await otevriKlip(z.klip), s = { od: 0, do: 1.5, zaber: { ...z, smycka: 0 } }, uvnitr = Math.min(0.7, (z.do - z.od) / 2); let el = k.img; if (!el) for await (const f of k.zdroj.snimky([z.od + uvnitr])) el = f?.canvas; if (!el) continue; kresliKlip(ctx, s, el, uvnitr); m.getContext("2d").drawImage(c, 0, 0, 360, 640); miniatury.set(id, m.toDataURL("image/jpeg", 0.8)); }
}
async function pridejVlastni(soubory) {
  await pracuj("Ukládám záběry do prohlížeče", async () => { await U.pozadejTrvaleUloziste?.(); for (const f of soubory) { stav(`Ukládám ${f.name}`); const k = await Z.importujSoubor(knihovna, f); k.licence = { ...k.licence, nazev: "vlastní soubor" }; if (!p.vybrane.includes(k.id)) p.vybrane.push(k.id); } await ulozKlipy(); zmena(); });
  vykresli();
}
const zKonkretnich = (v) => v.lze?.pouzit && (v.lze.stahnout === true || (v.licence?.stav === "cc-yt" && Z.ghToken()));
// Nejdřív vlastní záběry podle názvu, pak stejné zdroje jako v Reels. Nabídne se pět nejlepších.
async function hledej() {
  await pracuj("Prohledávám tvoje záběry", async () => {
    const vlastni = vsechnyKlipy().map((k) => ({ klip: k, shoda: V.shodaNazvu(k.nazev, p.odpoved) })).filter((x) => x.shoda >= 0.5).sort((a, b) => b.shoda - a.shoda).map((x) => ({ ...x, moje: true }));
    const skupiny = [], chyby = new Set(); let nejde = 0; const jmena = V.odpovedi(p.odpoved).slice(0, 5);
    if (vlastni.length < 5) for (const [i, o] of jmena.entries()) {
      stav(`Hledám videa: ${o}`, i / jmena.length); const scena = { zaber: `${o} hockey`, text: o, dotazy: { en: `${o} ${nahravka().hledani}`, cs: `${o} hokej` } };
      const r = await Z.hledejProScenu({ tema: o, klipy: {} }, scena, ["en", "cs"]); r.chyby.forEach((x) => chyby.add(x.split(":")[0])); const jde = r.vysledky.filter(zKonkretnich); nejde += r.vysledky.length - jde.length;
      skupiny.push(jde.map((v) => ({ v, shoda: V.shodaNazvu(v.nazev, o) })).sort((a, b) => (b.shoda >= 0.5) - (a.shoda >= 0.5) || (b.v.typ !== "foto") - (a.v.typ !== "foto") || b.v.relevance - a.v.relevance));
    }
    const cizi = []; for (let i = 0; skupiny.some((s) => s[i]); i++) for (const s of skupiny) if (s[i] && !cizi.some((x) => x.v.id === s[i].v.id)) cizi.push(s[i]); // od každého jména střídavě
    navrhy = { vse: [...vlastni, ...cizi], ukaz: 5, nejde, chyby: [...chyby] };
  });
  vykresli();
}
async function vyberKlip(k) { // klip z Reels se přidá do knihovny odkazem na stejný soubor, nic se nekopíruje
  if (p.vybrane.includes(k.id)) p.vybrane = p.vybrane.filter((x) => x !== k.id); else { if (!knihovna.klipy[k.id]) { knihovna.klipy[k.id] = { ...structuredClone(k), zabery: null }; moje = moje.filter((x) => x.id !== k.id); await ulozKlipy(); } p.vybrane.push(k.id); }
  zmena(); vykresli();
}
async function vyberNavrh(i) {
  const n = navrhy.vse[i]; if (n.klip) return vyberKlip(n.klip); const hotovy = Object.values(knihovna.klipy).find((k) => k.vysledekId === n.v.id); if (hotovy) return vyberKlip(hotovy);
  const k = await pracuj("Načítám video", async () => { const x = n.v.lze.stahnout === true ? await Z.pridejZVysledku(knihovna, n.v) : await Z.nactiCCzYouTube(knihovna, n.v, { onStav: (t) => stav(String(t).replace(/<[^>]+>/g, "")) }); await ulozKlipy(); return x; });
  if (k?.id) { p.vybrane.push(k.id); zmena(); } vykresli();
}

// ------------------------------------------------------ kontrola odpovědi --
// Nápis v obraze pozná analýza sama. S AI klíčem se navíc přečte text na každém záběru (dres, jmenovka, popisek).
async function kontrolaAI() {
  if (!window.DHAI?.maKlic()) { p.aiKontrola = ""; return; } const vz = kUkazce().filter((z) => miniatury.has(z.id)), ids = vz.map((z) => z.id), klic = JSON.stringify([ids, p.odpoved]); if (p.aiKontrola === klic) return;
  p.aiKontrola = "běží"; vykresliKontrolu();
  try {
    const r = await window.DHAI.gemini({ system: "Kontroluješ záběry do hokejové hádanky. Hlásíš jen text, který na obrázku opravdu přečteš. Nic nehádej.", teplota: 0, obrazky: ids.map((id) => ({ mime: "image/jpeg", data: miniatury.get(id).split(",")[1] })),
      zadani: `Správná odpověď: ${p.odpoved}\nObrázky jsou záběry 1 až ${ids.length}. Najdi ty, kde je čitelná odpověď nebo její část: jméno hráče (i na zádech dresu), název týmu nebo města, popisek či jmenovka. Samotný znak klubu bez textu nehlas.`,
      schema: { type: "object", properties: { nalezy: { type: "array", items: { type: "object", properties: { zaber: { type: "integer" }, text: { type: "string" } }, required: ["zaber", "text"] } } }, required: ["nalezy"] } });
    if (JSON.stringify([kUkazce().filter((z) => miniatury.has(z.id)).map((z) => z.id), p.odpoved]) !== klic) return; p.nalezy = (r.nalezy || []).filter((x) => ids[x.zaber - 1]).map((x) => ({ id: ids[x.zaber - 1], text: x.text, cas: vz[x.zaber - 1].vReelu })); p.aiKontrola = klic; uloz();
  } catch (e) { p.aiKontrola = `chyba:${e.message}`; }
  vykresliKontrolu();
}
function kontrola() {
  if (jePodklad()) {
    const z = zaberPodkladu(), out = []; if (!z) return [["chyba", "Video pod voiceover ještě není připravené. Klikni na něj znovu."]];
    if (z.smycka) out.push(["info", `Video má ${sek(z.smycka)}, voiceover ${sek(celkem())}. Video se proto zopakuje od začátku.`]);
    for (const n of p.nalezy) if (vzorkyPodkladu().some((x) => x.id === n.id)) out.push(["varovani", `Ve videu je vidět odpověď: „${n.text}“${n.cas ? ` (kolem ${sek(n.cas)})` : ""}. Posuň začátek, nebo vyber jiné.`]);
    if (z.napis && !p.nalezy.length) out.push(["varovani", "Ve videu je nápis. Zkontroluj, že neprozrazuje odpověď."]); out.push(...spolecne(z, "každé třetí vteřiny videa")); return out;
  }
  const s = sloty(), out = [], prazdne = s.filter((x) => !x.zaber).length, opak = V.opakovaneSceny(p.prirazene, zabery()), prvni = s[0].zaber, cisla = (v) => v.map((i) => i + 1).join(", ");
  if (prazdne) out.push(["chyba", `Chybí záběrů: ${prazdne}. Přidej další video, stejný záběr dvakrát nepoužiju.`]);
  if (opak.length) out.push(["varovani", `Záběr ${cisla(opak)} je z téhož nepřerušeného záběru jako některý předchozí. Přidej další video, nebo ho vyměň.`]);
  for (const n of p.nalezy) { const i = p.prirazene.indexOf(n.id); if (i >= 0) out.push(["varovani", `V záběru ${i + 1} je vidět odpověď: „${n.text}“. Vyměň ho.`]); }
  const napisy = s.flatMap((x, i) => (x.zaber?.napis && !p.nalezy.some((n) => n.id === x.zaber.id) ? [i] : [])); if (napisy.length) out.push(["varovani", `V záběru ${cisla(napisy)} je nápis. Zkontroluj, že neprozrazuje odpověď.`]);
  out.push(...spolecne(prvni, "každého záběru")); return out;
}
function spolecne(prvni, ceho) {
  const out = V.opakovani(historie, { odpoved: p.odpoved, prvni: prvni && { klic: V.klicKlipu(klip(prvni.klip)), od: prvni.od, foto: prvni.foto } }).map((t) => ["varovani", t]);
  out.push(["info", p.aiKontrola === "běží" ? "AI čte texty v záběrech." : p.aiKontrola.startsWith("chyba:") ? `AI kontrola se nepovedla (${p.aiKontrola.slice(6)}). Projdi záběry očima.` : p.aiKontrola ? `AI přečetla jeden snímek z ${ceho}. Zbytek projdi očima.` : "Bez AI klíče poznám jen nápisy vložené do videa. Jména na dresech projdi očima."]);
  return out;
}

// -------------------------------------------------------------- přehrávač --
const prehravac = {
  t: 0, video: new Map(), mezi: null,
  zneplatni() { this.zastav(); this.s = null; this.mix = null; for (const v of this.video.values()) { v.removeAttribute("src"); v.load(); } this.video.clear(); },
  async priprav() {
    if (this.s) return this.s; const s = sestava(); this.mezi = this.mezi || platno(); await O.nactiPisma(); await window.DHTitulky?.pripravTexty([s.osa.slova.map((w) => w.text).join(" ")]);
    await Promise.all(s.sloty.map(async (x, i) => { if (!x.zaber) return; const k = await otevriKlip(x.zaber.klip); if (k.img) return; const v = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", src: k.url }); this.video.set(i, v); await new Promise((ok) => { v.addEventListener("loadedmetadata", ok, { once: true }); setTimeout(ok, 6000); }); await R.seekTo(v, x.zaber.od); }));
    this.s = s; return s;
  },
  kresli(t) {
    const c = $("#voPlatno"), s = this.s; if (!c || !s) return; const x = slotV(s.sloty, t), i = s.sloty.indexOf(x), m = this.mezi.getContext("2d", { alpha: false }), v = this.video.get(i); let el = null;
    if (x.zaber) { const k = zdroje.get(x.zaber.klip), zdr = k?.img || (v?.readyState >= 2 ? v : null); if (zdr) kresliKlip(m, x, zdr, t); el = this.mezi; } else { m.fillStyle = "#1a1a1a"; m.fillRect(0, 0, W, H); el = this.mezi; }
    O.kresliSnimek(c.getContext("2d"), s.projekt, s.reel, s.osa, t, el, new Map()); const p2 = $("#voPosuv"); p2.max = s.osa.celkem; p2.value = t; $("#voCas").textContent = `${t.toFixed(1)} / ${s.osa.celkem.toFixed(1)} s`; $$("[data-vo-slot]").forEach((e) => e.classList.toggle("on", +e.dataset.voSlot === i));
  },
  async na(t) { this.zastav(); const cil = (this.t = Math.max(0, t)), s = await this.priprav().catch((e) => { hlaska(e.message, "chyba"); return null; }); if (!s || this.t !== cil) return; const x = slotV(s.sloty, cil), v = this.video.get(s.sloty.indexOf(x)); if (v) await R.seekTo(v, casVKlipu(x, cil)); if (this.t === cil && !this.bezi) this.kresli(Math.min(cil, s.osa.celkem - 0.02)); },
  async hraj() {
    if (this.bezi) return this.zastav(); zastavHlas(); this.bezi = true; $("#voHraj").textContent = "Pauza"; const s = await this.priprav();
    try { this.mix = this.mix || await O.smichej(s.projekt, s.reel, s.osa, s.zdroj); } catch (e) { this.zastav(); return hlaska(`Zvuk se nepodařilo připravit: ${e.message}`, "chyba"); }
    if (this.t > s.osa.celkem - 0.15) this.t = 0; await Promise.all(s.sloty.map((x, i) => this.video.has(i) && R.seekTo(this.video.get(i), casVKlipu(x, Math.max(x.od, this.t))))); if (!this.bezi) return;
    this.zvuk = A.prehraj(this.mix, this.t); let akt = -1;
    const smycka = () => { if (!this.bezi) return; const t = this.zvuk.cas(); if (t >= s.osa.celkem) { this.zastav(); return this.na(0); } this.t = t; const x = slotV(s.sloty, t), i = s.sloty.indexOf(x), v = this.video.get(i); if (i !== akt) { this.video.get(akt)?.pause(); akt = i; v?.play().catch(() => {}); } if (v && Math.abs(v.currentTime - casVKlipu(x, t)) > 0.25 && !v.seeking) v.currentTime = casVKlipu(x, t); if (v?.ended || (v?.paused && !v.seeking)) v.play().catch(() => {}); this.kresli(t); this.raf = requestAnimationFrame(smycka); };
    smycka();
  },
  zastav() { if (!this.bezi) return; this.bezi = false; cancelAnimationFrame(this.raf); this.zvuk?.zastav(); this.zvuk = null; for (const v of this.video.values()) v.pause(); const b = $("#voHraj"); if (b) b.textContent = "Přehrát"; },
};
function zastavHlas() { hraje?.zvuk.zastav(); clearTimeout(hraje?.konec); hraje = null; $$("[data-vo-poslech]").forEach((b) => { b.textContent = "Přehrát"; }); }
function poslech(id) { const byl = hraje?.id; zastavHlas(); if (byl === id) return; const b = hlasy[id].buffer; hraje = { id, zvuk: A.prehraj(b, 0), konec: setTimeout(zastavHlas, b.duration * 1000 + 200) }; $(`[data-vo-poslech="${id}"]`).textContent = "Zastavit"; }

// ------------------------------------------------------------ vykreslování --
const mam = () => { const h = !!p.nahravka && !hlasy[p.nahravka]?.vada, o = h && !!V.odpovedi(p.odpoved).length, n = o && sloty().some((s) => s.zaber); return { hlas: true, odpoved: h, zabery: o, nahled: n, export: n && p.schvaleno }; };
const sek = (x) => `${x.toLocaleString("cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
const htmlHlas = () => `<div class="card"><h2>Vyber voiceover</h2><div class="vo-hlasy">${V.NAHRAVKY.map((n) => { const h = hlasy[n.id] || { vada: "Načítám" }, on = p.nahravka === n.id; return `<div class="vo-hlas${on ? " on" : ""}"><button type="button" class="vo-vyber" data-vo-hlas="${n.id}" aria-pressed="${on}"${h.vada ? " disabled" : ""}><b>${n.nazev}</b><small>${h.vada ? esc(h.vada) : sek(h.buffer.duration)}</small><span>${esc(n.vety.map((x) => x.map((w) => w.text).join(" ")).join(" "))}</span></button>
  <div class="radek">${h.vada ? "" : `<button type="button" class="btn small ghost" data-vo-poslech="${n.id}">Přehrát</button>`}${n.soubor ? "" : `<label class="btn small ghost">${h.vada ? "Nahrát nahrávku" : "Vyměnit nahrávku"}<input type="file" accept="audio/*" data-vo-nahraj="${n.id}" hidden></label>`}</div></div>`; }).join("")}</div></div>${htmlHistorie()}`;
const htmlHistorie = () => `<div class="card"><h2>Historie</h2>${historie.length ? historie.slice(0, 20).map((h) => `<div class="r-projekt"><span><b>${esc(h.nazev)}: ${esc(h.odpoved)}</b><br><small class="muted">${new Date(h.datum).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })} · ${esc([...new Set(h.zabery.map((z) => z.nazev))].join(", "))}</small></span></div>`).join("") : '<p class="muted">Po prvním exportu se tu uloží voiceover, odpověď, záběry a datum.</p>'}</div>`;
function htmlOdpoved() {
  const o = V.opakovani(historie, { odpoved: p.odpoved, prvni: null });
  return `<div class="card"><h2>Správná odpověď</h2><p class="muted">Slouží k hledání záběrů a ke kontrole. Do videa se nepíše.</p><label>Odpověď<input id="voOdpoved" value="${esc(p.odpoved)}" placeholder="${esc(nahravka().napoveda)}" autocomplete="off"></label><div id="voOpak">${o.map((t) => `<p class="lf-tip">${esc(t)}</p>`).join("")}</div><div class="akce"><button type="button" class="btn" data-vo="kZaberum">Najít záběry</button></div></div>`;
}
const LIC = { volna: "volná licence", prava: "práva potvrzena", "cc-yt": "CC BY, uveď autora", neovereno: "práva si ověř" };
function kartaKlipu(k, i, on, data) { return `<button type="button" class="vo-klip${on ? " on" : ""}" ${data} aria-pressed="${on}"><span class="vo-obr">${k.nahled ? `<img src="${esc(k.nahled)}" alt="" loading="lazy">` : ""}</span><b>${esc(k.nazev || "Bez názvu")}</b><small>${[k.typ === "foto" ? "fotka" : k.delka ? sek(k.delka) : "video", i, LIC[k.licence?.stav] || k.licence?.nazev].filter(Boolean).map(esc).join(" · ")}</small></button>`; }
function htmlZabery() {
  const vyb = (k) => p.vybrane.includes(k.id), doma = vsechnyKlipy(), nav = navrhy?.vse.slice(0, navrhy.ukaz) || [], potreba = V.planStrihu(V.zacatkyVet(nahravka(), pauza()), celkem()).length;
  return `<div class="card"><h2>Jak video postavit</h2>${htmlRezim()}<p class="muted lf-male">${jePodklad() ? "Vybrané video nebo fotka poběží na celou výšku pod celým voiceoverem." : "Záběry se střídají na začátcích vět."}</p></div>
  <div class="card"><h2>Pět nejlepších návrhů</h2>${navrhy ? `${nav.length ? `<div class="vo-klipy">${nav.map((n, i) => { const k = n.klip || Object.values(knihovna.klipy).find((x) => x.vysledekId === n.v.id) || n.v; return kartaKlipu({ ...k, nazev: k.nazev }, n.moje ? "moje záběry" : n.v.zdrojNazev || n.v.zdroj, vyb(k), `data-vo-navrh="${i}"`); }).join("")}</div>` : `<p class="muted">Pro „${esc(p.odpoved)}“ jsem nenašel video, které by šlo rovnou použít. Nahraj vlastní.</p>`}
    ${navrhy.nejde ? `<p class="muted lf-male">Dalších nalezených videí a fotek, které nejde použít kvůli licenci nebo zdroji: ${navrhy.nejde}.</p>` : ""}${navrhy.chyby.length ? `<p class="muted lf-male">Teď neodpověděly zdroje: ${esc(navrhy.chyby.join(", "))}.</p>` : ""}` : ""}
    <div class="radek"><button type="button" class="btn small ghost" data-vo="hledej">${navrhy ? "Hledat znovu" : "Hledat"}</button>${navrhy?.vse.length > navrhy?.ukaz ? '<button type="button" class="btn small ghost" data-vo="dalsi">Další návrhy</button>' : ""}</div></div>
  <div class="card"><h2>Moje záběry</h2><p class="muted">${jePodklad() ? `Stačí jedno video, ideálně aspoň ${sek(celkem())}. Kratší se zopakuje.` : `Vybrat můžeš víc videí i fotek. Reel potřebuje ${potreba} různých záběrů.`} U záznamů z TV si ověř práva.</p>${doma.length ? `<div class="vo-klipy">${doma.slice().sort((a, b) => vyb(b) - vyb(a)).slice(0, 40).map((k) => kartaKlipu(k, "", vyb(k), `data-vo-klip="${esc(k.id)}"`)).join("")}</div>` : '<p class="muted">Zatím tu nic není.</p>'}
    <div class="radek"><label class="btn small ghost">Nahrát vlastní<input type="file" id="voSoubory" accept="video/*,image/*,.mov,.mp4,.m4v" multiple hidden></label></div></div>
  <div class="card lf-lista"><div class="radek"><span>Vybráno: ${p.vybrane.length}</span><button type="button" class="btn" data-vo="sestav"${p.vybrane.length ? "" : " disabled"}>Sestavit reel</button></div></div>`;
}
const vykresliKontrolu = () => { const e = $("#voKontrola"); if (e) e.innerHTML = kontrola().map(([d, t]) => `<li class="${d}">${esc(t)}</li>`).join(""); const b = $("#voSchvalit"); if (b) b.disabled = kontrola().some(([d]) => d === "chyba"); };
const htmlRezim = () => `<div class="lf-prepinac vo-rezim" role="group" aria-label="Jak video postavit">${[["podklad", "Jedno video přes celý reel"], ["strih", "Střídat záběry"]].map(([k, t]) => `<button type="button" class="${rezim() === k ? "on" : ""}" data-vo-rezim="${k}" aria-pressed="${rezim() === k}">${t}</button>`).join("")}</div>`;
function htmlPodklad() {
  const z = zaberPodkladu(), b = p.podklad, max = b?.delka ? Math.max(0, b.delka - celkem() - 0.05) : 0, obr = vzorkyPodkladu();
  return `<div class="card"><h2>Video pod voiceoverem</h2>${htmlRezim()}<div class="vo-sloty">${obr.map((x) => (miniatury.has(x.id) ? `<div class="vo-slot"><img src="${miniatury.get(x.id)}" alt=""><span>${x.foto ? "celý reel" : sek(x.vReelu)}</span></div>` : "")).join("")}</div>
    ${max > 0.5 ? `<label>Od které vteřiny videa: <b id="voOdText">${J.casText(b.od)}</b><input type="range" id="voOd" min="0" max="${max.toFixed(2)}" step="0.1" value="${b.od}"></label>` : ""}
    ${p.vybrane.length > 1 ? `<h3>Které video použít</h3><div class="vo-klipy">${p.vybrane.map(klip).filter(Boolean).map((k) => kartaKlipu(k, "", k.id === z?.klip || k.id === b?.klip, `data-vo-podklad="${esc(k.id)}"`)).join("")}</div>` : ""}
    <div class="radek"><button type="button" class="btn small ghost" data-vo-krok="zabery">Vybrat jiné video</button></div></div>`;
}
function htmlNahled() {
  const n = nahravka(), s = sloty();
  return `<div class="r-mrizka"><div>${jePodklad() ? htmlPodklad() : `<div class="card"><h2>Záběry</h2>${htmlRezim()}<p class="muted">Klikni na záběr a vyber jiný. Střihy sedí na začátcích vět.</p><div class="vo-sloty">${s.map((x, i) => `<button type="button" class="vo-slot${vymena === i ? " vybrany" : ""}" data-vo-slot="${i}" aria-label="Záběr ${i + 1}, vyměnit">${x.zaber && miniatury.has(x.zaber.id) ? `<img src="${miniatury.get(x.zaber.id)}" alt="">` : "<em>Chybí</em>"}<span>${i + 1}. ${sek(x.do - x.od)}</span></button>`).join("")}</div><div id="voVymena">${htmlVymena()}</div><div class="radek"><button type="button" class="btn small ghost" data-vo-krok="zabery">Přidat další video</button></div></div>`}
    <div class="card"><h2>Zvuk a čas</h2>${n.pauzaV ? `<label>Pauza na hádání po první větě: <b id="voPauzaText">${sek(p.pauza)}</b><input type="range" id="voPauza" min="0" max="8" step="0.5" value="${p.pauza}"></label>` : ""}<label class="check"><input type="checkbox" id="voSfx"${p.sfx ? " checked" : ""}> Zvuky titulků (SFX)</label><p class="muted lf-male">Původní zvuk záběrů je vypnutý.</p></div></div>
    <aside class="card r-nahled-panel"><div class="lf-telefon"><div class="r-telefon"><canvas id="voPlatno" width="1080" height="1920" aria-label="Náhled reelu"></canvas></div><div class="radek lf-ovladani"><button type="button" class="btn small" id="voHraj" data-vo="hraj">Přehrát</button><span class="muted" id="voCas"></span></div><input type="range" id="voPosuv" min="0" max="${celkem()}" step="0.01" value="0" aria-label="Posun v náhledu"></div>
      <ul class="lf-kontrola" id="voKontrola"></ul><label class="check"><input type="checkbox" id="voSchvalit"${p.schvaleno ? " checked" : ""}> Náhled je v pořádku a odpověď v obraze není vidět</label><button type="button" class="btn" data-vo-krok="export" id="voDal"${p.schvaleno ? "" : " disabled"}>Export</button></aside></div>`;
}
function htmlVymena() {
  if (vymena === null) return ""; const s = sloty()[vymena], volne = zabery().filter((z) => !p.prirazene.includes(z.id) && V.vejde(z, s)).sort((a, b) => b.sila - a.sila).slice(0, 12);
  return `<h3>Vyměnit záběr ${vymena + 1}</h3>${volne.length ? `<div class="vo-sloty">${volne.map((z) => `<button type="button" class="vo-slot" data-vo-zamen="${esc(z.id)}" aria-label="Použít tenhle záběr">${miniatury.has(z.id) ? `<img src="${miniatury.get(z.id)}" alt="">` : "<em>Načítám</em>"}<span>${esc(klip(z.klip).nazev).slice(0, 26)}</span></button>`).join("")}</div>` : '<p class="muted">Z vybraných videí už žádný volný záběr nezbývá. Přidej další video.</p>'}`;
}
function popisek() { const zdr = [...new Map(sloty().filter((s) => s.zaber).map((s) => klip(s.zaber.klip)).filter((k) => k.licence?.autor).map((k) => [k.id, `${k.licence.autor} (${k.licence.nazev || LIC[k.licence.stav] || "licence"})`])).values()], n = nahravka(); return `${n.vety[n === V.NAHRAVKY[2] ? 2 : 0].map((w) => w.text).join(" ")}\n\nSvoji odpověď napiš do komentářů.\n\n#denikhokeje #hokej #nhl${zdr.length ? `\n\nZáběry: ${[...new Set(zdr)].join(", ")}` : ""}`; }
const htmlExport = () => `<div class="lf-dva"><div class="card"><h2>${nahravka().nazev}</h2><p class="muted">MP4, 1080 × 1920, ${sek(celkem())}. Nikam se samo nezveřejní.</p>${vystup ? `<video class="lf-video" src="${vystup.url}" controls playsinline></video><div class="akce"><a class="btn" href="${vystup.url}" download="${vystup.jmeno}">Stáhnout MP4</a><button type="button" class="btn ghost" data-vo="export">Exportovat znovu</button></div>` : '<div class="akce"><button type="button" class="btn" data-vo="export">Exportovat MP4</button></div>'}</div>
  <div class="card"><h2>Popisek</h2><label>Text k příspěvku<textarea id="voPopisek" rows="9">${esc(popisek())}</textarea></label><div class="akce"><button type="button" class="btn ghost" data-vo="kopir">Zkopírovat</button><button type="button" class="btn ghost" data-vo="novy">Nové video</button></div></div></div>`;
function vykresli() {
  const kor = $("#voKoren"); if (!kor || kor.hidden) return; prehravac.zastav(); zastavHlas(); const m = mam(); while (!m[krok]) krok = KROKY[KROKY.findIndex(([k]) => k === krok) - 1][0];
  $("#voKroky").innerHTML = KROKY.map(([k, n], i) => `<button type="button" class="r-krok${k === krok ? " on" : ""}" data-vo-krok="${k}"${m[k] ? "" : " disabled"}>${i + 1} · ${n}</button>`).join("");
  $("#voObsah").innerHTML = { hlas: htmlHlas, odpoved: htmlOdpoved, zabery: htmlZabery, nahled: htmlNahled, export: htmlExport }[krok]();
  if (krok === "nahled") { vykresliKontrolu(); prehravac.na(prehravac.t); }
}
async function exportuj() {
  prehravac.zastav();
  await pracuj("Připravuji export", async () => {
    const s = sestava(), r = await O.exportuj(s.projekt, s.reel, s.zdroj, new Map(), { zruseno: () => zrusit, pokrok: (x, t) => stav(t, x) }), datum = new Date().toISOString(), jmeno = `denik-hokeje-${p.nahravka}-${datum.slice(0, 16).replace(/[T:]/g, "-")}.mp4`;
    vystup = { ...r, jmeno, url: URL.createObjectURL(r.blob) };
    await U.uloz("rendery", { id: U.noveId("render"), projektId: p.id, nazev: `${nahravka().nazev} · voiceover`, blob: r.blob, cas: Date.now(), delka: r.delka, velikost: r.blob.size, format: r.format }).catch((e) => toast(`Do historie se video neuložilo: ${esc(e.message)}`, "chyba"));
    const zaznam = { nahravka: p.nahravka, nazev: nahravka().nazev, odpoved: p.odpoved.trim(), datum, zabery: s.sloty.map((x) => ({ klic: V.klicKlipu(klip(x.zaber.klip)), nazev: klip(x.zaber.klip).nazev, od: x.zaber.od })) };
    if (p.exportovano) historie[0] = zaznam; else historie.unshift(zaznam); p.exportovano = true; await J.uloz("nastaveni", { id: "voiceover-historie", polozky: historie }); uloz(); window.DHReels?.vykresliHistorii?.(); toast("Reel je hotový a uložený v historii.", "ok");
  });
  vykresli();
}

// ---------------------------------------------------------------- ovládání --
async function vyberSlot(i) {
  if (vymena === i) { vymena = null; return vykresli(); } vymena = i; const t = sloty()[i].od + 0.4; prehravac.t = t; vykresli();
  await miniaturyZaberu(zabery().filter((z) => !p.prirazene.includes(z.id)).sort((a, b) => b.sila - a.sila).slice(0, 12)).catch((e) => console.warn(e)); if (vymena === i && $("#voVymena")) $("#voVymena").innerHTML = htmlVymena();
}
const AKCE = {
  zrusit: () => { zrusit = true; }, hledej, sestav, export: exportuj, hraj: () => prehravac.hraj(), dalsi: () => { navrhy.ukaz += 5; vykresli(); },
  kZaberum: () => { if (!V.odpovedi(p.odpoved).length) return toast("Napiš správnou odpověď.", "varovani"); krok = "zabery"; vykresli(); if (!navrhy) return hledej(); },
  kopir: () => navigator.clipboard.writeText($("#voPopisek").value).then(() => toast("Popisek je zkopírovaný.", "ok"), () => toast("Kopírování nejde, označ text ručně.", "chyba")),
  novy: () => { zmena(); p = prazdny(); navrhy = null; vymena = null; krok = "hlas"; prehravac.t = 0; uloz(); vykresli(); },
};
async function klik(e) {
  const t = e.target.closest("button"); if (!t) return; const d = t.dataset; if (prace && d.vo !== "zrusit") return;
  if (d.voKrok) { krok = d.voKrok; vymena = null; hlaska(""); vykresli(); return window.scrollTo({ top: 0 }); }
  if (d.vo) return AKCE[d.vo]?.(); if (d.voPoslech) return poslech(d.voPoslech);
  if (d.voHlas) { if (p.nahravka !== d.voHlas) { p.nahravka = d.voHlas; navrhy = null; zmena({ prirad: true }); } krok = "odpoved"; vykresli(); return $("#voOdpoved")?.focus(); }
  if (d.voNavrh) return vyberNavrh(+d.voNavrh); if (d.voKlip) return vyberKlip(vsechnyKlipy().find((k) => k.id === d.voKlip));
  if (d.voRezim) { if (rezim() === d.voRezim) return; p.rezim = d.voRezim; vymena = null; zmena({ prirad: true }); if (krok === "nahled" && p.vybrane.length) return sestav(); return vykresli(); }
  if (d.voPodklad) { if (p.podklad?.klip === d.voPodklad) return; p.podklad = { klip: d.voPodklad, od: 0 }; return obnovPodklad(); }
  if (d.voSlot) return vyberSlot(+d.voSlot);
  if (d.voZamen) { p.prirazene[vymena] = d.voZamen; p.rucni.push(d.voZamen); const cas = sloty()[vymena].od + 0.4; vymena = null; zmena(); prehravac.t = cas; vykresli(); return kontrolaAI(); }
}
async function zmenaPole(e) {
  const t = e.target, f = t.files?.[0];
  if (t.id === "voSoubory" && f) return pridejVlastni([...t.files]);
  if (t.dataset.voNahraj && f) { const n = V.nahravka(t.dataset.voNahraj); let delka = 0; try { delka = await A.delkaZvuku(f); } catch { /* nejde přečíst */ } const vada = delka ? V.vadaNahravky(n, delka) : "Tenhle zvuk nejde přečíst. Zkus MP3 nebo WAV."; if (vada) return toast(vada, "chyba"); await J.uloz("nastaveni", { id: `voiceover-nahravka-${n.id}`, blob: f, nazev: f.name }); await nactiNahravku(n); return vykresli(); }
  if (t.id === "voSfx") { p.sfx = t.checked; const s = prehravac.t; zmena(); vykresli(); return prehravac.na(s); }
  if (t.id === "voPauza") { p.pauza = +t.value; vymena = null; zmena({ prirad: true }); if (jePodklad()) return obnovPodklad(prehravac.t); await miniaturyZaberu(kUkazce()); vykresli(); return kontrolaAI(); }
  if (t.id === "voOd") { p.podklad.od = +t.value; return obnovPodklad(); }
  if (t.id === "voSchvalit") { p.schvaleno = t.checked; uloz(); $("#voDal").disabled = !t.checked; $('[data-vo-krok="export"]', $("#voKroky")).disabled = !t.checked; }
}
function init() {
  const kor = $("#voKoren"); if (!kor) return;
  kor.addEventListener("click", (e) => { Promise.resolve(klik(e)).catch((x) => { console.error(x); hlaska(x.message, "chyba"); }); });
  kor.addEventListener("change", (e) => { zmenaPole(e).catch((x) => { console.error(x); hlaska(x.message, "chyba"); }); });
  kor.addEventListener("input", (e) => {
    const t = e.target; if (t.id === "voPosuv") prehravac.na(+t.value); if (t.id === "voOd") $("#voOdText").textContent = J.casText(+t.value); if (t.id === "voPauza") $("#voPauzaText").textContent = sek(+t.value);
    if (t.id === "voOdpoved") { p.odpoved = t.value; p.nalezy = []; p.aiKontrola = ""; navrhy = null; zmena(); $("#voOpak").innerHTML = V.opakovani(historie, { odpoved: p.odpoved, prvni: null }).map((x) => `<p class="lf-tip">${esc(x)}</p>`).join(""); }
  });
  kor.addEventListener("keydown", (e) => { if (e.target.id === "voOdpoved" && e.key === "Enter") { e.preventDefault(); AKCE.kZaberum(); } });
  document.addEventListener("dh:reels-rezim", async (e) => { if (e.detail !== "voiceover") { prehravac.zastav(); zastavHlas(); return; } if (!nacteno) { $("#voObsah").innerHTML = '<p class="muted">Načítám nahrávky</p>'; nacteno = nacti(); } await nacteno; if (krok === "hlas" && mam().nahled) { krok = "nahled"; if (!jePodklad() && p.vybrane.some((id) => klip(id)?.analyza !== ANALYZA)) return sestav(); await miniaturyZaberu(kUkazce()).catch((x) => { krok = "zabery"; hlaska(x.message, "chyba"); }); } vykresli(); });
  document.addEventListener("dh:zalozka", (e) => { if (e.detail !== "reels") { prehravac.zastav(); zastavHlas(); } });
  window.addEventListener("beforeunload", (e) => { if (prace) e.preventDefault(); });
}
window.DHVoiceover = { sestava, get projekt() { return p; }, get vystup() { return vystup; }, get historie() { return historie; } };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
