"""Stahování dat z YouTube proti maketě API (bez sítě a bez klíče)."""
import importlib.util
import json
import os
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest

SKRIPT = Path(__file__).parent.parent / "tools" / "yt_data.py"
spec = importlib.util.spec_from_file_location("yt_data", SKRIPT)
yt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(yt)

DH, TM, NOVY = "UC" + "d" * 22, "UCvXqSWQAeM7Ech5FcyZDF9g", "UC" + "n" * 22
KLIC = "tajny-klic-123"


def video(i, delka="PT12M34S", titulek=None, **stat):
    return {"id": i, "snippet": {"title": titulek or f"Video {i}", "publishedAt": f"2026-12-{int(i[-2:]) % 28 + 1:02d}T18:00:00Z", "thumbnails": {"high": {"url": f"https://i/{i}.jpg"}}},
            "contentDetails": {"duration": delka}, "statistics": {"viewCount": "100", "likeCount": "5", "commentCount": "1", **stat}}


@pytest.fixture
def server():
    stav = {"kanaly": {DH: ("Deník Hokeje", "@denikhokeje"), TM: ("TopMag", "@topmag"), NOVY: ("Nový", "@novykanal")}, "videa": {}, "chyba": None, "hlavicky": []}

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass

        def do_GET(self):
            u, q = urlparse(self.path), {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}
            stav["hlavicky"].append((self.headers.get("X-Goog-Api-Key"), self.path))
            kod, telo = 200, {"items": []}
            if stav["chyba"] and stav["chyba"][0] in self.path:
                kod, telo = stav["chyba"][1], {"error": {"errors": [{"reason": stav["chyba"][2]}]}}
            elif u.path.endswith("channels"):
                for i, (n, h) in stav["kanaly"].items():
                    if q.get("id") == i or q.get("forHandle", "").lower() == h:
                        telo["items"].append({"id": i, "snippet": {"title": n, "customUrl": h}, "contentDetails": {"relatedPlaylists": {"uploads": "UU" + i[2:]}}})
            elif u.path.endswith("playlistItems"):
                vse, od = stav["videa"].get("UC" + q["playlistId"][2:], []), int(q.get("pageToken", 0))
                telo["items"] = [{"contentDetails": {"videoId": v["id"]}} for v in vse[od:od + 50]]
                if od + 50 < len(vse):
                    telo["nextPageToken"] = str(od + 50)
            else:
                chci = q["id"].split(",")
                assert len(chci) <= 50
                telo["items"] = [v for s in stav["videa"].values() for v in s if v["id"] in chci]
            d = json.dumps(telo).encode()
            self.send_response(kod); self.send_header("Content-Length", str(len(d))); self.end_headers(); self.wfile.write(d)

    s = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    stav["url"] = f"http://127.0.0.1:{s.server_port}"
    yield stav
    s.shutdown()


def spust(server, slozka, klic=KLIC, **env):
    e = {**os.environ, "YT_API_URL": server["url"], "YOUTUBE_API_KEY": klic, "no_proxy": "127.0.0.1", **env}
    r = subprocess.run([sys.executable, str(SKRIPT), str(slozka)], env=e, capture_output=True, text=True, timeout=60)
    return r.returncode, r.stdout + r.stderr


def cti(slozka):
    c = lambda p: json.loads(p.read_text(encoding="utf-8")) if p.exists() else None
    sn = [x for p in sorted((slozka / "snimky").glob("*.json")) for x in c(p)] if (slozka / "snimky").exists() else []
    return c(slozka / "kanaly.json"), (c(slozka / "videa.json") or {}).get("videa"), sn


def test_delka():
    assert [yt.delka_s(x) for x in ("PT3M", "PT3M1S", "PT1H2M3S", "PT45S", "P1DT1S", "P0D", "", None)] == [180, 181, 3723, 45, 86401, 0, None, None]


def test_rozpoznani_kanalu():
    assert yt.rozpoznej_kanal("https://www.youtube.com/@DenikHokeje/videos") == {"forHandle": "@DenikHokeje"}
    assert yt.rozpoznej_kanal(f"https://youtube.com/channel/{TM}") == {"id": TM} == yt.rozpoznej_kanal(TM)
    for spatne in ("", "TopMag", "https://example.com/x", "@a; rm -rf /"):
        with pytest.raises(yt.Chyba):
            yt.rozpoznej_kanal(spatne)


