// Profil a komentáře: optimalizace bia (jméno, 3 řádky bia, odkaz, připnuté příspěvky podle statistik)
// a odpovídání na komentáře (AI navrhne odpověď i zprávu, ty schválíš, odešle se přes Instagram API nebo zkopíruje).
// Postup inspirovaný skills „bio-profile-optimizer“ a „comment-responder“ (Ootto-AI/claude-content-skills, MIT).
(() => {
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const AI = () => window.DHAI;
const ST = () => window.DHStatistiky;
const toast = (t, d) => window.DHToast?.(t, d);

const KLIC_PROFIL = "dhpf_profil";
const KLIC_PRAVIDLA = "dhpf_kom_pravidla";
const KLIC_VYRIZENE = "dhpf_kom_vyrizene";
const nacti = (k, v) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? v; } catch { return v; } };
const uloz = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* plné úložiště */ } };

const profil = Object.assign({ jmeno: "Deník hokeje", bio: "", odkaz: "", cil: "sledovat", poznamka: "", vysledek: null }, nacti(KLIC_PROFIL, {}));
let pravidla = nacti(KLIC_PRAVIDLA, [
  { slovo: "ZDROJ", posli: "Zdroje k příspěvku: (sem vlož odkazy, ze kterých jsi čerpal)" },
]);
let vyrizene = new Set(nacti(KLIC_VYRIZENE, []));
let komentare = []; // { id, text, autor, cas, postId, postOdkaz, postPopisek, navrh }
let vykresleno = false;

const CILE = {
  sledovat: "aby návštěvník profilu začal sledovat (hlavní cíl)",
  youtube: "aby šel na YouTube kanál Deník hokeje",
  web: "aby klikl na odkaz v biu (web / linktree)",
  spoluprace: "aby se ozvaly kluby a značky kvůli spolupráci",
};

function zprava(sel, text, druh = "") {
  const el = $(sel);
  if (!el) return;
  el.innerHTML = text;
  el.className = "zprava " + druh;
  el.hidden = !text;
}

// ---------------------------------------------------------------- bio --

const skore = (p) => (p.ulozeni || 0) * 3 + (p.sdileni || 0) * 4 + (p.komentare || 0) * 2 + (p.likes || 0) + (p.dosah || 0) / 50;

function nejlepsiPosty() {
  const d = ST()?.data?.();
  const posty = (d?.posty || []).filter((p) => d.zdroj !== "demo");
  return [...posty].sort((a, b) => skore(b) - skore(a)).slice(0, 15);
}

const SCHEMA_BIO = {
  type: "object",
  properties: {
    test: { type: "object", properties: { verdikt: { type: "string" }, chybi: { type: "array", items: { type: "string" } } }, required: ["verdikt", "chybi"] },
    jmena: { type: "array", items: { type: "object", properties: { text: { type: "string" }, proc: { type: "string" } }, required: ["text", "proc"] } },
    bia: { type: "array", items: { type: "object", properties: { radky: { type: "array", items: { type: "string" } }, proc: { type: "string" } }, required: ["radky", "proc"] } },
    odkaz: { type: "object", properties: { co: { type: "string" }, proc: { type: "string" } }, required: ["co", "proc"] },
    pripnout: { type: "array", items: { type: "object", properties: { index: { type: "integer" }, role: { type: "string" }, proc: { type: "string" } }, required: ["index", "role", "proc"] } },
    highlights: { type: "array", items: { type: "object", properties: { nazev: { type: "string" }, obsah: { type: "string" } }, required: ["nazev", "obsah"] } },
    tipy: { type: "array", items: { type: "string" } },
  },
  required: ["test", "jmena", "bia", "odkaz", "pripnout", "highlights", "tipy"],
};

