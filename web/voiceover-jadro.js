// Z VOICEOVERU – výpočty bez obrazu: nahrávky s přesným textem, plán střihu, výběr záběrů a historie.
(() => {
"use strict";

const MAX_NAHRAVKA = 15, MIN_ZABER = 1.5, MAX_ZABER = 2.5, DNU = 90, DEN = 86400000;
// Text je pevný, ne z přepisu. Časy slov jsou změřené přepisem uvnitř zadaných začátků a konců vět.
// true = tady začíná nový titulek (kvůli smyslu věty); začátek věty začíná nový titulek vždycky
const v = (...s) => s.map(([text, od, doCas, zlom]) => ({ text, od, do: doCas, ...(zlom ? { zlom } : {}) }));
const NAHRAVKY = [
  { id: "byvali-hraci", nazev: "Bývalí hráči NHL", soubor: "hadanka-byvali-hraci-nhl.mp3", napoveda: "Jména hráčů odděl čárkou, např. Jaromír Jágr, Dominik Hašek", hledani: "ice hockey", pauzaV: 2.7, pauza: 4, vety: [
    v(["Tak", 0.08, 0.22], ["schválně,", 0.22, 0.64], ["kolik", 0.8, 0.94], ["poznáš", 0.94, 1.3], ["bývalých", 1.3, 1.72, true], ["hráčů", 1.72, 2.08], ["NHL?", 2.08, 2.52]),
    v(["Tak", 3.04, 3.22], ["co,", 3.22, 3.4], ["kolik", 3.58, 3.8], ["jsi", 3.8, 3.98], ["nakonec", 3.98, 4.38], ["uhodl?", 4.38, 4.76]),
    v(["Svoje", 4.96, 5.18], ["odpovědi", 5.18, 5.5], ["nám", 5.5, 5.64], ["napiš", 5.64, 5.88], ["dolů", 5.88, 6.08], ["do", 6.08, 6.2], ["komentářů,", 6.2, 6.88]),
    v(["ulož", 7.04, 7.34], ["si", 7.34, 7.46], ["tohle", 7.46, 7.68], ["video", 7.68, 7.84], ["na", 7.84, 8.02], ["příště", 8.02, 8.48]),
    v(["a", 8.68, 8.8], ["sleduj", 8.8, 9.08], ["nás", 9.08, 9.32], ["pro", 9.32, 9.45, true], ["další", 9.45, 9.7], ["podobný", 9.7, 10.02], ["formát", 10.02, 10.34], ["videí.", 10.34, 10.72])] },
  { id: "retro-dres", nazev: "Retro dres", soubor: "hadanka-retro-dres.mp3", napoveda: "např. Hartford Whalers", hledani: "hockey jersey", vety: [
    v(["Tak", 0.2, 0.4], ["schválně,", 0.4, 0.8], ["poznáš", 0.88, 1.28], ["NHL", 1.28, 1.6], ["tým", 1.6, 1.82], ["podle", 1.82, 2.08, true], ["retro", 2.08, 2.34], ["dresu?", 2.34, 2.76]),
    v(["Svoji", 3, 3.26], ["odpověď", 3.26, 3.6], ["nám", 3.6, 3.76], ["napiš", 3.76, 3.95, true], ["dolů", 3.95, 4.1], ["do", 4.1, 4.22], ["komentářů", 4.22, 4.88]),
    v(["a", 4.96, 5.06], ["sleduj", 5.06, 5.34], ["nás", 5.34, 5.5], ["pro", 5.5, 5.64, true], ["podobný", 5.64, 6], ["formát", 6, 6.34], ["videí.", 6.34, 6.76])] },
  // Nahrávka zatím není. Časy vět jsou zadané, slova uvnitř vět se rozpočítají podle délky.
  { id: "zanikly-tym", nazev: "Zaniklý tým", soubor: null, napoveda: "např. Atlanta Thrashers", hledani: "hockey", vety: [
    rozpocitej("Tak teď se předveď,", 0.04, 0.92), rozpocitej("jaký jsi hokejfanoušek.", 0.92, 2.12), rozpocitej("Poznáš zaniklý hokejový tým podle videa?", 2.28, 4.28),
    rozpocitej("Jestli jo, tak to jseš opravdu hokejovej fajnšmekr", 4.64, 6.92), rozpocitej("a měl bys nás sledovat pro víc takových poznávaček.", 7.12, 9.48)] },
];
function rozpocitej(text, od, doCas) {
  const s = text.split(" "), vaha = s.map((x) => x.length + 1), celkem = vaha.reduce((a, b) => a + b, 0); let t = od;
  return s.map((x, i) => { const a = t; t += ((doCas - od) * vaha[i]) / celkem; return { text: x, od: +a.toFixed(3), do: +t.toFixed(3) }; });
}
const nahravka = (id) => NAHRAVKY.find((n) => n.id === id);
const konecTextu = (n) => n.vety.at(-1).at(-1).do;
// "" = v pořádku, jinak důvod, proč nahrávku nepoužít
function vadaNahravky(n, delka) {
  if (!(delka > 0)) return "Chybí nahrávka";
  if (delka > MAX_NAHRAVKA) return `Nahrávka má ${Math.round(delka)} s, nejvýš může mít ${MAX_NAHRAVKA} s.`;
  return delka < konecTextu(n) - 0.3 ? `Nahrávka je kratší než text (${delka.toFixed(1)} s z ${konecTextu(n).toFixed(1)} s).` : "";
}
const posun = (n, t, pauza) => (n.pauzaV && t >= n.pauzaV ? +(t + pauza).toFixed(3) : t);
const slova = (n, pauza = 0) => n.vety.flat().map((w, id) => ({ id, text: w.text, od: posun(n, w.od, pauza), do: posun(n, w.do, pauza) }));
const zlomy = (n) => { let id = 0; const out = {}; for (const x of n.vety) x.forEach((w, i) => { if (id && (!i || w.zlom)) out[id] = true; id++; }); return out; };
const zacatkyVet = (n, pauza = 0) => n.vety.map((x) => posun(n, x[0].od, pauza));

// Střih padá na začátky vět. Delší úsek se rozdělí na stejné díly, kratší než 1,5 s se spojí s dalším.
function planStrihu(zacatky, celkem) {
  const hr = [0]; for (const t of zacatky.slice(1)) if (t - hr.at(-1) >= MIN_ZABER - 1e-6) hr.push(t);
  while (hr.length > 1 && celkem - hr.at(-1) < MIN_ZABER) hr.pop(); hr.push(celkem);
  return hr.slice(1).flatMap((konec, i) => { const od = hr[i], d = konec - od, n = Math.max(1, Math.ceil(d / MAX_ZABER - 1e-6)); return Array.from({ length: n }, (_, k) => ({ od: +(od + (d * k) / n).toFixed(3), do: +(od + (d * (k + 1)) / n).toFixed(3) })); });
}

// ---------------------------------------------------------------- záběry --
// z = záběr z analýzy longformu. Tma, nápis a výzva k odběru stahují dolů, velký obličej a hráč v obraze nahoru.
const silaZaberu = (z) => Math.round(40 + Math.min(0.3, z.detail || 0) * 160 + (z.auto?.rezim === "vyplnit" && z.auto.jiste !== false ? 15 : 0) - (z.tma || 0) * 50 - (z.napis ? 40 : 0) - (z.vyzva ? 80 : 0));
// Dlouhý nepřerušený záběr se nabídne po kouscích, které jsou od sebe dost daleko. "scena" říká, že jde pořád o tentýž záběr.
function kousky(klipId, z, i) {
  const out = []; for (let od = z.od + 0.06, k = 0; z.do - od >= MIN_ZABER && k < 6; od += 6, k++) out.push({ id: `${klipId}:${i}:${k}`, klip: klipId, scena: `${klipId}:${i}`, od: +od.toFixed(3), do: +Math.min(z.do - 0.04, od + MAX_ZABER + 1).toFixed(3), sila: silaZaberu(z) - k, napis: !!z.napis || !!z.vyzva, auto: z.auto });
  return out;
}
const vejde = (z, s) => z.foto || z.do - z.od >= s.do - s.od - 0.02;
// Doplní prázdná místa. Nejsilnější záběr jde na začátek, stejný kus nikdy dvakrát, sousední místa střídají klipy.
function prirad(sloty, zabery, stare = []) {
  const podle = new Map(zabery.map((z) => [z.id, z])), out = sloty.map((s, i) => { const z = podle.get(stare[i]); return z && vejde(z, s) && stare.indexOf(stare[i]) === i ? z.id : null; });
  const pouzite = () => new Set(out.filter(Boolean)), sceny = () => new Set(out.filter(Boolean).map((id) => podle.get(id).scena));
  sloty.forEach((s, i) => {
    if (out[i]) return; const p = pouzite(), sc = sceny(), pred = podle.get(out[i - 1])?.klip, volne = zabery.filter((z) => !p.has(z.id) && vejde(z, s)), kolik = (k) => out.filter((id) => id && podle.get(id).klip === k).length;
    volne.sort((a, b) => sc.has(a.scena) - sc.has(b.scena) || (i ? (a.klip === pred) - (b.klip === pred) || kolik(a.klip) - kolik(b.klip) : 0) || b.sila - a.sila);
    out[i] = volne[0]?.id || null;
  });
  return out;
}
// Jedno video pod celým voiceoverem: od zvolené vteřiny dál, kratší se opakuje. Začátek se posune tak, aby se video nemuselo zbytečně opakovat.
function podklad(delka, od, celkem) {
  const z = +Math.max(0, Math.min(od || 0, Math.max(0, delka - celkem - 0.05))).toFixed(2), usek = Math.min(celkem, delka - z - 0.05); return { od: z, do: +(z + usek).toFixed(3), smycka: usek < celkem - 0.05 ? +usek.toFixed(3) : 0 };
}
const casPodkladu = (z, t) => (z.smycka ? z.od + (Math.max(0, t) % z.smycka) : Math.min(z.do - 0.02, z.od + Math.max(0, t)));
const opakovaneSceny = (ids, zabery) => { const m = new Map(zabery.map((z) => [z.id, z.scena])), s = ids.map((id) => m.get(id)); return s.map((x, i) => (x && s.indexOf(x) !== i ? i : -1)).filter((i) => i >= 0); };

// ------------------------------------------------------ odpověď a historie --
const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const odpovedi = (t) => String(t || "").split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
// kolik slov odpovědi je v názvu klipu (0 až 1); pády jmen řeší společný začátek slova
function shodaNazvu(nazev, odpoved) {
  const w = norm(nazev).split(" "); return Math.max(0, ...odpovedi(odpoved).map((o) => { const s = norm(o).split(" ").filter((x) => x.length > 2); return s.length ? s.filter((x) => w.some((y) => y.startsWith(x.slice(0, Math.max(4, x.length - 2))))).length / s.length : 0; }));
}
const klicKlipu = (k) => k.vysledekId || `${norm(k.nazev)}|${Math.round(k.delka || 0)}`;
function opakovani(historie, { odpoved, prvni }, ted = Date.now()) {
  const out = [], kdy = (h) => new Date(h.datum).toLocaleDateString("cs-CZ"), nove = historie.filter((h) => ted - Date.parse(h.datum) < DNU * DEN), moje = odpovedi(odpoved).map(norm);
  for (const o of new Set(moje)) { const h = nove.find((x) => odpovedi(x.odpoved).map(norm).includes(o)); if (o && h) out.push(`Odpověď „${odpovedi(odpoved)[moje.indexOf(o)]}“ už byla ve videu ${h.nazev} (${kdy(h)}).`); }
  const h = prvni && nove.find((x) => x.zabery[0]?.klic === prvni.klic && (prvni.foto || Math.abs(x.zabery[0].od - prvni.od) < 2)); if (h) out.push(`Stejný první záběr už byl ve videu ${h.nazev} (${kdy(h)}).`);
  return out;
}

window.DHVoiceoverJadro = { NAHRAVKY, MAX_NAHRAVKA, MIN_ZABER, MAX_ZABER, nahravka, vadaNahravky, slova, zlomy, zacatkyVet, planStrihu, silaZaberu, kousky, vejde, prirad, podklad, casPodkladu, opakovaneSceny, odpovedi, shodaNazvu, klicKlipu, opakovani };
})();
