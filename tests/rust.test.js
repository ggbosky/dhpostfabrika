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
