// Volitelný AI pomocník: Claude (Anthropic, placený klíč) nebo Google Gemini (zdarma) – klíče jen v prohlížeči
// a hledání volně použitelných fotek na Wikimedia Commons (bez klíče).
(() => {
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const KLIC = "dhpf_gemini_klic";
// Pořadí podle rychlosti a spolehlivosti ve free tieru (změřeno): 2.5 Flash bez „přemýšlení“ ~5 s,
// 3.1 Flash-Lite ~5 s, 3.6 Flash ~12 s; nejnovější 3.8 umí při přetížení „zamrznout“ i na minuty.
const MODELY = [
  "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash",
  "gemini-3.5-flash", "gemini-3.7-flash", "gemini-3.8-flash",
];
const LIMIT_POKUSU_MS = 40000;   // jeden model nesmí čekat déle (delší texty – carousel, scénář – potřebují čas)
const LIMIT_CELKEM_MS = 100000;  // celý návrh textu
// Pořadí: nejdřív model, který naposledy fungoval (na tomhle klíči), pak ostatní
function poradiModelu(klicUlozeny = "dhpf_gemini_model") {
  const posledni = nacti(klicUlozeny);
  return [...new Set([...(MODELY.includes(posledni) ? [posledni] : []), ...MODELY])];
}

const nacti = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const uloz = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* nic */ } };

const klic = () => nacti(KLIC).trim();
const maGemini = () => !!klic();

// Claude (Anthropic API). Když je klíč vyplněný, má přednost; Gemini zůstává jako záloha.
const CLAUDE_KLIC = "dhpf_claude_klic";
const CLAUDE_MODEL = "dhpf_claude_model";
const CLAUDE_MODELY = {
  "claude-opus-5-5": "Claude Opus 5.5",
  "claude-sonnet-5-5": "Claude Sonnet 5.5",
  "claude-haiku-5-5": "Claude Haiku 5.5",
};
const claudeKlic = () => nacti(CLAUDE_KLIC).trim();
const maClaude = () => !!claudeKlic();
const claudeModel = () => (CLAUDE_MODELY[nacti(CLAUDE_MODEL)] ? nacti(CLAUDE_MODEL) : "claude-opus-5-5");

const maKlic = () => maClaude() || maGemini();

class AIChyba extends Error {}

// ---- limity Gemini (429): co přesně Google hlásí, chvilková pauza modelu, srozumitelná hláška ----
// Placený klíč taky dostává 429 – obvykle jen limit požadavků ZA MINUTU (hlavně u preview modelů).
// Ten se vyřeší pár sekundami čekání. „Bezplatný“ se hlásí jen tehdy, když to Google opravdu napíše (FreeTier).
const gemPauza = new Map(); // model → do kdy ho přeskakovat
const gemDuvod = new Map(); // model → proč (rozbor 429), aby hláška vždy říkala skutečný důvod
// denní limit Googlu se obnovuje o půlnoci tichomořského času = 9:00 u nás (v zimě)
function pristiObnova() {
  const t = new Date(), o = new Date(t);
  o.setUTCHours(8, 0, 0, 0);
  if (o <= t) o.setUTCDate(o.getUTCDate() + 1);
  return o.getTime();
}
function rozborLimitu(telo, predchozi = null) {
  let j = {};
  try { j = JSON.parse(telo); } catch { /* text */ }
  const det = j.error?.details || [];
  const msg = j.error?.message || String(telo || "");
  const cekani = parseFloat(det.find((d) => /RetryInfo/.test(d["@type"] || ""))?.retryDelay || "") || parseFloat((msg.match(/retry in ([\d.]+)\s*s/i) || [])[1] || "") || 0;
  const kvoty = det.filter((d) => /QuotaFailure/.test(d["@type"] || "")).flatMap((d) => d.violations || []).map((v) => `${v.quotaId || ""} ${v.quotaMetric || ""}`).join(" ");
  const r = { cekani, denni: /PerDay/i.test(kvoty) || /per day|daily/i.test(msg), zdarma: /FreeTier|free_tier|free tier/i.test(kvoty + " " + msg), tokeny: /token/i.test(kvoty), kvoty: kvoty.trim().slice(0, 160),
    nula: /limit:\s*0\b/i.test(msg), zprava: msg.replace(/\s+/g, " ").slice(0, 260) };
  if (!predchozi) return r;
  return { cekani: Math.min(predchozi.cekani || 20, r.cekani || 20), denni: predchozi.denni && r.denni, zdarma: predchozi.zdarma || r.zdarma, tokeny: predchozi.tokeny || r.tokeny, kvoty: predchozi.kvoty || r.kvoty,
    nula: predchozi.nula && r.nula, zprava: r.zprava || predchozi.zprava };
}
function poznamenejPretizeni(model) { gemPauza.set(model, Date.now() + 45000); gemDuvod.set(model, { pretizeny: true }); }
const jePretizeny = (...modely) => modely.some((m) => vPauze(m) && gemDuvod.get(m)?.pretizeny);
function spojLimit(a, b) {
  if (!a) return b;
  if (!b) return a;
  return { ...a, ...b, denni: !!((a.denni || a.nula) && (b.denni || b.nula)), zdarma: !!(a.zdarma || b.zdarma), nula: !!(a.nula && b.nula),
    cekani: Math.min(a.cekani || 60, b.cekani || 60), zprava: b.zprava || a.zprava, kvoty: b.kvoty || a.kvoty };
}
function poznamenejLimit(model, r) {
  const do_ = r.nula ? Date.now() + 24 * 3600e3 : r.denni ? pristiObnova() : Date.now() + Math.max(4000, (r.cekani || 15) * 1000);
  gemPauza.set(model, do_); gemDuvod.set(model, r);
  // denní limit a „limit 0“ si pamatuj i po obnovení stránky (ať se Google zbytečně nebombarduje)
  if (r.nula || r.denni) { try { const z = JSON.parse(localStorage.getItem("dhpf_gemini_nedostupne") || "{}"); z[model] = { do: do_, r }; localStorage.setItem("dhpf_gemini_nedostupne", JSON.stringify(z)); } catch { /* nic */ } }
}
// modely, které na tomhle klíči vracejí „limit: 0“, se pamatují i po obnovení stránky
try { const z = JSON.parse(localStorage.getItem("dhpf_gemini_nedostupne") || "{}"); for (const [m, d] of Object.entries(z)) { const x = typeof d === "number" ? { do: d, r: { nula: true } } : d; if (x.do > Date.now()) { gemPauza.set(m, x.do); gemDuvod.set(m, x.r || {}); } } } catch { /* nic */ }
// přeskočený model nese svůj skutečný důvod (denní / bezplatný / limit 0 / minuta)
function duvodPauzy(...modely) {
  const d = modely.map((m) => vPauze(m) && gemDuvod.get(m)).filter(Boolean);
  const nejdel = Math.max(...modely.map((m) => gemPauza.get(m) || 0));
  return { ...(d.find((x) => x.denni || x.nula) || d[0] || {}), cekani: Math.ceil((nejdel - Date.now()) / 1000) };
}
// po změně klíče se zapamatované limity zahodí
function zapomenLimity() { gemPauza.clear(); gemDuvod.clear(); try { localStorage.removeItem("dhpf_gemini_nedostupne"); } catch { /* nic */ } }
const vPauze = (model) => (gemPauza.get(model) || 0) > Date.now();
function limitChyba(r) {
  const obnova = new Date(pristiObnova()).toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" });
  const text = r.denni && r.zdarma
    ? `Google hlásí, že tenhle Gemini klíč běží v BEZPLATNÉM režimu a jeho denní limit je vyčerpaný (obnoví se v ${obnova}). Předplatné Gemini (Google AI Pro / Google One) se na API klíč nevztahuje – v aistudio.google.com → Get API key u projektu tohoto klíče klikni „Set up billing“ (platba za použití). Pak limity zmizí a klíč v aplikaci nech stejný.`
    : r.denni
      ? "Denní limit tohoto Gemini klíče je pro dnešek vyčerpaný (u všech modelů). Limity zvýšíš v aistudio.google.com → Usage & limits (vyšší Tier), nebo vlož Claude klíč."
      : r.nula
        ? `Google říká, že tenhle klíč nemá k těmto modelům přístup (limit 0) – nejspíš u projektu klíče není zapnuté placení. Spusť v Můj styl → AI tlačítko 🩺 Otestovat Gemini.${r.zprava ? ` (Google: ${r.zprava})` : ""}`
        : `Google pořád hlásí limit ${r.tokeny ? "objemu textu (tokenů)" : "počtu požadavků"} za minutu${r.zdarma ? " – klíč je v bezplatném režimu, zapni u něj billing v aistudio.google.com" : ""}. Zkus to znovu za chvilku, nebo spusť 🩺 Otestovat Gemini v Můj styl → AI.${r.kvoty ? ` (Google: ${r.kvoty})` : r.zprava ? ` (Google: ${r.zprava})` : ""}`;
  return Object.assign(new AIChyba(text), { limitInfo: r });
}
async function diagnostikaGemini(prubeh = () => {}) {
  const vysl = [];
  const modely = [...new Set(MODELY)];
  for (const [i, model] of modely.entries()) {
    prubeh(`Testuju ${model} (${i + 1}/${modely.length})…`);
    const radek = { model };
    for (const web of [false, true]) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": klic() },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: web ? "Kdo vyhrál Stanley Cup 2024? Jedno slovo." : "Napiš jen: ok" }] }], ...(web ? { tools: [{ google_search: {} }] } : {}), generationConfig: { maxOutputTokens: 40 } }),
        });
        const telo = await r.text();
        let zprava = "";
        if (!r.ok) { const x = rozborLimitu(telo); zprava = x.kvoty || x.zprava || telo.slice(0, 160); if (r.status === 429) poznamenejLimit(web && !x.nula ? `${model}|web` : model, x); }
        radek[web ? "web" : "text"] = { status: r.status, zprava };
      } catch (e) { radek[web ? "web" : "text"] = { status: 0, zprava: e.message }; }
    }
    vysl.push(radek);
  }
  return vysl;
}

// Minutový limit: počkej, kolik Google řekne (max 30 s), a zkus znovu – nejvýš 2×. Denní limit se nečeká.
async function sCekanimNaLimit(fn) {
  for (let kolo = 0; ; kolo++) {
    try { return await fn(); } catch (e) {
      const r = e?.limitInfo;
      if (!r || r.denni || kolo >= 3) throw e;
      const ms = Math.min(65000, Math.max(3000, (r.cekani || 15) * 1000));
      try { window.DHToast?.(`Gemini: Google chce krátkou pauzu (limit za minutu) – pokračuji sám za ${Math.ceil(ms / 1000)} s, nic nemusíš dělat…`, "info", ms); } catch { /* nic */ }
      await new Promise((ok) => setTimeout(ok, ms + 400));
      for (const m of [...gemPauza.keys()]) { const d = gemDuvod.get(m); if (!d?.denni && !d?.nula) gemPauza.delete(m); } // jen minutové pauzy
    }
  }
}
async function sOpakovanimPretizeni(fn) {
  for (let kolo = 0; ; kolo++) {
    try { return await fn(); } catch (e) {
      const pretizeni = e instanceof AIChyba && !e.limitInfo && /přetížen|pomalu|neodpověděl|neodpovídá|nevrátila/i.test(e.message);
      if (!pretizeni || kolo >= 2) throw e;
      const ms = kolo ? 10000 : 4000;
      try { window.DHToast?.(`Google je teď vytížený – zkouším to znovu za ${ms / 1000} s…`, "info", ms); } catch { /* nic */ }
      await new Promise((ok) => setTimeout(ok, ms));
      for (const m of [...gemPauza.keys()]) if (gemDuvod.get(m)?.pretizeny) gemPauza.delete(m);
    }
  }
}
// Najednou max. 2 požadavky na Gemini (souběžné automatické funkce jinak spouští minutový limit)
let gemBezi = 0;
const gemCekajici = [];
async function gemFronta(fn) {
  if (gemBezi >= 2) await new Promise((ok) => gemCekajici.push(ok));
  gemBezi++;
  try { return await fn(); } finally { gemBezi--; gemCekajici.shift()?.(); }
}

// ------------------------------------------------------------------ Gemini --

