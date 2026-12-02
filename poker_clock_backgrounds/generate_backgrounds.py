#!/usr/bin/env python3
"""
Genting Poker Clock – background collection generator.

One parametric graphic model, four design directions (A-D) and four colour
variants (V1-V4). Backgrounds are rendered first; original logos are applied
afterwards as separate layers (never redrawn, recoloured, cropped or distorted).

Usage:
    python3 generate_backgrounds.py previews
    python3 generate_backgrounds.py final --concept B --rg center
        [--genting logos/genting.png --rg-logo logos/responsible_gambling.png]
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1920, 1080
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

# ----------------------------------------------------------------------------
# Colour parameters – the only thing that changes between V1..V4
# ----------------------------------------------------------------------------
VARIANTS = {
    "V1": ("Crimson Red", "#C8102E", "Crimson"),
    "V2": ("Dark Red", "#8B1025", "Dark_Red"),
    "V3": ("Deep Burgundy", "#480B18", "Burgundy"),
    "V4": ("Onyx Black", "#111111", "Onyx_Black"),
}
CONCEPTS = {
    "A": "Metallic Elite",
    "B": "Architectural Luxury",
    "C": "Liquid Silk",
    "D": "Minimalist Prestige",
}

# Shared metallic accent (champagne gold) – identical across all variants
GOLD_DARK = np.array([0.42, 0.31, 0.14])
GOLD_MID = np.array([0.78, 0.62, 0.34])
GOLD_LIGHT = np.array([1.00, 0.93, 0.72])

# Logo layout (1920x1080). Safe margins ≈ 4.2% horizontal / 5% vertical.
MARGIN_X, MARGIN_Y = 80, 54
GENTING_BOX = (MARGIN_X, MARGIN_Y, 420, 140)          # x, y, max w, max h
RG_MAX_W, RG_MAX_H = 440, 72
RG_BOTTOM = H - MARGIN_Y


def hex_rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)])


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def blend(img, color, alpha):
    """Alpha-blend a colour (3,) or image (H,W,3) onto img with mask alpha."""
    a = alpha[..., None]
    return img * (1 - a) + color * a


def screen(img, color, alpha):
    a = alpha[..., None]
    return 1 - (1 - img) * (1 - color * a)


def noise_1d(n, seed, smooth=1):
    rng = np.random.default_rng(seed)
    v = rng.standard_normal(n)
    if smooth > 1:
        k = np.ones(smooth) / smooth
        v = np.convolve(v, k, mode="same")
    return v / (v.std() + 1e-6)


def lookup(arr, idx):
    idx = np.clip(idx, 0, len(arr) - 1.001)
    i0 = idx.astype(np.int32)
    f = idx - i0
    return arr[i0] * (1 - f) + arr[i0 + 1] * f


def band(d, a, b):
    """Anti-aliased coverage of signed distance d in [a, b] (pixels)."""
    return np.clip(d - a + 0.5, 0, 1) * np.clip(b - d + 0.5, 0, 1)


def gold_metal(t):
    """Metallic gold ramp, t in [0,1] -> rgb."""
    t = np.clip(t, 0, 1)[..., None]
    lo = GOLD_DARK * (1 - t * 2) + GOLD_MID * (t * 2)
    hi = GOLD_MID * (2 - t * 2) + GOLD_LIGHT * (t * 2 - 1)
    return np.where(t < 0.5, lo, hi)


def poly_mask(points_list, blur=0.0, ss=2):
    im = Image.new("L", (W * ss, H * ss), 0)
    d = ImageDraw.Draw(im)
    for pts in points_list:
        d.polygon([(x * ss, y * ss) for x, y in pts], fill=255)
    im = im.resize((W, H), Image.LANCZOS)
    if blur:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im, dtype=np.float32) / 255.0


def line_mask(segments, width, blur=0.0, ss=2):
    im = Image.new("L", (W * ss, H * ss), 0)
    d = ImageDraw.Draw(im)
    for (x0, y0, x1, y1) in segments:
        d.line([(x0 * ss, y0 * ss), (x1 * ss, y1 * ss)], fill=255,
               width=max(1, int(round(width * ss))))
    im = im.resize((W, H), Image.LANCZOS)
    if blur:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im, dtype=np.float32) / 255.0


def gblur(arr, r):
    im = Image.fromarray(np.clip(arr * 255, 0, 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)),
                      dtype=np.float32) / 255.0


# Normalised radial distance from the centre (ellipse fitted to 16:9)
CX, CY = W / 2, H / 2
R = np.sqrt(((XX - CX) / (W * 0.5)) ** 2 + ((YY - CY) / (H * 0.5)) ** 2)
# Clean central "information zone" – elements fade out inside it
CENTER_CLEAR = smoothstep(0.55, 0.95, R)


# ----------------------------------------------------------------------------
# Shared base: gradient + depth + grain + vignette (identical structure)
# ----------------------------------------------------------------------------
def base_layer(base, glow=0.10, edge=0.36):
    lum = 0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2]
    # Dark neutrals need an additive lift, saturated reds a multiplicative one
    lift = 0.035 if lum < 0.03 else 0.0
    center = np.clip(base * (1 + glow) + lift, 0, 1)
    rim = base * edge
    t = smoothstep(0.0, 1.35, R)[..., None]
    img = center * (1 - t) + rim * t
    # soft top light for depth
    top = np.exp(-(((XX - CX) / (W * 0.55)) ** 2 + ((YY + 120) / (H * 0.55)) ** 2))
    img = screen(img, base * 0.35 + 0.04, top * 0.35)
    return img


def finish(img, seed=7, grain=0.010, vignette=0.38):
    v = smoothstep(0.75, 1.55, R)
    img = img * (1 - vignette * v)[..., None]
    rng = np.random.default_rng(seed)
    g = rng.standard_normal((H, W)).astype(np.float32) * grain
    img = img + g[..., None]
    return np.clip(img, 0, 1)


# ----------------------------------------------------------------------------
# Concept A – Metallic Elite: brushed metal + diagonal lines in the corners
# ----------------------------------------------------------------------------
def concept_a(base):
    img = base_layer(base)
    # Brushed-metal micro texture over the whole canvas (stronger at edges)
    streak = noise_1d(H * 4, 11, smooth=3)
    rows = lookup(streak, YY * 4 + (XX * 0.02))
    fine = np.random.default_rng(3).standard_normal((H, W // 60 + 2))
    fine = np.asarray(Image.fromarray(fine.astype(np.float32)).resize(
        (W, H), Image.BILINEAR))
    tex = (rows * 0.6 + fine * 0.4)
    img = img * (1 + (0.025 + 0.045 * CENTER_CLEAR) * tex)[..., None]

    v = (XX - YY) / np.sqrt(2)               # distance across the diagonals
    u = (XX + YY) / np.sqrt(2)               # distance along the diagonals
    brushed = lookup(noise_1d(8000, 21, smooth=2), (v + 3000))
    sheen = 0.5 + 0.5 * np.cos((u / 900.0) * np.pi)

    panel_tone = base * 0.55 + 0.035
    hi_tone = np.clip(base * 1.25 + 0.06, 0, 1)

    def corner_set(edge_v, sign):
        nonlocal img
        d = (edge_v - v) * sign                # 0 at the corner, grows inward
        # stripe spec: (start, end, kind)
        spec = [
            (40, 150, "panel"), (150, 154, "gold"), (176, 232, "panel_hi"),
            (232, 234, "gold_thin"), (262, 278, "panel"), (300, 302, "gold_thin"),
            (330, 336, "panel_hi"), (360, 361.5, "gold_thin"),
        ]
        for a, b, kind in spec:
            m = band(d, a, b)
            if kind.startswith("panel"):
                col = (hi_tone if kind == "panel_hi" else panel_tone)
                shade = (0.78 + 0.32 * sheen + 0.05 * brushed)[..., None]
                img = blend(img, col * shade, m * 0.92)
                # bevel highlight on the inner edge
                img = screen(img, GOLD_LIGHT * 0.5, band(d, b - 1.5, b) * 0.5)
            else:
                g = gold_metal(0.35 + 0.55 * sheen)
                img = blend(img, g, m * (0.95 if kind == "gold" else 0.75))
        # soft shadow cast inward from the stripe stack
        sh = np.exp(-np.clip(d - 362, 0, None) / 60.0) * (d > 362)
        img = img * (1 - 0.28 * sh)[..., None]

    # Corner TR: v large; corner BL: v small. (diag through the corner)
    corner_set(edge_v=(W - 0) / np.sqrt(2) + 40, sign=1)          # top-right
    corner_set(edge_v=(0 - H) / np.sqrt(2) - 40, sign=-1)         # bottom-left

    # Fine pin-stripes running parallel, fading toward the centre
    pin = (np.abs(((v + 4000) % 46) - 23) < 0.6).astype(np.float32)
    pin = gblur(pin, 0.6) * smoothstep(0.85, 1.25, R) * 0.10
    img = screen(img, GOLD_MID, pin)
    return finish(img, seed=1)


# ----------------------------------------------------------------------------
# Concept B – Architectural Luxury: layered angled panels at both sides
# ----------------------------------------------------------------------------
def concept_b(base):
    img = base_layer(base, glow=0.08)
    layers_left = [
        # (polygon, tone multiplier)
        ([(0, 0), (470, 0), (290, H), (0, H)], 0.78),
        ([(0, 0), (370, 0), (200, H), (0, H)], 0.62),
        ([(0, 0), (260, 0), (110, H), (0, H)], 0.48),
    ]
    def mirror(pts):
        return [(W - x, H - y) for x, y in pts]  # point-symmetric

    edges = []
    for pts, tone in layers_left:
        for side_pts in (pts, mirror(pts)):
            m = poly_mask([side_pts])
            # cast shadow from this panel onto the layer below
            sh = poly_mask([[(x + (10 if side_pts is pts else -10), y)
                             for x, y in side_pts]], blur=22)
            img = img * (1 - 0.45 * np.clip(sh - m, 0, 1))[..., None]
            # panel fill: vertical gradient + subtle facet lighting
            gy = (YY / H)[..., None]
            col = base * tone * (1.06 - 0.16 * gy) + 0.012
            img = blend(img, col, m)
            # inner edge of the panel = 2nd and 3rd point
            (x0, y0), (x1, y1) = side_pts[1], side_pts[2]
            edges.append((x0, y0, x1, y1))
    # gold edge lines with a metallic vertical sweep
    em = line_mask(edges[:2], 2.2)
    em2 = line_mask(edges[2:], 1.3)
    sweep = 0.5 + 0.5 * np.sin(YY / H * np.pi * 1.6 + 0.4)
    img = blend(img, gold_metal(0.25 + 0.7 * sweep), em * 0.95)
    img = blend(img, gold_metal(0.2 + 0.6 * sweep), em2 * 0.65)
    # faint glow next to the brightest edge
    img = screen(img, GOLD_MID * 0.6, gblur(em, 6) * 0.35)

    # subtle architectural grid inside the panels only
    panels = poly_mask([layers_left[0][0], mirror(layers_left[0][0])])
    grid = ((np.abs(((YY + 30) % 90) - 45) < 0.55)).astype(np.float32)
    img = screen(img, base * 0.6 + 0.05, gblur(grid, 0.5) * panels * 0.18)
    return finish(img, seed=2)


# ----------------------------------------------------------------------------
# Concept C – Liquid Silk: flowing ribbons with specular reflections
# ----------------------------------------------------------------------------
def concept_c(base):
    img = base_layer(base, glow=0.10)
    x = XX[0]

    def ribbon(img, f, thick, tone, spec, gold_edge, seed):
        y0 = f(x)                                  # centre line per column
        dy = np.gradient(y0)
        t = (YY - (y0 - thick / 2)[None, :]) / thick   # 0..1 across band
        inside = smoothstep(-0.02, 0.02, t) * (1 - smoothstep(0.98, 1.02, t))
        # cylindrical shading across the ribbon + twist from slope
        twist = np.tanh(dy * 6)[None, :]
        shade = 0.55 + 0.45 * np.sin(np.clip(t, 0, 1) * np.pi)
        highlight = np.exp(-((t - (0.35 + 0.2 * twist)) / 0.09) ** 2)
        highlight = highlight * (0.45 + 0.55 * (0.5 + 0.5 * twist))
        col = base * tone * shade[..., None] + 0.01
        img = blend(img, col, inside * 0.9)
        img = screen(img, np.clip(base * 0.9 + 0.35, 0, 1), highlight * inside * spec)
        # fine gold edge on the upper rim
        rim = np.exp(-((YY - (y0 - thick / 2)[None, :]) / 1.1) ** 2)
        img = blend(img, gold_metal(0.4 + 0.5 * (0.5 + 0.5 * twist)), rim * gold_edge)
        return img

    # Bottom flow (rising toward bottom-right)
    def fb(k, amp, ph, off):
        return lambda xs: (H - off - (xs / W) ** 1.6 * 230
                           - amp * np.sin(xs / W * np.pi * 1.6 + ph)
                           - 18 * np.sin(xs / W * np.pi * 4.3 + k))
    img = ribbon(img, fb(0.0, 46, 0.3, 40), 120, 0.45, 0.30, 0.0, 1)
    img = ribbon(img, fb(1.2, 40, 0.8, 85), 70, 0.62, 0.45, 0.55, 2)
    img = ribbon(img, fb(2.4, 52, 1.3, 120), 34, 0.85, 0.55, 0.85, 3)

    # Top-right flow (descending toward top-right corner)
    def ft(k, amp, ph, off):
        return lambda xs: (off - (np.clip(xs - W * 0.35, 0, None) / (W * 0.65)) ** 1.7 * -170
                           + amp * np.sin(xs / W * np.pi * 1.4 + ph)
                           + 14 * np.sin(xs / W * np.pi * 3.7 + k)) - 160
    m_tr = smoothstep(W * 0.38, W * 0.62, XX)  # keep top-left clean for logo
    before = img.copy()
    img2 = ribbon(img.copy(), ft(0.5, 34, 2.0, 120), 90, 0.50, 0.30, 0.0, 4)
    img2 = ribbon(img2, ft(1.7, 30, 2.4, 150), 30, 0.85, 0.55, 0.8, 5)
    img = before * (1 - m_tr[..., None]) + img2 * m_tr[..., None]

    # Very soft caustic sheen across the empty field
    sheen = np.sin(XX / 260 + np.sin(YY / 210) * 1.8) * np.sin(YY / 330 + XX / 900)
    img = img * (1 + 0.025 * sheen * CENTER_CLEAR)[..., None]
    return finish(img, seed=3)


# ----------------------------------------------------------------------------
# Concept D – Minimalist Prestige: premium gradient + fine gold corner frame
# ----------------------------------------------------------------------------
def concept_d(base):
    img = base_layer(base, glow=0.14, edge=0.30)
    # Satin micro-texture (very fine diagonal weave)
    weave = np.sin((XX + YY) * 0.9) * np.sin((XX - YY) * 0.9)
    img = img * (1 + 0.012 * weave)[..., None]
    # Elegant light bloom from top centre
    bloom = np.exp(-(((XX - CX) / 700) ** 2 + ((YY - 40) / 260) ** 2))
    img = screen(img, np.clip(base * 0.8 + 0.08, 0, 1), bloom * 0.18)

    # Inset frame: thin double gold line, visible near corners, fading mid-side
    ins, ins2 = 28, 38
    segs_outer = [(ins, ins, W - ins, ins), (W - ins, ins, W - ins, H - ins),
                  (W - ins, H - ins, ins, H - ins), (ins, H - ins, ins, ins)]
    segs_inner = [(ins2, ins2, W - ins2, ins2), (W - ins2, ins2, W - ins2, H - ins2),
                  (W - ins2, H - ins2, ins2, H - ins2), (ins2, H - ins2, ins2, ins2)]
    outer = line_mask(segs_outer, 1.6)
    inner = line_mask(segs_inner, 0.9)
    # corner emphasis: distance from nearest corner
    dc = np.minimum(np.minimum(np.hypot(XX, YY), np.hypot(W - XX, YY)),
                    np.minimum(np.hypot(XX, H - YY), np.hypot(W - XX, H - YY)))
    corner_w = 0.25 + 0.75 * np.exp(-dc / 260)
    sweep = 0.5 + 0.5 * np.cos((XX / W + YY / H) * np.pi * 1.3)
    img = blend(img, gold_metal(0.3 + 0.65 * sweep), outer * corner_w * 0.95)
    img = blend(img, gold_metal(0.25 + 0.5 * sweep), inner * corner_w * 0.55)
    # small diamond ornaments in each corner
    dmd = []
    for cx, cy in [(ins, ins), (W - ins, ins), (ins, H - ins), (W - ins, H - ins)]:
        s = 7
        dmd.append([(cx, cy - s), (cx + s, cy), (cx, cy + s), (cx - s, cy)])
    dm = poly_mask(dmd)
    img = blend(img, gold_metal(0.85 + 0 * XX), dm)
    return finish(img, seed=4, grain=0.008)


RENDERERS = {"A": concept_a, "B": concept_b, "C": concept_c, "D": concept_d}


def render(concept, variant):
    base = hex_rgb(VARIANTS[variant][1])
    arr = RENDERERS[concept](base)
    return Image.fromarray((arr * 255 + 0.5).astype(np.uint8), "RGB")


# ----------------------------------------------------------------------------
# Logo layers
# ----------------------------------------------------------------------------
def fit_box(logo, max_w, max_h):
    """Uniform scale only – preserves the original aspect ratio."""
    s = min(max_w / logo.width, max_h / logo.height)
    return logo.resize((max(1, round(logo.width * s)), max(1, round(logo.height * s))),
                       Image.LANCZOS)


def rg_position(pos, w, h):
    y = RG_BOTTOM - h
    if pos == "left":
        return MARGIN_X, y
    if pos == "right":
        return W - MARGIN_X - w, y
    return (W - w) // 2, y


def apply_logos(bg, genting_path, rg_path, rg_pos):
    out = bg.convert("RGBA")
    g = fit_box(Image.open(genting_path).convert("RGBA"), GENTING_BOX[2], GENTING_BOX[3])
    out.alpha_composite(g, (GENTING_BOX[0], GENTING_BOX[1]))
    r = fit_box(Image.open(rg_path).convert("RGBA"), RG_MAX_W, RG_MAX_H)
    out.alpha_composite(r, rg_position(rg_pos, r.width, r.height))
    return out.convert("RGB")


def draw_placeholders(img, rg_pos="center", scale=1.0):
    """PREVIEW ONLY: dashed boxes marking where the original logos go."""
    img = img.convert("RGBA")
    ov = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    f = ImageFont.truetype(FONT_BOLD, int(20 * scale))

    def dashed(x, y, w, h, label):
        x, y, w, h = [v * scale for v in (x, y, w, h)]
        d.rectangle([x, y, x + w, y + h], fill=(255, 255, 255, 26))
        step = 14 * scale
        for i in np.arange(x, x + w, step * 2):
            d.line([(i, y), (min(i + step, x + w), y)], fill=(255, 255, 255, 170), width=2)
            d.line([(i, y + h), (min(i + step, x + w), y + h)], fill=(255, 255, 255, 170), width=2)
        for j in np.arange(y, y + h, step * 2):
            d.line([(x, j), (x, min(j + step, y + h))], fill=(255, 255, 255, 170), width=2)
            d.line([(x + w, j), (x + w, min(j + step, y + h))], fill=(255, 255, 255, 170), width=2)
        tw = d.textlength(label, font=f)
        d.text((x + (w - tw) / 2, y + h / 2 - 12 * scale), label, font=f,
               fill=(255, 255, 255, 200))

    gx, gy, gw, gh = GENTING_BOX
    dashed(gx, gy, gw, gh, "GENTING LOGO")
    rx, ry = rg_position(rg_pos, RG_MAX_W, RG_MAX_H)
    dashed(rx, ry, RG_MAX_W, RG_MAX_H, "RESPONSIBLE GAMBLING")
    img.alpha_composite(ov)
    return img.convert("RGB")


# ----------------------------------------------------------------------------
# Contrast check for white text in the central information zone
# ----------------------------------------------------------------------------
def rel_lum(rgb):
    c = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]


def center_contrast(img):
    a = np.asarray(img, dtype=np.float32) / 255.0
    zone = a[int(H * 0.25):int(H * 0.75), int(W * 0.25):int(W * 0.75)]
    worst = np.percentile(rel_lum(zone), 99.5)
    return 1.05 / (worst + 0.05)


# ----------------------------------------------------------------------------
# Preview sheets
# ----------------------------------------------------------------------------
def label(d, xy, text, size, bold=True, fill=(235, 235, 235)):
    d.text(xy, text, font=ImageFont.truetype(FONT_BOLD if bold else FONT_REG, size), fill=fill)


def make_previews(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    tw, th = 640, 360
    pad, head, left = 24, 110, 260
    sheet = Image.new("RGB", (left + 4 * (tw + pad) + pad, head + 4 * (th + pad) + 40), (22, 22, 24))
    d = ImageDraw.Draw(sheet)
    label(d, (pad, 28), "GENTING POKER CLOCK – BACKGROUND CONCEPTS (preview, logos = placeholders)", 34)
    report = []
    renders = {}
    for ci, c in enumerate(CONCEPTS):
        for vi, v in enumerate(VARIANTS):
            img = render(c, v)
            renders[(c, v)] = img
            cr = center_contrast(img)
            report.append(f"{c} {CONCEPTS[c]:22s} {v} {VARIANTS[v][0]:14s} white-text contrast (worst, centre) = {cr:4.1f}:1")
            prev = draw_placeholders(img, "center")
            prev.save(os.path.join(out_dir, f"{c}_{CONCEPTS[c].replace(' ', '_')}_{v}_{VARIANTS[v][2]}.png"))
            x, y = left + pad + vi * (tw + pad), head + pad + ci * (th + pad)
            sheet.paste(prev.resize((tw, th), Image.LANCZOS), (x, y))
            if ci == 0:
                label(d, (x, head - 14), f"{v} – {VARIANTS[v][0]}  {VARIANTS[v][1]}", 22)
        y = head + pad + ci * (th + pad)
        label(d, (pad, y + th / 2 - 40), f"{c}.", 44)
        label(d, (pad, y + th / 2 + 14), CONCEPTS[c], 20, bold=False)
    sheet.save(os.path.join(out_dir, "00_overview_16_concepts.png"))

    # Responsible Gambling position options (per concept, V2)
    sheet2 = Image.new("RGB", (left + 3 * (tw + pad) + pad, head + 4 * (th + pad) + 40), (22, 22, 24))
    d2 = ImageDraw.Draw(sheet2)
    label(d2, (pad, 28), "RESPONSIBLE GAMBLING LOGO – POSITION OPTIONS (shown on V2)", 34)
    for ci, c in enumerate(CONCEPTS):
        for pi, pos in enumerate(["left", "center", "right"]):
            prev = draw_placeholders(renders[(c, "V2")], pos)
            x, y = left + pad + pi * (tw + pad), head + pad + ci * (th + pad)
            sheet2.paste(prev.resize((tw, th), Image.LANCZOS), (x, y))
            if ci == 0:
                label(d2, (x, head - 14), {"left": "1. Stanga", "center": "2. Centru", "right": "3. Dreapta"}[pos], 22)
        y = head + pad + ci * (th + pad)
        label(d2, (pad, y + th / 2 - 40), f"{c}.", 44)
        label(d2, (pad, y + th / 2 + 14), CONCEPTS[c], 20, bold=False)
    sheet2.save(os.path.join(out_dir, "01_responsible_gambling_positions.png"))

    # Split-screen simulation: 4 tournaments on one TV, per concept
    for c in CONCEPTS:
        tv = Image.new("RGB", (W, H))
        for vi, v in enumerate(VARIANTS):
            q = draw_placeholders(renders[(c, v)], "center").resize((W // 2, H // 2), Image.LANCZOS)
            tv.paste(q, ((vi % 2) * W // 2, (vi // 2) * H // 2))
        dd = ImageDraw.Draw(tv)
        dd.line([(W // 2, 0), (W // 2, H)], fill=(0, 0, 0), width=4)
        dd.line([(0, H // 2), (W, H // 2)], fill=(0, 0, 0), width=4)
        tv.save(os.path.join(out_dir, f"02_split_screen_4x_{c}_{CONCEPTS[c].replace(' ', '_')}.png"))

    with open(os.path.join(out_dir, "contrast_report.txt"), "w") as fh:
        fh.write("\n".join(report) + "\n")
    print("\n".join(report))


def make_final(concept, rg_pos, genting, rg_logo, out_dir, colours=None):
    os.makedirs(out_dir, exist_ok=True)
    for v, (_, hx, slug) in VARIANTS.items():
        if colours and v in colours:
            VARIANTS[v] = (VARIANTS[v][0], colours[v], slug)
        bg = render(concept, v)
        img = apply_logos(bg, genting, rg_logo, rg_pos)
        name = f"Genting_Poker_Clock_{v}_{slug}.png"
        img.save(os.path.join(out_dir, name), optimize=True)
        print("saved", name)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["previews", "final"])
    ap.add_argument("--concept", choices=list(CONCEPTS))
    ap.add_argument("--rg", choices=["left", "center", "right"], default="center")
    ap.add_argument("--genting", default=os.path.join(HERE, "logos", "genting.png"))
    ap.add_argument("--rg-logo", default=os.path.join(HERE, "logos", "responsible_gambling.png"))
    a = ap.parse_args()
    if a.mode == "previews":
        make_previews(os.path.join(HERE, "previews"))
    else:
        make_final(a.concept, a.rg, a.genting, a.rg_logo, os.path.join(HERE, "final"))
