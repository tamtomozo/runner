# 床・穴・障害物・小物・死神・遠景・主人公を Blender で組み立てて models/ に書き出す
# 使い方: Blender のスクリプト画面か Blender MCP から
#   exec(compile(open(r'...\tools\build_stage.py', encoding='utf-8').read(), r'...\tools\build_stage.py', 'exec'))
# 出力: models/stage.js（ゲームが読む）、models/stage.blend（Blender で開いて見る用）
#
# 1マス = 1m（主人公だけは px）。x = 進む向き、y = 奥、z = 上。原点はマスの中心の床面。
# 材質は名前でゲーム側（js/draw3d/materials.js の matFor）と対応する: stone = 光を受ける、glow = 自分で光る、liquid = 血の沼、
# portal = 終点の門の中
import base64, math, os, random, tempfile
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'models')
SCENE = 'RunnerStage'
MATS = ['stone', 'glow', 'liquid', 'portal']

BONE, BONE_D, BLOOD = '#EDE4D3', '#A99C88', '#C81F36'
IRON, IRON_L = '#3A3350', '#6B6088'
WHITE = '#FFFFFF'


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


class Part:
    """面ごとに色と材質を持つメッシュ"""

    def __init__(self, gloss=None):
        self.gloss = gloss   # 色 → ツヤ（0〜1）の表。頂点色の4つ目に入れる。主人公・骨ボード・ドリンクが使う
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Color')

    def face(self, pts, color, mat='stone', k=1.0, shade=None):
        f = self.bm.faces.new([self.bm.verts.new(p) for p in pts])
        f.material_index = MATS.index(mat)
        flat = None if callable(color) else lin(color)   # 色は '#rrggbb' か、場所から色を決める関数
        for l in f.loops:
            q = k * (shade(l.vert.co) if shade else 1)
            c = flat or color(l.vert.co)
            l[self.col] = (c[0] * q, c[1] * q, c[2] * q, self.shine(color))
        return f

    def slab(self, x0, x1, y0, y1, z0, z1, color, mat='stone', ch=0.02, k=1.0, shade=None, bottom=False):
        """上の縁を面取りした箱"""
        a = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        b = [(x0 + ch, y0 + ch), (x1 - ch, y0 + ch), (x1 - ch, y1 - ch), (x0 + ch, y1 - ch)]
        zc = z1 - ch
        self.face([(*p, z1) for p in b], color, mat, k, shade)
        for i in range(4):
            j = (i + 1) % 4
            if ch:
                self.face([(*a[i], zc), (*a[j], zc), (*b[j], z1), (*b[i], z1)], color, mat, k * 1.12, shade)
            self.face([(*a[i], z0), (*a[j], z0), (*a[j], zc), (*a[i], zc)], color, mat, k * 0.85, shade)
        if bottom:
            self.face([(*p, z0) for p in reversed(a)], color, mat, k * 0.6, shade)

    def cone(self, x, y, z0, z1, r0, r1, n, color, mat='stone', k=1.0, shade=None):
        ring = lambda r, z: [(x + r * math.cos((i + 0.5) * math.tau / n), y + r * math.sin((i + 0.5) * math.tau / n), z) for i in range(n)]
        a = ring(r0, z0)
        if r1:
            b = ring(r1, z1)
            for i in range(n):
                j = (i + 1) % n
                self.face([a[i], a[j], b[j], b[i]], color, mat, k, shade)
            self.face(b, color, mat, k * 1.1, shade)
        else:
            for i in range(n):
                self.face([a[i], a[(i + 1) % n], (x, y, z1)], color, mat, k, shade)

    def ball(self, x, y, z, r, color, mat='stone', scale=(1, 1, 1), sub=1, k=1.0):
        old = set(self.bm.faces)
        bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=r,
                                   matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*scale, 1)))
        c = lin(color)
        for f in set(self.bm.faces) - old:
            f.material_index = MATS.index(mat)
            for l in f.loops:
                l[self.col] = (c[0] * k, c[1] * k, c[2] * k, self.shine(color))

    def shine(self, color):
        return 1 if self.gloss is None else self.gloss.get(color, 0)

    def copy(self):
        p = Part.__new__(Part)
        p.gloss = self.gloss
        p.bm = self.bm.copy()
        p.col = p.bm.loops.layers.float_color['Color']
        return p


# ---- 床 ----
def floor(seed, rects):
    """石畳。色はゲーム側で市松に塗り分けるので、ここでは白の濃淡だけ"""
    rnd, p = random.Random(seed), Part()
    e = 0.5
    p.face([(-e, -e, -0.035), (e, -e, -0.035), (e, e, -0.035), (-e, e, -0.035)], WHITE, k=0.22)
    for x0, x1, y0, y1 in rects:
        g = 0.011
        p.slab(x0 - e + g, x1 - e - g, y0 - e + g, y1 - e - g, -0.035, 0, WHITE, ch=0.022, k=rnd.uniform(0.92, 1.04))
    return p


def swamp():
    p, e = Part(), 0.5
    p.face([(-e, -e, -0.06), (e, -e, -0.06), (e, e, -0.06), (-e, e, -0.06)], WHITE, 'liquid')
    for x, y, r in [(-0.28, 0.17, 0.05), (0.2, -0.2, 0.065), (0.31, -0.08, 0.035)]:
        p.cone(x, y, -0.06, -0.06 + r * 0.8, r, r * 0.55, 7, '#B3203A')
    return p


def chevron(p, cx, w, reach, th, z0, z1, color, turn=False, half=0.32):
    """進む向き（turn なら奥）を指す山形"""
    for sg in (1, -1):
        pts = [(cx + reach, 0), (cx - w, sg * half), (cx - w - th, sg * half), (cx + reach - th, 0)]
        if sg < 0:
            pts.reverse()
        if turn:
            pts = [(-y, x) for x, y in pts]
        top = [(*q, z1) for q in pts]
        p.face(top, color, 'glow')
        for i in range(4):
            a, b = pts[i], pts[(i + 1) % 4]
            p.face([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], color, 'glow', 0.45)


def boost():
    p, e = Part(), 0.5
    p.slab(-e, e, -e, e, -0.2, 0, '#8A5410', ch=0.03)
    for y in (-0.44, 0.44):
        p.slab(-e, e, y - 0.035, y + 0.035, 0, 0.03, '#E0A233', ch=0.012)
    for cx in (-0.25, 0.25):
        chevron(p, cx, 0.09, 0.13, 0.12, 0, 0.035, '#FFE98A')
    return p


def pad():
    p, e = Part(), 0.5
    p.slab(-e, e, -e, e, -0.2, 0, '#5A1798', ch=0.03)
    p.cone(0, 0, 0, 0.05, 0.47, 0.44, 12, '#7C20C9')
    n = 24
    for i in range(n):
        a, b = i * math.tau / n, (i + 1) * math.tau / n
        q = lambda r, t: (r * math.cos(t), r * math.sin(t), 0.056)
        p.face([q(0.375, a), q(0.42, a), q(0.42, b), q(0.375, b)], '#E8B8FF', 'glow')
    for cx in (-0.13, 0.11):
        chevron(p, cx, 0.07, 0.11, 0.1, 0.05, 0.085, '#F3D6FF', turn=True, half=0.23)
    return p


def goal():
    p = Part()
    for i in range(2):
        x = i * 0.5 - 0.5
        p.slab(x + 0.005, x + 0.495, -0.495, 0.495, -0.2, 0, BLOOD if i else BONE, ch=0.02)
    return p


# ---- 穴 ----
DEPTH = 2.4


def pit_wall():
    """奥の壁（手前向き）。左の壁はゲーム側で90度回して使う。下ほど闇に沈む"""
    rnd, p = random.Random(7), Part()
    fade = lambda co: max(0.03, 1 - (-co.z / DEPTH) * 1.25) ** 1.6
    y = 0.5
    p.face([(-0.5, y, -DEPTH), (0.5, y, -DEPTH), (0.5, y, 0), (-0.5, y, 0)], '#171026', shade=fade)
    h, n = 0.24, 10
    for r in range(n):
        z1, z0 = -r * h - 0.012, -(r + 1) * h + 0.012
        cuts = [-0.5, 0.0, 0.5] if r % 2 else [-0.5, -0.22, 0.28, 0.5]
        for a, b in zip(cuts, cuts[1:]):
            x0, x1, d = a + 0.012, b - 0.012, rnd.uniform(0.012, 0.05)
            k = rnd.uniform(0.8, 1.2)
            q = y - d
            p.face([(x0, q, z0), (x1, q, z0), (x1, q, z1), (x0, q, z1)], '#5A4A7C', k=k, shade=fade)
            p.face([(x0, q, z1), (x1, q, z1), (x1, y, z1), (x0, y, z1)], '#8371AB', k=k, shade=fade)
            p.face([(x1, q, z0), (x1, y, z0), (x1, y, z1), (x1, q, z1)], '#46395F', k=k, shade=fade)
    return p


def pit_bottom():
    rnd, p, e = random.Random(3), Part(), 0.5
    p.face([(-e, -e, -DEPTH), (e, -e, -DEPTH), (e, e, -DEPTH), (-e, e, -DEPTH)], '#07040D')
    rise = lambda co: 0.12 + 0.5 * max(0, (co.z + DEPTH) / 0.9)
    for x, y in [(-0.27, 0.2), (0.22, 0.3), (0.0, -0.12), (0.32, -0.28), (-0.3, -0.33)]:
        p.cone(x + rnd.uniform(-0.05, 0.05), y, -DEPTH, -DEPTH + rnd.uniform(0.55, 0.95), 0.085, 0, 5, '#8E3448', shade=rise)
    return p


def pit_edge():
    """穴の縁の赤い警告線"""
    p = Part()
    p.slab(-0.5, 0.5, -0.034, 0.034, 0, 0.03, '#E0243C', 'glow', ch=0)
    p.face([(-0.5, -0.011, 0.032), (0.5, -0.011, 0.032), (0.5, 0.011, 0.032), (-0.5, 0.011, 0.032)], '#FF8FA0', 'glow')
    return p


# ---- 障害物 ----
def skull(p, x, y, z, r):
    """手前右上から見る前提で、顔をそちらへ向ける"""
    p.ball(x, y, z, r, BONE, scale=(1, 1, 0.95), sub=2)
    f = Vector((0.45, -0.8, 0.25)).normalized()
    side = Vector((0.87, 0.49, 0)).normalized()
    c = Vector((x, y, z))
    j = c + f * r * 0.6 + Vector((0, 0, -r * 0.75))
    p.ball(*j, r * 0.52, BONE_D, scale=(1, 1, 0.8))
    for sg in (1, -1):
        q = c + f * r * 0.78 + side * sg * r * 0.4
        p.ball(*q, r * 0.29, '#090710')