async function geminiPrimo({ system, zadani, schema, teplota = 0.9, obrazky = [], limitPokusu = LIMIT_POKUSU_MS, limitCelkem = LIMIT_CELKEM_MS }) {
  if (!maGemini()) throw new AIChyba("Chybí Gemini klíč – vlož ho v záložce Můj styl → AI pomocník.");
  const poradi = poradiModelu(); // naposledy funkční model první; přetížené / vyčerpané se přeskočí
  const konec = Date.now() + limitCelkem;
  let limit = false, chyba = null;

  for (const model of poradi) {
    const zbyva = konec - Date.now();
    if (zbyva < 3000) break;
    if (vPauze(model)) { if (jePretizeny(model)) chyba = new AIChyba(`Model ${model} je přetížený.`); else limit = spojLimit(limit, duvodPauzy(model)); continue; }
    const preruseni = new AbortController();
    const casovac = setTimeout(() => preruseni.abort(), Math.min(zbyva, model === poradi[0] ? limitPokusu : Math.min(limitPokusu, 30000)));
    let odpoved, data;
    try {
      odpoved = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        signal: preruseni.signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": klic() },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [...obrazky.map((o) => ({ inlineData: { mimeType: o.mime, data: o.data } })), { text: zadani }] }],
          generationConfig: {
            responseMimeType: "application/json", responseJsonSchema: schema, temperature: teplota,
            // psaní textu podle zadaných faktů nepotřebuje dlouhé „přemýšlení“ – 2× rychlejší
            ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          },
        }),
      });
      data = odpoved.ok ? await odpoved.json() : null;
    } catch (e) {
      clearTimeout(casovac);
      chyba = e.name === "AbortError" ? new AIChyba(`Model ${model} neodpověděl včas.`) : e;
      continue; // síť / zamrznutí – zkus další model
    }
    clearTimeout(casovac);
    if (odpoved.ok) {
      const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
      if (!text) { chyba = new AIChyba("AI nevrátila žádný text."); continue; }
      try {
        const vysledek = JSON.parse(text);
        uloz("dhpf_gemini_model", model);
        return vysledek;
      } catch { chyba = new AIChyba("AI vrátila neplatnou odpověď."); continue; }
    }
    const telo = await odpoved.text();
    if (odpoved.status === 404) continue;
    if (odpoved.status === 429) { const r = rozborLimitu(telo); poznamenejLimit(model, r); limit = spojLimit(limit, r); continue; }
    if (odpoved.status >= 500) { poznamenejPretizeni(model); chyba = new AIChyba(`Model ${model} je přetížený.`); continue; }
    if (odpoved.status === 400 && /API key|API_KEY/i.test(telo)) throw new AIChyba("Neplatný Gemini klíč. Zkontroluj ho v záložce Můj styl → AI pomocník.");
    if (odpoved.status === 403) throw new AIChyba("Google klíč odmítl (403). Zkontroluj, že je to klíč z aistudio.google.com/apikey.");
    chyba = new AIChyba(`Gemini chyba ${odpoved.status}: ${telo.slice(0, 200)}`);
  }
  if (limit && !(chyba instanceof AIChyba && /neodpověděl|přetížený/.test(chyba.message))) throw limitChyba(limit);
  throw new AIChyba("Google teď odpovídá pomalu (modely jsou přetížené). Zkus to prosím znovu za chvíli.");
}

// Volání s vyhledáváním Google (grounding). Vrací text + zdroje, ze kterých model čerpal.
// Pozn.: hledání nejde kombinovat s JSON režimem, proto se JSON čte z textu.
// casovyLimit: celkový čas na odpověď (ms). Gemini 2.5 Flash bez „přemýšlení“ odpoví i s hledáním
// obvykle do 10 s; při přetížení se zkusí znovu / jiný model, ale nikdy déle než limit.

// ---- náhradní hledání: když Google na klíči nepustí „hledání Googlem“ (grounding), fakta se vezmou z Wikipedie ----
// Wikipedie je zdarma, bez klíče a bez limitů (CORS přes origin=*). Text pak napíše obyčejný Gemini model.
async function wikiHledej(dotaz, jazyk = "cs", pocet = 3) {
  const u = `https://${jazyk}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(dotaz)}&srlimit=${pocet}&format=json&origin=*`;
  const j = await (await fetch(u)).json();
  return (j.query?.search || []).map((x) => ({ jazyk, titulek: x.title }));
}
async function wikiText(jazyk, titulek, max = 7000) {
  const u = `https://${jazyk}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(titulek)}&format=json&origin=*`;
  const j = await (await fetch(u)).json();
  const str = Object.values(j.query?.pages || {})[0];
  if (!str?.extract) return null;
  return { titulek: `${str.title} – Wikipedie`, uri: `https://${jazyk}.wikipedia.org/wiki/${encodeURIComponent(str.title.replace(/ /g, "_"))}`, text: str.extract.slice(0, max) };
}
// odkazy na Wikipedii v zadání se přečtou přímo
function wikiOdkazy(text) {
  return [...String(text || "").matchAll(/https?:\/\/(\w{2,3})\.(?:m\.)?wikipedia\.org\/wiki\/([^\s?#)"']+)/g)].map((m) => ({ jazyk: m[1], titulek: decodeURIComponent(m[2]).replace(/_/g, " ") }));
}
// obyčejný text z Gemini (bez nástrojů) – funkční modely se střídají, limity jako jinde
async function geminiText({ system, zadani, teplota = 0.3, casovyLimit = 60000 }) {
  const konec = Date.now() + casovyLimit;
  let limit = null, chyba = null;
  for (const model of poradiModelu("dhpf_gemini_model")) {
    if (konec - Date.now() < 3000) break;
    if (vPauze(model)) { if (jePretizeny(model)) chyba = new AIChyba(`Model ${model} je přetížený.`); else limit = spojLimit(limit, duvodPauzy(model)); continue; }
    const stop = new AbortController(), casovac = setTimeout(() => stop.abort(), Math.min(45000, konec - Date.now()));
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: stop.signal, headers: { "Content-Type": "application/json", "x-goog-api-key": klic() },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: zadani }] }],
          generationConfig: { temperature: teplota, ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}) } }),
      });
      clearTimeout(casovac);
      const telo = await r.text();
      if (r.ok) {
        const t = (JSON.parse(telo).candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
        if (t) { uloz("dhpf_gemini_model", model); return t; }
        chyba = new AIChyba("AI nevrátila žádný text."); continue;
      }
      if (r.status === 429) { const x = rozborLimitu(telo); poznamenejLimit(model, x); limit = spojLimit(limit, x); continue; }
      if (r.status === 400 && /API key|API_KEY/i.test(telo)) throw new AIChyba("Neplatný Gemini klíč. Zkontroluj ho v záložce Můj styl → AI pomocník.");
      if (r.status === 404) continue;
      if (r.status >= 500) poznamenejPretizeni(model);
      chyba = new AIChyba(`Model ${model} je přetížený (${r.status}).`);
    } catch (e) { clearTimeout(casovac); if (e instanceof AIChyba) throw e; chyba = e; }
  }
  if (limit) throw limitChyba(limit);
  throw chyba instanceof AIChyba ? chyba : new AIChyba("Gemini teď neodpovídá, zkus to za chvíli.");
}
// Přečte článek z odkazu: Wikipedie přes její API, ostatní weby přes čtečku r.jina.ai (vrací čistý text, CORS povolený).
async function prectiOdkaz(url, max = 9000) {
  const wiki = wikiOdkazy(url)[0];
  if (wiki) { const x = await wikiText(wiki.jazyk, wiki.titulek, max); if (x) return x; }
  let surovy;
  if (window.DHHledani) {
    try { surovy = await window.DHHledani.ctecka(url, { limit: 20000 }); } catch (e) { throw new Error(`Odkaz se nepodařilo načíst (${e.message}).`); }
  } else {
    const r = await fetch(`https://r.jina.ai/${url}`);
    if (!r.ok) throw new Error(`Odkaz se nepodařilo načíst (${r.status}).`);
    surovy = await r.text();
  }
  const t = surovy
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")          // obrázky
    .replace(/\[([^\]]*)\]\((?:[^()]|\([^)]*\))*\)/g, "$1") // odkazy → jen text
    .replace(/^(URL Source|Markdown Content|Published Time):.*$/gim, "")
    .replace(/\n{3,}/g, "\n\n").trim();
  const titulek = (t.match(/^Title:\s*(.+)$/m) || [])[1] || url;
  return { titulek: titulek.trim(), uri: url, text: t.replace(/^Title:.*$/m, "").trim().slice(0, max) };
}
const odkazyZTextu = (t) => [...new Set((String(t || "").match(/https?:\/\/[^\s"'<>)…]+/g) || []).map((u) => u.replace(/[.,;!?]+$/, "")).filter((u) => /^https?:\/\/[^/]+\.[a-z]{2,}/i.test(u)))];

// Téma ze zadání pro vyhledávač, když AI dotazy nedala: první věcný řádek bez odkazů a pokynů, max ~12 slov.
function temaZadani(zadani) {
  const radek = String(zadani || "").replace(/https?:\/\/\S+/g, " ").split("\n").map((r) => r.replace(/^[^:]{0,25}:\s*/, "").trim())
    .find((r) => r.length > 8 && !/^(odpověz|formát|vrať|napiš|pravidla|důležité|json)/i.test(r)) || "";
  return radek.split(/\s+/).slice(0, 12).join(" ");
}

async function hledatPresWikipedii({ system, zadani, teplota = 0.3, priTextu = null }) {
  // 1) co hledat: odkazy ze zadání + konkrétní články od AI + náhodné hokejové články (pestrost)
  const strany = wikiOdkazy(zadani);
  let dotazy = [];
  try {
    const t = await geminiText({
      system: "Jsi rešeršista hokejové redakce. Odpovídáš jen JSON polem, nic jiného.",
      zadani: `Úkol pro rešerši:\n${zadani.slice(0, 2500)}\n\nNavrhni 6 NÁZVŮ KONKRÉTNÍCH ČLÁNKŮ na Wikipedii, ze kterých se dá úkol splnit – jména hráčů, klubů, turnajů, slavných zápasů, rekordů nebo sezón (např. "Wayne Gretzky", "Zázrak na ledě", "Série století 1972", "Seznam rekordů NHL"). Žádné obecné fráze. Polovinu z české Wikipedie, polovinu z anglické. Respektuj upřesnění a vynech témata, která úkol vylučuje.\nPřidej i 2 KONKRÉTNÍ DOTAZY DO VYHLEDÁVAČE (jméno + rok/klub/událost, např. "Jaromír Jágr Nagano 1998 finále") s "jazyk":"web".\nFormát: [{"q":"název článku","jazyk":"cs"},{"q":"article title","jazyk":"en"},{"q":"dotaz do vyhledávače","jazyk":"web"}]`,
      teplota: 0.9,
    });
    let d = null;
    try { d = jsonZTextu(t); } catch { d = null; }
    if (d && !Array.isArray(d)) d = Object.values(d).find(Array.isArray) || [];
    dotazy = (d || []).map((x) => (typeof x === "string" ? { q: x, jazyk: /[ěščřžýáíéůú]/i.test(x) ? "cs" : "en" } : x)).filter((x) => x?.q).slice(0, 8);
    if (!dotazy.length) dotazy = [...t.matchAll(/"([^"]{3,60})"/g)].map((m) => ({ q: m[1], jazyk: /[ěščřžýáíéůú]/i.test(m[1]) ? "cs" : "en" })).filter((x) => !/^(q|jazyk|cs|en)$/.test(x.q)).slice(0, 6);
  } catch (e) { if (e?.limitInfo) throw e; console.warn("Wikipedie – dotazy od AI nevyšly:", e?.message); }
  let wikiChyba = null;
  const hledej = async (q, jazyk, pocet, nahodne = false) => {
    try {
      const u = `https://${jazyk}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=${pocet}${nahodne ? "&srsort=random" : ""}&srnamespace=0&format=json&origin=*`;
      const r = await fetch(u);
      if (!r.ok) { wikiChyba = `Wikipedie odpověděla ${r.status}`; return []; }
      const j = await r.json();
      return (j.query?.search || []).map((x) => ({ jazyk, titulek: x.title }));
    } catch (e) { wikiChyba = "Wikipedie je nedostupná (síť)"; return []; }
  };
  const webDotazy = dotazy.filter((d) => d.jazyk === "web").map((d) => d.q).slice(0, 2);
  dotazy = dotazy.filter((d) => d.jazyk !== "web").slice(0, 6);
  if (!webDotazy.length) { const t = temaZadani(zadani); if (t) webDotazy.push(t); }
  for (const d of dotazy) strany.push(...await hledej(d.q, d.jazyk === "en" ? "en" : "cs", 2));
  // náhodné hokejové články: když AI dotazy nevyšly, nebo pro pestrost u obecného zadání
  if (strany.length < 3 || !wikiOdkazy(zadani).length) {
    const cesky = /česk|extralig|reprezentac|\bcz\b/i.test(zadani) && !/světov/i.test(zadani);
    const nahodne = cesky
      ? [["lední hokej hráč", "cs"], ["extraliga ledního hokeje sezóna", "cs"], ["mistrovství světa v ledním hokeji", "cs"]]
      : [["ice hockey player NHL", "en"], ["Stanley Cup Final", "en"], ["lední hokej", "cs"], ["Ice Hockey World Championships", "en"]];
    for (const [q, jazyk] of nahodne) strany.push(...await hledej(q, jazyk, 2, true));
  }
  // 2) texty článků (bez duplicit a seznamů rozcestníků), max 7 – odkazy od redaktora první
  const videne = new Set(), podklady = [];
  for (const u of odkazyZTextu(zadani).filter((x) => !/wikipedia\.org/.test(x)).slice(0, 3)) {
    try { const x = await prectiOdkaz(u, 7000); if (x?.text?.length > 80) { podklady.push(x); videne.add(u); } } catch { /* další */ }
  }
  // web bez klíče (DuckDuckGo → Brave): jen stránky k tématu, max 3, a i jejich text musí k tématu sedět
  let webNalez = 0;
  const H = window.DHHledani;
  if (H) {
    for (const q of webDotazy) {
      if (webNalez >= 3) break;
      let nalez = [];
      try { nalez = await H.hledejWeb(q, { pocet: 6, kontext: zadani.slice(0, 600) }); } catch { continue; }
      for (const v of nalez.filter((x) => !/youtube\.com|youtu\.be/.test(x.domena))) {
        const wiki = wikiOdkazy(v.url)[0];
        if (wiki) { if (!strany.some((st) => st.jazyk === wiki.jazyk && st.titulek === wiki.titulek)) strany.unshift(wiki); continue; } // Wikipedie jde svou cestou níž
        if (webNalez >= 3 || videne.has(v.url)) continue;
        videne.add(v.url);
        try {
          const x = await prectiOdkaz(v.url, 6000);
          if (x?.text?.length > 300 && H.shoda(`${x.titulek} ${x.text.slice(0, 5000)}`, q) >= H.PRAH) { podklady.push(x); webNalez++; }
        } catch { /* další */ }
      }
    }
  }
  for (const st of strany) {
    const k = `${st.jazyk}:${st.titulek}`;
    if (podklady.some((p) => p.titulek === `${st.titulek} – Wikipedie` && p.uri.includes(`${st.jazyk}.wikipedia`))) continue;
    if (videne.has(k) || podklady.length >= 7 || /rozcestník|disambiguation/i.test(st.titulek)) continue;
    videne.add(k);
    try { const x = await wikiText(st.jazyk, st.titulek, podklady.length ? 4500 : 8000); if (x && x.text.length > 400) podklady.push(x); } catch (e) { wikiChyba = wikiChyba || "Wikipedie je nedostupná (síť)"; }
  }
  if (!podklady.length) throw new AIChyba(wikiChyba
    ? `Hledání Googlem na tvém klíči nejde a ${wikiChyba} – zkus to prosím za chvíli znovu.`
    : "Hledání Googlem na tvém klíči nejde a na webu ani na Wikipedii jsem k tomu nenašel nic, co by sedělo k tématu. Zkus zadání upřesnit (jméno hráče, klub, rok).");
  // 3) odpověď jen z podkladů
  const text = await geminiText({
    system: `${system}\n\nDŮLEŽITÉ: Máš jen PODKLADY níže (články z webu a Wikipedie). Fakta, čísla a data ber VÝHRADNĚ z nich. Co v nich není, nepiš (nebo to označ jako neověřené). Jako zdroje uváděj tyto články.`,
    zadani: `${zadani}\n\nPODKLADY (web a Wikipedie):\n${podklady.map((p, i) => `[${i + 1}] ${p.titulek} (${p.uri})\n${p.text}`).join("\n\n---\n\n")}`,
    teplota,
  });
  priTextu?.(text);
  return { text, zdroje: podklady.map((p) => ({ titulek: p.titulek, uri: p.uri })), podpory: [], dotazy: [...webDotazy, ...dotazy.map((d) => d.q)], wikipedie: true, web: webNalez };
}

async function hledatNaWebuGemini({ system, zadani, teplota = 0.3, casovyLimit = 30000, obrazky = [], odkazy = false }) {
  if (!maGemini()) throw new AIChyba("Chybí Gemini klíč – vlož ho v záložce Můj styl → AI pomocník.");
  const konec = Date.now() + casovyLimit;
  const poradi = poradiModelu("dhpf_gemini_model_web");
  let limit = false, chyba = null, bezHledani = null, rozpocet = 512;
  for (const model of poradi) {
    const zbyva = konec - Date.now();
    if (zbyva < 3000) break;
    if (vPauze(model) || vPauze(`${model}|web`)) { if (jePretizeny(model)) chyba = new AIChyba(`Model ${model} je přetížený.`); else limit = spojLimit(limit, duvodPauzy(model, `${model}|web`)); continue; }
    const preruseni = new AbortController();
    const casovac = setTimeout(() => preruseni.abort(), Math.min(zbyva, 30000));
    let odpoved;
    try {
      odpoved = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        signal: preruseni.signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": klic() },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [...obrazky.map((o) => ({ inlineData: { mimeType: o.mime, data: o.data } })), { text: zadani }] }],
          // odkazy: model si přečte i stránky, jejichž adresy jsou v zadání (URL context)
          tools: odkazy ? [{ google_search: {} }, { url_context: {} }] : [{ google_search: {} }],
          generationConfig: {
            temperature: teplota,
            // bez dlouhého „přemýšlení“ – výrazně rychlejší odpověď
            // Bez „přemýšlení“ model často vůbec nehledá a odpoví z paměti (bez zdrojů) – proto aspoň krátké.
            ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: rozpocet } } : {}),
          },
        }),
      });
    } catch (e) {
      clearTimeout(casovac);
      chyba = e.name === "AbortError" ? new AIChyba("Hledání trvalo moc dlouho.") : e;
      continue;
    }
    clearTimeout(casovac);
    if (odpoved.ok) {
      const data = await odpoved.json();
      const kandidat = data.candidates?.[0] || {};
      const text = (kandidat.content?.parts || []).map((p) => p.text || "").join("");
      const gm = kandidat.groundingMetadata || {};
      const zdroje = (gm.groundingChunks || []).map((c) => ({ titulek: c.web?.title || c.web?.domain || "zdroj", uri: c.web?.uri || "" }));
      if (!text) { chyba = new AIChyba("AI nevrátila žádný text."); continue; }
      const vysledek = {
        text,
        zdroje,
        podpory: (gm.groundingSupports || []).map((s) => ({ text: s.segment?.text || "", indexy: s.groundingChunkIndices || [] })),
        dotazy: gm.webSearchQueries || [],
        nactene: (kandidat.urlContextMetadata?.urlMetadata || []).map((m) => ({
          url: m.retrievedUrl || "", ok: /SUCCESS/i.test(m.urlRetrievalStatus || "") })),
      };
      // Model odpověděl bez hledání na webu → jeden pokus s delším přemýšlením (pokud zbývá čas).
      if (!zdroje.length && !bezHledani && konec - Date.now() > 12000) { bezHledani = vysledek; rozpocet = 1024; continue; }
      uloz("dhpf_gemini_model_web", model);
      return zdroje.length || !bezHledani ? vysledek : bezHledani;
    }
    const telo = await odpoved.text();
    if (odpoved.status === 404) continue;
    if (odpoved.status === 429) { const r = rozborLimitu(telo); poznamenejLimit(`${model}|web`, r); limit = spojLimit(limit, r); continue; }
    if (odpoved.status >= 500) { poznamenejPretizeni(model); chyba = new AIChyba(`Model ${model} je přetížený.`); continue; }
    if (odpoved.status === 400 && /API key|API_KEY/i.test(telo)) throw new AIChyba("Neplatný Gemini klíč. Zkontroluj ho v záložce Můj styl → AI pomocník.");
    if (odpoved.status === 403) throw new AIChyba("Google klíč odmítl (403).");
    chyba = new AIChyba(`Gemini chyba ${odpoved.status}: ${telo.slice(0, 160)}`);
  }
  if (bezHledani) return bezHledani;
  if (Date.now() >= konec - 3000) throw new AIChyba("Google teď odpovídá pomalu (je přetížený). Zkus to prosím znovu za chvíli.");
  if (limit || (!bezHledani && chyba)) {
    try { return await hledatPresWikipedii({ system, zadani, teplota }); }
    catch (e) { if (limit && !(e instanceof AIChyba && /Wikipedii/.test(e.message))) throw e.limitInfo ? e : limitChyba(limit); throw e; }
  }
  throw chyba instanceof AIChyba ? chyba : new AIChyba("Gemini teď neodpovídá, zkus to za chvíli.");
}

