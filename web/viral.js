// Virální potenciál: nahraješ video → aplikace změří střih, pohyb a zvuk přímo v prohlížeči, AI (Gemini video vidí i slyší,
// Claude dostane snímky) odhadne odezvu mozku průměrného diváka, háček, udržení a místa, kde lidi odcházejí.
// Výsledek: 3D mozek s „teplem“ oblastí (animuje se s videem), skóre, křivka pozornosti, konkrétní úpravy střihu a historie verzí.
// Pozor: je to odhad (AI + měření), ne skutečné fMRI. Nejlíp funguje na porovnání verzí stejného videa.
(() => {
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const AI = () => window.DHAI;
const toast = (t, d) => window.DHToast?.(t, d);
const omez = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prumer = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const spi = (ms) => new Promise((r) => setTimeout(r, ms));
const cas = (s) => (!Number.isFinite(s) ? "–" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

const KLIC_G = "dhpf_gemini_klic";
const HIST = "dhpf_viral_historie";
const MAX_DELKA = 180;                 // s
const INLINE_MAX = 14 * 1024 * 1024;   // větší soubory jdou přes Gemini Files API
const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";

const OBLASTI = [
  { k: "zrak", nazev: "Zraková kůra", en: "Visual Cortex", ik: "👁️", cil: [55, 85], popis: "dění v obraze, pohyb, kontrast, tváře",
    tip: "Víc dění v obraze: střih každé 1–2 s, přiblížení, pohyb kamery a tvář hned v prvním záběru.", ok: "Obraz drží oči – udrž tempo i ve druhé polovině." },
  { k: "sluch", nazev: "Sluchová kůra", en: "Auditory Cortex", ik: "👂", cil: [45, 80], popis: "zvuk, hudba, hlas, dynamika",
    tip: "Výraznější zvuk: hudba s nástupem, efekty na střizích, hlas hned od 0:00 – žádné ticho na začátku.", ok: "Zvuk táhne – hlídej, ať hudba nepřebíjí hlas." },
  { k: "jazyk", nazev: "Jazyková síť", en: "Language Network", ik: "💬", cil: [40, 75], popis: "mluvené slovo a text na obrazovce",
    tip: "Chybí silná věta: otázka nebo tvrzení v prvních 2 s, titulky a krátký text na obrazovce.", ok: "Slovo a text fungují – drž věty krátké." },
  { k: "pozornost", nazev: "Řízení pozornosti", en: "Attention Control", ik: "🎯", cil: [60, 90], popis: "překvapení, napětí, otázky, změny",
    tip: "Otevři smyčku: nečekaný detail nebo otázka v 1. vteřině a slib, co divák uvidí na konci.", ok: "Napětí drží – nech odpověď až na konec." },
  { k: "emoce", nazev: "Emoce", en: "Amygdala", ik: "❤️", cil: [50, 85], popis: "silné emoce, konflikt, humor, nostalgie",
    tip: "Ukaž emoci: reakce lidí, dramatický moment, gradující hudba nebo osobní příběh hráče.", ok: "Emoce zabírá – postav na ní i konec videa." },
  { k: "pamet", nazev: "Paměť", en: "Hippocampus", ik: "🧩", cil: [45, 80], popis: "příběh, zapamatovatelnost, známé tváře",
    tip: "Dej tomu příběh a kotvu: konkrétní jméno, číslo, datum – něco, co si divák zapamatuje a řekne dál.", ok: "Je si co zapamatovat – zakonči to jednou silnou větou." },
  { k: "drift", nazev: "Odbíhání myšlenek", en: "Focus Drift", ik: "💤", cil: [0, 35], popis: "nuda, opakování – čím víc, tím hůř", zle: true,
    tip: "Vyhoď hluchá místa: statické záběry a opakování zkrať, každé 3–4 s musí přijít nová informace.", ok: "Video nenudí – divák nemá kdy odbíhat." },
];
const PLATFORMY = { reels: "Instagram Reels", shorts: "YouTube Shorts", tiktok: "TikTok", uvod: "úvod dlouhého YouTube videa" };

let soubor = null, videoUrl = "", mereni = null, vysledek = null, bezi = false, postup = "";
let platforma = "reels", tema = "";
let mozek = null, mozekPrehled = null;

const nacti = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const uloz = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const historie = () => nacti(HIST, []);
const geminiKlic = () => { try { return (localStorage.getItem(KLIC_G) || "").trim(); } catch { return ""; } };

// =================================================================== šum (Perlin 3D) ==
const PERM = (() => {
  const p = Array.from({ length: 256 }, (_, i) => i);
  let s = 1337;
  for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  return Uint8Array.from([...p, ...p]);
})();
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
function grad(h, x, y, z) {
  const u = (h & 15) < 8 ? x : y, v = (h & 15) < 4 ? y : (h & 15) === 12 || (h & 15) === 14 ? x : z;
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
function sum(x, y, z) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z), P = PERM;
  const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
  return lerp(lerp(lerp(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), lerp(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), lerp(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
const zvon = (x, stred, sirka) => Math.exp(-(((x - stred) / sirka) ** 2));
const krok = (a, b, x) => { const t = omez((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// =================================================================== 3D mozek ==
// Tvar se skládá ze „signed distance“ funkcí (elipsoidy laloků spojené hladkým sjednocením → Sylviova rýha),
// povrch se najde paprskem ze středu polokoule a pak se do něj vyryjí závity (gyri) a rýhy (sulci) z deformovaného šumu.
let threeSlib = null;
const three = () => (threeSlib ||= import(THREE_URL));

const sRGB = (c) => c * c; // vertex barvy se v three.js berou lineárně (≈ gama 2)
// „teplo“ aktivace: tmavě červená → červená → oranžová → žlutá → světle žlutá
const SKALA = [[0, [0.62, 0.08, 0.1]], [0.3, [0.9, 0.24, 0.16]], [0.55, [1.0, 0.5, 0.1]], [0.8, [1.0, 0.8, 0.18]], [1, [1.0, 0.96, 0.66]]];
function teplo(h) {
  let i = 1; while (i < SKALA.length - 1 && h > SKALA[i][0]) i++;
  const [a, ca] = SKALA[i - 1], [b, cb] = SKALA[i], t = omez((h - a) / (b - a));
  return [lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t)];
}
const TKAN = [0.96, 0.74, 0.67], RYHA = [0.5, 0.24, 0.24], CEVA = [0.72, 0.28, 0.27];

function sdElipsoid(x, y, z, a, b, c) {
  const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
  return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b, c);
}
const smin = (a, b, k) => { const h = omez(0.5 + (0.5 * (b - a)) / k); return lerp(b, a, h) - k * h * (1 - h); };
const smax = (a, b, k) => -smin(-a, -b, k);

// Skutečný povrch lidské kůry: FreeSurfer fsaverage5 (stejný prostor používá i Meta TRIBE v2), jednou Loop-vyhlazený.
// Soubor: hlavička, pak pro každou polokouli základní plošky (u16), pozice v mm×100 (i16), hloubka rýh sulc (i8), zakřivení curv (i8).
let mozekData = null;
const nactiMozek = () => (mozekData ||= (async () => {
  const r = await fetch("brand/mozek.bin");
  if (!r.ok) throw new Error(`model mozku se nenačetl (${r.status})`);
  const buf = await r.arrayBuffer(), hl = new Uint32Array(buf, 0, 4);
  const [, nV0, nF, nV] = hl;
  let o = 16;
  const polokoule = [];
  for (let h = 0; h < 2; h++) {
    const f = new Uint16Array(buf.slice(o, o + nF * 6)); o += nF * 6;
    const pos = new Int16Array(buf.slice(o, o + nV * 6)); o += nV * 6;
    const sulc = new Int8Array(buf.slice(o, o + nV)); o += nV;
    const curv = new Int8Array(buf.slice(o, o + nV)); o += nV;
    // topologie po Loop dělení – stejné pořadí hran jako při přípravě dat
    const hrany = new Map(); let dalsi = nV0;
    const idx = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let i = hrany.get(k); if (i === undefined) { i = dalsi++; hrany.set(k, i); } return i; };
    const plosky = new Uint32Array(nF * 12);
    for (let i = 0; i < nF; i++) {
      const a = f[i * 3], b = f[i * 3 + 1], c = f[i * 3 + 2];
      const ab = idx(a, b), bc = idx(b, c), ca = idx(c, a);
      plosky.set([a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca], i * 12);
    }
    polokoule.push({ pos, sulc, curv, plosky, n: nV });
  }
  return polokoule;
})());

const G = (x, y, z, cx, cy, cz, s) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (2 * s * s));
// oblasti podle souřadnic MNI (mm): x = vlevo/vpravo, y = vzadu/vpředu, z = dole/nahoře
function vahyOblasti(x, y, z) {
  const ax = Math.abs(x);
  return {
    zrak: G(ax, y, z, 10, -90, 4, 15) + 0.8 * G(ax, y, z, 36, -84, 0, 15) + 0.6 * krok(-72, -98, y),
    sluch: G(ax, y, z, 54, -20, 6, 12) + 0.6 * G(ax, y, z, 60, -40, 12, 11),
    jazyk: (x < 0 ? 1.1 : 0.35) * (G(ax, y, z, 50, 18, 10, 12) + G(ax, y, z, 56, -48, 16, 12) + 0.5 * G(ax, y, z, 60, -22, 0, 11)),
    pozornost: G(ax, y, z, 30, -58, 54, 14) + 0.8 * G(ax, y, z, 28, -4, 58, 11) + 0.5 * G(ax, y, z, 44, 30, 30, 12),
    emoce: G(ax, y, z, 38, 12, -30, 11) + 0.8 * G(ax, y, z, 24, 32, -20, 12) + 0.6 * G(ax, y, z, 36, 16, -2, 9),
    pamet: G(ax, y, z, 26, -28, -18, 11) + 0.6 * G(ax, y, z, 22, -10, -28, 9),
    drift: G(ax, y, z, 6, 52, 12, 14) + G(ax, y, z, 6, -56, 32, 13) + 0.7 * G(ax, y, z, 46, -66, 36, 11),
  };
}

// mozeček (mm, MNI): dvě polokoule pod týlním lalokem, uprostřed vermis
function sdMozecek(x, y, z) {
  const ax = Math.abs(x);
  const d = sdElipsoid(ax - 22, y + 60, z + 37, 25, 22, 15);
  return d + 3 * zvon(x, 0, 6) - 2.5 * zvon(z + 50, 0, 6) * zvon(ax, 0, 12);
}

// paprskem ze středu najdi povrch (první průchod nulou)
function povrch(sdf, cx, cy, cz, dx, dy, dz, sk = 1) {
  let r0 = 0.17 * sk, r1 = 0;
  for (let r = 0.2 * sk; r < 1.6 * sk; r += 0.03 * sk) { if (sdf(cx + dx * r, cy + dy * r, cz + dz * r) > 0) { r1 = r; break; } r0 = r; }
  if (!r1) r1 = 1.6 * sk;
  for (let i = 0; i < 10; i++) { const m = (r0 + r1) / 2; if (sdf(cx + dx * m, cy + dy * m, cz + dz * m) > 0) r1 = m; else r0 = m; }
  return (r0 + r1) / 2;
}
function gradient(sdf, x, y, z, e = 0.004) {
  const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}

class Mozek {
  constructor(hostitel, { maly = false } = {}) {
    this.host = hostitel; this.maly = maly; this.cil = Object.fromEntries(OBLASTI.map((o) => [o.k, 0.25]));
    this.akt = { ...this.cil }; this.klid = true; this.rot = { x: 0.18, y: -0.35 }; this.cilRot = null;
    this.tah = null; this.hotovo = false; this.otacet = true; this.zvyraznena = null; this.zmena = true;
    this.pripravit().catch((e) => { console.error(e); this.host.innerHTML = `<p class="muted vp-bez3d">3D mozek se nepodařilo načíst (${esc(e.message)}).</p>`; });
  }

  async pripravit() {
    const T = await three();
    this.T = T;
    const platno = document.createElement("canvas");
    platno.className = "vp-platno";
    this.host.appendChild(platno);
    const r = this.r = new T.WebGLRenderer({ canvas: platno, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    this.scena = new T.Scene();
    this.kamera = new T.PerspectiveCamera(30, 1, 0.1, 50);
    this.kamera.position.set(0, 0.0, this.maly ? 3.4 : 3.3);
    this.scena.add(new T.HemisphereLight(0xfff4f0, 0x2a1414, 1.1));
    const klic = new T.DirectionalLight(0xffffff, 2.2); klic.position.set(2, 3, 4); this.scena.add(klic);
    const vypln = new T.DirectionalLight(0xffe2d8, 0.7); vypln.position.set(-3, 0.5, 2); this.scena.add(vypln);
    const kontra = new T.DirectionalLight(0xff5a3c, 1.6); kontra.position.set(0, 1.5, -4); this.scena.add(kontra);
    this.skupina = new T.Group(); this.scena.add(this.skupina);

    const material = () => new T.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.52, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.45,
      sheen: 0.5, sheenRoughness: 0.6, sheenColor: new T.Color(0xffc9c0),
    });
    this.material = material;
    const data = await nactiMozek();
    // mm (MNI) → scéna: X = x, Y = z (nahoru), Z = y (dopředu), 1 jednotka = 100 mm, střed mozku v počátku
    this.vnitrni = new T.Group();
    this.vnitrni.scale.setScalar(0.01);
    this.vnitrni.position.set(0, -0.08, 0.18);
    this.skupina.add(this.vnitrni);
    this.casti = [...data.map((h) => this.polokoule(h)), this.mozecek()];
    for (const c of this.casti) this.vnitrni.add(c.mesh);
    this.vnitrni.add(this.kmen());
    this.prebarvi();

    const zmena = () => {
      const w = this.host.clientWidth || 300, h = this.host.clientHeight || w * 0.8;
      r.setSize(w, h, false); this.kamera.aspect = w / h; this.kamera.updateProjectionMatrix();
    };
    this.ro = new ResizeObserver(zmena); this.ro.observe(this.host); zmena();

    platno.addEventListener("pointerdown", (e) => { this.tah = { x: e.clientX, y: e.clientY, rx: this.rot.x, ry: this.rot.y }; this.cilRot = null; platno.setPointerCapture(e.pointerId); });
    platno.addEventListener("pointermove", (e) => {
      if (!this.tah) return;
      this.rot.y = this.tah.ry + (e.clientX - this.tah.x) * 0.01;
      this.rot.x = omez(this.tah.rx + (e.clientY - this.tah.y) * 0.01, -1.4, 1.5);
      this.posledniTah = performance.now();
    });
    const pust = () => { this.tah = null; };
    platno.addEventListener("pointerup", pust); platno.addEventListener("pointercancel", pust);
    this.hotovo = true;
    this.smycka = this.smycka.bind(this);
    requestAnimationFrame(this.smycka);
  }

  polokoule(h) {
    const T = this.T, n = h.n, L = OBLASTI.length;
    const p = new Float32Array(n * 3), vahy = new Float32Array(n * L), skvrny = new Float32Array(n), ryhy = new Float32Array(n), cevy = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = h.pos[i * 3] / 100, y = h.pos[i * 3 + 1] / 100, z = h.pos[i * 3 + 2] / 100;
      p[i * 3] = -x; p[i * 3 + 1] = z; p[i * 3 + 2] = y; // pravotočivě: levá polokoule je při pohledu zepředu vpravo
      const su = h.sulc[i] / 70, cu = h.curv[i] / 300;
      ryhy[i] = omez(krok(-0.25, 1.0, su) * 0.8 + krok(0.0, 0.2, cu) * 0.5);
      skvrny[i] = krok(-0.05, 0.45, sum(x * 0.055 + 30, y * 0.055, z * 0.055) + 0.4 * sum(x * 0.12 + 3, y * 0.12, z * 0.12));
      // drobné cévy na hřbetech závitů
      cevy[i] = (1 - krok(0.0, 0.05, Math.abs(sum(x * 0.035 + 5, y * 0.035, z * 0.035) + 0.3 * sum(x * 0.09, y * 0.09 + 7, z * 0.09)))) * (1 - krok(-0.2, 0.3, su)) * 0.28;
      const w = vahyOblasti(x, y, z);
      OBLASTI.forEach((o, j) => { vahy[i * L + j] = omez(w[o.k]); });
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(p, 3));
    g.setIndex(new T.BufferAttribute(h.plosky, 1));
    g.computeVertexNormals();
    g.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3), 3));
    return { mesh: new T.Mesh(g, this.material()), vahy, skvrny, ryhy, cevy, n };
  }

  mozecek() {
    const T = this.T, g = new T.SphereGeometry(1, this.maly ? 110 : 200, this.maly ? 80 : 150);
    const p = g.attributes.position, n = p.count, L = OBLASTI.length;
    const vahy = new Float32Array(n * L), skvrny = new Float32Array(n), ryhy = new Float32Array(n);
    const cx = 0, cy = -62, cz = -38;
    for (let i = 0; i < n; i++) {
      const dx = p.getX(i), dy = p.getY(i), dz = p.getZ(i);
      // scéna: X = x, Y = z, Z = y → směr ze středu v mm
      const r = povrch(sdMozecek, cx, cy, cz, -dx, dz, dy, 100);
      let x = cx - dx * r, y = cy + dz * r, z = cz + dy * r;
      const [nx, ny, nz] = gradient(sdMozecek, x, y, z, 0.4);
      // folia: husté souběžné oblouky kolem příčné osy
      const s = Math.atan2(z + 32, y + 52) * 32 + sum(x * 0.05, y * 0.05, z * 0.05) * 2.5;
      const ryha = 1 - krok(0.0, 0.32, Math.abs(Math.sin(s)));
      const dd = 0.6 * Math.sqrt(krok(0, 0.7, Math.abs(Math.sin(s)))) - 1.4 * ryha;
      x += nx * dd; y += ny * dd; z += nz * dd;
      p.setXYZ(i, -x, z, y);
      ryhy[i] = 0.3 + ryha * 0.7;
      skvrny[i] = krok(-0.1, 0.4, sum(x * 0.04 + 50, y * 0.04, z * 0.04));
      vahy[i * L] = 0.12; vahy[i * L + 3] = 0.1;
    }
    g.computeVertexNormals();
    g.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3), 3));
    return { mesh: new T.Mesh(g, this.material()), vahy, skvrny, ryhy, cevy: null, n };
  }

  kmen() {
    const T = this.T;
    // střední mozek → Varolův most → prodloužená mícha (mm, osa dolů a mírně dozadu)
    const profil = [[0.1, 2], [11, 0], [13, -8], [17, -18], [17.5, -26], [13, -34], [10, -42], [8.5, -56], [7.5, -64], [0.1, -65]]
      .map(([r, y]) => new T.Vector2(r, y));
    const m = new T.Mesh(new T.LatheGeometry(profil, 56), new T.MeshPhysicalMaterial({ color: 0xc98476, roughness: 0.5, clearcoat: 0.3, sheen: 0.5, sheenColor: new T.Color(0xffc9c0) }));
    m.position.set(0, -6, -20); m.rotation.x = -0.38; m.scale.set(1, 1, 0.85);
    return m;
  }

  prebarvi() {
    const akt = OBLASTI.map((o) => omez(this.akt[o.k] ?? 0)), pr = prumer(akt), L = OBLASTI.length;
    const zv = this.zvyraznena ? OBLASTI.findIndex((o) => o.k === this.zvyraznena) : -1;
    for (const c of this.casti) {
      const barvy = c.mesh.geometry.attributes.color.array;
      for (let i = 0; i < c.n; i++) {
        let h;
        if (zv >= 0) h = c.vahy[i * L + zv] * (0.45 + 0.75 * akt[zv]) * (0.55 + 0.6 * c.skvrny[i]);
        else {
          h = 0;
          for (let j = 0; j < L; j++) h += c.vahy[i * L + j] * akt[j];
          h = (h * 1.5 + 0.45 * pr) * (0.15 + 1.0 * c.skvrny[i]) - 0.06;
        }
        h = omez(h);
        const tm = c.ryhy[i], ao = 1 - 0.18 * tm;
        let R = lerp(TKAN[0], RYHA[0], tm), G = lerp(TKAN[1], RYHA[1], tm), B = lerp(TKAN[2], RYHA[2], tm);
        const cv = c.cevy ? c.cevy[i] : 0;
        if (cv > 0) { R = lerp(R, CEVA[0], cv); G = lerp(G, CEVA[1], cv); B = lerp(B, CEVA[2], cv); }
        const viditelnost = krok(0.08, 0.28, h) * (zv >= 0 ? 1 : 0.92);
        if (viditelnost > 0) {
          const [hr, hg, hb] = teplo(h);
          R = lerp(R, hr * ao, viditelnost); G = lerp(G, hg * ao, viditelnost); B = lerp(B, hb * ao, viditelnost);
        }
        if (zv >= 0 && viditelnost < 0.05) { R *= 0.62; G *= 0.6; B *= 0.6; }
        barvy[i * 3] = sRGB(R); barvy[i * 3 + 1] = sRGB(G); barvy[i * 3 + 2] = sRGB(B);
      }
      c.mesh.geometry.attributes.color.needsUpdate = true;
    }
  }

  nastav(hodnoty, { klid = false } = {}) {
    for (const o of OBLASTI) if (Number.isFinite(hodnoty?.[o.k])) this.cil[o.k] = omez(hodnoty[o.k] / 100);
    this.klid = klid;
  }
  zvyrazni(k) { if (this.zvyraznena !== k) { this.zvyraznena = k; this.zmena = true; } }
  pohled(nazev) {
    const P = { predek: [0.18, 0], bok: [0.1, -Math.PI / 2], pravy: [0.1, Math.PI / 2], shora: [1.35, 0], zezadu: [0.25, Math.PI] };
    if (nazev === "otacet") { this.otacet = !this.otacet; this.cilRot = null; return this.otacet; }
    if (P[nazev]) { this.otacet = false; this.cilRot = { x: P[nazev][0], y: P[nazev][1] }; }
    return this.otacet;
  }

  smycka(t) {
    if (!this.host.isConnected) { this.znic(); return; }
    requestAnimationFrame(this.smycka);
    const sekce = this.host.closest("section");
    if (sekce?.hidden || document.hidden) return;
    const cil = this.klid
      ? Object.fromEntries(OBLASTI.map((o, j) => [o.k, 0.25 + 0.2 * Math.sin(t / 900 + j * 1.7)]))
      : this.cil;
    for (const o of OBLASTI) {
      const d = cil[o.k] - this.akt[o.k];
      if (Math.abs(d) > 0.002) { this.akt[o.k] += d * 0.12; this.zmena = true; }
    }
    if (this.zmena && (!this.posledni || t - this.posledni > (this.maly ? 90 : 60))) { this.prebarvi(); this.posledni = t; this.zmena = false; }
    if (this.cilRot) {
      this.rot.x += (this.cilRot.x - this.rot.x) * 0.1; this.rot.y += (this.cilRot.y - this.rot.y) * 0.1;
    } else if (this.otacet && !this.tah && (!this.posledniTah || t - this.posledniTah > 2500)) this.rot.y += 0.0035;
    this.skupina.rotation.set(this.rot.x, this.rot.y, 0, "XYZ");
    this.r.render(this.scena, this.kamera);
  }

  znic() {
    this.ro?.disconnect();
    this.r?.dispose(); this.r?.forceContextLoss();
    this.casti?.forEach((c) => { c.mesh.geometry.dispose(); c.mesh.material.dispose(); });
  }
}

