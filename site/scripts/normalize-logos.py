"""Trim team logos to their visible content and record their optical size.

Run after adding or replacing a logo in public/images/teams/:
    python scripts/normalize-logos.py

Follows Sanity's "logo soup" method (sanity.io/engineering/the-logo-soup-problem):
1. Crop each PNG to its non-transparent pixels, so built-in padding doesn't shrink a logo, and
   scale it down to at most 200px a side (the largest place it shows is 48x40).
2. Every logo gets about the same area whatever its shape: a square one is 1x1, a wide one wider
   and flatter, a tall one narrower and higher (Dan Paquette's power formula). The exponent is a
   little under the usual 0.5 for wide logos, or 4:1 wordmarks like NRG's look bigger than crests.
3. Density: logos with more solid ink are scaled down a little and thin ones up, by at most 8%.
   It was 25-30% before, which left solid badges at 14px next to 24px line drawings.
Writes src/lib/logo-sizes.json: code -> [width, height] for a base size of 1.
"""
import json, pathlib, statistics
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIR = ROOT / "public" / "images" / "teams"
MAX_PX = 200

info = {}
for path in sorted(DIR.glob("*.png")):
    im = Image.open(path).convert("RGBA")
    alpha = im.getchannel("A")
    box = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
    changed = False
    if box and box != (0, 0, *im.size):
        im = im.crop(box)
        changed = True
    if max(im.size) > MAX_PX:
        im.thumbnail((MAX_PX, MAX_PX), Image.LANCZOS)
        changed = True
    if changed:
        im.save(path, optimize=True)
    w, h = im.size
    a = im.getchannel("A").tobytes()
    density = sum(a) / (255 * len(a))
    info[path.stem] = {"ratio": w / h, "density": density}

median = statistics.median(v["density"] for v in info.values())
out = {}
for code, v in info.items():
    width = v["ratio"] ** (0.4 if v["ratio"] > 1 else 0.5)
    k = min(1.08, max(0.92, (median / v["density"]) ** 0.25))
    out[code] = [round(width * k, 3), round(width * k / v["ratio"], 3)]

(ROOT / "src" / "lib" / "logo-sizes.json").write_text(json.dumps(out, indent=1) + "\n")
for code, v in info.items():
    print(f"{code:5} ratio {v['ratio']:.2f} density {v['density']:.2f} -> {out[code]}")