// Hledání s průběžnou odpovědí (streaming): priTextu(text) se volá s každým kouskem textu,
// zdroje přijdou v posledním kousku. Po vypršení limitu vrátí to, co stihlo dorazit.
async function hledatNaWebuProudGemini({ system, zadani, priTextu = () => {}, teplota = 0.3, casovyLimit = 30000 }) {
  if (!maGemini()) throw new AIChyba("Chybí Gemini klíč – vlož ho v záložce Můj styl → AI pomocník.");
  const konec = Date.now() + casovyLimit;
  const poradi = poradiModelu("dhpf_gemini_model_web");
  let limit = false, chyba = null;
  for (const model of poradi) {
    if (konec - Date.now() < 4000) break;
    if (vPauze(model) || vPauze(`${model}|web`)) { if (jePretizeny(model)) chyba = new AIChyba(`Model ${model} je přetížený.`); else limit = spojLimit(limit, duvodPauzy(model, `${model}|web`)); continue; }
    const preruseni = new AbortController();
    const casovac = setTimeout(() => preruseni.abort(), konec - Date.now());
    let text = "", gm = null;
    try {
      const odpoved = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
        method: "POST",
        signal: preruseni.signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": klic() },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: zadani }] }],
          tools: [{ google_search: {} }],
          generationConfig: {
            temperature: teplota,
            // krátké „přemýšlení“: přesnější fakta, ale pořád odpověď kolem 15–20 s
            ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 512 } } : {}),
          },
        }),
      });
      if (!odpoved.ok) {
        clearTimeout(casovac);
        const telo = await odpoved.text();
        if (odpoved.status === 429) { const r = rozborLimitu(telo); poznamenejLimit(`${model}|web`, r); limit = spojLimit(limit, r); continue; }
        if (odpoved.status === 404) continue;
        if (odpoved.status >= 500) { poznamenejPretizeni(model); chyba = new AIChyba(`Model ${model} je přetížený.`); continue; }
        if (odpoved.status === 400 && /API key|API_KEY/i.test(telo)) throw new AIChyba("Neplatný Gemini klíč. Zkontroluj ho v záložce Můj styl → AI pomocník.");
        chyba = new AIChyba(`Gemini chyba ${odpoved.status}: ${telo.slice(0, 160)}`);
        continue;
      }
      const ctenar = odpoved.body.getReader();
      const dekoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await ctenar.read();
        if (done) break;
        buffer += dekoder.decode(value, { stream: true });
        let i;
        while ((i = buffer.indexOf("\n")) >= 0) {
          const radek = buffer.slice(0, i).trim();
          buffer = buffer.slice(i + 1);
          if (!radek.startsWith("data:")) continue;
          let kus;
          try { kus = JSON.parse(radek.slice(5)); } catch { continue; }
          const k = kus.candidates?.[0] || {};
          const novy = (k.content?.parts || []).map((p) => p.text || "").join("");
          if (novy) { text += novy; priTextu(text); }
          if (k.groundingMetadata?.groundingChunks?.length) gm = k.groundingMetadata;
        }
      }
      clearTimeout(casovac);
    } catch (e) {
      clearTimeout(casovac);
      if (e instanceof AIChyba) throw e;
      if (!text) { chyba = e.name === "AbortError" ? new AIChyba("Hledání trvalo moc dlouho.") : e; continue; }
      // vypršel limit uprostřed odpovědi – vrátíme, co stihlo dorazit
    }
    if (!text) { chyba = new AIChyba("AI nevrátila žádný text."); continue; }
    gm = gm || {};
    return {
      text,
      zdroje: (gm.groundingChunks || []).map((c) => ({ titulek: c.web?.title || c.web?.domain || "zdroj", uri: c.web?.uri || "" })),
      podpory: (gm.groundingSupports || []).map((s) => ({ text: s.segment?.text || "", indexy: s.groundingChunkIndices || [] })),
      dotazy: gm.webSearchQueries || [],
      preruseno: Date.now() >= konec - 50,
    };
  }
  if (limit || chyba) {
    try { return await hledatPresWikipedii({ system, zadani, teplota, priTextu }); }
    catch (e) { if (limit && !(e instanceof AIChyba && /Wikipedii/.test(e.message))) throw e.limitInfo ? e : limitChyba(limit); throw e; }
  }
  if (Date.now() >= konec - 4000) throw new AIChyba("Google teď odpovídá pomalu (je přetížený). Zkus to prosím znovu za chvíli.");
  throw chyba instanceof AIChyba ? chyba : new AIChyba("Gemini teď neodpovídá, zkus to za chvíli.");
}


// ------------------------------------------------------------------ Claude --
// Oficiální Anthropic SDK přímo v prohlížeči (klíč zůstává v tomhle prohlížeči a jde jen na api.anthropic.com).

let sdkSlib = null;
async function claudeKlient() {
  if (!sdkSlib) {
    sdkSlib = import("https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.8.0/+esm").catch(() => {
      sdkSlib = null;
      throw new AIChyba("Nepodařilo se načíst knihovnu pro Claude – zkontroluj připojení a zkus to znovu.");
    });
  }
  const m = await sdkSlib;
  const Anthropic = m.default || m.Anthropic;
  return new Anthropic({ apiKey: claudeKlic(), dangerouslyAllowBrowser: true, maxRetries: 1 });
}

function claudeChyba(e) {
  if (e instanceof AIChyba) return e;
  const s = e?.status;
  const text = String(e?.error?.error?.message || e?.message || "");
  if (e?.name === "AbortError" || e?.name === "APIUserAbortError") return new AIChyba("Claude neodpověděl včas, zkus to znovu.");
  if (s === 401) return new AIChyba("Neplatný Claude klíč. Zkontroluj ho v záložce Můj styl → AI pomocník.");
  if (/credit balance/i.test(text)) return new AIChyba("Na Anthropic účtu došel kredit. Dobij ho v Anthropic Console → Billing.");
  if (s === 403) return new AIChyba("Anthropic klíč odmítl (403) – klíč nemá oprávnění.");
  if (s === 429) return new AIChyba("Claude: moc požadavků najednou, zkus to za minutu.");
  if (s === 529 || s >= 500) return new AIChyba("Claude je teď přetížený, zkus to za chvíli.");
  if (s === 400) return new AIChyba(`Claude odmítl požadavek: ${text.slice(0, 200)}`);
  if (!s) return new AIChyba("Claude je teď nedostupný (síť). Zkus to znovu.");
  return new AIChyba(`Claude chyba ${s}: ${text.slice(0, 200)}`);
}

// Strukturovaný výstup Claude chce u každého objektu additionalProperties: false
// a nepodporuje číselné/délkové limity → schéma z Gemini se upraví.
const NEPODPOROVANE = new Set(["minimum", "maximum", "minLength", "maxLength", "maxItems", "pattern", "propertyOrdering", "nullable"]);
function prisneSchema(s) {
  if (Array.isArray(s)) return s.map(prisneSchema);
  if (!s || typeof s !== "object") return s;
  const o = {};
  for (const [k, v] of Object.entries(s)) {
    if (NEPODPOROVANE.has(k) || (k === "minItems" && v > 1)) continue;
    o[k] = k === "properties"
      ? Object.fromEntries(Object.entries(v).map(([n, p]) => [n, prisneSchema(p)]))
      : prisneSchema(v);
  }
  if (o.type === "object") {
    o.additionalProperties = false;
    if (o.properties) o.required = Object.keys(o.properties);
  }
  return o;
}

