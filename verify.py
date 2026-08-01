#!/usr/bin/env python
"""Drive pfp.wick.pics and assert behaviour. A still frame cannot show that a tool works.

Run:  ~/.render/bin/python verify.py [url] [image]
"""
import os, sys, time
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8951/"
IMG = sys.argv[2] if len(sys.argv) > 2 else None
OUT = "/tmp/claude-1000/-home-green-projects/181de081-13d2-4d05-9d6f-f23c37b11f23/scratchpad/pfp/after"

FAILS = []


def check(label, ok, detail):
    print(f"  {label:34s} {detail}  -> {'OK' if ok else 'FAIL'}")
    if not ok:
        FAILS.append(label)


def run(p, w, h, tag, touch=False, reduced=False):
    br = p.chromium.launch()
    ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch,
                         accept_downloads=True,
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
        check(f"overflow {label}", sw == cw, f"scrollWidth {sw} / clientWidth {cw}  expect equal")

    ov("empty")
    # the tool's primary input must be reachable without scrolling
    dz = pg.evaluate("()=>{const r=document.getElementById('dropzone').getBoundingClientRect();"
                     "return {top:Math.round(r.top),bottom:Math.round(r.bottom)};}")
    check("dropzone in first viewport", dz["top"] >= 0 and dz["bottom"] <= h + 2,
          f"top={dz['top']} bottom={dz['bottom']}  expect 0..{h}")

    # the strip is a passive preview: it must not exist for a user with no image
    hidden = pg.evaluate("()=>document.getElementById('sizes').classList.contains('hidden')")
    check("size strip hidden pre-load", hidden, f"hidden={hidden}  expect True")

    # fonts must actually be the ones we ship
    fam = pg.evaluate("()=>getComputedStyle(document.body).fontFamily")
    loaded = pg.evaluate("()=>[...document.fonts].map(f=>f.family+':'+f.status)")
    print(f"  body font  {fam.split(',')[0]}  |  {loaded}")

    pg.set_input_files("#fileInput", IMG)
    pg.wait_for_timeout(2000)
    ov("loaded")

    st = pg.evaluate("""()=>({
        canvasVisible: !document.getElementById('canvasWrap').classList.contains('hidden'),
        stripVisible: !document.getElementById('sizes').classList.contains('hidden'),
        dropzoneHidden: document.getElementById('dropzone').classList.contains('hidden'),
        downloadEnabled: !document.getElementById('downloadBtn').disabled,
        panelIdle: document.getElementById('panel').classList.contains('is-idle'),
        canvasPx: document.getElementById('canvas').width})""")
    print(f"  state after load  {st}")
    check("shown after load", st["canvasVisible"] and st["stripVisible"] and st["dropzoneHidden"]
          and st["downloadEnabled"] and not st["panelIdle"], "canvas+strip+controls live")

    # the live output readout must reach a real measured size
    pg.wait_for_timeout(1800)
    out = pg.inner_text("#outInfo")
    check("output readout measured", "KB" in out or "MB" in out, f"'{out}'  expect a KB/MB figure")

    # ---- THE SIZE STRIP -------------------------------------------------
    # 1. every tile is actually painted, at the size its label claims
    tiles = pg.evaluate("""()=>[...document.querySelectorAll('#sizes canvas')].map(c=>{
        const r=c.getBoundingClientRect(), x=c.getContext('2d');
        let alpha=0;
        try{const d=x.getImageData(0,0,c.width,c.height).data;
            for(let i=3;i<d.length;i+=4) alpha+=d[i];}catch(e){}
        return {label:c.dataset.px, backing:c.width, cssW:Math.round(r.width),
                row:c.closest('.szrow').classList.contains('szrow--dark')?'dark':'light', alpha};})""")
    print(f"  strip tiles      {len(tiles)}")
    check("strip tile count", len(tiles) == 8, f"{len(tiles)}  expect 8 (4 sizes x 2 rows)")
    for t in tiles:
        check(f"tile {t['row']}/{t['label']}px",
              t["backing"] > 0 and t["cssW"] == int(t["label"]) and t["alpha"] > 0,
              f"backing={t['backing']} cssW={t['cssW']} (expect {t['label']}) painted-alpha={t['alpha']}")
    rows = pg.evaluate("()=>[...document.querySelectorAll('#sizes .szrow')]"
                       ".map(r=>getComputedStyle(r).backgroundColor)")
    check("light row + dark row", len(rows) == 2 and rows[0] != rows[1], f"{rows}  expect 2 different")

    # 2. the strip must be LIVE, not a snapshot taken once at load
    def strip_px():
        return pg.evaluate("()=>[...document.querySelectorAll('#sizes canvas')]"
                           ".map(c=>c.toDataURL().length).join(',')")
    px_before = strip_px()
    pg.evaluate("()=>{const t=document.getElementById('thickness');t.value=12;"
                "t.dispatchEvent(new Event('input',{bubbles:true}));}")
    pg.wait_for_timeout(500)
    px_after = strip_px()
    check("strip follows thickness", px_before != px_after, f"[{px_before}] -> [{px_after}]")

    # 3. and follows the style pills too
    pg.evaluate("()=>document.querySelector('.pill[data-style=\"fire\"]').click()")
    pg.wait_for_timeout(500)
    px_style = strip_px()
    check("strip follows style", px_style != px_after, f"[{px_after}] -> [{px_style}]")
    pg.evaluate("()=>document.querySelector('.pill[data-style=\"wick\"]').click()")
    pg.wait_for_timeout(400)

    # 4. no page overflow while the strip is on screen (it may scroll itself)
    ov("strip shown")
    strip = pg.evaluate("()=>{const e=document.getElementById('sizes');"
                        "return {sw:e.scrollWidth,cw:e.clientWidth,"
                        "right:Math.round(e.getBoundingClientRect().right)};}")
    check("strip inside viewport", strip["right"] <= w + 1,
          f"right={strip['right']} viewport={w}  (own scroll {strip['sw']}/{strip['cw']})")

    # Desktop has no page scroll, so the strip has to FIT under the canvas or it
    # is simply clipped away — invisible in a screenshot that looks fine.
    # NB: measure the CONTENT, not the box. #sizes is a scroll container on both
    # axes, so a squeezed box clips its own labels while its rect still measures
    # in-viewport — the exact failure a screenshot check would miss.
    geo = pg.evaluate("""()=>{const e=document.getElementById('sizes'),
        s=e.getBoundingClientRect(), c=document.getElementById('canvasWrap').getBoundingClientRect(),
        lab=[...e.querySelectorAll('.sz__w')].map(n=>Math.round(n.getBoundingClientRect().bottom));
        return {stripBottom:Math.round(s.bottom),canvasW:Math.round(c.width),
                canvasTop:Math.round(c.top),clipY:e.scrollHeight-e.clientHeight,
                lastLabel:Math.max(...lab),bodyScroll:document.documentElement.scrollHeight};}""")
    if not touch:
        check("strip fits without clipping",
              geo["stripBottom"] <= h + 1 and geo["canvasTop"] >= 0 and geo["clipY"] == 0
              and geo["lastLabel"] <= h + 1,
              f"canvas {geo['canvasW']}px top={geo['canvasTop']} stripBottom={geo['stripBottom']} "
              f"lastLabelBottom={geo['lastLabel']} vClip={geo['clipY']}px  expect <= {h} and vClip 0")
    else:
        check("phone page scrolls to strip", geo["bodyScroll"] > h,
              f"scrollHeight={geo['bodyScroll']} viewport={h}  expect taller (page scrolls)")

    # every ring style still renders and still changes the main canvas
    styles = pg.evaluate("()=>[...document.querySelectorAll('.pill')].map(p=>p.dataset.style)")
    seen = {}
    for s in styles:
        pg.evaluate(f"()=>document.querySelector('.pill[data-style=\"{s}\"]').click()")
        pg.wait_for_timeout(160)
        seen[s] = pg.evaluate("()=>document.getElementById('canvas').toDataURL().length")
    check("8 styles all distinct", len(styles) == 8 and len(set(seen.values())) == 8,
          f"{len(styles)} styles, {len(set(seen.values()))} distinct renders")

    # the export path — click the real button and weigh what the browser saved
    blob = pg.evaluate("""async ()=>{
        const c=document.getElementById('canvas');
        return await new Promise(r=>{ c.toBlob(b=>r(b?b.size:0),'image/png'); });}""")
    check("canvas exports bytes", blob > 1000, f"{blob} bytes  expect > 1000")
    if not touch:
        with pg.expect_download() as dl:
            pg.click("#downloadBtn")
        d = dl.value
        path = d.path()
        n = os.path.getsize(path) if path else 0
        check("download button saves file", n > 1000 and d.suggested_filename.endswith(".png"),
              f"{d.suggested_filename} {n} bytes  expect .png > 1000")

    # a slider must actually change the main render
    px_before = pg.evaluate("()=>document.getElementById('canvas').toDataURL().length")
    pg.evaluate("()=>{const t=document.getElementById('thickness');t.value=4;"
                "t.dispatchEvent(new Event('input',{bubbles:true}));}")
    pg.wait_for_timeout(400)
    px_after = pg.evaluate("()=>document.getElementById('canvas').toDataURL().length")
    check("thickness changes canvas", px_before != px_after, f"{px_before} -> {px_after}")

    if touch:
        ta = pg.evaluate("()=>getComputedStyle(document.getElementById('canvasWrap')).touchAction")
        scrolled = pg.evaluate("""async ()=>{
            window.scrollTo(0,0); const a=window.scrollY;
            window.scrollTo(0,400); await new Promise(r=>setTimeout(r,120));
            const b=window.scrollY; window.scrollTo(0,0); return {a,b};}""")
        print(f"  canvas-wrap touch-action '{ta}' (none = image pan owns the gesture)")
        check("page still scrolls", scrolled["b"] > 0, f"{scrolled}")

    # reset must put the passive preview away again
    pg.evaluate("()=>document.getElementById('resetBtn').click()")
    pg.wait_for_timeout(300)
    back = pg.evaluate("()=>({strip:document.getElementById('sizes').classList.contains('hidden'),"
                       "wrap:document.getElementById('canvasWrap').classList.contains('hidden'),"
                       "drop:!document.getElementById('dropzone').classList.contains('hidden')})")
    check("reset hides strip", all(back.values()), f"{back}  expect all True")

    pg.set_input_files("#fileInput", IMG)
    pg.wait_for_timeout(1400)
    pg.screenshot(path=f"{OUT}/{tag}-loaded.png", full_page=True)
    check("console errors", not errs, f"{errs if errs else 'none'}")
    ctx.close()
    br.close()


with sync_playwright() as p:
    run(p, 1280, 900, "desktop")
    run(p, 390, 844, "phone", touch=True)
    # a short laptop window is where the canvas has to yield height to the strip
    run(p, 1280, 680, "desktop-short")
    run(p, 1280, 900, "desktop-rm", reduced=True)

print("\n==================== SUMMARY ====================")
if FAILS:
    print(f"{len(FAILS)} FAILED: " + "; ".join(FAILS))
    sys.exit(1)
print("all assertions passed")