def hurdle(kind):
    rnd, p = random.Random(11 + kind), Part()
    base = lambda co: 0.55 + 0.45 * min(1, max(0, co.z / 0.5))
    # 鉄の槍と台石
    for i, y in enumerate((-0.4, 0.0, 0.4)):
        p.slab(-0.13, 0.13, y - 0.075, y + 0.075, 0, 0.1, '#544A6C', ch=0.025, shade=base)
        p.cone(0, y, 0.1, 0.74, 0.042, 0.042, 6, IRON_L, shade=base)
        if kind == 1 and i == 1:
            skull(p, 0, y, 0.80, 0.125)
        else:
            p.cone(0, y, 0.72, 0.76, 0.075, 0.075, 6, IRON)
            p.cone(0, y, 0.76, 0.90, 0.066, 0, 6, BONE, k=1.5)
    # 骨白と血赤の石の横木（1マス幅いっぱい。隣の列とつながって見える）
    for i in range(4):
        y0 = -0.5 + i / 4
        j = rnd.uniform(-0.012, 0.012)
        p.slab(-0.165 + j, 0.165 + j, y0 + 0.006, y0 + 0.244, 0.30, 0.715 + rnd.uniform(-0.012, 0.005),
               BONE if i % 2 else BLOOD, ch=0.035, k=rnd.uniform(0.94, 1.04), shade=base, bottom=True)
    return p


def cut(part, upper):
    """大鎌で斜めに斬った片割れ"""
    p = part.copy()
    bm = p.bm
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    n = Vector((0.25, 0.55, 1)).normalized()
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0.5), plane_no=n,
                               clear_inner=upper, clear_outer=not upper)
    edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_valid]
    new = bmesh.ops.holes_fill(bm, edges=edges, sides=0)['faces']
    c = lin('#5EF2E8')   # 切り口は霊光の色
    for f in new:
        f.material_index = MATS.index('glow')
        if (f.normal.dot(n) > 0) == upper:
            f.normal_flip()
        for l in f.loops:
            l[p.col] = (*[v * 0.8 for v in c], 1)
    return p


# ---- 細長いもの・板を作る道具 ----
def tube(p, pts, radii, n, color, mat='stone', k=1.0, shade=None):
    """点をつないだ管。半径 0 の端はとがる"""
    pts = [Vector(q) for q in pts]
    rings, u = [], None
    for i, q in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if u is None:
            u = d.cross(Vector((0.3, 1, 0.1))).normalized()
        u = (u - d * u.dot(d)).normalized()
        w = d.cross(u)
        rings.append([q + (u * math.cos(a) + w * math.sin(a)) * radii[i] for a in ((j + 0.5) * math.tau / n for j in range(n))])
    for i in range(len(pts) - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(n):
            m = (j + 1) % n
            if radii[i + 1] == 0:
                p.face([a[j], a[m], pts[i + 1]], color, mat, k, shade)
            elif radii[i] == 0:
                p.face([pts[i], b[m], b[j]], color, mat, k, shade)
            else:
                p.face([a[j], a[m], b[m], b[j]], color, mat, k, shade)
    if radii[-1]:
        p.face(rings[-1], color, mat, k, shade)
    if radii[0]:
        p.face(rings[0][::-1], color, mat, k, shade)


def prism(p, poly, y0, y1, color, mat='stone', k=1.0, shade=None, side=None):
    """正面（手前）から見た形 (x, z) を奥行き方向に伸ばした板。poly は左回り"""
    p.face([(x, y0, z) for x, z in poly], color, mat, k, shade)
    for i in range(len(poly)):
        (ax, az), (bx, bz) = poly[i], poly[(i + 1) % len(poly)]
        p.face([(bx, y0, bz), (ax, y0, az), (ax, y1, az), (bx, y1, bz)], side or color, mat, k, shade)


def lathe(p, prof, n, color, mat='stone', k=1.0, shade=None, wob=None):
    """(半径, 高さ) の列を回した形。wob(角度番号, 段) で点を動かせる"""
    def pt(i, j):
        r, z = prof[i]
        a = j * math.tau / n
        q = Vector((r * math.cos(a), r * math.sin(a), z))
        return wob(q, j % n, i) if wob else q
    for i in range(len(prof) - 1):
        for j in range(n):
            f = [pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)]
            if prof[i][0] == 0:
                f = [f[0], f[2], f[3]]
            elif prof[i + 1][0] == 0:
                f = f[:3]
            p.face(f, color, mat, k, shade)


def since(p, mark, m):
    """mark 番目より後に足した点をまとめて動かす"""
    for v in list(p.bm.verts)[mark:]:
        v.co = m @ v.co


def mixc(a, b, f):
    a, b = lin(a), lin(b)
    return lambda co: [x + (y - x) * max(0, min(1, f(co))) for x, y in zip(a, b)]


def facing(f):
    """手前 (-y) を向いた物を f の向きへ回す行列"""
    f = Vector(f).normalized()
    x = (-f).cross(Vector((0, 0, 1))).normalized()
    z = x.cross(-f).normalized()
    return Matrix((x, -f, z)).transposed().to_4x4()


def skull2(p, c, r, f, eyes=None, fine=False):
    """大きめの頭蓋骨。eyes に色を渡すと眼窩の奥に光る瞳を置く。fine = 細かく分割（滑らかにする部品用）"""
    sub = 3 if fine else 2
    mark = len(p.bm.verts)
    dark = '#090710'
    p.ball(0, 0, 0, r, BONE, scale=(0.92, 1.02, 0.95), sub=sub)
    p.ball(0, -r * 0.5, -r * 0.62, r * 0.62, BONE, scale=(0.95, 0.85, 0.62), sub=2, k=0.95)
    p.slab(-r * 0.42, r * 0.42, -r * 1.02, -r * 0.3, -r * 1.22, -r * 0.92, BONE_D, ch=r * 0.06)
    for i in range(4):
        x = (i - 1.5) * r * 0.24
        p.slab(x - r * 0.09, x + r * 0.09, -r * 1.06, -r * 0.6, -r * 0.98, -r * 0.76, '#F8F2E6', ch=0)
    for sg in (1, -1):
        p.ball(sg * r * 0.36, -r * 0.8, -r * 0.1, r * 0.27, dark, scale=(1, 0.75, 1.08), sub=2)
        if eyes:
            p.ball(sg * r * 0.36, -r * 0.95, -r * 0.1, r * 0.14, eyes, 'stone' if fine else 'glow', sub=1)
    p.ball(0, -r * 0.98, -r * 0.42, r * 0.1, dark, scale=(0.8, 0.6, 1.4), sub=sub - 1)
    since(p, mark, Matrix.Translation(c) @ facing(f))


# ---- 小物 ----
def ring():
    """床の光の輪。白で作り、色はゲーム側で付ける"""
    p, n = Part(), 28
    for i in range(n):
        a, b = i * math.tau / n, (i + 1) * math.tau / n
        q = lambda r, t: (r * math.cos(t), r * math.sin(t), 0)
        p.face([q(0.37, a), q(0.43, a), q(0.43, b), q(0.37, b)], WHITE, 'glow')
    return p


def flame(p, r, h, z, inner, outer):
    prof = [(0, 0), (r * 0.7, h * 0.05), (r, h * 0.22), (r * 0.95, h * 0.38), (r * 0.62, h * 0.6), (r * 0.26, h * 0.82), (0, h)]
    col = mixc(inner, outer, lambda c: 0.15 + (c.z - z) / h * 1.3 - 1.2 * max(0, -c.y) * (1 if c.z < z + h * 0.5 else 0))
    lathe(p, [(a, b + z) for a, b in prof], 9, col, 'glow', wob=lambda q, j, i: q + Vector((0.12 * h * max(0, (q.z - z) / h - 0.5), 0, 0)))


def drink():
    """「魂」ブランドのエナジードリンクの缶。正面に光る人魂の印。原点は缶の中ほど"""
    body, gold, steel, flame_, eye = '#1C2C6E', '#FFC23C', '#D5DCEC', '#5EF2E8', '#0A1330'
    p = Part({body: 0.7, gold: 0.75, steel: 0.85, flame_: 1, eye: 0.3})   # ツヤ 1 は魂の光
    n, r = 28, 0.165
    lathe(p, [(0, -0.33), (0.11, -0.33), (0.13, -0.318), (r, -0.275)], n, steel)
    lathe(p, [(r, -0.275), (r, -0.225)], n, gold)
    lathe(p, [(r, -0.225), (r, 0.19)], n, body)
    lathe(p, [(r, 0.19), (r, 0.235)], n, gold)
    lathe(p, [(r, 0.235), (0.132, 0.3), (0.132, 0.316), (0.138, 0.328), (0.122, 0.33), (0.114, 0.312), (0, 0.312)], n, steel)
    p.slab(-0.022, 0.022, -0.075, 0.03, 0.312, 0.332, steel, ch=0.005)   # プルタブ
    def on(u, z, h):   # 缶の正面 (-y) に沿わせる
        a = u / r - math.pi / 2
        return ((r + h) * math.cos(a), (r + h) * math.sin(a), z)
    def drop_(size, z0, h, color):   # しずく形の人魂
        prof = [(0, 0), (.5, .03), (.82, .115), (.97, .21), (1, .31), (.95, .41), (.83, .51), (.66, .61), (.48, .71), (.32, .8), (.19, .88), (.09, .95), (.01, 1)]
        w, tall = size
        at = lambda k, t: (k * w - 0.055 * max(0, t - 0.5) ** 1.4 * 2.6, z0 + t * tall)
        for (a, s), (b, t) in zip(prof, prof[1:]):
            for i in range(8):
                k, m = i / 4 - 1, (i + 1) / 4 - 1
                p.face([on(*at(k * a, s), h), on(*at(m * a, s), h), on(*at(m * b, t), h), on(*at(k * b, t), h)], color)
    drop_((0.118, 0.36), -0.19, 0.004, flame_)
    for sg in (1, -1):
        a = on(sg * 0.042, -0.075, 0.004)
        p.ball(*a, 0.021, eye, scale=(1, 0.5, 1.5), sub=2)
    return p


def spark():
    p = Part()
    p.ball(0, 0, 0, 0.028, WHITE, 'glow')
    return p


