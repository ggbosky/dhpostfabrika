// Hledání bez klíčů: YouTube a web (DuckDuckGo → Brave) přes veřejnou čtečku r.jina.ai (CORS povolený).
// Google sám anonymní přístup blokuje, proto web jde přes DuckDuckGo/Brave (výsledky jsou ze stejného internetu).
// YouTube: výsledky se čtou z „ytInitialData“ ve stránce hledání stejně jako v yt-dlp (YoutubeSearchIE,
// https://github.com/yt-dlp/yt-dlp, licence Unlicense). Nic se nestahuje – jen název, kanál, délka a odkaz.
// Každý výsledek prochází filtrem tématu: musí obsahovat podstatná slova dotazu (jména, rok, klub),
// jinak se zahodí. Obchody, hry a reakce pryč.
(() => {
"use strict";

const JINA = "https://r.jina.ai/";
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ---- fronta na čtečku: bez klíče snese zhruba 20 dotazů za minutu ----
let posledni = 0, fronta = Promise.resolve();
const ROZESTUP = 2600;
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));
const cache = new Map();

function ctecka(url, { html = false, limit = 20000 } = {}) {
  const k = `${html ? "h" : "m"}|${url}`;
  const ulozeno = cache.get(k);
  if (ulozeno && Date.now() - ulozeno.cas < 30 * 60000) return Promise.resolve(ulozeno.text);
  const uloha = fronta.then(async () => {
    const cekat = posledni + ROZESTUP - Date.now();
    if (cekat > 0) await pauza(cekat);
    for (let pokus = 0; pokus < 2; pokus++) {
      posledni = Date.now();
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), limit);
      let r;
      try {
        r = await fetch(JINA + url, { signal: stop.signal, headers: { "X-Return-Format": html ? "html" : "markdown", "X-No-Cache": "true" } });
      } catch (e) {
        clearTimeout(t);
        if (pokus) throw new Error(e?.name === "AbortError" ? "hledání trvalo moc dlouho" : "síť nedostupná");
        await pauza(1500); continue;
      }
      clearTimeout(t);
      if (r.status === 429 && !pokus) { await pauza(8000); continue; }
      if (r.status === 401 || r.status === 403 || r.status === 451) {
        const t = await r.text().catch(() => "");
        if (/anonymous|reputation|Authenticat/i.test(t)) throw new Error("čtečka teď dočasně blokuje dotazy z této sítě – zkus to za pár minut (nebo přes jinou wifi/data)");
        if (/AbuseAlleviation|blocked/i.test(t)) throw new Error("tenhle web anonymní čtení blokuje");
      }
      if (!r.ok) throw new Error(`čtečka odpověděla ${r.status}`);
      const text = await r.text();
      cache.set(k, { cas: Date.now(), text });
      return text;
    }
    throw new Error("čtečka je teď přetížená");
  });
  fronta = uloha.catch(() => {});
  return uloha;
}

// ------------------------------------------------------------ téma --
const STOP = new Set(("a i o u v ve na se je z ze za do pro s k ku po od pod nad pri jak kdy proc co ten ta to tu ty ktery ktera ktere jeho jeji jejich jsou byl byla bylo "
  + "ale nebo jen uz jeste take tak aby kde kdo ani nez pak sve svuj svym tom tim teto tyto toho jako jsem jsi "
  + "the of and or in on at to for from with by an is are was were be his her their its this that these those how why what when who vs versus "
  + "video videa videi zabery zaber footage clip highlights highlight sestrih full hd official oficialni najdi hledej clanek article "
  + "hokej hokeje hokeji ledni hockey ice nhl").split(/\s+/));
const OBECNE = /^(hockey|hokej\w*|ledni|ice|nhl|iihf|khl|extralig\w*|olympi\w*|zapas\w*|game|match|goal|gol\w*|zlato|gold|final\w*|finale|semifinal\w*)$/;
const SPATNE_WEBY = /(^|\.)(ebay\.|amazon\.|aliexpress\.|worthpoint\.|etsy\.|pinterest\.|fanatics\.|aukro\.|bazos\.|sbazar\.|allegro\.|vinted\.|heureka\.|zbozi\.|mall\.|alza\.|temu\.|shein\.|walmart\.|tiktok\.|instagram\.|facebook\.)/;
const DOBRE_WEBY = /(^|\.)(wikipedia\.org|hokej\.cz|isport\.blesk\.cz|sport\.cz|idnes\.cz|ceskatelevize\.cz|ct24\.cz|irozhlas\.cz|denik\.cz|aktualne\.cz|novinky\.cz|seznamzpravy\.cz|hokej\.sk|sme\.sk|sport\.aktuality\.sk|nhl\.com|iihf\.com|olympics\.com|hockey-reference\.com|eliteprospects\.com|hockeydb\.com|thehockeynews\.com|theathletic\.com|espn\.com|tsn\.ca|sportsnet\.ca|hhof\.com|quanthockey\.com|championat\.com|sport-express\.ru)$/;
const MIMO = /\b(gameplay|ps[45]|xbox|nhl ?(0\d|1\d|2\d|2k\d*)\b|ea sports|simulation|simulace|reaction|reakce|asmr|minecraft|roblox|fortnite|fifa|tutorial|unboxing|jersey for sale|card|cards|karticky|prodej|sale)\b/;

