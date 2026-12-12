"""Stažení YouTube videa s licencí Creative Commons pro aplikaci DH Post Fabrika.

Běží na tvém počítači přes GitHub runner (workflow .github/workflows/yt-cc.yml).
1. Ověří přes yt-dlp, že video má na YouTube licenci Creative Commons – jinak skončí.
2. Stáhne video (u dlouhých jen zvolený úsek) v MP4 do 720p.
3. Nahraje ho přes GitHub API do větve yt-cc-videa (drží jen posledních 15 videí),
   odkud si ho aplikace načte.

Potřebuje: Python 3.9+, yt-dlp (workflow ho nainstaluje), ffmpeg (na spojení obrazu se zvukem a výřez úseku).
Proměnné: VIDEO, OD, DELKA, GH_TOKEN, REPO.
"""
import base64
import glob
import json
import os
import re
import shutil
import sys
import tempfile
import urllib.error
import urllib.request

VETEV = "yt-cc-videa"
MAX_VIDEI = 15
MAX_BAJTU = 95 * 1024 * 1024


def chyba(text, kod=1):
    print(f"::error::{text}")
    sys.exit(kod)


def gh(metoda, cesta, data=None, token=None, repo=None):
    url = f"https://api.github.com/repos/{repo}{cesta}"
    if os.environ.get("GH_API"):  # pro testy
        url = os.environ["GH_API"].rstrip("/") + cesta
    telo = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=telo, method=metoda, headers={
        "Accept": "application/vnd.github+json", "Authorization": f"Bearer {token}",
        "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json", "User-Agent": "dhpf-yt-cc",
    })
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            obsah = r.read()
            return json.loads(obsah) if obsah else {}
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        chyba(f"GitHub API {metoda} {cesta}: {e.code} {e.read()[:300]!r}")


def overeni(meta, delka):
    lic = meta.get("license") or ""
    print("Licence:", lic or "standardní")
    if "creative commons" not in lic.lower():
        chyba("Video nemá licenci Creative Commons – stáhnout ho nejde.", 2)
    if delka == 0 and int(meta.get("duration") or 0) > 600:
        chyba("Video je delší než 10 minut – vyber v aplikaci úsek.", 2)
    return lic


def js_runtimy():
    """YouTube potřebuje k plnému seznamu formátů JavaScript (deno, node nebo bun) – použijí se ty, co jsou v PC."""
    return {r: {} for r in ("deno", "node", "bun") if shutil.which(r)} or {"deno": {}}


def stahni(video, od, delka, cil):
    import yt_dlp
    from yt_dlp.utils import download_range_func

    url = f"https://www.youtube.com/watch?v={video}"
    zaklad = {"quiet": True, "no_warnings": True, "js_runtimes": js_runtimy()}
    with yt_dlp.YoutubeDL({**zaklad, "skip_download": True}) as ydl:
        try:
            meta = ydl.extract_info(url, download=False)
        except Exception as e:  # noqa: BLE001
            chyba(f"YouTube video nevydal: {e}", 3)
    lic = overeni(meta, delka)
    ma_ffmpeg = bool(shutil.which("ffmpeg"))
    if delka and not ma_ffmpeg:
        chyba("Na výřez úseku je potřeba ffmpeg (winget install Gyan.FFmpeg / brew install ffmpeg).", 4)
    nastaveni = {
        **zaklad, "noplaylist": True,
        "outtmpl": os.path.join(cil, f"{video}.%(ext)s"),
        "max_filesize": MAX_BAJTU,
        "format": "bv*[height<=720][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=720]+ba/b[height<=720][ext=mp4]/b[height<=720]"
        if ma_ffmpeg else "b[ext=mp4][height<=720]/b[ext=mp4]",
        "merge_output_format": "mp4",
    }
    if delka:
        nastaveni["download_ranges"] = download_range_func(None, [(od, od + delka)])
        nastaveni["force_keyframes_at_cuts"] = True
    with yt_dlp.YoutubeDL(nastaveni) as ydl:
        try:
            ydl.download([url])
        except Exception as e:  # noqa: BLE001
            chyba(f"Stažení nevyšlo: {e}", 3)
    soubory = [f for f in glob.glob(os.path.join(cil, f"{video}.*")) if f.endswith(".mp4")]
    if not soubory or os.path.getsize(soubory[0]) == 0:
        chyba("Soubor se nestáhl (moc velký nebo nedostupný).", 3)
    info = {
        "id": meta["id"], "nazev": meta.get("title", ""), "kanal": meta.get("channel") or meta.get("uploader", ""),
        "kanalUrl": meta.get("channel_url", ""), "licence": lic, "url": url,
        "delkaVidea": int(meta.get("duration") or 0), "od": od, "delka": delka,
    }
    return soubory[0], info