def board():
    """骨ボード。背骨の板、肋骨、大腿骨の縁、頭蓋骨の舳先、霊魂の車輪"""
    soul_ = '#5EF2E8'
    p = Part({BONE: 0.42, '#D8CBB4': 0.38, BONE_D: 0.25, '#F8F2E6': 0.6, IRON: 0.7, '#090710': 0.15, '#0B3A44': 0.6, soul_: 1})   # ツヤ 1 は魂の光
    for i in range(8):
        x = -0.42 + i * 0.105
        up = 0.05 * max(0, 1 - i / 1.5)
        p.slab(x, x + 0.094, -0.085, 0.085, 0.2 + up, 0.292 + up, BONE if i % 2 else '#D8CBB4', ch=0.03, bottom=True)
        c = x + 0.047
        tube(p, [(c, y, 0.24 + up + h) for y, h in ((-0.17, 0.004), (-0.12, 0.012), (0, 0), (0.12, 0.012), (0.17, 0.004))], [0.026, 0.02, 0.03, 0.02, 0.026], 10, BONE_D)
    for y in (-0.17, 0.17):
        tube(p, [(-0.51, y, 0.315), (-0.44, y, 0.283), (-0.34, y, 0.255), (0, y, 0.248), (0.3, y, 0.25), (0.4, y, 0.265), (0.465, y, 0.283)],
             [0.037, 0.03, 0.027, 0.025, 0.027, 0.03, 0.037], 12, BONE)
        for x, z in ((-0.52, 0.32), (0.47, 0.285)):
            p.ball(x, y + 0.026, z, 0.045, BONE, sub=2)
            p.ball(x, y - 0.026, z, 0.045, BONE, sub=2)
    skull2(p, (0.56, 0, 0.34), 0.125, (0.72, -0.65, 0.2), soul_, fine=True)
    for x in (-0.27, 0.27):
        tube(p, [(x, -0.15, 0.1), (x, 0.15, 0.1)], [0.024, 0.024], 10, IRON)
        for y in (-0.16, 0.16):
            p.ball(x, y, 0.09, 0.088, soul_, scale=(1, 0.55, 1), sub=2)
            p.ball(x, y - 0.045, 0.09, 0.035, '#0B3A44', scale=(1, 0.4, 1), sub=2)
    for f in p.bm.faces:   # 光を強く受けるので、白飛びしないように濃い象牙色へ落とす（魂の光はそのまま）
        for l in f.loops:
            r, g, b, a = l[p.col]
            if a < 1:
                l[p.col] = (r * 0.6, g * 0.53, b * 0.42, a)
    return p


def lantern():
    p = Part()
    p.slab(-0.17, 0.17, -0.17, 0.17, 0, 0.1, '#5B5175', ch=0.03)
    p.slab(-0.11, 0.11, -0.11, 0.11, 0.1, 0.2, '#6D6288', ch=0.03)
    tube(p, [(0, 0, 0.2), (0, 0, 1.24)], [0.045, 0.035], 6, IRON_L)
    p.cone(0, 0, 0.62, 0.7, 0.07, 0.07, 6, BONE_D)
    p.slab(-0.17, 0.17, -0.15, 0.15, 1.24, 1.30, BONE_D, ch=0.02, bottom=True)
    for x in (-0.13, 0.13):
        for y in (-0.11, 0.11):
            tube(p, [(x, y, 1.3), (x * 0.92, y * 0.92, 1.62)], [0.016, 0.016], 4, IRON_L)
    p.cone(0, 0, 1.62, 1.86, 0.235, 0.0, 4, '#5B5175')
    tube(p, [(0, 0, 1.83), (0, 0, 2.02)], [0.018, 0], 5, BONE)
    return p


def lantern_fire():
    p = Part()
    flame(p, 0.095, 0.29, 1.31, '#FFFFFF', '#8FA0A8')
    return p


def arch_pts(half, rise_, z, n):
    """とがったアーチの線。右の足元から頂点を通って左の足元まで"""
    r = (half * half + rise_ * rise_) / (2 * half)
    a1 = math.asin(rise_ / r)
    right = [(half - r + r * math.cos(a1 * i / n), z + r * math.sin(a1 * i / n)) for i in range(n + 1)]
    return right + [(-x, q) for x, q in right[-2::-1]]


def gate():
    """終点の霊門"""
    p = Part()
    st, st2 = '#5F5480', '#7A6E9E'
    grime = lambda co: 0.55 + 0.45 * min(1, co.z / 0.9)
    p.slab(-1.35, 1.35, -0.5, 0.35, 0, 0.07, st, ch=0.03)
    p.slab(-1.15, 1.15, -0.36, 0.35, 0.07, 0.14, st2, ch=0.03)
    for sg in (1, -1):
        x = sg * 0.92
        p.slab(x - 0.22, x + 0.22, -0.24, 0.24, 0.14, 0.34, st, ch=0.04, shade=grime)
        for i in range(4):
            w = 0.165 + (0.012 if i % 2 else 0)
            p.slab(x - w, x + w, -w, w, 0.34 + i * 0.27, 0.34 + (i + 1) * 0.27 - 0.012, st2 if i % 2 else st, ch=0.02, shade=grime)
        p.slab(x - 0.22, x + 0.22, -0.22, 0.22, 1.41, 1.5, BONE_D, ch=0.03, bottom=True)
        p.cone(x, 0, 1.5, 2.08, 0.25, 0, 4, st)
        for a in (-1, 1):
            p.cone(x + a * 0.17, -0.17, 1.5, 1.72, 0.05, 0, 4, BONE)
        tube(p, [(x, 0, 2.02), (x, 0, 2.24)], [0.02, 0], 5, BONE)
    inner, outer = arch_pts(0.75, 0.72, 0.95, 6), arch_pts(0.93, 0.98, 0.95, 6)
    for i in range(len(inner) - 1):
        a, b, c, d = inner[i], outer[i], outer[i + 1], inner[i + 1]
        prism(p, [a, b, c, d], -0.15, 0.15, BONE if i % 2 else BLOOD, k=0.92, side=st)
    for i in range(5):
        x = -0.6 + i * 0.3
        z = 0.95 + 0.72 * (1 - abs(x) / 0.75) ** 0.75
        tube(p, [(x, -0.02, z + 0.06), (x, -0.02, z - 0.26)], [0.03, 0], 5, IRON_L)
    skull2(p, (0, -0.2, 1.86), 0.2, (0.15, -0.95, 0.25), '#FF3B55')
    for sg in (1, -1):
        tube(p, [(sg * 0.17, -0.12, 1.92), (sg * 0.36, -0.12, 2.0), (sg * 0.42, -0.12, 2.2)], [0.055, 0.04, 0], 6, BONE_D)
    return p


def gate_portal():
    p = Part()
    pts = [(0.76, 0.14)] + arch_pts(0.76, 0.73, 0.95, 6) + [(-0.76, 0.14)]
    p.face([(x, 0.02, z) for x, z in pts], WHITE, 'portal')
    return p


# ---- 死神。x = 0 が鎌の先端（到達ライン）。奥行きはゲーム側で少しつぶす ----
ROBE, ROBE_L = '#1D1534', '#33265A'
HEAD = Vector((-0.98, -0.05, 2.08))
FACE = Vector((0.62, -0.75, 0.22)).normalized()


def reaper_body():
    rnd, p = random.Random(5), Part()
    def fold(q, j, i):
        z = q.z
        s = (1.09 if j % 2 else 0.9) if i < 5 else 1
        return Vector((-1.08 - (1.9 - z) * 0.2 + q.x * s, q.y * s * 0.9, z + (rnd.uniform(-0.16, 0.12) if i == 0 else 0)))
    seen = {}
    wob = lambda q, j, i: seen.setdefault((j, i), fold(q, j, i))
    lathe(p, [(0.56, 0.24), (0.5, 0.55), (0.41, 0.95), (0.36, 1.35), (0.38, 1.68), (0.27, 1.88), (0.12, 1.98)], 14,
          mixc(ROBE, ROBE_L, lambda c: (c.z - 0.4) / 1.7), wob=wob)
    # 肋骨
    for i in range(4):
        z = 1.66 - i * 0.12
        w = 0.25 - i * 0.022
        x0 = -1.03 - (1.9 - z) * 0.2
        for sg in (1, -1):
            tube(p, [(x0, -0.4, z), (x0 + sg * w * 0.6, -0.4, z + 0.03), (x0 + sg * w, -0.24, z + 0.06)], [0.026, 0.026, 0.012], 5, BONE, k=0.85)
    tube(p, [(-1.07, -0.41, 1.74), (-1.13, -0.41, 1.22)], [0.03, 0.02], 5, BONE)
    # フード（顔の側を開ける）
    p2 = Part()
    p2.ball(0, 0, 0, 0.41, ROBE_L, sub=2)
    for f in list(p2.bm.faces):
        d = f.calc_center_median().normalized()
        if d.dot(FACE) > 0.5:
            continue
        back = lambda v: v + (-FACE * 0.55 + Vector((0, 0, 0.16))) * max(0, (-FACE).dot(v.normalized()) - 0.35)
        p.face([HEAD + back(v.co) for v in f.verts], mixc(ROBE_L, '#4A3A78', lambda c: (c.z - HEAD.z) / 0.4))
    p2.bm.free()
    # フードの縁
    a = FACE.cross(Vector((0, 0, 1))).normalized()
    b = a.cross(FACE)
    rim = [HEAD + FACE * 0.2 + (a * math.cos(t) + b * math.sin(t)) * 0.365 for t in (i * math.tau / 14 for i in range(15))]
    tube(p, rim, [0.034] * 15, 5, '#6A57A0')
    p.ball(*(HEAD + FACE * 0.02), 0.33, '#07050C', sub=2)
    skull2(p, HEAD + FACE * 0.13 + Vector((0, 0, 0.03)), 0.245, FACE, WHITE)
    # 袖
    for pts in ([(-0.95, -0.3, 1.74), (-0.72, -0.44, 1.5), (-0.74, -0.46, 1.68)], [(-1.35, -0.3, 1.66), (-1.52, -0.42, 1.22), (-1.36, -0.46, 1.02)]):
        tube(p, pts, [0.13, 0.15, 0.17], 8, ROBE_L)
    return p