// běžná křestní jména hokejistů (cs/sk/en/ru/sv/fi/de) – podle nich se pozná, kdo je hlavní postava dotazu
const KRESTNI = new Set(("jaromir jaroslav jaroslava dominik petr pavel jiri josef jan tomas martin milan robert roman vladimir vaclav frantisek karel ladislav ivan david jakub ondrej "
  + "lukas michal marek radek patrik filip vojtech adam daniel ales zdenek stanislav bohumil miroslav rostislav jindrich vladislav richard libor ludek oldrich jaromir vlastimil "
  + "eduard emil viktor hynek ota otakar augustin bedrich kamil igor erik leos rudolf antonin vit simon matej matyas sebastian david "
  + "peter marian zigmund zdeno andrej juraj lubomir jozef pavol dusan miroslav ladislav branislav lubos tibor rastislav "
  + "wayne mario sidney alexander alex alexandr alexei alexey aleksandr evgeni evgeny yevgeni sergei sergey igor ilya nikita valeri valery viacheslav vyacheslav dmitri dmitry "
  + "vladislav artemi artemy anatoli vitali boris vsevolod nicklas niklas henrik mats borje peter teemu jari saku mikko patrick mark bobby gordie maurice guy mike joe steve "
  + "brett brendan connor auston nathan leon cale john jack joel chris eric ryan sean sam matt matthew jonathan carey ken terry tony ray paul phil scotty dave larry denis "
  + "dominic roberto marc marcel jean pierre luc claude raymond ron rob ted brian kevin scott doug jeff jason jarome jaromír marty martin henrik sidney evgeni nikolai kirill "
  + "andrei andrey pekka kari esa tuukka sami ville olli jussi markus marco timo uwe leon moritz tim dennis").split(/\s+/));

