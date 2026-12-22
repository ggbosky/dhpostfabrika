// Promo hráče – grafika na sdílení: oblíbený (i historický) hokejista ze skutečné fotky.
// Šablony ve stylu oficiálních grafik NHL (Milník s obřím číslem, Rekord klubu se žebříčkem, Narozeniny,
// Titulek) a klidné tribute šablony (Ikona, Plakát, Vertikál, Karta). Texty se skládají podle změřené výšky.
(() => {
"use strict";

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const AI = () => window.DHAI;
const G = () => window.DHG;
const U = () => window.DHYtUloziste;
const toast = (t, d = "ok") => window.DHToast?.(t, d);

const KLIC = "dhpf_promo";
const W = 1080;
const FORMATY = { "4x5": { nazev: "Post 4:5", h: 1350 }, "1x1": { nazev: "Čtverec 1:1", h: 1080 }, "9x16": { nazev: "Story 9:16", h: 1920 } };
const SABLONY = {
  // NHL styl
  milnik: { nazev: "Milník", popis: "obří číslo + popis", skupina: "NHL styl" },
  rekord: { nazev: "Rekord", popis: "rekord klubu + žebříček", skupina: "NHL styl" },
  narozeniny: { nazev: "Narozeniny / portrét", popis: "přání jen v den narozenin", skupina: "NHL styl" },
  titulek: { nazev: "Titulek", popis: "obří nápis přes celou šířku", skupina: "NHL styl" },
  prestext: { nazev: "Hráč přes text", popis: "obří úzké jméno, hráč vystupuje přes písmo", skupina: "NHL styl" },
  zvyraznovac: { nazev: "Zvýrazňovač", popis: "černobílá fotka, hlavní zpráva v červeném bloku", skupina: "NHL styl" },
  dres: { nazev: "Číslo dresu", popis: "obří číslo obrysem za hráčem", skupina: "NHL styl" },
  duo: { nazev: "Duo", popis: "dva výřezy proti sobě", skupina: "NHL styl" },
  // kreativní
  split: { nazev: "Split", popis: "šikmé rozdělení, jméno v barvě", skupina: "Kreativní" },
  echo: { nazev: "Echo", popis: "pohyb – hráč s ozvěnami", skupina: "Kreativní" },
  neon: { nazev: "Neon", popis: "tmavá scéna, neonová záře", skupina: "Kreativní" },
  kruh: { nazev: "Slunce", popis: "velký kruh s rastrem", skupina: "Kreativní" },
  typo: { nazev: "Typo", popis: "jméno přes celé pozadí", skupina: "Kreativní" },
  magazin: { nazev: "Magazín", popis: "titulní strana časopisu", skupina: "Kreativní" },
  holo: { nazev: "Holo karta", popis: "prémiová karta, hráč vystupuje", skupina: "Kreativní" },
  citat: { nazev: "Citát", popis: "věta o hráči velkým písmem", skupina: "Kreativní" },
  // retro a klasika
  plakat: { nazev: "Retro plakát", popis: "papír, slunce, tóny týmu", skupina: "Retro a klasika" },
  vhs: { nazev: "VHS 90s", popis: "barevný posun, REC", skupina: "Retro a klasika" },
  mono: { nazev: "Mono", popis: "černobílá, barevné jen jméno", skupina: "Retro a klasika" },
  ikona: { nazev: "Ikona", popis: "hráč před obřím jménem", skupina: "Retro a klasika" },
  vertikal: { nazev: "Vertikál", popis: "svislé jméno v barvě týmu", skupina: "Retro a klasika" },
  karta: { nazev: "Karta", popis: "klasická kartička", skupina: "Retro a klasika" },
  minimal: { nazev: "Minimal", popis: "čistá plocha, hodně vzduchu", skupina: "Retro a klasika" },
};
const P_JMENO = '"Anton", "Oswald", Impact, sans-serif';
const P_TEXT = '"Inter", "Helvetica Neue", Arial, sans-serif';
const P_UZKE = '"Roboto Condensed", "Oswald", Arial, sans-serif';

const prazdna = () => ({
  verze: 2, jmeno: "", sablona: "ikona", format: "4x5", logo: true, cb: false, barva: "#c8102e", barva2: "#ffffff", vyrezZap: true,
  data: { krestni: "", prijmeni: "", nahore: "", roky: "", veta: "", popisek: "", hashtagy: [], zdroje: [],
    dres: "", cislo: "", co: "", dole: "", nadpis: "", stitek: "", tabulka: "", narozen: "", zemrel: false, nadpisTitulek: "", podnadpis: "", zpravaUvod: "", zpravaHlavni: "", nadpisFakt: "" },
  fotoId: null, vyrezId: null, kredit: "", foto: { zoom: 1, x: 0, y: 0 },
  foto2Id: null, vyrez2Id: null, kredit2: "", vylepsit: true, zare: true,
});
let st = prazdna();
try {
  const ulozeny = JSON.parse(localStorage.getItem(KLIC) || "{}");
  // starší verze (s čísly a výřezem) – zachovat jen jméno a fotku
  if (ulozeny.sablona && !Object.keys(SABLONY).includes(ulozeny.sablona)) ulozeny.sablona = "ikona";
  st = ulozeny.verze === 2 ? { ...prazdna(), ...ulozeny, data: { ...prazdna().data, ...(ulozeny.data || {}) } } : { ...prazdna(), jmeno: ulozeny.jmeno || "", fotoId: ulozeny.fotoId || null, kredit: ulozeny.kredit || "" };
} catch { /* nic */ }
const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(st)); } catch { /* nic */ } };

let foto = null;  // HTMLImageElement
let vyrez = null; // canvas – hráč bez pozadí
let foto2 = null, vyrez2 = null; // druhá (akční) fotka – nepovinná
let vyrezSurovy = null, vyrez2Surovy = null; // výřezy bez vylepšení (vylepšení jde vypnout)
const VYREZ_VERZE = "sam-3"; // přesný model + dočištění masky; starší výřezy se přepočítají
let kandidati = []; // nalezené fotky seřazené podle kvality

// ------------------------------------------------------- vylepšení výřezu --
// Čisté okraje (bez šedého lemu), automatické úrovně, sytost a doostření – hlavně pro malé fotky z Commons.
function pripravVyrez(zdroj) {
  if (!zdroj) return null;
  if (st.vylepsit === false) return zdroj;
  const w = zdroj.width, h = zdroj.height;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(zdroj, 0, 0);
  const id = x.getImageData(0, 0, w, h), d = id.data;
  // histogram jasu postavy → 2. a 98. percentil
  const hist = new Uint32Array(256); let n = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 160) { hist[(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0]++; n++; }
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.02) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= n * 0.02) { hi = v; break; } }
  const roz = Math.max(60, hi - lo), k = 0.65; // jen část korekce, ať to nevypadá přepáleně
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    // okraj: tvrdší náběh alfy = bez šedého lemu z pozadí
    d[i + 3] = Math.max(0, Math.min(255, ((a - 28) * 255) / 200));
    if (!a) continue;
    let r = d[i], g = d[i + 1], b = d[i + 2];
    const r2 = ((r - lo) * 255) / roz, g2 = ((g - lo) * 255) / roz, b2 = ((b - lo) * 255) / roz;
    r = r + (r2 - r) * k; g = g + (g2 - g) * k; b = b + (b2 - b) * k;
    const l = 0.299 * r + 0.587 * g + 0.114 * b, sat = 1.1;
    d[i] = l + (r - l) * sat; d[i + 1] = l + (g - l) * sat; d[i + 2] = l + (b - l) * sat;
  }
  // doostření (unsharp 3×3), silnější u malých fotek
  const sila = w < 900 ? 0.45 : 0.25;
  const src = new Uint8ClampedArray(d);
  for (let y = 1; y < h - 1; y++) {
    for (let xx = 1; xx < w - 1; xx++) {
      const i = (y * w + xx) * 4;
      if (src[i + 3] < 20) continue;
      for (let ch = 0; ch < 3; ch++) {
        const st0 = src[i + ch];
        const okoli = (src[i + ch - 4] + src[i + ch + 4] + src[i + ch - w * 4] + src[i + ch + w * 4]) / 4;
        d[i + ch] = st0 + (st0 - okoli) * sila * 2;
      }
    }
  }
  x.putImageData(id, 0, 0);
  return c;
}
const silCache = new WeakMap();
// silueta výřezu v jedné barvě (pro záři za hráčem)
function silueta(zdroj, barva) {
  let m = silCache.get(zdroj);
  if (!m) { m = new Map(); silCache.set(zdroj, m); }
  if (!m.has(barva)) {
    const c = document.createElement("canvas"); c.width = zdroj.width; c.height = zdroj.height;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(zdroj, 0, 0);
    // záře jen z pevné části postavy – slabé zbytky by se zářením zviditelnily
    const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 150 ? 255 : 0;
    x.putImageData(id, 0, 0);
    x.globalCompositeOperation = "source-in"; x.fillStyle = barva; x.fillRect(0, 0, c.width, c.height);
    m.set(barva, c);
  }
  return m.get(barva);
}
const vyska = () => FORMATY[st.format]?.h || 1350;

// ------------------------------------------------------------------ AI --

// Odkazy od redaktora → texty článků (max 3), pro AI jako hlavní podklad
async function podkladyZOdkazu(text, hlaseni = () => {}) {
  const odkazy = (AI()?.odkazyZTextu?.(text) || []).slice(0, 3);
  const out = [];
  for (const [i, u] of odkazy.entries()) {
    hlaseni(`Čtu odkaz ${i + 1}/${odkazy.length}…`);
    try { const x = await AI().prectiOdkaz(u, 6000); if (x?.text) out.push(x); } catch (e) { console.warn("Odkaz:", u, e?.message); }
  }
  return out;
}
const podkladyText = (p) => p.map((x, i) => `[${i + 1}] ${x.titulek} (${x.uri})\n${x.text}`).join("\n\n---\n\n");

async function navrhni(prilezitost = null) {
  let jmeno = $("#prJmeno").value.trim();
  const odkazyText = $("#prOdkazy")?.value.trim() || "";
  st.odkazy = odkazyText;
  // jméno chybí, ale jsou odkazy → hlavního hráče vezmi z článku
  let podklady = [];
  if (st.odkazy && AI()?.maKlic()) {
    podklady = await podkladyZOdkazu(st.odkazy, (t) => zprava(t));
    if (!jmeno && podklady.length) {
      try {
        const r = await AI().gemini({ system: "Z textu hokejového článku vytáhni hlavního hráče (nebo trenéra). Odpověz JSON.", zadani: podkladyText(podklady).slice(0, 6000),
          schema: { type: "object", properties: { jmeno: { type: "string" } }, required: ["jmeno"] }, teplota: 0 });
        if (r.jmeno) { jmeno = r.jmeno.trim(); $("#prJmeno").value = jmeno; }
      } catch { /* níže hláška */ }
    }
  }
  if (!jmeno) { zprava(st.odkazy ? "Z odkazu jsem nepoznal, o kom je – napiš jméno hráče." : "Napiš jméno hráče (nebo vlož odkaz na článek).", "chyba"); return; }
  // jiný hráč → pryč fotky, výřezy i údaje předchozího (jinak by tam zůstal např. druhý výřez jiného hráče)
  if (st.jmeno && normT(st.jmeno) !== normT(jmeno)) {
    const zachovat = { format: st.format, logo: st.logo, pozadi: st.pozadi, vylepsit: st.vylepsit, zare: st.zare, sablona: st.sablona };
    st = { ...prazdna(), ...zachovat };
    foto = null; vyrez = null; foto2 = null; vyrez2 = null; vyrezSurovy = null; vyrez2Surovy = null; kandidati = []; vykresliKandidaty();
    vykresliFormular(); vykresli();
  }
  st.jmeno = jmeno; st.odkazy = odkazyText; uloz();
  if ($("#prOdkazy") && !$("#prOdkazy").value) $("#prOdkazy").value = odkazyText;
  if (!AI()?.maKlic()) { predvyplnRucne(jmeno); zprava("Bez AI klíče doplň tým, roky a větu ručně níž (AI klíč: Můj styl → AI pomocník).", "varovani"); if (!foto) najdiFoto(true, jmeno); return; }
  const b = $("#prNavrhni"); b.disabled = true;
  zprava("AI hledá na webu, za jaký tým a v jakých letech hrál… (15–40 s)");
  try {
    const r = await AI().hledatNaWebu({
      casovyLimit: 60000,
      system: `Jsi editor českého hokejového Instagramu „Deník hokeje“. Děláš grafiky oblíbených hokejistů (i historických) ve stylu
oficiálních grafik NHL: milník s obřím číslem, rekord klubu, narozeniny, tribute. Fanoušci je sdílí.
Fakta (tým, roky, čísla, data, žebříčky) ber JEN z výsledků hledání; když si nejsi jistý, nech pole prázdné. Nic nevymýšlej ani nezaokrouhluj.
CO NA ÚČTU FUNGUJE (data z Instagramu): „Jak jednička draftu 1986 skončila na úplném dně?“ mělo 13× víc zobrazení než
„Legenda Slovenska na světové úrovni“. Texty na grafice proto stav na PŘÍBĚHU: konkrétní fakt + kontrast (vzestup/pád, rekord/zákaz,
nikdo/hvězda) nebo otázka, na kterou chce fanoušek znát odpověď. ZAKÁZANÉ obecné fráze bez napětí: „legenda na světové úrovni“,
„hokejová ikona“, „jeden z nejlepších“, „zapsal se do historie“, „legenda, která…“ – místo nich vždy konkrétní fakt s číslem nebo okamžikem.
${window.DHAI?.HOOKY || ""}`,
      odkazy: podklady.length > 0,
      zadani: `Hráč: ${jmeno}${podklady.length ? `
ZDROJE OD REDAKTORA – grafiku stav PODLE NICH (mají přednost před ostatním hledáním). Z nich vyber příležitost (milník, rekord, výročí…)
a přesná čísla; když článek mluví o milníku, vyplň „milnik“ přesně podle něj, u rekordu „rekord“ a „fakt“:
${podkladyText(podklady).slice(0, 12000)}` : ""}${prilezitost ? `
PŘÍLEŽITOST, kvůli které grafiku děláme: ${prilezitost.typ} – ${prilezitost.proc} (${prilezitost.kdy || ""}; ${prilezitost.fakt || ""}).
Podle ní vyplň hlavně odpovídající část (milnik / rekord / narozen / titulek) – ale jen tím, co potvrdí zdroje.` : ""}

Vrať POUZE JSON:
{
 "krestni": "křestní jméno s diakritikou",
 "prijmeni": "příjmení",
 "tym": "tým, se kterým je nejvíc spojený (oficiální název)",
 "roky": "roky jeho kariéry v NHL (nebo celé kariéry), formát 1989–2011; jinak prázdné",
 "barva": "#hex hlavní barva toho týmu (tmavší, ať je čitelná)",
 "barva2": "#hex druhá (akcentní) barva toho týmu",
 "veta": "JEDNA krátká věta česky (max 9 slov), proč ho lidi milovali – jeho styl, charakter nebo ikonický moment. Bez čísel, bez klišé typu ‚legenda neumírá‘. Např. ‚Elegance, kterou si Dallas pamatuje dodnes.‘",
 "popisek": "popisek pod post česky ve stylu účtu: začni ‚Jméno. Definující věta.‘ (např. ‚Mike Modano. Hráč, který naučil Texas milovat hokej.‘ – nikdy číslem ani datem), pak 1–2 krátké odstavce s kontextem příležitosti (milník / narozeniny / rekord / co ho dělalo výjimečným), na konci jedna věta ke sdílení bez emoji (např. ‚Pošli to někomu, kdo ho taky pamatuje.‘). Žádná otázka, žádné emoji.",
 "hashtagy": ["#denikhokeje", "…3–4 další relevantní"],
 "foto_dotaz": "anglický dotaz na Wikimedia Commons pro jeho fotku (celé jméno + tým), bez diakritiky",
 "dres": "číslo dresu, se kterým je nejvíc spojený (jen číslo), jinak prázdné",
 "milnik": {"cislo": "nejvýraznější KULATÉ nebo rekordní číslo jeho kariéry (např. 1921, 600, 1000) – jen číslice", "co": "co to číslo je, česky, krátce VERZÁLKAMI, 1–3 slova, např. ‚BODŮ V NHL‘, ‚ZÁPASŮ‘, ‚VÝHER‘, ‚GÓLŮ ZA KLUB‘", "kontext": "1 krátký řádek česky, proč je to výjimečné (např. ‚Nejvíc ze všech Evropanů v historii NHL‘)"},
 "rekord": {"stitek": "např. ‚REKORD KLUBU‘ nebo ‚REKORD NHL‘", "nadpis": "2–3 slova VERZÁLKAMI, co drží, např. ‚NEJVÍC ZÁPASŮ‘", "kde": "tým nebo soutěž, ke které se rekord vztahuje", "tabulka": [{"jmeno": "Příjmení J.", "hodnota": "číslo"}] },
 "narozen": "datum narození RRRR-MM-DD",
 "zemrel": false,
 "titulek": {"nadpis": "2–4 slova VERZÁLKAMI na velký titulek o něm (přezdívka, ikonický moment), např. ‚MUŽ ZE ŽELEZA‘", "podnadpis": "1 krátký řádek česky"},
 "zprava": {"uvod": "začátek příběhové věty normálním pravopisem – kdo a co (např. ‚Jak jednička draftu 1986‘ nebo ‚Rod Brind'Amour dokázal něco, co nikdo před ním:‘); NIKDY prázdné", "hlavni": "pointa, která se zvýrazní červeně – kontrast, šokující fakt nebo otázka, 3–8 slov (např. ‚skončila na úplném dně?‘, ‚400 výher nejrychleji v historii NHL‘); uvod + hlavni = jedna věta; NIKDY prázdné"},
 "fakt": {"nadpis": "hlavní fakt česky VERZÁLKAMI, 3–6 slov, KONKRÉTNÍ (číslo, rekord, kontrast), první slovo nejsilnější (např. ‚NEJRYCHLEJŠÍ TRENÉR KE 400 VÝHRÁM‘, ‚JAKO PRVNÍ EVROPAN KAPITÁNEM‘) – nikdy obecné ‚LEGENDA NA SVĚTOVÉ ÚROVNI‘"}
}
Do "rekord.tabulka" dej 3–5 nejlepších v tom rekordu (včetně něj), seřazené – jen když to najdeš ve zdrojích, jinak [].`,
    });
    const d = AI().jsonZTextu(r.text);
    const krestni = d.krestni || jmeno.split(/\s+/).slice(0, -1).join(" ");
    const prijmeni = d.prijmeni || jmeno.split(/\s+/).pop();
    st.data = {
      krestni: bezTecky(krestni), prijmeni: bezTecky(prijmeni),
      nahore: d.tym ? bezTecky(d.tym).toUpperCase() : "",
      roky: d.roky || "",
      veta: d.veta || "",
      popisek: d.popisek || "",
      hashtagy: AI().cisteHashtagy ? AI().cisteHashtagy(d.hashtagy || []) : (d.hashtagy || []),
      zdroje: [...podklady.map((x) => ({ titulek: x.titulek, uri: x.uri })), ...(r.zdroje || [])].filter((z, i, a) => a.findIndex((y) => y.uri === z.uri) === i).slice(0, 6),
      dres: String(d.dres || "").replace(/[^0-9]/g, ""),
      cislo: String(d.milnik?.cislo || "").replace(/[^0-9]/g, ""),
      co: String(d.milnik?.co || "").toUpperCase(),
      dole: d.milnik?.kontext || "",
      stitek: String(d.rekord?.stitek || "").toUpperCase(),
      nadpis: String(d.rekord?.nadpis || d.titulek?.nadpis || "").toUpperCase(),
      nadpisTitulek: String(d.titulek?.nadpis || "").toUpperCase(),
      podnadpis: d.titulek?.podnadpis || "",
      zpravaUvod: d.zprava?.uvod || "",
      zpravaHlavni: d.zprava?.hlavni || "",
      nadpisFakt: String(d.fakt?.nadpis || "").toUpperCase(),
      tabulka: (Array.isArray(d.rekord?.tabulka) ? d.rekord.tabulka : []).filter((x) => x?.jmeno).slice(0, 5).map((x) => `${x.jmeno} | ${x.hodnota ?? ""}`).join("\n"),
      narozen: /^\d{4}-\d{2}-\d{2}$/.test(d.narozen || "") ? d.narozen : "",
      zemrel: !!d.zemrel,
    };
    if (/^#[0-9a-f]{6}$/i.test(d.barva || "")) st.barva = d.barva;
    if (/^#[0-9a-f]{6}$/i.test(d.barva2 || "")) st.barva2 = d.barva2;
    uloz();
    vykresliFormular();
    vykresli();
    if (prilezitost && SABLONY[TYP_SABLONA[prilezitost.typ]]) st.sablona = TYP_SABLONA[prilezitost.typ];
    if (prilezitost?.typ === "narozeniny" && !st.data.narozen) st.sablona = "ikona";
    uloz(); vykresliFormular(); vykresli();
    zprava(`Hotovo ✓ Zkontroluj údaje (zdroje jsou pod texty).${foto ? "" : " Teď vyber fotku."}`, "ok");
    if (!foto) najdiFoto(true, d.foto_dotaz || `${krestni} ${prijmeni}`);
  } catch (e) { zprava(esc(e.message), "chyba"); predvyplnRucne(jmeno); }
  finally { b.disabled = false; }
}

function predvyplnRucne(jmeno) {
  const casti = jmeno.split(/\s+/);
  if (!st.data.prijmeni) { st.data.prijmeni = casti.pop() || ""; st.data.krestni = casti.join(" "); }
  uloz(); vykresliFormular(); vykresli();
}


// -------------------------------------------------- 🎲 návrhy hráčů a událostí --
// AI sama najde, koho a proč udělat: narozeniny tento týden, čerstvé milníky, výročí rekordů a událostí,
// oblíbené legendy. Každý návrh ověří druhým hledáním; jedním klikem z něj vznikne hotová grafika.
const KLIC_NAVRHY = "dhpf_promo_navrhy", KLIC_NAVRHY_HIST = "dhpf_promo_navrhy_hist", KLIC_NAVRHY_AUTO = "dhpf_promo_navrhy_auto";
// tribute a výročí = příběh → Zvýrazňovač (formát nejúspěšnějšího postu účtu: věta s červeně zvýrazněnou pointou)
const TYP_SABLONA = { narozeniny: "narozeniny", milnik: "milnik", rekord: "rekord", vyroci: "zvyraznovac", titulek: "titulek", tribute: "zvyraznovac" };
const TYP_POPIS = { narozeniny: "🎂 Narozeniny", milnik: "🏁 Milník", rekord: "🏆 Rekord", vyroci: "📅 Výročí", titulek: "📅 Výročí", tribute: "❤️ Tribute" };
const UHLY_LEGEND = ["brankáři 90. let", "čeští útočníci v NHL 2000–2010", "obránci, kteří psali historii", "hráči Nagana 1998", "slovenské legendy NHL",
  "kanadské ikony 80. let", "švédští a finští hráči NHL", "kapitáni, kteří zvedli Stanley Cup", "hráči extraligy 90. let", "legendy MS 70. a 80. let",
  "zapomenuté hvězdy NHL", "rváči a tvrdí obránci", "hokejoví otcové a synové", "hvězdy KHL"];
let navrhyBezi = false;
const KOHO = {
  mix: "Hráči: mix českých a slovenských hráčů a světových legend NHL.",
  cz: "Hráči: jen čeští a slovenští hráči (NHL, reprezentace, extraliga – současní i legendy).",
  legendy: "Hráči: jen legendy NHL, které už nehrají (Gretzky, Lemieux, Modano, Shanahan, Hašek, Jágr…).",
  hvezdy: "Hráči: jen současné hvězdy NHL (aktivní hráči).",
  extraliga: "Hráči: hráči a legendy české extraligy.",
};
const nactiJson = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } };
const ulozJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* nic */ } };

function navrhyZprava(t, druh = "") {
  const el = $("#prNavrhyZprava");
  if (!el) return;
  el.innerHTML = t; el.className = `zprava ${druh}`; el.hidden = !t;
}

function vykresliNavrhy() {
  const el = $("#prNavrhy");
  if (!el) return;
  const { seznam = [], cas = 0 } = nactiJson(KLIC_NAVRHY, {});
  el.innerHTML = seznam.length ? seznam.map((n, i) => `
    <div class="pr-navrh${n.pouzito ? " pouzito" : ""}">
      <div class="pr-navrh-info">
        <span class="pr-navrh-typ">${esc(TYP_POPIS[n.typ] || n.typ)}${n.kdy ? ` · ${esc(n.kdy)}` : ""} · ${n.kontrola === "overeno" ? "✅ ověřeno" : "⚠️ ověř ručně"}</span>
        <b>${esc(n.jmeno)}</b>
        <small>${esc(n.proc || "")}${n.problem ? ` <em class="muted">(${esc(n.problem)})</em>` : ""}</small>
      </div>
      <button type="button" class="btn small${n.pouzito ? " ghost" : ""}" data-pr-navrh="${i}">${n.pouzito ? "↻ Znovu" : "✨ Vytvořit grafiku"}</button>
    </div>`).join("") + `<p class="muted" style="font-size:12px;margin:8px 0 0">Navrženo ${new Date(cas).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}</p>` : "";
}

