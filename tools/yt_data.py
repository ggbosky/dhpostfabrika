#!/usr/bin/env python3
"""Jednou denně stáhne veřejná data dlouhých videí (nad 3 minuty) sledovaných YouTube kanálů.

Spouští ho .github/workflows/yt-data.yml. Klíč bere jen z proměnné YOUTUBE_API_KEY (GitHub Secret) a posílá ho
v hlavičce, takže se nedostane do adresy, chybové hlášky ani do uložených dat.

Výstup (složka z prvního argumentu):
  kanaly.json            sledované kanály (přidání/odebrání: PRIDAT_KANAL, ODEBRAT_KANAL)
  videa.json             poslední známý stav každého videa; video, které zmizí z YouTube, tu zůstane
  snimky/RRRR-MM.json    denní snímky zhlédnutí vlastního kanálu, jen se přidávají
                         (cizí kanály ne: podmínky YouTube API nedovolují schovávat cizí statistiky přes 30 dní)

Použití:  YOUTUBE_API_KEY=... python3 tools/yt_data.py data/youtube
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

API = os.environ.get("YT_API_URL", "https://www.googleapis.com/youtube/v3")
MIN_DELKA = 180  # sekund; započítají se jen videa delší než 3 minuty
VYCHOZI_KANALY = [
    {"vstup": "@DenikHokeje", "nazev": "Deník Hokeje", "moje": True, "aktivni": True},
    {"vstup": "UCvXqSWQAeM7Ech5FcyZDF9g", "nazev": "TopMag", "moje": False, "aktivni": True},
]


class Chyba(Exception):
    pass


def api(cesta, **params):
    """GET na YouTube Data API. Výpadky serveru zkusí třikrát, chybu vrátí česky a bez klíče."""
    dotaz = urllib.request.Request(f"{API}/{cesta}?{urllib.parse.urlencode(params)}",
                                   headers={"X-Goog-Api-Key": os.environ["YOUTUBE_API_KEY"].strip()})
    for pokus in range(3):
        try:
            with urllib.request.urlopen(dotaz, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code >= 500 and pokus < 2:
                time.sleep(2 * (pokus + 1))
                continue
            try:
                chyba = json.load(e)["error"]
                duvod = (chyba.get("errors") or [{}])[0].get("reason") or chyba.get("status") or ""
            except Exception:
                duvod = ""
            rady = {"quotaExceeded": "dnešní limit YouTube API je vyčerpaný", "accessNotConfigured": "v Google Cloudu není zapnuté YouTube Data API v3",
                    "badRequest": "klíč YOUTUBE_API_KEY je neplatný", "forbidden": "klíč nemá k YouTube Data API přístup",
                    "playlistNotFound": "kanál nemá žádná veřejná videa"}
            raise Chyba(f"YouTube API vrátilo {e.code}: {rady.get(duvod, duvod or 'neznámý důvod')}") from None
        except (urllib.error.URLError, TimeoutError) as e:
            if pokus == 2:
                raise Chyba(f"YouTube API neodpovídá ({getattr(e, 'reason', e)})") from None
            time.sleep(2 * (pokus + 1))


def delka_s(iso):
    """PT1H2M3S → 3723. Nesmysl nebo chybějící délka → None."""
    m = re.fullmatch(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?", iso or "")
    if not m or not any(m.groups()):
        return None
    d, h, mi, s = (int(x or 0) for x in m.groups())
    return d * 86400 + h * 3600 + mi * 60 + s


def rozpoznej_kanal(vstup):
    """ID kanálu, @jméno nebo odkaz na kanál → parametr pro channels.list."""
    t = urllib.parse.unquote((vstup or "").strip())
    m = re.search(r"(?:^|/channel/)(UC[\w-]{22})(?:$|[/?#])", t)
    if m:
        return {"id": m[1]}
    m = re.search(r"(?:^|youtube\.com/)(@[\w.\-·]{3,30})(?:$|[/?#])", t)
    if m:
        return {"forHandle": m[1]}
    raise Chyba(f"„{t[:60]}“ není kanál. Zadej @jméno, odkaz na kanál nebo ID začínající UC.")


def najdi_kanal(vstup):
    polozky = api("channels", part="snippet,contentDetails", **rozpoznej_kanal(vstup)).get("items") or []
    if not polozky:
        raise Chyba(f"Kanál „{vstup[:60]}“ na YouTube neexistuje.")
    k = polozky[0]
    return {"id": k["id"], "nazev": k["snippet"]["title"], "handle": k["snippet"].get("customUrl", ""),
            "uploads": k["contentDetails"]["relatedPlaylists"]["uploads"]}


def cislo(x):
    """Skryté nebo chybějící počty zůstanou prázdné (None), nikdy nula."""
    return int(x) if x is not None and str(x).isdigit() else None


def stahni_videa(uploads):
    ids, strana = [], None
    while True:
        r = api("playlistItems", part="contentDetails", playlistId=uploads, maxResults=50, **({"pageToken": strana} if strana else {}))
        ids += [p["contentDetails"]["videoId"] for p in r.get("items", [])]
        strana = r.get("nextPageToken")
        if not strana:
            break
    videa = []
    for i in range(0, len(ids), 50):
        for v in api("videos", part="snippet,contentDetails,statistics", id=",".join(ids[i:i + 50]), maxResults=50).get("items", []):
            delka, s, st = delka_s(v["contentDetails"].get("duration")), v["snippet"], v.get("statistics", {})
            if not delka or delka <= MIN_DELKA or s.get("liveBroadcastContent", "none") != "none":
                continue
            nahledy = s.get("thumbnails", {})
            nahled = next((nahledy[n]["url"] for n in ("maxres", "standard", "high", "medium", "default") if n in nahledy), None)
            videa.append({"id": v["id"], "titulek": s["title"], "datum": s["publishedAt"], "delka": delka, "zhlednuti": cislo(st.get("viewCount")),
                          "lajky": cislo(st.get("likeCount")), "komentare": cislo(st.get("commentCount")), "nahled": nahled})
    return videa


def sluc(stara, nova, kanal_id, cas):
    """Aktualizuje známá videa a přidá nová. Nic nemaže; starý titulek si zapamatuje v historii."""
    podle_id = {v["id"]: v for v in stara}
    for n in nova:
        s = podle_id.get(n["id"], {})
        historie = list(s.get("driveTitulky", []))
        if s.get("titulek") and s["titulek"] != n["titulek"]:
            historie.append({"do": cas, "titulek": s["titulek"]})
        podle_id[n["id"]] = {**s, **n, "kanal": kanal_id, "overeno": cas, **({"driveTitulky": historie} if historie else {})}
    return sorted(podle_id.values(), key=lambda v: v["datum"], reverse=True)


def nacti(cesta, vychozi):
    if not os.path.exists(cesta):
        return vychozi
    with open(cesta, encoding="utf-8") as f:
        return json.load(f)  # poškozený soubor = chyba, ne tichý začátek od nuly


def uloz(cesta, data):
    os.makedirs(os.path.dirname(cesta), exist_ok=True)
    with open(cesta + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    os.replace(cesta + ".tmp", cesta)


def uprav_kanaly(kanaly, pridat="", odebrat=""):
    if pridat.strip():
        k = najdi_kanal(pridat)
        znamy = next((x for x in kanaly if x.get("id") == k["id"]), None)
        if znamy:
            znamy["aktivni"] = True
        else:
            kanaly.append({**k, "vstup": pridat.strip(), "moje": False, "aktivni": True})
    if odebrat.strip():
        znamy = next((x for x in kanaly if x.get("id") == odebrat.strip()), None)
        if not znamy:
            raise Chyba("Kanál k odebrání v seznamu není.")
        if znamy.get("moje"):
            raise Chyba("Vlastní kanál odebrat nejde.")
        znamy["aktivni"] = False  # stažená data zůstanou


def main():
    slozka = sys.argv[1]
    if not os.environ.get("YOUTUBE_API_KEY", "").strip():
        # plánovaný běh bez klíče jen upozorní, ať GitHub neposílá každý den e-mail o chybě
        rucne = os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
        print(f"::{'error' if rucne else 'warning'}::Chybí secret YOUTUBE_API_KEY (Settings → Secrets and variables → Actions). Nic se nestáhlo.")
        return 1 if rucne else 0
    ted = datetime.now(timezone.utc)
    cas = ted.strftime("%Y-%m-%dT%H:%M:%SZ")
    c_kanaly, c_videa = os.path.join(slozka, "kanaly.json"), os.path.join(slozka, "videa.json")
    c_snimky = os.path.join(slozka, "snimky", f"{ted:%Y-%m}.json")
    kanaly, videa = nacti(c_kanaly, None) or [dict(k) for k in VYCHOZI_KANALY], nacti(c_videa, {"videa": []})["videa"]
    snimky, dnes, chyby = nacti(c_snimky, []), {}, []
    zmena = False

    try:
        uprav_kanaly(kanaly, os.environ.get("PRIDAT_KANAL", ""), os.environ.get("ODEBRAT_KANAL", ""))
    except Chyba as e:
        chyby.append(str(e))
    for k in kanaly:
        if not k.get("aktivni"):
            continue
        try:
            k.update(najdi_kanal(k.get("id") or k["vstup"]))
            nova = stahni_videa(k["uploads"])
            if not nova:
                raise Chyba("YouTube nevrátilo žádné dlouhé video, starší data zůstala beze změny")
            videa = sluc(videa, nova, k["id"], cas)
            zmena = True
            if k.get("moje"):
                dnes.update({v["id"]: v["zhlednuti"] for v in nova if v["zhlednuti"] is not None})
            k["stazeno"] = cas
            k.pop("chyba", None)
            print(f"{k['nazev']}: {len(nova)} dlouhých videí.")
        except Chyba as e:
            k["chyba"] = str(e)
            chyby.append(f"{k.get('nazev') or k['vstup']}: {e}")
    if dnes:
        uloz(c_snimky, snimky + [{"cas": cas, "zhlednuti": dnes}])
    if zmena:
        uloz(c_videa, {"verze": 1, "aktualizovano": cas, "videa": videa})
    uloz(c_kanaly, kanaly)
    for ch in chyby:
        print(f"::error::{ch}")
    return 1 if chyby else 0


if __name__ == "__main__":
    sys.exit(main())
