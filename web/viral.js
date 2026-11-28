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
  { k: "zrak", nazev: "Zraková kůra", en: "Visual Cortex", popis: "dění v obraze, pohyb, kontrast, tváře" },
  { k: "sluch", nazev: "Sluchová kůra", en: "Auditory Cortex", popis: "zvuk, hudba, hlas, dynamika" },
  { k: "jazyk", nazev: "Jazyková síť", en: "Language Network", popis: "mluvené slovo a text na obrazovce" },
  { k: "pozornost", nazev: "Řízení pozornosti", en: "Attention Control", popis: "překvapení, napětí, otázky, změny" },
  { k: "emoce", nazev: "Emoce", en: "Amygdala", popis: "silné emoce, konflikt, humor, nostalgie" },
  { k: "pamet", nazev: "Paměť", en: "Hippocampus", popis: "příběh, zapamatovatelnost, známé tváře" },
  { k: "drift", nazev: "Odbíhání myšlenek", en: "Focus Drift", popis: "nuda, opakování – čím víc, tím hůř", zle: true },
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
let threeSlib = null;
const three = () => (threeSlib ||= import(THREE_URL));

// barevná škála: šedobílá kůra → lososová → červená → oranžová → žlutá (jako „heatmapa“ fMRI)
const SKALA = [[0, [0.90, 0.87, 0.86]], [0.22, [0.96, 0.66, 0.57]], [0.45, [0.91, 0.33, 0.22]], [0.7, [1.0, 0.62, 0.05]], [1, [1.0, 0.95, 0.62]]];
function barva(h, out, o) {
  let i = 1; while (i < SKALA.length - 1 && h > SKALA[i][0]) i++;
  const [a, ca] = SKALA[i - 1], [b, cb] = SKALA[i], t = omez((h - a) / (b - a));
  out[o] = lerp(ca[0], cb[0], t); out[o + 1] = lerp(ca[1], cb[1], t); out[o + 2] = lerp(ca[2], cb[2], t);
}

class Mozek {
  constructor(hostitel, { maly = false } = {}) {
    this.host = hostitel; this.maly = maly; this.cil = Object.fromEntries(OBLASTI.map((o) => [o.k, 0.25]));
    this.akt = { ...this.cil }; this.klid = true; this.rot = { x: 0.16, y: 0 }; this.tah = null; this.hotovo = false;
    this.pripravit().catch((e) => { this.host.innerHTML = `<p class="muted vp-bez3d">3D mozek se nepodařilo načíst (${esc(e.message)}).</p>`; });
  }

