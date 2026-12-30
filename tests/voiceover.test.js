const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
global.window = global.window || {}; eval(fs.readFileSync(path.join(__dirname, "../web/voiceover-jadro.js"), "utf8")); const V = window.DHVoiceoverJadro;
const n1 = V.nahravka("byvali-hraci"), n2 = V.nahravka("retro-dres"), n3 = V.nahravka("zanikly-tym");

test("text je přesně podle zadání a věty začínají a končí v zadaných časech", () => {
  const vety = (n) => n.vety.map((x) => [x[0].od, x.at(-1).do, x.map((w) => w.text).join(" ")]);
  assert.deepEqual(vety(n1), [[0.08, 2.52, "Tak schválně, kolik poznáš bývalých hráčů NHL?"], [3.04, 4.76, "Tak co, kolik jsi nakonec uhodl?"], [4.96, 6.88, "Svoje odpovědi nám napiš dolů do komentářů,"], [7.04, 8.48, "ulož si tohle video na příště"], [8.68, 10.72, "a sleduj nás pro další podobný formát videí."]]);
  assert.deepEqual(vety(n2), [[0.2, 2.76, "Tak schválně, poznáš NHL tým podle retro dresu?"], [3, 4.88, "Svoji odpověď nám napiš dolů do komentářů"], [4.96, 6.76, "a sleduj nás pro podobný formát videí."]]);
  assert.equal(vety(n3).length, 5); assert.deepEqual(vety(n3).at(-1), [7.12, 9.48, "a měl bys nás sledovat pro víc takových poznávaček."]);
  for (const n of V.NAHRAVKY) { const s = V.slova(n); for (let i = 0; i < s.length; i++) { assert.ok(s[i].do > s[i].od, s[i].text); if (i) assert.ok(s[i].od >= s[i - 1].do - 1e-6, s[i].text); } }
});
test("nový titulek na začátku každé věty", () => { for (const n of V.NAHRAVKY) { const z = V.zlomy(n), s = V.slova(n); let id = 0; for (const x of n.vety) { if (id) assert.ok(z[id], s[id].text); id += x.length; } } assert.equal(V.zlomy(n1)[0], undefined); });
test("pauza posune všechno za 2,7 s o stejný čas", () => {
  const a = V.slova(n1), b = V.slova(n1, 4); a.forEach((w, i) => { const d = w.od < 2.7 ? 0 : 4; assert.ok(Math.abs(b[i].od - w.od - d) < 1e-6 && Math.abs(b[i].do - w.do - d) < 1e-6); }); assert.deepEqual(V.slova(n2, 4), V.slova(n2));
});
test("střih: záběry 1,5 až 2,5 s, navazují a řežou na začátky vět", () => {
  for (const [n, d] of [[n1, 10.84], [n2, 7.29], [n3, 9.5]]) for (let p = 0; p <= (n.pauzaV ? 8 : 0); p += 0.5) {
    const z = V.zacatkyVet(n, p), s = V.planStrihu(z, d + p); assert.equal(s[0].od, 0); assert.equal(s.at(-1).do, +(d + p).toFixed(3));
    s.forEach((x, i) => { const l = x.do - x.od; assert.ok(l >= 1.49 && l <= 2.51, `${n.id} pauza ${p}: ${l}`); if (i) assert.equal(x.od, s[i - 1].do); });
    if (n !== n3) for (const t of z.slice(1)) assert.ok(s.some((x) => Math.abs(x.od - t) < 0.002), `řez na ${t}`);
  }
});
test("záběry: nejsilnější první, žádný dvakrát, ruční volba zůstane", () => {
  const z = (od, d, o = {}) => ({ od, do: od + d, detail: 0, tma: 0, auto: { rezim: "vyplnit" }, ...o }), s = V.planStrihu(V.zacatkyVet(n2), 7.29);
  const all = [...V.kousky("a", z(0, 4), 0), ...V.kousky("a", z(4, 4, { detail: 0.25 }), 1), ...V.kousky("b", z(0, 3), 0), ...V.kousky("b", z(3, 3, { napis: true }), 1), ...V.kousky("b", z(6, 1), 2)];
  const r = V.prirad(s, all); assert.equal(r[0], "a:1:0"); assert.equal(new Set(r).size, 4); assert.ok(r.every(Boolean)); assert.deepEqual(V.opakovaneSceny(r, all), []);
  assert.equal(V.prirad(s, all, [null, "b:1:0", null, null])[1], "b:1:0"); assert.equal(V.prirad(s, all.slice(0, 2)).filter(Boolean).length, 2, "když záběry chybí, místo zůstane prázdné");
  const dl = V.kousky("c", z(0, 30), 0), q = V.prirad(s, dl); assert.equal(new Set(q).size, 4); assert.deepEqual(V.opakovaneSceny(q, dl), [1, 2, 3]);
});
test("nahrávka: chybějící, dlouhá a krátká se nepoužije", () => { assert.equal(V.vadaNahravky(n3, 0), "Chybí nahrávka"); assert.match(V.vadaNahravky(n3, 60), /60 s/); assert.match(V.vadaNahravky(n3, 5), /kratší/); assert.equal(V.vadaNahravky(n3, 9.6), ""); });
test("historie: stejná odpověď a první záběr do 90 dní", () => {
  const ted = Date.parse("2026-12-28T12:00:00Z"), h = [{ nazev: "Retro dres", odpoved: "Hartford Whalers", datum: "2026-11-01T10:00:00Z", zabery: [{ klic: "k1", od: 12 }] }, { nazev: "Retro dres", odpoved: "Quebec Nordiques", datum: "2026-08-01T10:00:00Z", zabery: [{ klic: "k2", od: 0 }] }];
  const o = (odpoved, prvni) => V.opakovani(h, { odpoved, prvni }, ted).length; assert.equal(o("hartford  WHALERS", null), 1); assert.equal(o("Quebec Nordiques", { klic: "k2", od: 0 }), 0); assert.equal(o("Jágr, Hartford Whalers", { klic: "k1", od: 13 }), 2); assert.equal(o("Jágr", { klic: "k1", od: 20 }), 0);
  assert.equal(V.shodaNazvu("sestřih Hartforda Whalers 1986", "Hartford Whalers"), 1); assert.equal(V.shodaNazvu("Jágr gól", "Dominik Hašek"), 0);
});
test("jedno video pod celým voiceoverem: začátek, délka a opakování", () => {
  assert.deepEqual(V.podklad(60, 12.5, 14.84), { od: 12.5, do: 27.34, smycka: 0 }); const konec = V.podklad(20, 18, 14.84); assert.ok(Math.abs(konec.od - 5.11) < 0.001 && konec.do <= 20 && !konec.smycka, "začátek se posune, aby video stačilo");
  const k = V.podklad(5, 3, 14.84); assert.equal(k.od, 0); assert.ok(Math.abs(k.smycka - 4.95) < 0.001);
  for (let t = 0; t < 14.84; t += 1 / 30) { const x = V.casPodkladu(k, t); assert.ok(x >= k.od && x < k.do); } assert.ok(Math.abs(V.casPodkladu(k, 6) - 1.05) < 0.001); assert.equal(V.casPodkladu({ od: 2, do: 9, smycka: 0 }, 3), 5); assert.equal(V.casPodkladu({ od: 2, do: 9, smycka: 0 }, 50), 8.98);
});