function nactiTipy() { try { return localStorage.getItem("dhpf_promo_tipy") || ""; } catch { return ""; } }
async function navrhniHrace({ auto = false } = {}) {
  if (navrhyBezi) return;
  if (!AI()?.maKlic()) { if (!auto) navrhyZprava('Potřebuje AI klíč (Claude nebo Gemini). <a href="#" data-jdi-na-ai>Nastavit klíč</a>', "chyba"); return; }
  navrhyBezi = true;
  const b = $("#prNavrhyBtn");
  if (b) { b.disabled = true; b.textContent = "🎲 Hledám…"; }
  const start = Date.now();
  const odpocet = setInterval(() => navrhyZprava(`AI hledá, koho a proč teď udělat (narozeniny, milníky, výročí, legendy)… ${Math.round((Date.now() - start) / 1000)} s`), 1000);
  try {
    const hist = nactiJson(KLIC_NAVRHY_HIST, []);
    const uhel = UHLY_LEGEND[Math.floor(Math.random() * UHLY_LEGEND.length)];
    const tipy = ($("#prTipy")?.value || "").trim();
    try { localStorage.setItem("dhpf_promo_tipy", tipy); } catch { /* nic */ }
    const tipOdkazy = tipy ? await podkladyZOdkazu(tipy, (t) => navrhyZprava(t)) : [];
    const tipJmena = tipy.split(/\n|,|;/).map((x) => x.trim()).filter((x) => x && !/^https?:\/\//.test(x));
    const vlastni = tipy ? `
VLASTNÍ TIPY OD REDAKTORA – navrhuj JEN z nich (pro každého hráče / článek 1–2 nejlepší příležitosti, proč grafiku udělat právě teď;
když nic aktuálního není, typ „tribute“ s jeho největším úspěchem):
${tipJmena.length ? `Hráči: ${tipJmena.join(", ")}` : ""}
${tipOdkazy.length ? `Články:\n${podkladyText(tipOdkazy).slice(0, 10000)}` : ""}` : "";
    const r = await AI().hledatNaWebu({
      casovyLimit: 90000,
      system: `Jsi editor českého hokejového Instagramu „Deník hokeje“. Hledáš příležitosti na grafiku hráče, kterou fanoušci sdílí:
narozeniny známých hráčů, čerstvé kulaté milníky, výročí rekordů a slavných událostí, oblíbené legendy. Dnešní datum: ${AI().dnes()}.
Data, čísla a jména ber JEN z výsledků hledání. Co nemáš potvrzené, nenavrhuj.
Preferuj příležitosti, které jdou otevřít silným hookem (vzorce: ${(window.DHAI?.HOOK_VZORCE || []).map((v) => v[0]).join(" · ")}).`,
      odkazy: tipOdkazy.length > 0,
      zadani: vlastni ? `${vlastni}

Odpověz POUZE řádky JSON Lines – každý návrh jeden řádek s jedním objektem, žádný jiný text:
{"jmeno": "celé jméno hráče s diakritikou", "typ": "narozeniny" | "milnik" | "vyroci" | "tribute", "proc": "1 krátká věta česky, proč právě teď", "kdy": "datum události (D. M. RRRR) nebo prázdné", "fakt": "klíčové ověřitelné tvrzení s čísly a daty", "popularita": 1–10}` : `Najdi 8 příležitostí, pestrý mix. ${KOHO[$("#prKoho")?.value] || KOHO.mix}
Navrhuj jen hráče, které fanoušci opravdu znají a mají rádi (velká fanouškovská základna, ikonické momenty) – žádné neznámé jméno jen kvůli datu.
- 2× NAROZENINY: známí hráči (čeští a slovenští hráči, legendy NHL), kteří mají narozeniny DNES nebo v příštích 7 dnech – i ti, co už nežijí (nedožité narozeniny). Uveď přesné datum narození.
- 1–2× MILNÍK: hráč, který v posledních 14 dnech dosáhl kulatého milníku (zápasy, body, góly, výhry, nuly) – nejlépe Čech nebo Slovák v NHL/KHL/extralize.
- 1× VÝROČÍ: slavný rekord nebo událost s hráčem, která má výročí tento týden (ideálně kulaté).
- 1× TRIBUTE: oblíbená legenda – tentokrát z okruhu „${uhel}“.
${hist.length ? `Tyto hráče už jsme nedávno navrhovali, NENAVRHUJ je: ${hist.slice(0, 50).join(", ")}.` : ""}

Odpověz POUZE řádky JSON Lines – každý návrh jeden řádek s jedním objektem, žádný jiný text:
{"jmeno": "celé jméno hráče s diakritikou", "typ": "narozeniny" | "milnik" | "vyroci" | "tribute", "proc": "1 krátká věta česky, proč právě teď", "kdy": "datum události (D. M. RRRR) nebo prázdné", "fakt": "klíčové ověřitelné tvrzení s čísly a daty (např. ‚Jaromír Jágr se narodil 15. 2. 1972‘)", "popularita": 1–10 (jak moc ho fanoušci znají a sdílí)}`,
    });
    let seznam = AI().objektyZTextu(r.text).filter((n) => n?.jmeno && n?.typ).slice(0, 8);
    if (!seznam.length) { navrhyZprava("AI tentokrát nic nenašla, zkus to znovu.", "varovani"); return; }
    clearInterval(odpocet);
    navrhyZprava(`Našel jsem ${seznam.length} návrhů, ověřuji je druhým hledáním…`);
    try {
      const k = await AI().hledatNaWebu({
        casovyLimit: 60000,
        system: `Jsi přísný fact-checker hokejové redakce. Nezávisle ověř tvrzení vyhledáváním. Dnešní datum: ${AI().dnes()}.
"overeno" jen když sedí jména, data i čísla. Když cokoliv nesedí, je to "rozpor" a napiš, jak je to správně.`,
        zadani: `Ověř:\n${JSON.stringify(seznam.map((n, id) => ({ id, jmeno: n.jmeno, typ: n.typ, kdy: n.kdy, fakt: n.fakt })), null, 1)}

Odpověz POUZE blokem \`\`\`json s polem: [{"id": 0, "stav": "overeno" | "rozpor" | "nejiste", "problem": "co nesedí / co se nepodařilo potvrdit, jinak prázdné"}]`,
      });
      const v = AI().jsonZTextu(k.text);
      (Array.isArray(v) ? v : []).forEach((x) => { const n = seznam[Number(x.id)]; if (n) { n.kontrola = x.stav; n.problem = x.problem || ""; } });
    } catch { seznam.forEach((n) => { n.kontrola = n.kontrola || "nejiste"; }); }
    const vsech = seznam.length;
    seznam = seznam.filter((n) => n.kontrola !== "rozpor");
    seznam.forEach((n) => { if (n.kontrola !== "overeno") { n.kontrola = "nejiste"; } });
    seznam.sort((a, b2) => (a.kontrola === "overeno" ? 0 : 1) - (b2.kontrola === "overeno" ? 0 : 1) || (+b2.popularita || 0) - (+a.popularita || 0));
    ulozJson(KLIC_NAVRHY, { seznam, cas: Date.now() });
    if (!tipy) ulozJson(KLIC_NAVRHY_HIST, [...new Set([...seznam.map((n) => n.jmeno), ...hist])].slice(0, 80));
    try { localStorage.setItem(`${KLIC_NAVRHY_AUTO}_posledni`, AI().dnes()); } catch { /* nic */ }
    vykresliNavrhy();
    const ok = seznam.filter((n) => n.kontrola === "overeno").length;
    navrhyZprava(`Hotovo ✓ ${seznam.length} ${seznam.length === 1 ? "návrh" : seznam.length < 5 ? "návrhy" : "návrhů"} (${ok} ověřených${vsech > seznam.length ? `, ${vsech - seznam.length} s rozporem vyřazeno` : ""}). Klikni na <b>✨ Vytvořit grafiku</b> – AI doplní údaje, vybere šablonu a najde fotku.`, "ok");
    if (auto) toast(`🎲 Promo hráče: ${seznam.length} ${seznam.length < 5 ? "nové návrhy" : "nových návrhů"} (narozeniny, milníky, výročí).`);
  } catch (e) { navrhyZprava(esc(e.message), "chyba"); }
  finally {
    clearInterval(odpocet);
    navrhyBezi = false;
    if (b) { b.disabled = false; b.textContent = "🎲 Navrhni hráče a události"; }
  }
}

async function pouzijNavrh(i) {
  const data = nactiJson(KLIC_NAVRHY, {});
  const n = data.seznam?.[i];
  if (!n) return;
  st = { ...prazdna(), format: st.format, logo: st.logo, cb: n.typ === "tribute" || n.typ === "vyroci" ? st.cb : false };
  foto = null; vyrez = null; foto2 = null; vyrez2 = null; vyrezSurovy = null; vyrez2Surovy = null; kandidati = []; vykresliKandidaty();
  st.jmeno = n.jmeno; st.sablona = TYP_SABLONA[n.typ] || "ikona";
  $("#prJmeno").value = n.jmeno;
  uloz(); vykresliFormular(); vykresli();
  n.pouzito = true; ulozJson(KLIC_NAVRHY, data); vykresliNavrhy();
  $("#prJmeno").scrollIntoView({ behavior: "smooth", block: "center" });
  await navrhni(n);
}

// ---------------------------------------------------------------- fotka --

async function nastavFoto(blob, kredit = "") {
  st.fotoId = await U().ulozObrazek(blob, { kredit, promo: true });
  st.kredit = kredit; st.foto = { zoom: 1, x: 0, y: 0 }; st.vyrezId = null; st.vyrezBody = null; st.vyrezPlnyId = null; st.vyrezGumaId = null; st.vyrezDoplnId = null;
  uloz();
  foto = await U().obrazekImg(st.fotoId);
  vyrez = null;
  if (Math.max(foto.naturalWidth, foto.naturalHeight) < 900) toast(`Fotka má jen ${foto.naturalWidth}×${foto.naturalHeight} px – grafika bude méně ostrá. Lepší je fotka s vyšším rozlišením (v pásu má větší číslo).`, "info");
  vykresliFormular();
  vykresli();
  await vyrizni();
}

let vyrezava = false;
const naPng = (c) => new Promise((ok) => c.toBlob(ok, "image/png"));
async function canvasZId(id) {
  const img = await U().obrazekImg(id);
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext("2d").drawImage(img, 0, 0);
  return c;
}
// Štětec: guma (smazat) a doplnění (vrátit část hráče) – masky v rozlišení fotky, uložené v úložišti.
async function aplikujStetec(plna) {
  if (!st.vyrezGumaId && !st.vyrezDoplnId) return plna;
  const w = plna.width, h = plna.height;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(plna, 0, 0);
  const id = x.getImageData(0, 0, w, h), d = id.data;
  const nactiMasku = async (mid) => {
    if (!mid) return null;
    const m = await canvasZId(mid), t = document.createElement("canvas"); t.width = w; t.height = h;
    const tx = t.getContext("2d", { willReadFrequently: true }); tx.drawImage(m, 0, 0, w, h);
    return tx.getImageData(0, 0, w, h).data;
  };
  const guma = await nactiMasku(st.vyrezGumaId), dopln = await nactiMasku(st.vyrezDoplnId);
  // doplnění bere barvy z původní fotky (výřez je má i tam, kde je průhledný)
  for (let i = 0; i < w * h; i++) {
    let a = d[i * 4 + 3];
    if (dopln && dopln[i * 4 + 3]) a = Math.max(a, dopln[i * 4 + 3]);
    if (guma && guma[i * 4 + 3]) a = Math.round(a * (1 - guma[i * 4 + 3] / 255));
    d[i * 4 + 3] = a;
  }
  x.putImageData(id, 0, 0);
  return c;
}
async function ulozHotovyVyrez(plnaPoStetci) {
  const oriz = window.DHVyrez.orizni(plnaPoStetci);
  st.vyrezId = await U().ulozObrazek(await naPng(oriz), { promoVyrez: true });
  vyrezSurovy = oriz; vyrez = pripravVyrez(oriz);
  silCache.delete?.(oriz);
}
// Ruční úprava výřezu. Body (+ hráč / − nepatří) → SAM vyřízne znovu. Štětec (🧽 gumovat / 🖌️ doplnit)
// upraví výřez přesně podle tebe. Na fotce je vidět, co se vyřízne (normálně) a co je pryč (ztmavené do červena).
async function upravVyrez() {
  if (!foto) { zprava("Nejdřív vyber fotku.", "chyba"); return; }
  if (!st.vyrezPlnyId) { zprava("Nejdřív se hráč vyřízne automaticky, pak ho můžeš doladit…"); await vyrizni(); if (!st.vyrezPlnyId) return; }
  let dlg = $("#prVyrezDlg");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "prVyrezDlg"; dlg.className = "pr-vyrez-dlg";
    dlg.innerHTML = `
      <h3 style="margin:0 0 6px">✂️ Upravit výřez</h3>
      <p class="muted" style="margin:0 0 10px;font-size:13.5px">Co je <b>normálně</b>, zůstane ve výřezu. Co je <b style="color:#ff5a5f">ztmavené do červena</b>, je pryč.
        <b>🧽 Gumovat</b> = přetáhni přes to, co tam nemá být (síť, mantinel, cizí ruka). <b>🖌️ Doplnit</b> = přetáhni přes useknutou část hráče.
        Body <b style="color:#3ddc84">＋ Hráč</b> / <b style="color:#ff5a5f">− Nepatří</b> nechají AI vyříznout znovu.</p>
      <div class="radek pr-vyrez-nastroje">
        <button type="button" class="btn small" data-rezim="guma">🧽 Gumovat</button>
        <button type="button" class="btn small ghost" data-rezim="dopln">🖌️ Doplnit</button>
        <label class="pr-velikost">Štětec <input type="range" min="6" max="120" value="34" data-velikost></label>
        <button type="button" class="btn small ghost" data-akce="zpet" title="Vrátit poslední tah">↶ Zpět</button>
        <span class="pr-oddel"></span>
        <button type="button" class="btn small ghost" data-rezim="plus">＋ Hráč</button>
        <button type="button" class="btn small ghost" data-rezim="minus">− Nepatří</button>
      </div>
      <canvas class="pr-vyrez-platno"></canvas>
      <div class="akce">
        <button type="button" class="btn" data-akce="pouzit">✓ Použít úpravy</button>
        <button type="button" class="btn ghost" data-akce="body" title="AI vyřízne znovu podle zelených a červených bodů (štětec zůstane)">✂️ Vyříznout znovu podle bodů</button>
        <button type="button" class="btn ghost" data-akce="reset" title="Zahodí štětec i body a vyřízne automaticky">Od začátku</button>
        <button type="button" class="btn ghost" data-akce="zavri">Zavřít</button>
      </div>`;
    document.body.appendChild(dlg);
  }
  const c = dlg.querySelector("canvas");
  const iw = foto.naturalWidth, ih = foto.naturalHeight;
  const k = Math.min(900 / iw, 600 / ih, 1.8);
  c.width = Math.round(iw * k); c.height = Math.round(ih * k);
  // plný výřez + masky štětce v rozlišení náhledu (při použití se zvětší na rozlišení fotky)
  const plna = await canvasZId(st.vyrezPlnyId);
  const mala = document.createElement("canvas"); mala.width = c.width; mala.height = c.height;
  mala.getContext("2d").drawImage(plna, 0, 0, c.width, c.height);
  const alfaMala = mala.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
  const novaMaska = async (id) => {
    const m = document.createElement("canvas"); m.width = c.width; m.height = c.height;
    if (id) { try { m.getContext("2d").drawImage(await canvasZId(id), 0, 0, c.width, c.height); } catch { /* nic */ } }
    return m;
  };
  const guma = await novaMaska(st.vyrezGumaId), dopln = await novaMaska(st.vyrezDoplnId);
  const historie = [];
  let body = JSON.parse(JSON.stringify(st.vyrezBody || { plus: [], minus: [] }));
  let rezim = "guma", velikost = 34, tah = null, zmeneno = false;
  const fotoMala = document.createElement("canvas"); fotoMala.width = c.width; fotoMala.height = c.height;
  fotoMala.getContext("2d").drawImage(foto, 0, 0, c.width, c.height);
  const fotoData = fotoMala.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  const kresli = () => {
    const x = c.getContext("2d");
    const out = x.createImageData(c.width, c.height), o = out.data;
    const g = guma.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const dp = dopln.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < o.length; i += 4) {
      let a = alfaMala[i + 3];
      if (dp[i + 3]) a = Math.max(a, dp[i + 3]);
      if (g[i + 3]) a = a * (1 - g[i + 3] / 255);
      const t = a / 255; // 1 = ve výřezu
      o[i] = fotoData[i] * (0.35 + 0.65 * t) + 150 * (1 - t) * 0.5;
      o[i + 1] = fotoData[i + 1] * (0.35 + 0.65 * t) * (0.6 + 0.4 * t);
      o[i + 2] = fotoData[i + 2] * (0.35 + 0.65 * t) * (0.6 + 0.4 * t);
      o[i + 3] = 255;
    }
    x.putImageData(out, 0, 0);
    for (const [druh, barva] of [["plus", "#3ddc84"], ["minus", "#ff5a5f"]]) {
      for (const [bx, by] of body[druh]) {
        x.beginPath(); x.arc(bx * k, by * k, 9, 0, Math.PI * 2); x.fillStyle = barva; x.fill();
        x.lineWidth = 3; x.strokeStyle = "#fff"; x.stroke();
        x.fillStyle = "#000"; x.font = "bold 14px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(druh === "plus" ? "+" : "−", bx * k, by * k + 1);
      }
    }
    dlg.querySelectorAll("[data-rezim]").forEach((b) => b.classList.toggle("ghost", b.dataset.rezim !== rezim));
    c.style.cursor = rezim === "guma" || rezim === "dopln" ? "none" : "crosshair";
  };
  const bod = (e) => { const r = c.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height, sk: c.width / r.width }; };
  const stopa = (m, p0, p1, sk) => {
    const x = m.getContext("2d");
    x.globalCompositeOperation = "source-over"; x.strokeStyle = "#fff"; x.fillStyle = "#fff";
    x.lineCap = "round"; x.lineJoin = "round"; x.lineWidth = velikost * sk;
    x.beginPath(); x.moveTo(p0.x, p0.y); x.lineTo(p1.x, p1.y); x.stroke();
  };
  // gumování a doplňování se navzájem ruší (co gumuješ, maže doplnění a naopak)
  const zrus = (m, p0, p1, sk) => {
    const x = m.getContext("2d");
    x.globalCompositeOperation = "destination-out"; x.lineCap = "round"; x.lineWidth = velikost * sk;
    x.beginPath(); x.moveTo(p0.x, p0.y); x.lineTo(p1.x, p1.y); x.stroke();
    x.globalCompositeOperation = "source-over";
  };
  const kurzor = (p) => {
    kresli();
    const x = c.getContext("2d");
    x.beginPath(); x.arc(p.x, p.y, (velikost * p.sk) / 2, 0, Math.PI * 2);
    x.lineWidth = 2; x.strokeStyle = rezim === "guma" ? "#ff5a5f" : "#3ddc84"; x.stroke();
  };
  c.onpointerdown = (e) => {
    const p = bod(e);
    if (rezim === "plus" || rezim === "minus") {
      const bx = p.x / k, by = p.y / k;
      for (const druh of ["plus", "minus"]) {
        const i = body[druh].findIndex(([x0, y0]) => Math.hypot((x0 - bx) * k, (y0 - by) * k) < 14);
        if (i >= 0) { body[druh].splice(i, 1); kresli(); return; }
      }
      body[e.shiftKey || rezim === "minus" ? "minus" : "plus"].push([Math.round(bx), Math.round(by)]);
      kresli(); return;
    }
    historie.push([guma.getContext("2d").getImageData(0, 0, c.width, c.height), dopln.getContext("2d").getImageData(0, 0, c.width, c.height)]);
    if (historie.length > 25) historie.shift();
    c.setPointerCapture(e.pointerId);
    tah = p; zmeneno = true;
    const [cil, opak] = rezim === "guma" ? [guma, dopln] : [dopln, guma];
    stopa(cil, p, { x: p.x + 0.1, y: p.y }, p.sk); zrus(opak, p, { x: p.x + 0.1, y: p.y }, p.sk);
    kurzor(p);
  };
  c.onpointermove = (e) => {
    const p = bod(e);
    if (tah) {
      const [cil, opak] = rezim === "guma" ? [guma, dopln] : [dopln, guma];
      stopa(cil, tah, p, p.sk); zrus(opak, tah, p, p.sk); tah = p;
    }
    if (rezim === "guma" || rezim === "dopln") kurzor(p);
  };
  c.onpointerup = c.onpointercancel = () => { tah = null; kresli(); };
  c.onpointerleave = () => { if (!tah) kresli(); };
  const ulozMasky = async () => {
    const zvetsi = async (m) => {
      const d = m.getContext("2d").getImageData(0, 0, m.width, m.height).data;
      let prazdna = true;
      for (let i = 3; i < d.length; i += 4) if (d[i]) { prazdna = false; break; }
      if (prazdna) return null;
      const v = document.createElement("canvas"); v.width = iw; v.height = ih;
      const vx = v.getContext("2d"); vx.imageSmoothingEnabled = true; vx.imageSmoothingQuality = "high"; vx.drawImage(m, 0, 0, iw, ih);
      return U().ulozObrazek(await naPng(v), { promoMaska: true });
    };
    st.vyrezGumaId = await zvetsi(guma);
    st.vyrezDoplnId = await zvetsi(dopln);
  };
  dlg.querySelector("[data-velikost]").oninput = (e) => { velikost = +e.target.value; };
  dlg.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.rezim) { rezim = b.dataset.rezim; kresli(); return; }
    if (b.dataset.akce === "zpet") { const h = historie.pop(); if (h) { guma.getContext("2d").putImageData(h[0], 0, 0); dopln.getContext("2d").putImageData(h[1], 0, 0); kresli(); } return; }
    if (b.dataset.akce === "zavri") {
      if (zmeneno && !confirm("Zavřít bez použití úprav štětcem?")) return;
      dlg.close(); return;
    }
    if (b.dataset.akce === "reset") {
      if (!confirm("Zahodit všechny úpravy (štětec i body) a vyříznout znovu automaticky?")) return;
      st.vyrezBody = null; st.vyrezGumaId = null; st.vyrezDoplnId = null; uloz(); dlg.close(); await vyrizni(); return;
    }
    if (b.dataset.akce === "pouzit") {
      b.disabled = true;
      await ulozMasky();
      await ulozHotovyVyrez(await aplikujStetec(plna));
      uloz(); dlg.close(); b.disabled = false; vykresli();
      zprava("Hotovo ✓ Výřez je upravený podle tebe.", "ok");
      return;
    }
    if (b.dataset.akce === "body") {
      if (!body.plus.length) { alert("Přidej aspoň jeden zelený bod (＋ Hráč) na hráče."); return; }
      await ulozMasky();
      st.vyrezBody = body; uloz(); dlg.close(); await vyrizni();
    }
  };
  kresli();
  dlg.showModal();
}
async function vyrizni() {
  if (!foto || !window.DHVyrez) return;
  vyrezava = true; vykresli();
  zprava("✂️ Vyřezávám jen hráče (bez branky a okolí)… Poprvé se stáhnou modely ~110 MB, pak 20–40 s.");
  try {
    const surovy = await window.DHVyrez.vyrizni(await U().obrazekBlob(st.fotoId), null, { presne: true, body: st.vyrezBody });
    if (surovy.body) st.vyrezBody = surovy.body;
    const plna = surovy.plna || surovy;
    st.vyrezPlnyId = await U().ulozObrazek(await naPng(plna), { promoVyrez: true });
    await ulozHotovyVyrez(await aplikujStetec(plna));
    st.vyrezModel = VYREZ_VERZE;
    uloz();
    zprava(`Hotovo ✓ Hráč je vyříznutý${surovy.sam ? " (jen hráč – bez branky a okolí)" : ""}. Zůstalo něco navíc nebo něco chybí? Klikni na <b>✂️ Upravit výřez</b>.`, "ok");
  } catch (e) {
    vyrez = null;
    zprava(`Hráče se nepodařilo vyříznout (${esc(e.message)}) – šablony použijí celou fotku.`, "varovani");
  }
  vyrezava = false;
  vykresli();
}

