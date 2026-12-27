// REELS FACTORY – historické hokejové reels z autentických záběrů (rozhraní a celý postup).
(() => {
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const U = window.DHReelsUloziste, A = window.DHReelsHlas, R = window.DHReelsRender, Z = window.DHReelsZabery;
const AI = () => window.DHAI;
const SCEN = { 20: 5, 30: 6, 45: 8, 60: 10, 90: 14 };
const LANG = ["cs", "en", "ru", "sv", "fi", "de", "fr"];

let p = null;           // otevřený projekt
let nahled = null;      // R.Nahled
let ukladani = null;

// ------------------------------------------------------------------ pomocníci --

function zprava(cil, html, druh = "") {
  const el = typeof cil === "string" ? $(cil) : cil;
  if (!el) return;
  el.innerHTML = html;
  el.className = "zprava " + druh;
  el.hidden = !html;
}
const cas = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const delkaText = (s) => (s ? (s >= 60 ? cas(s) : `${s.toFixed(1)} s`) : "?");

function ulozPozdeji() {
  if (!p) return;
  clearTimeout(ukladani);
  ukladani = setTimeout(async () => {
    p.upraveno = Date.now();
    try { await U.uloz("projekty", JSON.parse(JSON.stringify(p))); $("#rUlozeno").textContent = `Uloženo ${new Date().toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" })}`; }
    catch (e) { $("#rUlozeno").textContent = `Uložení selhalo: ${e.message}`; }
  }, 700);
}

// Uložit hned (bez čekání) – tlačítko „💾 Uložit na později“.
async function ulozHned() {
  if (!p) return;
  clearTimeout(ukladani);
  p.upraveno = Date.now();
  await U.uloz("projekty", JSON.parse(JSON.stringify(p)));
  $("#rUlozeno").textContent = `Uloženo ${new Date().toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" })}`;
  vykresliProjekty();
  window.DHKoncepty?.vykresliSeznam?.();
}

function stahni(blob, nazev) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nazev;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const slug = (t) => window.DHG.slug(t || "reel");

// ------------------------------------------------------------------- projekt --

function novyProjekt({ tema, delka, ton, jazyky, format = "dokument", varianta = "" }) {
  return {
    id: U.noveId("reel"), nazev: tema.slice(0, 70), tema, delka, ton, jazyky, format, varianta,
    vytvoreno: Date.now(), upraveno: Date.now(),
    vyzkum: { fakta: [] }, scenar: { hooky: [], hook: 0, cta: "", popisek: "", hashtagy: [], nejiste: [] },
    sceny: [], klipy: {}, vysledky: {}, webVysledky: [],
    hlas: { hlasId: A.maGeminiHlas() ? "gemini" : A.maEleven() ? "eleven" : "cs_CZ-jirka-medium", rychlost: 1 },
    hudba: null,
    vzhled: { titulky: true, zvyrazneni: true, prolnuti: true, barvy: "prirozene", logo: false, logoVolba: true, outro: true, strih: "fire", titulkyStyl: "podcast", velkaCisla: true, cenyMista: true, cinknuti: true },
  };
}

async function otevri(id) {
  const z = await U.nacti("projekty", id);
  if (!z) return;
  p = z;
  p.webVysledky = p.webVysledky || [];
  p.vzhled = p.vzhled || {};
  // vodoznak v rohu je nově vypnutý; starší projekty ho měly zapnutý automaticky
  if (!p.vzhled.logoVolba) { p.vzhled.logo = false; p.vzhled.logoVolba = true; }
  if (!p.vzhled.strih) p.vzhled.strih = "fire";
  // realistický hlas Gemini je nově výchozí (bez placení za znaky, bez blokace hlasů z knihovny ElevenLabs)
  if (p.hlas && !p.hlas.gemVolba && p.hlas.hlasId !== "gemini" && A.maGeminiHlas()) { p.hlas.hlasId = "gemini"; p.hlas.gemVolba = true; ulozPozdeji(); }
  if (p.bezHlasu && !p.verzeUpoutavky) {
    p.sceny.forEach((s) => { if (s.klip) s.klip.rezim = "vyplnit"; prepocitejTitulky(s); });
    p.verzeUpoutavky = 2; ulozPozdeji();
  }
  vykresliVse();
  prepniKrok(p.sceny.length ? "strih" : p.vyzkum.fakta.length ? "scenar" : "vyzkum");
  obnovNahled();
  // starší projekty: časy vět z nahraného hlasu → titulky přesně podle hlasu
  const tenhle = p;
  (async () => {
    let zmena = false;
    for (const s of tenhle.sceny) {
      if (!s.hlas?.souborId || s.titulkyRucne || (s.hlas.vety && s.hlas.vetyHash === R.hashTextu(s.text))) continue;
      try { const buf = await A.dekoduj(s.hlas.souborId, () => U.souborBlob(s.hlas.souborId)); vetyHlasu(s, buf); prepocitejTitulky(s); zmena = true; } catch { /* nic */ }
    }
    if (zmena && p === tenhle) { ulozPozdeji(); vykresliHlas(); obnovNahled(+$("#rPosuv").value || 0); }
  })();
}

// ---------------------------------------------------------------- navigace --

function prepniKrok(k) {
  $$(".r-krok").forEach((b) => b.classList.toggle("on", b.dataset.krok === k));
  $$("[data-rkrok]").forEach((s) => { s.hidden = s.dataset.rkrok !== k; });
  if (k === "export") obnovKontrolu();
  if (k === "export" || k === "zalozit") vykresliProjekty();
  if (p && !nahled?.bezi) obnovNahled(+$("#rPosuv").value || 0);
}

function vykresliVse() {
  $("#rNazevProjektu").textContent = p ? `${p.nazev} · ${p.delka} s` : "Žádný otevřený projekt";
  if (p && $("#rCilCta")) $("#rCilCta").value = p.cilCta || "manychat";
  if (p) { ukazFormat(p.format, p.varianta, $('[data-rkrok="scenar"]')); if ($("#rYtOdkaz")) $("#rYtOdkaz").value = p.ytOdkaz || ""; }
  if (p && $("#rOutro1")) { const o = p.vzhled?.outroText || []; $("#rOutro1").value = o[0] || ""; $("#rOutro2").value = o[1] || ""; }
  $$(".r-uloz-pozdeji").forEach((b) => { b.hidden = !p; });
  $$(".r-krok").forEach((b) => { if (b.dataset.krok !== "zalozit") b.disabled = !p; });
  // upoutávka z videa se nenamlouvá – krok Hlas (a rešerše) zmizí
  $$('.r-krok[data-krok="hlas"], .r-krok[data-krok="vyzkum"]').forEach((b) => { b.hidden = !!p?.bezHlasu; });
  if (!p) return;
  vykresliVyzkum();
  vykresliScenar();
  vykresliZabery();
  vykresliStrih();
  vykresliHlas();
}

// ------------------------------------------------------------ 1. založení --

async function vykresliProjekty() {
  let vse = [];
  try { vse = await U.vsechny("projekty"); } catch (e) { $("#rProjekty").innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  vse.sort((a, b) => b.upraveno - a.upraveno);
  const html = vse.length ? vse.map((x) => `<div class="r-projekt${p?.id === x.id ? " on" : ""}">
      <div><b>${esc(x.nazev)}</b><br><small class="muted">${x.delka} s · ${x.sceny.length} scén · upraveno ${new Date(x.upraveno).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}</small></div>
      <span class="radek"><button type="button" class="btn small" data-r-otevri="${x.id}">Otevřít</button><button type="button" class="btn small ghost" data-r-smaz="${x.id}">Smazat</button></span>
    </div>`).join("") : '<p class="muted">Zatím žádné projekty.</p>';
  $$(".r-projekty").forEach((el) => { el.innerHTML = html; });
}

async function navrhniTemata() {
  if (!AI().maKlic()) { zprava("#rTemataZprava", 'Návrh témat potřebuje AI klíč (Claude nebo Gemini). <a href="#" data-jdi-na-ai>Nastavit</a>', "chyba"); return; }
  zprava("#rTemataZprava", "AI hledá silná témata na reel…");
  try {
    const r = await AI().hledatNaWebu({
      casovyLimit: 30000,
      system: `Jsi dramaturg Instagramu Deník hokeje (historie hokeje). Navrhuješ témata na krátké dokumentární reels.
Témata musí mít příběh, ověřitelná fakta a hlavně EXISTUJÍCÍ autentické video záběry (zápasy, góly, oslavy, rozhovory). Piš česky.`,
      zadani: `Navrhni 6 témat na reel. Mix: české legendy, NHL historie, rekordy, zapomenuté příběhy, slavné zápasy.${jeNovyFormat($("#rFormatReelu")?.value) ? `
FORMÁT REELU: ${FORMATY[$("#rFormatReelu").value].nazev} (${FORMATY[$("#rFormatReelu").value].popis}). Témata musí pro tenhle formát fungovat.${$("#rFormatReelu").value === "napadne" ? ` Varianta: ${FORMATY.napadne.varianty[$("#rVariantaReelu")?.value || "pismeno"]}.` : ""}` : ""}${historieReels().length ? `
UŽ BYLO (nenavrhuj stejná ani hodně podobná témata): ${historieReels().slice(0, 25).map((h) => h.tema).join(" | ")}` : ""}
Odpověz POUZE JSON Lines: {"tema": "název tématu česky", "proc": "1 věta proč to zaujme", "zabery": "jaké skutečné záběry existují"}`,
    });
    const t = AI().objektyZTextu(r.text).filter((x) => x.tema);
    $("#rTemataNavrhy").innerHTML = t.map((x) => `<button type="button" class="r-navrh" data-tema="${esc(x.tema)}"><b>${esc(x.tema)}</b><small>${esc(x.proc || "")}${x.zabery ? ` · 🎞️ ${esc(x.zabery)}` : ""}</small></button>`).join("");
    zprava("#rTemataZprava", t.length ? "Klikni na téma, které se ti líbí." : "AI nic nenavrhla, zkus to znovu.", t.length ? "ok" : "varovani");
  } catch (e) { zprava("#rTemataZprava", esc(e.message), "chyba"); }
}

async function zalozProjekt() {
  const tema = $("#rTema").value.trim();
  if (!tema) { zprava("#rTemataZprava", "Napiš téma reelu.", "chyba"); $("#rTema").focus(); return; }
  const jazyky = $$("#rJazyky input:checked").map((i) => i.value);
  const format = $("#rFormatReelu")?.value || "dokument";
  p = novyProjekt({ tema, delka: +$("#rDelka").value, ton: $("#rTon").value, jazyky: jazyky.length ? jazyky : ["cs", "en"], format, varianta: format === "napadne" ? $("#rVariantaReelu")?.value || "pismeno" : "" });
  const dup = najdiDuplicity({ id: p.id, tema });
  await U.pozadejTrvaleUloziste();
  ulozPozdeji();
  vykresliVse();
  prepniKrok("vyzkum");
  obnovNahled();
  if (dup.length) window.DHToast?.(`⚠️ Podobné téma už bylo: ${duplicityText(dup)}`, "varovani");
}

// --------------------------------------------------------------- 2. rešerše --

function zdrojeHtml(zdroje) {
  if (!zdroje?.length) return '<span class="bez-zdroje">⚠️ bez zdroje</span>';
  return zdroje.map((z) => `<a href="${esc(z.uri)}" target="_blank" rel="noopener">${esc(z.titulek)}</a>`).join(" · ");
}
const JISTOTA = { potvrzeno: "✅ potvrzeno", overeno: "✅ ověřeno 2×", nejiste: "⚠️ nejisté", rozpor: "❌ rozpor" };

function vykresliVyzkum() {
  const f = p.vyzkum.fakta;
  $("#rFakta").innerHTML = f.length ? f.map((x, i) => `<div class="r-fakt ${x.jistota}">
      <label class="check"><input type="checkbox" data-fakt="${i}" ${x.pouzit !== false ? "checked" : ""}> <span><b>${esc(x.text)}</b>${x.rok ? ` <small class="muted">(${esc(x.rok)})</small>` : ""}</span></label>
      <small>${JISTOTA[x.jistota] || "⚠️"} · ${zdrojeHtml(x.zdroje)}${x.poznamka ? ` · <span class="muted">${esc(x.poznamka)}</span>` : ""}</small>
    </div>`).join("") : '<p class="muted">Zatím žádná fakta. Klikni na „Prozkoumat téma“.</p>';
  $("#rOveritFakta").disabled = !f.length;
  const vsechny = p.vyzkum.zdroje || [];
  $("#rZdrojeVyzkumu").innerHTML = vsechny.length
    ? `<details><summary>Všechny zdroje, které AI při rešerši prošla (${vsechny.length})${p.vyzkum.dotazy?.length ? ` · hledáno: ${esc(p.vyzkum.dotazy.slice(0, 6).join(" · "))}` : ""}</summary><p>${zdrojeHtml(vsechny)}</p></details>`
    : "";
}

// Zdroje faktu: podle úseků odpovědi, které AI opřela o výsledky hledání, a podle domény, kterou AI uvedla
// (jen pokud ta doména opravdu je mezi nalezenými zdroji – nic se nedomýšlí).
function zdrojeFaktu(r, x) {
  const podleTextu = AI().zdrojeProText(r, `${x.fakt} ${x.rok || ""}`);
  const domena = String(x.zdroj || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  const podleDomeny = domena ? r.zdroje.filter((z) => z.titulek.toLowerCase().includes(domena) || domena.includes(z.titulek.toLowerCase())) : [];
  return [...podleTextu, ...podleDomeny].filter((z, i, a) => a.findIndex((y) => y.titulek === z.titulek) === i);
}

async function vyzkum() {
  if (!AI().maKlic()) { zprava("#rVyzkumZprava", 'Rešerše potřebuje AI klíč (Claude nebo Gemini). <a href="#" data-jdi-na-ai>Nastavit</a>', "chyba"); return; }
  const b = $("#rVyzkum"); b.disabled = true;
  zprava("#rVyzkumZprava", "AI prohledává web (česky i v dalších jazycích) a sbírá ověřitelná fakta…");
  try {
    const r = await AI().hledatNaWebu({
      casovyLimit: 45000,
      system: `Jsi hokejový historik a rešeršista Deníku hokeje. Hledáš na webu (v jakémkoli jazyce) ověřitelná fakta k tématu.
Zásady: jen fakta ze zdrojů (statistiky, data, skóre, jména, citace přesně). Nic nevymýšlej. Každé fakto označ jistotou:
"potvrzeno" = našel jsi ho v důvěryhodném zdroji, "nejiste" = zdroje se liší nebo jde o tradovanou historku.
Fakta piš česky (přirozenou češtinou, ne doslovným překladem). Dnešní datum: ${AI().dnes()}.`,
      zadani: `Téma reelu: ${p.tema}
Najdi 10–14 klíčových faktů pro krátký dokumentární reel (příběh, čísla, data, zlomové momenty, zajímavosti).
Odpověz POUZE JSON Lines: {"fakt": "věta česky", "rok": "rok/datum", "jistota": "potvrzeno" | "nejiste", "zdroj": "doména webu, kde jsi fakt našel (např. nhl.com)", "poznamka": "jen když je potřeba"}`,
    });
    const fakta = AI().objektyZTextu(r.text).filter((x) => x.fakt).map((x, i) => ({
      id: `f${Date.now().toString(36)}${i}`, text: x.fakt, rok: x.rok || "", jistota: x.jistota === "potvrzeno" ? "potvrzeno" : "nejiste",
      poznamka: x.poznamka || "", zdroje: zdrojeFaktu(r, x), pouzit: true,
    }));
    fakta.forEach((f) => { if (!f.zdroje.length && f.jistota === "potvrzeno") f.jistota = "nejiste"; });
    p.vyzkum = { fakta, cas: Date.now(), dotazy: r.dotazy, zdroje: r.zdroje };
    vykresliVyzkum(); ulozPozdeji();
    zprava("#rVyzkumZprava", `Nalezeno ${fakta.length} faktů. Nepotřebná odškrtni, sporná ověř tlačítkem „Ověřit fakta znovu“.`, "ok");
  } catch (e) { zprava("#rVyzkumZprava", esc(e.message), "chyba"); }
  finally { b.disabled = false; }
}

async function overFakta() {
  const b = $("#rOveritFakta"); b.disabled = true;
  zprava("#rVyzkumZprava", "Druhé, nezávislé ověření faktů na webu…");
  try {
    const f = p.vyzkum.fakta;
    const r = await AI().hledatNaWebu({
      casovyLimit: 45000,
      system: "Jsi přísný fact-checker hokejové historie. Každé tvrzení nezávisle ověř vyhledáváním. Pokud nesedí rok, číslo, tým nebo jméno, je to rozpor.",
      zadani: `Ověř:\n${JSON.stringify(f.map((x, id) => ({ id, fakt: x.text, rok: x.rok })), null, 1)}
Odpověz POUZE JSON Lines: {"id": 0, "stav": "overeno" | "rozpor" | "nejiste", "oprava": "u rozporu správné znění česky"}`,
    });
    for (const v of AI().objektyZTextu(r.text)) {
      const x = f[Number(v.id)];
      if (!x) continue;
      x.jistota = ["overeno", "rozpor", "nejiste"].includes(v.stav) ? v.stav : x.jistota;
      if (v.stav === "rozpor" && v.oprava) x.poznamka = `Správně: ${v.oprava}`;
      const nove = AI().zdrojeProText(r, `${x.text} ${v.oprava || ""}`);
      if (nove.length) x.zdroje = [...x.zdroje, ...nove].filter((z, i, a) => a.findIndex((y) => y.titulek === z.titulek) === i);
      if (x.jistota === "rozpor") x.pouzit = false;
    }
    vykresliVyzkum(); ulozPozdeji();
    const rozpory = f.filter((x) => x.jistota === "rozpor").length;
    zprava("#rVyzkumZprava", rozpory ? `Hotovo. ${rozpory} faktů je ve sporu – automaticky jsem je vyřadil ze scénáře.` : "Hotovo, žádný rozpor.", rozpory ? "varovani" : "ok");
  } catch (e) { zprava("#rVyzkumZprava", esc(e.message), "chyba"); }
  finally { b.disabled = false; }
}

// ---------------------------------------------------------------- 3. scénář --

// --------------------------------------------------------- formáty reelů --
// Nové typy reels jedou přes stejný systém jako dokument (rešerše → scénář → scény → záběry → render).
// Mění se jen stavba scénáře, háček a popisek; render, střih, hlas i vzhled zůstávají stejné.
const FORMATY = {
  dokument: { nazev: "Klasický dokument (jako dosud)", popis: "Příběh z autentických záběrů s voiceoverem. Stávající postup beze změn." },
  kviz: {
    nazev: "Kvíz „Tak schválně!“",
    popis: "Otázka na obrazovce, divák tipuje v komentářích, odpověď až na konci.",
    hook: "kvízová otázka, např. „Kolik hráčů s číslem 88 se ti vybaví?“",
    stavba: `1. HÁČEK (scéna 1): kvízová otázka (mluveně může začít „Tak schválně!“). Na obrazovce jen otázka. Odpověď NEPROZRAĎ.
2. NÁPOVĚDY (střední scény): každá scéna jedna nápověda nebo jeden kandidát, od těžší po lehčí, s konkrétním faktem (rok, klub, číslo).
   Divák musí mít čas tipovat. Nápis na obrazovce = krátká nápověda, ne odpověď.
3. ODPOVĚĎ (předposlední scéna): teprve tady zazní a objeví se správná odpověď a jeden fakt navíc, který divák nečekal.`,
    pole: "\"odpoved\" = správná odpověď kvízu jednou větou. \"moznosti\" = prázdné pole.",
    otazka: "kolik jich divák uhodl nebo koho by přidal, např. „Kolik jsi jich dal bez nápovědy?“",
    komentar: "vyzvi diváky, ať napíšou svůj tip nebo skóre, a odpověď neprozrazuj (např. „Kolik z nich jsi dal? Já napoprvé tři.“)",
  },
  napadne: {
    nazev: "„Kdo tě napadne?“",
    popis: "Otázka na první jméno, které divákovi naskočí: písmeno, číslo dresu, klub nebo rok.",
    varianty: { pismeno: "písmeno (např. Z)", cislo: "číslo dresu (např. 68)", klub: "klub (např. Kometa Brno)", rok: "rok (např. 1998)" },
    hook: "„Když se řekne [písmeno / číslo / klub / rok], který hokejista tě napadne jako první?“ Na obrazovce zkráceně, např. „Písmeno Z. Kdo tě napadne první?“",
    stavba: `1. HÁČEK (scéna 1): otázka „Když se řekne …, který hokejista tě napadne jako první?“ s KONKRÉTNÍ hodnotou podle varianty a tématu.
   Mluveně celá věta, na obrazovce zkrácená verze do 8 slov.
2. KANDIDÁTI (střední scény): 3 až 5 hráčů, kteří k zadání sedí. Každá scéna jeden hráč a jeden konkrétní fakt (rekord, rok, klub), od nejznámějšího po nečekaného.
   Nápis na obrazovce = jméno hráče a krátký fakt.
3. POINTA (předposlední scéna): hráč, na kterého skoro nikdo nevzpomene, nebo překvapivý fakt. Přiznej, že seznam není úplný.`,
    pole: "\"odpoved\" = jména kandidátů ze scénáře oddělená čárkou. \"moznosti\" = prázdné pole.",
    otazka: "koho divák napsal jako prvního, např. „Koho jsi napsal jako prvního?“",
    komentar: "vyzvi diváky, ať napíšou svého prvního hráče, a přidej vlastní tip účtu",
  },
  poznavacka: {
    nazev: "Poznávačka",
    popis: "Záběr nebo fotka a otázka „Z jakého je to roku a proti komu?“. Odpověď na konci.",
    hook: "„Z jakého je to roku a proti komu?“ nebo „Poznáš, který je to zápas?“",
    stavba: `1. HÁČEK (scéna 1): ukaž záběr nebo fotku momentu a zeptej se „Z jakého je to roku a proti komu?“. Záběr scény 1 NESMÍ ukazovat tabuli se skóre ani popisek s rokem.
2. NÁPOVĚDY (střední scény): detaily, podle kterých se dá moment poznat (dres, brankář, hala, střelec, situace). Pořád bez odpovědi.
3. ODPOVĚĎ (předposlední scéna): rok, soupeř, skóre a proč je moment slavný.
   "zaber" scény 1 a nápověd = KONKRÉTNÍ fotka nebo záběr právě toho momentu (jiné úhly, detaily), ne obecné hokejové obrázky.`,
    pole: "\"odpoved\" = rok, soupeř a skóre jednou větou. \"moznosti\" = prázdné pole.",
    otazka: "jestli to divák poznal, např. „Poznal jsi to dřív, než padla odpověď?“",
    komentar: "vyzvi diváky, ať napíšou, v které vteřině to poznali, nebo podobný moment na další poznávačku",
  },
  debata: {
    nazev: "Debata",
    popis: "Moment a otázka se dvěma odpověďmi: „Faul, nebo ne?“, „Kdo byl lepší: A, nebo B?“",
    hook: "otázka se dvěma odpověďmi, např. „Faul, nebo ne?“ nebo „Kdo byl lepší: Hašek, nebo Roy?“",
    stavba: `1. HÁČEK (scéna 1): moment a otázka se DVĚMA odpověďmi („Faul, nebo ne?“, „Kdo byl lepší: A, nebo B?“).
2. STRANA A (1–2 scény): nejsilnější argument pro první odpověď s konkrétním faktem (číslo, rok, pravidlo, výrok rozhodčího).
3. STRANA B (1–2 scény): nejsilnější argument pro druhou odpověď, stejně férově a stejně konkrétně.
4. VERDIKT NECH NA DIVÁKOVI (předposlední scéna): vrať otázku divákovi, sám nerozhoduj.`,
    pole: "\"moznosti\" = přesně 2 krátké odpovědi (např. [\"Faul\", \"Čistý zákrok\"] nebo [\"Hašek\", \"Roy\"]). \"odpoved\" = prázdný text.",
    otazka: "volba mezi dvěma odpověďmi, např. „Faul, nebo ne? Napiš svůj verdikt.“",
    komentar: "shrň obě strany jednou větou a vyzvi, ať hlasují jedním slovem (např. „Napiš FAUL, nebo ČISTÝ.“)",
  },
  highlight: {
    nazev: "Highlight / nostalgie",
    popis: "Legendární moment, ale vždy s vlastním textem a kontextem („Věděl jsi, že…“). Nikdy holý sestřih.",
    hook: "konkrétní moment s kontextem, např. „Věděl jsi, že tenhle gól dal se zlomeným prstem?“",
    vedel: true,
    stavba: `1. HÁČEK (scéna 1): moment a jeho nečekaný kontext. Smí začít „Věděl jsi, že…“.
2. SÁZKA (scéna 2): co bylo v sázce (zápas, rok, skóre, minuta).
3. MOMENT (střední scény): jak se to stalo, krok po kroku, s konkrétními jmény a čísly.
4. DETAIL NAVÍC (předposlední scéna): co většina lidí o momentu neví.
NIKDY HOLÝ SESTŘIH: každá scéna má vlastní mluvený text i nápis na obrazovce. Záběry jsou jen podklad pro příběh.`,
    pole: "\"odpoved\" = prázdný text. \"moznosti\" = prázdné pole.",
    otazka: "osobní vzpomínka diváka, např. „Kde jsi tenhle gól viděl ty?“",
    komentar: "přidej jeden další detail k momentu a zeptej se na vzpomínky diváků",
  },
  sranda: {
    nazev: "Sranda a hlášky",
    popis: "Vtipné momenty a legendární hlášky z hokeje.",
    hook: "hláška nebo absurdní situace, např. „Tohle řekl rozhodčímu a nedostal trest“",
    stavba: `1. HÁČEK (scéna 1): hláška nebo absurdní situace, rovnou bez úvodu.
2. SITUACE (střední scény): kdo, kdy, kde a proč to bylo vtipné. Krátce, s rytmem pointy.
3. POINTA (předposlední scéna): rozuzlení nebo nejlepší hláška na konec.
Citace JEN přesně podle faktů ze seznamu (jinak do "nejiste"). Humor bez zesměšňování zranění, tragédií a bez urážek.`,
    pole: "\"odpoved\" = prázdný text. \"moznosti\" = prázdné pole.",
    otazka: "nejlepší hláška nebo moment podle diváka, např. „Kterou hlášku z kabiny si pamatuješ ty?“",
    komentar: "přidej další krátkou hlášku nebo vtipný detail a vyzvi diváky, ať napíšou svou oblíbenou",
  },
  vedel: {
    nazev: "„Věděl jsi?“",
    popis: "Jeden překvapivý fakt s pointou.",
    hook: "„Věděl jsi, že …?“ s tou nečekanou částí na obrazovce",
    vedel: true,
    stavba: `1. HÁČEK (scéna 1): jeden překvapivý fakt („Věděl jsi, že …?“). Na obrazovce ta nečekaná část.
2. KONTEXT (scéna 2): proč je to překvapivé (co by člověk čekal).
3. DŮKAZ (střední scény): konkrétní čísla, data, jména, které fakt potvrzují. Jen JEDEN fakt, žádný výčet.
4. POINTA (předposlední scéna): nečekaný důsledek nebo souvislost, která fakt uzavře.`,
    pole: "\"odpoved\" = prázdný text. \"moznosti\" = prázdné pole.",
    otazka: "jestli to divák věděl nebo zná podobný fakt, např. „Věděl jsi to, nebo jsi slyšel poprvé?“",
    komentar: "přidej jeden související fakt navíc a zeptej se, jestli o tom diváci věděli",
  },
};
const jeNovyFormat = (f) => !!f && f !== "dokument" && !!FORMATY[f];
const formatProjektu = () => (jeNovyFormat(p?.format) ? FORMATY[p.format] : null);
const nazevFormatu = (proj) => {
  const f = FORMATY[proj?.format] || FORMATY.dokument;
  return `${f.nazev}${proj?.format === "napadne" && f.varianty?.[proj.varianta] ? ` · ${f.varianty[proj.varianta].replace(/ \(.*\)/, "")}` : ""}`;
};

const ZAKAZANE_TAGY = /^#?(fyp|fy|fypage|foryou|foryoupage|forupage|viral|viralvideo|viralreels|reels|reel|reelsinstagram|instareels|explore|explorepage|trending|trend|tiktok|xyzbca|instagood|followme|like4like)$/i;
const UPOUTAVKY = [
  /už\s+brzy/i, /\bnov[éeý]\w*\s+vide/i, /tohle\s+bude\s+jízda/i, /\bvideo\s+o\b/i, /\bcel[éeá]\s+video/i,
  /sleduj(te)?\s+až\s+do\s+konce/i, /na\s+konci\s+(tě|vás)/i, /nepřeskakuj/i, /čekej\s+na\s+konec/i, /\bdíl\s+\d+\s+už/i,
  /připrav(te)?\s+se/i, /youtube|youtu\.be/i,
];
const slovaBez = (t) => String(t || "").replace(/\*/g, "").split(/\s+/).filter(Boolean);

// Upravené hashtagy pro nové formáty: 3–5 konkrétních, #hokej vždy, žádné #fyp #foryou #viral.
function hashtagyFormatu(seznam) {
  const out = [];
  for (const t of AI().cisteHashtagy(seznam || [])) {
    const tag = `#${t.replace(/^#+/, "").toLowerCase()}`;
    if (ZAKAZANE_TAGY.test(tag) || out.includes(tag)) continue;
    out.push(tag);
  }
  if (!out.includes("#hokej")) out.unshift("#hokej");
  return out.slice(0, 5);
}

// Odkaz na YouTube: nejvýš jedna věta, na konci popisku (před závěrečnou otázkou a hashtagy).
const RE_YT_VETA = /^\s*(▶️?\s*)?(Celé video|Celý příběh|Video)[^\n]*(youtube|youtu\.be)[^\n]*$/im;
function vlozYtOdkaz(text, url) {
  const casti = String(text || "").split(/\n\s*\n/).map((x) => x.trim()).filter((x) => x && !RE_YT_VETA.test(x));
  const u = String(url || "").trim();
  if (!/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(u)) return casti.join("\n\n");
  const veta = `Celé video najdeš na YouTube: ${u}`;
  const jeTagy = (c) => /^(#[\p{L}\p{N}_]+\s*)+$/u.test(c) || /^ℹ️/.test(c);
  let i = casti.length;
  while (i > 0 && jeTagy(casti[i - 1])) i--;
  if (i > 0 && /\?\s*$/.test(casti[i - 1])) i--; // závěrečná otázka zůstane poslední
  casti.splice(i, 0, veta);
  return casti.join("\n\n");
}

function slozPopisekFormatu(sc) {
  const telo = String(sc.teloPopisku || "").replace(/https?:\/\/\S+/g, "").replace(/(^|\s)#[\p{L}\p{N}_]+/gu, "").replace(/[ \t]+\n/g, "\n").trim();
  const casti = [telo];
  if (sc.manychat?.slovo && MC().vetaVyzvy) casti.push(MC().vetaVyzvy(sc.manychat));
  if (sc.otazka) casti.push(sc.otazka);
  return vlozYtOdkaz(casti.filter(Boolean).join("\n\n"), p.ytOdkaz);
}

// ------------------------------------------------- historie a duplicity --
const KLIC_HIST = "dhpf_reels_historie";
function historieReels() { try { return JSON.parse(localStorage.getItem(KLIC_HIST)) || []; } catch { return []; } }
function ulozHistoriiReels(h) { try { localStorage.setItem(KLIC_HIST, JSON.stringify(h.slice(0, 300))); } catch { /* nic */ } }
function zaznamProjektu(proj) {
  const sc = proj.scenar || {};
  return {
    id: proj.id, format: proj.format || "dokument", varianta: proj.varianta || "", tema: proj.tema || proj.nazev || "",
    hook: String(proj.sceny?.[0]?.titulek || sc.hooky?.[sc.hook]?.obrazovka || "").replace(/\*/g, ""),
    popisek: String(sc.teloPopisku || sc.popisek || "").split("\n")[0].slice(0, 200),
    otazka: sc.otazka || "", datum: proj.vytvoreno || Date.now(),
  };
}
function zapisDoHistorie(proj) {
  if (!proj?.id || proj.upoutavka) return;
  const h = historieReels().filter((x) => x.id !== proj.id);
  h.unshift(zaznamProjektu(proj));
  ulozHistoriiReels(h);
}
const normal = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ");
const STOP = new Set(["ktery", "ktera", "ktere", "jako", "prvni", "kdyz", "jaky", "jake", "jakeho", "proti", "nebo", "tenhle", "tohle", "jsou", "jsem", "jsi", "byl", "byla", "bylo", "the", "and", "pro", "jak", "kdo", "napadne", "rekne", "vedel"]);
const klicova = (t) => new Set(normal(t).split(/\s+/).filter((w) => (w.length >= 3 || /^\d+$/.test(w)) && !STOP.has(w)));
function podobnost(a, b) {
  const A = klicova(a), B = klicova(b);
  if (!A.size || !B.size) return 0;
  let spol = 0;
  for (const w of A) if (B.has(w)) spol++;
  return spol / Math.min(A.size, B.size);
}
// Vrátí záznamy z historie, které se tématem, háčkem nebo popiskem moc podobají (nad 0,7 shody klíčových slov).
function najdiDuplicity(z, prah = 0.7) {
  const out = [];
  for (const h of historieReels()) {
    if (h.id === z.id) continue;
    const shody = [];
    if (z.tema && h.tema && podobnost(z.tema, h.tema) >= prah) shody.push("téma");
    if (z.hook && h.hook && podobnost(z.hook, h.hook) >= prah) shody.push("háček");
    if (z.popisek && h.popisek && podobnost(z.popisek, h.popisek) >= prah) shody.push("popisek");
    if (z.otazka && h.otazka && normal(z.otazka).trim() === normal(h.otazka).trim()) shody.push("otázka do komentářů");
    if (shody.length) out.push({ h, shody });
  }
  return out;
}
const datumH = (d) => new Date(d).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" });
function duplicityText(d) {
  const t = d.slice(0, 3).map(({ h, shody }) => `„${h.tema.slice(0, 60)}“ (${(FORMATY[h.format] || FORMATY.dokument).nazev}, ${datumH(h.datum)}): stejné ${shody.join(", ")}`).join("; ");
  return d.length > 3 ? `${t} a další ${d.length - 3}` : t;
}

// starší projekty se do historie doplní jednou při startu
async function doplnHistoriiZProjektu() {
  try {
    const h = historieReels();
    const ids = new Set(h.map((x) => x.id));
    const vse = (await U.vsechny("projekty")).filter((x) => !ids.has(x.id) && !x.upoutavka && x.sceny?.length);
    if (!vse.length) return;
    ulozHistoriiReels([...h, ...vse.map(zaznamProjektu)].sort((a, b) => b.datum - a.datum));
    vykresliHistoriiReels();
  } catch { /* nic */ }
}
function vykresliHistoriiReels() {
  const el = $("#rHistorieReels");
  if (!el) return;
  const h = historieReels();
  if ($("#rHistorieReelsPocet")) $("#rHistorieReelsPocet").textContent = h.length ? `(${h.length})` : "";
  el.innerHTML = h.length ? h.slice(0, 60).map((x) => `<div class="r-projekt"><div><b>${esc(x.tema.slice(0, 80))}</b><br><small class="muted">${esc((FORMATY[x.format] || FORMATY.dokument).nazev)} · ${datumH(x.datum)}${x.hook ? ` · 📺 ${esc(x.hook)}` : ""}</small></div>
      <span class="radek"><button type="button" class="btn small ghost" data-r-histsmaz="${esc(x.id)}" title="Odebrat z historie">✕</button></span></div>`).join("")
    : '<p class="muted">Zatím žádné reels. Každý napsaný scénář se sem uloží a aplikace upozorní, když se téma nebo text opakuje.</p>';
}

// --------------------------------------------- kontrola pravidel formátu --
function kontrolaFormatu(proj = p) {
  const sc = proj.scenar || {};
  const body = [];
  const pridej = (stav, text) => body.push({ stav, text });
  const hk = String(proj.sceny?.[0]?.titulek || "").replace(/\*/g, "").trim();
  const n = slovaBez(hk).length;
  if (!hk) pridej("chyba", "Háček na obrazovce chybí (nápis u scény 1).");
  else if (n > 8) pridej("chyba", `Háček má ${n} slov, limit je 8: „${hk}“. Zkrať nápis u scény 1.`);
  else pridej("ok", `Háček na obrazovce má ${n} slov (max 8) a ukáže se hned od první vteřiny.`);
  if (proj.vzhled?.hacek === false) pridej("varovani", "Háček na obálce je ve Střihu vypnutý, velký text na začátku se nezobrazí.");
  const vadne = [];
  (proj.sceny || []).forEach((s, i) => {
    const t = `${s.text} ${s.titulek}`;
    const nalez = UPOUTAVKY.filter((re) => re.test(t));
    if (nalez.length) vadne.push(i + 1);
  });
  if (vadne.length) pridej("chyba", `Upoutávka nebo zmínka o jiném videu ve scénách ${vadne.join(", ")}. Reel musí bavit sám o sobě, přepiš je.`);
  else pridej("ok", "Žádné upoutávky typu „Už brzy nové video“, reel stojí sám o sobě.");
  if (proj.format === "highlight" || proj.format === "sranda") {
    const holy = (proj.sceny || []).map((s, i) => (!slovaBez(s.text).length || !String(s.titulek || "").trim() ? i + 1 : 0)).filter(Boolean);
    if (holy.length) pridej("chyba", `Scény ${holy.join(", ")} nemají vlastní text nebo nápis. Žádný holý sestřih, každá scéna potřebuje kontext.`);
    else pridej("ok", "Každá scéna má vlastní text i nápis, není to holý sestřih.");
  }
  const popisek = String(sc.popisek || "");
  const casti = popisek.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  const tagyVPopisku = casti.filter((c) => /^(#[\p{L}\p{N}_]+\s*)+$/u.test(c));
  const text = casti.filter((c) => !tagyVPopisku.includes(c) && !/^ℹ️/.test(c));
  if (/\?\s*$/.test(text[text.length - 1] || "")) pridej("ok", `Popisek končí otázkou: „${text[text.length - 1]}“`);
  else pridej("chyba", "Popisek nekončí otázkou do komentářů. Dej otázku na úplný konec textu (před hashtagy).");
  const yt = (popisek.match(/youtube\.com|youtu\.be|YouTube/g) || []).length;
  const ytVety = popisek.split(/\n+/).filter((r) => /youtube|youtu\.be/i.test(r));
  if (ytVety.length > 1 || yt > 2) pridej("chyba", "YouTube je v popisku víc než jednou. Nech jen jednu větu s odkazem na konci.");
  else if (ytVety.length) pridej("ok", "Odkaz na YouTube je v popisku jednou větou na konci.");
  const tagy = [...new Set([...(sc.hashtagy || []), ...tagyVPopisku.join(" ").split(/\s+/)].map((t) => t.toLowerCase()).filter((t) => t.startsWith("#")))];
  const zakazane = tagy.filter((t) => ZAKAZANE_TAGY.test(t));
  if (zakazane.length) pridej("chyba", `Zakázané obecné hashtagy: ${zakazane.join(" ")}. Nahraď je hráčem, klubem nebo turnajem.`);
  else if (tagy.length < 3 || tagy.length > 5) pridej("varovani", `Hashtagů je ${tagy.length}, doporučeno 3 až 5 konkrétních (#hokej + hráč nebo turnaj).`);
  else if (!tagy.includes("#hokej")) pridej("varovani", "Chybí #hokej.");
  else pridej("ok", `${tagy.length} konkrétních hashtagů: ${tagy.join(" ")}`);
  if (String(sc.prvniKomentar || "").trim()) pridej("ok", "Připnutý komentář je připravený.");
  else pridej("varovani", "Chybí připnutý komentář.");
  if (proj.format === "debata" && (sc.moznosti || []).length !== 2) pridej("varovani", "Debata potřebuje přesně dvě odpovědi.");
  if (["kviz", "poznavacka"].includes(proj.format)) {
    const odp = String(sc.odpoved || "").trim();
    if (!odp) pridej("varovani", "Chybí odpověď, která má zaznít na konci.");
    else {
      const prvni = `${proj.sceny?.[0]?.text || ""} ${hk}`;
      const k = [...klicova(odp)].filter((w) => w.length >= 4 || /^\d{4}$/.test(w));
      if (k.length && k.filter((w) => klicova(prvni).has(w)).length >= Math.max(2, Math.ceil(k.length / 2))) pridej("varovani", "Háček možná prozrazuje odpověď. Ta má zaznít až na konci.");
    }
  }
  const dup = najdiDuplicity(zaznamProjektu(proj));
  if (dup.length) pridej("varovani", `Možná duplicita: ${duplicityText(dup)}.`);
  else pridej("ok", "Téma ani háček se s historií reels neopakují.");
  return body;
}

function vystupText() {
  const sc = p.scenar, osa = R.casovaOsa(p);
  const hk = String(p.sceny[0]?.titulek || "").replace(/\*/g, "");
  return [`FORMÁT: ${nazevFormatu(p)}`, `TÉMA: ${p.tema}`, `HOOK NA OBRAZOVCE: ${hk}`, "",
    "SCÉNÁŘ PO VTEŘINÁCH",
    ...osa.segmenty.map((seg) => `${cas(seg.od)}–${cas(seg.do)}  ${seg.scena.titulek ? `[${seg.scena.titulek.replace(/\*/g, "")}] ` : ""}${seg.scena.text.replace(/\*/g, "")}`),
    sc.odpoved ? `\nODPOVĚĎ: ${sc.odpoved}` : "", (sc.moznosti || []).length ? `MOŽNOSTI: ${sc.moznosti.join(" / ")}` : "",
    "", "POTŘEBNÉ ZÁBĚRY A FOTKY", ...p.sceny.map((s, i) => `${i + 1}. ${s.zaber}`), "",
    "POPISEK", sc.popisek || "", "", `HASHTAGY: ${(sc.hashtagy || []).join(" ")}`, "", "PŘIPNUTÝ KOMENTÁŘ", sc.prvniKomentar || ""].filter((x) => x !== null).join("\n");
}

function vykresliVystupFormatu() {
  const el = $("#rVystupFormatu");
  if (!el || !p) return;
  const F = jeNovyFormat(p.scenar?.format) ? FORMATY[p.scenar.format] : null;
  if (!F || !p.sceny.length) {
    const dup = p.sceny.length ? najdiDuplicity(zaznamProjektu(p)) : [];
    el.innerHTML = dup.length ? `<ul class="overeni"><li class="r-qc varovani"><span>⚠️</span><div>Možná duplicita: ${esc(duplicityText(dup))}.</div></li></ul>` : "";
    return;
  }
  const sc = p.scenar, osa = R.casovaOsa(p);
  const ikona = { ok: "✅", varovani: "⚠️", chyba: "⛔" };
  const hk = String(p.sceny[0]?.titulek || "").replace(/\*/g, "");
  el.innerHTML = `<div class="r-vystup-formatu">
    <h3 class="r-h3" style="margin-top:0">Výstup reelu</h3>
    <dl>
      <dt>Formát</dt><dd>${esc(nazevFormatu(p))}</dd>
      <dt>Hook na obrazovce</dt><dd><b>${esc(hk)}</b> <small class="muted">(${slovaBez(hk).length} slov, 0:00–${cas(osa.segmenty[0]?.do || 0)})</small></dd>
      <dt>Scénář po vteřinách</dt><dd><ol>${osa.segmenty.map((seg) => `<li><b>${cas(seg.od)}–${cas(seg.do)}</b> ${seg.scena.titulek ? `<span class="r-hook-obr" style="margin:0">📺 ${esc(seg.scena.titulek.replace(/\*/g, ""))}</span> ` : ""}${esc(seg.scena.text.replace(/\*/g, ""))}</li>`).join("")}</ol></dd>
      ${sc.odpoved ? `<dt>Odpověď (na konci)</dt><dd>${esc(sc.odpoved)}</dd>` : ""}
      ${(sc.moznosti || []).length ? `<dt>Dvě odpovědi</dt><dd>${sc.moznosti.map(esc).join(" / ")}</dd>` : ""}
      <dt>Potřebné záběry a fotky</dt><dd><ol>${p.sceny.map((s) => `<li>${esc(s.zaber || "?")}</li>`).join("")}</ol></dd>
      <dt>Popisek</dt><dd>${esc(sc.popisek || "")}</dd>
      <dt>Hashtagy</dt><dd>${esc((sc.hashtagy || []).join(" "))}</dd>
      <dt>Připnutý komentář</dt><dd>${esc(sc.prvniKomentar || "")}</dd>
    </dl>
    <h3 class="r-h3">Kontrola pravidel</h3>
    <ul class="overeni">${kontrolaFormatu().map((b) => `<li class="r-qc ${b.stav}"><span>${ikona[b.stav]}</span><div>${esc(b.text)}</div></li>`).join("")}</ul>
    <textarea id="rVystupText" hidden>${esc(vystupText())}</textarea>
    <div class="akce" style="margin-top:6px"><button type="button" class="btn btn-sekundarni" data-kopiruj="#rVystupText">📋 Kopírovat celý výstup</button></div>
  </div>`;
}

// výběr formátu (krok 1 i krok 3 – stejné hodnoty)
function naplnFormaty() {
  $$("[data-r-format]").forEach((sel) => {
    if (!sel.options.length) sel.innerHTML = Object.entries(FORMATY).map(([k, f]) => `<option value="${k}">${esc(f.nazev)}</option>`).join("");
  });
  $$("[data-r-varianta]").forEach((sel) => {
    if (!sel.options.length) sel.innerHTML = Object.entries(FORMATY.napadne.varianty).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  });
}
// koren = krok 1 (nový reel) nebo krok 3 (otevřený projekt) – každý má vlastní přepínač
function ukazFormat(format, varianta, koren = document) {
  if (!koren) return;
  const f = FORMATY[format] ? format : "dokument";
  $$("[data-r-format]", koren).forEach((s) => { s.value = f; });
  $$("[data-r-varianta]", koren).forEach((s) => { s.value = varianta || "pismeno"; });
  $$("[data-r-varianta-obal]", koren).forEach((el) => { el.hidden = f !== "napadne"; });
  $$("[data-r-yt-obal]", koren).forEach((el) => { el.hidden = !jeNovyFormat(f); });
  const pop = $("#rFormatPopis", koren);
  if (pop) pop.textContent = FORMATY[f].popis;
}

const SCHEMA_SCENAR = {
  type: "object",
  properties: {
    hooky: { type: "array", items: { type: "object", properties: { text: { type: "string" }, sila: { type: "integer" }, obrazovka: { type: "string" }, vzorec: { type: "string" } }, required: ["text", "sila", "obrazovka", "vzorec"] } },
    vybrany: { type: "integer" },
    sceny: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" }, titulek: { type: "string" }, zaber: { type: "string" },
          dotazy: { type: "object", properties: Object.fromEntries(LANG.map((l) => [l, { type: "string" }])), required: LANG },
          fakta: { type: "array", items: { type: "integer" } },
        },
        required: ["text", "titulek", "zaber", "dotazy", "fakta"],
      },
    },
    cta: { type: "string" }, cta_obrazovka: { type: "array", items: { type: "string" } },
    popisek: { type: "string" },
    hashtagy: { type: "array", items: { type: "string" } },
    prvni_komentar: { type: "string" }, alt_text: { type: "string" },
    nejiste: { type: "array", items: { type: "string" } },
    manychat: { type: "object", properties: { slovo: { type: "string" }, odmena: { type: "string" }, dm: { type: "string" }, verejne: { type: "array", items: { type: "string" } } }, required: ["slovo", "odmena", "dm", "verejne"] },
  },
  required: ["hooky", "vybrany", "sceny", "cta", "cta_obrazovka", "popisek", "hashtagy", "prvni_komentar", "alt_text", "nejiste", "manychat"],
};

const CIL_CTA = {
  manychat: "napsat KLÍČOVÉ SLOVO do komentářů – ManyChat mu pošle do zpráv slíbený bonus (pokračování příběhu, fakta navíc)",
  sledovat: "sledovat Deník hokeje (follow)",
  ulozit: "uložit si reel (save) – „ulož si to, ať to máš po ruce“",
  komentovat: "napsat do komentářů svůj názor (otázka, na kterou jde odpovědět jedním slovem nebo jménem)",
  sdilet: "poslat reel kamarádovi, který to musí vidět",
};
const MC = () => window.DHManyChat || {};
function tlacitkoOutra() {
  if (p?.cilCta === "manychat") return p.scenar?.manychat?.slovo ? `Napiš ${p.scenar.manychat.slovo}` : "Napiš do kom.";
  return { sledovat: "Sledovat", ulozit: "Uložit si", komentovat: "Napiš názor", sdilet: "Poslat dál" }[p?.cilCta] || "Sledovat";
}
const TONY = {
  dokument: "klidný, sebevědomý dokumentární vypravěč (jako sportovní dokument ČT)",
  napeti: "napínavý příběh s gradací a pointou",
  vycet: "výčet (např. 5 rekordů) – každá scéna jeden bod, jasně očíslovaný",
  kontroverze: "kontroverzní moment – fakta z obou stran, bez senzacechtivosti",
};

// Hlídač AI frází (podle „humanizer“ – Signs of AI writing): najde typické prázdné obraty ve scénáři.
const AI_FRAZE = [
  [/\bnejen\b[^.!?]{0,60}\bale\b/i, "nejen… ale"], [/\bnení to jen\b|\bnebyl(?:a|o)? to jen\b|\bto není jen\b/i, "není to jen…"],
  [/\blegendární|\bikonick|\bneuvěřiteln|\bepick|\bfenomén/i, "nafouknutý přívlastek"],
  [/zapsal(?:a|o|i)? se do historie|navždy změnil|nesmazateln|klíčovou roli|posunul(?:a|i)? hranice|odkaz žije|dech beroucí|magick/i, "nafouknutá fráze"],
  [/zbytek je historie|a to je hokej|jedno je jisté|a to není vše|připravte se|věděli jste|pojďme/i, "prázdná fráze"],
  [/[—–]/, "pomlčka"],
];
function najdiAIFraze(text) { return AI_FRAZE.filter(([re]) => re.test(text || "")).map(([, n]) => n); }

// Druhé kolo: scény s AI frázemi AI přepíše (fakta, čísla a jména se nemění).
async function odstranAIFraze() {
  const vadne = p.sceny.map((s, i) => ({ i, text: s.text, fraze: najdiAIFraze(s.text) })).filter((x) => x.fraze.length);
  if (!vadne.length || !AI()?.maKlic()) return 0;
  try {
    const r = await AI().gemini({
      system: `Jsi editor mluveného textu hokejových reelů Deníku hokeje. Přepisuješ věty tak, aby zněly jako člověk, který o hokeji ví, ne jako chatbot.
Pravidla: žádné „nejen… ale“, „není to jen“, žádné nafouknuté přívlastky (legendární, ikonický, neuvěřitelný, epický), žádné prázdné fráze, žádné pomlčky.
Fakta, čísla, jména, data a *hvězdičky* u klíčových slov zachovej. Nepřidávej nic nového. Délka zhruba stejná nebo kratší. Mluvená čeština, krátké věty.`,
      zadani: JSON.stringify(vadne.map((x) => ({ i: x.i, text: x.text, problem: x.fraze }))),
      schema: { type: "object", properties: { sceny: { type: "array", items: { type: "object", properties: { i: { type: "integer" }, text: { type: "string" } }, required: ["i", "text"] } } }, required: ["sceny"] },
      teplota: 0.4,
    });
    let n = 0;
    for (const x of r.sceny || []) {
      const s = p.sceny[x.i];
      if (!s || !x.text?.trim() || x.text.length > s.text.length * 1.4 + 20) continue;
      s.text = x.text.trim(); prepocitejTitulky(s); n++;
    }
    return n;
  } catch (e) { console.warn("Přepis AI frází selhal:", e?.message); return 0; }
}

async function napisScenar() {
  if (!AI().maKlic()) { zprava("#rScenarZprava", 'Scénář potřebuje AI klíč (Claude nebo Gemini). <a href="#" data-jdi-na-ai>Nastavit</a>', "chyba"); return; }
  const fakta = p.vyzkum.fakta.map((f, i) => ({ ...f, i })).filter((f) => f.pouzit !== false && f.jistota !== "rozpor");
  const nSc = SCEN[p.delka] || 10;
  const slov = Math.round(p.delka * 1.6); // hlas Piper mluví ~1,7 slova/s včetně pauz mezi scénami
  p.cilCta = $("#rCilCta")?.value || p.cilCta || "manychat";
  const F = formatProjektu();
  const uzBylo = historieReels().filter((h) => h.id !== p.id).slice(0, 20);
  const b = $("#rNapsat"); b.disabled = true;
  zprava("#rScenarZprava", "AI píše český scénář… (obvykle 5–20 s)");
  try {
    const r = await AI().gemini({
      system: `Jsi hokejový historik a scenárista Deníku hokeje. ${F ? `Píšeš voiceover krátkého reelu ve formátu ${F.nazev} z autentických záběrů a fotek. ${F.popis}` : "Píšeš voiceover krátkého DOKUMENTÁRNÍHO reelu z autentických záběrů."}
VŠECHNO piš česky: přirozená, plynulá, profesionální čeština pro české publikum (žádné slovakismy, žádné doslovné překlady, žádné AI fráze
typu „pojďme se podívat“, žádný clickbait, který text nesplní).
Pravidla:
- Používej JEN fakta ze seznamu (čísla, data, skóre, citace přesně). Co ze seznamu nevyplývá, nepiš. Pochybnosti dej do "nejiste".
- Přesně ${nSc} scén. Voiceover má CELKEM ${slov} slov (±10 %, ≈ ${p.delka} s) – to je tvrdý limit, delší text se do reelu nevejde.
  Jedna scéna = jeden záběr = nejvýš ${Math.ceil(slov / nSc) + 3} slov (jedna krátká věta, výjimečně dvě).
${F ? `STAVBA REELU (formát ${F.nazev}):
${F.stavba}
` : `STAVBA REELU (osvědčená struktura krátkých videí):
1. HÁČEK (scéna 1, 0–3 s): to nejsilnější z celého příběhu hned na začátku – pointa háčku zazní do 1,5 s. Do 10 slov.
   Z prvního slova musí být jasné, že jde o HOKEJ a o KOHO (jméno, klub, NHL, draft…), a proč u toho zůstat.
2. KONTEXT (scéna 2): o co jde, proč na tom záleží (sázka, napětí).
3. HODNOTA (střední scény): konkrétní momenty – čísla, jména, okamžiky. Každá scéna JEDNA nová informace, příběh se posouvá dopředu.
4. POINTA (předposlední scéna): zapamatovatelné vyvrcholení nebo překvapení.
`}${F ? "Poslední scéna = " : "5. "}VÝZVA (poslední scéna): věta s DŮVODEM + jedna jasná výzva, mluvená česky, krátce (např. „Takových příběhů má hokej stovky. Sleduj Deník hokeje.“).
   Jen JEDNA výzva (${CIL_CTA[p.cilCta] || CIL_CTA.manychat}).${p.cilCta === "manychat" ? ` Mluvená výzva: „Napiš do komentářů SLOVO a pošlu ti …“ (SLOVO a odměna z "manychat").
   Na závěrečné kartě (cta_obrazovka): 1. řádek „Napiš SLOVO“, 2. řádek co přijde do zpráv (max 6 slov).` : ` Nikdy neslibuj nic, co účet neposílá (žádné „napiš slovo a pošlu ti…“).`}
${MC().PRAVIDLA_MC || ""}
${AI().MARKETING || ""}
- NADČASOVOST: reel musí fungovat i za rok (žádné „dnes“, „letos“, „tento týden“, aktuální tabulky). Konkrétní roky místo „před X lety“.
${F ? `PRAVIDLA FORMÁTU (platí vždy):
- Háček je VELKÝ TEXT na obrazovce hned v 1. až 2. vteřině: "obrazovka" má NEJVÝŠ 8 SLOV (tvrdý limit). Každý háček musí odpovídat formátu: ${F.hook}.
- Video musí bavit samo o sobě, je to hotový obsah, ne reklama na jiné video. ZAKÁZANÉ jsou upoutávky a sliby
  („Už brzy nové video“, „Tohle bude jízda!“, „Video o…“, „Celé video na YouTube“, „Sleduj až do konce“, „Na konci tě to dostane“).
  Ve scénách ani v nápisech nezmiňuj YouTube ani jiná videa.
- ${F.pole}
` : ""}HÁČKY: dej 8 variant, každou podle jiného vzorce – příběhová otázka s kontrastem · šokující číslo · pád/vzestup · konkrétní okamžik ·
nedokončená zápletka · odvážné tvrzení · „výsledek napřed“. Každý háček: mluvená verze do 10 slov, "vzorec", síla 1–10.
"obrazovka" = TITULEK PRVNÍHO SNÍMKU (= obálka reelu, to, co lidi uvidí v mřížce i ve feedu): ${F ? "3–8 slov (víc NE)" : "5–10 slov"}, normálním pravopisem
(ne verzálkami), otázka nebo šokující fakt s kontrastem; tu část, která má bouchnout, dej do *hvězdiček* (zvýrazní se červeně).
DATA ÚČTU: nejlepší příspěvek měl titulek „Jak jednička draftu 1986 skončila na *úplném dně?*“ – 13× víc zobrazení než obecné
„Legenda Slovenska na světové úrovni“ a reely začínající štítkem bez napětí („Žena v televizi“, „Hlavní televizní přenos“) skoro nikdo nedokoukal.
Proto: KONKRÉTNÍ člověk/klub + KONTRAST (nahoře → dole, nikdo → hvězda, rekord → zákaz) + nevyřčená odpověď.
ZAKÁZANÉ háčky: obecné štítky a tvrzení bez napětí („Legenda na světové úrovni“, „Žena v televizi“, „Příběh, který…“, „Hokejová ikona“).
Vyber nejlepší (vybrany = index) – vítězí ten, u kterého fanoušek MUSÍ zjistit odpověď.
Zakázané začátky: „Věděli jste, že“, „Dnes si povíme“, „Pojďme“, „Tohle je příběh“.${F?.vedel ? " Výjimka pro tento formát: háček smí začít „Věděl jsi, že…“ (tykání)." : ""}
ŽÁDNÉ AI FRÁZE (text musí znít jako člověk, který o hokeji ví, ne jako chatbot):
- žádné „nejen… ale i“, „není to jen X, je to Y“, „nebyl to jen zápas“ – řekni rovnou, co se stalo;
- žádné prázdné závěry, které jen opakují předchozí větu („A to je hokej.“, „Navždy.“, „Zbytek je historie.“);
- žádné nafouknuté výrazy: legendární, ikonický, neuvěřitelný, epický, fenomén, zapsal se do historie, navždy změnil, nesmazatelná stopa,
  klíčovou roli, posunul hranice, symbol, odkaz žije dál, magický, dech beroucí. Místo přívlastku dej FAKT (číslo, jméno, místo, okamžik);
- žádné trojice jen pro rytmus („rychlost, síla a vůle“), žádné pomlčky v mluveném textu;
- žádné řečnické úvody („Věděli jste“, „Pojďme“, „Připravte se“, „A to není vše“).
Každá věta musí přinést novou informaci. Konkrétní detail (kdo, kdy, kolik, kde) je vždy lepší než emoce.
MLUVENÝ TEXT: krátké věty k vyslovení nahlas, žádná vata, žádné opakování. Čte se plynule jako jeden souvislý komentář –
navazuj scény spojkami a pointami („Jenže…“, „O rok později…“), ať hlas plyne a střihy sedí na slovo.
- V každé scéně 1–2 klíčová slova obal *hvězdičkami* (zvýrazní se v titulcích).
- "zaber" = KONKRÉTNÍ záběr, který ukazuje přesně to, o čem scéna mluví (hráč při zákroku, střídačka, tabule se skóre, oslava),
  žádné obecné „hokejová atmosféra“. Dva po sobě jdoucí záběry se nesmí opakovat. Každý záběr má svou větu, jinak ho vyhoď.
- "titulek" = NADPIS SCÉNY NA OBRAZOVCE pro diváky bez zvuku (80 % lidí kouká potichu): u KAŽDÉ scény, max 6 slov, je to titulek
  toho momentu, NE přepis mluveného textu. Jedno slovo, které má bouchnout, dej do *hvězdiček*. Zkouška: když si přečteš jen
  nadpisy za sebou, musí dávat smysl celý příběh. U poslední scény je nadpisem výzva (např. „SLEDUJ *DENÍK HOKEJE*“).
  U scény 1 je "titulek" stejný jako "obrazovka" vybraného háčku (velká věta na obálce).
- "zaber" = česky PŘESNĚ jaký autentický záběr má scéna ukazovat (hráč, tým, rok, akce – gól, oslava, rozhovor, televizní přenos).
- "dotazy" = vyhledávací dotazy na ten konkrétní záběr ve více jazycích (cs, en, ru, sv, fi, de, fr): jména, tým, rok, akce,
  slova jako highlights / goal / footage / 1980s game / interview v daném jazyce. Ne jen jméno hráče.
- "fakta" = čísla faktů ze seznamu, ze kterých scéna vychází.
- "cta" = mluvená výzva z poslední scény (stejná slova). "cta_obrazovka" = 2 krátké řádky na závěrečnou kartu
  (1. řádek akce max 4 slova, např. „Sleduj Deník hokeje“; 2. řádek důvod max 6 slov, např. „každý den příběh z historie“).
${F ? `- "popisek" = popisek pod reel česky: první řádek je DRUHÝ háček (jinými slovy než ten mluvený), pak 1–2 krátké odstavce souvislostí, max 400 znaků.
  BEZ hashtagů, BEZ odkazů (odkaz na YouTube případně doplní aplikace sama jednou větou) a BEZ závěrečné otázky (ta jde zvlášť).
- "otazka_komentare" = otázka, kterou popisek KONČÍ: jedna konkrétní otázka do komentářů, na kterou jde odpovědět jménem, číslem nebo jedním slovem
  (${F.otazka}). Končí otazníkem.
- "hashtagy" = 3–5 konkrétních malými písmeny: #hokej + hráč, klub, turnaj nebo rok (např. #jaromirjagr #nagano1998).
  ZAKÁZANÉ: #fyp #foryou #foryoupage #viral #reels #explore #trending a jiné obecné.
- "prvni_komentar" = PŘIPNUTÝ komentář od účtu (jiná věta než otázka v popisku): ${F.komentar}.` : `- Popisek pod reel česky ve stylu účtu: první řádek je DRUHÝ háček (jinými slovy než ten mluvený) ve tvaru „Podmět. Definující věta.“
  (např. „IIHF. Organizace, bez které…“ – nikdy nezačínej číslem ani datem), pak 1–2 odstavce souvislostí, bez emoji a bez otázky, max 500 znaků.
  Hashtagy 4–6 malými písmeny (obecný #hokej, druh, konkrétní téma).
- "prvni_komentar" = první komentář pod reel od účtu: jedna otázka, která rozjede diskusi (názor, ne ano/ne), např. „Kdo byl podle vás větší: Hašek, nebo Roy?“`}
- "alt_text" = popis videa pro nevidomé (1 věta).
Tón: ${TONY[p.ton] || TONY.dokument}.`,
      zadani: `TÉMA: ${p.tema}${F ? `\nFORMÁT: ${nazevFormatu(p)}${p.format === "napadne" ? ` (varianta: ${FORMATY.napadne.varianty[p.varianta || "pismeno"]})` : ""}` : ""}${uzBylo.length ? `\nUŽ JSME DĚLALI (neopakuj stejné háčky, otázky ani úhel pohledu):\n${uzBylo.map((h) => `- ${h.tema}${h.hook ? ` · háček „${h.hook}“` : ""}`).join("\n")}` : ""}\n\nOVĚŘENÁ FAKTA (číslo: fakt):\n${fakta.map((f) => `${f.i}: ${f.text}${f.rok ? ` (${f.rok})` : ""}${f.jistota === "nejiste" ? " [nejisté]" : ""}`).join("\n") || "(žádná rešerše – piš opatrně jen obecně známá fakta a vše sporné dej do nejiste)"}\n\nNapiš scénář.`,
      schema: F ? { ...SCHEMA_SCENAR, properties: { ...SCHEMA_SCENAR.properties, otazka_komentare: { type: "string" }, odpoved: { type: "string" }, moznosti: { type: "array", items: { type: "string" } } }, required: [...SCHEMA_SCENAR.required, "otazka_komentare", "odpoved", "moznosti"] } : SCHEMA_SCENAR,
      teplota: 0.7,
    });
    const idFaktu = (i) => p.vyzkum.fakta[i]?.id;
    p.scenar = {
      hooky: (r.hooky || []).map((h) => ({ text: h.text, sila: h.sila, obrazovka: h.obrazovka || "", vzorec: h.vzorec || "" })),
      hook: Math.max(0, Math.min((r.hooky || []).length - 1, r.vybrany || 0)),
      cta: r.cta || "", popisek: r.popisek || "", hashtagy: AI().cisteHashtagy(r.hashtagy || []), nejiste: r.nejiste || [],
      prvniKomentar: r.prvni_komentar || "", altText: r.alt_text || "",
      manychat: p.cilCta === "manychat" && r.manychat?.slovo ? { ...r.manychat, slovo: MC().cisteSlovo?.(r.manychat.slovo) || r.manychat.slovo } : null,
    };
    if (p.scenar.manychat && MC().uloz) {
      MC().uloz({ ...p.scenar.manychat, tema: p.tema }, "reel");
      p.scenar.popisek = MC().vlozVyzvu(p.scenar.popisek, p.scenar.manychat);
    }
    p.scenar.format = p.format || "dokument";
    if (F) {
      const sc = p.scenar;
      sc.teloPopisku = r.popisek || "";
      let ot = String(r.otazka_komentare || r.prvni_komentar || "").trim();
      if (ot && !/\?\s*$/.test(ot)) ot = `${ot.replace(/[.!…\s]+$/, "")}?`;
      sc.otazka = ot;
      sc.odpoved = ["kviz", "napadne", "poznavacka"].includes(p.format) ? String(r.odpoved || "").trim() : "";
      sc.moznosti = p.format === "debata" ? (r.moznosti || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 2) : [];
      sc.hashtagy = hashtagyFormatu(r.hashtagy);
      sc.popisek = slozPopisekFormatu(sc);
      // háček na obrazovce max 8 slov: když vybraný delší, vezmi nejsilnější kratší
      const kratke = sc.hooky.map((h, i) => ({ h, i })).filter(({ h }) => h.obrazovka && slovaBez(h.obrazovka).length <= 8);
      if (!kratke.some(({ i }) => i === sc.hook) && kratke.length) sc.hook = kratke.sort((a, b) => b.h.sila - a.h.sila)[0].i;
      p.vzhled = p.vzhled || {};
      p.vzhled.hacek = true;
    }
    // závěrečná karta podle výzvy ze scénáře (u upoutávky zůstává vlastní)
    if (!p.upoutavka && Array.isArray(r.cta_obrazovka) && r.cta_obrazovka.filter(Boolean).length) {
      p.vzhled = p.vzhled || {};
      p.vzhled.outroText = r.cta_obrazovka.filter(Boolean).slice(0, 2);
      p.vzhled.outroTlacitko = tlacitkoOutra();
    }
    p.sceny = (r.sceny || []).map((s) => ({
      id: U.noveId("s"), text: s.text, titulek: s.titulek || "", zaber: s.zaber || "",
      dotazy: Object.fromEntries(LANG.map((l) => [l, s.dotazy?.[l] || ""])),
      fakta: (s.fakta || []).map(idFaktu).filter(Boolean),
      klip: null, hlas: null, titulky: [], titulkyRucne: false,
    }));
    if (p.scenar.hooky[p.scenar.hook] && p.sceny[0]) {
      p.sceny[0].text = p.scenar.hooky[p.scenar.hook].text;
      if (p.scenar.hooky[p.scenar.hook].obrazovka) p.sceny[0].titulek = p.scenar.hooky[p.scenar.hook].obrazovka;
    }
    p.sceny.forEach((s) => { s.titulky = R.autoTitulky(s.text, null); });
    vykresliVse(); ulozPozdeji(); obnovNahled();
    const opraveno = await odstranAIFraze();
    if (opraveno) { vykresliScenar(); }
    const dup = najdiDuplicity(zaznamProjektu(p));
    zapisDoHistorie(p); vykresliHistoriiReels();
    if (dup.length) window.DHToast?.(`⚠️ Opakuje se: ${duplicityText(dup)}`, "varovani");
    const odhad = R.casovaOsa(p).celkem;
    zprava("#rScenarZprava", odhad > p.delka * 1.2
      ? `Scénář má ${p.sceny.length} scén, ale odhadem ${Math.round(odhad)} s místo ${p.delka} s – zkrať texty scén (nebo zvol delší reel).`
      : `Scénář má ${p.sceny.length} scén (odhadem ${Math.round(odhad)} s). Uprav ho podle sebe a pokračuj na Záběry.`, odhad > p.delka * 1.2 ? "varovani" : "ok");
  } catch (e) { zprava("#rScenarZprava", esc(e.message), "chyba"); }
  finally { b.disabled = false; }
}

async function prepisScenu(i) {
  const s = p.sceny[i];
  zprava("#rScenarZprava", `Přepisuji scénu ${i + 1}…`);
  try {
    const r = await AI().gemini({
      system: "Jsi scenárista Deníku hokeje. Přepiš jednu scénu voiceoveru přirozenou češtinou. Jen fakta z kontextu, nic nevymýšlej. 1–2 klíčová slova v *hvězdičkách*.",
      zadani: `Téma: ${p.tema}\nPředchozí scéna: ${p.sceny[i - 1]?.text || "(začátek)"}\nTato scéna: ${s.text}\nNásledující scéna: ${p.sceny[i + 1]?.text || "(konec)"}\nZáběr: ${s.zaber}\nNapiš jinou, lepší verzi stejně dlouhou.`,
      schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      teplota: 0.9,
    });
    if (r.text) { s.text = r.text; prepocitejTitulky(s); }
    vykresliScenar(); vykresliHlas(); ulozPozdeji();
    zprava("#rScenarZprava", `Scéna ${i + 1} přepsaná – nezapomeň pro ni znovu vygenerovat hlas.`, "ok");
  } catch (e) { zprava("#rScenarZprava", esc(e.message), "chyba"); }
}

function vykresliScenar() {
  const sc = p.scenar;
  $("#rHooky").innerHTML = sc.hooky.length ? [...sc.hooky.map((h, i) => ({ h, i }))].sort((a, b) => b.h.sila - a.h.sila).map(({ h, i }) => `<label class="check r-hook"><input type="radio" name="rHook" value="${i}" ${i === sc.hook ? "checked" : ""}> <span>${esc(h.text)}${h.obrazovka ? ` <b class="r-hook-obr">📺 ${esc(h.obrazovka.replace(/\*/g, ""))}</b>` : ""} <small class="muted">${h.vzorec ? `${esc(h.vzorec)} · ` : ""}síla ${h.sila}/10</small></span></label>`).join("") : '<p class="muted">Háčky se objeví po napsání scénáře.</p>';
  const slovCelkem = p.sceny.reduce((a, s) => a + s.text.replace(/\*/g, "").split(/\s+/).filter(Boolean).length, 0);
  $("#rScenarStat").textContent = p.sceny.length ? `${p.sceny.length} scén · ${slovCelkem} slov · odhad ${Math.round(R.casovaOsa(p).celkem)} s (cíl ${p.delka} s)` : "";
  $("#rSceny").innerHTML = p.sceny.map((s, i) => `<div class="r-scena" data-i="${i}">
      <div class="slide-hlava"><b>Scéna ${i + 1}${i === 0 ? " · háček" : i === p.sceny.length - 1 ? " · pointa" : ""}</b>
        <span class="ikony"><button type="button" class="ikona" data-r-akce="nahoru" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="ikona" data-r-akce="dolu" ${i === p.sceny.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="ikona" data-r-akce="prepsat" title="Přepsat scénu (AI)">↻</button><button type="button" class="ikona" data-r-akce="smazat">✕</button></span></div>
      <label>Voiceover (česky, *zvýraznění*)<textarea data-r-pole="text" rows="2">${esc(s.text)}</textarea></label>
      <div class="dva"><label>${i === 0 ? "Háček na obálce (1. snímek)" : "Nápis na obrazovce"}<input data-r-pole="titulek" value="${esc(s.titulek)}" placeholder="${i === 0 ? "otázka / šokující fakt, 5–10 slov, *zvýraznění*" : "nepovinné, max 5 slov"}"></label>
      <label>Jaký záběr<input data-r-pole="zaber" value="${esc(s.zaber)}"></label></div>
      <details><summary class="muted">Vyhledávací dotazy (${LANG.filter((l) => s.dotazy?.[l]).length} jazyků)</summary>
        <div class="r-dotazy">${LANG.map((l) => `<label>${l}<input data-r-dotaz="${l}" value="${esc(s.dotazy?.[l] || "")}"></label>`).join("")}</div></details>
    </div>`).join("");
  $("#rPopisekReel").value = [sc.popisek, sc.hashtagy.join(" ")].filter(Boolean).join("\n\n");
  if ($("#rPrvniKomentar")) $("#rPrvniKomentar").value = sc.prvniKomentar || "";
  if ($("#rManyChat")) $("#rManyChat").innerHTML = sc.manychat?.slovo && MC().boxHtml ? MC().boxHtml(sc.manychat) : "";
  if ($("#rOutro1")) { const o = p.vzhled?.outroText || []; $("#rOutro1").value = o[0] || ""; $("#rOutro2").value = o[1] || ""; }
  vykresliVystupFormatu();
}

// ---------------------------------------------------------------- 4. záběry --

const zabery = (s) => R.zaberySceny(s);
const pouziteKlipy = () => new Set(p.sceny.flatMap((s) => zabery(s).map((z) => z.klipId)));
const MAX_DALSICH = 3;

const STAV_LIC = { volna: ["ok", "✅ volná licence"], prava: ["ok", "✅ práva potvrzena"], neovereno: ["warn", "⚠️ práva neověřena"], chranena: ["err", "🔒 jen se svolením"], "cc-yt": ["ok", "ⓒ CC BY – lze použít s kreditem"] };

const nactiVolbu = (k) => { try { return localStorage.getItem(k) === "1"; } catch { return false; } };
const ulozVolbu = (k, ano) => { try { if (ano) localStorage.setItem(k, "1"); else localStorage.removeItem(k); } catch { /* nic */ } };
// jde rovnou do střihu: volná licence k načtení (Commons…), nebo CC BY video z YouTube (stáhne runner)
const jdeStahnout = (v) => v.lze?.pouzit && (v.lze.stahnout === true || (v.zdroj === "youtube" && v.licence?.stav === "cc-yt"));

function kartaVysledku(v, i) {
  // starší uložené výsledky z YouTube/webu: stažený soubor jde vložit ručně
  if ((v.zdroj === "youtube" || v.zdroj === "web") && !v.lze.stahnout) v.lze = { ...v.lze, stahnout: "rucne" };
  const [tr, lic] = STAV_LIC[v.licence?.stav] || STAV_LIC.neovereno;
  return `<div class="r-vysledek">
    <div class="r-nahledovka">${v.nahled ? `<img src="${esc(v.nahled)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : "<span>bez náhledu</span>"}${v.delka ? `<em>${delkaText(v.delka)}</em>` : ""}</div>
    <div class="r-vinfo">
      <b title="${esc(v.nazev)}">${esc(v.nazev)}</b>
      <small class="muted">${esc(v.platforma)}${v.jazyk ? ` · ${esc(v.jazyk)}` : ""}${v.rok ? ` · ${esc(v.rok)}` : ""} · relevance ${v.relevance ?? "?"} %</small>
      <span class="r-stitky"><i class="ok">👁 lze sledovat</i>${v.lze.stahnout === true ? '<i class="ok">⬇ lze načíst</i>' : v.lze.stahnout === "rucne" ? '<i class="warn">⬇ jen ručně</i>' : '<i class="err">⬇ nelze stáhnout</i>'}<i class="${tr}" title="${esc(v.licence?.nazev)}">${lic}</i>${v.odAI ? '<i class="warn">odkaz z AI – ověř</i>' : ""}</span>
      ${v.casy?.length ? `<small class="muted">⏱ ${v.casy.slice(0, 4).map((c) => `${esc(c.cas)} ${esc(c.popis)}`).join(" · ")}</small>` : ""}
      <span class="radek">
        ${v.url || v.embed ? `<button type="button" class="btn small ghost" data-r-nahled="${i}">▶ Náhled</button>` : ""}
        <a class="btn small ghost" href="${esc(v.stranka)}" target="_blank" rel="noopener">Zdroj ↗</a>
        ${v.lze.pouzit && v.lze.stahnout === true ? `<button type="button" class="btn small" data-r-pouzit="${i}">Použít</button><button type="button" class="btn small ghost" data-r-dalsi="${i}" title="Přidat jako další rychlý střih ve scéně">➕ Střih</button>` : ""}
        ${v.zdroj === "youtube" && v.licence?.stav === "cc-yt" ? `<button type="button" class="btn small" data-r-ytcc="${i}" title="Stáhne ho tvůj počítač (runner) a vloží se do scény – nic nevybíráš">☁️ Načíst z YouTube</button><button type="button" class="btn small ghost" data-r-ytdlp="${i}" title="Příkaz pro yt-dlp na počítači">📋 Příkaz</button>` : ""}
        ${v.lze.stahnout === "rucne" ? `<button type="button" class="btn small ghost" data-r-soubor="${i}" title="Vybereš soubor z počítače – třeba video, které ti poslal autor. Aplikace ho vloží do scény i s kreditem.">📁 Mám soubor v PC</button>` : ""}
        ${v.zdroj === "youtube" && v.licence?.stav !== "cc-yt" ? `<small class="muted" style="display:block;margin-top:4px">Do reelu jde jen video s ⓒ CC BY (to se stáhne samo) nebo soubor od autora.</small>` : ""}
      </span>
    </div></div>`;
}

let vysledkyIndex = []; // [{scena, v}] pro tlačítka

function vykresliZabery() {
  vysledkyIndex = [];
  // knihovna
  const kl = Object.values(p.klipy);
  $("#rKnihovna").innerHTML = kl.length ? kl.map((k) => {
    const [tr, lic] = STAV_LIC[k.licence?.stav] || STAV_LIC.neovereno;
    return `<div class="r-klip" data-klip="${k.id}">
      <div class="r-nahledovka">${k.nahled ? `<img src="${esc(k.nahled)}" alt="">` : `<span>${k.typ === "foto" ? "foto" : "video"}</span>`}${k.delka ? `<em>${delkaText(k.delka)}</em>` : ""}</div>
      <div class="r-vinfo"><b>${esc(k.nazev)}</b>
        <small class="muted">${k.zdroj === "import" ? "vlastní import" : esc(k.zdroj)} · ${k.typ === "foto" ? "📷 fotka (doplněk)" : "🎞️ video"}${k.puvod ? ` · <a href="${esc(k.puvod)}" target="_blank" rel="noopener">zdroj</a>` : ""}</small>
        <span class="r-stitky"><i class="${tr}" title="${esc(k.licence?.nazev)}">${lic}</i></span>
        ${k.zdroj === "import" && k.licence?.stav !== "cc-yt" ? `<label class="check"><input type="checkbox" data-r-prava="${k.id}" ${k.licence.stav === "prava" ? "checked" : ""}> Mám práva tento záběr použít a zveřejnit</label>
        <input data-r-puvod="${k.id}" value="${esc(k.puvod || "")}" placeholder="Odkud záběr je (licence / smlouva / odkaz)">` : ""}
        <span class="radek"><button type="button" class="btn small ghost" data-r-smazklip="${k.id}">Odebrat</button></span>
      </div></div>`;
  }).join("") : '<p class="muted">Knihovna je prázdná. Použij záběr z výsledků nebo importuj vlastní soubor.</p>';
  // scény
  $("#rScenyZabery").innerHTML = p.sceny.map((s, si) => {
    const k = s.klip && p.klipy[s.klip.klipId];
    const navic = (s.extra || []).length;
    const vys = p.vysledky[s.id] || [];
    const web = (p.webVysledky || []).filter((w) => w.scena === si);
    const jenStahnout = nactiVolbu("dhpf_jen_stahnout");
    const vse = [...vys, ...web];
    const zobrazit = jenStahnout ? vse.filter(jdeStahnout) : vse;
    const skryto = vse.length - zobrazit.length;
    const html = (zobrazit.length ? "" : (skryto ? `<p class="muted" style="font-size:13px">K téhle scéně není žádné video ke stažení (${skryto} jen k náhledu skryto). Zkus 🔎 Hledat s jinými slovy, nebo vypni „Jen videa ke stažení“.</p>` : "")) + zobrazit.slice(0, 12).map((v) => { vysledkyIndex.push({ scena: si, v }); return kartaVysledku(v, vysledkyIndex.length - 1); }).join("");
    return `<div class="r-scena-zabery">
      <div class="slide-hlava"><b>Scéna ${si + 1}</b><span class="radek">${k ? `<span class="r-prirazeno">✔ ${esc(k.nazev)}${navic ? ` + ${navic} ${navic === 1 ? "střih" : "střihy"}` : ""}</span>` : '<span class="bez-zdroje">bez záběru</span>'}${navic ? `<button type="button" class="btn small ghost" data-r-bezstrihu="${si}" title="Odebrat další střihy">✕ střihy</button>` : ""}<button type="button" class="btn small ghost" data-r-hledat="${si}">🔎 Hledat</button></span></div>
      <p class="muted" style="margin:0 0 6px">🎬 ${esc(s.zaber || "")} <span class="muted">— „${esc(s.text.replace(/\*/g, "").slice(0, 90))}…“</span></p>
      <select data-r-zknihovny="${si}"><option value="">Použít z knihovny…</option>${Object.values(p.klipy).map((x) => `<option value="${x.id}" ${s.klip?.klipId === x.id ? "selected" : ""}>${esc(x.nazev)}</option>`).join("")}</select>
      <div class="r-vysledky">${html || '<p class="muted">Zatím bez výsledků.</p>'}</div>
    </div>`;
  }).join("");
  $("#rYtStav").innerHTML = Z.ytKlic() ? "YouTube: zapnuto (vlastní klíč)" : "YouTube: zapnuto bez klíče (jen videa k tématu)";
}

async function hledatScenu(si, tiche = false) {
  const s = p.sceny[si];
  if (!tiche) zprava("#rZaberyZprava", `Hledám záběry pro scénu ${si + 1}…`);
  const { vysledky, chyby } = await Z.hledejProScenu(p, s, p.jazyky);
  p.vysledky[s.id] = vysledky.slice(0, 20);
  if (!tiche) {
    vykresliZabery(); ulozPozdeji();
    zprava("#rZaberyZprava", `Scéna ${si + 1}: ${vysledky.length} výsledků${chyby.length ? ` (nedostupné: ${esc(chyby.join("; "))})` : ""}.`, vysledky.length ? "ok" : "varovani");
  }
  return { vysledky, chyby };
}

let posledniChybyHledani = new Set();
async function hledatVse() {
  const b = $("#rHledatVse"); b.disabled = true;
  let celkem = 0;
  const chyby = new Set();
  posledniChybyHledani = chyby;
  for (let i = 0; i < p.sceny.length; i++) {
    zprava("#rZaberyZprava", `Hledám záběry… scéna ${i + 1} / ${p.sceny.length}`);
    try { const r = await hledatScenu(i, true); celkem += r.vysledky.length; r.chyby.forEach((c) => chyby.add(/omezuje|nefunguje/.test(c) ? c.replace(/^[^:]+:\s*/, "") : c.split(":")[0])); } catch (e) { chyby.add(e.message); }
  }
  vykresliZabery(); ulozPozdeji();
  zprava("#rZaberyZprava", `Hotovo: ${celkem} výsledků.${chyby.size ? ` Nedostupné zdroje: ${esc([...chyby].join(", "))}.` : ""} Přímo použitelné jsou záběry s ✅ a „lze načíst“. Ostatní otevři, a pokud máš práva, stáhni a importuj.`, "ok");
  b.disabled = false;
}

async function hledatWeb() {
  const b = $("#rHledatWeb"); b.disabled = true;
  zprava("#rZaberyZprava", window.DHAI?.maKlic() ? "AI hledá videa na celém webu ve více jazycích…" : "Hledám videa na webu (bez klíče, jen k tématu scén)…");
  try {
    const { vysledky } = await Z.hledejWebAI(p, p.jazyky);
    p.webVysledky = vysledky.map((v) => ({ ...v, relevance: p.sceny[v.scena] ? Z.relevance(v, p.sceny[v.scena], p) : 50 }));
    vykresliZabery(); ulozPozdeji();
    zprava("#rZaberyZprava", vysledky.length ? `Web: ${vysledky.length} odkazů k tématu. Jsou jen ke sledování – kde máš práva, stáhni video a importuj.` : (window.DHHledani?.posledniWebChyba?.text ? `Hledání na webu teď nejde: ${esc(window.DHHledani.posledniWebChyba.text)}` : "Na webu jsem k těmhle scénám nenašel nic, co by opravdu sedělo k tématu. Zkus upřesnit dotazy scén (jméno, rok, zápas)."), vysledky.length ? "ok" : "varovani");
  } catch (e) { zprava("#rZaberyZprava", esc(e.message), "chyba"); }
  finally { b.disabled = false; }
}

// Nový záběr ve scéně: zvolí začátek, který se nepřekrývá s jinými scénami se stejným klipem.
function priradKlip(si, klipId) {
  const k = p.klipy[klipId];
  const osa = R.casovaOsa(p);
  const delka = osa.segmenty[si]?.delka || 4;
  const obsazene = p.sceny.map((s, i) => (i !== si && s.klip?.klipId === klipId ? [s.klip.start, s.klip.start + (osa.segmenty[i]?.delka || 4)] : null)).filter(Boolean).sort((a, b) => a[0] - b[0]);
  let start = k.delka ? Math.min(Math.max(0, k.delka * 0.15), Math.max(0, k.delka - delka)) : 0;
  for (const [od, d] of obsazene) if (start < d && start + delka > od) start = d + 0.1;
  if (k.delka && start + delka > k.delka) start = Math.max(0, k.delka - delka);
  const naSirku = (k.sirka || 16) / (k.vyska || 9) > 1.2;
  p.sceny[si].klip = { klipId, start: +start.toFixed(2), fokus: 0.5, rezim: naSirku ? "vyplnit" : "vyplnit", zoom: 1, zvuk: k.typ === "video" ? 0.25 : 0 };
}

function novyZaber(si, klipId) {
  const k = p.klipy[klipId];
  const osa = R.casovaOsa(p);
  const s = p.sceny[si];
  const delka = (osa.segmenty[si]?.delka || 4) / Math.max(1, zabery(s).length + 1);
  const obsazene = p.sceny.flatMap((x) => zabery(x)).filter((z) => z.klipId === klipId).map((z) => z.start || 0);
  let start = k.delka ? Math.min(Math.max(0, k.delka * 0.15), Math.max(0, k.delka - delka)) : 0;
  for (const od of obsazene.sort((a, b) => a - b)) if (start < od + delka + 0.1 && start + delka > od) start = od + delka + 0.1;
  if (k.delka && start + delka > k.delka) start = Math.max(0, k.delka - delka);
  return { klipId, start: +start.toFixed(2), fokus: 0.5, rezim: "vyplnit", zoom: 1, zvuk: 0 };
}
function pridejStrih(si, klipId) {
  const s = p.sceny[si];
  if (!s.klip) { priradKlip(si, klipId); return true; }
  s.extra = s.extra || [];
  if (s.extra.length >= MAX_DALSICH || zabery(s).some((z) => z.klipId === klipId)) return false;
  s.extra.push(novyZaber(si, klipId));
  return true;
}

async function pouzitVysledek(idx, jakoDalsi = false) {
  const { scena, v } = vysledkyIndex[idx];
  zprava("#rZaberyZprava", "Načítám záběr…");
  try {
    const k = await Z.pridejZVysledku(p, v);
    if (jakoDalsi) {
      if (!pridejStrih(scena, k.id)) throw new Error(`Scéna ${scena + 1} už má maximum střihů nebo tenhle záběr obsahuje.`);
    } else priradKlip(scena, k.id);
    vykresliZabery(); vykresliStrih(); ulozPozdeji(); obnovNahled();
    zprava("#rZaberyZprava", `Záběr „${esc(k.nazev)}“ je ve scéně ${scena + 1}.`, "ok");
  } catch (e) { zprava("#rZaberyZprava", esc(e.message), "chyba"); }
}

// Video stažené mimo aplikaci (CC z YouTube, nebo se svolením autora) → do scény i s licencí a kreditem.
function vlozStazeny(idx) {
  const { scena, v } = vysledkyIndex[idx];
  let svoleni = false;
  if (v.licence?.stav !== "cc-yt" && v.licence?.stav !== "volna") {
    svoleni = confirm(`„${v.nazev}“ má standardní licenci (${v.licence?.autor || "autor"}).\n\nTeď se otevře výběr souboru z počítače – aplikace cizí video z YouTube sama nestáhne.\nVložit ho smíš, jen když je video tvoje, nebo máš svolení autora (a soubor od něj).\n\nMáš soubor i svolení?`);
    if (!svoleni) { zprava("#rZaberyZprava", "Bez svolení autora video nevkládám. Napiš autorovi kanálu (kontakt bývá na YouTube v sekci „Informace“) – a rovnou ho popros o původní soubor, bude v lepší kvalitě. Nebo vyber video s ⓒ CC BY.", "varovani"); return; }
  }
  const vstup = Object.assign(document.createElement("input"), { type: "file", accept: "video/*,.mp4,.webm,.mov,.m4v" });
  vstup.onchange = async () => {
    const f = vstup.files?.[0];
    if (!f) return;
    zprava("#rZaberyZprava", `Vkládám „${esc(f.name)}“…`);
    try {
      const k = await Z.importujKVysledku(p, f, v, { svoleni });
      if (!p.sceny[scena].klip) priradKlip(scena, k.id); else if (!pridejStrih(scena, k.id)) priradKlip(scena, k.id);
      vykresliZabery(); vykresliStrih(); ulozPozdeji(); obnovNahled();
      zprava("#rZaberyZprava", `Video „${esc(k.nazev)}“ je ve scéně ${scena + 1}. Kredit (${esc(k.licence.autor || "autor")}) se přidá do popisku.`, "ok");
    } catch (e) { zprava("#rZaberyZprava", esc(e.message), "chyba"); }
  };
  vstup.click();
}

const naSekundy = (t) => String(t || "").trim().split(":").reduce((a, x) => a * 60 + (Number(x) || 0), 0);

// CC video rovnou z YouTube: stáhne ho tvůj počítač (GitHub runner) a vloží se do scény.
let ytccBezi = false;
async function nactiZYouTube(idx, tlacitko) {
  const { scena, v } = vysledkyIndex[idx];
  if (ytccBezi) { zprava("#rZaberyZprava", "Už se načítá jiné video – počkej, až doběhne.", "varovani"); return; }
  if (!Z.ghToken()) {
    zprava("#rZaberyZprava", "Pro načítání z YouTube je potřeba jednorázové nastavení (GitHub token + runner na počítači) – návod je v kroku <b>Zdroje záběrů a klíče</b>.", "varovani");
    return;
  }
  if (!nactiVolbu("dhpf_odpovednost")) {
    if (!confirm(`„${v.nazev}“\nKanál: ${v.licence?.autor || "?"}\n\nPotvrzuješ, že stažená videa použiješ podle licence CC BY, v popisku uvedeš autora a za použití odpovídáš ty?\n\n(Potvrzení si aplikace zapamatuje.)`)) return;
    ulozVolbu("dhpf_odpovednost", true);
    if ($("#rOdpovednost")) $("#rOdpovednost").checked = true;
  }
  let od = 0, delka = 0;
  if (!v.delka || v.delka > 600) {
    const navrh = v.casy?.[0]?.cas || "0:00";
    const odText = prompt(`Video je dlouhé${v.delka ? ` (${delkaText(v.delka)})` : ""} – stáhne se jen úsek.\nOd kdy? (minuty:sekundy)`, navrh);
    if (odText === null) return;
    const dText = prompt("Kolik sekund? (10–180)", "60");
    if (dText === null) return;
    od = naSekundy(odText);
    delka = Math.max(10, Math.min(180, Math.round(Number(dText) || 60)));
  }
  ytccBezi = true;
  if (tlacitko) tlacitko.disabled = true;
  try {
    const k = await Z.nactiCCzYouTube(p, v, { od, delka, onStav: (t) => zprava("#rZaberyZprava", `☁️ ${esc(t)}`) });
    if (!p.sceny[scena].klip) priradKlip(scena, k.id); else if (!pridejStrih(scena, k.id)) priradKlip(scena, k.id);
    vykresliZabery(); vykresliStrih(); ulozPozdeji(); obnovNahled();
    zprava("#rZaberyZprava", `Video „${esc(k.nazev)}“ je ve scéně ${scena + 1}. Kredit (${esc(k.licence.autor || "autor")}, ${esc(k.licence.nazev)}) se přidá do popisku.`, "ok");
  } catch (e) { zprava("#rZaberyZprava", esc(e.message), "chyba"); }
  finally { ytccBezi = false; if (tlacitko) tlacitko.disabled = false; }
}

async function prikazYtdlp(idx) {
  const { v } = vysledkyIndex[idx];
  const prikaz = `yt-dlp -f "bv*[ext=mp4][height<=1080]+ba[ext=m4a]/b[ext=mp4]" -o "%(title)s.%(ext)s" "${v.stranka}"`;
  try { await navigator.clipboard.writeText(prikaz); } catch { prompt("Zkopíruj příkaz:", prikaz); }
  zprava("#rZaberyZprava", `Příkaz zkopírován. Spusť ho na počítači s <a href="https://github.com/yt-dlp/yt-dlp#installation" target="_blank" rel="noopener">yt-dlp</a>, pak tu dej „📥 Vložit stažený soubor“. Video je CC BY – v popisku nech kredit autora (${esc(v.licence?.autor || "")}).`, "ok");
}

// Poskládá scény: hlavní záběr + ve fire stylu další rychlé střihy (video má přednost, pak fotky).
async function automatickyPriradit() {
  let pridano = 0;
  const pouzite = pouziteKlipy();
  const fire = (p.vzhled?.strih || "fire") === "fire";
  const osa = R.casovaOsa(p);
  for (let i = 0; i < p.sceny.length; i++) {
    const s = p.sceny[i];
    const cil = fire ? Math.max(1, Math.min(1 + MAX_DALSICH, Math.round((osa.segmenty[i]?.delka || 4) / 2.4))) : 1;
    if (zabery(s).length >= cil) continue;
    zprava("#rZaberyZprava", `Skládám záběry… scéna ${i + 1} / ${p.sceny.length}`);
    const kandidati = (p.vysledky[s.id] || []).filter((v) => v.lze.pouzit && v.lze.stahnout === true)
      .sort((a, b) => (b.relevance || 0) + (b.typ !== "foto" ? 15 : 0) - (a.relevance || 0) - (a.typ !== "foto" ? 15 : 0));
    for (const v of kandidati) {
      if (zabery(s).length >= cil) break;
      const existujici = Object.values(p.klipy).find((k) => k.vysledekId === v.id);
      if (existujici && pouzite.has(existujici.id)) continue;
      try {
        const k = existujici || await Z.pridejZVysledku(p, v);
        if (pridejStrih(i, k.id)) { pouzite.add(k.id); pridano++; }
      } catch { /* další kandidát */ }
    }
  }
  // scény bez obrazu: video ⓒ CC BY z YouTube stáhne runner na PC (když je nastavený token a potvrzená odpovědnost)
  if (Z.ghToken() && nactiVolbu("dhpf_odpovednost")) {
    for (let i = 0; i < p.sceny.length; i++) {
      const s = p.sceny[i];
      if (s.klip) continue;
      const v = (p.vysledky[s.id] || []).filter((x) => x.zdroj === "youtube" && x.licence?.stav === "cc-yt").sort((a, b) => (b.relevance || 0) - (a.relevance || 0))[0];
      if (!v) continue;
      const dlouhe = !v.delka || v.delka > 600;
      try {
        const k = await Z.nactiCCzYouTube(p, v, { od: dlouhe ? naSekundy(v.casy?.[0]?.cas || "0") : 0, delka: dlouhe ? 45 : 0,
          jenKdyzBezi: true, onStav: (t) => zprava("#rZaberyZprava", `☁️ Scéna ${i + 1}: ${esc(t)}`) });
        priradKlip(i, k.id); pouzite.add(k.id); pridano++;
      } catch (e) {
        zprava("#rZaberyZprava", `☁️ Scéna ${i + 1}: ${esc(e.message)}`, "varovani");
        if (/token|runner|počítač|Actions/i.test(e.message)) break; // bez PC nemá smysl zkoušet další scény
      }
    }
  }
  vykresliZabery(); vykresliStrih(); ulozPozdeji(); obnovNahled();
  const bez = p.sceny.filter((s) => !s.klip);
  const chybi = bez.length;
  const sCC = bez.filter((s) => (p.vysledky[s.id] || []).some((v) => v.zdroj === "youtube" && v.licence?.stav === "cc-yt")).length;
  const proc = posledniChybyHledani.size ? ` Nedostupné zdroje: ${esc([...posledniChybyHledani].join("; "))}.` : "";
  zprava("#rZaberyZprava", `Přidáno ${pridano} záběrů a fotek.${chybi
    ? ` ${chybi} scén stále nemá nic.${proc}${sCC ? ` U ${sCC} z nich je video ⓒ CC BY z YouTube – dej u něj ☁️ Načíst z YouTube.` : ""} Jinak zkus 🔎 Hledat u scény s jiným dotazem (stačí jméno hráče).`
    : " Všechny scény mají obraz ✓"}`, chybi ? "varovani" : "ok");
}

// Jedno tlačítko: najdi záběry i fotky pro všechny scény a rovnou je poskládej.
async function najdiAPoskladej() {
  const b = $("#rFire"); if (b) b.disabled = true;
  try {
    await hledatVse();
    await automatickyPriradit();
  } finally { if (b) b.disabled = false; }
}

async function importuj(soubory) {
  for (const f of soubory) {
    zprava("#rZaberyZprava", `Importuji „${esc(f.name)}“…`);
    try { await Z.importujSoubor(p, f); } catch (e) { zprava("#rZaberyZprava", esc(e.message), "chyba"); return; }
  }
  vykresliZabery(); vykresliStrih(); ulozPozdeji();
  zprava("#rZaberyZprava", "Import hotový. U každého souboru potvrď, že máš práva k použití, a doplň, odkud je.", "ok");
}

function nahledVysledku(idx) {
  const { v } = vysledkyIndex[idx];
  const d = $("#rDialog");
  $("#rDialogObsah").innerHTML = v.url && v.lze.stahnout === true
    ? `<video src="${esc(v.url)}" controls autoplay playsinline style="width:100%;max-height:70vh;background:#000"></video>`
    : v.embed ? `<iframe src="${esc(v.embed)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0"></iframe>`
    : `<p>Náhled nejde vložit. <a href="${esc(v.stranka)}" target="_blank" rel="noopener">Otevřít zdroj</a></p>`;
  $("#rDialogInfo").innerHTML = `<b>${esc(v.nazev)}</b><br><small>${esc(v.platforma)} · ${esc(v.licence?.nazev)} · <a href="${esc(v.stranka)}" target="_blank" rel="noopener">zdroj</a></small>`;
  d.showModal();
}

// ------------------------------------------------------------------ 5. střih --

// vlastní zvuky titulků (pop, klíčové slovo, whoosh, cinknutí)
function vykresliSfx() {
  const el = $("#rSfxVlastni"), T = window.DHTitulky;
  if (!el || !T) return;
  const vl = T.vlastniZvuky();
  el.innerHTML = Object.entries(T.SFX_DRUHY).map(([druh, nazev]) => `<div class="r-sfx-radek" data-sfx="${druh}">
    <span class="nazev">${nazev}</span>${vl[druh] ? `<span class="soubor">📁 ${esc(vl[druh].nazev)}</span>` : `<select data-sfx-var>${T.SFX_VARIANTY[druh].map((n, i) => `<option value="${i + 1}"${T.varianta(druh) === i + 1 ? " selected" : ""}>${i + 1} · ${n}</option>`).join("")}</select>`}
    <button type="button" class="btn" data-sfx-hraj>▶</button>
    <label class="btn">Nahrát<input type="file" accept="audio/*" hidden data-sfx-soubor></label>
    ${vl[druh] ? '<button type="button" class="btn" data-sfx-smaz>Výchozí</button>' : ""}</div>`).join("");
}
function navazSfx() {
  const el = $("#rSfxVlastni"), T = window.DHTitulky;
  if (!el || !T) return;
  el.addEventListener("click", async (e) => {
    const druh = e.target.closest("[data-sfx]")?.dataset.sfx;
    if (!druh) return;
    if (e.target.closest("[data-sfx-hraj]")) {
      const buf = druh === "cink" ? await T.cinknuti(A.VZORKOVANI) : await T.zvukTitulku(druh, A.VZORKOVANI);
      A.prehraj(buf);
    } else if (e.target.closest("[data-sfx-smaz]")) { T.smazVlastniZvuk(druh); vykresliSfx(); }
  });
  el.addEventListener("change", async (e) => {
    const vyber = e.target.closest("[data-sfx-var]");
    if (vyber) {
      const druh = e.target.closest("[data-sfx]").dataset.sfx;
      T.nastavVariantu(druh, +vyber.value);
      A.prehraj(druh === "cink" ? await T.cinknuti(A.VZORKOVANI) : await T.zvukTitulku(druh, A.VZORKOVANI));
      return;
    }
    const vstup = e.target.closest("[data-sfx-soubor]"), druh = e.target.closest("[data-sfx]")?.dataset.sfx;
    const soubor = vstup?.files?.[0];
    if (!soubor || !druh) return;
    if (soubor.size > 5 * 1024 * 1024) { alert("Zvuk je moc velký (max 5 MB). Na efekt stačí pár vteřin."); return; }
    try { const buf = await T.nastavVlastniZvuk(druh, soubor); vykresliSfx(); A.prehraj(buf); } catch (chyba) { alert(chyba.message || String(chyba)); }
  });
  vykresliSfx();
}

function vykresliStrih() {
  const osa = R.casovaOsa(p);
  const vz = p.vzhled;
  $("#rStrihStyl").value = vz.strih || "fire";
  $("#rBarvy").value = vz.barvy; $("#rProlnuti").checked = vz.prolnuti; $("#rTitulkyZap").checked = vz.titulky;
  if ($("#rTitulkyStyl")) $("#rTitulkyStyl").value = vz.titulkyStyl || "majstrstyk";
  if ($("#rVelkaCisla")) $("#rVelkaCisla").checked = vz.velkaCisla !== false;
  if ($("#rCenyMista")) $("#rCenyMista").checked = vz.cenyMista !== false;
  if ($("#rCinknuti")) $("#rCinknuti").checked = vz.cinknuti !== false;
  if ($("#rSfxTitulky")) $("#rSfxTitulky").checked = R.sfxTitulkuZap ? R.sfxTitulkuZap(vz) : false;
  $("#rZvyrazneni").checked = vz.zvyrazneni; $("#rLogoZap").checked = vz.logo; $("#rOutro").checked = vz.outro; if ($("#rHacek")) $("#rHacek").checked = vz.hacek !== false;
  const zpresnit = p.bezHlasu ? `<div class="r-strih-scena" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button type="button" class="btn small" data-r-zpresnit>🎯 Zpřesnit titulky podle zvuku</button>
    <span class="muted" style="font-size:13px">Znovu poslechne každý úsek a titulky srovná přesně se slovy, která v něm zazní (poprvé stáhne model ~220 MB).</span></div>` : "";
  $("#rStrih").innerHTML = zpresnit + osa.segmenty.map((seg) => {
    const s = seg.scena, si = seg.i;
    const k = s.klip && p.klipy[s.klip.klipId];
    const maxStart = k?.delka ? Math.max(0, k.delka - seg.delka) : 60;
    return `<div class="r-strih-scena" data-i="${si}">
      <div class="r-nahledovka">${k?.nahled ? `<img src="${esc(k.nahled)}" alt="">` : "<span>bez záběru</span>"}<em>${seg.delka.toFixed(1)} s</em></div>
      <div class="r-strih-pole">
        <div class="slide-hlava"><b>${si + 1}. ${esc(s.text.replace(/\*/g, "").slice(0, 60))}…</b>
          <span class="ikony"><button type="button" class="ikona" data-r-sakce="nahoru" ${si === 0 ? "disabled" : ""}>↑</button><button type="button" class="ikona" data-r-sakce="dolu" ${si === p.sceny.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="ikona" data-r-sakce="ukaz" title="Ukázat v náhledu">👁</button></span></div>
        <select data-r-klip="${si}"><option value="">— vyber záběr —</option>${Object.values(p.klipy).map((x) => `<option value="${x.id}" ${s.klip?.klipId === x.id ? "selected" : ""}>${esc(x.nazev)} (${delkaText(x.delka)})</option>`).join("")}</select>
        ${k ? `<div class="dva">
          <label>Začátek záběru: <b data-r-hodnota="start">${(s.klip.start || 0).toFixed(1)} s</b><input type="range" data-r-k="start" min="0" max="${maxStart.toFixed(1)}" step="0.1" value="${s.klip.start || 0}"></label>
          <label>Výřez vodorovně<input type="range" data-r-k="fokus" min="0" max="1" step="0.01" value="${s.klip.fokus ?? 0.5}"></label>
          <label>Režim<select data-r-k="rezim"><option value="vyplnit" ${s.klip.rezim !== "rozmazane" ? "selected" : ""}>Vyplnit na výšku (ořez)</option><option value="rozmazane" ${s.klip.rezim === "rozmazane" ? "selected" : ""}>Celý záběr + rozmazané pozadí</option></select></label>
          <label>Přiblížení<input type="range" data-r-k="zoom" min="1" max="2" step="0.01" value="${s.klip.zoom || 1}"></label>
          <label>Původní zvuk (atmosféra)<input type="range" data-r-k="zvuk" min="0" max="1" step="0.05" value="${s.klip.zvuk || 0}"></label>
          <span class="muted" style="font-size:12px;align-self:end">${k.typ === "foto" ? "📷 fotka – s pohybem kamery" : `🎞️ ${delkaText(k.delka)} · ${k.sirka || "?"}×${k.vyska || "?"}`}</span>
        </div>` : ""}
        ${(s.extra || []).length ? `<div class="r-strihy"><span class="muted">Další střihy ve scéně:</span>${s.extra.map((z, j) => { const kk = p.klipy[z.klipId]; return `<span class="r-strih-chip">${kk?.nahled ? `<img src="${esc(kk.nahled)}" alt="">` : ""}${esc((kk?.nazev || "?").slice(0, 28))} <button type="button" class="ikona" data-r-smazstrih="${si}:${j}" title="Odebrat střih">✕</button></span>`; }).join("")}</div>` : ""}
      </div></div>`;
  }).join("") || '<p class="muted">Nejdřív napiš scénář.</p>';
  $("#rStrihStat").textContent = osa.segmenty.length ? `Celkem ${osa.celkem.toFixed(1)} s · ${p.sceny.filter((s) => s.klip).length}/${p.sceny.length} scén má záběr · ${p.sceny.reduce((a, s) => a + zabery(s).length, 0)} střihů` : "";
}

// ----------------------------------------------------------- 6. hlas a titulky --

function vykresliHlas() {
  const el = A.elNastaveni();
  $("#rHlasId").innerHTML = Object.entries(A.HLASY).map(([id, n]) => `<option value="${id}" ${p.hlas.hlasId === id ? "selected" : ""}>${esc(id === "eleven" && el.voiceName ? `🎙️ ${el.voiceName} (ElevenLabs)` : n)}</option>`).join("");
  $("#rHlasInfo").innerHTML = p.hlas.hlasId === "gemini"
    ? (A.maGeminiHlas()
      ? `Realistický hlas Google Gemini – každá scéna se namluví zvlášť s režií (háček energicky, pointa jako gólový komentátor, výzva vřele), takže obraz i titulky sedí přesně na hlas.
         <label style="display:block;margin-top:8px;max-width:360px">Hlas<select id="rGemHlas">${Object.entries(A.GEM_HLASY).map(([k, v]) => `<option value="${k}" ${k === A.gemHlas() ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
         <button type="button" class="btn small ghost" id="rGemZkouska" style="margin-top:6px">▶ Poslechnout ukázku</button>`
      : `⚠️ Gemini hlas potřebuje Gemini klíč – <a href="#" data-jdi-na-ai>vlož ho v Můj styl → AI</a>.`)
    : p.hlas.hlasId === "eleven"
    ? (A.maEleven() ? `Namlouvá <b>${esc(el.voiceName || "hlas z ElevenLabs")}</b> (${esc(A.EL_MODELY[el.model] || el.model)}). Platí se znaky z tvého ElevenLabs účtu. Nastavení hlasu: <a href="#styl" data-jdi-na-hlas>Můj styl → Hlas pro reels</a>.`
      : `⚠️ ElevenLabs ještě není nastavený – <a href="#styl" data-jdi-na-hlas>vlož klíč a vyber hlas</a>.`)
    : "Hlas Piper „Jirka“ běží zdarma přímo v prohlížeči (model ~60 MB se stáhne poprvé).";
  $(".r-eleven").hidden = p.hlas.hlasId === "gemini";
  $("#rRychlost").value = p.hlas.rychlost;
  $("#rRychlostHodnota").textContent = `${Math.round(p.hlas.rychlost * 100)} %`;
  $("#rHudbaInfo").innerHTML = p.hudba ? `🎵 ${esc(p.hudba.nazev)}${p.hudba.start ? ` (od ${Math.round(p.hudba.start)} s)` : ""} <button type="button" class="btn small ghost" id="rHudbaPryc">Odebrat</button>` : "bez hudby";
  if ($("#rHudbaAuto")) $("#rHudbaAuto").checked = p.vzhled?.autoHudba !== false;
  $("#rHudbaHlasitost").value = p.hudba?.hlasitost ?? 0.12;
  $("#rHudbaLicence").value = p.hudba?.licence || "";
  $("#rHlasSceny").innerHTML = p.sceny.map((s, i) => {
    const zastaraly = s.hlas && s.hlas.textHash !== R.hashTextu(s.text);
    return `<div class="r-hlas-scena" data-i="${i}">
      <div class="slide-hlava"><b>Scéna ${i + 1}</b><span class="radek">
        ${s.hlas ? `<span class="${zastaraly ? "bez-zdroje" : "r-prirazeno"}">${zastaraly ? "⚠️ text se změnil" : `✔ ${s.hlas.zdroj === "mikrofon" ? "🎙️" : s.hlas.zdroj === "gemini" ? "✨" : s.hlas.zdroj === "elevenlabs" || s.hlas.zdroj === "import" ? "🎧" : "🤖"} ${s.hlas.delka.toFixed(1)} s`}</span><button type="button" class="btn small ghost" data-r-hakce="prehrat">▶</button>` : '<span class="bez-zdroje">bez hlasu</span>'}
        <button type="button" class="btn small ghost" data-r-hakce="tts">🤖 Hlas</button>
        <button type="button" class="btn small ghost" data-r-hakce="soubor" title="Nahrát audio soubor jen pro tuhle scénu">📥 Soubor</button>
        <button type="button" class="btn small ghost" data-r-hakce="mic">🎙️ Nahrát sám</button></span></div>
      <p class="r-hlas-text">${esc(s.text.replace(/\*/g, ""))}</p>
      <details ${s.titulkyRucne ? "open" : ""}><summary class="muted">Titulky (${(s.titulky || []).length})${s.titulkyRucne ? " · upravené ručně" : ""}</summary>
        <div class="r-titulky">${(s.titulky || []).map((t, j) => `<div class="r-titulek" data-j="${j}"><input data-r-t="text" value="${esc(t.text)}"><input data-r-t="od" type="number" step="0.05" value="${t.od}"><input data-r-t="do" type="number" step="0.05" value="${t.do}"></div>`).join("")}</div>
        <button type="button" class="btn small ghost" data-r-hakce="titulky">↻ Titulky znovu z textu</button></details>
    </div>`;
  }).join("") || '<p class="muted">Nejdřív napiš scénář.</p>';
}

// Čísla v textu převede AI na slova ve správném pádě („s 5 góly“ → „s pěti góly“).
// Bez AI klíče (nebo při chybě) se použijí pravidla v DHReelsHlas.ceskaCisla.
// Titulky scény: s časy vět z nahrávky (pauzy) sedí přesně na hlas; bez nahrávky odhad.
function vetyHlasu(s, buf) {
  try { s.hlas.vety = A.vetyZPauz(buf, R.vetyTextu(s.text)); s.hlas.vetyHash = R.hashTextu(s.text); } catch { /* bez vět */ }
}
function prepocitejTitulky(s) {
  if (!s || s.titulkyRucne) return;
  if (p.bezHlasu) {
    // upoutávka: titulky = přepis toho, co ve videu zazní; opravený text převezme časy slov
    const w = s.text.split(/\s+/).filter(Boolean);
    const prepis = s.prepis || [];
    const slova = prepis.length && w.length === prepis.length ? prepis.map((x, i) => ({ ...x, text: w[i] })) : null;
    s.titulky = s.text.trim() ? R.autoTitulky(s.text, s.trvani || 4, { slova, posun: 0 }) : [];
    return;
  }
  const r = p.hlas?.rychlost || 1;
  const h = R.hashTextu(s.text);
  const slova = s.hlas?.slova?.length && s.hlas.slovaHash === h ? s.hlas.slova.map((w) => ({ text: w.text, od: w.od / r, do: w.do / r })) : null;
  const vety = !slova && s.hlas?.vety && s.hlas.vetyHash === h ? s.hlas.vety.map((v) => ({ od: v.od / r, do: v.do / r })) : null;
  s.titulky = R.autoTitulky(s.text, s.hlas?.delka ? s.hlas.delka / r : null, { vety, slova, posun: s.hlas?.souvisly ? 0 : 0.2 });
}

let mluvaSelhala = 0;
async function pripravMluvu(indexy) {
  const potreba = indexy.filter((i) => {
    const s = p.sceny[i];
    return /\d/.test(s.text) && s.mluva?.hash !== R.hashTextu(s.text);
  });
  if (!potreba.length || !AI()?.maKlic() || Date.now() - mluvaSelhala < 120000) return;
  try {
    const r = await AI().gemini({
      system: `Připravuješ český text pro hlasového robota (text-to-speech). Přepiš VŠECHNA čísla slovy ve správném pádě a rodě podle češtiny:
roky („1998“ → „devatenáct set devadesát osm“, „2011“ → „dva tisíce jedenáct“), data („1. září“ → „prvního září“), řadové číslovky („v 68. minutě“ → „v šedesáté osmé minutě“),
skóre („5:3“ → „pět ku třem“), čísla s předložkami („s 5 góly“ → „s pěti góly“), procenta, desetinná čísla, čísla dresů („č. 68“ → „s číslem šedesát osm“ podle kontextu), „3×“ → „třikrát“.
Nic jiného neměň – slova, interpunkci, hvězdičky *zvýraznění* i [tagy] v hranatých závorkách nech přesně tak. Ve výsledku nesmí zůstat žádná číslice.`,
      zadani: JSON.stringify(potreba.map((i) => ({ i, text: p.sceny[i].text }))),
      schema: { type: "object", properties: { sceny: { type: "array", items: { type: "object", properties: { i: { type: "integer" }, text: { type: "string" } }, required: ["i", "text"] } } }, required: ["sceny"] },
      teplota: 0.1,
    });
    for (const x of r.sceny || []) {
      const s = p.sceny[x.i];
      if (!s || !potreba.includes(x.i) || !x.text?.trim()) continue;
      const delkaOk = x.text.length < s.text.length * 3 + 200;
      if (delkaOk) s.mluva = { hash: R.hashTextu(s.text), text: x.text.trim() };
    }
  } catch (e) { mluvaSelhala = Date.now(); console.warn("AI převod čísel selhal, použijí se pravidla:", e?.message); }
}
const mluvenyText = (s) => (s.mluva?.hash === R.hashTextu(s.text) ? s.mluva.text : s.text);

async function hlasScenu(i, tiche = false) {
  const s = p.sceny[i];
  if (p.hlas.hlasId === "gemini") {
    if (!tiche) zprava("#rHlasZprava", `Namlouvám scénu ${i + 1} (Gemini)…`);
    await pripravMluvu([i]);
    const [v] = await A.geminiHlas([{ typ: typSceny(i), mluva: mluvenyText(s), text: s.text }], (t) => !tiche && zprava("#rHlasZprava", t));
    const souborId = await U.ulozSoubor(v.blob, { nazev: `hlas-${i + 1}.wav` });
    A.zapomen(souborId);
    const dek = await A.dekoduj(souborId, async () => v.blob);
    s.hlas = { souborId, delka: dek.duration, zdroj: "gemini", hlasId: "gemini", gemHlas: A.gemHlas(), typ: typSceny(i), souvisly: true,
      textHash: R.hashTextu(s.text), slova: v.slova, slovaHash: R.hashTextu(s.text) };
    p.hlas.souvisly = p.sceny.every((x) => x.hlas?.souvisly);
    prepocitejTitulky(s);
    return;
  }
  await pripravMluvu([i]);
  const eleven = p.hlas.hlasId === "eleven";
  if (!tiche) zprava("#rHlasZprava", eleven ? `Generuji hlas pro scénu ${i + 1} na ElevenLabs…` : `Generuji hlas pro scénu ${i + 1}… (poprvé se stahuje hlasový model ~60 MB)`);
  const blob = await A.syntetizuj(mluvenyText(s), p.hlas.hlasId, (pct) => zprava("#rHlasZprava", `Stahuji český hlasový model… ${pct} %`),
    { predchozi: p.sceny[i - 1] ? mluvenyText(p.sceny[i - 1]) : "", dalsi: p.sceny[i + 1] ? mluvenyText(p.sceny[i + 1]) : "" });
  const souborId = await U.ulozSoubor(blob, { nazev: `hlas-${i + 1}.${eleven ? "mp3" : "wav"}` });
  const buf = await A.dekoduj(souborId, async () => blob);
  s.hlas = { souborId, delka: buf.duration, zdroj: eleven ? "elevenlabs" : "piper", hlasId: p.hlas.hlasId, textHash: R.hashTextu(s.text) };
  vetyHlasu(s, buf);
  prepocitejTitulky(s);
}

// ElevenLabs: celý voiceover jedním vcelku (plynulá intonace, žádné mezery mezi scénami) + přesné časy slov pro titulky.
async function hlasNajednou() {
  const nast = A.elNastaveni();
  const casti = p.sceny.map((s) => A.textProEleven(mluvenyText(s), nast.model));
  const full = casti.join(" ");
  if (full.length > 2800) return false; // dlouhý text → po scénách
  const hotovo = p.hlas.souvisly && p.sceny.every((s) => s.hlas?.souvisly && s.hlas.textHash === R.hashTextu(s.text) && s.hlas.hlasId === "eleven" && s.hlas.model === nast.model && s.hlas.voiceId === nast.voiceId);
  if (hotovo) return true;
  zprava("#rHlasZprava", `Namlouvám celý text najednou – plynulý hlas bez sekání (${full.length} znaků)…`);
  const r = await A.elevenTTS(full, { sCasy: true });
  const buf = await A.dekoduj(`celek-${Date.now()}`, async () => r.blob);
  const z = r.zarovnani;
  const sedi = z?.characters && z.characters.join("") === r.text && r.text === full;
  let pos = 0;
  const rozsahy = casti.map((c) => { const x = [pos, pos + c.length]; pos += c.length + 1; return x; });
  let casy;
  if (sedi) {
    casy = rozsahy.map(([a, b]) => ({ od: z.character_start_times_seconds[a] ?? 0, do: z.character_end_times_seconds[Math.max(a, b - 1)] ?? buf.duration }));
  } else {
    casy = A.rozdelNaSceny(buf, p.sceny.map((s) => s.text));
  }
  const rezy = casy.map((c, i) => (i ? (casy[i - 1].do + c.od) / 2 : 0));
  rezy.push(buf.duration);
  for (let i = 0; i < p.sceny.length; i++) {
    const od = rezy[i], doS = rezy[i + 1];
    const slova = sedi ? A.slovaZeZarovnani(z, rozsahy[i][0], rozsahy[i][1]).map((w) => ({ text: w.text, od: +(w.od - od).toFixed(3), do: +(w.do - od).toFixed(3) })) : null;
    await ulozHlasSceny(i, A.vyrizni(buf, od, doS), "elevenlabs", `hlas-${i + 1}.wav`,
      { souvisly: true, hlasId: "eleven", model: nast.model, voiceId: nast.voiceId, ...(slova ? { slova } : {}) });
  }
  p.hlas.souvisly = true;
  return true;
}

// Typ scény pro režii hlasu: háček, kontext, fakta, napětí, odhalení (pointa), výzva.
function typSceny(i) {
  const n = p.sceny.length, t = p.sceny[i].text || "";
  if (i === 0) return "hook";
  if (i === n - 1 && n > 2 && (p.scenar?.cta || /sleduj|ulož|napiš|pošli|komentář/i.test(t))) return "cta";
  if (i === n - 2 && n > 3) return "odhaleni";
  if (/\?|jenže|ale pak|nikdo netušil|až do/i.test(t)) return "napeti";
  if (i === 1) return "kontext";
  return "fakta";
}

// Celý reel jedním požadavkem → rozdělit podle pauz mezi scénami. Vrací false, když se dělení nepovede.
async function hlasGeminiVcelku(hlas) {
  const sceny = p.sceny.map((s, i) => ({ typ: typSceny(i), mluva: mluvenyText(s), text: s.text }));
  const r = await A.geminiHlasVcelku(sceny, (t) => zprava("#rHlasZprava", t));
  const buf = await A.dekoduj(`gem-celek-${Date.now()}`, async () => r.blob);
  let casy;
  try { casy = A.rozdelNaSceny(buf, p.sceny.map((s) => s.text)); } catch { return false; }
  // pojistka: délka každé scény musí odpovídat jejímu textu (jinak se dělení netrefilo)
  const znaky = sceny.map((s) => A.textProHlas(s.mluva).length || 1), celkZn = znaky.reduce((a, b) => a + b, 0);
  const rec = casy.reduce((a, c) => a + (c.do - c.od), 0);
  if (casy.some((c, i) => { const ocek = rec * znaky[i] / celkZn; return (c.do - c.od) < ocek * 0.4 || (c.do - c.od) > ocek * 2.2; })) return false;
  const rezy = casy.map((c, i) => (i ? (casy[i - 1].do + c.od) / 2 : 0));
  rezy.push(buf.duration);
  for (let i = 0; i < p.sceny.length; i++) {
    const od = rezy[i], doS = rezy[i + 1];
    const slova = A.gemSlova(p.sceny[i].text, casy[i].do - casy[i].od).map((w) => ({ ...w, od: +(w.od + casy[i].od - od).toFixed(3), do: +(w.do + casy[i].od - od).toFixed(3) }));
    await ulozHlasSceny(i, A.vyrizni(buf, od, doS), "gemini", `hlas-${i + 1}.wav`,
      { souvisly: true, hlasId: "gemini", gemHlas: hlas, typ: typSceny(i), slova });
  }
  return true;
}

async function hlasGemini() {
  if (p.sceny.some((s) => /\d/.test(s.text))) { zprava("#rHlasZprava", "Připravuji čísla pro hlas (roky, skóre, data)…"); await pripravMluvu(p.sceny.map((_, i) => i)); }
  const hlas = A.gemHlas();
  const nicNeni = p.sceny.every((s) => !(s.hlas?.zdroj === "gemini" && s.hlas.textHash === R.hashTextu(s.text) && s.hlas.gemHlas === hlas));
  // nový reel: celý jedním požadavkem (5–10× méně požadavků → limit skoro nehrozí)
  if (nicNeni && p.sceny.length > 1) {
    try { if (await hlasGeminiVcelku(hlas)) { p.hlas.souvisly = true; return; } }
    catch (e) { if (e.limit) throw e; console.warn("Gemini vcelku:", e.message); }
    zprava("#rHlasZprava", "Namlouvám po scénách…");
  }
  const potreba = p.sceny.map((s, i) => i).filter((i) => {
    const h = p.sceny[i].hlas;
    return !(h && h.zdroj === "gemini" && h.textHash === R.hashTextu(p.sceny[i].text) && h.gemHlas === hlas && h.typ === typSceny(i));
  });
  if (potreba.length) {
    zprava("#rHlasZprava", `Namlouvám realistickým hlasem (${hlas})… 0/${potreba.length}`);
    const vys = await A.geminiHlas(potreba.map((i) => ({ typ: typSceny(i), mluva: mluvenyText(p.sceny[i]), text: p.sceny[i].text })), (t) => zprava("#rHlasZprava", t));
    for (let k = 0; k < potreba.length; k++) {
      const i = potreba[k], v = vys[k];
      if (!v) continue;
      const s = p.sceny[i];
      const souborId = await U.ulozSoubor(v.blob, { nazev: `hlas-${i + 1}.wav` });
      A.zapomen(souborId);
      const dek = await A.dekoduj(souborId, async () => v.blob);
      s.hlas = { souborId, delka: dek.duration, zdroj: "gemini", hlasId: "gemini", gemHlas: hlas, typ: typSceny(i), souvisly: true,
        textHash: R.hashTextu(s.text), slova: v.slova, slovaHash: R.hashTextu(s.text) };
      prepocitejTitulky(s);
      ulozPozdeji();
    }
  }
  p.hlas.souvisly = true;
}


// ------------------------------------------------------------------ hudba --
// Hudba s volnou licencí (CC BY / BY-SA / CC0) z Openverse (Jamendo, ccMixter, Free Music Archive):
// legální pro video na Instagramu i YouTube, autor se uvede v popisku. Komerční hity se do videa
// vkládat nesmí – ty jde přidat jen v aplikaci Instagram při nahrávání (mají tam licenci).
// Knihovna hledá všechna slova dotazu najednou → krátká klíčová slova, postupně od nejpřesnějšího.
const NALADY = {
  epicka: { nazev: "🔥 Epická / filmová", q: ["epic", "cinematic", "orchestral", "trailer", "heroic"] },
  napinava: { nazev: "⚡ Napínavá / dramatická", q: ["dramatic", "suspense", "tension", "dark"] },
  emotivni: { nazev: "💔 Emotivní", q: ["emotional", "piano", "inspiring", "sad"] },
  energicka: { nazev: "🏒 Energická / sportovní", q: ["rock", "energetic", "sport", "upbeat"] },
  hiphop: { nazev: "🎧 Hip-hop beat", q: ["hip hop", "beat", "rap instrumental"] },
  retro: { nazev: "📼 Retro 80s", q: ["synthwave", "80s", "retro", "electro"] },
  klidna: { nazev: "🌙 Klidná", q: ["ambient", "calm", "chill"] },
};
async function naladaPodleScenare() {
  const text = (p?.sceny || []).map((s) => s.text).join(" ").slice(0, 1500);
  if (!text || !AI()?.maKlic()) return "epicka";
  try {
    const r = await AI().gemini({
      system: "Vybíráš podkresovou hudbu ke krátkému hokejovému videu. Odpověz JSON.",
      zadani: `Scénář reelu:\n${text}\n\nKterá nálada hudby se hodí nejvíc? Možnosti: ${Object.keys(NALADY).join(", ")}. Tragédie a vzpomínky = emotivni, rekordy a legendy = epicka, napínavé zápasy = napinava, rychlé fakty = energicka nebo hiphop.`,
      schema: { type: "object", properties: { nalada: { type: "string", enum: Object.keys(NALADY) } }, required: ["nalada"] },
      teplota: 0.2,
    });
    return NALADY[r.nalada] ? r.nalada : "epicka";
  } catch { return "epicka"; }
}
const hudbaCache = new Map();
async function hledejHudbu(nalada) {
  const dotazy = [...(NALADY[nalada]?.q || [nalada]), "instrumental", "soundtrack"];
  const vse = [], videno = new Set();
  let omezeno = false;
  // postupně: hudba s volnou licencí pro komerční použití i úpravy (CC BY / BY-SA / CC0), pak i bez filtru kategorie
  const varianty = [];
  for (const q of dotazy) varianty.push(`q=${encodeURIComponent(q)}&category=music&license_type=commercial,modification`);
  for (const q of dotazy.slice(0, 2)) varianty.push(`q=${encodeURIComponent(q)}&license_type=commercial,modification`);
  let pokusu = 0;
  for (const v of varianty) {
    if (vse.length >= 6 || pokusu >= 4) break; // šetrně k limitu knihovny (anonymní hledání)
    pokusu++;
    let j = hudbaCache.get(v);
    if (!j) {
      let r;
      try { r = await fetch(`https://api.openverse.org/v1/audio/?${v}&page_size=20&mature=false`); } catch { continue; }
      if (r.status === 429) { omezeno = true; break; }
      if (!r.ok) continue;
      j = await r.json(); hudbaCache.set(v, j);
    }
    for (const x of j.results || []) if (!videno.has(x.id) && !/nd/i.test(x.license || "")) { videno.add(x.id); vse.push(x); }
  }
  if (!vse.length && omezeno) throw new Error("Hudební knihovna teď omezila počet hledání – zkus to za minutu.");
  return vse
    .filter((x) => x.url && (!x.duration || (x.duration >= 25000 && x.duration <= 600000)))
    .map((x) => ({
      id: x.id, nazev: x.title || "Bez názvu", autor: x.creator || "neznámý autor", url: x.url, delka: Math.round((x.duration || 0) / 1000),
      licence: `${String(x.license || "").toUpperCase() === "CC0" ? "CC0" : `CC ${String(x.license || "").toUpperCase()} ${x.license_version || ""}`.trim()}`,
      stranka: x.foreign_landing_url || "", zdroj: x.source || "",
    }));
}
// začátek skladby: první místo, kde hudba opravdu „nastoupí“ (přeskočí tiché intro, max 25 s)
function nastupHudby(buf) {
  const d = buf.getChannelData(0), sr = buf.sampleRate, okno = Math.floor(sr / 2);
  const rms = [];
  for (let i = 0; i + okno < d.length && i < sr * 60; i += okno) { let s = 0; for (let k = i; k < i + okno; k += 16) s += d[k] * d[k]; rms.push(Math.sqrt(s / (okno / 16))); }
  if (!rms.length) return 0;
  const serazene = [...rms].sort((a, b) => a - b), median = serazene[Math.floor(serazene.length * 0.6)];
  const idx = rms.findIndex((x) => x >= median * 0.8);
  return Math.min(25, Math.max(0, idx * 0.5));
}
async function pouzijHudbu(t, tiche = false) {
  if (!p) return;
  if (!tiche) zprava("#rHudbaZprava", `Stahuji „${esc(t.nazev)}“…`);
  const r = await fetch(t.url);
  if (!r.ok) throw new Error("Skladbu se nepodařilo stáhnout, vyber jinou.");
  const blob = await r.blob();
  const souborId = await U.ulozSoubor(blob, { nazev: `${t.nazev}.mp3` });
  const buf = await A.dekoduj(souborId, async () => blob);
  p.hudba = {
    souborId, nazev: `${t.nazev} – ${t.autor}`, hlasitost: p.hudba?.hlasitost ?? 0.14, start: nastupHudby(buf),
    licence: `„${t.nazev}“ – ${t.autor}, ${t.licence}${t.stranka ? ` (${t.stranka})` : ""}`,
  };
  vykresliHlas(); ulozPozdeji(); obnovNahled();
  if (!tiche) zprava("#rHudbaZprava", `🎵 Hudba přidaná: <b>${esc(t.nazev)}</b> (${esc(t.autor)}, ${esc(t.licence)}). Hraje pod hlasem ztlumeně, autor se sám doplní do popisku.`, "ok");
}
let hudbaVysledky = [];
async function najdiHudbu(nalada) {
  const b = $("#rHudbaNajit"); if (b) b.disabled = true;
  try {
    if (!nalada || nalada === "auto") { zprava("#rHudbaZprava", "Vybírám náladu podle scénáře…"); nalada = await naladaPodleScenare(); $("#rHudbaNalada").value = nalada; }
    zprava("#rHudbaZprava", `Hledám hudbu: ${NALADY[nalada]?.nazev || nalada}…`);
    hudbaVysledky = await hledejHudbu(nalada);
    vykresliHudbu();
    zprava("#rHudbaZprava", hudbaVysledky.length ? `Našel jsem ${hudbaVysledky.length} skladeb s volnou licencí. Pusť si ukázku ▶ a klikni <b>Použít</b>.` : "Nic jsem nenašel, zkus jinou náladu.", hudbaVysledky.length ? "ok" : "varovani");
    return hudbaVysledky;
  } catch (e) { zprava("#rHudbaZprava", esc(e.message), "chyba"); return []; }
  finally { if (b) b.disabled = false; }
}
function vykresliHudbu() {
  const el = $("#rHudbaSeznam"); if (!el) return;
  el.innerHTML = hudbaVysledky.slice(0, 10).map((t, i) => `<div class="r-hudba">
    <button type="button" class="btn small ghost" data-hudba-prehrat="${i}" title="Ukázka">▶</button>
    <div><b>${esc(t.nazev)}</b><small class="muted">${esc(t.autor)} · ${t.delka ? `${Math.floor(t.delka / 60)}:${String(t.delka % 60).padStart(2, "0")} · ` : ""}${esc(t.licence)}</small></div>
    <button type="button" class="btn small" data-hudba-pouzit="${i}">Použít</button></div>`).join("");
}
let ukazka = null;
// automaticky: když reel nemá hudbu, po vygenerování hlasu se vybere nálada a první vhodná skladba
async function autoHudba() {
  if (!p || p.hudba || p.bezHlasu || p.vzhled?.autoHudba === false) return;
  try {
    const nalada = await naladaPodleScenare();
    const seznam = await hledejHudbu(nalada);
    for (const t of seznam.slice(0, 4)) {
      try { await pouzijHudbu(t, true); hudbaVysledky = seznam; vykresliHudbu(); window.DHToast?.(`🎵 Přidal jsem hudbu „${esc(t.nazev)}“ (${esc(NALADY[nalada].nazev)}). Změníš ji v sekci Hudba.`, "ok", 6000); return; } catch { /* další */ }
    }
  } catch (e) { console.warn("Automatická hudba:", e?.message); }
}

async function hlasVse() {
  const b = $("#rGenHlas"); b.disabled = true;
  try {
    if (p.hlas.hlasId === "gemini") {
      if (!A.maGeminiHlas()) throw new Error("Gemini hlas potřebuje Gemini klíč (zdarma z aistudio.google.com/apikey) – vlož ho v Můj styl → AI.");
      await hlasGemini();
      ulozPozdeji(); vykresliHlas(); vykresliStrih(); obnovNahled();
      zprava("#rHlasZprava", `Hlas je hotový ✓ Každá scéna má vlastní režii, titulky jsou časované na slova. Délka reelu ${R.casovaOsa(p).celkem.toFixed(1)} s.`, "ok");
      autoHudba();
      return;
    }
    if (p.hlas.hlasId === "eleven" && A.maEleven()) {
      if (p.sceny.some((s) => /\d/.test(s.text))) { zprava("#rHlasZprava", "Připravuji čísla pro hlas (roky, skóre, data)…"); await pripravMluvu(p.sceny.map((_, i) => i)); }
      let vcelku = false;
      try { vcelku = await hlasNajednou(); } catch (e) { if (!e.nelzeCasy) throw e; }
      if (vcelku) {
        ulozPozdeji(); vykresliHlas(); vykresliStrih(); obnovNahled();
        zprava("#rHlasZprava", `Hlas je hotový – namluvený vcelku, titulky jsou časované na slova ✓ Délka reelu ${R.casovaOsa(p).celkem.toFixed(1)} s.`, "ok");
        autoHudba();
        return;
      }
    }
    p.hlas.souvisly = false;
    if (p.sceny.some((s) => /\d/.test(s.text))) {
      zprava("#rHlasZprava", "Připravuji čísla pro hlas (roky, skóre, data)…");
      await pripravMluvu(p.sceny.map((_, i) => i));
    }
    for (let i = 0; i < p.sceny.length; i++) {
      const s = p.sceny[i];
      if (s.hlas && s.hlas.textHash === R.hashTextu(s.text) && s.hlas.zdroj !== "mikrofon" && s.hlas.hlasId === p.hlas.hlasId) continue;
      zprava("#rHlasZprava", `Generuji český hlas${p.hlas.hlasId === "eleven" ? " (ElevenLabs)" : ""}… scéna ${i + 1} / ${p.sceny.length}`);
      await hlasScenu(i, true);
      s.hlas.hlasId = p.hlas.hlasId;
      ulozPozdeji();
    }
    vykresliHlas(); vykresliStrih(); obnovNahled();
    zprava("#rHlasZprava", `Hlas je hotový ve všech scénách. Délka reelu ${R.casovaOsa(p).celkem.toFixed(1)} s.`, "ok");
    autoHudba();
  } catch (e) {
    // ElevenLabs / Piper selže (knihovní hlas na free plánu, kredity, model) → samo se namluví hlasem Gemini
    if (p.hlas.hlasId !== "gemini" && A.maGeminiHlas()) {
      try {
        zprava("#rHlasZprava", "ElevenLabs nepovolil namluvení – namlouvám místo toho realistickým hlasem Gemini…");
        p.hlas.hlasId = "gemini"; p.hlas.gemVolba = true;
        await hlasGemini();
        ulozPozdeji(); vykresliHlas(); vykresliStrih(); obnovNahled();
        zprava("#rHlasZprava", `Hlas je hotový ✓ (Gemini, protože ElevenLabs odmítl: ${esc(e.message.slice(0, 120))}…) Délka reelu ${R.casovaOsa(p).celkem.toFixed(1)} s.`, "ok");
        autoHudba();
        return;
      } catch (e2) { zprava("#rHlasZprava", esc(e2.message), "chyba"); return; }
    }
    zprava("#rHlasZprava", esc(e.message), "chyba");
  }
  finally { b.disabled = false; }
}

// --------------------------------------------- hotové audio (ElevenLabs bez API) --

async function kopirujProEleven() {
  if (!p?.sceny.length) { zprava("#rHlasZprava", "Nejdřív napiš scénář.", "chyba"); return; }
  const text = A.textProElevenLabs(p.sceny.map((s) => ({ ...s, text: mluvenyText(s) })));
  try {
    await navigator.clipboard.writeText(text);
    zprava("#rHlasZprava", `Text zkopírován ✓ (${text.length} znaků, ${p.sceny.length} scén). V ElevenLabs ho vlož do <b>Text to Speech</b>, vyber hlas <b>Kuba</b>, klikni <b>Generate</b>, stáhni MP3 a nahraj ho sem tlačítkem <b>📥 Nahrát celé audio</b>.`, "ok");
  } catch {
    $("#rElevenText").value = text;
    $("#rElevenText").hidden = false;
    $("#rElevenText").select();
    zprava("#rHlasZprava", "Kopírování zablokoval prohlížeč – text je označený níž, zkopíruj ho ručně (Ctrl+C).", "varovani");
  }
}

async function ulozHlasSceny(i, buf, zdroj, nazev, extra = {}) {
  const blob = A.naWav(buf);
  const souborId = await U.ulozSoubor(blob, { nazev });
  A.zapomen(souborId);
  const dek = await A.dekoduj(souborId, async () => blob);
  const s = p.sceny[i];
  s.hlas = { souborId, delka: dek.duration, zdroj, hlasId: zdroj, textHash: R.hashTextu(s.text), ...extra };
  if (extra.slova) s.hlas.slovaHash = R.hashTextu(s.text);
  else vetyHlasu(s, dek);
  prepocitejTitulky(s);
}

async function importCelehoAudia(soubor) {
  if (!soubor || !p) return;
  if (!p.sceny.length) { zprava("#rHlasZprava", "Nejdřív napiš scénář – audio se rozdělí podle jeho scén.", "chyba"); return; }
  zprava("#rHlasZprava", "Načítám audio a hledám pauzy mezi scénami…");
  try {
    const buf = await A.dekoduj(`import-${Date.now()}`, async () => soubor);
    const useky = A.rozdelNaSceny(buf, p.sceny.map((s) => s.text));
    // střihy na sebe navazují (nic se nezahodí) → po složení zní hlas stejně plynule jako původní nahrávka
    for (let i = 0; i < useky.length; i++) {
      const od = i ? (useky[i - 1].do + useky[i].od) / 2 : 0;
      const doS = i < useky.length - 1 ? (useky[i].do + useky[i + 1].od) / 2 : buf.duration;
      await ulozHlasSceny(i, A.vyrizni(buf, od, doS), "import", `voiceover-${i + 1}.wav`, { souvisly: true });
    }
    p.hlas.souvisly = true;
    vykresliHlas(); vykresliStrih(); ulozPozdeji(); obnovNahled();
    zprava("#rHlasZprava", `Audio (${buf.duration.toFixed(1)} s) je rozdělené do ${useky.length} scén ✓ Proklikej ▶ u scén – kdyby střih seděl špatně, nahraj audio ke konkrétní scéně tlačítkem 📥 Soubor.`, "ok");
  } catch (e) { zprava("#rHlasZprava", esc(e.message), "chyba"); }
}

let souborProScenu = null;
async function importSceny(soubor) {
  const i = souborProScenu;
  souborProScenu = null;
  if (!soubor || i === null || !p?.sceny[i]) return;
  try {
    const buf = await A.dekoduj(`import-${Date.now()}`, async () => soubor);
    await ulozHlasSceny(i, buf, "import", `scena-${i + 1}.wav`);
    vykresliHlas(); vykresliStrih(); ulozPozdeji(); obnovNahled();
    zprava("#rHlasZprava", `Audio scény ${i + 1} nahrané (${buf.duration.toFixed(1)} s).`, "ok");
  } catch (e) { zprava("#rHlasZprava", `Audio se nepodařilo načíst: ${esc(e.message)}`, "chyba"); }
}

let nahravani = null;
async function mikrofon(i, tl) {
  if (nahravani) {
    const { rec, idx } = nahravani;
    nahravani = null;
    const blob = await rec.zastav();
    const souborId = await U.ulozSoubor(blob, { nazev: `nahravka-${idx + 1}.webm` });
    const buf = await A.dekoduj(souborId, async () => blob);
    const s = p.sceny[idx];
    s.hlas = { souborId, delka: buf.duration, zdroj: "mikrofon", textHash: R.hashTextu(s.text) };
    vetyHlasu(s, buf);
    prepocitejTitulky(s);
    vykresliHlas(); vykresliStrih(); ulozPozdeji(); obnovNahled();
    zprava("#rHlasZprava", `Nahrávka scény ${idx + 1} uložena (${buf.duration.toFixed(1)} s).`, "ok");
    return;
  }
  try {
    nahravani = { rec: await A.nahravkaZMikrofonu(), idx: i };
    tl.textContent = "⏹ Zastavit";
    zprava("#rHlasZprava", `🔴 Nahrávám scénu ${i + 1} – přečti text a klikni na Zastavit.`, "varovani");
  } catch (e) { zprava("#rHlasZprava", esc(e.message), "chyba"); }
}

// --------------------------------------------------------------- náhled --

async function obnovNahled(t = 0) {
  if (!p || !nahled) return;
  try {
    await nahled.nacti(p, (chyba) => zprava("#rNahledZprava", esc(chyba), "chyba"));
    const osa = R.casovaOsa(p);
    $("#rPosuv").max = osa.celkem.toFixed(2);
    $("#rPosuv").value = Math.min(t, osa.celkem);
    $("#rCas").textContent = `${cas(t)} / ${cas(osa.celkem)}`;
    await nahled.snimek(Math.min(t, Math.max(0, osa.celkem - 0.01)));
  } catch (e) { zprava("#rNahledZprava", esc(e.message), "chyba"); }
}

async function prehrat() {
  const b = $("#rPrehrat");
  if (nahled.bezi) { nahled.zastav(); b.textContent = "▶ Přehrát"; return; }
  b.textContent = "⏸ Pauza";
  zprava("#rNahledZprava", "");
  try {
    await nahled.prehraj(p, +$("#rPosuv").value || 0, (t, konec) => {
      $("#rPosuv").value = t;
      $("#rCas").textContent = `${cas(t)} / ${cas(nahled.osa.celkem)}`;
      if (konec) b.textContent = "▶ Přehrát";
    });
  } catch (e) { b.textContent = "▶ Přehrát"; zprava("#rNahledZprava", esc(e.message), "chyba"); }
}

// ------------------------------------------------------------- 7. export --

// potvrzení práv přímo z kontroly (jedním klikem pro všechny vypsané záběry)
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-potvrd-prava]");
  if (!b || !p) return;
  for (const id of b.dataset.potvrdPrava.split(",")) {
    const k = p.klipy[id];
    if (k) k.licence = { ...(k.licence || {}), stav: "prava", poznamka: (k.licence?.poznamka ? k.licence.poznamka + " · " : "") + "práva potvrzena při exportu", potvrzeno: Date.now() };
  }
  ulozPozdeji();
  obnovKontrolu();
});

async function obnovKontrolu({ bezZpravy = false } = {}) {
  if (!p) return null;
  const k = await R.kontrola(p);
  if (jeNovyFormat(p.scenar?.format)) k.body.push(...kontrolaFormatu().filter((b) => b.stav !== "ok").map((b) => ({ ...b, stav: "varovani", text: `Pravidla formátu: ${b.text}` })));
  const ikona = { ok: "✅", varovani: "⚠️", chyba: "⛔" };
  $("#rKontrola").innerHTML = `<ul class="overeni">${k.body.map((b) => `<li class="r-qc ${b.stav}"><span>${ikona[b.stav]}</span><div>${esc(b.text)}${b.prava?.length ? `<div class="akce" style="margin-top:6px"><button type="button" class="btn small ghost" data-potvrd-prava="${b.prava.join(",")}">✔ Mám práva k těmto záběrům</button></div>` : ""}</div></li>`).join("")}</ul>`;
  const tvrde = k.body.filter((b) => b.stav === "chyba" && b.tvrda);
  const tl = $("#rRender");
  tl.disabled = tvrde.length > 0;
  tl.textContent = k.ok ? "🎬 Vyrenderovat MP4" : "⚠️ Vyrenderovat i tak";
  if (!bezZpravy) zprava("#rRenderZprava", k.ok ? "Kontrola prošla – můžeš renderovat."
    : tvrde.length ? "Export teď nejde: body označené ⛔ výše (práva k záběrům / chybějící scény / formát) se musí vyřešit."
      : "Kontrola našla problémy (⛔). Můžeš je opravit, nebo kliknout na <b>⚠️ Vyrenderovat i tak</b> – video se vytvoří i s nimi.", k.ok ? "ok" : tvrde.length ? "chyba" : "varovani");
  $("#rQcSouhrn").innerHTML = k.body.filter((b) => b.stav !== "ok").length ? `${k.body.filter((b) => b.stav === "chyba").length} ⛔ · ${k.body.filter((b) => b.stav === "varovani").length} ⚠️` : "✅ připraveno";
  return k;
}

let zrusit = false;
async function vyrenderuj() {
  const k = await obnovKontrolu();
  if (!k) return;
  if (!k.ok) {
    if (k.body.some((x) => x.stav === "chyba" && x.tvrda)) return;
    const problemy = k.body.filter((x) => x.stav === "chyba").map((x) => `• ${x.text}`).join("\n");
    const prava = k.body.some((x) => x.prava?.length);
    if (!confirm(`Kontrola našla tyto problémy:\n\n${problemy}\n\nVyrenderovat video i tak?${prava ? "\n\n(U záběrů bez potvrzených práv ručíš za jejich použití ty.)" : ""}`)) return;
  }
  nahled?.zastav();
  zrusit = false;
  const b = $("#rRender"); b.disabled = true;
  $("#rZrusit").hidden = false;
  $("#rPrubeh").hidden = false;
  const start = Date.now();
  try {
    const out = await R.render(p, {
      pokrok: (x, text) => { $("#rPrubeh").value = x; zprava("#rRenderZprava", `${esc(text)} · ${Math.round(x * 100)} % · ${Math.round((Date.now() - start) / 1000)} s`); },
      zruseno: () => zrusit,
    });
    const id = U.noveId("render");
    await U.uloz("rendery", { id, projektId: p.id, nazev: p.nazev, blob: out.blob, cas: Date.now(), delka: out.delka, velikost: out.blob.size, format: out.format });
    p.rendery = [...(p.rendery || []), id];
    ulozPozdeji();
    const url = URL.createObjectURL(out.blob);
    $("#rVystup").innerHTML = `<video src="${url}" controls playsinline></video>
      <div class="akce"><a class="btn" href="${url}" download="denik-hokeje-${slug(p.nazev)}.mp4">⬇️ Stáhnout MP4</a>
        <button type="button" class="btn ghost" id="rObalka">🖼️ Stáhnout obálku (háček)</button></div>
      <p class="muted" style="font-size:12.5px;margin:6px 0 0">Na Instagramu při nahrávání klikni na <b>Upravit obálku → Přidat z fotek</b> a dej tuhle obálku – v mřížce profilu i ve feedu pak bude vidět háček, ne náhodný snímek.</p>
      <p class="muted" style="font-size:13px">${(out.blob.size / 1048576).toFixed(1)} MB · ${out.delka.toFixed(1)} s · 1080×1920 · H.264 · ${out.format.audio.mux.toUpperCase()}</p>`;
    zprava("#rRenderZprava", `Hotovo za ${Math.round((Date.now() - start) / 1000)} s. Reel je uložený i v historii.`, "ok");
    $("#rObalka")?.addEventListener("click", stahniObalku);
    vykresliHistorii();
  } catch (e) {
    console.error("Render selhal:", e);
    zprava("#rRenderZprava", `⛔ Render se nepovedl: ${esc(e?.message || String(e))}`, "chyba");
    $("#rRenderZprava").scrollIntoView({ block: "center", behavior: "smooth" });
  }
  finally { $("#rZrusit").hidden = true; $("#rPrubeh").hidden = true; await obnovKontrolu({ bezZpravy: true }).catch(() => {}); }
}

async function stahniObalku() {
  try {
    const blob = await R.obalka(p);
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `obalka-${slug(p.nazev)}.jpg` });
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { window.DHToast?.(`Obálku se nepodařilo vytvořit: ${e.message}`, "chyba"); }
}

function scenarText() {
  const osa = R.casovaOsa(p);
  return [`${p.nazev}`, `Délka: ${osa.celkem.toFixed(0)} s · ${p.sceny.length} scén`, ...(jeNovyFormat(p.format) ? [`Formát: ${nazevFormatu(p)}`, `Hook na obrazovce: ${String(p.sceny[0]?.titulek || "").replace(/\*/g, "")}`] : []), "",
    ...osa.segmenty.map((seg) => `[${cas(seg.od)}–${cas(seg.do)}] SCÉNA ${seg.i + 1}${seg.scena.titulek ? ` · NÁPIS: ${seg.scena.titulek}` : ""}\nVO: ${seg.scena.text.replace(/\*/g, "")}\nZÁBĚR: ${seg.scena.zaber}${seg.scena.klip ? ` → ${p.klipy[seg.scena.klip.klipId]?.nazev} (od ${seg.scena.klip.start}s)` : ""}\n`),
    p.scenar.cta ? `CTA: ${p.scenar.cta}` : "",
    ...(jeNovyFormat(p.format) ? [p.scenar.odpoved ? `ODPOVĚĎ: ${p.scenar.odpoved}` : "", p.scenar.moznosti?.length ? `MOŽNOSTI: ${p.scenar.moznosti.join(" / ")}` : "", `\nPOPISEK:\n${p.scenar.popisek || ""}`, `HASHTAGY: ${(p.scenar.hashtagy || []).join(" ")}`, `\nPŘIPNUTÝ KOMENTÁŘ:\n${p.scenar.prvniKomentar || ""}`] : [])].join("\n");
}

function zdrojeText() {
  const pouzite = pouziteKlipy();
  return ["ZDROJE FAKTŮ", ...p.vyzkum.fakta.filter((f) => f.pouzit !== false).map((f) => `- ${f.text} [${JISTOTA[f.jistota] || f.jistota}]\n  ${(f.zdroje || []).map((z) => `${z.titulek}: ${z.uri}`).join("\n  ") || "bez zdroje"}`),
    "", "ZÁBĚRY A LICENCE", ...[...pouzite].map((id) => p.klipy[id]).filter(Boolean).map((k) => `- ${k.nazev} · ${k.licence?.nazev || ""}${k.licence?.autor ? ` · autor: ${k.licence.autor}` : ""}${k.puvod ? ` · ${k.puvod}` : ""}`),
    p.hudba ? `\nHUDBA: ${p.hudba.nazev} · ${p.hudba.licence || "licence neuvedena"}` : ""].join("\n");
}

function popisekSKredity() {
  const pouzite = [...pouziteKlipy()].map((id) => p.klipy[id]).filter((k) => k && (["volna", "cc-yt"].includes(k.licence?.stav) || (k.licence?.stav === "prava" && k.licence?.autor)));
  const kredity = pouzite.length ? `📹 Záběry a fotky: ${pouzite.map((k) => `${k.licence.autor || k.nazev} (${k.licence.stav === "prava" ? "se svolením" : k.licence.nazev}${k.licence.stav === "cc-yt" && k.puvod ? `, ${k.puvod}` : ""})`).join(", ")}` : "";
  const t = $("#rPopisekReel").value.trim();
  return [t, kredity].filter(Boolean).join("\n\n");
}

async function vykresliHistorii() {
  let r = [];
  try { r = await U.vsechny("rendery"); } catch { /* nic */ }
  r.sort((a, b) => b.cas - a.cas);
  $("#rHistorie").innerHTML = r.length ? r.map((x) => `<label class="r-render check"><input type="checkbox" data-r-vyber="${x.id}">
      <span><b>${esc(x.nazev)}</b><br><small class="muted">${new Date(x.cas).toLocaleString("cs-CZ")} · ${x.delka.toFixed(0)} s · ${(x.velikost / 1048576).toFixed(1)} MB</small></span>
      <button type="button" class="btn small ghost" data-r-stahnirender="${x.id}">⬇️</button><button type="button" class="btn small ghost" data-r-yt="${x.id}" title="Nahrát na YouTube">▶ YT</button><button type="button" class="btn small ghost" data-r-smazrender="${x.id}">✕</button></label>`).join("")
    : '<p class="muted">Zatím žádné vyrenderované reels.</p>';
}

let jszip = null;
async function nactiJSZip() {
  if (window.JSZip) return window.JSZip;
  jszip = jszip || new Promise((ok, chyba) => {
    const sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    sc.integrity = "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG"; sc.crossOrigin = "anonymous"; // kontrola, že CDN nepodstrčilo jiný kód
    sc.onload = () => ok(window.JSZip); sc.onerror = () => { jszip = null; chyba(new Error("ZIP knihovnu se nepodařilo načíst.")); };
    document.head.appendChild(sc);
  });
  return jszip;
}

async function hromadnyExport() {
  const ids = $$("[data-r-vyber]:checked").map((i) => i.dataset.rVyber);
  if (!ids.length) { zprava("#rRenderZprava", "Zaškrtni reels v historii.", "varovani"); return; }
  const JSZip = await nactiJSZip();
  const zip = new JSZip();
  for (const id of ids) {
    const r = await U.nacti("rendery", id);
    if (!r) continue;
    const proj = await U.nacti("projekty", r.projektId);
    const nazev = `${slug(r.nazev)}-${new Date(r.cas).toISOString().slice(0, 10)}`;
    zip.file(`${nazev}/reel.mp4`, r.blob);
    if (proj) {
      const puvodni = p; p = proj;
      zip.file(`${nazev}/titulky.srt`, R.srt(proj));
      zip.file(`${nazev}/scenar.txt`, scenarText());
      zip.file(`${nazev}/zdroje.txt`, zdrojeText());
      zip.file(`${nazev}/popisek.txt`, [proj.scenar.popisek, proj.scenar.cta, proj.scenar.hashtagy.join(" ")].filter(Boolean).join("\n\n"));
      p = puvodni;
    }
  }
  stahni(await zip.generateAsync({ type: "blob" }), `denik-hokeje-reels-${new Date().toISOString().slice(0, 10)}.zip`);
}

// ----------------------------------------------------------------- události --

function init() {
  if (!$("#zalozkaReels")) return;
  nahled = new R.Nahled($("#rPlatno"));
  $("#rYtKlic").value = Z.ytKlic() ? "••••••••" : "";
  if ($("#rGhToken")) $("#rGhToken").value = Z.ghToken() ? "••••••••" : "";
  vykresliVse();
  vykresliProjekty();
  vykresliHistorii();

  $("#zalozkaReels").addEventListener("click", async (e) => {
    const t = e.target.closest("button, a, [data-tema]");
    if (!t) return;
    const d = t.dataset;
    if (t.classList.contains("r-krok")) return prepniKrok(d.krok);
    if (d.rKrokOdkaz) { e.preventDefault(); return prepniKrok(d.rKrokOdkaz); }
    if (d.tema) { $("#rTema").value = d.tema; return; }
    if (d.rOtevri) return otevri(d.rOtevri);
    if (d.rSmaz) { if (confirm("Smazat projekt?")) { await U.smaz("projekty", d.rSmaz); if (p?.id === d.rSmaz) { p = null; vykresliVse(); } vykresliProjekty(); } return; }
    if (!p) return;
    const sc = t.closest(".r-scena, .r-strih-scena, .r-hlas-scena");
    const i = sc ? +sc.dataset.i : -1;
    if (d.rAkce) {
      if (d.rAkce === "nahoru" && i > 0) [p.sceny[i - 1], p.sceny[i]] = [p.sceny[i], p.sceny[i - 1]];
      else if (d.rAkce === "dolu") [p.sceny[i + 1], p.sceny[i]] = [p.sceny[i], p.sceny[i + 1]];
      else if (d.rAkce === "smazat") { if (!confirm("Smazat scénu?")) return; p.sceny.splice(i, 1); }
      else if (d.rAkce === "prepsat") return prepisScenu(i);
      vykresliVse(); ulozPozdeji(); return;
    }
    if (d.rSakce) {
      if (d.rSakce === "ukaz") { const osa = R.casovaOsa(p); return obnovNahled(osa.segmenty[i].od + 0.3); }
      if (d.rSakce === "nahoru" && i > 0) [p.sceny[i - 1], p.sceny[i]] = [p.sceny[i], p.sceny[i - 1]];
      if (d.rSakce === "dolu" && i < p.sceny.length - 1) [p.sceny[i + 1], p.sceny[i]] = [p.sceny[i], p.sceny[i + 1]];
      vykresliVse(); ulozPozdeji(); obnovNahled(); return;
    }
    if (d.rHakce) {
      const s = p.sceny[i];
      if (d.rHakce === "prehrat" && s.hlas) { const buf = await A.dekoduj(s.hlas.souborId, () => U.souborBlob(s.hlas.souborId)); A.prehraj(buf); return; }
      if (d.rHakce === "tts") { try { t.disabled = true; await hlasScenu(i); vykresliHlas(); vykresliStrih(); ulozPozdeji(); obnovNahled(); zprava("#rHlasZprava", `Hlas scény ${i + 1} hotový.`, "ok"); } catch (er) { zprava("#rHlasZprava", esc(er.message), "chyba"); } finally { t.disabled = false; } return; }
      if (d.rHakce === "mic") return mikrofon(i, t);
      if (d.rHakce === "soubor") { souborProScenu = i; $("#rSouborSceny").value = ""; $("#rSouborSceny").click(); return; }
      if (d.rHakce === "titulky") { s.titulkyRucne = false; prepocitejTitulky(s); vykresliHlas(); ulozPozdeji(); obnovNahled(); return; }
    }
    if (d.rHledat !== undefined) { t.disabled = true; try { await hledatScenu(+d.rHledat); } catch (er) { zprava("#rZaberyZprava", esc(er.message), "chyba"); } t.disabled = false; return; }
    if (d.rPouzit !== undefined) return pouzitVysledek(+d.rPouzit);
    if (d.rZpresnit !== undefined) return zpresniTitulky(t);
    if (d.rDalsi !== undefined) return pouzitVysledek(+d.rDalsi, true);
    if (d.rBezstrihu !== undefined) { p.sceny[+d.rBezstrihu].extra = []; vykresliZabery(); vykresliStrih(); ulozPozdeji(); obnovNahled(); return; }
    if (d.rSmazstrih) { const [si, j] = d.rSmazstrih.split(":").map(Number); p.sceny[si].extra.splice(j, 1); vykresliZabery(); vykresliStrih(); ulozPozdeji(); obnovNahled(R.casovaOsa(p).segmenty[si]?.od + 0.3); return; }
    if (d.rNahled !== undefined) return nahledVysledku(+d.rNahled);
    if (d.rSoubor !== undefined) return vlozStazeny(+d.rSoubor);
    if (d.rYtdlp !== undefined) return prikazYtdlp(+d.rYtdlp);
    if (d.rYtcc !== undefined) return nactiZYouTube(+d.rYtcc, t);
    if (d.rSmazklip) {
      if (pouziteKlipy().has(d.rSmazklip) && !confirm("Záběr je použitý ve scéně. Odebrat?")) return;
      p.sceny.forEach((s) => {
        s.extra = (s.extra || []).filter((z) => z.klipId !== d.rSmazklip);
        if (s.klip?.klipId === d.rSmazklip) s.klip = s.extra.shift() || null;
      });
      delete p.klipy[d.rSmazklip]; R.zapomenMedium(d.rSmazklip);
      vykresliZabery(); vykresliStrih(); ulozPozdeji(); obnovNahled(); return;
    }
    if (d.rYt) { window.DHYtStudio?.publikovatReel(d.rYt); return; }
    if (d.rStahnirender) { const r = await U.nacti("rendery", d.rStahnirender); if (r) stahni(r.blob, `denik-hokeje-${slug(r.nazev)}.mp4`); return; }
    if (d.rSmazrender) { if (confirm("Smazat render z historie?")) { await U.smaz("rendery", d.rSmazrender); vykresliHistorii(); } return; }
    if (t.id === "rHudbaPryc") { p.hudba = null; vykresliHlas(); ulozPozdeji(); return; }
  });

  const zmena = (e) => {
    if (!p) return;
    const t = e.target, d = t.dataset;
    const sc = t.closest(".r-scena, .r-strih-scena, .r-hlas-scena");
    const i = sc ? +sc.dataset.i : -1;
    if (d.rPole) { p.sceny[i][d.rPole] = t.value; if (d.rPole === "text") prepocitejTitulky(p.sceny[i]); ulozPozdeji(); if (e.type === "change") { vykresliHlas(); obnovNahled(R.casovaOsa(p).segmenty[i]?.od + 0.3); } return; }
    if (d.rDotaz) { p.sceny[i].dotazy[d.rDotaz] = t.value; ulozPozdeji(); return; }
    if (t.name === "rHook") { p.scenar.hook = +t.value; const hk = p.scenar.hooky[p.scenar.hook]; p.sceny[0].text = hk.text; if (hk.obrazovka) p.sceny[0].titulek = hk.obrazovka; prepocitejTitulky(p.sceny[0]); vykresliScenar(); vykresliHlas(); ulozPozdeji(); return; }
    if (d.fakt !== undefined) { p.vyzkum.fakta[+d.fakt].pouzit = t.checked; ulozPozdeji(); return; }
    if (d.rZknihovny !== undefined || d.rKlip !== undefined) {
      const si = +(d.rZknihovny ?? d.rKlip);
      if (t.value) priradKlip(si, t.value); else p.sceny[si].klip = null;
      vykresliZabery(); vykresliStrih(); ulozPozdeji(); obnovNahled(R.casovaOsa(p).segmenty[si]?.od + 0.3); return;
    }
    if (d.rK) {
      const k = p.sceny[i].klip;
      k[d.rK] = t.type === "range" ? +t.value : t.value;
      if (d.rK === "start") sc.querySelector('[data-r-hodnota="start"]').textContent = `${(+t.value).toFixed(1)} s`;
      ulozPozdeji();
      const osa = R.casovaOsa(p);
      obnovNahled(osa.segmenty[i].od + (d.rK === "start" ? 0.05 : 0.6));
      return;
    }
    if (d.rPrava) { const k = p.klipy[d.rPrava]; k.licence.stav = t.checked ? "prava" : "neovereno"; k.licence.nazev = t.checked ? "vlastní import – práva potvrzena uživatelem" : "vlastní import – potvrď práva"; vykresliZabery(); ulozPozdeji(); return; }
    if (d.rPuvod) { p.klipy[d.rPuvod].puvod = t.value; ulozPozdeji(); return; }
    if (d.rT) {
      const j = +t.closest(".r-titulek").dataset.j;
      const tt = p.sceny[i].titulky[j];
      tt[d.rT] = d.rT === "text" ? t.value : +t.value;
      p.sceny[i].titulkyRucne = true; ulozPozdeji(); return;
    }
  };
  $("#zalozkaReels").addEventListener("input", zmena);
  $("#zalozkaReels").addEventListener("change", zmena);

  $("#rNavrhniTemata").addEventListener("click", navrhniTemata);
  $("#rZalozit").addEventListener("click", zalozProjekt);
  $("#rVyzkum").addEventListener("click", vyzkum);
  $("#rOveritFakta").addEventListener("click", overFakta);
  $("#rNapsat").addEventListener("click", napisScenar);
  naplnFormaty(); ukazFormat("dokument", "", $('[data-rkrok="zalozit"]'));
  vykresliHistoriiReels(); doplnHistoriiZProjektu();
  $$("[data-r-format], [data-r-varianta]").forEach((sel) => sel.addEventListener("change", (e) => {
    e.stopPropagation();
    const koren = e.target.closest("[data-rkrok]");
    const format = $("[data-r-format]", koren).value;
    const varianta = $("[data-r-varianta]", koren).value;
    // krok 3 mění otevřený projekt, krok 1 jen nový
    if (p && koren.dataset.rkrok === "scenar") {
      p.format = format; p.varianta = format === "napadne" ? varianta : ""; ulozPozdeji();
      zprava("#rScenarZprava", `Formát: ${esc(nazevFormatu(p))}. Klikni na ✍️ Napsat scénář, ať se scénář přepíše do nového formátu.`, "ok");
    }
    ukazFormat(format, varianta, koren);
  }));
  $("#rYtOdkaz")?.addEventListener("change", (e) => {
    if (!p) return;
    p.ytOdkaz = e.target.value.trim();
    if (p.scenar?.popisek || p.scenar?.teloPopisku) { p.scenar.popisek = vlozYtOdkaz(p.scenar.popisek, p.ytOdkaz); vykresliScenar(); }
    ulozPozdeji();
  });
  $("#rHistorieReels")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-r-histsmaz]"); if (!b) return;
    ulozHistoriiReels(historieReels().filter((x) => x.id !== b.dataset.rHistsmaz)); vykresliHistoriiReels();
  });
  $("#rCilCta").addEventListener("change", (e) => { if (p) { p.cilCta = e.target.value; p.vzhled = p.vzhled || {}; p.vzhled.outroTlacitko = tlacitkoOutra(); ulozPozdeji(); } });
  ["#rOutro1", "#rOutro2"].forEach((s) => $(s).addEventListener("input", () => {
    if (!p) return;
    p.vzhled = p.vzhled || {};
    const o = [$("#rOutro1").value.trim(), $("#rOutro2").value.trim()];
    p.vzhled.outroText = o[0] || o[1] ? o : null;
    ulozPozdeji(); obnovNahled?.();
  }));
  $("#rPrvniKomentar").addEventListener("input", (e) => { if (p) { p.scenar.prvniKomentar = e.target.value; ulozPozdeji(); } });
  $("#rPridatScenu").addEventListener("click", () => { if (!p) return; p.sceny.push({ id: U.noveId("s"), text: "", titulek: "", zaber: "", dotazy: Object.fromEntries(LANG.map((l) => [l, ""])), fakta: [], klip: null, hlas: null, titulky: [], titulkyRucne: false }); vykresliVse(); ulozPozdeji(); });
  $("#rPopisekReel").addEventListener("input", (e) => { p.scenar.popisek = e.target.value; p.scenar.cta = ""; p.scenar.hashtagy = []; ulozPozdeji(); });
  $("#rPopisekReel").addEventListener("change", () => { if (p && jeNovyFormat(p.scenar?.format)) vykresliVystupFormatu(); });
  $("#rPrvniKomentar").addEventListener("change", () => { if (p && jeNovyFormat(p.scenar?.format)) vykresliVystupFormatu(); });
  $("#rHledatVse").addEventListener("click", hledatVse);
  $("#rHledatWeb").addEventListener("click", hledatWeb);
  $("#rPriradit").addEventListener("click", automatickyPriradit);
  $("#rFire")?.addEventListener("click", najdiAPoskladej);
  $("#rImport").addEventListener("change", (e) => { importuj([...e.target.files]); e.target.value = ""; });
  const drop = $("#rDrop");
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("drop"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("drop"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("drop"); if (p) importuj([...e.dataTransfer.files]); });
  if ($("#rJenStahnout")) {
    $("#rJenStahnout").checked = nactiVolbu("dhpf_jen_stahnout");
    $("#rJenStahnout").addEventListener("change", (e) => { ulozVolbu("dhpf_jen_stahnout", e.target.checked); if (p?.sceny) vykresliZabery(); });
  }
  if ($("#rOdpovednost")) {
    $("#rOdpovednost").checked = nactiVolbu("dhpf_odpovednost");
    $("#rOdpovednost").addEventListener("change", (e) => ulozVolbu("dhpf_odpovednost", e.target.checked));
  }
  $("#rGhUlozit")?.addEventListener("click", () => {
    const v = $("#rGhToken").value.trim();
    try { if (v && !v.startsWith("••")) localStorage.setItem(Z.GH_KLIC, v); if (!v) localStorage.removeItem(Z.GH_KLIC); } catch { /* nic */ }
    $("#rGhToken").value = Z.ghToken() ? "••••••••" : "";
    zprava("#rGhZprava", Z.ghToken() ? "GitHub token uložen (jen v tomhle prohlížeči). U videí s ⓒ CC BY teď půjde „☁️ Načíst z YouTube“ (když běží runner na počítači)." : "GitHub token odebrán.", "ok");
  });
  $("#rYtUlozit").addEventListener("click", () => {
    const v = $("#rYtKlic").value.trim();
    try { if (v && !v.startsWith("••")) localStorage.setItem("dhpf_youtube_klic", v); if (!v) localStorage.removeItem("dhpf_youtube_klic"); } catch { /* nic */ }
    $("#rYtKlic").value = Z.ytKlic() ? "••••••••" : "";
    zprava("#rYtZprava", Z.ytKlic() ? "YouTube klíč uložen (jen v tomhle prohlížeči)." : "YouTube klíč odebrán.", "ok");
    if (p) vykresliZabery();
  });
  for (const [id, klic] of [["#rStrihStyl", "strih"], ["#rBarvy", "barvy"], ["#rProlnuti", "prolnuti"], ["#rTitulkyZap", "titulky"], ["#rZvyrazneni", "zvyrazneni"], ["#rLogoZap", "logo"], ["#rOutro", "outro"], ["#rHacek", "hacek"], ["#rTitulkyStyl", "titulkyStyl"], ["#rVelkaCisla", "velkaCisla"], ["#rCenyMista", "cenyMista"], ["#rCinknuti", "cinknuti"], ["#rSfxTitulky", "sfxTitulky"]]) {
    $(id)?.addEventListener("change", (e) => { if (!p) return; p.vzhled[klic] = e.target.type === "checkbox" ? e.target.checked : e.target.value; ulozPozdeji(); obnovNahled(+$("#rPosuv").value); });
  }
  navazSfx();
  $("#rTitulkyStyl")?.addEventListener("change", () => { if (p && $("#rSfxTitulky")) $("#rSfxTitulky").checked = R.sfxTitulkuZap(p.vzhled); });
  $("#rHlasId").addEventListener("change", (e) => { p.hlas.hlasId = e.target.value; p.hlas.gemVolba = true; ulozPozdeji(); vykresliHlas(); });
  $("#rHlasInfo").addEventListener("change", (e) => { if (e.target.id === "rGemHlas") A.gemUlozHlas(e.target.value); });
  $("#rHlasInfo").addEventListener("click", async (e) => {
    const b = e.target.closest("#rGemZkouska");
    if (!b) return;
    b.disabled = true; b.textContent = "Namlouvám ukázku…";
    try {
      const [v] = await A.geminiHlas([{ typ: "hook", mluva: "Šest zákroků. Jeden brankář. A celý národ v ulicích. Tohle je Deník hokeje." }], () => {});
      const a = new Audio(URL.createObjectURL(v.blob)); await a.play();
    } catch (er) { zprava("#rHlasZprava", esc(er.message), "chyba"); }
    finally { b.disabled = false; b.textContent = "▶ Poslechnout ukázku"; }
  });
  $("#rRychlost").addEventListener("input", (e) => {
    p.hlas.rychlost = +e.target.value;
    $("#rRychlostHodnota").textContent = `${Math.round(p.hlas.rychlost * 100)} %`;
    p.sceny.forEach((s) => { if (s.hlas) prepocitejTitulky(s); });
    ulozPozdeji();
  });
  $("#rGenHlas").addEventListener("click", hlasVse);
  $("#rKopirujEleven").addEventListener("click", kopirujProEleven);
  $("#rCeleAudio").addEventListener("change", (e) => { importCelehoAudia(e.target.files[0]); e.target.value = ""; });
  $("#rSouborSceny").addEventListener("change", (e) => importSceny(e.target.files[0]));
  $("#rHudba").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f || !p) return;
    const souborId = await U.ulozSoubor(f, { nazev: f.name });
    p.hudba = { souborId, nazev: f.name, hlasitost: +$("#rHudbaHlasitost").value || 0.12, licence: $("#rHudbaLicence").value };
    vykresliHlas(); ulozPozdeji(); e.target.value = "";
  });
  $("#rHudbaHlasitost").addEventListener("input", (e) => { if (p?.hudba) { p.hudba.hlasitost = +e.target.value; ulozPozdeji(); } });
  $("#rHudbaNajit").addEventListener("click", () => najdiHudbu($("#rHudbaNalada").value));
  $("#rHudbaAuto").addEventListener("change", (e) => { if (p) { p.vzhled = p.vzhled || {}; p.vzhled.autoHudba = e.target.checked; ulozPozdeji(); } });
  $("#rHudbaSeznam").addEventListener("click", async (e) => {
    const pr = e.target.closest("[data-hudba-prehrat]"), po = e.target.closest("[data-hudba-pouzit]");
    if (pr) {
      const t = hudbaVysledky[+pr.dataset.hudbaPrehrat];
      if (ukazka && !ukazka.paused && ukazka.dataset.id === t.id) { ukazka.pause(); pr.textContent = "▶"; return; }
      ukazka?.pause(); $$("[data-hudba-prehrat]").forEach((x) => { x.textContent = "▶"; });
      ukazka = new Audio(t.url); ukazka.dataset.id = t.id; ukazka.volume = 0.7; ukazka.play().catch(() => {}); pr.textContent = "⏸";
    }
    if (po) { po.disabled = true; try { ukazka?.pause(); await pouzijHudbu(hudbaVysledky[+po.dataset.hudbaPouzit]); } catch (er) { zprava("#rHudbaZprava", esc(er.message), "chyba"); } finally { po.disabled = false; } }
  });
  $("#rHudbaLicence").addEventListener("input", (e) => { if (p?.hudba) { p.hudba.licence = e.target.value; ulozPozdeji(); } });

  $("#rPrehrat").addEventListener("click", () => p && prehrat());
  $("#rPosuv").addEventListener("input", (e) => { if (!p || nahled.bezi) return; const t = +e.target.value; $("#rCas").textContent = `${cas(t)} / ${cas(R.casovaOsa(p).celkem)}`; nahled.snimek(t); });
  $("#rKontrolaBtn").addEventListener("click", obnovKontrolu);
  $("#rRender").addEventListener("click", vyrenderuj);
  $$(".r-uloz-pozdeji").forEach((b) => b.addEventListener("click", async () => {
    try {
      await ulozHned();
      window.DHToast?.("💾 Uloženo. Rozpracovaný reel najdeš v <b>Koncepty</b> a v Reels → 1. Založení.", "ok");
    } catch (e) { window.DHToast?.(`Uložení selhalo: ${esc(e.message)}`, "chyba"); }
  }));
  $("#rZrusit").addEventListener("click", () => { zrusit = true; });
  $("#rExScenar").addEventListener("click", () => p && stahni(new Blob([scenarText()], { type: "text/plain;charset=utf-8" }), `${slug(p.nazev)}-scenar.txt`));
  $("#rExSrt").addEventListener("click", () => p && stahni(new Blob([R.srt(p)], { type: "text/plain;charset=utf-8" }), `${slug(p.nazev)}.srt`));
  $("#rExZdroje").addEventListener("click", () => p && stahni(new Blob([zdrojeText()], { type: "text/plain;charset=utf-8" }), `${slug(p.nazev)}-zdroje.txt`));
  $("#rExPopisek").addEventListener("click", async () => {
    if (!p) return;
    const t = popisekSKredity();
    try { await navigator.clipboard.writeText(t); zprava("#rRenderZprava", "Popisek s kredity záběrů zkopírován.", "ok"); } catch { stahni(new Blob([t], { type: "text/plain;charset=utf-8" }), `${slug(p.nazev)}-popisek.txt`); }
  });
  $("#rZip").addEventListener("click", () => hromadnyExport().catch((e) => zprava("#rRenderZprava", esc(e.message), "chyba")));
  $("#rDialog").addEventListener("close", () => { $("#rDialogObsah").innerHTML = ""; });
  document.querySelector('.tab[data-tab="reels"]')?.addEventListener("click", () => { vykresliProjekty(); if (p) obnovNahled(+$("#rPosuv").value); });
  R.zjistiFormat().then((f) => { $("#rFormat").textContent = f.poznamka || `Výstup: MP4 · H.264 · ${f.audio?.mux === "aac" ? "AAC" : "Opus"}`; });
}

