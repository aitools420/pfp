#!/usr/bin/env python3
"""Compose og.png (1200x630) locally in the site's own colours.

No image API, no key. The ring is drawn the same way the app draws it — a swept
conic of the Green Wick stops — so the share card shows the actual product.
Run:  python3 make-og.py   (needs Pillow; fonts are read from ./fonts as TTF is
not shipped, so we use the woff2-free system fallback for text sizing only)
"""
import math, os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
W, H = 1200, 630
BG, PANEL, INK, INK3, GREEN = "#14161c", "#1a1c24", "#F2F4F6", "#949CA8", "#00ff00"

# Green Wick ring stops, same values as STYLES.wick in index.html
STOPS = [(0.0, "#0a5c1a"), (0.2, "#10b840"), (0.4, "#1a4d2e"),
         (0.6, "#22c55e"), (0.8, "#15803d"), (1.0, "#0a5c1a")]


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def sweep(t):
    """Colour at position t around the ring, linearly interpolated between stops."""
    for i in range(len(STOPS) - 1):
        a, b = STOPS[i], STOPS[i + 1]
        if a[0] <= t <= b[0]:
            f = 0 if b[0] == a[0] else (t - a[0]) / (b[0] - a[0])
            ca, cb = hexrgb(a[1]), hexrgb(b[1])
            return tuple(round(ca[j] + (cb[j] - ca[j]) * f) for j in range(3))
    return hexrgb(STOPS[-1][1])


im = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(im)

# subtle top glow, matching the app's stage
for y in range(260):
    a = (1 - y / 260) * 0.055
    d.line([(0, y), (W, y)], fill=tuple(round(hexrgb(BG)[i] + (0 if i != 1 else 255) * a) for i in range(3)))

# ---- the ring, swept in 1-degree wedges at 4x then downsampled for clean edges
S = 4
R = 210
box = Image.new("RGBA", (R * 2 * S, R * 2 * S), (0, 0, 0, 0))
bd = ImageDraw.Draw(box)
ring_px = int(R * 0.115)
for deg in range(360):
    t = deg / 360.0
    bd.pieslice([0, 0, R * 2 * S - 1, R * 2 * S - 1], deg - 90, deg - 89 + 0.6,
                fill=sweep(t) + (255,))
# punch the middle out
bd.ellipse([ring_px * S, ring_px * S, (R * 2 - ring_px) * S - 1, (R * 2 - ring_px) * S - 1],
           fill=(0, 0, 0, 0))
box = box.resize((R * 2, R * 2), Image.LANCZOS)

cx, cy = 300, H // 2
# inner disc so the ring reads as a PFP rather than a floating annulus
d.ellipse([cx - R + ring_px, cy - R + ring_px, cx + R - ring_px, cy + R - ring_px], fill="#23262f")
inner = R - ring_px
for i in range(inner, 0, -3):          # soft vignette inside, no photo needed
    v = 0.28 * (i / inner)
    c = tuple(round(35 + (18 - 35) * (1 - v)) for _ in range(3))
    d.ellipse([cx - i, cy - i, cx + i, cy + i], fill=c)
im.paste(box, (cx - R, cy - R), box)

# a person-shaped silhouette so the card reads as "profile picture"
d.ellipse([cx - 52, cy - 96, cx + 52, cy + 8], fill="#2f333d")
d.pieslice([cx - 104, cy + 6, cx + 104, cy + 232], 180, 360, fill="#2f333d")


def font(sz, bold=False):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if bold else ""),
              "/usr/share/fonts/truetype/liberation/LiberationSans%s.ttf" % ("-Bold" if bold else "")):
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def caps(xy, text, f, fill, tr=4):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=f, fill=fill)
        x += d.textlength(ch, font=f) + tr
    return x


TX = 620
caps((TX, 168), "PFP.WICK.PICS", font(19, True), GREEN, 5)
d.text((TX, 214), "Ring your profile", font=font(58, True), fill=INK)
d.text((TX, 280), "picture.", font=font(58, True), fill=INK)
def fit(text, y, size, fill, maxw=W - TX - 44):
    """Shrink until it fits — a share card that runs off the edge gets cached for months."""
    f = font(size)
    while size > 12 and d.textlength(text, font=f) > maxw:
        size -= 1
        f = font(size)
    d.text((TX, y), text, font=f, fill=fill)


fit("8 community rings · 3 shapes · 1024×1024 PNG", 372, 24, "#B6BDC7")
fit("Free, instant, and nothing is ever uploaded —", 410, 24, INK3)
fit("the whole tool runs inside your browser.", 442, 24, INK3)

# the eight community swatches, as on the panel
sw = [("#22c55e", "#0a5c1a"), ("#ff8800", "#ff0000"), ("#00aaff", "#00ffff"),
      ("#FF6B00", "#FF4500"), ("#00A8FF", "#9933FF"), ("#FF00FF", "#FFCC00"),
      ("#ffe089", "#b07710"), ("#5b6a3a", "#2f3517")]
for i, (a, b) in enumerate(sw):
    x = TX + i * 44
    d.ellipse([x, 508, x + 32, 540], fill=hexrgb(a), outline=hexrgb(b), width=3)

out = os.path.join(ROOT, "og.png")
im.save(out, "PNG", optimize=True)
print(out, os.path.getsize(out) // 1024, "KB")
