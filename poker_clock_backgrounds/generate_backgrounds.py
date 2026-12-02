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
# Ordered lightest -> darkest
VARIANTS = {
    "C1": ("Crimson Red", "#C8102E", "Crimson"),
    "C2": ("Ruby Red", "#9B111E", "Ruby_Red"),
    "C3": ("Deep Burgundy", "#480B18", "Burgundy"),
    "C4": ("Onyx Black", "#111111", "Onyx_Black"),
}
CONCEPTS = {
    "V1": "Metallic Elite",
    "V2": "Architectural Luxury",
    "V3": "Championship Arena",
    "V4": "Glass Edition",
    "V5": "Royal Silk",
    "V6": "Carbon Prestige",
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
def concept_c(base, royal=True):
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
    if royal:
        # Royal trellis: fine diamond lattice with jewel dots, edges only
        p1, p2 = (XX + YY) % 84, (XX - YY + 4200) % 84
        lat = np.maximum(np.clip(1.2 - np.abs(p1 - 42) / 0.7, 0, 1) * 0,
                         0)  # placeholder for clarity
        lat = (np.clip(1 - np.abs(p1 - 42), 0, 1) + np.clip(1 - np.abs(p2 - 42), 0, 1))
        dots = np.exp(-(((p1 - 0) % 84 - 0) ** 2 + 0) / 1e9) * 0
        q1, q2 = np.minimum(p1, 84 - p1), np.minimum(p2, 84 - p2)
        dots = np.exp(-(q1 ** 2 + q2 ** 2) / 6.0)
        edge = smoothstep(0.80, 1.25, R)
        img = screen(img, GOLD_MID, np.clip(lat * 0.10 + dots * 0.35, 0, 1) * edge)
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



# ----------------------------------------------------------------------------
# Concept V3 – Championship Arena: stage spotlights + arena floor rings
# ----------------------------------------------------------------------------
def concept_arena(base):
    img = base_layer(base, glow=0.10)
    beam_col = np.clip(base * 0.7 + 0.22, 0, 1)
    side = 0.25 + 0.75 * smoothstep(0.45, 1.05, R)   # beams fade over centre
    for sx, angs in [(-60, [62, 72, 80]), (W + 60, [118, 108, 100])]:
        sy = -80
        dx, dy = XX - sx, YY - sy
        dist = np.sqrt(dx * dx + dy * dy)
        ang = np.degrees(np.arctan2(dy, dx))
        for k, a in enumerate(angs):
            width = 2.2 + k * 0.6
            beam = np.exp(-((ang - a) / width) ** 2) * np.exp(-dist / 1500)
            img = screen(img, beam_col, beam * side * 0.33)
        # lamp glow at the source
        img = screen(img, GOLD_LIGHT * 0.7, np.exp(-dist / 90) * 0.55)
    # Arena floor: concentric elliptical rings rising from the bottom edge
    cy = H + 210
    floor = np.zeros((H, W), np.float32)
    for i, rx in enumerate([760, 900, 1060, 1240, 1450]):
        ry = rx * 0.30
        d = np.sqrt(((XX - CX) / rx) ** 2 + ((YY - cy) / ry) ** 2)
        line = np.clip(1.3 - np.abs(d - 1) * ry / (0.8 + 0.25 * i), 0, 1)
        floor += line * (0.85 - 0.12 * i)
    sweep = 0.5 + 0.5 * np.cos((XX - CX) / W * np.pi * 2.2)
    floor_fade = smoothstep(H * 0.62, H * 0.95, YY)
    img = blend(img, gold_metal(0.3 + 0.6 * sweep), np.clip(floor, 0, 1) * floor_fade * 0.75)
    # warm floor glow under the rings
    glow = np.exp(-(((XX - CX) / 900) ** 2 + ((YY - H) / 140) ** 2))
    img = screen(img, np.clip(base * 0.6 + 0.12, 0, 1), glow * 0.35)
    # tiered stand lines in the upper corners (very faint)
    tiers = (np.abs(((YY * 1.0 + np.abs(XX - CX) * 0.18) % 38) - 19) < 0.6).astype(np.float32)
    tmask = smoothstep(0.95, 1.30, R) * (YY < H * 0.55)
    img = screen(img, base * 0.5 + 0.06, gblur(tiers, 0.5) * tmask * 0.25)
    return finish(img, seed=5)


# ----------------------------------------------------------------------------
# Concept V4 – Glass Edition: frosted glass shards over soft light
# ----------------------------------------------------------------------------
def concept_glass(base):
    img = base_layer(base, glow=0.10)
    # coloured light pools behind the glass (what the glass refracts)
    light = np.clip(base * 1.2 + 0.18, 0, 1)
    for (bx, by, r, a) in [(120, 260, 260, 0.55), (300, 900, 320, 0.45),
                           (W - 140, 820, 280, 0.55), (W - 330, 170, 300, 0.45)]:
        g = np.exp(-(((XX - bx) ** 2 + (YY - by) ** 2) / (r * r)))
        img = screen(img, light, g * a)
    shards = [
        [(0, 250), (210, 180), (330, 1080), (0, 1080)],
        [(150, 470), (420, 360), (360, 1080), (190, 1080)],
        [(W, 0), (W - 230, 0), (W - 360, 830), (W, 920)],
        [(W - 180, 0), (W - 430, 0), (W - 380, 700), (W - 160, 610)],
    ]
    blurred = np.stack([gblur(img[..., c], 18) for c in range(3)], -1)
    for i, pts in enumerate(shards):
        m = poly_mask([pts])
        sh = poly_mask([[(x + (14 if i < 2 else -14), y + 14) for x, y in pts]], blur=20)
        img = img * (1 - 0.35 * np.clip(sh - m, 0, 1))[..., None]
        # frosted body: blurred backdrop, slight lift + diagonal reflection
        xs = np.array([p[0] for p in pts]); ys = np.array([p[1] for p in pts])
        u = ((XX - xs.min()) / (np.ptp(xs) + 1) + (YY - ys.min()) / (np.ptp(ys) + 1)) * 0.5
        refl = np.exp(-((u - 0.32) / 0.07) ** 2) * 0.22 + 0.06 * (1 - u)
        body = blurred * 1.04 + 0.025
        body = 1 - (1 - body) * (1 - refl[..., None] * 0.9)
        img = blend(img, np.clip(body, 0, 1), m * 0.92)
        # crisp bright edges (glass bevel)
        segs = [(pts[j][0], pts[j][1], pts[(j + 1) % len(pts)][0], pts[(j + 1) % len(pts)][1])
                for j in range(len(pts))]
        em = line_mask(segs, 1.3)
        img = screen(img, np.array([1.0, 0.97, 0.92]), em * 0.55)
        img = screen(img, GOLD_LIGHT, gblur(em, 3) * 0.15)
    return finish(img, seed=6)


# ----------------------------------------------------------------------------
# Concept V6 – Carbon Prestige: carbon-fibre twill + chamfered gold accents
# ----------------------------------------------------------------------------
def concept_carbon(base):
    img = base_layer(base, glow=0.10)
    s = 7
    cx_, cy_ = XX % s, YY % s
    horiz = (((XX // s) + (YY // s)) % 4) < 2
    tow = np.where(horiz, np.sin(np.pi * cy_ / s), np.sin(np.pi * cx_ / s))
    # anisotropic sheen: horizontal and vertical tows catch light differently
    light = 0.5 + 0.5 * np.cos((XX / W - YY / H) * np.pi * 1.4)
    shade = np.where(horiz, 0.55 + 0.45 * light, 0.95 - 0.45 * light) * (0.55 + 0.45 * tow)
    carbon = (base * 0.42 + 0.035)[None, None, :] * (0.55 + 0.75 * shade)[..., None]
    cmask = 0.10 + 0.90 * smoothstep(0.55, 1.05, R)
    img = blend(img, carbon, cmask * 0.9)
    # glossy clear-coat reflection band across the top
    gloss = np.exp(-((YY - 0.10 * H - XX * 0.08) / 70) ** 2) * cmask
    img = screen(img, np.array([1.0, 1.0, 1.0]), gloss * 0.06)
    # chamfered gold accents on the left / right sides and two corners
    segs = [
        (36, 360, 66, 330), (66, 330, 66, 750), (66, 750, 36, 720),
        (W - 36, 360, W - 66, 330), (W - 66, 330, W - 66, 750), (W - 66, 750, W - 36, 720),
        (W - 620, 30, W - 64, 30), (W - 64, 30, W - 30, 64), (W - 30, 64, W - 30, 300),
        (620, H - 30, 64, H - 30), (64, H - 30, 30, H - 64), (30, H - 64, 30, H - 300),
    ]
    lm = line_mask(segs, 2.0)
    sweep = 0.5 + 0.5 * np.sin(YY / H * np.pi * 2 + XX / W * 3)
    img = blend(img, gold_metal(0.3 + 0.65 * sweep), lm * 0.95)
    img = screen(img, GOLD_MID, gblur(lm, 5) * 0.25)
    return finish(img, seed=8, grain=0.006)


RENDERERS = {"V1": concept_a, "V2": concept_b, "V3": concept_arena,
             "V4": concept_glass, "V5": concept_c, "V6": concept_carbon}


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


def _sheet(rows, renders, title, tw, th, out_path):
    pad, head, left = 22, 110, 300
    sheet = Image.new("RGB", (left + 4 * (tw + pad) + pad, head + len(rows) * (th + pad) + 30),
                      (22, 22, 24))
    d = ImageDraw.Draw(sheet)
    label(d, (pad, 26), title, 32)
    for ci, c in enumerate(rows):
        for vi, v in enumerate(VARIANTS):
            x, y = left + pad + vi * (tw + pad), head + pad + ci * (th + pad)
            sheet.paste(draw_placeholders(renders[(c, v)], "center").resize((tw, th), Image.LANCZOS), (x, y))
            if ci == 0:
                label(d, (x, head - 16), f"{VARIANTS[v][0]}  {VARIANTS[v][1]}", 22)
        y = head + pad + ci * (th + pad)
        label(d, (pad, y + th / 2 - 40), f"{c}", 44)
        label(d, (pad, y + th / 2 + 14), CONCEPTS[c], 22, bold=False)
    sheet.save(out_path)


def make_previews(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    report, renders = [], {}
    for c in CONCEPTS:
        slug_c = f"{c}_{CONCEPTS[c].replace(' ', '_')}"
        for vi, v in enumerate(VARIANTS):
            img = render(c, v)
            renders[(c, v)] = img
            cr = center_contrast(img)
            report.append(f"{c} {CONCEPTS[c]:22s} {VARIANTS[v][0]:14s} white-text contrast (centre) = {cr:4.1f}:1")
            draw_placeholders(img, "center").save(
                os.path.join(out_dir, f"{slug_c}_{vi + 1}_{VARIANTS[v][2]}.png"))
        # one collection = one row of four, lightest -> darkest
        _sheet([c], renders, f"{c} – {CONCEPTS[c].upper()}  (logos = placeholders)", 640, 360,
               os.path.join(out_dir, f"10_collection_{slug_c}.png"))
        # split-screen simulation: four tournaments on one TV
        tv = Image.new("RGB", (W, H))
        for vi, v in enumerate(VARIANTS):
            q = draw_placeholders(renders[(c, v)], "center").resize((W // 2, H // 2), Image.LANCZOS)
            tv.paste(q, ((vi % 2) * W // 2, (vi // 2) * H // 2))
        dd = ImageDraw.Draw(tv)
        dd.line([(W // 2, 0), (W // 2, H)], fill=(0, 0, 0), width=4)
        dd.line([(0, H // 2), (W, H // 2)], fill=(0, 0, 0), width=4)
        tv.save(os.path.join(out_dir, f"20_split_screen_{slug_c}.png"))
        print(report[-4:], flush=True)
    _sheet(list(CONCEPTS), renders,
           "GENTING POKER CLOCK – 6 CONCEPTS x 4 COLOURS (logos = placeholders)", 480, 270,
           os.path.join(out_dir, "00_overview_24_previews.png"))
    with open(os.path.join(out_dir, "contrast_report.txt"), "w") as fh:
        fh.write("\n".join(report) + "\n")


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