def nahraj(video, soubor, info, token, repo):
    """Nová verze větve = jeden commit bez historie se 15 posledními videi (větev nebobtná)."""
    ref = gh("GET", f"/git/ref/heads/{VETEV}", token=token, repo=repo)
    stary_strom = {}
    seznam = []
    if ref:
        commit = gh("GET", f"/git/commits/{ref['object']['sha']}", token=token, repo=repo)
        strom = gh("GET", f"/git/trees/{commit['tree']['sha']}?recursive=1", token=token, repo=repo)
        stary_strom = {x["path"]: x["sha"] for x in strom.get("tree", []) if x["type"] == "blob"}
        if "videa/seznam.json" in stary_strom:
            b = gh("GET", f"/git/blobs/{stary_strom['videa/seznam.json']}", token=token, repo=repo)
            try:
                seznam = json.loads(base64.b64decode(b["content"]))
            except Exception:  # noqa: BLE001
                seznam = []
    seznam = [video] + [x for x in seznam if x != video]
    seznam = seznam[:MAX_VIDEI]

    def blob(obsah):
        return gh("POST", "/git/blobs", {"content": base64.b64encode(obsah).decode(), "encoding": "base64"}, token, repo)["sha"]

    with open(soubor, "rb") as f:
        sha_videa = blob(f.read())
    infa = {video: info}
    for v in seznam[1:]:
        if f"videa/{v}.json" in stary_strom:
            try:
                b = gh("GET", f"/git/blobs/{stary_strom[f'videa/{v}.json']}", token=token, repo=repo)
                infa[v] = json.loads(base64.b64decode(b["content"]))
            except Exception:  # noqa: BLE001
                pass
    polozky = [
        {"path": f"videa/{video}.mp4", "mode": "100644", "type": "blob", "sha": sha_videa},
        {"path": f"videa/{video}.json", "mode": "100644", "type": "blob", "sha": blob(json.dumps(info, ensure_ascii=False, indent=1).encode())},
        {"path": "videa/seznam.json", "mode": "100644", "type": "blob", "sha": blob(json.dumps(seznam).encode())},
    ]
    for v in seznam[1:]:
        for pripona in ("mp4", "json"):
            p = f"videa/{v}.{pripona}"
            if p in stary_strom:
                polozky.append({"path": p, "mode": "100644", "type": "blob", "sha": stary_strom[p]})
    radky = ["# Videa s licencí Creative Commons z YouTube", "",
             "Stažená aplikací DH Post Fabrika pro použití v reelech s uvedením autora.", ""]
    for v in seznam:
        i = infa.get(v)
        if i:
            radky.append(f"- {i['nazev']} – {i['kanal']} ({i['licence']}) {i['url']}")
    polozky.append({"path": "README.md", "mode": "100644", "type": "blob", "sha": blob(("\n".join(radky) + "\n").encode())})
    strom = gh("POST", "/git/trees", {"tree": polozky}, token, repo)
    commit = gh("POST", "/git/commits", {"message": f"CC video {video}", "tree": strom["sha"], "parents": []}, token, repo)
    if ref:
        gh("PATCH", f"/git/refs/heads/{VETEV}", {"sha": commit["sha"], "force": True}, token, repo)
    else:
        gh("POST", "/git/refs", {"ref": f"refs/heads/{VETEV}", "sha": commit["sha"]}, token, repo)
    print(f"Hotovo: videa/{video}.mp4 ({os.path.getsize(soubor) // 1024} kB) ve větvi {VETEV}")


def main():
    video = os.environ.get("VIDEO", "")
    od, delka = os.environ.get("OD", "0") or "0", os.environ.get("DELKA", "0") or "0"
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}", video):
        chyba("Neplatné ID videa")
    if not re.fullmatch(r"\d{1,5}", od) or not re.fullmatch(r"\d{1,4}", delka):
        chyba("Neplatný úsek")
    od, delka = int(od), min(int(delka), 180)
    token, repo = os.environ.get("GH_TOKEN", ""), os.environ.get("REPO", "")
    if not token or not repo:
        chyba("Chybí GH_TOKEN nebo REPO")
    cil = tempfile.mkdtemp(prefix="ytcc-")
    try:
        soubor, info = stahni(video, od, delka, cil)
        nahraj(video, soubor, info, token, repo)
    finally:
        shutil.rmtree(cil, ignore_errors=True)


if __name__ == "__main__":
    main()