// Jedno volání se streamováním. Text chodí průběžně do priTextu; po vypršení limitu
// se vrátí, co stihlo dorazit. pause_turn (dlouhé hledání) se automaticky dokončí.
async function claudeVolani({ system, zadani, nastaveni = {}, casovyLimit, priTextu, obrazky = [] }) {
  const klient = await claudeKlient();
  const preruseni = new AbortController();
  const casovac = setTimeout(() => preruseni.abort(), casovyLimit);
  const obsah = obrazky.length
    ? [...obrazky.map((o) => ({ type: "image", source: { type: "base64", media_type: o.mime, data: o.data } })), { type: "text", text: zadani }]
    : zadani;
  const zpravy = [{ role: "user", content: obsah }];
  const bloky = [];
  let text = "", posledni = null;
  try {
    for (let kolo = 0; kolo < 4; kolo++) {
      const proud = klient.messages.stream({
        model: claudeModel(),
        max_tokens: 16000,
        system,
        messages: zpravy,
        ...nastaveni,
      }, { signal: preruseni.signal });
      proud.on("text", (kus) => { text += kus; try { priTextu?.(text); } catch { /* UI */ } });
      proud.on("contentBlock", (b) => bloky.push(b));
      posledni = await proud.finalMessage();
      if (posledni.stop_reason !== "pause_turn") break;
      zpravy.push({ role: "assistant", content: posledni.content });
    }
  } catch (e) {
    clearTimeout(casovac);
    if (preruseni.signal.aborted) {
      if (text) return { text, bloky, preruseno: true };
      throw new AIChyba("Claude neodpověděl včas, zkus to znovu.");
    }
    throw claudeChyba(e);
  }
  clearTimeout(casovac);
  if (posledni?.stop_reason === "refusal") throw new AIChyba("Claude tenhle požadavek odmítl zpracovat. Zkus ho přeformulovat.");
  if (!text.trim()) throw new AIChyba("Claude nevrátil žádný text, zkus to znovu.");
  return { text, bloky, preruseno: false };
}

async function claudeJson({ system, zadani, schema, obrazky = [] }) {
  const r = await claudeVolani({
    system,
    zadani,
    obrazky,
    casovyLimit: 120000,
    nastaveni: { output_config: { effort: "low", format: { type: "json_schema", schema: prisneSchema(schema) } } },
  });
  if (r.preruseno) throw new AIChyba("Claude neodpověděl včas, zkus to znovu.");
  try { return JSON.parse(r.text); } catch { return jsonZTextu(r.text); }
}

const POKYN_ZDROJE = `

Fakta hledej nástrojem web_search. Do každého JSON objektu, který obsahuje fakta, přidej pole "zdroje_url":
seznam přesných URL z výsledků hledání, které ta fakta dokládají (jen URL, které ti hledání opravdu vrátilo).
Odpověz jen požadovaným výstupem, bez úvodu a bez komentáře.`;

const klicUrl = (u) => String(u || "").trim().replace(/#.*$/, "").replace(/\/+$/, "").replace(/^http:/, "https:");
const domena = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "zdroj"; } };

function textObjektu(x) {
  if (Array.isArray(x)) return x.map(textObjektu).join(" ");
  if (x && typeof x === "object") return Object.entries(x).filter(([k]) => k !== "zdroje_url").map(([, v]) => textObjektu(v)).join(" ");
  return typeof x === "string" || typeof x === "number" ? String(x) : "";
}

// Odpověď Claude → stejný tvar jako u Gemini: { text, zdroje, podpory, dotazy }.
function claudeVysledek({ text, bloky, preruseno }) {
  const nalezene = new Map(); // klíč URL → URL z výsledků hledání
  const dotazy = [], nactene = [];
  for (const b of bloky) {
    if (b.type === "server_tool_use" && b.input?.query) dotazy.push(b.input.query);
    if (b.type === "web_fetch_tool_result") {
      const c = b.content || {};
      const url = c.url || c.content?.source?.url || "";
      const ok = c.type === "web_fetch_result";
      nactene.push({ url, ok, chyba: ok ? "" : (c.error_code || "nepřečteno") });
      if (ok && url) nalezene.set(klicUrl(url), url);
    }
    if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      b.content.forEach((r) => { if (r?.url) nalezene.set(klicUrl(r.url), r.url); });
    }
  }
  const zdroje = [], index = new Map();
  const pridej = (url) => {
    const k = klicUrl(url);
    if (!/^https:\/\//.test(k)) return -1;
    if (nalezene.size && !nalezene.has(k)) return -1; // jen URL, které hledání opravdu vrátilo
    if (!index.has(k)) {
      const uri = nalezene.get(k) || url;
      index.set(k, zdroje.length);
      zdroje.push({ titulek: domena(uri), uri });
    }
    return index.get(k);
  };
  const podpory = [];
  for (const b of bloky) {
    if (b.type !== "text" || !b.citations?.length) continue;
    const indexy = b.citations.map((c) => pridej(c.url)).filter((i) => i >= 0);
    if (indexy.length) podpory.push({ text: b.text, indexy });
  }
  const projdi = (x) => {
    if (Array.isArray(x)) { x.forEach(projdi); return; }
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x.zdroje_url)) {
      const indexy = x.zdroje_url.map(pridej).filter((i) => i >= 0);
      if (indexy.length) podpory.push({ text: textObjektu(x), indexy });
    }
    Object.entries(x).forEach(([k, v]) => { if (k !== "zdroje_url") projdi(v); });
  };
  objektyZTextu(text).forEach(projdi);
  const blok = text.match(/```(?:json)?\s*(\[[\s\S]*?\])\s*```/i) || text.match(/^\s*(\[[\s\S]*\])\s*$/);
  if (blok) { try { projdi(JSON.parse(blok[1])); } catch { /* objekty už prošly výše */ } }
  return { text, zdroje, podpory, dotazy, nactene, preruseno };
}

// odkazy: Claude si může přečíst i stránky, jejichž adresy jsou v zadání (nástroj web_fetch).
async function claudeWeb({ system, zadani, priTextu, casovyLimit, hledani = 4, obrazky = [], odkazy = false }) {
  const r = await claudeVolani({
    system: system + POKYN_ZDROJE,
    zadani,
    priTextu,
    casovyLimit,
    obrazky,
    nastaveni: {
      tools: [
        { type: "web_search_20260209", name: "web_search", max_uses: hledani },
        ...(odkazy ? [{ type: "web_fetch_20260209", name: "web_fetch", max_uses: 4 }] : []),
      ],
      output_config: { effort: "low" },
    },
  });
  return claudeVysledek(r);
}

// --------------------------------------------- výběr poskytovatele + záloha --

// Claude bez kreditu / s neplatným klíčem: 6 h se přeskakuje (pro tenhle klíč) a jde se rovnou na Gemini –
// Gemini tak dostane celý čas a nečeká se zbytečně na odmítnutí.
const KLIC_CLAUDE_STOP = "dhpf_claude_stop";
const otiskKlice = () => { const k = claudeKlic(); return k ? `${k.length}:${k.slice(-6)}` : ""; };
function claudeZastaven() {
  try { const z = JSON.parse(localStorage.getItem(KLIC_CLAUDE_STOP) || "null"); return z && z.klic === otiskKlice() && z.do > Date.now() ? z : null; } catch { return null; }
}
function zastavClaude(duvod) {
  try { localStorage.setItem(KLIC_CLAUDE_STOP, JSON.stringify({ klic: otiskKlice(), do: Date.now() + 6 * 3600e3, duvod })); } catch { /* nic */ }
  try { window.DHToast?.(`${duvod} Do té doby píše Gemini (Claude se zkusí znovu za 6 h nebo po změně klíče).`, "info", 7000); } catch { /* nic */ }
}
async function sZalohou(claudeFn, geminiFn) {
  if (maClaude() && !(maGemini() && claudeZastaven())) {
    try { return await claudeFn(); } catch (e) {
      if (!maGemini()) throw e;
      if (/došel kredit|Neplatný Claude klíč/i.test(e?.message || "")) zastavClaude(e.message);
      console.warn("Claude selhal, zkouším Gemini:", e?.message);
      try { return await geminiFn(); } catch (e2) {
        throw new AIChyba(/došel kredit/i.test(e.message) ? `Claude: na Anthropic účtu došel kredit a Gemini teď taky neprošlo – ${e2.message}` : `${e.message} (Záloha Gemini taky selhala: ${e2.message})`);
      }
    }
  }
  if (!maGemini()) throw new AIChyba("Chybí AI klíč – vlož Claude nebo Gemini klíč v záložce Můj styl → AI pomocník.");
  return geminiFn();
}

const gemini = (o) => sZalohou(() => claudeJson(o), () => sOpakovanimPretizeni(() => sCekanimNaLimit(() => gemFronta(() => geminiPrimo(o)))));
const hledatNaWebu = (o) => sZalohou(
  () => claudeWeb({ ...o, casovyLimit: Math.max(o.casovyLimit || 30000, 90000) }),
  () => sOpakovanimPretizeni(() => sCekanimNaLimit(() => gemFronta(() => hledatNaWebuGemini({ ...o, casovyLimit: Math.max(o.casovyLimit || 30000, 60000) })))));
const hledatNaWebuProud = (o) => sZalohou(
  () => claudeWeb({ ...o, casovyLimit: Math.max(o.casovyLimit || 30000, 40000), hledani: 3 }),
  () => sOpakovanimPretizeni(() => sCekanimNaLimit(() => gemFronta(() => hledatNaWebuProudGemini({ ...o, casovyLimit: Math.max(o.casovyLimit || 30000, 60000) })))));

// ------------------------------------------------------ obrázky pro AI a z AI --

// Libovolný obrázek (HTMLImageElement / canvas / Blob / File) → JPEG base64 pro AI (max. delší strana `max` px).
async function obrazekProAI(zdroj, max = 1280, kvalita = 0.85) {
  let el = zdroj;
  if (zdroj instanceof Blob) {
    el = await new Promise((ok, chyba) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => chyba(new AIChyba("Obrázek se nepodařilo načíst."));
      img.src = URL.createObjectURL(zdroj);
    });
  }
  const w = el.naturalWidth || el.width, h = el.naturalHeight || el.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d").drawImage(el, 0, 0, c.width, c.height);
  let url;
  try { url = c.toDataURL("image/jpeg", kvalita); } catch { throw new AIChyba("Obrázek z cizího webu nejde poslat AI (chybí povolení CORS) – nahraj ho jako soubor."); }
  return { mime: "image/jpeg", data: url.split(",")[1] };
}

// Generování obrázků: zdarma přes Pollinations (bez klíče) nebo placeně přes Gemini (Nano Banana).
const KLIC_OBR_MODEL = "dhpf_obr_model";
const OBR_MODELY = {
  "pollinations": { nazev: "Zdarma – Pollinations (bez klíče, bez placení)", cena: 0, zdarma: true },
  "gemini-nano-banana-2.1": { nazev: "Nano Banana 2.1 – nejlepší poměr cena/kvalita (doporučeno)", cena: 0.0504 },
  "gemini-3-pro-image": { nazev: "Nano Banana Pro – nejvyšší kvalita, složité kompozice", cena: 0.134 },
  "gemini-3.1-flash-image": { nazev: "Nano Banana 2 (3.1 Flash Image)", cena: 0.101 },
  "gemini-3.1-flash-lite-image": { nazev: "Nano Banana 2 Lite – nejlevnější (jen 1K)", cena: 0.0336, velikost: "1K" },
};
const obrModel = () => (OBR_MODELY[nacti(KLIC_OBR_MODEL)] ? nacti(KLIC_OBR_MODEL) : "pollinations");
const obrZdarma = (m = obrModel()) => !!OBR_MODELY[m]?.zdarma;

