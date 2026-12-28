// Výpočty sekce Růst. Spuštění: node --test tests/rust.test.js
const test = require("node:test"), assert = require("node:assert/strict"), path = require("node:path");
globalThis.window = globalThis;
require(path.join(__dirname, "../web/rust-jadro.js"));
const J = window.DHRustJadro, TED = Date.parse("2026-12-28T12:00:00Z");
const v = (id, titulek, zhlednuti = 1000, delka = 700, datum = "2026-10-01T18:00:00Z", kanal = "DH") => ({ id, titulek, zhlednuti, delka, datum, kanal });

test("medián: lichý, sudý, prázdný a chybějící čísla", () => {
  assert.equal(J.median([5, 1, 3]), 3); assert.equal(J.median([4, 1, 3, 2]), 2.5); assert.equal(J.median([100, 9, 20]), 20);
  assert.equal(J.median([]), null); assert.equal(J.median([null, undefined, NaN]), null); assert.equal(J.median([null, 7]), 7);
});
test("medián kanálu: jen posledních 12 měsíců a jen daný kanál", () => {
  const videa = [v("a", "", 100), v("b", "", 300), v("c", "", 9999, 700, "2025-12-01T00:00:00Z"), v("d", "", 8888, 700, "2026-11-01T00:00:00Z", "TM"), v("e", "", 777, 700, "2027-01-01T00:00:00Z")];
  assert.equal(J.medianKanalu(videa, "DH", TED), 200); assert.equal(J.medianKanalu(videa, "X", TED), null);
});
test("násobek: bez dat je null, ne nula", () => {
  assert.equal(J.nasobek(52882, 26441), 2); assert.equal(J.nasobek(0, 100), 0); assert.equal(J.nasobek(null, 100), null); assert.equal(J.nasobek(100, null), null); assert.equal(J.nasobek(100, 0), null);
});
test("skóre: součet, chybějící kritéria a změna vah", () => {
  const plne = { dukaz: 1, clovek: 1, zvrat: 1, vazba: 1, aktualnost: 1 };
  assert.deepEqual(J.skore(plne), { celkem: 100, chybi: [] });
  assert.deepEqual(J.skore({ dukaz: 0.5, clovek: 1 }), { celkem: 40, chybi: ["zvrat", "vazba", "aktualnost"] });
  assert.equal(J.skore({ clovek: 1 }, { ...J.vychoziVahy(), clovek: 40, dukaz: 15 }).celkem, 40);
  assert.equal(J.skore({ dukaz: 5, clovek: -1 }).celkem, 30);
  assert.ok(J.platneVahy(J.vychoziVahy())); assert.ok(!J.platneVahy({ ...J.vychoziVahy(), dukaz: 31 })); assert.ok(!J.platneVahy({}));
});
test("pod 60 bodů do výroby jen s důvodem", () => {
  assert.ok(J.smiDoVyroby({ body: { dukaz: 1, clovek: 1, vazba: 1 / 3 } }).ok); // přesně 60
  const malo = { body: { dukaz: 1, clovek: 1 } };
  assert.ok(!J.smiDoVyroby(malo).ok); assert.ok(!J.smiDoVyroby({ ...malo, duvod: "  chci  " }).ok); assert.ok(!J.smiDoVyroby(undefined).ok);
  assert.ok(J.smiDoVyroby({ ...malo, duvod: "Slíbili jsme ho divákům." }).vyjimka); assert.ok(J.smiDoVyroby({ vymena: "abc" }).ok);
});
test("skloňování jmen a klubů vede na stejný kmen", () => {
  for (const s of ["Jágr Jágra Jágrovi Jágrem Jágrův Jágrova", "Hašek Haška Haškovi Haškem", "Nedvěd Nedvěda Nedvědem", "Klíma Klímy Klímu Klímovi", "Čechmánek Čechmánka", "Novotný Novotného Novotným Novotnému", "Tichonov Tichonova Tichonovovi", "Bondra Bondrou Bondry", "Malkin Malkinem", "Murphy Murphyho", "Plzeň Plzně Plzni", "Pardubice Pardubicích", "Chára Cháru Chárovi", "Zedník Zedníka", "Krejčí Krejčího"]) {
    const k = new Set(s.split(" ").map(J.kmen)); assert.equal(k.size, 1, `${s}: ${[...k]}`);
  }
  assert.equal(new Set(["Jágr", "Hašek", "Nedvěd", "Klíma", "Svoboda", "Zedník", "Hejduk", "Chára"].map(J.kmen)).size, 8);
});
test("hráč v titulku: skloňování, jmenovci a obyčejná slova", () => {
  assert.equal(J.hracVTitulku("Petr Nedvěd", "Útěk Petra Nedvěda do Kanady"), "jiste");
  assert.equal(J.hracVTitulku("Zdeno Chára", "Zákrok, kvůli kterému Cháru vyšetřovala policie"), "prijmeni");
  assert.equal(J.hracVTitulku("Petr Svoboda", "Jak Vladimír Svoboda skončil"), null);
  assert.equal(J.hracVTitulku("Petr Svoboda", "Proč byla svoboda tak drahá"), null);
  assert.equal(J.hracVTitulku("", "Cokoliv"), null);
});
test("duplicity: hráč, klub, téma, titulek", () => {
  const videa = [v("ch1", "Zákrok, kvůli kterému Cháru vyšetřovala policie"), v("ch2", "Chára Z projektů na kapitána Bruins"), v("dr", "Jak jednička draftu skončila na ulici?"), v("pc", "Pardubice Mistrem Ligy 2010"), v("kl", "Co se skutečně stalo s Poldi Kladno?"), v("nv", "Útěk Petra Nedvěda")];
  const id = (n) => J.najdiDuplicity(n, videa).map((d) => `${d.video.id}:${d.sila}`);
  assert.deepEqual(id({ titulek: "Osud jedničky draftu na ulici" }), ["dr:shoda"]); // skutečný případ z kanálu
  assert.deepEqual(id({ titulek: "denik hokeje pardubice mistrem ligy 2010" }), ["pc:shoda"]);
  assert.deepEqual(id({ titulek: "Obr z Trenčína", hrac: "Zdeno Chára", klub: "Boston" }).sort(), ["ch1:mozna", "ch2:shoda"]);
  assert.deepEqual(id({ titulek: "V 17 letech utekl před režimem", hrac: "Petr Nedvěd" }), ["nv:shoda"]);
  assert.deepEqual(id({ titulek: "Jak Chára zlomil soupeře" }).sort(), ["ch1:mozna", "ch2:mozna"]); // jen příjmení v titulku
  assert.deepEqual(id({ titulek: "Milan Hejduk", hrac: "Milan Hejduk" }), []);
  assert.deepEqual(id({ titulek: "Zlatá éra Kladna", klub: "Kladno" }), []); // samotný klub nestačí
  assert.deepEqual(J.najdiDuplicity({ id: "nv", titulek: "Útěk Petra Nedvěda" }, videa), []); // video se neporovnává samo se sebou
});
test("duplicity: délka na sekundu", () => {
  const videa = [v("a", "Úplně jiné téma", 1, 754), v("b", "Milan Hejduk a jeho kolena", 1, 755), v("c", "Něco třetího", 1, 753)];
  const d = J.najdiDuplicity({ titulek: "Hejduk", hrac: "Milan Hejduk", delka: 754 }, videa);
  assert.deepEqual(d.map((x) => `${x.video.id}:${x.sila}`), ["b:shoda", "a:mozna"]);
  assert.match(d[1].duvody[0], /12:34/);
  assert.equal(J.sekundy("12:34"), 754); assert.equal(J.sekundy("1:02:03"), 3723); for (const x of ["", "12", "12:70", "a:b", "1:2:3:4"]) assert.equal(J.sekundy(x), null);
  assert.equal(J.cas(754), "12:34"); assert.equal(J.cas(3723), "1:02:03"); assert.equal(J.cas(null), "?");
});
test("nápověda: nevymýšlí si a počítá výročí", () => {
  assert.equal(J.napoveda("dukaz", { titulek: "x" }).podil, null);
  const videa = [v("t", "Příběh Petra Nedvěda", 90000, 700, "2026-05-01T00:00:00Z", "TM")];
  const n = J.napoveda("dukaz", { titulek: "Útěk", hrac: "Petr Nedvěd" }, { videa, mediany: { TM: 30000 }, ted: TED });
  assert.equal(n.podil, 1); assert.equal(n.videa[0].nasobek, 3);
  assert.equal(J.napoveda("dukaz", { titulek: "Milan Hejduk" }, { videa, mediany: { TM: 30000 } }).podil, 0);
  assert.equal(J.napoveda("clovek", { titulek: "Bitkaři NHL" }).podil, 0);
  assert.match(J.napoveda("clovek", { titulek: "Útěk Petra Nedvěda" }).text, /Petra Nedvěda/);
  const vyroci = (rok, datum) => J.napoveda("aktualnost", { rok, datum }, { ted: TED }).podil;
  assert.equal(vyroci(1997, "2027-02-14"), 1); assert.equal(vyroci(1992, "2027-02-14"), 0.7); assert.equal(vyroci(1998, "2027-02-14"), 0); assert.equal(vyroci("", "2027-02-14"), null); assert.equal(vyroci(2027, "2027-02-14"), null);
});

