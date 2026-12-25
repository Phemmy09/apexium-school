import math
import os
import random
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import Callable, List, Tuple

from PIL import Image, ImageDraw, ImageFont

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
W, H = 1920, 1080
FPS = 30
ROOT = Path(__file__).resolve().parent.parent
BRAND_DIR = ROOT / "public" / "brand"
OUT_DIR = ROOT / "marketing-videos"
PREVIEW_DIR = OUT_DIR / "previews"
FFMPEG = shutil.which("ffmpeg") or r"C:\Users\USER\AppData\Local\Programs\bin\ffmpeg.exe"

# Heritage Palette
NAVY_DARK = (11, 20, 34)
NAVY = (19, 34, 56)
NAVY_LIGHT = (31, 52, 84)
CLARET = (158, 42, 75)
BRASS = (196, 165, 106)
BRASS_LIGHT = (230, 214, 184)
WHITE = (255, 255, 255)
MUTED = (206, 213, 224)
DIM = (152, 163, 178)
EMERALD = (52, 168, 122)

# Fonts
FONT_SERIF_REG = r"C:\Windows\Fonts\GARA.TTF"
FONT_SERIF_ITALIC = r"C:\Windows\Fonts\GARAIT.TTF"
FONT_SERIF_BOLD = r"C:\Windows\Fonts\GARABD.TTF"
FONT_SANS_REG = r"C:\Windows\Fonts\segoeui.ttf"
FONT_SANS_BOLD = r"C:\Windows\Fonts\segoeuib.ttf"


def load_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


F_EYEBROW = load_font(FONT_SANS_BOLD, 19)
F_HEAD_XL = load_font(FONT_SERIF_REG, 84)
F_HEAD_LG = load_font(FONT_SERIF_REG, 68)
F_HEAD_MD = load_font(FONT_SERIF_REG, 50)
F_ITALIC_LG = load_font(FONT_SERIF_ITALIC, 38)
F_ITALIC_MD = load_font(FONT_SERIF_ITALIC, 30)
F_BODY = load_font(FONT_SANS_REG, 26)
F_SMALL = load_font(FONT_SANS_REG, 21)
F_LABEL = load_font(FONT_SANS_BOLD, 16)
F_MONO_LG = load_font(FONT_SERIF_REG, 112)
F_CREST_A = load_font(FONT_SERIF_REG, 116)
F_WORDMARK = load_font(FONT_SERIF_REG, 92)
F_URL = load_font(FONT_SANS_BOLD, 24)
F_STAT = load_font(FONT_SERIF_REG, 66)


# ---------------------------------------------------------------------------
# Easing & Text Helpers
# ---------------------------------------------------------------------------
def clamp(x: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, x))


def ease_out_cubic(t: float) -> float:
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 3


def ease_in_out_quad(t: float) -> float:
    t = clamp(t)
    return 2 * t * t if t < 0.5 else 1 - (-2 * t + 2) ** 2 / 2


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int) -> List[str]:
    words = text.split()
    lines: List[str] = []
    cur = ""
    for w in words:
        trial = f"{cur} {w}".strip()
        if draw.textlength(trial, font=font) <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_tracked_text(
    draw: ImageDraw.ImageDraw,
    xy: Tuple[float, float],
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: Tuple[int, int, int, int],
    tracking: float = 4.0,
    align: str = "left",
) -> None:
    if tracking <= 0:
        if align == "center":
            w = draw.textlength(text, font=font)
            draw.text((xy[0] - w / 2, xy[1]), text, font=font, fill=fill)
        elif align == "right":
            w = draw.textlength(text, font=font)
            draw.text((xy[0] - w, xy[1]), text, font=font, fill=fill)
        else:
            draw.text(xy, text, font=font, fill=fill)
        return

    chars = list(text)
    widths = [draw.textlength(c, font=font) for c in chars]
    total_w = sum(widths) + tracking * max(0, len(chars) - 1)
    if align == "center":
        cx = xy[0] - total_w / 2
    elif align == "right":
        cx = xy[0] - total_w
    else:
        cx = xy[0]
    cy = xy[1]
    for c, cw in zip(chars, widths):
        draw.text((cx, cy), c, font=font, fill=fill)
        cx += cw + tracking