// Pollinations: anonymní přístup = 1 obrázek / ~15 s a malé logo vpravo dole (to se ořízne).
let pollPosledni = 0;
async function generujZdarma({ prompt, casovyLimit = 150000, onStav }) {
  const text = prompt.replace(/\s+/g, " ").trim().slice(0, 1500);
  const seed = Math.floor(Math.random() * 1e9);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(text)}?width=1280&height=800&seed=${seed}&nologo=true&safe=true`;
  for (let pokus = 0; pokus < 4; pokus++) {
    const cekat = pollPosledni + 16000 - Date.now();
    if (cekat > 0) { onStav?.(`Bezplatný generátor povoluje 1 obrázek za 15 s – čekám ${Math.ceil(cekat / 1000)} s…`); await pockej(cekat); }
    pollPosledni = Date.now();
    onStav?.("Generuji obrázek zdarma (Pollinations)… obvykle 10–40 s");
    const preruseni = new AbortController();
    const casovac = setTimeout(() => preruseni.abort(), casovyLimit);
    let r;
    try { r = await fetch(url, { signal: preruseni.signal }); }
    catch (e) { clearTimeout(casovac); throw new AIChyba(e.name === "AbortError" ? "Generování obrázku trvalo moc dlouho, zkus to znovu." : "Bezplatný generátor (Pollinations) je nedostupný – zkus to za chvíli."); }
    clearTimeout(casovac);
    if (r.status === 429 || r.status === 503 || r.status === 502) {
      const s = Math.min(60, Math.max(16, +r.headers.get("Retry-After") || 20));
      onStav?.(`Generátor je vytížený – zkusím to znovu za ${s} s…`);
      pollPosledni = Date.now() + s * 1000 - 16000;
      continue;
    }
    if (!r.ok) throw new AIChyba(`Bezplatný generátor vrátil chybu ${r.status}. Zkus to znovu nebo uprav koncept.`);
    const blob = await r.blob();
    if (!/^image\//.test(blob.type)) throw new AIChyba("Bezplatný generátor nevrátil obrázek. Zkus to znovu.");
    return { blob: await oriznNa169(blob), model: "pollinations", cena: 0 };
  }
  throw new AIChyba("Bezplatný generátor je teď přetížený – zkus to za pár minut.");
}

// Ořízne spodní pruh (logo služby) a vystředí výřez 16:9 v rozlišení 1280×720.
async function oriznNa169(blob) {
  const img = await new Promise((ok, chyba) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => chyba(new AIChyba("Obrázek z generátoru nejde načíst.")); i.src = URL.createObjectURL(blob); });
  const w = img.naturalWidth, h = img.naturalHeight * 0.92;
  let sw = w, sh = (w * 9) / 16;
  if (sh > h) { sh = h; sw = (h * 16) / 9; }
  const c = document.createElement("canvas");
  c.width = 1280; c.height = 720;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (w - sw) / 2, Math.max(0, (h - sh) / 2), sw, sh, 0, 0, 1280, 720);
  URL.revokeObjectURL(img.src);
  return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.93));
}

async function generujObrazek({ prompt, obrazky = [], model = obrModel(), pomer = "16:9", velikost, casovyLimit = 150000, onStav }) {
  if (OBR_MODELY[model]?.zdarma) return generujZdarma({ prompt, casovyLimit, onStav });
  if (!maGemini()) throw new AIChyba("Generování obrázků běží přes Google Gemini – vlož Gemini klíč v Můj styl → AI pomocník (a v Google AI Studio zapni placení).");
  velikost = velikost || OBR_MODELY[model]?.velikost || "2K";
  const casti = [...obrazky.map((o) => ({ inlineData: { mimeType: o.mime, data: o.data } })), { text: prompt }];
  // Pokusy od nejúplnějšího nastavení; když API nějaké pole nezná, zkusí se bez něj.
  const varianty = [
    { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: pomer, imageSize: velikost } },
    { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: pomer } },
    { responseModalities: ["TEXT", "IMAGE"] },
  ];
  let posledni = null;
  for (const generationConfig of varianty) {
    const preruseni = new AbortController();
    const casovac = setTimeout(() => preruseni.abort(), casovyLimit);
    let r, j;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        signal: preruseni.signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": klic() },
        body: JSON.stringify({ contents: [{ role: "user", parts: casti }], generationConfig }),
      });
      j = await r.json().catch(() => ({}));
    } catch (e) {
      clearTimeout(casovac);
      throw new AIChyba(e.name === "AbortError" ? "Generování obrázku trvalo moc dlouho, zkus to znovu." : "Gemini je nedostupný (síť).");
    }
    clearTimeout(casovac);
    const zprava = String(j?.error?.message || "");
    if (!r.ok) {
      if (r.status === 400 && /imageSize|imageConfig|aspectRatio|responseModalities|Unknown name|Invalid JSON payload/i.test(zprava)) { posledni = zprava; continue; }
      if (r.status === 404) throw new AIChyba(`Model ${model} není dostupný – vyber jiný v Můj styl → AI pomocník.`);
      if (/free.?tier|billing|limit: ?0|paid/i.test(zprava) || r.status === 403) {
        throw new AIChyba("Gemini klíč nemá zapnuté placení – obrázky se v bezplatném režimu negenerují. V Google AI Studio (aistudio.google.com → Billing) zapni placení; jeden obrázek stojí cca 0,03–0,13 USD.");
      }
      if (r.status === 429) throw new AIChyba("Gemini: vyčerpaný limit požadavků, zkus to za chvíli.");
      if (r.status === 400 && /API key/i.test(zprava)) throw new AIChyba("Neplatný Gemini klíč.");
      throw new AIChyba(`Gemini (obrázek) chyba ${r.status}: ${zprava.slice(0, 200)}`);
    }
    if (j.promptFeedback?.blockReason) throw new AIChyba(`Gemini odmítl zadání (${j.promptFeedback.blockReason}). Zkus jiný koncept nebo použij skutečnou fotku.`);
    const casti2 = j.candidates?.[0]?.content?.parts || [];
    const obr = casti2.find((p) => (p.inlineData || p.inline_data)?.data);
    if (!obr) {
      const duvod = j.candidates?.[0]?.finishReason;
      const text = casti2.map((p) => p.text || "").join(" ").trim();
      throw new AIChyba(`Model nevrátil obrázek${duvod && duvod !== "STOP" ? ` (${duvod})` : ""}${text ? `: ${text.slice(0, 160)}` : ""}. Zkus koncept upravit nebo použít skutečnou fotku.`);
    }
    const d = obr.inlineData || obr.inline_data;
    const bin = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0));
    return { blob: new Blob([bin], { type: d.mimeType || d.mime_type || "image/png" }), model, cena: OBR_MODELY[model]?.cena ?? null };
  }
  throw new AIChyba(`Gemini nepřijal nastavení obrázku: ${String(posledni).slice(0, 200)}`);
}

// Všechny celé JSON objekty nejvyšší úrovně z (i nedokončeného) textu.
function objektyZTextu(text) {
  const out = [];
  let hloubka = 0, zacatek = -1, vRetezci = false, escape = false;
  for (let i = 0; i < text.length; i++) {
    const z = text[i];
    if (vRetezci) {
      if (escape) escape = false;
      else if (z === "\\") escape = true;
      else if (z === '"') vRetezci = false;
      continue;
    }
    if (z === '"') vRetezci = true;
    else if (z === "{") { if (hloubka === 0) zacatek = i; hloubka++; }
    else if (z === "}" && hloubka > 0) {
      hloubka--;
      if (hloubka === 0 && zacatek >= 0) {
        try { out.push(JSON.parse(text.slice(zacatek, i + 1))); } catch { /* poškozený kus */ }
        zacatek = -1;
      }
    }
  }
  return out;
}

// JSON z odpovědi typu "…```json [ … ] ```…".
function jsonZTextu(text) {
  const blok = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let kus = blok ? blok[1] : text;
  const zacatek = kus.search(/[[{]/);
  const konec = Math.max(kus.lastIndexOf("]"), kus.lastIndexOf("}"));
  if (zacatek < 0 || konec < zacatek) throw new AIChyba("AI nevrátila data v očekávaném tvaru, zkus to znovu.");
  kus = kus.slice(zacatek, konec + 1);
  try { return JSON.parse(kus); } catch { throw new AIChyba("AI vrátila poškozená data, zkus to znovu."); }
}

const normalizuj = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Zdroje, o které se opírá daný kus textu (podle groundingSupports).
// Úsek odpovědi se přiřadí, když většina jeho slov je i v textu položky.
function zdrojeProText(vysledek, textPolozky) {
  const slovaCile = new Set(normalizuj(textPolozky).split(" ").filter((w) => w.length >= 3));
  // podklady z Wikipedie: článek patří k tématu, když se jeho název (nebo jeho slova) objeví v textu tématu
  if (vysledek.wikipedie) {
    const shody = (vysledek.zdroje || []).filter((z) => {
      const sl = normalizuj(z.titulek.replace(/ – Wikipedie$/, "")).split(" ").filter((w) => w.length >= 3);
      return sl.length && sl.filter((w) => slovaCile.has(w)).length / sl.length >= 0.5;
    });
    const vid = new Set();
    return (shody.length ? shody : (vysledek.zdroje || []).slice(0, 2)).filter((z) => !vid.has(z.titulek) && vid.add(z.titulek)).slice(0, 3);
  }
  const indexy = new Set();
  for (const p of vysledek.podpory) {
    const slova = normalizuj(p.text.replace(/"[a-z_]+"\s*:/gi, " ")).split(" ").filter((w) => w.length >= 3);
    if (slova.length < 3) continue;
    const shoda = slova.filter((w) => slovaCile.has(w)).length / slova.length;
    // úsek odpovědi může pokrývat víc položek najednou → stačí, když položka leží celá v úseku
    const slovaUseku = new Set(slova);
    const pokryti = slovaCile.size ? [...slovaCile].filter((w) => slovaUseku.has(w)).length / slovaCile.size : 0;
    if (shoda >= 0.7 || pokryti >= 0.75) p.indexy.forEach((i) => indexy.add(i));
  }
  const videne = new Set();
  return [...indexy].map((i) => vysledek.zdroje[i]).filter((z) => z && !videne.has(z.titulek) && videne.add(z.titulek));
}

// Popis stylu z naučeného profilu pro prompt.
function stylDoPromptu() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem("dhpf_profil")); } catch { /* nic */ }
  if (!p) {
    return "Styl účtu: vyprávěcí popisky podle vzoru výše – začátek podmětem a definující větou, 2–4 odstavce souvislostí, " +
      "bez emoji, bez otázky na konci, 4–6 hashtagů malými písmeny (#hokej + druh + konkrétní téma).";
  }
  return [
    `Styl naučený z ${p.pocet} reálných postů účtu:`,
    `- průměrná délka ${p.prumerZnaku} znaků (jen orientačně – řiď se pravidly popisků výše)`,
    `- hashtagy v každém postu: ${p.stale.join(" ") || "žádné"}; obvykle ${p.pocetTagu} hashtagů; časté: ${p.hashtagy.slice(0, 15).join(" ")}`,
    "- emoji ani otázku na konci nepoužívej (nový styl popisků má přednost před starými posty)",
  ].filter(Boolean).join("\n");
}

function dnes() {
  const d = new Date();
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}


// HOOKY, KTERÉ ZASTAVÍ SCROLL: osvědčené zahraniční vzorce (short-form video, carousely, popisky) převedené na hokejovou historii.
// Platí pro všechny výstupy aplikace (posty, carousely, reels, stories, výročí, promo grafiky, miniatury, YouTube).
// Každý vzorec má krátký název – AI ho uvádí u variant („vzorec“), aby šlo porovnat, co na účtu funguje.
const HOOK_VZORCE = [
  ["Nikdo o tom nemluví", "Tohle se o Naganu skoro neříká.", "skrytá souvislost, kterou fanoušek nezná"],
  ["Výsledek napřed", "Tenhle nájezd poslal Kanadu z boje o zlato.", "pointa hned na začátku, příběh vysvětluje JAK"],
  ["Kontrast nahoře a dole", "Jednička draftu. O pět let později bez klubu.", "vzestup a pád v jedné větě"],
  ["Šokující číslo", "1 921 bodů v NHL. Víc má jen Gretzky.", "konkrétní číslo + „a přesto“"],
  ["Odvážné tvrzení", "Nagano nebyl největší úspěch českého hokeje.", "tvrzení, se kterým část lidí nesouhlasí (a obsah ho obhájí)"],
  ["Mýtus a pravda", "Myslíš, že Hašek chytal jen reflexy? Omyl.", "rozbití rozšířené představy"],
  ["Otázka, na kterou chceš odpověď", "Proč Jágra po roce 2018 už nepodepsal žádný klub NHL?", "konkrétní otázka s konkrétním člověkem, ne obecná"],
  ["Konkrétní okamžik", "Zbývá [čas] a [tým] prohrává o gól.", "vhoď diváka do scény (čas, skóre, místo)"],
  ["Kdyby", "Kdyby Hašek v Naganu nechytil ani jeden nájezd…", "alternativní historie"],
  ["Tajemství ze zákulisí", "Co se dělo v kabině o přestávce finále 1998.", "pohled za dveře, kam se fanoušek nedostane"],
  ["Poslední a první", "Poslední Čech, který [výjimečný čin].", "výjimečnost, která už se nemusí opakovat"],
  ["Srovnání A vs B", "Hašek vs Roy. Čísla rozhodnou.", "dvě jména, divák si hned vybere stranu"],
  ["Výzva identitě", "Jestli fandíš Kometě, tohle musíš znát.", "osloví konkrétní skupinu fanoušků (sdílení)"],
  ["Číslovaný seznam", "3 rekordy, které už nikdo nepřekoná.", "slib přehledného obsahu (ukládání)"],
  ["Chyba a poučení", "Největší omyl v historii draftu NHL.", "něčí chyba, která se dá pojmenovat"],
  ["Nečekaná příčina", "Kvůli [malá věc] se změnila pravidla NHL.", "malá věc → velký důsledek"],
  ["Tohle je důvod, proč", "Tohle je důvod, proč brankáři nosí masky.", "vysvětlení věci, kterou všichni znají"],
  ["Vsadím se, že nevíš", "Vsadím se, že nevíš, kdo dal první gól v O2 areně.", "osobní výzva divákovi (komentáře)"],
  ["Rekord s háčkem", "Rekord, který vydržel jen [krátká doba].", "rekord s nečekaným detailem"],
  ["Před a po", "[rok]: neznámý junior. [rok]: kapitán mistrů světa.", "dvě data, celý příběh mezi nimi"],
];

const HOOKY = `HOOKY, KTERÉ ZASTAVÍ SCROLL (platí pro KAŽDÝ výstup):
První řádek / první obrazovka / první 1–2 s rozhodují, jestli člověk zůstane. Hook musí:
- být KONKRÉTNÍ: jméno, klub, číslo, rok nebo okamžik. Obecné věty („Legenda na světové úrovni“, „Příběh, který…“) nefungují.
- otevřít SMYČKU zvědavosti, kterou obsah zavře (odpověď až dál, ale vždy přijde). Slib, který obsah nesplní, je zakázaný.
- mít napětí: kontrast, zvrat, číslo s háčkem, odvážné tvrzení nebo otázku, na kterou fanoušek MUSÍ znát odpověď.
- být krátký: na obrazovce max 8 slov, v popisku jedna věta.
VZORCE (u variant vždy použij RŮZNÉ vzorce a napiš název vzorce). Příklady ukazují FORMU: jména, čísla a [hranaté závorky]
nahraď fakty z podkladů, nikdy nepřebírej fakt z příkladu bez ověření:
${HOOK_VZORCE.map(([n, p, k], i) => `${i + 1}. ${n}: „${p}“ (${k})`).join("\n")}
RETENCE (aby lidi zůstali až do konce):
- Každých 3–5 s ve videu / na každém slidu nový mini háček: zvrat, číslo, „Jenže…“, „O rok později…“. Žádná hluchá místa.
- Otevřená smyčka z hooku se zavře až u pointy; mezitím otevři ještě jednu menší („a to nebylo to nejdivnější“ je zakázané – místo toho konkrétní fakt).
- Na konci slidu carouselu věta, která táhne na další (nedokončený zvrat, otázka, číslo).
INTERAKCE (aby lidi reagovali):
- Komentář: ManyChat klíčové slovo nebo otázka, na kterou jde odpovědět jedním jménem, číslem či slovem.
- Uložení: dej důvod si to uložit (žebříček, čísla, fakta navíc). Sdílení: osloví konkrétní skupinu („fanoušek Komety“, „kdo pamatuje Nagano“).
ZAKÁZANÉ (výjimka: reel ve formátu „Věděl jsi?“ má vlastní pravidla): „Věděli jste, že“, „Sleduj až do konce“, „Tohle tě dostane“, „Nebudeš věřit“, vymyšlená procenta („99 % lidí neví“),
lži a přehánění, které fakta nepotvrdí, clickbait bez pointy.`;

// Destilát marketingskills (Corey Haines, MIT: social, short-form video, copywriting, marketing-psychology) pro Instagram.
const MARKETING = `MARKETING PLAYBOOK (cíl: noví sledující – ukládání, sdílení, komentáře):
- Příběh má přednost před taktikou: konkrétní člověk, konflikt, rozuzlení. Algoritmus jen zesílí dobrý příběh.
- První řádek / první sekunda musí zastavit scroll: zvědavost (nečekaná příčina), pád nebo vzestup, kontrast, konkrétní číslo
  uvnitř věty. Úvod musí obsah splnit, jinak lidi odejdou a dosah spadne.
