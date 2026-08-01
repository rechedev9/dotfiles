#!/usr/bin/env python3
"""Generate the multi-resolution .ico for the "Centro Operativo (Lenovo)" shortcut.

The artwork is laid out on a 256-unit design grid and rendered with 4x
supersampling, then downscaled per target size. Detail is dropped in tiers,
because the full composition turns to mud when Explorer shrinks it:

    >= 48px   chevron + caret + status dots
    24-32px   chevron + caret, chunkier (the dots blur into a smear)
    <= 16px   chevron only, very bold (the caret welds itself to the chevron)

Run:  python3 make-icon.py [outdir]
"""

import os
import struct
import sys
import zlib
from io import BytesIO

from PIL import Image, ImageDraw

GRID = 256          # design-space units
SS = 4              # supersampling factor

# Palette
BG_TOP = (24, 35, 71)        # navy, top-left
BG_BOTTOM = (10, 15, 32)     # near-black navy, bottom-right
BORDER = (46, 59, 99)
GLYPH = (74, 222, 128)       # terminal green
CURSOR = (251, 191, 36)      # amber, reads as a blinking caret
DOTS = (96, 165, 250)        # blue status dots

# Sizes Windows actually pulls from a .lnk icon.
SIZES = [256, 128, 64, 48, 32, 24, 16]
DROP_DOTS_BELOW = 48         # dots smear below this
DROP_CARET_BELOW = 24        # caret welds to the chevron below this


def tier(size):
    if size < DROP_CARET_BELOW:
        return "minimal"
    if size < DROP_DOTS_BELOW:
        return "compact"
    return "full"


def _lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def _diagonal_gradient(size):
    """Linear gradient along the top-left → bottom-right diagonal."""
    img = Image.new("RGB", (size, size))
    px = img.load()
    denom = 2 * (size - 1)
    for y in range(size):
        for x in range(size):
            px[x, y] = _lerp(BG_TOP, BG_BOTTOM, (x + y) / denom)
    return img


def _stroke_polyline(draw, points, width, color):
    """Polyline with round caps and joins (PIL has no round-cap option)."""
    draw.line(points, fill=color, width=width)
    r = width / 2
    for x, y in points:
        draw.ellipse((x - r, y - r, x + r, y + r), fill=color)


def render(size):
    """Render one frame at `size` px, with detail matched to the tier."""
    level = tier(size)
    S = size * SS
    k = S / GRID  # design units → supersampled pixels

    def u(*vals):
        return tuple(v * k for v in vals) if len(vals) > 1 else vals[0] * k

    # Tile silhouette, used as the alpha mask for the gradient.
    margin, radius = 10, 56
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        u(margin, margin, GRID - margin, GRID - margin), radius=u(radius), fill=255
    )

    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    img.paste(_diagonal_gradient(S).convert("RGBA"), (0, 0), mask)

    draw = ImageDraw.Draw(img)

    # Hairline border so the dark tile stays defined on a dark wallpaper.
    draw.rounded_rectangle(
        u(margin, margin, GRID - margin, GRID - margin),
        radius=u(radius), outline=BORDER, width=max(1, round(u(2))),
    )

    if level == "minimal":
        # Chevron alone, centred and heavy enough to survive 16px.
        chevron, stroke, bar = [(92, 72), (166, 128), (92, 184)], 34, None
    elif level == "compact":
        chevron, stroke, bar = [(78, 80), (138, 128), (78, 176)], 26, (152, 158, 200, 176)
    else:
        chevron, stroke, bar = [(86, 84), (136, 128), (86, 172)], 21, (150, 156, 200, 172)

    _stroke_polyline(draw, [(u(x), u(y)) for x, y in chevron], round(u(stroke)), GLYPH)
    if bar:
        draw.rounded_rectangle(u(*bar), radius=u(7), fill=CURSOR)

    if level == "full":
        # Three status dots: the "operations centre" tell. Descending opacity
        # reads as activity rather than as a loading spinner.
        overlay = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        od = ImageDraw.Draw(overlay)
        for i, alpha in enumerate((255, 170, 105)):
            cx, r = 100 + i * 28, 7
            od.ellipse(u(cx - r, 206 - r, cx + r, 206 + r), fill=DOTS + (alpha,))
        img = Image.alpha_composite(img, overlay)

    return img.resize((size, size), Image.LANCZOS)


# --- .ico container -------------------------------------------------------
# Windows reads PNG-compressed entries fine at 256px, but BMP entries remain
# the safest choice for the small sizes Explorer uses most.

def _png_bytes(img):
    buf = BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _bmp_bytes(img):
    """32-bit BMP entry: BITMAPINFOHEADER with doubled height, BGRA bottom-up,
    followed by a zeroed AND mask padded to 4-byte rows."""
    w, h = img.size
    header = struct.pack("<IiiHHIIiiII", 40, w, h * 2, 1, 32, 0, w * h * 4, 0, 0, 0, 0)
    px = img.load()
    rows = [
        b"".join(struct.pack("<4B", *px[x, y][2::-1], px[x, y][3]) for x in range(w))
        for y in range(h - 1, -1, -1)
    ]
    and_mask = b"\x00" * (((w + 31) // 32) * 4 * h)
    return header + b"".join(rows) + and_mask


def write_ico(frames, path):
    entries, blobs, offset = [], [], 6 + 16 * len(frames)
    for img in frames:
        size = img.size[0]
        blob = _png_bytes(img) if size >= 256 else _bmp_bytes(img)
        entries.append(
            struct.pack(
                "<BBBBHHII",
                0 if size >= 256 else size, 0 if size >= 256 else size,
                0, 0, 1, 32, len(blob), offset,
            )
        )
        blobs.append(blob)
        offset += len(blob)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<HHH", 0, 1, len(frames)))
        fh.write(b"".join(entries))
        fh.write(b"".join(blobs))


def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
    os.makedirs(outdir, exist_ok=True)

    frames = []
    for size in SIZES:
        img = render(size)
        img.save(os.path.join(outdir, f"preview-{size}.png"))
        frames.append(img)

    ico = os.path.join(outdir, "centro-operativo.ico")
    write_ico(frames, ico)
    print(f"{ico} ({os.path.getsize(ico)} bytes, {len(frames)} frames)")


if __name__ == "__main__":
    main()
