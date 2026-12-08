#!/usr/bin/env python3
"""Generate branded ManimStage desktop application icons for Tauri v2.

Reproduces the lavender-wave ManimStage brand mark (matching frontend/index.html)
at high resolution with 4x supersampling and outputs all Tauri v2 icon assets:
  - desktop/src-tauri/icons/32x32.png
  - desktop/src-tauri/icons/128x128.png
  - desktop/src-tauri/icons/128x128@2x.png
  - desktop/src-tauri/icons/icon.png (512x512)
  - desktop/src-tauri/icons/icon.ico (multi-size Windows icon)
  - desktop/src-tauri/icons/icon.icns (multi-size macOS icon)
"""

from __future__ import annotations

import argparse
import io
import math
import struct
from pathlib import Path

from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT_DIR = REPO_ROOT / "desktop" / "src-tauri" / "icons"

# Brand palette from frontend/index.html lavender-wave favicon
GRADIENT_TOP_LEFT = (0x9C, 0x8D, 0xFF)   # #9C8DFF
GRADIENT_BOT_RIGHT = (0x6A, 0x57, 0xE6)  # #6A57E6
WAVE_COLOR = (0xFF, 0xFF, 0xFF, 0xFF)    # #FFFFFF
ACCENT_DOT = (0xFF, 0xD2, 0xB8, 0xFF)    # #FFD2B8


def _cubic_bezier(
    p0: tuple[float, float],
    p1: tuple[float, float],
    p2: tuple[float, float],
    p3: tuple[float, float],
    steps: int = 160,
) -> list[tuple[float, float]]:
    pts: list[tuple[float, float]] = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = (
            mt * mt * mt * p0[0]
            + 3 * mt * mt * t * p1[0]
            + 3 * mt * t * t * p2[0]
            + t * t * t * p3[0]
        )
        y = (
            mt * mt * mt * p0[1]
            + 3 * mt * mt * t * p1[1]
            + 3 * mt * t * t * p2[1]
            + t * t * t * p3[1]
        )
        pts.append((x, y))
    return pts


def _draw_thick_curve(
    draw: ImageDraw.ImageDraw,
    points: list[tuple[float, float]],
    radius: float,
    color: tuple[int, int, int, int],
) -> None:
    """Draw a smooth round-capped stroke along dense polyline points."""
    for x, y in points:
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)
    # Also draw connecting polygons between consecutive points so there are zero gaps
    for i in range(len(points) - 1):
        x0, y0 = points[i]
        x1, y1 = points[i + 1]
        dx = x1 - x0
        dy = y1 - y0
        length = math.hypot(dx, dy)
        if length < 1e-6:
            continue
        nx = -dy / length * radius
        ny = dx / length * radius
        draw.polygon(
            [
                (x0 + nx, y0 + ny),
                (x1 + nx, y1 + ny),
                (x1 - nx, y1 - ny),
                (x0 - nx, y0 - ny),
            ],
            fill=color,
        )


