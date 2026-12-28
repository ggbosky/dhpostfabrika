// Růst – výpočty bez obrazovky: medián, násobek, skóre námětu, nápověda k bodům a hledání duplicit.
// Chybějící číslo je vždy null („nevím“), nikdy nula. Testy: node --test tests/rust.test.js
(() => {
"use strict";

const DEN = 86400000;
const jeCislo = (x) => typeof x === "number" && Number.isFinite(x);

// ------------------------------------------------------- medián a násobek --
function median(cisla) {
  const s = (cisla || []).filter(jeCislo).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function videaZaRok(videa, kanal, ted = Date.now()) {
  const od = new Date(ted); od.setFullYear(od.getFullYear() - 1);
  return videa.filter((v) => { const d = Date.parse(v.datum); return v.kanal === kanal && d >= +od && d <= ted; });
}
const medianKanalu = (videa, kanal, ted) => median(videaZaRok(videa, kanal, ted).map((v) => v.zhlednuti));
const nasobek = (zhlednuti, med) => (jeCislo(zhlednuti) && med > 0 ? zhlednuti / med : null);

// ----------------------------------------------------------------- skóre --
const KRITERIA = [
  { id: "dukaz", nazev: "Podobné téma už uspělo", vaha: 30 },
  { id: "clovek", nazev: "Jeden konkrétní známý člověk", vaha: 25 },
  { id: "zvrat", nazev: "Osudový zvrat nebo konflikt", vaha: 20 },
  { id: "vazba", nazev: "Česká nebo slovenská vazba", vaha: 15 },
  { id: "aktualnost", nazev: "Výročí nebo aktuální událost", vaha: 10 },
];
const HRANICE = 60, MIN_DUVOD = 10;
const vychoziVahy = () => Object.fromEntries(KRITERIA.map((k) => [k.id, k.vaha]));
function platneVahy(v) {
  const c = KRITERIA.map((k) => v?.[k.id]);
  return c.every((x) => Number.isInteger(x) && x >= 0) && c.reduce((a, b) => a + b, 0) === 100;
}
// Hodnocení se ukládá jako podíl 0–1 z plného počtu, takže po změně vah zůstane platné.
function skore(podily, vahy = vychoziVahy()) {
  let celkem = 0; const chybi = [];
  for (const k of KRITERIA) { const p = podily?.[k.id]; if (jeCislo(p)) celkem += Math.min(1, Math.max(0, p)) * vahy[k.id]; else chybi.push(k.id); }
  return { celkem: Math.round(celkem), chybi };
}
// Do výroby: aspoň 60 bodů, nebo napsaný důvod. Výměna titulku u starého videa se nehodnotí.
function smiDoVyroby(rust, vahy) {
  if (rust?.vymena) return { ok: true, celkem: null };
  const s = skore(rust?.body, vahy);
  if (s.celkem >= HRANICE) return { ok: true, celkem: s.celkem };
  if (String(rust?.duvod || "").trim().length >= MIN_DUVOD) return { ok: true, celkem: s.celkem, vyjimka: true };
  return { ok: false, celkem: s.celkem, proc: `Námět má ${s.celkem} ze 100 bodů${s.chybi.length ? ` a ${s.chybi.length} z ${KRITERIA.length} kritérií není ohodnoceno` : ""}. Pod ${HRANICE} bodů je potřeba napsat důvod.` };
}

// ------------------------------------------------ slova, jména a skloňování --
const bezDiakritiky = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const KONCOVKY = ["oveho", "ovych", "ovym", "ovou", "ovi", "ova", "ovo", "ove", "ovy", "eho", "iho", "emu", "imu", "ami", "emi", "ych", "ich", "ech", "ov", "uv", "ym", "im", "em", "ou", "ho", "mu"];
// Hrubý kmen slova: Jágra, Jágrem, Jágrova → jagr; Hašek, Haška → hask; Pardubice, Pardubicích → pardubic.
function kmen(slovo) {
  let s = bezDiakritiky(slovo).replace(/[^a-z0-9]/g, "");
  if (/\d/.test(s)) return s;
  for (let i = 0; i < 3; i++) {
    const k = KONCOVKY.find((x) => s.endsWith(x) && s.length - x.length >= (x.length > 2 ? 3 : 4));
    if (k) s = s.slice(0, -k.length); else if (/[aeiouy]$/.test(s) && s.length > 3) s = s.slice(0, -1); else break;
  }
  return s.length > 3 ? s.replace(/e([kclnr])$/, "$1") : s;
}
const slova = (t) => (String(t || "").match(/[\p{L}\p{N}]+/gu) || []).map((w) => ({ w, k: kmen(w), velke: /^\p{Lu}/u.test(w) }));

const KRESTNI = new Set(("Jan Jakub Jaromír Jaroslav Jiří Josef Petr Peter Pavel Patrik Patrick Martin Marek Marián Milan Michal Michael Mike Miroslav Miloš Milos Tomáš Tomas David Dominik Daniel Dušan Vladimír Václav Vladislav Vojtěch Viktor Zdeněk Zdeno Žigmund Ondřej Ondrej Oldřich Radek Radko Radim Radoslav Roman Robert Rostislav Richard René František Filip Ferdinand Karel Kamil Lubomír Ľubomír Luboš Lukáš Ladislav Libor Aleš Alois Alexandr Alexander Alex Antonín Andrej Anton Bohumil Bohuslav Branko Ivan Igor Ivo Hynek Stanislav Štefan Šimon Rudolf Otakar Arnošt Gustav Matěj Matej Juraj Jozef Erik Marcel Marián Pavol Samuel Mário Boris Wayne Mario Gordie Bobby Joe Mark Mats Steve Scott Sidney Connor Auston Nathan Nicklas Niklas Peter Teemu Jari Saku Sergej Sergei Pavel Alexej Jevgenij Igor Vjačeslav Valerij Viktor Dominik Patrick Brett Bob Bill Brian Chris Doug Derek Tie Theo Todd Tony Tim Eric Ed Dave Donald Claude Marty Martin Jeremy Ray Raymond Rob Ron Luc Guy Mick Phil Paul Keith Kevin Ken John Johnny Jack James Jim Jonathan Cam Craig Dale Darius Denis Dino Henrik Jaromir Carey Chuck Corey Zach").split(" ").map(kmen));
// Křestní jméno + další slovo s velkým písmenem (i skloňované). Vrací tvar tak, jak stojí v textu.
function najdiJmena(text) {
  const s = slova(text), out = [];
  for (let i = 0; i < s.length - 1; i++) if (s[i].velke && s[i + 1].velke && KRESTNI.has(s[i].k) && !KRESTNI.has(s[i + 1].k) && s[i + 1].w.length > 2) { out.push(`${s[i].w} ${s[i + 1].w}`); i++; }
  return out;
}
// Je hráč v titulku? "jiste" = jméno i příjmení, "prijmeni" = jen příjmení, null = není (nebo jmenovec).
function hracVTitulku(hrac, titulek) {
  const h = slova(hrac), s = slova(titulek); if (!h.length) return null;
  const prijmeni = h[h.length - 1].k, krestni = h.length > 1 ? h[0].k : null; let nejlepsi = null;
  for (let i = 0; i < s.length; i++) {
    if (s[i].k !== prijmeni || !s[i].velke) continue;
    const pred = s[i - 1];
    if (krestni && pred?.velke && pred.k === krestni) return "jiste";
    if (krestni && pred?.velke && KRESTNI.has(pred.k)) continue; // jiný člověk se stejným příjmením
    nejlepsi = "prijmeni";
  }
  return nejlepsi;
}

const KLUBY = ["Sparta", "Slavia", "Kometa", "Třinec", "Vítkovice", "Litvínov", "Pardubice", "Plzeň", "Liberec", "Olomouc", "Plechárna=Olomouc", "Kladno", "Poldi=Kladno", "Mladá Boleslav", "Karlovy Vary", "České Budějovice", "Hradec Králové", "Zlín", "Dukla Jihlava", "Jihlava=Dukla Jihlava", "Vsetín", "Slovan Bratislava", "Slovan=Slovan Bratislava", "Košice", "Dukla Trenčín", "Trenčín=Dukla Trenčín", "Zvolen", "CSKA",
  "Penguins", "Pittsburgh=Penguins", "Bruins", "Boston=Bruins", "Red Wings", "Detroit=Red Wings", "Blackhawks", "Chicago=Blackhawks", "Rangers", "Islanders", "Devils", "New Jersey=Devils", "Flyers", "Philadelphia=Flyers", "Capitals", "Washington=Capitals", "Maple Leafs", "Toronto=Maple Leafs", "Canadiens", "Montreal=Canadiens", "Senators", "Ottawa=Senators", "Sabres", "Buffalo=Sabres", "Panthers", "Florida=Panthers", "Lightning", "Tampa=Lightning", "Hurricanes", "Carolina=Hurricanes", "Blue Jackets", "Columbus=Blue Jackets", "Predators", "Nashville=Predators", "Blues", "St Louis=Blues", "Avalanche", "Colorado=Avalanche", "Nordiques", "Quebec=Nordiques", "Stars", "Dallas=Stars", "Minnesota Wild", "Jets", "Winnipeg=Jets", "Flames", "Calgary=Flames", "Oilers", "Edmonton=Oilers", "Canucks", "Vancouver=Canucks", "Kraken", "Seattle=Kraken", "Sharks", "San Jose=Sharks", "Kings", "Los Angeles=Kings", "Anaheim Ducks", "Ducks=Anaheim Ducks", "Golden Knights", "Vegas=Golden Knights", "Coyotes", "Arizona=Coyotes", "Thrashers", "Atlanta=Thrashers", "Whalers", "Hartford=Whalers"]
  .map((z) => { const [tvar, nazev] = z.split("="); return { nazev: nazev || tvar, k: slova(tvar).map((x) => x.k) }; });
const pametKlubu = new Map();
function najdiKluby(text) {
  if (pametKlubu.has(text)) return pametKlubu.get(text);
  const s = slova(text), out = new Set();
  for (const c of KLUBY) for (let i = 0; i + c.k.length <= s.length; i++) if (s[i].velke && c.k.every((k, j) => s[i + j].k === k)) out.add(c.nazev);
  if (pametKlubu.size > 5000) pametKlubu.clear();
  pametKlubu.set(text, [...out]);
  return pametKlubu.get(text);
}

const TEMATA = [
  ["emigrace a útěk", /\b(emigr|utek|utec|uprch|zbeh)/], ["zranění", /\b(zran|krvac|brusli\b|amput|koma\b|ochrnu|nehod)/], ["smrt a tragédie", /\b(smrt|zemrel|umrel|tragic|tragedi|zahynul|pohreb|stala zivot)/],
  ["bitky", /\b(bitk|bitek|rvac|pestn|knokaut)/], ["tvrdé zákroky", /\b(zakrok|hitu|hity|faul|distanc|tvrdy|tvrde)/], ["peníze a dluhy", /\b(dluh|milion|bankrot|peniz|penez|gambl|ulici|bezdomov|prisel o vsechno)/],
  ["drogy a alkohol", /\b(alkohol|drog|zavisl|kokain|heroin)/], ["soud a vězení", /\b(soud|vezen|veznic|zatc|zatkl|vrazd|podvod|policie|policii)/], ["draft", /\bdraft/], ["Nagano", /\bnagan/], ["Stanley Cup", /\bstanley/],
  ["komunismus", /\b(komunis|tichon|sovet|normaliz)/], ["rekordy", /\brekord/], ["návrat", /\b(navrat|vratil|comeback)/], ["mistrovský titul", /\b(mistr(em|i|y)? (lig|extralig|svet)|zlat[aeyo] )/],
];
const najdiTemata = (text) => { const t = bezDiakritiky(text).replace(/[^a-z0-9]+/g, " "); return TEMATA.filter(([, r]) => r.test(t)).map(([n]) => n); };

const PLEVEL = new Set("a i o u v ve s se z ze k ke na do za po od pro pri pod nad bez co jak kdo kdy kde proc ktery ktera ktere kterou kteri jeho jeji jejich ho mu je byl byla byli bylo jsou se si to ten ta ty tu ze nebo ale vsech vsechno vsichni nej nejvetsi doopravdy skutecne stalo hokej hokeje hokejovy hokejove hokejista hokejisty historie historii pribeh legenda legendy nhl denik kdyz momentu nichz nikdo svet sveta vs osud konec pravda tajemstvi zapomenuty tragicky tragicka cesta pad vzestup den noc rok letech muz hrac hraci utek zakrok kariera kariery nejlepsi nejhorsi".split(" ").map(kmen));
const nazvy = (t) => new Set(slova(t).filter((x) => x.velke && x.k.length > 2 && !PLEVEL.has(x.k) && !KRESTNI.has(x.k)).map((x) => x.k));
const vyznamna = (t) => new Set(slova(t).map((x) => x.k).filter((k) => k.length > 2 && !PLEVEL.has(k)));

// ------------------------------------------------------------- duplicity --
const cas = (s) => (jeCislo(s) ? `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor((s % 3600) / 60)).padStart(s >= 3600 ? 2 : 1, "0")}:${String(Math.round(s) % 60).padStart(2, "0")}` : "?");
function sekundy(text) {
  const c = String(text || "").trim().split(":"); if (c.length < 2 || c.length > 3 || !c.every((x) => /^\d{1,3}$/.test(x)) || c.slice(1).some((x) => +x > 59)) return null;
  return c.reduce((a, x) => a * 60 + +x, 0);
}
const lide = (hrac) => String(hrac || "").split(/[,;]|\s+a\s+|\s+vs\.?\s+/).map((x) => x.trim()).filter(Boolean);
// Porovná námět nebo hotové video se seznamem videí. sila: "shoda" (téměř jistě totéž) | "mozna" (podívej se).
// Samotná stejná délka je jen „možná“: u desítek podobně dlouhých videí se na sekundu trefí i náhodou.
function najdiDuplicity(n, videa) {
  const hraci = lide(n.hrac).length ? lide(n.hrac) : najdiJmena(n.titulek), text = `${n.titulek || ""} ${n.klub || ""} ${n.tema || ""}`;
  const kluby = najdiKluby(text), temata = najdiTemata(text), vz = vyznamna(n.titulek), out = [];
  // vzácné slovo s velkým písmenem (typicky samotné příjmení), které není klub a v seznamu je nejvýš u tří videí
  const kl = new Set(KLUBY.flatMap((c) => c.k)), nz = [...nazvy(n.titulek)].filter((k) => !kl.has(k)), nv = new Map(videa.map((v) => [v.id, nazvy(v.titulek)]));
  const vzacna = nz.filter((k) => videa.filter((v) => v.id !== n.id && nv.get(v.id).has(k)).length <= 3);
  for (const v of videa) {
    if (n.id && v.id === n.id) continue;
    let b = 0; const duvody = [];
    for (const h of hraci) { const j = hracVTitulku(h, v.titulek); if (j) { b += j === "jiste" ? 3 : 2; duvody.push(j === "jiste" ? `stejný hráč: ${h}` : `stejné příjmení: ${h.split(/\s+/).pop()}`); } }
    const spolecna = b ? [] : vzacna.filter((x) => nv.get(v.id).has(x));
    if (spolecna.length) { b += 2; duvody.push(`stejné jméno nebo název: ${slova(n.titulek).filter((x) => spolecna.includes(x.k)).map((x) => x.w).join(", ")}`); }
    const k = kluby.filter((x) => najdiKluby(v.titulek).includes(x)), t = temata.filter((x) => najdiTemata(v.titulek).includes(x));
    if (k.length) { b += 1; duvody.push(`stejný klub: ${k.join(", ")}`); }
    if (t.length) { b += 1; duvody.push(`stejné téma: ${t.join(", ")}`); }
    const vv = vyznamna(v.titulek), spol = [...vz].filter((x) => vv.has(x)).length;
    if (spol >= 2 && spol / Math.min(vz.size, vv.size) >= 0.6) { b += 2; duvody.push("skoro stejný titulek"); }
    if (jeCislo(n.delka) && jeCislo(v.delka)) {
      const r = Math.abs(n.delka - v.delka);
      if (r === 0) { b += 2; duvody.push(`stejná délka na sekundu: ${cas(v.delka)}`); } else if (r === 1 && b) { b += 1; duvody.push(`délka se liší o 1 s: ${cas(v.delka)}`); }
    }
    if (b >= 2) out.push({ video: v, body: b, sila: b >= 3 ? "shoda" : "mozna", duvody });
  }
  return out.sort((a, b) => b.body - a.body || String(b.video.datum).localeCompare(a.video.datum));
}

// ------------------------------------------------------- nápověda k bodům --
// Vrací návrh { podil (0–1, nebo null = appka to z dat nepozná), text, videa? }. Body vždy zadává člověk.
const CESKA_VAZBA = /\b(cesk|cech|slovensk|slovak|slovac|ceskoslov|extralig|nagan|praz|kladn|jagr|hask)/;
function napoveda(id, n, { videa = [], mediany = {}, ted = Date.now() } = {}) {
  const text = [n.titulek, n.hrac, n.klub, n.poznamky].filter(Boolean).join(" ");
  if (id === "dukaz") {
    if (!videa.length) return { podil: null, text: "Data z YouTube ještě nejsou stažená, porovnat to nejde." };
    const t = najdiTemata(`${n.titulek} ${n.klub || ""} ${n.poznamky || ""}`), shody = new Map(najdiDuplicity({ ...n, delka: null, id: null }, videa).map((d) => [d.video.id, d.video]));
    if (t.length) for (const v of videa) if (najdiTemata(v.titulek).some((x) => t.includes(x))) shody.set(v.id, v);
    const s = [...shody.values()].map((video) => ({ video, nasobek: nasobek(video.zhlednuti, mediany[video.kanal]) })).filter((x) => x.nasobek !== null).sort((a, b) => b.nasobek - a.nasobek);
    if (!s.length) return { podil: 0, text: "Podobné video jsem v datech nenašel. Důkaz můžeš mít i odjinud." };
    const m = s[0].nasobek, podil = m >= 2 ? 1 : m >= 1.5 ? 0.75 : m >= 1 ? 0.4 : 0.1;
    return { podil, text: m >= 1.5 ? "Podobné video výrazně překonalo medián svého kanálu:" : m >= 1 ? "Podobné video skončilo kolem mediánu kanálu:" : "Podobná videa zůstala pod mediánem kanálu:", videa: s.slice(0, 3) };
  }
  if (id === "clovek") {
    const l = lide(n.hrac).length ? lide(n.hrac) : najdiJmena(n.titulek);
    if (l.length === 1) return { podil: null, text: `V námětu je jeden člověk: ${l[0]}. Plný počet dej, když ho pozná i občasný fanoušek.` };
    return l.length ? { podil: 0.4, text: `V námětu jsou ${l.length} lidé (${l.slice(0, 3).join(", ")}). Silnější bývá příběh jednoho.` } : { podil: 0, text: "V námětu není konkrétní jméno. Postav ho na jednom člověku." };
  }
  if (id === "zvrat") {
    const t = najdiTemata(text).filter((x) => !["Nagano", "Stanley Cup", "draft", "rekordy", "mistrovský titul"].includes(x));
    return t.length ? { podil: null, text: `Zní to jako: ${t.join(", ")}. Plný počet dej, když umíš zvrat říct jednou větou.` } : { podil: 0, text: "Zvrat jsem z textu nepoznal. Co hrdina ztratil, riskoval nebo s kým se střetl?" };
  }
  if (id === "vazba") {
    return CESKA_VAZBA.test(bezDiakritiky(text)) || /[ěřů]/i.test(n.hrac || "") ? { podil: 1, text: "Vypadá to na českou nebo slovenskou vazbu. Ověř ji." } : { podil: null, text: "Je hráč, klub nebo zápas český či slovenský? Z textu to nepoznám." };
  }
  const rok = Number(n.rok) || null, termin = new Date(n.datum ? `${n.datum}T12:00:00` : ted).getFullYear();
  if (!rok) return { podil: null, text: "Doplň rok události a spočítám výročí. Aktuální zprávu posuď ručně." };
  const let_ = termin - rok;
  if (let_ <= 0) return { podil: null, text: `Rok ${rok} není před termínem vydání, výročí nejde spočítat.` };
  return let_ % 10 === 0 || let_ === 25 ? { podil: 1, text: `V roce ${termin} je to přesně ${let_} let.` } : let_ % 5 === 0 ? { podil: 0.7, text: `V roce ${termin} je to ${let_} let.` } : { podil: 0, text: `V roce ${termin} je to ${let_} let, kulaté výročí to není.` };
}

window.DHRustJadro = { DEN, KRITERIA, HRANICE, MIN_DUVOD, median, videaZaRok, medianKanalu, nasobek, vychoziVahy, platneVahy, skore, smiDoVyroby, kmen, najdiJmena, hracVTitulku, najdiKluby, najdiTemata, najdiDuplicity, napoveda, cas, sekundy };
})();
