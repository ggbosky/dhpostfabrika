// Reels Factory – hledání autentických historických záběrů a knihovna klipů.
// Zdroje: Wikimedia Commons (volné licence, lze použít přímo), Internet Archive (náhled + ruční stažení),
// YouTube (s klíčem přes Data API, bez klíče ze stránky hledání jako yt-dlp – vždy jen náhled/odkaz),
// web přes AI hledání nebo bez klíče přes DuckDuckGo/Brave (odkazy k ověření, jen k tématu).
// Nic se neobchází: kde zdroj nepovoluje stažení, aplikace dá odkaz a možnost importovat vlastní soubor.
(() => {
"use strict";

const U = () => window.DHReelsUloziste;
const UA = "DHPostFabrika/1.0 (https://ggbosky.github.io/dhpostfabrika/)";
const pockej = (ms) => new Promise((r) => setTimeout(r, ms));
const JAZYKY = { cs: "čeština", en: "angličtina", ru: "ruština", sv: "švédština", fi: "finština", de: "němčina", fr: "francouzština", sk: "slovenština" };

const textZHtml = (html) => new DOMParser().parseFromString(html || "", "text/html").body.textContent.replace(/\s+/g, " ").trim();
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function jeVolnaLicence(text) {
  return /\b(cc[- ]?by|cc0|cc[- ]?zero|public domain|pd|volné dílo|creativecommons|publicdomain|attribution|share ?alike)\b/i.test(text || "");
}

// --------------------------------------------------------------- Commons --

async function hledejCommons(dotaz, pocet = 12) {
  const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
    action: "query", format: "json", origin: "*",
    generator: "search", gsrsearch: `${dotaz} filetype:video`, gsrnamespace: "6", gsrlimit: String(pocet),
    prop: "imageinfo|videoinfo",
    iiprop: "url|size|mime|extmetadata", iiurlwidth: "320",
    iiextmetadatafilter: "LicenseShortName|Artist|DateTimeOriginal|ImageDescription|UsageTerms",
    viprop: "derivatives",
  });
  const r = window.DHAI?.wikimediaFetch ? await window.DHAI.wikimediaFetch(url) : await fetch(url, { headers: { "Api-User-Agent": UA } });
  if (!r.ok) throw new Error(r.status === 429 ? "Wikimedia teď omezuje počet dotazů – zkus to za minutu" : `Wikimedia Commons ${r.status}`);
  const data = await r.json();
  return Object.values(data.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0)).map((s) => {
    const ii = s.imageinfo?.[0];
    if (!ii || !/video|ogg|webm/.test(ii.mime || "")) return null;
    const m = ii.extmetadata || {};
    const der = s.videoinfo?.[0]?.derivatives || [];
    const vyber = (re) => der.find((d) => re.test(d.transcodekey || ""));
    const prehratelne = vyber(/^720p\.mp4|^1080p\.mp4/) || vyber(/^720p\.vp9\.webm/) || vyber(/^1080p\.vp9\.webm/) || vyber(/^480p\.vp9\.webm|^480p\.webm/) || vyber(/webm|mp4/);
    const licence = textZHtml(m.LicenseShortName?.value) || textZHtml(m.UsageTerms?.value) || "viz Commons";
    return {
      zdroj: "commons", platforma: "Wikimedia Commons",
      id: `commons:${s.pageid}`,
      nazev: s.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, ""),
      popis: textZHtml(m.ImageDescription?.value).slice(0, 220),
      url: prehratelne?.src || ii.url,
      zalozniUrl: ii.url,
      stranka: ii.descriptionurl,
      nahled: ii.thumburl || "",
      delka: ii.duration || null,
      sirka: ii.width, vyska: ii.height,
      jazyk: "", rok: (textZHtml(m.DateTimeOriginal?.value).match(/\b(18|19|20)\d{2}\b/) || [""])[0],
      licence: { stav: jeVolnaLicence(licence) ? "volna" : "neovereno", nazev: licence, autor: textZHtml(m.Artist?.value) || "neznámý autor", odkaz: ii.descriptionurl },
      lze: { sledovat: true, stahnout: true, pouzit: jeVolnaLicence(licence) },
      casy: [],
    };
  }).filter(Boolean);
}

// ---------------------------------------------------------- Internet Archive --

function delkaZTextu(t) {
  if (!t) return null;
  const s = String(Array.isArray(t) ? t[0] : t).trim();
  const m = s.match(/^(?:(\d+):)?(\d+):(\d+)/);
  if (m) return (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3];
  const min = s.match(/(\d+)\s*min/);
  if (min) return +min[1] * 60;
  return /^\d+(\.\d+)?$/.test(s) ? +s : null;
}

