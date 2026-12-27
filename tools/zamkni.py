#!/usr/bin/env python3
"""Zamkne web: celou aplikaci (HTML + všechny skripty) zašifruje AES-256-GCM a pustí dovnitř jen uživatele s heslem.

Na GitHub Pages pak leží jen přihlašovací stránka se zašifrovaným obsahem. Každý uživatel má vlastní jméno a heslo:
obsah je zašifrovaný náhodným klíčem a ten je pro každého uživatele zvlášť zabalený klíčem odvozeným z jeho hesla
(PBKDF2-SHA256, 600 000 iterací). Odebrání uživatele = smazat jeho řádek ze secretu, při dalším nasazení se vygeneruje
nový klíč a jeho staré heslo už nic neotevře.

Uživatelé (GitHub secret APP_UZIVATELE, jeden na řádek):   Jméno: heslo
Starší přihlášení jen heslem (secret APP_HESLO) dál funguje – jméno se nechá prázdné (nebo denik_hokeje).

Použití:  APP_UZIVATELE=... APP_HESLO=... python3 tools/zamkni.py web _site
Bez uživatelů vytvoří jen stránku „aplikace je zamčená“ (nic z aplikace se nezveřejní).
"""
import base64
import json
import os
import re
import shutil
import sys

ITERACE = 600_000
SUL = "rc04h4ZEjneIRfadkU1iEA=="


def inline_skripty(zdroj: str, html: str) -> str:
    def nahrad(m):
        cesta = os.path.join(zdroj, m.group(1))
        with open(cesta, encoding="utf-8") as f:
            kod = f.read()
        kod = kod.replace("</script", "<\\/script")
        return f"<script>/* {m.group(1)} */\n{kod}\n</script>"
    return re.sub(r'<script src="([a-z0-9-]+\.js)(?:\?[^"]*)?"></script>', nahrad, html)


def csp_s_otisky(html: str) -> str:
    """Bezpečnostní politika (CSP): povolí jen vložené skripty aplikace podle jejich otisku (SHA-256).

    Cokoli, co by se do stránky dostalo zvenku (např. <img onerror=…> z podvrženého textu), se pak nespustí."""
    import hashlib
    otisky = sorted({
        "'sha256-" + base64.b64encode(hashlib.sha256(m.group(1).encode("utf-8")).digest()).decode("ascii") + "'"
        for m in re.finditer(r"<script>(.*?)</script>", html, re.S)
    })
    meta = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)">', html)
    if not meta:
        sys.exit("V index.html chybí <meta http-equiv=\"Content-Security-Policy\">.")
    if "script-src 'self'" not in meta.group(1):
        sys.exit("CSP v index.html nemá script-src 'self'.")
    nova = meta.group(1).replace("script-src 'self'", "script-src 'self' " + " ".join(otisky), 1)
    print(f"CSP: {len(otisky)} povolených vložených skriptů.")
    return html[:meta.start(1)] + nova + html[meta.end(1):]


MIN_DELKA = 10
VYHRAZENE = {"", "denik_hokeje"}  # jména pro starší přihlášení jen heslem (APP_HESLO)


def normalizuj(jmeno: str) -> str:
    """Stejně jako v login.html: malá písmena, bez diakritiky a mezer okolo (Tomáš = tomas)."""
    import unicodedata
    t = unicodedata.normalize("NFD", jmeno.strip().lower())
    return "".join(c for c in t if not ("\u0300" <= c <= "\u036f"))


def id_slotu(norm: str) -> str:
    import hashlib
    return base64.b64encode(hashlib.sha256(f"dh-uzivatel|{SUL}|{norm}".encode("utf-8")).digest()).decode("ascii")[:22]


def sul_uzivatele(norm: str) -> bytes:
    import hashlib
    zaklad = base64.b64decode(SUL)
    return zaklad if norm == "" else hashlib.sha256(zaklad + norm.encode("utf-8")).digest()[:16]