// ------------------------------------------------- upoutávka na YouTube video --
// Z (naplánovaného) videa na YouTube udělá krátký reel 9:16: háček, pár záběrů bez spoileru a CTA s datem premiéry.

const DNY_TYDNE = ["v neděli", "v pondělí", "v úterý", "ve středu", "ve čtvrtek", "v pátek", "v sobotu"];
function kdyPremiera(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (!(d > new Date())) return null;
  const dnes = new Date(); dnes.setHours(0, 0, 0, 0);
  const den = new Date(d); den.setHours(0, 0, 0, 0);
  const rozdil = Math.round((den - dnes) / 864e5);
  const hodina = d.toLocaleTimeString("cs-CZ", { hour: "numeric", minute: "2-digit" });
  const kdy = rozdil === 0 ? "dnes" : rozdil === 1 ? "zítra" : rozdil < 7 ? DNY_TYDNE[d.getDay()] : `${d.getDate()}. ${d.getMonth() + 1}.`;
  return { kdy, hodina, text: `${kdy} v ${hodina}`, kratce: `${kdy.toUpperCase()} ${hodina}`, datum: d.toLocaleString("cs-CZ") };
}

// Přepis řeči z videa (Gemini – rozumí zvuku). Vrací slova s časy [{text, od, do}] v sekundách od začátku videa.
const SCHEMA_PREPIS = {
  type: "object",
  properties: { useky: { type: "array", items: { type: "object", properties: { od: { type: "number" }, do: { type: "number" }, text: { type: "string" } }, required: ["od", "do", "text"] } } },
  required: ["useky"],
};
async function prepisVidea(buf, stav = () => {}) {
  if (!AI()?.maGemini?.()) return null;
  // 16 kHz mono, kusy po 3 minutách (aby se vešly do jednoho požadavku)
  const SR = 16000, KUS = 180;
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * SR), SR);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const mono = await off.startRendering();
  const slova = [];
  const pocet = Math.ceil(mono.duration / KUS);
  for (let k = 0; k < pocet; k++) {
    stav(`🎧 Přepisuji řeč z videa… ${k + 1} / ${pocet}`);
    const od = k * KUS, doK = Math.min(mono.duration, od + KUS);
    const kus = A.vyrizni(mono, od, doK);
    const wav = A.naWav(kus);
    const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.readAsDataURL(wav); });
    const r = await AI().geminiPrimo({
      system: "Jsi přesný přepisovač řeči. Přepisuješ česky (případně slovensky) mluvené slovo z nahrávky přesně tak, jak zazní – slovo od slova, s interpunkcí. Hudbu, ruchy a potlesk vynech. Nic si nevymýšlej; když řeč není, vrať prázdný seznam. V každém úseku obal 1 nejdůležitější slovo (jméno, číslo, silné slovo) *hvězdičkami* – nic jiného neměň.",
      zadani: `Přepiš řeč v nahrávce (délka ${(doK - od).toFixed(1)} s). Rozděl ji na krátké úseky (jedna věta nebo její část, max 12 slov) a ke každému uveď čas začátku a konce v sekundách od začátku TÉTO nahrávky.`,
      schema: SCHEMA_PREPIS, teplota: 0, obrazky: [{ mime: "audio/wav", data: b64 }], limitPokusu: 120000, limitCelkem: 240000,
    });
    for (const u of r.useky || []) {
      const t0 = Math.max(0, Number(u.od) || 0) + od, t1 = Math.min(doK, (Number(u.do) || 0) + od);
      const w = String(u.text || "").trim().split(/\s+/).filter(Boolean);
      if (!w.length || !(t1 > t0)) continue;
      const zn = w.reduce((a, x) => a + x.length + 1, 0);
      let t = t0;
      for (const x of w) { const d = ((x.length + 1) / zn) * (t1 - t0); slova.push({ text: x, od: +t.toFixed(2), do: +(t + d).toFixed(2) }); t += d; }
    }
  }
  return slova.sort((x, y) => x.od - y.od);
}
// slova → věty s časy
function vetyZeSlov(slova) {
  const out = []; let v = [];
  slova.forEach((w, i) => {
    v.push(w);
    const dalsi = slova[i + 1];
    if (/[.!?…]$/.test(w.text.replace(/\*/g, "")) || !dalsi || dalsi.od - w.do > 1.2) { out.push({ od: v[0].od, do: v[v.length - 1].do, slova: v, text: v.map((x) => x.text).join(" ") }); v = []; }
  });
  return out;
}

