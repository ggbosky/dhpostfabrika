// Přidat hudbu k hotovému videu: nahraješ MP4, aplikace se podívá na obsah (snímky + zvuk), vybere náladu,
// najde hudbu s volnou licencí, srovná hlasitost (původní řeč nahoru, hudba se pod ní ztlumí, limiter)
// a vrátí nové MP4 ke stažení. Vše běží v prohlížeči – video nikam neodchází (AI dostane jen 3 malé snímky).
(() => {
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const AI = () => window.DHAI;
const A = () => window.DHReelsHlas;
const R = () => window.DHReelsRender;
const HU = () => window.DHHudba;
const toast = (t, d, ms) => window.DHToast?.(t, d, ms);
const FPS = 30;

const st = { soubor: null, url: "", video: null, puvodni: null, delka: 0, w: 0, h: 0, nalada: "auto", skladby: [], vybrana: null, hudbaBuf: null, hudbaStart: 0,
  hlasitost: 0.16, puvodniRezim: "ponechat", vysledek: null, vykresleno: false };

function zprava(text, druh = "") { const el = $("#hvZprava"); if (!el) return; el.innerHTML = text; el.className = "zprava " + druh; el.hidden = !text; }

// ---------------------------------------------------------------- analýza --
async function nactiVideo(soubor) {
  if (!soubor || !/^video\//.test(soubor.type || "video/")) { zprava("Tohle není video – nahraj MP4 (nebo MOV).", "chyba"); return; }
  if (st.url) URL.revokeObjectURL(st.url);
  Object.assign(st, { soubor, url: URL.createObjectURL(soubor), puvodni: null, vybrana: null, hudbaBuf: null, vysledek: null, skladby: [] });
  const v = $("#hvVideo");
  v.src = st.url; v.hidden = false;
  await new Promise((ok, ch) => { v.onloadedmetadata = ok; v.onerror = () => ch(new Error("Video se nepodařilo načíst (zkus MP4 s H.264).")); });
  st.video = v; st.delka = v.duration; st.w = v.videoWidth; st.h = v.videoHeight;
  $("#hvInfo").textContent = `${soubor.name} · ${Math.floor(st.delka / 60)}:${String(Math.round(st.delka % 60)).padStart(2, "0")} · ${st.w}×${st.h}`;
  zprava("Analyzuji zvuk a obsah videa…");
  // původní zvuk
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    st.puvodni = await ctx.decodeAudioData(await soubor.arrayBuffer());
    ctx.close?.();
  } catch { st.puvodni = null; }
  const rec = st.puvodni ? reci(st.puvodni) : 0;
  // nálada podle obsahu (3 snímky → AI), jinak epická
  let nalada = $("#hvNalada").value;
  if (nalada === "auto") nalada = await naladaZeSnimku();
  st.nalada = nalada; $("#hvNalada").value = nalada;
  $("#hvAnalyza").innerHTML = `<li>🎙️ Původní zvuk: ${st.puvodni ? (rec > 0.25 ? "je v něm řeč / komentář – hudba půjde pod něj a ztlumí se, když se mluví" : "bez výrazné řeči – hudba bude hlavní zvuk") : "video nemá zvuk – hudba bude hlavní zvuk"}</li>
    <li>🎨 Nálada: <b>${esc(HU().NALADY[nalada]?.nazev || nalada)}</b> (změníš nahoře)</li>`;
  st.puvodniRezim = st.puvodni && rec > 0.25 ? "ponechat" : st.puvodni ? "ztlumit" : "ponechat";
  $("#hvPuvodni").value = st.puvodniRezim;
  await najdi();
}
// podíl času, kdy v původním zvuku „něco je“ (řeč / komentář)
function reci(buf) {
  const d = buf.getChannelData(0), sr = buf.sampleRate, okno = Math.floor(sr / 10);
  let aktivni = 0, celkem = 0;
  for (let i = 0; i + okno < d.length; i += okno) { let s = 0; for (let k = i; k < i + okno; k += 32) s += d[k] * d[k]; if (Math.sqrt(s / (okno / 32)) > 0.03) aktivni++; celkem++; }
  return celkem ? aktivni / celkem : 0;
}
async function snimek(cas, max = 512) {
  const v = st.video;
  await R().seekTo(v, Math.min(cas, Math.max(0, v.duration - 0.1)));
  const k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  return c;
}
async function naladaZeSnimku() {
  if (!AI()?.maKlic()) return "epicka";
  try {
    const obrazky = [];
    for (const f of [0.15, 0.5, 0.85]) obrazky.push(await AI().obrazekProAI(await snimek(st.delka * f), 512, 0.7));
    const r = await AI().gemini({
      system: "Vybíráš podkresovou hudbu k hokejovému videu podle jeho snímků. Odpověz JSON.",
      zadani: `Na obrázcích jsou 3 snímky z videa (začátek, střed, konec). Název souboru: ${st.soubor?.name || ""}.\nKterá nálada hudby sedí nejvíc? Možnosti: ${Object.keys(HU().NALADY).join(", ")}. Oslavy, góly, rekordy = epicka nebo energicka; vzpomínky, tragédie, loučení = emotivni; zápasy a souboje = napinava; rychlé fakty a statistiky = hiphop.`,
      schema: { type: "object", properties: { nalada: { type: "string", enum: Object.keys(HU().NALADY) } }, required: ["nalada"] },
      obrazky, teplota: 0.2,
    });
    return HU().NALADY[r.nalada] ? r.nalada : "epicka";
  } catch (e) { console.warn("Nálada z videa:", e?.message); return "epicka"; }
}

// ---------------------------------------------------------------- hudba --
async function najdi() {
  const nalada = $("#hvNalada").value === "auto" ? st.nalada || "epicka" : $("#hvNalada").value;
  zprava(`Hledám hudbu: ${esc(HU().NALADY[nalada]?.nazev || nalada)}…`);
  try {
    // vhodná délka: aspoň tak dlouhá jako video (jinak se zopakuje)
    st.skladby = (await HU().hledejHudbu(nalada)).sort((a, b) => Math.abs(Math.max(a.delka, st.delka) - st.delka) - Math.abs(Math.max(b.delka, st.delka) - st.delka));
    vykresliSkladby();
    if (st.skladby.length) await vyber(0);
    else zprava("Nic jsem nenašel, zkus jinou náladu.", "varovani");
  } catch (e) { zprava(esc(e.message), "chyba"); }
}
function vykresliSkladby() {
  $("#hvSkladby").innerHTML = st.skladby.slice(0, 8).map((t, i) => `<div class="r-hudba ${st.vybrana === t ? "on" : ""}">
    <button type="button" class="btn small ghost" data-hv-prehrat="${i}">▶</button>
    <div><b>${esc(t.nazev)}</b><small class="muted">${esc(t.autor)} · ${t.delka ? `${Math.floor(t.delka / 60)}:${String(t.delka % 60).padStart(2, "0")} · ` : ""}${esc(t.licence)}</small></div>
    <button type="button" class="btn small ${st.vybrana === t ? "" : "ghost"}" data-hv-vybrat="${i}">${st.vybrana === t ? "✓ Vybráno" : "Vybrat"}</button></div>`).join("");
}
async function vyber(i) {
  const t = st.skladby[i];
  zprava(`Stahuji „${esc(t.nazev)}“…`);
  try {
    const blob = await (await fetch(t.url)).blob();
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    st.hudbaBuf = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close?.();
    st.hudbaStart = HU().nastupHudby(st.hudbaBuf);
    st.vybrana = t;
    vykresliSkladby();
    $("#hvKredit").value = `Hudba: „${t.nazev}“ – ${t.autor}, ${t.licence}${t.stranka ? ` (${t.stranka})` : ""}`;
    $("#hvAkce").hidden = false;
    zprava(`🎵 Vybráno: <b>${esc(t.nazev)}</b> – ${esc(t.autor)}${st.hudbaStart ? ` (začne od ${Math.round(st.hudbaStart)} s, bez tichého intra)` : ""}. Klikni <b>🎬 Vytvořit video s hudbou</b>.`, "ok");
  } catch { zprava("Tuhle skladbu se nepodařilo stáhnout, vyber jinou.", "chyba"); }
}

// ---------------------------------------------------------------- výroba --
async function vytvor() {
  if (!st.video || !st.hudbaBuf) return;
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined") { zprava("Tenhle prohlížeč neumí video kódovat – použij Chrome nebo Edge na počítači.", "chyba"); return; }
  const b = $("#hvVytvorit"); b.disabled = true;
  try {
    // 1) zvuk: původní (srovnaná hlasitost) + hudba s duckingem pod řečí, limiter
    zprava("Míchám zvuk…");
    const rezim = $("#hvPuvodni").value;
    const stopy = st.puvodni && rezim !== "vypnout" ? [{ buffer: st.puvodni, od: 0, delka: st.delka, hlas: rezim === "ponechat", hlasitost: rezim === "ztlumit" ? 0.35 : 1, prolnuti: 0.05 }] : [];
    const mix = await A().smichej({ celkem: st.delka, stopy, hudba: { buffer: st.hudbaBuf, hlasitost: +$("#hvHlasitost").value || 0.16, start: st.hudbaStart } });
    // 2) obraz: snímek po snímku do H.264, max 1080 px na šířku
    const k = Math.min(1, 1080 / st.w);
    const W = Math.round(st.w * k / 2) * 2, H = Math.round(st.h * k / 2) * 2;
    let vcodec = null;
    for (const c of ["avc1.640028", "avc1.4d0028", "avc1.42e028"]) { try { if ((await VideoEncoder.isConfigSupported({ codec: c, width: W, height: H, bitrate: 8e6, framerate: FPS })).supported) { vcodec = c; break; } } catch { /* další */ } }
    let acodec = null;
    for (const [c, m] of [["mp4a.40.2", "aac"], ["opus", "opus"]]) { try { if ((await AudioEncoder.isConfigSupported({ codec: c, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 })).supported) { acodec = { c, m }; break; } } catch { /* další */ } }
    if (!vcodec || !acodec) throw new Error("Prohlížeč neumí MP4 (H.264/AAC) – použij Chrome nebo Edge.");
    const Mp4Muxer = await R().nactiMuxer();
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: W, height: H, frameRate: FPS },
      audio: { codec: acodec.m, sampleRate: 48000, numberOfChannels: 2 }, fastStart: "in-memory", firstTimestampBehavior: "offset" });
    let chyba = null;
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { chyba = e; } });
    venc.configure({ codec: vcodec, width: W, height: H, bitrate: 8_000_000, framerate: FPS, latencyMode: "quality", avc: { format: "avc" } });
    const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { chyba = e; } });
    aenc.configure({ codec: acodec.c, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
    const l = mix.getChannelData(0), r = mix.numberOfChannels > 1 ? mix.getChannelData(1) : l;
    for (let i = 0; i < mix.length; i += 4096) {
      const n = Math.min(4096, mix.length - i), data = new Float32Array(n * 2);
      data.set(l.subarray(i, i + n), 0); data.set(r.subarray(i, i + n), n);
      const ad = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / 48000) * 1e6), data });
      aenc.encode(ad); ad.close();
    }
    const platno = document.createElement("canvas"); platno.width = W; platno.height = H;
    const ctx = platno.getContext("2d");
    const v = st.video; v.pause(); v.muted = true;
    const snimku = Math.floor(st.delka * FPS);
    const start = Date.now();
    for (let n = 0; n < snimku; n++) {
      if (chyba) throw chyba;
      const t = n / FPS;
      await R().seekTo(v, t);
      ctx.drawImage(v, 0, 0, W, H);
      const fr = new VideoFrame(platno, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / FPS) });
      venc.encode(fr, { keyFrame: n % (FPS * 2) === 0 }); fr.close();
      while (venc.encodeQueueSize > 6) await new Promise((ok) => setTimeout(ok, 5));
      if (n % 15 === 0) { $("#hvPrubeh").value = n / snimku; zprava(`Skládám video ${Math.round((n / snimku) * 100)} % · ${Math.round((Date.now() - start) / 1000)} s`); }
    }
    await venc.flush(); await aenc.flush();
    if (chyba) throw chyba;
    muxer.finalize();
    st.vysledek = new Blob([muxer.target.buffer], { type: "video/mp4" });
    $("#hvPrubeh").value = 1;
    const u = URL.createObjectURL(st.vysledek);
    $("#hvVysledek").innerHTML = `<video src="${u}" controls playsinline class="hv-video"></video>
      <div class="akce"><a class="btn" href="${u}" download="${esc((st.soubor.name || "video").replace(/\.[^.]+$/, ""))}-s-hudbou.mp4">⬇️ Stáhnout MP4 s hudbou</a>
      ${window.DHG?.lzeSdilet?.() ? '<button type="button" class="btn ghost" id="hvSdilet">📤 Uložit do telefonu</button>' : ""}</div>`;
    $("#hvSdilet")?.addEventListener("click", async () => { try { await navigator.share({ files: [new File([st.vysledek], "video-s-hudbou.mp4", { type: "video/mp4" })] }); } catch { /* zrušeno */ } });
    zprava(`Hotovo ✓ Video s hudbou je připravené (${(st.vysledek.size / 1e6).toFixed(1)} MB). Do popisku přidej řádek s autorem hudby – je níž, stačí zkopírovat.`, "ok");
  } catch (e) { zprava(esc(e.message || String(e)), "chyba"); }
  finally { b.disabled = false; }
}

