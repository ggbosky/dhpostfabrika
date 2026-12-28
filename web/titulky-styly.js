// TITULKY – sdílené styly pro Reels i „Z longformu“:
// • ceny a měny zeleně (35 $, 730 Kč, 2 miliony dolarů) + zvuk cinknutí peněz (syntetizovaný, žádná cizí nahrávka),
// • místa nahoře jako štítek: stát s vlaječkou, město se špendlíkem (jako na mapě),
// • styly „Pop“ (2–3 slova, aktivní slovo vyskočí) a „Box“ (aktivní slovo v barevném rámečku),
// • chytré rozvržení: vyvážené řádky, žádná osamocená předložka na konci řádku, odstup od ovládání Instagramu.
(() => {
"use strict";

const W = 1080, H = 1920;
const ZELENA = "#22ff3a", KREMOVA = "#fff3b0";
const PISMO_CENA = '"Montserrat", "Arial Black", sans-serif';
const PISMO_MISTO = '"Rubik", "Montserrat", "Arial Black", sans-serif';
const PISMO_POP = '"Montserrat", "Arial Black", sans-serif';
const PISMO_BOX = '"Inter Tight", "Helvetica Neue", Arial, sans-serif';
// bezpečná zóna: vpravo jsou tlačítka Instagramu (srdce, komentáře, sdílení), proto je střed titulků o kousek vlevo
const STRED_X = 520, MAX_SIRKA = 860;

const orez = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (k) => 1 - (1 - k) ** 3;
const back = (k) => { const c = 1.9; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };
const odraz = (k) => { // pád s odrazem (špendlík)
  if (k < 0.6) return (k / 0.6) ** 2;
  const x = (k - 0.8) / 0.2; return 1 - 0.12 * (1 - x * x);
};

let pisma = null;
function nactiPisma() {
  if (!pisma && typeof document !== "undefined" && document.fonts?.load) {
    pisma = Promise.all([
      document.fonts.load(`900 120px "Rubik"`, "LOS ANGELES ŘÍM 0123"),
      document.fonts.load(`900 120px "Montserrat"`, "35 $ = 730 Kč"),
      document.fonts.load(`400 90px "Montserrat"`, "Takže bys ěščřžýáíé"),
      document.fonts.load(`700 90px "Montserrat"`, "chtěl zpátky ěščřžýáíé"),
      document.fonts.load(`800 90px "Montserrat"`, "s Mikem ěščřžýáíé"),
      document.fonts.load(`800 96px "Inter Tight"`, "Ěščřžýáíé"),
    ]).catch(() => null);
  }
  return pisma || Promise.resolve();
}

// ------------------------------------------------------------ rozpoznání --

const bezInter = (s) => String(s || "").toLowerCase().replace(/^[^\p{L}\p{N}$€£¥]+|[^\p{L}\p{N}$€£¥.]+$/gu, "").replace(/\.$/, "");
const MENA = /^(\$|€|£|¥|kč|,-|usd|eur|czk|gbp|chf|rub|sek|dolar\p{L}*|eur[oa]?|eurech|korun\p{L}*|koruny|liber|libr\p{L}*|rubl\p{L}*|frank\p{L}*|jen[ůu]?|zlot\p{L}*)$/u;
const RAD = /^(tis\.?|tisíc\p{L}*|mil\.?|milion\p{L}*|milión\p{L}*|mld\.?|miliard\p{L}*|k|m)$/u;
const S_MENOU = /^([$€£¥])\d|^\d[\d  .,]*([$€£¥]|kč|usd|eur)$/u;
const CISLO = /^\d[\d  .,]*$/u;

// místa: [nominativ pro štítek, ISO kód (jen státy), tvary v textu]. Porovnává se s diakritikou (Ruská ≠ Ruska).
const STATY = [
  ["Kanada", "CA", "kanada kanady kanadě kanadu kanadou"], ["USA", "US", "usa ameriky americe ameriku amerikou amerika spojené_státy spojených_státech spojených_států spojenými_státy"],
  ["Česko", "CZ", "česko česka česku českem čr"], ["Slovensko", "SK", "slovensko slovenska slovensku slovenskem"],
  ["Švédsko", "SE", "švédsko švédska švédsku švédskem"], ["Finsko", "FI", "finsko finska finsku finskem"],
  ["Rusko", "RU", "rusko ruska rusku ruskem"], ["Německo", "DE", "německo německa německu německem"],
  ["Švýcarsko", "CH", "švýcarsko švýcarska švýcarsku švýcarskem"], ["Rakousko", "AT", "rakousko rakouska rakousku rakouskem"],
  ["Lotyšsko", "LV", "lotyšsko lotyšska lotyšsku lotyšskem"], ["Dánsko", "DK", "dánsko dánska dánsku dánskem"],
  ["Norsko", "NO", "norsko norska norsku norskem"], ["Bělorusko", "BY", "bělorusko běloruska bělorusku běloruskem"],
  ["Kazachstán", "KZ", "kazachstán kazachstánu kazachstánem"], ["Slovinsko", "SI", "slovinsko slovinska slovinsku slovinskem"],
  ["Polsko", "PL", "polsko polska polsku polskem"], ["Maďarsko", "HU", "maďarsko maďarska maďarsku maďarskem"],
  ["Francie", "FR", "francie francii francií"], ["Itálie", "IT", "itálie itálii itálií"], ["Japonsko", "JP", "japonsko japonska japonsku japonskem"],
  ["Velká Británie", "GB", "anglie anglii anglií velká_británie velké_británie velké_británii velkou_británii"],
  ["Ukrajina", "UA", "ukrajina ukrajiny ukrajině ukrajinu ukrajinou"], ["Čína", "CN", "čína číny číně čínu čínou"],
  ["Jižní Korea", "KR", "korea koreje koreji koreou jižní_korea jižní_koreji jižní_koreje"], ["Nizozemsko", "NL", "nizozemsko nizozemska nizozemsku holandsko holandska holandsku"],
  ["Španělsko", "ES", "španělsko španělska španělsku"], ["Austrálie", "AU", "austrálie austrálii"], ["Mexiko", "MX", "mexiko mexika mexiku"],
];
const MESTA = [
  ["Praha", "praha prahy praze prahu prahou"], ["Brno", "brno brna brně brnem"], ["Ostrava", "ostrava ostravy ostravě ostravu ostravou"],
  ["Pardubice", "pardubice pardubic pardubicích"], ["Plzeň", "plzeň plzně plzni plzní"], ["Kladno", "kladno kladna kladně kladnem"],
  ["Liberec", "liberec liberce liberci"], ["Litvínov", "litvínov litvínova litvínově"], ["Zlín", "zlín zlína zlíně"], ["Vsetín", "vsetín vsetína vsetíně"],
  ["Třinec", "třinec třince třinci"], ["Jihlava", "jihlava jihlavy jihlavě"], ["Olomouc", "olomouc olomouce olomouci"],
  ["Karlovy Vary", "karlovy_vary karlových_varech karlových_varů"], ["Hradec Králové", "hradec_králové hradci_králové hradce_králové"],
  ["České Budějovice", "české_budějovice českých_budějovicích českých_budějovic"], ["Mladá Boleslav", "mladá_boleslav mladé_boleslavi mladou_boleslav"],
  ["Bratislava", "bratislava bratislavy bratislavě"], ["Košice", "košice košic košicích"], ["Vídeň", "vídeň vídně vídni"],
  ["Nagano", "nagano nagana naganu"], ["Moskva", "moskva moskvy moskvě moskvu"], ["Petrohrad", "petrohrad petrohradu petrohradě"],
  ["Stockholm", "stockholm stockholmu"], ["Helsinky", "helsinky helsinek helsinkách"], ["Riga", "riga rigy rize"],
  ["Berlín", "berlín berlína berlíně"], ["Mnichov", "mnichov mnichova mnichově"], ["Paříž", "paříž paříže paříži"], ["Londýn", "londýn londýna londýně"],
  ["Řím", "řím říma římě"], ["Davos", "davos davosu"], ["Soči", "soči"], ["Peking", "peking pekingu"], ["Turín", "turín turína turíně"],
  ["Milán", "milán milána miláně"], ["Cortina", "cortina cortiny cortině"], ["Lillehammer", "lillehammer lillehammeru"],
  ["Montreal", "montreal montrealu"], ["Toronto", "toronto toronta torontu"], ["Boston", "boston bostonu"], ["Pittsburgh", "pittsburgh pittsburghu"],
  ["New York", "new_york new_yorku"], ["Chicago", "chicago chicaga chicagu"], ["Detroit", "detroit detroitu"], ["Los Angeles", "los_angeles"],
  ["Vancouver", "vancouver vancouveru"], ["Edmonton", "edmonton edmontonu"], ["Calgary", "calgary"], ["Ottawa", "ottawa ottawy ottawě"],
  ["Philadelphia", "philadelphia philadelphii filadelfie filadelfii"], ["Washington", "washington washingtonu"], ["Tampa", "tampa tampy tampě"],
  ["Dallas", "dallas dallasu"], ["Denver", "denver denveru"], ["Buffalo", "buffalo"], ["Québec", "quebec québec quebecu québecu"],
  ["Las Vegas", "las_vegas"], ["Seattle", "seattle"], ["San Jose", "san_jose"], ["Winnipeg", "winnipeg winnipegu"], ["Nashville", "nashville"],
  ["Columbus", "columbus columbusu"], ["Anaheim", "anaheim anaheimu"], ["Miami", "miami"], ["Salt Lake City", "salt_lake_city"],
  ["San Francisco", "san_francisco"], ["Yosemite", "yosemite"], ["Hollywood", "hollywood hollywoodu"],
];
const MISTA = [];
// tvary oddělené mezerou, víceslovný tvar má místo mezery podtržítko (spojené_státy)
const tvaryZ = (t) => t.split(" ").filter(Boolean).map((x) => x.replace(/_/g, " ").split(" "));
for (const [nazev, iso, tvary] of STATY) for (const sl of tvaryZ(tvary)) MISTA.push({ nazev, iso, druh: "stat", slova: sl });
for (const [nazev, tvary] of MESTA) for (const sl of tvaryZ(tvary)) MISTA.push({ nazev, druh: "mesto", slova: sl });
MISTA.sort((a, b) => b.slova.length - a.slova.length);
const ZNAMA = new Map(MISTA.map((m) => [m.slova.join(" "), m]));

// tokens: slova titulku (s interpunkcí, případně s *hvězdičkami*). Vrací pro každé { t: text k zobrazení, typ, misto }.
// Ruční označení místa: [[Yosemite]] nebo [[Banská Bystrica]] (víc slov).
function oznac(tokens) {
  const n = tokens.length;
  const out = tokens.map((t) => ({ t: String(t).replace(/\*/g, ""), typ: null, misto: null }));
  const holy = tokens.map((t) => bezInter(String(t).replace(/\*/g, "").replace(/\[\[|\]\]/g, "")));
  // ruční [[místo]]
  for (let i = 0; i < n; i++) {
    if (!/\[\[/.test(tokens[i])) continue;
    let j = i; while (j < n - 1 && !/\]\]/.test(tokens[j])) j++;
    const nazev = tokens.slice(i, j + 1).join(" ").replace(/\*/g, "").replace(/^.*?\[\[|\]\].*$/g, "").trim();
    const zn = ZNAMA.get(nazev.toLowerCase());
    const misto = zn ? { nazev: zn.nazev, druh: zn.druh, iso: zn.iso } : { nazev, druh: "mesto" };
    for (let k = i; k <= j; k++) { out[k].t = out[k].t.replace(/\[\[|\]\]/g, ""); out[k].typ = "misto"; out[k].misto = misto; }
    i = j;
  }
  // ceny: číslo (+ řád) + měna, nebo symbol přímo u čísla
  for (let i = 0; i < n; i++) {
    if (out[i].typ) continue;
    const h = holy[i];
    if (S_MENOU.test(h)) {
      out[i].typ = "cena";
      while (i + 1 < n && RAD.test(holy[i + 1])) out[++i].typ = "cena"; // $5 milionů
      continue;
    }
    if (CISLO.test(h) || /^[$€£]$/.test(h)) {
      let j = i + 1;
      while (j < n && j <= i + 2 && RAD.test(holy[j])) j++;
      const konec = j < n && MENA.test(holy[j]) ? j : (/^[$€£]$/.test(h) && j < n && CISLO.test(holy[j]) ? j : -1);
      if (konec >= 0) { for (let k = i; k <= konec; k++) out[k].typ = "cena"; i = konec; }
    }
  }
  // „35 $ = 730 Kč“: rovnítko mezi dvěma cenami patří k ceně
  for (let i = 1; i < n - 1; i++) if (/^[=≈~]$/.test(String(tokens[i]).trim()) && out[i - 1].typ === "cena" && out[i + 1].typ === "cena") out[i].typ = "cena";
  // místa ze slovníku (nejdelší shoda první)
  for (let i = 0; i < n; i++) {
    if (out[i].typ) continue;
    for (const m of MISTA) {
      const L = m.slova.length;
      if (i + L > n) continue;
      let ok = true;
      for (let k = 0; k < L; k++) if (holy[i + k] !== m.slova[k] || out[i + k].typ) { ok = false; break; }
      if (!ok) continue;
      for (let k = 0; k < L; k++) { out[i + k].typ = "misto"; out[i + k].misto = { nazev: m.nazev, druh: m.druh, iso: m.iso }; }
      i += L - 1; break;
    }
  }
  return out;
}

// --------------------------------------------------------------- vlaječky --

const vlajky = new Map();
const kodyVlajky = (iso) => [...iso.toUpperCase()].map((c) => (0x1f1e6 + c.charCodeAt(0) - 65).toString(16)).join("-");
const ZDROJE_VLAJEK = [
  (k) => `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/${k}.svg`,
  (k) => `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${k}.svg`,
];
// vlaječka přes fetch → blob: obrázek z vlastní adresy nikdy „neušpiní“ plátno (export videa) a jde zkusit víc zdrojů
async function stahniVlajku(iso) {
  const k = kodyVlajky(iso);
  for (const zdroj of ZDROJE_VLAJEK) {
    for (let pokus = 0; pokus < 2; pokus++) {
      try {
        const r = await fetch(zdroj(k), { mode: "cors" });
        if (!r.ok) break;
        const url = URL.createObjectURL(await r.blob());
        const img = new Image();
        await new Promise((ok, chyba) => { img.onload = ok; img.onerror = chyba; img.src = url; });
        return img;
      } catch { /* další pokus / zdroj */ }
    }
  }
  return null;
}
function nactiVlajku(iso) {
  if (!iso || typeof Image === "undefined") return Promise.resolve(null);
  if (!vlajky.has(iso)) {
    const pr = stahniVlajku(iso).then((img) => { vlajky.set(iso, img); return img; });
    vlajky.set(iso, pr);
  }
  const v = vlajky.get(iso);
  return v instanceof Promise ? v : Promise.resolve(v);
}
const vlajka = (iso) => { const v = vlajky.get(iso); return v instanceof Image ? v : null; };
// přednačte vlajky pro všechny texty (volat před náhledem / exportem)
async function pripravTexty(texty) {
  await nactiPisma();
  const iso = new Set();
  for (const t of texty) for (const z of oznac(String(t || "").split(/[ \t\n]+/).filter(Boolean))) if (z.misto?.iso) iso.add(z.misto.iso);
  await Promise.all([...iso].map(nactiVlajku));
}

// ---------------------------------------------------------- štítek místa --

// špendlík jako v mapách: červená hlavička s odleskem, ocelová jehla, stín na „zemi“
function kresliSpendlik(ctx, x, y, v) {
  const r = v * 0.3, hlava = y - v * 0.62;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath(); ctx.ellipse(x, y, v * 0.17, v * 0.05, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createLinearGradient(x - v * 0.04, 0, x + v * 0.04, 0);
  g.addColorStop(0, "#6d7378"); g.addColorStop(0.45, "#e3e6e8"); g.addColorStop(1, "#7c8287");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x - v * 0.035, hlava); ctx.lineTo(x + v * 0.035, hlava); ctx.lineTo(x, y); ctx.closePath(); ctx.fill();
  const k = ctx.createRadialGradient(x - r * 0.35, hlava - r * 0.4, r * 0.1, x, hlava, r);
  k.addColorStop(0, "#ff8a80"); k.addColorStop(0.35, "#f2382b"); k.addColorStop(1, "#b3150c");
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = v * 0.12; ctx.shadowOffsetY = v * 0.04;
  ctx.fillStyle = k; ctx.beginPath(); ctx.arc(x, hlava, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath(); ctx.ellipse(x - r * 0.38, hlava - r * 0.45, r * 0.3, r * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// d = sekund od objevení, zbyva = sekund do zmizení, y = účaří textu
function kresliMisto(ctx, misto, d, zbyva, y = 420) {
  if (!misto || d < 0) return;
  const text = misto.nazev.toUpperCase();
  const img = misto.druh === "stat" ? vlajka(misto.iso) : null;
  if (misto.druh === "stat" && !vlajky.has(misto.iso)) nactiVlajku(misto.iso); // náhled: dočte se na pozadí, export ji má přednačtenou
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  let v = 128, sirka, ikona;
  for (; v >= 60; v -= 6) {
    ctx.font = `900 ${v}px ${PISMO_MISTO}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${(-0.01 * v).toFixed(1)}px`;
    ikona = misto.druh === "stat" ? v * 0.95 : v * 0.8;
    sirka = ctx.measureText(text).width + v * 0.22 + ikona;
    if (sirka <= MAX_SIRKA + 80) break;
  }
  const k = orez(d / 0.34), e = ease(k), ven = orez(zbyva / 0.22);
  const sk = (0.6 + 0.4 * back(k)) * (0.9 + 0.1 * ven);
  const x0 = W / 2 - sirka / 2;
  ctx.translate(W / 2, y - v * 0.35); ctx.scale(sk, sk); ctx.translate(-W / 2, -(y - v * 0.35));
  ctx.globalAlpha = e * ven;
  if (k < 1) ctx.filter = `blur(${((1 - e) * 8).toFixed(1)}px)`;
  // text: krémový, tučný, měkký tmavý stín (čitelný na nebi i ledu)
  ctx.fillStyle = KREMOVA;
  ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = v * 0.3; ctx.shadowOffsetY = v * 0.05;
  ctx.fillText(text, x0, y);
  ctx.shadowColor = "rgba(40,20,0,0.6)"; ctx.shadowBlur = 0; ctx.shadowOffsetY = v * 0.045;
  ctx.fillText(text, x0, y);
  ctx.shadowColor = "transparent"; ctx.filter = "none";
  // ikona s malým zpožděním: vlaječka vyskočí, špendlík spadne s odrazem
  const xi = x0 + sirka - ikona;
  const di = orez((d - 0.12) / 0.4);
  if (di > 0) {
    if (misto.druh === "stat") {
      const s = 0.4 + 0.6 * back(di);
      ctx.save(); ctx.translate(xi + ikona / 2, y - v * 0.36); ctx.scale(s, s);
      if (img) { ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = v * 0.12; ctx.drawImage(img, -ikona / 2, -ikona / 2, ikona, ikona); }
      else { ctx.font = `${Math.round(ikona * 0.85)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String.fromCodePoint(...[...misto.iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)), 0, 0); }
      ctx.restore();
    } else {
      const pad = (1 - odraz(di)) * v * 0.9;
      kresliSpendlik(ctx, xi + ikona / 2, y + v * 0.04 - pad, v * 1.05);
    }
  }
  ctx.restore();
}

// štítky míst pro celou scénu / reel: první zmínka každého místa, drží ~2,6 s
function stitkyMist(udalosti, { drzi = 2.6, konec = Infinity } = {}) {
  const videno = new Set(), out = [];
  for (const u of udalosti.sort((a, b) => a.od - b.od)) {
    const klic = u.misto.nazev;
    if (videno.has(klic)) continue;
    videno.add(klic);
    const pred = out[out.length - 1];
    if (pred && pred.do > u.od) pred.do = u.od; // nový štítek nahradí předchozí
    out.push({ misto: u.misto, od: u.od, do: Math.min(konec, u.od + drzi) });
  }
  return out;
}

// -------------------------------------------------------------- cinknutí --

let cinkPromise = null;
// „ka-ching“: cvaknutí pokladny + dva kovové údery + pár drobných mincí. Vše syntetizované (bez autorských práv).
async function cinknuti(sr = 48000) {
  return (await vlastniZvuk("cink")) || zvukSynt("cink", sr);
}
function cinknutiSynt(sr = 48000) {
  if (cinkPromise) return cinkPromise;
  cinkPromise = (async () => {
    const delka = 1.0;
    const ctx = new OfflineAudioContext(2, Math.ceil(sr * delka), sr);
    const out = ctx.createGain(); out.gain.value = 0.85; out.connect(ctx.destination);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const hluk = ctx.createBuffer(1, Math.ceil(sr * 0.06), sr), d = hluk.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.exp(-i / (sr * 0.007));
    const n = ctx.createBufferSource(); n.buffer = hluk;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2600; bp.Q.value = 0.9;
    const gn = ctx.createGain(); gn.gain.value = 0.55;
    n.connect(bp).connect(gn).connect(out); n.start(0);
    const uder = (t0, f, h, pan = 0) => {
      const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out);
      for (const [m, a, dec] of [[1, 1, 0.55], [2.76, 0.45, 0.28], [5.4, 0.22, 0.14], [8.93, 0.1, 0.07]]) {
        const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f * m;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(a * h, t0 + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
        o.connect(g).connect(p); o.start(t0); o.stop(t0 + dec + 0.02);
      }
    };
    uder(0.035, 2093, 0.32, -0.1);
    uder(0.105, 2637, 0.38, 0.1);
    for (let i = 0; i < 6; i++) uder(0.16 + rnd() * 0.32, 3200 + rnd() * 2600, 0.05 + rnd() * 0.04, rnd() * 1.2 - 0.6);
    return ctx.startRendering();
  })().catch((e) => { cinkPromise = null; throw e; });
  return cinkPromise;
}

// vlastní zvuky: uživatel si nahraje MP3/WAV (pop, klíčové slovo, whoosh, cinknutí) – uloží se jen v tomhle prohlížeči
const SFX_KLIC = "dhpf_sfx_vlastni";
const SFX_DRUHY = { pop: "Pop (naskočení slova)", klic: "Klíčové slovo navíc", whoosh: "Whoosh (střih)", cink: "Cinknutí (cena)" };
const vlastniZvuky = () => { try { return JSON.parse(localStorage.getItem(SFX_KLIC) || "{}"); } catch { return {}; } };
async function vlastniZvuk(druh) {
  const z = vlastniZvuky()[druh], U = window.DHReelsUloziste, A = window.DHReelsHlas;
  if (!z?.id || !U || !A) return null;
  try { return await A.dekoduj(z.id, () => U.souborBlob(z.id)); } catch { return null; }
}
async function nastavVlastniZvuk(druh, soubor) {
  const U = window.DHReelsUloziste;
  const id = await U.ulozSoubor(soubor, { nazev: `sfx-${druh}-${soubor.name || "zvuk"}` });
  const v = vlastniZvuky(); v[druh] = { id, nazev: soubor.name || "zvuk" }; localStorage.setItem(SFX_KLIC, JSON.stringify(v));
  const dek = await vlastniZvuk(druh);
  if (!dek) { delete v[druh]; localStorage.setItem(SFX_KLIC, JSON.stringify(v)); throw new Error("Tenhle soubor neumím přehrát. Zkus MP3 nebo WAV."); }
  return dek;
}
function smazVlastniZvuk(druh) { const v = vlastniZvuky(); delete v[druh]; localStorage.setItem(SFX_KLIC, JSON.stringify(v)); }

// zvuky titulků (výchozí jsou syntetizované): jemný „pop“ při naskočení titulku, jasnější u klíčového slova, „whoosh“ na střihu
const zvuky = {};
async function zvukTitulku(druh, sr = 48000) {
  const vl = await vlastniZvuk(druh);
  if (vl) return vl;
  return zvukSynt(druh, sr);
}
// varianty vyrobených zvuků – uživatel si v appce vybere číslo, které se mu líbí
const SFX_VARIANTY = {
  pop: ["Kapka", "Bublina", "Ťuk", "Klik", "Bez zvuku", "Podcast pop"],
  klic: ["Třpyt", "Ding", "Bum", "Švih", "Cvak", "Bez zvuku"],
  whoosh: ["Klasik", "Rychlý", "Hluboký", "Swoosh + bum", "Sub dum + švih", "Bez zvuku"],
  cink: ["Pokladna", "Mince"],
};
const VAR_KLIC = "dhpf_sfx_varianta_2";
const vybraneVarianty = () => { try { return JSON.parse(localStorage.getItem(VAR_KLIC) || "{}"); } catch { return {}; } };
// výchozí jako podcastové shortky: krátký pop u každého slova, žádný další zvuk u zlatých slov ani na střihu
const VYCHOZI_VARIANTA = { pop: 6, klic: 6, whoosh: 6, cink: 1 };
const TICHO = { pop: 5, klic: 6, whoosh: 6 };
const hraje = (druh) => !!vlastniZvuky()[druh] || varianta(druh) !== TICHO[druh];
const varianta = (druh) => { const v = +vybraneVarianty()[druh]; return v >= 1 && v <= SFX_VARIANTY[druh].length ? v : VYCHOZI_VARIANTA[druh]; };
// o kolik dřív před střihem zvuk začíná (sub dum musí trefit přesně střih)
const predstihWhoosh = () => ([0.28, 0.16, 0.48, 0.34, 0.02][varianta("whoosh") - 1] ?? 0.28);
function nastavVariantu(druh, v) { const x = vybraneVarianty(); x[druh] = v; localStorage.setItem(VAR_KLIC, JSON.stringify(x)); }
const DELKY = { pop: [0.18, 0.15, 0.2, 0.06, 0.01, 0.06], klic: [0.18, 0.75, 0.6, 0.2, 0.06, 0.01], whoosh: [0.5, 0.28, 0.8, 0.85, 0.36, 0.01], cink: [1, 0.9] };

function zvukSynt(druh, sr = 48000, v = varianta(druh)) {
  const klicCache = `${druh}${v}`;
  if (zvuky[klicCache]) return zvuky[klicCache];
  if (druh === "cink" && v === 1) return (zvuky[klicCache] = cinknutiSynt(sr));
  zvuky[klicCache] = (async () => {
    const delka = DELKY[druh][v - 1];
    const ctx = new OfflineAudioContext(2, Math.ceil(sr * delka), sr);
    const out = ctx.createGain(); out.connect(ctx.destination);
    let seed = 11;
    const hluk = (s) => { const b = ctx.createBuffer(1, Math.ceil(sr * s), sr), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823.5 - 1; } const n = ctx.createBufferSource(); n.buffer = b; return n; };
    const obalka = (g, t0, vrchol, nabeh, konec, hl) => { g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(hl, t0 + nabeh); g.gain.exponentialRampToValueAtTime(0.0001, konec); };
    const ton = (typ, f0, f1, t0, t1, hl, cilDo = out, fT = null) => {
      const o = ctx.createOscillator(); o.type = typ; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, fT ?? t1);
      const g = ctx.createGain(); obalka(g, t0, hl, 0.004, t1, hl); o.connect(g).connect(cilDo); o.start(t0); o.stop(t1 + 0.01);
    };
    const sum = (t0, s, filtr, f0, f1, q, hl, fT = null, pan = null) => {
      const n = hluk(s), fl = ctx.createBiquadFilter(); fl.type = filtr; fl.Q.value = q;
      fl.frequency.setValueAtTime(f0, t0); fl.frequency.exponentialRampToValueAtTime(f1, fT ?? t0 + s);
      const g = ctx.createGain(); let cil = out;
      if (pan) { const p = ctx.createStereoPanner(); p.pan.setValueAtTime(pan[0], t0); p.pan.linearRampToValueAtTime(pan[1], t0 + s); p.connect(out); cil = p; }
      n.connect(fl).connect(g).connect(cil); n.start(t0); return g;
    };
    const k = `${druh}${v}`;
    if (k === "pop1") ton("sine", 950, 380, 0, 0.09, 0.6, out, 0.07);
    else if (k === "pop2") { ton("sine", 380, 1500, 0, 0.07, 0.65, out, 0.04); ton("sine", 760, 3000, 0, 0.05, 0.12, out, 0.04); }
    else if (k === "pop3") { ton("sine", 190, 55, 0, 0.16, 0.95, out, 0.09); const g = sum(0, 0.02, "highpass", 2500, 4000, 0.7, 1); obalka(g, 0, 0.5, 0.001, 0.018, 0.5); }
    else if (k === "pop4") { const g = sum(0, 0.03, "bandpass", 4200, 3800, 2.5, 1); obalka(g, 0, 0.9, 0.001, 0.025, 0.9); ton("sine", 2200, 1800, 0, 0.03, 0.18); }
    else if (k === "klic1") { ton("sine", 1500, 520, 0, 0.14, 0.9, out, 0.07); ton("triangle", 3100, 3100, 0.01, 0.16, 0.18); }
    else if (k === "klic2") { for (const [m, a, d] of [[1, 0.55, 0.7], [2.0, 0.2, 0.45], [3.01, 0.12, 0.3], [4.2, 0.06, 0.18]]) ton("sine", 1320 * m, 1320 * m * 0.999, 0, d, a); }
    else if (k === "klic3") { ton("sine", 130, 42, 0, 0.55, 1, out, 0.32); const g = sum(0, 0.25, "lowpass", 900, 120, 0.8, 1); obalka(g, 0, 0.6, 0.002, 0.25, 0.6); }
    else if (k === "klic4") { const g = sum(0, 0.2, "highpass", 900, 6500, 1.2, 1, 0.16, [-0.4, 0.4]); obalka(g, 0, 0.7, 0.05, 0.2, 0.7); }
    else if (k === "whoosh1") { const g = sum(0, 0.5, "bandpass", 300, 4200, 1.4, 1, 0.31, [-0.5, 0.5]); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.9, 0.3); g.gain.exponentialRampToValueAtTime(0.0001, 0.5); }
    else if (k === "whoosh2") { const g = sum(0, 0.28, "bandpass", 800, 6000, 1.1, 1, 0.16, [-0.7, 0.7]); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(1, 0.15); g.gain.exponentialRampToValueAtTime(0.0001, 0.28); }
    else if (k === "whoosh3") { const g = sum(0, 0.8, "lowpass", 150, 1600, 1.6, 1, 0.5, [-0.3, 0.3]); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(1.3, 0.48); g.gain.exponentialRampToValueAtTime(0.0001, 0.8); }
    else if (k === "whoosh4") { const g = sum(0, 0.38, "bandpass", 500, 5000, 1.2, 1, 0.34, [-0.6, 0.6]); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.9, 0.34); g.gain.exponentialRampToValueAtTime(0.0001, 0.4); ton("sine", 110, 40, 0.34, 0.85, 1, out, 0.6); }
    else if (k === "pop5" || k === "klic6" || k === "whoosh6") { /* ticho */ }
    else if (k === "pop6") { // suchý krátký pop: tón rychle klesne z ~1,1 kHz na ~560 Hz a do 10 ms zmizí
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(1080, 0); o.frequency.setTargetAtTime(560, 0, 0.003);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(1, 0.0006); g.gain.setTargetAtTime(0, 0.0006, 0.0025);
      o.connect(g).connect(out); o.start(0); o.stop(0.04);
    }
    else if (k === "klic5") { // krátký ostrý cvak: šum 3,5–11 kHz, doznění ~15 ms, drobné tělo kolem 2,5 kHz
      const n = hluk(0.05), hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 3500; hp.Q.value = 0.7;
      const pk = ctx.createBiquadFilter(); pk.type = "peaking"; pk.frequency.value = 8000; pk.Q.value = 1.1; pk.gain.value = 9;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(1, 0.0006); g.gain.exponentialRampToValueAtTime(0.1, 0.015); g.gain.exponentialRampToValueAtTime(0.0001, 0.045);
      n.connect(hp).connect(pk).connect(g).connect(out); n.start(0);
      ton("sine", 2600, 2100, 0, 0.012, 0.12);
    }
    else if (k === "whoosh5") { // hluboký sub „dum“ přesně na střihu + krátký vzdušný švih
      ton("sine", 95, 42, 0.0, 0.32, 1, out, 0.14);
      const g = sum(0, 0.14, "bandpass", 3500, 7000, 0.8, 1, 0.1, [-0.4, 0.4]); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.22, 0.04); g.gain.exponentialRampToValueAtTime(0.0001, 0.14);
    }
    else if (k === "cink2") { for (let i = 0; i < 7; i++) { seed = (seed * 16807) % 2147483647; const t0 = 0.02 + i * 0.07 + (seed % 30) / 1000, f = 3600 + (seed % 2400); for (const [m, a] of [[1, 0.22], [2.7, 0.1], [5.2, 0.05]]) ton("sine", f * m, f * m, t0, t0 + 0.18, a * (1 - i * 0.08)); } }
    const buf = await ctx.startRendering();
    // stejná hlasitost všech variant: špička na 0,9
    let spicka = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) for (const x of buf.getChannelData(c)) spicka = Math.max(spicka, Math.abs(x));
    if (spicka > 0) for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= 0.9 / spicka; }
    return buf;
  })().catch((e) => { delete zvuky[klicCache]; throw e; });
  return zvuky[klicCache];
}

// ------------------------------------------------------ chytré rozvržení --

const SLABA = /^(a|i|k|o|s|u|v|z|ke|ku|se|ve|ze|na|do|od|po|za|že|the|a|an|of)$/iu;
// vyvážené zalomení: řádky co nejpodobněji dlouhé, nic nepřeteče, předložka nezůstane na konci řádku
function vyvaz(sirky, mezera, max, maxRadku = 3, slova = [], spolu = null) {
  const n = sirky.length;
  const delka = (i, j) => { let s = 0; for (let k = i; k < j; k++) s += sirky[k] + (k > i ? mezera : 0); return s; };
  const best = new Array(n + 1).fill(Infinity), od = new Array(n + 1).fill(-1), radku = new Array(n + 1).fill(0);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    for (let i = j - 1; i >= 0; i--) {
      const L = delka(i, j);
      if (L > max && j - i > 1) break;
      if (radku[i] + 1 > maxRadku) continue;
      const volno = max - L;
      let cena = volno * volno;
      if (j < n && SLABA.test(String(slova[j - 1] || "").replace(/[^\p{L}]/gu, ""))) cena += max * max * 4;
      if (j < n && spolu?.(j - 1)) cena += max * max * 8; // cenu / místo nedělit mezi řádky
      if (j - i === 1 && n > 2 && j === n) cena += max * max * 0.6; // osamocené poslední slovo
      if (best[i] + cena < best[j]) { best[j] = best[i] + cena; od[j] = i; radku[j] = radku[i] + 1; }
    }
  }
  if (od[n] < 0) return null;
  const zlomy = []; for (let j = n; j > 0; j = od[j]) zlomy.unshift([od[j], j]);
  return zlomy;
}

// časy slov v kusu titulku (Reels): přesné, nebo rozložené podle počtu znaků (stejně jako Majstrštyk)
function startySlov(kus, pocet, texty) {
  if (kus.slova?.length === pocet) return kus.slova.map((w) => w.od);
  const zn = texty.map((t) => String(t).length + 2), celk = zn.reduce((a, b) => a + b, 0) || 1;
  const rozsah = Math.max(0.2, (kus.do - kus.od) * 0.85);
  let kum = 0;
  return zn.map((z) => { const s = kus.od + (kum / celk) * rozsah; kum += z; return s; });
}

// slovo i a i+1 patří k sobě (cena, víceslovné místo)
const spoluZ = (zn, idx = (k) => k) => (k) => { const a = zn[idx(k)], b = zn[idx(k + 1)]; return !!(a && b && a.typ && a.typ === b.typ && (a.typ === "cena" || a.misto?.nazev === b.misto?.nazev)); };

function barvaSlova(z, zvyraznene, vychozi = "#fff", aktivni = null) {
  if (z.typ === "cena") return ZELENA;
  if (z.typ === "misto") return KREMOVA;
  if (aktivni) return aktivni;
  return zvyraznene ? "#ffd60a" : vychozi;
}

// --------------------------------------------------------- styl „Pop“ --
// 2–3 slova najednou, verzálky s tlustým obrysem, právě vyslovené slovo vyskočí a zežloutne.
function kresliPop(ctx, kus, lokal, zvyraznit = true) {
  const tokens = String(kus.text || "").split(/[ \t\n]+/).filter(Boolean);
  if (!tokens.length) return;
  const zn = oznac(tokens), starty = startySlov(kus, tokens.length, zn.map((z) => z.t));
  // skupiny po max. 3 slovech / 16 znacích, cena a místo drží pohromadě
  const skup = []; let g = [];
  zn.forEach((z, i) => {
    const znaku = g.reduce((s, k) => s + zn[k].t.length + 1, 0);
    const drzi = g.length && spoluZ(zn)(i - 1);
    let beh = 1; while (i + beh < zn.length && spoluZ(zn)(i + beh - 1)) beh++; // délka ceny / místa od tohoto slova
    const zacatekBehu = beh > 1 && !drzi;
    if (g.length && !drzi && (g.length >= 3 || znaku + z.t.length > 16 || (zacatekBehu && g.length + beh > 3))) { skup.push(g); g = []; }
    g.push(i);
  });
  if (g.length) skup.push(g);
  let si = 0; for (let k = 0; k < skup.length; k++) if (lokal >= starty[skup[k][0]] - 0.02) si = k;
  const sk = skup[si];
  const dSk = lokal - starty[sk[0]];
  const ven = orez((kus.do - lokal) / 0.1);
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  const texty = sk.map((i) => zn[i].t.toUpperCase().replace(/[„“”"]/g, ""));
  let v = 124, sirky, rozvrh;
  for (; v >= 64; v -= 6) {
    ctx.font = `900 ${v}px ${PISMO_POP}`;
    sirky = texty.map((t) => ctx.measureText(t).width);
    rozvrh = vyvaz(sirky, v * 0.34, MAX_SIRKA, 2, texty, spoluZ(zn, (k) => sk[k]));
    if (rozvrh) break;
  }
  if (!rozvrh) rozvrh = [[0, texty.length]];
  const radek = v * 1.08, y0 = 1185 - (rozvrh.length * radek) / 2 + v * 0.8;
  const skPop = 0.82 + 0.18 * back(orez(dSk / 0.14));
  ctx.translate(STRED_X, 1185); ctx.scale(skPop, skPop); ctx.translate(-STRED_X, -1185);
  ctx.globalAlpha = ven;
  rozvrh.forEach(([a, b], r) => {
    const sirka = sirky.slice(a, b).reduce((s, w) => s + w, 0) + v * 0.34 * (b - a - 1);
    let x = STRED_X - sirka / 2;
    const y = y0 + r * radek;
    for (let k = a; k < b; k++) {
      const i = sk[k], z = zn[i];
      const mluvi = lokal >= starty[i] && (i === tokens.length - 1 || lokal < starty[i + 1]);
      const dW = lokal - starty[i];
      const s = mluvi ? 1 + 0.07 * Math.max(0, 1 - dW / 0.18) : 1;
      ctx.save();
      ctx.translate(x + sirky[k] / 2, y - v * 0.35); ctx.scale(s, s); ctx.translate(-(x + sirky[k] / 2), -(y - v * 0.35));
      ctx.globalAlpha = ven * (dW >= -0.02 ? 1 : 0.55);
      ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = v * 0.18; ctx.shadowOffsetY = v * 0.06;
      ctx.lineWidth = v * 0.16; ctx.strokeStyle = "#000"; ctx.strokeText(texty[k], x, y);
      ctx.shadowColor = "transparent";
      ctx.fillStyle = barvaSlova(z, zvyraznit && /\*/.test(tokens[i]), "#fff", mluvi && zvyraznit ? "#ffe600" : null);
      ctx.fillText(texty[k], x, y);
      ctx.restore();
      x += sirky[k] + v * 0.34;
    }
  });
  ctx.restore();
}

// --------------------------------------------------------- styl „Box“ --
// celý kus vidět, slova naskakují; právě vyslovené slovo má pod sebou barevný zaoblený rámeček, který plynule přejíždí.
function kresliBox(ctx, kus, lokal, zvyraznit = true, barva = "#e01e26") {
  const tokens = String(kus.text || "").split(/[ \t\n]+/).filter(Boolean);
  if (!tokens.length) return;
  const zn = oznac(tokens), texty = zn.map((z) => z.t), starty = startySlov(kus, tokens.length, texty);
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  let v = 96, sirky, rozvrh;
  const nastav = (vv) => { ctx.font = `800 ${vv}px ${PISMO_BOX}`; if ("letterSpacing" in ctx) ctx.letterSpacing = `${(-0.025 * vv).toFixed(1)}px`; };
  for (; v >= 56; v -= 4) {
    nastav(v);
    sirky = texty.map((t) => ctx.measureText(t).width);
    rozvrh = vyvaz(sirky, v * 0.3, MAX_SIRKA, 3, texty, spoluZ(zn));
    if (rozvrh) break;
  }
  if (!rozvrh) rozvrh = [[0, texty.length]];
  const radek = v * 1.22, horni = 1190 - (rozvrh.length * radek) / 2;
  const ven = orez((kus.do - lokal) / 0.12);
  const pozice = [];
  rozvrh.forEach(([a, b], r) => {
    const sirka = sirky.slice(a, b).reduce((s, w) => s + w, 0) + v * 0.3 * (b - a - 1);
    let x = STRED_X - sirka / 2;
    for (let k = a; k < b; k++) { pozice[k] = { x, y: horni + r * radek + v * 0.95, w: sirky[k] }; x += sirky[k] + v * 0.3; }
  });
  // rámeček: aktivní slovo, při přechodu se plynule posune
  let akt = -1; for (let i = 0; i < tokens.length; i++) if (lokal >= starty[i]) akt = i;
  if (akt >= 0 && zvyraznit) {
    const p = pozice[akt], pred = pozice[Math.max(0, akt - 1)];
    const k = ease(orez((lokal - starty[akt]) / 0.09));
    const x = pred.x + (p.x - pred.x) * k, y = pred.y + (p.y - pred.y) * k, w = pred.w + (p.w - pred.w) * k;
    const px = v * 0.16, py = v * 0.12;
    ctx.save(); ctx.globalAlpha = ven;
    ctx.fillStyle = zn[akt].typ === "cena" ? "#0c9b2a" : barva;
    ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = v * 0.25; ctx.shadowOffsetY = v * 0.06;
    ctx.beginPath(); ctx.roundRect(x - px, y - v * 0.8 - py, w + px * 2, v * 0.98 + py * 2, v * 0.2); ctx.fill();
    ctx.restore();
  }
  nastav(v);
  for (let i = 0; i < tokens.length; i++) {
    const d = lokal - starty[i];
    if (d < 0) continue;
    const e = ease(orez(d / 0.14)), p = pozice[i];
    ctx.save();
    ctx.globalAlpha = e * ven;
    ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = v * 0.3; ctx.shadowOffsetY = v * 0.04;
    const z = zn[i];
    ctx.fillStyle = i === akt && zvyraznit && z.typ !== "cena" ? "#fff" : barvaSlova(z, zvyraznit && /\*/.test(tokens[i]));
    if (i === akt && z.typ === "cena") ctx.fillStyle = "#fff";
    if (!(i === akt && zvyraznit)) { // tenký tmavý obrys: čitelné i na bílém dresu a ledu
      ctx.lineJoin = "round"; ctx.lineWidth = v * (z.typ ? 0.12 : 0.09); ctx.strokeStyle = z.typ === "cena" ? "#03270b" : z.typ === "misto" ? "#2a1d00" : "rgba(0,0,0,0.85)";
      ctx.strokeText(texty[i], p.x, p.y + (1 - e) * 16);
    }
    ctx.fillText(texty[i], p.x, p.y + (1 - e) * 16);
    ctx.restore();
  }
  ctx.restore();
}

// --------------------------------------------------------- styl „Podcast“ --
// Jako u českých podcastových shortů: normální písmo (ne verzálky), zarovnané vlevo, 1–2 slova na řádek,
// vedlejší slova tenká bílá, ostatní tučná bílá, klíčová slova tučná zlatá a větší. Bez obrysu, jen měkký stín.
// Slova naskakují, jak zazní; u záporu („není“, „nikdy“) se objeví červený křížek.
const ZLATA = "#f8d880";
const VEDLEJSI = new Set(("a i o u v k s z ve ke se ze na do od po za pro při přes že by bys bych si je jsem jsi jsou byl byla bylo byli " +
  "to ten ta ty tak takže ale já ty on ona ono my vy mu mi ti mě tě ho jí ji jim nás vás jak kde když jen už ještě pak tam tu sem " +
  "jako než ani nebo aby kdo který která které jeho její jejich svůj své svého má mít můžu může bude budu mu jsme jste the of and in").split(" "));
const ZAPOR = /^(není|neni|nebyl|nebyla|nebylo|nebyli|nikdy|nikdo|nic|ne|nemá|nemohl|nemohla|nechtěl|nechtěla|nejde|nešlo|nevyhrál|neprohrál)$/u;
const EMOJI = /\p{Extended_Pictographic}/u;
// která slova jsou velká zlatá: označená *hvězdičkou*, čísla, ceny, místa; když kousek nemá žádné,
// zlatě se ukáže poslední plnovýznamové slovo (pointa), jako v podcastových shortkách
function zlataSlova(tokens, zn, zvyraznit = true) {
  const holy = zn.map((z) => z.t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
  const zl = zn.map((z, i) => (zvyraznit && (/\*/.test(tokens[i]) || /\d/.test(z.t))) || z.typ === "cena" || z.typ === "misto");
  if (zvyraznit && !zl.some(Boolean) && tokens.length >= 3) {
    for (let i = tokens.length - 1; i >= 1; i--) if (holy[i].length >= 4 && !VEDLEJSI.has(holy[i])) { zl[i] = true; break; }
  }
  return zl;
}
const PODCAST = { MALE: 70, ZLATE: 1.8, HORNI: 1075, MEZERA: 0.24 };
// dole = blok končí na téhle výšce (nad fotkou), jinak začíná na PODCAST.HORNI
function kresliPodcast(ctx, kus, lokal, zvyraznit = true, { dole = null } = {}) {
  const tokens = String(kus.text || "").split(/[ \t\n]+/).filter(Boolean);
  if (!tokens.length) return;
  const zn = oznac(tokens), starty = startySlov(kus, tokens.length, zn.map((z) => z.t));
  const zl = zlataSlova(tokens, zn, zvyraznit);
  const slova = zn.map((z, i) => {
    const holy = z.t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    const konecMista = z.misto && !(zn[i + 1]?.misto?.nazev === z.misto.nazev);
    const t = z.t.replace(/[„“”"]/g, "");
    return { t: konecMista ? t.replace(/[.,!?;:…]+$/, "") : t, typ: z.typ, klic: zl[i], tenke: !zl[i] && VEDLEJSI.has(holy),
      zapor: zvyraznit && ZAPOR.test(holy), od: starty[i], ikona: konecMista ? z.misto : null, run: zl[i] && i > 0 && zl[i - 1] };
  });
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const font = (w) => `${w.klic ? 800 : w.tenke ? 400 : 700} ${Math.round(w.v)}px ${PISMO_CENA}`;
  const ikonaW = (w) => (w.ikona ? w.v * (w.ikona.druh === "stat" ? 0.78 : 0.7) + w.v * 0.12 : 0);
  let v = PODCAST.MALE, radky, sirkaBloku;
  for (; v >= 46; v -= 4) {
    for (const w of slova) {
      w.v = w.klic ? v * (w.typ === "cena" ? 1.4 : PODCAST.ZLATE) : v; ctx.font = font(w); // cena je delší, proto menší
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      w.tw = ctx.measureText(w.t.replace(/[.,!?;:…]+$/, "")).width; w.w = ctx.measureText(w.t).width + ikonaW(w);
      if (w.w > MAX_SIRKA) { const k = MAX_SIRKA / w.w; w.v *= k; w.tw *= k; w.w = MAX_SIRKA; } // dlouhé zlaté slovo se zmenší samo
    }
    const mezera = v * PODCAST.MEZERA, maxMale = v * 11.5;
    radky = []; let rd = [];
    const sirkaR = (r) => r.reduce((a, w) => a + w.w, 0) + mezera * Math.max(0, r.length - 1);
    slova.forEach((w) => {
      if (rd.length) {
        const posl = rd[rd.length - 1];
        const zlomit = w.klic
          ? !(posl.klic && w.run && sirkaR(rd) + mezera + w.w <= MAX_SIRKA) && !(rd.length === 1 && !posl.klic && sirkaR(rd) + mezera + w.w <= MAX_SIRKA * 0.75)
          : posl.klic || rd.length >= 4 || sirkaR(rd) + mezera + w.w > maxMale;
        if (zlomit) { radky.push(rd); rd = []; }
      }
      rd.push(w);
    });
    if (rd.length) radky.push(rd);
    for (let i = 0; i < radky.length - 1; i++) { // předložka na konci řádku patří k dalšímu slovu
      const r = radky[i], posl = r[r.length - 1];
      if (posl.klic || !SLABA.test(posl.t.replace(/[^\p{L}]/gu, ""))) continue;
      r.pop(); radky[i + 1].unshift(posl);
      if (!r.length) { radky.splice(i, 1); i--; }
    }
    radky = radky.map((r) => ({ slova: r, sirka: sirkaR(r), vyska: Math.max(...r.map((w) => w.v)) }));
    sirkaBloku = Math.max(...radky.map((r) => r.sirka));
    if (sirkaBloku <= MAX_SIRKA && radky.length <= 4) break;
  }
  const mezera = v * PODCAST.MEZERA;
  const x0 = Math.max(70, Math.min(W - 70 - sirkaBloku, STRED_X - sirkaBloku / 2));
  let y = dole == null ? PODCAST.HORNI : dole - radky.reduce((a, q, i) => a + q.vyska * (i ? 1 : 0.98), 0); // blok roste shora dolů, první řádek se nehýbe
  for (const [ri, r] of radky.entries()) {
    const base = y + r.vyska * (ri === 0 ? 0.78 : 0.86);
    let x = x0;
    for (const w of r.slova) {
      const d = lokal - w.od;
      if (d >= 0) {
        // vyjede zespodu o ~třetinu výšky a rozsvítí se z poloprůhledna (~0,12 s, bez zvětšení)
        const k = orez(d / (w.klic ? 0.14 : 0.11)), e = ease(k);
        ctx.save();
        ctx.globalAlpha = 0.4 + 0.6 * e;
        ctx.font = font(w);
        if (EMOJI.test(w.t)) ctx.font += ', "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
        ctx.fillStyle = w.typ === "cena" ? ZELENA : w.klic ? ZLATA : "#ffffff";
        const yy = base + (1 - e) * w.v * 0.32;
        ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = w.v * 0.35; ctx.shadowOffsetY = w.v * 0.04;
        ctx.fillText(w.t, x, yy);
        ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = w.v * 0.08; ctx.shadowOffsetY = w.v * 0.02;
        ctx.fillText(w.t, x, yy);
        ctx.restore();
        if (w.ikona) { // vlaječka / špendlík hned za slovem, menší, ve výšce písmen
          const di = orez((d - 0.06) / 0.22);
          if (di > 0) {
            const vel = w.v * (w.ikona.druh === "stat" ? 0.74 : 0.72), ix = x + w.tw + w.v * 0.12;
            const img = w.ikona.druh === "stat" ? vlajka(w.ikona.iso) : null;
            if (w.ikona.druh === "stat" && !vlajky.has(w.ikona.iso)) nactiVlajku(w.ikona.iso);
            ctx.save();
            if (w.ikona.druh === "stat") {
              const sk2 = 0.5 + 0.5 * back(di); ctx.translate(ix + vel / 2, base - w.v * 0.36); ctx.scale(sk2, sk2);
              ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = w.v * 0.12;
              if (img) ctx.drawImage(img, -vel / 2, -vel / 2, vel, vel);
              else { ctx.font = `${Math.round(vel * 0.85)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String.fromCodePoint(...[...w.ikona.iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)), 0, 0); }
            } else kresliSpendlik(ctx, ix + vel * 0.32, base + w.v * 0.02 - (1 - odraz(di)) * w.v * 0.6, vel);
            ctx.restore();
          }
        }
        const dz = d - 0.1; // červený křížek u záporu
        if (w.zapor && dz > 0) {
          const kz = back(orez(dz / 0.2)), vel = w.v * 0.5 * kz, zx = x + w.tw + w.v * 0.05, zy = base - w.v * 0.82;
          ctx.save(); ctx.strokeStyle = "#ff2b2b"; ctx.lineCap = "round"; ctx.lineWidth = w.v * 0.12;
          ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = w.v * 0.12;
          ctx.beginPath(); ctx.moveTo(zx - vel / 2, zy - vel / 2); ctx.lineTo(zx + vel / 2, zy + vel / 2); ctx.moveTo(zx + vel / 2, zy - vel / 2); ctx.lineTo(zx - vel / 2, zy + vel / 2); ctx.stroke();
          ctx.restore();
        }
      }
      x += w.w + mezera;
    }
    y += r.vyska * (ri === 0 ? 0.98 : 1.0);
  }
  ctx.restore();
}

window.DHTitulky = {
  ZLATA, kresliPodcast, zlataSlova, predstihWhoosh, PODCAST, zvukTitulku, VEDLEJSI, SFX_VARIANTY, varianta, nastavVariantu, hraje, SFX_DRUHY, vlastniZvuky, vlastniZvuk, nastavVlastniZvuk, smazVlastniZvuk, zvukSynt, cinknutiSynt,
  ZELENA, KREMOVA, PISMO_CENA, PISMO_MISTO, STRED_X, MAX_SIRKA,
  oznac, nactiPisma, nactiVlajku, pripravTexty, kresliMisto, kresliSpendlik, stitkyMist, cinknuti, vyvaz, startySlov, barvaSlova, kresliPop, kresliBox,
};
})();