def reaper_cloak():
    """後ろへたなびくマント。先へ行くほどゲーム側で大きく波打たせる"""
    p, nu, nv = Part(), 14, 8
    jag = [0.1, -0.45, 0.25, -0.3, 0.42, -0.5, 0.2, -0.35, 0.05]
    def pt(u, j):
        v = j / nv
        x = -1.1 - u * (2.75 + jag[j] * max(0, u - 0.55) / 0.45)
        zt, zb = 1.98 - 0.25 * u - 0.25 * u * u, 0.32 + 0.45 * u - 0.2 * u * u
        fold = 0.13 * math.sin(v * math.pi * 4 + u * 3) * (0.35 + u)
        return Vector((x, 0.12 + 0.2 * math.sin(v * math.pi) - 0.25 * u + fold, zt + (zb - zt) * v))
    col = mixc(ROBE_L, '#120C22', lambda c: (-1.1 - c.x) / 2.8 + 0.12)
    for i in range(nu):
        for j in range(nv):
            u0, u1 = i / nu, (i + 1) / nu
            p.face([pt(u1, j + 1), pt(u0, j + 1), pt(u0, j), pt(u1, j)], col, k=1.25 if j % 2 else 0.85)
    # 光る縁
    edge = [pt(i / nu, 0) for i in range(nu + 1)] + [pt(1, j) for j in range(1, nv + 1)] + [pt(i / nu, nv) for i in range(nu - 1, -1, -1)]
    mid = Vector((-2.2, 0, 1.2))
    for a, b in zip(edge, edge[1:]):
        out = lambda q: q + Vector((q.x - mid.x, 0, (q.z - mid.z) * 1.6)).normalized() * 0.05
        p.face([out(a), a, b, out(b)], WHITE, 'glow')
    return p


def reaper_scythe():
    p, y = Part(), -0.5
    tube(p, [(-1.72, y, 0.34), (-1.05, y, 1.36), (-0.42, y, 2.4)], [0.05, 0.045, 0.05], 7, '#6B5A8C')
    p.ball(-1.74, y, 0.31, 0.075, BONE_D)
    p.ball(-0.42, y, 2.38, 0.1, BONE_D, sub=2)
    q = lambda a, b, c, t: tuple(a[i] * (1 - t) ** 2 + 2 * b[i] * t * (1 - t) + c[i] * t * t for i in (0, 1))
    n = 10
    top, tip, back = (-0.42, 2.44), (0.0, 0.79), (-0.62, 2.1)
    outer = [q(top, (0.14, 2.28), tip, i / n) for i in range(n + 1)]
    inner = [q(back, (-0.2, 1.86), tip, i / n) for i in range(n + 1)]
    for i in range(n):
        a, b, c, d = inner[i], inner[i + 1], outer[i + 1], outer[i]
        quad = [a, b, c, d] if i < n - 1 else [a, b, d]
        prism(p, quad, y - 0.03, y + 0.03, '#E2ECF7', k=2.0 if i % 2 else 2.3, side='#93A2B8')
        e0 = tuple(d[k] + (a[k] - d[k]) * 0.22 for k in (0, 1))
        e1 = tuple(c[k] + (b[k] - c[k]) * 0.22 for k in (0, 1))
        p.face([(e0[0], y - 0.036, e0[1]), (e1[0], y - 0.036, e1[1]), (c[0], y - 0.036, c[1]), (d[0], y - 0.036, d[1])], WHITE, 'glow')
    # 柄を握る骨の手
    for x, z in ((-0.72, 1.89), (-1.34, 0.92)):
        c = Vector((x, y - 0.03, z))
        d = Vector((0.52, 0, 0.85))
        p.ball(*(c + Vector((-0.05, 0.02, -0.02))), 0.075, BONE, sub=1)
        for i in range(4):
            o = c + d * (i - 1.5) * 0.045
            tube(p, [o + Vector((-0.07, 0.0, 0.03)), o + Vector((-0.02, -0.07, 0.02)), o + Vector((0.06, -0.05, -0.03))], [0.02, 0.022, 0.012], 5, BONE)
    return p


def reaper_seal():
    """魂で止まっている間の封印陣。原点が中心、正面向き"""
    p, n = Part(), 40
    pt = lambda r, a: (r * math.cos(a), 0, r * math.sin(a))
    def band(r0, r1, m, off=0):
        for i in range(m):
            a, b = off + i * math.tau / m, off + (i + 1) * math.tau / m
            p.face([pt(r0, a), pt(r0, b), pt(r1, b), pt(r1, a)][::-1], WHITE, 'glow')
    band(1.12, 1.17, n)
    band(0.96, 0.98, n)
    for i in range(12):
        a = i * math.tau / 12
        p.face([pt(1.0, a - 0.03), pt(1.0, a + 0.03), pt(1.1, a + 0.03), pt(1.1, a - 0.03)][::-1], WHITE, 'glow')
    for o in (0, math.pi / 3):
        q = [Vector(pt(0.96, o + math.pi / 2 + i * math.tau / 3)) for i in range(3)]
        for i in range(3):
            tube(p, [q[i], q[(i + 1) % 3]], [0.012, 0.012], 4, WHITE, 'glow')
    return p


def reaper_chain():
    """封印の鎖。斜め十字"""
    p = Part()
    for sg in (1, -1):
        d = Vector((1.0 * sg, 0, 0.92)).normalized()
        s = Vector((-d.z, 0, d.x))
        for i in range(-7, 8):
            c = d * i * 0.17
            w = Vector((0, 0.05, 0)) if i % 2 else s * 0.055
            pts = [c - d * 0.1, c - d * 0.05 + w, c + d * 0.05 + w, c + d * 0.1, c + d * 0.05 - w, c - d * 0.05 - w, c - d * 0.1]
            tube(p, pts, [0.017] * 7, 4, WHITE, 'glow')
    return p


# ---- 奥の地面と遠景 ----
def verge(seed):
    """コースの奥の細い墓地の土。死神はこの上を滑る"""
    rnd, p = random.Random(seed), Part()
    soil = '#2C2340'
    xs, ys = [-0.5, -0.2, 0.15, 0.5], [0, 0.26, 0.5]
    h = {(i, j): (0 if i in (0, 3) else rnd.uniform(-0.02, 0.035)) - 0.03 for i in range(4) for j in range(3)}
    for i in range(3):
        for j in range(2):
            p.face([(xs[i], ys[j], h[i, j]), (xs[i + 1], ys[j], h[i + 1, j]), (xs[i + 1], ys[j + 1], h[i + 1, j + 1]), (xs[i], ys[j + 1], h[i, j + 1])],
                   soil, k=rnd.uniform(0.8, 1.15))
    for _ in range(2):
        x, y, r = rnd.uniform(-0.4, 0.4), rnd.uniform(0.1, 0.42), rnd.uniform(0.025, 0.05)
        p.ball(x, y, -0.02, r, '#574B70', scale=(1.3, 1, 0.8))
    for _ in range(3):
        x, y = rnd.uniform(-0.45, 0.45), rnd.uniform(0.05, 0.45)
        for k in (-1, 0, 1):
            tube(p, [(x + k * 0.02, y, -0.03), (x + k * 0.05, y, rnd.uniform(0.06, 0.12))], [0.011, 0], 3, '#46385F')
    return p


def fence(broken_):
    p = Part()
    for i in range(5):
        x = -0.4 + i * 0.2
        if broken_ and i in (2, 3):
            tube(p, [(x, 0, 0), (x + 0.06, 0, 0.2)], [0.016, 0.012], 4, IRON)
            continue
        tube(p, [(x, 0, 0), (x, 0, 0.5)], [0.016, 0.016], 4, IRON_L)
        p.cone(x, 0, 0.5, 0.63, 0.034, 0, 4, BONE_D)
    for z in (0.14, 0.42):
        a, b = (-0.5, 0.5) if not broken_ else (-0.5, -0.12)
        tube(p, [(a, 0, z), (b, 0, z)], [0.013, 0.013], 4, IRON)
    return p


STONE_F, STONE_D = '#7D72A0', '#5A5078'


def cross(p, x, y, z, h, w, t, tilt=0, color=STONE_F):
    mark = len(p.bm.verts)
    p.slab(-t, t, -t, t, 0, h, color, ch=t * 0.3)
    p.slab(-w, w, -t, t, h * 0.6, h * 0.6 + t * 2, color, ch=t * 0.3, bottom=True)
    since(p, mark, Matrix.Translation((x, y, z)) @ Matrix.Rotation(tilt, 4, 'Y'))


def window(p, x, y, z, w, h, color):
    pts = [(x + a, z + b) for a, b in [(-w, 0), (w, 0), (w, h * 0.65), (0, h), (-w, h * 0.65)]]
    p.face([(a, y, b) for a, b in pts], color, 'glow')


def roof(p, x0, x1, y0, y1, z, h, color):
    ym = (y0 + y1) / 2
    p.face([(x0, y0, z), (x1, y0, z), (x1, ym, z + h), (x0, ym, z + h)], color)
    p.face([(x1, y1, z), (x0, y1, z), (x0, ym, z + h), (x1, ym, z + h)], color, k=0.8)
    p.face([(x1, y0, z), (x1, y1, z), (x1, ym, z + h)], color, k=0.7)
    p.face([(x0, y1, z), (x0, y0, z), (x0, ym, z + h)], color, k=0.7)


def cathedral():
    p, amber = Part(), '#B8653A'
    p.slab(-1.3, 0.1, -0.3, 0.4, 0, 0.72, STONE_F, ch=0.02)
    roof(p, -1.36, 0.1, -0.36, 0.46, 0.72, 0.42, STONE_D)
    for i in range(4):
        x = -1.14 + i * 0.31
        p.slab(x - 0.17, x - 0.12, -0.42, -0.28, 0, 0.6, STONE_D, ch=0.02)
        window(p, x, -0.305, 0.2, 0.055, 0.36, amber)
    def tower(x, w, h, s):
        p.slab(x - w, x + w, -w, w, 0, h, STONE_F, ch=0.02)
        p.slab(x - w - 0.03, x + w + 0.03, -w - 0.03, w + 0.03, h, h + 0.06, STONE_D, ch=0.02)
        p.cone(x, 0, h + 0.06, h + s, w * 1.35, 0, 4, STONE_D)
        for a in (-1, 1):
            p.cone(x + a * w, -w, h + 0.06, h + 0.26, 0.04, 0, 4, STONE_F)
        window(p, x, -w - 0.006, h - 0.42, w * 0.34, 0.32, amber)
        cross(p, x, 0, h + s - 0.04, 0.2, 0.055, 0.012, color=STONE_F)
    tower(0.28, 0.2, 1.18, 0.72)
    tower(0.72, 0.14, 0.82, 0.5)
    tower(-1.42, 0.12, 0.88, 0.42)
    n, c = 10, (0.28, 0.54)
    p.face([(c[0] + 0.1 * math.cos(i * math.tau / n), -0.207, c[1] + 0.15 * math.sin(i * math.tau / n)) for i in range(n)], '#D0304A', 'glow')
    return p