const kmen = (k) => (/^\d+$/.test(k) ? k : k.length >= 6 ? k.slice(0, k.length - 2) : k.length === 5 ? k.slice(0, 4) : k);
function sedi(k, slova) {
  if (/^\d+$/.test(k)) return slova.includes(k) || (/^(19|20)\d{2}$/.test(k) && slova.includes(k.slice(2)));
  const kmeny = [kmen(k)];
  if (/[^aeiouy]e[klcnr]$/.test(k) && k.length >= 5) kmeny.push(k.slice(0, -2) + k.slice(-1)); // Hašek → Hašk-a, Holeček → Holečk-a
  return slova.some((w) => w === k || kmeny.some((z) => w.length >= z.length && w.startsWith(z) && Math.abs(w.length - k.length) <= 3 && (w.length > 3 || w === k)));
}
const slovaZ = (t) => norm(t).replace(/'(\d{2})\b/g, " 19$1 ").split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Podstatná slova dotazu: jména (velké písmeno), roky a čísla jsou „silná“, ostatní „slabá“.
function kotvy(dotaz) {
  const silne = [], slabe = [], osoby = [];
  const surove = String(dotaz || "").replace(/["„“”()[\],.:;!?–—-]/g, " ").split(/\s+/).filter(Boolean);
  surove.forEach((s, i) => {
    const k = norm(s).replace(/[^\p{L}\p{N}]/gu, "");
    if (k.length < 3 && !/^\d{2,}$/.test(k)) return;
    if (STOP.has(k)) return;
    const jmeno = /^\p{Lu}/u.test(s) && !(i === 0 && STOP.has(k));
    const dalsi = surove[i + 1];
    if (jmeno && KRESTNI.has(k) && dalsi && /^\p{Lu}/u.test(dalsi)) osoby.push(norm(dalsi).replace(/[^\p{L}\p{N}]/gu, ""));
    if (/^\d{2,4}$/.test(k) || (jmeno && !OBECNE.test(k))) { if (!silne.includes(k)) silne.push(k); }
    else if (!OBECNE.test(k) && !slabe.includes(k)) slabe.push(k);
  });
  // konkrétní člověk (křestní jméno + příjmení, např. „Jaromír Jágr“) je hlavní téma: výsledek bez něj je mimo
  return { silne, slabe, osoby };
}

// Skóre 0–100: kolik podstatných slov dotazu ve výsledku je. Pod prahem = mimo téma.
function shoda(text, dotaz, { domena = "", kontext = "" } = {}) {
  const { silne, slabe, osoby = [] } = typeof dotaz === "string" ? kotvy(dotaz) : dotaz;
  const slova = slovaZ(text);
  const sS = silne.filter((k) => sedi(k, slova)).length;
  const sL = slabe.filter((k) => sedi(k, slova)).length;
  let skore;
  if (silne.length) {
    if (!sS) return 0;
    skore = (sS / silne.length) * 80 + (slabe.length ? (sL / slabe.length) * 20 : 10);
  } else {
    if (!slabe.length) return 50;
    if (!sL) return 0;
    skore = (sL / slabe.length) * 90;
  }
  if (kontext) { const kk = kotvy(kontext).silne.filter((k) => !silne.includes(k)); if (kk.some((k) => sedi(k, slova))) skore += 8; }
  if (/hockey|hokej|хоккей|ishockey|jaakiekko|eishockey|nhl|iihf|khl|extralig|stanley/.test(norm(text))) skore += 6;
  if (DOBRE_WEBY.test(domena)) skore += 10;
  if (osoby.length) skore = osoby.some((k) => sedi(k, slova)) ? Math.max(skore, 55) : Math.min(skore, 35);
  if (!MIMO.test(norm(dotaz?.puvodni || "")) && MIMO.test(norm(text))) skore -= 45;
  return Math.max(0, Math.min(100, Math.round(skore)));
}
const PRAH = 50;

function seradPodleTematu(vysledky, dotaz, { prah = PRAH, kontext = "", text = (v) => `${v.titulek} ${v.uryvek || ""}` } = {}) {
  const k = { ...kotvy(dotaz), puvodni: dotaz };
  return vysledky
    .map((v) => ({ ...v, tema: shoda(text(v), k, { domena: v.domena || "", kontext }) }))
    .filter((v) => v.tema >= prah && !SPATNE_WEBY.test(v.domena || ""))
    .sort((a, b) => b.tema - a.tema);
}

// ------------------------------------------------------------- web --
const domenaZ = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const bezMd = (s) => String(s || "").replace(/\*\*/g, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\s+/g, " ").trim();

function parseDuckDuckGo(md) {
  const out = [];
  const bloky = String(md).split(/\n(?=## \[)/).slice(1);
  for (const b of bloky) {
    const m = b.match(/^## \[([^\]]+)\]\(([^)\s]+)\)/);
    if (!m) continue;
    let url = m[2];
    const u = url.match(/[?&]uddg=([^&]+)/);
    if (u) url = decodeURIComponent(u[1]);
    if (!/^https?:\/\//.test(url) || /duckduckgo\.com\/y\.js|ad_domain|ad_provider/.test(url)) continue; // reklamy pryč
    const radky = b.split("\n").slice(1).map((r) => r.trim()).filter((r) => r && !/^\[!\[/.test(r));
    const sn = radky.map((r) => (r.match(/^\[(.+)\]\([^)]*\)$/) || [])[1]).filter(Boolean).find((t) => t.length > 30) || "";
    out.push({ titulek: bezMd(m[1]), url, uryvek: bezMd(sn).slice(0, 320), domena: domenaZ(url), zdroj: "DuckDuckGo" });
  }
  return out;
}

function parseBrave(md) {
  const out = [];
  const radky = String(md).split("\n");
  radky.forEach((r, i) => {
    const m = r.replace(/!\[[^\]]*\]\([^)]*\)/g, "").match(/^\[\s*(?:[^\]]*?\s)?(https?:\/\/[^\s›]+(?: › [^\s›…]+)*)\s+(.+?)\]\((https:\/\/search\.brave\.com\/go\/[^)]*|https?:\/\/(?!search\.brave)[^)]*)\)\s*$/);
    if (!m || /…/.test(m[1])) return;
    const url = /^https:\/\/search\.brave\.com/.test(m[3]) ? m[1].replace(/ › /g, "/") : m[3];
    let sn = "";
    for (let j = i + 1; j < Math.min(radky.length, i + 4); j++) { const t = radky[j].trim(); if (t && !t.startsWith("[")) { sn = t; break; } }
    out.push({ titulek: bezMd(m[2]), url, uryvek: bezMd(sn).replace(/^\d+ \w+ ago\s*-\s*/, "").slice(0, 320), domena: domenaZ(url), zdroj: "Brave" });
  });
  return out;
}

const posledniWebChyba = { text: "" };
// Vrátí výsledky webu k tématu (nejlepší první). Prázdné pole = nic k tématu.
async function hledejWeb(dotaz, { pocet = 8, kontext = "", prah = PRAH } = {}) {
  const q = encodeURIComponent(String(dotaz).trim());
  const zdroje = [
    ["DuckDuckGo", `https://html.duckduckgo.com/html/?q=${q}&kl=wt-wt`, parseDuckDuckGo],
    ["Brave", `https://search.brave.com/search?q=${q}&source=web`, parseBrave],
  ];
  let surove = [], chyby = [];
  for (const [nazev, url, parse] of zdroje) {
    try {
      const v = parse(await ctecka(url));
      if (v.length) { surove = v; break; }
      chyby.push(`${nazev}: nic`);
    } catch (e) { chyby.push(`${nazev}: ${e.message}`); }
  }
  posledniWebChyba.text = surove.length ? "" : chyby.join(" · ");
  const videne = new Set();
  return seradPodleTematu(surove.filter((v) => !videne.has(v.url) && videne.add(v.url)), dotaz, { kontext, prah }).slice(0, pocet);
}

// ---------------------------------------------------------- YouTube --
// Stejná cesta jako yt-dlp: ytInitialData → twoColumnSearchResultsRenderer → itemSectionRenderer → videoRenderer.
const runy = (x) => (x?.runs || []).map((r) => r.text).join("") || x?.simpleText || "";
function jsonZa(html, znacka) {
  const i = html.indexOf(znacka);
  if (i < 0) return null;
  let z = html.indexOf("{", i), hloubka = 0, vRetezci = false, esc = false;
  if (z < 0) return null;
  for (let j = z; j < html.length; j++) {
    const c = html[j];
    if (vRetezci) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === "\"") vRetezci = false; continue; }
    if (c === "\"") vRetezci = true;
    else if (c === "{") hloubka++;
    else if (c === "}" && --hloubka === 0) { try { return JSON.parse(html.slice(z, j + 1)); } catch { return null; } }
  }
  return null;
}
const sekundy = (t) => String(t || "").split(":").reduce((a, x) => a * 60 + Number(x || 0), 0) || null;

function parseYouTube(html) {
  const data = jsonZa(html, "var ytInitialData =") || jsonZa(html, "ytInitialData\"] =") || jsonZa(html, "ytInitialData =");
  if (!data) return [];
  const sekce = data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const out = [];
  for (const s of sekce) {
    for (const c of s.itemSectionRenderer?.contents || []) {
      const v = c.videoRenderer;
      if (!v?.videoId) continue; // shorts, kanály, playlisty a „lidé taky sledovali“ vynecháme
      const popis = runy(v.detailedMetadataSnippets?.[0]?.snippetText) || runy(v.descriptionSnippet);
      const delkaText = v.lengthText?.simpleText || "";
      out.push({
        id: v.videoId,
        titulek: runy(v.title),
        kanal: runy(v.ownerText) || runy(v.longBylineText),
        popis,
        delka: sekundy(delkaText), delkaText,
        zhlednuti: v.viewCountText?.simpleText || runy(v.viewCountText),
        zverejneno: v.publishedTimeText?.simpleText || "",
        zive: !delkaText && /live/i.test(JSON.stringify(v.badges || "")),
        url: `https://www.youtube.com/watch?v=${v.videoId}`,
        embed: `https://www.youtube-nocookie.com/embed/${v.videoId}`,
        nahled: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        domena: "youtube.com",
      });
    }
  }
  return out;
}

// cc: true = jen videa, u kterých kanál nastavil licenci Creative Commons BY (filtr YouTube „Creative Commons“)
async function hledejYouTube(dotaz, { pocet = 8, kontext = "", prah = PRAH, jazyk = "", cc = false } = {}) {
  const p = new URLSearchParams({ search_query: String(dotaz).trim(), sp: cc ? "EgQQATAB" : "EgIQAQ==" }); // jen videa (+ CC)
  if (jazyk) p.set("hl", jazyk);
  const html = await ctecka(`https://www.youtube.com/results?${p}`, { html: true, limit: 25000 });
  const vse = parseYouTube(html).filter((v) => !v.zive && (!v.delka || v.delka >= 15)).map((v) => ({ ...v, cc }));
  return seradPodleTematu(vse, dotaz, { kontext, prah, text: (v) => `${v.titulek} ${v.popis} ${v.kanal}` }).slice(0, pocet);
}

window.DHHledani = { hledejWeb, hledejYouTube, ctecka, kotvy, shoda, seradPodleTematu, parseDuckDuckGo, parseBrave, parseYouTube, posledniWebChyba, PRAH };
})();