# ---------------------------------------------------------------------------
# Background & Atmosphere Helpers
# ---------------------------------------------------------------------------
def load_cover_photo(filename: str) -> Image.Image:
    src = Image.open(BRAND_DIR / filename).convert("RGB")
    target_ratio = (W * 1.18) / (H * 1.18)
    tw, th = int(W * 1.18), int(H * 1.18)
    sw, sh = src.size
    if sw / sh > target_ratio:
        new_h = sh
        new_w = int(sh * target_ratio)
        left = (sw - new_w) // 2
        src = src.crop((left, 0, left + new_w, new_h))
    else:
        new_w = sw
        new_h = int(sw / target_ratio)
        top = max(0, (sh - new_h) // 3)
        src = src.crop((0, top, new_w, top + new_h))
    return src.resize((tw, th), Image.Resampling.LANCZOS)


def ken_burns(photo: Image.Image, p: float, direction: str = "in_right") -> Image.Image:
    pw, ph = photo.size
    t = ease_in_out_quad(p)
    if direction == "in_right":
        scale = 1.0 - 0.10 * t
        crop_w, crop_h = int(pw * scale), int(ph * scale)
        x = int((pw - crop_w) * (0.2 + 0.55 * t))
        y = int((ph - crop_h) * (0.35 + 0.15 * t))
    elif direction == "out_left":
        scale = 0.88 + 0.10 * t
        crop_w, crop_h = int(pw * scale), int(ph * scale)
        x = int((pw - crop_w) * (0.75 - 0.5 * t))
        y = int((ph - crop_h) * (0.45 - 0.12 * t))
    else:
        scale = 0.96 - 0.08 * t
        crop_w, crop_h = int(pw * scale), int(ph * scale)
        x = int((pw - crop_w) * 0.5)
        y = int((ph - crop_h) * (0.45 - 0.18 * t))
    crop = photo.crop((max(0, x), max(0, y), min(pw, x + crop_w), min(ph, y + crop_h)))
    return crop.resize((W, H), Image.Resampling.BILINEAR)


def make_vignette_overlay(style: str = "left") -> Image.Image:
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = ov.load()
    if style == "center":
        for y in range(0, H, 2):
            ny = (y / H - 0.5) * 2.0
            for x in range(0, W, 4):
                nx = (x / W - 0.5) * 2.0
                dist = math.sqrt(nx * nx * 0.75 + ny * ny)
                alpha = int(clamp(165 + dist * 68, 150, 240))
                col = (13, 24, 41, alpha)
                for dy in (0, 1):
                    for dx in (0, 1, 2, 3):
                        if x + dx < W and y + dy < H:
                            px[x + dx, y + dy] = col
    else:
        for x in range(W):
            t = x / W
            alpha = int(clamp(232 - 110 * (t ** 1.25), 115, 236))
            col = (13, 24, 41, alpha)
            for y in range(H):
                px[x, y] = col
    return ov


OVERLAY_LEFT = make_vignette_overlay("left")
OVERLAY_CENTER = make_vignette_overlay("center")


def generate_particles(seed: int, count: int = 28) -> List[Tuple[float, float, float, float, float]]:
    rng = random.Random(seed)
    return [
        (rng.uniform(0, W), rng.uniform(0, H), rng.uniform(1.6, 4.4), rng.uniform(12, 34), rng.uniform(0.18, 0.52))
        for _ in range(count)
    ]


def draw_particles(draw: ImageDraw.ImageDraw, particles: List[Tuple[float, float, float, float, float]], t_abs: float) -> None:
    for px0, py0, rad, speed, base_a in particles:
        y = (py0 - t_abs * speed) % (H + 40) - 20
        x = px0 + math.sin(t_abs * 0.7 + py0 * 0.01) * 18
        twinkle = 0.65 + 0.35 * math.sin(t_abs * 1.9 + px0 * 0.03)
        alpha = int(255 * base_a * twinkle)
        draw.ellipse((x - rad, y - rad, x + rad, y + rad), fill=(230, 214, 184, alpha))


def draw_corner_frames(draw: ImageDraw.ImageDraw, alpha: float = 0.42) -> None:
    a = int(255 * clamp(alpha))
    col = (*BRASS, a)
    pad = 44
    ln = 38
    # Top-left
    draw.line((pad, pad, pad + ln, pad), fill=col, width=2)
    draw.line((pad, pad, pad, pad + ln), fill=col, width=2)
    # Top-right
    draw.line((W - pad - ln, pad, W - pad, pad), fill=col, width=2)
    draw.line((W - pad, pad, W - pad, pad + ln), fill=col, width=2)
    # Bottom-left
    draw.line((pad, H - pad, pad + ln, H - pad), fill=col, width=2)
    draw.line((pad, H - pad - ln, pad, H - pad), fill=col, width=2)
    # Bottom-right
    draw.line((W - pad - ln, H - pad, W - pad, H - pad), fill=col, width=2)
    draw.line((W - pad, H - pad - ln, W - pad, H - pad), fill=col, width=2)


def draw_crest(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: float, progress: float, alpha: float = 1.0) -> None:
    pts = [
        (cx, cy - size * 0.56),
        (cx + size * 0.44, cy - size * 0.39),
        (cx + size * 0.44, cy + size * 0.03),
        (cx + size * 0.30, cy + size * 0.32),
        (cx, cy + size * 0.52),
        (cx - size * 0.30, cy + size * 0.32),
        (cx - size * 0.44, cy + size * 0.03),
        (cx - size * 0.44, cy - size * 0.39),
        (cx, cy - size * 0.56),
    ]
    a_fill = int(225 * clamp(alpha) * ease_out_cubic(progress * 1.4))
    draw.polygon(pts[:-1], fill=(14, 26, 43, a_fill))

    # Progressive stroke along shield perimeter
    total_segs = len(pts) - 1
    draw_segs = clamp(progress) * total_segs
    a_stroke = int(255 * clamp(alpha))
    for i in range(total_segs):
        frac = clamp(draw_segs - i)
        if frac <= 0:
            break
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        draw.line((x0, y0, x0 + (x1 - x0) * frac, y0 + (y1 - y0) * frac), fill=(*BRASS, a_stroke), width=4)

    # Inner shield hairline
    if progress > 0.3:
        ip = ease_out_cubic((progress - 0.3) / 0.7)
        s2 = size * 0.86
        ipts = [
            (cx, cy - s2 * 0.56),
            (cx + s2 * 0.44, cy - s2 * 0.39),
            (cx + s2 * 0.44, cy + s2 * 0.03),
            (cx + s2 * 0.30, cy + s2 * 0.32),
            (cx, cy + s2 * 0.52),
            (cx - s2 * 0.30, cy + s2 * 0.32),
            (cx - s2 * 0.44, cy + s2 * 0.03),
            (cx - s2 * 0.44, cy - s2 * 0.39),
        ]
        draw.polygon(ipts, outline=(*BRASS, int(115 * ip * clamp(alpha))), width=2)

    # Serif "A" monogram
    if progress > 0.38:
        mp = ease_out_cubic((progress - 0.38) / 0.62)
        dy = (1.0 - mp) * 16
        f = load_font(FONT_SERIF_REG, int(size * 0.62))
        aw = draw.textlength("A", font=f)
        draw.text((cx - aw / 2, cy - size * 0.39 + dy), "A", font=f, fill=(*BRASS_LIGHT, int(255 * mp * clamp(alpha))))


def draw_brand_bug(draw: ImageDraw.ImageDraw, alpha: float = 0.88) -> None:
    a = int(255 * clamp(alpha))
    draw_tracked_text(draw, (86, 62), "APEXIUM", F_EYEBROW, (*WHITE, a), tracking=6.0)
    draw_tracked_text(draw, (254, 64), "FOR SCHOOLS", F_LABEL, (*BRASS_LIGHT, int(a * 0.78)), tracking=3.5)


def draw_bottom_progress(draw: ImageDraw.ImageDraw, progress: float) -> None:
    y = H - 6
    draw.rectangle((0, y, W, H), fill=(255, 255, 255, 26))
    draw.rectangle((0, y, int(W * clamp(progress)), H), fill=(*BRASS, 220))


# ---------------------------------------------------------------------------
# Custom Animated Visual Panels (Right Side of Turning-Point Scenes)
# ---------------------------------------------------------------------------
def graphic_admissions_browser(draw: ImageDraw.ImageDraw, t: float) -> None:
    p = ease_out_cubic(t / 0.9)
    dy = int((1 - p) * 34)
    x0, y0, x1, y1 = 1090, 230 + dy, 1790, 815 + dy
    draw.rectangle((x0, y0, x1, y1), fill=(255, 255, 255, int(248 * p)), outline=(*BRASS, int(200 * p)), width=2)
    # Navy browser bar
    draw.rectangle((x0, y0, x1, y0 + 54), fill=(*NAVY, int(255 * p)))
    draw_tracked_text(draw, (x0 + 28, y0 + 18), "SCHOOL.APEXIUM.COM.NG/ADMISSIONS", F_LABEL, (*BRASS_LIGHT, int(230 * p)), tracking=2.0)
    # Inner content
    draw.rectangle((x0 + 36, y0 + 84, x0 + 120, y0 + 86), fill=(*CLARET, int(255 * p)))
    draw.text((x0 + 36, y0 + 102), "Online Admission Confirmed", font=load_font(FONT_SERIF_REG, 40), fill=(*NAVY, int(255 * p)))
    draw.text((x0 + 36, y0 + 158), "Instant reference issued to parent email", font=F_SMALL, fill=(85, 98, 114, int(255 * p)))

    # Animated reference box
    p2 = ease_out_cubic((t - 0.35) / 0.7)
    if p2 > 0:
        bx0, by0, bx1, by1 = x0 + 36, y0 + 216, x1 - 36, y0 + 340
        draw.rectangle((bx0, by0, bx1, by1), fill=(246, 244, 239, int(255 * p2)), outline=(215, 208, 194, int(255 * p2)), width=2)
        draw_tracked_text(draw, (bx0 + 28, by0 + 24), "REFERENCE NUMBER", F_LABEL, (122, 131, 144, int(255 * p2)), tracking=2.5)
        draw.text((bx0 + 28, by0 + 54), "APP-2027-8492A", font=load_font(FONT_SERIF_BOLD, 42), fill=(*NAVY, int(255 * p2)))
        draw.rectangle((bx1 - 166, by0 + 44, bx1 - 24, by0 + 86), fill=(*EMERALD, int(255 * p2)))
        draw_tracked_text(draw, (bx1 - 95, by0 + 56), "RECEIVED", F_LABEL, (*WHITE, int(255 * p2)), tracking=1.6, align="center")

    # Timeline rows
    rows = [
        ("Application & Documents", "Complete", 0.55),
        ("Campus Tour Scheduled", "Thu, 10:00 AM", 0.85),
        ("Official Offer Letter", "Ready to Print", 1.15),
    ]
    ry = y0 + 380
    for label, val, delay in rows:
        pr = ease_out_cubic((t - delay) / 0.55)
        if pr <= 0:
            continue
        draw.line((x0 + 36, ry, x1 - 36, ry), fill=(221, 215, 204, int(255 * pr)), width=1)
        draw.text((x0 + 36, ry + 16), label, font=F_SMALL, fill=(*NAVY, int(255 * pr)))
        w_val = draw.textlength(val, font=F_LABEL)
        draw.text((x1 - 36 - w_val, ry + 19), val.upper(), font=F_LABEL, fill=(*CLARET, int(255 * pr)))
        ry += 62


def graphic_bursary_ring(draw: ImageDraw.ImageDraw, t: float) -> None:
    p = ease_out_cubic(t / 1.4)
    cx, cy = 1420, 420
    r = 168
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 255, 255, 45), width=22)
    pct = 0.96 * p
    sweep = pct * 360.0
    draw.arc((cx - r, cy - r, cx + r, cy + r), start=-90, end=-90 + sweep, fill=(*BRASS, 255), width=22)
    num_str = f"{int(round(pct * 100))}%"
    nw = draw.textlength(num_str, font=F_MONO_LG)
    draw.text((cx - nw / 2, cy - 72), num_str, font=F_MONO_LG, fill=(*WHITE, 255))
    draw_tracked_text(draw, (cx, cy + 54), "FEES RECONCILED", F_LABEL, (*BRASS_LIGHT, 230), tracking=3.0, align="center")

    # Stamped receipt card underneath
    pr = ease_out_cubic((t - 0.55) / 0.8)
    if pr > 0:
        dy = int((1 - pr) * 30)
        x0, y0, x1, y1 = 1135, 650 + dy, 1705, 845 + dy
        draw.rectangle((x0, y0, x1, y1), fill=(255, 255, 255, int(248 * pr)), outline=(*BRASS, int(220 * pr)), width=2)
        draw.rectangle((x0, y0, x0 + 8, y1), fill=(*EMERALD, int(255 * pr)))
        draw_tracked_text(draw, (x0 + 34, y0 + 28), "OFFICIAL RECEIPT  ·  INSTANTLY ISSUED", F_LABEL, (100, 110, 125, int(255 * pr)), tracking=1.8)
        draw.text((x0 + 34, y0 + 66), "Termly Tuition — Settled", font=load_font(FONT_SERIF_BOLD, 34), fill=(*NAVY, int(255 * pr)))
        draw.text((x0 + 34, y0 + 122), "Auto-matched via Dedicated Virtual Account", font=F_SMALL, fill=(85, 98, 114, int(255 * pr)))
        draw.rectangle((x1 - 150, y0 + 68, x1 - 28, y0 + 114), outline=(*EMERALD, int(255 * pr)), width=3)
        draw_tracked_text(draw, (x1 - 89, y0 + 82), "PAID", F_LABEL, (*EMERALD, int(255 * pr)), tracking=3.0, align="center")


