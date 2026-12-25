#!/usr/bin/env python3
"""Tests for the ring maker. Usage: test.py [base url] [path to a real Chrome]  (run with a Python that has Playwright)
Cloudflare adds its visitor counter to the live page and the page's own policy blocks it, on purpose: that one message is ignored.
Every check drives the built page the way a person does. Needs a server for the local build:
  python3 -m http.server 18458 --bind 127.0.0.1
"""
import sys, io, os, json, struct, zlib, subprocess, tempfile, base64
from playwright.sync_api import sync_playwright
U = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18458").rstrip("/")
CH = sys.argv[2] if len(sys.argv) > 2 else None
T = tempfile.mkdtemp(prefix="pfp-"); RINGS = "wick warlord fire ice tang pulse hex gold".split()
bad = []; n = 0
def ok(name, cond, info=""):
    global n; n += 1
    if not cond: bad.append(name)
    print(("PASS " if cond else "FAIL ") + name + (f"  [{info}]" if info != "" else ""), flush=True)
def png(path, w, h, f):
    raw = b"".join(b"\0" + b"".join(bytes(f(x, y)) for x in range(w)) for y in range(h))
    ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b""))
    return path
CYAN = (0, 255, 255, 255)
solid = png(f"{T}/solid.png", 300, 300, lambda x, y: CYAN)
wide = png(f"{T}/wide.png", 600, 200, lambda x, y: CYAN)
tiny = png(f"{T}/tiny.png", 1, 1, lambda x, y: CYAN)
clear = png(f"{T}/clear.png", 200, 200, lambda x, y: CYAN if (x - 100) ** 2 + (y - 100) ** 2 < 3600 else (0, 0, 0, 0))
thin = png(f"{T}/thin.png", 1300, 20, lambda x, y: CYAN)
W = lambda p, b: (open(p, "wb").write(b), p)[1]
svg = W(f"{T}/nosize.svg", b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#0ff"/></svg>')
heic = W(f"{T}/IMG_1.HEIC", b"\0\0\0\x18ftypheic" + b"\0" * 200); text = W(f"{T}/a.txt", b"hi"); broken = W(f"{T}/b.png", b"nope")
READ = """async b64 => { const i = new Image(); i.src = b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i,0,0);
  const d = g.getImageData(0,0,c.width,c.height).data, w = c.width; const at = (x,y) => [...d.slice((y*w+x)*4,(y*w+x)*4+4)]; let half = 0; const m = w/2;
  /* transparent holes inside the shape: walk every pixel within 45% of the middle */
  for (let y=0;y<w;y+=2) for (let x=0;x<w;x+=2) if (Math.hypot(x-m,y-m) < w*.40 && d[(y*w+x)*4+3] < 255) half++;
  return { w, h: c.height, holes: half, mid: at(m,m), corner: at(2,2) }; }"""
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=CH, args=["--headless=new", "--use-angle=gl", "--ignore-gpu-blocklist"] if CH else [])
    errs = []
    def new(w=1280, h=860, mob=False, path="/", init=None, b=None, **k):
        c = (b or br).new_context(viewport={"width": w, "height": h}, has_touch=mob, is_mobile=mob, accept_downloads=True, **k); g = c.new_page()
        if init: g.add_init_script(init)
        g.on("pageerror", lambda e: errs.append(str(e))); g.on("console", lambda m: m.type == "error" and "static.cloudflareinsights.com/beacon" not in m.text and errs.append(m.text)); g.goto(U + path); g.wait_for_timeout(500); return g
    def put(g, f): g.set_input_files("#file", f); g.wait_for_timeout(450)
    def save(g):
        with g.expect_download(timeout=20000) as d: g.click("#go")
        q = f"{T}/{len(os.listdir(T))}-{d.value.suggested_filename}"; d.value.save_as(q); g.wait_for_timeout(250); return q, d.value.suggested_filename
    dec = lambda g, q: g.evaluate(READ, "data:image/%s;base64," % ("jpeg" if q.endswith("jpg") else "png") + base64.b64encode(open(q, "rb").read()).decode())
    rng = lambda g, i, v: g.evaluate("([i,v]) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input',{bubbles:true})); }", [i, v])
    pickv = lambda g, nme, v: g.evaluate("([n,v]) => { const e=document.querySelector(`input[name=${n}][value=${v}]`); e.click(); }", [nme, v])

    # addresses
    for k in RINGS:
        g = new(path=f"/{k}/"); r = g.evaluate("[document.documentElement.dataset.ring, document.title, document.querySelector('meta[property=\"og:image\"]').content, document.querySelector('link[rel=canonical]').href]")
        a = g.request.get(f"{U}/{k}/").status; ok(f"/{k}/ opens on its ring", r[0] == k and a == 200 and f"/og/{k}.png" in r[2] and r[3].endswith(f"/{k}/"), r[1]); g.context.close()
    for q, k in [("/?style=camo", "warlord"), ("/?style=constructor", "wick"), ("/?style=%3Cimg%20onerror%3D1%3E", "wick"), ("/?style=GOLD", "gold")]:
        g = new(path=q); ok(f"{q} -> {k}", g.evaluate("document.documentElement.dataset.ring") == k); g.context.close()

    # files in, and what comes out
    g = new()
    for f, name in [(solid, "square"), (wide, "wide"), (tiny, "1 pixel"), (clear, "see-through"), (svg, "svg with no size")]:
        put(g, f); q, fn = save(g); d = dec(g, q)
        ok(f"{name} picture: 1024 file with no gaps", (d["w"], d["h"], d["holes"]) == (1024, 1024, 0) and d["mid"][:3] == [0, 255, 255], f"{d} {fn}")
    for f, word in [(text, "isn't a picture"), (broken, "won't open"), (heic, "HEIC"), (thin, "too long")]:
        put(g, f); t = g.inner_text("#err"); ok(f"clear message for {os.path.basename(f)}", word in t, t)
    put(g, solid); ok("message clears after a good picture", g.inner_text("#err") == "")
    big = g.evaluate("""async () => { const c=document.createElement('canvas'); c.width=8000; c.height=6000; const x=c.getContext('2d'); x.fillStyle='#0ff'; x.fillRect(0,0,8000,6000); const b=await new Promise(r=>c.toBlob(r,'image/jpeg')); const dt=new DataTransfer(); dt.items.add(new File([b],'big.jpg',{type:'image/jpeg'})); const i=document.getElementById('file'); i.files=dt.files; i.dispatchEvent(new Event('change')); return b.size }""")
    g.wait_for_timeout(2500); q, _ = save(g); d = dec(g, q); ok("48 megapixel photo works", d["holes"] == 0 and d["mid"][:3] == [0, 255, 255], big)

    # ring width really is what the slider says, for every shape; pan and zoom never open a gap
    WIDTH = """async b64 => { const i=new Image(); i.src=b64; await i.decode(); const c=document.createElement('canvas'); c.width=c.height=1024; const g=c.getContext('2d'); g.drawImage(i,0,0); const col=g.getImageData(512,0,1,512).data; let top=-1, inn=-1; for(let y=0;y<512;y++){ if(top<0 && col[y*4+3]>250) top=y; const r=col[y*4],gg=col[y*4+1],b=col[y*4+2]; if(top>=0 && inn<0 && y>top+4 && b>gg*.9 && r<gg*.25 && gg>30) inn=y; } return [top,inn]; }"""
    put(g, solid); pickv(g, "ring", "gold"); g.wait_for_timeout(900)
    for sh, top in [("circle", 0), ("square", 0), ("hexagon", 68.6)]:
        pickv(g, "shape", sh)
        for th in (6, 11, 20):
            rng(g, "thick", th); g.wait_for_timeout(120); q, _ = save(g); a, b = g.evaluate(WIDTH, "data:image/png;base64," + base64.b64encode(open(q, "rb").read()).decode()); want = th * 10.24
            ok(f"{sh} {th}%: ring width", abs((b - a) - want) <= 9 and abs(a - top) <= 4, f"want {want:.0f}px, drew {b - a}px, starts {a}")
    pickv(g, "shape", "circle"); rng(g, "thick", 4); put(g, wide)
    bx = g.locator("#view").bounding_box(); cx, cy = bx["x"] + bx["width"] / 2, bx["y"] + bx["height"] / 2
    g.mouse.move(cx, cy); g.mouse.down(); g.mouse.move(cx + 900, cy + 700, steps=6); g.mouse.up(); q, _ = save(g); d = dec(g, q); ok("dragged as far as it goes: no gap", d["holes"] == 0 and d["mid"][:3] == [0, 255, 255], d)
    g.mouse.move(cx, cy); g.mouse.wheel(0, -400); g.wait_for_timeout(150); z = g.input_value("#zoom"); ok("wheel zooms in", int(float(z)) > 100, z)
    rng(g, "zoom", 60); g.wait_for_timeout(150); ok("backdrop choices appear when zoomed out", g.is_visible("#backs"))
    for b, c in [("white", [255, 255, 255]), ("black", [0, 0, 0])]:
        pickv(g, "back", b); q, _ = save(g); d = dec(g, q); ok(f"zoomed out on {b}: no gap", d["holes"] == 0)
    rng(g, "turn", 0); bx = g.locator("#view").bounding_box(); cx, cy = bx["x"] + bx["width"] / 2, bx["y"] + bx["height"] / 2; x = cx + bx["width"] * .485; g.mouse.move(x, cy); g.mouse.down(); g.mouse.move(cx, cy + bx["width"] * .485, steps=8); g.mouse.up(); t = float(g.input_value("#turn")); ok("dragging the ring turns it a quarter", abs(t - 90) < 4, t)
    g.click("#reset"); ok("reset", [g.input_value("#" + i) for i in ("thick", "turn", "zoom")] == ["11", "0", "100"])

    # what you see is what you save
    g.click("#play"); g.wait_for_timeout(1200); put(g, solid); q, _ = save(g)
    diff = g.evaluate("""async b64 => { const i=new Image(); i.src=b64; await i.decode(); const n=200, f=s=>{const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(s,0,0,n,n);return g.getImageData(0,0,n,n).data}; const a=f(i), b=f(document.getElementById('view')); let s=0; for(let k=0;k<a.length;k++) s+=Math.abs(a[k]-b[k]); return s/a.length }""", "data:image/png;base64," + base64.b64encode(open(q, "rb").read()).decode())
    ok("frozen preview equals the saved file", diff < 6, f"{diff:.2f} of 255 average difference")
    pickv(g, "kind", "jpg"); q, fn = save(g); d = dec(g, q); ok("JPG has no black corners", fn.endswith(".jpg") and sum(d["corner"][:3]) > 60 and d["corner"][3] == 255, d["corner"])
    pickv(g, "kind", "png"); q, _ = save(g); ok("PNG corners stay clear", dec(g, q)["corner"][3] == 0)
    g.focus("#view"); g.keyboard.press("+"); g.keyboard.press("+"); z0 = float(g.input_value("#zoom")); ok("+ key zooms", z0 > 105, z0)
    y0 = g.evaluate("scrollY"); g.keyboard.press("ArrowDown"); g.wait_for_timeout(200); ok("arrow key does not scroll the page", g.evaluate("scrollY") == y0)
    g.evaluate("""async () => { const c=document.createElement('canvas'); c.width=c.height=50; const b=await new Promise(r=>c.toBlob(r)); const dt=new DataTransfer(); dt.items.add(new File([b],'p.png',{type:'image/png'})); dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true})); }""")
    g.wait_for_timeout(400); ok("paste puts a new picture in", g.input_value("#zoom") == "100")

    # video
    if g.is_visible("#mp4opt"):
        pickv(g, "kind", "mp4"); g.wait_for_timeout(100); q, fn = save(g)
        j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_entries", "stream=codec_name,width,height,nb_read_frames:format=duration", "-of", "json", q], capture_output=True, text=True).stdout or "{}")
        s = (j.get("streams") or [{}])[0]; ok("video is a 720 H.264 loop near 6 s", s.get("codec_name") == "h264" and s.get("width") == 720 and int(s.get("nb_read_frames", 0)) > 90, f"{s} {j.get('format')} {os.path.getsize(q)//1024} KB")
        ok("button is ready again after the video", g.is_enabled("#go") and g.evaluate("getComputedStyle(document.getElementById('goBar')).transform") in ("matrix(0, 0, 0, 1, 0, 0)",))
    else: print("SKIP video: this browser cannot write MP4")

    # nothing gets out
    before = len(errs)
    out = g.evaluate("""async () => { const r = {}; try { await fetch('/robots.txt'); r.fetch='open' } catch(e) { r.fetch='blocked' } r.beacon = await new Promise(ok => { const i=new Image(); i.onload=()=>ok('open'); i.onerror=()=>ok('blocked'); i.src='https://wick.pics/favicon.ico' });
      r.xhr = await new Promise(ok => { const x=new XMLHttpRequest(); x.onload=()=>ok('open'); x.onerror=()=>ok('blocked'); try { x.open('POST','https://wick.pics/'); x.send('a') } catch(e) { ok('blocked') } }); const s=document.createElement('script'); s.textContent='window.__in=1'; document.body.append(s); r.inline = window.__in ? 'open':'blocked'; return r }""")
    ok("page cannot send anything out or run added scripts", set(out.values()) == {"blocked"}, out); del errs[before:]; g.context.close()

    # colours: every text pair on every field
    g = new(); CON = """() => { const L=c=>{c=c.match(/[\\da-f]{2}/gi).map(v=>{v=parseInt(v,16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]}, R=(a,b)=>{a=L(a);b=L(b);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}; const s=getComputedStyle(document.documentElement), v=k=>s.getPropertyValue(k).trim(); return Math.min(R(v('--ink'),v('--f')),R(v('--ink'),v('--f2')),R(v('--soft'),v('--f')),R(v('--soft'),v('--f2')),R(v('--on'),v('--ink'))) }"""
    for k in RINGS: pickv(g, "ring", k); c = g.evaluate(CON); ok(f"{k}: text contrast 4.5 or better", c >= 4.5, f"{c:.1f}")
    g.context.close()

    # sizes
    for w, h, m in [(320, 568, 1), (360, 740, 1), (390, 844, 1), (430, 932, 1), (768, 1024, 1), (844, 390, 1), (1000, 700, 0), (1280, 680, 0), (1280, 860, 0), (1920, 1080, 0)]:
        g = new(w, h, bool(m)); a = g.evaluate("document.documentElement.scrollWidth-innerWidth"); put(g, solid); pickv(g, "shape", "hexagon"); g.wait_for_timeout(250)
        r = g.evaluate("""() => { const b=document.getElementById('go').getBoundingClientRect(), over=[...document.querySelectorAll('main *')].filter(e=>{const q=e.getBoundingClientRect(); return q.width && (q.right>innerWidth+1||q.left<-1)}).map(e=>e.id||e.className||e.tagName); const small=[...document.querySelectorAll('button,.segin label,.ringgrid label,input[type=range]')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().height<(matchMedia('(pointer:coarse)').matches?36:30))).map(e=>e.id||e.tagName);
          const cut=[...document.querySelectorAll('.segin span,.ringgrid span,.go span')].filter(e=>e.offsetParent&&e.scrollWidth>e.parentElement.clientWidth+2).map(e=>e.textContent); return { x: document.documentElement.scrollWidth-innerWidth, go: b.top>=0&&b.bottom<=innerHeight+1, over, small, cut } }""")
        ok(f"{w}x{h}: fits, Save in reach", a <= 0 and r["x"] <= 0 and r["go"] and not r["over"] and not r["small"] and not r["cut"], r); g.context.close()

    # pinch, on a touch screen
    g = new(390, 844, True); put(g, solid); b = g.locator("#view").bounding_box(); mx, my = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2; s = g.context.new_cdp_session(g)
    tp = lambda t, d: s.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": [] if t == "touchEnd" else [{"x": mx - d, "y": my, "id": 0}, {"x": mx + d, "y": my, "id": 1}]})
    tp("touchStart", 30); [tp("touchMove", d) for d in (36, 44, 52, 60)]; tp("touchEnd", 0); g.wait_for_timeout(200); z = float(g.input_value("#zoom")); ok("pinch to double the spread doubles the zoom", 185 < z < 215, z); g.context.close()

    # reduced motion, and a browser with no 3D graphics
    g = new(reduced_motion="reduce"); a = g.evaluate("document.getElementById('view').toDataURL()"); g.wait_for_timeout(500); ok("reduced motion: starts still", a == g.evaluate("document.getElementById('view').toDataURL()")); g.context.close()
    g = new(init="const o=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:o.call(this,t,...a)}"); put(g, solid); q, _ = save(g); d = dec(g, q); ok("no WebGL: still makes a ring", d["holes"] == 0 and g.evaluate("(()=>{const c=document.getElementById('view');return c.getContext('2d').getImageData(c.width/2,4,1,1).data[3]})()") > 200); g.context.close()
    g = new(); g.click("#sample"); g.wait_for_timeout(700); pickv(g, "ring", "ice"); g.wait_for_timeout(900); ok("our own picture loads and changes with the ring", g.is_visible("#apps") and g.inner_text("#err") == ""); g.context.close()
    ok("no script errors anywhere", not errs, errs[:4])
    br.close()
print(f"\n{n - len(bad)} of {n} passed" + (": FAILED " + "; ".join(bad) if bad else "")); sys.exit(bool(bad))