const SCHEMA_VYBER = {
  type: "object",
  properties: {
    useky: { type: "array", items: { type: "object", properties: { od_veta: { type: "integer" }, do_veta: { type: "integer" } }, required: ["od_veta", "do_veta"] } },
    hacek: { type: "string" },
    popisek: { type: "string" },
    hashtagy: { type: "array", items: { type: "string" } },
  },
  required: ["useky", "hacek", "popisek", "hashtagy"],
};

// Starší upoutávka: titulky každého úseku znovu zarovnat podle toho, co v něm skutečně zazní (Whisper).
async function zpresniTitulky(tl) {
  if (!p?.bezHlasu || !window.DHPrepis) return;
  tl.disabled = true;
  const stav = (t) => window.DHToast?.(t, "info");
  let ok = 0;
  try {
    for (const [i, s] of p.sceny.entries()) {
      const k = s.klip && p.klipy[s.klip.klipId];
      if (!k) continue;
      const buf = await A.dekoduj(`klip-${k.id}`, async () => (k.souborId ? U.souborBlob(k.souborId) : (await fetch(k.url)).blob()));
      tl.textContent = `🎯 Poslouchám úsek ${i + 1} / ${p.sceny.length}…`;
      const od = s.klip.start || 0, doS = od + (s.trvani || 4);
      const rec = (await window.DHPrepis.slovaWhisper(buf, Math.max(0, od - 0.3), Math.min(buf.duration, doS + 0.3), (t) => { tl.textContent = t; }))
        .filter((w) => w.do > od && w.od < doS);
      if (!rec.length) continue;
      const nase = s.text.split(/\s+/).filter(Boolean);
      const z = nase.length ? window.DHPrepis.zarovnej(nase, rec) : null;
      const slova = z && z.kvalita >= 0.45 ? z.slova : rec;
      s.text = slova.map((w) => w.text).join(" ");
      s.prepis = slova.map((w) => ({ text: w.text, od: +(w.od - od).toFixed(2), do: +(w.do - od).toFixed(2) }));
      s.titulkyRucne = false;
      prepocitejTitulky(s);
      ok++;
    }
    ulozPozdeji(); vykresliScenar(); vykresliStrih(); obnovNahled(+$("#rPosuv").value || 0);
    window.DHToast?.(ok ? `Titulky zpřesněné ✓ (${ok} úseků)` : "V úsecích jsem nenašel řeč.", ok ? "ok" : "info");
  } catch (e) { window.DHToast?.(`Zpřesnění se nepovedlo: ${e.message}`, "chyba"); }
  finally { tl.disabled = false; tl.textContent = "🎯 Zpřesnit titulky podle zvuku"; }
  void stav;
}