async function hledejArchiv(dotaz, pocet = 10) {
  const r = await fetch("https://archive.org/advancedsearch.php?" + new URLSearchParams({
    q: `(${dotaz}) AND mediatype:(movies)`,
    "fl[]": ["identifier", "title", "description", "licenseurl", "year", "language", "runtime"].join(","),
    rows: String(pocet), output: "json",
  }));
  if (!r.ok) throw new Error(`Internet Archive ${r.status}`);
  const d = await r.json();
  return (d.response?.docs || []).map((x) => {
    const lic = x.licenseurl || "";
    const volna = /creativecommons|publicdomain/i.test(lic);
    return {
      zdroj: "archiv", platforma: "Internet Archive",
      id: `archiv:${x.identifier}`,
      nazev: String(Array.isArray(x.title) ? x.title[0] : x.title || x.identifier),
      popis: textZHtml(Array.isArray(x.description) ? x.description[0] : x.description).slice(0, 220),
      stranka: `https://archive.org/details/${x.identifier}`,
      embed: `https://archive.org/embed/${x.identifier}`,
      nahled: `https://archive.org/services/img/${x.identifier}`,
      delka: delkaZTextu(x.runtime),
      jazyk: String(Array.isArray(x.language) ? x.language[0] : x.language || ""),
      rok: String(x.year || ""),
      licence: { stav: volna ? "volna" : "neovereno", nazev: volna ? lic.replace(/^https?:\/\/(www\.)?/, "") : "licence neuvedena – práva neověřena", autor: "", odkaz: lic || `https://archive.org/details/${x.identifier}` },
      // Archive.org z cizí stránky nepovoluje načíst soubor (CORS) → stáhnout ručně a importovat.
      lze: { sledovat: true, stahnout: "rucne", pouzit: false },
      casy: [],
    };
  });
}

// ---------------------------------------------------------------- YouTube --

const ytKlic = () => { try { return localStorage.getItem("dhpf_youtube_klic") || ""; } catch { return ""; } };

function isoDelka(iso) {
  const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || "");
  return m ? (+(m[1] || 0)) * 86400 + (+(m[2] || 0)) * 3600 + (+(m[3] || 0)) * 60 + (+(m[4] || 0)) : null;
}