def peaks():
    """つなげて並べる山並み（幅7）"""
    rnd, p = random.Random(21), Part()
    n = 14
    hs = [0.25, 0.55, 0.9, 0.7, 1.15, 0.8, 0.5, 0.75, 1.3, 0.95, 0.6, 0.85, 0.55, 0.4, 0.25]
    xs = [-3.5 + i * 0.5 + (rnd.uniform(-0.12, 0.12) if 0 < i < n else 0) for i in range(n + 1)]
    for i in range(n):
        a, b = (xs[i], 0, hs[i]), (xs[i + 1], 0, hs[i + 1])
        ma, mb = (xs[i], -0.35, hs[i] * 0.4), (xs[i + 1] , -0.35, hs[i + 1] * 0.4)
        k = rnd.uniform(0.75, 1.15)
        p.face([ma, mb, b], STONE_D, k=k)
        p.face([ma, b, a], STONE_D, k=k * 0.85)
        p.face([(xs[i], -0.6, 0), (xs[i + 1], -0.6, 0), mb, ma], STONE_D, k=k * 0.7)
    return p


def ruin():
    """崩れた石柱とアーチ"""
    rnd, p = random.Random(8), Part()
    for x, h in ((-0.42, 5), (0.42, 4)):
        for i in range(h):
            j = rnd.uniform(-0.015, 0.015)
            p.slab(x - 0.12 + j, x + 0.12 + j, -0.12, 0.12, i * 0.19, i * 0.19 + 0.18, STONE_F if i % 2 else STONE_D, ch=0.02)
        p.slab(x - 0.16, x + 0.16, -0.16, 0.16, h * 0.19, h * 0.19 + 0.07, STONE_F, ch=0.02, bottom=True)
    a, b = arch_pts(0.34, 0.42, 1.02, 5), arch_pts(0.52, 0.62, 1.02, 5)
    for i in range(len(a) - 1):
        if i < 3:
            continue   # 右側は崩れ落ちている
        prism(p, [a[i], b[i], b[i + 1], a[i + 1]], -0.1, 0.1, STONE_F if i % 2 else STONE_D, side=STONE_D)
    for x, y, r in ((0.75, -0.1, 0.1), (0.62, -0.25, 0.07), (0.1, -0.2, 0.06), (0.92, 0.05, 0.06)):
        p.slab(x - r, x + r, y - r, y + r, 0, r * 1.2, STONE_D, ch=0.02)
    return p


def tree(seed, lean):
    rnd, p = random.Random(seed), Part()
    def grow(a, d, l, r, depth):
        b = a + d * l
        m = a + d * l * 0.5 + Vector((rnd.uniform(-1, 1), 0, rnd.uniform(-0.5, 0.5))) * l * 0.14
        tube(p, [a, m, b], [r, r * 0.8, r * 0.58 if depth else 0], 5 if depth > 1 else 4, '#4A3F66')
        if depth:
            for sg in ((-1, 1) if depth != 2 else (-1, 1, 0.2)):
                t = sg * rnd.uniform(0.45, 0.95)
                q = Vector((d.x * math.cos(t) + d.z * math.sin(t), rnd.uniform(-0.25, 0.25), d.z * math.cos(t) - d.x * math.sin(t) + 0.12)).normalized()
                grow(b, q, l * rnd.uniform(0.58, 0.78), r * 0.58, depth - 1)
    grow(Vector((0, 0, 0)), Vector((lean, 0, 1)).normalized(), 0.6, 0.085, 3)
    for sg in (-1, 1):
        tube(p, [(0, 0, 0.12), (sg * 0.2, -0.05, 0)], [0.06, 0], 4, '#4A3F66')
    return p


def graves():
    p = Part()
    def stone(x, y, w, h, tilt):
        mark = len(p.bm.verts)
        pts = [(-w, 0), (w, 0), (w, h * 0.68)] + [(w * math.cos(a), h * 0.68 + h * 0.32 * math.sin(a)) for a in (math.pi * i / 6 for i in range(1, 6))] + [(-w, h * 0.68)]
        prism(p, pts, -0.05, 0.05, STONE_F, side=STONE_D)
        p.slab(-w * 0.45, w * 0.45, -0.058, -0.05, h * 0.55, h * 0.6, '#2A2140', ch=0)
        p.slab(-w * 0.12, w * 0.12, -0.058, -0.05, h * 0.35, h * 0.78, '#2A2140', ch=0)
        since(p, mark, Matrix.Translation((x, y, 0)) @ Matrix.Rotation(tilt, 4, 'Y'))
    stone(-0.5, 0, 0.14, 0.46, 0.08)
    stone(0.52, 0.05, 0.12, 0.38, -0.14)
    stone(0.16, -0.12, 0.1, 0.28, 0.05)
    cross(p, -0.12, 0.08, 0, 0.82, 0.2, 0.045, 0.1)
    for x, r in ((-0.5, 0.22), (0.2, 0.26), (0.55, 0.18)):
        p.ball(x, -0.05, -0.02, r, '#3A3052', scale=(1.3, 0.8, 0.3))
    return p


def crypt():
    p = Part()
    p.slab(-0.55, 0.55, -0.42, 0.3, 0, 0.09, STONE_D, ch=0.03)
    p.slab(-0.44, 0.44, -0.28, 0.28, 0.09, 0.66, STONE_F, ch=0.02)
    prism(p, [(-0.54, 0.66), (0.54, 0.66), (0, 1.0)], -0.36, 0.3, STONE_D, side=STONE_F)
    for x in (-0.36, 0.36):
        tube(p, [(x, -0.34, 0.09), (x, -0.34, 0.66)], [0.055, 0.045], 6, STONE_F)
    window(p, 0, -0.286, 0.09, 0.14, 0.46, '#0D0916')
    window(p, 0, -0.292, 0.16, 0.045, 0.16, '#3FB9B4')
    cross(p, 0, -0.03, 0.96, 0.3, 0.08, 0.02)
    return p


# ---- 主人公（疲れたサラリーマン）。単位は px（js/draw2d/figure.js と同じ寸法）。x = 前、-y = 見ている側、z = 上 ----
# 関節ごとに別の部品にし、原点を付け根の関節に置く。腕と脚は下向きに作る。動きは js/draw3d/hero.js が付ける
SUIT, SUIT_D, PANTS, SKIN, HAIR = '#6A80B4', '#46588A', '#52659A', '#E9D3BC', '#2C2838'
TIE, SHOE, SOLE, BAG, BAG_D = '#D8334A', '#9A5B34', '#D9B48A', '#A86A3A', '#6E4224'
INK, SHEET, BRUISE, STUBBLE = '#0B0912', '#8FDCF4', '#7E5A86', '#8E8890'


# ツヤ。0 = 布、1 に近いほど硬く光る
GLOSS = {SUIT: 0.1, SUIT_D: 0.12, PANTS: 0.08, SKIN: 0.22, HAIR: 0.35, TIE: 0.3, SHOE: 0.7, SOLE: 0.2, BAG: 0.5, BAG_D: 0.4, WHITE: 0.05, INK: 0.6, SHEET: 0.55,
         BRUISE: 0.1, '#FFD15C': 0.85, '#F4F6FF': 0.7}


def finish_smooth(p, reach, ao=True):
    """面を滑らかにつなぎ、ほかの面に囲まれた所（あごの下、首まわりなど）を暗くする。reach = 陰が届く距離"""
    s = reach / 9
    bmesh.ops.remove_doubles(p.bm, verts=p.bm.verts, dist=1e-3 * s)
    bmesh.ops.triangulate(p.bm, faces=p.bm.faces)
    p.bm.normal_update()
    if not ao:
        return
    tree, memo = BVHTree.FromBMesh(p.bm), {}
    dirs = [Vector((math.sqrt(1 - z * z) * math.cos(i * 2.39996), math.sqrt(1 - z * z) * math.sin(i * 2.39996), z)) for i in range(64) for z in [1 - (i + 0.5) / 32]]
    for f in p.bm.faces:
        for l in f.loops:
            key = (l.vert.index, tuple(round(v, 1) for v in f.normal))
            if key not in memo:
                n = f.normal
                near = [d for d in dirs if d.dot(n) > 0.15]
                o = l.vert.co.lerp(f.calc_center_median(), 0.06) + n * 0.12 * s
                hit = sum(d.dot(n) * (1 - q[3] / reach) for d in near for q in [tree.ray_cast(o, d, reach)] if q[0])
                memo[key] = 1 - 0.75 * min(1, 1.5 * hit / sum(d.dot(n) for d in near))
            c = l[p.col]
            l[p.col] = (c[0] * memo[key], c[1] * memo[key], c[2] * memo[key], c[3])


LIMB, HEAD_K = 0.78, 0.9   # 腕と脚の太さ、頭の大きさ（1 = 元のずんぐりした体型）。長さは動きに関わるので変えない


def slim(p, k=LIMB):
    """太さだけを細くする（長さはそのまま）"""
    since(p, 0, Matrix.Diagonal((k, k, 1, 1)))


def crumple(amount, seed):
    """布のしわ。lathe の点を、角度と高さで不規則にふくらませる"""
    def wob(q, j, i):
        k = 1 + amount * (math.sin(j * 1.9 + i * 2.3 + seed) + 0.6 * math.sin(j * 0.8 - i * 1.7 + seed * 2))
        return Vector((q.x * k, q.y * k, q.z))
    return wob


def stain(p, faces, color, f):
    """faces の色を、f(場所) の割合（0〜1）だけ color に寄せる"""
    c = lin(color)
    for face in faces:
        for l in face.loops:
            k, o = max(0, min(1, f(l.vert.co))), l[p.col]
            l[p.col] = tuple(o[i] + (c[i] - o[i]) * k for i in range(3)) + (o[3],)