- Instagram nejvíc odměňuje ULOŽENÍ, SDÍLENÍ (poslání kamarádovi) a komentáře: dej důvod si to uložit (fakta, data, žebříček),
  poslat dál („tohle musí vidět každý fanoušek Komety“) a napsat komentář (klíčové slovo pro bonus).
- Psychologie: otevřená smyčka (odpověď až na konci), sociální důkaz (čísla, rekordy), kontrast, nostalgie, česká a slovenská hokejová hrdost.
- Žádné AI tells: „není to X, je to Y“, „žádné X, žádné Y“, otázka a hned odpověď („Výsledek? …“), dvojtečková odhalení,
  prázdné fráze, emoji jako odrážky, engagement bait („Přečti si to znovu.“).

${HOOKY}`;

// Pravidla popisků pro všechny texty: vyprávěcí styl účtu (podle vzoru redaktora).
const COPY = `JAK PSÁT POPISKY PRO @denik_hokeje – vyprávěcí styl „hokejového dokumentu“: věcně, klidně, s kontextem.

VZOR STYLU (napsal ho redaktor účtu – převezmi FORMU, nikdy obsah):
"""
IIHF. Organizace, bez které bychom si dnes už více než 100 let nemohli představit mezinárodní hokej, jak ho dnes vidíme.

Organizace, která vznikla v roce 1908 v Paříži čistě jako evropský projekt, ve kterém bylo zúčastněno 5 zemí – Francie, Belgie, Švýcarsko, Velká Británie a Bohemia (tehdejší část Habsburské říše, ze které se později stalo Československo), až po dnešních 84 členů. To je 84 zemí, které mají svůj hokejový svaz uznávaný mezinárodní federací.

Dnes řídí mezinárodní turnaje mužů, žen, juniorů a řadu dalších věkových kategorií i disciplín ledního hokeje.

Je také součástí rozhodovacího procesu, kdy určuje a schvaluje, který hráč může hrát a kde.
"""

ZAČÁTEK (první odstavec) – podle vzoru „IIHF. Organizace, bez které…“:
- Začni PODMĚTEM příběhu a tečkou: jméno hráče, týmu, organizace, turnaje, místa nebo věci
  („Jaromír Jágr.“, „Kometa Brno.“, „Nagano.“, „Zahnutá čepel.“, „Zimní stadion Štvanice.“).
- Hned za ním JEDNA definující věta, čím je výjimečný a proč na něm záleží. Tahle věta je HOOK: postav ji podle jednoho ze vzorců
  v části HOOKY níže (kontrast, výsledek napřed, nečekaná příčina, číslo s háčkem uvnitř věty, nikdo o tom nemluví…):
  „Hráč, který…“, „Klub, jenž…“, „Turnaj, na který…“, „Muž, bez kterého by…“, „Gól, po kterém…“.
- NIKDY nezačínej číslem, letopočtem ani datem („44 zápasů.“, „1998.“, „27. dubna…“, „Před 30 lety…“),
  otázkou ani emoji. Zakázané začátky: „Věděli jste“, „Dnes si připomeneme“, „Pojďme“, „Neuvěřitelný příběh“, „Legenda“.
- Žádný clickbait, žádné vykřičníky, žádné basic věty typu „Byl to skvělý hráč.“

TĚLO:
- 2–4 odstavce oddělené prázdným řádkem, každý 1–3 věty.
- Vyprávěj souvislosti: jak to vzniklo, co se stalo, proč to bylo důležité, co z toho zůstalo dodnes.
- Fakta (roky, čísla, jména, týmy) zasaď do vět, nevypisuj je jako seznam. Čísla patří dovnitř textu, ne na začátek.
- Co mladší fanoušek nemusí znát, krátce vysvětli – klidně v závorce („Bohemia (tehdejší část Habsburské říše…)“).
- Důležité číslo můžeš zopakovat a rozvést („…84 členů. To je 84 zemí, které…“).
- Tón: znalý vypravěč – spisovně, věcně, plynule, bez patosu, bez superlativů a bez fanouškovského pokřikování.
- Poslední odstavec příběh uzavře: význam, odkaz nebo souvislost s dneškem.
- ŽÁDNÁ otázka na fanoušky ani obecná výzva („sdílejte“, „co vy na to“, „souhlasíte?“).
- JEDINÁ výzva je ManyChat řádek těsně PŘED hashtagy (samostatný odstavec):
  „Napiš SLOVO do komentářů a pošlu ti do zpráv ODMĚNA.“ – SLOVO = jedno slovo z tématu VERZÁLKAMI bez diakritiky
  (JAGR, NAGANO, HASEK, KOMETA), ODMĚNA = konkrétní bonus, který se vejde do zprávy (pokračování příběhu,
  5 faktů navíc, zákulisí, kvíz). Nikdy neslibuj PDF, soutěže ani slevy.
- NADČASOVOST: text musí platit i za rok – žádné „dnes“, „včera“, „tento týden“, „letos“, „před X lety“ ani aktuální tabulky;
  piš konkrétní roky („v roce 1998“). Výjimka: zadání je výslovně výročí nebo aktuální zpráva.

EMOJI: žádné.
DÉLKA bez hashtagů: zhruba 400–800 znaků (podle toho, kolik je ověřených faktů – nic nenatahuj vatou).
HASHTAGY: 4–6, malými písmeny bez diakritiky: obecný (#hokej), druh (#historie, #rekord…) a konkrétní k tématu
(#iihf, #jagr, #nhl, #mistrovstvisveta, #kometabrno). Žádné obecné #sport #instagood.

${MARKETING}`;

// Špatný začátek popisku (číslo, datum, otázka, emoji nebo otřepaná fráze)?
function spatnyZacatek(text) {
  const prvni = String(text || "").trim().split(/\n/)[0].trim();
  if (!prvni) return false;
  return /^[\d„"“(]/.test(prvni) || /^\p{Extended_Pictographic}/u.test(prvni) || /\?\s*$/.test(prvni) ||
    /^(věděli|dnes|před\s+\d|pojďme|neuvěřiteln|legenda|tohle|víte)/i.test(prvni);
}

const PRAVIDLA = `Pravidla:
- Piš česky, přirozeně, bez AI frází („v dnešním příspěvku“, „pojďme se podívat“).
- NEVYMÝŠLEJ fakta. Výsledky, statistiky, citace, přestupy, data a jména uváděj jen ze zadání nebo
  z toho, co bezpečně víš z historie. Kde údaj chybí, napiš [DOPLNIT: co] a uveď to v k_overeni.
- Do k_overeni dej i každé tvrzení, které by si měl redaktor před zveřejněním ověřit.
- Dotazy na fotky jsou pro Wikimedia Commons: KRÁTKÉ, 2–4 slova, bez diakritiky, hlavně celé jméno
  hráče, klubu nebo arény (např. "Dominik Hasek", "David Pastrnak", "HC Kometa Brno", "O2 Arena Prague",
  "Lokomotiv Yaroslavl"). Žádné roky, popisy situací ani emoji.`;

// --------------------------------------------------------- Wikimedia Commons --

function textZHtml(html) {
  return new DOMParser().parseFromString(html || "", "text/html").body.textContent.replace(/\s+/g, " ").trim();
}

const UA = "DHPostFabrika/1.0 (https://ggbosky.github.io/dhpostfabrika/)";
const pockej = (ms) => new Promise((r) => setTimeout(r, ms));
const mezipamet = new Map();

// Wikimedia omezuje počet dotazů (429): všechny dotazy jdou frontou s rozestupem a čekáním podle Retry-After.
let wmFronta = Promise.resolve(), wmPosledni = 0;
function wikimediaFetch(url) {
  const uloha = wmFronta.then(async () => {
    for (let pokus = 0; pokus < 4; pokus++) {
      const cekat = wmPosledni + 650 - Date.now();
      if (cekat > 0) await pockej(cekat);
      wmPosledni = Date.now();
      let r;
      try { r = await fetch(url, { headers: { "Api-User-Agent": UA } }); }
      catch (e) { if (pokus >= 2) throw e; await pockej(3000 * (pokus + 1)); continue; } // 429 bez CORS hlaviček vypadá jako chyba sítě
      if (r.status !== 429 && r.status !== 503) return r;
      if (pokus === 3) return r;
      await pockej(Math.min(20, Math.max(2, +r.headers.get("Retry-After") || 4 * (pokus + 1))) * 1000);
    }
  });
  wmFronta = uloha.catch(() => {});
  return uloha;
}

async function hledejWikimedia(q, pocet) {
  const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
    action: "query", format: "json", origin: "*",
    generator: "search", gsrsearch: `${q} filetype:bitmap`, gsrnamespace: "6", gsrlimit: String(pocet),
    prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: "1600",
    iiextmetadatafilter: "Artist|LicenseShortName",
  });
  const r = await wikimediaFetch(url);
  if (!r.ok) throw new AIChyba(r.status === 429 ? "Wikimedia teď omezuje počet dotazů – zkus to za minutu" : `Wikimedia ${r.status}`);
  const data = await r.json();
  const stranky = Object.values(data.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  return stranky.map((s) => {
    const ii = s.imageinfo?.[0];
    if (!ii || !/jpeg|png|webp/.test(ii.mime || "") || Math.min(ii.width, ii.height) < 500) return null;
    const m = ii.extmetadata || {};
    const velka = ii.thumburl || ii.url;
    return {
      url: velka,
      nahled: velka.replace(/\/\d+px-([^/]+)$/, "/400px-$1"),
      stranka: ii.descriptionurl,
      autor: textZHtml(m.Artist?.value) || "neznámý autor",
      licence: textZHtml(m.LicenseShortName?.value) || "viz Wikimedia",
      zdroj: "Wikimedia Commons",
      nazev: s.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, ""),
      sirka: ii.width, vyska: ii.height,
    };
  }).filter(Boolean);
}

function licenceOpenverse(r) {
  const l = (r.license || "").toLowerCase();
  if (l === "cc0") return "CC0";
  if (l === "pdm") return "volné dílo";
  return `CC ${l.toUpperCase()} ${r.license_version || ""}`.trim();
}

async function hledejOpenverse(q, pocet) {
  const r = await fetch("https://api.openverse.org/v1/images/?" + new URLSearchParams({
    q, page_size: String(Math.min(pocet, 20)), license_type: "commercial,modification", mature: "false",
  }));
  if (!r.ok) throw new AIChyba(`Openverse ${r.status}`);
  const data = await r.json();
  return (data.results || [])
    .filter((x) => x.url && !(x.width && x.height && Math.min(x.width, x.height) < 500))
    .map((x) => ({
      url: x.url,
      nahled: x.thumbnail || x.url,
      stranka: x.foreign_landing_url,
      autor: x.creator || "neznámý autor",
      licence: licenceOpenverse(x),
      zdroj: x.source === "wikimedia" || x.provider === "wikimedia" ? "Wikimedia Commons" : (x.source || x.provider || "Openverse").replace(/^./, (c) => c.toUpperCase()),
      nazev: x.title || "fotka",
      sirka: x.width || 0, vyska: x.height || 0,
    }));
}

// Volně použitelné fotky: nejdřív Wikimedia Commons, při chybě nebo prázdném výsledku Openverse.
async function hledejFotky(dotaz, pocet = 16) {
  const q = (dotaz || "").trim();
  if (!q) return [];
  if (mezipamet.has(q)) return mezipamet.get(q);
  let vysledky = [];
  try { vysledky = await hledejWikimedia(q, pocet); } catch { /* zkus Openverse */ }
  if (!vysledky.length) {
    try { vysledky = await hledejOpenverse(q, pocet); } catch (e) {
      if (!vysledky.length) throw new AIChyba("Hledání fotek teď nefunguje (Wikimedia i Openverse odmítly). Zkus to za chvíli, nebo nahraj vlastní fotku.");
    }
  }
  mezipamet.set(q, vysledky);
  return vysledky;
}

function nactiWebFotoJednou(url) {
  return new Promise((ok, chyba) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => chyba(new AIChyba("Fotku se nepodařilo stáhnout."));
    img.src = url;
  });
}

async function nactiWebFoto(url) {
  try { return await nactiWebFotoJednou(url); } catch {
    await pockej(1500); // Wikimedia občas krátce omezí počet stažení
    return nactiWebFotoJednou(url);
  }
}

// "#denikhokeje壮#hokej", "hokej", "#Hokej" → ["#denikhokeje", "#hokej"]
function staleHashtagy() {
  try {
    const p = JSON.parse(localStorage.getItem("dhpf_profil"));
    if (p?.stale?.length) return p.stale;
  } catch { /* nic */ }
  return ["#hokej"];
}

function cisteHashtagy(seznam) {
  const out = [], videne = new Set();
  const stale = staleHashtagy().map((t) => t.replace(/^#/, "").toLowerCase());
  for (const polozka of [...staleHashtagy(), ...(seznam || [])]) {
    for (const kus of String(polozka).split(/[#,]+/)) {
      const tag = kus.replace(/[^\p{Script=Latin}\p{N}_]/gu, "");
      if (tag.length < 2 || videne.has(tag.toLowerCase())) continue;
      // překlepy značkových hashtagů typu #denikhokejeme
      if (stale.some((s) => s.length >= 6 && tag.toLowerCase() !== s && tag.toLowerCase().startsWith(s))) continue;
      videne.add(tag.toLowerCase());
      out.push("#" + tag);
    }
  }
  return out.slice(0, 30);
}

const kredit = (f) => `📸 Foto: ${f.autor} / ${f.zdroj}, ${f.licence}`;

// Dialog s mřížkou fotek. Vrací {img, foto} nebo null.
function vyberFoto(vychoziDotaz) {
  return new Promise((hotovo) => {
    let dlg = $("#fotoDialog");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "fotoDialog";
      dlg.innerHTML = `
        <form method="dialog" class="dlg-hlava">
          <b>Najít fotku (volně použitelné fotky z Wikimedia Commons a Openverse)</b>
          <button class="ikona" value="zavrit" aria-label="Zavřít">✕</button>
        </form>
        <div class="radek dlg-hledat"><input id="fdDotaz" placeholder="např. Kometa Brno ice hockey"><button type="button" class="btn small" id="fdHledej">Hledat</button></div>
        <p class="muted dlg-info" id="fdInfo"></p>
        <div class="dlg-mrizka" id="fdMrizka"></div>`;
      document.body.appendChild(dlg);
    }
    const info = $("#fdInfo", dlg), mrizka = $("#fdMrizka", dlg), vstup = $("#fdDotaz", dlg);
    let vysledky = [];
    let poradi = 0;
    const hledej = async () => {
      const moje = ++poradi;
      info.textContent = "Hledám…";
      mrizka.innerHTML = "";
      try {
        const nalezene = await hledejFotky(vstup.value);
        if (moje !== poradi) return; // mezitím začalo novější hledání
        vysledky = nalezene;
        info.textContent = vysledky.length
          ? "Klikni na fotku. U každé se do popisku přidá autor a licence (podmínka použití)."
          : "Nic jsem nenašel. Zkus jiný dotaz – celé jméno hráče, klubu nebo arény, případně anglicky.";
        mrizka.innerHTML = vysledky.map((f, i) =>
          `<button type="button" data-i="${i}" title="${f.nazev.replace(/"/g, "&quot;")}"><img src="${f.nahled}" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${f.licence}</span></button>`).join("");
      } catch (e) { if (moje === poradi) info.textContent = e.message; }
    };
    $("#fdHledej", dlg).onclick = hledej;
    vstup.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); hledej(); } };
    mrizka.onclick = async (e) => {
      const b = e.target.closest("button[data-i]");
      if (!b) return;
      const foto = vysledky[Number(b.dataset.i)];
      info.textContent = "Načítám fotku…";
      try {
        const img = await nactiWebFoto(foto.url);
        dlg.onclose = null;
        dlg.close();
        hotovo({ img, foto });
      } catch (err) { info.textContent = err.message; }
    };
    dlg.onclose = () => hotovo(null);
    vstup.value = vychoziDotaz || "";
    dlg.showModal();
    if (vstup.value) hledej(); else vstup.focus();
  });
}