def graphic_report_sheet(draw: ImageDraw.ImageDraw, t: float) -> None:
    p = ease_out_cubic(t / 0.85)
    dy = int((1 - p) * 32)
    x0, y0, x1, y1 = 1090, 215 + dy, 1790, 825 + dy
    draw.rectangle((x0, y0, x1, y1), fill=(255, 255, 255, int(248 * p)), outline=(*BRASS, int(200 * p)), width=2)
    draw.rectangle((x0, y0, x1, y0 + 78), fill=(*NAVY, int(255 * p)))
    draw_tracked_text(draw, (x0 + 32, y0 + 18), "END OF TERM ACADEMIC REPORT", F_LABEL, (*BRASS_LIGHT, int(235 * p)), tracking=2.5)
    draw.text((x0 + 32, y0 + 40), "Verified Class Broadsheet & Commentary", font=F_SMALL, fill=(*WHITE, int(225 * p)))

    subjects = [
        ("Mathematics", 94, "A1"),
        ("English Language", 88, "A1"),
        ("Basic Science", 91, "A1"),
        ("Civic Studies", 86, "A1"),
        ("Digital Technology", 95, "A1"),
    ]
    ry = y0 + 116
    bar_max = 360
    for idx, (subj, score, grade) in enumerate(subjects):
        ps = ease_out_cubic((t - 0.25 - idx * 0.14) / 0.7)
        if ps <= 0:
            continue
        draw.text((x0 + 36, ry), subj, font=F_SMALL, fill=(*NAVY, int(255 * ps)))
        bx = x0 + 250
        draw.rectangle((bx, ry + 8, bx + bar_max, ry + 22), fill=(232, 227, 217, int(255 * ps)))
        fill_col = CLARET if idx % 2 == 1 else NAVY
        draw.rectangle((bx, ry + 8, bx + int(bar_max * (score / 100.0) * ps), ry + 22), fill=(*fill_col, int(255 * ps)))
        draw.text((bx + bar_max + 20, ry), f"{int(round(score * ps))}%  {grade}", font=F_LABEL, fill=(*NAVY, int(255 * ps)))
        ry += 68

    pf = ease_out_cubic((t - 1.1) / 0.7)
    if pf > 0:
        draw.line((x0 + 36, y1 - 122, x1 - 36, y1 - 122), fill=(221, 215, 204, int(255 * pf)), width=2)
        draw.text((x0 + 36, y1 - 98), "Term Average: 90.8%", font=load_font(FONT_SERIF_BOLD, 34), fill=(*NAVY, int(255 * pf)))
        draw.text((x0 + 36, y1 - 52), "Psychomotor & Character Ratings Attached", font=F_SMALL, fill=(100, 110, 125, int(255 * pf)))
        draw_crest(draw, x1 - 88, y1 - 66, 62, pf, alpha=pf)


