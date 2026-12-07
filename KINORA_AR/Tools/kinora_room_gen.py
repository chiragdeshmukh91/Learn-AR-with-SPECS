"""
KINORA premium bedroom generator.

Writes (offline, no sign-in needed):
  Assets/Textures/Kinora/*.png          tiling PBR textures (albedo + normal)
  Assets/GeneratedMeshes/Premium/*.glb  furniture, props and room shell, with UVs + tangents

All meshes are authored in CENTIMETRES (1 glTF unit = 1 cm in Lens Studio), +Y up,
furniture front facing +Z, origin at floor centre - the same footprint and key
heights (table tops 70 / 72 cm, wardrobe 160 cm, hanger hooks 108 cm) as the
original stand-in GLBs, so cue / checkmark anchors stay correct.

Each glTF material is a named slot only (K_Oak, K_Cream, ...). Lens Studio
materials with the real textures are assigned per slot after import.

Usage:  python -I Tools/kinora_room_gen.py  (from the project root)
"""
import json
import math
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEX_DIR = os.path.join(ROOT, "Assets", "Textures", "Kinora")
MESH_DIR = os.path.join(ROOT, "Assets", "GeneratedMeshes", "Premium")
RNG = np.random.default_rng(7)


# ----------------------------------------------------------------------------
# Textures
# ----------------------------------------------------------------------------

