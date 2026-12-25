#!/usr/bin/env python3
"""Build the site from src/. Run before every push that touches src/ (this replaced sync.sh).

One page per ring, each a real folder with its own title and share card, so /tang and the others
answer 200 with the right card. 404.html catches old links and any other address.
The page's security policy names the exact script and styles by hash, so never edit the output by hand.
"""
import base64, hashlib, pathlib, datetime, re
HERE = pathlib.Path(__file__).parent; SRC = HERE / "src"; BASE = "https://pfp.wick.pics/"
RINGS = [("wick", "Green Wick", "#b9f2bd"), ("warlord", "WARTIME", "#d3c394"), ("fire", "Fire", "#43080a"), ("ice", "Ice", "#062a63"),
         ("tang", "Tang Gang", "#ffd84a"), ("pulse", "PulseChain", "#1b0f4d"), ("hex", "HEX", "#35002c"), ("gold", "Golden Crumpets", "#4a0d22")]
SHORT = {"gold": "Crumpets"}
css = (SRC / "style.css").read_text(); js = "'use strict';\n(() => {\n" + (SRC / "ring.js").read_text() + (SRC / "app.js").read_text() + "})();\n"
assert "</script" not in js and "</style" not in css
sha = lambda s: "sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()
trays = "\n".join(f'        <label><input type="radio" name="ring" value="{k}"><canvas data-ring="{k}" width="78" height="78" aria-hidden="true"></canvas><span>{SHORT.get(k, n)}</span></label>' for k, n, _ in RINGS)
ver = lambda k: hashlib.sha256((HERE / "og" / f"{k}.png").read_bytes()).hexdigest()[:8] if (HERE / "og" / f"{k}.png").exists() else "0"

def page(ring, name, field, url, title, desc, card, robots=""):
    t = re.sub(r"<!--.*?-->\n", "", (SRC / "index.html").read_text(), flags=re.S)
    for k, v in {"RING": ring, "FIELD": field, "URL": url, "TITLE": title, "DESC": desc, "ROBOTS": robots, "RINGS": trays,
                 "OG": f"{BASE}og/{card}.png?v={ver(card)}", "OGALT": f"A profile picture inside a {name} ring" if card != "all" else "Profile pictures in the eight rings",
                 "JSHASH": sha(js), "CSSHASH": sha(css)}.items(): t = t.replace("{{" + k + "}}", v)
    t = t.replace("{{CSS}}", css).replace("{{JS}}", js)
    assert "{{" not in t, "unfilled slot"
    return t

HOME_D = "Put your community's ring on your profile picture. Eight rings, three shapes, 1024 × 1024. Free, and your picture never leaves your device."
home = page("wick", "Green Wick", RINGS[0][2], BASE, "PFP ring maker: put a ring on it", HOME_D, "all")
(HERE / "index.html").write_text(home)
(HERE / "404.html").write_text(page("wick", "Green Wick", RINGS[0][2], BASE, "PFP ring maker: put a ring on it", HOME_D, "all", '<meta name="robots" content="noindex">\n'))
for k, n, f in RINGS:
    d = HERE / k; d.mkdir(exist_ok=True)
    (d / "index.html").write_text(page(k, n, f, f"{BASE}{k}/", f"{n} PFP ring: put a ring on it", f"Put the {n} ring on your profile picture. Saves at 1024 × 1024. Free, and your picture never leaves your device.", k))
day = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
(HERE / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
    f"  <url><loc>{BASE}{p}</loc><lastmod>{day}</lastmod></url>\n" for p in [""] + [k + "/" for k, _, _ in RINGS]) + "</urlset>\n")
print(f"built 10 pages, {len(home) // 1024} KB each")