// =================================================================== měření v prohlížeči ==
function hledej(v, t) {
  return new Promise((res) => {
    let hotovo = false;
    const h = () => { if (hotovo) return; hotovo = true; v.removeEventListener("seeked", h); res(); };
    v.addEventListener("seeked", h);
    v.currentTime = Math.min(t, Math.max(0, (v.duration || 0) - 0.05));
    setTimeout(h, 2000);
  });
}

function snimek(v, sirka, kvalita = 0.72) {
  const c = document.createElement("canvas");
  c.width = sirka; c.height = Math.round(sirka * (v.videoHeight / v.videoWidth || 16 / 9));
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", kvalita);
}

async function zmer(f, hlaseni) {
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = videoUrl;
  await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error("Prohlížeč neumí tohle video přehrát (zkus MP4/H.264).")); setTimeout(() => rej(new Error("Video se nenačetlo.")), 20000); });
  const delka = v.duration;
  if (!Number.isFinite(delka) || delka <= 0) throw new Error("Nepodařilo se zjistit délku videa.");

  // obraz: rozdíl mezi snímky (pohyb) a střihy
  const krokS = Math.max(0.5, delka / 220), W = 64, H = 36;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  let minuly = null; const vzorky = [];
  for (let t = 0; t < delka; t += krokS) {
    await hledej(v, t);
    ctx.drawImage(v, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data, luma = new Float32Array(W * H);
    let jas = 0;
    for (let i = 0; i < W * H; i++) { luma[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255; jas += luma[i]; }
    let rozdil = 0;
    if (minuly) { for (let i = 0; i < luma.length; i++) rozdil += Math.abs(luma[i] - minuly[i]); rozdil /= luma.length; }
    vzorky.push({ t, rozdil, jas: jas / luma.length });
    minuly = luma;
    if (vzorky.length % 10 === 0) hlaseni(`Měřím obraz… ${Math.round((t / delka) * 100)} %`);
  }
  const med = [...vzorky.map((x) => x.rozdil)].sort((a, b) => a - b)[Math.floor(vzorky.length / 2)] || 0;
  const strihy = vzorky.filter((x, i) => i > 0 && x.rozdil > Math.max(0.12, med * 3)).map((x) => +x.t.toFixed(1));
  const sekund = Math.max(1, Math.ceil(delka));
  const pohyb = Array.from({ length: sekund }, (_, s) => {
    const v2 = vzorky.filter((x) => x.t >= s && x.t < s + 1 && !strihy.includes(+x.t.toFixed(1))).map((x) => x.rozdil);
    return +(v2.length ? prumer(v2) : 0).toFixed(4);
  });

  // snímky pro náhled a pro Clauda (bez Gemini)
  const casy = [...new Set([0, 0.5, 1, 1.5, 2, 3, ...Array.from({ length: 9 }, (_, i) => 4 + ((delka - 4.5) * i) / 8)])].filter((t) => t < delka);
  const snimky = [];
  for (const t of casy) { await hledej(v, t); snimky.push({ t: +t.toFixed(1), data: snimek(v, 480) }); }
  await hledej(v, Math.min(1, delka / 2));
  const nahled = snimek(v, 240, 0.7);
  const rozmer = { w: v.videoWidth, h: v.videoHeight };
  v.removeAttribute("src"); v.load();

  // zvuk: hlasitost po sekundách
  let hlasitost = null;
  try {
    hlaseni("Měřím zvuk…");
    const buf = await f.arrayBuffer();
    const actx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
    const audio = await actx.decodeAudioData(buf);
    const kan = audio.getChannelData(0), sr = audio.sampleRate;
    const surove = Array.from({ length: sekund }, (_, s) => {
      let e = 0, n = 0;
      for (let i = s * sr; i < Math.min(kan.length, (s + 1) * sr); i += 4) { e += kan[i] * kan[i]; n++; }
      return n ? Math.sqrt(e / n) : 0;
    });
    const max = Math.max(...surove, 1e-6);
    hlasitost = surove.map((x) => +(x / max).toFixed(3));
    if (max < 0.003) hlasitost = null; // ticho = bez zvuku
  } catch { hlasitost = null; }

  return { delka: +delka.toFixed(2), rozmer, strihy, pohyb, hlasitost, snimky, nahled };
}

// skóre jen z měření (střih, pohyb, zvuk) – AI ho pak doplní a zpřesní
function lokalne(m) {
  const d = m.delka, P = m.pohyb;
  const prvni2 = prumer(P.slice(0, 2));
  const strihyHook = m.strihy.filter((t) => t < 2.5).length;
  const zvuk0 = m.hlasitost ? prumer(m.hlasitost.slice(0, 1)) / (prumer(m.hlasitost) || 1) : 1;
  const hook = Math.round(omez(32 + Math.min(30, prvni2 * 900) + Math.min(2, strihyHook) * 9 + (m.hlasitost ? omez((zvuk0 - 0.6) * 30, -15, 12) : -8), 0, 100));
  const strihu10 = (m.strihy.length / Math.max(d, 1)) * 10;
  const tempo = Math.round(omez(100 - Math.abs(strihu10 - 4) * 13, 5, 100));
  const rizika = []; let od = null;
  for (let s = 0; s <= P.length; s++) {
    const klidne = s < P.length && P[s] < 0.012 && !m.strihy.some((t) => t >= s && t < s + 1);
    if (klidne && od === null) od = s;
    if (!klidne && od !== null) { if (s - od >= 4) rizika.push({ t: od, popis: `${s - od} s bez pohybu a bez střihu` }); od = null; }
  }
  if (m.hlasitost) {
    od = null;
    for (let s = 0; s <= m.hlasitost.length; s++) {
      const ticho = s < m.hlasitost.length && m.hlasitost[s] < 0.06;
      if (ticho && od === null) od = s;
      if (!ticho && od !== null) { if (s - od >= 2) rizika.push({ t: od, popis: `${s - od} s ticho` }); od = null; }
    }
  }
  const staticky = rizika.filter((r) => /pohybu/.test(r.popis)).reduce((s, r) => s + parseInt(r.popis, 10), 0) / Math.max(d, 1);
  return { hook, tempo, strihu10: +strihu10.toFixed(1), rizika, celkem: Math.round(0.5 * hook + 0.3 * tempo + 0.2 * (100 - staticky * 100)) };
}

// =================================================================== AI ==
const SCHEMA = (() => {
  const cislo = { type: "number" };
  const oblasti = { type: "object", properties: Object.fromEntries(OBLASTI.map((o) => [o.k, cislo])), required: OBLASTI.map((o) => o.k) };
  return {
    type: "object",
    properties: {
      skore: cislo, hook: cislo, vrchol_hooku_s: cislo, udrzeni: cislo, oblasti,
      casova_osa: { type: "array", items: { type: "object", properties: { t: cislo, pozornost: cislo, zrak: cislo, sluch: cislo, jazyk: cislo, emoce: cislo, drift: cislo }, required: ["t", "pozornost", "zrak", "sluch", "jazyk", "emoce", "drift"] } },
      momenty: { type: "array", items: { type: "object", properties: { t: cislo, typ: { type: "string", enum: ["vrchol", "pokles"] }, popis: { type: "string" } }, required: ["t", "typ", "popis"] } },
      shrnuti: { type: "string" },
      silne: { type: "array", items: { type: "string" } },
      slabe: { type: "array", items: { type: "string" } },
      upravy: { type: "array", items: { type: "object", properties: { cas: { type: "string" }, co: { type: "string" } }, required: ["cas", "co"] } },
      hooky: { type: "array", items: { type: "string" } },
      tipy: { type: "object", properties: Object.fromEntries(OBLASTI.map((o) => [o.k, { type: "string" }])), required: OBLASTI.map((o) => o.k) },
      vylepseni: { type: "array", items: { type: "object", properties: { oblast: { type: "string", enum: [...OBLASTI.map((o) => o.k), "obecne"] }, co: { type: "string" }, proc: { type: "string" }, dopad: { type: "string", enum: ["vysoký", "střední", "nízký"] } }, required: ["oblast", "co", "proc", "dopad"] } },
    },
    required: ["skore", "hook", "vrchol_hooku_s", "udrzeni", "oblasti", "casova_osa", "momenty", "shrnuti", "silne", "slabe", "upravy", "hooky", "tipy", "vylepseni"],
  };
})();

function systemPrompt() {
  return `Jsi model pro predikci pozornosti a virálního potenciálu videí (neuromarketing). Video posuzuješ jako průměrný divák na mobilu,
který scrolluje feed (${PLATFORMY[platforma]}) a během 1–2 sekund se rozhoduje, jestli zůstane.
Odhadni, jak by reagoval mozek průměrného diváka (poznatky o fMRI odezvách na video), hodnoty 0–100:
- zrak (zraková kůra): dění v obraze, pohyb, kontrast, tváře, změny záběrů
- sluch (sluchová kůra): zvuk, hudba, hlas, dynamika hlasitosti
- jazyk (jazyková síť): mluvené slovo a text na obrazovce, srozumitelnost
- pozornost (řízení pozornosti): překvapení, napětí, otevřené otázky, změny
- emoce (amygdala): silná emoce, konflikt, humor, nostalgie, drama
- pamet (hipokampus): příběh, zapamatovatelnost, známé osobnosti a momenty
- drift (odbíhání myšlenek, default mode network): nuda, opakování, statické a hluché úseky – ČÍM VYŠŠÍ, TÍM HŮŘ
Hodnoť realisticky a kriticky: průměrné video má skóre 40–55, nad 75 jen výjimečně silné, pod 25 slabé. Nevymýšlej nic, co ve videu není.
skore = celkový virální potenciál; hook = síla prvních 1–3 s; vrchol_hooku_s = čas nejsilnějšího momentu v prvních 5 s;
udrzeni = odhad, kolik % diváků dokouká do konce; casova_osa = průběh po sekundách (u delších videí krok uveden v zadání);
momenty = 2–6 nejdůležitějších vrcholů a poklesů pozornosti s krátkým popisem, co se v tu chvíli děje;
upravy = 3–6 konkrétních úprav střihu s časem (např. "0:00–0:02"), hooky = 2 lepší varianty prvních 3 sekund (co ukázat + co říct / napsat);
tipy = pro každou oblast jedna konkrétní rada pro TOTO video, jak hodnotu zlepšit (u drift jak ho snížit), max 1 věta;
vylepseni = 3–5 nejdůležitějších změn seřazených od největšího dopadu na skóre: co udělat (konkrétně, s časem), proč, dopad.
Kontext kanálu: Deník hokeje – česká hokejová historie, příběhy a dokumenty. Piš česky, stručně a konkrétně.
Hook (první 1–2 s) hodnoť podle těchto pravidel a v doporučeních navrhni lepší hook konkrétním vzorcem (napiš jeho název):
${window.DHAI?.HOOKY || ""}`;
}

function zadaniAI(m, l, sVidem) {
  const krokOsy = m.delka > 60 ? 2 : 1;
  return `${sVidem ? "Přiložené video" : "Přiložené snímky z videa (čas v sekundách je u každého v pořadí: " + m.snimky.map((s) => s.t).join(", ") + ")"}.
Platforma: ${PLATFORMY[platforma]}.${tema ? `\nO čem video je (od autora): ${tema}` : ""}
Délka: ${m.delka} s, rozlišení ${m.rozmer.w}×${m.rozmer.h}.
NAMĚŘENO v prohlížeči (spolehlivé, použij to):
- střihy v časech (s): ${m.strihy.join(", ") || "žádné"} (${l.strihu10} střihů na 10 s)
- pohyb v obraze po sekundách (0 = statický obraz, 0.05+ = hodně pohybu): ${m.pohyb.map((x) => x.toFixed(3)).join(", ")}
- hlasitost po sekundách (0–1, relativně): ${m.hlasitost ? m.hlasitost.map((x) => x.toFixed(2)).join(", ") : "video nemá zvuk"}
${l.rizika.length ? `- rizikové úseky: ${l.rizika.map((r) => `${cas(r.t)} ${r.popis}`).join("; ")}` : ""}
${sVidem ? "" : "Zvuk ani řeč neslyšíš – sluch a jazyk odhadni z naměřené hlasitosti a z textu na snímcích, opatrně.\n"}casova_osa: krok ${krokOsy} s, od 0 do ${Math.floor(m.delka)}.`;
}

async function naGemini(cesta, telo, signal) {
  return fetch(`https://generativelanguage.googleapis.com/${cesta}`, {
    method: telo ? "POST" : "GET", signal,
    headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKlic() },
    body: telo ? JSON.stringify(telo) : undefined,
  });
}