// Automaticky první použitelná fotka pro seznam dotazů.
// Z "Dominik Hasek Nagano 1998 goalie" udělá i kratší dotazy ("Dominik Hasek Nagano", "Dominik Hasek").
function zjednodusene(dotazy) {
  const out = [];
  for (const d of dotazy.filter(Boolean)) {
    const slova = d.trim().split(/\s+/);
    out.push(slova.join(" "));
    if (slova.length > 3) out.push(slova.slice(0, 3).join(" "));
    if (slova.length > 2) out.push(slova.slice(0, 2).join(" "));
  }
  return [...new Set(out)];
}

// Fotka nejdéle za ~12 s – jinak null (uživatel si ji pak najde ručně).
function prvniFoto(dotazy, vynechat = new Set(), limitMs = 12000) {
  return Promise.race([prvniFotoBezLimitu(dotazy, vynechat), pockej(limitMs).then(() => null)]);
}

async function prvniFotoBezLimitu(dotazy, vynechat) {
  for (const d of zjednodusene(dotazy)) {
    try {
      const nalezene = (await hledejFotky(d, 10)).filter((f) => !vynechat.has(f.url));
      for (const foto of nalezene.slice(0, 3)) {
        try { return { img: await nactiWebFoto(foto.url), foto, dotaz: d }; } catch { /* další */ }
      }
    } catch { /* další dotaz */ }
  }
  return null;
}

// --------------------------------------------------------- nastavení klíče --

function vykresliStav() {
  const pill = $("#pAI");
  if (pill) {
    pill.textContent = maClaude() && !(maGemini() && claudeZastaven()) ? `AI: ${CLAUDE_MODELY[claudeModel()]}` : maGemini() ? (maClaude() ? "AI: Gemini (Claude bez kreditu)" : "AI: Gemini") : "AI: vypnuto";
    pill.className = "pill " + (maKlic() ? "ok" : "");
  }
  const cVstup = $("#aiClaudeKlic");
  if (cVstup && !cVstup.value) cVstup.placeholder = maClaude() ? "•••••••• (klíč je uložený)" : "sk-ant-…";
  const volba = $("#aiClaudeModel");
  if (volba) volba.value = claudeModel();
  const stav = $("#aiPoskytovatel");
  if (stav) {
    stav.className = "zprava " + (maKlic() ? "ok" : "");
    stav.textContent = maClaude()
      ? `Teď pracuje ${CLAUDE_MODELY[claudeModel()]}${maGemini() ? " (Gemini je záloha, kdyby Claude selhal)" : ""}.`
      : maGemini() ? "Teď pracuje Google Gemini (zdarma, s denním limitem)." : "AI je vypnutá – vlož aspoň jeden klíč.";
  }
  document.querySelectorAll("[data-ai-bez-klice]").forEach((el) => { el.hidden = maKlic(); });
  const vstup = $("#aiKlic");
  if (vstup && !vstup.value && maKlic()) vstup.placeholder = "•••••••• (klíč je uložený)";
}

// ------------------------------------------------ nástroje na texty postů --
// Pod popisky postu / carouselu / výročí: jiný hook, zkrátit, úderněji (+ vrátit zpět).

const CILE_TEXTU = { post: "#text", carousel: "#cPopisek", vyroci: "#vPopisek" };
// obrázek, který k popisku patří (alt text popisuje to, co je opravdu vidět)
const OBRAZ_TEXTU = { text: "#platno", cPopisek: "#cPlatno", vPopisek: "#vPlatno", prPopisek: "#prPlatno" };
const CHRANENE = /^\s*(#|📸|ℹ️|Napiš\s+\S+\s+do\s+komentář)/u;

function rozdelText(text) {
  const obsah = [], chranene = [];
  for (const o of text.split(/\n{2,}/)) (CHRANENE.test(o) ? chranene : obsah).push(o.trim());
  return { obsah: obsah.filter(Boolean), chranene: chranene.filter(Boolean) };
}
const slozText = (obsah, chranene) => [...obsah, ...chranene].filter(Boolean).join("\n\n");

function nastavText(ta, text) {
  ta.value = text;
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

function boxNastroju(ta) {
  return ta.parentElement.querySelector(`.text-nastroje[data-pro="${ta.id}"]`);
}

function nabidniHooky(cil, hooky) {
  const ta = typeof cil === "string" ? $(cil) : cil;
  const box = ta && boxNastroju(ta);
  if (!box) return;
  const seznam = [...new Set((hooky || []).map((h) => String(h || "").trim()).filter(Boolean))];
  const el = box.querySelector(".tn-hooky");
  el.innerHTML = seznam.length > 1
    ? `<span class="muted">Úvod:</span>${seznam.map((h) => `<button type="button" class="tn-hook" data-tn-hook="${h.replace(/"/g, "&quot;")}">${h.replace(/</g, "&lt;")}</button>`).join("")}`
    : "";
  zvyrazniHook(ta);
}

function zvyrazniHook(ta) {
  const box = boxNastroju(ta);
  if (!box) return;
  const prvni = (rozdelText(ta.value).obsah[0] || "").trim();
  box.querySelectorAll(".tn-hook").forEach((b) => b.classList.toggle("on", b.dataset.tnHook.trim() === prvni));
}