def hero_torso():
    p = Part(GLOSS)
    wide = lambda q, j, i: Vector((q.x, q.y * 1.12, q.z))
    lathe(p, [(0, -5), (5.0, -4.6), (6.2, -1), (6.0, 4)], 22, PANTS, wob=wide)
    lathe(p, [(6.0, 3), (6.0, 9), (6.5, 15), (6.6, 19.6), (5.2, 23), (3.4, 25.2), (0, 25.4)], 22, WHITE, wob=wide)
    # 前を開けた、よれよれの上着。front(z) は、前の開き（中心からの角度）
    prof = [(7.5, -5.2), (7.0, -1.5), (6.7, 3), (6.8, 8), (7.3, 14), (7.5, 19), (6.3, 23), (4.3, 25.2)]
    front = [1.15, 0.95, 0.7, 0.52, 0.5, 0.56, 0.72, 0.95]
    n = 28
    def pt(i, j):
        r, z = prof[i]
        a = front[i] + (math.tau - 2 * front[i]) * j / n
        r *= 1 + 0.028 * math.sin(j * 1.7 + i * 2.1) * (1 if 0 < j < n else 0)
        return (r * math.cos(a), r * math.sin(a) * 1.12, z + (0.7 * math.sin(j * 0.9) if i == 0 else 0))
    for i in range(len(prof) - 1):
        for j in range(n):
            p.face([pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)], SUIT)
    for j in (0, n):   # 前の縁と、胸の襟
        tube(p, [pt(i, j) for i in range(len(prof))], [0.55, 0.55, 0.6, 0.8, 1.35, 1.7, 1.5, 1.0], 6, SUIT_D)
    tube(p, [(4.6 * math.cos(a), 4.9 * math.sin(a), 24.4) for a in (0.95 + (math.tau - 1.9) * i / 14 for i in range(15))], [1.2] * 15, 8, SUIT_D)
    p.ball(7.0, 3.1, 7.2, 0.7, BAG_D, sub=1)
    # はみ出したシャツのすそ
    mark = len(p.bm.verts)
    p.slab(-0.4, 0.4, -3.4, 1.2, -6.4, 4.5, WHITE, ch=0.2, bottom=True)
    since(p, mark, Matrix.Translation((6.9, 0, 0)) @ Matrix.Rotation(0.14, 4, 'X'))
    # 開いた襟と、緩めて曲がったネクタイの結び目（なびく先はゲーム側で描く）
    for sg in (1, -1):
        tube(p, [(1.6, sg * 4.5, 25.0), (4.4, sg * 3.7, 24.2), (6.3, sg * 2.5, 21.4)], [1.0, 1.2, 0.3], 6, WHITE)
    loop = [(2.0 + 5.0 * math.cos(a), 5.1 * math.sin(a) - 0.5, 23.0 - 2.4 * math.cos(a)) for a in (i * math.tau / 18 for i in range(19))]
    tube(p, loop, [0.62] * 19, 6, TIE)
    p.ball(7.3, -1.2, 19.8, 1.75, TIE, scale=(0.75, 1, 1.15), sub=2)
    return p


def hero_head():
    p = Part(GLOSS)
    tube(p, [(0, 0, -2), (1, 0, 6)], [3.4, 3.4], 14, SKIN)
    old = set(p.bm.faces)
    p.ball(2, 0, 12, 9.4, SKIN, sub=4)
    skull_ = set(p.bm.faces) - old
    soft_ = lambda v, a, b: max(0, min(1, (v - a) / (b - a)))
    stain(p, skull_, STUBBLE, lambda c: 0.62 * soft_(c.z, 8.0, 5.6) * soft_(c.x, 1.0, 4.5))   # 無精ひげ
    stain(p, skull_, BRUISE, lambda c: 0.75 * math.exp(-((abs(c.y) - 3.9) / 2.6) ** 2 - ((c.z - 10.4) / 2.2) ** 2) * soft_(c.x, 7, 9))   # くぼんだ目のまわり
    p.ball(11.5, 0, 8.7, 1.7, SKIN, scale=(1, 0.95, 0.9), sub=2)
    for sg in (1, -1):
        p.ball(1.6, sg * 9.2, 10.8, 2.3, SKIN, scale=(0.8, 0.5, 1.1), sub=2)
        # 半分閉じた目と、目の下のたるみ。外側ほど下がる
        mark = len(p.bm.verts)
        p.ball(0, 0, 0, 3.3, WHITE, scale=(0.5, 1, 0.95), sub=3)
        p.ball(1.35, 0, -0.6, 1.35, INK, scale=(0.5, 1, 1), sub=2)
        p.ball(0.1, 0, 2.1, 3.35, SKIN, scale=(0.53, 1.04, 0.5), sub=3, k=0.72)
        tube(p, [(1.1, -3.1, 0.75), (1.85, 0, 0.65), (1.1, 3.1, 0.75)], [0.3, 0.5, 0.3], 6, INK)
        p.ball(0.15, 0, -3.15, 3.1, BRUISE, scale=(0.5, 1, 0.42), sub=2)
        tube(p, [(0.2, -2.8, 4.0), (0.6, 0, 4.6), (0.2, 2.8, 5.0)][::sg], [0.35, 0.75, 0.5], 6, HAIR)
        since(p, mark, Matrix.Translation((10.0, sg * 3.7, 11.9)) @ Matrix.Rotation(-sg * 0.2, 4, 'X'))
    # ボサボサの髪
    p.ball(-0.4, 0, 13.5, 10.0, HAIR, scale=(1, 1.01, 1), sub=3)
    for x, y, z, dx, dy, dz, r in [(-2, -2, 22, -5, -2, 5, 2.2), (2, 2, 22.5, 3, 3, 5, 2.0), (-6, 3, 20, -6, 3, 3, 2.3), (-7, -4, 18, -6, -3, 1.5, 2.3), (3, -5, 20.5, 2, -4, 4, 2.0), (-1, 7, 19, -1, 6, 2, 2.1),
                                   (-9, 1, 14, -5, 0, -2, 2.4), (-6, -7, 13, -3, -4, -2, 2.1), (-6, 7, 13, -3, 4, -2, 2.1), (-3, 1, 23, 1, -1, 7, 1.3)]:
        tube(p, [(x - dx * 0.35, y - dy * 0.35, z - dz * 0.35), (x + dx * 0.4, y + dy * 0.4, z + dz * 0.55), (x + dx, y + dy, z + dz * 0.8)], [r, r * 0.7, 0], 7, HAIR)
    for y0, y1, z1, r in [(5.5, 6.8, 16.0, 1.5), (-6.2, -7.4, 17.4, 1.3)]:   # 額に垂れた前髪
        tube(p, [(4.6, y0 * 0.7, 21.5), (9.0, y0, 19.2), (9.6, y1, z1)], [1.6, r, 0], 7, HAIR)
    # おでこの冷却シート
    mark = len(p.bm.verts)
    p.slab(-1.9, 1.9, -4.0, 4.0, -0.5, 0.5, SHEET, ch=0.4, bottom=True)
    since(p, mark, Matrix.Translation((8.7, -0.6, 18.6)) @ Matrix.Rotation(0.12, 4, 'X') @ Matrix.Rotation(math.pi / 2 - 0.75, 4, 'Y'))
    since(p, 0, Matrix.Scale(HEAD_K, 4))
    return p


def hero_glasses():
    """メガネの枠。原点は頭と同じ。ふだん鼻までずり落ちているのは、ゲーム側で下げている"""
    p = Part(GLOSS)
    for sg in (1, -1):
        tube(p, [(0, sg * 3.9 + 3.5 * math.cos(a), 2.9 * math.sin(a)) for a in (i * math.tau / 18 for i in range(19))], [0.45] * 19, 6, INK)
        tube(p, [(0, sg * 7.3, 0.6), (-3.2, sg * 9.0, 1.2), (-10.6, sg * 9.7, 1.4)], [0.4] * 3, 5, INK)
    tube(p, [(0, -0.6, 0.4), (0.3, 0, 0.7), (0, 0.6, 0.4)], [0.45] * 3, 6, INK)
    since(p, 0, GLASSES)
    since(p, 0, Matrix.Scale(HEAD_K, 4))
    return p


GLASSES = Matrix.Translation((13.1, 0, 11.7))   # メガネの位置（枠とレンズで共通）


def hero_lens():
    """光るレンズ。パワーアップ中と大鎌の間だけ、目を隠して光る"""
    p = Part({WHITE: 1})   # ツヤ 1 はレンズの印。色はゲーム側
    for sg in (1, -1):
        p.ball(0, sg * 3.9, 0, 3.2, WHITE, 'glow', scale=(0.16, 1.03, 0.86), sub=2)
    since(p, 0, GLASSES)
    since(p, 0, Matrix.Scale(HEAD_K, 4))
    return p


def hero_mouth(kind):
    p, red = Part({INK: 0.3, '#D8283C': 0.4}), '#D8283C'
    if kind == 0:     # への字
        tube(p, [(8.7, -2.9, 4.3), (9.5, -1.4, 5.4), (9.8, 0.2, 5.6), (9.4, 1.6, 5.2), (8.8, 2.7, 4.5)], [0.35, 0.6, 0.65, 0.6, 0.35], 6, INK)
    elif kind == 1:   # 息切れ
        p.ball(8.8, 0, 4.7, 2.7, INK, scale=(0.5, 0.95, 1.05), sub=2)
        p.ball(9.5, 0, 3.9, 1.8, red, scale=(0.5, 0.95, 0.8), sub=2)
    else:             # 力ない笑い
        tube(p, [(8.6, -3.3, 6.0), (9.4, -1.7, 5.0), (9.7, 0, 4.7), (9.4, 1.7, 5.0), (8.7, 3.0, 5.6)], [0.35, 0.65, 0.75, 0.65, 0.35], 6, INK)
    since(p, 0, Matrix.Scale(HEAD_K, 4))
    return p


def hero_arm_up():
    p = Part(GLOSS)
    lathe(p, [(4.0, -14), (4.7, -11), (4.4, -8), (5.0, -4.5), (5.0, -1), (3.9, 2.6), (0, 4.2)], 16, SUIT, wob=crumple(0.03, 1))
    slim(p)
    return p


def hero_arm_low():
    p = Part(GLOSS)
    p.ball(0, 0, 0, 4.4, SUIT, sub=2)
    lathe(p, [(3.6, -9.6), (4.9, -9.8), (4.5, -7.4), (4.8, -4.6), (4.4, -2), (4.3, 0)], 16, SUIT, wob=crumple(0.035, 4))
    lathe(p, [(0, -11.4), (3.9, -11.2), (4.0, -9.4)], 14, WHITE)   # シャツの袖口
    slim(p)
    p.ball(0, 0, -13, 3.1, SKIN, sub=2)   # 手
    p.ball(2.2, -1.2, -11.9, 1.3, SKIN, sub=2)
    return p


def hero_leg_up():
    p = Part(GLOSS)
    lathe(p, [(5.0, -17), (5.6, -13), (5.5, -9.5), (6.5, -5), (5.6, 1), (0, 4)], 18, PANTS, wob=crumple(0.025, 2))
    slim(p)
    return p


def hero_leg_low():
    """ひざの抜けたズボン。すそがたるんで靴にかぶる"""
    p = Part(GLOSS)
    p.ball(0.6, 0, 0, 5.5, PANTS, sub=2)
    lathe(p, [(0, -14.6), (5.6, -15.4), (6.1, -14.2), (5.2, -12.6), (6.0, -11.0), (5.0, -8.8), (5.4, -5), (5.4, 0)], 18, PANTS, wob=crumple(0.03, 5))
    lathe(p, [(0, -17.4), (3.2, -17.2), (3.4, -14)], 12, INK)
    slim(p)
    return p


