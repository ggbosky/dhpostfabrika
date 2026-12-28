// Růst: banka námětů se skóre, kontrola duplicit a data z YouTube.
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
let pohled = "namety", filtr = "napad", yt = { stav: "nic", videa: [], kanaly: [], cas: null, chyba: "" }, f = null, hotove = null;

function nactiNastaveni() {
  let v = {}; try { v = JSON.parse(localStorage.getItem(KLIC)) || {}; } catch { /* poškozené nastavení = výchozí */ }
  return { ...v, vahy: J.platneVahy(v.vahy) ? v.vahy : J.vychoziVahy() };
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
    yt = { stav: v ? "ok" : "prazdno", videa: v?.videa || [], kanaly: k || [], cas: v?.aktualizovano || null, chyba: "" };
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

function smiDal(p) {
  const r = J.smiDoVyroby(p.rust, nast.vahy);
  if (!r.ok) { const je = window.DHPlan.polozky().some((x) => x.id === p.id); if (!je) toast(`${esc(r.proc)} Ohodnoť ho v sekci <b>Růst</b>.`, "varovani"); else setTimeout(() => { window.DHShell?.jdi("rust"); otevri(p.id); toast(esc(r.proc), "varovani"); }, 0); }
  return r.ok;
}

function radekNametu(p) {
  const s = J.skore(p.rust?.body, nast.vahy), nic = s.chybi.length === J.KRITERIA.length, vym = p.rust?.vymena;
  const info = [vym ? "výměna titulku a náhledu" : p.rust?.hrac, p.datum ? `termín ${den(`${p.datum}T12:00`)}` : "bez termínu", !vym && !nic && s.chybi.length ? `nehodnoceno ${s.chybi.length} z ${J.KRITERIA.length}` : "", !vym && p.rust?.duvod && s.celkem < J.HRANICE ? "výjimka s důvodem" : ""].filter(Boolean);
  return `<div class="rs-radek"><div class="rs-body ${vym || nic || s.celkem < J.HRANICE ? "malo" : ""}">${vym || nic ? "–" : s.celkem}<small>${vym ? "" : nic ? "bez skóre" : "ze 100"}</small></div>
    <div><b>${esc(p.nazev || "Bez názvu")}</b><small>${esc(info.join(" · "))}</small></div>
    <div class="rs-akce radek"><button type="button" class="btn small ghost" data-rs-otevri="${esc(p.id)}">Otevřít</button>${p.stav === "napad" ? `<button type="button" class="btn small" data-rs-vyroba="${esc(p.id)}">Do výroby</button>` : ""}</div></div>`;
}
const FILTRY = { napad: "Náměty", vyroba: "Ve výrobě", publikovano: "Vydané" };
const patri = (p) => (filtr === "vyroba" ? ["rozpracovano", "hotovo"].includes(p.stav) : p.stav === filtr);
function htmlNamety() {
  const v = namety().filter(patri).sort((a, b) => J.skore(b.rust?.body, nast.vahy).celkem - J.skore(a.rust?.body, nast.vahy).celkem || (b.vytvoreno || 0) - (a.vytvoreno || 0));
  return `<div class="card"><div class="rs-hlava"><h2>Banka námětů</h2><div class="radek"><select id="rsFiltr" aria-label="Které náměty ukázat">${Object.entries(FILTRY).map(([k, n]) => `<option value="${k}"${k === filtr ? " selected" : ""}>${n} (${namety().filter((p) => { const z = filtr; filtr = k; const r = patri(p); filtr = z; return r; }).length})</option>`).join("")}</select><button type="button" class="btn small" data-rs-novy>Nový námět</button></div></div>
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
  const p = uz || window.DHPlan.pridej({ ...data, format: "youtube", zadani: f && !f.id ? f.poznamky : "" });
  hotove = null; pohled = "namety"; filtr = uz ? (["rozpracovano", "hotovo"].includes(uz.stav) ? "vyroba" : "napad") : "napad";
  vykresli(); otevri(p.id); toast(uz ? "Výměna u tohohle videa už je založená." : "Místo nového videa je v bance výměna titulku a náhledu.");
}

// ------------------------------------------------------------ okno námětu --
function otevri(id = null, vychozi = {}) {
  const p = id ? window.DHPlan.polozky().find((x) => x.id === id) : null, r = p?.rust || {};
  f = { id: p?.id || null, titulek: p?.nazev || "", hrac: r.hrac || "", klub: r.klub || "", rok: r.rok || "", datum: p?.datum || "", poznamky: p?.zadani || "", body: { ...(r.body || {}) }, duvod: r.duvod || "", vymena: r.vymena || null, puvodni: r.puvodni, vim: !!r.vim, stav: p?.stav || "napad", ...vychozi };
  vykresliDialog(); const d = $("#rustDialog"); if (!d.open) d.showModal(); d.scrollTop = 0;
}
const shodyF = () => (f.vymena ? [] : J.najdiDuplicity(f, moje()));
function htmlNapoveda(k) {
  const n = J.napoveda(k.id, f, { videa: yt.stav === "ok" ? yt.videa : [], mediany: mediany() }), max = nast.vahy[k.id];
  return `${esc(n.text)}${n.videa ? ` ${n.videa.map((x) => `<a href="https://www.youtube.com/watch?v=${esc(x.video.id)}" target="_blank" rel="noopener">${esc(x.video.titulek)}</a> (${esc(nazevKanalu(x.video.kanal))}, ${krat(x.nasobek)})`).join(", ")}.` : ""}${n.podil !== null ? ` <button type="button" class="rs-pouzit" data-rs-navrh="${k.id}" data-podil="${n.podil}">Dát ${Math.round(n.podil * max)} b.</button>` : ""}`;
}
function vykresliDialog() {
  const v = f.vymena && yt.videa.find((x) => x.id === f.vymena);
  $("#rustForm").innerHTML = `<div class="dlg-hlava"><span>${f.vymena ? "Výměna titulku a náhledu" : f.id ? "Námět" : "Nový námět"}</span><button type="button" class="dlg-zavrit" data-zavrit aria-label="Zavřít">×</button></div>
    ${f.vymena ? `${v ? videoHtml(v) : `<p>Původní video: <a href="https://www.youtube.com/watch?v=${esc(f.vymena)}" target="_blank" rel="noopener">${esc(f.puvodni?.titulek || f.vymena)}</a></p>`}
      <div class="radek"><a class="btn small ghost" href="https://studio.youtube.com/video/${esc(f.vymena)}/edit" target="_blank" rel="noopener">Otevřít v YouTube Studiu</a><button type="button" class="btn small ghost" data-jdi="miniatury">Navrhnout náhled</button></div>` : ""}
    <label>${f.vymena ? "Nový titulek" : "Pracovní titulek"}<input data-rs-p="titulek" value="${esc(f.titulek)}" placeholder="např. Útěk Petra Nedvěda v 17 letech"></label>
    ${f.vymena ? "" : `<div class="dva"><label>Hráč<input data-rs-p="hrac" value="${esc(f.hrac)}" placeholder="jméno a příjmení"></label><label>Klub<input data-rs-p="klub" value="${esc(f.klub)}" placeholder="nepovinné"></label></div>`}
    <div class="dva">${f.vymena ? "" : `<label>Rok události<input data-rs-p="rok" value="${esc(f.rok)}" inputmode="numeric" maxlength="4" placeholder="např. 1989"></label>`}<label>Termín vydání<input type="date" data-rs-p="datum" value="${esc(f.datum)}"></label></div>
    <label>Poznámky<textarea data-rs-p="poznamky" rows="3">${esc(f.poznamky)}</textarea></label>
    ${f.vymena ? "" : `<div><h3>Podobná videa na kanálu</h3><div id="rsShody" aria-live="polite"></div></div>
      <div><h3>Skóre</h3>${J.KRITERIA.map((k) => { const max = nast.vahy[k.id], p = f.body[k.id], b = p == null ? "" : Math.round(p * max); return `<div class="rs-krit"><label class="rs-nazev" for="rsB_${k.id}">${k.nazev}</label><input type="range" min="0" max="${max}" value="${b || 0}" data-rs-b="${k.id}" aria-label="${k.nazev}, body posuvníkem"><input type="number" id="rsB_${k.id}" min="0" max="${max}" value="${b}" placeholder="0–${max}" data-rs-b="${k.id}"><p data-rs-nap="${k.id}"></p></div>`; }).join("")}</div>
      <label id="rsDuvodObal">Proč to točit i pod ${J.HRANICE} bodů<textarea data-rs-p="duvod" rows="2" placeholder="aspoň ${J.MIN_DUVOD} znaků">${esc(f.duvod)}</textarea></label>`}
    <div class="rs-soucet"><p id="rsZprava" role="status" hidden></p><strong id="rsSoucet"></strong>${f.id ? '<button type="button" class="btn small ghost" data-rs-smaz>Smazat</button>' : ""}<button type="button" class="btn small ghost" data-rs-uloz>Uložit</button>${f.stav === "napad" ? '<button type="button" class="btn small" data-rs-uloz="vyroba">Do výroby</button>' : ""}</div>`;
  obnovDialog();
}
// Přepočítá jen výsledky, aby se psaní v polích nepřerušilo.
function obnovDialog() {
  if (!f || !$("#rsSoucet")) return;
  if (f.vymena) { $("#rsSoucet").textContent = ""; return; }
  const s = J.skore(f.body, nast.vahy), sh = yt.stav === "ok" ? shodyF() : [], silna = sh.some((d) => d.sila === "shoda"), psal = f.titulek.trim() || f.hrac.trim();
  $("#rsShody").innerHTML = `${psal ? htmlShody(sh, "Žádné podobné video na kanálu jsem nenašel.") : '<p class="muted">Napiš titulek nebo hráče a hned to porovnám.</p>'}${silna ? `<label class="check" style="margin-top:8px"><input type="checkbox" id="rsVim"${f.vim ? " checked" : ""}> Vím o tom a chci natočit nové video</label>` : ""}`;
  for (const k of J.KRITERIA) $(`[data-rs-nap="${k.id}"]`).innerHTML = htmlNapoveda(k);
  $("#rsDuvodObal").hidden = s.celkem >= J.HRANICE;
  $("#rsSoucet").innerHTML = `${s.celkem} <small>ze 100${s.chybi.length ? `, nehodnoceno ${s.chybi.length} z ${J.KRITERIA.length}` : ""}</small>`;
}
function ulozF(vyroba) {
  if (!f.titulek.trim()) { toast("Napiš titulek námětu.", "varovani"); $('[data-rs-p="titulek"]').focus(); return; }
  if (!f.vymena && f.rok && !/^(18|19|20)\d\d$/.test(f.rok)) { toast("Rok události napiš čtyřmi číslicemi.", "varovani"); return; }
  if (!f.vim && yt.stav === "ok" && shodyF().some((d) => d.sila === "shoda")) { toast("Tohle téma už na kanálu máš. Vyměň titulek a náhled, nebo potvrď, že chceš nové video.", "varovani"); $("#rsVim")?.scrollIntoView({ block: "center" }); return; }
  const pred = f.id && window.DHPlan.polozky().find((x) => x.id === f.id);
  const rust = f.vymena ? { ...pred?.rust, vymena: f.vymena } : { ...pred?.rust, hrac: f.hrac.trim(), klub: f.klub.trim(), rok: f.rok, body: f.body, duvod: f.duvod.trim(), vim: f.vim, ...(yt.stav === "ok" ? {} : { neporovnano: true }) };
  if (yt.stav === "ok") delete rust.neporovnano;
  const smi = J.smiDoVyroby(rust, nast.vahy), data = { nazev: f.titulek.trim(), datum: f.datum, zadani: f.poznamky.trim(), rust };
  if (vyroba && smi.ok) data.stav = "rozpracovano";
  if (f.id) window.DHPlan.zmen(f.id, data); else f.id = window.DHPlan.pridej({ ...data, format: "youtube" }).id;
  if (vyroba && !smi.ok) { vykresliDialog(); $('[data-rs-p="duvod"]')?.focus(); toast(`Uloženo, ale do výroby ještě nejde. ${esc(smi.proc)}`, "varovani"); return; }
  $("#rustDialog").close(); toast(vyroba ? "Námět je ve výrobě." : yt.stav === "ok" || f.vymena ? "Námět je uložený." : "Námět je uložený. S tvými videi se porovná, až budou stažená data."); f = null;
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
const POHLEDY = { namety: ["Náměty", htmlNamety], duplicity: ["Duplicity", htmlDuplicity], nastaveni: ["Nastavení", htmlNastaveni] };
function vykresli() {
  const el = $("#rustObsah"); if (!el || $("#zalozkaRust").hidden) return;
  el.innerHTML = `<nav class="rs-menu" aria-label="Části sekce Růst">${Object.entries(POHLEDY).map(([k, [n]]) => `<button type="button" class="${k === pohled ? "on" : ""}" data-rs-pohled="${k}"${k === pohled ? ' aria-current="page"' : ""}>${n}</button>`).join("")}</nav>${POHLEDY[pohled][1]()}`;
  soucetVah();
}

function klik(e) {
  const t = e.target.closest("button"); if (!t) return; const d = t.dataset;
  if (d.rsPohled) { pohled = d.rsPohled; return vykresli(); }
  if (d.rsNovy !== undefined) return otevri();
  if (d.rsOtevri) return otevri(d.rsOtevri);
  if (d.rsVyroba) { const p = window.DHPlan.polozky().find((x) => x.id === d.rsVyroba); if (p && smiDal(p)) { window.DHPlan.zmen(p.id, { stav: "rozpracovano" }); toast("Námět je ve výrobě."); } return; }
  if (d.rsVymena) return zalozVymenu(d.rsVymena);
  if (d.rsObnov !== undefined) return nactiData(true);
  if (d.rsOdebrat) { if (confirm(`Přestat sledovat kanál ${nazevKanalu(d.rsOdebrat)}? Stažená data zůstanou.`)) spustStahovani({ odebrat: d.rsOdebrat }); return; }
  if (d.rsVychozi !== undefined) { for (const k of J.KRITERIA) $(`[data-rs-vaha="${k.id}"]`).value = k.vaha; return soucetVah(); }
  if (d.rsNavrh) { f.body[d.rsNavrh] = Number(d.podil); $$(`[data-rs-b="${d.rsNavrh}"]`).forEach((x) => { x.value = Math.round(d.podil * nast.vahy[d.rsNavrh]); }); return obnovDialog(); }
  if (d.rsUloz !== undefined) return ulozF(d.rsUloz === "vyroba");
  if (d.rsSmaz !== undefined) { if (confirm(`Smazat námět „${f.titulek}“? Vrátit to nepůjde.`)) { window.DHPlan.smaz(f.id); $("#rustDialog").close(); f = null; } }
}
function init() {
  const el = $("#rustObsah"), dlg = $("#rustDialog"); let cekam = null;
  el.addEventListener("click", klik); dlg.addEventListener("click", klik);
  dlg.addEventListener("input", (e) => {
    const z = $("#rsZprava"); if (z) z.hidden = true;
    const d = e.target.dataset;
    if (d.rsP) f[d.rsP] = e.target.value;
    else if (d.rsB) { const max = nast.vahy[d.rsB], prazdne = e.target.value === "", b = Math.min(max, Math.max(0, Math.round(+e.target.value) || 0)); if (prazdne || !max) delete f.body[d.rsB]; else f.body[d.rsB] = b / max; $$(`[data-rs-b="${d.rsB}"]`, dlg).forEach((x) => { if (x !== e.target) x.value = prazdne ? (x.type === "range" ? 0 : "") : b; }); }
    else if (e.target.id === "rsVim") { f.vim = e.target.checked; return; }
    clearTimeout(cekam); cekam = setTimeout(obnovDialog, 200);
  });
  dlg.addEventListener("change", (e) => { const id = e.target.dataset.rsB; if (id && e.target.type === "number" && e.target.value !== "") e.target.value = Math.round((f.body[id] || 0) * nast.vahy[id]); });
  el.addEventListener("input", (e) => { if (e.target.dataset.rsVaha) soucetVah(); });
  el.addEventListener("change", (e) => {
    if (e.target.id === "rsFiltr") { filtr = e.target.value; vykresli(); }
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
    } else if (e.target.id === "rsKanal") { const i = $("#rsKanalVstup"); if (await spustStahovani({ pridat: i.value.trim() })) i.value = ""; }
  });
  document.addEventListener("dh:zalozka", (e) => { if (dlg.open) dlg.close(); if (e.detail !== "rust") return; vykresli(); nactiData(); });
  dlg.addEventListener("close", () => { if (!dlg.open) f = null; });
  document.addEventListener("dh:plan", vykresli);
  if (!$("#zalozkaRust").hidden) { vykresli(); nactiData(); }
}
window.DHRust = { smiDal, otevri, nactiData, get data() { return yt; } };
init();
})();