def graphic_gate_radar(draw: ImageDraw.ImageDraw, t: float) -> None:
    cx, cy = 1425, 425
    # Concentric geofence radar rings
    for idx, base_r in enumerate((95, 155, 215)):
        pulse = (t * 0.65 + idx * 0.33) % 1.0
        r = base_r + pulse * 18
        alpha = int(clamp(120 - idx * 32 - pulse * 40, 20, 130))
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(*BRASS, alpha), width=2)

    # Center shield badge
    draw.ellipse((cx - 72, cy - 72, cx + 72, cy + 72), fill=(*NAVY, 240), outline=(*BRASS, 255), width=4)
    draw_tracked_text(draw, (cx, cy - 26), "45s", load_font(FONT_SERIF_BOLD, 42), (*BRASS_LIGHT, 255), tracking=1.0, align="center")
    draw_tracked_text(draw, (cx, cy + 20), "LIVE QR", F_LABEL, (*WHITE, 230), tracking=2.0, align="center")

    # Rotating scan arc
    angle = (t * 145) % 360
    draw.arc((cx - 125, cy - 125, cx + 125, cy + 125), start=angle, end=angle + 70, fill=(*EMERALD, 230), width=5)

    # Parent arrival notification card
    pa = ease_out_cubic((t - 0.45) / 0.8)
    if pa > 0:
        dy = int((1 - pa) * 28)
        x0, y0, x1, y1 = 1120, 665 + dy, 1730, 845 + dy
        draw.rectangle((x0, y0, x1, y1), fill=(255, 255, 255, int(248 * pa)), outline=(*BRASS, int(220 * pa)), width=2)
        draw.rectangle((x0, y0, x0 + 8, y1), fill=(*EMERALD, int(255 * pa)))
        draw_tracked_text(draw, (x0 + 34, y0 + 28), "PARENT ARRIVAL ALERT  ·  07:42 AM", F_LABEL, (*EMERALD, int(255 * pa)), tracking=2.0)
        draw.text((x0 + 34, y0 + 64), "Safe Campus Check-In Verified", font=load_font(FONT_SERIF_BOLD, 34), fill=(*NAVY, int(255 * pa)))
        draw.text((x0 + 34, y0 + 118), "GPS Campus Lock  ·  6-Digit Pick-Up PIN Active", font=F_SMALL, fill=(85, 98, 114, int(255 * pa)))