// velké video → Gemini Files API (soubor si Google drží 48 h, pak ho sám smaže)
async function nahrajDoGemini(f, mime, hlaseni) {
  hlaseni("Nahrávám video do Gemini…");
  const start = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
    method: "POST",
    headers: {
      "x-goog-api-key": geminiKlic(), "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(f.size), "X-Goog-Upload-Header-Content-Type": mime, "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: "dh-viral" } }),
  });
  const url = start.headers.get("x-goog-upload-url");
  if (!start.ok || !url) throw new Error(`Nahrání videa do Gemini selhalo (${start.status}). Zkus kratší nebo menší video (do 14 MB jde napřímo).`);
  const nahrano = await fetch(url, { method: "POST", headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" }, body: f });
  let info = (await nahrano.json()).file;
  for (let i = 0; info?.state === "PROCESSING" && i < 60; i++) {
    hlaseni("Gemini zpracovává video…");
    await spi(2500);
    info = await (await naGemini(`v1beta/${info.name}`)).json();
  }
  if (!info || info.state !== "ACTIVE") throw new Error("Gemini video nezpracovalo – zkus jiný formát (MP4).");
  return info.uri;
}

async function geminiVideo(m, l, hlaseni) {
  const f = soubor, mime = f.type || (/\.mov$/i.test(f.name) ? "video/quicktime" : "video/mp4");
  let cast;
  if (f.size <= INLINE_MAX) {
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(f); });
    cast = { inlineData: { mimeType: mime, data } };
  } else cast = { fileData: { mimeType: mime, fileUri: await nahrajDoGemini(f, mime, hlaseni) } };

  const modely = ["gemini-2.5-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-3.7-flash", "gemini-3.8-flash"];
  const konec = Date.now() + 300000;
  let limit = false, chyba = null;
  for (const model of modely) {
    if (Date.now() > konec - 5000) break;
    hlaseni("AI sleduje video…");
    const stop = new AbortController(), casovac = setTimeout(() => stop.abort(), Math.min(150000, konec - Date.now()));
    let odp;
    try {
      odp = await naGemini(`v1beta/models/${model}:generateContent`, {
        systemInstruction: { parts: [{ text: systemPrompt() }] },
        contents: [{ role: "user", parts: [cast, { text: zadaniAI(m, l, true) }] }],
        generationConfig: {
          responseMimeType: "application/json", responseJsonSchema: SCHEMA, temperature: 0.35,
          ...(m.delka > 60 ? { mediaResolution: "MEDIA_RESOLUTION_LOW" } : {}),
          ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 1024 } } : {}),
        },
      }, stop.signal);
    } catch (e) { clearTimeout(casovac); chyba = e.name === "AbortError" ? new Error(`Model ${model} neodpověděl včas.`) : e; continue; }
    clearTimeout(casovac);
    if (odp.ok) {
      const data = await odp.json();
      const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
      try { const r = JSON.parse(text); r.model = model; return r; } catch { chyba = new Error("AI vrátila neplatnou odpověď."); continue; }
    }
    const telo = await odp.text();
    if (odp.status === 404) continue;
    if (odp.status === 429) { limit = window.DHAI?.rozborLimitu ? window.DHAI.rozborLimitu(telo, limit && limit.denni !== undefined ? limit : null) : true; continue; }
    if (odp.status >= 500) { chyba = new Error(`Model ${model} je přetížený.`); continue; }
    if (/API key|API_KEY/i.test(telo)) throw new Error("Neplatný Gemini klíč – zkontroluj ho v Můj styl a AI.");
    chyba = new Error(`Gemini chyba ${odp.status}: ${telo.slice(0, 180)}`);
  }
  if (limit && !chyba) throw (window.DHAI?.limitChyba && typeof limit === "object" ? window.DHAI.limitChyba(limit) : new Error("Gemini teď hlásí limit požadavků – zkus to za chvilku znovu."));
  throw chyba || new Error("Gemini teď neodpovídá, zkus to za chvíli.");
}