// ---------------------------------------------------------------- stránka --
function vykresli() {
  if (st.vykresleno) return;
  st.vykresleno = true;
  const N = HU()?.NALADY || {};
  $("#hudbaObsah").innerHTML = `
  <div class="hv-mrizka">
    <div class="card">
      <h2>🎵 Přidat hudbu k videu</h2>
      <p class="muted" style="margin-top:0">Nahraj hotové video (MP4). Aplikace se podívá na obsah, vybere náladu, najde hudbu s volnou licencí, srovná hlasitost a vrátí nové MP4. Video se nikam neposílá – vše běží tady v prohlížeči.</p>
      <label class="hv-drop" id="hvDrop">📥 Přetáhni sem video nebo klikni a vyber MP4<input type="file" id="hvSoubor" accept="video/*" hidden></label>
      <p class="muted" id="hvInfo" style="margin:6px 0 0"></p>
      <ul class="hv-analyza" id="hvAnalyza"></ul>
      <div class="dva">
        <label>Nálada hudby<select id="hvNalada"><option value="auto">✨ Automaticky podle videa</option>${Object.entries(N).map(([k, v]) => `<option value="${k}">${v.nazev}</option>`).join("")}</select></label>
        <label>Původní zvuk videa<select id="hvPuvodni"><option value="ponechat">Ponechat (řeč nahoru, hudba se pod ní ztlumí)</option><option value="ztlumit">Ztlumit (jen jako podkres)</option><option value="vypnout">Vypnout (jen hudba)</option></select></label>
      </div>
      <label>Hlasitost hudby<input type="range" id="hvHlasitost" min="0.05" max="0.6" step="0.01" value="0.16"></label>
      <div class="akce"><button type="button" class="btn ghost" id="hvNajit">🔄 Najít jinou hudbu</button></div>
      <div class="zprava" id="hvZprava" hidden></div>
      <div id="hvSkladby" class="r-hudba-seznam"></div>
      <div id="hvAkce" hidden>
        <button type="button" class="btn" id="hvVytvorit">🎬 Vytvořit video s hudbou</button>
        <progress id="hvPrubeh" max="1" value="0" style="width:100%;margin-top:10px"></progress>
        <label style="margin-top:10px;display:block">Řádek do popisku (autor hudby – licence to vyžaduje)<input id="hvKredit" readonly></label>
        <button type="button" class="btn small ghost" data-kopiruj="#hvKredit">📋 Kopírovat</button>
      </div>
      <p class="muted" style="font-size:12.5px;margin-top:12px">Známé hity (z rádia) se do videa vkládat nesmí – Instagram by video ztlumil nebo smazal. Trendovou písničku přidáš až v Instagramu při nahrávání; hudba odsud je legální všude (Instagram, YouTube, TikTok).</p>
    </div>
    <div class="card">
      <video id="hvVideo" class="hv-video" controls playsinline hidden></video>
      <div id="hvVysledek"></div>
    </div>
  </div>`;
  const drop = $("#hvDrop");
  $("#hvSoubor").addEventListener("change", (e) => { if (e.target.files[0]) nactiVideo(e.target.files[0]).catch((er) => zprava(esc(er.message), "chyba")); e.target.value = ""; });
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("on"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("on"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("on"); const f = e.dataTransfer.files[0]; if (f) nactiVideo(f).catch((er) => zprava(esc(er.message), "chyba")); });
  $("#hvNajit").addEventListener("click", () => { if (st.video) najdi(); });
  $("#hvNalada").addEventListener("change", () => { if (st.video) najdi(); });
  $("#hvVytvorit").addEventListener("click", vytvor);
  $("#hvSkladby").addEventListener("click", (e) => {
    const pr = e.target.closest("[data-hv-prehrat]"), vy = e.target.closest("[data-hv-vybrat]");
    if (pr) { const t = st.skladby[+pr.dataset.hvPrehrat]; st.ukazka?.pause(); if (st.ukazkaId === t.id) { st.ukazkaId = null; pr.textContent = "▶"; return; } st.ukazka = new Audio(t.url); st.ukazka.volume = 0.7; st.ukazka.play().catch(() => {}); st.ukazkaId = t.id; $$("[data-hv-prehrat]").forEach((x) => { x.textContent = "▶"; }); pr.textContent = "⏸"; }
    if (vy) { st.ukazka?.pause(); vyber(+vy.dataset.hvVybrat); }
  });
}

document.addEventListener("dh:zalozka", (e) => { if (e.detail === "hudba") vykresli(); });
window.DHHudbaVideo = { vykresli, nactiVideo, stav: st };
})();