// Druhá (akční) fotka – v NHL grafikách bývá hráč dvakrát: velký portrét + akční záběr.
async function nastavFoto2(blob, kredit = "") {
  st.foto2Id = await U().ulozObrazek(blob, { kredit, promo: true });
  st.kredit2 = kredit; st.vyrez2Id = null;
  uloz();
  foto2 = await U().obrazekImg(st.foto2Id);
  vyrez2 = null;
  vykresliFormular(); vykresli();
  if (!window.DHVyrez) return;
  zprava("✂️ Vyřezávám hráče z druhé fotky…");
  try {
    const surovy2 = await window.DHVyrez.vyrizni(await U().obrazekBlob(st.foto2Id), null, { presne: true });
    vyrez2Surovy = surovy2; vyrez2 = pripravVyrez(surovy2);
    const b = await new Promise((ok) => surovy2.toBlob(ok, "image/png"));
    st.vyrez2Id = await U().ulozObrazek(b, { promoVyrez: true });
    st.vyrez2Model = VYREZ_VERZE;
    uloz();
    vykresliFormular();
    zprava("Hotovo ✓ Druhá fotka je vyříznutá – v šablonách Milník, Rekord a Narozeniny je hráč dvakrát.", "ok");
  } catch (e) { vyrez2 = null; zprava(`Druhou fotku se nepodařilo vyříznout (${esc(e.message)}).`, "varovani"); }
  vykresli();
}
async function najdiFoto2() {
  const q = [st.data.krestni, st.data.prijmeni].filter(Boolean).join(" ") || st.jmeno;
  if (!q) { zprava("Nejdřív napiš jméno hráče.", "chyba"); return; }
  if (!kandidati.length) await hledejKandidaty();
  const dalsi = kandidati.findIndex((f) => f.url !== st.fotoUrl && f.url !== st.foto2Url);
  if (dalsi >= 0) { await pouzijKandidata(dalsi, true); return; }
  try {
    const v = await AI().vyberFoto(`${q} ice hockey action`);
    if (!v) return;
    const blob = await new Promise((ok) => { const c = document.createElement("canvas"); c.width = v.img.naturalWidth; c.height = v.img.naturalHeight; c.getContext("2d").drawImage(v.img, 0, 0); c.toBlob(ok, "image/jpeg", 0.94); });
    await nastavFoto2(blob, AI().kredit(v.foto));
  } catch (e) { zprava(esc(e.message), "chyba"); }
}

// Hledání fotek: víc dotazů najednou (jméno + tým, jméno + hokej, jméno), výsledky seřazené podle kvality:
// v názvu je příjmení hráče, vysoké rozlišení, na výšku, bez podpisů/karet/hrobů/soch. Nejlepší se použije hned,
// ostatní jsou v pásu pod tlačítky – kliknutím se přepne (bez dialogu).
const normT = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const ZLE_FOTKY = /(signature|signed|autograph|card|logo|grave|hrob|tomb|statue|socha|ticket|banner|poster|stamp|coin|map|plaque|mural|wax|figurine|bobblehead|draft day|press conference|conference|suit|award ceremony)/i;
async function hledejKandidaty(dotaz = "") {
  const jm = [st.data.krestni, st.data.prijmeni].filter(Boolean).join(" ") || st.jmeno || $("#prJmeno").value.trim();
  if (!jm && !dotaz) return [];
  const prijmeni = normT(st.data.prijmeni || jm.split(/\s+/).pop());
  const tym = (st.data.nahore || "").toLowerCase();
  const bez = normT(jm);
  const dotazy = [...new Set([dotaz, tym ? `${bez} ${tym}` : "", `${bez} ice hockey`, bez].filter(Boolean))];
  const vse = new Map();
  for (const q of dotazy) {
    try { for (const f of await AI().hledejFotky(q, 20)) if (!vse.has(f.url)) vse.set(f.url, f); } catch { /* další dotaz */ }
    if (vse.size >= 40) break;
  }
  kandidati = [...vse.values()].map((f) => {
    const n = normT(`${f.nazev}`);
    let sk = 0;
    if (prijmeni && n.includes(prijmeni)) sk += 50; else sk -= 40;
    if (ZLE_FOTKY.test(n)) sk -= 35;
    if (tym && tym.split(/\s+/).some((w) => w.length > 3 && n.includes(normT(w)))) sk += 10;
    if (/(hockey|game|vs\.?|match|nhl|iihf|extraliga|playoff)/i.test(n)) sk += 8;
    const sir = f.sirka || 0, vys = f.vyska || 0;
    if (sir && vys) {
      const kratsi = Math.min(sir, vys);
      sk += kratsi >= 1500 ? 30 : kratsi >= 1100 ? 20 : kratsi >= 800 ? 8 : -25;
      if (vys >= sir * 0.95) sk += 8;
    }
    return { ...f, skore: sk };
  }).sort((a, b) => b.skore - a.skore).slice(0, 14);
  vykresliKandidaty();
  return kandidati;
}
function vykresliKandidaty() {
  const el = $("#prFotky");
  if (!el) return;
  el.innerHTML = kandidati.length ? kandidati.map((f, i) => `
    <div class="pr-fotka${f.url === st.fotoUrl ? " on" : ""}${f.url === st.foto2Url ? " druha" : ""}" title="${esc(f.nazev)} · ${esc(f.autor)} (${esc(f.licence)})">
      <img src="${esc(f.nahled)}" alt="" loading="lazy" data-pr-fotka="${i}">
      ${f.sirka ? `<span class="pr-fotka-px${Math.min(f.sirka, f.vyska || f.sirka) < 800 ? " malo" : ""}">${Math.round(Math.max(f.sirka, f.vyska || 0) / 100) / 10}k</span>` : ""}
      <button type="button" data-pr-fotka2="${i}" title="Použít jako druhou (akční) fotku">+2</button>
    </div>`).join("") + `<button type="button" class="btn ghost small" id="prGalerie">Víc fotek…</button>` : "";
}
async function pouzijKandidata(i, druha = false) {
  const f = kandidati[i];
  if (!f) return;
  zprava(`Načítám fotku „${esc(f.nazev)}“…`);
  try {
    const img = await AI().nactiWebFoto(f.url);
    const blob = await new Promise((ok) => { const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); c.toBlob(ok, "image/jpeg", 0.95); });
    if (druha) { st.foto2Url = f.url; await nastavFoto2(blob, AI().kredit(f)); }
    else { st.fotoUrl = f.url; await nastavFoto(blob, AI().kredit(f)); }
    vykresliKandidaty();
  } catch (e) { zprava(`Fotku se nepodařilo načíst (${esc(e.message)}) – zkus jinou z pásu.`, "chyba"); }
}

async function najdiFoto(tiche = false, dotaz = "") {
  try {
    zprava("🔍 Hledám nejlepší volně použitelné fotky…");
    const k = await hledejKandidaty(dotaz);
    if (k.length) { await pouzijKandidata(0); if (kandidati.length > 1) zprava("Vybral jsem nejlepší fotku ✓ Nesedí? Klikni na jinou v pásu pod tlačítky (+2 = druhá akční fotka).", "ok"); return; }
    if (!tiche) zprava("Žádnou vhodnou volnou fotku jsem nenašel – nahraj vlastní nebo zkus „Víc fotek…“.", "varovani");
  } catch (e) { if (!tiche) zprava(esc(e.message), "chyba"); }
}

async function najdiFotoGalerie(tiche = false, dotaz = "") {
  const q = dotaz || [st.data.krestni, st.data.prijmeni].filter(Boolean).join(" ") || st.jmeno || $("#prJmeno").value.trim();
  if (!q) return;
  try {
    const v = await AI().vyberFoto(/hockey/i.test(q) ? q : `${q} ice hockey`);
    if (!v) return;
    const blob = await new Promise((ok) => { const c = document.createElement("canvas"); c.width = v.img.naturalWidth; c.height = v.img.naturalHeight; c.getContext("2d").drawImage(v.img, 0, 0); c.toBlob(ok, "image/jpeg", 0.94); });
    await nastavFoto(blob, AI().kredit(v.foto));
  } catch (e) { if (!tiche) zprava(esc(e.message), "chyba"); }
}

// ------------------------------------------------------------- kreslení --

const hex = (h, a = 1) => { const n = parseInt(String(h).slice(1), 16) || 0; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
function jas(h) { const n = parseInt(String(h).slice(1), 16) || 0; return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
// akcent čitelný na tmavém pozadí (příliš tmavou týmovou barvu zesvětlí)
const akcent = () => (jas(st.barva) < 0.25 ? "#ffffff" : st.barva);

// animace pro MP4: anim = čas v s, jinak null
let anim = null;
const ease = (x) => 1 - Math.pow(1 - x, 3);
const vidim = (od, trvani = 0.6) => (anim == null ? 1 : ease(Math.max(0, Math.min(1, (anim - od) / trvani))));

let zrno = null;
function kresliZrno(ctx, w, h, sila) {
  if (!zrno) {
    zrno = document.createElement("canvas"); zrno.width = zrno.height = 256;
    const z = zrno.getContext("2d"), id = z.createImageData(256, 256);
    for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    z.putImageData(id, 0, 0);
  }
  ctx.save(); ctx.globalAlpha = sila; ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = ctx.createPattern(zrno, "repeat"); ctx.fillRect(0, 0, w, h); ctx.restore();
}

// Fotka do obdélníku (cover) s posunem a přiblížením; ve videu pomalý nájezd kamery.
function kresliFoto(ctx, x, y, w, h, cb = false) {
  if (!foto) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#2a2a2e"); g.addColorStop(1, "#0b0b0d");
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.font = `600 ${Math.round(w * 0.035)}px ${P_TEXT}`; ctx.textAlign = "center";
    ctx.fillText("sem přijde fotka hráče", x + w / 2, y + h * 0.42);
    ctx.textAlign = "left";
    return;
  }
  const iw = foto.naturalWidth, ih = foto.naturalHeight;
  const kamera = anim == null ? 1 : 1 + 0.07 * Math.min(1, anim / DELKA_ANIM);
  const m = Math.max(w / iw, h / ih) * (st.foto.zoom || 1) * kamera;
  const sw = w / m, sh = h / m;
  const fx = Math.min(1, Math.max(0, 0.5 + (st.foto.x || 0) / 2));
  const fy = Math.min(1, Math.max(0, 0.3 + (st.foto.y || 0) * 0.7));
  const sx = (iw - sw) * fx, sy = (ih - sh) * fy;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.filter = cb ? "grayscale(1) contrast(1.12) brightness(0.96)" : "contrast(1.05) saturate(1.04)";
  ctx.drawImage(foto, Math.max(0, sx), Math.max(0, sy), Math.min(sw, iw), Math.min(sh, ih), x, y, w, h);
  ctx.filter = "none";
  if (cb) { ctx.fillStyle = "rgba(255,226,190,0.06)"; ctx.fillRect(x, y, w, h); }
  ctx.restore();
}

// zalomení textu do řádků (max šířka)
function zalom(ctx, text, max) {
  const out = []; let r = "";
  for (const w of String(text || "").split(/\s+/).filter(Boolean)) {
    const z = r ? `${r} ${w}` : w;
    if (r && ctx.measureText(z).width > max) { out.push(r); r = w; } else r = z;
  }
  if (r) out.push(r);
  return out;
}
// velikost písma, aby text (1 řádek) nepřesáhl šířku
function vejdeSe(ctx, text, font, max, sirka, min = 40) {
  let v = max;
  for (; v > min; v -= 2) { ctx.font = font(v); if (ctx.measureText(text).width <= sirka) break; }
  return v;
}
// text s mezerami mezi písmeny (Canvas letterSpacing)
function rozprostreny(ctx, text, x, y, mezery) {
  ctx.letterSpacing = `${mezery}px`;
  ctx.fillText(text, x, y);
  ctx.letterSpacing = "0px";
}
// Logo je u všech šablon VŽDY vlevo nahoře (kreslí se jednou v kresliDo, nad vším ostatním); šablony ho samy nekreslí.
const LOGO_PROMO = { x: 46, y: 40, sirka: 110 };
const LOGO_SPODEK = LOGO_PROMO.y + LOGO_PROMO.sirka * 210.62 / 392.64; // ≈ 99 px – pod tím smí začít obsah nahoře vlevo
let logoPoloha = null; // šablona s rámem si může logo posunout dovnitř rámu – pořád vlevo nahoře
function logo() { /* záměrně nic – viz logoVlevoNahore */ }
function logoVlevoNahore(ctx) { if (st.logo) G().kresliLogo(ctx, "auto", logoPoloha || LOGO_PROMO); }
const kickerText = () => [st.data.nahore, st.data.roky].filter(Boolean).join("  ·  ");

// pomocné barvy
function mix(h1, h2, t) {
  const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
  const k = (x, y) => Math.round(x + (y - x) * t);
  const r = k((a >> 16) & 255, (b >> 16) & 255), g = k((a >> 8) & 255, (b >> 8) & 255), bl = k(a & 255, b & 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}
const tmavsi = (h, t) => mix(h, "#000000", t);
const svetlejsi = (h, t) => mix(h, "#ffffff", t);
const maVyrez = () => !!(vyrez && st.vyrezZap !== false);

// Hráč (výřez) – velikost a poloha z posuvníků / tažení; ve videu jemný nájezd.
function polohaVyrezu(h, vyskaPodil, stredX = 0.5, spodek = 0) {
  const kamera = anim == null ? 1 : 1 + 0.05 * Math.min(1, anim / DELKA_ANIM);
  let vh = h * vyskaPodil * (st.foto.zoom || 1) * kamera;
  let vw = vh * (vyrez.width / vyrez.height);
  const maxSirka = W * (vyrez.width / vyrez.height > 0.8 ? 0.98 : 1.1) * (st.foto.zoom || 1);
  if (vw > maxSirka) { vw = maxSirka; vh = vw * (vyrez.height / vyrez.width); }
  const x = W * stredX - vw / 2 + (st.foto.x || 0) * W * 0.35;
  const y = h - vh - spodek + (st.foto.y || 0) * h * 0.25;
  return { x, y, w: vw, h: vh };
}
function duoton(zdroj, tmava, svetla) {
  const c = document.createElement("canvas"); c.width = zdroj.width; c.height = zdroj.height;
  const x = c.getContext("2d"); x.drawImage(zdroj, 0, 0);
  const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
  const A = [1, 3, 5].map((i) => parseInt(tmava.slice(i, i + 2), 16)), B = [1, 3, 5].map((i) => parseInt(svetla.slice(i, i + 2), 16));
  for (let i = 0; i < d.length; i += 4) {
    let l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    l = Math.min(1, Math.max(0, (l - 0.08) * 1.25));
    d[i] = A[0] + (B[0] - A[0]) * l; d[i + 1] = A[1] + (B[1] - A[1]) * l; d[i + 2] = A[2] + (B[2] - A[2]) * l;
  }
  x.putImageData(id, 0, 0);
  return c;
}
let duotonCache = { klic: "", c: null };
function duotonVyrezu() {
  const klic = `${st.vyrezId}|${st.barva}`;
  if (duotonCache.klic !== klic) duotonCache = { klic, c: duoton(vyrez, tmavsi(st.barva, 0.82), "#f4f1ea") };
  return duotonCache.c;
}

// Spodní textový blok (na střed nebo vlevo), skládaný odspodu – vrací horní hranu bloku.
function textBlok(ctx, { spodek, zarovnani = "center", L = 76, maxJmeno = 120, barvaKicker = "rgba(255,255,255,0.8)" }) {
  const d = st.data;
  const x = zarovnani === "center" ? W / 2 : L;
  const sirka = W - 2 * L;
  ctx.textAlign = zarovnani; ctx.textBaseline = "alphabetic";
  let y = spodek;
  ctx.font = `500 34px ${P_TEXT}`;
  const vety = d.veta ? zalom(ctx, d.veta, sirka).slice(0, 2) : [];
  ctx.save(); ctx.globalAlpha = vidim(1.4); ctx.fillStyle = "rgba(255,255,255,0.88)";
  for (let i = vety.length - 1; i >= 0; i--) { ctx.fillText(vety[i], x, y); y -= 46; }
  ctx.restore();
  if (vety.length) y -= 20;
  const cele = [d.krestni, d.prijmeni].filter(Boolean).join(" ").toUpperCase();
  if (cele) {
    const v = vejdeSe(ctx, cele, (q) => `${q}px ${P_JMENO}`, maxJmeno, sirka);
    ctx.save(); ctx.globalAlpha = vidim(0.8); ctx.font = `${v}px ${P_JMENO}`; ctx.fillStyle = "#ffffff";
    ctx.fillText(cele, x, y); ctx.restore();
    y -= (ctx.measureText(cele).actualBoundingBoxAscent || v * 0.75) + 22;
  }
  const k = kickerText();
  if (k) {
    ctx.save(); ctx.globalAlpha = vidim(0.4);
    ctx.font = `700 26px ${P_UZKE}`; ctx.fillStyle = barvaKicker;
    rozprostreny(ctx, k.toUpperCase(), x, y, 5);
    ctx.restore();
    y -= 26;
  }
  ctx.textAlign = "left";
  return y;
}

// 1) IKONA – hráč (výřez) před obřím příjmením, pozadí v barvách týmu.
// Příjmení musí zůstat čitelné: hráč se zmenší tak, aby zakryl nanejvýš spodní okraj nápisu.
function sablonaIkona(ctx, h) {
  const d = st.data, c = paleta().bg;
  pozadiTym(ctx, h);
  const prijmeni = (d.prijmeni || "").toUpperCase();
  let obdelnik = null, yJ = 0, vJ = 0;
  if (prijmeni) {
    vJ = vejdeSe(ctx, prijmeni, (q) => `${q}px ${P_JMENO}`, h * 0.3, W * 0.94, 60);
    ctx.font = `${vJ}px ${P_JMENO}`;
    const m = ctx.measureText(prijmeni), asc = m.actualBoundingBoxAscent || vJ * 0.8;
    yJ = h * 0.12 + asc;
    obdelnik = { x: W / 2 - m.width / 2, y: yJ - asc, w: m.width, h: asc };
    ctx.save(); ctx.globalAlpha = vidim(0.1, 0.8); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    const svetle = jas(c) > 0.55;
    ctx.fillStyle = svetle ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.24)"; ctx.fillText(prijmeni, W / 2, yJ);
    ctx.lineWidth = 3; ctx.strokeStyle = svetle ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.6)"; ctx.strokeText(prijmeni, W / 2, yJ);
    ctx.restore();
  }
  if (maVyrez()) {
    // hráč smí zakrýt jen spodní čtvrtinu příjmení
    const cil = obdelnik ? [{ ...obdelnik, h: obdelnik.h * 0.75 }] : [];
    const vy = vyskaBezPrekryvu(h, vyrez, { stredX: 0.5, spodek: 0, hlavni: true }, cil, 0.84, 0.56, 0.06);
    kresliVyrez(ctx, h, vyrez, { stredX: 0.5, spodek: 0, vyska: vy, hlavni: true });
  } else {
    fotkaPresCelou(ctx, h);
  }
  const g = ctx.createLinearGradient(0, h * 0.58, 0, h);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.5, "rgba(0,0,0,0.72)"); g.addColorStop(1, "rgba(0,0,0,0.94)");
  ctx.fillStyle = g; ctx.fillRect(0, h * 0.58, W, h * 0.42);
  kresliZrno(ctx, W, h, 0.06);
  textBlok(ctx, { spodek: h - (h > 1500 ? 140 : 84), maxJmeno: 110 });
  ctx.fillStyle = st.barva2 && jas(st.barva2) > 0.15 ? st.barva2 : "#ffffff";
  ctx.fillRect(W / 2 - 40, h - 36, 80, 6);
  detaily(ctx, h);
  logo(ctx, "bila", { x: 56, y: 52, sirka: 130 });
}


// 3) VERTIKÁL – fotka vlevo (černobílá), vpravo sloupec v barvě týmu se svislým jménem
function sablonaVertikal(ctx, h) {
  const d = st.data, c = st.barva;
  const sloupec = W * 0.34, fotoW = W - sloupec;
  kresliFoto(ctx, 0, 0, fotoW + 60, h, true);
  ctx.fillStyle = c; ctx.fillRect(fotoW, 0, sloupec, h);
  const g = ctx.createLinearGradient(fotoW - 160, 0, fotoW, 0);
  g.addColorStop(0, hex(c, 0)); g.addColorStop(1, hex(c, 1));
  ctx.fillStyle = g; ctx.fillRect(fotoW - 160, 0, 160, h);
  // svislé jméno (zdola nahoru)
  const prijmeni = (d.prijmeni || "").toUpperCase();
  ctx.save();
  ctx.translate(fotoW + sloupec * 0.5, h * 0.5); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (prijmeni) {
    const v = vejdeSe(ctx, prijmeni, (q) => `${q}px ${P_JMENO}`, sloupec * 0.86, h * 0.86, 60);
    ctx.globalAlpha = vidim(0.4); ctx.font = `${v}px ${P_JMENO}`; ctx.fillStyle = "#ffffff";
    ctx.fillText(prijmeni, 0, sloupec * 0.06);
  }
  ctx.restore();
  // dole vlevo přes fotku: křestní, kicker, věta
  const gb = ctx.createLinearGradient(0, h * 0.6, 0, h);
  gb.addColorStop(0, "rgba(0,0,0,0)"); gb.addColorStop(1, "rgba(0,0,0,0.85)");
  ctx.fillStyle = gb; ctx.fillRect(0, h * 0.6, fotoW, h * 0.4);
  const L = 60, sirka = fotoW - L - 40;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  let y = h - (h > 1500 ? 130 : 76);
  ctx.font = `500 32px ${P_TEXT}`;
  const vety = d.veta ? zalom(ctx, d.veta, sirka).slice(0, 3) : [];
  ctx.save(); ctx.globalAlpha = vidim(1.3); ctx.fillStyle = "rgba(255,255,255,0.9)";
  for (let i = vety.length - 1; i >= 0; i--) { ctx.fillText(vety[i], L, y); y -= 44; }
  ctx.restore();
  if (vety.length) y -= 18;
  const k = kickerText();
  if (k) {
    ctx.save(); ctx.globalAlpha = vidim(0.9); ctx.font = `700 24px ${P_UZKE}`; ctx.fillStyle = "rgba(255,255,255,0.75)";
    zalom(ctx, k.toUpperCase(), sirka).slice(0, 2).reverse().forEach((r) => { rozprostreny(ctx, r, L, y, 4); y -= 34; });
    ctx.restore();
    y -= 8;
  }
  if (d.krestni) {
    ctx.save(); ctx.globalAlpha = vidim(0.6); ctx.font = `700 44px ${P_TEXT}`; ctx.fillStyle = "#ffffff";
    rozprostreny(ctx, d.krestni.toUpperCase(), L, y, 10); ctx.restore();
  }
  ctx.fillStyle = "#ffffff"; ctx.fillRect(L, h - 40, 60, 5);
  kresliZrno(ctx, W, h, 0.05);
  logo(ctx, "bila", { x: 48, y: 46, sirka: 120 });
}