async function claudeSnimky(m, l) {
  return AI().gemini({ // sZalohou: Claude, případně Gemini – obojí dostane snímky
    system: systemPrompt(), zadani: zadaniAI(m, l, false), schema: SCHEMA, teplota: 0.35,
    obrazky: m.snimky.map((s) => ({ mime: "image/jpeg", data: s.data.split(",")[1] })),
  });
}

// bez AI: hrubý odhad čistě z měření
function jenMereni(m, l) {
  const zv = m.hlasitost ? prumer(m.hlasitost) * 100 : 10, po = omez(prumer(m.pohyb) * 1500, 5, 95);
  const osa = m.pohyb.map((p, t) => {
    const z = omez(p * 1500, 5, 95), s = m.hlasitost ? m.hlasitost[t] * 100 : 10;
    const riz = l.rizika.some((r) => t >= r.t && t < r.t + parseInt(r.popis, 10));
    return { t, pozornost: Math.round(omez(55 + z * 0.3 + s * 0.15 - (riz ? 25 : 0) - t * 0.4, 5, 98)), zrak: Math.round(z), sluch: Math.round(s), jazyk: 30, emoce: 30, drift: riz ? 70 : 30 };
  });
  return {
    skore: l.celkem, hook: l.hook, vrchol_hooku_s: 0, udrzeni: Math.round(omez(l.celkem * 0.9, 5, 95)),
    oblasti: { zrak: Math.round(po), sluch: Math.round(zv), jazyk: 30, pozornost: l.hook, emoce: 30, pamet: 30, drift: Math.round(omez(100 - l.celkem, 5, 95)) },
    casova_osa: osa, momenty: l.rizika.map((r) => ({ t: r.t, typ: "pokles", popis: r.popis })),
    shrnuti: "Odhad jen z měření střihu, pohybu a zvuku (bez AI). Pro rozbor obsahu vlož Gemini klíč (zdarma) v Můj styl a AI.",
    silne: [], slabe: l.rizika.map((r) => `${cas(r.t)} – ${r.popis}`), upravy: [], hooky: [], tipy: {}, vylepseni: [], model: "jen měření",
  };
}

