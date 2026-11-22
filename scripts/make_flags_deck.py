#!/usr/bin/env python3
"""
Draw 40 national flags (simple stripe/cross/disc designs) as PNGs, ready for import_folder.py.

    python3 scripts/make_flags_deck.py media/flags
    python3 scripts/import_folder.py media/flags "Flags of the world" --question "Which country's flag is this?"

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
}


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