def hero_foot():
    """すり減った革靴"""
    p = Part(GLOSS)
    p.slab(-5.2, 9.6, -3.7, 3.7, -3.6, -2.3, SOLE, ch=0.4, bottom=True)
    p.slab(-4.8, 4.6, -3.3, 3.3, -2.4, 1.8, SHOE, ch=1.3)
    p.ball(5.0, 0, -1.9, 3.7, SHOE, scale=(1.18, 0.9, 0.74), sub=3)
    since(p, 0, Matrix.Diagonal((0.92, 0.84, 1, 1)))
    return p


def hero_bag():
    """くたびれた通勤カバン。原点は持ち手（手の中）。持ち帰り仕事の書類がはみ出している"""
    p = Part(GLOSS)
    tube(p, [(-3.4, 0, -4.4), (-2.9, 0, -0.8), (0, 0, 0.2), (2.9, 0, -0.8), (3.4, 0, -4.4)], [0.7] * 5, 6, BAG_D)
    p.slab(-8.6, 8.6, -2.5, 2.5, -15.4, -4.2, BAG, ch=0.9, bottom=True)
    p.slab(-8.9, 8.9, -2.9, 2.9, -8.6, -3.7, BAG_D, ch=0.7, bottom=True)
    p.slab(-1.3, 1.3, -3.4, 3.4, -9.8, -7.4, '#FFD15C', ch=0.3, bottom=True)
    for x, a, h in ((-5.6, -0.22, 3.6), (5.4, 0.3, 4.4)):
        mark = len(p.bm.verts)
        p.slab(-2.4, 2.4, -0.5, 0.5, -4, h, '#F4F6FF', ch=0.1)
        since(p, mark, Matrix.Translation((x, 0.4 if x > 0 else -0.8, -4.2)) @ Matrix.Rotation(a, 4, 'Y'))
    return p


# ---- もう1人の主人公（やる気のないOL）。寸法と関節の位置は、サラリーマンと同じ ----
CARDI, CARDI_D, BLOUSE, SKIRT, SKIRT_D = '#6FCBAE', '#469C84', '#F6F0E8', '#5E6A9C', '#454F7C'
OL_SKIN, OL_HAIR, TIGHTS, SANDAL, STRAP = '#F3D9C6', '#8C5640', '#D2A68E', '#F4F1F6', '#F08CA8'
CORD, POLY, SHOP = '#35B4E6', '#F1F5FA', '#2FA866'
OL_GLOSS = {CARDI: 0.05, CARDI_D: 0.05, BLOUSE: 0.12, SKIRT: 0.12, OL_SKIN: 0.22, OL_HAIR: 0.45, TIGHTS: 0.25, SANDAL: 0.4, STRAP: 0.4, CORD: 0.4, POLY: 0.6, SHOP: 0.5, INK: 0.6, WHITE: 0.5,
            BRUISE: 0.1, '#D8283C': 0.4, '#BDEBFF': 0.9, '#7CC8F0': 0.7}


def ol_torso():
    p = Part(OL_GLOSS)
    wide = lambda q, j, i: Vector((q.x, q.y * 1.1, q.z))
    lathe(p, [(5.7, 4), (5.5, 8), (6.0, 14), (6.3, 18.6), (5.0, 22.6), (3.2, 25), (0, 25.4)], 22, BLOUSE, wob=wide)
    lathe(p, [(0, -11.5), (8.2, -13.6), (8.35, -13.0), (7.6, -6), (7.0, -2), (6.3, 2), (5.8, 5.6), (5.5, 5.8)], 24, SKIRT, wob=wide)
    lathe(p, [(5.9, 4.8), (6.05, 5.0), (6.0, 6.4), (5.7, 6.5)], 24, SKIRT_D, wob=wide)
    # 肩からずり落ちたカーディガン。前は開けたまま
    prof = [(7.9, -2.5), (7.5, 0.5), (7.0, 5), (7.0, 10), (7.5, 14.5), (8.0, 17.4)]
    front = [1.25, 1.1, 0.95, 0.85, 0.85, 0.95]
    n = 26
    def pt(i, j):
        r, z = prof[i]
        a = front[i] + (math.tau - 2 * front[i]) * j / n
        r *= 1 + 0.03 * math.sin(j * 1.5 + i * 2.4) * (1 if 0 < j < n else 0)
        return (r * math.cos(a), r * math.sin(a) * 1.1, z + (0.8 * math.sin(j * 1.1) if i in (0, 5) else 0))
    for i in range(len(prof) - 1):
        for j in range(n):
            p.face([pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)], CARDI)
    for j in (0, n):
        tube(p, [pt(i, j) for i in range(len(prof))], [0.8] * len(prof), 6, CARDI_D)
    tube(p, [pt(5, j) for j in range(n + 1)], [1.15] * (n + 1), 7, CARDI_D)
    tube(p, [pt(0, j) for j in range(n + 1)], [0.8] * (n + 1), 6, CARDI_D)
    for sg in (1, -1):   # ブラウスの襟と、首から下げた社員証のひも（札はゲーム側で描く）
        tube(p, [(1.4, sg * 4.3, 24.8), (4.2, sg * 3.6, 24.0), (6.0, sg * 1.6, 20.6)], [0.9, 1.3, 0.3], 6, BLOUSE, k=0.93)
        tube(p, [(-3.2, sg * 2.6, 24.6), (1.0, sg * 4.6, 24.4), (5.4, sg * 3.6, 21.4), (7.0, sg * 1.6, 18.4), (7.4, 0, 16.6)], [0.42] * 5, 5, CORD)
    return p


def ol_head():
    p = Part(OL_GLOSS)
    tube(p, [(0, 0, -2), (1, 0, 6)], [2.9, 3.0], 14, OL_SKIN)
    old = set(p.bm.faces)
    p.ball(2, 0, 12, 9.3, OL_SKIN, sub=4)
    skull_ = set(p.bm.faces) - old
    stain(p, skull_, BRUISE, lambda c: 0.4 * math.exp(-((abs(c.y) - 3.9) / 2.4) ** 2 - ((c.z - 9.8) / 1.6) ** 2) * (1 if c.x > 7 else 0))
    p.ball(11.3, 0, 8.9, 1.15, OL_SKIN, sub=2)
    for sg in (1, -1):
        # 上の空を見ているだけの、眠そうな目
        mark = len(p.bm.verts)
        p.ball(0, 0, 0, 3.3, WHITE, scale=(0.5, 0.95, 0.95), sub=3)
        p.ball(1.4, 0, 0.35, 1.3, INK, scale=(0.5, 1, 1), sub=2)
        p.ball(0.1, 0, 2.0, 3.35, OL_SKIN, scale=(0.53, 1, 0.52), sub=3, k=0.85)
        tube(p, [(0.9, -sg * 2.6, 0.95), (1.95, 0, 0.75), (1.0, sg * 3.2, 0.5), (0.3, sg * 4.3, 0.1)], [0.3, 0.55, 0.5, 0], 6, INK)
        p.ball(0.1, 0, -3.0, 2.8, BRUISE, scale=(0.45, 0.9, 0.26), sub=2)
        tube(p, [(0.3, -2.4, 4.9), (0.6, 0, 5.2), (0.2, 2.4, 5.0)], [0.3, 0.55, 0.3], 6, OL_HAIR)
        since(p, mark, Matrix.Translation((10.1, sg * 3.9, 11.6)) @ Matrix.Rotation(-sg * 0.1, 4, 'X'))
    # 寝ぐせのついた髪。前髪は左右に割れ、横の毛があごまで垂れる
    p.ball(-0.6, 0, 13.4, 10.2, OL_HAIR, scale=(1, 1.02, 1), sub=3)
    for sg in (1, -1):
        tube(p, [(4.5, sg * 6.5, 20), (6.0, sg * 9.3, 14), (5.4, sg * 9.8, 7), (6.2, sg * 8.8, 0.5)], [2.0, 2.0, 1.5, 0], 7, OL_HAIR)
        tube(p, [(1.0, sg * 7.5, 18), (1.4, sg * 10.0, 12), (0.6, sg * 9.8, 5)], [2.4, 2.0, 0], 7, OL_HAIR)
        tube(p, [(5.0, sg * 1.0, 21.6), (9.4, sg * 3.4, 19.2), (10.4, sg * 6.0, 16.0)], [1.9, 1.6, 0], 7, OL_HAIR)
    for a, b, c in [((0, -1, 22), (2, -2, 27), (6, -4, 28)), ((-4, 3, 22), (-6, 5, 26), (-10, 6, 26)), ((-7, -4, 19), (-11, -6, 21), (-14, -7, 19.5)), ((2, 3, 22), (4, 5, 25.5), (8, 6.5, 25))]:
        tube(p, [a, b, c], [1.3, 0.8, 0], 6, OL_HAIR)
    p.ball(-10.2, 0, 10.6, 2.3, STRAP, scale=(0.7, 1.15, 1.15), sub=2)   # 髪ゴム
    since(p, 0, Matrix.Scale(HEAD_K, 4))
    return p


def ol_tail():
    """後ろで結んだ髪。原点は結び目で、下へ垂れる"""
    p = Part(OL_GLOSS)
    tube(p, [(0.6, 0, 1), (-1.2, 0, -2.5), (-1.6, 0.4, -7), (-0.6, -0.3, -12), (0.8, 0.2, -17)], [1.6, 3.2, 3.4, 2.3, 0], 9, OL_HAIR)
    tube(p, [(-1.0, 1.2, -4), (-2.8, 2.4, -9), (-2.2, 3.0, -13)], [1.7, 1.2, 0], 6, OL_HAIR)
    return p


def ol_lens():
    """ドリンクの間だけ、目が光る"""
    p = Part({WHITE: 1})
    for sg in (1, -1):
        p.ball(11.4, sg * 3.9, 11.5, 3.1, WHITE, 'glow', scale=(0.3, 1, 0.9), sub=2)
    since(p, 0, Matrix.Scale(HEAD_K, 4))
    return p


def ol_mouth(kind):
    """どれも開いた口。0 = ぽかん（よだれつき）、1 = 叫ぶ、2 = 気の抜けた笑い"""
    p, red = Part(OL_GLOSS), '#D8283C'
    w, h, z = ((2.1, 2.5, 4.9), (2.8, 3.3, 4.5), (3.0, 1.7, 5.0))[kind]
    p.ball(9.1, 0, z, 1, INK, scale=(1.35, w, h), sub=3)
    p.ball(9.7, 0, z - h * 0.42, 1, red, scale=(1.1, w * 0.78, h * 0.5), sub=2)
    if kind == 0:
        p.ball(9.9, -1.9, z - 2.6, 0.62, '#BDEBFF', scale=(0.8, 1, 2.2), sub=2)
    since(p, 0, Matrix.Scale(HEAD_K, 4))
    return p