def graphic_command_hub(draw: ImageDraw.ImageDraw, t: float) -> None:
    cx, cy = 1435, 515
    p = ease_out_cubic(t / 0.9)
    nodes = [
        ("Website", 0, -210),
        ("Admissions", 230, -68),
        ("Examinations", 150, 195),
        ("Attendance", -150, 195),
        ("Bursary", -230, -68),
    ]
    # Connecting lines
    for label, ox, oy in nodes:
        draw.line((cx, cy, cx + ox * p, cy + oy * p), fill=(*BRASS, int(145 * p)), width=2)

    # Central crest
    draw_crest(draw, cx, cy, 150, clamp(t / 1.1), alpha=p)

    # Satellite pillar labels
    for idx, (label, ox, oy) in enumerate(nodes):
        pn = ease_out_cubic((t - 0.25 - idx * 0.14) / 0.6)
        if pn <= 0:
            continue
        nx, ny = cx + ox * p, cy + oy * p
        bw, bh = 186, 56
        draw.rectangle((nx - bw / 2, ny - bh / 2, nx + bw / 2, ny + bh / 2), fill=(*NAVY, int(245 * pn)), outline=(*BRASS, int(235 * pn)), width=2)
        draw_tracked_text(draw, (nx, ny - 10), label.upper(), F_LABEL, (*WHITE, int(255 * pn)), tracking=2.2, align="center")