// =================================================================== analýza ==
async function analyzuj() {
  if (!soubor || bezi) return;
  bezi = true; vysledek = null; postup = "Měřím video…"; vykresli();
  const hlaseni = (t) => { postup = t; const el = $("#vpPostup"); if (el) el.textContent = t; };
  try {
    mereni = await zmer(soubor, hlaseni);
    if (mereni.delka > MAX_DELKA) throw new Error(`Video má ${cas(mereni.delka)} – maximum je ${cas(MAX_DELKA)}. Testuj hlavně úvod (prvních 15–60 s).`);
    const l = lokalne(mereni);
    let r, rezim;
    if (geminiKlic()) {
      try { r = await geminiVideo(mereni, l, hlaseni); rezim = "Gemini vidí i slyší video"; }
      catch (e) { if (!AI()?.maClaude()) throw e; toast(`Gemini: ${e.message} Zkouším Claude se snímky.`, "chyba"); }
    }
    if (!r && AI()?.maKlic()) { hlaseni("AI prohlíží snímky z videa…"); r = await claudeSnimky(mereni, l); rezim = "AI vidí snímky, zvuk jen naměřený"; }
    if (!r) { r = jenMereni(mereni, l); rezim = "bez AI – jen měření"; }
    // AI + měření: měření drží skóre při zemi, když AI přestřelí
    const sk = (x) => Math.round(omez(Number(x) || 0, 0, 100));
    vysledek = {
      ...r, rezim, lokal: l,
      skore: sk(r.model === "jen měření" ? r.skore : 0.78 * r.skore + 0.22 * l.celkem),
      hook: sk(r.model === "jen měření" ? r.hook : 0.72 * r.hook + 0.28 * l.hook),
      udrzeni: sk(r.udrzeni),
      oblasti: Object.fromEntries(OBLASTI.map((o) => [o.k, sk(r.oblasti?.[o.k])])),
      casova_osa: (r.casova_osa || []).filter((x) => Number.isFinite(x.t)).sort((a, b) => a.t - b.t),
      delka: mereni.delka, strihy: mereni.strihy, hlasitost: mereni.hlasitost, nahled: mereni.nahled,
      nazev: soubor.name, cas: Date.now(), platforma, tema, id: `v${Date.now()}`,
    };
    ulozDoHistorie(vysledek);
  } catch (e) {
    vysledek = { chyba: e.message };
  } finally {
    bezi = false; vykresli();
  }
}

function ulozDoHistorie(v) {
  const h = historie().filter((x) => x.id !== v.id);
  h.unshift(v);
  while (h.length > 15 || (!uloz(HIST, h) && h.length > 1)) h.pop();
  vyplnPrehled();
}

// =================================================================== vykreslení ==
function ikonaMozku() {
  return `<svg class="ik"><use href="#i-mozek"/></svg>`;
}