async function optimalizujBio() {
  if (!AI()?.maKlic()) { zprava("#pfBioZprava", 'Potřebuje AI klíč (Claude nebo Gemini). <a href="#" data-jdi-na-ai>Nastavit</a>', "chyba"); return; }
  Object.assign(profil, { jmeno: $("#pfJmeno").value.trim(), bio: $("#pfBio").value.trim(), odkaz: $("#pfOdkaz").value.trim(), cil: $("#pfCil").value, poznamka: $("#pfPoznamka").value.trim() });
  uloz(KLIC_PROFIL, profil);
  const posty = nejlepsiPosty();
  const d = ST()?.data?.();
  const b = $("#pfOptimalizuj");
  b.disabled = true; b.textContent = "Přemýšlím…";
  zprava("#pfBioZprava", "AI rozebírá profil a nejlepší příspěvky… (10–30 s)");
  try {
    const seznam = posty.map((p, i) => `${i}. [${p.typ}] ${p.datum.slice(0, 10)} – „${(p.popisek || "").split("\n")[0].slice(0, 110)}“ · dosah ${p.dosah ?? "?"}, uložení ${p.ulozeni ?? "?"}, sdílení ${p.sdileni ?? "?"}, komentáře ${p.komentare ?? "?"}, lajky ${p.likes ?? "?"}`).join("\n");
    const r = await AI().gemini({
      system: `Jsi stratég Instagram profilů. Účet: Deník hokeje (@${d?.profil?.jmeno || "denik_hokeje"}) – česky psané příběhy z historie hokeje, rekordy, legendy, výročí (posty, carousely, reels, YouTube).
Profil má jediný úkol: během 3 sekund říct návštěvníkovi, co tu dostane, a přimět ho sledovat.
PRAVIDLA:
- Pole „Jméno“ je ve vyhledávání Instagramu – má obsahovat klíčová slova, která lidé hledají (např. „Deník hokeje | Historie hokeje“). Max 64 znaků. Dej 3 varianty.
- Bio = přesně 3 krátké řádky, celkem max 150 znaků včetně mezer a emoji:
  1. pro koho to je + co dostane (konkrétně, ne „vše o hokeji“),
  2. důkaz nebo co nás odlišuje (pravdivé – jen to, co plyne z dat nebo zadání; NIKDY si nevymýšlej čísla sledujících ani ocenění),
  3. jedna výzva (co má udělat) – směřuje k odkazu nebo ke sledování.
  Smí obsahovat max 2–3 emoji jako odrážky. Dej 3 varianty, každou jiným úhlem.
- Odkaz: jeden cíl, žádný rozcestník s 10 odkazy. Řekni co tam dát a proč.
- Připnout 3 příspěvky z dodaného seznamu (index): role „důkaz“ (největší dosah – ukáže, že účet táhne), „to nej, co umíme“ (nejvíc uložení/sdílení – signature formát), „vstupní příběh“ (nejlepší pro nového člověka, chytne ho a chce víc). Pořadí = jak mají být připnuté zleva. Pokud seznam chybí, vrať prázdné pole.
- Highlights (zvýrazněné stories): 3–5 názvů (max 12 znaků) + co v nich má být.
- 3sekundový test aktuálního bia: verdikt jednou větou + co chybí.
- tipy: 3 konkrétní kroky, které profil zlepší (žádné obecnosti).
Česky, věcně, bez anglických buzzwordů.`,
      zadani: `AKTUÁLNÍ PROFIL:\nJméno: ${profil.jmeno || "(nevyplněno)"}\nBio: ${profil.bio || "(nevyplněno)"}\nOdkaz: ${profil.odkaz || "(žádný)"}\nCíl profilu: ${CILE[profil.cil] || CILE.sledovat}\n${profil.poznamka ? `Poznámka od autora: ${profil.poznamka}\n` : ""}${d?.profil?.sledujici ? `Sledující: ${d.profil.sledujici}, příspěvků: ${d.profil.prispevku}\n` : ""}\nNEJLEPŠÍ PŘÍSPĚVKY PODLE STATISTIK:\n${seznam || "(statistiky nejsou načtené)"}`,
      schema: SCHEMA_BIO,
      teplota: 0.8,
    });
    profil.vysledek = { ...r, posty: posty.map((p) => ({ id: p.id, typ: p.typ, popisek: (p.popisek || "").split("\n")[0].slice(0, 90), odkaz: p.odkaz, nahled: p.nahled, dosah: p.dosah, ulozeni: p.ulozeni })), cas: Date.now() };
    uloz(KLIC_PROFIL, profil);
    vykresliBio();
    zprava("#pfBioZprava", "Hotovo ✓ Vyber variantu, zkopíruj ji a vlož v Instagramu: Upravit profil.", "ok");
  } catch (e) {
    zprava("#pfBioZprava", esc(e.message), "chyba");
  } finally {
    b.disabled = false; b.textContent = "✨ Optimalizovat profil";
  }
}