# ---------------------------------------------------------------------------
# Film Definitions (Storytelling, Pain Points & Sales Psychology)
# ---------------------------------------------------------------------------
FILMS = [
    {
        "slug": "01-the-silent-admissions-test",
        "title": "The Silent Admissions Test",
        "photo_a": "hero-campus.jpg",
        "photo_b": "pillar-website.jpg",
        "accent_graphic": graphic_admissions_browser,
        "scenes": [
            (0.0, 5.2, "hook", "PROSPECTIVE PARENTS", "Before a parent visits your gate,\nthey judge your school on a screen.", "First impressions are decided in seconds."),
            (5.2, 10.6, "pain", "THE HIDDEN COST", "Broken links and paper forms\nsilently turn away discerning families.", "Your finest academic work deserves a home worthy of your name."),
            (10.6, 17.5, "graphic", "APEXIUM FOR SCHOOLS", "An editorial website &\nonline admissions desk.", "Built with restraint. Tailored exclusively to your school identity."),
            (17.5, 22.0, "proof", "EFFORTLESS ENROLMENT", "Instant reference emails.\nScheduled tours. Formal offer letters.", "Turn curiosity into confident admissions — automatically."),
            (22.0, 26.5, "cta", "BEGIN WITH CLARITY", "APEXIUM", "90 Days Complimentary  ·  school.apexium.com.ng"),
        ],
    },
    {
        "slug": "02-bursary-without-awkwardness",
        "title": "Bursary Without Awkwardness",
        "photo_a": "pillar-admissions.jpg",
        "photo_b": "hero-campus.jpg",
        "accent_graphic": graphic_bursary_ring,
        "scenes": [
            (0.0, 5.2, "hook", "MIDNIGHT BEFORE RESUMPTION", "Still matching blurry transfer\nscreenshots on WhatsApp?", "Unreconciled tuition costs schools more than lost hours."),
            (5.2, 10.6, "pain", "CASH FLOW & DIGNITY", "Awkward phone calls strain\nthe relationship you built with parents.", "Clarity restores both revenue and mutual respect."),
            (10.6, 17.5, "graphic", "FINANCIAL ORDER", "Every payment reconciled.\nEvery receipt stamped instantly.", "Dedicated accounts, automated reminders, and calm oversight."),
            (17.5, 22.0, "proof", "COMPLETE LEDGER", "Invoices. Expenses.\nRequisitions & Stock Control.", "One transparent bursary desk built for school proprietors."),
            (22.0, 26.5, "cta", "PROTECT YOUR CASH FLOW", "APEXIUM", "90 Days Complimentary  ·  school.apexium.com.ng"),
        ],
    },
    {
        "slug": "03-result-night-reimagined",
        "title": "Result Night, Reimagined",
        "photo_a": "pillar-academics.jpg",
        "photo_b": "pillar-future.jpg",
        "accent_graphic": graphic_report_sheet,
        "scenes": [
            (0.0, 5.2, "hook", "END OF TERM", "Closing a term should never\nfeel like an emergency.", "Yet exhausted teachers still stay up totalling columns by hand."),
            (5.2, 10.6, "pain", "PROTECTING TRUST", "One arithmetic mistake can undo\na whole term of excellent teaching.", "Your families expect accuracy, authority, and polish."),
            (10.6, 17.5, "graphic", "PRECISION IN MINUTES", "Broadsheets, reports &\nbehavioural ratings — perfected.", "Custom CA & Exam splits with your crest, stamp, and signature."),
            (17.5, 22.0, "proof", "TIMED EXAMINATIONS", "Online assessments & structured\nlesson libraries under one portal.", "Give your educators their evenings back."),
            (22.0, 26.5, "cta", "ELEVATE EVERY TERM", "APEXIUM", "90 Days Complimentary  ·  school.apexium.com.ng"),
        ],
    },
    {
        "slug": "04-trust-at-the-school-gate",
        "title": "Trust at the School Gate",
        "photo_a": "pillar-website.jpg",
        "photo_b": "pillar-admissions.jpg",
        "accent_graphic": graphic_gate_radar,
        "scenes": [
            (0.0, 5.2, "hook", "THE FIRST PROMISE", "Parents do not buy a curriculum first.\nThey buy peace of mind.", "Every morning begins with one question: Is my child safe?"),
            (5.2, 10.6, "pain", "BEYOND PAPER REGISTERS", "Paper sheets can be signed late,\nfotographed, or filled from home.", "Modern safeguarding demands proof that cannot be forged."),
            (10.6, 17.5, "graphic", "VERIFIED PRESENCE", "Rotating gate QR.\nCampus GPS & device lock.", "Parents receive instant arrival confirmation when pupils check in."),
            (17.5, 22.0, "proof", "AUTHORISED DISMISSAL", "Six-digit pick-up codes &\nreal-time transit updates.", "Become the most trusted campus in your city."),
            (22.0, 26.5, "cta", "SAFEGUARD WITH CONFIDENCE", "APEXIUM", "90 Days Complimentary  ·  school.apexium.com.ng"),
        ],
    },
    {
        "slug": "05-from-workload-to-legacy",
        "title": "From Workload to Legacy",
        "photo_a": "pillar-future.jpg",
        "photo_b": "hero-campus.jpg",
        "accent_graphic": graphic_command_hub,
        "scenes": [
            (0.0, 5.2, "hook", "FOUNDER'S PERSPECTIVE", "You did not found a school\nto drown in spreadsheets.", "You founded it to shape minds and leave an enduring legacy."),
            (5.2, 10.6, "pain", "THE COST OF FRAGMENTATION", "Five disconnected apps keep\nschool owners chained to the desk.", "When systems scatter, leadership loses stillness and sight."),
            (10.6, 17.5, "graphic", "ONE QUIET COMMAND", "Every division, ledger & report.\nUnited under your crest.", "Strictly isolated per campus with regional pricing built to scale."),
            (17.5, 22.0, "proof", "NO RISK TO BEGIN", "Experience every feature free\nfor ninety full days.", "Your website, portal, admissions & bursary — live from day one."),
            (22.0, 26.5, "cta", "BUILD WHAT ENDURES", "APEXIUM", "90 Days Complimentary  ·  school.apexium.com.ng"),
        ],
    },
]


