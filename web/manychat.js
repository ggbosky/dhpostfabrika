// ManyChat + růst účtu: každý obsah končí výzvou „Napiš SLOVO do komentářů“, ManyChat pošle do zpráv slíbený bonus.
// Tady je seznam všech klíčových slov (s texty do ManyChatu), návod na nastavení a plán růstu na 30 dní.
// Postup podle marketingskills (Corey Haines, MIT): social, short-form-video, lead-magnets, marketing-psychology,
// community-marketing, co-marketing, marketing-loops.
(() => {
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const AI = () => window.DHAI;
const toast = (t, d) => window.DHToast?.(t, d);

const KLIC = "dhpf_manychat";
const KLIC_PRAVIDLA = "dhpf_kom_pravidla"; // sdílené s Profil → komentáře (odpovídání na klíčová slova)
const KLIC_RUST = "dhpf_rust_plan";
const nacti = (k, v) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? v; } catch { return v; } };
const ulozLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* plné úložiště */ } };

// ------------------------------------------------------------ pravidla pro AI --
const PRAVIDLA_MC = `MANYCHAT (komentář → automatická soukromá zpráva). Obsah končí JEDNOU výzvou s klíčovým slovem:
- "slovo": JEDNO slovo VERZÁLKAMI bez diakritiky, 3–10 znaků, přímo z tématu (příjmení, klub, místo, událost: JAGR, NAGANO, HASEK,
  KOMETA, ZLATO). Ne obecná slova (INFO, ANO, HOKEJ, CHCI). Musí se dát napsat na mobilu bez chyby.
- "odmena": co přijde do zpráv, 3–8 slov. Musí to být HOTOVÝ obsah, který se celý vejde do zprávy: pokračování příběhu, které se
  do postu nevešlo · 5 dalších faktů, které skoro nikdo nezná · zákulisí (co se dělo v kabině / po zápase) · kvízová otázka s odpovědí ·
  kde se dá celý zápas/dokument zhlédnout. NIKDY nesliby, které účet nesplní (PDF, tapety, výhry, slevy, soutěže).
- Věta výzvy: „Napiš SLOVO do komentářů a pošlu ti do zpráv ODMENA.“ Jedna věta, bez emoji, bez vykřičníku.
- "dm" = text soukromé zprávy: krátký pozdrav, pak CELÁ odměna (konkrétní fakta, jména, čísla, max 850 znaků), na konci jedna věta
  „Sleduj Deník hokeje, ať ti neuteče další příběh.“ a tip na jiné slovo z jiného příběhu, pokud ho znáš (smyčka). Žádné odkazy.
- "verejne" = 3 krátké varianty veřejné odpovědi pod komentář (max 60 znaků, různé, česky, třeba „Posláno, mrkni do zpráv.“).`;

// Marketing playbook (destilát skills) je v ai.js, aby šel do všech promptů; tady jen nadčasovost navíc.
const MARKETING = `${window.DHAI?.MARKETING || ""}
- NADČASOVOST: obsah musí fungovat i za rok, ať ho jde kdykoli znovu sdílet a ManyChat ho posílá dál. Žádné „dnes“, „letos“,
  aktuální tabulky ani výsledky posledního kola. Piš konkrétní roky.
- Jen jedna výzva na obsah (klíčové slovo pro ManyChat).`;

// ------------------------------------------------------------ úložiště --
const bezDiakritiky = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
const cisteSlovo = (s) => bezDiakritiky(s).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);

function seznam() { return nacti(KLIC, []); }

