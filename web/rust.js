// Růst: přehled, banka námětů se skóre, radar konkurence, kalendář, výsledky, krátká videa a data z YouTube.
// Náměty jsou položky Plánu publikace (formát YouTube) a zůstávají jen v tomhle prohlížeči.
// Veřejná data z YouTube stahuje jednou denně GitHub (yt-data.yml) do větve data-youtube.
(() => {
"use strict";

const J = window.DHRustJadro;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cislo = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString("cs-CZ") : "chybí");
const krat = (n) => `${n.toLocaleString("cs-CZ", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}×`;
const den = (d) => (d ? new Date(d).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" }) : "bez data");
function toast(t, druh) {
  const d = $("#rustDialog"), z = d?.open && $("#rsZprava"); if (!z) return window.DHToast?.(t, druh);
  z.innerHTML = t; z.className = `zprava ${druh || "ok"}`; z.hidden = false;
}
const Z = () => window.DHReelsZabery;
const bezpecnyObr = (u) => (/^https:\/\/[\w.-]+\.(ytimg|ggpht)\.com\//.test(u || "") ? u : "");

const KLIC = "dhpf_rust";
let nast = nactiNastaveni();
let pohled = "prehled", filtr = "napad", yt = { stav: "nic", videa: [], kanaly: [], snimky: [], cas: null, chyba: "" }, f = null, hotove = null;
let zalozka = "namet", rozepsany = null, kalOd = null; const radarF = { kanal: "cizi", dni: 365, vic: 20 };

function nactiNastaveni() {
  let v = {}; try { v = JSON.parse(localStorage.getItem(KLIC)) || {}; } catch { /* poškozené nastavení = výchozí */ }
  return { ...v, vahy: J.platneVahy(v.vahy) ? v.vahy : J.vychoziVahy(), mereni: v.mereni || {}, prispevky: Array.isArray(v.prispevky) ? v.prispevky : [] };
}
function ulozNastaveni() { try { localStorage.setItem(KLIC, JSON.stringify(nast)); return true; } catch { toast("Nastavení se nepodařilo uložit (plné úložiště prohlížeče?).", "chyba"); return false; } }

// --------------------------------------------------------- data z YouTube --
async function nactiData(znovu = false) {
  if (yt.stav === "nacitam" || (yt.stav === "ok" && !znovu)) return;
  yt = { ...yt, stav: "nacitam", chyba: "" }; vykresli();
  try {
    const zaklad = `https://raw.githubusercontent.com/${Z().ghRepo()}/data-youtube/youtube/`;
    const stahni = async (s) => { const r = await fetch(zaklad + s, { cache: "no-cache" }); if (r.status === 404) return null; if (!r.ok) throw new Error(`GitHub vrátil ${r.status}`); return r.json(); };
    const [v, k] = await Promise.all([stahni("videa.json"), stahni("kanaly.json")]);
    // denní snímky vlastního kanálu po měsících zpátky, dokud existují (stačí na rok zpětného srovnání)
    const snimky = []; const m = new Date(v?.aktualizovano || Date.now());
    if (v) for (let i = 0; i < 14; i++) { const s = await stahni(`snimky/${m.toISOString().slice(0, 7)}.json`); if (!s) break; snimky.push(...s); m.setUTCDate(0); }
    yt = { stav: v ? "ok" : "prazdno", videa: v?.videa || [], kanaly: k || [], snimky, cas: v?.aktualizovano || null, chyba: "" };
  } catch (e) { yt = { ...yt, stav: yt.videa.length ? "ok" : "chyba", chyba: `Data z YouTube se nepodařilo načíst (${e.message}).` }; }
  vykresli(); obnovDialog();
}
const mujKanal = () => yt.kanaly.find((k) => k.moje)?.id;
const moje = () => yt.videa.filter((v) => v.kanal === mujKanal());
const mediany = () => Object.fromEntries(yt.kanaly.filter((k) => k.id).map((k) => [k.id, J.medianKanalu(yt.videa, k.id)]));
const nazevKanalu = (id) => yt.kanaly.find((k) => k.id === id)?.nazev || "neznámý kanál";
function bezDat() {
  if (yt.stav === "nacitam" || yt.stav === "nic") return "Načítám data z YouTube.";
  if (yt.stav === "chyba") return yt.chyba;
  return "Data z YouTube ještě nejsou stažená. Postup najdeš v záložce Nastavení.";
}

// ------------------------------------------------------------ banka námětů --
const jeNamet = (p) => p.format === "youtube" && !/^Komunitní příspěvek:/.test(p.nazev || "");
const namety = () => (window.DHPlan?.polozky() || []).filter(jeNamet);
const doporovnani = (p) => ({ titulek: p.nazev, hrac: p.rust?.hrac, klub: p.rust?.klub, rok: p.rust?.rok, datum: p.datum, poznamky: p.zadani });

const polozka = (id) => window.DHPlan.polozky().find((x) => x.id === id);
// Volá Plán publikace, když někdo mění stav přímo tam. stavPlanu: napad | rozpracovano | hotovo | publikovano
function smiDal(p, stavPlanu = "rozpracovano") {
  if (!jeNamet(p)) return true;
  const g = J.smiDoStavu(p.rust, J.stavVidea(p), J.stavVidea({ stav: stavPlanu }), nast.vahy);
  if (!g.ok) { if (!polozka(p.id)) toast(`${esc(g.proc)} Doplníš to v sekci <b>Růst</b>.`, "varovani"); else setTimeout(() => { window.DHShell?.jdi("rust"); otevri(p.id, {}, g.zalozka); toast(esc(g.proc), "varovani"); }, 0); }
  return g.ok;
}
const planStav = (id) => J.STAVY[J.poradi(id)].plan;
const nazevStavu = (id) => J.STAVY[J.poradi(id)].nazev;
// Změna stavu ze seznamu nebo kalendáře. Když chybí podmínka, otevře přesně to místo, kde se doplní.
function zmenStav(id, cil) {
  const p = polozka(id), g = J.smiDoStavu(p.rust, J.stavVidea(p), cil, nast.vahy);
  if (!g.ok) { vykresli(); otevri(id, {}, g.zalozka); toast(esc(g.proc), "varovani"); return; }
  window.DHPlan.zmen(id, { stav: planStav(cil), rust: { ...p.rust, stav: cil } }); toast(`Stav: ${nazevStavu(cil)}.`);
}

function radekNametu(p) {
  const s = J.skore(p.rust?.body, nast.vahy), nic = s.chybi.length === J.KRITERIA.length, vym = p.rust?.vymena;
  const st = J.stavVidea(p), podobne = !vym && !p.rust?.vim && st === "namet" && yt.stav === "ok" && J.najdiDuplicity(doporovnani(p), moje()).some((d) => d.sila === "shoda");
  const info = [st !== "namet" ? nazevStavu(st).toLowerCase() : "", podobne ? "podobné video už na kanálu máš" : "", vym ? "výměna titulku a náhledu" : p.rust?.hrac, p.datum ? `termín ${den(`${p.datum}T12:00`)}` : "bez termínu", !vym && !nic && s.chybi.length ? `nehodnoceno ${s.chybi.length} z ${J.KRITERIA.length}` : "", !vym && p.rust?.duvod && s.celkem < J.HRANICE ? "výjimka s důvodem" : ""].filter(Boolean);
  return `<div class="rs-radek"><div class="rs-body ${vym || nic || s.celkem < J.HRANICE ? "malo" : ""}">${vym || nic ? "–" : s.celkem}<small>${vym ? "" : nic ? "bez skóre" : "ze 100"}</small></div>
    <div><b>${esc(p.nazev || "Bez názvu")}</b><small>${esc(info.join(" · "))}</small></div>
    <div class="rs-akce radek"><button type="button" class="btn small ghost" data-rs-otevri="${esc(p.id)}">Otevřít</button>${p.stav === "napad" ? `<button type="button" class="btn small" data-rs-vyroba="${esc(p.id)}">Do výroby</button>` : ""}</div></div>`;
}
const FILTRY = { napad: "Náměty", vyroba: "Ve výrobě", publikovano: "Vydané" };
const patri = (p) => (filtr === "vyroba" ? ["rozpracovano", "hotovo"].includes(p.stav) : p.stav === filtr);
function htmlNamety() {
  const v = namety().filter(patri).sort((a, b) => J.skore(b.rust?.body, nast.vahy).celkem - J.skore(a.rust?.body, nast.vahy).celkem || (b.vytvoreno || 0) - (a.vytvoreno || 0));
  return `${rozepsany ? '<div class="zprava varovani radek" style="margin:0"><span style="flex:1">Máš rozepsaný námět, který není uložený.</span><button type="button" class="btn small" data-rs-zpet>Pokračovat</button><button type="button" class="btn small ghost" data-rs-zahodit>Zahodit</button></div>' : ""}
  <div class="card"><div class="rs-hlava"><h2>Banka námětů</h2><div class="radek"><select id="rsFiltr" aria-label="Které náměty ukázat">${Object.entries(FILTRY).map(([k, n]) => `<option value="${k}"${k === filtr ? " selected" : ""}>${n} (${namety().filter((p) => { const z = filtr; filtr = k; const r = patri(p); filtr = z; return r; }).length})</option>`).join("")}</select><button type="button" class="btn small" data-rs-novy>Nový námět</button></div></div>
    ${v.length ? v.map(radekNametu).join("") : `<p class="muted">${filtr === "napad" ? "Zatím tu není žádný námět. Založ první a appka ho hned porovná s tvými videi." : "Nic tu není."}</p>`}</div>`;
}

// ------------------------------------------------------- videa a duplicity --
function videoHtml(v, { duvody, nas, akce = "" } = {}) {
  const u = bezpecnyObr(v.nahled);
  return `<div class="rs-video">${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : '<span class="rs-bez"></span>'}<div><a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener">${esc(v.titulek)}</a>
    <small>${den(v.datum)} · ${J.cas(v.delka)} · ${cislo(v.zhlednuti)} zhlédnutí${nas ? ` · ${krat(nas)} medián` : ""}</small>${duvody ? `<small>${esc(duvody.join(" · "))}</small>` : ""}${akce}</div></div>`;
}
const akceVymena = (v, s) => `<div class="radek"><button type="button" class="btn small${s === "shoda" ? "" : " ghost"}" data-rs-vymena="${esc(v.id)}">Vyměnit titulek a náhled</button></div>`;
function htmlShody(shody, prazdne) {
  if (yt.stav !== "ok") return `<p class="muted">${esc(bezDat())} Bez nich duplicity zkontrolovat nejde.</p>`;
  if (!mujKanal() || !moje().length) return '<p class="muted">V datech chybí tvoje videa, duplicity zkontrolovat nejde.</p>';
  if (!shody.length) return `<p class="muted">${prazdne}</p>`;
  const skup = (s, nadpis) => { const x = shody.filter((d) => d.sila === s); return x.length ? `<div class="${s === "shoda" ? "rs-upoz" : ""}"><p><b>${nadpis}</b></p>${x.slice(0, 6).map((d) => videoHtml(d.video, { duvody: d.duvody, akce: akceVymena(d.video, s) })).join("")}${x.length > 6 ? `<p class="muted">A dalších ${x.length - 6}.</p>` : ""}</div>` : ""; };
  return skup("shoda", "Tohle už na kanálu máš") + skup("mozna", "Možná podobné, zkontroluj");
}
function htmlDuplicity() {
  const h = hotove || {};
  return `<div class="card"><h2>Kontrola hotového videa</h2><p class="muted">Než video nahraješ, porovnám ho s ${yt.stav === "ok" ? `${moje().length} dlouhými videi` : "dlouhými videi"} na tvém kanálu podle jména, klubu, tématu a délky na sekundu.</p>
    <form id="rsHotove" style="display:grid;gap:14px"><label>Titulek<input id="rsHTit" value="${esc(h.titulek)}" required></label>
      <div class="dva"><label>Hráč nebo hráči<input id="rsHHrac" value="${esc(h.hrac)}" placeholder="např. Petr Nedvěd"></label><label>Délka (minuty:sekundy)<input id="rsHDelka" value="${h.delka ? J.cas(h.delka) : esc(h.delkaText)}" placeholder="12:34" inputmode="text"></label></div>
      <div class="radek"><button class="btn">Porovnat</button><label class="btn ghost">Přečíst délku ze souboru<input type="file" id="rsHSoubor" accept="video/*"></label></div><p class="muted" style="margin:0;font-size:13px">Soubor se nikam nenahrává, appka z něj přečte jen délku.</p></form>
    <div id="rsHVysledek" aria-live="polite">${hotove?.porovnat ? htmlShody(J.najdiDuplicity(hotove, moje()), "Žádné podobné video na kanálu jsem nenašel.") : ""}</div></div>`;
}
function zalozVymenu(id) {
  const v = yt.videa.find((x) => x.id === id); if (!v) return;
  const uz = namety().find((p) => p.rust?.vymena === id && p.stav !== "publikovano");
  const data = { nazev: v.titulek, rust: { vymena: id, puvodni: { titulek: v.titulek, zhlednuti: v.zhlednuti, cas: yt.cas } } };
  // rozepsaný nový námět se změní na výměnu; už uložený námět zůstane beze změny
  const p = uz || window.DHPlan.pridej({ ...data, format: "youtube", zadani: f && !f.id ? f.poznamky : "" }); if (f) f.zmena = false;
  hotove = null; pohled = "namety"; filtr = uz ? (["rozpracovano", "hotovo"].includes(uz.stav) ? "vyroba" : "napad") : "napad";
  vykresli(); otevri(p.id); toast(uz ? "Výměna u tohohle videa už je založená." : "Místo nového videa je v bance výměna titulku a náhledu.");
}

// ------------------------------------------------------------- okno videa --
const ZALOZKY = { namet: "Námět", nahled: "Titulek a náhled", fakta: "Fakta", kratka: "Krátká videa" };
const troj = (a, v = "") => [0, 1, 2].map((i) => a?.[i] ?? v);
const prazdnaDilna = (d = {}) => ({ delka: "", vybrT: null, vybrN: null, ...d, tituly: troj(d.tituly), texty: troj(d.texty), nahledy: troj(d.nahledy, null), kontrola: { ...(d.kontrola || {}) } });
const prazdnaKarta = () => ({ zapletka: "", zvrat: "", pointa: "", veta: "" });
const kopie = (x) => JSON.parse(JSON.stringify(x));
function otevri(id = null, vychozi = {}, zal = "namet") {
  const p = id ? polozka(id) : null, r = p?.rust || {};
  f = { id: p?.id || null, titulek: p?.nazev || "", hrac: r.hrac || "", klub: r.klub || "", rok: r.rok || "", datum: p?.datum || "", poznamky: p?.zadani || "", body: { ...(r.body || {}) }, duvod: r.duvod || "", vymena: r.vymena || null, puvodni: r.puvodni, vim: !!r.vim, stav: p ? J.stavVidea(p) : "namet",
    inspirace: r.inspirace, pokracovani: r.pokracovani, dilna: prazdnaDilna(kopie(r.dilna || {})), fakta: { zadne: false, tvrzeni: [], ...kopie(r.fakta || {}) }, karty: kopie(r.karty || []), ...vychozi };
  while (f.karty.length < 5) f.karty.push(prazdnaKarta());
  ukazOkno(zal);
}
function ukazOkno(zal) { zalozka = zal; vykresliDialog(); const d = $("#rustDialog"); if (!d.open) d.showModal(); d.scrollTop = 0; }
const shodyF = () => (f.vymena ? [] : J.najdiDuplicity(f, moje()));
const odkazVidea = (id) => `https://www.youtube.com/watch?v=${esc(id)}`;
function htmlNapoveda(k) {
  const n = J.napoveda(k.id, f, { videa: yt.stav === "ok" ? yt.videa : [], mediany: mediany() }), max = nast.vahy[k.id];
  return `${esc(n.text)}${n.videa ? ` ${n.videa.map((x) => `<a href="${odkazVidea(x.video.id)}" target="_blank" rel="noopener">${esc(x.video.titulek)}</a> (${esc(nazevKanalu(x.video.kanal))}, ${krat(x.nasobek)})`).join(", ")}.` : ""}${n.podil !== null ? ` <button type="button" class="rs-pouzit" data-rs-navrh="${k.id}" data-podil="${n.podil}">Dát ${Math.round(n.podil * max)} b.</button>` : ""}`;
}
const pridatZadani = (co) => `<div class="radek"><button type="button" class="btn small ghost" data-rs-kopir="${co}">Zkopírovat zadání pro Clauda</button>${window.DHAI?.maKlic() ? `<button type="button" class="btn small ghost" data-rs-ai="${co}">Navrhnout s AI v appce</button>` : ""}</div>
  <details><summary>Vložit odpověď od Clauda</summary><textarea id="rsOdpoved" rows="4" placeholder="Vlož celou odpověď" aria-label="Odpověď od Clauda" style="margin:8px 0"></textarea><button type="button" class="btn small" data-rs-vloz="${co}">Vyplnit z odpovědi</button></details>`;

function htmlOknoNamet() {
  const v = f.vymena && yt.videa.find((x) => x.id === f.vymena);
  return `${f.vymena ? `${v ? videoHtml(v) : `<p>Původní video: <a href="${odkazVidea(f.vymena)}" target="_blank" rel="noopener">${esc(f.puvodni?.titulek || f.vymena)}</a></p>`}<div class="radek"><a class="btn small ghost" href="https://studio.youtube.com/video/${esc(f.vymena)}/edit" target="_blank" rel="noopener">Otevřít v YouTube Studiu</a></div>` : ""}
    ${f.inspirace ? `<p class="muted" style="margin:0">Inspirace: <a href="${odkazVidea(f.inspirace.id)}" target="_blank" rel="noopener">video kanálu ${esc(f.inspirace.kanal)}</a>${f.inspirace.nasobek ? `, ${krat(f.inspirace.nasobek)} medián` : ""}. Napiš vlastní titulek a vlastní úhel.</p>` : ""}
    <label>Pracovní titulek<input data-rs-p="titulek" value="${esc(f.titulek)}" placeholder="např. Útěk Petra Nedvěda v 17 letech"></label>
    <div class="dva"><label>Hráč<input data-rs-p="hrac" value="${esc(f.hrac)}" placeholder="jméno a příjmení"></label><label>Klub<input data-rs-p="klub" value="${esc(f.klub)}" placeholder="nepovinné"></label></div>
    <div class="dva">${f.vymena ? "" : `<label>Rok události<input data-rs-p="rok" value="${esc(f.rok)}" inputmode="numeric" maxlength="4" placeholder="např. 1989"></label>`}<label>Termín vydání<input type="date" data-rs-p="datum" value="${esc(f.datum)}"></label></div>
    <label>Poznámky a ověřená fakta<textarea data-rs-p="poznamky" rows="3">${esc(f.poznamky)}</textarea></label>
    ${f.vymena ? "" : `<div><h3>Podobná videa na kanálu</h3><div id="rsShody" aria-live="polite"></div></div>
      <div><h3>Skóre</h3>${J.KRITERIA.map((k) => { const max = nast.vahy[k.id], p = f.body[k.id], b = p == null ? "" : Math.round(p * max); return `<div class="rs-krit"><label class="rs-nazev" for="rsB_${k.id}">${k.nazev}</label><input type="range" min="0" max="${max}" value="${b || 0}" data-rs-b="${k.id}" aria-label="${k.nazev}, body posuvníkem"><input type="number" id="rsB_${k.id}" min="0" max="${max}" value="${b}" placeholder="0–${max}" data-rs-b="${k.id}"><p data-rs-nap="${k.id}"></p></div>`; }).join("")}</div>
      <label id="rsDuvodObal">Proč to točit i pod ${J.HRANICE} bodů<textarea data-rs-p="duvod" rows="2" placeholder="aspoň ${J.MIN_DUVOD} znaků">${esc(f.duvod)}</textarea></label>`}`;
}

// -- titulek a náhled
const obrazky = new Map(); // id → adresa obrázku v paměti prohlížeče
async function doplnObrazky() {
  for (const id of f?.dilna.nahledy || []) if (id && !obrazky.has(id)) { try { obrazky.set(id, URL.createObjectURL(await window.DHYtUloziste.obrazekBlob(id))); } catch { obrazky.set(id, ""); } }
  $$("#rustForm [data-rs-img]").forEach((el) => { const id = f?.dilna.nahledy[+el.dataset.rsImg], u = id && obrazky.get(id); $("img", el)?.remove(); $("em", el).textContent = !id ? "Náhled chybí" : u ? "" : "Obrázek v tomhle prohlížeči není"; if (u) { const i = new Image(); i.src = u; i.alt = `Náhled ${+el.dataset.rsImg + 1}`; el.prepend(i); } });
}
async function ulozNahled(i, soubor) {
  let b; try { b = await createImageBitmap(soubor); } catch { return toast("Tenhle obrázek nejde otevřít, zkus JPG nebo PNG.", "chyba"); }
  const c = document.createElement("canvas"); c.width = 1280; c.height = 720; const m = Math.max(1280 / b.width, 720 / b.height), x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(b, (1280 - b.width * m) / 2, (720 - b.height * m) / 2, b.width * m, b.height * m);
  const orez = Math.abs(b.width / b.height - 16 / 9) > 0.02;
  try { nastavNahled(i, await window.DHYtUloziste.ulozObrazek(await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92)), { ucel: "rust-nahled" })); } catch (e) { return toast(esc(e.message), "chyba"); }
  if (orez) toast("Obrázek není v poměru 16 : 9, okraje jsou oříznuté.", "varovani");
}
// Nový náhled ruší dřívější odškrtnutí obličeje a slov, protože platilo pro jiný obrázek.
function nastavNahled(i, id) { f.dilna.nahledy[i] = id; if (f.dilna.vybrN === null) f.dilna.vybrN = i; if (f.dilna.vybrN === i) zrusKontrolu("n"); f.zmena = true; vykresliDialog(); }
function zrusKontrolu(co) { const k = f.dilna.kontrola; if (co === "n") { delete k.oblicej; delete k.slova; } else delete k.otazka; delete k.slib; }
function htmlOknoNahled() {
  const d = f.dilna, cas = J.sekundy(d.delka) !== null ? d.delka : "?:??";
  return `<label style="max-width:220px">Délka videa (minuty:sekundy)<input data-rs-d="delka" value="${esc(d.delka)}" placeholder="např. 12:34"></label>
    <div class="rs-dilna">${[0, 1, 2].map((i) => `<div class="rs-var"><div class="rs-nahl" data-rs-img="${i}"><em></em><span data-rs-cas>${esc(cas)}</span></div>
      <div class="radek"><label class="btn small ghost">Nahrát náhled<input type="file" accept="image/*" data-rs-nahled="${i}"></label><button type="button" class="btn small ghost" data-rs-tf="${i}">Z Thumbnail Factory</button></div>
      <label class="check"><input type="radio" name="rsVybrN" data-rs-vyber="vybrN" value="${i}"${d.vybrN === i ? " checked" : ""}> Použít tenhle náhled</label>
      <label>Text na náhledu<input data-rs-d="texty" data-i="${i}" value="${esc(d.texty[i])}" placeholder="nejvýš 4 slova"></label>
      <label>Titulek ${i + 1}<textarea data-rs-d="tituly" data-i="${i}" rows="2" maxlength="100">${esc(d.tituly[i])}</textarea></label>
      <label class="check"><input type="radio" name="rsVybrT" data-rs-vyber="vybrT" value="${i}"${d.vybrT === i ? " checked" : ""}> Použít tenhle titulek</label>
      <div class="rs-maly" aria-label="Malá velikost 168 px"><div class="rs-nahl" data-rs-img="${i}"><em></em><span data-rs-cas>${esc(cas)}</span></div><b data-rs-maly="${i}">${esc(d.tituly[i] || "Titulek chybí")}</b></div></div>`).join("")}</div>
    <div id="rsTFVyber"></div>${pridatZadani("tituly")}
    <div><h3>Povinná kontrola</h3><p class="muted" style="margin:0 0 8px">Platí pro vybraný titulek a náhled. Bez ní video nepůjde naplánovat ani označit jako vydané.</p>${J.KONTROLA.map((k) => `<label class="check" style="padding:6px 0"><input type="checkbox" data-rs-kontrola="${k.id}"${d.kontrola[k.id] ? " checked" : ""}> ${k.nazev}</label>`).join("")}<p id="rsDilnaStav" class="muted" style="margin:8px 0 0"></p></div>`;
}

// -- fakta
function htmlOknoFakta() {
  const t = f.fakta.tvrzeni, tema = J.citliveTema(`${f.titulek} ${f.poznamky} ${f.dilna.tituly.join(" ")}`);
  return `<p style="margin:0">Každé tvrzení o dluzích, drogách, zdraví a trestných činech potřebuje dva různé zdroje. Dva odkazy na stejný web se počítají jako jeden.</p>
    ${tema.length && !t.length ? `<p class="zprava varovani" style="margin:0">V textu vidím: ${esc(tema.join(", "))}. Nejspíš tu nějaké tvrzení zapsat patří.</p>` : ""}
    ${t.map((x, i) => `<fieldset class="rs-pole"><legend>Tvrzení ${i + 1}${J.ruzneZdroje(x.zdroje) >= 2 ? ", dva zdroje má" : ", chybí zdroj"}</legend><label>Co ve videu zazní<textarea rows="2" data-rs-t="text" data-i="${i}">${esc(x.text)}</textarea></label><label>Druh<select data-rs-t="typ" data-i="${i}">${Object.entries(J.CITLIVA).map(([k, n]) => `<option value="${k}"${k === x.typ ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      ${[0, 1].map((z) => `<label>Zdroj ${z + 1}<input data-rs-t="zdroj" data-i="${i}" data-z="${z}" value="${esc(x.zdroje?.[z])}" placeholder="odkaz, nebo kniha a strana"></label>`).join("")}<button type="button" class="btn small ghost" data-rs-tsmaz="${i}">Odebrat tvrzení</button></fieldset>`).join("")}
    <div class="radek"><button type="button" class="btn small" data-rs-tnove>Přidat tvrzení</button></div>
    ${t.length ? "" : `<label class="check"><input type="checkbox" id="rsZadne"${f.fakta.zadne ? " checked" : ""}> Ve videu žádné takové tvrzení není</label>`}`;
}

// -- krátká videa
const POLE_KARTY = { zapletka: "Zápletka", zvrat: "Zvrat", pointa: "Pointa", veta: "První věta se jménem hráče" };
const vadyKarty = (k) => { const x = J.prazdneFraze(Object.values(k).join(" ")), o = []; if (x.length) o.push(`Vynech prázdné fráze: ${x.map((y) => `„${y}“`).join(", ")}.`); if (k.veta.trim() && f.hrac.trim() && !J.jmenoVeVete(f.hrac, k.veta)) o.push(`V první větě chybí jméno: ${f.hrac}.`); if (k.veta.trim() && !f.hrac.trim()) o.push("Doplň hráče v záložce Námět, ať můžu jméno zkontrolovat."); return o; };
const hotovaKarta = (k) => Object.keys(POLE_KARTY).every((x) => String(k?.[x] || "").trim());
function htmlOknoKratka() {
  return `<p style="margin:0">Pět krátkých videí pro Shorts, TikTok a Reels. Každé má mít vlastní zápletku, ne jen pozvánku na dlouhé video.</p>${pridatZadani("karty")}
    <div class="rs-karty">${f.karty.map((k, i) => `<fieldset class="rs-pole"><legend>Video ${i + 1}</legend>${Object.entries(POLE_KARTY).map(([p, n]) => `<label>${n}<textarea rows="2" data-rs-k="${p}" data-i="${i}">${esc(k[p])}</textarea></label>`).join("")}<p class="rs-vady" data-rs-vady="${i}"></p></fieldset>`).join("")}</div>`;
}

const zadaniSpolecne = () => `Námět: ${f.titulek}\nHráč: ${f.hrac || "neuveden"}\nKlub: ${f.klub || "neuveden"}\nPoznámky a ověřená fakta:\n${f.poznamky || "(žádné)"}`;
const RETEZEC = { type: "string" };
const NAVRHY = {
  tituly: { schema: { type: "object", properties: { tituly: { type: "array", items: RETEZEC }, texty: { type: "array", items: RETEZEC } }, required: ["tituly", "texty"] },
    zadani: () => `Jsi editor hokejového YouTube kanálu Deník Hokeje. Napiš tři různé české titulky a ke každému krátký text na náhled.\n\n${zadaniSpolecne()}\n\nPravidla:\n- Použij jen fakta z poznámek. Nic si nevymýšlej, chybějící číslo nedoplňuj.\n- Titulek budí jednu konkrétní otázku, obsahuje jméno hráče, má do 60 znaků a video ho musí splnit.\n- Text na náhled má nejvýš 4 slova a neopakuje titulek.\n- Neopisuj titulky jiných kanálů.\n\nOdpověz jen tímhle JSON:\n{"tituly":["","",""],"texty":["","",""]}`,
    pouzij(j) { const t = (j.tituly || []).map(String).slice(0, 3); if (!t.length) throw new Error("V odpovědi nejsou titulky."); f.dilna.tituly = troj(t); f.dilna.texty = troj((j.texty || []).map(String)); f.dilna.vybrT = null; f.dilna.kontrola = {}; } },
  karty: { schema: { type: "object", properties: { karty: { type: "array", items: { type: "object", properties: Object.fromEntries(Object.keys(POLE_KARTY).map((k) => [k, RETEZEC])), required: Object.keys(POLE_KARTY) } } }, required: ["karty"] },
    zadani: () => `Jsi scenárista krátkých videí hokejového kanálu Deník Hokeje. Z jednoho dlouhého videa připrav 5 samostatných krátkých videí pro Shorts, TikTok a Reels.\n\n${zadaniSpolecne()}\n\nPravidla:\n- Použij jen fakta z poznámek. Nic si nevymýšlej. Když na pět videí fakta nestačí, nech pole prázdná.\n- Každé video má jinou zápletku, zvrat a pointu a dává smysl samo o sobě.\n- První věta obsahuje jméno hráče a rovnou začíná příběh.\n- Nepoužívej fráze „už zítra“, „nové video“, „tohle musíš vidět“ ani „odkaz v biu“.\n\nOdpověz jen tímhle JSON:\n{"karty":[{"zapletka":"","zvrat":"","pointa":"","veta":""}]}`,
    pouzij(j) { const k = (j.karty || []).slice(0, 5); if (!k.length) throw new Error("V odpovědi nejsou karty."); f.karty = [0, 1, 2, 3, 4].map((i) => Object.fromEntries(Object.keys(POLE_KARTY).map((x) => [x, String(k[i]?.[x] || "")]))); } },
};
const maObsah = (co) => (co === "tituly" ? [...f.dilna.tituly, ...f.dilna.texty].some((x) => x.trim()) : f.karty.some((k) => Object.values(k).some((x) => x.trim())));
function vyplnNavrh(co, j) { if (maObsah(co) && !confirm("Přepsat to, co už je vyplněné?")) return; NAVRHY[co].pouzij(j); f.zmena = true; vykresliDialog(); toast("Vyplněno. Zkontroluj každé tvrzení."); }

const OBSAH = { namet: htmlOknoNamet, nahled: htmlOknoNahled, fakta: htmlOknoFakta, kratka: htmlOknoKratka };
function vykresliDialog() {
  const dalsi = J.STAVY[J.poradi(f.stav) + 1];
  $("#rustDialog").classList.toggle("siroky", zalozka === "nahled" || zalozka === "kratka");
  $("#rustForm").innerHTML = `<div class="dlg-hlava"><span>${f.vymena ? "Výměna titulku a náhledu" : f.id ? "Video" : "Nový námět"}</span><button type="button" class="dlg-zavrit" data-zavrit aria-label="Zavřít">×</button></div>
    <nav class="rs-menu" aria-label="Části videa">${Object.entries(ZALOZKY).filter(([k]) => !(f.vymena && k === "kratka")).map(([k, n]) => `<button type="button" class="${k === zalozka ? "on" : ""}" data-rs-zal="${k}"${k === zalozka ? ' aria-current="page"' : ""}>${n}</button>`).join("")}</nav>
    ${OBSAH[zalozka]()}
    <div class="rs-soucet"><p id="rsZprava" role="status" hidden></p><strong id="rsSoucet"></strong>${f.id ? '<button type="button" class="btn small ghost" data-rs-smaz>Smazat</button>' : ""}<button type="button" class="btn small ghost" data-rs-uloz="">Uložit</button>${dalsi ? `<button type="button" class="btn small" data-rs-uloz="${dalsi.id}">${f.stav === "namet" ? "Do výroby" : `Dál: ${dalsi.nazev}`}</button>` : ""}</div>`;
  obnovDialog(); if (zalozka === "nahled") doplnObrazky();
}
// Přepočítá jen výsledky, aby se psaní v polích nepřerušilo.
function obnovDialog() {
  if (!f || !$("#rsSoucet")) return;
  const s = J.skore(f.body, nast.vahy);
  $("#rsSoucet").innerHTML = `${f.vymena ? "" : `${s.celkem} <small>ze 100${s.chybi.length ? `, nehodnoceno ${s.chybi.length} z ${J.KRITERIA.length}` : ""}</small> `}<small>Stav: ${nazevStavu(f.stav).toLowerCase()}</small>`;
  if (zalozka === "namet" && !f.vymena) {
    const sh = yt.stav === "ok" ? shodyF() : [], silna = sh.some((d) => d.sila === "shoda"), psal = f.titulek.trim() || f.hrac.trim();
    $("#rsShody").innerHTML = `${psal ? htmlShody(sh, "Žádné podobné video na kanálu jsem nenašel.") : '<p class="muted">Napiš titulek nebo hráče a hned to porovnám.</p>'}${silna ? `<label class="check" style="margin-top:8px"><input type="checkbox" id="rsVim"${f.vim ? " checked" : ""}> Vím o tom a chci natočit nové video</label>` : ""}`;
    for (const k of J.KRITERIA) $(`[data-rs-nap="${k.id}"]`).innerHTML = htmlNapoveda(k);
    $("#rsDuvodObal").hidden = s.celkem >= J.HRANICE;
  } else if (zalozka === "nahled") {
    const d = J.stavDilny(f.dilna), cas = J.sekundy(f.dilna.delka) !== null ? f.dilna.delka : "?:??";
    $$("[data-rs-cas]").forEach((x) => { x.textContent = cas; }); $$("[data-rs-maly]").forEach((x) => { x.textContent = f.dilna.tituly[+x.dataset.rsMaly] || "Titulek chybí"; });
    $$("[data-rs-kontrola]").forEach((x) => { x.checked = !!f.dilna.kontrola[x.dataset.rsKontrola]; });
    $("#rsDilnaStav").textContent = !d.vybrano ? `Vyber ${[!d.titulek && "titulek", !d.nahled && "náhled"].filter(Boolean).join(" a ")}.` : d.slov > J.MAX_SLOV ? `Na vybraném náhledu je ${d.slov} slov, zkrať ho na ${J.MAX_SLOV}.` : d.splneno ? "Kontrola je splněná." : `Zbývá: ${d.chybi.join("; ")}.`;
  } else if (zalozka === "kratka") $$("[data-rs-vady]").forEach((x) => { x.textContent = vadyKarty(f.karty[+x.dataset.rsVady]).join(" "); });
}
// cil = nový stav, "" = jen uložit a zavřít. Obsah se uloží i tehdy, když do dalšího stavu ještě nesmí.
function ulozF(cil) {
  const chyba = (zal, text, sel) => { if (zalozka !== zal) { zalozka = zal; vykresliDialog(); } toast(text, "varovani"); if (sel) { $(sel)?.scrollIntoView({ block: "center" }); $(sel)?.focus(); } };
  if (!f.titulek.trim()) return chyba("namet", "Napiš titulek námětu.", '[data-rs-p="titulek"]');
  if (!f.vymena && f.rok && !/^(18|19|20)\d\d$/.test(f.rok)) return chyba("namet", "Rok události napiš čtyřmi číslicemi.", '[data-rs-p="rok"]');
  if (f.dilna.delka.trim() && J.sekundy(f.dilna.delka) === null) return chyba("nahled", "Délku napiš jako minuty:sekundy, třeba 12:34.", '[data-rs-d="delka"]');
  const vzor = f.inspirace && yt.videa.find((v) => v.id === f.inspirace.id)?.titulek;
  if (vzor && [f.titulek, ...f.dilna.tituly].some((t) => J.opsanyTitulek(t, vzor))) return chyba("namet", "Tenhle titulek je skoro stejný jako u konkurence. Napiš vlastní.", '[data-rs-p="titulek"]');
  if (!f.vim && yt.stav === "ok" && shodyF().some((d) => d.sila === "shoda")) return chyba("namet", "Tohle téma už na kanálu máš. Vyměň titulek a náhled, nebo potvrď, že chceš nové video.", "#rsVim");
  const pred = f.id && polozka(f.id), rust = { ...pred?.rust, hrac: f.hrac.trim(), klub: f.klub.trim(), dilna: f.dilna, fakta: f.fakta, ...(f.vymena ? { vymena: f.vymena, puvodni: f.puvodni } : { rok: f.rok, body: f.body, duvod: f.duvod.trim(), vim: f.vim, karty: f.karty.some((k) => Object.values(k).some((x) => x.trim())) ? f.karty : [] }) };
  if (f.inspirace) rust.inspirace = f.inspirace; if (f.pokracovani) rust.pokracovani = f.pokracovani;
  if (yt.stav === "ok") delete rust.neporovnano; else rust.neporovnano = true;
  const g = cil ? J.smiDoStavu(rust, f.stav, cil, nast.vahy) : { ok: true }, stav = cil && g.ok ? cil : f.stav;
  const data = { nazev: f.titulek.trim(), datum: f.datum, zadani: f.poznamky.trim(), stav: planStav(stav), rust: { ...rust, stav }, ...(f.datum && !pred?.cas ? { cas: J.CAS_VYDANI } : {}) };
  if (f.id) window.DHPlan.zmen(f.id, data); else f.id = window.DHPlan.pridej({ ...data, format: "youtube" }).id;
  f.stav = stav; f.zmena = false; rozepsany = null;
  if (!cil) { $("#rustDialog").close(); toast(yt.stav === "ok" || f?.vymena ? "Uloženo." : "Uloženo. S tvými videi se porovná, až budou stažená data."); vykresli(); return; }
  if (!g.ok) { zalozka = g.zalozka; vykresliDialog(); toast(`Uloženo, ale dál to ještě nejde. ${esc(g.proc)}`, "varovani"); if (g.zalozka === "namet") $('[data-rs-p="duvod"]')?.focus(); vykresli(); return; }
  zalozka = { nahled: "nahled", fakta: "fakta" }[stav] || zalozka; vykresliDialog(); vykresli(); toast(`Uloženo. Stav: ${nazevStavu(stav)}.`);
}

// ------------------------------------------------------------------ radar --
function htmlRadar() {
  if (yt.stav !== "ok") return `<div class="card"><h2>Radar konkurence</h2><p class="muted">${esc(bezDat())}</p></div>`;
  const vsechny = yt.kanaly.filter((k) => k.id), kan = radarF.kanal === "cizi" ? vsechny.filter((k) => !k.moje) : radarF.kanal === "vse" ? vsechny : vsechny.filter((k) => k.id === radarF.kanal);
  const v = J.radar(yt.videa, { kanaly: kan.map((k) => k.id), dni: radarF.dni }), nad = v.filter((x) => x.nasobek > 2).length;
  return `<div class="card"><div class="rs-hlava"><h2>Radar konkurence</h2><div class="radek"><select data-rs-radar="kanal" aria-label="Kanál">${[["cizi", "Konkurence"], ["vse", "Všechny kanály"], ...vsechny.map((k) => [k.id, k.nazev])].map(([k, n]) => `<option value="${esc(k)}"${k === radarF.kanal ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>
    <select data-rs-radar="dni" aria-label="Období">${[[30, "30 dní"], [90, "90 dní"], [365, "12 měsíců"], [0, "Celá doba"]].map(([k, n]) => `<option value="${k}"${k === radarF.dni ? " selected" : ""}>${n}</option>`).join("")}</select></div></div>
    <p class="muted" style="margin-top:0">Násobek je počet zhlédnutí dělený mediánem kanálu za posledních 12 měsíců. Nad 2× ${nad === 1 ? "je 1 video" : nad > 1 && nad < 5 ? `jsou ${nad} videa` : `je ${nad} videí`}.</p>
    ${v.slice(0, radarF.vic).map((x) => `<div class="rs-radar${x.nasobek > 2 ? " silne" : ""}"><div class="rs-body">${x.nasobek === null ? "–" : krat(x.nasobek)}</div>${videoHtml(x.video, { duvody: [nazevKanalu(x.video.kanal)], akce: x.video.kanal === mujKanal() ? "" : `<div class="radek"><button type="button" class="btn small ghost" data-rs-inspirace="${esc(x.video.id)}">Přidat námět</button></div>` })}</div>`).join("") || '<p class="muted">Za tohle období tu žádné video není.</p>'}
    ${v.length > radarF.vic ? `<div class="akce"><button type="button" class="btn small ghost" data-rs-vic>Ukázat další (${v.length - radarF.vic})</button></div>` : ""}</div>`;
}
function zInspirace(id) {
  const v = yt.videa.find((x) => x.id === id); if (!v) return; const lide = J.najdiJmena(v.titulek), t = J.najdiTemata(v.titulek), n = J.nasobek(v.zhlednuti, mediany()[v.kanal]);
  otevri(null, { hrac: lide.join(", "), poznamky: t.length ? `Téma: ${t.join(", ")}.` : "", inspirace: { id, kanal: nazevKanalu(v.kanal), nasobek: n } });
  if (lide.length) toast("Jméno je opsané z cizího titulku, zkontroluj jeho tvar.", "info");
}

// --------------------------------------------------------------- kalendář --
const dnes = () => J.isoDen(new Date());
const denDlouze = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "numeric" });
const vyberStavu = (p) => `<select data-rs-stav="${esc(p.id)}" aria-label="Stav videa ${esc(p.nazev)}">${J.STAVY.map((x) => `<option value="${x.id}"${x.id === J.stavVidea(p) ? " selected" : ""}>${x.nazev}</option>`).join("")}</select>`;
const TYDNU = 8;
function posunDen(d, n) { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return J.isoDen(x); }
function htmlKalendar() {
  const po = posunDen(dnes(), -((new Date().getDay() + 6) % 7)); kalOd = kalOd || po; const konec = posunDen(kalOd, TYDNU * 7 - 1);
  const v = namety(), dny = new Map(J.sloty(kalOd, TYDNU).map((s) => [s.datum, s.typ])); for (const p of v) if (p.datum >= kalOd && p.datum <= konec && !dny.has(p.datum)) dny.set(p.datum, "Mimo pravidelný termín");
  const bez = v.filter((p) => !p.datum && J.stavVidea(p) !== "vydano").length;
  return `<div class="card"><div class="rs-hlava"><h2>Kalendář</h2><div class="radek"><button type="button" class="btn small ghost" data-rs-kal="${-TYDNU * 7}">Dřív</button>${kalOd === po ? "" : '<button type="button" class="btn small ghost" data-rs-kal="0">Dnes</button>'}<button type="button" class="btn small ghost" data-rs-kal="${TYDNU * 7}">Později</button></div></div>
    <p class="muted" style="margin-top:0">Vychází ve středu a v neděli v ${J.CAS_VYDANI}.${bez ? ` Bez termínu: ${bez}.` : ""}</p>
    ${[...dny.keys()].sort().map((d) => { const tu = v.filter((p) => p.datum === d); return `<div class="rs-den${d < dnes() ? " minuly" : ""}"><div><b>${denDlouze(d)}</b><small>${dny.get(d)}</small></div><div>${tu.map((p) => `<div class="rs-termin"><button type="button" class="rs-odkaz" data-rs-otevri="${esc(p.id)}">${esc(p.nazev || "Bez názvu")}</button>${vyberStavu(p)}</div>`).join("") || (d < dnes() ? '<span class="muted">Nic</span>' : `<button type="button" class="btn small ghost" data-rs-nadatum="${d}">Přidat námět</button>`)}</div></div>`; }).join("")}</div>`;
}
// Jednou v každém prohlížeči doplní domluvené náměty, a to jen na dny, kde ještě žádné YouTube video není.
function predvypln() {
  if (nast.predvyplneno || !window.DHPlan) return; const obs = new Set(namety().map((p) => p.datum)); nast.predvyplneno = Date.now(); if (!ulozNastaveni()) return;
  for (const p of J.PREDVYPLNENE) if (!obs.has(p.datum) && p.datum >= dnes()) window.DHPlan.pridej({ nazev: p.nazev, format: "youtube", datum: p.datum, cas: J.CAS_VYDANI, rust: { stav: "namet", hrac: p.hrac, rok: p.rok, body: {} } });
}

// --------------------------------------------------------------- výsledky --
function vysledky(n = 12) {
  const m = moje(); return [...m].sort((a, b) => String(b.datum).localeCompare(a.datum)).slice(0, n).map((video) => { const v = J.VEKY.map((k) => ({ vek: k, ...J.porovnejVek(video, m, yt.snimky, k) })), posl = [...v].reverse().find((x) => x.stav === "ok"); return { video, veky: v, navrh: posl?.navrh || null, nasobek: posl?.nasobek ?? null }; });
}
function htmlVek(x) {
  const t = x.stav === "ceka" ? `Změřím ${new Date(x.kdy).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}` : x.stav === "malo" ? `Málo dat${x.zhlednuti === null ? ", snímky z té doby chybí" : `, porovnávám s ${x.vzorek} z ${J.MIN_VZOREK} potřebných videí`}` : `medián ostatních ${cislo(x.median)}, z ${x.vzorek} videí`;
  return `<div><dt>Po ${x.vek.id === "48h" ? "48 hodinách" : "7 dnech"}</dt><dd>${x.stav === "ok" ? krat(x.nasobek) : "–"}</dd><small class="muted">${x.zhlednuti != null && x.stav !== "ceka" ? `${cislo(x.zhlednuti)} zhlédnutí, ` : ""}${t}</small></div>`;
}
function htmlVysledky() {
  if (yt.stav !== "ok" || !moje().length) return `<div class="card"><h2>Výsledky po 48 hodinách a 7 dnech</h2><p class="muted">${esc(yt.stav === "ok" ? "V datech chybí tvoje videa." : bezDat())}</p></div>`;
  return `<div class="card"><h2>Výsledky po 48 hodinách a 7 dnech</h2><p class="muted">Každé video se porovnává s mediánem tvých videí ve stejném stáří. Dokud není aspoň ${J.MIN_VZOREK} jiných videí se snímky, píšu „málo dat“. Míru prokliku a udržení opiš z YouTube Studia.</p>
    ${vysledky().map((r) => { const m = nast.mereni[r.video.id] || {}; return `<div class="rs-vysledek">${videoHtml(r.video)}<dl class="rs-cisla">${r.veky.map(htmlVek).join("")}<div><dt>Míra prokliku v %</dt><dd><input inputmode="decimal" data-rs-mer="ctr" data-id="${esc(r.video.id)}" value="${m.ctr != null ? String(m.ctr).replace(".", ",") : ""}" placeholder="např. 5,2" aria-label="Míra prokliku v procentech"></dd></div><div><dt>Udržení ve 30. sekundě v %</dt><dd><input inputmode="decimal" data-rs-mer="udrzeni" data-id="${esc(r.video.id)}" value="${m.udrzeni != null ? String(m.udrzeni).replace(".", ",") : ""}" placeholder="např. 68" aria-label="Udržení ve 30. sekundě v procentech"></dd></div></dl>
      ${r.navrh ? `<div class="rs-upoz"><p>${r.navrh === "vymena" ? `<b>Video zaostává.</b> Je na ${krat(r.nasobek)} mediánu, zkus vyměnit titulek a náhled.` : `<b>Video táhne.</b> Je na ${krat(r.nasobek)} mediánu, natoč pokračování.`}</p><button type="button" class="btn small" data-rs-${r.navrh}="${esc(r.video.id)}">${r.navrh === "vymena" ? "Vyměnit titulek a náhled" : "Založit pokračování"}</button></div>` : ""}</div>`; }).join("")}</div>`;
}
function zalozPokracovani(id) {
  const v = yt.videa.find((x) => x.id === id); if (!v) return; const uz = namety().find((p) => p.rust?.pokracovani === id); if (uz) { otevri(uz.id); return toast("Pokračování už založené máš.", "info"); }
  otevri(null, { hrac: J.najdiJmena(v.titulek).join(", "), poznamky: `Pokračování videa „${v.titulek}“, https://youtu.be/${id}`, pokracovani: id, vim: true });
}

// ----------------------------------------------------------- krátká videa --
const novyKlic = () => `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const NAZEV_SERIE = "Kdo tě napadne na první dobrou?";
const DNY = ["neděle", "pondělí", "úterý", "středa", "čtvrtek", "pátek", "sobota"];
function medianText(pl) { const m = J.medianPlatformy(nast.prispevky, pl); return { ...m, text: m.hodnota === null ? "málo dat" : m.zdroj === "data" ? `z ${m.vzorek} zápisů` : `výchozí hodnota z ${J.VYCHOZI_KDY}` }; }
function htmlKratka() {
  const pr = [...nast.prispevky].sort((a, b) => String(b.datum).localeCompare(a.datum)), vid = namety().filter((p) => !p.rust?.vymena && J.stavVidea(p) !== "vydano" && p.datum).sort((a, b) => a.datum.localeCompare(b.datum)).slice(0, 6);
  return `<div class="card"><h2>Krátká videa k dlouhým</h2>${vid.map((p) => `<div class="rs-termin"><button type="button" class="rs-odkaz" data-rs-karty="${esc(p.id)}">${esc(p.nazev)}</button><span class="muted">${(p.rust?.karty || []).filter(hotovaKarta).length} z 5 hotových</span></div>`).join("") || '<p class="muted">Nejdřív založ námět s termínem.</p>'}</div>
  <div class="card"><h2>Zhlédnutí z TikToku a Instagramu</h2><p class="muted">Příspěvek nad trojnásobkem mediánu platformy se sám přidá do banky námětů s termínem do tří týdnů. Vlastní medián se počítá od ${J.MIN_VZOREK} zápisů.</p>
    <dl class="rs-cisla">${Object.entries(J.PLATFORMY).map(([k, p]) => { const m = medianText(k); return `<div><dt>Medián ${p.nazev}</dt><dd>${m.hodnota === null ? "–" : cislo(m.hodnota)}</dd><small class="muted">${m.text}</small></div>`; }).join("")}</dl>
    <form id="rsPrispevek" class="rs-form"><label>Platforma<select id="rsPPl">${Object.entries(J.PLATFORMY).map(([k, p]) => `<option value="${k}">${p.nazev}</option>`).join("")}</select></label><label>Téma příspěvku<input id="rsPNaz" required placeholder="např. Kdo byl Joe Murphy"></label><label>Datum<input type="date" id="rsPDat" value="${dnes()}" max="${dnes()}" required></label><label>Zhlédnutí<input type="number" id="rsPZhl" min="0" step="1" required inputmode="numeric"></label><button class="btn small">Zapsat</button></form>
    ${pr.map((x) => { const n = J.trojnasobek(x, nast.prispevky); return `<div class="rs-termin"><span><b>${esc(x.nazev)}</b><small class="muted">${J.PLATFORMY[x.platforma]?.nazev} · ${den(`${x.datum}T12:00`)}${n ? ` · ${krat(n)} medián` : ""}${x.namet ? " · je v bance námětů" : ""}</small></span><span class="radek"><input type="number" min="0" value="${x.zhlednuti}" data-rs-pzhl="${esc(x.id)}" aria-label="Zhlédnutí" style="width:120px"><button type="button" class="btn small ghost" data-rs-psmaz="${esc(x.id)}">Smazat</button></span></div>`; }).join("")}</div>
  <div class="card"><h2>Série „${NAZEV_SERIE}“</h2><p class="muted">Dvakrát týdně jeden díl. Každý řádek je jeden díl, do Plánu se přidají postupně jako Reels.</p>
    <form id="rsSerie" style="display:grid;gap:12px"><div class="rs-form"><label>Od data<input type="date" id="rsSOd" value="${posunDen(dnes(), 1)}" required></label>${[["rsSD1", 2], ["rsSD2", 5]].map(([id, d], i) => `<label>${i + 1}. den<select id="${id}">${[1, 2, 3, 4, 5, 6, 0].map((x) => `<option value="${x}"${x === d ? " selected" : ""}>${DNY[x]}</option>`).join("")}</select></label>`).join("")}<label>Čas<input type="time" id="rsSCas" value="18:00" required></label></div>
    <label>Díly<textarea id="rsSDily" rows="6">Písmeno J\nČíslo 68\nKlub Sparta\nRok 1998\nPísmeno H\nČíslo 99\nKlub Kometa\nRok 2010</textarea></label><div class="radek"><button class="btn small">Přidat do Plánu</button><button type="button" class="btn small ghost" data-jdi="reels">Otevřít Reels</button></div></form></div>`;
}
// Nad 3× medián platformy: jednou založí námět v bance.
function zkontrolujPrispevek(x) {
  const n = J.trojnasobek(x, nast.prispevky); if (!n || x.namet) return;
  const datum = J.volnyTermin(namety().map((p) => p.datum)), pl = J.PLATFORMY[x.platforma].nazev;
  x.namet = window.DHPlan.pridej({ nazev: x.nazev, format: "youtube", datum, cas: J.CAS_VYDANI, zadani: `Uspělo na ${pl === "TikTok" ? "TikToku" : pl}: ${cislo(x.zhlednuti)} zhlédnutí, ${krat(n)} medián.`, rust: { stav: "namet", body: {}, zKratkeho: x.id } }).id;
  ulozNastaveni(); toast(`Příspěvek má ${krat(n)} medián. Námět je v bance s termínem ${den(`${datum}T12:00`)}.`);
}
function zalozSerii() {
  const dily = $("#rsSDily").value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 60), dnySerie = [+$("#rsSD1").value, +$("#rsSD2").value], cas = $("#rsSCas").value; let d = $("#rsSOd").value, pridano = 0;
  if (!dily.length || !d) return toast("Napiš aspoň jeden díl a datum.", "varovani"); if (dnySerie[0] === dnySerie[1]) return toast("Vyber dva různé dny.", "varovani");
  const uz = window.DHPlan.polozky().filter((p) => p.format === "reels" && String(p.nazev).startsWith(NAZEV_SERIE)), obs = new Set(uz.map((p) => p.datum)), nazvy = new Set(uz.map((p) => p.nazev));
  for (const dil of dily) { const nazev = `${NAZEV_SERIE} ${dil}`; if (nazvy.has(nazev)) continue; while (!dnySerie.includes(new Date(`${d}T12:00:00`).getDay()) || obs.has(d)) d = posunDen(d, 1);
    window.DHPlan.pridej({ nazev, format: "reels", datum: d, cas, zadani: `Formát Reels: Kdo tě napadne?\nZadání: ${dil}\nOtázka do komentářů: Koho jsi napsal jako prvního?` }); obs.add(d); nazvy.add(nazev); pridano++; }
  toast(pridano ? `Do Plánu přibylo dílů: ${pridano}.` : "Všechny tyhle díly už v Plánu jsou.");
}

// ---------------------------------------------------------------- přehled --
function htmlPrehled() {
  const ok = yt.stav === "ok", m8 = ok ? J.medianPoslednich(moje()) : null, med = m8 ?? J.VYCHOZI.youtube, vyr = `výchozí hodnota z ${J.VYCHOZI_KDY}`, nad = ok ? moje().filter((v) => v.zhlednuti > 30000).length : null, tik = medianText("tiktok"), rl = medianText("reels"), cizi = yt.kanaly.find((k) => /topmag/i.test(k.nazev || "")), tm = ok && cizi ? mediany()[cizi.id] : null;
  const u = J.ukoly({ polozky: namety(), vysledky: ok ? vysledky(6).filter((x) => Date.now() - Date.parse(x.video.datum) < 14 * J.DEN && !namety().some((p) => [p.rust?.vymena, p.rust?.pokracovani].includes(x.video.id))) : [], maData: ok || yt.stav !== "prazdno", prispevky: nast.prispevky, vahy: nast.vahy });
  const k = (n, h, t) => `<div><dt>${n}</dt><dd>${h}</dd><small class="muted">${t}</small></div>`;
  return `<div class="card"><h2>Kde jsme</h2><div class="rs-cil"><div><b>${cislo(med)}</b><span>medián posledních 8 videí, ${m8 === null ? vyr : "z dat YouTube"}</span></div><progress max="${J.CIL}" value="${Math.min(J.CIL, med)}" aria-label="Medián proti cíli"></progress><span class="muted">${Math.round((med / J.CIL) * 100)} % cíle ${cislo(J.CIL)}</span></div>
    <dl class="rs-cisla">${k("Videa nad 30 000", nad === null ? "–" : cislo(nad), nad === null ? "data chybí" : "na tvém kanálu")}${k("Medián TikToku", cislo(tik.hodnota), tik.text)}${k("Medián Reels", cislo(rl.hodnota), rl.text)}${k("Medián TopMagu", cislo(tm ?? J.VYCHOZI.topmag), tm === null ? vyr : "za 12 měsíců")}</dl></div>
  <div class="card"><h2>Úkoly na dnešek</h2>${u.length ? `<ol class="rs-ukoly">${u.map((x) => `<li><span>${esc(x.text)}</span><button type="button" class="btn small ghost" data-rs-ukol="${x.akce}" data-id="${esc(x.id)}" data-zal="${esc(x.zalozka)}" data-datum="${esc(x.datum)}">${{ otevri: "Otevřít", vymena: "Vyměnit", pokracovani: "Založit", nastaveni: "Ukázat postup", novy: "Přidat námět", kratka: "Zapsat" }[x.akce]}</button></li>`).join("")}</ol>` : '<p class="muted">Na dnešek nic nezbývá.</p>'}</div>`;
}
function spustUkol({ rsUkol: a, id, zal, datum }) {
  if (a === "otevri") return otevri(id, {}, zal || "namet"); if (a === "vymena") return zalozVymenu(id); if (a === "pokracovani") return zalozPokracovani(id); if (a === "novy") return otevri(null, { datum });
  pohled = a; vykresli();
}

// ------------------------------------------------------- data a nastavení --
function htmlNastaveni() {
  const m = mediany(), repo = esc(Z().ghRepo()), stare = yt.cas && Date.now() - Date.parse(yt.cas) > 2 * J.DEN;
  return `<div class="card"><div class="rs-hlava"><h2>Data z YouTube</h2><button type="button" class="btn small ghost" data-rs-obnov>Načíst znovu</button></div>
    ${yt.chyba ? `<p class="zprava chyba">${esc(yt.chyba)}</p>` : ""}
    ${yt.stav === "ok" ? `<p class="muted">Naposledy staženo ${new Date(yt.cas).toLocaleString("cs-CZ", { dateStyle: "medium", timeStyle: "short" })}.${stare ? " <b>To je víc než dva dny, zkontroluj běh na GitHubu.</b>" : ""}</p>` : `<p>${esc(yt.stav === "prazdno" ? "Data ještě nejsou stažená. Stačí jednou vložit klíč podle postupu níž." : bezDat())}</p>`}
    ${yt.kanaly.map((k) => `<h3>${esc(k.nazev)}${k.moje ? " (tvůj kanál)" : ""}${k.aktivni ? "" : " (nesleduje se)"}</h3>${k.chyba ? `<p class="zprava chyba">${esc(k.chyba)}</p>` : ""}<dl class="rs-cisla"><div><dt>Dlouhá videa</dt><dd>${cislo(yt.videa.filter((v) => v.kanal === k.id).length)}</dd></div><div><dt>Za posledních 12 měsíců</dt><dd>${cislo(J.videaZaRok(yt.videa, k.id).length)}</dd></div><div><dt>Medián za 12 měsíců</dt><dd>${cislo(m[k.id])}</dd></div></dl>${k.moje || !k.aktivni || !k.id ? "" : `<div class="radek" style="margin-top:10px"><button type="button" class="btn small ghost" data-rs-odebrat="${esc(k.id)}">Přestat sledovat</button></div>`}`).join("")}
    <details${yt.stav === "prazdno" ? " open" : ""} style="margin-top:16px"><summary>Jak vložit klíč pro YouTube</summary><ol class="rs-navod">
      <li>Otevři <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">Google Cloud</a>, přihlas se a založ projekt, třeba „DH Post Fabrika“.</li>
      <li>Otevři <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">YouTube Data API v3</a>, nahoře vyber ten projekt a klikni na Povolit (Enable).</li>
      <li>V <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Přihlašovacích údajích (Credentials)</a> klikni na Vytvořit údaje a Klíč API. U omezení rozhraní vyber jen YouTube Data API v3, ulož a klíč zkopíruj.</li>
      <li>Na GitHubu otevři <a href="https://github.com/${repo}/settings/secrets/actions/new" target="_blank" rel="noopener">nový secret</a>. Jméno je <code>YOUTUBE_API_KEY</code>, do pole Secret vlož klíč a ulož.</li>
      <li>Otevři <a href="https://github.com/${repo}/actions/workflows/yt-data.yml" target="_blank" rel="noopener">stahování dat</a> a klikni na Run workflow. Pak už běží samo každý den ráno.</li></ol>
      <p class="muted">Klíč patří jen na GitHub. Nevkládej ho do appky, do chatu ani do souboru. Je zdarma a stahování spotřebuje jen zlomek denního limitu.</p></details></div>
  <div class="card"><h2>Přidat konkurenční kanál</h2><form id="rsKanal" class="radek"><input id="rsKanalVstup" placeholder="@jméno nebo odkaz na kanál" style="flex:1 1 220px" required aria-label="Kanál"><button class="btn small">Přidat</button></form>
    <p class="muted" style="font-size:13px">${Z().ghToken() ? "Kanál se přidá přes GitHub, data se objeví zhruba za minutu." : `Potřebuje GitHub token z Reels (Zdroje záběrů a klíče). Bez něj kanál přidáš na GitHubu ve <a href="https://github.com/${repo}/actions/workflows/yt-data.yml" target="_blank" rel="noopener">stahování dat</a> přes Run workflow.`} Seznam kanálů je veřejný.</p></div>
  <div class="card"><h2>Váhy skóre</h2><form id="rsVahy"><div class="rs-vahy">${J.KRITERIA.map((k) => `<label>${k.nazev}<input type="number" min="0" max="100" step="1" value="${nast.vahy[k.id]}" data-rs-vaha="${k.id}" required></label>`).join("")}</div>
    <p id="rsVahySoucet" class="muted"></p><div class="radek"><button class="btn small">Uložit váhy</button><button type="button" class="btn small ghost" data-rs-vychozi>Vrátit výchozí</button></div></form></div>`;
}
const vahyZForm = () => Object.fromEntries($$("[data-rs-vaha]").map((e) => [e.dataset.rsVaha, e.value === "" ? NaN : Number(e.value)]));
function soucetVah() { const el = $("#rsVahySoucet"); if (el) { const s = Object.values(vahyZForm()).reduce((a, b) => a + b, 0); el.textContent = `Součet ${Number.isFinite(s) ? s : "neúplný"}${s === 100 ? "." : ", musí být 100."}`; } }

async function spustStahovani(inputs) {
  if (!Z().ghToken()) { toast("Nejdřív vlož GitHub token v Reels, nebo kanál uprav přímo na GitHubu.", "varovani"); return; }
  try {
    const repo = await Z().gh(""); if (!repo.ok) throw new Error(`GitHub vrátil ${repo.status}.`);
    const r = await Z().gh("/actions/workflows/yt-data.yml/dispatches", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref: (await repo.json()).default_branch, inputs }) });
    if (r.status === 403) throw new Error("Token nemá právo spouštět Actions."); if (r.status === 404) throw new Error("Stahování dat na GitHubu ještě není nasazené."); if (!r.ok) throw new Error(`GitHub žádost odmítl (${r.status}).`);
    toast("Odesláno. Zhruba za minutu klikni na Načíst znovu."); return true;
  } catch (e) { toast(esc(e.message), "chyba"); }
}

// --------------------------------------------------------------- obrazovka --
const POHLEDY = { prehled: ["Přehled", htmlPrehled], namety: ["Náměty", htmlNamety], radar: ["Radar", htmlRadar], kalendar: ["Kalendář", htmlKalendar], vysledky: ["Výsledky", htmlVysledky], kratka: ["Krátká videa", htmlKratka], duplicity: ["Duplicity", htmlDuplicity], nastaveni: ["Nastavení", htmlNastaveni] };
function vykresli() {
  const el = $("#rustObsah"); if (!el || $("#zalozkaRust").hidden) return;
  el.innerHTML = `<nav class="rs-menu" aria-label="Části sekce Růst">${Object.entries(POHLEDY).map(([k, [n]]) => `<button type="button" class="${k === pohled ? "on" : ""}" data-rs-pohled="${k}"${k === pohled ? ' aria-current="page"' : ""}>${n}</button>`).join("")}</nav>${POHLEDY[pohled][1]()}`;
  soucetVah(); const on = $(".rs-menu .on", el), n = on?.parentElement; if (n && (on.offsetLeft + on.offsetWidth > n.scrollLeft + n.clientWidth || on.offsetLeft < n.scrollLeft)) n.scrollLeft = on.offsetLeft - 40;
}

async function klik(e) {
  const t = e.target.closest("button"); if (!t) return; const d = t.dataset;
  if (d.rsPohled) { pohled = d.rsPohled; return vykresli(); }
  if (d.rsNovy !== undefined) return otevri();
  if (d.rsOtevri) return otevri(d.rsOtevri);
  if (d.rsVyroba) return zmenStav(d.rsVyroba, "nahled");
  if (d.rsUkol) return spustUkol(d);
  if (d.rsZal) { zalozka = d.rsZal; vykresliDialog(); $("#rustDialog").scrollTop = 0; return; }
  if (d.rsZpet !== undefined) { f = rozepsany; rozepsany = null; return ukazOkno(zalozka); }
  if (d.rsZahodit !== undefined) { if (confirm("Zahodit rozepsaný námět?")) { rozepsany = null; vykresli(); } return; }
  if (d.rsInspirace) return zInspirace(d.rsInspirace);
  if (d.rsVic !== undefined) { radarF.vic += 20; return vykresli(); }
  if (d.rsKal !== undefined) { kalOd = +d.rsKal ? posunDen(kalOd, +d.rsKal) : null; return vykresli(); }
  if (d.rsNadatum) return otevri(null, { datum: d.rsNadatum });
  if (d.rsPokracovani) return zalozPokracovani(d.rsPokracovani);
  if (d.rsKarty) return otevri(d.rsKarty, {}, "kratka");
  if (d.rsPsmaz) { if (confirm("Smazat tenhle zápis zhlédnutí?")) { nast.prispevky = nast.prispevky.filter((x) => x.id !== d.rsPsmaz); ulozNastaveni(); vykresli(); } return; }
  if (d.rsTnove !== undefined) { f.fakta.tvrzeni.push({ text: "", typ: "dluhy", zdroje: ["", ""] }); f.zmena = true; return vykresliDialog(); }
  if (d.rsTsmaz) { f.fakta.tvrzeni.splice(+d.rsTsmaz, 1); f.zmena = true; return vykresliDialog(); }
  if (d.rsKopir) return navigator.clipboard.writeText(NAVRHY[d.rsKopir].zadani()).then(() => toast("Zadání je zkopírované. Vlož ho Claudovi a odpověď vrať sem."), () => toast("Kopírování se nepovedlo.", "chyba"));
  if (d.rsVloz) { const t = $("#rsOdpoved").value; let j; try { j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return toast("Tohle není odpověď v domluveném tvaru. Zkopíruj ji celou.", "chyba"); } try { vyplnNavrh(d.rsVloz, j); } catch (x) { toast(esc(x.message), "chyba"); } return; }
  if (d.rsAi) { const muj = f; t.disabled = true; toast("AI píše návrh.", "info"); try { const n = NAVRHY[d.rsAi], j = await window.DHAI.gemini({ system: "Piš česky a používej jen zadaná fakta.", zadani: n.zadani(), schema: n.schema }); if (f === muj) vyplnNavrh(d.rsAi, j); } catch (x) { if (f === muj) toast(esc(x.message), "chyba"); } t.disabled = false; return; }
  if (d.rsTf !== undefined) { const v = await window.DHMiniatury?.finalniMiniatury?.().catch(() => []) || []; if (!v.length) return toast("V Thumbnail Factory zatím není žádná hotová miniatura.", "info"); $("#rsTFVyber").innerHTML = `<label>Miniatura pro náhled ${+d.rsTf + 1}<select data-rs-tfvyber="${d.rsTf}"><option value="">Vyber miniaturu</option>${v.slice(0, 40).map((x) => `<option value="${esc(x.obrazekId)}">${esc(x.nazev || "Bez názvu")}</option>`).join("")}</select></label>`; return $("#rsTFVyber select").focus(); }
  if (d.rsVymena) return zalozVymenu(d.rsVymena);
  if (d.rsObnov !== undefined) return nactiData(true);
  if (d.rsOdebrat) { if (confirm(`Přestat sledovat kanál ${nazevKanalu(d.rsOdebrat)}? Stažená data zůstanou.`)) spustStahovani({ odebrat: d.rsOdebrat }); return; }
  if (d.rsVychozi !== undefined) { for (const k of J.KRITERIA) $(`[data-rs-vaha="${k.id}"]`).value = k.vaha; return soucetVah(); }
  if (d.rsNavrh) { f.zmena = true; f.body[d.rsNavrh] = Number(d.podil); $$(`[data-rs-b="${d.rsNavrh}"]`).forEach((x) => { x.value = Math.round(d.podil * nast.vahy[d.rsNavrh]); }); return obnovDialog(); }
  if (d.rsUloz !== undefined) return ulozF(d.rsUloz);
  if (d.rsSmaz !== undefined) { if (confirm(`Smazat námět „${f.titulek}“? Vrátit to nepůjde.`)) { window.DHPlan.smaz(f.id); f.zmena = false; $("#rustDialog").close(); vykresli(); } }
}
function init() {
  const el = $("#rustObsah"), dlg = $("#rustDialog"); let cekam = null;
  el.addEventListener("click", klik); dlg.addEventListener("click", klik);
  dlg.addEventListener("input", (e) => {
    const z = $("#rsZprava"); if (z) z.hidden = true;
    const d = e.target.dataset;
    const i = +d.i, h = e.target.value; if (!d.rsTfvyber && e.target.id !== "rsOdpoved") f.zmena = true;
    if (d.rsP) f[d.rsP] = h;
    else if (d.rsD === "delka") f.dilna.delka = h.trim();
    else if (d.rsD) { f.dilna[d.rsD][i] = h; if (d.rsD === "tituly" && f.dilna.vybrT === i) zrusKontrolu("t"); if (d.rsD === "texty" && f.dilna.vybrN === i) delete f.dilna.kontrola.slova; }
    else if (d.rsVyber) { f.dilna[d.rsVyber] = +h; zrusKontrolu(d.rsVyber === "vybrN" ? "n" : "t"); }
    else if (d.rsKontrola) f.dilna.kontrola[d.rsKontrola] = e.target.checked;
    else if (d.rsT) { const t = f.fakta.tvrzeni[i]; if (d.rsT === "zdroj") { t.zdroje = t.zdroje || ["", ""]; t.zdroje[+d.z] = h; } else t[d.rsT] = h; }
    else if (d.rsK) f.karty[i][d.rsK] = h;
    else if (e.target.id === "rsZadne") f.fakta.zadne = e.target.checked;
    else if (d.rsB) { const max = nast.vahy[d.rsB], prazdne = e.target.value === "", b = Math.min(max, Math.max(0, Math.round(+e.target.value) || 0)); if (prazdne || !max) delete f.body[d.rsB]; else f.body[d.rsB] = b / max; $$(`[data-rs-b="${d.rsB}"]`, dlg).forEach((x) => { if (x !== e.target) x.value = prazdne ? (x.type === "range" ? 0 : "") : b; }); }
    else if (e.target.id === "rsVim") { f.vim = e.target.checked; return; }
    clearTimeout(cekam); cekam = setTimeout(obnovDialog, 200);
  });
  dlg.addEventListener("change", (e) => {
    const d = e.target.dataset; if (d.rsNahled && e.target.files[0]) return ulozNahled(+d.rsNahled, e.target.files[0]); if (d.rsTfvyber && e.target.value) return nastavNahled(+d.rsTfvyber, e.target.value);
    const id = d.rsB; if (id && e.target.type === "number" && e.target.value !== "") e.target.value = Math.round((f.body[id] || 0) * nast.vahy[id]); });
  el.addEventListener("input", (e) => { if (e.target.dataset.rsVaha) soucetVah(); });
  el.addEventListener("change", (e) => {
    const d = e.target.dataset, h = e.target.value;
    if (e.target.id === "rsFiltr") { filtr = h; vykresli(); }
    if (d.rsRadar) { radarF[d.rsRadar] = d.rsRadar === "dni" ? +h : h; radarF.vic = 20; vykresli(); }
    if (d.rsStav) zmenStav(d.rsStav, h);
    if (d.rsMer) { const n = h.trim() ? Number(h.replace(",", ".").replace("%", "")) : null; if (n !== null && !(n >= 0 && n <= 100)) { toast("Napiš číslo od 0 do 100.", "varovani"); return; } const m = nast.mereni[d.id] = { ...nast.mereni[d.id], [d.rsMer]: n }; if (n === null) delete m[d.rsMer]; if (ulozNastaveni()) toast("Uloženo."); }
    if (d.rsPzhl) { const x = nast.prispevky.find((y) => y.id === d.rsPzhl), n = Number(h); if (h === "" || !Number.isInteger(n) || n < 0) { toast("Napiš celé číslo.", "varovani"); return vykresli(); } x.zhlednuti = n; x.zapsano = new Date().toISOString(); ulozNastaveni(); zkontrolujPrispevek(x); vykresli(); }
    if (e.target.id === "rsHSoubor" && e.target.files[0]) {
      const v = document.createElement("video"), url = URL.createObjectURL(e.target.files[0]); v.preload = "metadata";
      v.onloadedmetadata = () => { if (Number.isFinite(v.duration)) $("#rsHDelka").value = J.cas(Math.round(v.duration)); URL.revokeObjectURL(url); };
      v.onerror = () => { toast("Délku z tohohle souboru přečíst nejde, napiš ji ručně.", "chyba"); URL.revokeObjectURL(url); }; v.src = url;
    }
  });
  el.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (e.target.id === "rsHotove") {
      const text = $("#rsHDelka").value.trim(), delka = text ? J.sekundy(text) : null;
      if (text && delka === null) { toast("Délku napiš jako minuty:sekundy, třeba 12:34.", "varovani"); return; }
      hotove = { titulek: $("#rsHTit").value.trim(), hrac: $("#rsHHrac").value.trim(), delka, delkaText: text, porovnat: true }; vykresli(); $("#rsHVysledek").scrollIntoView({ block: "nearest" });
    } else if (e.target.id === "rsVahy") {
      const v = vahyZForm(); if (!J.platneVahy(v)) { toast("Váhy musí být celá čísla a dohromady dát 100.", "varovani"); return; }
      nast.vahy = v; if (ulozNastaveni()) toast("Váhy jsou uložené, skóre se přepočítalo.");
    } else if (e.target.id === "rsPrispevek") {
      const x = { id: novyKlic(), platforma: $("#rsPPl").value, nazev: $("#rsPNaz").value.trim(), datum: $("#rsPDat").value, zhlednuti: Number($("#rsPZhl").value), zapsano: new Date().toISOString() }; if (!x.nazev || !Number.isInteger(x.zhlednuti)) return;
      nast.prispevky.push(x); if (!ulozNastaveni()) { nast.prispevky.pop(); return; } zkontrolujPrispevek(x); vykresli();
    } else if (e.target.id === "rsSerie") zalozSerii();
    else if (e.target.id === "rsKanal") { const i = $("#rsKanalVstup"); if (await spustStahovani({ pridat: i.value.trim() })) i.value = ""; }
  });
  document.addEventListener("dh:zalozka", (e) => { if (dlg.open) dlg.close(); if (e.detail !== "rust") return; predvypln(); vykresli(); nactiData(); });
  dlg.addEventListener("close", () => {
    if (dlg.open) return; if (f?.zmena) { rozepsany = f; window.DHToast?.('Změny nejsou uložené. <button type="button" class="rs-pouzit" data-rs-zpet>Vrátit se k nim</button>', "varovani", 12000); vykresli(); } f = null;
  });
  document.addEventListener("click", (e) => { if (e.target.closest("#toasty [data-rs-zpet]") && rozepsany) { window.DHShell?.jdi("rust"); klik(e); } });
  document.addEventListener("dh:plan", vykresli);
  if (!$("#zalozkaRust").hidden) { predvypln(); vykresli(); nactiData(); }
}
window.DHRust = { smiDal, otevri, nactiData, get data() { return yt; } };
init();
})();