# ---------------------------------------------------------------------------
# Synthesized Ambient Harmonic Soundtrack (44.1 kHz Stereo WAV)
# ---------------------------------------------------------------------------
def synthesize_ambient_score(wav_path: Path, duration_sec: float, seed: int) -> None:
    sr = 44100
    n_samples = int(duration_sec * sr)
    chords_pool = [
        # Dmaj9 -> Bm7 -> Gmaj9 -> Asus4
        [(146.83, 220.00, 277.18, 329.63), (123.47, 185.00, 220.00, 293.66), (196.00, 246.94, 293.66, 369.99), (164.81, 220.00, 293.66, 329.63)],
        # Cmaj9 -> Am9 -> Fmaj7 -> G6
        [(130.81, 196.00, 246.94, 293.66), (110.00, 164.81, 196.00, 246.94), (174.61, 220.00, 261.63, 329.63), (196.00, 246.94, 293.66, 329.63)],
        # Ebmaj9 -> Cm7 -> Abmaj7 -> Bb6
        [(155.56, 233.08, 293.66, 349.23), (130.81, 196.00, 233.08, 293.66), (207.65, 261.63, 311.13, 392.00), (116.54, 174.61, 233.08, 293.66)],
    ]
    progression = chords_pool[seed % len(chords_pool)]
    seg_len = duration_sec / 5.0

    with wave.open(str(wav_path), "w") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        two_pi = 2.0 * math.pi
        for i in range(n_samples):
            t = i / sr
            chord_idx = min(3, int(t / (duration_sec / 4.0)))
            chord = progression[chord_idx]
            local_t = t % (duration_sec / 4.0)
            chord_env = math.sin(math.pi * clamp(local_t / (duration_sec / 4.0))) ** 0.45

            pad = 0.0
            for k, freq in enumerate(chord):
                pad += math.sin(two_pi * freq * t + k * 0.4) * (0.28 / len(chord))
                pad += math.sin(two_pi * (freq * 2.0) * t) * (0.045 / len(chord))

            # Gentle soft chime at each act transition
            act_t = t % seg_len
            chime_freq = chord[-1] * 2.0
            chime = math.sin(two_pi * chime_freq * act_t) * math.exp(-act_t * 2.6) * 0.085 if act_t < 2.2 else 0.0

            # Master fade in/out
            master = clamp(t / 1.4) * clamp((duration_sec - t) / 1.8)
            val_l = (pad * (0.75 + 0.25 * math.sin(two_pi * 0.11 * t)) + chime) * master * chord_env * 0.58
            val_r = (pad * (0.75 + 0.25 * math.cos(two_pi * 0.13 * t)) + chime * 0.85) * master * chord_env * 0.58
            sl = int(max(-1.0, min(1.0, val_l)) * 32767)
            sr_val = int(max(-1.0, min(1.0, val_r)) * 32767)
            frames.extend(struct.pack("<hh", sl, sr_val))
        wf.writeframes(frames)


# ---------------------------------------------------------------------------
# Scene Frame Renderer
# ---------------------------------------------------------------------------
def render_frame(
    film: dict,
    photo_a: Image.Image,
    photo_b: Image.Image,
    particles: List[Tuple[float, float, float, float, float]],
    t_abs: float,
    total_dur: float,
) -> Image.Image:
    # Determine active scene
    scene = film["scenes"][-1]
    for s in film["scenes"]:
        if s[0] <= t_abs < s[1]:
            scene = s
            break
    s_start, s_end, kind, eyebrow, headline, subline = scene
    s_dur = max(0.1, s_end - s_start)
    lt = t_abs - s_start
    lp = clamp(lt / s_dur)

    # Smooth scene fade envelope
    fade_in = ease_out_cubic(lt / 0.55)
    fade_out = clamp((s_end - t_abs) / 0.45) if s_end < total_dur else 1.0
    vis = min(fade_in, fade_out)

    # Select backdrop & camera move
    if kind in ("hook", "pain"):
        bg = ken_burns(photo_a, clamp(t_abs / 11.0), "in_right")
        ov = OVERLAY_LEFT
    elif kind == "cta":
        bg = ken_burns(photo_b, clamp((t_abs - 10.6) / 16.0), "center")
        ov = OVERLAY_CENTER
    else:
        bg = ken_burns(photo_b, clamp((t_abs - 10.6) / 16.0), "out_left")
        ov = OVERLAY_LEFT

    frame = Image.alpha_composite(bg.convert("RGBA"), ov)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

    draw_particles(draw, particles, t_abs)
    draw_corner_frames(draw, alpha=0.38 if kind != "cta" else 0.52)

    if kind != "cta":
        draw_brand_bug(draw, alpha=0.88)

    if kind == "cta":
        # Grand Heraldic Crest + APEXIUM finale
        crest_p = ease_out_cubic(lt / 1.65)
        draw_crest(draw, W / 2, 345, 220, crest_p, alpha=vis)
        rp = ease_out_cubic((lt - 0.7) / 0.8)
        rw = int(128 * rp)
        draw.line((W / 2 - rw, 492, W / 2 + rw, 492), fill=(*CLARET, int(255 * rp * vis)), width=3)

        wp = ease_out_cubic((lt - 0.9) / 0.9)
        if wp > 0:
            draw_tracked_text(
                draw,
                (W / 2, 526 + (1 - wp) * 24),
                "APEXIUM",
                F_WORDMARK,
                (*WHITE, int(255 * wp * vis)),
                tracking=18.0,
                align="center",
            )
            draw_tracked_text(
                draw,
                (W / 2, 636 + (1 - wp) * 18),
                "FOR SCHOOLS",
                F_EYEBROW,
                (*BRASS_LIGHT, int(240 * wp * vis)),
                tracking=8.0,
                align="center",
            )
        cp = ease_out_cubic((lt - 1.55) / 0.9)
        if cp > 0:
            draw_tracked_text(
                draw,
                (W / 2, 742 + (1 - cp) * 14),
                eyebrow,
                F_LABEL,
                (*BRASS, int(240 * cp * vis)),
                tracking=4.0,
                align="center",
            )
            draw_tracked_text(
                draw,
                (W / 2, 782 + (1 - cp) * 14),
                subline,
                F_URL,
                (*WHITE, int(255 * cp * vis)),
                tracking=2.0,
                align="center",
            )
    else:
        max_text_w = 880 if kind == "graphic" else 1180
        tx = 110
        ty = 285

        # Eyebrow + expanding claret rule
        pe = ease_out_cubic(lt / 0.6)
        draw.line((tx, ty, tx + int(76 * pe), ty), fill=(*CLARET, int(255 * vis)), width=3)
        draw_tracked_text(
            draw,
            (tx, ty + 20),
            eyebrow,
            F_EYEBROW,
            (*BRASS_LIGHT, int(245 * vis * pe)),
            tracking=4.5,
        )

        # Headline (multiline editorial Garamond)
        ph = ease_out_cubic((lt - 0.18) / 0.85)
        h_font = F_HEAD_LG if kind == "graphic" else F_HEAD_XL
        hy = ty + 70 + (1 - ph) * 24
        for line in headline.split("\n"):
            for wline in wrap_text(draw, line, h_font, max_text_w):
                draw.text((tx, hy), wline, font=h_font, fill=(*WHITE, int(255 * vis * ph)))
                hy += 82 if kind == "graphic" else 98

        # Subline
        ps = ease_out_cubic((lt - 0.55) / 0.85)
        sy = hy + 30 + (1 - ps) * 18
        for sline in wrap_text(draw, subline, F_ITALIC_LG if kind != "graphic" else F_ITALIC_MD, max_text_w):
            draw.text((tx, sy), sline, font=F_ITALIC_LG if kind != "graphic" else F_ITALIC_MD, fill=(*BRASS_LIGHT, int(242 * vis * ps)))
            sy += 48

        # Film-specific animated right-hand UI / data graphic
        if kind == "graphic":
            film["accent_graphic"](draw, lt)

        # Subtle badge on proof scene
        if kind == "proof":
            pp = ease_out_cubic((lt - 0.7) / 0.8)
            if pp > 0:
                draw.rectangle((tx, sy + 36, tx + 350, sy + 88), outline=(*BRASS, int(210 * pp * vis)), width=2)
                draw_tracked_text(draw, (tx + 175, sy + 53), "90 DAYS COMPLIMENTARY", F_LABEL, (*WHITE, int(245 * pp * vis)), tracking=2.4, align="center")

    draw_bottom_progress(draw, t_abs / total_dur)
    return Image.alpha_composite(frame, layer).convert("RGB")