function uloz(mc, zdroj = "") {
  const slovo = cisteSlovo(mc?.slovo);
  if (slovo.length < 2) return null;
  const zaznam = {
    slovo, tema: String(mc.tema || "").slice(0, 120), odmena: String(mc.odmena || "").trim(),
    verejne: (mc.verejne || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 3),
    dm: String(mc.dm || "").trim(), zdroj, datum: new Date().toISOString().slice(0, 10),
  };
  const s = seznam().filter((x) => x.slovo !== slovo);
  s.unshift(zaznam);
  ulozLS(KLIC, s.slice(0, 200));
  // stejné slovo i do pravidel komentářů (Profil → odpovídání), ať se dá odpovídat i ručně bez ManyChatu
  if (zaznam.dm) {
    const pr = nacti(KLIC_PRAVIDLA, [{ slovo: "ZDROJ", posli: "Zdroje k příspěvku: (sem vlož odkazy, ze kterých jsi čerpal)" }]).filter((x) => cisteSlovo(x.slovo) !== slovo);
    pr.unshift({ slovo, posli: zaznam.dm });
    ulozLS(KLIC_PRAVIDLA, pr.slice(0, 100));
  }
  window.dispatchEvent(new CustomEvent("dhpf-manychat", { detail: zaznam }));
  vykresliSeznam();
  return zaznam;
}

function odeber(slovo) {
  ulozLS(KLIC, seznam().filter((x) => x.slovo !== slovo));
  ulozLS(KLIC_PRAVIDLA, nacti(KLIC_PRAVIDLA, []).filter((x) => cisteSlovo(x.slovo) !== slovo));
  window.dispatchEvent(new CustomEvent("dhpf-manychat", { detail: null }));
  vykresliSeznam();
}

// „Napiš JAGR do komentářů a pošlu ti do zpráv …“ → { slovo, odmena, radek }
function zTextu(text) {
  const radky = String(text || "").split(/\n/);
  for (const r of radky) {
    const m = r.match(/Napiš\s+(?:slovo\s+)?[„"«]?([A-Za-z0-9ÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýž]{2,12})[“"»]?\s+do\s+komentář\w*(?:[^.]*?pošlu\s+ti(?:\s+do\s+zpráv)?\s+([^.]+))?/i);
    if (m) return { slovo: cisteSlovo(m[1]), odmena: (m[2] || "").trim(), radek: r.trim() };
  }
  return null;
}
const vetaVyzvy = (mc) => `Napiš ${cisteSlovo(mc.slovo)} do komentářů a pošlu ti do zpráv ${String(mc.odmena || "bonus k příběhu").replace(/[.!\s]+$/, "")}.`;

// ------------------------------------------------------------ AI: ManyChat k textu --
const SCHEMA = {
  type: "object",
  properties: {
    slovo: { type: "string" }, odmena: { type: "string" },
    verejne: { type: "array", items: { type: "string" } }, dm: { type: "string" },
  },
  required: ["slovo", "odmena", "verejne", "dm"],
};

async function vygeneruj({ text, tema = "", slovo = "", odmena = "" }) {
  if (!AI()?.maKlic()) throw new Error("ManyChat texty píše AI – nastav klíč (Claude nebo Gemini).");
  const r = await AI().gemini({
    system: `Jsi community manager Instagramu @denik_hokeje (český hokej, historie a příběhy). Píšeš česky, věcně, bez emoji.\n\n${PRAVIDLA_MC}\n\n${AI().PRAVIDLA}`,
    zadani: `OBSAH (popisek / scénář):\n${String(text || "").slice(0, 3000)}\n${tema ? `\nTÉMA: ${tema}` : ""}\n` +
      (slovo ? `\nKlíčové slovo už je dané: ${cisteSlovo(slovo)}${odmena ? `, slíbená odměna: ${odmena}` : ""}. Nech ho a napiš k němu zprávu a odpovědi.` : "\nVymysli klíčové slovo, odměnu, zprávu a odpovědi.") +
      `\nOdměna musí být jiná informace než ta, co už je v obsahu – doplněk, pokračování nebo zákulisí. Fakta jen ověřitelná; co si nejsi jistý, vynech.`,
    schema: SCHEMA,
    teplota: 0.7,
  });
  return { ...r, slovo: cisteSlovo(slovo || r.slovo), odmena: odmena || r.odmena, tema };
}

