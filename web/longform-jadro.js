// Z LONGFORMU – jádro: vlastní úložiště, čtení dlouhého videa po kouscích, přepis se slovy,
// věty, výběr začátků (AI nebo pravidla) a ověřování čísel na kartách.
(() => {
"use strict";

const MEDIABUNNY = "https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs"; // MPL-2.0
const TRANSFORMERS = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
const SR = 16000;

// ------------------------------------------------------------- úložiště --
// Vlastní databáze: projekty z longformu se nepletou mezi běžné reels.
let dbSlib = null;
function db() {
  dbSlib = dbSlib || new Promise((ok, chyba) => {
    const r = indexedDB.open("dhpf_longform", 1);
    r.onupgradeneeded = () => { for (const s of ["projekty", "media", "nastaveni"]) r.result.createObjectStore(s, { keyPath: "id" }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbSlib = null; chyba(new Error("Ukládání v prohlížeči je zablokované (anonymní okno?).")); };
  });
  return dbSlib;
}
async function tx(store, rezim, fn) {
  const d = await db();
  return new Promise((ok, chyba) => {
    const t = d.transaction(store, rezim), r = fn(t.objectStore(store));
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => chyba(t.error || new Error("Uložení se nepovedlo (málo místa v prohlížeči?)."));
  });
}
const uloz = (s, z) => tx(s, "readwrite", (o) => o.put(z));
const nacti = (s, id) => tx(s, "readonly", (o) => o.get(id));
const smaz = (s, id) => tx(s, "readwrite", (o) => o.delete(id));
const vsechny = (s) => tx(s, "readonly", (o) => o.getAll());
const noveId = (p = "lf") => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// ------------------------------------------------- čtení dlouhého videa --
// File je jen odkaz na disk. Mediabunny z něj čte po malých blocích, takže i hodinové video zabere pár MB paměti.
let mbSlib = null;
const nactiMB = () => (mbSlib = mbSlib || import(MEDIABUNNY).catch((e) => { mbSlib = null; throw new Error(`Nepodařilo se načíst knihovnu pro čtení videa (jsi online?): ${e.message}`); }));

class Zdroj {
  static async otevri(soubor, { bezZvuku = false } = {}) { // bezZvuku: záběry k voiceoveru, stačí obraz
    const MB = await nactiMB();
    const z = new Zdroj();
    z.soubor = soubor; z.MB = MB;
    z.vstup = new MB.Input({ source: new MB.BlobSource(soubor), formats: MB.ALL_FORMATS });
    try {
      z.video = await z.vstup.getPrimaryVideoTrack();
      z.audio = await z.vstup.getPrimaryAudioTrack();
    } catch (e) { throw new Error(`Soubor „${soubor.name}“ se nepodařilo přečíst. Potřebuji celé MP4 nebo MOV (${e.message}).`); }
    if (!z.video) throw new Error("V souboru není obraz – vyber MP4 nebo MOV s videem.");
    if (!z.audio && !bezZvuku) throw new Error("Video nemá zvuk, není tedy co přepsat a vystřihnout.");
    if (!(await z.video.canDecode())) throw new Error("Tenhle prohlížeč neumí přehrát kodek videa. Převeď ho na MP4 (H.264).");
    if (!bezZvuku && !(await z.audio.canDecode())) throw new Error("Tenhle prohlížeč neumí přečíst zvuk videa. Převeď ho na MP4 se zvukem AAC.");
    z.delka = await z.vstup.computeDuration();
    z.sirka = z.video.displayWidth ?? await z.video.getDisplayWidth(); z.vyska = z.video.displayHeight ?? await z.video.getDisplayHeight();
    return z;
  }
  // zvuk úseku [od, do) jako AudioBuffer v původním vzorkování
  async zvuk(od, doCas) {
    od = Math.max(0, od); doCas = Math.min(this.delka, doCas);
    const sink = new this.MB.AudioBufferSink(this.audio);
    let out = null, sr = 0;
    for await (const { buffer, timestamp } of sink.buffers(od, doCas)) {
      if (!out) { sr = buffer.sampleRate; out = new AudioBuffer({ length: Math.max(1, Math.ceil((doCas - od) * sr)), numberOfChannels: Math.min(2, buffer.numberOfChannels), sampleRate: sr }); }
      const start = Math.round((timestamp - od) * sr);
      for (let c = 0; c < out.numberOfChannels; c++) {
        const cil = out.getChannelData(c), zdroj = buffer.getChannelData(c);
        const z0 = Math.max(0, -start), n = Math.min(zdroj.length - z0, cil.length - Math.max(0, start));
        if (n > 0) cil.set(zdroj.subarray(z0, z0 + n), Math.max(0, start));
      }
    }
    return out || new AudioBuffer({ length: Math.max(1, Math.ceil((doCas - od) * 48000)), numberOfChannels: 2, sampleRate: 48000 });
  }
  async pcm16(od, doCas) {
    const b = await this.zvuk(od, doCas);
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(b.duration * SR)), SR);
    const s = off.createBufferSource(); s.buffer = b; s.connect(off.destination); s.start();
    return (await off.startRendering()).getChannelData(0);
  }
  // snímky na přesných časech (vzestupně); volby = šířka zmenšeného obrazu
  snimky(casy, volby = {}) { return new this.MB.CanvasSink(this.video, { poolSize: 3, ...volby }).canvasesAtTimestamps(casy); }
  snimkyRozsahu(od, doCas, volby = {}) { return new this.MB.CanvasSink(this.video, { poolSize: 3, ...volby }).canvases(od, doCas); }
}

// ---------------------------------------------------------------- přepis --

const MODELY = {
  velky: { id: "onnx-community/whisper-large-v3-turbo_timestamped", dtype: { encoder_model: "q4f16", decoder_model_merged: "q4f16" }, zaloha: { encoder_model: "q4", decoder_model_merged: "q4" }, mb: 560 },
  maly: { id: "onnx-community/whisper-small_timestamped", dtype: { encoder_model: "q4", decoder_model_merged: "q8" }, mb: 220 },
};
const modely = {};
async function grafika() { try { return navigator.gpu ? await navigator.gpu.requestAdapter() : null; } catch { return null; } }
async function whisper(ktery, stav = () => {}) {
  modely[ktery] = modely[ktery] || (async () => {
    const m = MODELY[ktery], gpu = await grafika();
    const { pipeline, env } = await import(TRANSFORMERS);
    env.useWasmCache = false; // jádro bez blob: adres (CSP stránky je zakazuje)
    const casti = {};
    const progress_callback = (x) => {
      if (x?.status !== "progress" || !(x.total > 5e6)) return;
      casti[x.file] = [x.loaded, x.total];
      const [a, b] = Object.values(casti).reduce(([p, q], [l, t]) => [p + l, q + t], [0, 0]);
      stav(`⬇️ Stahuji model pro český přepis (jen poprvé, asi ${m.mb} MB)… ${Math.round((a / b) * 100)} %`);
    };
    const f16 = !!gpu?.features?.has?.("shader-f16");
    return pipeline("automatic-speech-recognition", m.id, { dtype: gpu && !f16 && m.zaloha ? m.zaloha : m.dtype, device: gpu ? "webgpu" : "wasm", progress_callback });
  })();
  modely[ktery].catch(() => { delete modely[ktery]; });
  return modely[ktery];
}

// Whisper si v hudbě a tichu „vymýšlí“ podpisy z televizních titulků – ty do přepisu nepatří.
const HALUCINACE = /titulky vytvořil|johnyx|titulky:? |www\.|děkuji za pozornost\.?$|odebírejte můj kanál$/i;
const rms = (d, a, b) => { let s = 0; a = Math.max(0, a); b = Math.min(d.length, b); for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, b - a)); };
// nejtišší místo v posledních vteřinách bloku → střih přepisu nikdy nepadne doprostřed slova
function tichyRez(pcm, odS, doS) {
  const okno = Math.round(0.16 * SR);
  let nej = doS, min = Infinity;
  for (let t = odS; t < doS - 0.16; t += 0.04) { const r = rms(pcm, Math.round(t * SR), Math.round(t * SR) + okno); if (r < min) { min = r; nej = t + 0.08; } }
  return nej;
}
async function prepisBlok(pcm, posun, model) {
  if (rms(pcm, 0, pcm.length) < 0.002) return [];
  const r = await model(pcm, { language: "czech", task: "transcribe", return_timestamps: "word" });
  if (HALUCINACE.test(String(r.text || "").trim()) && String(r.text).length < 80) return [];
  const strop = pcm.length / SR;
  return (r.chunks || []).map((c) => {
    const od = Math.min(strop, c.timestamp?.[0] ?? 0), d = Math.min(strop, c.timestamp?.[1] ?? od + 0.3);
    return { text: String(c.text || "").trim(), od: +(posun + od).toFixed(2), do: +(posun + Math.max(d, od + 0.05)).toFixed(2) };
  }).filter((w) => w.text && !/^[\[(♪]/.test(w.text));
}
// Celý přepis po blocích do 28 s. Po každém bloku volá priBloku → průběžné uložení, po zavření stránky se naváže.
async function prepis(zdroj, { od = 0, doCas = zdroj.delka, ktery = "velky", stav = () => {}, priBloku = async () => {}, zruseno = () => false } = {}) {
  const model = await whisper(ktery, stav);
  let t = od; const start = Date.now();
  while (t < doCas - 0.2) {
    if (zruseno()) return false;
    const konec = Math.min(doCas, t + 28);
    const pcm = await zdroj.pcm16(t, konec);
    const rez = konec >= doCas ? konec - t : tichyRez(pcm, 20, konec - t);
    const slova = await prepisBlok(pcm.subarray(0, Math.round(rez * SR)), t, model);
    t += rez;
    const hotovo = (t - od) / (doCas - od), zbyva = ((Date.now() - start) / hotovo) * (1 - hotovo) / 1000;
    await priBloku(slova, t);
    stav(`🎧 Přepisuji ${casText(t)} / ${casText(doCas)} · zbývá asi ${zbyva > 90 ? `${Math.round(zbyva / 60)} min` : `${Math.max(1, Math.round(zbyva))} s`}`, hotovo);
  }
  return true;
}
const casText = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`; };

// SRT → slova. Čas uvnitř titulku je odhad podle délky slov (odhad: true); přesně se dorovná u vybraných úseků.
function zSrt(text) {
  const cas = (x) => { const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(x); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +`0.${m[4]}` : NaN; };
  const out = [];
  for (const blok of String(text).replace(/^\uFEFF/, "").replace(/\r/g, "").split(/\n\s*\n/)) {
    const radky = blok.split("\n"), i = radky.findIndex((r) => r.includes("-->"));
    if (i < 0) continue;
    const [a, b] = radky[i].split("-->").map(cas);
    const w = radky.slice(i + 1).join(" ").replace(/<[^>]+>|\{[^}]+\}/g, "").split(/\s+/).filter(Boolean);
    if (!(b > a) || !w.length) continue;
    const zn = w.reduce((s, x) => s + x.length + 1, 0); let t = a;
    for (const x of w) { const d = ((x.length + 1) / zn) * (b - a); out.push({ text: x, od: +t.toFixed(2), do: +(t + d).toFixed(2), odhad: true }); t += d; }
  }
  return out.sort((x, y) => x.od - y.od);
}
let citac = 0;
function ocisluj(slova, od = 0) { citac = od; return slova.map((w) => ({ ...w, id: ++citac })); }

// ------------------------------------------------------------------ věty --

const holy = (t) => String(t || "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ZKRATKY = /^(např|tzv|atd|apod|č|čís|str|sv|dr|mgr|ing|mr|st|jr|min|max|mil|tis|cca|resp|tj|aj|[a-zčřšž])\.$/i;
function vety(slova) {
  const out = []; let v = [];
  const pridej = (s) => out.push({ i: out.length, slova: s, od: s[0].od, do: s[s.length - 1].do, text: s.map((w) => w.text).join(" ") });
  // Titulky bez teček: přes 32 slov už to není jedna věta. Dělí se v nejdelší pauze, velké písmeno pomáhá.
  const rozdel = (s) => {
    if (s.length <= 32) return pridej(s);
    let nej = 0, k = Math.floor(s.length / 2);
    for (let i = 5; i < s.length - 4; i++) {
      const b = Math.min(1.2, Math.max(0, s[i].od - s[i - 1].do)) + (/^\p{Lu}\p{Ll}/u.test(s[i].text) ? 0.35 : 0) + (/[,;:]$/.test(s[i - 1].text) ? 0.15 : 0) - Math.abs(i / s.length - 0.5) * 0.2;
      if (b > nej) { nej = b; k = i; }
    }
    rozdel(s.slice(0, k)); rozdel(s.slice(k));
  };
  const zavri = () => { if (v.length) rozdel(v); v = []; };
  slova.forEach((w, i) => {
    v.push(w);
    const dalsi = slova[i + 1];
    if (!dalsi) return zavri();
    const mezera = dalsi.od - w.do;
    const tecka = /[.!?…]["“”»)]?$/.test(w.text);
    // „80. let“, „23. prosince“, „např.“ větu nekončí
    const radova = /^\d{1,4}\.$/.test(w.text) && (/^\p{Ll}/u.test(dalsi.text) || (mezera < 0.25 && /^\d/.test(dalsi.text)));
    const zkratka = ZKRATKY.test(w.text) && mezera < 0.35;
    if ((tecka && !radova && !zkratka) || mezera > 1.6) zavri();
  });
  zavri();
  return out;
}

// -------------------------------------------------------- pravidla (bez AI) --

// \b a \w v JavaScriptu neznají háčky a čárky („úder“ by nezačínalo na hranici slova) → česká podoba
const cz = (re) => new RegExp(re.source.replace(/\\b/g, "(?:(?<![\\p{L}\\p{N}])(?=[\\p{L}\\p{N}])|(?<=[\\p{L}\\p{N}])(?![\\p{L}\\p{N}]))").replace(/\\w/g, "[\\p{L}\\p{N}_]"), re.flags);
const LEXIKON = [
  ["konflikt", /\b(bitk|rvačk|rváč|pěst|úder|udeř|zbil|napad|konflikt|hádk|pomst|nenávi|nepřátel|válk|zápas\w* pěst|knokaut|loket|lokt|krv|rozbil|zmlát|vyhrož|urazil|urážel)/iu, 16],
  ["křivda", /\b(křivd|nespravedl|podve|okrad|ukrad|zrad|vyhodil|vyhodi|odmít|nikdo ho nechtěl|zapomně|ponížen|neprávem|odepř|lhal|lež)/iu, 17],
  ["skandál", /\b(skandál|drog|heroin|kokain|alkohol|závislost|vězen|zatč|soud|obvin|doping|sázk|policie|zakáz|trest smrti|distanc|diskvalif|smrt|zemřel|umřel|zabil|tragéd)/iu, 18],
  ["sporný názor", /\b(nikdy nikdo|nejlepší|nejhorší|přeceň|podceň|nezaslouž|kriticky|litoval|ostuda|hanb|omyl|pravda je|ve skutečnosti|mýtus|místo aby)/iu, 11],
  ["šokující číslo", /\b(\d{3,}|\d+ ?(milion|miliard|tisíc|hodin|zápas|gól|let))/iu, 9],
].map(([k, re, b]) => [k, cz(re), b]);
const DUVODY = { "konflikt": "Otevírá konflikt, divák chce vědět, jak dopadl.", "křivda": "Křivda vyvolá emoci a chuť zastat se.", "skandál": "Skandál nebo osobní pád zastaví palec.", "sporný názor": "Tvrzení, se kterým část lidí nebude souhlasit.", "šokující číslo": "Číslo, kterému se nechce věřit." };
const POZDRAV = cz(/\b(ahoj|čau|zdravím|vítejte|vítám|dobrý den|dneska? (se podíváme|si řekneme|vám)|v (tomhle|tomto|dnešním) videu|odběr|odebír|lajk|like|zvon(eč|k)|nezapome\w+ (na|dát)|komentář|sledujte|kanál|kanálu|discord|instagram|tiktok|sociální sítě|sociálních sítích|popisku|pod videem|pojďme na (to|let)|to by bylo pro)/iu);
// Pozdrav a výzva k odběru do reelu nepatří ani uprostřed. Krátká věta vklíněná mezi dvě výzvy k nim patří taky.
const upoutavky = (V) => { const p = V.map((v) => POZDRAV.test(v.text)); return V.map((v, i) => p[i] || (p[i - 1] && (p[i + 1] || p[i + 2]) && !skoreVety(v).kat)); };
const ODKAZUJE = cz(/^(a|ale|i|on|ona|oni|ten|ta|to|tohle|toho|tomu|jeho|její|jemu|jí|tam|proto|přesto|však|jenže|pak|potom|navíc|také|taky|sám|dostal|bylo to|tím|stejn\w+|který\w*|která|o rok|ve věku)\b/iu);
const rozumna = (v) => { const n = v.slova.length; return n >= 5 && n <= 28 && v.do - v.od >= 1.5 && v.do - v.od <= 13; };

function skoreVety(v) {
  let s = 38, kat = null, nej = 0;
  for (const [k, re, body] of LEXIKON) if (re.test(v.text)) { s += body; if (body > nej) { nej = body; kat = k; } }
  if (/\?$/.test(v.text)) s += 8;
  if (/\p{Ll}[^.!?]*\s\p{Lu}\p{L}{2,}/u.test(v.text)) s += 6;               // jméno uvnitř věty
  if (cz(/\b(nikdy|nikdo|jediný|všichni|každý|poprvé|naposledy|rekord)\b/iu).test(v.text)) s += 7;
  if (ODKAZUJE.test(v.text)) s -= 16;                                       // bez kontextu nedává smysl
  if (POZDRAV.test(v.text)) s -= 60;
  if (v.slova.length > 18) s -= 8;
  return { skore: Math.max(0, Math.min(96, s)), kat };
}
// Pauza nad 1,2 s je v longformu znělka nebo předěl → z reelu se vystřihne a do délky se nepočítá.
const PAUZA = 1.2;
const bezPauz = (V, a, b) => { const out = []; let z = a; for (let i = a + 1; i <= b; i++) if (V[i].od - V[i - 1].do > PAUZA) { out.push([z, i - 1]); z = i; } out.push([z, b]); return out; };
const delkaVet = (V, a, b) => bezPauz(V, a, b).reduce((s, [x, y]) => s + V[y].do - V[x].od + 0.2, -0.2);
// konec na dokončené myšlence: pauza za větou, délka blízko cíle, další věta začíná něco nového
function nejlepsiKonec(V, a, { min, max, cil, zakaz = () => false, presPredel = false }) {
  let nej = null, predely = 0;
  for (let b = a; b < V.length; b++) {
    if (zakaz(b)) break;
    const d = delkaVet(V, a, b);
    if (d > max) break;
    if (b > a && V[b].od - V[b - 1].do > 4) { if (!presPredel) break; predely++; } // další kapitola mluví o někom jiném, spojením by se změnil význam
    if (d < min) continue;
    const pauza = V[b + 1] ? V[b + 1].od - V[b].do : 1;
    let s = 20 - Math.abs(d - cil) * 1.3 + Math.min(1.2, pauza) * 12 - predely * 12;
    if (/[?!]$/.test(V[b].text)) s += 6;
    if (cz(/\b(ale|přesto|jenže|příběh|tohle je|jednou|nikdy|dodnes)\b/iu).test(V[b].text)) s += 4;
    if (V[b + 1] && ODKAZUJE.test(V[b + 1].text)) s -= 7;
    if (POZDRAV.test(V[b].text)) s -= 30;
    if (!nej || s > nej.s) nej = { b, s };
  }
  return nej?.b ?? null;
}
// Reelsko A: od první silné věty po pozdravu
function zacatekPravidla(V, rozsah) {
  const up = upoutavky(V), kand = V.filter((v) => v.od < Math.max(90, V[0].od + 90) && !up[v.i] && v.slova.length >= 4);
  if (!kand.length) return null;
  const silna = kand.find((v) => skoreVety(v).skore >= 42 && !ODKAZUJE.test(v.text)) || kand[0];
  for (const [zakaz, start] of [(i) => up[i], () => false].flatMap((z) => [silna.i, ...kand.filter((v) => !ODKAZUJE.test(v.text)).map((v) => v.i), ...kand.map((v) => v.i)].map((i) => [z, i]))) {
    const b = nejlepsiKonec(V, start, { ...rozsah, zakaz, presPredel: true });
    if (b != null) return { od: start, do: b, duvod: "Začíná první silnou větou po úvodu a končí dokončenou myšlenkou před pauzou." };
  }
  return null;
}
// Reelsko B: 5 začátků z celého videa (rozprostřených), každý s navazujícím celkem vět
function hackyPravidla(V, rozsah, A = null, pocet = 5) {
  const up = upoutavky(V), vA = (i) => up[i] || (A && i >= A.od && i <= A.do);
  // bez jména v prvních třech větách divák neví, o kom je řeč
  const jmeno = (i) => jmenaZeSlov(V.slice(i, i + 3).flatMap((v) => v.slova)).length > 0;
  const kand = V.filter((v) => rozumna(v) && !vA(v.i)).map((v) => ({ v, ...skoreVety(v) })).map((x) => (x.kat ? x : { ...x, skore: Math.min(44, x.skore) })).map((x) => (jmeno(x.v.i) ? x : { ...x, skore: Math.max(0, x.skore - 14) })).sort((a, b) => !!b.kat - !!a.kat || b.skore - a.skore);
  const out = [];
  for (const x of kand) {
    if (out.length >= pocet) break;
    if (out.some((o) => Math.abs(V[o.veta].od - x.v.od) < 20)) continue;
    const b = nejlepsiKonec(V, x.v.i, { ...rozsah, zakaz: vA });
    if (b == null) continue;
    out.push({ veta: x.v.i, useky: [[x.v.i, b]], kategorie: x.kat || "silná věta", skore: x.skore, duvod: DUVODY[x.kat] || "Nic ostřejšího už v přepisu není, tahle věta funguje jako začátek nejlíp ze zbytku.", zdroj: "pravidla" });
  }
  return out.sort((a, b) => b.skore - a.skore);
}

// ------------------------------------------------------------------ AI --

const AI = () => window.DHAI;
const maAI = () => !!AI()?.maKlic?.();
const obj = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required });
const pole = (items) => ({ type: "array", items });
const T = { type: "string" }, I = { type: "integer" }, N = { type: "number" };
const radkyVet = (V, a = 0, b = V.length - 1) => V.slice(a, b + 1).map((v) => `${v.i} · ${casText(v.od)} (${(v.do - v.od).toFixed(1)} s) · ${v.text}`).join("\n");

const SCHEMA_VYBER = obj({
  zacatek: obj({ od_veta: I, do_veta: I, duvod: T }),
  hacky: pole(obj({ veta: I, pokracovani: pole(obj({ od_veta: I, do_veta: I })), kategorie: { type: "string", enum: LEXIKON.map((x) => x[0]) }, skore: I, duvod: T })),
});
// AI vrací jen čísla vět, text se vždy bere z přepisu – věta tedy ve videu opravdu je.
async function vyberAI(V, rozsah, nazev) {
  const r = await AI().gemini({
    system: `Jsi střihač krátkých videí (Reels, Shorts, TikTok) českého hokejového kanálu „Deník hokeje“. Z přepisu dlouhého videa vybíráš dva různé reely. Pracuješ jen s čísly vět z přepisu, text nikdy nepřepisuj ani nevymýšlej.

REEL „zacatek“: souvislý rozsah vět ze začátku videa. Vynech znělku, pozdrav, výzvu k odběru a představení videa. První věta musí být silná a pochopitelná bez kontextu. Poslední věta dokončí myšlenku a zároveň láká na zbytek. Délka řeči ${rozsah.min}–${rozsah.max} s.

REEL „hacky“: 5 kontroverzních začátků z CELÉHO videa (mimo rozsah „zacatek“), seřazených od nejlepšího. Hledej konflikt, křivdu, skandál, sporný názor nebo šokující číslo.
- "veta" = věta, která zazní jako úplně první. Musí být srozumitelná sama o sobě (ne „On ho pak…“).
- "pokracovani" = úseky vět, které hrají hned po ní: nejdřív nutný kontext, potom vyostření. Nejlepší je jeden souvislý úsek hned za větou. Nejvýš 2 úseky, v pořadí, v jakém jdou ve videu.
- Řeč celkem včetně první věty ${rozsah.min}–${rozsah.max} s. Délky vět máš v závorkách, sečti je.
- Střih nesmí změnit význam: nevynechej větu, která tvrzení popírá, oslabuje nebo říká, že jde o cizí názor.
- "skore" 0–100 = jak silně zastaví palec. "duvod" = jedna krátká konkrétní česká věta proč.`,
    zadani: `NÁZEV: ${nazev}\n\nPŘEPIS (číslo věty · čas (délka) · text):\n${radkyVet(V)}`,
    schema: SCHEMA_VYBER, teplota: 0.4,
  });
  return overVyber(r, V, rozsah);
}
// Kontrola odpovědi AI: existující věty, délka, žádný překryv s A; co nesedí, se opraví pravidly nebo zahodí.
function overVyber(r, V, rozsah) {
  const ok = (i) => Number.isInteger(i) && i >= 0 && i < V.length;
  const { min, max } = rozsah;
  let A = null; const z = r?.zacatek;
  if (z && ok(z.od_veta) && ok(z.do_veta) && z.do_veta >= z.od_veta) {
    const d = delkaVet(V, z.od_veta, z.do_veta);
    const b = d >= min && d <= max ? z.do_veta : nejlepsiKonec(V, z.od_veta, rozsah);
    if (b != null) A = { od: z.od_veta, do: b, duvod: z.duvod };
  }
  A = A || zacatekPravidla(V, rozsah);
  const vA = (i) => A && i >= A.od && i <= A.do;
  const hacky = [];
  for (const h of r?.hacky || []) {
    if (!ok(h.veta) || vA(h.veta) || hacky.some((x) => x.veta === h.veta)) continue;
    let useky = [[h.veta, h.veta]];
    for (const u of h.pokracovani || []) {
      let a = u.od_veta, b = u.do_veta;
      if (!ok(a) || !ok(b) || b < a) continue;
      if (a <= h.veta && b >= h.veta) a = h.veta + 1; // věta nesmí zaznít dvakrát
      if (a > b) continue;
      const posl = useky[useky.length - 1];
      if (a === posl[1] + 1) posl[1] = b; else if (a > posl[1] || useky.length === 1) useky.push([a, b]);
    }
    useky = useky.slice(0, 3);
    const d = useky.reduce((s, [a, b]) => s + delkaVet(V, a, b), 0);
    if (d < min || d > max || useky.some(([a, b]) => { for (let i = a; i <= b; i++) if (vA(i)) return true; return false; })) {
      const b = nejlepsiKonec(V, h.veta, { ...rozsah, zakaz: vA });
      if (b == null) continue;
      useky = [[h.veta, b]];
    }
    hacky.push({ veta: h.veta, useky, kategorie: h.kategorie || "sporný názor", skore: Math.max(0, Math.min(100, Math.round(h.skore || 0))), duvod: h.duvod || "", zdroj: "AI" });
  }
  hacky.sort((a, b) => b.skore - a.skore);
  for (const x of hackyPravidla(V, rozsah, A, 8)) { if (hacky.length >= 5) break; if (!hacky.some((h) => Math.abs(V[h.veta].od - V[x.veta].od) < 15)) hacky.push(x); }
  return { A, hacky: hacky.slice(0, 5) };
}
// Nemění střih význam? (jen když se přeskakují věty nebo AI klíč je k dispozici)
async function overVyznam(V, useky) {
  const a = Math.max(0, Math.min(...useky.map((u) => u[0])) - 6), b = Math.min(V.length - 1, Math.max(...useky.map((u) => u[1])) + 6);
  return AI().gemini({
    system: "Kontroluješ férovost střihu. Porovnej původní pasáž a sestřih. ok = false jen tehdy, když sestřih mění význam: vynechal popření, podmínku, citaci cizího názoru nebo připisuje čin či výrok někomu jinému. problem = jedna krátká česká věta (při ok prázdná).",
    zadani: `PŮVODNÍ PASÁŽ:\n${radkyVet(V, a, b)}\n\nSESTŘIH:\n${useky.map(([x, y]) => V.slice(x, y + 1).map((v) => v.text).join(" ")).join("\n[střih]\n")}`,
    schema: obj({ ok: { type: "boolean" }, problem: T }), teplota: 0,
  });
}
// Oprava přepisu: AI vrací jen opravená slova podle čísla, takže časy zůstanou přesné.
async function opravPrepis(slova, stav = () => {}) {
  const KUS = 700; let zmen = 0;
  for (let i = 0; i < slova.length; i += KUS) {
    stav(`✨ AI opravuje přeslechy v přepisu… ${Math.min(slova.length, i + KUS)} / ${slova.length} slov`);
    const kus = slova.slice(i, i + KUS);
    const r = await AI().gemini({
      system: "Opravuješ automatický přepis českého videa o historii hokeje. Vrať JEN slova, která jsou zjevně přeslechnutá nebo špatně napsaná (jména hráčů a klubů, překlepy, diakritika). Slovo nahraď jedním slovem, nic nepřidávej, nespojuj, nestylizuj a čísla neměň. Zachovej interpunkci na konci slova. Když si nejsi jistý, slovo vynech.",
      zadani: kus.map((w, j) => `${j}:${w.text}`).join(" "),
      schema: obj({ opravy: pole(obj({ cislo: I, text: T })) }), teplota: 0,
    });
    for (const o of r.opravy || []) {
      const w = kus[o.cislo], t = String(o.text || "").trim();
      if (!w || !t || /\s/.test(t) || t === w.text || cisla(w.text).join() !== cisla(t).join()) continue;
      w.text = t; zmen++;
    }
  }
  return zmen;
}

const CISLO_S_VETOU = obj({ popisek: T, hodnota: T, hodnota2: T });
const SCHEMA_OBOHAT = obj({
  nazev: T, popisek: T, hashtagy: pole(T),
  zvyraznit: pole(I),
  jmena: pole(obj({ slovo: I, jmeno: T, typ: { type: "string", enum: ["hrac", "klub"] } })),
  hook: T, otazka: T,
  karty: pole(obj({ typ: { type: "string", enum: ["cislo", "mapa", "porovnani", "zebricek", "osa", "petka"] }, veta: I, titul: T, levy: T, pravy: T, radky: pole(CISLO_S_VETOU), mista: pole(obj({ nazev: T, clanek: T })) })),
});
async function obohatAI(V, slovaReelu, useky, nazev) {
  const r = await AI().gemini({
    system: `Připravuješ grafiku ke krátkému hokejovému videu kanálu „Deník hokeje“. Pracuj jen s tím, co v textu zazní. Nic nevymýšlej.
- zvyraznit: čísla slov, která mají svítit barevně (jména, čísla, silné výrazy). Asi každé čtvrté slovo.
- jmena: hráči a kluby, u kterých pomůže fotka nebo logo. slovo = číslo prvního slova jména, jmeno = celé jméno v 1. pádě (např. „Dominik Hašek“).
- hook: velký titulek přes první 3 vteřiny. 3–7 slov, nejvýš 45 znaků, česky, bez emoji. Pojmenuj konkrétní spor, zvrat nebo křivdu z téhle části a nech otevřenou otázku. Musí být pravdivý podle textu, neopakuj doslova první větu a nepiš fráze typu „tohle nečekáš“. Pointu (1–3 slova za sebou) dej mezi *hvězdičky*.
- otazka: otázka do závěru, na kterou divák dostane odpověď v celém videu, nejvýš 32 znaků. Když taková z textu neplyne, nech prázdné.
- karty: 0–4 grafiky, které divákovi něco UKÁŽOU. Jen opakovat větu nebo dát do obrazu nedůležité číslo je chyba, to radši žádnou. Střídej druhy. veta = číslo věty, ve které údaj zazní. Každé číslo musí v textu doslova zaznít.
  mapa = cesta nebo přesun (mista: odkud, kam; jen jedno, když odkud nezazní). nazev = česky v 1. pádě, clanek = přesný název článku o tom městě na anglické Wikipedii, např. „Odessa, Texas“.
  cislo = číslo, které je pointou věty (radky[0]: hodnota jen číslicemi, popisek = jednotka ve správném tvaru, např. „hodin cesty“, „gólů“, nejvýš 3 slova) · porovnani = dva hráči (levy, pravy, radky s hodnota a hodnota2) · zebricek = popisek a hodnota · osa = časová osa (hodnota = rok, popisek = co se stalo, max 4 slova) · petka = hokejová pětka (6 řádků: popisek = LK, C, PK, LO, PO, B; hodnota = příjmení).
  titul jen u žebříčku (čí statistika to je), nejvýš 24 znaků. Nepoužitá pole nech prázdná.
- nazev: krátký úderný název reelu, max 45 znaků, bez emoji.
- popisek: 2–3 krátké věty, na konci otázka do komentářů. hashtagy: 3–5.
${AI().COPY ? "Styl popisku: věcný, vyprávěcí, bez frází." : ""}`,
    zadani: `VIDEO: ${nazev}\n\nVĚTY REELU:\n${useky.map(([a, b]) => radkyVet(V, a, b)).join("\n")}\n\nSLOVA REELU (číslo:slovo):\n${slovaReelu.map((w, i) => `${i}:${w.text}`).join(" ")}`,
    schema: SCHEMA_OBOHAT, teplota: 0.5,
  });
  return r;
}

// ------------------------------------------------------- čísla a ověření --

const cisla = (t) => (String(t).match(/\d+(?:[ \u00a0.]\d{3})*(?:,\d+)?/g) || []).map((x) => x.replace(/[ \u00a0.]/g, ""));
const SLOVNE = { nul: 0, jed: 1, prvn: 1, dv: 2, druh: 2, tř: 3, třet: 3, čtyř: 4, čtvrt: 4, pět: 5, pát: 5, šest: 6, sedm: 7, osm: 8, devět: 9, devát: 9, deset: 10, desát: 10 };
// Zazní číslo ve větě? Číslicemi, nebo slovy (přes stejný převodník čísel, jaký používá hlas).
function cisloZazni(cislo, text) {
  const c = String(cislo).replace(/[ \u00a0.]/g, "");
  if (!/^\d+(,\d+)?$/.test(c)) return false;
  const t = String(text);
  if (cisla(t).includes(c)) return true;
  // číslo rozdělené mezerou nebo sezóna „1974/75“
  if (t.replace(/(\d)[ \u00a0](?=\d{3}\b)/g, "$1").match(new RegExp(`(^|\\D)${c}(\\D|$)`))) return true;
  const n = +c;
  const slovne = window.DHReelsHlas?.cisloSlovy?.(n);
  const kmeny = (s) => norm(s).split(" ").filter(Boolean).map((x) => (x.length > 4 ? x.slice(0, -1) : x));
  if (slovne && n > 10) { const s = ` ${kmeny(t).join(" ")} `; if (s.includes(` ${kmeny(slovne).join(" ")} `)) return true; }
  if (n <= 10) return String(t).toLowerCase().split(/\s+/).some((w) => Object.entries(SLOVNE).some(([k, h]) => h === n && holy(w).startsWith(k) && holy(w).length <= k.length + 4 && !(k === "jed" && !/^jed(en|n)/.test(holy(w)))));
  return false;
}
// Ověří všechna čísla karty. Vrací { ok, body: [{ cislo, ok, kde }] }; kde = věta z longformu nebo zadaný zdroj.
const poleKarty = (k) => (k.typ === "petka" || k.typ === "mapa" ? [] : (k.radky || []).flatMap((r) => [r.hodnota, r.hodnota2]).concat((k.radky || []).map((r) => cisla(r.popisek).join(" ")), cisla(k.titul), cisla(k.podtitul)));
function overKartu(karta, V, reelVety = null) {
  const zdrojOk = !!karta.zdrojOvereno && /^https?:\/\/\S+\.\S+/.test(karta.zdrojUrl || "");
  const body = [];
  const vsechnaCisla = [...new Set(poleKarty(karta).flatMap((x) => cisla(x)))];
  const poradi = [...(reelVety || []), ...V.filter((v) => !reelVety?.includes(v))];
  for (const c of vsechnaCisla) {
    const kde = poradi.find((v) => cisloZazni(c, v.text));
    if (kde) body.push({ cislo: c, ok: true, kde: `longform ${casText(kde.od)}: „${kde.text}“`, cas: kde.od });
    else body.push({ cislo: c, ok: zdrojOk, kde: zdrojOk ? karta.zdrojUrl : "v longformu nezaznělo a chybí ověřený zdroj" });
  }
  if (karta.typ === "petka") {
    const cely = ` ${norm(V.map((v) => v.text).join(" "))} `;
    for (const r of karta.radky || []) {
      if (!r.hodnota) { body.push({ cislo: r.popisek, ok: false, kde: "chybí jméno" }); continue; }
      const k = norm(r.hodnota).split(" ").pop(), kmen = k.length > 5 ? k.slice(0, -2) : k.slice(0, -1) || k;
      const zazni = cely.includes(` ${kmen}`);
      body.push({ cislo: r.hodnota, ok: zazni || zdrojOk, kde: zazni ? "zaznělo v longformu" : zdrojOk ? karta.zdrojUrl : "jméno v longformu nezaznělo a chybí ověřený zdroj" });
    }
  }
  if (karta.typ === "mapa") {
    const cely = ` ${norm(V.map((v) => v.text).join(" "))} `, Tit = window.DHTitulky, zname = new Set(Tit ? V.flatMap((v) => Tit.oznac(v.slova.map((w) => w.text)).map((z) => z.misto?.nazev).filter(Boolean)) : []);
    for (const m of karta.mista || []) { const q = norm(m.nazev).split(" ")[0], zazni = zname.has(m.nazev) || (q.length > 2 && cely.includes(` ${q.slice(0, Math.max(3, q.length - 2))}`)), bod = !!window.DHGrafika?.bodMapy(m); body.push({ cislo: m.nazev, ok: (zazni || !!m.rucne) && bod, kde: !bod ? "místo jsem na mapě nenašel" : !zazni ? (m.rucne ? "zadáno ručně" : "místo v longformu nezaznělo") : m.zdroj || "zaznělo v longformu" }); }
  }
  const prazdna = karta.typ === "mapa" ? !(karta.mista || []).length : !(karta.radky || []).some((r) => String(r.hodnota || "").trim());
  return { ok: !prazdna && body.length > 0 && body.every((b) => b.ok), body, prazdna };
}
// Karty bez AI: jen doslova to, co zazní („333 zápasů zakončených bitkou“, „204 gólů, 402 asistencí“).
const JEDNOTKY = /^(gól|branek|brank|asistenc|bod|zápas|zásah|titul|pohár|cup|trestn|minut|sezón|sezon|let|rok|hodin|bitek|bitk|dolar|korun|milion|miliard|medail|utkán|vítězstv|porážek|divák|hráč|klub|týdn|měsíc|stup)/iu;
function kartyPravidla(vetyReelu) {
  const out = [];
  for (const v of vetyReelu) {
    const mapa = window.DHGrafika?.mapaVety(v); if (mapa) { out.push(mapa); continue; }
    const nal = [];
    v.slova.forEach((w, i) => {
      const c = cisla(w.text)[0];
      if (!c || /\d\.$/.test(w.text) || !/^\D?\d[\d.,]*\D?$/.test(w.text)) return;
      let j = i + 1, h = c;
      if (/^\d{3}\D?$/.test(v.slova[j]?.text || "") && c.length <= 3) { h += cisla(v.slova[j].text)[0]; j++; } // „3 000“
      const pop = [];
      while (j < v.slova.length && pop.length < 3) { const t = v.slova[j].text; if (/\d/.test(t)) break; if (/^(a|i|v|ve|na|z|ze|za|s|se|do|k|od|po|pod|nad|dodnes|který|která|které|jen|během|při|proti|víc|si|je|byl|byla|bylo|byli|hned)$/iu.test(holy(t))) break; pop.push(holy(t)); j++; if (/[.,;:!?]$/.test(t)) break; }
      if (!pop.length || !pop.some((p) => JEDNOTKY.test(p))) return;
      if (/^(19|20)\d\d$/.test(h) && (!JEDNOTKY.test(pop[0]) || /^(roce|roku|rok|sezon|léta|od|do|až)/iu.test(holy(v.slova[i - 1]?.text || "")))) return; // letopočet není statistika
      nal.push({ hodnota: h, popisek: pop.join(" "), slovo: w });
    });
    const jmeno = jmenaZeSlov(v.slova)[0]?.text;
    if (nal.length >= 2) out.push({ typ: "zebricek", slovo: nal[0].slovo.id, titul: "V číslech", podtitul: "", radky: nal.map(({ hodnota, popisek }) => ({ hodnota, popisek })), jmeno });
    else if (nal.length === 1 && +nal[0].hodnota >= (/titul|pohár|cup|medail/iu.test(nal[0].popisek) ? 2 : 5)) out.push({ typ: "cislo", slovo: nal[0].slovo.id, titul: "", podtitul: "", radky: [{ hodnota: nal[0].hodnota, popisek: nal[0].popisek }], jmeno });
  }
  return out;
}

// ----------------------------------------------------------- jména a fotky --

const MESTA = /^(filadelf|detroit|boston|edmonton|montreal|toront|philadelph|vancouver|chicag|pittsburg|calgar|ottaw|washington|colorad|denver|dallas|buffal|winnipeg|nashvill|minnesot|florid|kaliforn|moskv|prah|praz|stockholm|helsin|kanad|amerik|evrop|svedsk|finsk|rusk|cesk|slovensk|enforcer|bitkar|bytkar|kapitol|liga|ligy|lize|hart|norris|vezin|calder|smythe)/;
const NEJMENO = new Set("detroit boston edmonton montreal montreal toronto philadelphia vancouver new york kanada kanady kanade usa rusko sssr cesko praha evropa nhl khl stanley cup stanleyho pohar all star narozen leden".split(" "));
const KLUBY = { "detroit red wings": "Detroit Red Wings", "red wings": "Detroit Red Wings", "boston bruins": "Boston Bruins", "bruins": "Boston Bruins", "edmonton oilers": "Edmonton Oilers", "oilers": "Edmonton Oilers", "montreal canadiens": "Montreal Canadiens", "canadiens": "Montreal Canadiens", "toronto maple leafs": "Toronto Maple Leafs", "maple leafs": "Toronto Maple Leafs", "philadelphia flyers": "Philadelphia Flyers", "flyers": "Philadelphia Flyers", "new york rangers": "New York Rangers", "rangers": "New York Rangers", "new york islanders": "New York Islanders", "islanders": "New York Islanders", "pittsburgh penguins": "Pittsburgh Penguins", "penguins": "Pittsburgh Penguins", "chicago blackhawks": "Chicago Blackhawks", "colorado avalanche": "Colorado Avalanche", "vancouver canucks": "Vancouver Canucks", "canucks": "Vancouver Canucks", "washington capitals": "Washington Capitals", "buffalo sabres": "Buffalo Sabres", "new jersey devils": "New Jersey Devils", "dukla jihlava": "HC Dukla Jihlava", "sparta praha": "HC Sparta Praha", "kometa brno": "HC Kometa Brno", "slavia praha": "HC Slavia Praha", "vsetin": "VHK ROBE Vsetín" };
// Skupiny slov s velkým písmenem uvnitř věty = pravděpodobná jména.
function jmenaZeSlov(slova) {
  const out = []; let akt = [], naZacatku = false;
  const zavri = () => {
    if (akt.length) {
      const text = akt.map((w) => holy(w.text)).join(" "), n = norm(text);
      const klub = Object.keys(KLUBY).find((k) => n.includes(k));
      if (klub) out.push({ text: KLUBY[klub], slova: akt, typ: "klub" });
      else if (!n.split(" ").every((x) => NEJMENO.has(x) || MESTA.test(x)) && (akt.length >= 2 || !naZacatku) && text.length > 3) out.push({ text, slova: akt, typ: "hrac" });
    }
    akt = [];
  };
  slova.forEach((w, i) => {
    const h = holy(w.text);
    if (!/^\p{Lu}[\p{L}'’-]*\p{Ll}[\p{L}'’-]*$/u.test(h)) return zavri();
    if (!akt.length) naZacatku = i === 0 || /[.!?…]$/.test(slova[i - 1].text);
    akt.push(w);
    if (/[,.!?;:]$/.test(w.text)) zavri();
  });
  zavri();
  return out;
}
const kmen = (s) => { const n = norm(s).replace(/ /g, ""); return n.slice(0, Math.max(3, n.length - 3)); };
// přeslech v přepisu („Niedermeyer“): jedno písmeno v dlouhém příjmení smí být jinak
const jednoVedle = (x, y) => { const k = kmen(x), l = y.slice(0, k.length); return k.length >= 6 && l.length === k.length && [...k].filter((c, i) => c !== l[i]).length <= 1; };
function shodaJmena(hledane, titul) {
  const a = norm(hledane).split(" ").filter((x) => x.length > 1), b = norm(titul.replace(/\(.*\)/, "")).split(" ");
  return a.length > 0 && a.every((x, i) => b.some((y) => y.startsWith(kmen(x)) || x.startsWith(kmen(y)) || (i > 0 && jednoVedle(x, y)))) && Math.abs(a.length - b.length) <= 1;
}
const bezHtml = (t) => { const d = new DOMParser().parseFromString(String(t || ""), "text/html"); return d.body.textContent.trim(); };
// Článek musí být podle Wikidat o člověku a o hokeji – ne o lajně, trofeji nebo jmenovci z jiného oboru.
async function jeHokejista(clanek) {
  const q = clanek.pageprops?.wikibase_item; if (!q) return false;
  try {
    const d = await (await (AI()?.wikimediaFetch || fetch)(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=claims&ids=${q}`)).json();
    const c = d.entities?.[q]?.claims || {}, ma = (vl, ...id) => (c[vl] || []).some((x) => id.includes(x.mainsnak?.datavalue?.value?.id));
    return ma("P31", "Q5") && (ma("P641", "Q41466") || ma("P106", "Q11774891", "Q5137571") || /hokej|hockey/i.test(clanek.description || ""));
  } catch { return false; }
}
// Skutečná fotka osoby z Wikipedie: hlavní obrázek článku, jehož název odpovídá jménu (skloňování nevadí). Jen volné licence.
async function fotkaJmena(jmeno, typ = "hrac") {
  const f = AI()?.wikimediaFetch || fetch;
  const slova = jmeno.split(" "), volne = typ === "hrac" && slova.length > 1 ? `${slova[slova.length - 1]}~2` : null;
  for (const [jazyk, dotaz] of [["cs", jmeno], ["en", jmeno], ...(volne ? [["cs", volne], ["en", volne]] : [])]) {
    const u = `https://${jazyk}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=6&gsrsearch=${encodeURIComponent(`${dotaz} ${jazyk === "cs" ? "hokej" : "hockey"}`)}&prop=pageimages|description|pageprops&ppprop=wikibase_item&piprop=name|original&pilicense=free`;
    let d; try { d = await (await f(u)).json(); } catch { continue; }
    const str = Object.values(d?.query?.pages || {}).sort((a, b) => a.index - b.index).filter((x) => x.pageimage && shodaJmena(jmeno, x.title));
    let s = null;
    if (typ === "klub") s = str.find((x) => /hokej|hockey|klub|team/i.test(x.description || ""));
    else for (const x of str.slice(0, 3)) if (await jeHokejista(x)) { s = x; break; }
    if (!s) continue;
    if (typ === "klub" && !/logo|\.svg$/i.test(s.pageimage)) continue;
    const m = await infoFotky(s.pageimage).catch(() => null);
    if (m) return { ...m, jmeno: s.title.replace(/ \(.*\)$/, ""), clanek: `https://${jazyk}.wikipedia.org/wiki/${encodeURIComponent(s.title.replace(/ /g, "_"))}` };
  }
  return null;
}
async function infoFotky(nazev) {
  const f = AI()?.wikimediaFetch || fetch;
  const d = await (await f(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&titles=${encodeURIComponent(`File:${nazev}`)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1280`)).json();
  const i = Object.values(d?.query?.pages || {})[0]?.imageinfo?.[0];
  if (!i) return null;
  const e = i.extmetadata || {};
  return { url: i.thumburl || i.url, stranka: i.descriptionurl, autor: bezHtml(e.Artist?.value).slice(0, 80), licence: bezHtml(e.LicenseShortName?.value) || "volná licence" };
}

window.DHLongformJadro = { uloz, nacti, smaz, vsechny, noveId, Zdroj, nactiMB, prepis, whisper, grafika, MODELY, TRANSFORMERS, SR, rms, zSrt, ocisluj, vety, holy, norm, cz, casText, skoreVety, zacatekPravidla, hackyPravidla, nejlepsiKonec, bezPauz, delkaVet, vyberAI, overVyber, overVyznam, opravPrepis, obohatAI, maAI, cisla, cisloZazni, overKartu, kartyPravidla, jmenaZeSlov, shodaJmena, fotkaJmena, LEXIKON, POZDRAV };
})();