# ---------------------------------------------------------------------------
# Main Render Pipeline
# ---------------------------------------------------------------------------
def render_film(idx: int, film: dict) -> Path:
    total_dur = float(film["scenes"][-1][1])
    total_frames = int(total_dur * FPS)
    out_mp4 = OUT_DIR / f"{film['slug']}.mp4"
    preview_jpg = PREVIEW_DIR / f"film-0{idx + 1}.jpg"

    photo_a = load_cover_photo(film["photo_a"])
    photo_b = load_cover_photo(film["photo_b"])
    particles = generate_particles(seed=100 + idx * 17, count=30)

    print(f"[{idx + 1}/5] Rendering {out_mp4.name} ({total_dur:.1f}s, {total_frames} frames)...", flush=True)
    with tempfile.TemporaryDirectory() as tmpdir:
        wav_path = Path(tmpdir) / "score.wav"
        synthesize_ambient_score(wav_path, total_dur, seed=idx)

        cmd = [
            FFMPEG,
            "-y",
            "-loglevel",
            "error",
            "-f",
            "rawvideo",
            "-vcodec",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-s",
            f"{W}x{H}",
            "-r",
            str(FPS),
            "-i",
            "-",
            "-i",
            str(wav_path),
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "20",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-movflags",
            "+faststart",
            "-shortest",
            str(out_mp4),
        ]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        assert proc.stdin is not None
        preview_frame_idx = int(14.0 * FPS)
        for fi in range(total_frames):
            t_abs = fi / FPS
            rgb = render_frame(film, photo_a, photo_b, particles, t_abs, total_dur)
            if fi == preview_frame_idx:
                rgb.save(preview_jpg, quality=90)
            proc.stdin.write(rgb.tobytes())
        proc.stdin.close()
        rc = proc.wait()
        if rc != 0:
            raise RuntimeError(f"ffmpeg exited with code {rc} for {out_mp4.name}")

    size_mb = out_mp4.stat().st_size / (1024 * 1024)
    print(f"    -> DONE {out_mp4.name} ({size_mb:.2f} MB)", flush=True)
    return out_mp4


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    if not Path(FFMPEG).exists():
        raise FileNotFoundError(f"ffmpeg not found at {FFMPEG}")
    for idx, film in enumerate(FILMS):
        render_film(idx, film)
    print("All 5 cinematic marketing films rendered successfully.", flush=True)


if __name__ == "__main__":
    main()