// Doplní/nahradí řádek výzvy v popisku (před hashtagy).
function vlozVyzvu(text, mc) {
  const veta = vetaVyzvy(mc);
  const stary = zTextu(text);
  if (stary) return String(text).replace(stary.radek, veta);
  const casti = String(text || "").split(/\n\s*\n/);
  const iTagy = casti.findIndex((c) => /^\s*(#[\p{L}\p{N}_]+\s*)+$/u.test(c) || /^ℹ️/.test(c.trim()));
  if (iTagy < 0) return [...casti, veta].join("\n\n");
  casti.splice(iTagy, 0, veta);
  return casti.join("\n\n");
}

function boxHtml(mc) {
  const id = `mc${Math.random().toString(36).slice(2, 8)}`;
  return `<div class="mc-box">
    <div class="tn-radek"><b>⚡ ManyChat: ${esc(mc.slovo)}</b><span class="muted">→ ${esc(mc.odmena)}</span></div>
    <label>Klíčové slovo (ManyChat → Keywords)<input id="${id}s" readonly value="${esc(mc.slovo)}"></label>
    <label>Zpráva do DM (ManyChat → Send message)<textarea id="${id}d" rows="5">${esc(mc.dm)}</textarea></label>
    <label>Veřejné odpovědi pod komentář (ManyChat → Reply to comment, náhodně)<textarea id="${id}v" rows="3">${esc((mc.verejne || []).join("\n"))}</textarea></label>
    <div class="tn-radek"><button type="button" class="tn-btn" data-kopiruj="#${id}s">📋 Slovo</button><button type="button" class="tn-btn" data-kopiruj="#${id}d">📋 Zpráva</button><button type="button" class="tn-btn" data-kopiruj="#${id}v">📋 Odpovědi</button>
      <span class="muted">Uloženo do seznamu ManyChat (Profil → ManyChat).</span></div>
  </div>`;
}

// Tlačítko „⚡ ManyChat“ u každého popisku (ai.js → pripojNastroje).
async function proPopisek(ta, tlacitko, stav) {
  const puvodni = tlacitko.textContent;
  tlacitko.disabled = true; tlacitko.textContent = "Píšu…";
  try {
    const dane = zTextu(ta.value);
    const mc = await vygeneruj({ text: ta.value, slovo: dane?.slovo || "", odmena: dane?.odmena || "" });
    const novy = vlozVyzvu(ta.value, mc);
    ta.value = novy;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    const z = uloz(mc, ta.id);
    let box = ta.parentElement.querySelector(`.mc-misto[data-pro="${ta.id}"]`);
    if (!box) {
      box = document.createElement("div");
      box.className = "mc-misto"; box.dataset.pro = ta.id;
      (ta.nextElementSibling?.classList.contains("text-nastroje") ? ta.nextElementSibling : ta).insertAdjacentElement("afterend", box);
    }
    box.innerHTML = boxHtml(z || mc);
    if (stav) stav.textContent = `Výzva „${mc.slovo}“ je v popisku, texty pro ManyChat dole ✓`;
  } catch (e) {
    if (stav) stav.textContent = e.message;
  } finally { tlacitko.disabled = false; tlacitko.textContent = puvodni; }
}

// ------------------------------------------------------------ panel v Profilu --
function exportText() {
  return seznam().map((x) => `KLÍČOVÉ SLOVO: ${x.slovo}\nTéma: ${x.tema || "-"}\nOdměna: ${x.odmena}\n\nZPRÁVA (DM):\n${x.dm}\n\nODPOVĚDI POD KOMENTÁŘ:\n${(x.verejne || []).join("\n")}\n`).join("\n------------------------------\n\n");
}

function vykresliSeznam() {
  const el = $("#mcSeznam");
  if (!el) return;
  const s = seznam();
  el.innerHTML = s.length ? s.map((x) => `<details class="mc-polozka"><summary><b>${esc(x.slovo)}</b> <span class="muted">${esc(x.odmena)} · ${esc(x.datum)}</span></summary>
      ${boxHtml(x)}<button type="button" class="btn small ghost" data-mc-smaz="${esc(x.slovo)}">Odebrat</button></details>`).join("")
    : '<p class="muted">Zatím žádná klíčová slova. Vzniknou samy u reelů a carouselů s výzvou „ManyChat“, nebo tlačítkem ⚡ ManyChat pod popiskem.</p>';
}

// poslední zadaná čísla (výchozí: ~4000 → minimum 6500, cíl 10 000)
const cisla = () => ({ ted: 4000, min: 6500, cil: 10000, ...nacti("dhpf_rust_cisla", {}) });

function vykresliPanel() {
  const misto = $("#manychatObsah");
  if (!misto || misto.dataset.hotovo) return;
  misto.dataset.hotovo = "1";
  misto.innerHTML = `<div class="card">
    <h2>⚡ ManyChat – klíčová slova <span class="muted">komentář → automatická zpráva → nový sledující</span></h2>
    <p class="muted">Každý reel a carousel končí výzvou „Napiš SLOVO do komentářů“. Komentáře zvednou dosah (algoritmus je bere jako silný signál)
      a ManyChat pošle do zpráv slíbený bonus. Obsah je nadčasový, takže funguje i za půl roku – stačí nechat automatizaci zapnutou.</p>
    <div class="tn-radek"><button type="button" class="btn small" id="mcExport">📋 Zkopírovat všechna slova pro ManyChat</button>
      <button type="button" class="btn small ghost" id="mcStahnout">⬇ Stáhnout jako text</button></div>
    <div id="mcSeznam" style="margin-top:12px"></div>
    <details class="muted" style="margin-top:14px"><summary><b>Jak to nastavit v ManyChatu (jednou, ~15 minut)</b></summary>
      <ol>
        <li>manychat.com → přihlásit přes Instagram (účet musí být Profesionální – Tvůrce nebo Firma) → v Instagramu povol „Povolit přístup ke zprávám“ (Nastavení → Zprávy a odpovědi na příběhy → Ovládací prvky zpráv → Připojené nástroje).</li>
        <li><b>Automation → New Automation → Start from scratch → trigger „User comments on your Post or Reel“</b>.</li>
        <li>Vyber příspěvek (nebo „Any Post or Reel“ pro všechna slova najednou) a do <b>Keywords</b> vlož slovo z tohoto seznamu.</li>
        <li>Zapni <b>Reply to comment publicly</b> a vlož 3 odpovědi (ManyChat je střídá – Instagram nemá rád stejnou odpověď pořád dokola).</li>
        <li>Akce <b>Send Message</b>: první zpráva s tlačítkem („Pošli mi to“) – Instagram dovolí po komentáři jen jednu zprávu, tlačítko otevře konverzaci.
          Po kliknutí pošli <b>Zprávu (DM)</b> z tohoto seznamu.</li>
        <li>Volitelně krok <b>„Ask to follow“</b> před odměnou (ManyChat zkontroluje, jestli sleduje) – tím se z komentářů stávají sledující.</li>
        <li>Zapni automatizaci (Set Live). U každého nového slova jen přidej keyword do stejné automatizace nebo zkopíruj automatizaci.</li>
      </ol>
      <p>Zdarma verze ManyChatu stačí na začátek (limit kontaktů). Odpovídej na komentáře i ručně v prvních 30–60 minutách po zveřejnění – to dosah zvedne nejvíc.</p></details>
  </div>
  <div class="card">
    <h2>🚀 Plán růstu na 30 dní <span class="muted">podle dat účtu a marketingskills</span></h2>
    <div class="dva" style="max-width:860px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><label>Teď sledujících<input id="mcTed" type="number" min="0" value="${esc(cisla().ted)}"></label><label>Minimum za 30 dní<input id="mcMin" type="number" min="1" value="${esc(cisla().min)}"></label><label>Cíl za 30 dní<input id="mcCil" type="number" min="1" value="${esc(cisla().cil)}"></label></div>
    <div class="tn-radek" style="margin-top:8px"><button type="button" class="btn" id="mcPlan">🚀 Vytvořit plán na 30 dní</button>
      <button type="button" class="btn ghost" id="mcDoPlanu" hidden>📅 Vložit do Plánu publikace</button><span class="muted" id="mcPlanStav"></span></div>
    <div id="mcPlanVysledek" style="margin-top:12px"></div>
  </div>`;
  vykresliSeznam();
  const ulozeny = nacti(KLIC_RUST, null);
  if (ulozeny) vykresliPlan(ulozeny);
  misto.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.mcSmaz) { if (confirm(`Odebrat slovo ${b.dataset.mcSmaz}?`)) odeber(b.dataset.mcSmaz); return; }
    if (b.id === "mcExport") { try { await navigator.clipboard.writeText(exportText()); toast?.("Zkopírováno ✓"); } catch { stahni(); } return; }
    if (b.id === "mcStahnout") { stahni(); return; }
    if (b.id === "mcPlan") return vytvorPlan(b);
    if (b.id === "mcDoPlanu") return doPlanu();
  });
}

