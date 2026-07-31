#!/usr/bin/env python
"""Drive pfp.wick.pics and assert behaviour. A still frame cannot show that a tool works.

Run:  ~/.render/bin/python verify.py [url]
"""
import sys, time
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8951/"
IMG = sys.argv[2] if len(sys.argv) > 2 else None
OUT = "/tmp/claude-1000/-home-green-projects/181de081-13d2-4d05-9d6f-f23c37b11f23/scratchpad/pfp/after"


def run(p, w, h, tag, touch=False, reduced=False):
    br = p.chromium.launch()
    ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch,
                         reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
    pg.goto(URL, wait_until="networkidle")
    pg.wait_for_timeout(700)
    print(f"\n=== {tag} ({w}x{h}){' touch' if touch else ''}{' reduced-motion' if reduced else ''} ===")

    def ov(label):
        sw, cw = pg.evaluate("[document.documentElement.scrollWidth,document.documentElement.clientWidth]")
        print(f"  overflow {label:9s} {sw}/{cw}  expect equal -> {'OK' if sw == cw else 'FAIL'}")

    ov("empty")
    # the tool's primary input must be reachable without scrolling
    dz = pg.evaluate("()=>{const r=document.getElementById('dropzone').getBoundingClientRect();"
                     "return {top:Math.round(r.top),bottom:Math.round(r.bottom)};}")
    print(f"  dropzone in first viewport  top={dz['top']} bottom={dz['bottom']} "
          f"-> {'OK' if dz['top'] >= 0 and dz['bottom'] <= h + 2 else 'CHECK'}")

    # fonts must actually be the ones we ship
    fam = pg.evaluate("()=>getComputedStyle(document.body).fontFamily")
    loaded = pg.evaluate("()=>[...document.fonts].map(f=>f.family+':'+f.status)")
    print(f"  body font  {fam.split(',')[0]}  |  {loaded}")

    pg.set_input_files("#fileInput", IMG)
    pg.wait_for_timeout(2000)
    ov("loaded")

    st = pg.evaluate("""()=>({
        compareVisible: !document.getElementById('compare').classList.contains('hidden'),
        dropzoneHidden: document.getElementById('dropzone').classList.contains('hidden'),
        downloadEnabled: !document.getElementById('downloadBtn').disabled,
        panelIdle: document.getElementById('panel').classList.contains('is-idle'),
        canvasPx: document.getElementById('canvas').width,
        origPx: document.getElementById('origCanvas').width})""")
    print(f"  state after load  {st}")
    ok = st["compareVisible"] and st["dropzoneHidden"] and st["downloadEnabled"] and not st["panelIdle"]
    print(f"  -> {'OK' if ok else 'FAIL'}")

    # the live output readout must reach a real measured size
    pg.wait_for_timeout(1800)
    out = pg.inner_text("#outInfo")
    print(f"  output readout   '{out}'  expect a real KB/MB figure -> "
          f"{'OK' if ('KB' in out or 'MB' in out) else 'FAIL'}")

    # THE COMPARE DIVIDER — drag it and measure that the clip actually moves
    def split():
        return pg.evaluate("()=>getComputedStyle(document.getElementById('canvas')).clipPath")
    before = split()
    box = pg.evaluate("()=>{const r=document.getElementById('grip').getBoundingClientRect();"
                      "return {x:r.x+r.width/2,y:r.y+r.height/2};}")
    cbox = pg.evaluate("()=>{const r=document.getElementById('compare').getBoundingClientRect();"
                       "return {x:r.x,w:r.width};}")
    pg.mouse.move(box["x"], box["y"])
    pg.mouse.down()
    pg.mouse.move(cbox["x"] + cbox["w"] * 0.6, box["y"], steps=8)
    pg.wait_for_timeout(180)
    during = split()
    pg.mouse.up()
    pct = pg.evaluate("()=>getComputedStyle(document.getElementById('compare')).getPropertyValue('--split')")
    tags = pg.evaluate("()=>getComputedStyle(document.querySelector('.cmp-tag')).opacity")
    print(f"  divider  before={before}  after={during}")
    print(f"  --split now {pct.strip()}  labels opacity {tags}  -> "
          f"{'OK' if before != during and float(pct.strip().rstrip('%') or 0) > 40 else 'FAIL'}")

    # keyboard path for the same control
    pg.evaluate("()=>document.getElementById('grip').focus()")
    pg.keyboard.press("Home")
    pg.wait_for_timeout(120)
    home = pg.evaluate("()=>getComputedStyle(document.getElementById('compare')).getPropertyValue('--split')")
    pg.keyboard.press("ArrowRight")
    pg.wait_for_timeout(120)
    arr = pg.evaluate("()=>getComputedStyle(document.getElementById('compare')).getPropertyValue('--split')")
    print(f"  keyboard  Home->{home.strip()}  ArrowRight->{arr.strip()}  -> "
          f"{'OK' if home.strip().startswith('0') and arr.strip() != home.strip() else 'FAIL'}")

    # the export must be independent of the preview divider
    blob = pg.evaluate("""async ()=>{
        const c=document.getElementById('canvas');
        return await new Promise(r=>{ c.toBlob(b=>r(b?b.size:0),'image/png'); });}""")
    print(f"  canvas exports   {blob} bytes  -> {'OK' if blob > 1000 else 'FAIL'}")

    # a slider must actually change the render
    px_before = pg.evaluate("()=>document.getElementById('canvas').toDataURL().length")
    pg.evaluate("()=>{const t=document.getElementById('thickness');t.value=12;"
                "t.dispatchEvent(new Event('input',{bubbles:true}));}")
    pg.wait_for_timeout(400)
    px_after = pg.evaluate("()=>document.getElementById('canvas').toDataURL().length")
    print(f"  thickness slider changes pixels  {px_before} -> {px_after}  "
          f"-> {'OK' if px_before != px_after else 'FAIL'}")

    if touch:
        ta = pg.evaluate("()=>getComputedStyle(document.getElementById('canvas')).touchAction")
        scrolled = pg.evaluate("""async ()=>{
            window.scrollTo(0,0); const a=window.scrollY;
            window.scrollTo(0,400); await new Promise(r=>setTimeout(r,120));
            const b=window.scrollY; window.scrollTo(0,0); return {a,b};}""")
        print(f"  canvas touch-action '{ta}' (none = image pan owns the gesture)")
        print(f"  page still scrolls   {scrolled}  -> {'OK' if scrolled['b'] > 0 else 'FAIL'}")

    pg.screenshot(path=f"{OUT}/{tag}-loaded.png", full_page=True)
    print(f"  console errors   {errs if errs else 'none'}  -> {'OK' if not errs else 'FAIL'}")
    ctx.close()
    br.close()


with sync_playwright() as p:
    run(p, 1280, 900, "desktop")
    run(p, 390, 844, "phone", touch=True)
    run(p, 1280, 900, "desktop-rm", reduced=True)