// 3) KARTA – fotka v rámečku na krémovém papíře, jméno pod ní (sběratelská kartička)
function sablonaKarta(ctx, h) {
  const d = st.data;
  const PAPIR = "#f1ece3", TMAVA = "#141414";
  ctx.fillStyle = PAPIR; ctx.fillRect(0, 0, W, h);
  const M = 56;
  const vyskaTextu = h > 1500 ? 470 : h < 1200 ? 300 : 360;
  const fx = M, fy = M, fw = W - 2 * M, fh = h - M - vyskaTextu;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.25)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#000"; ctx.fillRect(fx, fy, fw, fh); ctx.restore();
  kresliFoto(ctx, fx, fy, fw, fh, st.cb);
  ctx.fillStyle = st.barva; ctx.fillRect(fx, fy + fh - 12, fw, 12);
  // text pod fotkou – pozice podle skutečné výšky písmen (nic se nepřekrývá)
  const L = M + 4, sirka = W - 2 * M;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const asc = (t) => ctx.measureText(t).actualBoundingBoxAscent || 0;
  let y = fy + fh + 40;
  if (d.krestni) {
    ctx.font = `700 34px ${P_TEXT}`;
    const t = d.krestni.toUpperCase();
    y += asc(t);
    ctx.save(); ctx.globalAlpha = vidim(0.3);
    ctx.fillStyle = jas(st.barva) > 0.85 ? TMAVA : st.barva;
    rozprostreny(ctx, t, L, y, 9);
    ctx.restore();
    y += 20;
  }
  const prijmeni = (d.prijmeni || "").toUpperCase();
  const k = kickerText();
  ctx.font = `700 26px ${P_UZKE}`;
  const sirkaK = k ? Math.min(sirka * 0.42, ctx.measureText(k.toUpperCase()).width + 30) : 0;
  // příjmení nesmí vytlačit větu pod spodní okraj
  const radkyVety = (() => { ctx.font = `500 32px ${P_TEXT}`; return d.veta ? zalom(ctx, d.veta, sirka).slice(0, 2) : []; })();
  const mistoProVetu = radkyVety.length ? 26 + radkyVety.length * 42 : 0;
  const maxVyska = Math.max(60, h - M - mistoProVetu - y);
  let vP = prijmeni ? vejdeSe(ctx, prijmeni, (v) => `${v}px ${P_JMENO}`, h > 1500 ? 190 : h < 1200 ? 120 : 150, sirka - sirkaK - 24) : 0;
  if (prijmeni) {
    ctx.font = `${vP}px ${P_JMENO}`;
    while (vP > 50 && asc(prijmeni) > maxVyska) { vP -= 4; ctx.font = `${vP}px ${P_JMENO}`; }
    y += asc(prijmeni);
    ctx.save(); ctx.globalAlpha = vidim(0.6);
    ctx.fillStyle = TMAVA; ctx.fillText(prijmeni, L - 3, y);
    ctx.restore();
  }
  if (k) {
    ctx.save(); ctx.globalAlpha = vidim(0.9);
    ctx.font = `700 26px ${P_UZKE}`; ctx.fillStyle = "#555"; ctx.textAlign = "right";
    const radky = zalom(ctx, k.toUpperCase(), sirkaK).slice(0, 2);
    radky.forEach((r, i) => ctx.fillText(r, W - M, y - (radky.length - 1 - i) * 32));
    ctx.restore();
  }
  if (radkyVety.length) {
    y += 26;
    ctx.save(); ctx.globalAlpha = vidim(1.3);
    ctx.font = `500 32px ${P_TEXT}`; ctx.fillStyle = "#3a3a3a"; ctx.textAlign = "left";
    y += asc(radkyVety[0]);
    radkyVety.forEach((r, i) => ctx.fillText(r, L, y + i * 42));
    ctx.restore();
  }
  // logo do rohu fotky (text pod fotkou má volné místo)
  logoPoloha = { x: fx + 28, y: fy + 26, sirka: 110 }; // uvnitř fotky karty vlevo nahoře
}

// ================================================== NHL styl (milník, rekord, narozeniny, titulek) ==
const P_CISLO = '"Anton", "Oswald", Impact, sans-serif';
const P_STITEK = '"Oswald", "Roboto Condensed", Arial, sans-serif';
const bezTecky = (t) => String(t || "").trim().replace(/[.,;:\s]+$/u, "");
const cele = () => [bezTecky(st.data.krestni), bezTecky(st.data.prijmeni)].filter(Boolean).join(" ").toUpperCase();
const formatCislo = (c) => String(c || "").replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
// Paleta pro NHL šablony: pozadí musí být tmavé dost na bílý text, akcent světlý.
// Světlá týmová barva (zlatá, žlutá) jde do akcentu a pozadí je z tmavé druhé barvy.
function paleta() {
  const b1 = st.barva || "#c8102e", b2 = st.barva2 || "#ffffff";
  if (jas(b1) > 0.6 && jas(b2) < 0.4) return { bg: mix(b2, b1, 0.14), akc: b1 };
  return { bg: b1, akc: jas(b2) >= 0.5 && Math.abs(jas(b2) - jas(b1)) > 0.25 ? b2 : "#ffffff" };
}
const akcent2 = () => paleta().akc;

// Pozadí v barvách týmu: světlo uprostřed, rozmazaná textura fotky, šikmé světelné pruhy, vinětace.
// ---------------------------------------------------------------- POZADÍ --
// „Aréna“: pozadí původní fotky (led, branka, mantinely, diváci) rozmazané a obarvené do barev týmu,
// „Textura“: opakované obrysové příjmení + rastr teček, „Čisté“: jen barvy týmu.
// Ke všem: světelné paprsky za hráčem, šikmé pásy, bokeh, vinětace. Hotové pozadí se drží v mezipaměti.
const bgCache = { klic: "", c: null };
function rozmazanaFotka(sirka, vyska, rozmaz = 14) {
  // rozmazání zmenšením a zvětšením (funguje i v Safari, kde canvas filter nejde)
  const m = document.createElement("canvas");
  m.width = Math.max(8, Math.round(sirka / rozmaz)); m.height = Math.max(8, Math.round(vyska / rozmaz));
  const mx = m.getContext("2d");
  const iw = foto.naturalWidth, ih = foto.naturalHeight, k = Math.max(m.width / iw, m.height / ih) * 1.08;
  mx.drawImage(foto, (m.width - iw * k) / 2, (m.height - ih * k) * 0.35, iw * k, ih * k);
  const c = document.createElement("canvas"); c.width = sirka; c.height = vyska;
  const x = c.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  x.drawImage(m, 0, 0, sirka, vyska);
  return c;
}
function vytvorPozadi(h, svetle) {
  const c = document.createElement("canvas"); c.width = W; c.height = h;
  const ctx = c.getContext("2d");
  const { bg, akc } = paleta();
  const styl = st.pozadi || "arena";
  const g = ctx.createRadialGradient(W * 0.5, h * 0.38, 40, W * 0.5, h * 0.5, h * 0.9);
  if (svetle) { g.addColorStop(0, "#ffffff"); g.addColorStop(0.6, "#eef0f4"); g.addColorStop(1, "#cfd4dc"); }
  else { g.addColorStop(0, svetlejsi(bg, 0.25)); g.addColorStop(0.5, bg); g.addColorStop(1, tmavsi(bg, 0.75)); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
  // 1) aréna z fotky
  if (foto && styl === "arena") {
    const rf = rozmazanaFotka(W, h, 16);
    ctx.save();
    if (svetle) { ctx.globalAlpha = 0.35; ctx.globalCompositeOperation = "luminosity"; ctx.drawImage(rf, 0, 0); ctx.globalAlpha = 0.55; ctx.globalCompositeOperation = "screen"; ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, h); }
    else {
      ctx.globalAlpha = 0.85; ctx.globalCompositeOperation = "luminosity"; ctx.drawImage(rf, 0, 0);   // jas z fotky, barva z týmu
      ctx.globalAlpha = 0.55; ctx.globalCompositeOperation = "color"; ctx.fillStyle = bg; ctx.fillRect(0, 0, W, h);
      ctx.globalAlpha = 0.35; ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = bg; ctx.fillRect(0, 0, W, h);
    }
    ctx.restore();
  }
  // 2) typografická textura – opakované obrysové příjmení šikmo přes pozadí
  const prijmeni = (st.data.prijmeni || st.jmeno || "").toUpperCase();
  if (prijmeni && styl !== "cista") {
    ctx.save();
    ctx.translate(W / 2, h / 2); ctx.rotate(-0.16);
    const v = Math.round(h * 0.13);
    ctx.font = `${v}px ${P_CISLO}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.lineWidth = 2; ctx.strokeStyle = svetle ? "rgba(0,0,0,0.07)" : `rgba(255,255,255,${styl === "textura" ? 0.11 : 0.06})`;
    const slovo = `${prijmeni}  `, sw = ctx.measureText(slovo).width;
    for (let r = -6; r <= 6; r++) {
      const posun = (r % 2) * sw * 0.5;
      for (let x0 = -W * 1.2 - posun; x0 < W * 1.2; x0 += sw) ctx.strokeText(slovo, x0, r * v * 1.02);
    }
    ctx.restore();
  }
  // 3) rastr teček (halftone) v rohu – akcentní barva, směrem ke středu mizí
  if (!svetle && styl !== "cista") {
    ctx.save(); ctx.fillStyle = hex(akc, styl === "textura" ? 0.3 : 0.2);
    const krok = 26;
    for (let y = 0; y < h * 0.45; y += krok) for (let x = W * 0.45; x < W + krok; x += krok) {
      const t = Math.min(1, Math.hypot((W - x) / W, y / (h * 0.45)));
      const r = (1 - t) * krok * 0.42;
      if (r > 0.6) { ctx.beginPath(); ctx.arc(x + ((y / krok) % 2) * krok / 2, y, r, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }
  // 4) světelné paprsky z místa za hráčem
  if (!svetle) {
    ctx.save(); ctx.globalCompositeOperation = "screen";
    const sx = W * 0.5, sy = h * 0.34;
    for (let i = 0; i < 14; i++) {
      const u = -Math.PI / 2 + (i - 6.5) * 0.2 + ((i * 37) % 7) * 0.012;
      const del = h * 1.1, sirka = 0.035 + ((i * 13) % 5) * 0.01;
      const pg = ctx.createRadialGradient(sx, sy, 0, sx, sy, del);
      pg.addColorStop(0, "rgba(255,255,255,0.10)"); pg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(u - sirka) * del, sy + Math.sin(u - sirka) * del);
      ctx.lineTo(sx + Math.cos(u + sirka) * del, sy + Math.sin(u + sirka) * del);
      ctx.closePath(); ctx.fill();
    }
    // světlo za hráčem
    const sv = ctx.createRadialGradient(W * 0.5, h * 0.42, 10, W * 0.5, h * 0.42, W * 0.62);
    sv.addColorStop(0, hex(akc, 0.22)); sv.addColorStop(0.5, "rgba(255,255,255,0.06)"); sv.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sv; ctx.fillRect(0, 0, W, h);
    ctx.restore();
  }
  // 5) bokeh
  if (!svetle) {
    let sem = 7;
    const rnd = () => { sem = (sem * 16807) % 2147483647; return sem / 2147483647; };
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 16; i++) {
      const bx = rnd() * W, by = rnd() * h * 0.7, r = 18 + rnd() * 70;
      const gb = ctx.createRadialGradient(bx, by, 0, bx, by, r);
      gb.addColorStop(0, hex(akc, 0.08 + rnd() * 0.08)); gb.addColorStop(1, hex(akc, 0));
      ctx.fillStyle = gb; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // 6) šikmé akcentní pásy
  if (!svetle) {
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (const [x0, sirka, a] of [[0.6, 120, 0.14], [0.76, 46, 0.2], [0.1, 70, 0.08]]) {
      ctx.save(); ctx.translate(W * x0, h * 0.5); ctx.rotate(-0.38);
      const pg = ctx.createLinearGradient(0, -h * 0.8, 0, h * 0.8);
      pg.addColorStop(0, hex(akc, 0)); pg.addColorStop(0.5, hex(akc, a)); pg.addColorStop(1, hex(akc, 0));
      ctx.fillStyle = pg; ctx.fillRect(-sirka / 2, -h * 0.8, sirka, h * 1.6); ctx.restore();
    }
    ctx.restore();
  }
  // 7) vinětace + tmavší spodek (pro texty)
  if (!svetle) {
    const vg = ctx.createRadialGradient(W / 2, h * 0.45, h * 0.3, W / 2, h / 2, h * 0.85);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.6)");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, h);
    const dg = ctx.createLinearGradient(0, h * 0.62, 0, h);
    dg.addColorStop(0, "rgba(0,0,0,0)"); dg.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = dg; ctx.fillRect(0, h * 0.62, W, h * 0.38);
  }
  return c;
}
function pozadiTym(ctx, h, { svetle = false } = {}) {
  // bez výřezu je pozadím celá fotka (texty se pak kreslí přes ni, nic je nepřekryje)
  if (!svetle && foto && !maVyrez()) { fotkaPresCelou(ctx, h); return; }
  const klic = [st.fotoId, st.barva, st.barva2, h, svetle, st.pozadi || "arena", st.data.prijmeni, foto ? foto.naturalWidth : 0].join("|");
  if (bgCache.klic !== klic) { bgCache.c = vytvorPozadi(h, svetle); bgCache.klic = klic; }
  ctx.drawImage(bgCache.c, 0, 0);
}
// Detaily jako na profi grafikách: svislý text u pravého okraje a rohové linky.
function detaily(ctx, h, svetle = false) {
  const barva = svetle ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.55)";
  ctx.save();
  ctx.strokeStyle = barva; ctx.lineWidth = 3;
  const m = 30, l = 46;
  ctx.beginPath();
  ctx.moveTo(W - m - l, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + l);
  ctx.moveTo(m, h - m - l); ctx.lineTo(m, h - m); ctx.lineTo(m + l, h - m);
  ctx.stroke();
  const text = ["DENÍK HOKEJE", st.data.nahore, st.data.roky].filter(Boolean).join("  •  ").toUpperCase();
  ctx.translate(W - 18, h * 0.5); ctx.rotate(Math.PI / 2);
  ctx.font = `700 17px ${P_STITEK}`; ctx.letterSpacing = "6px"; ctx.fillStyle = barva; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 0, h * 0.7);
  ctx.letterSpacing = "0px";
  ctx.restore();
}
// Když výřez není (ještě se vyřezává / nepovedl se): fotka přes celou plochu, barevně sladěná s týmem.
function fotkaPresCelou(ctx, h) {
  kresliFoto(ctx, 0, 0, W, h, st.cb);
  const { bg } = paleta();
  ctx.save();
  ctx.globalAlpha = 0.28; ctx.globalCompositeOperation = "color"; ctx.fillStyle = bg; ctx.fillRect(0, 0, W, h);
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  const t = ctx.createLinearGradient(0, 0, 0, h * 0.4);
  t.addColorStop(0, hex(tmavsi(bg, 0.5), 0.85)); t.addColorStop(1, hex(tmavsi(bg, 0.5), 0));
  ctx.fillStyle = t; ctx.fillRect(0, 0, W, h * 0.4);
  const b = ctx.createLinearGradient(0, h * 0.5, 0, h);
  b.addColorStop(0, "rgba(0,0,0,0)"); b.addColorStop(1, "rgba(0,0,0,0.85)");
  ctx.fillStyle = b; ctx.fillRect(0, h * 0.5, W, h * 0.5);
  ctx.restore();
}

// ------------------------------------------------ rozložení bez překrývání --
// Obrys hráče (průhlednost výřezu) se zmenší na malou masku. Texty se pak umisťují tam, kde hráč není,
// případně se hráč zmenší. Když to jinak nejde (hráč přetažený přes text), dostane text tmavý podklad.
let obsazeno = []; // [{zdroj, box, oriznout}] – hráči vykreslení v aktuálním snímku
const maskCache = new WeakMap();
function maska(zdroj) {
  if (maskCache.has(zdroj)) return maskCache.get(zdroj);
  const mw = 160, mh = Math.max(1, Math.round((mw * zdroj.height) / zdroj.width));
  const c = document.createElement("canvas"); c.width = mw; c.height = mh;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(zdroj, 0, 0, mw, mh);
  const d = x.getImageData(0, 0, mw, mh).data, a = new Uint8Array(mw * mh);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  const m = { mw, mh, a };
  maskCache.set(zdroj, m);
  return m;
}
// podíl obdélníku r, který zakrývá některý z hráčů
function prekryvS(seznam, r) {
  if (!r || r.w <= 0 || r.h <= 0) return 0;
  let zasah = 0, n = 0;
  const NX = 18, NY = 8;
  for (let iy = 0; iy < NY; iy++) for (let ix = 0; ix < NX; ix++) {
    const px = r.x + ((ix + 0.5) * r.w) / NX, py = r.y + ((iy + 0.5) * r.h) / NY;
    n++;
    for (const o of seznam) {
      if (o.oriznout && py > o.oriznout) continue;
      const b = o.box;
      if (px < b.x || px >= b.x + b.w || py < b.y || py >= b.y + b.h) continue;
      const m = maska(o.zdroj);
      if (m.a[(((py - b.y) / b.h) * m.mh | 0) * m.mw + (((px - b.x) / b.w) * m.mw | 0)] > 70) { zasah++; break; }
    }
  }
  return zasah / n;
}
const prekryv = (r) => prekryvS(obsazeno, r);
function boxVyrezu(h, zdroj, { stredX = 0.5, spodek = 0, vyska = 0.8, hlavni = true, odShora = null } = {}) {
  const kamera = anim == null ? 1 : 1 + 0.05 * Math.min(1, anim / DELKA_ANIM);
  const zoom = hlavni ? (st.foto.zoom || 1) : 1;
  // celá postava (vysoký výřez) → zvětšit a nechat spodek (kolena, brusle) přečnívat pod plátno
  const kadr = hlavni && odShora == null && zdroj.height / zdroj.width >= 1.2 ? 0.8 : 1;
  let vh = (h * vyska * zoom * kamera) / kadr, vw = vh * (zdroj.width / zdroj.height);
  // portrét do pasu (široký výřez) se nezvětšuje přes šířku plátna – jinak by z hráče zbyl jen dres
  const maxSirka = W * (zdroj.width / zdroj.height > 0.8 ? 0.98 : 1.15) * (hlavni ? (st.foto.zoom || 1) : 1);
  if (vw > maxSirka) { vw = maxSirka; vh = vw * (zdroj.height / zdroj.width); }
  // hlava nesmí být uříznutá nahoře (pokud ji uživatel sám nepřetáhne / nepřiblíží)
  const horniOkraj = h * 0.04;
  if (odShora == null && h - vh * kadr - h * spodek < horniOkraj && zoom <= 1.001) {
    vh = (h - h * spodek - horniOkraj) / kadr; vw = vh * (zdroj.width / zdroj.height);
  }
  const x = W * stredX - vw / 2 + (hlavni ? (st.foto.x || 0) * W * 0.35 : 0);
  const y = (odShora != null ? h * odShora : h - vh * kadr - h * spodek) + (hlavni ? (st.foto.y || 0) * h * 0.25 : 0);
  return { x, y, w: vw, h: vh };
}
// největší výška hráče (podíl plátna), při které nezakryje texty víc než o toleranci
function vyskaBezPrekryvu(h, zdroj, volby, obdelniky, max, min = 0.5, tolerance = 0.03) {
  if (!obdelniky.length) return max;
  for (let v = max; v >= min; v -= 0.02) {
    const box = boxVyrezu(h, zdroj, { ...volby, vyska: v });
    if (obdelniky.every((r) => prekryvS([{ zdroj, box, oriznout: volby.oriznout }], r) <= tolerance)) return v;
  }
  return min;
}
// měkký tmavý podklad pod text, který leží přes hráče
function podklad(ctx, r, sila = 0.6) {
  ctx.save();
  const POSUN = 20000;
  ctx.fillStyle = "#000"; ctx.shadowColor = `rgba(0,0,0,${Math.min(0.95, sila + 0.25)})`; ctx.shadowBlur = 60; ctx.shadowOffsetX = POSUN;
  ctx.beginPath(); ctx.roundRect(r.x - 20 - POSUN, r.y - 14, r.w + 40, r.h + 28, 30); ctx.fill();
  ctx.restore();
}

// Vyříznutý hráč se stínem (a září). Poloha z boxVyrezu; zapíše se do „obsazeno“.
function kresliVyrez(ctx, h, zdroj, { stredX = 0.5, spodek = 0, vyska = 0.8, hlavni = true, alfa = 1, oriznout = null, odShora = null, zare = null } = {}) {
  const { x, y, w: vw, h: vh } = boxVyrezu(h, zdroj, { stredX, spodek, vyska, hlavni, odShora });
  ctx.save();
  ctx.globalAlpha = alfa;
  if (oriznout) { ctx.beginPath(); ctx.rect(0, 0, W, oriznout); ctx.clip(); }
  // záře za hráčem v akcentní barvě (rim light jako na grafikách NHL)
  const barvaZare = zare ?? (hlavni && st.zare !== false ? akcent2() : null);
  if (barvaZare) {
    ctx.save();
    ctx.globalAlpha = alfa * 0.75;
    ctx.shadowColor = barvaZare; ctx.shadowBlur = Math.max(30, vw * 0.07);
    ctx.drawImage(silueta(zdroj, barvaZare), x, y, vw, vh);
    ctx.drawImage(silueta(zdroj, barvaZare), x, y, vw, vh);
    ctx.restore();
  }
  ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 45; ctx.shadowOffsetY = 16;
  ctx.filter = st.cb ? "grayscale(1) contrast(1.1)" : "contrast(1.07) saturate(1.08)";
  ctx.drawImage(zdroj, x, y, vw, vh);
  ctx.restore();
  const box = { x, y, w: vw, h: vh };
  obsazeno.push({ zdroj, box, oriznout });
  return box;
}
// hlavní a druhý hráč; bez výřezu aspoň fotka
function hraci(ctx, h, hlavniBox, druhyBox) {
  if (vyrez2 && druhyBox) kresliVyrez(ctx, h, vyrez2, { ...druhyBox, hlavni: false });
  if (maVyrez()) return kresliVyrez(ctx, h, vyrez, hlavniBox);
  return null; // fotka už je v pozadí (pozadiTym)
}

// Obří číslo s kovovou / akcentní výplní, vrací spodní hranu.
function obriCislo(ctx, text, { y, maxV, sirka, x = W / 2, zarovnani = "center" }) {
  let v = vejdeSe(ctx, text, (q) => `${q}px ${P_CISLO}`, maxV, sirka, 80);
  ctx.font = `${v}px ${P_CISLO}`; ctx.textAlign = zarovnani; ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(text);
  const asc = m.actualBoundingBoxAscent || v * 0.8;
  const zaklad = y + asc;
  const a2 = akcent2();
  const g = ctx.createLinearGradient(0, y, 0, zaklad);
  if (a2.toLowerCase() === "#ffffff") { g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, "#e9ecf1"); g.addColorStop(1, "#aab2bd"); }
  else { g.addColorStop(0, svetlejsi(a2, 0.35)); g.addColorStop(0.5, a2); g.addColorStop(1, tmavsi(a2, 0.25)); }
  ctx.save();
  ctx.globalAlpha = vidim(0.1, 0.7);
  // plastická hloubka: tmavé vrstvy posunuté dolů vpravo
  const hloubka = Math.max(6, Math.round(v * 0.03));
  ctx.fillStyle = tmavsi(paleta().bg, 0.6);
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 34; ctx.shadowOffsetY = 12;
  ctx.fillText(text, x + hloubka, zaklad + hloubka);
  ctx.shadowColor = "transparent";
  for (let i = hloubka - 1; i > 0; i--) ctx.fillText(text, x + i, zaklad + i);
  ctx.fillStyle = g; ctx.fillText(text, x, zaklad);
  // jemná světlá hrana nahoře
  ctx.lineWidth = Math.max(2, v * 0.006); ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.strokeText(text, x, zaklad);
  ctx.shadowColor = "transparent";
  // jemné vodorovné linky přes číslo (textura jako na grafikách NHL)
  ctx.globalCompositeOperation = "source-atop";
  ctx.restore();
  return zaklad;
}

// malý řádek s mezerami mezi písmeny a čárkami po stranách
function stitekSCarami(ctx, text, y, barva = "rgba(255,255,255,0.92)", vel = 30) {
  if (!text) return;
  ctx.save(); ctx.globalAlpha = vidim(0.3);
  ctx.font = `700 ${vel}px ${P_STITEK}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = barva;
  ctx.letterSpacing = `${Math.round(vel * 0.28)}px`;
  const w = Math.min(W - 200, ctx.measureText(text).width);
  ctx.fillText(text, W / 2, y, W - 200);
  ctx.letterSpacing = "0px";
  ctx.fillRect(W / 2 - w / 2 - 70, y - 1.5, 46, 3); ctx.fillRect(W / 2 + w / 2 + 24, y - 1.5, 46, 3);
  ctx.restore();
}
function spodniRadek(ctx, h, text, barva = "rgba(255,255,255,0.92)") {
  if (!text) return;
  const g = ctx.createLinearGradient(0, h * 0.8, 0, h);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.6)");
  ctx.fillStyle = g; ctx.fillRect(0, h * 0.8, W, h * 0.2);
  ctx.save(); ctx.globalAlpha = vidim(1.4);
  ctx.font = `700 30px ${P_STITEK}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = barva;
  ctx.letterSpacing = "4px";
  const radky = zalom(ctx, text.toUpperCase(), W - 160).slice(0, 2);
  const yP = h - (h > 1500 ? 120 : 58);
  const sirka = Math.max(...radky.map((r) => ctx.measureText(r).width));
  const r0 = { x: W / 2 - sirka / 2, y: yP - (radky.length - 1) * 42 - 26, w: sirka, h: (radky.length - 1) * 42 + 32 };
  if (prekryv(r0) > 0.04) { podklad(ctx, r0, 0.55); ctx.fillStyle = barva; }
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 10;
  radky.forEach((r, i) => ctx.fillText(r, W / 2, yP - (radky.length - 1 - i) * 42));
  ctx.letterSpacing = "0px";
  ctx.restore();
}

// 5) MILNÍK – obří číslo za hráčem (hráč smí zakrýt jen spodní část čísla), jméno nahoře,
// popis čísla tam, kde je volno (vpravo / vlevo vedle hráče), řádek dole.
function sablonaMilnik(ctx, h) {
  const d = st.data;
  pozadiTym(ctx, h);
  const nahore = [d.nahore, d.dres ? `#${d.dres}` : ""].filter(Boolean).join("  ·  ");
  stitekSCarami(ctx, nahore, h * 0.05, "rgba(255,255,255,0.7)", 24);
  stitekSCarami(ctx, cele(), h * 0.095, "#ffffff", 40);
  const cislo = formatCislo(d.cislo);
  let yCisla = h * 0.13;
  const minVrch = h * 0.095 + 20 + 24; // spodek řádku se jménem + mezera
  // číslo + popis vedle něj na jednom „řádku“ (jako „200 WINS“); popis ve dvou řádcích vpravo od čísla
  const slova = String(d.co || "").split(/\s+/).filter(Boolean);
  const radky = slova.length > 1 ? [slova.slice(0, Math.ceil(slova.length / 2)).join(" "), slova.slice(Math.ceil(slova.length / 2)).join(" ")] : slova;
  const mezera = 34, okraj = 56, sirkaVse = W - 2 * okraj;
  let vC = h * 0.36, vL = 0, sirC = 0, sirL = 0, ascC = 0;
  for (; vC >= 90; vC -= 6) {
    ctx.font = `${vC}px ${P_CISLO}`;
    const m = ctx.measureText(cislo); sirC = m.width; ascC = m.actualBoundingBoxAscent || vC * 0.8;
    if (!radky.length) { if (sirC <= sirkaVse) break; continue; }
    // popis: dva řádky dohromady ~ 62 % výšky číslic
    vL = Math.min(150, (ascC * 0.62) / (radky.length > 1 ? 1.75 : 0.85));
    ctx.font = `${vL}px ${P_CISLO}`;
    sirL = Math.max(...radky.map((r) => ctx.measureText(r).width));
    if (sirC + mezera + sirL <= sirkaVse) break;
  }
  // popis i s diakritikou (Ý, Č…) nesmí narazit do jména nad ním → posunout číslo i popis níž
  if (radky.length) {
    ctx.font = `${vL}px ${P_CISLO}`;
    const ascL = Math.max(...radky.slice(0, 1).map((r) => ctx.measureText(r).actualBoundingBoxAscent || vL * 0.8));
    const vrchL = yCisla + vL * 0.8 - ascL;
    if (vrchL < minVrch) yCisla += minVrch - vrchL;
  }
  if (yCisla < minVrch) yCisla = minVrch;
  const celkem = sirC + (radky.length ? mezera + sirL : 0);
  const xC = W / 2 - celkem / 2;
  const spodekCisla = cislo ? obriCislo(ctx, cislo, { y: yCisla, maxV: vC, sirka: W, x: xC, zarovnani: "left" }) : yCisla;
  const xL = xC + sirC + mezera;
  const hlavni = { stredX: 0.5, spodek: 0.0, hlavni: true };
  // hráč nesmí zakrýt horní polovinu čísla ani popis
  const popisObd = radky.length ? { x: xL, y: yCisla, w: sirL, h: ascC * 0.75 } : null;
  if (maVyrez()) {
    const vrch = { x: xC, y: yCisla, w: sirC, h: (spodekCisla - yCisla) * 0.5 };
    hlavni.vyska = vyskaBezPrekryvu(h, vyrez, hlavni, [vrch, popisObd].filter(Boolean), 0.8, 0.6, 0.05);
  } else hlavni.vyska = 0.78;
  hraci(ctx, h, hlavni, { stredX: 0.16, spodek: 0.04, vyska: 0.5 });
  if (radky.length) {
    ctx.save(); ctx.globalAlpha = vidim(0.5);
    ctx.font = `${vL}px ${P_CISLO}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    if (prekryv(popisObd) > 0.05) podklad(ctx, popisObd, 0.5);
    ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 16;
    const yPrvni = yCisla + vL * 0.8;
    // druhý řádek s háčky/kroužky (Ů, Č, Ž…) potřebuje víc místa
    const rozestup = /[ÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/.test(radky[1] || "") ? 1.08 : 0.98;
    radky.forEach((r, i) => { ctx.fillStyle = i === 0 ? "#ffffff" : akcent2(); ctx.fillText(r, xL, yPrvni + i * vL * rozestup); });
    ctx.restore();
  }
  spodniRadek(ctx, h, d.dole);
  kresliZrno(ctx, W, h, 0.05);
  detaily(ctx, h);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 6) REKORD – vpravo nahoře štítek, nadpis a jméno; hráč pod nimi (zmenší se, aby je nezakryl);
// druhý výřez vlevo; žebříček vlevo dole na tmavém panelu.
function sablonaRekord(ctx, h) {
  const d = st.data;
  pozadiTym(ctx, h);
  const R = W - 56;
  // 1) rozvržení textů vpravo nahoře (měření, kreslí se až po hráčích)
  const texty = [];
  let y = h * 0.075;
  if (d.stitek) { texty.push({ typ: "stitek", text: d.stitek, y }); y += 44; }
  const slova = String(d.nadpis || "").split(/\s+/).filter(Boolean);
  const radky = slova.length > 2 ? [slova.slice(0, Math.ceil(slova.length / 2)).join(" "), slova.slice(Math.ceil(slova.length / 2)).join(" ")] : slova;
  let v = 150; ctx.font = `${v}px ${P_CISLO}`;
  while (v > 60 && radky.length && Math.max(...radky.map((r) => ctx.measureText(r).width)) > W * 0.62) { v -= 4; ctx.font = `${v}px ${P_CISLO}`; }
  const sirkaNadpisu = radky.length ? Math.max(...radky.map((r) => ctx.measureText(r).width)) : 0;
  radky.forEach((r) => { y += v * 0.95; texty.push({ typ: "nadpis", text: r, y }); });
  y += 50;
  const prj = (d.prijmeni || "").toUpperCase();
  const vPr = prj ? vejdeSe(ctx, prj, (q) => `${q}px ${P_CISLO}`, 84, W * 0.5, 48) : 0;
  ctx.font = `700 28px ${P_STITEK}`;
  if (d.krestni) { texty.push({ typ: "krestni", text: d.krestni.toUpperCase(), y }); y += 16; }
  if (prj) { y += vPr * 0.86; texty.push({ typ: "prijmeni", text: prj, y }); }
  const sirkaBloku = Math.max(sirkaNadpisu, W * 0.3);
  const blok = { x: R - sirkaBloku, y: h * 0.075 - 30, w: sirkaBloku, h: y - h * 0.075 + 40 };
  // 2) žebříček vlevo dole
  const tab = String(d.tabulka || "").split("\n").map((r) => r.split("|").map((x) => x.trim())).filter((r) => r[0]).slice(0, 5);
  const L = 56, sirkaTab = 400;
  const spodekTab = h - (h > 1500 ? 140 : 70);
  const vrchTab = tab.length ? spodekTab - tab.length * 50 - 60 : spodekTab - 150;
  // 3) hráči: hlavní vpravo pod textem, druhý vlevo nad žebříčkem
  const hlavni = { stredX: 0.62, spodek: 0, hlavni: true };
  hlavni.vyska = maVyrez() ? vyskaBezPrekryvu(h, vyrez, hlavni, [blok], 0.8, 0.5, 0.03) : 0.78;
  const druhy = { stredX: 0.22, spodek: Math.max(0.02, (h - vrchTab + 30) / h), vyska: 0.4 };
  hraci(ctx, h, hlavni, druhy);
  const g = ctx.createLinearGradient(0, h * 0.6, 0, h);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.6)");
  ctx.fillStyle = g; ctx.fillRect(0, h * 0.6, W, h * 0.4);
  // 4) texty vpravo nahoře (když je přes ně hráč přetažený, dostanou podklad)
  ctx.save(); ctx.globalAlpha = vidim(0.2); ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
  if (prekryv(blok) > 0.03) podklad(ctx, blok, 0.5);
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 18;
  for (const t of texty) {
    if (t.typ === "stitek") { ctx.font = `700 30px ${P_STITEK}`; ctx.letterSpacing = "6px"; ctx.fillStyle = akcent2(); ctx.fillText(t.text, R, t.y); ctx.letterSpacing = "0px"; }
    if (t.typ === "nadpis") { ctx.font = `${v}px ${P_CISLO}`; ctx.fillStyle = "#ffffff"; ctx.fillText(t.text, R, t.y); }
    if (t.typ === "krestni") { ctx.font = `700 28px ${P_STITEK}`; ctx.letterSpacing = "4px"; ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillText(t.text, R + 4, t.y); ctx.letterSpacing = "0px"; }
    if (t.typ === "prijmeni") { ctx.font = `${vPr}px ${P_CISLO}`; ctx.fillStyle = akcent2(); ctx.fillText(t.text, R, t.y); }
  }
  ctx.restore();
  // 5) žebříček na tmavém panelu
  if (tab.length) {
    ctx.save(); ctx.globalAlpha = vidim(0.9);
    const panel = { x: L, y: vrchTab, w: sirkaTab, h: spodekTab - vrchTab + 10 };
    ctx.fillStyle = "rgba(0,0,0,0.62)"; ctx.beginPath(); ctx.roundRect(panel.x - 22, panel.y - 18, panel.w + 44, panel.h + 30, 18); ctx.fill();
    ctx.fillStyle = akcent2(); ctx.fillRect(panel.x - 22, panel.y - 18, panel.w + 44, 5);
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 24px ${P_STITEK}`; ctx.letterSpacing = "4px"; ctx.fillStyle = akcent2(); ctx.textAlign = "left";
    ctx.fillText((d.nahore || "ŽEBŘÍČEK").toUpperCase(), L, vrchTab + 26, sirkaTab); ctx.letterSpacing = "0px";
    const pr = (d.prijmeni || "").toLowerCase();
    tab.forEach(([jm, hod], i) => {
      const on = pr && jm.toLowerCase().includes(pr);
      const yy = vrchTab + 78 + i * 50;
      ctx.font = `${on ? 800 : 600} 32px ${P_UZKE}`; ctx.fillStyle = on ? "#ffffff" : "rgba(255,255,255,0.62)";
      ctx.textAlign = "left"; ctx.fillText(`${i + 1}. ${jm.toUpperCase()}`, L, yy, sirkaTab - 90);
      ctx.textAlign = "right"; ctx.fillText(hod || "", L + sirkaTab, yy);
    });
    ctx.restore();
  } else if (d.cislo) {
    ctx.save(); ctx.globalAlpha = vidim(0.9); ctx.textAlign = "left";
    const r0 = { x: L, y: spodekTab - 150, w: 420, h: 170 };
    if (prekryv(r0) > 0.03) podklad(ctx, r0, 0.55);
    ctx.font = `140px ${P_CISLO}`; ctx.fillStyle = "#ffffff"; ctx.fillText(formatCislo(d.cislo), L, spodekTab - 40);
    ctx.font = `700 30px ${P_STITEK}`; ctx.letterSpacing = "4px"; ctx.fillStyle = akcent2(); ctx.fillText(d.co || "", L, spodekTab); ctx.letterSpacing = "0px";
    ctx.restore();
  }
  kresliZrno(ctx, W, h, 0.05);
  detaily(ctx, h);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// věk z data narození (letošní narozeniny)
function vekLetos(narozen) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(narozen || "");
  return m ? new Date().getFullYear() - +m[1] : null;
}
// jsou narozeniny „teď“? (3 dny zpět až 10 dní dopředu)
function narozeninyTed(narozen) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(narozen || "");
  if (!m) return false;
  const dnes = new Date(); dnes.setHours(0, 0, 0, 0);
  for (const rok of [dnes.getFullYear() - 1, dnes.getFullYear(), dnes.getFullYear() + 1]) {
    const dny = (new Date(rok, +m[2] - 1, +m[3]) - dnes) / 864e5;
    if (dny >= -3 && dny <= 10) return true;
  }
  return false;
}
const MESICE_2 = ["ledna", "února", "března", "dubna", "května", "června", "července", "srpna", "září", "října", "listopadu", "prosince"];
const datumCesky = (narozen) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(narozen || ""); return m ? `${+m[3]}. ${MESICE_2[+m[2] - 1]} ${m[1]}` : ""; };