function stahni() {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([exportText()], { type: "text/plain;charset=utf-8" })), download: "manychat-klicova-slova.txt" });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ------------------------------------------------------------ plán růstu --
const SCHEMA_PLAN = {
  type: "object",
  properties: {
    realita: { type: "string" },
    pilire: { type: "array", items: { type: "object", properties: { nazev: { type: "string" }, podil: { type: "integer" }, proc: { type: "string" } }, required: ["nazev", "podil", "proc"] } },
    denni_rutina: { type: "array", items: { type: "string" } },
    spoluprace: { type: "array", items: { type: "string" } },
    dny: {
      type: "array",
      items: {
        type: "object",
        properties: {
          den: { type: "integer" }, format: { type: "string" }, tema: { type: "string" }, hacek: { type: "string" },
          slovo: { type: "string" }, odmena: { type: "string" }, proc: { type: "string" },
        },
        required: ["den", "format", "tema", "hacek", "slovo", "odmena", "proc"],
      },
    },
    milniky: { type: "array", items: { type: "object", properties: { den: { type: "integer" }, cil: { type: "string" } }, required: ["den", "cil"] } },
  },
  required: ["realita", "pilire", "denni_rutina", "spoluprace", "dny", "milniky"],
};

function dataUctu() {
  const d = window.DHStatistiky?.data?.();
  const posty = (d?.posty || []).filter(() => d.zdroj !== "demo");
  if (!posty.length) return "Statistiky nejsou načtené. Známé: nejlepší post „Jak jednička draftu 1986 skončila na úplném dně?“ ~3000 zobrazení a 74 interakcí; reels se štítkovým háčkem (‚Žena v televizi‘) ~300–400 zobrazení, polovina od nesledujících.";
  const sk = (p) => (p.ulozeni || 0) * 3 + (p.sdileni || 0) * 4 + (p.komentare || 0) * 2 + (p.likes || 0);
  return "Nejlepší posty účtu:\n" + [...posty].sort((a, b) => sk(b) - sk(a)).slice(0, 8)
    .map((p) => `- ${String(p.popisek || p.text || "").split("\n")[0].slice(0, 90)} | dosah ${p.dosah || "?"}, uložení ${p.ulozeni || 0}, sdílení ${p.sdileni || 0}, komentáře ${p.komentare || 0}`).join("\n");
}