def value_noise(size, cells, seed, tile=True):
    """Smooth tileable value noise in [0,1], shape (size, size)."""
    rng = np.random.default_rng(seed)
    cx, cy = (cells, cells) if np.isscalar(cells) else cells
    grid = rng.random((cy, cx)).astype(np.float32)
    if tile:
        grid = np.concatenate([grid, grid[:1]], axis=0)
        grid = np.concatenate([grid, grid[:, :1]], axis=1)
    img = Image.fromarray((grid * 65535).astype(np.uint16).astype(np.int32), mode="I")
    big = img.resize((size + size // cx, size + size // cy), Image.BICUBIC)
    a = np.asarray(big, dtype=np.float32)[:size, :size] / 65535.0
    return np.clip(a, 0, 1)


def fbm(size, base_cells, octaves, seed, aspect=(1, 1)):
    acc = np.zeros((size, size), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        c = base_cells * (2 ** o)
        acc += amp * value_noise(size, (max(1, int(c * aspect[0])), max(1, int(c * aspect[1]))), seed + o * 31)
        tot += amp
        amp *= 0.5
    return acc / tot


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def save_rgb(arr, name):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").save(os.path.join(TEX_DIR, name), optimize=True)


def lerp_color(c0, c1, t):
    c0 = np.array(c0, np.float32)
    c1 = np.array(c1, np.float32)
    return c0 + (c1 - c0) * t[..., None]


def wood_field(size, seed, rows=1.0):
    """Oak grain: long streaks along U (x) with growth-ring waviness."""
    warp = fbm(size, 2, 3, seed, aspect=(1, 3)) - 0.5
    streak = fbm(size, 4, 4, seed + 5, aspect=(0.2, 14))  # stretched along x
    y = np.linspace(0, 1, size, endpoint=False)[:, None]
    rings = np.sin((y * 38 * rows + warp * 0.9) * 2 * math.pi) * 0.5 + 0.5
    rings = rings ** 4
    pores = (value_noise(size, (size // 24, size // 3), seed + 9) > 0.82).astype(np.float32)  # pores stretched along the grain (x)
    g = 0.5 * streak + 0.3 * rings + 0.2 * pores
    return np.clip(g, 0, 1)


def tex_oak():
    s = 1024
    g = wood_field(s, 11)
    col = lerp_color((200, 158, 110), (128, 86, 50), g)
    save_rgb(col, "T_Oak_Albedo.png")
    Image.fromarray(normal_from_height(g, 2.0), "RGB").save(os.path.join(TEX_DIR, "T_Oak_Normal.png"), optimize=True)


def tex_oak_floor():
    s = 1024
    planks = 6  # rows per tile
    out = np.zeros((s, s, 3), np.float32)
    height = np.zeros((s, s), np.float32)
    ph = s // planks
    rng = np.random.default_rng(3)
    for r in range(planks):
        g = wood_field(s, 100 + r, rows=0.5)[: ph, :]
        tint = rng.uniform(-0.08, 0.08)
        col = lerp_color((206, 166, 118), (140, 98, 60), np.clip(g + tint, 0, 1))
        hh = g * 0.6
        # butt joint position, staggered
        joint = int(rng.uniform(0.15, 0.85) * s)
        col[:, max(0, joint - 2): joint + 2] *= 0.72
        hh[:, max(0, joint - 2): joint + 2] = -1.0
        # bevel / gap along plank edges
        col[:3] *= 0.70
        col[-2:] *= 0.80
        hh[:3] = -1.0
        out[r * ph:(r + 1) * ph] = col
        height[r * ph:(r + 1) * ph] = hh
    save_rgb(out, "T_OakFloor_Albedo.png")
    Image.fromarray(normal_from_height(height, 1.6), "RGB").save(os.path.join(TEX_DIR, "T_OakFloor_Normal.png"), optimize=True)


def tex_linen():
    s = 512
    x = np.arange(s)[None, :]
    y = np.arange(s)[:, None]
    weave = (np.sin(x * 2 * math.pi / 4.0) * np.sin(y * 2 * math.pi / 4.0)) * 0.5 + 0.5
    slub = fbm(s, 8, 3, 21, aspect=(4, 0.5)) * 0.6 + fbm(s, 8, 3, 22, aspect=(0.5, 4)) * 0.4
    h = 0.55 * weave + 0.45 * slub
    v = 222 + (h - 0.5) * 40
    save_rgb(np.stack([v, v, v], -1), "T_Linen_Albedo.png")
    Image.fromarray(normal_from_height(h, 1.4), "RGB").save(os.path.join(TEX_DIR, "T_Linen_Normal.png"), optimize=True)


def tex_knit():
    s = 512
    x = np.arange(s)[None, :].astype(np.float32)
    y = np.arange(s)[:, None].astype(np.float32)
    col = 16.0
    u = (x % col) / col
    v = (y % 12.0) / 12.0
    # V-shaped stitch columns
    stitch = 1 - np.abs((v + np.abs(u - 0.5) * 0.9) % 1.0 - 0.5) * 2
    rib = np.sin(u * math.pi) ** 0.6
    h = np.clip(stitch * rib, 0, 1) * 0.85 + fbm(s, 16, 2, 33) * 0.15
    vcol = 205 + (h - 0.5) * 70
    save_rgb(np.stack([vcol, vcol, vcol], -1), "T_Knit_Albedo.png")
    Image.fromarray(normal_from_height(h, 2.4), "RGB").save(os.path.join(TEX_DIR, "T_Knit_Normal.png"), optimize=True)


def tex_plaster():
    s = 512
    h = fbm(s, 6, 5, 44)
    v = 236 + (h - 0.5) * 18
    save_rgb(np.stack([v, v, v], -1), "T_Plaster_Albedo.png")
    Image.fromarray(normal_from_height(h, 0.9), "RGB").save(os.path.join(TEX_DIR, "T_Plaster_Normal.png"), optimize=True)


def tex_rug():
    w, hgt = 1024, 768
    img = Image.new("RGB", (w, hgt), (232, 223, 204))
    d = ImageDraw.Draw(img)
    sage, oak, terra = (150, 168, 140), (176, 138, 96), (196, 142, 112)
    d.rectangle([28, 28, w - 29, hgt - 29], outline=sage, width=26)
    d.rectangle([76, 76, w - 77, hgt - 77], outline=oak, width=6)
    # quiet diamond lattice
    step = 96
    for i in range(-hgt, w + hgt, step):
        d.line([(i, 100), (i + hgt - 200, hgt - 100)], fill=(214, 204, 184), width=5)
        d.line([(i, hgt - 100), (i + hgt - 200, 100)], fill=(214, 204, 184), width=5)
    d.rectangle([0, 0, w, 99], fill=None)
    # centre medallion
    cx, cy = w // 2, hgt // 2
    d.ellipse([cx - 120, cy - 90, cx + 120, cy + 90], outline=sage, width=14)
    d.ellipse([cx - 60, cy - 44, cx + 60, cy + 44], fill=terra)
    # re-draw border band on top of lattice spill
    mask = Image.new("L", (w, hgt), 0)
    ImageDraw.Draw(mask).rectangle([100, 100, w - 101, hgt - 101], fill=255)
    base = Image.new("RGB", (w, hgt), (232, 223, 204))
    bd = ImageDraw.Draw(base)
    bd.rectangle([28, 28, w - 29, hgt - 29], outline=sage, width=26)
    bd.rectangle([76, 76, w - 77, hgt - 77], outline=oak, width=6)
    img = Image.composite(img, base, mask)
    arr = np.asarray(img, np.float32)
    pile = fbm(1024, 64, 2, 55)[:hgt, :w]
    arr *= (0.96 + pile[..., None] * 0.07)
    arr = np.asarray(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32)
    save_rgb(arr, "T_Rug_Albedo.png")
    Image.fromarray(normal_from_height(pile, 1.0), "RGB").save(os.path.join(TEX_DIR, "T_Rug_Normal.png"), optimize=True)


def tex_paper():
    w, h = 400, 560
    img = Image.new("RGB", (w, h), (250, 248, 242))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, w, 70], fill=(163, 177, 155))
    for i in range(4):
        y = 120 + i * 105
        d.rounded_rectangle([36, y, 84, y + 48], radius=8, outline=(120, 132, 114), width=5)
        d.rounded_rectangle([110, y + 14, 360, y + 34], radius=6, fill=(214, 210, 200))
    save_rgb(np.asarray(img, np.float32), "T_Checklist_Albedo.png")


def tex_window_sky():
    w, h = 512, 768
    y = np.linspace(0, 1, h)[:, None]
    top = np.array([196, 222, 240], np.float32)
    bot = np.array([255, 244, 222], np.float32)
    sky = top + (bot - top) * (y ** 0.8)[..., None]
    sky = np.repeat(sky, w, axis=1)
    # soft garden greenery in the lower third
    n = fbm(512, 6, 4, 77)[:, :w]
    n = np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((w, h)), np.float32) / 255
    horizon = 0.62 + (n - 0.5) * 0.25
    mask = np.clip((y - horizon) * 14, 0, 1)
    green = np.array([150, 176, 128], np.float32) * (0.85 + n[..., None] * 0.3)
    out = sky * (1 - mask[..., None]) + green * mask[..., None]
    out = np.asarray(Image.fromarray(out.astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), np.float32)
    save_rgb(out, "T_WindowView_Albedo.png")


def tex_art():
    w, h = 512, 384
    img = Image.new("RGB", (w, h), (240, 234, 222))
    d = ImageDraw.Draw(img)
    d.ellipse([300, 60, 380, 140], fill=(226, 190, 140))
    d.polygon([(0, 260), (140, 170), (260, 240), (380, 150), (512, 230), (512, 384), (0, 384)], fill=(163, 177, 155))
    d.polygon([(0, 310), (170, 250), (330, 300), (512, 260), (512, 384), (0, 384)], fill=(122, 140, 116))
    d.polygon([(0, 350), (240, 320), (512, 345), (512, 384), (0, 384)], fill=(190, 160, 120))
    img = img.filter(ImageFilter.GaussianBlur(1.0))
    save_rgb(np.asarray(img, np.float32), "T_Art_Albedo.png")


def tex_white_and_flat():
    Image.new("RGB", (4, 4), (255, 255, 255)).save(os.path.join(TEX_DIR, "T_White.png"))
    Image.new("RGB", (4, 4), (128, 128, 255)).save(os.path.join(TEX_DIR, "T_FlatNormal.png"))


# ----------------------------------------------------------------------------
# Geometry primitives (centimetres)
# ----------------------------------------------------------------------------

def rot_matrix(euler_deg):
    rx, ry, rz = [math.radians(a) for a in euler_deg]
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Ry @ Rx @ Rz


class Part:
    def __init__(self, p, n, uv, idx):
        self.p = np.asarray(p, np.float32)
        self.n = np.asarray(n, np.float32)
        self.uv = np.asarray(uv, np.float32)
        self.i = np.asarray(idx, np.uint32)

    def xf(self, pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        R = rot_matrix(rot).astype(np.float32)
        S = np.asarray(scale, np.float32)
        self.p = (self.p * S) @ R.T + np.asarray(pos, np.float32)
        n = (self.n / S) @ R.T
        self.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-8)
        return self


def rbox(size, r=0.5, seg=2, tile=60.0, uv_fit=False):
    """Rounded box centred at origin. UVs: planar per face in cm/tile, grain along the longer face axis."""
    hx, hy, hz = [s / 2.0 for s in size]
    h = np.array([hx, hy, hz], np.float32)
    r = float(min(r, hx * 0.99, hy * 0.99, hz * 0.99))
    inner = h - r
    P, N, U, I = [], [], [], []

    def samples(hh):
        if r <= 1e-4:
            return np.array([-hh, hh], np.float32)
        a = [hh - r + r * math.tan(math.radians(45.0 * k / seg)) for k in range(seg + 1)]
        mid = [-(hh - r), hh - r]
        lo = [-v for v in a[::-1]]
        pts = lo + mid + a
        out = []
        for v in pts:
            if not out or abs(v - out[-1]) > 1e-5:
                out.append(v)
        return np.array(out, np.float32)

    faces = [(0, 1), (0, -1), (1, 1), (1, -1), (2, 1), (2, -1)]
    for axis, sign in faces:
        a1, a2 = [a for a in range(3) if a != axis]
        s1, s2 = samples(h[a1]), samples(h[a2])
        base = len(P)
        for t2 in s2:
            for t1 in s1:
                q = np.zeros(3, np.float32)
                q[axis] = sign * h[axis]
                q[a1], q[a2] = t1, t2
                c = np.clip(q, -inner, inner)
                d = q - c
                ln = np.linalg.norm(d)
                nrm = d / ln if ln > 1e-6 else np.eye(3, dtype=np.float32)[axis] * sign
                pos = c + nrm * r if r > 1e-4 else q
                P.append(pos)
                N.append(nrm)
                if uv_fit:
                    U.append([(t1 / h[a1] + 1) / 2, 1 - (t2 / h[a2] + 1) / 2])
                else:
                    # grain along the longer of the two face axes
                    if h[a1] >= h[a2]:
                        U.append([t1 / tile, t2 / tile])
                    else:
                        U.append([t2 / tile, t1 / tile])
        n1, n2 = len(s1), len(s2)
        for j in range(n2 - 1):
            for i in range(n1 - 1):
                v0 = base + j * n1 + i
                v1, v2, v3 = v0 + 1, v0 + n1, v0 + n1 + 1
                tri = [v0, v1, v3, v0, v3, v2]
                # orient outward
                pa, pb, pc = P[tri[0]], P[tri[1]], P[tri[2]]
                fn = np.cross(pb - pa, pc - pa)
                if np.dot(fn, N[v0] + N[v3]) < 0:
                    tri = [v0, v3, v1, v0, v2, v3]
                I.extend(tri)
    return Part(P, N, U, I)


def lathe(profile, seg=24, tile=40.0, cap_top=False, cap_bottom=False):
    """Revolve [(radius, y), ...] (bottom to top) about +Y."""
    prof = np.asarray(profile, np.float32)
    P, N, U, I = [], [], [], []
    m = len(prof)
    # 2D normals of the profile
    tang = np.zeros_like(prof)
    tang[1:-1] = prof[2:] - prof[:-2]
    tang[0] = prof[1] - prof[0]
    tang[-1] = prof[-1] - prof[-2]
    n2 = np.stack([tang[:, 1], -tang[:, 0]], -1)
    n2 /= np.maximum(np.linalg.norm(n2, axis=1, keepdims=True), 1e-8)
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
    circ = 2 * math.pi * max(1e-3, float(prof[:, 0].max()))
    for k in range(seg + 1):
        a = 2 * math.pi * k / seg
        ca, sa = math.cos(a), math.sin(a)
        for j in range(m):
            r, y = prof[j]
            P.append([r * ca, y, r * sa])
            N.append([n2[j, 0] * ca, n2[j, 1], n2[j, 0] * sa])
            U.append([arc[j] / tile, k / seg * circ / tile])  # grain runs along the turned length
    for k in range(seg):
        for j in range(m - 1):
            a0 = k * m + j
            b0 = (k + 1) * m + j
            I.extend([a0, a0 + 1, b0 + 1, a0, b0 + 1, b0])
    part = Part(P, N, U, I)
    parts = [part]
    if cap_top:
        parts.append(disc(prof[-1, 0], seg, y=prof[-1, 1], up=True, tile=tile))
    if cap_bottom:
        parts.append(disc(prof[0, 0], seg, y=prof[0, 1], up=False, tile=tile))
    return merge(parts) if len(parts) > 1 else part


def disc(radius, seg, y=0.0, up=True, tile=40.0):
    P = [[0, y, 0]]
    N = [[0, 1 if up else -1, 0]]
    U = [[0.5, 0.5]]
    for k in range(seg + 1):
        a = 2 * math.pi * k / seg
        P.append([radius * math.cos(a), y, radius * math.sin(a)])
        N.append(N[0])
        U.append([radius * math.cos(a) / tile, radius * math.sin(a) / tile])
    I = []
    for k in range(seg):
        I.extend([0, k + 2, k + 1] if up else [0, k + 1, k + 2])
    return Part(P, N, U, I)


def cyl(radius, height, seg=16, tile=40.0, caps=True, r_top=None):
    rt = radius if r_top is None else r_top
    return lathe([(radius, 0), (rt, height)], seg, tile, cap_top=caps, cap_bottom=caps)


def ellipsoid(rx, ry, rz, seg=12, rings=8, tile=20.0):
    prof = [(math.sin(math.pi * j / rings), -math.cos(math.pi * j / rings)) for j in range(rings + 1)]
    p = lathe(prof, seg, tile)
    return p.xf(scale=(rx, ry, rz))


def tube(path, radius, seg=8, tile=20.0):
    pts = np.asarray(path, np.float32)
    m = len(pts)
    P, N, U, I = [], [], [], []
    ref = np.array([0, 1, 0], np.float32)
    length = 0.0
    for j in range(m):
        t = pts[min(j + 1, m - 1)] - pts[max(j - 1, 0)]
        t /= max(np.linalg.norm(t), 1e-8)
        ref = np.array([0, 1, 0], np.float32) if abs(t[1]) < 0.9 else np.array([0, 0, 1], np.float32)
        b = np.cross(t, ref)
        b /= np.linalg.norm(b)
        nn = np.cross(b, t)
        if j > 0:
            length += float(np.linalg.norm(pts[j] - pts[j - 1]))
        for k in range(seg + 1):
            a = 2 * math.pi * k / seg
            d = b * math.cos(a) + nn * math.sin(a)
            P.append(pts[j] + d * radius)
            N.append(d)
            U.append([k / seg * 2 * math.pi * radius / tile, length / tile])
    for j in range(m - 1):
        for k in range(seg):
            a0 = j * (seg + 1) + k
            b0 = (j + 1) * (seg + 1) + k
            I.extend([a0, b0, b0 + 1, a0, b0 + 1, a0 + 1])
    return Part(P, N, U, I)


def grid_surface(fn, nu, nv, tile=40.0):
    """Parametric surface fn(u,v)->xyz, u,v in [0,1]. Normals by finite difference."""
    P, U, I = [], [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            P.append(fn(i / nu, j / nv))
    P = np.asarray(P, np.float32)
    grid = P.reshape(nv + 1, nu + 1, 3)
    du = np.gradient(grid, axis=1)
    dv = np.gradient(grid, axis=0)
    n = np.cross(du, dv)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-8)
    N = n.reshape(-1, 3)
    for j in range(nv + 1):
        for i in range(nu + 1):
            U.append([P[j * (nu + 1) + i][0] / tile, P[j * (nu + 1) + i][1] / tile])
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            I.extend([a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1])
    return Part(P, N, U, I)


def double_sided(part):
    back = Part(part.p.copy(), -part.n, part.uv.copy(), part.i.reshape(-1, 3)[:, ::-1].reshape(-1))
    return merge([part, back])


def merge(parts):
    P, N, U, I = [], [], [], []
    off = 0
    for p in parts:
        P.append(p.p)
        N.append(p.n)
        U.append(p.uv)
        I.append(p.i + off)
        off += len(p.p)
    return Part(np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I))


# ----------------------------------------------------------------------------
# GLB writer
# ----------------------------------------------------------------------------

def tangents(part):
    p, n, uv, idx = part.p, part.n, part.uv, part.i.reshape(-1, 3)
    t = np.zeros_like(p)
    v0, v1, v2 = p[idx[:, 0]], p[idx[:, 1]], p[idx[:, 2]]
    w0, w1, w2 = uv[idx[:, 0]], uv[idx[:, 1]], uv[idx[:, 2]]
    e1, e2 = v1 - v0, v2 - v0
    d1, d2 = w1 - w0, w2 - w0
    r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    r = np.where(np.abs(r) < 1e-10, 1e-10, r)
    sdir = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / r[:, None]
    for k in range(3):
        np.add.at(t, idx[:, k], sdir)
    t = t - n * np.sum(n * t, axis=1, keepdims=True)
    ln = np.linalg.norm(t, axis=1, keepdims=True)
    fallback = np.cross(n, np.array([0, 1, 0], np.float32))
    fb2 = np.cross(n, np.array([1, 0, 0], np.float32))
    fallback = np.where(np.linalg.norm(fallback, axis=1, keepdims=True) < 1e-3, fb2, fallback)
    t = np.where(ln < 1e-6, fallback, t / np.maximum(ln, 1e-8))
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-8)
    return np.concatenate([t, np.ones((len(t), 1), np.float32)], axis=1).astype(np.float32)


def write_glb(path, name, groups):
    """groups: {material_slot_name: [Part, ...]} -> one mesh, one primitive per slot."""
    bin_chunks = []
    buffer_views, accessors, primitives, materials = [], [], [], []
    offset = 0

    def add_view(data, target):
        nonlocal offset
        b = data.tobytes()
        pad = (-len(b)) % 4
        bin_chunks.append(b + b"\x00" * pad)
        buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(b), "target": target})
        offset += len(b) + pad
        return len(buffer_views) - 1

    for slot, parts in groups.items():
        m = merge(parts)
        tan = tangents(m)
        pos = m.p.astype(np.float32)
        acc = {}
        for key, data, typ in (("POSITION", pos, "VEC3"), ("NORMAL", m.n.astype(np.float32), "VEC3"),
                               ("TANGENT", tan, "VEC4"), ("TEXCOORD_0", m.uv.astype(np.float32), "VEC2")):
            v = add_view(data, 34962)
            a = {"bufferView": v, "componentType": 5126, "count": int(len(data)), "type": typ}
            if key == "POSITION":
                a["min"] = pos.min(axis=0).tolist()
                a["max"] = pos.max(axis=0).tolist()
            accessors.append(a)
            acc[key] = len(accessors) - 1
        iv = add_view(m.i.astype(np.uint32), 34963)
        accessors.append({"bufferView": iv, "componentType": 5125, "count": int(len(m.i)), "type": "SCALAR"})
        materials.append({"name": slot, "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.0, "roughnessFactor": 0.6}})
        primitives.append({"attributes": acc, "indices": len(accessors) - 1, "material": len(materials) - 1})

    gltf = {
        "asset": {"version": "2.0", "generator": "kinora_room_gen.py"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": name, "mesh": 0}],
        "meshes": [{"name": name, "primitives": primitives}],
        "materials": materials,
        "buffers": [{"byteLength": offset}],
        "bufferViews": buffer_views,
        "accessors": accessors,
    }
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    binb = b"".join(bin_chunks)
    total = 12 + 8 + len(js) + 8 + len(binb)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack("<II", len(binb), 0x004E4942))
        f.write(binb)
    tris = sum(len(merge(p).i) // 3 for p in groups.values())
    allp = np.concatenate([merge(p).p for p in groups.values()])
    print(f"{os.path.basename(path):28s} slots={len(groups):2d} tris={tris:6d} "
          f"min={np.round(allp.min(0), 1).tolist()} max={np.round(allp.max(0), 1).tolist()}")


class Asset:
    def __init__(self, name):
        self.name = name
        self.g = {}

    def add(self, slot, part):
        self.g.setdefault(slot, []).append(part)
        return part

    def save(self):
        write_glb(os.path.join(MESH_DIR, self.name + ".glb"), self.name, self.g)


def taper_leg(r0, r1, h, seg=12):
    return lathe([(r0, 0), (r1, h)], seg, tile=60, cap_top=True, cap_bottom=True)


# ----------------------------------------------------------------------------
# Assets
# ----------------------------------------------------------------------------

def bedside_table():
    a = Asset("K_BedsideTable")  # 50 x 70 x 40, top at y=70
    a.add("K_Oak", rbox((50, 3, 40), r=0.9).xf((0, 68.5, 0)))
    a.add("K_Cream", rbox((44, 30, 35), r=0.6).xf((0, 52, -1.5)))
    for y, hh in ((59.6, 12.4), (44.6, 12.4)):
        a.add("K_Oak", rbox((40.5, hh, 1.6), r=0.5).xf((0, y, 16.6)))
        a.add("K_Brass", cyl(0.45, 1.4, 10).xf((0, y, 17.2), rot=(90, 0, 0)))
        a.add("K_Brass", ellipsoid(1.1, 1.1, 0.7, 12, 6).xf((0, y, 18.9)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            a.add("K_Oak", taper_leg(1.9, 1.25, 37.5).xf((sx * 19.5, 0, sz * 14.5)))
    a.save()


def dressing_table():
    a = Asset("K_DressingTable")  # 80 x 72 x 45, top at y=72
    a.add("K_Oak", rbox((80, 3, 45), r=0.9).xf((0, 70.5, 0)))
    a.add("K_Cream", rbox((74, 10, 40), r=0.6).xf((0, 64, -1.5)))
    for sx in (-1, 1):
        a.add("K_Oak", rbox((35, 8, 1.4), r=0.45).xf((sx * 18.3, 64, 18.9)))
        a.add("K_Brass", cyl(0.4, 1.2, 10).xf((sx * 18.3, 64, 19.5), rot=(90, 0, 0)))
        a.add("K_Brass", ellipsoid(1.0, 1.0, 0.6, 12, 6).xf((sx * 18.3, 64, 21.0)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            a.add("K_Oak", taper_leg(2.1, 1.35, 59).xf((sx * 36, 0, sz * 18.5)))
    # slim stretcher for stability look
    a.add("K_Oak", rbox((70, 2, 2), r=0.6).xf((0, 14, -18.5)))
    a.save()


def mirror():
    a = Asset("K_Mirror")  # 60 x 50 x 2, wall mounted
    t = 3.6
    a.add("K_Oak", rbox((60, t, 2.2), r=0.8).xf((0, t / 2, 0)))
    a.add("K_Oak", rbox((60, t, 2.2), r=0.8).xf((0, 50 - t / 2, 0)))
    a.add("K_Oak", rbox((t, 50 - 2 * t + 0.2, 2.2), r=0.8).xf((-30 + t / 2, 25, 0)))
    a.add("K_Oak", rbox((t, 50 - 2 * t + 0.2, 2.2), r=0.8).xf((30 - t / 2, 25, 0)))
    a.add("K_MirrorGlass", rbox((60 - 2 * t + 0.6, 50 - 2 * t + 0.6, 0.6), r=0.1, tile=60).xf((0, 25, 0.1)))
    a.add("K_Cream", rbox((58, 48, 0.6), r=0.1).xf((0, 25, -0.75)))
    a.save()


def wardrobe():
    a = Asset("K_Wardrobe")  # 80 x 160 x 45, open front
    for sx in (-1, 1):
        a.add("K_Cream", rbox((3, 152, 45), r=0.7).xf((sx * 38.5, 81, 0)))
    a.add("K_Oak", rbox((80, 3, 45), r=0.9).xf((0, 158.5, 0)))
    a.add("K_Oak", rbox((76, 5, 42), r=0.6).xf((0, 2.5, -1)))
    a.add("K_Cream", rbox((74, 2.5, 43), r=0.5).xf((0, 6.2, 0)))
    a.add("K_Sage", rbox((74.5, 152, 1.6), r=0.3).xf((0, 81, -21.6)))
    a.add("K_Cream", rbox((74, 2, 41), r=0.5).xf((0, 135, -1)))
    # rail + brackets
    a.add("K_Brass", cyl(1.15, 74, 16, caps=True).xf((-37, 106.9, 13), rot=(0, 0, -90)))
    for sx in (-1, 1):
        a.add("K_Brass", cyl(2.0, 1.0, 16).xf((sx * 36.6, 106.9, 13), rot=(0, 0, 90)))
    # folded knits on top shelf
    stacks = [(-22, ["K_KnitOat", "K_LinenSage", "K_KnitOat"]), (2, ["K_LinenCream", "K_KnitSage"]), (24, ["K_KnitOat", "K_LinenCream", "K_LinenSage"])]
    for x, cols in stacks:
        y = 136
        for i, slot in enumerate(cols):
            hh = 4.2
            a.add(slot, rbox((19 - i * 0.6, hh, 26), r=1.6, seg=2, tile=25).xf((x + (i % 2) * 0.6, y + hh / 2, 0)))
            y += hh - 0.2
    # woven basket below the clothes
    prof = [(0.1, 0), (10.5, 0), (11.5, 0.6), (12.5, 16), (12.8, 18), (12.0, 18.2), (11.0, 2), (0.1, 2)]
    a.add("K_Rattan", lathe(prof, 28, tile=12).xf((-21, 7.4, 2)))
    a.save()


def hanger(a, half_w, hook_top, bar_y, shoulder_drop=4.0):
    hk = hook_top
    a.add("K_Brass", tube([(0, hk - 6, 0), (0, hk - 1.5, 0), (0.6, hk - 0.2, 0), (2.0, hk, 0), (3.2, hk - 0.9, 0), (3.4, hk - 2.0, 0)], 0.22, 6))
    a.add("K_Oak", tube([(-half_w, bar_y - shoulder_drop, 0), (-half_w * 0.5, bar_y - shoulder_drop * 0.35, 0), (0, bar_y, 0),
                          (half_w * 0.5, bar_y - shoulder_drop * 0.35, 0), (half_w, bar_y - shoulder_drop, 0)], 0.75, 8))


def garment_top(a, slot, trim_slot, w, h_body, top_y, sleeve_len, collar_slot=None, cardigan=False):
    body_c = top_y - 5 - h_body / 2
    a.add(slot, rbox((w, h_body, 2.2), r=1.0, seg=2, tile=18).xf((0, body_c, 0)))
    for sx in (-1, 1):
        a.add(slot, rbox((w / 2 + 1, 5.5, 2.3), r=1.0, tile=18).xf((sx * w / 4, top_y - 3.2, 0), rot=(0, 0, -sx * 13)))
        a.add(slot, rbox((6.2, sleeve_len, 2.0), r=1.0, tile=18).xf((sx * (w / 2 + 2.2), top_y - 5 - sleeve_len / 2, -0.1), rot=(0, 0, sx * 5)))
        a.add(trim_slot, rbox((6.4, 3.0, 2.2), r=0.8, tile=18).xf((sx * (w / 2 + 2.2 + math.sin(math.radians(5)) * sleeve_len / 2 * 0), top_y - 5 - sleeve_len + 1.2, -0.1), rot=(0, 0, sx * 5)))
    a.add(trim_slot, rbox((w + 0.2, 3.2, 2.4), r=0.9, tile=18).xf((0, body_c - h_body / 2 + 1.4, 0)))
    if collar_slot:
        for sx in (-1, 1):
            a.add(collar_slot, rbox((6.5, 3.2, 0.6), r=0.25).xf((sx * 3.0, top_y - 2.6, 1.3), rot=(0, 0, sx * 28)))
    if cardigan:
        for sx in (-1, 1):
            a.add(slot, rbox((1.6, h_body - 2, 0.5), r=0.2, tile=18).xf((sx * 1.6, body_c + 1, 1.15)))
        for k in range(5):
            a.add("K_Oak", cyl(0.75, 0.5, 12).xf((-1.2, body_c + h_body / 2 - 6 - k * 8, 1.2), rot=(90, 0, 0)))
    else:
        a.add("K_LinenWhite", rbox((1.8, h_body + 4, 0.3), r=0.1).xf((0, body_c + 1, 1.15)))
        for k in range(6):
            a.add("K_LinenWhite", cyl(0.45, 0.35, 10).xf((0, body_c + h_body / 2 - 3 - k * 7, 1.3), rot=(90, 0, 0)))


def hanging_shirt():
    a = Asset("K_HangingShirt")  # x +-20, y 0..60
    hanger(a, 18.5, 60, 52.5)
    garment_top(a, "K_ShirtBlue", "K_ShirtBlue", 29, 42, 53, 38, collar_slot="K_ShirtBlue")
    a.save()


def hanging_cardigan():
    a = Asset("K_HangingCardigan")  # x +-21, y 0..62
    hanger(a, 19.5, 62, 54.5)
    garment_top(a, "K_KnitOat", "K_KnitBeige", 31, 44, 55, 40, cardigan=True)
    a.save()


def hanging_trousers():
    a = Asset("K_HangingTrousers")  # x +-18, y 0..50, clip hanger
    hk = 50
    a.add("K_Brass", tube([(0, hk - 6, 0), (0, hk - 1.5, 0), (0.6, hk - 0.2, 0), (2.0, hk, 0), (3.2, hk - 0.9, 0), (3.4, hk - 2.0, 0)], 0.22, 6))
    a.add("K_Oak", rbox((34, 2.2, 1.6), r=0.6).xf((0, 43.2, 0)))
    for sx in (-1, 1):
        a.add("K_Brass", rbox((2.2, 3.0, 2.2), r=0.3).xf((sx * 14, 41.2, 0)))
    a.add("K_Trouser", rbox((32, 4.0, 2.6), r=1.0, tile=18).xf((0, 38.4, 0)))
    for sx in (-1, 1):
        a.add("K_Trouser", rbox((15, 37, 2.3), r=1.0, tile=18).xf((sx * 8.2, 18.9, 0), rot=(0, 0, sx * 1.2)))
    a.add("K_Trouser", rbox((1.0, 30, 0.4), r=0.15).xf((-8.2, 18, 1.3)))
    a.add("K_Trouser", rbox((1.0, 30, 0.4), r=0.15).xf((8.2, 18, 1.3)))
    a.save()


def medication_organizer():
    a = Asset("K_MedicationOrganizer")  # 20 x 3 x 8
    a.add("K_Ceramic", rbox((20, 2.3, 8), r=0.6).xf((0, 1.15, 0)))
    pill_cols = ["K_PillA", "K_PillB"]
    for k in range(7):
        x = -8.58 + k * 2.86
        a.add("K_PillLid", rbox((2.6, 0.6, 7.4), r=0.25).xf((x, 2.6, 0.1)))
        a.add(pill_cols[k % 2], ellipsoid(0.55, 0.32, 0.85, 10, 6).xf((x - 0.2, 2.6, -1.4)))
        a.add("K_PillB", ellipsoid(0.42, 0.42, 0.42, 10, 6).xf((x + 0.4, 2.65, 1.2)))
    a.save()


def water_glass():
    a = Asset("K_WaterGlass")  # r 3.5, h 12
    outer = [(0.1, 0), (2.9, 0), (3.0, 0.15), (3.5, 12)]
    inner = [(3.3, 12), (2.75, 0.8), (0.1, 0.8)]
    a.add("K_Glass", lathe(outer + inner, 28, tile=10))
    a.add("K_Water", lathe([(0.1, 0.85), (2.73, 0.85), (3.15, 8.6), (0.1, 8.6)], 28, tile=10))
    a.save()


def checklist_card():
    a = Asset("K_ChecklistCard")  # 10 x 0.3 x 14
    a.add("K_Oak", rbox((10, 0.2, 14), r=0.08).xf((0, 0.1, 0)))
    a.add("K_Paper", rbox((9.0, 0.08, 12.6), r=0.02, uv_fit=True).xf((0, 0.24, 0.4)))
    a.add("K_Brass", rbox((3.6, 0.5, 1.2), r=0.2).xf((0, 0.3, -6.1)))
    a.save()


def comb():
    a = Asset("K_Comb")  # 18 x 1 x 4, lying flat
    a.add("K_Oak", rbox((18, 0.8, 1.3), r=0.35, tile=20).xf((0, 0.4, -1.3)))
    n = 28
    for k in range(n):
        x = -8.4 + k * (16.8 / (n - 1))
        L = 2.55 if k > 8 else 2.3
        a.add("K_Oak", rbox((0.32, 0.6, L), r=0.12, seg=1, tile=20).xf((x, 0.35, -0.65 + L / 2)))
    a.save()


def hairbrush():
    a = Asset("K_Hairbrush")  # 22 x 4 x 7, lying bristles up
    a.add("K_Oak", rbox((10.5, 2.0, 7.0), r=0.95, tile=20).xf((5.5, 1.0, 0)))
    a.add("K_Oak", rbox((12.0, 1.6, 3.0), r=0.75, tile=20).xf((-5.0, 0.8, 0)))
    a.add("K_Bristle", rbox((9.0, 0.5, 5.6), r=0.4).xf((5.5, 2.15, 0)))
    for i in range(7):
        for j in range(5):
            x = 5.5 - 3.6 + i * 1.2
            z = -2.2 + j * 1.1
            a.add("K_Bristle", cyl(0.12, 1.5, 5, caps=False).xf((x, 2.3, z)))
            a.add("K_Ceramic", ellipsoid(0.24, 0.24, 0.24, 6, 4).xf((x, 3.78, z)))
    a.save()


def spectacles():
    a = Asset("K_Spectacles")  # 14 x 4 x 5, standing, temples folded
    yc, zf = 2.05, 1.6
    for sx in (-1, 1):
        cx = sx * 3.35
        ring = [(cx + 2.55 * math.cos(t), yc + 1.85 * math.sin(t) * (0.9 if math.sin(t) > 0 else 1.0), zf)
                for t in np.linspace(0, 2 * math.pi, 33)]
        a.add("K_Tortoise", tube(ring, 0.28, 8, tile=6))
        a.add("K_Lens", ellipsoid(2.45, 1.75, 0.12, 20, 6).xf((cx, yc, zf)))
        a.add("K_Tortoise", rbox((0.9, 0.7, 0.9), r=0.2).xf((sx * 6.1, yc + 0.9, zf - 0.2)))
    a.add("K_Tortoise", tube([(-0.85, yc + 1.0, zf), (0, yc + 1.35, zf + 0.1), (0.85, yc + 1.0, zf)], 0.25, 8, tile=6))
    a.add("K_Tortoise", tube([(6.2, yc + 0.95, zf - 0.6), (6.0, yc + 0.95, -2.0), (5.0, yc + 0.95, -2.3), (-4.8, yc + 0.85, -2.3)], 0.22, 6, tile=6))
    a.add("K_Tortoise", tube([(-6.2, yc + 0.6, zf - 0.6), (-6.0, yc + 0.6, -1.4), (-5.0, yc + 0.55, -1.7), (4.8, yc + 0.5, -1.7)], 0.22, 6, tile=6))
    a.save()


# ---- room shell + bed + decor ---------------------------------------------

ROOM_X0, ROOM_X1 = -93.0, 150.0     # inner wall faces
ROOM_Z0, ROOM_Z1 = -108.0, 236.0
WALL_H, WALL_T = 262.0, 8.0
WIN_X0, WIN_X1, WIN_Y0, WIN_Y1 = 60.0, 126.0, 86.0, 216.0


def room_shell():
    a = Asset("K_RoomShell")
    cx, cz = (ROOM_X0 + ROOM_X1) / 2, (ROOM_Z0 + ROOM_Z1) / 2
    wx, wz = ROOM_X1 - ROOM_X0, ROOM_Z1 - ROOM_Z0
    a.add("K_OakFloor", rbox((wx, 2, wz), r=0.0, tile=130).xf((cx, -1.0, cz)))
    # back wall (sage accent) with window opening
    zb = ROOM_Z0 - WALL_T / 2
    def wall_box(x0, x1, y0, y1, slot="K_WallSage"):
        a.add(slot, rbox((x1 - x0, y1 - y0, WALL_T), r=0.0, tile=200).xf(((x0 + x1) / 2, (y0 + y1) / 2, zb)))
    wall_box(ROOM_X0 - WALL_T, WIN_X0, 0, WALL_H)
    wall_box(WIN_X1, ROOM_X1 + WALL_T, 0, WALL_H)
    wall_box(WIN_X0, WIN_X1, 0, WIN_Y0)
    wall_box(WIN_X0, WIN_X1, WIN_Y1, WALL_H)
    # side + rear walls (cream plaster)
    a.add("K_WallCream", rbox((WALL_T, WALL_H, wz + 2 * WALL_T), r=0.0, tile=200).xf((ROOM_X0 - WALL_T / 2, WALL_H / 2, cz)))
    a.add("K_WallCream", rbox((WALL_T, WALL_H, wz + 2 * WALL_T), r=0.0, tile=200).xf((ROOM_X1 + WALL_T / 2, WALL_H / 2, cz)))
    a.add("K_WallCream", rbox((wx, WALL_H, WALL_T), r=0.0, tile=200).xf((cx, WALL_H / 2, ROOM_Z1 + WALL_T / 2)))
    # skirting boards
    sk = "K_Paint"
    a.add(sk, rbox((wx, 9, 1.4), r=0.3).xf((cx, 4.5, ROOM_Z0 + 0.7)))
    a.add(sk, rbox((wx, 9, 1.4), r=0.3).xf((cx, 4.5, ROOM_Z1 - 0.7)))
    a.add(sk, rbox((1.4, 9, wz), r=0.3).xf((ROOM_X0 + 0.7, 4.5, cz)))
    a.add(sk, rbox((1.4, 9, wz), r=0.3).xf((ROOM_X1 - 0.7, 4.5, cz)))
    # window: frame, mullions, sill, view
    fz = ROOM_Z0 - 3.0
    fw = 5.0
    a.add(sk, rbox((WIN_X1 - WIN_X0 + 2 * fw, fw, 7), r=0.5).xf(((WIN_X0 + WIN_X1) / 2, WIN_Y1 + fw / 2 - 1, fz)))
    a.add(sk, rbox((fw, WIN_Y1 - WIN_Y0 + 2 * fw, 7), r=0.5).xf((WIN_X0 - fw / 2 + 1, (WIN_Y0 + WIN_Y1) / 2, fz)))
    a.add(sk, rbox((fw, WIN_Y1 - WIN_Y0 + 2 * fw, 7), r=0.5).xf((WIN_X1 + fw / 2 - 1, (WIN_Y0 + WIN_Y1) / 2, fz)))
    a.add(sk, rbox((3.0, WIN_Y1 - WIN_Y0, 4), r=0.4).xf(((WIN_X0 + WIN_X1) / 2, (WIN_Y0 + WIN_Y1) / 2, fz - 1)))
    a.add(sk, rbox((WIN_X1 - WIN_X0, 3.0, 4), r=0.4).xf(((WIN_X0 + WIN_X1) / 2, WIN_Y0 + (WIN_Y1 - WIN_Y0) * 0.62, fz - 1)))
    a.add("K_Oak", rbox((WIN_X1 - WIN_X0 + 16, 3.0, 13), r=0.8).xf(((WIN_X0 + WIN_X1) / 2, WIN_Y0 - 1.5, ROOM_Z0 + 2.5)))
    a.add("K_WindowView", rbox((WIN_X1 - WIN_X0, WIN_Y1 - WIN_Y0, 0.2), r=0.0, uv_fit=True).xf(((WIN_X0 + WIN_X1) / 2, (WIN_Y0 + WIN_Y1) / 2, ROOM_Z0 - 6.5)))
    # curtain rod + sheer linen curtains
    a.add("K_Brass", cyl(1.0, (ROOM_X1 - 3) - (WIN_X0 - 32), 14).xf((WIN_X0 - 32, WIN_Y1 + 22, ROOM_Z0 + 9), rot=(0, 0, -90)))
    for x in (WIN_X0 - 32, ROOM_X1 - 3):
        a.add("K_Brass", ellipsoid(2.0, 2.0, 2.0, 12, 8).xf((x, WIN_Y1 + 22, ROOM_Z0 + 9)))
    for x0, x1 in ((WIN_X0 - 28, WIN_X0 + 6), (WIN_X1 - 4, ROOM_X1 - 4)):
        def curtain(u, v, x0=x0, x1=x1):
            x = x0 + (x1 - x0) * u
            y = 3 + (WIN_Y1 + 20 - 3) * v
            z = ROOM_Z0 + 9 + math.sin(u * math.pi * 7) * (2.2 + 0.8 * (1 - v))
            return (x, y, z)
        a.add("K_Curtain", double_sided(grid_surface(curtain, 56, 6, tile=40)))
    # framed print above wardrobe area
    ax0, ax1, ay0, ay1 = -60.0, -10.0, 178.0, 215.0
    a.add("K_Oak", rbox((ax1 - ax0 + 4, ay1 - ay0 + 4, 2.4), r=0.5).xf(((ax0 + ax1) / 2, (ay0 + ay1) / 2, ROOM_Z0 + 1.2)))
    a.add("K_Art", rbox((ax1 - ax0 - 2, ay1 - ay0 - 2, 0.3), r=0.0, uv_fit=True).xf(((ax0 + ax1) / 2, (ay0 + ay1) / 2, ROOM_Z0 + 2.5)))
    a.save()


def rug():
    a = Asset("K_Rug")  # 170 x 115, under the seated area
    a.add("K_Rug", rbox((170, 0.8, 115), r=0.35, uv_fit=True).xf((0, 0.4, 0)))
    a.save()


def bed():
    a = Asset("K_Bed")  # 166 x 205, foot at local z=0, headboard at z=+210
    L, W = 205.0, 166.0
    zc = L / 2
    a.add("K_Oak", rbox((W, 20, L), r=1.5).xf((0, 18, zc)))
    for sx in (-1, 1):
        for z in (6, L - 6):
            a.add("K_Oak", taper_leg(3.2, 2.4, 9).xf((sx * (W / 2 - 6), 0, z)))
    a.add("K_LinenWhite", rbox((158, 20, 198), r=5, seg=3, tile=30).xf((0, 38, zc)))
    # duvet: thick quilt draped over the sides, folded back near the pillows
    a.add("K_LinenCream", rbox((W + 2, 20, 150), r=6, seg=3, tile=30).xf((0, 44, 2 + 75)))
    a.add("K_LinenCream", rbox((W + 2, 9, 26), r=4.5, seg=3, tile=30).xf((0, 55.5, 152 + 2)))
    # sage knit throw across the foot
    a.add("K_KnitSage", rbox((W + 4, 3, 48), r=1.4, seg=2, tile=22).xf((0, 55.0, 30)))
    for sx in (-1, 1):
        a.add("K_KnitSage", rbox((3, 26, 48), r=1.4, seg=2, tile=22).xf((sx * (W / 2 + 2.5), 42.5, 30)))
    # pillows
    for sx in (-1, 1):
        a.add("K_LinenWhite", rbox((64, 16, 42), r=7, seg=3, tile=30).xf((sx * 36, 58, 183), rot=(-18, 0, 0)))
        a.add("K_LinenSage", rbox((44, 34, 13), r=6, seg=3, tile=30).xf((sx * 30, 66, 166), rot=(-14, sx * 4, 0)))
    a.add("K_KnitOat", rbox((38, 26, 11), r=5, seg=3, tile=22).xf((0, 62, 160), rot=(-12, 0, 0)))
    # channel-tufted upholstered headboard with oak frame
    for k in range(6):
        x = -W / 2 - 2 + 14.5 + k * 29
        a.add("K_LinenSage", rbox((28, 104, 10), r=4.5, seg=3, tile=30).xf((x, 86, L + 5)))
    a.add("K_Oak", rbox((W + 10, 4, 13), r=1.2).xf((0, 140, L + 5)))
    a.save()


def floor_lamp():
    a = Asset("K_FloorLamp")
    a.add("K_Brass", lathe([(0.1, 0), (15, 0), (15.5, 0.8), (14, 2.4), (2, 3.2), (0.1, 3.2)], 32, tile=20))
    a.add("K_Brass", cyl(1.1, 138, 12).xf((0, 3, 0)))
    shade = lathe([(21, 0), (16, 26)], 40, tile=30)
    a.add("K_Shade", double_sided(shade).xf((0, 132, 0)))
    a.add("K_Bulb", ellipsoid(4, 5.5, 4, 16, 8).xf((0, 142, 0)))
    a.save()


def plant():
    a = Asset("K_Plant")
    pot = [(0.1, 0), (11, 0), (12, 1), (15.5, 30), (16, 32), (14.6, 32.4), (14.2, 29), (0.1, 29)]
    a.add("K_Ceramic", lathe(pot, 36, tile=30))
    a.add("K_Soil", disc(14.2, 24, y=28.5, up=True))
    rng = np.random.default_rng(12)
    stems = []
    for k in range(9):
        ang = k / 9 * 2 * math.pi + rng.uniform(-0.3, 0.3)
        h = rng.uniform(55, 115)
        lean = rng.uniform(6, 18)
        top = (math.cos(ang) * lean, 29 + h, math.sin(ang) * lean)
        mid = (top[0] * 0.4, 29 + h * 0.55, top[2] * 0.4)
        stems.append(tube([(0, 29, 0), mid, top], 0.45, 6, tile=20))
        for j in range(3):
            t = 0.55 + j * 0.2
            px = top[0] * t + rng.uniform(-3, 3)
            pz = top[2] * t + rng.uniform(-3, 3)
            py = 29 + h * t + rng.uniform(-4, 4)
            leaf = ellipsoid(6.5, 0.6, 11.5, 12, 6)
            yaw = math.degrees(ang) + rng.uniform(-60, 60)
            a.add("K_Leaf", leaf.xf((px, py, pz), rot=(rng.uniform(-40, -10), -yaw + 90, rng.uniform(-15, 15))))
    a.add("K_Stem", merge(stems))
    a.save()


def tex_contact_shadow():
    """Soft rounded-rectangle contact shadow (RGBA, black with alpha falloff)."""
    s = 256
    m = Image.new("L", (s, s), 0)
    ImageDraw.Draw(m).rounded_rectangle([40, 40, s - 41, s - 41], radius=40, fill=255)
    m = m.filter(ImageFilter.GaussianBlur(22))
    a = (np.asarray(m, np.float32) * 0.85).astype(np.uint8)
    rgba = np.zeros((s, s, 4), np.uint8)
    rgba[..., 3] = a
    Image.fromarray(rgba, "RGBA").save(os.path.join(TEX_DIR, "T_ContactShadow.png"), optimize=True)


def shadow_quad():
    a = Asset("K_ShadowQuad")  # unit quad on XZ, facing +Y, UV 0..1
    P = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5]]
    N = [[0, 1, 0]] * 4
    U = [[0, 0], [1, 0], [1, 1], [0, 1]]
    a.add("K_ContactShadow", Part(P, N, U, [0, 2, 1, 0, 3, 2]))
    a.save()


def main():
    os.makedirs(TEX_DIR, exist_ok=True)
    os.makedirs(MESH_DIR, exist_ok=True)
    which = sys.argv[1:] or ["tex", "mesh"]
    if "tex" in which:
        tex_white_and_flat(); tex_oak(); tex_oak_floor(); tex_linen(); tex_knit(); tex_plaster()
        tex_rug(); tex_paper(); tex_window_sky(); tex_art(); tex_contact_shadow()
        print("textures ->", TEX_DIR)
    if "mesh" in which:
        for fn in (bedside_table, dressing_table, mirror, wardrobe, hanging_shirt, hanging_cardigan, hanging_trousers,
                   medication_organizer, water_glass, checklist_card, comb, hairbrush, spectacles,
                   room_shell, rug, bed, floor_lamp, plant, shadow_quad):
            fn()


if __name__ == "__main__":
    main()
