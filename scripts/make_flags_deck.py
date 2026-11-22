#!/usr/bin/env python3
"""
Draw 60 national flags (simple stripe/cross/disc designs) as PNGs, ready for import_folder.py.

    python3 scripts/make_flags_deck.py media/flags
    python3 scripts/import_folder.py media/flags "Flags of the world" --parent Geography --question "Which country's flag is this?"

Images are generated locally (no downloads). Colors are close approximations of the official ones.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

W, H = 300, 200
C = {  # approximate official colors
    "red": "#CE1126", "white": "#FFFFFF", "blue": "#002395", "navy": "#00247D", "green": "#009246",
    "darkgreen": "#006A4E", "yellow": "#FCD116", "gold": "#FFCE00", "black": "#000000", "orange": "#FF883E",
    "lightblue": "#4AADD6", "sky": "#0072CE", "maroon": "#9E3039", "dred": "#DD0000", "rblue": "#002B7F",
    "armorange": "#F2A800", "armblue": "#0033A0", "luxblue": "#00A1DE", "bolgreen": "#007934", "mauyellow": "#FFD500",
    "botblue": "#75AADB", "senyellow": "#FDEF42", "vnred": "#DA251D", "somblue": "#4189DD", "jamgold": "#FED100",
    "aqua": "#00778B", "chblue": "#0039A6", "cuba": "#002A8F", "turred": "#E30A17", "kwgreen": "#007A3D",
}


def star(d, cx, cy, r, color, points=5, inner=0.382):
    """Regular star centred at (cx, cy) with outer radius r, one point up."""
    import math
    pts = []
    for i in range(points * 2):
        rad = r if i % 2 == 0 else r * inner
        a = -math.pi / 2 + i * math.pi / points
        pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    d.polygon(pts, fill=color)


def vertical(*colors):
    img = Image.new("RGB", (W, H)); d = ImageDraw.Draw(img); n = len(colors)
    for i, c in enumerate(colors):
        d.rectangle([i * W // n, 0, (i + 1) * W // n, H], fill=C[c])
    return img


def horizontal(*bands):
    """bands: color or (color, relative height)."""
    bands = [(b, 1) if isinstance(b, str) else b for b in bands]
    total = sum(h for _, h in bands); img = Image.new("RGB", (W, H)); d = ImageDraw.Draw(img); y = 0
    for c, h in bands:
        y2 = y + H * h / total
        d.rectangle([0, y, W, y2], fill=C[c]); y = y2
    return img


def nordic(field, cross, border=None):
    img = Image.new("RGB", (W, H), C[field]); d = ImageDraw.Draw(img)
    cx, t = int(W * 0.36), 28
    if border:
        d.rectangle([cx - t // 2 - 8, 0, cx + t // 2 + 8, H], fill=C[border])
        d.rectangle([0, H // 2 - t // 2 - 8, W, H // 2 + t // 2 + 8], fill=C[border])
    d.rectangle([cx - t // 2, 0, cx + t // 2, H], fill=C[cross])
    d.rectangle([0, H // 2 - t // 2, W, H // 2 + t // 2], fill=C[cross])
    return img


def disc(field, color, cx=W // 2, r=60, base=None):
    img = base or Image.new("RGB", (W, H), C[field]); d = ImageDraw.Draw(img)
    d.ellipse([cx - r, H // 2 - r, cx + r, H // 2 + r], fill=C[color])
    return img


def with_star(img, cx, cy, r, color):
    star(ImageDraw.Draw(img), cx, cy, r, C[color])
    return img


def botswana():
    img = Image.new("RGB", (W, H), C["botblue"]); d = ImageDraw.Draw(img)
    d.rectangle([0, H * 0.375, W, H * 0.625], fill=C["white"]); d.rectangle([0, H * 0.42, W, H * 0.58], fill=C["black"])
    return img


def georgia():
    img = Image.new("RGB", (W, H), C["white"]); d = ImageDraw.Draw(img); t = 30
    d.rectangle([W / 2 - t / 2, 0, W / 2 + t / 2, H], fill=C["red"]); d.rectangle([0, H / 2 - t / 2, W, H / 2 + t / 2], fill=C["red"])
    for cx, cy in [(W / 4, H / 4), (3 * W / 4, H / 4), (W / 4, 3 * H / 4), (3 * W / 4, 3 * H / 4)]:
        d.rectangle([cx - 4, cy - 16, cx + 4, cy + 16], fill=C["red"]); d.rectangle([cx - 16, cy - 4, cx + 16, cy + 4], fill=C["red"])
    return img


def panama():
    img = Image.new("RGB", (W, H), C["white"]); d = ImageDraw.Draw(img)
    d.rectangle([W / 2, 0, W, H / 2], fill=C["red"]); d.rectangle([0, H / 2, W / 2, H], fill=C["rblue"])
    star(d, W / 4, H / 4, 30, C["rblue"]); star(d, 3 * W / 4, 3 * H / 4, 30, C["red"])
    return img


def jamaica():
    img = Image.new("RGB", (W, H), C["bolgreen"]); d = ImageDraw.Draw(img)
    d.polygon([(0, 0), (W / 2, H / 2), (0, H)], fill=C["black"]); d.polygon([(W, 0), (W / 2, H / 2), (W, H)], fill=C["black"])
    d.line([(0, 0), (W, H)], fill=C["jamgold"], width=26); d.line([(0, H), (W, 0)], fill=C["jamgold"], width=26)
    return img


def kuwait():
    img = horizontal("kwgreen", "white", "red"); d = ImageDraw.Draw(img)
    d.polygon([(0, 0), (W * 0.25, H / 3), (W * 0.25, 2 * H / 3), (0, H)], fill=C["black"])
    return img


def uae():
    img = horizontal("kwgreen", "white", "black"); d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W * 0.25, H], fill=C["red"])
    return img


def turkey():
    img = Image.new("RGB", (W, H), C["turred"]); d = ImageDraw.Draw(img)
    d.ellipse([60, 50, 160, 150], fill=C["white"]); d.ellipse([85, 60, 165, 140], fill=C["turred"])
    star(d, 182, 100, 25, C["white"])
    return img


def chile():
    img = horizontal("white", "red"); d = ImageDraw.Draw(img)
    d.rectangle([0, 0, H / 2, H / 2], fill=C["chblue"]); star(d, H / 4, H / 4, 24, C["white"])
    return img


def bahamas():
    img = horizontal("aqua", "jamgold", "aqua"); d = ImageDraw.Draw(img)
    d.polygon([(0, 0), (W * 0.42, H / 2), (0, H)], fill=C["black"])
    return img


def cuba():
    img = horizontal("cuba", "white", "cuba", "white", "cuba"); d = ImageDraw.Draw(img)
    d.polygon([(0, 0), (W * 0.43, H / 2), (0, H)], fill=C["red"]); star(d, W * 0.15, H / 2, 26, C["white"])
    return img


def switzerland():
    img = Image.new("RGB", (H, H), C["red"]); d = ImageDraw.Draw(img); m, a, b = H // 2, 20, 62
    d.rectangle([m - a, m - b, m + a, m + b], fill=C["white"]); d.rectangle([m - b, m - a, m + b, m + a], fill=C["white"])
    return img


def greece():
    img = horizontal(*["sky", "white"] * 4, "sky"); d = ImageDraw.Draw(img); s = H * 5 / 9
    d.rectangle([0, 0, s, s], fill=C["sky"]); t = H / 9
    d.rectangle([s / 2 - t / 2, 0, s / 2 + t / 2, s], fill=C["white"]); d.rectangle([0, s / 2 - t / 2, s, s / 2 + t / 2], fill=C["white"])
    return img


def benin():
    img = horizontal("yellow", "red"); d = ImageDraw.Draw(img); d.rectangle([0, 0, W * 0.4, H], fill=C["green"])
    return img


def czechia():
    img = horizontal("white", "red"); d = ImageDraw.Draw(img); d.polygon([(0, 0), (W / 2, H / 2), (0, H)], fill=C["rblue"])
    return img


FLAGS = {
    "France": lambda: vertical("blue", "white", "red"),
    "Italy": lambda: vertical("green", "white", "red"),
    "Ireland": lambda: vertical("green", "white", "orange"),
    "Belgium": lambda: vertical("black", "gold", "red"),
    "Romania": lambda: vertical("rblue", "yellow", "red"),
    "Nigeria": lambda: vertical("green", "white", "green"),
    "Mali": lambda: vertical("green", "yellow", "red"),
    "Guinea": lambda: vertical("red", "yellow", "green"),
    "Peru": lambda: vertical("red", "white", "red"),
    "Ivory Coast (Côte d'Ivoire)": lambda: vertical("orange", "white", "green"),
    "Germany": lambda: horizontal("black", "dred", "gold"),
    "Netherlands": lambda: horizontal("red", "white", "blue"),
    "Russia": lambda: horizontal("white", "sky", "red"),
    "Hungary": lambda: horizontal("red", "white", "green"),
    "Bulgaria": lambda: horizontal("white", "green", "red"),
    "Austria": lambda: horizontal("red", "white", "red"),
    "Estonia": lambda: horizontal("sky", "black", "white"),
    "Lithuania": lambda: horizontal("yellow", "darkgreen", "red"),
    "Yemen": lambda: horizontal("red", "white", "black"),
    "Sierra Leone": lambda: horizontal("green", "white", "sky"),
    "Gabon": lambda: horizontal("green", "yellow", "sky"),
    "Colombia": lambda: horizontal(("yellow", 2), ("navy", 1), ("red", 1)),
    "Ukraine": lambda: horizontal("sky", "yellow"),
    "Poland": lambda: horizontal("white", "red"),
    "Indonesia": lambda: horizontal("red", "white"),
    "Latvia": lambda: horizontal(("maroon", 2), ("white", 1), ("maroon", 2)),
    "Denmark": lambda: nordic("red", "white"),
    "Sweden": lambda: nordic("sky", "yellow"),
    "Norway": lambda: nordic("red", "navy", border="white"),
    "Finland": lambda: nordic("white", "rblue"),
    "Iceland": lambda: nordic("rblue", "red", border="white"),
    "Japan": lambda: disc("white", "red"),
    "Bangladesh": lambda: disc("darkgreen", "red", cx=int(W * 0.45)),
    "Palau": lambda: disc("lightblue", "yellow", cx=int(W * 0.45)),
    "Laos": lambda: disc(None, "white", r=40, base=horizontal("red", ("navy", 2), "red")),
    "Switzerland": switzerland,
    "Greece": greece,
    "Thailand": lambda: horizontal("red", "white", ("navy", 2), "white", "red"),
    "Benin": benin,
    "Czechia (Czech Republic)": czechia,
    # second batch (20)
    "Luxembourg": lambda: horizontal("red", "white", "luxblue"),
    "Armenia": lambda: horizontal("red", "armblue", "armorange"),
    "Bolivia": lambda: horizontal("red", "yellow", "bolgreen"),
    "Mauritius": lambda: horizontal("red", "armblue", "mauyellow", "bolgreen"),
    "Botswana": botswana,
    "Senegal": lambda: with_star(vertical("bolgreen", "senyellow", "red"), W / 2, H / 2, 26, "bolgreen"),
    "Cameroon": lambda: with_star(vertical("bolgreen", "red", "senyellow"), W / 2, H / 2, 26, "senyellow"),
    "Vietnam": lambda: with_star(Image.new("RGB", (W, H), C["vnred"]), W / 2, H / 2, 60, "yellow"),
    "Somalia": lambda: with_star(Image.new("RGB", (W, H), C["somblue"]), W / 2, H / 2, 50, "white"),
    "Burkina Faso": lambda: with_star(horizontal("red", "bolgreen"), W / 2, H / 2, 36, "senyellow"),
    "Ghana": lambda: with_star(horizontal("red", "senyellow", "bolgreen"), W / 2, H / 2, 32, "black"),
    "Georgia": georgia,
    "Panama": panama,
    "Jamaica": jamaica,
    "Kuwait": kuwait,
    "United Arab Emirates (UAE)": uae,
    "Turkey (Türkiye)": turkey,
    "Chile": chile,
    "Bahamas": bahamas,
    "Cuba": cuba,
}


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "media/flags")
    for name, draw in FLAGS.items():
        folder = out / name
        folder.mkdir(parents=True, exist_ok=True)
        img = draw()
        ImageDraw.Draw(img).rectangle([0, 0, img.width - 1, img.height - 1], outline="#CCCCCC")  # edge for white flags
        img.save(folder / "flag.png")
    print(f"{len(FLAGS)} flags written to {out}/")


if __name__ == "__main__":
    main()