def test_stazeni_strankovani_a_filtr(server, tmp_path):
    server["videa"] = {DH: [video(f"d{i:03d}") for i in range(120)] + [video("k01", "PT3M"), video("k02", "PT59S")], TM: [video("t01", likeCount=None)]}
    server["videa"][TM][0]["statistics"].pop("likeCount")
    kod, vystup = spust(server, tmp_path)
    kanaly, videa, snimky = cti(tmp_path)
    assert kod == 0, vystup
    assert len(videa) == 121 and not {"k01", "k02"} & {v["id"] for v in videa}
    t = next(v for v in videa if v["id"] == "t01")
    assert t["lajky"] is None and t["zhlednuti"] == 100 and t["delka"] == 754 and t["kanal"] == TM and t["nahled"]
    assert len(snimky) == 1 and len(snimky[0]["zhlednuti"]) == 120 and "t01" not in snimky[0]["zhlednuti"]  # historie jen u vlastního kanálu
    assert [k["moje"] for k in kanaly] == [True, False]
    # klíč jen v hlavičce, nikde jinde
    assert all(k == KLIC and KLIC not in cesta for k, cesta in server["hlavicky"])
    assert KLIC not in vystup and not any(KLIC in p.read_text() for p in tmp_path.rglob("*.json"))


def test_druhy_den_jen_pridava(server, tmp_path):
    server["videa"] = {DH: [video("d01", titulek="Starý titulek"), video("d02")], TM: [video("t01")]}
    spust(server, tmp_path)
    server["videa"][DH] = [video("d01", titulek="Nový titulek", viewCount="250")]  # d02 zmizelo z YouTube
    assert spust(server, tmp_path)[0] == 0
    _, videa, snimky = cti(tmp_path)
    d1, d2 = (next(v for v in videa if v["id"] == i) for i in ("d01", "d02"))
    assert d1["titulek"] == "Nový titulek" and d1["driveTitulky"][0]["titulek"] == "Starý titulek" and d1["zhlednuti"] == 250
    assert d2["zhlednuti"] == 100 and d2["overeno"] <= d1["overeno"]
    assert [s["zhlednuti"].get("d01") for s in snimky] == [100, 250] and "d02" not in snimky[1]["zhlednuti"]


def test_vypadek_jednoho_kanalu_neztrati_data(server, tmp_path):
    server["videa"] = {DH: [video("d01")], TM: [video("t01")]}
    spust(server, tmp_path)
    server["chyba"] = ("playlistId=UUvX", 403, "quotaExceeded")
    kod, vystup = spust(server, tmp_path)
    kanaly, videa, snimky = cti(tmp_path)
    assert kod == 1 and "limit" in vystup and KLIC not in vystup
    assert {v["id"] for v in videa} == {"d01", "t01"} and "limit" in kanaly[1]["chyba"] and "chyba" not in kanaly[0]
    assert set(snimky[-1]["zhlednuti"]) == {"d01"}


def test_vypadek_vlastniho_kanalu_ulozi_ostatni(server, tmp_path):
    server["videa"] = {DH: [], TM: [video("t01")]}
    assert spust(server, tmp_path)[0] == 1
    assert [v["id"] for v in cti(tmp_path)[1]] == ["t01"] and cti(tmp_path)[2] == []


def test_prazdna_odpoved_je_chyba(server, tmp_path):
    server["videa"] = {DH: [video("d01")], TM: [video("t01")]}
    spust(server, tmp_path)
    server["videa"][DH] = []
    assert spust(server, tmp_path)[0] == 1
    assert {v["id"] for v in cti(tmp_path)[1]} == {"d01", "t01"}


def test_pridat_a_odebrat_kanal(server, tmp_path):
    server["videa"] = {DH: [video("d01")], TM: [video("t01")], NOVY: [video("n01")]}
    assert spust(server, tmp_path, PRIDAT_KANAL="https://www.youtube.com/@novykanal")[0] == 0
    assert "n01" in {v["id"] for v in cti(tmp_path)[1]}
    assert spust(server, tmp_path, ODEBRAT_KANAL=NOVY)[0] == 0
    kanaly, videa, snimky = cti(tmp_path)
    assert kanaly[2]["aktivni"] is False and "n01" in {v["id"] for v in videa} and "n01" not in snimky[-1]["zhlednuti"]
    assert spust(server, tmp_path, ODEBRAT_KANAL=DH)[0] == 1 and cti(tmp_path)[0][0]["aktivni"]


def test_bez_klice(server, tmp_path):
    assert spust(server, tmp_path / "x", klic="", GITHUB_EVENT_NAME="schedule")[0] == 0
    assert spust(server, tmp_path / "x", klic="", GITHUB_EVENT_NAME="workflow_dispatch")[0] == 1
    assert not (tmp_path / "x").exists()