function krivkaSvg(v) {
  const osa = v.casova_osa;
  if (!osa?.length) return `<p class="muted">Křivka není k dispozici.</p>`;
  const W = 900, H = 200, d = Math.max(v.delka, osa.at(-1).t, 1);
  const x = (t) => (t / d) * W, y = (p) => H - 14 - (omez(p, 0, 100) / 100) * (H - 30);
  const body = osa.map((b) => `${x(b.t).toFixed(1)},${y(b.pozornost).toFixed(1)}`);
  const plocha = `M${x(osa[0].t)},${H - 14} L${body.join(" L")} L${x(osa.at(-1).t)},${H - 14} Z`;
  const zvuk = v.hlasitost ? v.hlasitost.map((h, t) => `${x(t + 0.5).toFixed(1)},${(H - 14 - h * 40).toFixed(1)}`).join(" ") : "";
  const momenty = (v.momenty || []).map((m, i) => {
    const b = osa.reduce((a, c) => (Math.abs(c.t - m.t) < Math.abs(a.t - m.t) ? c : a), osa[0]);
    return `<g class="vp-moment ${m.typ === "pokles" ? "dolu" : "nahoru"}" data-vp-skok="${m.t}"><circle cx="${x(m.t)}" cy="${y(b.pozornost)}" r="7"/><text x="${x(m.t)}" y="${y(b.pozornost) - 13}">${i + 1}</text><title>${esc(cas(m.t))} – ${esc(m.popis)}</title></g>`;
  }).join("");
  const strihy = (v.strihy || []).map((t) => `<line x1="${x(t)}" x2="${x(t)}" y1="${H - 12}" y2="${H - 2}"/>`).join("");
  const mrizka = [25, 50, 75].map((p) => `<line x1="0" x2="${W}" y1="${y(p)}" y2="${y(p)}"/>`).join("");
  return `<svg class="vp-krivka" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-vp-krivka>
    <defs><linearGradient id="vpGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc000" stop-opacity=".55"/><stop offset="1" stop-color="#b0121a" stop-opacity=".05"/></linearGradient></defs>
    <g class="vp-mrizka-k">${mrizka}</g>
    ${zvuk ? `<polyline class="vp-zvuk" points="${zvuk}"/>` : ""}
    <path d="${plocha}" fill="url(#vpGrad)"/><polyline class="vp-cara" points="${body.join(" ")}"/>
    <g class="vp-strihy">${strihy}</g>${momenty}
    <line class="vp-hlava" x1="0" x2="0" y1="0" y2="${H}" hidden/>
  </svg>
  <div class="vp-osa-popis"><span>0:00</span><span class="muted">pozornost diváků · <i class="vp-leg-zvuk"></i> hlasitost · <i class="vp-leg-strih"></i> střih</span><span>${cas(d)}</span></div>`;
}

const uroven = (ob, h) => {
  if (h == null) return { t: "–", c: "" };
  if (ob.zle) return h <= ob.cil[1] ? { t: "Nízké ✓", c: "ok" } : h <= ob.cil[1] + 20 ? { t: "Zvýšené", c: "warn" } : { t: "Vysoké", c: "bad" };
  return h >= ob.cil[0] ? (h > ob.cil[1] ? { t: "Velmi silná", c: "ok" } : { t: "V cíli", c: "ok" }) : h >= ob.cil[0] - 15 ? { t: "Pod cílem", c: "warn" } : { t: "Slabá", c: "bad" };
};
const mezera = (ob, h) => (ob.zle ? Math.max(0, h - ob.cil[1]) : Math.max(0, ob.cil[0] - h));

function sparkline(v, k) {
  const osa = v.casova_osa;
  if (!osa?.length || !Number.isFinite(osa[0][k])) return "";
  const W = 120, H = 30, d = Math.max(osa.at(-1).t, 1);
  const body = osa.map((b) => `${((b.t / d) * W).toFixed(1)},${(H - 2 - (omez(b[k], 0, 100) / 100) * (H - 4)).toFixed(1)}`).join(" ");
  return `<svg class="vp-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${body}"/></svg>`;
}

function panelMozku(v) {
  return `<div class="vp-mozek-panel">
    <div class="vp-legenda"><div class="vp-skala"></div><div><span>NÍZKÁ</span><span>VYSOKÁ</span></div></div>
    <div class="vp-potencial"><small>Virální potenciál</small><b>${v ? v.skore : "–"}<span>/100</span></b>${v ? `<em class="${v.skore >= 65 ? "ok" : v.skore >= 45 ? "warn" : "bad"}">${v.skore >= 75 ? "Výborné" : v.skore >= 65 ? "Silné" : v.skore >= 45 ? "Průměrné" : v.skore >= 30 ? "Slabší" : "Slabé"}</em>` : ""}</div>
    <div class="vp-mozek" id="vpMozek"></div>
    <div class="vp-pohledy">${[["predek", "Zepředu"], ["bok", "Zleva"], ["pravy", "Zprava"], ["shora", "Shora"], ["zezadu", "Zezadu"], ["otacet", "⟳ Otáčet"]].map(([k, n]) => `<button type="button" data-vp-pohled="${k}">${n}</button>`).join("")}</div>
    ${v?.nahled ? `<div class="vp-mini"><img src="${v.nahled}" alt=""><span>${cas(v.delka)}</span></div>` : ""}
    <div class="vp-metriky">
      <div><small>Délka</small><b>${v ? cas(v.delka) : "–"}</b></div>
      <div><small>Hook Score</small><b>${v ? v.hook : "–"}</b>${v?.vrchol_hooku_s != null && v.model !== "jen měření" ? `<em>vrchol ${cas(v.vrchol_hooku_s)}</em>` : ""}</div>
      <div><small>Hold Rate</small><b>${v ? `${v.udrzeni}%` : "–"}</b></div>
    </div>
  </div>
  <p class="muted vp-napoveda">Táhni myší pro otočení · najeď na oblast níž a mozek ji zvýrazní${v && videoUrl && v.nazev === soubor?.name ? " · při přehrávání se mozek mění s videem" : ""}</p>`;
}

function oblastiHtml(v) {
  const o = v.oblasti, tipy = v.tipy || {};
  return `<div class="card vp-odezva"><div class="st-hlava"><h2>Mozková odezva</h2><span class="muted">7 oblastí · pruh = hodnota, světlá zóna = cíl pro krátká videa</span></div>
    <div class="vp-ob-mrizka">${OBLASTI.map((ob) => {
      const h = o[ob.k], u = uroven(ob, h), tip = tipy[ob.k] || (mezera(ob, h) > 0 ? ob.tip : ob.ok);
      return `<div class="vp-ob ${u.c}${ob.zle ? " zle" : ""}" data-vp-zvyrazni="${ob.k}" title="${esc(ob.popis)}">
        <div class="vp-ob-top"><span class="vp-ob-ik">${ob.ik}</span><div class="vp-ob-jm"><b>${esc(ob.nazev)}</b><small>${esc(ob.en)}</small></div>
          <strong data-vp-ob="${ob.k}">${h}%</strong></div>
        <div class="vp-bar2"><u style="left:${ob.cil[0]}%;width:${ob.cil[1] - ob.cil[0]}%"></u><i data-vp-bar="${ob.k}" style="width:${h}%"></i></div>
        <div class="vp-ob-meta"><span class="vp-chip ${u.c}">${u.t}</span><span class="muted">cíl ${ob.zle ? `pod ${ob.cil[1]}` : `${ob.cil[0]}–${ob.cil[1]}`} %</span>${sparkline(v, ob.k)}</div>
        <p class="vp-tip">💡 ${esc(tip)}</p></div>`;
    }).join("")}
    <div class="vp-ob vp-ob-souhrn"><small class="muted">Nejsilnější</small><b>${(() => { const x = OBLASTI.filter((ob) => !ob.zle).sort((a, b) => o[b.k] - o[a.k])[0]; return `${x.ik} ${esc(x.nazev)} · ${o[x.k]} %`; })()}</b>
      <small class="muted">Největší rezerva</small><b>${(() => { const x = [...OBLASTI].sort((a, b) => mezera(b, o[b.k]) - mezera(a, o[a.k]))[0]; return mezera(x, o[x.k]) > 0 ? `${x.ik} ${esc(x.nazev)} · ${o[x.k]} %` : "vše v cíli 👌"; })()}</b></div>
  </div></div>`;
}

function vylepseniSeznam(v) {
  if (v.vylepseni?.length) return v.vylepseni.slice(0, 5);
  const o = v.oblasti;
  const z = OBLASTI.map((ob) => ({ ob, m: mezera(ob, o[ob.k]) })).filter((x) => x.m > 0).sort((a, b) => b.m - a.m)
    .map(({ ob, m }) => ({ oblast: ob.k, co: (v.tipy || {})[ob.k] || ob.tip, proc: `${ob.nazev} ${o[ob.k]} % (cíl ${ob.zle ? `pod ${ob.cil[1]}` : `od ${ob.cil[0]}`} %)`, dopad: m > 25 ? "vysoký" : m > 10 ? "střední" : "nízký" }));
  const r = (v.lokal?.rizika || []).map((x) => ({ oblast: "drift", co: `${cas(x.t)}: ${x.popis} – zkrať nebo přidej střih / zvuk`, proc: "naměřeno ve videu", dopad: "střední" }));
  return [...z, ...r].slice(0, 5);
}