def render_master_icon(size: int = 1024) -> Image.Image:
    """Render the ManimStage lavender-wave icon at `size x size` RGBA."""
    # Supersample at 2x when rendering master (2048px -> 1024px) for razor-sharp edges
    ss = size * 2
    scale = ss / 32.0

    # 1. Diagonal linear gradient background (#9C8DFF -> #6A57E6)
    grad = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    px = grad.load()
    r0, g0, b0 = GRADIENT_TOP_LEFT
    r1, g1, b1 = GRADIENT_BOT_RIGHT
    inv_denom = 1.0 / (2.0 * (ss - 1))
    for y in range(ss):
        for x in range(ss):
            t = (x + y) * inv_denom
            px[x, y] = (
                int(r0 + (r1 - r0) * t + 0.5),
                int(g0 + (g1 - g0) * t + 0.5),
                int(b0 + (b1 - b0) * t + 0.5),
                255,
            )

    # 2. Rounded-square mask (viewBox 32x32, rx=10; inset slightly for clean AA margin)
    mask = Image.new("L", (ss, ss), 0)
    mask_draw = ImageDraw.Draw(mask)
    pad = 0.5 * scale
    radius = 9.5 * scale
    mask_draw.rounded_rectangle(
        (pad, pad, ss - 1 - pad, ss - 1 - pad),
        radius=radius,
        fill=255,
    )

    img = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)

    # Subtle inner top-left highlight for depth
    highlight = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    h_draw = ImageDraw.Draw(highlight)
    h_draw.rounded_rectangle(
        (pad + 1.0 * scale, pad + 1.0 * scale, ss - 1 - pad - 1.0 * scale, ss - 1 - pad - 1.0 * scale),
        radius=max(1.0, radius - 1.0 * scale),
        outline=(255, 255, 255, 36),
        width=max(2, int(round(0.45 * scale))),
    )
    img = Image.alpha_composite(img, highlight)

    # 3. White wave curve: M5 23 c4-11 8-16 11-16 s5 7 11 7
    # Segment 1: (5,23) -> cp1(9,12), cp2(13,7), p3(16,7)
    # Segment 2 (smooth 's'): cp1 = 2*(16,7) - (13,7) = (19,7), cp2 = (16+5, 7+7) = (21,14), p3 = (16+11, 7+7) = (27,14)
    overlay = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    seg1 = _cubic_bezier(
        (5.0 * scale, 23.0 * scale),
        (9.0 * scale, 12.0 * scale),
        (13.0 * scale, 7.0 * scale),
        (16.0 * scale, 7.0 * scale),
        steps=180,
    )
    seg2 = _cubic_bezier(
        (16.0 * scale, 7.0 * scale),
        (19.0 * scale, 7.0 * scale),
        (21.0 * scale, 14.0 * scale),
        (27.0 * scale, 14.0 * scale),
        steps=180,
    )
    wave_pts = seg1 + seg2[1:]

    # Soft drop shadow under wave for contrast at small sizes
    shadow_pts = [(x, y + 0.65 * scale) for (x, y) in wave_pts]
    _draw_thick_curve(draw, shadow_pts, radius=1.55 * scale, color=(48, 36, 138, 64))
    _draw_thick_curve(draw, wave_pts, radius=1.5 * scale, color=WAVE_COLOR)

    # 4. Peach accent dot at (16, 7), r=3
    cx, cy, cr = 16.0 * scale, 7.0 * scale, 3.05 * scale
    draw.ellipse(
        (cx - cr, cy - cr + 0.55 * scale, cx + cr, cy + cr + 0.55 * scale),
        fill=(48, 36, 138, 72),
    )
    draw.ellipse((cx - cr, cy - cr, cx + cr, cy + cr), fill=ACCENT_DOT)

    img = Image.alpha_composite(img, overlay)
    return img.resize((size, size), Image.Resampling.LANCZOS)


def _png_bytes(img: Image.Image, size: int) -> bytes:
    resized = img if img.size == (size, size) else img.resize((size, size), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    resized.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def write_icns(master: Image.Image, path: Path) -> None:
    """Write a valid Apple ICNS file containing PNG-encoded icon chunks."""
    # Standard macOS PNG-backed ICNS OSType chunks
    chunk_specs = [
        (b"icp4", 16),
        (b"icp5", 32),
        (b"icp6", 64),
        (b"ic07", 128),
        (b"ic08", 256),
        (b"ic09", 512),
        (b"ic10", 1024),
    ]
    chunks: list[bytes] = []
    for ostype, dim in chunk_specs:
        data = _png_bytes(master, dim)
        chunks.append(ostype + struct.pack(">I", len(data) + 8) + data)

    body = b"".join(chunks)
    header = b"icns" + struct.pack(">I", len(body) + 8)
    path.write_bytes(header + body)


def generate_icons(out_dir: Path) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    master = render_master_icon(1024)

    outputs: list[Path] = []

    png_targets = [
        ("32x32.png", 32),
        ("128x128.png", 128),
        ("128x128@2x.png", 256),
        ("icon.png", 512),
    ]
    for filename, dim in png_targets:
        target = out_dir / filename
        target.write_bytes(_png_bytes(master, dim))
        outputs.append(target)

    # Multi-size Windows ICO (embedded PNG frames for crisp scaling)
    ico_path = out_dir / "icon.ico"
    ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    master.save(ico_path, format="ICO", sizes=ico_sizes)
    outputs.append(ico_path)

    # Multi-size macOS ICNS
    icns_path = out_dir / "icon.icns"
    write_icns(master, icns_path)
    outputs.append(icns_path)

    return outputs


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate ManimStage Tauri v2 desktop icons.")
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=DEFAULT_OUT_DIR,
        help=f"Output icons directory (default: {DEFAULT_OUT_DIR})",
    )
    args = parser.parse_args()
    written = generate_icons(args.out_dir)
    for path in written:
        print(f"Generated {path} ({path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