// 7) NAROZENINY – světlé pozadí, velký portrét + akční výřez, velké jméno vlevo dole.
// Portrét končí nad textem (plynule se rozplyne do bílé), akční výřez je vpravo vedle jména.
function sablonaNarozeniny(ctx, h) {
  const d = st.data, c = st.barva;
  pozadiTym(ctx, h, { svetle: true });
  ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = c;
  ctx.beginPath(); ctx.moveTo(W * 0.62, 0); ctx.lineTo(W, 0); ctx.lineTo(W, h * 0.42); ctx.closePath(); ctx.fill(); ctx.restore();
  // rozvržení textu odspodu (měření)
  const L = 60, barvaTextu = jas(c) > 0.62 ? (jas(st.barva2 || "#000") < 0.4 ? st.barva2 : "#111111") : c;
  const vek = vekLetos(d.narozen);
  const ted = narozeninyTed(d.narozen);
  // přání jen když narozeniny opravdu jsou (jinak portrét s datem narození)
  const kicker = ted ? (d.zemrel ? (vek ? `NEDOŽITÉ ${vek}. NAROZENINY` : "VZPOMÍNÁME") : "VŠECHNO NEJLEPŠÍ") : (d.nahore || "LEGENDA");
  const radekDole = ted ? (!d.zemrel && vek ? `K ${vek}. NAROZENINÁM` : "") : (d.narozen ? `NAROZEN ${datumCesky(d.narozen).toUpperCase()}` : (d.roky || ""));
  const pr = (d.prijmeni || "").toUpperCase(), kr = (d.krestni || "").toUpperCase();
  const v = Math.min(vejdeSe(ctx, pr, (q) => `${q}px ${P_CISLO}`, 170, W * 0.56, 60), vejdeSe(ctx, kr, (q) => `${q}px ${P_CISLO}`, 170, W * 0.56, 60));
  let y = h - (h > 1500 ? 140 : 70);
  const yVek = radekDole ? y : null;
  if (yVek) y -= 46;
  const yPr = y; y -= v * 0.95;
  const yKr = y; y -= v * 0.95 + 4;
  const yKick = y;
  const vrchTextu = yKick - 46;
  ctx.font = `${v}px ${P_CISLO}`;
  const sirkaTextu = Math.max(ctx.measureText(pr).width, ctx.measureText(kr).width, 420);
  const textObd = { x: L, y: vrchTextu, w: sirkaTextu, h: h - vrchTextu };
  // portrét: končí nad textem
  if (maVyrez()) kresliVyrez(ctx, h, vyrez, { stredX: 0.4, odShora: 0.04, vyska: 1.0, hlavni: true, oriznout: vrchTextu - 10, zare: false });
  else { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, vrchTextu - 10); ctx.clip(); kresliFoto(ctx, 0, 0, W, h * 0.7, st.cb); ctx.restore(); }
  const g = ctx.createLinearGradient(0, vrchTextu - 220, 0, vrchTextu);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,0.97)");
  ctx.fillStyle = g; ctx.fillRect(0, vrchTextu - 220, W, 220);
  ctx.fillStyle = "rgba(255,255,255,0.97)"; ctx.fillRect(0, vrchTextu - 1, W, h - vrchTextu + 1);
  // akční výřez vpravo – posune se, aby nezakryl jméno
  if (vyrez2) {
    let sx = 0.83;
    for (; sx <= 0.98; sx += 0.03) {
      const box = boxVyrezu(h, vyrez2, { stredX: sx, spodek: 0, vyska: 0.44, hlavni: false });
      if (prekryvS([{ zdroj: vyrez2, box }], textObd) <= 0.02) break;
    }
    kresliVyrez(ctx, h, vyrez2, { stredX: Math.min(sx, 0.98), spodek: 0.0, vyska: 0.44, hlavni: false });
  }
  ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = vidim(0.9);
  if (yVek) { ctx.font = `700 30px ${P_STITEK}`; ctx.fillStyle = "#333"; ctx.letterSpacing = "4px"; ctx.fillText(radekDole, L, yVek, W * 0.56); ctx.letterSpacing = "0px"; }
  ctx.globalAlpha = vidim(0.6);
  ctx.font = `${v}px ${P_CISLO}`; ctx.fillStyle = barvaTextu;
  ctx.fillText(pr, L, yPr);
  ctx.fillText(kr, L, yKr);
  ctx.globalAlpha = vidim(0.3);
  ctx.font = `700 46px ${P_STITEK}`; ctx.fillStyle = jas(c) > 0.62 ? tmavsi(c, 0.35) : c;
  ctx.fillText(kicker, L, yKick, W * 0.58);
  ctx.restore();
  logo(ctx, "cerna", { x: 46, y: 40, sirka: 110 });
}


// ======================================================= DALŠÍ ŠABLONY (kreativní, retro, minimal) ==
// Společné pomocníky: šedý / dvoubarevný výřez (bez ctx.filter – funguje i v Safari), blok jména dole.
const sedyCache = new WeakMap(), duoCache2 = new WeakMap();
function sedy(zdroj) {
  if (!zdroj) return null;
  if (sedyCache.has(zdroj)) return sedyCache.get(zdroj);
  const c = document.createElement("canvas"); c.width = zdroj.width; c.height = zdroj.height;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(zdroj, 0, 0);
  const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    let l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    l = Math.max(0, Math.min(255, (l - 128) * 1.18 + 128));
    d[i] = d[i + 1] = d[i + 2] = l;
  }
  x.putImageData(id, 0, 0);
  sedyCache.set(zdroj, c);
  return c;
}
function duoVyrez(zdroj, tmava, svetla) {
  if (!zdroj) return null;
  let m = duoCache2.get(zdroj);
  if (!m) { m = new Map(); duoCache2.set(zdroj, m); }
  const k = tmava + svetla;
  if (!m.has(k)) m.set(k, duoton(zdroj, tmava, svetla));
  return m.get(k);
}
// nejsytější barva týmu (pro neon, slunce) – zesvětlená, ať svítí
function sytaBarva() {
  const kandidati = [st.barva, st.barva2].filter((b) => /^#[0-9a-f]{6}$/i.test(b || ""));
  const syt = (h) => { const n = parseInt(h.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return (Math.max(r, g, b) - Math.min(r, g, b)) / 255; };
  kandidati.sort((a, b) => syt(b) - syt(a));
  const c = kandidati[0] || "#ffd400";
  return jas(c) < 0.35 ? svetlejsi(c, 0.35) : c;
}
// výřez nakreslený jinak (šedý, duotón, zrcadlený, průhledný) – poloha stejná jako u kresliVyrez
function vyrezJinak(ctx, h, zdroj, obraz, { stredX = 0.5, spodek = 0, vyska = 0.8, hlavni = false, odShora = null, alfa = 1, zrcadlit = false, posunX = 0, stin = true } = {}) {
  const b = boxVyrezu(h, zdroj, { stredX, spodek, vyska, hlavni, odShora });
  ctx.save();
  ctx.globalAlpha = alfa;
  if (zrcadlit) { ctx.translate(b.x + b.w / 2 + posunX, 0); ctx.scale(-1, 1); ctx.translate(-(b.x + b.w / 2), 0); }
  else ctx.translate(posunX, 0);
  if (stin) { ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14; }
  ctx.drawImage(obraz, b.x, b.y, b.w, b.h);
  ctx.restore();
  return b;
}
// blok jména dole: kicker (tým · roky), křestní jméno, velké příjmení, věta. Vrací horní hranu bloku.
function blokJmena(ctx, h, { L = 56, zarovnani = "left", spodek = null, maxV = 170, sirka = W - 112, barvaJmena = "#ffffff", barvaKicker = null, veta = true } = {}) {
  const d = st.data;
  const x = zarovnani === "center" ? W / 2 : zarovnani === "right" ? W - L : L;
  let y = spodek ?? h - (h > 1500 ? 130 : 70);
  ctx.save(); ctx.textAlign = zarovnani; ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 16;
  if (veta && d.veta) {
    ctx.font = `500 30px ${P_TEXT}`; ctx.fillStyle = "rgba(255,255,255,0.88)";
    const r = zalom(ctx, d.veta, sirka).slice(0, 2);
    ctx.globalAlpha = vidim(1.3);
    for (let i = r.length - 1; i >= 0; i--) { ctx.fillText(r[i], x, y); y -= 40; }
    y -= 14;
  }
  const pr = bezTecky(d.prijmeni).toUpperCase();
  if (pr) {
    const v = vejdeSe(ctx, pr, (q) => `${q}px ${P_CISLO}`, maxV, sirka, 60);
    ctx.font = `${v}px ${P_CISLO}`; ctx.fillStyle = barvaJmena; ctx.globalAlpha = vidim(0.6);
    ctx.fillText(pr, x, y);
    y -= (ctx.measureText(pr).actualBoundingBoxAscent || v * 0.8) + 18;
  }
  const kr = bezTecky(d.krestni).toUpperCase();
  if (kr) {
    ctx.font = `700 34px ${P_STITEK}`; ctx.letterSpacing = "8px"; ctx.fillStyle = barvaKicker || akcent2(); ctx.globalAlpha = vidim(0.4);
    ctx.fillText(kr, x, y); ctx.letterSpacing = "0px"; y -= 46;
  }
  const kick = [d.nahore, d.roky].filter(Boolean).join("  ·  ").toUpperCase();
  if (kick) {
    ctx.font = `700 22px ${P_STITEK}`; ctx.letterSpacing = "5px"; ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.globalAlpha = vidim(0.3);
    ctx.fillText(kick, x, y, sirka); ctx.letterSpacing = "0px"; y -= 30;
  }
  ctx.restore();
  return y;
}
// výška bloku jména (bez kreslení) – kvůli místu pro hráče
function vyskaBlokuJmena(ctx, { sirka = W - 112, maxV = 170, veta = true } = {}) {
  const d = st.data; let v = 0;
  if (veta && d.veta) { ctx.font = `500 30px ${P_TEXT}`; v += zalom(ctx, d.veta, sirka).slice(0, 2).length * 40 + 14; }
  const pr = bezTecky(d.prijmeni).toUpperCase();
  if (pr) { const q = vejdeSe(ctx, pr, (z) => `${z}px ${P_CISLO}`, maxV, sirka, 60); ctx.font = `${q}px ${P_CISLO}`; v += (ctx.measureText(pr).actualBoundingBoxAscent || q * 0.8) + 18; }
  if (d.krestni) v += 46;
  if (d.nahore || d.roky) v += 30;
  return v;
}
const spodekBloku = (h) => h - (h > 1500 ? 130 : 70);
function tmavyPas(ctx, h, odY, sila = 0.92) {
  const g = ctx.createLinearGradient(0, odY, 0, h);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.45, `rgba(0,0,0,${sila * 0.75})`); g.addColorStop(1, `rgba(0,0,0,${sila})`);
  ctx.fillStyle = g; ctx.fillRect(0, odY, W, h - odY);
}
// hlavní hráč nad blokem jména (smí zasahovat jen do horní části bloku)
function hracNadBlokem(ctx, h, volby, vyskaBloku, max = 0.86) {
  if (!maVyrez()) return null;
  const vrch = spodekBloku(h) - vyskaBloku;
  const obd = { x: 56, y: vrch + vyskaBloku * 0.35, w: W - 112, h: vyskaBloku * 0.65 };
  const vy = vyskaBezPrekryvu(h, vyrez, volby, [obd], max, 0.6, 0.08);
  return kresliVyrez(ctx, h, vyrez, { ...volby, vyska: vy });
}

// 9) SPLIT – šikmo rozdělené: vlevo barva týmu s velkým jménem, vpravo aréna s hráčem
function sablonaSplit(ctx, h) {
  const d = st.data, { bg, akc } = paleta();
  pozadiTym(ctx, h);
  const hrana = (y) => W * (0.52 - 0.14 * (y / h));
  ctx.save();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(hrana(0), 0); ctx.lineTo(hrana(h), h); ctx.lineTo(0, h); ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, svetlejsi(bg, 0.08)); g.addColorStop(1, tmavsi(bg, 0.45));
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();
  // akcentní pás podél šikmé hrany
  ctx.save(); ctx.strokeStyle = akc; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(hrana(0) + 10, 0); ctx.lineTo(hrana(h) + 10, h); ctx.stroke();
  ctx.lineWidth = 3; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(hrana(0) + 34, 0); ctx.lineTo(hrana(h) + 34, h); ctx.stroke();
  ctx.restore();
  if (maVyrez()) kresliVyrez(ctx, h, vyrez, { stredX: 0.68, spodek: 0, vyska: 0.9, hlavni: true });
  // jméno ve sloupci vlevo – příjmení pod sebou po písmenech skupin, aby vyplnilo levou část
  const L = 56, sirka = W * 0.36;
  const pr = bezTecky(d.prijmeni).toUpperCase(), kr = bezTecky(d.krestni).toUpperCase();
  ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 14;
  let y = h * 0.5;
  ctx.font = `700 24px ${P_STITEK}`; ctx.letterSpacing = "5px"; ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.globalAlpha = vidim(0.3);
  ctx.fillText([d.nahore, d.roky].filter(Boolean).join(" · ").toUpperCase(), L, y, sirka); ctx.letterSpacing = "0px";
  y += 70;
  ctx.font = `700 46px ${P_STITEK}`; ctx.letterSpacing = "6px"; ctx.fillStyle = akc; ctx.globalAlpha = vidim(0.4);
  ctx.fillText(kr, L, y, sirka); ctx.letterSpacing = "0px";
  const v = vejdeSe(ctx, pr, (q) => `${q}px ${P_CISLO}`, 200, sirka, 60);
  ctx.font = `${v}px ${P_CISLO}`; ctx.fillStyle = "#ffffff"; ctx.globalAlpha = vidim(0.6);
  y += v * 0.95; ctx.fillText(pr, L, y);
  if (d.veta) {
    ctx.font = `500 28px ${P_TEXT}`; ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.globalAlpha = vidim(1.2);
    zalom(ctx, d.veta, sirka).slice(0, 4).forEach((r, i) => ctx.fillText(r, L, y + 60 + i * 38));
  }
  ctx.restore();
  detaily(ctx, h);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 10) DRES – obří číslo dresu obrysem za hráčem
