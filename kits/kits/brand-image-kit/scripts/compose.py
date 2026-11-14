"""Compose a brand cover (badge | divider | title lockup) and a square logo from two raw generated images.
All text and the logo are added here (IMAGE-METHOD rules 2-4). Needs Pillow (ask before installing).

python compose.py --dir <project>            # reads <project>/brand.json, gen/background.png, gen/icon.png
python compose.py --dir <project> --focus 0.7  # crop focus of the background (0 = left, 1 = right)
python compose.py --dir <project> --demo     # placeholder images: check the layout before generation
python compose.py --selftest
"""
import argparse
import json
import sys
import tempfile
import time
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont, ImageOps
except ImportError:  # never block the session: say what is missing
    print("compose.py needs Pillow (pip install pillow). Ask the owner before installing.")
    sys.exit(0)

STROKE = "#000000"


def font(cfg, size):
    try:
        return ImageFont.truetype(cfg["font"], size)
    except OSError:  # ponytail: missing font file falls back to Pillow's default, check the output
        return ImageFont.load_default(size)


def fit(cfg, text, max_w, size):
    while size > 10:
        f = font(cfg, size)
        if f.getbbox(text)[2] <= max_w:
            return f
        size -= 2
    return f


def fit_lines(cfg, lines, max_w, size):
    """Largest font where every line fits max_w."""
    return min((fit(cfg, l, max_w, size) for l in lines), key=lambda f: f.size)