function vylepseniHtml(v) {
  const seznam = vylepseniSeznam(v);
  const ob = (k) => OBLASTI.find((o) => o.k === k);
  return `<div class="card ai-karta vp-vylepseni"><div class="st-hlava"><h2>🛠️ Co vylepšit</h2><span class="muted">seřazeno podle dopadu na skóre</span></div>
    ${seznam.length ? `<ol class="vp-vyl-seznam">${seznam.map((x) => `<li data-vp-zvyrazni="${ob(x.oblast) ? x.oblast : ""}">
      <div class="vp-vyl-hlava"><span class="vp-chip ${x.dopad === "vysoký" ? "bad" : x.dopad === "střední" ? "warn" : ""}">dopad: ${esc(x.dopad)}</span>${ob(x.oblast) ? `<span class="vp-vyl-ob">${ob(x.oblast).ik} ${esc(ob(x.oblast).nazev)}</span>` : ""}</div>
      <b>${esc(x.co)}</b>${x.proc ? `<small class="muted">${esc(x.proc)}</small>` : ""}</li>`).join("")}</ol>`
      : `<p class="muted" style="margin:0">Všechny oblasti jsou v cíli. Zkus 2–3 varianty háčku a porovnej je v historii.</p>`}</div>`;
}

function signalyHtml(v) {
  const l = v.lokal || {}, osa = v.casova_osa || [];
  const staticke = (l.rizika || []).filter((r) => /pohybu/.test(r.popis)).reduce((a, r) => a + parseInt(r.popis, 10), 0);
  const ticho = (l.rizika || []).filter((r) => /ticho/.test(r.popis)).reduce((a, r) => a + parseInt(r.popis, 10), 0);
  let pokles = null;
  for (let i = 1; i < osa.length; i++) { const d = osa[i - 1].pozornost - osa[i].pozornost; if (!pokles || d > pokles.d) pokles = { d, t: osa[i].t }; }
  const pr = osa.length ? Math.round(prumer(osa.map((b) => b.pozornost))) : null;
  const t = (n, h, p, c = "") => `<div class="vp-sig ${c}"><small>${n}</small><b>${h}</b><span>${p}</span></div>`;
  const tempo = l.strihu10;
  return `<div class="card vp-signaly"><div class="st-hlava"><h2>📏 Signály z videa</h2><span class="muted">naměřeno přímo z obrazu a zvuku</span></div>
    <div class="vp-sig-mrizka">
      ${t("Tempo střihu", tempo != null ? `${tempo.toLocaleString("cs-CZ")}<em>/10 s</em>` : "–", "ideál 2–6 střihů", tempo == null ? "" : tempo >= 2 && tempo <= 6 ? "ok" : "warn")}
      ${t("Síla začátku", l.hook ?? "–", "pohyb + střih + zvuk v 0–2 s", (l.hook ?? 0) >= 60 ? "ok" : (l.hook ?? 0) >= 40 ? "warn" : "bad")}
      ${t("Statické úseky", `${staticke}<em> s</em>`, "bez pohybu a střihu", staticke ? (staticke >= 6 ? "bad" : "warn") : "ok")}
      ${t("Ticho", v.hlasitost ? `${ticho}<em> s</em>` : "–", v.hlasitost ? "úseky bez zvuku" : "video nemá zvuk", !v.hlasitost ? "bad" : ticho ? "warn" : "ok")}
      ${t("Průměrná pozornost", pr != null ? `${pr}<em> %</em>` : "–", "z křivky pozornosti", pr == null ? "" : pr >= 60 ? "ok" : pr >= 45 ? "warn" : "bad")}
      ${t("Největší pokles", pokles && pokles.d > 0 ? `−${Math.round(pokles.d)}<em> b.</em>` : "–", pokles && pokles.d > 0 ? `v čase ${cas(pokles.t)}` : "bez propadu", pokles && pokles.d > 15 ? "bad" : pokles && pokles.d > 7 ? "warn" : "ok")}
    </div></div>`;
}