function sablonaDres(ctx, h) {
  const d = st.data, { akc } = paleta();
  pozadiTym(ctx, h);
  const cislo = String(d.dres || d.cislo || "").replace(/\D/g, "").slice(0, 3) || "#";
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const v = vejdeSe(ctx, cislo, (q) => `${q}px ${P_CISLO}`, h * 0.72, W * 0.96, 120);
  ctx.font = `${v}px ${P_CISLO}`;
  const asc = ctx.measureText(cislo).actualBoundingBoxAscent || v * 0.8;
  const y = h * 0.07 + asc;
  ctx.globalAlpha = vidim(0.1, 0.8);
  const g = ctx.createLinearGradient(0, h * 0.07, 0, y);
  g.addColorStop(0, hex(akc, 0.35)); g.addColorStop(1, hex(akc, 0.05));
  ctx.fillStyle = g; ctx.fillText(cislo, W / 2, y);
  ctx.lineWidth = 5; ctx.strokeStyle = hex(akc, 0.85); ctx.strokeText(cislo, W / 2, y);
  ctx.restore();
  const vb = vyskaBlokuJmena(ctx, {});
  hracNadBlokem(ctx, h, { stredX: 0.5, spodek: 0, hlavni: true }, vb, 0.86);
  tmavyPas(ctx, h, spodekBloku(h) - vb - 120);
  blokJmena(ctx, h, { zarovnani: "center", L: 56 });
  detaily(ctx, h);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 11) DUO – dva výřezy proti sobě (druhá fotka, jinak zrcadlený „stín“ hlavní)
function sablonaDuo(ctx, h) {
  const { bg, akc } = paleta();
  pozadiTym(ctx, h);
  const vb = vyskaBlokuJmena(ctx, { veta: false });
  if (maVyrez()) {
    const druhy = vyrez2 || vyrez;
    const obraz = vyrez2 ? vyrez2 : duoVyrez(vyrez, tmavsi(bg, 0.7), svetlejsi(akc, 0.2));
    vyrezJinak(ctx, h, druhy, obraz, { stredX: 0.27, spodek: 0.06, vyska: 0.72, zrcadlit: !vyrez2, alfa: vyrez2 ? 1 : 0.8 });
    hracNadBlokem(ctx, h, { stredX: 0.66, spodek: 0, hlavni: true }, vb, 0.88);
  }
  tmavyPas(ctx, h, spodekBloku(h) - vb - 140);
  blokJmena(ctx, h, { zarovnani: "center", veta: false });
  detaily(ctx, h);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 12) ECHO – pohyb: hráč se třemi ozvěnami v barvě týmu
function sablonaEcho(ctx, h) {
  const { akc } = paleta();
  pozadiTym(ctx, h);
  const vb = vyskaBlokuJmena(ctx, {});
  if (maVyrez()) {
    const ton = duoVyrez(vyrez, tmavsi(paleta().bg, 0.75), sytaBarva());
    for (let i = 3; i >= 1; i--) vyrezJinak(ctx, h, vyrez, ton, { stredX: 0.56 - i * 0.085, spodek: 0, vyska: 0.84, hlavni: true, alfa: 0.55 - i * 0.12, stin: false });
    hracNadBlokem(ctx, h, { stredX: 0.56, spodek: 0, hlavni: true }, vb, 0.86);
  }
  tmavyPas(ctx, h, spodekBloku(h) - vb - 120);
  blokJmena(ctx, h, {});
  detaily(ctx, h);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 13) NEON – tmavá scéna, hráč s neonovou září, jméno neonovým obrysem
function sablonaNeon(ctx, h) {
  const d = st.data, { akc } = paleta();
  const neon = sytaBarva(); void akc;
  ctx.fillStyle = "#05060a"; ctx.fillRect(0, 0, W, h);
  if (foto) { ctx.save(); ctx.globalAlpha = 0.22; ctx.drawImage(rozmazanaFotka(W, h, 18), 0, 0); ctx.restore(); }
  // perspektivní mřížka (podlaha)
  ctx.save(); ctx.strokeStyle = hex(neon, 0.25); ctx.lineWidth = 2;
  const hor = h * 0.62;
  for (let i = -10; i <= 10; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 18, hor); ctx.lineTo(W / 2 + i * 260, h); ctx.stroke(); }
  for (let j = 0; j < 9; j++) { const yy = hor + Math.pow(j / 8, 1.8) * (h - hor); ctx.globalAlpha = 0.3 + j * 0.05; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
  ctx.restore();
  const vb = vyskaBlokuJmena(ctx, { veta: false, maxV: 150 });
  if (maVyrez()) {
    const vo = { stredX: 0.5, spodek: 0, hlavni: true };
    const vrch = spodekBloku(h) - vb;
    const vy = vyskaBezPrekryvu(h, vyrez, vo, [{ x: 56, y: vrch + vb * 0.35, w: W - 112, h: vb * 0.65 }], 0.84, 0.6, 0.08);
    const b = boxVyrezu(h, vyrez, { ...vo, vyska: vy });
    // neonový obrys: záře kolem siluety (silueta sama je pod hráčem, takže vidět je jen záře)
    ctx.save(); ctx.shadowColor = neon; ctx.shadowBlur = 55;
    for (let i = 0; i < 3; i++) ctx.drawImage(silueta(vyrez, neon), b.x, b.y, b.w, b.h);
    ctx.restore();
    kresliVyrez(ctx, h, vyrez, { ...vo, vyska: vy, zare: "rgba(0,0,0,0)" });
  }
  tmavyPas(ctx, h, spodekBloku(h) - vb - 100, 0.85);
  // jméno: neonový obrys + svítící křestní
  const pr = bezTecky(d.prijmeni).toUpperCase();
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.globalAlpha = vidim(0.6);
  const v = vejdeSe(ctx, pr, (q) => `${q}px ${P_CISLO}`, 170, W - 112, 60);
  ctx.font = `${v}px ${P_CISLO}`;
  const y = spodekBloku(h);
  ctx.lineWidth = 5; ctx.strokeStyle = neon; ctx.shadowColor = neon; ctx.shadowBlur = 30;
  ctx.strokeText(pr, W / 2, y); ctx.strokeText(pr, W / 2, y);
  ctx.shadowBlur = 0; ctx.lineWidth = 2; ctx.strokeStyle = "#ffffff"; ctx.strokeText(pr, W / 2, y);
  const asc = ctx.measureText(pr).actualBoundingBoxAscent || v * 0.8;
  ctx.font = `700 38px ${P_STITEK}`; ctx.letterSpacing = "10px"; ctx.fillStyle = "#ffffff"; ctx.shadowColor = neon; ctx.shadowBlur = 20;
  ctx.fillText(bezTecky(d.krestni).toUpperCase(), W / 2, y - asc - 26); ctx.letterSpacing = "0px";
  ctx.restore();
  kresliZrno(ctx, W, h, 0.05);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 14) MONO – černobílá scéna, barevné je jen jméno a pruh
function sablonaMono(ctx, h) {
  const { akc, bg } = paleta();
  const barva = jas(bg) > 0.15 && jas(bg) < 0.8 ? svetlejsi(bg, 0.1) : akc;
  ctx.fillStyle = "#6f6f6f"; ctx.fillRect(0, 0, W, h);
  if (foto) { ctx.save(); ctx.globalCompositeOperation = "luminosity"; ctx.drawImage(rozmazanaFotka(W, h, 14), 0, 0); ctx.restore(); }
  const vg = ctx.createRadialGradient(W / 2, h * 0.4, h * 0.2, W / 2, h / 2, h * 0.85);
  vg.addColorStop(0, "rgba(0,0,0,0.25)"); vg.addColorStop(1, "rgba(0,0,0,0.8)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, h);
  const vb = vyskaBlokuJmena(ctx, {});
  if (maVyrez()) {
    const vrch = spodekBloku(h) - vb;
    const vy = vyskaBezPrekryvu(h, vyrez, { stredX: 0.5, spodek: 0, hlavni: true }, [{ x: 56, y: vrch + vb * 0.35, w: W - 112, h: vb * 0.65 }], 0.86, 0.6, 0.08);
    const b = vyrezJinak(ctx, h, vyrez, sedy(vyrez), { stredX: 0.5, spodek: 0, vyska: vy, hlavni: true });
    obsazeno.push({ zdroj: vyrez, box: b });
  }
  tmavyPas(ctx, h, spodekBloku(h) - vb - 120, 0.9);
  ctx.fillStyle = barva; ctx.fillRect(56, spodekBloku(h) - vb - 34, 120, 10);
  blokJmena(ctx, h, { barvaJmena: barva, barvaKicker: "#ffffff" });
  kresliZrno(ctx, W, h, 0.09);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 15) MAGAZÍN – titulní strana časopisu: velký nadpis nahoře, hlava hráče ho překrývá, titulky vlevo
function sablonaMagazin(ctx, h) {
  const d = st.data, { akc } = paleta();
  pozadiTym(ctx, h);
  const titul = "LEGENDY";
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const v = vejdeSe(ctx, titul, (q) => `${q}px ${P_CISLO}`, h * 0.2, W - 80, 80);
  ctx.font = `${v}px ${P_CISLO}`; ctx.letterSpacing = "4px";
  const asc = ctx.measureText(titul).actualBoundingBoxAscent || v * 0.8;
  ctx.fillStyle = "#ffffff"; ctx.globalAlpha = vidim(0.1);
  const yTit = Math.max(h * 0.04, LOGO_SPODEK + 18) + asc; // masthead pod logem
  ctx.fillText(titul, W / 2, yTit); ctx.letterSpacing = "0px";
  ctx.font = `700 22px ${P_STITEK}`; ctx.letterSpacing = "6px"; ctx.fillStyle = akc;
  ctx.fillText("DENÍK HOKEJE · SPECIÁL", W / 2, yTit + 40); ctx.letterSpacing = "0px";
  ctx.restore();
  if (maVyrez()) kresliVyrez(ctx, h, vyrez, { stredX: 0.6, spodek: 0, vyska: 0.84, hlavni: true });
  // titulky na obálce vlevo
  const L = 50, sirka = W * 0.36;
  let y = h * 0.42;
  const pr = bezTecky(d.prijmeni).toUpperCase(), kr = bezTecky(d.krestni).toUpperCase();
  const blok = { x: L - 10, y: y - 40, w: sirka + 20, h: h * 0.4 };
  if (prekryv(blok) > 0.08) podklad(ctx, blok, 0.45);
  ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 12;
  ctx.font = `700 30px ${P_STITEK}`; ctx.fillStyle = akc; ctx.globalAlpha = vidim(0.4); ctx.fillText(kr, L, y, sirka);
  const v2 = vejdeSe(ctx, pr, (q) => `${q}px ${P_CISLO}`, 110, sirka, 50);
  ctx.font = `${v2}px ${P_CISLO}`; ctx.fillStyle = "#ffffff"; y += v2 * 0.92; ctx.fillText(pr, L, y);
  ctx.fillStyle = akc; ctx.fillRect(L, y + 18, 70, 6);
  y += 64;
  ctx.font = `600 27px ${P_TEXT}`; ctx.fillStyle = "rgba(255,255,255,0.9)";
  for (const r of zalom(ctx, d.veta || "", sirka).slice(0, 4)) { ctx.fillText(r, L, y); y += 36; }
  y += 22;
  if (d.nahore || d.roky) { ctx.font = `700 22px ${P_STITEK}`; ctx.letterSpacing = "4px"; ctx.fillStyle = "rgba(255,255,255,0.7)"; zalom(ctx, [d.nahore, d.roky].filter(Boolean).join(" · ").toUpperCase(), sirka).slice(0, 2).forEach((r) => { ctx.fillText(r, L, y); y += 30; }); ctx.letterSpacing = "0px"; }
  ctx.restore();
  // čárový kód vpravo dole
  ctx.save(); ctx.fillStyle = "#ffffff"; ctx.fillRect(W - 230, h - 140, 170, 92);
  ctx.fillStyle = "#000"; let bx = W - 220, sem = 3;
  while (bx < W - 72) { sem = (sem * 16807) % 2147483647; const s = 2 + (sem % 4); ctx.fillRect(bx, h - 132, s, 62); bx += s + 2 + (sem % 3); }
  ctx.font = `600 13px ${P_TEXT}`; ctx.fillText("8 594 000 000 00", W - 218, h - 56);
  ctx.restore();
  kresliZrno(ctx, W, h, 0.05);
  logo(ctx, "bila", { x: 46, y: h - 110, sirka: 110 });
}

// 16) HOLO KARTA – prémiová sběratelská karta s holografickým rámem, hráč vystupuje z karty
function sablonaHolo(ctx, h) {
  const d = st.data, { bg, akc } = paleta();
  ctx.fillStyle = "#0a0b10"; ctx.fillRect(0, 0, W, h);
  const sv = ctx.createRadialGradient(W / 2, h * 0.45, 20, W / 2, h * 0.45, h * 0.7);
  sv.addColorStop(0, hex(akc, 0.22)); sv.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = sv; ctx.fillRect(0, 0, W, h);
  const kx = 110, ky = h * 0.11, kw = W - 220, kh = h * 0.78;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(kx, ky, kw, kh, 34); ctx.clip();
  if (foto) { ctx.drawImage(rozmazanaFotka(kw, kh, 14), kx, ky); ctx.globalAlpha = 0.55; ctx.globalCompositeOperation = "color"; ctx.fillStyle = bg; ctx.fillRect(kx, ky, kw, kh); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; }
  else { ctx.fillStyle = bg; ctx.fillRect(kx, ky, kw, kh); }
  // holografický odlesk
  const hol = ctx.createLinearGradient(kx, ky, kx + kw, ky + kh);
  ["#ff4ecd", "#4ee1ff", "#b3ff4e", "#ffe14e", "#ff4ecd"].forEach((c, i) => hol.addColorStop(i / 4, hex(c, 0.14)));
  ctx.fillStyle = hol; ctx.globalCompositeOperation = "overlay"; ctx.fillRect(kx, ky, kw, kh);
  ctx.restore();
  // rám
  ctx.save();
  const ram = ctx.createLinearGradient(kx, ky, kx + kw, ky + kh);
  ["#f6d365", "#fda085", "#a1c4fd", "#c2e9fb", "#d4fc79", "#f6d365"].forEach((c, i) => ram.addColorStop(i / 5, c));
  ctx.lineWidth = 14; ctx.strokeStyle = ram; ctx.beginPath(); ctx.roundRect(kx, ky, kw, kh, 34); ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.beginPath(); ctx.roundRect(kx + 22, ky + 22, kw - 44, kh - 44, 22); ctx.stroke();
  ctx.restore();
  // jmenovka dole na kartě
  const pasY = ky + kh - 190;
  // hráč – vystupuje nad horní hranu karty, spodek uříznutý jmenovkou
  if (maVyrez()) {
    const b = boxVyrezu(h, vyrez, { stredX: 0.5, spodek: 0, vyska: 0.8, hlavni: true });
    const posun = pasY + 30 - (b.y + b.h);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, pasY + 4); ctx.clip();
    ctx.translate(0, posun);
    kresliVyrez(ctx, h, vyrez, { stredX: 0.5, spodek: 0, vyska: 0.8, hlavni: true });
    ctx.restore();
    obsazeno = [];
  }
  ctx.save();
  const pg = ctx.createLinearGradient(0, pasY, 0, ky + kh);
  pg.addColorStop(0, tmavsi(bg, 0.55)); pg.addColorStop(1, tmavsi(bg, 0.8));
  ctx.beginPath(); ctx.roundRect(kx + 7, pasY, kw - 14, ky + kh - pasY - 7, [0, 0, 28, 28]); ctx.fillStyle = pg; ctx.fill();
  ctx.fillStyle = akc; ctx.fillRect(kx + 7, pasY, kw - 14, 6);
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const pr = bezTecky(d.prijmeni).toUpperCase();
  const v = vejdeSe(ctx, pr, (q) => `${q}px ${P_CISLO}`, 110, kw - 80, 50);
  ctx.font = `${v}px ${P_CISLO}`; ctx.fillStyle = "#ffffff"; ctx.fillText(pr, W / 2, pasY + 40 + v * 0.8);
  ctx.font = `700 24px ${P_STITEK}`; ctx.letterSpacing = "6px"; ctx.fillStyle = akc;
  ctx.fillText([bezTecky(d.krestni), d.nahore, d.roky].filter(Boolean).join("  ·  ").toUpperCase(), W / 2, ky + kh - 34, kw - 80); ctx.letterSpacing = "0px";
  ctx.restore();
  if (d.dres) {
    ctx.save(); ctx.beginPath(); ctx.arc(kx + 70, ky + 70, 46, 0, Math.PI * 2); ctx.fillStyle = akc; ctx.fill();
    ctx.font = `44px ${P_CISLO}`; ctx.fillStyle = jas(akc) > 0.6 ? "#111" : "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(d.dres, kx + 70, ky + 73); ctx.restore();
  }
  logo(ctx, "bila", { x: W / 2 - 55, y: h - 92, sirka: 110 });
}

