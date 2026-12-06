#!/usr/bin/env python3
"""Regenerate openhomepage raster (and pinned-tab) assets from images/logo.svg.

Requires rsvg-convert (librsvg) and Pillow with WebP support.
Run from the repository root:

    python3 scripts/render-logo-assets.py
"""

from __future__ import annotations

import io
import os
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
LOGO_SVG = ROOT / "images" / "logo.svg"
MARK_SVG = ROOT / "images" / "logo-mark.svg"
# ExtraLight wordmark; override with OPENHOMEPAGE_WORDMARK_FONT if needed.
_DEFAULT_FONT = Path(
    "/usr/share/fonts/truetype/sand-box/google/IBM Plex Sans/"
    "IBMPlexSans-VariableFont_wdth,wght.ttf"
)

WORDMARK = "openhomepage"
BANNER_SIZE = (2048, 512)
# Matches the upstream banner: dark ink for light pages, light ink for dark pages.
INK_DARK = (51, 51, 51, 255)
INK_LIGHT = (255, 255, 255, 255)
# Logo mark size and placement, close to the upstream 248px plate at x=127, y=111.
LOGO_PX = 248
LOGO_X = 100
LOGO_Y = 111
GAP = 72
WORDMARK_WEIGHT = 200  # ExtraLight
WORDMARK_WIDTH = 100
MAX_TEXT_RIGHT = 1960


def find_font() -> Path:
    env = os.environ.get("OPENHOMEPAGE_WORDMARK_FONT")
    if env:
        path = Path(env)
        if path.is_file():
            return path
        raise SystemExit(f"OPENHOMEPAGE_WORDMARK_FONT not found: {path}")
    if _DEFAULT_FONT.is_file():
        return _DEFAULT_FONT
    try:
        listed = subprocess.check_output(
            ["fc-match", "-f", "%{file}", "IBM Plex Sans"],
            text=True,
        ).strip()
        path = Path(listed)
        if path.is_file():
            return path
    except (OSError, subprocess.CalledProcessError):
        pass
    raise SystemExit(
        "IBM Plex Sans is required to render the wordmark. "
        "Install it or set OPENHOMEPAGE_WORDMARK_FONT to a .ttf path."
    )


def render_svg(svg: Path, width: int, height: int) -> Image.Image:
    data = subprocess.check_output(
        ["rsvg-convert", "-w", str(width), "-h", str(height), str(svg)],
    )
    return Image.open(io.BytesIO(data)).convert("RGBA")


def load_font(size: int, weight: int = WORDMARK_WEIGHT, width: int = WORDMARK_WIDTH) -> ImageFont.FreeTypeFont:
    font = ImageFont.truetype(str(find_font()), size)
    font.set_variation_by_axes([weight, width])
    return font


def fit_wordmark(max_width: int) -> tuple[ImageFont.FreeTypeFont, tuple[int, int, int, int]]:
    """Pick the largest ExtraLight size whose wordmark fits max_width."""
    lo, hi = 80, 420
    best = load_font(80)
    best_bbox = best.getbbox(WORDMARK)
    while lo <= hi:
        mid = (lo + hi) // 2
        font = load_font(mid)
        bbox = font.getbbox(WORDMARK)
        if bbox[2] - bbox[0] <= max_width:
            best, best_bbox = font, bbox
            lo = mid + 1
        else:
            hi = mid - 1
    return best, best_bbox


def make_banner(ink: tuple[int, int, int, int]) -> Image.Image:
    canvas = Image.new("RGBA", BANNER_SIZE, (255, 255, 255, 0))
    icon = render_svg(LOGO_SVG, LOGO_PX, LOGO_PX)
    canvas.paste(icon, (LOGO_X, LOGO_Y), icon)

    text_x = LOGO_X + LOGO_PX + GAP
    font, bbox = fit_wordmark(MAX_TEXT_RIGHT - text_x)
    # Align the typographic top (ascent) with the logo top, like the upstream banner.
    text_y = LOGO_Y - bbox[1]
    layer = Image.new("RGBA", BANNER_SIZE, (255, 255, 255, 0))
    draw = ImageDraw.Draw(layer)
    draw.text((text_x, text_y), WORDMARK, font=font, fill=ink)
    return Image.alpha_composite(canvas, layer)


def write_webp(png_path: Path, webp_path: Path) -> None:
    im = Image.open(png_path).convert("RGBA")
    im.save(webp_path, format="WEBP", lossless=True, quality=100, method=6)


def write_ico(dest: Path) -> None:
    # Pillow keeps all three sizes only when the largest frame is saved first.
    images = [render_svg(LOGO_SVG, size, size) for size in (48, 32, 16)]
    images[0].save(
        dest,
        format="ICO",
        sizes=[(48, 48), (32, 32), (16, 16)],
        append_images=images[1:],
    )