function rozborHtml(v) {
  const seznam = (a) => (a?.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="muted">–</p>`);
  return `<div class="card ai-karta vp-rozbor">
    <div class="st-hlava"><h2>✨ Rozbor a úpravy</h2><span class="pill">${esc(v.rezim)}</span></div>
    <p class="vp-shrnuti">${esc(v.shrnuti)}</p>
    ${v.momenty?.length ? `<h3 class="st-h3">Klíčové momenty</h3><ol class="vp-momenty">${v.momenty.map((m) => `<li class="${m.typ === "pokles" ? "dolu" : "nahoru"}"><button type="button" class="vp-cas" data-vp-skok="${m.t}">${cas(m.t)}</button><span>${m.typ === "pokles" ? "📉" : "📈"} ${esc(m.popis)}</span></li>`).join("")}</ol>` : ""}
    <div class="vp-dva">
      <div><h3 class="st-h3">Co funguje</h3>${seznam(v.silne)}</div>
      <div><h3 class="st-h3">Co brzdí</h3>${seznam(v.slabe)}</div>
    </div>
    ${v.upravy?.length ? `<h3 class="st-h3">Úpravy střihu</h3><div class="vp-upravy">${v.upravy.map((u) => `<div><b>${esc(u.cas)}</b><span>${esc(u.co)}</span></div>`).join("")}</div>` : ""}
    ${v.hooky?.length ? `<h3 class="st-h3">Lepší háček (první 3 s)</h3><div class="vp-hooky">${v.hooky.map((h, i) => `<div><b>Varianta ${"AB"[i] || i + 1}</b><p>${esc(h)}</p><button type="button" class="btn small ghost" data-vp-kopir="${i}">📋 Kopírovat</button></div>`).join("")}</div>` : ""}
    <p class="muted vp-pozn">Odhad AI a měření, ne skutečné měření mozku. Nejvíc řekne porovnání verzí stejného videa – a pak skutečná retence v YT Analytics.</p>
  </div>`;
}

function historieHtml(aktualniId) {
  const h = historie();
  if (!h.length) return "";
  const nej = Math.max(...h.map((x) => x.skore));
  return `<div class="card vp-historie"><div class="st-hlava"><h2>Historie a verze</h2><span class="muted">porovnej verze stejného videa</span>
    <button type="button" class="btn small ghost" data-vp="smazat-hist">Vymazat</button></div>
    <div class="vp-hist-seznam">${h.map((x) => `<button type="button" class="vp-hist${x.id === aktualniId ? " on" : ""}" data-vp-hist="${x.id}">
      ${x.nahled ? `<img src="${x.nahled}" alt="">` : "<span></span>"}
      <span class="vp-hist-txt"><b>${esc(x.nazev)}</b><small>${new Date(x.cas).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })} · ${esc(PLATFORMY[x.platforma] || "")}</small></span>
      <span class="vp-hist-sk${x.skore === nej && h.length > 1 ? " nej" : ""}"><b>${x.skore}</b><small>hook ${x.hook} · hold ${x.udrzeni}%</small></span></button>`).join("")}</div></div>`;
}

function vykresli() {
  const el = $("#viralObsah");
  if (!el) return;
  const v = vysledek && !vysledek.chyba ? vysledek : null;
  el.innerHTML = `
    <div class="vp-mrizka">
      <div class="card vp-vstup">
        <h2>Video</h2>
        ${videoUrl ? `<div class="vp-prehravac"><video id="vpVideo" src="${videoUrl}" controls playsinline preload="metadata"></video>
            <button type="button" class="btn small ghost" data-vp="jine">↺ Jiné video</button></div>`
          : `<label class="vp-drop" id="vpDrop"><input type="file" accept="video/*" id="vpSoubor" hidden>${ikonaMozku()}
            <b>Přetáhni sem video</b><span>nebo klikni a vyber – háček, reel, short nebo úvod videa<br>vertikální i horizontální, ideálně 5–60 s (max 3 min)</span></label>`}
        <div class="vp-pole">
          <label>Kam to půjde<select id="vpPlatforma">${Object.entries(PLATFORMY).map(([k, n]) => `<option value="${k}"${k === platforma ? " selected" : ""}>${n}</option>`).join("")}</select></label>
          <label>O čem to je <small class="muted">(nepovinné)</small><input id="vpTema" value="${esc(tema)}" placeholder="např. Nagano 98 – finále, Haškův zákrok"></label>
        </div>
        <button type="button" class="btn vp-spust" data-vp="spust" ${!soubor || bezi ? "disabled" : ""}>${bezi ? "Analyzuji…" : `${ikonaMozku()} Předpovědět virální potenciál`}</button>
        ${bezi ? `<div class="vp-postup"><i></i><span id="vpPostup">${esc(postup)}</span></div>` : ""}
        ${vysledek?.chyba ? `<p class="zprava chyba">${esc(vysledek.chyba)}</p>` : ""}
        <p class="muted vp-info">${geminiKlic() ? "✓ Gemini: AI video vidí i slyší (zdarma)." : AI()?.maClaude() ? "Claude: AI dostane snímky z videa, zvuk se jen změří. Pro poslech videa přidej i Gemini klíč (zdarma)." : `Bez AI klíče je to jen hrubé měření. <a href="#" data-jdi-na-ai>Vlož Gemini klíč</a> – zdarma, AI pak video vidí i slyší.`}
          Video se nikam neukládá, Gemini ho zpracuje a do 48 h smaže.</p>
      </div>
      <div class="card vp-vysledek">${panelMozku(v)}</div>
    </div>
    ${v ? `${oblastiHtml(v)}<div class="vp-dva-karty">${vylepseniHtml(v)}${signalyHtml(v)}</div><div class="card vp-krivka-karta"><div class="st-hlava"><h2>Křivka pozornosti</h2><span class="muted">${videoUrl && v.nazev === soubor?.name ? "klikni na bod – video skočí na to místo, mozek se mění s videem" : "průběh odhadované pozornosti"}</span></div>${krivkaSvg(v)}</div>
      <div class="vp-spodek">${rozborHtml(v)}${historieHtml(v.id)}</div>` : historieHtml(null) ? `<div class="vp-spodek">${historieHtml(null)}</div>` : ""}`;

  const host = $("#vpMozek");
  if (host) {
    mozek = new Mozek(host);
    if (v) mozek.nastav(v.oblasti); else mozek.nastav({}, { klid: true });
  }
  napojVideo();
}

// mozek a křivka se hýbou s přehrávaným videem
function napojVideo() {
  const video = $("#vpVideo"), v = vysledek;
  if (!video || !v?.casova_osa?.length || v.nazev !== soubor?.name) return;
  const hlava = $(".vp-hlava"), d = Math.max(v.delka, v.casova_osa.at(-1).t, 1);
  const aktualizuj = () => {
    const t = video.currentTime;
    if (hlava) { const xx = (t / d) * 900; hlava.setAttribute("x1", xx); hlava.setAttribute("x2", xx); hlava.hidden = false; }
    if (video.paused && t === 0) { mozek?.nastav(v.oblasti); return; }
    const b = v.casova_osa.reduce((a, c) => (Math.abs(c.t - t) < Math.abs(a.t - t) ? c : a), v.casova_osa[0]);
    const hodnoty = { ...v.oblasti, zrak: b.zrak, sluch: b.sluch, jazyk: b.jazyk, emoce: b.emoce, drift: b.drift, pozornost: b.pozornost };
    mozek?.nastav(hodnoty);
    for (const ob of OBLASTI) {
      const el = $(`[data-vp-ob="${ob.k}"]`), bar = $(`[data-vp-bar="${ob.k}"]`);
      if (el) el.textContent = `${Math.round(hodnoty[ob.k])}%`;
      if (bar) bar.style.width = `${omez(hodnoty[ob.k], 0, 100)}%`;
    }
  };
  video.addEventListener("timeupdate", aktualizuj);
  video.addEventListener("seeked", aktualizuj);
  video.addEventListener("ended", () => { mozek?.nastav(v.oblasti); });
}

function vyberSoubor(f) {
  if (!f) return;
  if (!/^video\//.test(f.type) && !/\.(mp4|mov|webm|m4v|mkv)$/i.test(f.name)) { toast("Tohle není video.", "chyba"); return; }
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  soubor = f; videoUrl = URL.createObjectURL(f); vysledek = null; mereni = null;
  vykresli();
}

// =================================================================== karta na Přehledu ==
function vyplnPrehled() {
  const el = $("#phViral");
  if (!el) return;
  const posl = historie()[0];
  if (!el.dataset.hotovo) {
    el.dataset.hotovo = "1";
    el.innerHTML = `<div class="vp-ph">
      <div class="vp-ph-mozek" id="vpPhMozek"></div>
      <div class="vp-ph-text"><h2>🧠 Virální potenciál</h2><div id="vpPhInfo"></div>
        <div class="akce"><button type="button" class="btn small" data-jdi="viral">Otestovat video</button></div></div>
      <div class="vp-ph-hist" id="vpPhHist"></div></div>`;
    mozekPrehled = new Mozek($("#vpPhMozek"), { maly: true });
  }
  const info = $("#vpPhInfo");
  if (info) info.innerHTML = posl
    ? `<p class="muted" style="margin:0 0 8px">Poslední test: <b>${esc(posl.nazev)}</b></p>
       <div class="vp-ph-cisla"><div><b>${posl.skore}</b><small>potenciál</small></div><div><b>${posl.hook}</b><small>hook</small></div><div><b>${posl.udrzeni}%</b><small>hold rate</small></div></div>`
    : `<p class="muted" style="margin:0">Nahraj háček nebo short a AI odhadne, jak zabere: skóre, sílu prvních vteřin, udržení a kde lidi odcházejí.</p>`;
  const hist = $("#vpPhHist"), h = historie();
  if (hist) hist.innerHTML = h.length > 1
    ? `<small class="muted">Poslední testy</small>${h.slice(0, 4).map((x) => `<div class="vp-ph-radek">${x.nahled ? `<img src="${x.nahled}" alt="">` : "<span></span>"}<span>${esc(x.nazev)}</span><b>${x.skore}</b></div>`).join("")}`
    : `<small class="muted">Jak na to</small><ol class="vp-ph-kroky"><li>Nahraj 2–3 verze stejného háčku</li><li>Porovnej skóre, hook a hold rate</li><li>Použij úpravy střihu od AI</li><li>Ověř to na retenci v YT Analytics</li></ol>`;
  if (posl) mozekPrehled?.nastav(posl.oblasti); else mozekPrehled?.nastav({}, { klid: true });
}

// =================================================================== události ==
function init() {
  const el = $("#viralObsah");
  if (!el) return;
  el.addEventListener("click", async (e) => {
    const t = e.target.closest("button, [data-vp-skok]");
    if (!t) return;
    const d = t.dataset;
    if (d.vp === "spust") return analyzuj();
    if (d.vpPohled) { const ot = mozek?.pohled(d.vpPohled); $$("[data-vp-pohled]").forEach((b) => b.classList.toggle("on", b === t && d.vpPohled !== "otacet")); $('[data-vp-pohled="otacet"]')?.classList.toggle("on", !!ot); return; }
    if (d.vp === "jine") { if (videoUrl) URL.revokeObjectURL(videoUrl); soubor = null; videoUrl = ""; vysledek = null; return vykresli(); }
    if (d.vp === "smazat-hist") { if (confirm("Smazat celou historii testů?")) { uloz(HIST, []); vykresli(); vyplnPrehled(); } return; }
    if (d.vpHist) { vysledek = historie().find((x) => x.id === d.vpHist) || null; vykresli(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (d.vpKopir !== undefined) { try { await navigator.clipboard.writeText(vysledek.hooky[+d.vpKopir]); toast("Zkopírováno 📋"); } catch { toast("Kopírování selhalo.", "chyba"); } return; }
    if (d.vpSkok !== undefined) {
      const video = $("#vpVideo");
      if (video && vysledek?.nazev === soubor?.name) { video.currentTime = +d.vpSkok; video.play().catch(() => {}); video.scrollIntoView({ behavior: "smooth", block: "center" }); }
    }
  });
  // klik do křivky = skok ve videu
  el.addEventListener("pointerdown", (e) => {
    const svg = e.target.closest("[data-vp-krivka]"), video = $("#vpVideo");
    if (!svg || !video || e.target.closest("[data-vp-skok]") || vysledek?.nazev !== soubor?.name) return;
    const r = svg.getBoundingClientRect();
    video.currentTime = omez((e.clientX - r.left) / r.width) * Math.max(vysledek.delka, 1);
  });
  el.addEventListener("mouseover", (e) => { const z = e.target.closest("[data-vp-zvyrazni]"); mozek?.zvyrazni(z?.dataset.vpZvyrazni || null); });
  el.addEventListener("mouseleave", () => mozek?.zvyrazni(null));
  el.addEventListener("change", (e) => {
    if (e.target.id === "vpSoubor") vyberSoubor(e.target.files[0]);
    if (e.target.id === "vpPlatforma") platforma = e.target.value;
  });
  el.addEventListener("input", (e) => { if (e.target.id === "vpTema") tema = e.target.value; });
  el.addEventListener("dragover", (e) => { if (e.target.closest("#vpDrop")) { e.preventDefault(); $("#vpDrop").classList.add("drop"); } });
  el.addEventListener("dragleave", (e) => { e.target.closest("#vpDrop")?.classList.remove("drop"); });
  el.addEventListener("drop", (e) => { if (e.target.closest("#vpDrop")) { e.preventDefault(); vyberSoubor(e.dataTransfer.files[0]); } });
  document.addEventListener("dh:zalozka", (e) => {
    if (e.detail === "viral" && !mozek?.host?.isConnected) vykresli();
    if (e.detail === "prehled") vyplnPrehled();
  });
  if (!$("#zalozkaViral")?.hidden) vykresli();
  vyplnPrehled();
}

window.DHViral = { otestuj: (f) => { window.DHShell?.jdi("viral"); vyberSoubor(f); }, vyplnPrehled, historie, pohled: (n) => mozek?.pohled(n) };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