def nacti_uzivatele(text: str, heslo: str) -> list:
    """[(normalizované jméno, zobrazované jméno, heslo)] ze secretu APP_UZIVATELE (+ APP_HESLO jako starší přihlášení)."""
    uzivatele, videno = [], set()
    for i, radek in enumerate(text.replace("\r", "").split("\n"), 1):
        radek = radek.strip().strip("`").strip()
        if not radek or radek.startswith("#"):
            continue
        # oddělovač: dvojtečka (tolerujeme i =, ;, tabulátor a širokou dvojtečku z mobilu) – rozdělí se na prvním výskytu
        pozice = [radek.find(z) for z in (":", "：", "=", ";", "\t") if z in radek]
        if not pozice:
            sys.exit(f"APP_UZIVATELE, řádek {i}: chybí dvojtečka mezi jménem a heslem (řádek má {len(radek)} znaků). "
                     "Formát je  Jméno: heslo  – každý člověk na vlastním řádku.")
        p = min(pozice)
        jmeno, h = radek[:p].strip(), radek[p + 1:].strip()
        norm = normalizuj(jmeno)
        if norm in VYHRAZENE:
            sys.exit(f"APP_UZIVATELE, řádek {i}: jméno „{jmeno}“ je vyhrazené, zvol jiné.")
        if len(jmeno) > 40:
            sys.exit(f"APP_UZIVATELE, řádek {i}: jméno je delší než 40 znaků.")
        if norm in videno:
            sys.exit(f"APP_UZIVATELE: jméno „{jmeno}“ je tam dvakrát.")
        if len(h) < MIN_DELKA:
            sys.exit(f"APP_UZIVATELE: heslo uživatele „{jmeno}“ je kratší než {MIN_DELKA} znaků – zvol delší "
                     "(zašifrovaný obsah je veřejný a krátké heslo jde uhodnout).")
        videno.add(norm)
        uzivatele.append((norm, jmeno, h))
    if heslo:
        if len(heslo) < MIN_DELKA:
            print("::warning::APP_HESLO je kratší než 10 znaků – doporučuju delší nebo přejít na APP_UZIVATELE.")
        uzivatele.append(("", "Deník hokeje", heslo))
    return uzivatele


def zasifruj(data: bytes, uzivatele: list) -> dict:
    import json as _json
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

    b64 = lambda b: base64.b64encode(b).decode("ascii")
    # obsah: náhodný klíč při každém nasazení
    klic, iv = AESGCM.generate_key(bit_length=256), os.urandom(12)
    sifra = AESGCM(klic).encrypt(iv, data, None)
    sloty = []
    for norm, jmeno, heslo in uzivatele:
        kek = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sul_uzivatele(norm), iterations=ITERACE).derive(heslo.encode("utf-8"))
        iv_s = os.urandom(12)
        obal = AESGCM(kek).encrypt(iv_s, _json.dumps({"k": b64(klic), "jmeno": jmeno}, ensure_ascii=False).encode("utf-8"), None)
        sloty.append({"id": id_slotu(norm), "iv": b64(iv_s), "k": b64(obal)})
    # pořadí slotů neprozrazuje, kdo je kdo
    sloty.sort(key=lambda x: x["id"])
    return {"verze": 3, "sul": SUL, "iv": b64(iv), "data": b64(sifra), "iterace": ITERACE, "sloty": sloty}


def main():
    zdroj, cil = sys.argv[1], sys.argv[2]
    heslo = os.environ.get("APP_HESLO", "")
    uzivatele = nacti_uzivatele(os.environ.get("APP_UZIVATELE", ""), heslo)
    verze = os.environ.get("GITHUB_SHA", "")[:10] or str(int(__import__("time").time()))
    shutil.rmtree(cil, ignore_errors=True)
    os.makedirs(cil)
    shutil.copytree(os.path.join(zdroj, "brand"), os.path.join(cil, "brand"))
    shutil.copy(os.path.join(zdroj, "manifest.webmanifest"), os.path.join(cil, "manifest.webmanifest"))
    with open(os.path.join(os.path.dirname(__file__), "login.html"), encoding="utf-8") as f:
        sablona = f.read()

    if not uzivatele:
        obsah = {"zamceno": True}
        print("::warning::Chybí secret APP_UZIVATELE i APP_HESLO – zveřejňuji jen stránku „aplikace je zamčená“. "
              "Přidej ho v Settings → Secrets and variables → Actions.")
    else:
        with open(os.path.join(zdroj, "index.html"), encoding="utf-8") as f:
            html = inline_skripty(zdroj, f.read())
        # číslo sestavení: aplikace si ho porovná s tím, co je právě na webu, a nabídne načtení nové verze
        html = html.replace("<head>", f'<head><script>window.DH_VERZE = "{verze}";</script>', 1)
        if re.search(r'<script src="(?!https?:)', html):
            sys.exit("Ve stránce zůstal nevložený lokální skript – přidej ho do inline_skripty.")
        html = csp_s_otisky(html)
        obsah = zasifruj(html.encode("utf-8"), uzivatele)
        print(f"Zašifrováno {len(html) // 1024} kB aplikace pro {len(uzivatele)} uživatel(e).")

    with open(os.path.join(cil, "index.html"), "w", encoding="utf-8") as f:
        f.write(sablona.replace("/*__ZAMEK__*/null", json.dumps(obsah)).replace("<head>", f'<head><meta name="dh-verze" content="{verze}">', 1))
    with open(os.path.join(cil, "robots.txt"), "w") as f:
        f.write("User-agent: *\nDisallow: /\n")


if __name__ == "__main__":
    main()
