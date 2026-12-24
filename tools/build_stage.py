# 3D版の床・穴・障害物を Blender で組み立てて models/ に書き出す
# 使い方: Blender のスクリプト画面か Blender MCP から
#   exec(compile(open(r'...\tools\build_stage.py', encoding='utf-8').read(), r'...\tools\build_stage.py', 'exec'))
# 出力: models/stage.js（ゲームが読む）、models/stage.blend（Blender で開いて見る用）
#
# 1マス = 1m。x = 進む向き、y = 奥、z = 上。原点はマスの中心の床面。
# 材質は名前でゲーム側（stage3d.js）と対応する: stone = 光を受ける、glow = 自分で光る、liquid = 血の沼
import base64, math, os, random, tempfile
import bpy, bmesh
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'models')
SCENE = 'RunnerStage'
MATS = ['stone', 'glow', 'liquid']

BONE, BONE_D, BLOOD = '#EDE4D3', '#A99C88', '#C81F36'
IRON, IRON_L = '#3A3350', '#6B6088'
WHITE = '#FFFFFF'


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


class Part:
    """面ごとに色と材質を持つメッシュ"""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Color')

    def face(self, pts, color, mat='stone', k=1.0, shade=None):
        f = self.bm.faces.new([self.bm.verts.new(p) for p in pts])
        f.material_index = MATS.index(mat)
        c = lin(color)
        for l in f.loops:
            q = k * (shade(l.vert.co) if shade else 1)
            l[self.col] = (c[0] * q, c[1] * q, c[2] * q, 1)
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
                l[self.col] = (c[0] * k, c[1] * k, c[2] * k, 1)

    def copy(self):
        p = Part.__new__(Part)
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


def pad_ring():
    """跳躍陣から立ちのぼる光の輪（ゲーム側で動かす）"""
    p, n = Part(), 24
    for i in range(n):
        a, b = i * math.tau / n, (i + 1) * math.tau / n
        q = lambda r, t: (r * math.cos(t), r * math.sin(t), 0)
        p.face([q(0.37, a), q(0.43, a), q(0.43, b), q(0.37, b)], '#C77BFF', 'glow')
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
        'Swamp': swamp(), 'Boost': boost(), 'Pad': pad(), 'PadRing': pad_ring(), 'Goal': goal(),
        'PitWall': pit_wall(), 'PitBottom': pit_bottom(), 'PitEdge': pit_edge(),
        'HurdleA': ha, 'HurdleB': hb,
        'HurdleALow': cut(ha, False), 'HurdleAHigh': cut(ha, True),
        'HurdleBLow': cut(hb, False), 'HurdleBHigh': cut(hb, True),
    }
    report = []
    for i, (name, p) in enumerate(parts.items()):
        me = bpy.data.meshes.new(name)
        bmesh.ops.triangulate(p.bm, faces=p.bm.faces)
        p.bm.to_mesh(me)
        p.bm.free()
        for m in mats:
            me.materials.append(m)
        me.color_attributes.active_color_index = 0
        me.color_attributes.render_color_index = 0
        o = bpy.data.objects.new(name, me)
        o.location = (i % 6 * 1.6, -(i // 6) * 1.8, 0)   # 見やすく並べるだけ。ゲームは位置を無視する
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