async function vytvorPlan(b) {
  const stav = $("#mcPlanStav");
  if (!AI()?.maKlic()) { stav.innerHTML = 'Potřebuje AI klíč – <a href="#" data-jdi-na-ai>nastavit</a>.'; return; }
  const ted = Number($("#mcTed").value) || 0, cil = Number($("#mcCil").value) || 10000;
  const min = Math.min(cil, Number($("#mcMin").value) || cil);
  ulozLS("dhpf_rust_cisla", { ted, min, cil });
  b.disabled = true; stav.textContent = "AI skládá plán… (20–60 s)";
  try {
    const r = await AI().gemini({
      system: `Jsi growth stratég Instagramu pro @denik_hokeje (český a slovenský hokej, historie a příběhy, reels z autentických záběrů a carousely).
Aplikace umí: dokumentární reels 20–45 s s hlasem a titulky, carousely, promo grafiky hráčů, stories, výročí. Komentáře obsluhuje ManyChat (klíčové slovo → DM).
${MARKETING}

${PRAVIDLA_MC}

PRAVIDLA PLÁNU (short-form video skill):
- Formát se hledá testováním: denně 1 reel + 1 carousel; po týdnu zdvojnásob formát, který nejvíc ukládají/sdílí, a 1 z 5 postů dál testuj nový.
- Reels 20–30 s, háček do 1,5 s, titulky, obálka s otázkou/kontrastem. Instagram „Zkušební reels“ (Trial reels) ukazuje jen nesledujícím – používej je na testy háčků.
- Témata NADČASOVÁ (příběhy, rekordy, pády a návraty, zákulisí, „co se stalo s…“), ať se dají sdílet kdykoli a ManyChat funguje měsíce.
- Spolupráce (co-marketing): Collab posty s českými/slovenskými hokejovými účty a fanouškovskými stránkami klubů – sdílený dosah obou publik.
- Komunita: 30 minut denně – odpovědět na všechny komentáře do hodiny, 10 hodnotných komentářů pod velkými hokejovými účty (ne „super post“).
- Žádné nákupy sledujících, žádné follow/unfollow, žádná automatizovaná interakce mimo ManyChat (porušuje pravidla Instagramu).
- ÚČET UŽ MÁ ${ted} SLEDUJÍCÍCH – využij je jako startovní motor: obsah, který současní sledující pošlou dál (sdílení do DM a stories),
  remaky nejlepších starých postů (stejné téma, nový háček a formát reel), připnuté 3 nejlepší posty, stories s anketou a odkazem na nový reel,
  série na pokračování („díl 1/5“ – lidi sledují, aby jim neutekl další díl), ManyChat DM končí tipem na další slovo (smyčka).
- "realita" = upřímné zhodnocení: ${ted} → minimum ${min}, cíl ${cil} sledujících za 30 dní. Kolik nových sledujících denně to znamená,
  kolik zobrazení od nesledujících je potřeba při běžném převodu, co je realistické a na čem to stojí (virální reel, spolupráce). Bez slibů.`,
      zadani: `DATA ÚČTU:\n${dataUctu()}\n\nTeď ${ted} sledujících, minimum ${min} a cíl ${cil} za 30 dní (to je +${Math.max(0, min - ted)} až +${Math.max(0, cil - ted)}, tj. ${Math.round(Math.max(0, min - ted) / 30)}–${Math.round(Math.max(0, cil - ted) / 30)} nových denně). Napiš plán: pilíře obsahu (s podílem v %), denní rutinu, 8 konkrétních nápadů na spolupráce (typy účtů a co nabídnout), 30 dní (každý den: formát reel/carousel/stories/collab, nadčasové téma, háček, klíčové slovo ManyChat a odměna, proč) a milníky (den 7, 14, 21, 30).`,
      schema: SCHEMA_PLAN,
      teplota: 0.8,
    });
    ulozLS(KLIC_RUST, { ...r, ted, min, cil, vytvoreno: new Date().toISOString().slice(0, 10) });
    vykresliPlan(nacti(KLIC_RUST, r));
    stav.textContent = "Plán je hotový ✓ Uložený v tomhle prohlížeči.";
  } catch (e) { stav.textContent = e.message; }
  finally { b.disabled = false; }
}