def ol_arm_up():
    p = Part(OL_GLOSS)
    lathe(p, [(3.9, -7), (4.3, -2), (3.7, 2.2), (0, 3.8)], 16, BLOUSE)
    lathe(p, [(3.9, -14), (4.6, -10), (4.6, -7), (5.3, -4.4), (5.5, -3.0), (4.4, -2.6)], 16, CARDI, wob=crumple(0.03, 3))
    slim(p)
    return p


def ol_arm_low():
    """指先しか出ない、長すぎるそで"""
    p = Part(OL_GLOSS)
    p.ball(0, 0, 0, 4.1, CARDI, sub=2)
    lathe(p, [(0, -11.6), (4.7, -12.4), (5.2, -11.6), (4.5, -8.6), (4.8, -5), (4.1, 0)], 16, CARDI, wob=crumple(0.04, 7))
    lathe(p, [(4.6, -12.7), (5.3, -12.4), (5.3, -10.9), (4.6, -10.6)], 16, CARDI_D)
    slim(p)
    p.ball(0, 0, -13.4, 2.6, OL_SKIN, scale=(1, 0.85, 1), sub=2)
    return p


def ol_leg_up():
    p = Part(OL_GLOSS)
    lathe(p, [(3.9, -17), (4.6, -8)], 16, TIGHTS)
    lathe(p, [(4.8, -13.4), (7.0, -13.9), (7.2, -13.0), (6.9, -6), (6.4, -2), (5.4, 1), (0, 4)], 18, SKIRT)
    slim(p)
    return p


def ol_leg_low():
    p = Part(OL_GLOSS)
    p.ball(0, 0, 0, 4.0, TIGHTS, sub=2)
    lathe(p, [(0, -17.4), (2.7, -17.2), (2.7, -14), (4.1, -6), (3.9, 0)], 16, TIGHTS)
    slim(p)
    return p


def ol_foot():
    """かかとを引きずるオフィスサンダル"""
    p = Part(OL_GLOSS)
    p.slab(-5.4, 8.8, -3.7, 3.7, -3.6, -2.0, SANDAL, ch=0.5, bottom=True)
    p.ball(-1.6, 0, -0.4, 2.7, TIGHTS, scale=(1.2, 0.9, 1), sub=2)
    p.ball(4.0, 0, -1.1, 2.9, TIGHTS, scale=(1.55, 1.0, 0.62), sub=2)
    tube(p, [(3.4, -3.6, -2.2), (3.2, -2.6, 0.4), (3.0, 0, 1.3), (3.2, 2.6, 0.4), (3.4, 3.6, -2.2)], [1.3] * 5, 7, STRAP)
    since(p, 0, Matrix.Diagonal((0.92, 0.84, 1, 1)))
    return p


def ol_bag():
    """昼に買ったコンビニ袋。原点は持ち手（手の中）"""
    p = Part(OL_GLOSS)
    for y in (-1.2, 1.2):
        tube(p, [(-4.4, y, -7.5), (-2.6, y, -2.5), (0, y * 0.3, 0.2), (2.6, y, -2.5), (4.4, y, -7.5)], [1.1, 0.7, 0.55, 0.7, 1.1], 6, POLY)
    wob = lambda q, j, i: Vector((q.x * (1 + 0.05 * math.sin(j * 2.3 + i)), q.y * 0.62, q.z + 0.4 * math.sin(j * 1.7)))
    lathe(p, [(0, -18.6), (4.6, -18.2), (6.6, -15.6)], 16, POLY, wob=wob)
    lathe(p, [(6.6, -15.6), (6.75, -12.6)], 16, SHOP, wob=wob)
    lathe(p, [(6.75, -12.6), (6.4, -9.4), (5.2, -7.0), (0, -7.6)], 16, POLY, wob=wob)
    mark = len(p.bm.verts)
    lathe(p, [(1.7, -4), (1.7, 1.6), (0.8, 2.8), (0.8, 3.4)], 10, '#7CC8F0')   # お茶のペットボトル
    lathe(p, [(1.0, 3.2), (1.0, 4.4), (0, 4.4)], 10, SHOP)
    since(p, mark, Matrix.Translation((2.6, 0, -7.4)) @ Matrix.Rotation(0.3, 4, 'Y'))
    return p


def beam():
    """斬れる障害物の上に出す光の線。色はゲーム側"""
    p = Part()
    p.slab(-0.5, 0.5, -0.02, 0.02, 0, 0.03, WHITE, 'glow', ch=0)
    return p


def build():
    old = bpy.data.scenes.get(SCENE)
    if old:
        for o in list(old.collection.all_objects):
            m = o.data
            bpy.data.objects.remove(o)
            if m and not m.users:
                bpy.data.meshes.remove(m)
        bpy.data.scenes.remove(old)
    sc = bpy.data.scenes.new(SCENE)
    mats = []
    for n in MATS:
        name = 'runner_' + n
        m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        m.use_nodes = True
        t = m.node_tree
        t.nodes.clear()
        out = t.nodes.new('ShaderNodeOutputMaterial')
        sh = t.nodes.new('ShaderNodeEmission' if n == 'glow' else 'ShaderNodeBsdfPrincipled')
        at = t.nodes.new('ShaderNodeVertexColor')
        at.layer_name = 'Color'
        t.links.new(at.outputs[0], sh.inputs[0])
        t.links.new(sh.outputs[0], out.inputs[0])
        mats.append(m)

    ha, hb = hurdle(0), hurdle(1)
    parts = {
        'Floor1': floor(1, [(0, .56, 0, .5), (.56, 1, 0, .5), (0, .38, .5, 1), (.38, 1, .5, 1)]),
        'Floor2': floor(2, [(0, 1, 0, .36), (0, .5, .36, 1), (.5, 1, .36, .7), (.5, 1, .7, 1)]),
        'Floor3': floor(3, [(0, .4, 0, .62), (.4, 1, 0, .3), (.4, 1, .3, .62), (0, .66, .62, 1), (.66, 1, .62, 1)]),
        'Swamp': swamp(), 'Boost': boost(), 'Pad': pad(), 'Goal': goal(),
        'PitWall': pit_wall(), 'PitBottom': pit_bottom(), 'PitEdge': pit_edge(),
        'HurdleA': ha, 'HurdleB': hb,
        'HurdleALow': cut(ha, False), 'HurdleAHigh': cut(ha, True),
        'HurdleBLow': cut(hb, False), 'HurdleBHigh': cut(hb, True),
        'Ring': ring(), 'Drink': drink(), 'Spark': spark(), 'Board': board(),
        'Lantern': lantern(), 'LanternFire': lantern_fire(), 'Gate': gate(), 'GatePortal': gate_portal(),
        'ReaperBody': reaper_body(), 'ReaperCloak': reaper_cloak(), 'ReaperScythe': reaper_scythe(),
        'ReaperSeal': reaper_seal(), 'ReaperChain': reaper_chain(),
        'Verge1': verge(1), 'Verge2': verge(2), 'Fence1': fence(False), 'Fence2': fence(True),
        'Cathedral': cathedral(), 'Peaks': peaks(), 'Ruin': ruin(), 'TreeA': tree(4, 0.12), 'TreeB': tree(9, -0.2),
        'Graves': graves(), 'Crypt': crypt(),
        'HeroTorso': hero_torso(), 'HeroHead': hero_head(), 'HeroGlasses': hero_glasses(), 'HeroLens': hero_lens(),
        'HeroMouthA': hero_mouth(0), 'HeroMouthB': hero_mouth(1), 'HeroMouthC': hero_mouth(2),
        'HeroArmU': hero_arm_up(), 'HeroArmL': hero_arm_low(),
        'HeroLegU': hero_leg_up(), 'HeroLegL': hero_leg_low(), 'HeroFoot': hero_foot(), 'HeroBag': hero_bag(), 'Beam': beam(),
        'OlTorso': ol_torso(), 'OlHead': ol_head(), 'OlTail': ol_tail(), 'OlLens': ol_lens(),
        'OlMouthA': ol_mouth(0), 'OlMouthB': ol_mouth(1), 'OlMouthC': ol_mouth(2),
        'OlArmU': ol_arm_up(), 'OlArmL': ol_arm_low(), 'OlLegU': ol_leg_up(), 'OlLegL': ol_leg_low(), 'OlFoot': ol_foot(), 'OlBag': ol_bag(),
    }
    report = []
    for i, (name, p) in enumerate(parts.items()):
        me = bpy.data.meshes.new(name)
        body_ = name.startswith(('Hero', 'Ol'))   # 主人公の部品。px 単位
        smooth = body_ or name in ('Board', 'Drink')
        if smooth:
            finish_smooth(p, 9.0 if body_ else 0.12, name not in ('HeroLens', 'OlLens'))   # 主人公は px、ほかはマスが単位
        bmesh.ops.triangulate(p.bm, faces=p.bm.faces)
        p.bm.to_mesh(me)
        if smooth:
            me.shade_smooth()
            me.set_sharp_from_angle(angle=math.radians(50))   # これより急な角だけ、くっきり残す
        p.bm.free()
        for m in mats:
            me.materials.append(m)
        me.color_attributes.active_color_index = 0
        me.color_attributes.render_color_index = 0
        o = bpy.data.objects.new(name, me)
        o.location = (i % 6 * 1.6, -(i // 6) * 1.8, 0) if i < 24 else (i % 6 * 5 - 8, (i // 6 - 3) * 3, 0)   # 見やすく並べるだけ。ゲームは位置を無視する
        if body_:
            o.scale = (0.03, 0.03, 0.03)   # px 単位で大きいので、見る用に縮める（ゲームは無視する）
        sc.collection.objects.link(o)
        report.append(f'{name}:{len(me.polygons)}')
    return sc, report


def export(sc):
    os.makedirs(OUT, exist_ok=True)
    glb = os.path.join(tempfile.gettempdir(), 'runner_stage.glb')
    win = bpy.context.window
    back = win.scene
    win.scene = sc
    try:
        bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_active_scene=True, export_yup=True,
                                  export_texcoords=False, export_normals=True, export_animations=False,
                                  export_vertex_color='ACTIVE')
    finally:
        win.scene = back
    data = open(glb, 'rb').read()
    os.remove(glb)
    with open(os.path.join(OUT, 'stage.js'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('// tools/build_stage.py が書き出した3Dモデル（glb を base64 にしたもの）。手で編集しない\n')
        f.write("window.STAGE_GLB = '" + base64.b64encode(data).decode() + "';\n")
    bpy.data.libraries.write(os.path.join(OUT, 'stage.blend'), {sc}, compress=True)
    return len(data)


_sc, _report = build()
print(' '.join(_report))
print('glb bytes', export(_sc))
