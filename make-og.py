#!/usr/bin/env python3
"""Share cards and icons, made by the real page so they always match it.
Usage: make-og.py [base url] [path to a real Chrome]. Then run build.py again (the page names each card by its hash)."""
import sys, pathlib, base64
from playwright.sync_api import sync_playwright
H = pathlib.Path(__file__).parent; U = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18458"; CH = sys.argv[2] if len(sys.argv) > 2 else None
R = {"wick": "Green Wick", "warlord": "WARTIME", "fire": "Fire", "ice": "Ice", "tang": "Tang Gang", "pulse": "PulseChain", "hex": "HEX", "gold": "Golden Crumpets"}
CSS = """*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;position:relative;display:block;min-height:0;color:var(--ink);--cx:324px;--cy:315px;background:repeating-radial-gradient(circle at var(--cx) var(--cy),var(--f) 0 88px,var(--f2) 88px 176px)}
.big{position:absolute;left:44px;top:35px;width:560px;height:560px;filter:drop-shadow(0 22px 28px rgb(0 0 0/.35))}
.t{position:absolute;left:652px;top:0;height:630px;width:510px;display:flex;flex-direction:column;justify-content:center;gap:26px}
h1{font:900 80px/1 Unbounded;letter-spacing:-.045em;margin:0}.n{font:800 29px/1.2 Unbounded;letter-spacing:-.02em}.u{font:600 28px/1.35 Figtree;color:var(--soft)}
.all{--cx:366px}.all .g{position:absolute;left:36px;top:0;height:630px;width:660px;display:grid;grid-template-columns:repeat(4,152px);gap:26px 14px;align-content:center;justify-content:center}.all .g img{width:152px;height:152px;filter:drop-shadow(0 10px 14px rgb(0 0 0/.3))}.all .t{left:728px;width:440px}.all h1{font-size:68px}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CH, args=["--headless=new", "--use-angle=gl", "--ignore-gpu-blocklist"] if CH else [])
    g = b.new_context(viewport={"width": 1280, "height": 860}, bypass_csp=True, reduced_motion="reduce").new_page(); pics = {}
    for k in R:
        g.goto(f"{U}/{k}/"); g.click("#sample"); g.wait_for_timeout(900)
        with g.expect_download() as d: g.click("#go")
        pics[k] = "data:image/png;base64," + base64.b64encode(open(d.value.path(), "rb").read()).decode()
    g.set_viewport_size({"width": 1200, "height": 630})
    def shot(ring, html, name, cls=""):
        g.goto(f"{U}/{ring}/"); g.evaluate("([h,c,s])=>{document.body.className=c;document.body.innerHTML=h;const e=document.createElement('style');e.textContent=s;document.head.append(e)}", [html, cls, CSS])
        g.evaluate("Promise.all([document.fonts.load('900 80px Unbounded'),document.fonts.load('600 28px Figtree'),...[...document.images].map(i=>i.decode())])"); g.wait_for_timeout(200); g.screenshot(path=str(H / "og" / f"{name}.png"))
    for k, n in R.items(): shot(k, f'<img class="big" src="{pics[k]}"><div class="t"><p class="n">{n}</p><h1>Put a ring on it.</h1><p class="u">pfp.wick.pics</p></div>', k)
    order = ["wick", "fire", "ice", "tang", "pulse", "hex", "gold", "warlord"]
    cells = "".join(f'<img src="{pics[k]}">' for k in order[:4]) + "".join(f'<img src="{pics[k]}">' for k in order[4:])
    shot("wick", f'<div class="g">{cells}</div><div class="t"><h1>Put a ring on it.</h1><p class="u">Eight rings for your<br>profile picture<br>pfp.wick.pics</p></div>', "all", "all")
    svg = (H / "favicon.svg").read_text(); q = b.new_page(viewport={"width": 180, "height": 180}); q.set_content(f'<body style="margin:0">{svg}'); q.screenshot(path=str(H / "og" / "icon-180.png"), omit_background=True); b.close()