function vykresliPlan(r) {
  const el = $("#mcPlanVysledek");
  if (!el || !r) return;
  $("#mcDoPlanu").hidden = !r.dny?.length;
  el.innerHTML = `<div class="zprava varovani" style="display:block">${esc(r.realita)}</div>
    <h3 class="r-h3">Pilíře obsahu</h3><ul>${(r.pilire || []).map((p) => `<li><b>${esc(p.nazev)}</b> ${esc(p.podil)} % – ${esc(p.proc)}</li>`).join("")}</ul>
    <h3 class="r-h3">Každý den (30 min)</h3><ul>${(r.denni_rutina || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <h3 class="r-h3">Spolupráce</h3><ul>${(r.spoluprace || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <h3 class="r-h3">Milníky</h3><ul>${(r.milniky || []).map((m) => `<li>Den ${esc(m.den)}: ${esc(m.cil)}</li>`).join("")}</ul>
    <h3 class="r-h3">30 dní</h3>
    <div style="overflow-x:auto"><table class="mc-tabulka"><thead><tr><th>Den</th><th>Formát</th><th>Téma a háček</th><th>ManyChat</th></tr></thead><tbody>
    ${(r.dny || []).map((d) => `<tr><td>${esc(d.den)}</td><td>${esc(d.format)}</td><td><b>${esc(d.tema)}</b><br><span class="muted">${esc(d.hacek)}</span></td><td><b>${esc(cisteSlovo(d.slovo))}</b><br><span class="muted">${esc(d.odmena)}</span></td></tr>`).join("")}
    </tbody></table></div>`;
}