// 17) KRUH – velké slunce v barvě týmu s rastrem za hráčem
function sablonaKruh(ctx, h) {
  const { akc, bg } = paleta();
  pozadiTym(ctx, h);
  const cx = W / 2, cy = h * 0.4, r = W * 0.4;
  ctx.save();
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  const sb = sytaBarva(); void akc;
  g.addColorStop(0, svetlejsi(sb, 0.15)); g.addColorStop(1, tmavsi(sb, 0.3));
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.globalAlpha = vidim(0.1, 0.8); ctx.fill();
  ctx.clip();
  ctx.fillStyle = hex(tmavsi(sb, 0.55), 0.35);
  for (let y = cy - r; y < cy + r; y += 22) for (let x = cx - r; x < cx + r; x += 22) {
    const t = (y - (cy - r)) / (2 * r), rr = 1 + t * 8;
    ctx.beginPath(); ctx.arc(x + ((y / 22) % 2) * 11, y, rr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.save(); ctx.lineWidth = 4; ctx.strokeStyle = hex("#ffffff", 0.5); ctx.beginPath(); ctx.arc(cx, cy, r + 26, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  const vb = vyskaBlokuJmena(ctx, {});
  hracNadBlokem(ctx, h, { stredX: 0.5, spodek: 0, hlavni: true }, vb, 0.86);
  tmavyPas(ctx, h, spodekBloku(h) - vb - 120);
  blokJmena(ctx, h, { zarovnani: "center" });
  detaily(ctx, h);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 18) TYPO – příjmení opakované přes celé pozadí (plné / obrys), hráč vpředu
function sablonaTypo(ctx, h) {
  const d = st.data, { bg, akc } = paleta();
  ctx.fillStyle = tmavsi(bg, 0.25); ctx.fillRect(0, 0, W, h);
  const pr = bezTecky(d.prijmeni || st.jmeno).toUpperCase() || "HOKEJ";
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const v = vejdeSe(ctx, pr, (q) => `${q}px ${P_CISLO}`, h / 6.2, W * 0.98, 60);
  ctx.font = `${v}px ${P_CISLO}`;
  const asc = ctx.measureText(pr).actualBoundingBoxAscent || v * 0.8;
  const krok = asc * 1.08;
  let i = 0;
  for (let y = asc + 10; y < h + asc; y += krok, i++) {
    if (i % 2 === 0) { ctx.fillStyle = hex(i === 2 ? akc : "#ffffff", i === 2 ? 0.95 : 0.12); ctx.fillText(pr, W / 2, y); }
    else { ctx.lineWidth = 3; ctx.strokeStyle = hex("#ffffff", 0.35); ctx.strokeText(pr, W / 2, y); }
  }
  ctx.restore();
  if (maVyrez()) kresliVyrez(ctx, h, vyrez, { stredX: 0.5, spodek: 0, vyska: 0.84, hlavni: true });
  tmavyPas(ctx, h, h * 0.72, 0.85);
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.font = `700 40px ${P_STITEK}`; ctx.letterSpacing = "10px"; ctx.fillStyle = "#ffffff"; ctx.globalAlpha = vidim(0.5);
  ctx.fillText(cele(), W / 2, spodekBloku(h) - 34, W - 100);
  ctx.font = `700 22px ${P_STITEK}`; ctx.letterSpacing = "6px"; ctx.fillStyle = akc;
  ctx.fillText([d.nahore, d.roky].filter(Boolean).join(" · ").toUpperCase(), W / 2, spodekBloku(h) + 6, W - 100); ctx.letterSpacing = "0px";
  ctx.restore();
  kresliZrno(ctx, W, h, 0.05);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 19) VHS – retro 90. léta: barevný posun, řádky obrazovky, REC a časový kód
function sablonaVhs(ctx, h) {
  const d = st.data;
  ctx.fillStyle = "#08080b"; ctx.fillRect(0, 0, W, h);
  if (foto) { ctx.save(); ctx.globalAlpha = 0.45; ctx.drawImage(rozmazanaFotka(W, h, 10), 0, 0); ctx.restore(); }
  const vb = vyskaBlokuJmena(ctx, { veta: false });
  if (maVyrez()) {
    const opt = { stredX: 0.5, spodek: 0, vyska: 0.84, hlavni: true, stin: false };
    ctx.save(); ctx.globalCompositeOperation = "screen";
    vyrezJinak(ctx, h, vyrez, silueta(vyrez, "#ff2a4d"), { ...opt, posunX: -14, alfa: 0.7 });
    vyrezJinak(ctx, h, vyrez, silueta(vyrez, "#22e6ff"), { ...opt, posunX: 14, alfa: 0.7 });
    ctx.restore();
    const b = vyrezJinak(ctx, h, vyrez, vyrez, opt);
    obsazeno.push({ zdroj: vyrez, box: b });
    // posunuté vodorovné pruhy (glitch)
    const src = document.createElement("canvas"); src.width = W; src.height = h;
    const sx = src.getContext("2d"); sx.drawImage(ctx.canvas, 0, 0);
    let sem = 11;
    for (let i = 0; i < 6; i++) {
      sem = (sem * 16807) % 2147483647; const yy = b.y + (sem % 1000) / 1000 * b.h * 0.8;
      sem = (sem * 16807) % 2147483647; const vv = 6 + (sem % 18), pos = ((sem % 40) - 20);
      ctx.drawImage(src, 0, yy, W, vv, pos, yy, W, vv);
    }
  }
  // řádky obrazovky
  ctx.save(); ctx.fillStyle = "rgba(0,0,0,0.22)";
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, W, 2);
  ctx.restore();
  tmavyPas(ctx, h, spodekBloku(h) - vb - 80, 0.85);
  // jméno s barevným posunem
  const pr = bezTecky(d.prijmeni).toUpperCase();
  ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const v = vejdeSe(ctx, pr, (q) => `${q}px ${P_CISLO}`, 170, W - 112, 60);
  ctx.font = `${v}px ${P_CISLO}`; const y = spodekBloku(h);
  ctx.globalAlpha = vidim(0.6);
  ctx.fillStyle = "#ff2a4d"; ctx.fillText(pr, 56 - 6, y);
  ctx.fillStyle = "#22e6ff"; ctx.fillText(pr, 56 + 6, y);
  ctx.fillStyle = "#ffffff"; ctx.fillText(pr, 56, y);
  const asc = ctx.measureText(pr).actualBoundingBoxAscent || v * 0.8;
  ctx.font = `700 34px ${P_STITEK}`; ctx.letterSpacing = "8px"; ctx.fillText(bezTecky(d.krestni).toUpperCase(), 56, y - asc - 24); ctx.letterSpacing = "0px";
  ctx.restore();
  // REC a časový kód
  ctx.save(); ctx.font = `700 34px "Courier New", monospace`; ctx.textBaseline = "top"; ctx.fillStyle = "#ffffff";
  ctx.fillText("PLAY ▶", LOGO_PROMO.x + LOGO_PROMO.sirka + 28, 52);
  ctx.fillStyle = "#ff2a4d"; ctx.beginPath(); ctx.arc(W - 200, 70, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff"; ctx.fillText("REC", W - 180, 52);
  const rok = (String(d.roky).match(/\d{4}/) || ["1998"])[0];
  ctx.font = `700 28px "Courier New", monospace`; ctx.fillText(`${rok}  00:${String(d.dres || "68").padStart(2, "0").slice(-2)}:19`, W - 300, 100);
  ctx.restore();
  kresliZrno(ctx, W, h, 0.12);
}

// 20) CITÁT – velké uvozovky a věta o hráči, hráč vpravo
function sablonaCitat(ctx, h) {
  const d = st.data, { akc } = paleta();
  pozadiTym(ctx, h);
  const L = 60, sirka = W * 0.5;
  const text = d.veta || d.podnadpis || d.dole || "";
  ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  let v = 76, radky = [];
  for (; v >= 44; v -= 4) { ctx.font = `${v}px ${P_CISLO}`; radky = zalom(ctx, text.toUpperCase(), sirka); if (radky.length <= 5) break; }
  const vyskaTextu = radky.length * v * 1.02;
  const y0 = h * 0.5 - vyskaTextu / 2 + 90;
  const textObd = { x: L, y: y0 - 160, w: sirka, h: vyskaTextu + 260 };
  ctx.restore();
  if (maVyrez()) {
    const vo = { stredX: 0.72, spodek: 0, hlavni: true };
    const vy = vyskaBezPrekryvu(h, vyrez, vo, [textObd], 0.9, 0.6, 0.05);
    kresliVyrez(ctx, h, vyrez, { ...vo, vyska: vy });
  }
  ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 16;
  ctx.font = `300px ${P_CISLO}`; ctx.fillStyle = akc; ctx.globalAlpha = vidim(0.2);
  ctx.fillText("“", L - 14, y0 + 112); // uvozovka nad textem, nesmí zasahovat do prvního řádku
  ctx.font = `${v}px ${P_CISLO}`; ctx.fillStyle = "#ffffff"; ctx.globalAlpha = vidim(0.5);
  radky.forEach((r, i) => ctx.fillText(r, L, y0 + v * 0.9 + i * v * 1.02));
  const yJ = y0 + v * 0.9 + (radky.length - 1) * v * 1.02 + 70;
  ctx.fillStyle = akc; ctx.fillRect(L, yJ - 22, 60, 6);
  ctx.font = `700 30px ${P_STITEK}`; ctx.letterSpacing = "6px"; ctx.fillStyle = "#ffffff"; ctx.globalAlpha = vidim(0.9);
  ctx.fillText(cele(), L + 80, yJ - 10, sirka); ctx.letterSpacing = "0px";
  ctx.font = `600 22px ${P_STITEK}`; ctx.letterSpacing = "4px"; ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText([d.nahore, d.roky].filter(Boolean).join(" · ").toUpperCase(), L + 80, yJ + 24, sirka); ctx.letterSpacing = "0px";
  ctx.restore();
  detaily(ctx, h);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

// 21) MINIMAL – čistá plocha v barvě týmu, hodně vzduchu, drobná typografie
function sablonaMinimal(ctx, h) {
  const d = st.data, { bg, akc } = paleta();
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, h);
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(255,255,255,0.06)"); g.addColorStop(1, "rgba(0,0,0,0.25)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
  if (maVyrez()) {
    const b = boxVyrezu(h, vyrez, { stredX: 0.5, spodek: 0.2, vyska: 0.62, hlavni: true });
    // měkký stín pod hráčem
    ctx.save(); const sg = ctx.createRadialGradient(W / 2, b.y + b.h, 10, W / 2, b.y + b.h, b.w * 0.5);
    sg.addColorStop(0, "rgba(0,0,0,0.35)"); sg.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = sg;
    ctx.fillRect(W / 2 - b.w * 0.6, b.y + b.h - 40, b.w * 1.2, 80); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, b.y + b.h); ctx.clip();
    kresliVyrez(ctx, h, vyrez, { stredX: 0.5, spodek: 0.2, vyska: 0.62, hlavni: true, zare: "rgba(0,0,0,0)" });
    ctx.restore();
  }
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const y = h - h * 0.11;
  ctx.font = `700 44px ${P_STITEK}`; ctx.letterSpacing = "16px"; ctx.fillStyle = "#ffffff"; ctx.globalAlpha = vidim(0.5);
  ctx.fillText(cele(), W / 2, y, W - 120);
  ctx.fillStyle = akc; ctx.fillRect(W / 2 - 30, y + 26, 60, 4);
  ctx.font = `600 20px ${P_STITEK}`; ctx.letterSpacing = "8px"; ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText([d.nahore, d.roky].filter(Boolean).join("  ·  ").toUpperCase(), W / 2, y + 70, W - 120); ctx.letterSpacing = "0px";
  ctx.restore();
  logo(ctx, "bila", { x: W / 2 - 50, y: 44, sirka: 100 });
}

// 2) PLAKÁT (nový) – retro plakát: krémový papír, slunce, hráč v tónech týmu, velké jméno dole
function sablonaPlakat(ctx, h) {
  const d = st.data, c = st.barva || "#c8102e";
  const PAPIR = "#efe6d2", TMAVA = jas(c) > 0.6 ? tmavsi(c, 0.65) : tmavsi(c, 0.35);
  ctx.fillStyle = PAPIR; ctx.fillRect(0, 0, W, h);
  // slunce s paprsky
  const cx = W / 2, cy = h * 0.42;
  ctx.save(); ctx.translate(cx, cy);
  for (let i = 0; i < 24; i++) { ctx.rotate(Math.PI / 12); ctx.fillStyle = hex(c, i % 2 ? 0.1 : 0.18); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-60, -h); ctx.lineTo(60, -h); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, W * 0.33, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); ctx.restore();
  // rám
  logoPoloha = { x: 76, y: 72, sirka: 110 }; // uvnitř rámu
  ctx.save(); ctx.strokeStyle = TMAVA; ctx.lineWidth = 6; ctx.strokeRect(34, 34, W - 68, h - 68); ctx.lineWidth = 2; ctx.strokeRect(50, 50, W - 100, h - 100); ctx.restore();
  // jméno dole (měření)
  const pr = bezTecky(d.prijmeni).toUpperCase();
  const v = vejdeSe(ctx, pr, (q) => `${q}px ${P_CISLO}`, 240, W - 140, 70);
  ctx.font = `${v}px ${P_CISLO}`;
  const asc = ctx.measureText(pr).actualBoundingBoxAscent || v * 0.8;
  const yPr = h - (h > 1500 ? 170 : 120);
  const nameTop = yPr - asc - 60;
  if (maVyrez()) {
    const vo = { stredX: 0.5, spodek: (h - nameTop - 70) / h, hlavni: true };
    const vy = (nameTop + 70 - 90) / h;
    const b = boxVyrezu(h, vyrez, { ...vo, vyska: vy });
    ctx.save(); ctx.beginPath(); ctx.rect(50, 50, W - 100, h - 100); ctx.clip();
    ctx.drawImage(duoVyrez(vyrez, TMAVA, "#f3ead8"), b.x, b.y, b.w, b.h);
    ctx.restore();
    obsazeno.push({ zdroj: vyrez, box: b });
  } else if (foto) {
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, W * 0.33, 0, Math.PI * 2); ctx.clip(); kresliFoto(ctx, cx - W * 0.33, cy - W * 0.33, W * 0.66, W * 0.66, true); ctx.restore();
  }
  // papírový spodek pod jménem (čitelnost)
  ctx.fillStyle = PAPIR; ctx.fillRect(50, nameTop + 20, W - 100, h - 50 - nameTop - 20);
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.font = `700 26px ${P_STITEK}`; ctx.letterSpacing = "8px"; ctx.fillStyle = c; ctx.globalAlpha = vidim(0.3);
  ctx.fillText([bezTecky(d.krestni), d.nahore].filter(Boolean).join("  ·  ").toUpperCase(), W / 2, nameTop + 56, W - 160); ctx.letterSpacing = "0px";
  ctx.font = `${v}px ${P_CISLO}`; ctx.fillStyle = TMAVA; ctx.globalAlpha = vidim(0.6);
  ctx.fillText(pr, W / 2, yPr);
  ctx.font = `600 24px ${P_STITEK}`; ctx.letterSpacing = "6px"; ctx.fillStyle = TMAVA;
  ctx.fillText([d.roky, "DENÍK HOKEJE"].filter(Boolean).join("  ·  ").toUpperCase(), W / 2, yPr + 48); ctx.letterSpacing = "0px";
  ctx.restore();
  kresliZrno(ctx, W, h, 0.14);
}

// 8) TITULEK (nový) – velký hráč, obří dvouřádkový nápis přes celou šířku dole

// ---- „Přes text“ (styl HF): obří úzký nápis jména, vyříznutý hráč PŘES něj (hlava/ruka vystupuje před písmo),
// dole titulek v úzkém písmu, první (nebo *označené*) slovo v akcentní barvě. Pozadí = tlumená černobílá fotka.
const P_HF = '"Anton", "Oswald", Impact, sans-serif';
function radekNaSirku(ctx, text, max, min, sirka) {
  let v = max; ctx.font = `${v}px ${P_HF}`;
  while (v > min && ctx.measureText(text).width > sirka) { v -= 3; ctx.font = `${v}px ${P_HF}`; }
  return v;
}
function sablonaPresText(ctx, h) {
  const d = st.data, { akc } = paleta();
  const oranzova = akc === "#ffffff" ? "#ff9f1a" : akc;
  // pozadí: fotka černobíle, ztmavená
  kresliFoto(ctx, 0, 0, W, h, true);
  ctx.fillStyle = "rgba(8,8,10,0.6)"; ctx.fillRect(0, 0, W, h);
  const vg = ctx.createRadialGradient(W / 2, h * 0.45, h * 0.2, W / 2, h * 0.5, h * 0.8);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.6)"); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, h);
  // 1) jméno nahoře přes celou šířku – kreslí se PŘED hráčem, takže hlava/ruka jde přes písmo
  const jmeno = String(cele() || "").toUpperCase();
  const vJ = radekNaSirku(ctx, jmeno, 260, 90, W - 90);
  const yJ = LOGO_SPODEK + 22 + vJ * 0.74;
  ctx.save(); ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.globalAlpha = vidim(0.2);
  ctx.font = `${vJ}px ${P_HF}`; ctx.fillText(jmeno, W / 2, yJ);
  ctx.restore();
  // 2) hráč: hlava zasahuje do spodní poloviny jména
  if (maVyrez()) kresliVyrez(ctx, h, vyrez, { stredX: 0.5, odShora: (yJ - vJ * 0.45) / h, vyska: 1.0, hlavni: true });
  // 3) fakt dole: každý řádek přes šířku, *slovo* (jinak první) oranžově
  const zdroj = String(d.nadpisFakt || d.nadpisTitulek || d.nadpis || "").toUpperCase().trim();
  const slova = zdroj.split(/\s+/).filter(Boolean);
  const radky = [];
  // 1–2 slova = 1 řádek, do 5 slov 2 řádky, delší fakt 3 řádky (ať se písmo nezmenšuje pod čitelnost ani nevyjede ven)
  const nR = slova.length <= 2 ? 1 : slova.length <= 5 ? 2 : 3;
  for (let i = 0, k = 0; i < nR; i++) { const dalsi = Math.round(slova.length * (i + 1) / nR); radky.push(slova.slice(k, dalsi).join(" ")); k = dalsi; }
  const cisty = (t) => t.replace(/\*/g, "");
  const vel = radky.map((r) => radekNaSirku(ctx, cisty(r), 170, 70, W - 100));
  const vys = vel.reduce((a, v) => a + v * 0.92, 0);
  let y = h - (h > 1500 ? 180 : 70) - vys + vel[0] * 0.92;
  tmavyPas(ctx, h, y - vel[0] * 1.6, 0.92);
  const oznaceno = /\*/.test(zdroj);
  ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.globalAlpha = vidim(0.5);
  ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 22;
  radky.forEach((r, i) => {
    ctx.font = `${vel[i]}px ${P_HF}`;
    const kusy = r.split(/\s+/);
    let x = W / 2 - ctx.measureText(cisty(r)).width / 2;
    kusy.forEach((k, j) => {
      const t = cisty(k) + (j < kusy.length - 1 ? " " : "");
      ctx.fillStyle = (oznaceno ? /\*/.test(k) : i === 0 && j === 0) ? oranzova : "#ffffff";
      ctx.fillText(t, x, y); x += ctx.measureText(t).width;
    });
    y += (vel[i + 1] || vel[i]) * 0.92;
  });
  ctx.restore();
  detaily(ctx, h);
}

// Text pro Zvýrazňovač: vždy něco zvýraznit – z AI zprávy, jinak z milníku / rekordu / faktu / titulku
function zpravaZvyraznovace() {
  const d = st.data, jm = [bezTecky(d.krestni), bezTecky(d.prijmeni)].filter(Boolean).join(" ") || st.jmeno || "";
  const male = (t) => String(t || "").trim();
  let uvod = male(d.zpravaUvod), hlavni = male(d.zpravaHlavni).replace(/\*/g, "");
  if (!hlavni) {
    if (d.cislo && d.co) { hlavni = `${d.cislo} ${d.co}`; uvod = uvod || (d.dole ? `${jm}: ${male(d.dole).replace(/\.$/, "")}.` : `${jm} má na kontě`); }
    else if (d.nadpisFakt) { hlavni = d.nadpisFakt; uvod = uvod || jm; }
    else if (d.nadpis) { hlavni = d.nadpis; uvod = uvod || [d.stitek, jm].filter(Boolean).join(" · "); }
    else if (d.nadpisTitulek) { hlavni = d.nadpisTitulek; uvod = uvod || d.podnadpis || jm; }
    else { hlavni = jm; uvod = uvod || ""; }
  }
  if (!uvod) uvod = male(d.veta);
  return { uvod, hlavni };
}

// Zvýrazňovač bez AI zprávy (např. grafika dělaná pro jinou šablonu) → AI ji dopíše podle zadání / příležitosti
let doplnujiZpravu = false;
async function doplnZpravu() {
  const d = st.data;
  if (doplnujiZpravu || d.zpravaHlavni || !(d.krestni || d.prijmeni) || !AI()?.maKlic()) return;
  doplnujiZpravu = true;
  try {
    const r = await AI().gemini({
      system: `Jsi editor hokejového IG účtu. Píšeš krátké texty na grafiku česky, normálním pravopisem, bez emoji a bez klišé. Odpovídáš JSON.
Hlavní text grafiky je hook:
${window.DHAI?.HOOKY || ""}`,
      zadani: `Grafika o hráči ${[d.krestni, d.prijmeni].join(" ")} (${d.tym || ""}).
Podklady (ber fakta JEN odsud, nic si nevymýšlej):
- milník: ${[d.cislo, d.co, d.dole].filter(Boolean).join(" ") || "—"}
- rekord: ${[d.stitek, d.nadpis].filter(Boolean).join(" ") || "—"}
- fakt: ${d.nadpisFakt || "—"}
- titulek: ${[d.nadpisTitulek, d.podnadpis].filter(Boolean).join(" – ") || "—"}
- věta: ${d.veta || "—"}
- popisek: ${String(d.popisek || "").slice(0, 900)}
${st.odkazy ? `- zadání / odkazy od redaktora: ${st.odkazy}` : ""}
Napiš text na spodek grafiky: „uvod“ = krátká bílá věta, která uvede téma (max 10 slov), „hlavni“ = to nejdůležitější, co se zvýrazní červeně – konkrétní fakt s číslem nebo superlativem, 3–8 slov.`,
      schema: { type: "object", properties: { uvod: { type: "string" }, hlavni: { type: "string" } }, required: ["uvod", "hlavni"] },
      teplota: 0.4,
    });
    if (r?.hlavni && !st.data.zpravaHlavni) { st.data.zpravaUvod = st.data.zpravaUvod || r.uvod || ""; st.data.zpravaHlavni = r.hlavni; uloz(); vykresliFormular(); vykresli(); }
  } catch (e) { console.warn("Zvýrazňovač – zpráva:", e?.message); } finally { doplnujiZpravu = false; }
}

function sablonaZvyraznovac(ctx, h) {
  const d = st.data;
  kresliFoto(ctx, 0, 0, W, h, true);
  const g = ctx.createLinearGradient(0, h * 0.35, 0, h);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.55, "rgba(0,0,0,0.55)"); g.addColorStop(1, "rgba(0,0,0,0.88)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
  const cervena = (st.barva && jas(st.barva) < 0.6 && /^#/.test(st.barva)) ? st.barva : "#d7141a";
  // úvodní věta (bílá) + zvýrazněná hlavní zpráva (v bloku)
  const { uvod, hlavni } = zpravaZvyraznovace();
  // VERZÁLKY (z AI) → věta; jména hráče zůstanou s velkým písmenem
  const jmena = String(cele() || "").split(/\s+/).filter(Boolean);
  const text = /\p{Ll}/u.test(hlavni) ? hlavni : hlavni.toLowerCase().replace(/^\p{Ll}/u, (c) => c.toUpperCase())
    .split(" ").map((w, i) => { const cist = w.replace(/[.,!?]/g, ""); const puv = hlavni.split(/\s+/)[i] || ""; if (/^(NHL|KHL|AHL|MS|OH|ZOH|IIHF|ČR|USA|SSSR|HC|HK)$/i.test(cist)) return puv; return jmena.find((j) => j.toLowerCase() === cist) ? w.charAt(0).toUpperCase() + w.slice(1) : w; }).join(" ");
  const L = 70, sirka = W - 2 * L;
  let v = 92;
  ctx.textAlign = "left";
  const zalom = (t, vel) => { ctx.font = `800 ${vel}px "Montserrat", ${P_TEXT}`; const slova = t.split(/\s+/).filter(Boolean), r = []; let akt = ""; for (const s2 of slova) { const zk = akt ? `${akt} ${s2}` : s2; if (ctx.measureText(zk).width > sirka - 30 && akt) { r.push(akt); akt = s2; } else akt = zk; } if (akt) r.push(akt); return r; };
  let rU, rH;
  for (; v >= 52; v -= 4) { rU = uvod ? zalom(uvod, v) : []; rH = zalom(text, v); if (rU.length + rH.length <= 6) break; }
  const lh = v * 1.12;
  const dole = h - (h > 1500 ? 200 : 120);
  let y = dole - (rU.length + rH.length - 1) * lh;
  ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.font = `800 ${v}px "Montserrat", ${P_TEXT}`;
  ctx.globalAlpha = vidim(0.3);
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 16;
  for (const r of rU) { ctx.fillStyle = "#fff"; ctx.fillText(r, L, y); y += lh; }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = vidim(0.55);
  for (const r of rH) {
    const w = ctx.measureText(r).width;
    ctx.fillStyle = cervena; ctx.fillRect(L - 18, y - v * 0.86, w + 36, v * 1.12);
    ctx.fillStyle = "#fff"; ctx.fillText(r, L, y); y += lh;
  }
  ctx.restore();
  logo(ctx, "bila", { x: W - 170, y: h - 110, sirka: 120 });
}

function sablonaTitulek(ctx, h) {
  const d = st.data, { akc } = paleta();
  pozadiTym(ctx, h);
  const slova = String(d.nadpisTitulek || d.nadpis || cele()).split(/\s+/).filter(Boolean);
  const pul = Math.ceil(slova.length / 2);
  const radky = slova.length > 1 ? [slova.slice(0, pul).join(" "), slova.slice(pul).join(" ")] : slova;
  let v = 240; ctx.font = `${v}px ${P_CISLO}`;
  while (v > 90 && Math.max(...radky.map((r) => ctx.measureText(r).width)) > W - 112) { v -= 4; ctx.font = `${v}px ${P_CISLO}`; }
  const pod = d.podnadpis || d.veta;
  const yPosl = h - (h > 1500 ? 150 : 96) - (pod ? 46 : 0);
  const yPrvni = yPosl - (radky.length - 1) * v * 0.9;
  ctx.font = `${v}px ${P_CISLO}`;
  const vrch = yPrvni - Math.max(v * 0.82, ctx.measureText(radky[0] || "").actualBoundingBoxAscent || 0);
  if (maVyrez()) {
    // hráč velký; nápis smí zakrýt jen spodek (brusle/kolena)
    const vo = { stredX: 0.5, spodek: 0, hlavni: true };
    const vy = vyskaBezPrekryvu(h, vyrez, vo, [{ x: 56, y: vrch, w: W - 112, h: v * 0.35 }], 0.94, 0.78, 0.22);
    kresliVyrez(ctx, h, vyrez, { ...vo, vyska: vy });
  }
  tmavyPas(ctx, h, vrch - 220, 0.95);
  ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 20;
  ctx.font = `700 26px ${P_STITEK}`; ctx.letterSpacing = "8px"; ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.globalAlpha = vidim(0.3);
  ctx.fillText([cele(), d.nahore].filter(Boolean).join("  ·  "), 56, vrch - 30, W - 112); ctx.letterSpacing = "0px";
  ctx.font = `${v}px ${P_CISLO}`; ctx.globalAlpha = vidim(0.5);
  radky.forEach((r, i) => { ctx.fillStyle = i === radky.length - 1 && radky.length > 1 ? akc : "#ffffff"; ctx.fillText(r, 50, yPrvni + i * v * 0.9); });
  if (pod) { ctx.font = `600 28px ${P_TEXT}`; ctx.fillStyle = "rgba(255,255,255,0.88)"; ctx.globalAlpha = vidim(1.1); ctx.fillText(pod, 56, yPosl + 52, W - 112); }
  ctx.restore();
  detaily(ctx, h);
  logo(ctx, "bila", { x: 46, y: 40, sirka: 110 });
}

function kresliDo(c, sablona = st.sablona) {
  const h = vyska();
  c.width = W; c.height = h;
  const ctx = c.getContext("2d");
  ctx.textBaseline = "alphabetic";
  obsazeno = []; logoPoloha = null;
  ({ ikona: sablonaIkona, plakat: sablonaPlakat, vertikal: sablonaVertikal, karta: sablonaKarta,
    milnik: sablonaMilnik, rekord: sablonaRekord, narozeniny: sablonaNarozeniny, titulek: sablonaTitulek, prestext: sablonaPresText, zvyraznovac: sablonaZvyraznovac,
    split: sablonaSplit, dres: sablonaDres, duo: sablonaDuo, echo: sablonaEcho, neon: sablonaNeon, mono: sablonaMono,
    magazin: sablonaMagazin, holo: sablonaHolo, kruh: sablonaKruh, typo: sablonaTypo, vhs: sablonaVhs, citat: sablonaCitat,
    minimal: sablonaMinimal }[sablona] || sablonaIkona)(ctx, h);
  ctx.save(); ctx.globalAlpha = 1; ctx.shadowBlur = 0; logoVlevoNahore(ctx); ctx.restore();
}

// ---------------------------------------------------------- animované MP4 --
const DELKA_ANIM = 6, FPS_ANIM = 30;
const MUXER_URL = "https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.js";
function nactiMuxer() {
  if (window.Mp4Muxer) return Promise.resolve(window.Mp4Muxer);
  return new Promise((ok, chyba) => { const sc = document.createElement("script"); sc.src = MUXER_URL; sc.integrity = "sha384-wr0AQH9RBAKio/g7bHM5245MBCU5B/b0Y9u42cTxRYQQJXKEijZvWEJKL9JG26hs"; sc.crossOrigin = "anonymous"; sc.onload = () => ok(window.Mp4Muxer); sc.onerror = () => chyba(new Error("Nepodařilo se načíst knihovnu pro MP4.")); document.head.appendChild(sc); });
}
async function exportujVideo() {
  if (typeof VideoEncoder === "undefined") { zprava("Tenhle prohlížeč neumí vytvořit video – použij Chrome nebo Edge.", "chyba"); return; }
  const b = $("#prVideo"); b.disabled = true;
  try {
    const h = vyska();
    const Mp4Muxer = await nactiMuxer();
    let kodek = "avc1.640028";
    try { kodek = (await window.DHReelsRender?.zjistiFormat?.())?.video || kodek; } catch { /* výchozí */ }
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: W, height: h, frameRate: FPS_ANIM }, fastStart: "in-memory", firstTimestampBehavior: "offset" });
    let chyba = null;
    const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { chyba = e; } });
    enc.configure({ codec: kodek, width: W, height: h, bitrate: 8_000_000, framerate: FPS_ANIM, avc: { format: "avc" } });
    const c = document.createElement("canvas");
    const n = DELKA_ANIM * FPS_ANIM;
    for (let i = 0; i < n; i++) {
      if (chyba) throw chyba;
      anim = i / FPS_ANIM;
      kresliDo(c);
      const fr = new VideoFrame(c, { timestamp: Math.round((i / FPS_ANIM) * 1e6), duration: Math.round(1e6 / FPS_ANIM) });
      enc.encode(fr, { keyFrame: i % 60 === 0 }); fr.close();
      while (enc.encodeQueueSize > 6) await new Promise((ok) => setTimeout(ok, 5));
      if (i % 15 === 0) zprava(`🎬 Skládám video… ${Math.round((i / n) * 100)} %`);
    }
    await enc.flush();
    if (chyba) throw chyba;
    muxer.finalize();
    G().stahniBlob(new Blob([muxer.target.buffer], { type: "video/mp4" }), `promo-${G().slug(st.data.prijmeni || st.jmeno || "hrac")}-${st.sablona}.mp4`);
    zprava(`Video staženo ✓ ${DELKA_ANIM} s – pomalý nájezd na fotku a postupně se objeví texty. Hudbu přidej přímo v Instagramu.`, "ok");
  } catch (e) { zprava(`Video se nepovedlo: ${esc(e.message)}`, "chyba"); }
  finally { anim = null; b.disabled = false; vykresli(); }
}