function vykresliBio() {
  const r = profil.vysledek;
  const el = $("#pfBioVysledek");
  if (!r) { el.innerHTML = ""; return; }
  let n = 0;
  const kopie = (text) => { const id = `pfK${++n}`; return `<textarea hidden id="${id}">${esc(text)}</textarea><button type="button" class="btn small ghost" data-kopiruj="#${id}">📋</button>`; };
  const bio = (r.bia || []).map((b) => (b.radky || []).join("\n"));
  el.innerHTML = `
    <div class="pf-test"><b>3sekundový test současného bia:</b> ${esc(r.test?.verdikt || "")}
      ${(r.test?.chybi || []).length ? `<ul>${r.test.chybi.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}</div>
    <h3 class="pf-h3">Jméno (hledá se podle něj)</h3>
    ${(r.jmena || []).map((j) => `<div class="pf-varianta"><div><b>${esc(j.text)}</b> <small class="muted">${j.text.length}/64</small><p class="muted">${esc(j.proc)}</p></div>${kopie(j.text)}</div>`).join("")}
    <h3 class="pf-h3">Bio (3 řádky, max 150 znaků)</h3>
    ${(r.bia || []).map((b, i) => `<div class="pf-varianta"><div><pre class="pf-bio">${esc(bio[i])}</pre><small class="${[...bio[i]].length > 150 ? "pf-moc" : "muted"}">${[...bio[i]].length}/150 znaků</small><p class="muted">${esc(b.proc)}</p></div>${kopie(bio[i])}</div>`).join("")}
    <h3 class="pf-h3">Odkaz v biu</h3>
    <div class="pf-varianta"><div><b>${esc(r.odkaz?.co || "")}</b><p class="muted">${esc(r.odkaz?.proc || "")}</p></div></div>
    <h3 class="pf-h3">Připnout (zleva doprava)</h3>
    ${(r.pripnout || []).length && r.posty?.length ? `<div class="pf-pripnute">${r.pripnout.slice(0, 3).map((x, i) => { const p = r.posty[x.index]; if (!p) return ""; return `
      <a class="pf-pin" ${p.odkaz ? `href="${esc(p.odkaz)}" target="_blank" rel="noopener"` : ""}>
        <span class="pf-pin-cislo">${i + 1}</span>
        ${p.nahled ? `<img src="${esc(p.nahled)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="pf-pin-prazdny">${esc(p.typ)}</span>`}
        <b>${esc(x.role)}</b><small>${esc(p.popisek)}</small><small class="muted">${esc(x.proc)}</small>
      </a>`; }).join("")}</div>` : '<p class="muted">Pro doporučení připnutých příspěvků načti nejdřív data ve <a href="#statistiky" data-jdi="statistiky">Statistikách</a> (Instagram API nebo CSV).</p>'}
    <h3 class="pf-h3">Zvýrazněné stories</h3>
    <div class="pf-highlights">${(r.highlights || []).map((h) => `<div class="pf-hl"><span>${esc(h.nazev)}</span><small class="muted">${esc(h.obsah)}</small></div>`).join("")}</div>
    ${(r.tipy || []).length ? `<h3 class="pf-h3">Další kroky</h3><ol class="pf-tipy">${r.tipy.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}`;
}

// ---------------------------------------------------------- komentáře --

function ulozPravidla() { uloz(KLIC_PRAVIDLA, pravidla); }
function vykresliPravidla() {
  $("#pfPravidla").innerHTML = pravidla.map((p, i) => `
    <div class="pf-pravidlo" data-i="${i}">
      <input data-pole="slovo" value="${esc(p.slovo)}" placeholder="slovo, např. ZDROJ">
      <input data-pole="posli" value="${esc(p.posli)}" placeholder="co poslat do zpráv (text nebo odkaz)">
      <button type="button" class="btn small ghost" data-smaz-pravidlo="${i}" aria-label="Smazat">✕</button>
    </div>`).join("") || '<p class="muted">Žádná pravidla – AI bude jen odpovídat.</p>';
}

async function nactiKomentare() {
  const st = ST();
  if (!st?.maToken()) { zprava("#pfKomZprava", 'Pro načtení komentářů je potřeba připojit Instagram ve <a href="#statistiky" data-jdi="statistiky">Statistikách</a>. Nebo komentáře vlož ručně níže.', "varovani"); return; }
  const b = $("#pfNacist");
  b.disabled = true;
  zprava("#pfKomZprava", "Načítám příspěvky a komentáře…");
  try {
    const { host, id, profil: ja } = await st.zjistiUcet();
    const muj = (ja?.username || st.data()?.profil?.jmeno || "").toLowerCase();
    const pocet = +$("#pfPocetPostu").value || 10;
    const media = (await st.api(host, `${id}/media`, { fields: "id,caption,permalink,comments_count,timestamp", limit: pocet })).data || [];
    const nove = [];
    for (const m of media.filter((x) => x.comments_count > 0)) {
      zprava("#pfKomZprava", `Načítám komentáře… ${nove.length} zatím`);
      let j;
      try { j = await st.api(host, `${m.id}/comments`, { fields: "id,text,username,timestamp,like_count,replies{id,text,username}", limit: 50 }); }
      catch (e) { if (e.kod === 10 || /oprávnění/.test(e.message)) throw new Error("Token nemá oprávnění ke komentářům – při generování tokenu přidej instagram_business_manage_comments (u přihlášení přes Facebook instagram_manage_comments)."); throw e; }
      for (const k of j.data || []) {
        if ((k.username || "").toLowerCase() === muj) continue;
        const odpovezeno = (k.replies?.data || []).some((x) => (x.username || "").toLowerCase() === muj);
        if (odpovezeno || vyrizene.has(k.id)) continue;
        nove.push({ id: k.id, text: k.text || "", autor: k.username || "", cas: k.timestamp, lajky: k.like_count || 0, postId: m.id, postOdkaz: m.permalink, postPopisek: (m.caption || "").slice(0, 600), api: true });
      }
    }
    komentare = nove.sort((a, b) => new Date(b.cas) - new Date(a.cas));
    vykresliKomentare();
    zprava("#pfKomZprava", komentare.length ? `Načteno ${komentare.length} komentářů bez odpovědi ✓ Klikni na <b>✍️ Navrhnout odpovědi</b>.` : "Všechny komentáře z posledních příspěvků už mají odpověď 👍", "ok");
  } catch (e) {
    zprava("#pfKomZprava", esc(e.message), "chyba");
  } finally {
    b.disabled = false;
  }
}

function zRucnihoVlozeni() {
  const radky = $("#pfRucne").value.split("\n").map((r) => r.trim()).filter(Boolean);
  komentare = radky.map((r, i) => {
    const m = r.match(/^@?([\w.]{2,30})\s*[:\-–]\s*(.+)$/);
    return { id: `rucne-${Date.now()}-${i}`, autor: m ? m[1] : "", text: m ? m[2] : r, postPopisek: $("#pfRucnePost").value.trim(), api: false };
  });
  vykresliKomentare();
  zprava("#pfKomZprava", `${komentare.length} komentářů připraveno ✓ Klikni na <b>✍️ Navrhnout odpovědi</b>.`, "ok");
}

const SCHEMA_ODPOVEDI = {
  type: "object",
  properties: {
    odpovedi: { type: "array", items: { type: "object", properties: {
      i: { type: "integer" },
      druh: { type: "string", enum: ["otázka", "pochvala", "žádost", "oprava faktu", "názor", "kritika", "spam"] },
      odpoved: { type: "string" },
      zprava: { type: "string" },
      pravidlo: { type: "string" },
      clovek: { type: "boolean" },
      proc: { type: "string" },
    }, required: ["i", "druh", "odpoved", "zprava", "pravidlo", "clovek", "proc"] } },
  },
  required: ["odpovedi"],
};

async function navrhniOdpovedi() {
  if (!komentare.length) { zprava("#pfKomZprava", "Nejdřív načti nebo vlož komentáře.", "chyba"); return; }
  if (!AI()?.maKlic()) { zprava("#pfKomZprava", 'Potřebuje AI klíč (Claude nebo Gemini). <a href="#" data-jdi-na-ai>Nastavit</a>', "chyba"); return; }
  const b = $("#pfNavrhni");
  b.disabled = true; b.textContent = "Píšu…";
  const ton = $("#pfTon").value;
  try {
    const davky = [];
    for (let i = 0; i < komentare.length; i += 25) davky.push(komentare.slice(i, i + 25).map((k, j) => ({ ...k, i: i + j })));
    let hotovo = 0;
    for (const davka of davky) {
      zprava("#pfKomZprava", `AI píše odpovědi… ${hotovo} / ${komentare.length}`);
      const posty = [...new Set(davka.map((k) => k.postPopisek).filter(Boolean))];
      const r = await AI().gemini({
        system: `Jsi community manager Instagramu Deník hokeje (česky psané příběhy z historie hokeje). Odpovídáš na komentáře jménem účtu.
TÓN: ${ton}. Lidsky, krátce (max 220 znaků), bez korporátních frází („Děkujeme za váš komentář“ je zakázané). Max 1 emoji, často žádné.
JAZYK: odpověz jazykem komentáře (česky, slovensky, anglicky…). Tykej, pokud komentující netyká jinak.
PRAVIDLA KLÍČOVÝCH SLOV (komentář obsahuje slovo nebo o tu věc žádá → "pravidlo" = to slovo, veřejná odpověď řekne, že to posíláš do zpráv, "zprava" = text do soukromé zprávy, který obsahuje přesně to, co pravidlo posílá, s krátkým poděkováním):
${pravidla.filter((p) => p.slovo && p.posli).map((p) => `- „${p.slovo}“ → pošli: ${p.posli}`).join("\n") || "- (žádná pravidla)"}
- Veřejná odpověď NIKDY neobsahuje odkaz (v komentářích nejsou klikací). Odkaz patří jen do "zprava".
- Když komentář o něco žádá a žádné pravidlo neodpovídá, "zprava" nech prázdnou a napiš, že to zjistíš / doplníš – a "clovek" = true.
FAKTA: nikdy si nevymýšlej. Odpovídej jen z popisku příspěvku nebo z jistých, obecně známých faktů. Když si nejsi jistý, "clovek" = true.
"clovek" = true taky u: oprava faktu, ostrá kritika, stížnost, cokoli citlivého (úmrtí, zranění, politika), spolupráce/obchod.
Spam, reklama a urážky: druh "spam", odpoved prázdná, clovek false, proc „skrýt / ignorovat“.
Otázky odpověz rovnou a můžeš přidat jednu otázku zpět, ať se rozjede diskuse. Pochvala: poděkuj konkrétně (ne „díky moc!“), případně ji rozviň.
"proc" = 3–8 slov pro autora, proč takhle.`,
        zadani: `${posty.length ? `POPISKY PŘÍSPĚVKŮ (kontext):\n${posty.map((p, i) => `[P${i}] ${p}`).join("\n\n")}\n\n` : ""}KOMENTÁŘE:\n${davka.map((k) => `${k.i}. @${k.autor || "?"}${k.postPopisek ? ` [P${posty.indexOf(k.postPopisek)}]` : ""}: ${k.text}`).join("\n")}`,
        schema: SCHEMA_ODPOVEDI,
        teplota: 0.7,
      });
      for (const o of r.odpovedi || []) if (komentare[o.i]) komentare[o.i].navrh = { ...o, schvaleno: !o.clovek && o.druh !== "spam" };
      hotovo += davka.length;
      vykresliKomentare();
    }
    const kCloveku = komentare.filter((k) => k.navrh?.clovek).length;
    zprava("#pfKomZprava", `Hotovo ✓ Projdi odpovědi, uprav, co chceš, a odešli.${kCloveku ? ` <b>${kCloveku}×</b> je označeno „rozhodni sám“ – tam AI neví jistě.` : ""}`, kCloveku ? "varovani" : "ok");
  } catch (e) {
    zprava("#pfKomZprava", esc(e.message), "chyba");
  } finally {
    b.disabled = false; b.textContent = "✍️ Navrhnout odpovědi";
  }
}

function vykresliKomentare() {
  const el = $("#pfKomentare");
  const api = ST()?.maToken();
  $("#pfOdeslatVse").hidden = !komentare.some((k) => k.navrh && k.api);
  el.innerHTML = komentare.map((k, i) => {
    const n = k.navrh;
    return `<div class="pf-kom ${n?.clovek ? "pf-clovek" : ""} ${k.hotovo ? "pf-hotovo" : ""}" data-i="${i}">
      <div class="pf-kom-hlava">
        <b>@${esc(k.autor || "?")}</b>
        ${n ? `<span class="pf-druh">${esc(n.druh)}</span>` : ""}
        ${n?.clovek ? '<span class="pf-druh pf-druh-clovek">rozhodni sám</span>' : ""}
        ${n?.pravidlo ? `<span class="pf-druh pf-druh-pravidlo">🔑 ${esc(n.pravidlo)}</span>` : ""}
        ${k.postOdkaz ? `<a class="muted" href="${esc(k.postOdkaz)}" target="_blank" rel="noopener">příspěvek ↗</a>` : ""}
        ${k.hotovo ? '<span class="pf-druh pf-druh-ok">✓ vyřízeno</span>' : ""}
      </div>
      <p class="pf-kom-text">${esc(k.text)}</p>
      ${n ? `
        <label>Veřejná odpověď <small class="muted">${esc(n.proc || "")}</small><textarea rows="2" data-pole="odpoved" id="pfOdp${i}">${esc(n.odpoved)}</textarea></label>
        ${n.zprava || n.pravidlo ? `<label>Soukromá zpráva (DM) – to, o co si napsal<textarea rows="2" data-pole="zprava" id="pfDm${i}">${esc(n.zprava)}</textarea></label>` : ""}
        <div class="akce pf-kom-akce">
          ${k.api ? `<label class="check"><input type="checkbox" data-schvalit ${n.schvaleno ? "checked" : ""}> schváleno k odeslání</label>` : ""}
          <button type="button" class="btn small ghost" data-kopiruj="#pfOdp${i}">📋 Odpověď</button>
          ${n.zprava ? `<button type="button" class="btn small ghost" data-kopiruj="#pfDm${i}">📋 Zpráva</button>` : ""}
          ${k.api && api ? `<button type="button" class="btn small" data-odeslat="odpoved">↪ Odpovědět</button>` : ""}
          ${k.api && api && n.zprava ? `<button type="button" class="btn small ghost" data-odeslat="zprava">✉️ Poslat do zpráv</button>` : ""}
          <button type="button" class="btn small ghost" data-vyrizeno>✓ Vyřízeno</button>
        </div>` : ""}
    </div>`;
  }).join("") || "";
}

async function odesli(i, co, bezPotvrzeni = false) {
  const k = komentare[i];
  const st = ST();
  if (!k?.navrh || !st) return false;
  const text = (co === "zprava" ? k.navrh.zprava : k.navrh.odpoved || "").trim();
  if (!text) { toast("Text je prázdný.", "info"); return false; }
  if (!bezPotvrzeni && !confirm(`${co === "zprava" ? "Poslat soukromou zprávu" : "Veřejně odpovědět"} @${k.autor}:\n\n„${text}“`)) return false;
  try {
    const { host, id } = await st.zjistiUcet();
    if (co === "zprava") {
      // „private reply“ – soukromá odpověď na komentář (jde jen do 7 dnů od komentáře, jen jedna)
      await st.api(host, `${id}/messages`, { recipient: { comment_id: k.id }, message: { text } }, "POST");
      k.dmPoslana = true;
    } else {
      await st.api(host, `${k.id}/replies`, { message: text }, "POST");
      k.odpovezeno = true;
    }
    if (k.odpovezeno && (!k.navrh.zprava || k.dmPoslana)) oznacVyrizeno(i);
    else vykresliKomentare();
    toast(co === "zprava" ? "Zpráva odeslána ✓" : "Odpověď odeslána ✓");
    return true;
  } catch (e) {
    const zpr = e.kod === 10 || /oprávnění|permission/i.test(e.message)
      ? (co === "zprava" ? "Token nemá oprávnění posílat zprávy (instagram_business_manage_messages) – zprávu zkopíruj a pošli ručně." : "Token nemá oprávnění odpovídat (instagram_business_manage_comments) – odpověď zkopíruj a vlož ručně.")
      : e.message;
    toast(esc(zpr), "chyba");
    return false;
  }
}

function oznacVyrizeno(i) {
  const k = komentare[i];
  k.hotovo = true;
  vyrizene.add(k.id);
  uloz(KLIC_VYRIZENE, [...vyrizene].slice(-3000));
  vykresliKomentare();
}

async function odesliVse() {
  const fronta = komentare.map((k, i) => ({ k, i })).filter(({ k }) => k.api && k.navrh?.schvaleno && !k.hotovo && (k.navrh.odpoved || "").trim());
  if (!fronta.length) { toast("Žádná schválená odpověď k odeslání.", "info"); return; }
  const dm = fronta.filter(({ k }) => (k.navrh.zprava || "").trim()).length;
  if (!confirm(`Odeslat ${fronta.length} schválených odpovědí${dm ? ` a ${dm} soukromých zpráv` : ""}? Každá se zveřejní pod tvým účtem.`)) return;
  let ok = 0;
  for (const { k, i } of fronta) {
    if (await odesli(i, "odpoved", true)) ok++;
    if ((k.navrh.zprava || "").trim()) await odesli(i, "zprava", true);
    await new Promise((r) => setTimeout(r, 1200)); // šetrně k limitům API
  }
  zprava("#pfKomZprava", `Odesláno ${ok} / ${fronta.length} odpovědí ✓`, ok === fronta.length ? "ok" : "varovani");
}

// -------------------------------------------------------------- stránka --

function vykresli() {
  if (vykresleno) { vykresliKomentare(); return; }
  vykresleno = true;
  const d = ST()?.data?.();
  $("#profilObsah").innerHTML = `
  <div class="pf-mrizka">
    <div class="card">
      <h2>👤 Bio a profil <span class="muted">z návštěv udělá sledující</span></h2>
      <p class="muted" style="margin-top:0">Vyplň, co máš teď v profilu. AI navrhne jméno do vyhledávání, 3řádkové bio, odkaz a ${d?.posty?.length && d.zdroj !== "demo" ? `podle tvých ${d.posty.length} příspěvků ze Statistik` : "podle Statistik (až je načteš)"} i které 3 příspěvky připnout.</p>
      <label>Jméno v profilu (pole „Jméno“)<input id="pfJmeno" maxlength="64" value="${esc(profil.jmeno)}"></label>
      <label>Současné bio<textarea id="pfBio" rows="3" maxlength="300" placeholder="Zkopíruj bio z Instagramu">${esc(profil.bio)}</textarea></label>
      <label>Odkaz v biu<input id="pfOdkaz" value="${esc(profil.odkaz)}" placeholder="např. youtube.com/@denikhokeje"></label>
      <label>Co mají návštěvníci udělat<select id="pfCil">${Object.entries(CILE).map(([k, v]) => `<option value="${k}" ${k === profil.cil ? "selected" : ""}>${esc(v.replace(/^aby /, ""))}</option>`).join("")}</select></label>
      <label>Poznámka pro AI (nepovinné)<input id="pfPoznamka" value="${esc(profil.poznamka)}" placeholder="např. chystám e-shop, hlavní je YouTube…"></label>
      <div class="akce"><button type="button" class="btn" id="pfOptimalizuj">✨ Optimalizovat profil</button></div>
      <div class="zprava" id="pfBioZprava" hidden></div>
      <div id="pfBioVysledek"></div>
    </div>

    <div class="card">
      <h2>💬 Odpovědi na komentáře <span class="muted">každému odpoví, pošle, o co si napsal</span></h2>
      <p class="muted" style="margin-top:0">AI navrhne odpověď na každý komentář a u žádostí (např. „ZDROJ“) i soukromou zprávu s tím, co člověk chce. Nic se neodešle bez tebe – schválíš a odešleš jedním klikem (přes Instagram API), nebo zkopíruješ.</p>
      <h3 class="pf-h3">Klíčová slova → co poslat do zpráv</h3>
      <div id="pfPravidla"></div>
      <div class="akce" style="margin-top:6px"><button type="button" class="btn small ghost" id="pfPridatPravidlo">+ Pravidlo</button></div>
      <div class="pf-radek">
        <label>Tón<select id="pfTon"><option>přátelský fanoušek, znalý</option><option>věcný redaktor</option><option>vtipný, s nadhledem</option></select></label>
        <label>Kolik posledních příspěvků<select id="pfPocetPostu"><option value="5">5</option><option value="10" selected>10</option><option value="25">25</option></select></label>
      </div>
      <div class="akce">
        <button type="button" class="btn ghost" id="pfNacist">📥 Načíst z Instagramu</button>
        <button type="button" class="btn" id="pfNavrhni">✍️ Navrhnout odpovědi</button>
        <button type="button" class="btn" id="pfOdeslatVse" hidden>🚀 Odeslat schválené</button>
      </div>
      <details class="pf-rucne"><summary>…nebo vlož komentáře ručně</summary>
        <label>Komentáře (jeden na řádek, např. „pepa_hokej: Kde jste to vzali?“)<textarea id="pfRucne" rows="4"></textarea></label>
        <label>Popisek příspěvku (kontext, nepovinné)<textarea id="pfRucnePost" rows="2"></textarea></label>
        <div class="akce"><button type="button" class="btn small ghost" id="pfPouzitRucne">Použít</button></div>
      </details>
      <div class="zprava" id="pfKomZprava" hidden></div>
      <div id="pfKomentare"></div>
      <p class="muted pf-pozn">Plně automatické odpovídání 24/7 (bez otevřené aplikace) potřebuje server s webhooky a schválenou Meta aplikaci s oprávněními <i>instagram_business_manage_comments</i> a <i>instagram_business_manage_messages</i>. Tady odpovídáš ty, AI jen připraví text. Soukromá zpráva na komentář jde poslat jen jednou a do 7 dnů.</p>
    </div>
  </div>`;
  vykresliBio();
  vykresliPravidla();
  vykresliKomentare();

  $("#pfOptimalizuj").addEventListener("click", optimalizujBio);
  $("#pfNacist").addEventListener("click", nactiKomentare);
  $("#pfNavrhni").addEventListener("click", navrhniOdpovedi);
  $("#pfOdeslatVse").addEventListener("click", odesliVse);
  $("#pfPouzitRucne").addEventListener("click", zRucnihoVlozeni);
  $("#pfPridatPravidlo").addEventListener("click", () => { pravidla.push({ slovo: "", posli: "" }); ulozPravidla(); vykresliPravidla(); });
  $("#pfPravidla").addEventListener("input", (e) => {
    const r = e.target.closest(".pf-pravidlo");
    if (!r) return;
    pravidla[+r.dataset.i][e.target.dataset.pole] = e.target.value;
    ulozPravidla();
  });
  $("#pfPravidla").addEventListener("click", (e) => {
    const b = e.target.closest("[data-smaz-pravidlo]");
    if (!b) return;
    pravidla.splice(+b.dataset.smazPravidlo, 1); ulozPravidla(); vykresliPravidla();
  });
  ["#pfJmeno", "#pfBio", "#pfOdkaz", "#pfPoznamka", "#pfCil"].forEach((s) => $(s).addEventListener("change", () => {
    Object.assign(profil, { jmeno: $("#pfJmeno").value.trim(), bio: $("#pfBio").value.trim(), odkaz: $("#pfOdkaz").value.trim(), cil: $("#pfCil").value, poznamka: $("#pfPoznamka").value.trim() });
    uloz(KLIC_PROFIL, profil);
  }));
  const seznam = $("#pfKomentare");
  seznam.addEventListener("input", (e) => {
    const karta = e.target.closest(".pf-kom");
    const k = karta && komentare[+karta.dataset.i];
    if (!k?.navrh) return;
    if (e.target.dataset.pole) k.navrh[e.target.dataset.pole] = e.target.value;
    if (e.target.matches("[data-schvalit]")) k.navrh.schvaleno = e.target.checked;
  });
  seznam.addEventListener("click", (e) => {
    const karta = e.target.closest(".pf-kom");
    if (!karta) return;
    const i = +karta.dataset.i;
    const b = e.target.closest("[data-odeslat]");
    if (b) { b.disabled = true; odesli(i, b.dataset.odeslat).finally(() => { b.disabled = false; }); return; }
    if (e.target.closest("[data-vyrizeno]")) oznacVyrizeno(i);
  });
}

document.addEventListener("dh:zalozka", (e) => { if (e.detail === "profil") vykresli(); });
// ManyChat (manychat.js) ukládá klíčová slova i sem → načíst znovu
window.addEventListener("dhpf-manychat", () => { pravidla = nacti(KLIC_PRAVIDLA, pravidla); if ($("#pfPravidla")) vykresliPravidla(); });
window.DHProfil = { vykresli, get komentare() { return komentare; } };
})();