def write_wide_mstile(dest: Path) -> None:
    # Solid brand field with the house mark centered (no second squircle).
    canvas = Image.new("RGBA", (558, 270), (19, 78, 74, 255))  # #134E4A
    mark = render_svg(MARK_SVG, 220, 220)
    canvas.paste(mark, ((558 - 220) // 2, (270 - 220) // 2), mark)
    canvas.save(dest)


def write_safari_pinned_tab(dest: Path) -> None:
    # Monochrome silhouette of the house; roof meets the body so evenodd
    # window holes do not punch through an overlap.
    dest.write_text(
        """\
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <path fill="#000000" fill-rule="evenodd" d="
    M256 86 L446 232 H66 Z
    M144 232
    h224
    a22 22 0 0 1 22 22
    v192
    a22 22 0 0 1 -22 22
    h-224
    a22 22 0 0 1 -22 -22
    v-192
    a22 22 0 0 1 22 -22
    Z
    M162 258
    h76 a14 14 0 0 1 14 14
    v60 a14 14 0 0 1 -14 14
    h-76 a14 14 0 0 1 -14 -14
    v-60 a14 14 0 0 1 14 -14
    Z
    M274 258
    h76 a14 14 0 0 1 14 14
    v60 a14 14 0 0 1 -14 14
    h-76 a14 14 0 0 1 -14 -14
    v-60 a14 14 0 0 1 14 -14
    Z
    M162 356
    h76 a14 14 0 0 1 14 14
    v60 a14 14 0 0 1 -14 14
    h-76 a14 14 0 0 1 -14 -14
    v-60 a14 14 0 0 1 14 -14
    Z
    M274 356
    h76 a14 14 0 0 1 14 14
    v60 a14 14 0 0 1 -14 14
    h-76 a14 14 0 0 1 -14 -14
    v-60 a14 14 0 0 1 14 -14
    Z
  "/>
</svg>
""",
        encoding="utf-8",
    )


def save_preview(banner: Image.Image, background: tuple[int, int, int, int], dest: Path) -> None:
    bg = Image.new("RGBA", banner.size, background)
    Image.alpha_composite(bg, banner).save(dest)


def main() -> int:
    if not LOGO_SVG.is_file() or not MARK_SVG.is_file():
        print("missing images/logo.svg or images/logo-mark.svg", file=sys.stderr)
        return 1
    public = ROOT / "public"
    docs = ROOT / "docs" / "assets"
    images = ROOT / "images"
    public.mkdir(exist_ok=True)
    docs.mkdir(parents=True, exist_ok=True)

    sizes = {
        public / "favicon-16x16.png": (16, 16),
        public / "favicon-32x32.png": (32, 32),
        public / "apple-touch-icon.png": (180, 180),
        public / "android-chrome-192x192.png": (192, 192),
        public / "android-chrome-512x512.png": (512, 512),
        public / "mstile-70x70.png": (128, 128),
        public / "mstile-144x144.png": (144, 144),
        public / "mstile-150x150.png": (270, 270),
        public / "mstile-310x310.png": (558, 558),
    }
    for path, (w, h) in sizes.items():
        render_svg(LOGO_SVG, w, h).save(path)

    write_wide_mstile(public / "mstile-310x150.png")
    write_ico(public / "homepage.ico")
    shutil.copyfile(public / "homepage.ico", docs / "favicon.ico")

    squircle = render_svg(LOGO_SVG, 2048, 2048)
    squircle.save(docs / "light_squircle@2x.png")
    write_webp(docs / "light_squircle@2x.png", docs / "light_squircle@2x.webp")

    banner_dark = make_banner(INK_DARK)
    banner_light = make_banner(INK_LIGHT)
    for name, image in (
        ("banner_dark@2x.png", banner_dark),
        ("banner_light@2x.png", banner_light),
    ):
        png = images / name
        image.save(png)
        shutil.copyfile(png, docs / name)
        write_webp(png, docs / name.replace(".png", ".webp"))

    write_safari_pinned_tab(public / "safari-pinned-tab.svg")

    previews = Path("/workspace/ohp-logo-previews")
    previews.mkdir(parents=True, exist_ok=True)
    save_preview(banner_dark, (248, 250, 252, 255), previews / "banner_dark_preview.png")
    save_preview(banner_light, (15, 23, 42, 255), previews / "banner_light_preview.png")
    # Favicon set on a light board for Roland
    board = Image.new("RGBA", (640, 180), (248, 250, 252, 255))
    x = 24
    for size in (16, 32, 48, 64, 128):
        icon = render_svg(LOGO_SVG, size, size)
        board.paste(icon, (x, (180 - size) // 2), icon)
        x += size + 28
    board.save(previews / "favicon_set_preview.png")
    shutil.copyfile(public / "favicon-32x32.png", previews / "favicon-32x32.png")
    shutil.copyfile(public / "android-chrome-192x192.png", previews / "android-chrome-192x192.png")

    print("logo assets written")
    return 0


if __name__ == "__main__":
    sys.exit(main())