// Upoutávka = vystříhané nejzajímavější části videa s PŮVODNÍM zvukem + titulky toho, co v nich zazní. Žádné namlouvání.
async function zUpoutavky({ video, soubor, delka = 30, stav = () => {} }) {
  const premiera = kdyPremiera(video.naplanovano);
  p = novyProjekt({ tema: `Upoutávka: ${video.nazev}`, delka, ton: "dokument", jazyky: ["cs"] });
  p.nazev = `🎬 ${video.nazev}`.slice(0, 80);
  p.bezHlasu = true;
  p.upoutavka = { videoId: video.id, nazev: video.nazev, url: `https://youtu.be/${video.id}`, premiera: video.naplanovano || null };
  p.vzhled.outroText = premiera ? ["Celé video na YouTube", `${premiera.kratce} · odkaz v bio`] : ["Celé video na YouTube", "odkaz v bio"];
  p.vzhled.strih = "klidny"; // bez záblesků přes mluvené slovo
  await U.pozadejTrvaleUloziste();
  stav("Načítám video…");
  const k = await Z.importujSoubor(p, soubor);
  k.licence = { stav: "prava", nazev: "vlastní video kanálu Deník hokeje", autor: "Deník hokeje", odkaz: p.upoutavka.url };
  k.puvod = p.upoutavka.url;
  const delkaVidea = k.delka || video.delka || 600;

  // 1) přepis řeči
  let slova = null, buf = null;
  try {
    stav("Načítám zvuk videa…");
    buf = await A.dekoduj(`klip-${k.id}`, async () => U.souborBlob(k.souborId));
    slova = await prepisVidea(buf, stav);
  } catch (e) { console.warn("Přepis se nepovedl:", e); slova = null; }
  const vety = slova?.length ? vetyZeSlov(slova) : [];

  // 2) výběr nejzajímavějších úseků
  let vyber = null;
  if (vety.length && AI()?.maKlic()) {
    stav("✂️ AI vybírá nejzajímavější části videa…");
    try {
      vyber = await AI().gemini({
        system: `Stříháš krátkou upoutávku (Reels/Shorts) z videa českého hokejového kanálu „Deník hokeje“. Cíl: aby lidi šli na celé video na YouTube.
Z přepisu vyber 2–5 úseků (každý = souvislý rozsah vět od_veta–do_veta), dohromady asi ${delka} s (max ${Math.round(delka * 1.3)} s).
- 1. úsek = nejsilnější háček (otázka, šokující výrok, napětí) – ideálně do 3 s pochopitelný
- úseky jdou v pořadí, v jakém dávají smysl jako příběh; každý úsek musí začínat a končit celou větou
- nevyzrazuj pointu – konec nech otevřený
- "hacek" = titulek prvního snímku (obálka reelu): 5–10 slov normálním pravopisem, otázka nebo šokující fakt s kontrastem,
  konkrétní jméno/klub, nejsilnější část v *hvězdičkách* (např. „Jak jednička draftu 1986 skončila na *úplném dně?*“).
  NE „Nové video“ ani název videa – reel musí fungovat sám o sobě, i když na YouTube nikdo nepůjde.
- popisek pod reel: háček (1 řádek), 1–2 řádky bez spoileru, ${premiera ? `„🎬 Celé video ${premiera.text} na YouTube – odkaz v bio“` : "„🎬 Celé video na YouTube – odkaz v bio“"}, otázka do komentářů; hashtagy 3–5`,
        zadani: `NÁZEV VIDEA: ${video.nazev}\nPOPIS: ${(video.popis || "").slice(0, 1200)}\n\nPŘEPIS (číslo věty · čas · text):\n${vety.map((v, i) => `${i} · ${v.od.toFixed(1)}–${v.do.toFixed(1)} s · ${v.text}`).join("\n").slice(0, 60000)}`,
        schema: SCHEMA_VYBER, teplota: 0.6,
      });
    } catch (e) { console.warn("Výběr úseků selhal:", e); }
  }
  let useky = (vyber?.useky || []).map((u) => [Math.max(0, Math.min(u.od_veta, u.do_veta)), Math.min(vety.length - 1, Math.max(u.od_veta, u.do_veta))])
    .filter(([a, b]) => vety[a] && vety[b]).slice(0, 5);
  if (!useky.length && vety.length) {
    // bez AI: první věty z několika míst videa
    const n = Math.max(2, Math.round(delka / 10));
    useky = [...Array(n)].map((_, i) => { const a = Math.floor((i / n) * vety.length); return [a, a]; });
  }

  // 3) scény: úsek videa s původním zvukem + titulky ze slov
  const hrana = (x) => Math.max(0, Math.min(x, delkaVidea - 0.2));
  const novaScena = (start, konec, slovaAbs) => {
    const sl = (slovaAbs || []).map((w) => ({ text: w.text, od: +(w.od - start).toFixed(2), do: +(w.do - start).toFixed(2) }));
    const text = sl.map((w) => w.text).join(" ");
    const sc = { id: U.noveId("s"), text, titulek: "", zaber: `úsek videa ${cas(start)}–${cas(konec)}`, dotazy: Object.fromEntries(LANG.map((l) => [l, ""])), fakta: [],
      klip: { klipId: k.id, start: +start.toFixed(2), fokus: 0.5, rezim: "vyplnit", zoom: 1, zvuk: 1 }, extra: [], hlas: null,
      trvani: +(konec - start).toFixed(2), prepis: sl, prepisHash: R.hashTextu(text), titulky: [], titulkyRucne: false };
    sc.titulky = text ? R.autoTitulky(text, sc.trvani, { slova: sl, posun: 0 }) : [];
    return sc;
  };
  let presne = 0;
  if (useky.length) {
    p.sceny = [];
    for (const [ui, [a, b]] of useky.entries()) {
      let slovaUseku = vety.slice(a, b + 1).flatMap((v) => v.slova);
      let start = vety[a].od - 0.15, konec = vety[b].do + 0.35;
      // 🎯 Gemini dává jen přibližné časy → přesné časy slov z Whisperu v okolí úseku (text zůstává z Gemini)
      if (buf && window.DHPrepis) {
        try {
          stav(`🎯 Zpřesňuji časy titulků podle zvuku… úsek ${ui + 1} / ${useky.length}`);
          const okno = [Math.max(0, vety[a].od - 6), Math.min(buf.duration, vety[b].do + 6)];
          const rec = await window.DHPrepis.slovaWhisper(buf, okno[0], okno[1], stav);
          const z = window.DHPrepis.zarovnej(slovaUseku.map((w) => w.text), rec);
          if (z && z.kvalita >= 0.45) {
            slovaUseku = z.slova;
            start = z.slova[0].od - 0.12;
            konec = z.slova[z.slova.length - 1].do + 0.3;
            if (z.konecDalsi != null && z.konecDalsi > z.slova[z.slova.length - 1].do) konec = Math.min(konec, z.konecDalsi - 0.04);
            presne++;
          } else {
            const vUseku = rec.filter((w) => w.do > vety[a].od - 0.5 && w.od < vety[b].do + 0.5);
            if (vUseku.length >= 2) { slovaUseku = vUseku; start = vUseku[0].od - 0.12; konec = vUseku[vUseku.length - 1].do + 0.3; presne++; }
          }
        } catch (e) { console.warn("Whisper:", e); }
      }
      p.sceny.push(novaScena(hrana(start), hrana(konec), slovaUseku));
    }
  } else {
    // bez přepisu Gemini: úseky rozložené po videu; titulky z Whisperu (když jde načíst)
    const n = Math.max(3, Math.round(delka / 8)), d = delka / n;
    p.sceny = [];
    for (let i = 0; i < n; i++) {
      const start = hrana(((i + 0.5) / n) * Math.max(0, delkaVidea - d));
      let sl = [];
      if (buf && window.DHPrepis) {
        try { stav(`🎯 Přepisuji řeč v úsecích… ${i + 1} / ${n}`); sl = await window.DHPrepis.slovaWhisper(buf, start, start + d, stav); presne++; } catch (e) { console.warn("Whisper:", e); }
      }
      p.sceny.push(novaScena(start, start + d, sl));
    }
  }
  if (vyber?.hacek && p.sceny[0]) p.sceny[0].titulek = vyber.hacek.trim();
  p.scenar = { hooky: [{ text: p.sceny[0].text, sila: 0, obrazovka: p.sceny[0].titulek || "" }], hook: 0, cta: "",
    popisek: vyber?.popisek || `${video.nazev}\n\n🎬 ${premiera ? `Celé video ${premiera.text} na YouTube` : "Celé video na YouTube"} – odkaz v bio`,
    hashtagy: AI()?.cisteHashtagy ? AI().cisteHashtagy(vyber?.hashtagy || ["#denikhokeje", "#hokej"]) : ["#denikhokeje", "#hokej"], nejiste: [] };
  ulozPozdeji();
  window.DHShell?.jdi("reels");
  vykresliVse();
  prepniKrok("strih");
  obnovNahled();
  const celkem = R.casovaOsa(p).celkem;
  window.DHToast?.(slova?.length || presne
    ? `Upoutávka hotová ✓ ${p.sceny.length} úseků z videa (${celkem.toFixed(0)} s) s původním zvukem a titulky${presne ? " (časy slov podle zvuku)" : ""}. Začíná háčkem, pruh „YouTube“ až potom. Na Instagramu funguje líp jako story s odkazem než jako reel.`
    : `Upoutávka hotová – ${p.sceny.length} úseků s původním zvukem, ale BEZ titulků (${AI()?.maGemini?.() ? "ve videu jsem nenašel řeč" : "přepis řeči potřebuje Gemini klíč"}).`, slova?.length ? "ok" : "info");
  return p;
}

window.DHHudba = { NALADY, hledejHudbu, nastupHudby };
window.DHReels = { vykresliHistorii, otevri, zUpoutavky, kdyPremiera, get projekt() { return p; } };
init();
})();