  async pripravit() {
    const T = await three();
    this.T = T;
    const platno = document.createElement("canvas");
    platno.className = "vp-platno";
    this.host.appendChild(platno);
    const r = this.r = new T.WebGLRenderer({ canvas: platno, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.scena = new T.Scene();
    this.kamera = new T.PerspectiveCamera(30, 1, 0.1, 50);
    this.kamera.position.set(0, 0.02, 4.15);
    this.scena.add(new T.HemisphereLight(0xffffff, 0x3a2020, 1.25));
    const sv = new T.DirectionalLight(0xffffff, 1.7); sv.position.set(1.5, 2.5, 4); this.scena.add(sv);
    const zad = new T.DirectionalLight(0xff4a3a, 0.9); zad.position.set(-2, 0.5, -4); this.scena.add(zad);
    this.skupina = new T.Group(); this.scena.add(this.skupina);

    this.casti = [];
    for (const strana of [-1, 1]) this.casti.push(this.hemisfera(strana));
    this.casti.push(this.mozecek());
    const kmen = new T.Mesh(new T.CylinderGeometry(0.12, 0.08, 0.62, 24),
      new T.MeshStandardMaterial({ color: 0xf08f6e, roughness: 0.6 }));
    kmen.position.set(0, -0.62, -0.18); kmen.rotation.x = 0.28; this.skupina.add(kmen);
    for (const c of this.casti) this.skupina.add(c.mesh);
    this.prebarvi(true);

    const zmena = () => {
      const w = this.host.clientWidth || 300, h = this.host.clientHeight || w * 0.8;
      r.setSize(w, h, false); this.kamera.aspect = w / h; this.kamera.updateProjectionMatrix();
    };
    this.ro = new ResizeObserver(zmena); this.ro.observe(this.host); zmena();

    platno.addEventListener("pointerdown", (e) => { this.tah = { x: e.clientX, y: e.clientY, rx: this.rot.x, ry: this.rot.y }; platno.setPointerCapture(e.pointerId); });
    platno.addEventListener("pointermove", (e) => {
      if (!this.tah) return;
      this.rot.y = this.tah.ry + (e.clientX - this.tah.x) * 0.01;
      this.rot.x = omez(this.tah.rx + (e.clientY - this.tah.y) * 0.01, -1.2, 1.2);
      this.posledniTah = performance.now();
    });
    const pust = () => { this.tah = null; };
    platno.addEventListener("pointerup", pust); platno.addEventListener("pointercancel", pust);
    this.hotovo = true;
    this.smycka = this.smycka.bind(this);
    requestAnimationFrame(this.smycka);
  }

  // jedna polokoule: deformovaná koule se závity (gyri), rýhami (sulci) a Sylviovou rýhou
  hemisfera(strana) {
    const T = this.T, g = new T.SphereGeometry(1, this.maly ? 130 : 240, this.maly ? 100 : 190);
    const p = g.attributes.position, n = p.count;
    const vahy = new Float32Array(n * OBLASTI.length), skvrny = new Float32Array(n), ryhy = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const m = x * strana; // >0 = vnější (laterální) strana
      let X = m < 0 ? x * 0.13 : x * 0.58, Y = y * 0.6, Z = z * 0.86;
      if (y < 0) Y *= 0.82 + 0.18 * (1 + y);                        // plošší spodek
      if (z < 0) { X *= 1 - 0.18 * (-z) ** 2; Y *= 1 - 0.12 * (-z) ** 2; } // zúžený týlní lalok
      Y += 0.06 * zvon(y, -0.55, 0.3) * krok(0.2, 0.7, m) * zvon(z, 0.1, 0.45); // spánkový lalok
      // závity a rýhy: hluboké rýhy tam, kde šum prochází nulou
      // závity: zaoblené hřbety, mezi nimi úzké rýhy (kde šum prochází nulou)
      const a = Math.abs(sum(x * 2.7 + 7 * strana, y * 2.9, z * 2.5));
      const b = Math.abs(sum(x * 5.4 + 3, y * 5.4, z * 5.0 + 11 * strana));
      let d = 0.034 * Math.sqrt(krok(0.0, 0.3, a)) + 0.012 * krok(0.0, 0.35, b) - 0.03;
      const sylvius = zvon(y - (-0.12 + 0.32 * z), 0, 0.09) * krok(0.25, 0.6, m) * krok(-0.5, 0.2, z);
      d -= 0.045 * sylvius;
      const delka = Math.hypot(X, Y, Z) || 1;
      X += (X / delka) * d; Y += (Y / delka) * d; Z += (Z / delka) * d;
      p.setXYZ(i, X + strana * 0.137, Y + 0.08, Z);
      ryhy[i] = omez(1 - (d + 0.03) / 0.04) * 0.7 + sylvius * 0.3;
      skvrny[i] = krok(-0.15, 0.35, sum(x * 2.4 + 20, y * 2.4, z * 2.4 + 5 * strana));
      const lat = krok(0.1, 0.6, m), med = krok(0.0, -0.5, m);
      const w = {
        zrak: krok(0.4, 0.85, -z),
        sluch: lat * zvon(y, -0.28, 0.3) * zvon(z, 0.05, 0.45),
        jazyk: lat * zvon(y, -0.05, 0.38) * zvon(z, 0.2, 0.5) * (strana < 0 ? 1 : 0.35),
        pozornost: krok(0.15, 0.6, y) * (zvon(z, 0.5, 0.3) + zvon(z, -0.25, 0.3)) * (0.5 + 0.5 * lat),
        emoce: krok(0.3, 0.7, -y) * zvon(z, 0.35, 0.3),
        pamet: krok(0.25, 0.6, -y) * (med + 0.4 * lat) * zvon(z, 0.0, 0.4),
        drift: (med * (zvon(z, 0.6, 0.3) + zvon(z, -0.35, 0.3)) + 0.4 * lat * zvon(y, 0.35, 0.3) * zvon(z, -0.35, 0.25)),
      };
      OBLASTI.forEach((o, j) => { vahy[i * OBLASTI.length + j] = omez(w[o.k]); });
    }
    g.computeVertexNormals();
    g.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3), 3));
    const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.02 }));
    return { mesh, vahy, skvrny, ryhy, n };
  }

  mozecek() {
    const T = this.T, g = new T.SphereGeometry(1, 80, 60), p = g.attributes.position, n = p.count;
    const vahy = new Float32Array(n * OBLASTI.length), skvrny = new Float32Array(n), ryhy = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = 0.018 * Math.sin(y * 30 + sum(x * 3, y * 3, z * 3) * 3);
      p.setXYZ(i, x * (0.5 + d), y * (0.25 + d) - 0.4, z * (0.3 + d) - 0.62);
      ryhy[i] = d < 0 ? 0.6 : 0;
      skvrny[i] = krok(-0.1, 0.4, sum(x * 3 + 50, y * 3, z * 3));
      vahy[i * OBLASTI.length] = 0.35; // trochu zraku/pohybu
    }
    g.computeVertexNormals();
    g.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3), 3));
    return { mesh: new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })), vahy, skvrny, ryhy, n };
  }

  prebarvi() {
    const akt = OBLASTI.map((o) => omez(this.akt[o.k] ?? 0));
    const pr = prumer(akt);
    for (const c of this.casti) {
      const barvy = c.mesh.geometry.attributes.color.array, L = OBLASTI.length;
      for (let i = 0; i < c.n; i++) {
        let h = 0;
        for (let j = 0; j < L; j++) h += c.vahy[i * L + j] * akt[j];
        const s = c.skvrny[i];
        h = omez((h * 1.45 + 0.75 * pr) * (0.3 + 0.95 * s) - 0.04);
        barva(h, barvy, i * 3);
        const tm = 1 - 0.2 * c.ryhy[i];
        barvy[i * 3] *= tm; barvy[i * 3 + 1] *= tm; barvy[i * 3 + 2] *= tm;
      }
      c.mesh.geometry.attributes.color.needsUpdate = true;
    }
  }

  nastav(hodnoty, { klid = false } = {}) {
    for (const o of OBLASTI) if (Number.isFinite(hodnoty?.[o.k])) this.cil[o.k] = omez(hodnoty[o.k] / 100);
    this.klid = klid;
  }

  smycka(t) {
    if (!this.host.isConnected) { this.znic(); return; }
    requestAnimationFrame(this.smycka);
    const sekce = this.host.closest("section");
    if (sekce?.hidden || document.hidden) return;
    let zmena = false;
    const cil = this.klid
      ? Object.fromEntries(OBLASTI.map((o, j) => [o.k, 0.22 + 0.16 * Math.sin(t / 900 + j * 1.7)]))
      : this.cil;
    for (const o of OBLASTI) {
      const d = cil[o.k] - this.akt[o.k];
      if (Math.abs(d) > 0.002) { this.akt[o.k] += d * 0.12; zmena = true; }
    }
    if (zmena && (!this.posledni || t - this.posledni > 50)) { this.prebarvi(); this.posledni = t; }
    if (!this.tah && (!this.posledniTah || t - this.posledniTah > 2500)) this.rot.y = Math.sin(t / 4200) * 0.55;
    this.skupina.rotation.set(this.rot.x, this.rot.y, 0);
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
    },
    required: ["skore", "hook", "vrchol_hooku_s", "udrzeni", "oblasti", "casova_osa", "momenty", "shrnuti", "silne", "slabe", "upravy", "hooky"],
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
upravy = 3–6 konkrétních úprav střihu s časem (např. "0:00–0:02"), hooky = 2 lepší varianty prvních 3 sekund (co ukázat + co říct / napsat).
Kontext kanálu: Deník hokeje – česká hokejová historie, příběhy a dokumenty. Piš česky, stručně a konkrétně.`;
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
    if (odp.status === 429) { limit = true; continue; }
    if (odp.status >= 500) { chyba = new Error(`Model ${model} je přetížený.`); continue; }
    if (/API key|API_KEY/i.test(telo)) throw new Error("Neplatný Gemini klíč – zkontroluj ho v Můj styl a AI.");
    chyba = new Error(`Gemini chyba ${odp.status}: ${telo.slice(0, 180)}`);
  }
  if (limit && !chyba) throw new Error("Dnešní bezplatný limit Gemini je vyčerpaný. Obnoví se ráno – nebo vlož Claude klíč (pak AI dostane snímky z videa).");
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
    silne: [], slabe: l.rizika.map((r) => `${cas(r.t)} – ${r.popis}`), upravy: [], hooky: [], model: "jen měření",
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

function panelMozku(v) {
  const o = v?.oblasti;
  const radek = (ob) => {
    const h = o ? o[ob.k] : null;
    return `<div class="vp-oblast${ob.zle ? " zle" : ""}" title="${esc(ob.popis)}"><div class="vp-ob-hlava"><span>${esc(ob.nazev)}<small>${esc(ob.en)}</small></span><b data-vp-ob="${ob.k}">${h == null ? "–" : `${h}%`}</b></div>
      <div class="vp-bar"><i data-vp-bar="${ob.k}" style="width:${h ?? 0}%"></i></div></div>`;
  };
  return `<div class="vp-mozek-panel">
    <div class="vp-legenda"><div class="vp-skala"></div><div><span>NÍZKÁ</span><span>VYSOKÁ</span></div></div>
    <div class="vp-potencial"><small>Virální potenciál</small><b>${v ? v.skore : "–"}<span>/100</span></b></div>
    <div class="vp-mozek" id="vpMozek"></div>
    ${v?.nahled ? `<div class="vp-mini"><img src="${v.nahled}" alt=""><span>${cas(v.delka)}</span></div>` : ""}
    <div class="vp-metriky">
      <div><small>Délka</small><b>${v ? cas(v.delka) : "–"}</b></div>
      <div><small>Hook Score</small><b>${v ? v.hook : "–"}</b>${v?.vrchol_hooku_s != null && v.model !== "jen měření" ? `<em>vrchol ${cas(v.vrchol_hooku_s)}</em>` : ""}</div>
      <div><small>Hold Rate</small><b>${v ? `${v.udrzeni}%` : "–"}</b></div>
    </div>
  </div>
  <div class="vp-oblasti">${OBLASTI.map(radek).join("")}</div>`;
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
    ${v ? `<div class="card vp-krivka-karta"><div class="st-hlava"><h2>Křivka pozornosti</h2><span class="muted">${videoUrl && v.nazev === soubor?.name ? "klikni na bod – video skočí na to místo, mozek se mění s videem" : "průběh odhadované pozornosti"}</span></div>${krivkaSvg(v)}</div>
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

window.DHViral = { vyplnPrehled, historie };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
