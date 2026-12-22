// Carousel podle šablony Deníku hokeje: titulní slide + obsahové slidy.
(() => {
"use strict";

const G = window.DHG;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const W = 1080, H = 1350;

const CERVENA = "#ab0707";
const ZLUTA = "#ffc000";
const BILA = "#ffffff";
const PISMO_TITUL = '"Montserrat", "Arial Black", Impact, sans-serif';
const PISMO_OBSAH = '"Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const MAX_SLIDU = 20;

const UKAZKA = [
  { typ: "titul", cerveny: "Jaroslavl", bily: "2011.", swipe: true },
  { typ: "obsah", nadpis: "Černé *září*.\nOsudný *let* do *Minsku*.", text: "*1. září 2011* mířil *Lokomotiv* na první zápas *sezóny*.\nNa palubě seděl špičkový *evropský* tým." },
  { typ: "obsah", nadpis: "", text: "" },
];

let slidy = [];
let vybrany = 0;
let logoRezim = "auto";
let styl = "klasicky"; // „klasicky“ | „osa“ – časová osa, která běží přes všechny slidy
// Zvýraznění v nadpisech obsahových slidů: tematická barva (ne červená, ta je na titulu; ne žlutá, ta je v textu).
const BARVA_NADPISU = "#4db8ff";
const BARVY_NADPISU = [
  ["#4db8ff", "Ledová modrá"], ["#2f7bff", "Reprezentační modrá"], ["#2ee6c8", "Tyrkysová"], ["#3fd16a", "Zelená"],
  ["#ff8a1f", "Oranžová"], ["#b26bff", "Fialová"], ["#ff5fa2", "Růžová"], ["#c9d3dd", "Stříbrná"],
];
let barvaNadpisu = BARVA_NADPISU;

// Barva musí být na černém pozadí čitelná a nesmí splývat s červenou titulu ani se žlutým textem.
function tematickaBarva(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  let [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  if (h < 0) h += 360;
  if (s > 0.35 && (h < 18 || h > 342)) return null;          // červená
  if (s > 0.35 && h >= 38 && h <= 68) return null;           // žlutá / zlatá
  if (l < 0.5) {                                             // příliš tmavá → zesvětlit, odstín zachovat
    const L = 0.56, C = (1 - Math.abs(2 * L - 1)) * Math.min(0.8, Math.max(s, 0.55)), X = C * (1 - Math.abs(((h / 60) % 2) - 1)), M = L - C / 2;
    const [r1, g1, b1] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X];
    return "#" + [r1, g1, b1].map((v) => Math.round((v + M) * 255).toString(16).padStart(2, "0")).join("");
  }
  return `#${m[1].toLowerCase()}`;
}

// --------------------------------------------------------------- úložiště --

function ulozKoncept() {
  try {
    localStorage.setItem("dhpf_carousel", JSON.stringify({
      slidy: slidy.map(({ typ, cerveny, bily, swipe, nadpis, text, dotaz, barvy, varianty, rok }) => ({ typ, cerveny, bily, swipe, nadpis, text, dotaz, barvy, varianty, rok })),
      popisek: $("#cPopisek").value,
      logo: logoRezim,
      barvaNadpisu, styl,
    }));
  } catch { /* soukromé okno */ }
}

// Barvy slidu: null = výchozí (titul: červená + bílá, obsah: tematická barva nadpisů + bílá + žlutá).
const prazdneBarvy = () => ({ hlavni: null, text: null, zvyrazneni: null });
function barvySlidu(s) {
  const b = { ...prazdneBarvy(), ...(s.barvy || {}) };
  return s.typ === "titul"
    ? { hlavni: b.hlavni || CERVENA, text: b.text || BILA, zvyrazneni: b.zvyrazneni || b.hlavni || CERVENA }
    : { hlavni: b.hlavni || barvaNadpisu, text: b.text || BILA, zvyrazneni: b.zvyrazneni || ZLUTA };
}

function novySlide(data) {
  const s = { typ: "obsah", cerveny: "", bily: "", swipe: true, nadpis: "", text: "", rok: "", ...data };
  s.barvy = { ...prazdneBarvy(), ...(data?.barvy || {}) };
  s.varianty = data?.varianty || [];
  s.img = null;
  s.nazevFota = "";
  s.kredit = "";
  s.url = "";
  s.dotaz = s.dotaz || "";
  s.pohled = { zoom: 1, cx: 0.5, cy: 0.45 };
  s.platno = document.createElement("canvas");
  s.platno.width = W;
  s.platno.height = H;
  return s;
}

function nactiKoncept() {
  let k = null;
  try { k = JSON.parse(localStorage.getItem("dhpf_carousel")); } catch { /* nic */ }
  slidy = (k?.slidy?.length ? k.slidy : UKAZKA).map(novySlide);
  if (slidy[0].typ !== "titul") slidy.unshift(novySlide({ typ: "titul" }));
  $("#cPopisek").value = k?.popisek || "";
  logoRezim = ["auto", "bila", "cerna", "vypnuto"].includes(k?.logo) ? k.logo : "auto";
  $("#cLogo").value = logoRezim;
  barvaNadpisu = tematickaBarva(k?.barvaNadpisu) || BARVA_NADPISU;
  styl = k?.styl === "osa" ? "osa" : "klasicky";
  if ($("#cStyl")) $("#cStyl").value = styl;
  ukazBarvu();
}

function ukazBarvu() {
  const el = $("#cBarvaNadpisu");
  if (el) el.value = barvaNadpisu;
  document.querySelectorAll("#cBarvyVzory [data-barva]").forEach((b) => b.classList.toggle("on", b.dataset.barva === barvaNadpisu));
}

// ------------------------------------------------------------ bohatý text --

// "Černé *září*." → slova, každé složené z úseků {t, a} (a = zvýrazněno).
function naSlova(radek) {
  const slova = [];
  let slovo = [];
  let zvyrazneno = false;
  const pridejZnak = (z) => {
    const posledni = slovo[slovo.length - 1];
    if (posledni && posledni.a === zvyrazneno) posledni.t += z;
    else slovo.push({ t: z, a: zvyrazneno });
  };
  for (const z of radek) {
    if (z === "*") { zvyrazneno = !zvyrazneno; continue; }
    if (z === " " || z === "\t") { if (slovo.length) slova.push(slovo); slovo = []; continue; }
    pridejZnak(z);
  }
  if (slovo.length) slova.push(slovo);
  return slova;
}

const sirkaSlova = (ctx, slovo) => slovo.reduce((s, u) => s + ctx.measureText(u.t).width, 0);

function zalom(ctx, text, maxSirka) {
  const radky = [];
  for (const odstavec of text.split("\n")) {
    const slova = naSlova(odstavec.trim());
    if (!slova.length) continue;
    const mezera = ctx.measureText(" ").width;
    let radek = [], sirka = 0;
    for (const s of slova) {
      const ws = sirkaSlova(ctx, s);
      if (radek.length && sirka + mezera + ws > maxSirka) {
        radky.push(radek);
        radek = [s]; sirka = ws;
      } else {
        sirka += (radek.length ? mezera : 0) + ws;
        radek.push(s);
      }
    }
    if (radek.length) radky.push(radek);
  }
  return radky;
}

function kresliRadek(ctx, radek, stred, y, barvaZvyrazneni, zaklad = BILA) {
  const mezera = ctx.measureText(" ").width;
  const celkem = radek.reduce((s, sl) => s + sirkaSlova(ctx, sl), 0) + mezera * (radek.length - 1);
  let x = stred - celkem / 2;
  for (const slovo of radek) {
    for (const u of slovo) {
      ctx.fillStyle = u.a ? barvaZvyrazneni : zaklad;
      ctx.fillText(u.t, x, y);
      x += ctx.measureText(u.t).width;
    }
    x += mezera;
  }
}

const nejsirsi = (ctx, radky) => Math.max(0, ...radky.map((r) => {
  const mezera = ctx.measureText(" ").width;
  return r.reduce((s, sl) => s + sirkaSlova(ctx, sl), 0) + mezera * (r.length - 1);
}));

// ----------------------------------------------------------------- kreslení --

function pozadi(ctx, s) {
  if (s.img) {
    G.kresliFoto(ctx, s.img, s.pohled, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#4a0a0e");
    g.addColorStop(0.55, "#160607");
    g.addColorStop(1, "#050505");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

// Plynulý přechod do černé (stejná křivka jako šablona „Dnes před X lety“).
const ztmaveni = (ctx, odY, plneY) => G.ztmaveni(ctx, odY, plneY, W, H);

function velikostNaSirku(ctx, text, vaha, pismo, max, sirka) {
  let v = max;
  ctx.font = `${vaha} ${v}px ${pismo}`;
  while (v > 40 && ctx.measureText(text).width > sirka) {
    v -= 4;
    ctx.font = `${vaha} ${v}px ${pismo}`;
  }
  return v;
}

const SWIPE_RUKA = [
  "M22 14a8 8 0 0 1-8 8",
  "M18 11v-1a2 2 0 0 0-4 0v1",
  "M14 10V9a2 2 0 0 0-4 0v1",
  "M10 9.5V4a2 2 0 0 0-4 0v10",
  "M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15",
].map((d) => new Path2D(d));

function kresliSwipe(ctx) {
  ctx.save();
  ctx.translate(944, 1216);
  ctx.scale(4.6, 4.6);
  ctx.strokeStyle = BILA;
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const p of SWIPE_RUKA) ctx.stroke(p);
  // Oblouková šipka doleva nad prstem, s mezerou (špička prstu je v bodě 8, 2).
  const sx = 8.6, sy = 3.2, r = 6.4;
  const od = Math.PI * 1.82, k = Math.PI * 1.2;
  ctx.beginPath();
  ctx.arc(sx, sy, r, od, k, true);
  ctx.stroke();
  const hx = sx + r * Math.cos(k), hy = sy + r * Math.sin(k);
  const smer = Math.atan2(-Math.cos(k), Math.sin(k)); // tečna ve směru pohybu (proti směru hodinek)
  const hrot = 2.3;
  ctx.beginPath();
  ctx.moveTo(hx + hrot * Math.cos(smer + Math.PI - 0.6), hy + hrot * Math.sin(smer + Math.PI - 0.6));
  ctx.lineTo(hx, hy);
  ctx.lineTo(hx + hrot * Math.cos(smer + Math.PI + 0.6), hy + hrot * Math.sin(smer + Math.PI + 0.6));
  ctx.stroke();
  ctx.restore();
}

// Obálka jako posty účtu: barevná a bílá část tvoří JEDEN blok textu (Montserrat Black, verzálky, na střed),
// zalomený do 2–3 řádků co největším písmem a s těsným řádkováním. Tečka na konci je bílá.
function kresliTitul(ctx, s) {
  const barvy = barvySlidu(s);
  // slova s barvou: horní část = hlavní barva, dolní = bílá, *slovo* = zvýraznění; "\n" = vynucený nový řádek
  const slova = [];
  const pridej = (text, zaklad) => {
    for (const [i, radek] of String(text || "").toUpperCase().split("\n").entries()) {
      if (i > 0 && slova.length) slova.push(null);
      for (const sl of naSlova(radek.trim())) slova.push(sl.map((u) => ({ t: u.t, c: u.a ? barvy.zvyrazneni : zaklad })));
    }
  };
  pridej(s.cerveny, barvy.hlavni);
  const hranice = slova.length; // první slovo bílé části – barevná část má ideálně vlastní řádky
  pridej(s.bily, barvy.text);
  while (slova.length && slova[slova.length - 1] === null) slova.pop();
  if (!slova.length) { if (s.swipe) kresliSwipe(ctx); return; }
  // koncová interpunkce v bílé (jako „JIHLAVA.“ na postech účtu)
  const posl = slova[slova.length - 1];
  const kus = posl[posl.length - 1];
  const m = kus.t.match(/^(.*?)([.!?…:]+)$/u);
  if (m && m[1] && kus.c !== barvy.text) { kus.t = m[1]; posl.push({ t: m[2], c: barvy.text }); }

  const sirka = W - 130;
  // poslední řádek nesmí zasahovat do ikony „posuň dál“ vpravo dole (text je na střed)
  const sirkaDole = s.swipe ? 2 * (915 - W / 2) : sirka;
  // Šířky měříme při 100 px a škálujeme. Pro 1–4 řádky najdeme vyvážené zalomení (nejužší nejširší řádek)
  // a z něj největší písmo; vyhraje největší písmo, při podobné velikosti méně řádků.
  ctx.font = `900 100px ${PISMO_TITUL}`;
  const mez = ctx.measureText(" ").width;
  const sirkaSl = (sl) => sl.reduce((a, u) => a + ctx.measureText(u.t).width, 0);
  const useky = [[]];
  for (const sl of slova) { if (sl === null) useky.push([]); else useky[useky.length - 1].push(sl); }
  const bloky = useky.filter((u) => u.length);
  const sirkaRadku = (r) => r.reduce((a, sl) => a + sirkaSl(sl), 0) + mez * (r.length - 1);
  // všechna zalomení úseku do k řádků (slov je málo, stačí projít všechny možnosti)
  const zalomeni = (u, k) => {
    if (k === 1) return [[u]];
    const out = [];
    for (let i = 1; i <= u.length - k + 1; i++) for (const zbytek of zalomeni(u.slice(i), k - 1)) out.push([u.slice(0, i), ...zbytek]);
    return out;
  };
  // Text nesmí zabrat celou fotku: blok max ~1/3 výšky (horní 2/3 patří hráči / obličeji),
  // písmo max 128 px. Mezi variantami vyhrává největší písmo PO tomhle omezení, při podobném písmu méně řádků.
  const MAX_V = 128, DOST_VELKE = 92, MAX_BLOK = H * 0.36;
  const sOmezenim = (v, n) => Math.min(v, MAX_BLOK / (0.74 + (n - 1) * 0.98));
  let nejlepsi = null;
  const indexSlova = new Map(slova.map((sl, i) => [sl, i]));
  const sedi = (r) => !hranice || hranice >= slova.length || r.some((x) => indexSlova.get(x[0]) === hranice);
  for (let n = bloky.length; n <= Math.max(4, bloky.length); n++) {
    // rozděl n řádků mezi vynucené úseky (každý aspoň 1 řádek)
    const varianty = [];
    const rozdel = (i, zbyva, akt) => {
      if (i === bloky.length) { if (zbyva === 0) varianty.push(akt); return; }
      for (let k = 1; k <= Math.min(bloky[i].length, zbyva - (bloky.length - i - 1)); k++) {
        for (const z of zalomeni(bloky[i], k)) rozdel(i + 1, zbyva - k, [...akt, ...z]);
      }
    };
    rozdel(0, n, []);
    let nej = null, nejSedi = null;
    for (const r of varianty) {
      const v = Math.min(MAX_V, ...r.map((x, i) => ((i === r.length - 1 ? sirkaDole : sirka) / sirkaRadku(x)) * 100));
      // při (skoro) stejném písmu vyhraje vyrovnanější zalomení (žádný osamělý krátký řádek)
      const vyr = Math.min(...r.map(sirkaRadku)) / Math.max(...r.map(sirkaRadku));
      const lepsi = (o) => !o || v > o.v * 1.02 || (v > o.v * 0.98 && vyr > o.vyr);
      if (lepsi(nej)) nej = { radky: r, v, n, vyr };
      if (sedi(r) && lepsi(nejSedi)) nejSedi = { radky: r, v, n, vyr };
    }
    // zalomení na hranici barevné a bílé části má přednost, pokud písmo není o moc menší
    let kandidat = nejSedi && nejSedi.v >= nej.v * 0.88 ? nejSedi : nej;
    if (kandidat) kandidat = { ...kandidat, v: sOmezenim(kandidat.v, n) };
    // další řádek se vyplatí, jen když písmo citelně naroste (jinak méně řádků = méně zakrytá fotka)
    if (kandidat && (!nejlepsi || kandidat.v > nejlepsi.v * 1.12)) nejlepsi = kandidat;
    if (nejlepsi.v >= DOST_VELKE && n >= 3) break;
  }
  const radky = nejlepsi.radky;
  const v = Math.max(56, Math.floor(nejlepsi.v));
  ctx.font = `900 ${v}px ${PISMO_TITUL}`;
  const rozestup = Math.round(v * 0.98); // těsné řádkování jako na postech účtu
  const yPosledni = H - 105;
  const yPrvni = yPosledni - (radky.length - 1) * rozestup;
  const horni = yPrvni - v * 0.74;
  ztmaveni(ctx, horni - 560, horni + 140);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 12;
  const mezera = ctx.measureText(" ").width;
  const sirkaV = (r) => r.reduce((a, sl) => a + sl.reduce((b, u) => b + ctx.measureText(u.t).width, 0), 0) + mezera * (r.length - 1);
  radky.forEach((r, i) => {
    let x = W / 2 - sirkaV(r) / 2;
    const y = yPrvni + i * rozestup;
    for (const sl of r) {
      for (const u of sl) { ctx.fillStyle = u.c; ctx.fillText(u.t, x, y); x += ctx.measureText(u.t).width; }
      x += mezera;
    }
  });
  ctx.restore();
  if (s.swipe) kresliSwipe(ctx);
}

function kresliObsah(ctx, s) {
  const sirka = W - 80;
  // Text (kurzíva, žluté zvýraznění)
  let vText = 46, radkyText = [];
  if (s.text.trim()) {
    for (; vText >= 32; vText -= 2) {
      ctx.font = `italic 700 ${vText}px ${PISMO_OBSAH}`;
      radkyText = zalom(ctx, s.text, sirka);
      if (radkyText.length <= 5) break;
    }
  }
  const rozestupText = Math.round(vText * 1.2);
  // Nadpis (verzálky, červené zvýraznění)
  let vNadpis = 88, radkyNadpis = [];
  if (s.nadpis.trim()) {
    for (; vNadpis >= 56; vNadpis -= 4) {
      ctx.font = `700 ${vNadpis}px ${PISMO_OBSAH}`;
      radkyNadpis = zalom(ctx, s.nadpis.toUpperCase(), sirka);
      if (radkyNadpis.length <= 3 && nejsirsi(ctx, radkyNadpis) <= sirka) break;
    }
  }
  const rozestupNadpis = Math.round(vNadpis * 1.05);

  const posledniText = H - 100;
  const prvniText = posledniText - (radkyText.length - 1) * rozestupText;
  const posledniNadpis = radkyText.length ? prvniText - vText * 0.75 - 70 : H - 110;
  const prvniNadpis = posledniNadpis - (radkyNadpis.length - 1) * rozestupNadpis;
  const horni = radkyNadpis.length ? prvniNadpis - vNadpis * 0.75 : prvniText - vText * 0.75;
  if (radkyNadpis.length || radkyText.length) ztmaveni(ctx, horni - 565, horni + 185);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${vNadpis}px ${PISMO_OBSAH}`;
  const b = barvySlidu(s);
  radkyNadpis.forEach((r, i) => kresliRadek(ctx, r, W / 2, prvniNadpis + i * rozestupNadpis, b.hlavni, b.text));
  ctx.font = `italic 700 ${vText}px ${PISMO_OBSAH}`;
  radkyText.forEach((r, i) => kresliRadek(ctx, r, W / 2, prvniText + i * rozestupText, b.zvyrazneni, b.text));
}


// ---------------------------------------------------------- časová osa --
// Jedna souvislá čára ve stejné výšce na všech slidech: na swipu na sebe přesně navazuje.
// Každý obsahový slide má na čáře bod a nad ním rok; titulní slide čáru „rozjede“ k pravému okraji,
// poslední ji uzavře. Text slidu je pod čárou, fotka nad ní.
const OSA_Y = 760;
function kresliOsu(ctx, s) {
  const i = slidy.indexOf(s);
  const obsahove = slidy.filter((x) => x.typ !== "titul");
  const poradi = obsahove.indexOf(s);
  const posledni = poradi === obsahove.length - 1;
  const barva = barvySlidu(s).hlavni || barvaNadpisu;
  const X = W / 2;
  ctx.save();
  // tmavý pás pod čárou pro text + jemné ztmavení nad ní
  const g = ctx.createLinearGradient(0, OSA_Y - 330, 0, OSA_Y + 60);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.7, "rgba(0,0,0,0.72)"); g.addColorStop(1, "rgba(0,0,0,0.94)");
  ctx.fillStyle = g; ctx.fillRect(0, OSA_Y - 330, W, 390);
  ctx.fillStyle = "rgba(0,0,0,0.94)"; ctx.fillRect(0, OSA_Y + 59, W, H - OSA_Y - 59);
  // čára (od levého okraje; u posledního slidu končí v bodě)
  ctx.shadowColor = barva; ctx.shadowBlur = 18;
  ctx.strokeStyle = barva; ctx.lineWidth = 8; ctx.lineCap = "butt";
  ctx.beginPath(); ctx.moveTo(0, OSA_Y); ctx.lineTo(posledni ? X : W, OSA_Y); ctx.stroke();
  // drobné ryski mezi body (pocit „let“ mezi událostmi)
  ctx.shadowBlur = 0; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(255,255,255,0.45)";
  for (let x = 90; x < (posledni ? X - 60 : W); x += 90) { if (Math.abs(x - X) < 70) continue; ctx.beginPath(); ctx.moveTo(x, OSA_Y - 12); ctx.lineTo(x, OSA_Y + 12); ctx.stroke(); }
  // bod
  ctx.shadowColor = barva; ctx.shadowBlur = 30;
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(X, OSA_Y, 30, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = barva; ctx.beginPath(); ctx.arc(X, OSA_Y, 19, 0, Math.PI * 2); ctx.fill();
  if (posledni) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(X, OSA_Y, 8, 0, Math.PI * 2); ctx.fill(); }
  // rok nad bodem
  const rok = String(s.rok || "").trim();
  if (rok) {
    let v = 150; ctx.font = `${v}px "Anton", ${PISMO_TITUL}`;
    while (ctx.measureText(rok).width > W - 160 && v > 60) { v -= 6; ctx.font = `${v}px "Anton", ${PISMO_TITUL}`; }
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(0,0,0,0.85)"; ctx.shadowBlur = 30;
    ctx.fillStyle = "#fff"; ctx.fillText(rok, X, OSA_Y - 62);
  }
  // pořadí (1/5)
  ctx.shadowBlur = 0; ctx.font = `700 26px ${PISMO_OBSAH}`; ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.textAlign = "right";
  ctx.fillText(`${poradi + 1} / ${obsahove.length}`, W - 50, OSA_Y + 58);
  ctx.restore();
  // text pod čárou
  const sirka = W - 120;
  let vN = 80, rN = [];
  if (s.nadpis.trim()) for (; vN >= 50; vN -= 4) { ctx.font = `700 ${vN}px ${PISMO_OBSAH}`; rN = zalom(ctx, s.nadpis.toUpperCase(), sirka); if (rN.length <= 3 && nejsirsi(ctx, rN) <= sirka) break; }
  let vT = 42, rT = [];
  if (s.text.trim()) for (; vT >= 30; vT -= 2) { ctx.font = `italic 700 ${vT}px ${PISMO_OBSAH}`; rT = zalom(ctx, s.text, sirka); if (rT.length <= 5) break; }
  let y = OSA_Y + 150 + vN * 0.2;
  const b = barvySlidu(s);
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${vN}px ${PISMO_OBSAH}`;
  rN.forEach((r) => { kresliRadek(ctx, r, W / 2, y, b.hlavni, b.text); y += Math.round(vN * 1.05); });
  y += 24;
  ctx.font = `italic 700 ${vT}px ${PISMO_OBSAH}`;
  rT.forEach((r) => { if (y < H - 40) kresliRadek(ctx, r, W / 2, y, b.zvyrazneni, b.text); y += Math.round(vT * 1.2); });
}
// titulní slide: čára vybíhá z pravé části (náznak, že se má swipovat)
function kresliOsuTitul(ctx) {
  const barva = barvaNadpisu;
  const prvni = slidy.find((x) => x.typ !== "titul" && x.rok);
  ctx.save();
  const x0 = W - 300;
  ctx.shadowColor = barva; ctx.shadowBlur = 18; ctx.strokeStyle = barva; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(x0, OSA_Y); ctx.lineTo(W, OSA_Y); ctx.stroke();
  ctx.shadowBlur = 24; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x0, OSA_Y, 16, 0, Math.PI * 2); ctx.fill();
  if (prvni) { ctx.shadowColor = "rgba(0,0,0,0.85)"; ctx.font = `64px "Anton", ${PISMO_TITUL}`; ctx.textAlign = "left"; ctx.fillStyle = "#fff"; ctx.fillText(String(prvni.rok), x0 + 30, OSA_Y - 26); }
  ctx.restore();
}

function vykresliSlide(i) {
  const s = slidy[i];
  const ctx = s.platno.getContext("2d");
  ctx.clearRect(0, 0, W, H);
  pozadi(ctx, s);
  if (s.typ === "titul") { kresliTitul(ctx, s); if (styl === "osa") kresliOsuTitul(ctx); }
  else if (styl === "osa") kresliOsu(ctx, s);
  else kresliObsah(ctx, s);
  G.kresliLogo(ctx, logoRezim);
  const nahled = $$("#cNahledy canvas")[i];
  if (nahled) nahled.getContext("2d").drawImage(s.platno, 0, 0, nahled.width, nahled.height);
  if (i === vybrany) {
    const hlavni = $("#cPlatno").getContext("2d");
    hlavni.clearRect(0, 0, W, H);
    hlavni.drawImage(s.platno, 0, 0);
  }
}

const vykresliVse = () => slidy.forEach((_, i) => vykresliSlide(i));

// ---------------------------------------------------------------- seznam --

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function kartaSlidu(s, i) {
  const pole = s.typ === "titul"
    ? `<div class="dva">
         <label>Horní nápis (velký)<input data-k="cerveny" value="${esc(s.cerveny)}" placeholder="např. Jaroslavl"></label>
         <label>Dolní nápis<input data-k="bily" value="${esc(s.bily)}" placeholder="např. 2011."></label>
       </div>
       <p class="muted" style="font-size:12px;margin:0">Tip: slovo v hvězdičkách (např. <code>*1990*</code>) dostane vlastní barvu zvýraznění.</p>
       <label class="check"><input type="checkbox" data-k="swipe"${s.swipe ? " checked" : ""}> Ikona „posuň dál“ vpravo dole</label>`
    : `${styl === "osa" ? `<label>Rok / datum na časové ose<input data-k="rok" value="${esc(s.rok || "")}" placeholder="např. 1998 nebo 22. 2. 1998"></label>` : ""}<label>Nadpis<textarea data-k="nadpis" rows="2" placeholder="např. Černé *září*.&#10;Osudný *let* do *Minsku*.">${esc(s.nadpis)}</textarea></label>
       <label>Text<textarea data-k="text" rows="3" placeholder="např. *1. září 2011* mířil *Lokomotiv* na první zápas *sezóny*.">${esc(s.text)}</textarea></label>`;
  return `<div class="slide-karta${i === vybrany ? " on" : ""}" data-i="${i}">
    <div class="slide-hlava">
      <b>${i + 1} · ${s.typ === "titul" ? "Titulní slide" : "Slide"}</b>
      <span class="ikony">
        <button type="button" class="ikona" data-akce="nahoru" title="Posunout výš"${i <= 1 ? " disabled" : ""}>↑</button>
        <button type="button" class="ikona" data-akce="dolu" title="Posunout níž"${i === 0 || i === slidy.length - 1 ? " disabled" : ""}>↓</button>
        <button type="button" class="ikona" data-akce="smazat" title="Smazat slide"${i === 0 ? " disabled" : ""}>✕</button>
      </span>
    </div>
    <div class="slide-pole">
      ${pole}
      ${s.typ === "titul" && s.varianty?.length ? `<div class="c-varianty"><span class="muted">Varianty obálky:</span>${s.varianty.map((v, j) => `<button type="button" class="tn-hook ${v.cerveny === s.cerveny && v.bily === s.bily ? "on" : ""}" data-akce="varianta" data-j="${j}"><b style="color:${barvySlidu(s).hlavni}">${esc(v.cerveny)}</b> ${esc(v.bily)}</button>`).join("")}</div>` : ""}
      ${barvyHtml(s)}
      <div class="radek" style="gap:6px"><button type="button" class="btn ghost small" data-akce="uderneji" title="AI přepíše texty tohoto slidu úderněji">🔥 Úderněji</button><span class="c-stav muted"></span></div>
      <div class="foto-radek">
        <label class="btn ghost small" style="color:var(--text);font-weight:600">📷 ${s.img ? "Vlastní fotka" : "Nahrát fotku"}<input type="file" accept="image/*" data-akce="foto"></label>
        <button type="button" class="btn ghost small" data-vlozit-fotku title="Vložit fotku zkopírovanou do schránky (na počítači stačí Ctrl+V)">📋 Vložit</button>
        <button type="button" class="btn ghost small" data-akce="webFoto">🔍 Najít fotku</button>
        ${s.img ? `<span class="jmeno" title="${esc(s.kredit || s.nazevFota)}">${esc(s.kredit ? s.kredit.replace("📸 Foto: ", "") : s.nazevFota)}</span><button type="button" class="btn ghost small" data-akce="bezFota">Odebrat</button>` : "<span>bez fotky = tmavé pozadí</span>"}
      </div>
    </div>
  </div>`;
}

const KAPATKO_NATIVNI = typeof window.EyeDropper === "function";
let kapatko = null; // { i, klic } – čeká se na klik do náhledu (prohlížeče bez EyeDropper)

function barvyHtml(s) {
  const b = barvySlidu(s);
  const pole = s.typ === "titul"
    ? [["hlavni", "Horní nápis"], ["text", "Dolní nápis"], ["zvyrazneni", "Zvýraznění (*slovo*)"]]
    : [["hlavni", "Zvýraznění v nadpisu"], ["text", "Základní text"], ["zvyrazneni", "Zvýraznění v textu"]];
  return `<div class="c-barvy-slidu"><b class="c-barvy-titulek">🎨 Barvy jen tohoto slidu</b>${pole.map(([k, n]) => `<div class="c-barva">
      <span>${n}</span>
      <input type="color" data-barva-slidu="${k}" value="${b[k]}" title="Vybrat barvu">
      <button type="button" class="ikona" data-akce="kapatko" data-klic="${k}" title="Kapátko – nabrat barvu z fotky">💧</button>
      ${s.barvy?.[k] ? `<button type="button" class="ikona" data-akce="barvaReset" data-klic="${k}" title="Výchozí barva">↺</button>` : ""}
    </div>`).join("")}</div>`;
}

async function spustKapatko(i, klic) {
  if (KAPATKO_NATIVNI) {
    try {
      const r = await new window.EyeDropper().open();
      nastavBarvuSlidu(i, klic, r.sRGBHex);
    } catch { /* uživatel zrušil */ }
    return;
  }
  kapatko = { i, klic };
  vyber(i, false);
  $("#cNahled").classList.add("kapatko");
  window.DHToast?.("💧 Klikni do náhledu na místo, odkud chceš barvu nabrat.", "info");
}

function nastavBarvuSlidu(i, klic, hex) {
  const s = slidy[i];
  s.barvy = { ...prazdneBarvy(), ...(s.barvy || {}), [klic]: hex };
  vykresliSeznam();
  ulozKoncept();
}

function vykresliSeznam() {
  $("#slidy").innerHTML = slidy.map(kartaSlidu).join("");
  $("#cNahledy").innerHTML = slidy.map((_, i) =>
    `<canvas width="216" height="270" data-i="${i}" class="${i === vybrany ? "on" : ""}" title="Slide ${i + 1}"></canvas>`).join("");
  $$("#cNahledy canvas").forEach((c) => c.addEventListener("click", () => vyber(Number(c.dataset.i), true)));
  $("#cPridat").disabled = slidy.length >= MAX_SLIDU;
  vykresliVse();
  aktualizujOvladani();
}

function aktualizujOvladani() {
  const s = slidy[vybrany];
  $("#cCislo").textContent = `· slide ${vybrany + 1} / ${slidy.length}`;
  $("#cZoomRadek").hidden = !s.img;
  $("#cZoom").value = s.pohled.zoom;
}

function vyber(i, posunoutKartu = false) {
  if (i === vybrany) return;
  vybrany = i;
  $$("#slidy .slide-karta").forEach((k) => k.classList.toggle("on", Number(k.dataset.i) === i));
  $$("#cNahledy canvas").forEach((c) => c.classList.toggle("on", Number(c.dataset.i) === i));
  vykresliSlide(i);
  aktualizujOvladani();
  if (posunoutKartu) $(`#slidy .slide-karta[data-i="${i}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function nastavFoto(i, soubor) {
  try {
    const img = await G.nactiObrazek(soubor);
    const s = slidy[i];
    s.img = img;
    s.nazevFota = soubor.name || "fotka";
    s.kredit = "";
    s.url = "";
    s.pohled = { zoom: 1, cx: 0.5, cy: 0.45 };
    vybrany = i;
    vykresliSeznam();
  } catch (e) {
    alert(e.message);
  }
}

// --------------------------------------------------------------- popisek --

function bezZnacek(s) {
  return (s || "").replace(/\*/g, "").replace(/\s*\n\s*/g, " ").trim();
}

function vytvorPopisek() {
  let profil = null;
  try { profil = JSON.parse(localStorage.getItem("dhpf_profil")); } catch { /* nic */ }
  const titul = slidy[0];
  const casti = [];
  const hook = [bezZnacek(titul.cerveny), bezZnacek(titul.bily)].filter(Boolean).join(" ");
  if (hook) casti.push(`🚨 ${hook}`);
  for (const s of slidy.slice(1)) {
    const odstavec = [bezZnacek(s.nadpis), bezZnacek(s.text)].filter(Boolean).join(" ");
    if (odstavec) casti.push(odstavec);
  }
  const cta = profil?.cta?.length ? profil.cta[Math.floor(Math.random() * profil.cta.length)] : "Co na to říkáte? 👇";
  casti.push(`👉 Swipe pro celý příběh\n\n${cta}`);
  const kredity = [...new Set(slidy.map((s) => s.kredit).filter(Boolean))];
  if (kredity.length) casti.push(kredity.join("\n"));
  const stale = profil?.stale?.length ? profil.stale : ["#denikhokeje", "#hokej"];
  const dalsi = profil?.hashtagy?.length ? profil.hashtagy : ["#ceskyhokej", "#hockey", "#icehockey"];
  const cil = profil?.pocetTagu ?? 8;
  const tagy = [...new Set([...stale, ...dalsi])].slice(0, Math.max(cil, stale.length));
  if (tagy.length && cil !== 0) casti.push(tagy.join(" "));
  $("#cPopisek").value = casti.join("\n\n");
  prepocitejPopisek();
  ulozKoncept();
}

function prepocitejPopisek() {
  const text = $("#cPopisek").value;
  const znaky = [...text].length;
  const tagy = (text.match(/#[\p{L}\p{N}_]+/gu) || []).length;
  $("#cPocty").innerHTML =
    `<span class="${znaky > 2200 ? "spatne" : ""}">${znaky} / 2200 znaků</span>` +
    `<span class="${tagy > 30 ? "spatne" : ""}">${tagy} / 30 hashtagů</span>`;
}

// ---------------------------------------------------------------- export --

function nazevSouboru(i) {
  const zaklad = G.slug([slidy[0].cerveny, slidy[0].bily].join(" ").replace(/\*/g, "").trim() || "carousel");
  return `denik-hokeje-${zaklad}-${String(i + 1).padStart(2, "0")}.jpg`;
}

let jszip = null;
function nactiJSZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  if (jszip) return jszip;
  jszip = new Promise((ok, chyba) => {
    const sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    sc.integrity = "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG"; sc.crossOrigin = "anonymous"; // kontrola, že CDN nepodstrčilo jiný kód
    sc.onload = () => ok(window.JSZip);
    sc.onerror = () => { jszip = null; chyba(new Error("Nepodařilo se načíst knihovnu pro ZIP (jsi online?).")); };
    document.head.appendChild(sc);
  });
  return jszip;
}

async function stahniVse() {
  const b = $("#cStahniVse");
  const puvodni = b.textContent;
  b.disabled = true;
  b.textContent = "Připravuju…";
  try {
    vykresliVse();
    const JSZip = await nactiJSZip();
    const zip = new JSZip();
    for (let i = 0; i < slidy.length; i++) zip.file(nazevSouboru(i), await G.naBlob(slidy[i].platno));
    const popisek = $("#cPopisek").value.trim();
    if (popisek) zip.file("popisek.txt", popisek);
    const blob = await zip.generateAsync({ type: "blob" });
    G.stahniBlob(blob, nazevSouboru(0).replace(/-01\.jpg$/, ".zip"));
  } catch (e) {
    alert(e.message);
  } finally {
    b.disabled = false;
    b.textContent = puvodni;
  }
}


// ------------------------------------------------------------------- AI --

const SCHEMA_CAROUSEL = {
  type: "object",
  properties: {
    cerveny: { type: "string", description: "obálka – horní obří nápis: 1–3 slova, háček (číslo, silné slovo, zvrat)" },
    bily: { type: "string", description: "obálka – dolní nápis: 2–4 slova, které doplní háček a vyvolají otázku" },
    dalsi_obalky: { type: "array", items: { type: "object", properties: { cerveny: { type: "string" }, bily: { type: "string" } }, required: ["cerveny", "bily"] }, description: "3 další varianty obálky, každá jiným vzorcem" },
    titul_foto_dotaz: { type: "string" },
    slidy: {
      type: "array",
      items: {
        type: "object",
        properties: {
          nadpis: { type: "string" },
          text: { type: "string" },
          foto_dotaz: { type: "string" },
          rok: { type: "string", description: "rok (nebo krátké datum) události slidu pro časovou osu, např. „1998“; když slide nemá jasný rok, prázdné" },
        },
        required: ["nadpis", "text", "foto_dotaz", "rok"],
      },
    },
    barva_nadpisu: { type: "string", description: "hex barva zvýraznění v nadpisech slidů podle tématu (barvy týmu, země, emoce příběhu), světlá a čitelná na černém pozadí, NIKDY červená ani žlutá" },
    popisek: { type: "string", description: "text pod příspěvek bez hashtagů podle pravidel POPISEK: úvod „Podmět. Definující věta.“ – je to DRUHÝ háček, slib obálky řečený jinými slovy (ne doslovné opakování), pak 2–4 odstavce souvislostí, bez otázky a bez emoji, cca 400–800 znaků" },
    dalsi_hooky: { type: "array", items: { type: "string" }, description: "3 další varianty úvodu popisku (podmět. definující věta), každá jiným vzorcem z HOOKY" },
    hashtagy: { type: "array", items: { type: "string" }, description: "3–5 hashtagů" },
    k_overeni: { type: "array", items: { type: "string" } },
    manychat: { type: "object", description: "ManyChat: klíčové slovo do komentářů, odměna, text DM a 3 veřejné odpovědi", properties: { slovo: { type: "string" }, odmena: { type: "string" }, dm: { type: "string" }, verejne: { type: "array", items: { type: "string" } } }, required: ["slovo", "odmena", "dm", "verejne"] },
  },
  required: ["cerveny", "bily", "dalsi_obalky", "titul_foto_dotaz", "slidy", "barva_nadpisu", "popisek", "dalsi_hooky", "hashtagy", "k_overeni", "manychat"],
};

const SYSTEM_CAROUSEL = `Jsi redaktor Instagram účtu Deník hokeje (@denik_hokeje). Píšeš texty na příběhové carousely
o hokeji: krátké, úderné, emotivní, každá věta končí tečkou.

OBÁLKA (titulní slide) rozhoduje, jestli člověk swipne. Musí otevřít otázku, na kterou chce znát odpověď.
- "cerveny" = 1–3 slova, obří písmo: číslo, silné slovo nebo zvrat. "bily" = 2–4 slova, která háček dokončí.
- Vzorce: šokující číslo („44 ZÁPASŮ“ / „ANI JEDNA PROHRA“) · zvrat („ODEŠEL ZA SLÁVOU“ / „VRÁTIL SE S NIČÍM“)
  · otázka bez odpovědi („PROČ HO“ / „NIKDO NECHTĚL?“) · tajemství („TOHLE O JÁGROVI“ / „SKORO NIKDO NEVÍ“)
  · kontrast („HRDINA NAGANA“ / „DOMA ZATRACENÝ“) · rok + událost jen když je sama o sobě silná („JAROSLAVL“ / „2011.“).
- ŠPATNĚ: obecné a nic neslibující obálky typu „OSUD / JAROMÍRA JÁGRA“, „PŘÍBĚH / LEGENDY“, „HISTORIE / KOMETY“,
  „LEGENDA SLOVENSKA / NA SVĚTOVÉ ÚROVNI“.
- DATA ÚČTU: nejvíc zobrazení (13× víc než obecné tvrzení) měl příběh s kontrastem a otázkou „JEDNIČKA DRAFTU 1986 / SKONČILA NA DNĚ?“.
  Z obálky musí být jasné, o KOM nebo čem to je (jméno, klub, draft, NHL…) a co je na tom zvláštní – ne jen rok nebo štítek.
- Obálka musí být PRAVDIVÁ – slibuje jen to, co carousel opravdu ukáže. Do "dalsi_obalky" dej 3 další varianty jinými vzorci.

Formát:
- Titulní slide: viz OBÁLKA.
- Každý další slide:
  - "nadpis": přesně 2 krátké věty (2–4 slova), každá na vlastním řádku (oddělené \\n), každá končí tečkou.
    1–3 klíčová slova obal hvězdičkami *takhle* – zobrazí se tematickou barvou ("barva_nadpisu").
- "barva_nadpisu": jedna barva pro zvýraznění v nadpisech celého carouselu, podle tématu – barva týmu nebo země
  (Kometa/Rangers/Toronto modrá, Dallas/Minnesota zelená, Philadelphia/Flyers oranžová, Kings/Colorado fialová…),
  u tragédií a vzpomínek stříbrná/ledová. Když je hlavní barva týmu červená nebo žlutá, vezmi jeho druhou barvu
  (např. Detroit → stříbrná, Pittsburgh → stříbrná, Sparta → modrá). Musí být světlá a čitelná na černé.
  - "text": 1–2 krátké věty, celkem max 130 znaků, věty odděluj \\n. Jedna věta = jedna informace.
    Jména, čísla, data a důležitá slova obal hvězdičkami *takhle* – zobrazí se žlutě (zhruba každé 3.–4. slovo).
  - "foto_dotaz": dotaz na fotku pro tenhle slide.
- Titulní slide musí vzbudit zvědavost – člověk MUSÍ chtít swipnout (jméno/místo + rok nebo číslo).
- Slidy tvoří příběh: háček → průběh → vyvrcholení → pointa. Každý slide končí tak, aby chtěl člověk vidět další
  (otevřená otázka, „ale pak…“, nečekaný detail). Slide 2 okamžitě navazuje na slib obálky – žádný pomalý úvod.
- Nadpisy jsou úderné jako titulky novin: konkrétní slovo, sloveso v akci, žádné „Začátek příběhu.“, „Co se stalo dál.“.
  Poslední slide má emoci nebo překvapivou pointu, žádné shrnutí.
- Na slidech žádná vata: žádné „V tomto příspěvku“, „Pojďme na to“, žádné opakování titulku.
- Jeden slide = JEDNA myšlenka (tučný nadpis + max 2 řádky textu). Když se nevejde, patří na další slide.
- Obálka celkem max 8 slov. Slide 2 hned splní slib obálky.
- Zkouška swipu: kdyby někdo viděl jen obálku a slide 2, chce vidět slide 3? Když ne, přepiš slide 2.

Ukázka (carousel o tragédii Lokomotivu Jaroslavl):
  titul: cerveny "Jaroslavl", bily "2011."
  slide: nadpis "Černé *září*.\\nOsudný *let* do *Minsku*."
         text "*7. září 2011* letěl *Lokomotiv* na první zápas *sezóny*.\\nNa palubě celý tým."
  slide: nadpis "Věčná *památka*.\\n*Legendy* žijí dál."
         text "*44* obětí. Mezi nimi *tři čeští* mistři světa.\\nČísla *Rachůnka*, *Vašíčka* a *Marka* už nikdo neobleče."

${window.DHAI?.HOOKY || ""}
U carouselu: obálka = hook (vzorec), KAŽDÝ slide končí větou, která táhne na další slide (zvrat, číslo, nedokončená otázka).`;

function cAiZprava(html, druh = "") {
  const el = $("#cAiZprava");
  el.innerHTML = html;
  el.className = "zprava " + druh;
  el.hidden = !html;
}

function aktualizujKredity() {
  const el = $("#cPopisek");
  if (!el.value.trim()) return;
  const kredity = [...new Set(slidy.map((s) => s.kredit).filter(Boolean))];
  let odstavce = el.value.split(/\n{2,}/).filter((o) => !o.trim().startsWith("📸 Foto:"));
  if (kredity.length) {
    const i = odstavce.length && odstavce[odstavce.length - 1].trim().startsWith("#") ? odstavce.length - 1 : odstavce.length;
    odstavce.splice(i, 0, kredity.join("\n"));
  }
  el.value = odstavce.join("\n\n");
  prepocitejPopisek();
  ulozKoncept();
}

function nastavWebFoto(i, img, foto) {
  const s = slidy[i];
  s.img = img;
  s.nazevFota = foto.nazev;
  s.kredit = window.DHAI.kredit(foto);
  s.url = foto.url;
  s.pohled = { zoom: 1, cx: 0.5, cy: 0.4 };
}

async function najdiFotku(i) {
  const s = slidy[i];
  const vychozi = s.dotaz || (s.typ === "titul" ? [s.cerveny, s.bily].join(" ").replace(/\*/g, "") : bezZnacek(s.nadpis)).trim();
  const v = await window.DHAI.vyberFoto(vychozi);
  if (!v) return;
  nastavWebFoto(i, v.img, v.foto);
  vybrany = i;
  vykresliSeznam();
  aktualizujKredity();
}

const maObsah = () => slidy.some((s) => [s.cerveny, s.bily, s.nadpis, s.text].some((x) => (x || "").trim()) || s.img);

window.DHKoncepty?.registruj("carousel", {
  async ziskej() {
    vykresliVse();
    const titul = slidy[0] || {};
    return {
      nazev: [titul.cerveny, titul.bily].filter(Boolean).join(" ").replace(/\*/g, "").trim() || (slidy[1]?.nadpis || "").replace(/\*/g, "").split("\n")[0] || "Carousel",
      data: {
        slidy: slidy.map(({ typ, cerveny, bily, swipe, nadpis, text, dotaz, kredit, url, nazevFota, pohled, barvy, varianty, rok }) =>
          ({ typ, cerveny, bily, swipe, nadpis, text, dotaz, kredit, url, nazevFota, pohled, barvy, varianty, rok })),
        popisek: $("#cPopisek").value,
        logo: logoRezim,
        barvaNadpisu, styl,
      },
      obrazky: Object.fromEntries(slidy.map((s, i) => [`s${i}`, s.img]).filter(([, img]) => img)),
      platno: slidy[0]?.platno,
    };
  },
  async obnov(d, obrazky) {
    slidy = (d.slidy || []).map((x, i) => {
      const s = novySlide(x);
      Object.assign(s, { kredit: x.kredit || "", url: x.url || "", nazevFota: x.nazevFota || "", pohled: x.pohled || s.pohled });
      if (obrazky[`s${i}`]) s.img = obrazky[`s${i}`];
      return s;
    });
    if (!slidy.length || slidy[0].typ !== "titul") slidy.unshift(novySlide({ typ: "titul" }));
    vybrany = 0;
    logoRezim = d.logo || "auto";
    $("#cLogo").value = logoRezim;
    barvaNadpisu = tematickaBarva(d.barvaNadpisu) || BARVA_NADPISU;
    styl = d.styl === "osa" ? "osa" : "klasicky";
    if ($("#cStyl")) $("#cStyl").value = styl;
    ukazBarvu();
    $("#cPopisek").value = d.popisek || "";
    vykresliSeznam();
    prepocitejPopisek();
    ulozKoncept();
  },
});

let zdrojeNavrhu = []; // zdroje z hledání (záložka Témata)

window.DHCarousel = {
  navrhni(zadani, zdroje = [], pocet = 4) {
    window.DHPost.prepniZalozku("carousel");
    $("#cAiZadani").value = zadani;
    $("#cAiPocet").value = String(pocet);
    zdrojeNavrhu = zdroje;
    window.scrollTo({ top: 0, behavior: "smooth" });
    navrhniCarousel(true);
  },
  platna: () => { vykresliVse(); return slidy.map((s) => s.platno); },
  textKOvereni: () => [
    ...slidy.map((s) => (s.typ === "titul" ? [s.cerveny, s.bily] : [s.nadpis, s.text]).join(" ").replace(/\*/g, "").replace(/\s+/g, " ").trim()),
    $("#cPopisek").value,
  ].filter(Boolean).join("\n\n"),
};

// AI přepíše jeden slide úderněji (u obálky vrátí 4 varianty na výběr).
async function uderneji(i, tlacitko) {
  const AI = window.DHAI;
  const s = slidy[i];
  const stav = tlacitko.closest(".slide-karta").querySelector(".c-stav");
  if (!AI.maKlic()) { stav.innerHTML = 'Potřebuje AI klíč – <a href="#" data-jdi-na-ai>nastavit</a>.'; return; }
  const kontext = slidy.map((x, j) => `${j + 1}. ${x.typ === "titul" ? `OBÁLKA: ${x.cerveny} / ${x.bily}` : `${x.nadpis.replace(/\n/g, " ")} — ${x.text.replace(/\n/g, " ")}`}`).join("\n");
  tlacitko.disabled = true; stav.textContent = "Přepisuji…";
  try {
    if (s.typ === "titul") {
      const r = await AI.gemini({
        system: `${SYSTEM_CAROUSEL}\nFakta a jména NEMĚŇ a nevymýšlej. Vrať 4 nové varianty obálky, každou jiným vzorcem, verzálky.`,
        zadani: `CELÝ CAROUSEL:\n${kontext}\n\nNapiš 4 údernější varianty obálky (cerveny + bily), které víc lákají ke swipnutí.`,
        schema: { type: "object", properties: { varianty: { type: "array", items: { type: "object", properties: { cerveny: { type: "string" }, bily: { type: "string" } }, required: ["cerveny", "bily"] } } }, required: ["varianty"] },
      });
      const v = (r.varianty || []).filter((x) => x.cerveny || x.bily);
      if (!v.length) throw new Error("AI žádnou variantu nevymyslela.");
      s.varianty = [{ cerveny: s.cerveny, bily: s.bily }, ...v].slice(0, 5);
      Object.assign(s, { cerveny: v[0].cerveny, bily: v[0].bily });
    } else {
      const r = await AI.gemini({
        system: `${SYSTEM_CAROUSEL}\nFakta, čísla, jména a data NEMĚŇ a nevymýšlej. Zachovej formát nadpisu (2 krátké věty na 2 řádcích) a *hvězdičky*.`,
        zadani: `CELÝ CAROUSEL:\n${kontext}\n\nPřepiš slide ${i + 1} úderněji: silnější nadpis, kratší text (max 130 znaků), konec, který táhne na další slide.`,
        schema: { type: "object", properties: { nadpis: { type: "string" }, text: { type: "string" } }, required: ["nadpis", "text"] },
      });
      s.nadpis = r.nadpis || s.nadpis;
      s.text = r.text || s.text;
    }
    vybrany = i;
    vykresliSeznam();
    ulozKoncept();
  } catch (e) {
    stav.textContent = e.message;
  } finally {
    tlacitko.disabled = false;
  }
}

async function navrhniCarousel(bezPotvrzeni = false) {
  window.DHKoncepty?.zapomen("carousel");
  const AI = window.DHAI;
  const zadani = $("#cAiZadani").value.trim();
  if (!zadani) { cAiZprava("Napiš téma carouselu.", "chyba"); $("#cAiZadani").focus(); return; }
  if (!AI.maKlic()) { cAiZprava('AI pomocník potřebuje AI klíč (Claude nebo Gemini). <a href="#" data-jdi-na-ai>Nastavit klíč</a>', "chyba"); return; }
  if (bezPotvrzeni !== true && maObsah() && !confirm("Návrh od AI přepíše současné slidy. Pokračovat?")) return;
  const pocet = Number($("#cAiPocet").value) || 4;
  const vyzva = $("#cAiVyzva")?.value ?? "manychat";
  const VYZVY = {
    manychat: "napsat klíčové slovo do komentářů pro bonus do zpráv – nadpis „Napiš *SLOVO*.\\nDo komentářů.“, text „Pošlu ti *ODMĚNA*.\\nRovnou do *zpráv*.“ (SLOVO a ODMĚNA přesně z pole manychat)",
    sledovat: "sledovat Deník hokeje (např. nadpis „Takových příběhů.\\n*Máme stovky*.“, text „Sleduj *@denik_hokeje*.\\nKaždý den jeden.“)",
    ulozit: "uložit si carousel (např. nadpis „Ulož si *to*.\\nAť to *máš po ruce*.“, text „Další příběh už *zítra*.\\nSleduj *@denik_hokeje*.“)",
    komentovat: "napsat názor do komentářů (nadpis = konkrétní otázka k tématu, na kterou jde odpovědět jménem nebo číslem, text „Napiš to do *komentářů*.\\nNejlepší odpověď *připneme*.“)",
  };
  const pravidloVyzvy = vyzva && VYZVY[vyzva]
    ? `\nPOSLEDNÍ SLIDE (navíc k těm ${pocet}) = JEDNA výzva: ${VYZVY[vyzva]}. Jen jedna prosba, s důvodem, žádné „lajkuj, sdílej a sleduj“. Předposlední slide = pointa příběhu.`
    : "";
  const b = $("#cAiNavrhni");
  b.disabled = true;
  b.textContent = "Píšu…";
  cAiZprava("AI píše texty slidů… (obvykle 5–15 s)");
  try {
    const r = await AI.gemini({
      system: `${SYSTEM_CAROUSEL}\nPOPISEK POD CAROUSEL:\n${AI.COPY}\n\n${window.DHManyChat?.PRAVIDLA_MC || ""}\n\n${AI.stylDoPromptu()}\n\n${AI.PRAVIDLA}\n- Dnešní datum: ${AI.dnes()}.`,
      zadani: `TÉMA A PODKLADY OD REDAKTORA:\n${zadani}\n\nVytvoř titulní slide a přesně ${pocet} dalších slidů${pravidloVyzvy ? " + 1 závěrečný slide s výzvou" : ""}.${pravidloVyzvy}`,
      schema: SCHEMA_CAROUSEL,
    });
    barvaNadpisu = tematickaBarva(r.barva_nadpisu) || BARVA_NADPISU;
    ukazBarvu();
    slidy = [
      novySlide({ typ: "titul", cerveny: r.cerveny || "", bily: r.bily || "", swipe: true, dotaz: r.titul_foto_dotaz || "",
        varianty: [{ cerveny: r.cerveny || "", bily: r.bily || "" }, ...(r.dalsi_obalky || [])].filter((v) => v.cerveny || v.bily).slice(0, 4) }),
      ...(r.slidy || []).slice(0, MAX_SLIDU - 1).map((x) => novySlide({ typ: "obsah", nadpis: x.nadpis || "", text: x.text || "", dotaz: x.foto_dotaz || "", rok: x.rok || "" })),
    ];
    vybrany = 0;
    const tagy = window.DHAI.cisteHashtagy(r.hashtagy);
    const zdrojeRadek = zdrojeNavrhu.length ? `ℹ️ Zdroj: ${zdrojeNavrhu.map((z) => z.titulek).join(", ")}` : "";
    const MC = window.DHManyChat;
    const mc = r.manychat?.slovo && MC ? MC.uloz({ ...r.manychat, tema: zadani.split(/\n/)[0].slice(0, 120) }, "carousel") : null;
    const popisek = mc ? MC.vlozVyzvu(r.popisek || "", mc) : (r.popisek || "");
    $("#cPopisek").value = [popisek, zdrojeRadek, tagy.join(" ")].map((x) => x.trim()).filter(Boolean).join("\n\n");
    if (mc) {
      let box = document.querySelector('.mc-misto[data-pro="cPopisek"]');
      if (!box) { box = document.createElement("div"); box.className = "mc-misto"; box.dataset.pro = "cPopisek"; const ta = $("#cPopisek"); (ta.nextElementSibling?.classList.contains("text-nastroje") ? ta.nextElementSibling : ta).insertAdjacentElement("afterend", box); }
      box.innerHTML = MC.boxHtml(mc);
    }
    prepocitejPopisek();
    AI.nabidniHooky("#cPopisek", [(r.popisek || "").split(/\n/)[0], ...(r.dalsi_hooky || [])]);
    vykresliSeznam();
    ulozKoncept();

    const overit = (r.k_overeni || []).filter(Boolean);
    const seznam = overit.length ? `<br><b>Před zveřejněním ověř:</b><ul>${overit.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>` : "";
    const pouzite = new Set();
    let nalezeno = 0;
    // Fotky souběžně (po 3), každá se ukáže hned, jak dorazí.
    let hotovo = 0;
    cAiZprava(`Texty hotové ✓ Můžeš je upravovat, fotky se doplňují… 0 / ${slidy.length}${seznam}`, "varovani");
    const sada = slidy;
    const fronta = sada.map((s, i) => i);
    const pracovnik = async () => {
      while (fronta.length) {
        const i = fronta.shift();
        const s = sada[i];
        const nalez = await AI.prvniFoto([s.dotaz, s.typ === "titul" ? r.cerveny : "", r.titul_foto_dotaz], pouzite);
        hotovo++;
        if (slidy !== sada) return; // mezitím vznikl nový návrh
        if (nalez && !pouzite.has(nalez.foto.url) && !s.img) {
          pouzite.add(nalez.foto.url);
          nastavWebFoto(i, nalez.img, nalez.foto);
          nalezeno++;
          vykresliSeznam();
        }
        cAiZprava(`Texty hotové ✓ Můžeš je upravovat, fotky se doplňují… ${hotovo} / ${sada.length}${seznam}`, "varovani");
      }
    };
    await Promise.all([pracovnik(), pracovnik(), pracovnik()]);
    if (slidy !== sada) return;
    aktualizujKredity();
    cAiZprava(`Hotovo ✓ Fotky: ${nalezeno} / ${slidy.length} (volně použitelné, autoři jsou v popisku). Texty i fotky teď uprav podle sebe – u každého slidu je <b>🔍 Najít fotku</b> a <b>📷 Vlastní fotka</b>.${seznam}`, overit.length ? "varovani" : "ok");
  } catch (e) {
    cAiZprava(esc(e.message), "chyba");
  } finally {
    b.disabled = false;
    b.textContent = "✨ Navrhnout carousel";
  }
}

// ------------------------------------------------------------------ start --

function init() {
  nactiKoncept();
  vykresliSeznam();
  prepocitejPopisek();

  const seznam = $("#slidy");
  seznam.addEventListener("input", (e) => {
    const karta = e.target.closest(".slide-karta");
    if (karta && e.target.dataset.barvaSlidu) { // živý náhled při tažení v barevníku
      const i = Number(karta.dataset.i);
      slidy[i].barvy = { ...prazdneBarvy(), ...(slidy[i].barvy || {}), [e.target.dataset.barvaSlidu]: e.target.value };
      vyber(i); vykresliSlide(i);
      return;
    }
    const k = e.target.dataset.k;
    if (!karta || !k) return;
    const i = Number(karta.dataset.i);
    slidy[i][k] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    vyber(i);
    if (k === "rok" && styl === "osa") vykresliVse(); else vykresliSlide(i);
    ulozKoncept();
  });
  seznam.addEventListener("change", (e) => {
    if (e.target.dataset.barvaSlidu) {
      nastavBarvuSlidu(Number(e.target.closest(".slide-karta").dataset.i), e.target.dataset.barvaSlidu, e.target.value);
      return;
    }
    if (e.target.dataset.akce !== "foto") return;
    const i = Number(e.target.closest(".slide-karta").dataset.i);
    nastavFoto(i, e.target.files[0]);
  });
  seznam.addEventListener("click", (e) => {
    const karta = e.target.closest(".slide-karta");
    if (!karta) return;
    const i = Number(karta.dataset.i);
    const akce = e.target.closest("button")?.dataset.akce;
    if (akce === "nahoru" && i > 1) { [slidy[i - 1], slidy[i]] = [slidy[i], slidy[i - 1]]; vybrany = i - 1; vykresliSeznam(); ulozKoncept(); }
    else if (akce === "dolu" && i < slidy.length - 1) { [slidy[i + 1], slidy[i]] = [slidy[i], slidy[i + 1]]; vybrany = i + 1; vykresliSeznam(); ulozKoncept(); }
    else if (akce === "smazat" && i > 0) {
      slidy.splice(i, 1);
      vybrany = Math.min(vybrany, slidy.length - 1);
      vykresliSeznam(); ulozKoncept();
    } else if (akce === "bezFota") { Object.assign(slidy[i], { img: null, kredit: "", url: "" }); vybrany = i; vykresliSeznam(); aktualizujKredity(); }
    else if (akce === "webFoto") najdiFotku(i);
    else if (akce === "kapatko") spustKapatko(i, e.target.closest("button").dataset.klic);
    else if (akce === "barvaReset") { const k = e.target.closest("button").dataset.klic; slidy[i].barvy = { ...slidy[i].barvy, [k]: null }; vykresliSeznam(); ulozKoncept(); }
    else if (akce === "varianta") { const v = slidy[i].varianty[Number(e.target.closest("button").dataset.j)]; Object.assign(slidy[i], { cerveny: v.cerveny, bily: v.bily }); vybrany = i; vykresliSeznam(); ulozKoncept(); }
    else if (akce === "uderneji") uderneji(i, e.target.closest("button"));
    else vyber(i);
  });

  $("#cPridat").addEventListener("click", () => {
    if (slidy.length >= MAX_SLIDU) return;
    slidy.push(novySlide({ typ: "obsah" }));
    vybrany = slidy.length - 1;
    vykresliSeznam();
    ulozKoncept();
    $(`#slidy .slide-karta[data-i="${vybrany}"] textarea`)?.focus();
  });
  $("#cReset").addEventListener("click", () => {
    if (!confirm("Smazat všechny slidy a začít znovu?")) return;
    window.DHKoncepty?.zapomen("carousel");
    slidy = [novySlide({ typ: "titul" }), novySlide({ typ: "obsah" })];
    vybrany = 0;
    $("#cPopisek").value = "";
    vykresliSeznam();
    prepocitejPopisek();
    ulozKoncept();
  });

  $("#cLogo").addEventListener("change", (e) => { logoRezim = e.target.value; vykresliVse(); ulozKoncept(); });
  $("#cStyl").value = styl;
  $("#cStyl").addEventListener("change", (e) => { styl = e.target.value; vykresliSeznam(); vykresliVse(); ulozKoncept(); });
  $("#cBarvyVzory").innerHTML = BARVY_NADPISU.map(([hex, nazev]) => `<button type="button" class="barva-vzor" data-barva="${hex}" title="${nazev}" style="background:${hex}"></button>`).join("");
  const nastavBarvu = (hex, upozornit) => {
    const ok = tematickaBarva(hex);
    if (!ok) { if (upozornit) alert("Tahle barva by splývala s červenou titulu nebo se žlutým textem – vyber jinou."); ukazBarvu(); return; }
    barvaNadpisu = ok;
    ukazBarvu(); vykresliVse(); ulozKoncept();
  };
  $("#cBarvyVzory").addEventListener("click", (e) => { const b = e.target.closest("[data-barva]"); if (b) nastavBarvu(b.dataset.barva); });
  $("#cBarvaNadpisu").addEventListener("change", (e) => nastavBarvu(e.target.value, true));
  ukazBarvu();
  $("#cZoom").addEventListener("input", (e) => {
    const s = slidy[vybrany];
    if (!s.img) return;
    s.pohled.zoom = Number(e.target.value);
    G.omezPohled(s.img, s.pohled, W, H);
    vykresliSlide(vybrany);
  });
  $("#cNahled").addEventListener("pointerdown", (e) => {
    if (!kapatko) return;
    e.stopPropagation(); e.preventDefault();
    const c = $("#cPlatno"), r = c.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * W), y = Math.round(((e.clientY - r.top) / r.height) * H);
    let hex = null;
    try { const d = c.getContext("2d").getImageData(x, y, 1, 1).data; hex = "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join(""); } catch { /* fotka bez CORS */ }
    const { i, klic } = kapatko;
    kapatko = null;
    $("#cNahled").classList.remove("kapatko");
    if (hex) nastavBarvuSlidu(i, klic, hex); else window.DHToast?.("Z této fotky nejde barvu nabrat – vyber ji v barevníku.", "chyba");
  }, true);
  G.tahani($("#cPlatno"), W, H, () => (slidy[vybrany].img ? slidy[vybrany] : null), () => vykresliSlide(vybrany));

  const cil = $("#cNahled");
  cil.addEventListener("dragover", (e) => { e.preventDefault(); cil.classList.add("drop"); });
  cil.addEventListener("dragleave", () => cil.classList.remove("drop"));
  cil.addEventListener("drop", (e) => { e.preventDefault(); cil.classList.remove("drop"); nastavFoto(vybrany, e.dataTransfer.files[0]); });

  $("#cAiNavrhni").addEventListener("click", () => navrhniCarousel());
  $("#cAiZadani").addEventListener("input", () => { zdrojeNavrhu = []; });
  $("#cAiZadani").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) navrhniCarousel(); });
  $("#cPopisekZeSlidu").addEventListener("click", vytvorPopisek);
  $("#cPopisek").addEventListener("input", () => { prepocitejPopisek(); ulozKoncept(); });
  $("#cKopiruj").addEventListener("click", async () => {
    const text = $("#cPopisek").value;
    try { await navigator.clipboard.writeText(text); } catch { $("#cPopisek").select(); document.execCommand("copy"); }
    const b = $("#cKopiruj");
    b.textContent = "Zkopírováno ✓";
    setTimeout(() => { b.textContent = "Kopírovat text"; }, 1600);
  });
  $("#cStahniVse").addEventListener("click", stahniVse);
  $("#cStahniJeden").addEventListener("click", () => { vykresliSlide(vybrany); G.stahniPlatno(slidy[vybrany].platno, nazevSouboru(vybrany)); });
  if (G.lzeSdilet()) {
    $("#cSdilej").hidden = false;
    $("#cSdilej").addEventListener("click", () => { vykresliVse(); G.sdilej(slidy.map((s) => s.platno), slidy.map((_, i) => nazevSouboru(i))); });
  }

  if (document.fonts) {
    Promise.all([
      document.fonts.load(`900 120px Montserrat`),
      document.fonts.load(`700 80px "Roboto Condensed"`),
      document.fonts.load(`italic 700 40px "Roboto Condensed"`),
    ]).then(vykresliVse).catch(() => {});
  }
}

init();
})();