async function upravText(ta, akce, tlacitko) {
  const box = boxNastroju(ta);
  const stav = box.querySelector(".tn-stav");
  const { obsah, chranene } = rozdelText(ta.value);
  if (!obsah.length) { stav.textContent = "Nejdřív je potřeba nějaký text."; return; }
  if (!maKlic()) { stav.innerHTML = 'Potřebuje AI klíč – <a href="#" data-jdi-na-ai>nastavit</a>.'; return; }
  const tlacitka = box.querySelectorAll("button");
  tlacitka.forEach((b) => { b.disabled = true; });
  const puvodniPopis = tlacitko.textContent;
  tlacitko.textContent = "Píšu…";
  stav.textContent = "";
  const system = `Jsi nejlepší copywriter Instagramu @denik_hokeje (český hokej).\n\n${COPY}\n\n${stylDoPromptu()}\n\n` +
    "Fakta, čísla, jména a data NIKDY neměň ani nepřidávej nová. Neměň význam. Hashtagy ani zdroje nepiš (přidají se samy).";
  try {
    if (akce === "hook") {
      const r = await gemini({
        system,
        zadani: `TEXT POSTU:\n${obsah.join("\n\n")}\n\nNapiš 5 nových úvodů (první odstavec) podle pravidel ZAČÁTEK: podmět a tečka, pak jedna definující věta. Každý z jiného úhlu, bez čísla na začátku, bez emoji a bez otázky. Seřaď od nejsilnějšího.`,
        schema: { type: "object", properties: { hooky: { type: "array", items: { type: "string" } } }, required: ["hooky"] },
      });
      const hooky = (r.hooky || []).filter(Boolean);
      if (!hooky.length) throw new AIChyba("AI žádný hook nevymyslela, zkus to znovu.");
      box.dataset.zpet = ta.value;
      nastavText(ta, slozText([hooky[0], ...obsah.slice(1)], chranene));
      nabidniHooky(ta, [obsah[0], ...hooky]);
      stav.innerHTML = "Nový úvod je nahoře ✓ Další varianty máš tady pod tím.";
    } else {
      const ukol = akce === "kratsi"
        ? "Zkrať tenhle text zhruba na polovinu. Zachovej úvod (podmět + definující věta, můžeš ho zlepšit), nejsilnější fakta a závěrečnou souvislost. Vyhoď všechno, co nic nepřidává. Žádná otázka, žádné emoji."
        : "Přepiš tenhle text podle pravidel popisků výše: úvod podmětem a definující větou, plynulé vyprávění souvislostí, závěr s významem. Žádná otázka, žádné emoji. Nesmí být delší než originál.";
      const r = await gemini({
        system,
        zadani: `TEXT POSTU:\n${obsah.join("\n\n")}\n\n${ukol}\nOdstavce odděl prázdným řádkem. První odstavec = úvod (podmět + jedna věta).`,
        schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      });
      const novy = String(r.text || "").replace(/\n\s*#[\p{L}\p{N}_]+(\s+#[\p{L}\p{N}_]+)*\s*$/u, "").trim();
      if (!novy) throw new AIChyba("AI nevrátila text, zkus to znovu.");
      box.dataset.zpet = ta.value;
      nastavText(ta, slozText(rozdelText(novy).obsah, chranene));
      stav.textContent = `Hotovo ✓ ${obsah.join("\n\n").length} → ${rozdelText(novy).obsah.join("\n\n").length} znaků.`;
      zvyrazniHook(ta);
    }
    box.querySelector("[data-tn=zpet]").hidden = false;
  } catch (e) {
    stav.textContent = e.message;
  } finally {
    tlacitka.forEach((b) => { b.disabled = false; });
    tlacitko.textContent = puvodniPopis;
  }
}

// Doplňky k popisku podle osvědčených pravidel: první komentář od účtu (otázka, která rozjede diskusi),
// rozšířené hashtagy do komentáře (široké / střední / úzké) a alt text obrázku (dosah + přístupnost).
async function doplnkyPopisku(ta, tlacitko) {
  const box = boxNastroju(ta);
  const stav = box.querySelector(".tn-stav");
  const { obsah, chranene } = rozdelText(ta.value);
  if (!obsah.length) { stav.textContent = "Nejdřív je potřeba nějaký text."; return; }
  if (!maKlic()) { stav.innerHTML = 'Potřebuje AI klíč – <a href="#" data-jdi-na-ai>nastavit</a>.'; return; }
  const puvodni = tlacitko.textContent;
  tlacitko.disabled = true; tlacitko.textContent = "Píšu…"; stav.textContent = "";
  const vPopisku = (chranene.join(" ").match(/#[\p{L}\p{N}_]+/gu) || []).map((h) => h.toLowerCase());
  let obrazky = [];
  const platno = OBRAZ_TEXTU[ta.id] && $(OBRAZ_TEXTU[ta.id]);
  if (platno) { try { obrazky = [await obrazekProAI(platno, 768, 0.8)]; } catch { obrazky = []; } }
  try {
    const r = await gemini({
      system: `Jsi community manager Instagramu @denik_hokeje (český hokej, historie a příběhy). Píšeš česky, věcně, bez emoji.\n${PRAVIDLA}`,
      zadani: `POPISEK POSTU:\n${obsah.join("\n\n")}\n${vPopisku.length ? `\nHashtagy v popisku: ${vPopisku.join(" ")}` : ""}\n\n` +
        `Napiš doplňky k příspěvku:\n` +
        `1) "komentar" = první komentář od účtu hned po zveřejnění. JEDNA otázka, na kterou fanoušek odpoví jménem, číslem nebo názorem (ne ano/ne), přímo k tématu postu – např. „Kdo byl podle vás nejlepší brankář 90. let?“ nebo „Který gól z té série si pamatujete vy?“. Max 140 znaků. Žádné „dejte like“, žádné emoji.\n` +
        `2) "hashtagy" = 8–12 dalších hashtagů do komentáře, malými písmeny bez diakritiky, NEopakuj ty z popisku: 2 široké (#hockey, #nhl…), 5 středních (liga, tým, éra, druh obsahu), 4 úzké přímo k tématu (jméno hráče, klub, akce). Jen skutečné, smysluplné tagy, žádné vymyšlené dlouhé spojeniny.\n` +
        `3) "alt" = alternativní text obrázku pro nevidomé: 1–2 věty, co je na obrázku opravdu vidět (kdo, co dělá, dres/barvy, nápis na grafice). ${obrazky.length ? "Obrázek je přiložený – popiš ho podle něj." : "Obrázek nemáš – popiš ho obecně podle popisku."} Nezačínej „Obrázek zobrazuje“.`,
      schema: { type: "object", properties: { komentar: { type: "string" }, hashtagy: { type: "array", items: { type: "string" } }, alt: { type: "string" } }, required: ["komentar", "hashtagy", "alt"] },
      obrazky,
      teplota: 0.7,
    });
    const videne = new Set(vPopisku);
    const tagy = (r.hashtagy || []).flatMap((x) => String(x).split(/[#,\s]+/))
      .map((x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase())
      .filter((x) => x.length >= 2 && !videne.has("#" + x) && videne.add("#" + x)).slice(0, 12).map((x) => "#" + x);
    const d = box.querySelector(".tn-doplnky");
    d.querySelector(".tn-komentar").value = [String(r.komentar || "").trim(), tagy.join(" ")].filter(Boolean).join("\n\n");
    d.querySelector(".tn-alt").value = String(r.alt || "").trim();
    d.hidden = false;
    stav.textContent = "První komentář a alt text jsou dole ✓";
  } catch (e) {
    stav.textContent = e.message;
  } finally {
    tlacitko.disabled = false; tlacitko.textContent = puvodni;
  }
}

function initNastroje() {
  for (const sel of Object.values(CILE_TEXTU)) pripojNastroje(sel);
}

// Panel nástrojů pod libovolným popiskem (volá se i z modulů, které si popisek vykreslují samy – Promo).
function pripojNastroje(sel) {
  {
    const ta = typeof sel === "string" ? $(sel) : sel;
    if (!ta || boxNastroju(ta)) return;
    const box = document.createElement("div");
    box.className = "text-nastroje";
    box.dataset.pro = ta.id;
    box.innerHTML = `<div class="tn-radek">
        <button type="button" class="tn-btn" data-tn="hook" title="AI napíše nové varianty úvodu">🔁 Jiný úvod</button>
        <button type="button" class="tn-btn" data-tn="kratsi" title="Zkrátí text zhruba na polovinu">✂️ Zkrátit</button>
        <button type="button" class="tn-btn" data-tn="udernejsi" title="Přepíše text úderněji, fakta nechá">🔥 Úderněji</button>
        <button type="button" class="tn-btn" data-tn="doplnky" title="První komentář od účtu, hashtagy navíc a alt text obrázku">💬 1. komentář + alt</button>
        <button type="button" class="tn-btn" data-tn="manychat" title="Klíčové slovo do komentářů + zpráva, kterou pošle ManyChat">⚡ ManyChat</button>
        <button type="button" class="tn-btn" data-tn="zpet" hidden>↶ Vrátit</button>
        <span class="tn-stav muted"></span>
      </div>
      <div class="tn-hooky"></div>
      <div class="tn-doplnky" hidden>
        <label>První komentář (vlož hned po zveřejnění – otázka rozjede diskusi, hashtagy navíc nezahltí popisek)<textarea class="tn-komentar" id="${ta.id}Komentar" rows="3"></textarea></label>
        <label>Alt text obrázku (Instagram: Upřesnit nastavení → Přístupnost → Alternativní text)<textarea class="tn-alt" id="${ta.id}Alt" rows="2"></textarea></label>
        <div class="tn-radek"><button type="button" class="tn-btn" data-kopiruj="#${ta.id}Komentar">📋 Komentář</button><button type="button" class="tn-btn" data-kopiruj="#${ta.id}Alt">📋 Alt text</button></div>
      </div>`;
    ta.insertAdjacentElement("afterend", box);
    ta.addEventListener("input", () => zvyrazniHook(ta));
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.tnHook !== undefined) {
        const { obsah, chranene } = rozdelText(ta.value);
        box.dataset.zpet = ta.value;
        nastavText(ta, slozText([b.dataset.tnHook, ...obsah.slice(1)], chranene));
        box.querySelector("[data-tn=zpet]").hidden = false;
      } else if (b.dataset.tn === "zpet") {
        if (box.dataset.zpet !== undefined) nastavText(ta, box.dataset.zpet);
        b.hidden = true;
        box.querySelector(".tn-stav").textContent = "Vráceno.";
      } else if (b.dataset.tn === "doplnky") doplnkyPopisku(ta, b);
      else if (b.dataset.tn === "manychat") {
        if (window.DHManyChat) { box.dataset.zpet = ta.value; box.querySelector("[data-tn=zpet]").hidden = false; window.DHManyChat.proPopisek(ta, b, box.querySelector(".tn-stav")); }
      }
      else if (b.dataset.tn) upravText(ta, b.dataset.tn, b);
    });
  }
}

function init() {
  initNastroje();
  const sel = $("#aiObrModel");
  if (sel) {
    sel.innerHTML = Object.entries(OBR_MODELY).map(([k, m]) => `<option value="${k}">${m.nazev}${m.zdarma ? "" : ` · ~${m.cena.toLocaleString("cs-CZ")} USD/obrázek`}</option>`).join("");
    sel.value = obrModel();
    sel.addEventListener("change", () => uloz(KLIC_OBR_MODEL, sel.value));
  }
  vykresliStav();
  const zprava = (t, chyba) => {
    const el = $("#aiKlicZprava");
    el.textContent = t;
    el.className = "zprava " + (chyba ? "chyba" : "ok");
    el.hidden = !t;
  };
  $("#aiUlozit")?.addEventListener("click", async () => {
    const v = $("#aiKlic").value.trim();
    if (!v) { zprava("Vlož klíč.", true); return; }
    uloz(KLIC, v);
    zapomenLimity();
    $("#aiKlic").value = "";
    vykresliStav();
    zprava("Ověřuju klíč…");
    try {
      await geminiPrimo({ system: "Odpověz JSON.", zadani: "Vrať {\"ok\": true}.", schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] }, teplota: 0 });
      zprava("Klíč funguje ✓ AI pomocník je zapnutý.");
    } catch (e) {
      zprava(e.message, true);
    }
  });
  $("#aiDiag")?.addEventListener("click", async () => {
    const b = $("#aiDiag"), el = $("#aiDiagVysledek");
    if (!maGemini()) { zprava("Nejdřív vlož a ulož Gemini klíč.", true); return; }
    b.disabled = true; el.hidden = false;
    try {
      const v = await diagnostikaGemini((t) => { el.innerHTML = `<p class="muted">${t}</p>`; });
      const ikona = (x) => (x.status === 200 ? "✅" : x.status === 429 ? "⏳" : x.status === 404 ? "–" : "❌");
      const ok = v.filter((r) => r.text.status === 200), okWeb = v.filter((r) => r.web.status === 200);
      const vse = v.flatMap((r) => [r.text, r.web]).map((x) => x.zprava).join(" ");
      const zaver = !ok.length && /FreeTier|free_tier|limit: 0/i.test(vse)
        ? "Google tenhle klíč bere jako BEZPLATNÝ (nebo bez přístupu k modelům). Placené Gemini předplatné se na API klíč nevztahuje – v aistudio.google.com → Get API key u projektu klíče klikni „Set up billing“."
        : !ok.length ? "Žádný model teď neodpověděl – podívej se na hlášky Googlu v tabulce."
          : `Funguje ${ok.length} ${ok.length === 1 ? "model" : "modelů"} na psaní a ${okWeb.length} na hledání na webu.${okWeb.length ? "" : " Hledání Googlem tvůj klíč nepustí (Google: „check your plan and billing“) – aplikace proto fakta bere z Wikipedie a píše je fungujícím modelem, Témata i ověřování tak fungují dál. Plné hledání Googlem zapneš v aistudio.google.com → Set up billing u projektu klíče."} Aplikace používá jen fungující modely.`;
      el.innerHTML = `<p><b>${zaver}</b></p><table class="ai-diag"><tr><th>Model</th><th>Psaní</th><th>Hledání na webu</th></tr>${v.map((r) => `<tr><td>${r.model}</td><td>${ikona(r.text)} ${r.text.status}${r.text.zprava ? `<small>${r.text.zprava.replace(/</g, "&lt;").slice(0, 140)}</small>` : ""}</td><td>${ikona(r.web)} ${r.web.status}${r.web.zprava ? `<small>${r.web.zprava.replace(/</g, "&lt;").slice(0, 140)}</small>` : ""}</td></tr>`).join("")}</table>`;
    } catch (e) { el.textContent = e.message; }
    finally { b.disabled = false; }
  });
  $("#aiSmazat")?.addEventListener("click", () => {
    uloz(KLIC, "");
    uloz("dhpf_gemini_model", "");
    $("#aiKlic").placeholder = "AIza…";
    vykresliStav();
    zprava("Klíč je smazaný z tohoto prohlížeče.");
  });
  const zpravaC = (t, chyba) => {
    const el = $("#aiClaudeZprava");
    el.textContent = t;
    el.className = "zprava " + (chyba ? "chyba" : "ok");
    el.hidden = !t;
  };
  $("#aiClaudeModel")?.addEventListener("change", (e) => {
    uloz(CLAUDE_MODEL, e.target.value);
    vykresliStav();
  });
  $("#aiClaudeUlozit")?.addEventListener("click", async () => {
    const v = $("#aiClaudeKlic").value.trim();
    if (!v && !maClaude()) { zpravaC("Vlož klíč (začíná sk-ant-).", true); return; }
    if (v && !/^sk-ant-/.test(v)) { zpravaC("Tohle nevypadá jako Anthropic klíč – ten začíná „sk-ant-“.", true); return; }
    if (v) uloz(CLAUDE_KLIC, v);
    $("#aiClaudeKlic").value = "";
    vykresliStav();
    zpravaC("Ověřuju klíč…");
    try {
      await claudeJson({ system: "Odpověz JSON.", zadani: "Vrať {\"ok\": true}.", schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] } });
      zpravaC(`Klíč funguje ✓ Teď pracuje ${CLAUDE_MODELY[claudeModel()]}.`);
    } catch (e) {
      zpravaC(e.message, true);
    }
  });
  $("#aiClaudeSmazat")?.addEventListener("click", () => {
    uloz(CLAUDE_KLIC, "");
    vykresliStav();
    zpravaC("Claude klíč je smazaný z tohoto prohlížeče.");
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-jdi-na-ai]")) {
      e.preventDefault();
      document.querySelector('.tab[data-tab="styl"]')?.click();
      $("#aiKarta")?.scrollIntoView({ behavior: "smooth" });
    }
  });
}

window.DHAI = { MARKETING, HOOKY, HOOK_VZORCE, wikimediaFetch, hledatBezKlice: (o) => hledatPresWikipedii(o), prectiOdkaz, odkazyZTextu, hledatPresWikipedii, geminiText, diagnostikaGemini, rozborLimitu, limitChyba, sCekanimNaLimit, pripojNastroje, geminiPrimo, obrazekProAI, generujObrazek, OBR_MODELY, obrModel, obrZdarma, nastavObrModel: (m) => uloz(KLIC_OBR_MODEL, m), COPY, nabidniHooky, maClaude, maGemini, hledatNaWebuProud, objektyZTextu, hledatNaWebu, jsonZTextu, zdrojeProText, cisteHashtagy, maKlic, gemini, stylDoPromptu, spatnyZacatek, dnes, PRAVIDLA, hledejFotky, nactiWebFoto, vyberFoto, prvniFoto, kredit, AIChyba };
init();
})();