const FORMAT_PLANU = (f) => {
  const t = bezDiakritiky(f).toLowerCase();
  if (/reel|video/.test(t)) return "reels";
  if (/carousel|karusel/.test(t)) return "carousel";
  if (/promo/.test(t)) return "promo";
  if (/vyroci/.test(t)) return "vyroci";
  if (/post|collab|foto/.test(t)) return "post";
  return "jine";
};

function doPlanu() {
  const r = nacti(KLIC_RUST, null);
  const P = window.DHPlan;
  if (!r?.dny?.length) return;
  if (!P?.pridej) { toast?.("Plán publikace se nenačetl – obnov stránku."); return; }
  if (!confirm(`Přidat ${r.dny.length} položek do Plánu publikace (od dneška)?`)) return;
  const start = new Date(); start.setHours(12, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, "0");
  for (const d of r.dny) {
    const datum = new Date(start); datum.setDate(start.getDate() + Math.max(0, (Number(d.den) || 1) - 1));
    P.pridej({
      nazev: d.tema, format: FORMAT_PLANU(d.format), stav: "napad",
      datum: `${datum.getFullYear()}-${pad(datum.getMonth() + 1)}-${pad(datum.getDate())}`,
      zadani: `${d.tema}\nHáček: ${d.hacek}\nManyChat: napiš ${cisteSlovo(d.slovo)} → ${d.odmena}\nFormát: ${d.format}\n${d.proc}`,
    });
  }
  toast?.(`Do Plánu publikace přidáno ${r.dny.length} položek ✓`);
}

// Popisek obsahuje „Napiš SLOVO do komentářů…“, ale ManyChat k tomu slovu ještě nemá zprávu → upozorni u nástrojů popisku.
let hlidac = 0;
function zkontrolujPopisek(ta) {
  const box = ta?.id && ta.parentElement?.querySelector(`.text-nastroje[data-pro="${ta.id}"]`);
  if (!box) return;
  const v = zTextu(ta.value);
  let el = box.querySelector(".mc-hlidac");
  const chybi = v?.slovo && !seznam().some((x) => x.slovo === v.slovo && x.dm);
  if (!chybi) { el?.remove(); return; }
  if (!el) { el = document.createElement("div"); el.className = "mc-hlidac muted"; box.appendChild(el); }
  el.textContent = `⚡ Slovo ${v.slovo} ještě nemá zprávu pro ManyChat – klikni na „⚡ ManyChat“.`;
}

function init() {
  vykresliPanel();
  document.addEventListener("input", (e) => {
    if (e.target.tagName !== "TEXTAREA") return;
    clearTimeout(hlidac); hlidac = setTimeout(() => zkontrolujPopisek(e.target), 400);
  });
  window.addEventListener("dhpf-manychat", () => document.querySelectorAll(".mc-hlidac").forEach((el) => {
    const ta = document.getElementById(el.closest(".text-nastroje")?.dataset.pro || "");
    if (ta) zkontrolujPopisek(ta);
  }));
  document.addEventListener("dh:zalozka", (e) => { if (e.detail === "profil") vykresliPanel(); });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

window.DHManyChat = { PRAVIDLA_MC, MARKETING, uloz, seznam, zTextu, vetaVyzvy, vlozVyzvu, vygeneruj, proPopisek, boxHtml, cisteSlovo };
})();