// ---------------------------------------------------------------- kroky 4–9
const H = 3600000, start = Date.parse("2026-12-01T18:00:00Z"), iso = (t) => new Date(t).toISOString();
const plna = { dukaz: 1, clovek: 1, zvrat: 1, vazba: 1, aktualnost: 1 };
const dilna = { tituly: ["Kam zmizel?", "", ""], nahledy: ["img1", null, null], texty: ["Kam zmizel", "", ""], vybrT: 0, vybrN: 0, kontrola: { oblicej: true, slova: true, otazka: true, slib: true } };

test("srovnání podle stáří: dopočet mezi snímky a velká mezera", () => {
  const vek = J.VEKY[0], video = { id: "a", datum: iso(start) }, sn = (...x) => x.map(([h, n]) => ({ cas: iso(start + h * H), zhlednuti: { a: n } }));
  assert.equal(J.vStari(video, vek, sn([12, 400], [36, 1000], [60, 2000], [84, 9000])), 1500);
  assert.equal(J.vStari(video, vek, sn([50, 1234])), null); // jediný snímek 50 h od vydání nestačí na poctivý odhad
  assert.equal(J.vStari(video, vek, sn([24, 100], [48, 1234])), 1234);
  assert.equal(J.vStari(video, vek, sn([10, 100], [90, 900])), null); assert.equal(J.vStari(video, vek, sn([10, 100], [30, 900])), null); assert.equal(J.vStari(video, vek, []), null);
});
test("srovnání podle stáří: málo dat, čekání, pokračování a výměna", () => {
  const ted = start + 40 * 24 * H, videa = [], snimky = [];
  const pridej = (id, n, posunDni = 0) => videa.push({ id, kanal: "DH", titulek: id, datum: iso(start + posunDni * 24 * H), konec: n });
  for (let i = 0; i < 5; i++) pridej(`s${i}`, 1000 + i * 100, i); pridej("top", 1900, 6); pridej("slabe", 700, 7); pridej("norm", 1300, 8);
  for (let d = 0; d <= 40; d++) snimky.push({ cas: iso(start + d * 24 * H), zhlednuti: Object.fromEntries(videa.filter((x) => Date.parse(x.datum) <= start + d * 24 * H).map((x) => [x.id, Math.min(1, (start + d * 24 * H - Date.parse(x.datum)) / (48 * H)) * x.konec])) });
  const p = (id, k = 0, t = ted, v = videa) => J.porovnejVek(videa.find((x) => x.id === id), v, snimky, J.VEKY[k], t);
  assert.equal(p("top").navrh, "pokracovani"); assert.equal(p("slabe").navrh, "vymena"); assert.equal(p("norm").navrh, null); assert.equal(p("top", 1).stav, "ok");
  assert.equal(p("top").median, 1200); // medián ostatních videí, bez posuzovaného
  assert.equal(p("top", 0, ted, videa.slice(0, 4)).stav, "malo"); assert.equal(p("top", 0, ted, videa.slice(0, 4)).nasobek, undefined);
  assert.equal(p("top", 1, start + 8 * 24 * H).stav, "ceka");
});
test("radar: řazení podle násobku, filtr kanálu a období", () => {
  const videa = [v("a", "", 100, 1, "2026-12-20T00:00:00Z", "TM"), v("b", "", 300, 1, "2026-06-01T00:00:00Z", "TM"), v("c", "", 200, 1, "2026-07-01T00:00:00Z", "TM"), v("d", "", null, 1, "2026-07-01T00:00:00Z", "TM"), v("x", "", 5, 1, "2026-12-01T00:00:00Z", "DH"), v("old", "", 1000, 1, "2024-01-01T00:00:00Z", "TM")];
  const r = (o) => J.radar(videa, { ted: TED, ...o }).map((x) => `${x.video.id}:${x.nasobek}`);
  assert.deepEqual(r({ kanaly: ["TM"] }), ["b:1.5", "c:1", "a:0.5", "d:null"]); assert.deepEqual(r({ kanaly: ["TM"], dni: 30 }), ["a:0.5"]); assert.deepEqual(r({ kanaly: ["TM"], dni: 0 })[0], "old:5");
  assert.ok(J.opsanyTitulek("Co se doopravdy stalo s Peterem Bondrou", "Co Se Doopravdy Stalo s Peterem Bondrou…")); assert.ok(!J.opsanyTitulek("Bondra: proč zmizel z Washingtonu", "Co Se Doopravdy Stalo s Peterem Bondrou…"));
});
test("dílna: výběr, 4 slova a povinná kontrola", () => {
  assert.ok(J.stavDilny(dilna).splneno); assert.ok(!J.stavDilny(undefined).vybrano);
  assert.ok(!J.stavDilny({ ...dilna, texty: ["jedna dvě tři čtyři pět"] }).splneno); assert.ok(!J.stavDilny({ ...dilna, kontrola: { ...dilna.kontrola, slib: false } }).splneno);
  assert.ok(!J.stavDilny({ ...dilna, vybrT: 1 }).vybrano); assert.equal(J.pocetSlov("OSUDNÝ PÁD: 35 $"), 3);
});
test("podmínky stavů: skóre, titulek a náhled, kontrola, dva zdroje", () => {
  const g = (rust, z, d) => { const r = J.smiDoStavu(rust, z, d); return r.ok ? "ok" : r.zalozka; };
  assert.equal(g({}, "namet", "nahled"), "namet"); assert.equal(g({ body: plna }, "namet", "nahled"), "ok"); assert.equal(g({ body: plna }, "nahled", "scenar"), "nahled");
  const r = { body: plna, dilna: { ...dilna, kontrola: {} } }; assert.equal(g(r, "nahled", "scenar"), "ok"); assert.equal(g(r, "fakta", "naplanovano"), "nahled");
  const h = { body: plna, dilna }; assert.equal(g(h, "fakta", "vydano"), "fakta"); assert.equal(g({ ...h, fakta: { zadne: true } }, "fakta", "vydano"), "ok");
  const t = (...zdroje) => g({ ...h, fakta: { zadne: true, tvrzeni: [{ text: "Dlužil 3 miliony", zdroje }] } }, "fakta", "vydano");
  assert.equal(t("https://www.idnes.cz/a", "https://idnes.cz/b"), "fakta"); assert.equal(t("https://idnes.cz/a", ""), "fakta"); assert.equal(t("https://idnes.cz/a", "Kniha Hokejové osudy, s. 12"), "ok");
  assert.equal(g({}, "vydano", "namet"), "ok"); assert.equal(g({ vymena: "x" }, "namet", "nahled"), "ok");
  assert.equal(J.stavVidea({ stav: "rozpracovano", rust: { stav: "vyroba" } }), "vyroba"); assert.equal(J.stavVidea({ stav: "publikovano", rust: { stav: "vyroba" } }), "vydano"); assert.equal(J.stavVidea({ stav: "napad" }), "namet");
});
test("krátká videa: prázdné fráze, jméno v první větě, trojnásobek mediánu", () => {
  assert.deepEqual(J.prazdneFraze("Už ZÍTRA! Tohle musíš vidět, nové video"), ["už zítra", "nové video", "tohle musíš vidět"]); assert.deepEqual(J.prazdneFraze("Petr Nedvěd utekl s jednou taškou."), []);
  assert.ok(J.jmenoVeVete("Petr Nedvěd", "Nedvěda hledala policie.")); assert.ok(!J.jmenoVeVete("Petr Nedvěd", "Hledala ho policie."));
  const c = (id, zhlednuti, platforma = "tiktok") => ({ id, zhlednuti, platforma });
  assert.deepEqual(J.medianPlatformy([c("1", 9000)], "tiktok"), { hodnota: 1200, zdroj: "vychozi", vzorek: 1 }); assert.equal(J.medianPlatformy([], "shorts").hodnota, null);
  assert.ok(J.trojnasobek(c("1", 3601), [c("1", 3601)])); assert.equal(J.trojnasobek(c("1", 3600), [c("1", 3600)]), null); assert.equal(J.trojnasobek(c("1", 99999, "shorts"), []), null);
  const p = [100, 200, 300, 400, 500].map((n, i) => c(`p${i}`, n)); assert.ok(J.trojnasobek(c("n", 901), [...p, c("n", 901)])); assert.equal(J.medianPlatformy(p, "tiktok").zdroj, "data");
});
test("kalendář: středy a neděle, předvyplněné termíny, volný termín do 3 týdnů", () => {
  assert.deepEqual(J.sloty("2026-12-28", 1).map((s) => s.datum), ["2026-12-30", "2027-01-03"]);
  for (const p of J.PREDVYPLNENE) assert.ok(J.SLOTY[new Date(`${p.datum}T12:00`).getDay()], p.datum); assert.equal(J.PREDVYPLNENE.length, 12);
  const ted = new Date("2026-12-28T10:00:00"); assert.equal(J.volnyTermin(["2026-12-30"], ted), "2027-01-03"); assert.equal(J.volnyTermin(J.sloty("2026-12-28", 4).map((s) => s.datum), ted), "2027-01-18");
});
test("přehled: medián posledních 8 a nejvýš tři úkoly", () => {
  const videa = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => v(`v${n}`, "", n * 100, 1, `2026-10-0${n}T00:00:00Z`)); assert.equal(J.medianPoslednich(videa), 550); assert.equal(J.medianPoslednich(videa.slice(0, 5)), null);
  const ted = new Date("2027-01-04T10:00:00"), polozky = J.PREDVYPLNENE.map((p, i) => ({ id: `p${i}`, ...p, stav: "napad", rust: { hrac: p.hrac } })), u = J.ukoly({ polozky, ted });
  assert.equal(u.length, 3); assert.match(u[0].text, /Nedvěd.*vychází ve středu 6\. 1\. [^.]/); assert.equal(u[0].akce, "otevri"); assert.match(u[1].text, /klíč/);
  assert.deepEqual(J.ukoly({ polozky: [], maData: true, prispevky: [{ datum: "2027-01-03" }], ted }).map((x) => x.akce), ["novy"]);
});