function casyZPopisu(popis) {
  const out = [];
  for (const r of String(popis || "").split("\n")) {
    const m = r.match(/(?:^|\s)((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[-–—:]?\s*(.{3,80})/);
    if (m) out.push({ cas: m[1], popis: m[2].trim() });
    if (out.length >= 12) break;
  }
  return out;
}

async function hledejYouTube(dotaz, jazyk = "en", pocet = 8) {
  const klic = ytKlic();
  if (!klic) return hledejYouTubeBezKlice(dotaz, jazyk, pocet); // bez klíče: stránka hledání (jako yt-dlp)
  const s = await fetch("https://www.googleapis.com/youtube/v3/search?" + new URLSearchParams({
    part: "snippet", q: dotaz, type: "video", maxResults: String(pocet), relevanceLanguage: jazyk, safeSearch: "none", key: klic,
  }));
  if (s.status === 403) throw new Error("YouTube klíč odmítnut nebo vyčerpána denní kvóta (10 000 jednotek).");
  if (!s.ok) throw new Error(`YouTube ${s.status}`);
  const sd = await s.json();
  const ids = (sd.items || []).map((i) => i.id.videoId).filter(Boolean);
  if (!ids.length) return [];
  const v = await fetch("https://www.googleapis.com/youtube/v3/videos?" + new URLSearchParams({ part: "snippet,contentDetails,status", id: ids.join(","), key: klic }));
  const vd = v.ok ? await v.json() : { items: [] };
  return (vd.items || []).map((x) => {
    const cc = x.status?.license === "creativeCommon";
    return {
      zdroj: "youtube", platforma: `YouTube · ${x.snippet.channelTitle}`,
      id: `youtube:${x.id}`,
      nazev: x.snippet.title,
      popis: (x.snippet.description || "").slice(0, 220),
      stranka: `https://www.youtube.com/watch?v=${x.id}`,
      embed: `https://www.youtube-nocookie.com/embed/${x.id}`,
      nahled: x.snippet.thumbnails?.medium?.url || x.snippet.thumbnails?.default?.url || "",
      delka: isoDelka(x.contentDetails?.duration),
      jazyk: x.snippet.defaultAudioLanguage || x.snippet.defaultLanguage || jazyk,
      rok: (x.snippet.publishedAt || "").slice(0, 4),
      licence: cc
        ? { stav: "cc-yt", nazev: "Creative Commons BY (YouTube) – lze použít, v popisku uveď autora. U záznamů z TV ověř, že kanál je opravdu vlastník.", autor: x.snippet.channelTitle, odkaz: `https://www.youtube.com/watch?v=${x.id}` }
        : { stav: "chranena", nazev: "Standardní licence YouTube – použít jen se svolením autora", autor: x.snippet.channelTitle, odkaz: `https://www.youtube.com/watch?v=${x.id}` },
      lze: { sledovat: x.status?.embeddable !== false, stahnout: "rucne", pouzit: cc },
      casy: casyZPopisu(x.snippet.description),
    };
  });
}

// YouTube bez klíče: výsledky ze stránky hledání (parser podle yt-dlp), jen k tématu dotazu.
async function hledejYouTubeBezKlice(dotaz, jazyk = "en", pocet = 8, kontext = "") {
  const H = window.DHHledani;
  if (!H) return null;
  // nejdřív videa s licencí Creative Commons (ta se smí použít s uvedením autora), pak ostatní jen k náhledu
  let cc = [];
  try { cc = await H.hledejYouTube(dotaz, { pocet: 4, kontext, jazyk, cc: true }); } catch (e) { console.warn("YouTube CC:", e?.message); }
  const bezne = await H.hledejYouTube(dotaz, { pocet, kontext, jazyk });
  const videne = new Set();
  return [...cc, ...bezne].filter((x) => !videne.has(x.id) && videne.add(x.id)).slice(0, pocet + 2).map((x) => ({
    zdroj: "youtube", platforma: `YouTube · ${x.kanal}`,
    id: `youtube:${x.id}`,
    nazev: x.titulek,
    popis: [x.popis, x.zhlednuti, x.zverejneno].filter(Boolean).join(" · ").slice(0, 220),
    stranka: x.url, embed: x.embed, nahled: x.nahled,
    delka: x.delka, jazyk,
    rok: (`${x.titulek} ${x.popis}`.match(/\b(19[2-9]\d|20[0-2]\d)\b/) || [""])[0],
    tema: x.tema,
    licence: x.cc
      ? { stav: "cc-yt", nazev: "Creative Commons BY (YouTube) – lze použít, v popisku uveď autora. Licenci nastavil kanál: u záznamů z TV (ČT, NHL…) ověř, že kanál je opravdu vlastník.", autor: x.kanal, odkaz: x.url }
      : { stav: "chranena", nazev: "Standardní licence YouTube – použít jen se svolením autora (ověřený/neověřený kanál na tom nic nemění)", autor: x.kanal, odkaz: x.url },
    lze: { sledovat: true, stahnout: "rucne", pouzit: !!x.cc },
    casy: casyZPopisu(x.popis),
  }));
}

// Web bez klíče (DuckDuckGo → Brave): videa ke scénám, jen výsledky k tématu.
const VIDEO_WEBY = /(youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|nhl\.com|iihf\.com|olympics\.com|ceskatelevize\.cz|ivysilani|stream\.cz|rtvs\.sk|stvr\.sk|archive\.org|svtplay\.se|areena\.yle\.fi|rutube\.ru|vk\.com|tsn\.ca|sportsnet\.ca|espn\.com)/;
async function hledejWebBezKlice(projekt, jazyky) {
  const H = window.DHHledani;
  if (!H) throw new Error("Hledání bez klíče se nenačetlo – obnov stránku.");
  const out = [];
  for (let i = 0; i < projekt.sceny.length; i++) {
    const s = projekt.sceny[i];
    const q = (jazyky.map((j) => s.dotazy?.[j]).find(Boolean)) || s.zaber || projekt.tema;
    if (!q) continue;
    let nalez = [];
    try { nalez = await H.hledejWeb(`${q} video`, { pocet: 10, kontext: `${s.zaber || ""} ${projekt.tema || ""}` }); } catch { continue; }
    for (const x of nalez.filter((v) => VIDEO_WEBY.test(v.domena) || /video|záznam|zaznam|sestřih|highlights/i.test(v.titulek)).slice(0, 4)) {
      const ytId = (x.url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/) || [])[1];
      out.push({
        zdroj: "web", platforma: x.domena, id: `web:${x.url}`, scena: i,
        nazev: x.titulek, popis: x.uryvek, stranka: x.url,
        embed: ytId ? `https://www.youtube-nocookie.com/embed/${ytId}` : "",
        nahled: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : "",
        delka: null, jazyk: "", rok: "", tema: x.tema,
        licence: { stav: "neovereno", nazev: "práva neověřena – jen ke sledování", autor: "", odkaz: x.url },
        lze: { sledovat: true, stahnout: "rucne", pouzit: false }, casy: [],
      });
    }
  }
  return { vysledky: out, zdroje: [] };
}

// YouTube odkaz z AI ověříme přes oEmbed (bez klíče): existuje → název a náhled.
async function overYouTube(url) {
  try {
    const r = await fetch("https://www.youtube.com/oembed?" + new URLSearchParams({ url, format: "json" }));
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

// -------------------------------------------------------- web přes AI --
// Jedno hledání pro celý scénář: AI (Claude nebo Gemini s webem) hledá konkrétní videa ve více jazycích.
async function hledejWebAI(projekt, jazyky) {
  const AI = window.DHAI;
  if (!AI?.maKlic()) return hledejWebBezKlice(projekt, jazyky);
  try { const r = await hledejWebAIsKlicem(projekt, jazyky, AI); if (r.vysledky.length) return r; } catch (e) { console.warn("Web přes AI nevyšel, hledám bez klíče:", e?.message); }
  return hledejWebBezKlice(projekt, jazyky);
}
async function hledejWebAIsKlicem(projekt, jazyky, AI) {
  const sceny = projekt.sceny.map((s, i) => ({ scena: i + 1, zaber: s.zaber, dotazy: s.dotazy }));
  const r = await AI.hledatNaWebu({
    casovyLimit: 45000,
    system: `Jsi archivář sportovních videí. Hledáš na internetu (YouTube, NHL.com, IIHF, iVysílání ČT, archivy televizí, kluby,
dokumenty) KONKRÉTNÍ videa s autentickými historickými záběry hokeje. Hledej ve více jazycích (${jazyky.map((j) => JAZYKY[j] || j).join(", ")}).
Uváděj jen videa, která jsi skutečně našel ve výsledcích hledání, s přesnou URL. Nic si nevymýšlej.`,
    zadani: `Téma reelu: ${projekt.tema}
Pro tyto scény najdi videa, která danou chvíli opravdu ukazují:
${JSON.stringify(sceny, null, 1)}

Odpověz POUZE řádky JSON Lines, jedno video na řádek:
{"scena": 1, "nazev": "název videa", "url": "https://…", "platforma": "YouTube / NHL.com / ČT…", "jazyk": "en", "cas": "m:ss kde je moment (pokud víš)", "popis": "co je vidět"}`,
  });
  const polozky = AI.objektyZTextu(r.text).filter((x) => x && /^https?:\/\//.test(x.url || ""));
  const out = [];
  for (const x of polozky.slice(0, 30)) {
    const yt = /youtube\.com|youtu\.be/.test(x.url) ? await overYouTube(x.url) : null;
    if (/youtube\.com|youtu\.be/.test(x.url) && !yt) continue; // neexistující YouTube odkaz zahodíme
    const ytId = (x.url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/) || [])[1];
    out.push({
      zdroj: "web", platforma: x.platforma || new URL(x.url).hostname.replace(/^www\./, ""),
      id: `web:${x.url}`,
      scena: Number(x.scena) - 1,
      nazev: yt?.title || x.nazev || x.url,
      popis: x.popis || "",
      stranka: x.url,
      embed: ytId ? `https://www.youtube-nocookie.com/embed/${ytId}` : "",
      nahled: yt?.thumbnail_url || "",
      delka: null,
      jazyk: x.jazyk || "",
      rok: "",
      licence: { stav: "neovereno", nazev: "práva neověřena – jen ke sledování", autor: yt?.author_name || "", odkaz: x.url },
      lze: { sledovat: true, stahnout: "rucne", pouzit: false },
      casy: x.cas ? [{ cas: x.cas, popis: x.popis || "" }] : [],
      odAI: !yt,
    });
  }
  return { vysledky: out, zdroje: r.zdroje };
}

// ----------------------------------------------------------------- fotky --
// Fotky z Wikimedia Commons / Openverse (volné licence s autorem). Ve střihu dostanou pohyb kamery.
async function hledejFotkyReels(dotaz, pocet = 8) {
  const AI = window.DHAI;
  if (!AI?.hledejFotky || !dotaz) return [];
  const fotky = await AI.hledejFotky(dotaz, pocet);
  return fotky.map((f) => ({
    zdroj: "foto", typ: "foto", platforma: `📷 ${f.zdroj}`,
    id: `foto:${f.url}`,
    nazev: f.nazev || dotaz,
    popis: "",
    url: f.url, stranka: f.stranka, nahled: f.nahled || f.url,
    delka: null, jazyk: "", rok: (String(f.nazev || "").match(/\b(18|19|20)\d{2}\b/) || [""])[0],
    licence: { stav: jeVolnaLicence(f.licence) ? "volna" : "neovereno", nazev: f.licence, autor: f.autor, odkaz: f.stranka },
    lze: { sledovat: true, stahnout: true, pouzit: jeVolnaLicence(f.licence) },
    casy: [],
  }));
}

// Jména z dotazu (2 slova s velkým písmenem za sebou, např. „Dominik Hašek“) – fotky hráčů se najdou spíš podle jména.
function jmenaZDotazu(text) {
  const out = [];
  for (const m of String(text || "").matchAll(/\p{Lu}[\p{L}'’-]+\s+\p{Lu}[\p{L}'’-]+/gu)) {
    const j = m[0].trim();
    if (!out.some((x) => norm(x) === norm(j))) out.push(j);
  }
  return out.slice(0, 3);
}
// Fotky postupně od nejpřesnějšího dotazu, dokud nejsou aspoň 3.
async function hledejFotkyPostupne(dotazy, pocet = 8) {
  const out = [], videne = new Set();
  let chyba = null;
  for (const q of [...new Set(dotazy.filter(Boolean))]) {
    try {
      for (const f of await hledejFotkyReels(q, pocet)) if (!videne.has(f.id)) { videne.add(f.id); out.push(f); }
    } catch (e) { chyba = e; }
    if (out.length >= 3) break;
  }
  if (!out.length && chyba) throw chyba;
  return out;
}

// ---------------------------------------------------------------- skóre --

function relevance(v, scena, projekt) {
  const klice = new Set(norm([scena.zaber, scena.text, projekt.tema, ...Object.values(scena.dotazy || {})].join(" "))
    .split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !["hokej", "hockey", "video", "zabery", "footage", "nebo", "kdyz"].includes(w)));
  const text = norm(`${v.nazev} ${v.popis}`);
  let shoda = 0;
  klice.forEach((k) => { if (text.includes(k)) shoda++; });
  let skore = Math.min(70, (shoda / Math.max(4, Math.min(10, klice.size))) * 90);
  const roky = norm(scena.text + " " + scena.zaber).match(/\b(18|19|20)\d{2}\b/g) || [];
  if (roky.some((r) => text.includes(r) || v.rok === r)) skore += 20;
  if (/hockey|hokej|хоккей|ishockey|jääkiekko|eishockey|nhl|iihf/.test(text)) skore += 10;
  if (v.lze?.pouzit) skore += 5;
  if (v.typ !== "foto") skore += 4; // skutečné video má přednost před fotkou
  return Math.max(1, Math.min(100, Math.round(skore)));
}

// Hledání pro jednu scénu ve všech zdrojích a jazycích.
async function hledejProScenu(projekt, scena, jazyky, priZdroji = () => {}) {
  const dotazy = jazyky.map((j) => [j, scena.dotazy?.[j]]).filter(([, q]) => q);
  if (!dotazy.length) dotazy.push(["en", scena.zaber || projekt.tema]);
  const en = scena.dotazy?.en || dotazy[0][1];
  const kratky = en.split(" ").slice(0, 4).join(" ");
  const ulohy = [
    ["Wikimedia Commons", hledejCommons(`${en}`).then((a) => a.length ? a : hledejCommons(`${en.split(" ").slice(0, 3).join(" ")} hockey`))],
    ["Internet Archive", hledejArchiv(`${en} hockey`)],
    ["Fotky", hledejFotkyPostupne([en, kratky, ...jmenaZDotazu(dotazy.map(([, q]) => q).join(" | "))], 8)],
  ];
  if (ytKlic()) {
    for (const [j, q] of dotazy.slice(0, 3)) ulohy.push([`YouTube (${j})`, hledejYouTube(q, j, 6)]);
  } else if (window.DHHledani) {
    // bez klíče: jeden dotaz na scénu (čtečka snese ~20 dotazů za minutu), druhý jazyk jen když první nic nenajde
    const kontext = `${scena.zaber || ""} ${projekt.tema || ""}`;
    ulohy.push(["YouTube", hledejYouTubeBezKlice(dotazy[0][1], dotazy[0][0], 6, kontext)
      .then((a) => (a?.length >= 2 || !dotazy[1] ? a : hledejYouTubeBezKlice(dotazy[1][1], dotazy[1][0], 6, kontext).then((b) => [...(a || []), ...(b || [])])))]);
  }
  const vysledky = [], chyby = [];
  await Promise.all(ulohy.map(async ([nazev, slib]) => {
    try {
      const v = await slib;
      if (v) vysledky.push(...v);
      priZdroji(nazev, v ? v.length : 0);
    } catch (e) { chyby.push(`${nazev}: ${e.message}`); priZdroji(nazev, -1); }
  }));
  const videno = new Set();
  return {
    vysledky: vysledky.filter((v) => !videno.has(v.id) && videno.add(v.id))
      .map((v) => ({ ...v, relevance: v.tema != null ? Math.round((relevance(v, scena, projekt) + v.tema) / 2) : relevance(v, scena, projekt) }))
      .sort((a, b) => b.lze.pouzit - a.lze.pouzit || b.relevance - a.relevance),
    chyby,
  };
}

// ------------------------------------------------------------- knihovna --

function metaVidea(url) {
  return new Promise((ok) => {
    const v = document.createElement("video");
    v.preload = "metadata"; v.muted = true; v.crossOrigin = "anonymous";
    v.onloadedmetadata = () => {
      const meta = { delka: v.duration, sirka: v.videoWidth, vyska: v.videoHeight };
      v.currentTime = Math.min(1, v.duration / 3);
      v.onseeked = () => {
        let nahled = "";
        try {
          const c = document.createElement("canvas");
          c.width = 240; c.height = Math.round(240 * (v.videoHeight / v.videoWidth || 0.56));
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          nahled = c.toDataURL("image/jpeg", 0.7);
        } catch { /* zdroj bez CORS */ }
        ok({ ...meta, nahled, prehratelne: true });
      };
    };
    v.onerror = () => ok({ prehratelne: false });
    v.src = url;
    setTimeout(() => ok({ prehratelne: false, casovyLimit: true }), 20000);
  });
}

// Import vlastních (autorizovaných) souborů.
async function importujSoubor(projekt, soubor) {
  const typ = soubor.type.startsWith("image/") ? "foto" : soubor.type.startsWith("video/") || /\.(mp4|webm|mov|m4v|mkv)$/i.test(soubor.name) ? "video" : null;
  if (!typ) throw new Error(`„${soubor.name}“ není video ani obrázek.`);
  const souborId = await U().ulozSoubor(soubor, { nazev: soubor.name });
  const url = await U().souborUrl(souborId);
  let meta = {};
  if (typ === "video") {
    meta = await metaVidea(url);
    if (!meta.prehratelne) throw new Error(`Video „${soubor.name}“ tenhle prohlížeč neumí přehrát. Převeď ho na MP4 (H.264) nebo WebM.`);
  } else {
    meta = await new Promise((ok) => { const i = new Image(); i.onload = () => ok({ sirka: i.naturalWidth, vyska: i.naturalHeight, nahled: url }); i.onerror = () => ok({}); i.src = url; });
  }
  const id = U().noveId("k");
  projekt.klipy[id] = {
    id, typ, zdroj: "import", nazev: soubor.name.replace(/\.[a-z0-9]+$/i, ""), souborId,
    nahled: meta.nahled || "", delka: meta.delka || null, sirka: meta.sirka, vyska: meta.vyska,
    licence: { stav: "neovereno", nazev: "vlastní import – potvrď práva", autor: "", odkaz: "" },
    puvod: "",
  };
  return projekt.klipy[id];
}

// Stažený soubor k výsledku (např. CC video z YouTube) → klip v knihovně s licencí a autorem z výsledku.
async function importujKVysledku(projekt, soubor, v, { svoleni = false } = {}) {
  const k = await importujSoubor(projekt, soubor);
  k.nazev = v.nazev || k.nazev;
  k.vysledekId = v.id;
  k.puvod = v.stranka || "";
  k.licence = v.licence?.stav === "cc-yt"
    ? { stav: "cc-yt", nazev: "CC BY (YouTube)", autor: v.licence.autor || "", odkaz: v.stranka }
    : svoleni ? { stav: "prava", nazev: "svolení autora potvrzeno", autor: v.licence?.autor || "", odkaz: v.stranka }
    : { ...v.licence, odkaz: v.stranka };
  return k;
}

// ------------------------------------------------ CC video z YouTube přes tvůj počítač --
// Aplikace spustí workflow „yt-cc.yml“ v repozitáři. Ten běží na TVÉM počítači (GitHub runner),
// ověří licenci Creative Commons, stáhne video (nebo jeho úsek) přes yt-dlp a uloží ho do větve
// yt-cc-videa. Odtud si ho aplikace načte – ty nic nestahuješ ani nevybíráš.
const GH_KLIC = "dhpf_github_token";
const ghToken = () => { try { return (localStorage.getItem(GH_KLIC) || "").trim(); } catch { return ""; } };
function ghRepo() {
  const m = location.hostname.match(/^([\w-]+)\.github\.io$/);
  const cesta = location.pathname.split("/").filter(Boolean)[0];
  return m && cesta ? `${m[1]}/${cesta}` : "ggbosky/dhpostfabrika";
}
async function gh(cesta, nastaveni = {}) {
  const r = await fetch(`https://api.github.com/repos/${ghRepo()}${cesta}`, {
    ...nastaveni,
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${ghToken()}`, "X-GitHub-Api-Version": "2022-11-28", ...(nastaveni.headers || {}) },
  });
  if (r.status === 401) throw new Error("GitHub token je neplatný nebo vypršel – vlož nový v Reels → Zdroje záběrů a klíče.");
  if (r.status === 403 && /rate limit/i.test(await r.clone().text())) throw new Error("GitHub teď omezil počet dotazů – zkus to za pár minut.");
  return r;
}
const ytIdZ = (url) => (String(url || "").match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || [])[1];

async function souborZVetve(nazev, json = false) {
  const r = await gh(`/contents/videa/${nazev}?ref=yt-cc-videa`, { headers: { Accept: "application/vnd.github.raw" } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub vrátil ${r.status} při načítání videa.`);
  return json ? r.json() : r.blob();
}

// Je počítač s runnerem připojený? (null = nejde zjistit, token nemá právo na seznam runnerů)
async function runnerOnline() {
  try {
    const r = await gh("/actions/runners");
    if (!r.ok) return null;
    const j = await r.json();
    return (j.runners || []).some((x) => x.status === "online" && (x.labels || []).some((l) => l.name === "yt-dlp"));
  } catch { return null; }
}

// onStav(text) průběžně hlásí, co se děje. Vrací klip v knihovně.
async function nactiCCzYouTube(projekt, v, { od = 0, delka = 0, onStav = () => {}, jenKdyzBezi = false } = {}) {
  if (!ghToken()) throw new Error("Pro načtení z YouTube vlož jednou GitHub token (Reels → Zdroje záběrů a klíče).");
  if (v.licence?.stav !== "cc-yt") throw new Error("Přímo z YouTube jde načíst jen video s licencí ⓒ CC BY.");
  const id = ytIdZ(v.stranka || v.embed);
  if (!id) throw new Error("Z odkazu nejde poznat ID videa.");
  // už stažené (stejné video a úsek) se nestahuje znovu
  let info = await souborZVetve(`${id}.json`, true).catch(() => null);
  const sedi = info && Number(info.od || 0) === Number(od) && Number(info.delka || 0) === Number(delka);
  if (!sedi) {
    if (jenKdyzBezi && await runnerOnline() === false) throw new Error("Počítač s runnerem není připojený – CC videa z YouTube se teď nestáhnou (zapni PC a dej ☁️ Načíst z YouTube).");
    const zadost = `z${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const vetev = (await (await gh("")).json()).default_branch || "main";
    onStav("Posílám žádost na GitHub…");
    const d = await gh("/actions/workflows/yt-cc.yml/dispatches", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref: vetev, inputs: { video: id, od: String(Math.round(od)), delka: String(Math.round(delka)), zadost } }),
    });
    if (d.status === 404) throw new Error("Na GitHubu chybí workflow yt-cc.yml, nebo token nemá přístup k repozitáři.");
    if (d.status === 403) throw new Error("Token nemá oprávnění spouštět Actions (Actions: Read and write).");
    if (d.status !== 204) throw new Error(`GitHub žádost odmítl (${d.status}).`);
    const start = Date.now();
    let beh = null, upozorneno = false;
    while (Date.now() - start < 10 * 60000) {
      await pockej(beh ? 5000 : 3500);
      if (!beh) {
        const r = await (await gh("/actions/workflows/yt-cc.yml/runs?event=workflow_dispatch&per_page=15")).json();
        beh = (r.workflow_runs || []).find((x) => (x.display_title || "").includes(zadost));
        onStav(beh ? "Žádost přijata…" : "Čekám, až GitHub žádost převezme…");
        continue;
      }
      const b = await (await gh(`/actions/runs/${beh.id}`)).json();
      const s = Math.round((Date.now() - start) / 1000);
      if (b.status !== "completed") {
        if (b.status === "queued" && s > 20 && !upozorneno) {
          upozorneno = true;
          if (await runnerOnline() === false) onStav("Tvůj počítač s runnerem není připojený – zapni ho (nebo spusť run.cmd). Žádost počká.");
        }
        onStav(b.status === "queued" ? `Čekám na tvůj počítač… (${s} s)${upozorneno ? " – musí běžet runner" : ""}` : `Tvůj počítač stahuje video z YouTube… (${s} s)`);
        continue;
      }
      if (b.conclusion === "success") break;
      // důvod z poznámek (::error::) ve výsledku úlohy
      let duvod = "";
      try {
        const j = await (await gh(`/actions/runs/${beh.id}/jobs`)).json();
        const job = j.jobs?.[0];
        if (job) {
          const a = await (await gh(`/check-runs/${job.id}/annotations`)).json();
          duvod = (Array.isArray(a) ? a : []).map((x) => x.message).find((m) => m && !/exit code/i.test(m)) || "";
        }
      } catch { /* nic */ }
      if (b.conclusion === "cancelled") throw new Error("Stahování bylo zrušeno (počítač se nepřipojil včas?).");
      throw new Error(duvod ? `Nevyšlo to: ${duvod.slice(0, 300)}` : `Stažení nevyšlo. Detail: ${b.html_url}`);
    }
    if (!beh) throw new Error("GitHub žádost nepřevzal – zkontroluj, že jsou v repozitáři zapnuté Actions.");
    if (Date.now() - start >= 10 * 60000) throw new Error("Počítač se do 10 minut nepřipojil. Zapni ho a spusť runner – žádost na GitHubu počká a pak to zkus znovu.");
    info = await souborZVetve(`${id}.json`, true).catch(() => null);
  }
  onStav("Načítám video do aplikace…");
  const blob = await souborZVetve(`${id}.mp4`);
  if (!blob) throw new Error("Video se na GitHubu nenašlo – zkus to znovu.");
  const soubor = new File([blob], `${id}.mp4`, { type: "video/mp4" });
  const k = await importujKVysledku(projekt, soubor, { ...v, licence: { ...v.licence, autor: info?.kanal || v.licence?.autor } });
  if (info?.licence) k.licence.nazev = `${info.licence.replace(/\s*\(reuse allowed\)/i, "")} (YouTube)`;
  return k;
}

// Výsledek z Commons → klip v knihovně (ověří, že jde načíst do střihu).
async function pridejZVysledku(projekt, v) {
  const existuje = Object.values(projekt.klipy).find((k) => k.vysledekId === v.id);
  if (existuje) return existuje;
  if (!v.lze.stahnout || v.lze.stahnout === "rucne" || !v.url) throw new Error("Tenhle zdroj nejde načíst přímo – otevři ho, stáhni (pokud to licence dovoluje) a importuj soubor.");
  const id = U().noveId("k");
  if (v.typ === "foto") {
    const img = await window.DHAI.nactiWebFoto(v.url);
    projekt.klipy[id] = {
      id, typ: "foto", zdroj: "foto", vysledekId: v.id, nazev: v.nazev, url: v.url,
      nahled: v.nahled, delka: null, sirka: img.naturalWidth, vyska: img.naturalHeight,
      licence: { ...v.licence }, puvod: v.stranka,
    };
    return projekt.klipy[id];
  }
  let url = v.url;
  let meta = await metaVidea(url);
  if (!meta.prehratelne && v.zalozniUrl && v.zalozniUrl !== url) { url = v.zalozniUrl; meta = await metaVidea(url); }
  if (!meta.prehratelne) throw new Error("Video se nepodařilo načíst (formát, nebo zdroj teď omezuje počet stažení). Zkus to za chvíli nebo jiný výsledek.");
  projekt.klipy[id] = {
    id, typ: "video", zdroj: v.zdroj, vysledekId: v.id, nazev: v.nazev, url,
    nahled: v.nahled || meta.nahled, delka: meta.delka || v.delka, sirka: meta.sirka, vyska: meta.vyska,
    licence: { ...v.licence }, puvod: v.stranka,
  };
  return projekt.klipy[id];
}

window.DHReelsZabery = { gh, ghRepo, nactiCCzYouTube, ghToken, GH_KLIC, importujKVysledku, hledejYouTubeBezKlice, hledejWebBezKlice, hledejFotkyReels, JAZYKY, hledejCommons, hledejArchiv, hledejYouTube, hledejWebAI, hledejProScenu, relevance, importujSoubor, pridejZVysledku, metaVidea, ytKlic, casyZPopisu, isoDelka };
})();