// ------------------------------------------------------------------ UI --

let kresliCekani = null, nahledyCekani = null, nahledyKolo = 0;
// miniatury šablon: po jedné, s pauzou, ať se při psaní nic nesekne; novější kolo přeruší starší
function vykresliNahledy() {
  const kolo = ++nahledyKolo;
  const seznam = $$("[data-pr-nahled]");
  const t = document.createElement("canvas");
  let i = 0;
  const dalsi = () => {
    if (kolo !== nahledyKolo || i >= seznam.length) return;
    const m = seznam[i++];
    const ulozObs = obsazeno;
    try { kresliDo(t, m.dataset.prNahled); } catch (e) { console.warn("Náhled šablony:", m.dataset.prNahled, e); }
    obsazeno = ulozObs;
    m.width = 216; m.height = Math.round(216 * (t.height / t.width));
    m.getContext("2d").drawImage(t, 0, 0, m.width, m.height);
    setTimeout(dalsi, 16);
  };
  dalsi();
}
function vykresli() {
  cancelAnimationFrame(kresliCekani);
  kresliCekani = requestAnimationFrame(() => {
    const c = $("#prPlatno");
    if (!c) return;
    kresliDo(c);
    if (vyrezava) {
      const x = c.getContext("2d");
      x.save(); x.fillStyle = "rgba(0,0,0,0.55)"; x.fillRect(0, c.height / 2 - 70, c.width, 140);
      x.font = `800 44px ${P_STITEK}`; x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText("✂️ VYŘEZÁVÁM HRÁČE…", c.width / 2, c.height / 2); x.restore();
    }
    clearTimeout(nahledyCekani);
    nahledyCekani = setTimeout(vykresliNahledy, 450);
  });
}

function zprava(t, druh = "") {
  const el = $("#prZprava");
  if (!el) return;
  el.innerHTML = t; el.className = `zprava ${druh}`; el.hidden = !t;
}

function vykresliFormular() {
  const d = st.data;
  const el = $("#prFormular");
  if (!el) return;
  el.innerHTML = `
    <div class="filtry">
      <label>Křestní jméno<input data-pr="krestni" value="${esc(d.krestni)}" placeholder="Mike"></label>
      <label>Příjmení (velké)<input data-pr="prijmeni" value="${esc(d.prijmeni)}" placeholder="Modano"></label>
      <label>Tým<input data-pr="nahore" value="${esc(d.nahore)}" placeholder="DALLAS STARS"></label>
      <label>Roky<input data-pr="roky" value="${esc(d.roky)}" placeholder="1989–2011"></label>
      <label class="cela">Věta (proč ho lidi milovali)<input data-pr="veta" value="${esc(d.veta)}" maxlength="90" placeholder="Elegance, kterou si Dallas pamatuje dodnes."></label>
    </div>
    <h3 class="pr-h3">NHL styl – Milník, Rekord, Narozeniny, Titulek</h3>
    <div class="filtry">
      <label>Číslo (Milník)<input data-pr="cislo" value="${esc(d.cislo)}" inputmode="numeric" placeholder="1921"></label>
      <label>Co to je<input data-pr="co" value="${esc(d.co)}" placeholder="BODŮ V NHL"></label>
      <label>Číslo dresu<input data-pr="dres" value="${esc(d.dres)}" inputmode="numeric" placeholder="68"></label>
      <label>Datum narození (Narozeniny)<input data-pr="narozen" type="date" value="${esc(d.narozen)}"></label>
      <label class="cela">Řádek dole (Milník)<input data-pr="dole" value="${esc(d.dole)}" maxlength="90" placeholder="Nejvíc ze všech Evropanů v historii NHL"></label>
      <label>Štítek (Rekord)<input data-pr="stitek" value="${esc(d.stitek)}" placeholder="REKORD KLUBU"></label>
      <label>Nadpis (Rekord)<input data-pr="nadpis" value="${esc(d.nadpis)}" placeholder="NEJVÍC ZÁPASŮ"></label>
      <label class="cela">Žebříček (Rekord) – řádek „Jméno | hodnota“<textarea data-pr="tabulka" rows="4" placeholder="Jágr J. | 1921&#10;Hossa M. | 1134">${esc(d.tabulka)}</textarea></label>
      <label>Nadpis (Titulek)<input data-pr="nadpisTitulek" value="${esc(d.nadpisTitulek || "")}" placeholder="MUŽ ZE ŽELEZA"></label>
      <label>Podnadpis (Titulek)<input data-pr="podnadpis" value="${esc(d.podnadpis || "")}" placeholder="Jediný, kdo…"></label>
      <label>Fakt (Hráč přes text) – *slovo* = barevně<input data-pr="nadpisFakt" value="${esc(d.nadpisFakt || "")}" placeholder="*NEJRYCHLEJŠÍ* TRENÉR KE 400 VÝHRÁM"></label>
      <label>Úvodní věta (Zvýrazňovač)<input data-pr="zpravaUvod" value="${esc(d.zpravaUvod || "")}" placeholder="Známý byl jako muž ze železa."></label>
      <label class="cela">Hlavní zpráva v červeném bloku (Zvýrazňovač)<input data-pr="zpravaHlavni" value="${esc(d.zpravaHlavni || "")}" placeholder="Nejproduktivnější Evropan v historii NHL"></label>
      <label class="check"><input type="checkbox" data-pr-check="zemrel" ${d.zemrel ? "checked" : ""}> Už nežije (nedožité narozeniny)</label>
    </div>
    ${d.zdroje?.length ? `<p class="muted" style="font-size:12.5px;margin:10px 0 0">Zdroje: ${d.zdroje.map((z) => `<a href="${esc(z.uri)}" target="_blank" rel="noopener">${esc(z.titulek || z.uri)}</a>`).join(" · ")}</p>` : ""}
    ${st.kredit ? `<p class="muted" style="font-size:12.5px;margin:6px 0 0">${esc(st.kredit)} – autor fotky se přidá do popisku.</p>` : ""}
    ${st.kredit2 ? `<p class="muted" style="font-size:12.5px;margin:6px 0 0">Druhá fotka: ${esc(st.kredit2)}</p>` : ""}`;
  $("#prFoto2Info").textContent = st.foto2Id ? (vyrez2 ? "✓ druhá fotka vyříznutá" : "druhá fotka nahraná") : "zatím bez druhé fotky";
  $("#prPopisek").value = popisekSKreditem();
  $("#prBarva").value = st.barva; $("#prBarva2").value = st.barva2 || "#ffffff"; $("#prVyrezZap").checked = st.vyrezZap !== false;
  $("#prFormat").value = st.format; $("#prLogo").checked = st.logo; $("#prCb").checked = !!st.cb;
  $("#prZoom").value = st.foto.zoom;
  $("#prVylepsit").checked = st.vylepsit !== false; $("#prZare").checked = st.zare !== false; $("#prPozadi").value = st.pozadi || "arena";
  $$("[data-pr-sablona]").forEach((b) => b.classList.toggle("on", b.dataset.prSablona === st.sablona));
}

function popisekSKreditem() {
  const d = st.data;
  return [d.popisek, (d.hashtagy || []).join(" "), [st.kredit, st.kredit2].filter(Boolean).join("\n")].filter(Boolean).join("\n\n");
}

async function exportuj() {
  const c = document.createElement("canvas");
  kresliDo(c);
  const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.95));
  G().stahniBlob(blob, `promo-${G().slug(st.data.prijmeni || st.jmeno || "hrac")}-${st.sablona}.jpg`);
  toast("Grafika stažená ✓");
}

// tažení fotky v náhledu
function nastavTahani(c) {
  let start = null;
  c.addEventListener("pointerdown", (e) => { if (!foto) return; start = { x: e.clientX, y: e.clientY, fx: st.foto.x, fy: st.foto.y }; c.setPointerCapture(e.pointerId); });
  c.addEventListener("pointermove", (e) => {
    if (!start) return;
    const r = c.getBoundingClientRect();
    st.foto.x = Math.max(-1, Math.min(1, start.fx - ((e.clientX - start.x) / r.width) * 2.2));
    st.foto.y = Math.max(-0.45, Math.min(1, start.fy - ((e.clientY - start.y) / r.height) * 1.6));
    vykresli();
  });
  const konec = () => { if (start) { start = null; uloz(); } };
  c.addEventListener("pointerup", konec); c.addEventListener("pointercancel", konec);
}

function init() {
  const el = $("#promoObsah");
  if (!el) return;
  el.innerHTML = `
  <div class="pr-mrizka">
    <div>
      <div class="card">
        <h2>🎲 Koho udělat? <span class="muted">AI sama navrhne hráče a důvod – narozeniny, milníky, výročí, legendy – a ověří to</span></h2>
        <div class="akce" style="margin-top:0;align-items:center">
          <button type="button" class="btn" id="prNavrhyBtn">🎲 Navrhni hráče a události</button>
          <label style="margin:0;min-width:200px">Koho<select id="prKoho"><option value="mix">Mix (Češi + legendy NHL)</option><option value="cz">Čeští a slovenští hráči</option><option value="legendy">Legendy NHL</option><option value="hvezdy">Současné hvězdy NHL</option><option value="extraliga">Extraliga</option></select></label>
          <label class="check" style="margin:0"><input type="checkbox" id="prNavrhyAuto"> Navrhovat každý den automaticky</label>
        </div>
        <label style="display:block;margin-top:10px">Vlastní tipy (nepovinné) – hráči nebo odkazy na články, každý na řádek<textarea id="prTipy" rows="3" placeholder="např.&#10;David Pastrňák&#10;Ondřej Palát&#10;https://www.nhl.com/news/…">${esc(nactiTipy())}</textarea></label>
        <p class="muted" style="font-size:12.5px;margin:4px 0 0">Když něco vyplníš, AI navrhne příležitosti jen pro tyhle hráče / články (milník, narozeniny, výročí, největší úspěch). Prázdné = AI vybírá sama.</p>
        <div class="zprava" id="prNavrhyZprava" hidden></div>
        <div id="prNavrhy"></div>
      </div>
      <div class="card">
        <h2>🔥 Promo hráče</h2>
        <p class="muted" style="margin-top:0">Grafika na oblíbeného hráče – i historického (Jágr, Modano, Hašek…) – ve stylu oficiálních grafik NHL: <b>Milník</b> s obřím číslem, <b>Rekord</b> klubu, <b>Narozeniny</b>, <b>Titulek</b>, nebo klidné tribute šablony. AI dohledá tým, barvy, milník, rekord i datum narození.</p>
        <div class="filtry">
          <label class="cela">Jméno hráče<input id="prJmeno" value="${esc(st.jmeno)}" placeholder="např. Mike Modano" autocomplete="off"></label>
          <label class="cela">Odkazy na články (nepovinné, každý na řádek) – AI postaví grafiku podle nich<textarea id="prOdkazy" rows="2" placeholder="např. https://www.nhl.com/news/… (článek o milníku, rekordu, výročí)">${esc(st.odkazy || "")}</textarea></label>
          <p class="muted cela" style="font-size:12.5px;margin:-4px 0 0">Stačí i jen odkaz bez jména – hráče si AI vezme z článku. Funguje s jakýmkoli webem (NHL.com, iSport, Wikipedie…).</p>
        </div>
        <div class="akce">
          <button type="button" class="btn" id="prNavrhni">✨ Vytvořit</button>
          <button type="button" class="btn ghost" id="prNajdiFoto">🔍 Najít fotku</button>
          <label class="btn ghost">📷 Nahrát fotku<input type="file" id="prSoubor" accept="image/*"></label>
          <button type="button" class="btn ghost" data-vlozit-fotku title="Vložit fotku zkopírovanou do schránky (na počítači stačí Ctrl+V)">📋 Vložit</button>
        </div>
        <div id="prFotky" class="pr-fotky"></div>
        <div class="radek pr-foto2">
          <span class="muted" style="font-size:13px">Druhá fotka (akční, nepovinná):</span>
          <label class="btn ghost small">📷 Nahrát<input type="file" id="prSoubor2" accept="image/*"></label>
          <button type="button" class="btn ghost small" data-vlozit-fotku title="Vložit druhou fotku ze schránky">📋 Vložit</button>
          <button type="button" class="btn ghost small" id="prNajdiFoto2">🔍 Najít</button>
          <button type="button" class="btn ghost small" id="prBezFoto2">Odebrat</button>
          <small class="muted" id="prFoto2Info"></small>
        </div>
        <div class="zprava" id="prZprava" hidden></div>
        <p class="muted" style="font-size:12.5px;margin:10px 0 0">Jen skutečné fotky (Wikimedia Commons s autorem, nebo tvoje vlastní) – nic se negeneruje.</p>
      </div>
      <div class="card">
        <h2>Texty</h2>
        <div id="prFormular"></div>
      </div>
      <div class="card">
        <h2>Popisek pod post</h2>
        <textarea id="prPopisek" rows="7"></textarea>
        <div class="akce">
          <button type="button" class="btn ghost" id="prKopiruj">📋 Zkopírovat popisek</button>
          <button type="button" class="btn ghost" id="prPlan">📅 Do plánu</button>
        </div>
      </div>
    </div>
    <div>
      <div class="card pr-nahled-karta">
        ${[...new Set(Object.values(SABLONY).map((x) => x.skupina))].map((sk) => `<h3 class="pr-skupina">${sk}</h3><div class="pr-sablony">${Object.entries(SABLONY).filter(([, x]) => x.skupina === sk).map(([k, s]) => `<button type="button" class="pr-sablona" data-pr-sablona="${k}"><canvas data-pr-nahled="${k}" width="216" height="270"></canvas><b>${s.nazev}</b><small>${s.popis}</small></button>`).join("")}</div>`).join("")}
        <canvas id="prPlatno" class="pr-platno" width="1080" height="1350" title="Táhnutím posuneš fotku"></canvas>
        <div class="filtry tri" style="margin-top:12px">
          <label>Formát<select id="prFormat">${Object.entries(FORMATY).map(([k, f]) => `<option value="${k}">${f.nazev}</option>`).join("")}</select></label>
          <label>Barva týmu<input type="color" id="prBarva"></label>
          <label>Druhá barva<input type="color" id="prBarva2"></label>
          <label>Přiblížení fotky<input type="range" id="prZoom" min="1" max="2.2" step="0.01"></label>
          <label class="check"><input type="checkbox" id="prCb"> Černobílá fotka</label>
          <label class="check"><input type="checkbox" id="prVyrezZap"> Vyříznutý hráč</label>
          <label class="check"><input type="checkbox" id="prLogo"> Logo Deníku hokeje</label>
          <label class="check"><input type="checkbox" id="prVylepsit"> Vylepšit fotku (ostrost, kontrast)</label>
          <button type="button" class="btn ghost small" id="prUpravVyrez" title="Klikni na hráče a na to, co k němu nepatří (branka, okolí)">✂️ Upravit výřez</button>
          <label class="check"><input type="checkbox" id="prZare"> Záře za hráčem</label>
          <label>Pozadí<select id="prPozadi"><option value="arena">Aréna z fotky</option><option value="textura">Textura (jméno + rastr)</option><option value="cista">Čisté barvy týmu</option></select></label>
        </div>
        <div class="akce">
          <button type="button" class="btn ghost" data-uloz-koncept="promo">💾 Uložit koncept</button>
          <button type="button" class="btn ghost" data-uloz-novy="promo" title="Uložit jako další, samostatný koncept">＋ Jako nový</button>
        </div>
        <p class="koncept-stav" data-koncept-stav="promo"></p>
        <div class="akce">
          <button type="button" class="btn" id="prStahnout">⬇️ Stáhnout obrázek</button>
          <button type="button" class="btn ghost" id="prVideo" title="6 s: pomalý nájezd na fotku a postupné objevení textů – do Reels a Stories">🎬 Video 6 s</button>
          <button type="button" class="btn ghost" id="prNovy">↺ Nový hráč</button>
        </div>
      </div>
    </div>
  </div>`;

  $("#prNavrhni").addEventListener("click", () => navrhni());
  $("#prNavrhyBtn").addEventListener("click", () => navrhniHrace());
  $("#prNavrhy").addEventListener("click", (e) => { const t = e.target.closest("[data-pr-navrh]"); if (t) pouzijNavrh(+t.dataset.prNavrh); });
  $("#prNavrhyAuto").checked = nactiJson(KLIC_NAVRHY_AUTO, false) === true;
  $("#prNavrhyAuto").addEventListener("change", (e) => ulozJson(KLIC_NAVRHY_AUTO, e.target.checked));
  vykresliNavrhy();
  if ($("#prNavrhyAuto").checked && (localStorage.getItem(`${KLIC_NAVRHY_AUTO}_posledni`) || "") !== AI()?.dnes?.()) setTimeout(() => navrhniHrace({ auto: true }), 8000);
  $("#prJmeno").addEventListener("keydown", (e) => { if (e.key === "Enter") navrhni(); });
  $("#prNajdiFoto").addEventListener("click", () => najdiFoto(false));
  $("#prFotky").addEventListener("click", (e) => {
    const t = e.target;
    if (t.id === "prGalerie") { najdiFotoGalerie(false); return; }
    if (t.dataset.prFotka2 !== undefined) { pouzijKandidata(+t.dataset.prFotka2, true); return; }
    if (t.dataset.prFotka !== undefined) pouzijKandidata(+t.dataset.prFotka);
  });
  $("#prVylepsit").addEventListener("change", (e) => { st.vylepsit = e.target.checked; uloz(); vyrez = pripravVyrez(vyrezSurovy) || vyrez; vyrez2 = pripravVyrez(vyrez2Surovy) || vyrez2; vykresli(); });
  $("#prZare").addEventListener("change", (e) => { st.zare = e.target.checked; uloz(); vykresli(); });
  $("#prPozadi").addEventListener("change", (e) => { st.pozadi = e.target.value; uloz(); vykresli(); });
  $("#prUpravVyrez").addEventListener("click", upravVyrez);
  $("#prSoubor").addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await nastavFoto(f, ""); });
  $("#prStahnout").addEventListener("click", exportuj);
  $("#prSoubor2").addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await nastavFoto2(f, ""); });
  $("#prNajdiFoto2").addEventListener("click", najdiFoto2);
  $("#prBezFoto2").addEventListener("click", () => { st.foto2Id = null; st.vyrez2Id = null; st.kredit2 = ""; foto2 = null; vyrez2 = null; uloz(); vykresliFormular(); vykresli(); });
  $("#prVideo").addEventListener("click", exportujVideo);
  $("#prNovy").addEventListener("click", () => { if (!confirm("Začít s novým hráčem?")) return; st = prazdna(); foto = null; vyrez = null; foto2 = null; vyrez2 = null; vyrezSurovy = null; vyrez2Surovy = null; kandidati = []; vykresliKandidaty(); uloz(); $("#prJmeno").value = ""; if ($("#prOdkazy")) $("#prOdkazy").value = ""; vykresliFormular(); vykresli(); zprava(""); });
  $("#prKopiruj").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#prPopisek").value); toast("Popisek zkopírován ✓"); } catch { $("#prPopisek").select(); } });
  $("#prPlan").addEventListener("click", async () => {
    // nejdřív uložit koncept, ať jde grafika z plánu znovu otevřít a upravit
    const konceptId = await window.DHKoncepty?.uloz("promo");
    window.DHPlan?.pridej({ nazev: `Promo: ${[st.data.krestni, st.data.prijmeni].filter(Boolean).join(" ") || st.jmeno}`, format: "promo", zadani: $("#prPopisek").value, konceptId: konceptId || "" });
    toast("Přidáno do plánu ✓ – v Plánu se otevře přesně tahle grafika.");
  });
  $("#prPopisek").addEventListener("input", (e) => { st.data.popisek = e.target.value; uloz(); });
  $("#prBarva").addEventListener("input", (e) => { st.barva = e.target.value; uloz(); vykresli(); });
  $("#prBarva2").addEventListener("input", (e) => { st.barva2 = e.target.value; uloz(); vykresli(); });
  $("#prVyrezZap").addEventListener("change", (e) => { st.vyrezZap = e.target.checked; uloz(); vykresli(); });
  $("#prFormat").addEventListener("change", (e) => { st.format = e.target.value; uloz(); vykresli(); });
  $("#prZoom").addEventListener("input", (e) => { st.foto.zoom = +e.target.value; uloz(); vykresli(); });
  $("#prCb").addEventListener("change", (e) => { st.cb = e.target.checked; uloz(); vykresli(); });
  $("#prLogo").addEventListener("change", (e) => { st.logo = e.target.checked; uloz(); vykresli(); });
  el.addEventListener("click", (e) => {
    const s = e.target.closest("[data-pr-sablona]");
    if (s) { st.sablona = s.dataset.prSablona; uloz(); $$("[data-pr-sablona]").forEach((b) => b.classList.toggle("on", b === s)); vykresli(); if (st.sablona === "zvyraznovac") doplnZpravu(); }
  });
  el.addEventListener("change", (e) => { const t = e.target; if (t.dataset.prCheck) { st.data[t.dataset.prCheck] = t.checked; uloz(); vykresli(); } });
  el.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.pr) { st.data[t.dataset.pr] = t.value; uloz(); vykresli(); }
    if (t.dataset.prCheck) { st.data[t.dataset.prCheck] = t.checked; uloz(); vykresli(); }
  });
  nastavTahani($("#prPlatno"));
  window.DHAI?.pripojNastroje?.("#prPopisek");
  vykresliFormular();
  (async () => {
    try {
      if (st.fotoId) foto = await U().obrazekImg(st.fotoId);
      if (st.vyrezId && st.vyrezModel !== VYREZ_VERZE && foto) st.vyrezId = null; // starý výřez → níž se vyřízne znovu
      if (st.vyrezId) { const img = await U().obrazekImg(st.vyrezId); const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); vyrezSurovy = c; vyrez = pripravVyrez(c); }
      else if (foto) vyrizni();
      if (st.foto2Id) foto2 = await U().obrazekImg(st.foto2Id);
      if (st.vyrez2Id && st.vyrez2Model !== VYREZ_VERZE && foto2) { const b2 = await U().obrazekBlob(st.foto2Id); nastavFoto2(b2, st.kredit2); }
      else if (st.vyrez2Id) { const img = await U().obrazekImg(st.vyrez2Id); const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); vyrez2Surovy = c; vyrez2 = pripravVyrez(c); }
      vykresliFormular();
    } catch { /* nic */ }
    if (document.fonts?.ready) await document.fonts.ready;
    vykresli();
  })();
  document.addEventListener("dh:zalozka", (e) => { if (e.detail === "promo") vykresli(); });
}

window.DHKoncepty?.registruj("promo", {
  async ziskej() {
    const c = document.createElement("canvas");
    try { kresliDo(c); } catch { /* nic */ }
    return { nazev: `Promo: ${[st.data.krestni, st.data.prijmeni].filter(Boolean).join(" ") || st.jmeno || "hráč"}`, data: JSON.parse(JSON.stringify(st)), obrazky: {}, platno: c };
  },
  async obnov(d) {
    st = { ...prazdna(), ...d, data: { ...prazdna().data, ...(d.data || {}) } };
    uloz();
    foto = null; vyrez = null; foto2 = null; vyrez2 = null; vyrezSurovy = null; vyrez2Surovy = null; kandidati = []; vykresliKandidaty();
    if ($("#prJmeno")) $("#prJmeno").value = st.jmeno || "";
    try {
      if (st.fotoId) foto = await U().obrazekImg(st.fotoId);
      if (st.vyrezId) { const img = await U().obrazekImg(st.vyrezId); const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); vyrezSurovy = c; vyrez = pripravVyrez(c); }
      else if (foto) vyrizni();
      if (st.foto2Id) foto2 = await U().obrazekImg(st.foto2Id);
      if (st.vyrez2Id) { const img = await U().obrazekImg(st.vyrez2Id); const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); vyrez2Surovy = c; vyrez2 = pripravVyrez(c); }
    } catch { zprava("Některou uloženou fotku se nepodařilo načíst – vyber ji prosím znovu.", "varovani"); }
    vykresliFormular(); vykresli();
  },
});

window.DHPromo = { get stav() { return st; }, vykresli, nastavFoto, nastavFoto2, kresliDo, exportujVideo };
init();
})();