def title(img, cfg, lines, x, y, max_w, size, depth):
    """Accent fill, black stroke, base-color 3D offset. Returns bottom y."""
    d = ImageDraw.Draw(img)
    f = fit_lines(cfg, lines, max_w, size)
    sw = max(2, f.size // 22)
    for line in lines:
        for k in range(depth, 0, -1):
            d.text((x + k, y + k), line, font=f, fill=cfg["base"], stroke_width=sw, stroke_fill=cfg["base"])
        d.text((x, y), line, font=f, fill=cfg["accent"], stroke_width=sw, stroke_fill=STROKE)
        y += int(f.size * 1.05)
    return y


def paste_logo(img, cfg, width, xy):
    logo = Image.open(cfg["logo_file"]).convert("RGBA")
    logo = logo.resize((width, round(logo.height * width / logo.width)), Image.LANCZOS)
    img.alpha_composite(logo, xy)
    return logo.size


def save(img, path, tries=5):
    """Editor previews lock open files on Windows (Errno 22): retry."""
    for i in range(tries):
        try:
            return img.save(path)
        except OSError:
            if i == tries - 1:
                raise
            time.sleep(0.5)


def to_base(icon, base, tol=40):
    """Generators never hit the exact hex: swap the icon's flat background (corner sample) for the base color."""
    icon = icon.convert("RGB")
    bg = icon.getpixel((5, 5))
    diff = Image.eval(
        Image.merge("RGB", [Image.eval(c, lambda v, b=b: abs(v - b)) for c, b in zip(icon.split(), bg)]).convert("L"),
        lambda v: min(255, v * 255 // tol),
    )
    out = Image.new("RGBA", icon.size, base)
    out.paste(icon, (0, 0), diff)
    return out


def badge(icon, cfg, box):
    """Rounded square turned by frame_angle (45 = diamond), base fill, icon inside, accent ring. Transparent outside."""
    k = box / 560  # radius/ring tuned at box=560
    ang = cfg.get("frame_angle", 45)

    def shape(**kw):
        m = Image.new("L", (box, box))
        ImageDraw.Draw(m).rounded_rectangle((0, 0, box - 1, box - 1), radius=int(60 * k), **kw)
        return m.rotate(ang, expand=True, resample=Image.BICUBIC)

    mask = shape(fill=255)
    m = mask.size[0]
    inner = Image.new("RGBA", (m, m), cfg["base"])
    s = int(m * 0.92) if ang else int(m * 0.85)  # shrink so the icon clears the frame corners
    inner.alpha_composite(to_base(icon, cfg["base"]).resize((s, s), Image.LANCZOS), ((m - s) // 2, (m - s) // 2))
    out = Image.new("RGBA", (m, m))
    out.paste(inner, (0, 0), mask)
    out.paste(Image.new("RGBA", (m, m), cfg["accent"]), (0, 0), shape(outline=255, width=max(4, int(22 * k))))
    return out


def cover(bg, icon, cfg, out):
    W, H = cfg["cover_size"]
    img = ImageOps.fit(bg.convert("RGB"), (W, H), Image.LANCZOS, centering=(cfg["focus"], 0.5)).convert("RGBA")
    shade = Image.new("L", (W, H))  # darken the title side so text reads on any photo
    d = ImageDraw.Draw(shade)
    for x in range(int(W * 0.6)):
        d.line((x, 0, x, H), fill=int(150 * (1 - x / (W * 0.6))))
    img = Image.composite(Image.new("RGBA", (W, H), (0, 0, 0, 255)), img, shade)
    # lockup: badge | divider | title, kept left of text_safe_right (IMAGE-METHOD rules 10-11)
    u = H / 1080
    b = badge(icon, cfg, int(315 * u))
    bx, by = int(80 * u), int(70 * u)
    img.alpha_composite(b, (bx, by))
    dx = bx + b.width + int(30 * u)
    ImageDraw.Draw(img).rectangle((dx, by + int(60 * u), dx + max(2, int(7 * u)), by + b.height - int(60 * u)), fill=cfg["accent"])
    lines = cfg["title"].split("|")
    lines = [w for l in lines for w in l.split()] if len(lines) < 3 else lines
    tx, right = dx + int(45 * u), int(W * cfg["text_safe_right"])
    f = fit_lines(cfg, lines, right - tx, int(220 * u))
    title(img, cfg, lines, tx, by + b.height // 2 - int(f.size * 1.05 * len(lines)) // 2, right - tx, int(220 * u), max(2, int(10 * u)))
    paste_logo(img, cfg, int(420 * u), (int(60 * u), H - int(180 * u)))
    rgb = img.convert("RGB")
    save(rgb, out / f"{cfg['slug']}_final-design_{W}x{H}.png")
    sw, sh = cfg["small_size"]
    save(rgb.resize((sw, sh), Image.LANCZOS), out / f"{cfg['slug']}_final-design_{sw}x{sh}.png")


def square_logo(icon, cfg, out, S=1080):
    img = Image.new("RGBA", (S, S), cfg["base"])
    b = badge(icon, cfg, 560)
    img.alpha_composite(b, ((S - b.width) // 2, 440 - b.height // 2))
    name = " ".join(cfg["title"].split("|"))
    x = (S - fit(cfg, name, S - 160, 120).getbbox(name)[2]) // 2
    bottom = title(img, cfg, [name], x, 860, S - 160, 120, 6)
    paste_logo(img, cfg, 300, ((S - 300) // 2, bottom + 10))
    save(img.convert("RGB"), out / f"{cfg['slug']}_logo_{S}.png")


def demo_images(cfg):
    bg = Image.linear_gradient("L").rotate(90).resize(tuple(cfg["cover_size"])).convert("RGB")
    ico = Image.new("RGB", (1024, 1024), "#7B7B79")  # deliberately off-base, like a real generator
    ImageDraw.Draw(ico).ellipse((300, 300, 724, 724), fill=cfg["accent"], outline="#2B2A29", width=20)
    return bg, ico


def run(project, focus=None, demo=False):
    cfg = json.loads((project / "brand.json").read_text(encoding="utf-8-sig"))  # utf-8-sig: Windows tools add a BOM
    if "{{" in json.dumps(cfg):
        sys.exit("brand.json still has unfilled placeholders: fill it first (START-HERE Phase 3).")
    if focus is not None:
        cfg["focus"] = focus
    if not Path(cfg["logo_file"]).is_absolute():
        cfg["logo_file"] = str(project / cfg["logo_file"])
    out = project / "out"
    out.mkdir(exist_ok=True)
    bg, ico = demo_images(cfg) if demo else (Image.open(project / "gen" / "background.png"), Image.open(project / "gen" / "icon.png"))
    cover(bg, ico, cfg, out)
    square_logo(ico, cfg, out)
    return sorted(p.name for p in out.glob("*.png"))


def selftest():
    with tempfile.TemporaryDirectory() as t:
        p = Path(t)
        logo = Image.new("RGBA", (300, 100), (255, 255, 255, 0))
        ImageDraw.Draw(logo).rectangle((0, 0, 299, 99), outline="white", width=6)
        logo.save(p / "logo.png")
        cfg = {"slug": "acme-widget", "title": "ACME|WIDGET CLUB", "font": "no-such-font.ttf",
               "accent": "#FFCC00", "base": "#555555", "logo_file": "logo.png", "frame_angle": 45,
               "cover_size": [960, 540], "small_size": [640, 360], "text_safe_right": 0.52, "focus": 0.6}
        (p / "brand.json").write_text(json.dumps(cfg), encoding="utf-8")
        names = run(p, demo=True)
        assert names == ["acme-widget_final-design_640x360.png", "acme-widget_final-design_960x540.png",
                         "acme-widget_logo_1080.png"], names
        assert Image.open(p / "out" / names[1]).size == (960, 540)
        assert to_base(Image.new("RGB", (20, 20), "#7B7B79"), "#555555").convert("RGB").getpixel((10, 10)) == (0x55,) * 3
        f = fit_lines(cfg, ["WIDE WIDE WIDE", "X"], 200, 120)
        assert f.getbbox("WIDE WIDE WIDE")[2] <= 200
        (p / "brand.json").write_text(json.dumps({**cfg, "slug": "{{SLUG}}"}), encoding="utf-8")
        try:
            run(p, demo=True)
            raise AssertionError("placeholders not refused")
        except SystemExit:
            pass
    print("selftest ok: 3 outputs, sizes, base-color swap, title fit, placeholder refusal")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", type=Path)
    ap.add_argument("--focus", type=float)
    ap.add_argument("--demo", action="store_true")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        selftest()
    elif a.dir:
        print("written:", *run(a.dir, a.focus, a.demo))
    else:
        ap.print_help()
