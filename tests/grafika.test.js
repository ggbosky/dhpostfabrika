const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const web = path.join(__dirname, "../web"), nacti = (f) => (0, eval)(fs.readFileSync(path.join(web, f), "utf8"));
global.window = global.window || {}; global.fetch = async () => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(web, "brand/svet.json"), "utf8")) });
nacti("longform-grafika.js"); const G = window.DHGrafika;
const veta = (t) => ({ text: t, slova: t.split(" ").map((x, i) => ({ id: i + 1, text: x })) });

test("vzdálenosti měst odpovídají skutečnosti", () => {
  const km = (a, b) => G.vzdalenost(G.BODY[a], G.BODY[b]), ok = (a, b, x) => assert.ok(Math.abs(km(a, b) - x) < x * 0.03, `${a} ${b} ${km(a, b)}`);
  ok("Praha", "New York", 6570); ok("Montreal", "Boston", 403); ok("Praha", "Brno", 185); ok("Vancouver", "Nagano", 7600);
});
test("každé místo leží na mapě ve správné zemi", async () => {
  await G.nactiMapu(); const z = (n) => G.zemeBodu(G.BODY[n])?.jmeno;
  assert.equal(z("Kladno"), "Czechia"); assert.equal(z("Pittsburgh"), "United States of America"); assert.equal(z("Edmonton"), "Canada"); assert.equal(z("Rusko"), "Russia"); assert.equal(z("Nagano"), "Japan"); assert.equal(z("Finsko"), "Finland");
});
test("číslo dostane obraz podle jednotky", () => {
  const d = (h, p) => G.druhCisla({ hodnota: h, popisek: p });
  assert.equal(d("12", "hodin cesty"), "hodiny"); assert.equal(d("52", "gólů"), "puk"); assert.equal(d("2", "Stanley Cupy"), "pohar"); assert.equal(d("35", "zápasů"), "dres"); assert.equal(d("11", "sezon"), "roky");
  assert.equal(d("766", "gólů"), "velke"); assert.equal(d("0,5", "gólu"), "velke"); assert.equal(d("99", "trestných minut"), "velke"); assert.equal(d("18 000", "diváků"), "velke"); assert.equal(d("", ""), "velke");
});
test("mapa vznikne jen z věty, která opravdu říká cestu", () => {
  const M = { kladna: ["Kladno", "mesto"], pittsburghu: ["Pittsburgh", "mesto"], praze: ["Praha", "mesto"], edmontonu: ["Edmonton", "mesto"], kanady: ["Kanada", "stat"] };
  window.DHTitulky = { oznac: (t) => t.map((x) => { const m = M[x.toLowerCase().replace(/[^\p{L}]/gu, "")]; return m ? { misto: { nazev: m[0], druh: m[1] } } : {}; }) };
  const mista = (t) => G.mapaVety(veta(t))?.mista.map((m) => m.nazev);
  assert.deepEqual(mista("V roce 1990 odešel z Kladna do Pittsburghu."), ["Kladno", "Pittsburgh"]); assert.deepEqual(mista("Pak odletěl do Edmontonu."), ["Edmonton"]);
  assert.equal(mista("V Praze se hrál zápas."), undefined); assert.equal(mista("Do Edmontonu patří velká aréna."), undefined); assert.equal(mista("Odešel do Kanady."), undefined); delete window.DHTitulky;
});
test("místo bez souřadnic se nedomýšlí", async () => { const f = global.fetch; global.fetch = async () => ({ json: async () => ({ query: { pages: { "-1": { title: "Xyz", missing: "" } } } }) }); assert.equal(await G.najdiMisto("Xyzkov"), null); global.fetch = f; });
