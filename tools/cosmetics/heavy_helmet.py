# The Heavy Ballistic helmet (Elite), riot-gear pattern: an open-face riot helmet. A thick, rounded, matte composite shell
# cut to cover the ears and the back of the head, with a moulded brow ridge, a raised crown ridge and a bolted crown vent
# plate; a large clear face shield of thick polycarbonate (no frame round the glass) hanging from a pivot band across the
# brow, with a rubber seal along its top edge and a row of screws, pivoting on a round hub with a star grip knob at each
# temple; a padded, quilted neck protector hanging from the back rim to the collar; padded leather ear pieces behind
# vented shell sides; a quilted brow liner pad; a chin strap with a moulded chin cup and a quick-release buckle.
# Fictional design: no markings of any real maker.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\heavy_helmet.py [-- --preview <folder>] [--fast]
# Writes assets/cosmetics/heavy_helmet.glb (meshes heavy_helmet_lod0 / _lod1 / _lod2; material 0 = the helmet, baked;
# material '<name>_visor' = the shield's band, seal, screws and edge (same textures: the game turns it with the glass when
# the shield is raised, GEAR_ITEMS.heavy.lift); material '<name>_glass' = the shield) and heavy_helmet_extro.webp (the
# Extro colourway's base colour; the .glb carries Aethia's). Skinned to the head bone, except the neck protector: it is
# weighted from the head through the neck to the chest down its height, so it bends with the neck instead of cutting
# into the collar. The glass carries its own UVs in metres / 0.25 (the game draws fine scratches with them).
#
# Modelled in game space round the real heads (all six, from assets/people): crown 1.802, forehead r 0.111 at y 1.70-1.72
# (r from the axis x = 0, z = -0.012), nose tip z -0.140 at y 1.64, chin z -0.119 at y 1.58, ears out to x 0.093,
# back of the head r 0.107 at y 1.70.
import sys, os, math, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import kit
from kit import TM, log

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'preview')
FAST = '--fast' in ARGS
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'heavy_helmet')
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', 'heavy_helmet.glb')
NAME = 'heavy_helmet'
TEX = 1024
PI = math.pi
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
lerp = lambda a, b, t: a + (b - a) * t
wrapa = lambda a: math.atan2(math.sin(a), math.cos(a))

# ================================================================== shape (game space)
CEQ = (0.0, 1.700, -0.012)                     # centre of the shell's widest ring
RX, RZF, RZB, RY = 0.1355, 0.1525, 0.1425, 0.1395
NXZ, NY = 2.15, 2.3
SHELL_T = 0.0105                               # thick moulded composite
NC, NR = 46, 14
# the rim: across the brow, steeply down in front of the ear to the jaw line, round the back of the head at the nape
RIM = [(0.0, 1.742), (0.50, 1.739), (0.66, 1.727), (0.80, 1.690), (0.95, 1.625), (1.10, 1.590), (1.30, 1.580), (1.75, 1.580), (2.30, 1.594), (2.80, 1.610), (PI, 1.613)]
HUB_Y = 1.712                                  # the shield's pivot hubs, on the temples
TH_S = 1.30                                    # the shield wraps round to here each side
LIFT = 1.05                                    # how far the game turns the shield up for the binoculars (radians)

def rim_y(th):
    a = abs(wrapa(th))
    for (a0, y0), (a1, y1) in zip(RIM, RIM[1:]):
        if a <= a1: return lerp(y0, y1, sm((a - a0) / (a1 - a0)))
    return RIM[-1][1]

def sel(rx, rzf, rzb, th, n):
    s, c = abs(math.sin(th)), abs(math.cos(th)); rz = rzf if math.cos(th) > 0 else rzb
    return ((s / rx) ** n + (c / rz) ** n) ** (-1 / n) if s + c > 0 else rx

def tuck(th):  # how much the skirt below the widest ring tucks in: more at the sides and the nape
    a = abs(wrapa(th)); return lerp(0.03, 0.075, sm((a - 0.6) / 0.9))

def merid(th, m):
    R = sel(RX, RZF, RZB, th, NXZ)
    if m <= PI / 2:
        r = R * math.sin(m) ** (2 / NY) if m > 0 else 0.0; y = CEQ[1] + RY * math.cos(m) ** (2 / NY)
    else:
        d = m - PI / 2; y = CEQ[1] - d * RY * 0.9; r = R * (1 - tuck(th) * sm(d / 0.9) ** 2)
    return np.array([r * math.sin(th), y, CEQ[2] - r * math.cos(th)])

def m_at(y):
    if y >= CEQ[1]: return math.acos(min(1.0, max(0.0, (y - CEQ[1]) / RY) ** (NY / 2)))
    return PI / 2 + (CEQ[1] - y) / (RY * 0.9)

def dome_r(th, y):
    p = merid(th, m_at(y)); return math.hypot(p[0], p[2] - CEQ[2])

def shell_at(th, y, out=0.0):
    m = m_at(y); e = 1e-4; p = merid(th, m)
    du = merid(th + e, m) - merid(th - e, m); dv = merid(th, m + e) - merid(th, max(0.0, m - e))
    n = Vector(np.cross(dv, du)).normalized()
    if n.dot(Vector(p) - Vector((0, 1.69, CEQ[2]))) < 0: n = -n
    return tuple(Vector(p) + n * out), tuple(n)

def shell_frame(th, y, out=0.0, up=(0, 1, 0)):
    p, n = shell_at(th, y, out); return kit.frame_to(p, n, up)

def polar(th, y, r): return np.array([r * math.sin(th), y, CEQ[2] - r * math.cos(th)])

def at(M, x, y, z=0.0): return M @ Vector((x, y, z))

# ---- the pivot band and the shield
def band_y(th):
    a = abs(th); return 1.755 if a < 0.85 else lerp(1.755, HUB_Y, sm((a - 0.85) / (PI / 2 - 0.85)))

def band_h(th):
    a = abs(th); return lerp(0.0170, 0.0125, sm((a - 1.0) / (PI / 2 - 1.0)))

BAND_IN, BAND_OUT = 0.0009, 0.0060             # the band's faces, out from the shell (horizontally)
SH_GAP, SH_T = 0.0012, 0.0048                 # gap between band and shield, shield thickness

def sh_top(u): return band_y(u) + 0.002

def sh_bot(u):
    # deepest under the chin, sweeping up toward the sides (clear of the shoulders and the vest when the head turns down)
    a = abs(u); y = 1.516 + 0.104 * (a / TH_S) ** 1.9; ru = 0.30
    if a > TH_S - ru: q = min(1.0, (a - (TH_S - ru)) / ru); y += 0.040 * (1 - math.sqrt(max(0.0, 1 - q * q)))
    return y

def sh_r(u, y, out=0.0):
    """The shield's inner face at (u, y) is at radius sh_r: it hangs from the band and leans out as it comes down, so it
    stands well clear of the face, with a slight vertical bow."""
    yt = sh_top(u); rt = dome_r(u, yt) + BAND_OUT + SH_GAP; c = math.cos(u)
    tilt = 0.07 + 0.20 * c * c; d = max(0.0, yt - y); span = max(0.05, yt - sh_bot(u))
    return rt + tilt * d + 0.007 * math.sin(PI * min(1.0, d / span)) * (0.4 + 0.6 * c * c) + out

def sh_pt(u, v, out=0.0):
    y = lerp(sh_bot(u), sh_top(u), v); return polar(u, y, sh_r(u, y, out))

# ================================================================== the six heads
HEADS = None
def heads():
    global HEADS
    if HEADS is None:
        HEADS = np.concatenate([kit.game_part('head%d' % t, 0)[0] for t in range(6)]); HEADS = HEADS[HEADS[:, 1] > 1.542]
    return HEADS

def on_head(c, d, off, cone=0.10):
    c = np.asarray(c, float); d = np.asarray(d, float); d = d / np.linalg.norm(d); P = heads() - c
    L = np.linalg.norm(P, axis=1); cosang = (P @ d) / np.maximum(L, 1e-9)
    k = cosang > math.cos(cone)
    far = (P[k] @ d).max() if k.any() else 0.08
    return c + d * (far + off)

# ================================================================== mesh helpers
def slab(name, OUTG, ING, mat, UV=None, caps=True):
    """A closed solid between two (nr, nc, 3) game-space grids (the outer and inner faces of a panel), with its edges.
    UV: optional (nr, nc, 2) 'param' coordinates for the procedural shading (edges get the outer face's)."""
    nr, nc = OUTG.shape[:2]; bm = bmesh.new(); lay = bm.loops.layers.uv.new('param')
    V = [[[bm.verts.new(kit.B(G_[i, j])) for j in range(nc)] for i in range(nr)] for G_ in (OUTG, ING)]
    uv = (lambda i, j: tuple(UV[i, j])) if UV is not None else (lambda i, j: (j / max(1, nc - 1), i / max(1, nr - 1)))
    def face(vs, ij):
        try: f = bm.faces.new(vs)
        except ValueError: return
        for l, (i, j) in zip(f.loops, ij): l[lay].uv = uv(i, j)
    for i in range(nr - 1):
        for j in range(nc - 1):
            q = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
            face([V[0][a][b] for a, b in q], q); face([V[1][a][b] for a, b in reversed(q)], list(reversed(q)))
    ring = [(i, 0) for i in range(nr)] + [(nr - 1, j) for j in range(1, nc)] + [(i, nc - 1) for i in range(nr - 2, -1, -1)] + [(0, j) for j in range(nc - 2, 0, -1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        face([V[0][a[0]][a[1]], V[0][b[0]][b[1]], V[1][b[0]][b[1]], V[1][a[0]][a[1]]], [a, b, b, a])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = kit.link(bpy.data.objects.new(name, me)); ob.data.materials.append(mat); return ob

# ================================================================== materials (procedural; baked onto one texture set)
def mats():
    M = {}
    def paint(n, edges=True):  # the shell: a matte textured riot-gear coating, near-black with the nation's tint, scuffed pale at the edges
        o = n.coord(); nat = kit.nation_value(n)
        base = n.mix(nat, n.mix(n.noise(8, 3, 0.5), kit.srgb(0x2a313a), kit.srgb(0x313943)), n.mix(n.noise(8, 3, 0.5), kit.srgb(0x232925), kit.srgb(0x29302a)))
        base = n.mix(1.0, base, n.ramp(n.noise(22, 4, 0.6), 0.9, 1.07, 0.3, 0.7), 'RGBA', 'MULTIPLY')
        grime = n.math('SUBTRACT', 1.0, n.ao(0.028, False, 16)); grime = n.math('MULTIPLY', grime, n.ramp(n.noise(28, 4, 0.6), 0.5, 1.1, 0.3, 0.7))
        col = n.mix(n.math('MINIMUM', grime, 0.75), base, (0.014, 0.014, 0.013))
        # edge wear: the coating rubbed through to the grey moulding on corners and rims, in broken patches
        edge = n.ramp(n.ao(0.005, True, 8), 1.0, 0.0, 0.25, 0.8); chips = n.ramp(n.noise(100, 4, 0.65), 0.0, 1.0, 0.52, 0.64)
        wear = n.math('MULTIPLY', n.math('MULTIPLY', edge, chips), n.ramp(n.ao(0.011, False, 12), 0.0, 1.0, 0.6, 0.92)) if edges else n.math('MULTIPLY', chips, 0.0)
        # scuffs: rubbed patches on the exposed curves (crown, sides), and fine scratches
        scuff = n.math('MULTIPLY', n.ramp(n.noise(14, 5, 0.7), 0.0, 1.0, 0.62, 0.74), n.ramp(n.noise(160, 3, 0.6), 0.0, 1.0, 0.35, 0.7))
        scr = n.ramp(n.noise(85, 2, 0.4, n.vmath('MULTIPLY', o, (1.0, 6.0, 1.0)), distortion=1.8), 0.0, 1.0, 0.72, 0.755)
        scr2 = n.ramp(n.noise(60, 2, 0.4, n.vmath('MULTIPLY', o, (7.0, 1.0, 2.0)), distortion=2.2), 0.0, 1.0, 0.735, 0.76)
        wear = n.math('MAXIMUM', n.math('MULTIPLY', wear, 0.8), n.math('MAXIMUM', n.math('MULTIPLY', scr, 0.35), n.math('MULTIPLY', scr2, 0.28)))
        col = n.mix(n.math('MULTIPLY', scuff, 0.45), col, n.mix(nat, kit.srgb(0x3d454e), kit.srgb(0x343b35)))
        col = n.mix(wear, col, kit.srgb(0x5b5f63))
        rough = n.math('ADD', n.math('ADD', 0.70, n.math('MULTIPLY', n.noise(40, 3), 0.08)), n.math('MULTIPLY', grime, 0.15))
        rough = n.math('SUBTRACT', rough, n.math('ADD', n.math('MULTIPLY', wear, 0.2), n.math('MULTIPLY', scuff, 0.12)))
        grain = n.noise(950, 2, 0.6)  # the sprayed texture coat: a fine orange-peel grain
        h = n.math('ADD', n.math('MULTIPLY', grain, 0.3), n.math('MULTIPLY', n.noise(210, 3, 0.6), 0.08))
        h = n.math('SUBTRACT', h, n.math('ADD', n.math('MULTIPLY', scr, 0.28), n.math('MULTIPLY', scr2, 0.22)))
        return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, 0.5, 0.0006))
    M['paint'] = kit.material('paint', paint)
    M['browpaint'] = kit.material('browpaint', lambda n: paint(n, False))
    def polymer(n):  # the pivot band, hubs, knobs, crown plate, chin cup, buckle: black glass-filled nylon, satin
        f = n.noise(500, 3); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85)
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 8))
        col = n.mix(n.math('MULTIPLY', edge, 0.5), n.mix(f, (0.013, 0.013, 0.014), (0.021, 0.021, 0.022)), (0.075, 0.075, 0.076))
        col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.006, 0.006, 0.006))
        return dict(color=col, rough=n.math('ADD', 0.42, n.math('MULTIPLY', f, 0.12)), metal=0.0, normal=n.bump(n.noise(1300, 1, 0.3), 0.15, 0.0003))
    M['polymer'] = kit.material('polymer', polymer)
    def steel(n):  # screws and rivets: black-oxide steel, bright where worn
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.005, False, 8)); edge = n.ramp(n.ao(0.002, True, 6), 1.0, 0.0, 0.3, 0.8)
        col = n.mix(edge, n.mix(n.noise(60, 3), (0.06, 0.06, 0.062), (0.09, 0.09, 0.092)), (0.42, 0.42, 0.43))
        col = n.mix(n.math('MULTIPLY', dirt, 1.2), col, (0.03, 0.028, 0.026))
        return dict(color=col, rough=n.math('ADD', 0.32, n.math('MULTIPLY', dirt, 0.35)), metal=0.9, normal=None)
    M['steel'] = kit.material('steel', steel)
    def rubber(n):  # edge trim, the shield's seal
        f = n.noise(400, 5, 0.6); dust = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 10))
        col = n.mix(n.math('MULTIPLY', dust, 0.6), n.mix(f, (0.011, 0.011, 0.012), (0.019, 0.019, 0.02)), (0.07, 0.068, 0.064))
        return dict(color=col, rough=n.math('ADD', 0.62, n.math('MULTIPLY', f, 0.18)), metal=0.0, normal=n.bump(n.noise(1500, 2, 0.5), 0.3, 0.0004))
    M['rubber'] = kit.material('rubber', rubber)
    def quilt(n):  # the neck protector: black ballistic nylon, quilted in padded rows, sewn with dark grey thread
        uv = n.sep(n.uvmap()); u, v = uv['X'], uv['Y']
        f = n.noise(1200, 4, 0.7); g = n.noise(90, 3, 0.6)
        # the rows' seams (v = 0.25, 0.5, 0.75) with a line of stitches along each, and the stitched edge
        fv = n.math('FRACT', n.math('MULTIPLY', v, 4.0)); dseam = n.math('MINIMUM', fv, n.math('SUBTRACT', 1.0, fv))
        seam = n.ramp(dseam, 1.0, 0.0, 0.0, 0.05)
        dash = n.ramp(n.math('SINE', n.math('MULTIPLY', u, 520.0)), 0.0, 1.0, 0.1, 0.5)
        stitch = n.math('MULTIPLY', n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', dseam, 0.022)), 1.0, 0.0, 0.0, 0.006), dash)
        weave = n.math('MULTIPLY', n.math('ADD', n.math('SINE', n.math('MULTIPLY', u, 3800.0)), n.math('SINE', n.math('MULTIPLY', v, 3400.0))), 0.25)
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 10))
        base = n.mix(n.math('MULTIPLY', g, 0.5), (0.016, 0.017, 0.018), (0.024, 0.025, 0.027))
        col = n.mix(n.math('MULTIPLY', seam, 0.6), base, (0.006, 0.006, 0.006))
        col = n.mix(stitch, col, (0.07, 0.07, 0.072)); col = n.mix(n.math('MULTIPLY', dirt, 0.5), col, (0.01, 0.01, 0.01))
        h = n.math('ADD', n.math('ADD', weave, n.math('MULTIPLY', f, 0.25)), n.math('SUBTRACT', n.math('MULTIPLY', stitch, 0.5), n.math('MULTIPLY', seam, 0.6)))
        return dict(color=col, rough=n.math('ADD', 0.78, n.math('MULTIPLY', f, 0.1)), metal=0.0, normal=n.bump(h, 0.45, 0.0006))
    M['quilt'] = kit.material('quilt', quilt)
    def leather(n):  # ear pieces, brow pad, binding: black leather with a fine grain and a soft sheen
        uv = n.sep(n.uvmap()); u, v = uv['X'], uv['Y']
        grain = n.voronoi(2400); g2 = n.noise(700, 4, 0.6)
        fv = n.math('FRACT', n.math('MULTIPLY', u, 3.0)); dseam = n.math('MINIMUM', fv, n.math('SUBTRACT', 1.0, fv))
        stitch = n.math('MULTIPLY', n.ramp(dseam, 1.0, 0.0, 0.0, 0.025), n.ramp(n.math('SINE', n.math('MULTIPLY', v, 260.0)), 0.0, 1.0, 0.1, 0.5))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 10))
        col = n.mix(n.math('MULTIPLY', g2, 0.4), (0.014, 0.014, 0.015), (0.022, 0.021, 0.021))
        col = n.mix(n.math('MULTIPLY', stitch, 0.8), col, (0.06, 0.06, 0.062)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.006, 0.006, 0.006))
        rough = n.math('ADD', 0.5, n.math('MULTIPLY', grain, 0.18))
        return dict(color=col, rough=rough, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', grain, 0.6), n.math('MULTIPLY', stitch, 0.4)), 0.35, 0.0004))
    M['leather'] = kit.material('leather', leather)
    def liner(n):
        f = n.noise(260, 6, 0.7)
        return dict(color=n.mix(f, (0.013, 0.014, 0.015), (0.024, 0.025, 0.026)), rough=0.95, metal=0.0, normal=n.bump(n.voronoi(320), 0.4, 0.001))
    M['liner'] = kit.material('liner', liner)
    def strap(n):  # nylon webbing
        o = n.coord(); rib = n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 2600.0))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.06), (0.016, 0.016, 0.017), (0.0, 0.0, 0.0))
        return dict(color=col, rough=0.86, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', n.noise(1600, 1), 0.3)), 0.35, 0.0004))
    M['strap'] = kit.material('strap', strap)
    def polyedge(n):  # the shield's cut edge: thick clear polycarbonate seen edge-on reads pale, faintly green-blue
        f = n.noise(900, 2, 0.5); dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8))
        col = n.mix(f, (0.30, 0.37, 0.38), (0.36, 0.43, 0.44)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.05, 0.06, 0.06))
        return dict(color=col, rough=0.14, metal=0.0, normal=n.bump(n.noise(2400, 1, 0.4), 0.15, 0.0002))
    M['polyedge'] = kit.material('polyedge', polyedge)
    return M

# ================================================================== the parts
NECK_FACES = []

def build(M):
    P = []
    def add(o, small=False, visor=False, neck=False):
        if small: kit.tag(o, 'detail', 1)
        if visor: kit.tag(o, 'visor', 1)
        if neck: kit.tag(o, 'neck', 1)
        P.append(o); return o
    # ---- the shell: thick moulding, liner inside, vent holes over each ear, rounded edges
    G = np.zeros((NR, NC, 3))
    for j in range(NC):
        th = -PI + 2 * PI * j / NC; mr = m_at(rim_y(th))
        for i in range(NR):
            t = i / (NR - 1); G[i, j] = merid(th, mr * (0.55 * t + 0.45 * (1 - (1 - t) ** 1.6)))
    sh = kit.from_grid('shell', G, True, False, False, M['paint'], center=(0, 1.69, CEQ[2])); sh.data.materials.append(M['liner'])
    s = kit.solidify(sh, SHELL_T, -1.0); s.material_offset = 1; s.material_offset_rim = 0
    kit.apply(sh)
    cut = []
    for sx in (-1, 1):  # a cluster of seven vent holes low on each side behind the ear piece
        vf = shell_frame(sx * 1.98, 1.632)
        for (a, b) in [(0, 0)] + [(math.cos(k * PI / 3) * 0.0092, math.sin(k * PI / 3) * 0.0092) for k in range(6)]:
            cut.append(kit.cylinder('vh', 0.0029, 0.05, 12, vf @ TM((a, b, 0.0), (PI / 2, 0, 0)), 0.0, 1))
    cutter = kit.join(cut, 'cutter'); kit.boolean(sh, cutter); kit.apply(sh); kit.remove(cutter)
    kit.bevel_mod(sh, 0.0032, 1, 55); kit.apply(sh); kit.sharp_by_angle(sh, 50); add(sh)
    # ---- rubber edge trim round the rim, where the pivot band does not cover it
    ep = []
    for th in np.linspace(0.60, 2 * PI - 0.60, 70):
        y = rim_y(th); p, nn = shell_at(th, y); q = merid(th, m_at(y) - 0.02); up = (Vector(q) - Vector(p)).normalized()
        ep.append(Vector(p) - Vector(nn) * (SHELL_T * 0.5) + up * 0.0006)
    add(kit.sweep('trim', kit.resample(ep, 0.013), 0.0071, 6, M['rubber'], caps=True))
    # ---- moulded brow ridge above the band: the shell stands out over the shield like a heavy brow
    # (a swelling of the moulding: full thickness on the band, fading into the dome above it and toward the temples)
    nu_, nv_ = 22, 4; OUTG = np.zeros((nv_ + 1, nu_ + 1, 3)); ING = np.zeros_like(OUTG)
    for i in range(nv_ + 1):
        for j in range(nu_ + 1):
            u = -1.10 + 2.20 * j / nu_; v = i / nv_; y0 = band_y(u) + band_h(u) - 0.0010; y = lerp(y0, 1.812 - 0.024 * (u / 1.1) ** 2, v)
            off = 0.0052 * (1 - sm((v - 0.12) / 0.88)) * sm((1.10 - abs(u)) / 0.32) + 0.0004
            OUTG[i, j] = shell_at(u, y, off)[0]; ING[i, j] = shell_at(u, y, -0.0002)[0]
    bw = slab('brow', OUTG, ING, M['browpaint']); add(bw)
    # ---- crown vent plate (bolted) at the top of the back, and the raised crown ridge from the brow to it
    def plate_pt(u, v):
        p, nn = shell_at(PI + u, lerp(1.768, 1.808, v), -0.0006); return np.array(p)
    cp = kit.sheet('crownplate', plate_pt, -0.30, 0.30, 0.0, 1.0, 10, 4, M['polymer'], p=4, center=(0, 1.69, CEQ[2]))
    kit.solidify(cp, 0.0048, 1.0); kit.apply(cp); kit.bevel_mod(cp, 0.0018, 2, 40); kit.apply(cp); add(cp)
    for k in range(3):  # three vent slots
        p, nn = shell_at(PI + (k - 1) * 0.13, 1.789, 0.0032)
        add(kit.rbox('slot', (0.0075, 0.024, 0.0026), kit.frame_to(Vector(p), nn, (0, 1, 0)), 0.0010, 1, M['liner']), True)
    for du in (-0.235, 0.235):
        for y in (1.776, 1.800):
            p, nn = shell_at(PI + du, y, 0.0042); add(kit.hexbolt('cpb', 0.0031, 0.0018, kit.frame_y(Vector(p), nn, (0, 1, 0)), M['steel'], washer=False), True)
    rp, rn = [], []
    for y in np.linspace(1.800, CEQ[1] + RY - 0.0005, 10)[:-1]: p, nn = shell_at(0.0, y); rp.append(p); rn.append(nn)
    rp.append(tuple(merid(0.0, 0.0))); rn.append((0, 1, 0))
    for y in np.linspace(CEQ[1] + RY - 0.0005, 1.810, 7)[1:]: p, nn = shell_at(PI, y); rp.append(p); rn.append(nn)
    nr_ = len(rp); sc = [(lerp(0.55, 1.0, sm(min(i / 5, (nr_ - 1 - i) / 3))), lerp(0.05, 1.0, sm(min(i / 5, (nr_ - 1 - i) / 3)))) for i in range(nr_)]
    add(kit.strip('ridge', rp, rn, kit.band_profile(0.032, 0.0046, 0.5, 0.0015), M['paint'], scale=sc))
    # ---- the pivot band across the brow, hub to hub (it carries the shield: part of the visor assembly)
    nb = 35; BP = np.zeros((nb, 8, 3))
    for k, u in enumerate(np.linspace(-PI / 2, PI / 2, nb)):
        yc, hh = band_y(u), band_h(u)
        prof = [(BAND_IN, -hh), (BAND_OUT - 0.0015, -hh), (BAND_OUT, -hh + 0.0018), (BAND_OUT, hh - 0.0018), (BAND_OUT - 0.0015, hh), (BAND_IN, hh), (BAND_IN - 0.0002, hh * 0.3), (BAND_IN - 0.0002, -hh * 0.3)]
        for j, (dr, dy) in enumerate(prof): BP[k, j] = polar(u, yc + dy, dome_r(u, yc + dy) + dr)
    bd = kit.from_grid('band', BP, True, True, True, M['polymer']); add(bd, visor=True)
    # the shield: a closed slab (inner and outer faces are glass, added per detail level); its cut edge is opaque here
    ring = shield_edge_pts(32, 10); E = np.zeros((len(ring) + 1, 3, 3))
    for k, (u, v) in enumerate(ring + ring[:1]):  # inner face edge, a slightly rounded middle, outer face edge
        E[k, 0] = sh_pt(u, v, 0.0); E[k, 2] = sh_pt(u, v, SH_T); E[k, 1] = (E[k, 0] + E[k, 2]) / 2 + shield_edge_dir(u, v) * 0.0009
    ed = kit.from_grid('shield_edge', E, False, False, False, M['polyedge'], center=(0, 1.62, CEQ[2])); add(ed, visor=True)
    # the rubber seal along the shield's top edge, sitting on the band
    sp = [polar(u, sh_top(u) + 0.0016, sh_r(u, sh_top(u)) + SH_T * 0.45) for u in np.linspace(-TH_S + 0.02, TH_S - 0.02, 36)]
    add(kit.sweep('seal', sp, 0.0026, 6, M['rubber'], caps=True), visor=True)
    # the row of screws through the shield into the band
    for u in np.linspace(-1.08, 1.08, 7):
        y = band_y(u) - 0.0075; p = Vector(polar(u, y, sh_r(u, y) + SH_T)); nn = Vector((math.sin(u), 0.0, -math.cos(u)))
        m = kit.frame_y(p, nn, (0, 1, 0))
        add(kit.revolve('scr', [(0.0, 0.0), (0.0062, 0.0), (0.0064, 0.0009), (0.0042, 0.0013), (0.0041, 0.0019), (0.0036, 0.0031), (0.0, 0.0034)], 16, m, M['steel']), True, visor=True)
        add(kit.rbox('scrslot', (0.0062, 0.0011, 0.0010), m @ TM((0, 0.0033, 0), (PI / 2, 0, 0)), 0.0002, 1, M['liner']), True, visor=True)
    # ---- the pivot hubs at the temples: a round plate with three screws and a star grip knob
    HUBS = {}
    for sx in (-1, 1):
        p, nn = shell_at(sx * PI / 2, HUB_Y, BAND_OUT); hm = kit.frame_y(Vector(p), nn, (0, 1, 0)); HUBS[sx] = (Vector(p), Vector(nn))
        add(kit.revolve('hub%d' % sx, [(0.0, -0.0100), (0.0300, -0.0100), (0.0334, -0.0060), (0.0337, 0.0040), (0.0318, 0.0068), (0.0, 0.0068)], 36, hm, M['polymer']))
        add(kit.revolve('hubring%d' % sx, [(0.0182, 0.0066), (0.0212, 0.0066), (0.0212, 0.0082), (0.0182, 0.0082)], 28, hm, M['polymer']), True)
        for k in range(3):
            a = 2 * PI * k / 3 + PI / 2
            add(kit.revolve('hs', [(0.0, 0.0), (0.0040, 0.0), (0.0041, 0.0008), (0.0028, 0.0022), (0.0, 0.0024)], 12, hm @ TM((0.0255 * math.cos(a), 0.0066, 0.0255 * math.sin(a))), M['steel']), True)
        lobes = lambda t, i: 1.0 + (0.17 * math.cos(5 * t) if 0 < i < 5 else 0.0)
        add(kit.revolve('knob%d' % sx, [(0.0, 0.0078), (0.0150, 0.0078), (0.0168, 0.0100), (0.0170, 0.0185), (0.0158, 0.0215), (0.0120, 0.0232), (0.0, 0.0236)], 30, hm, M['polymer'], wobble=lobes))
        add(kit.revolve('knobcap%d' % sx, [(0.0, 0.0232), (0.0062, 0.0232), (0.0066, 0.0247), (0.0, 0.0252)], 16, hm, M['steel']), True)
    # ---- strap rivets on the outside of the shell (front and rear strap anchors), and the inside parts
    ANCH = {}
    for sx in (-1, 1):
        for key, th, y in (('f', 1.17, 1.640), ('r', 2.02, 1.622)):
            p, nn = shell_at(sx * th, y); add(kit.revolve('rv', [(0.0, 0.0), (0.0056, 0.0), (0.0057, 0.0010), (0.0040, 0.0026), (0.0, 0.0031)], 14, kit.frame_y(Vector(p), nn, (0, 1, 0)), M['steel']), True)
            pi, _ = shell_at(sx * th, y, -SHELL_T - 0.0012); ANCH[(sx, key)] = Vector(pi)
    # ear pieces: padded leather on the inside of the shell over each ear
    for sx in (-1, 1):
        def ear_out(u, v, sx=sx): p, nn = shell_at(sx * u, v, -SHELL_T - 0.0006); return np.array(p), np.array(nn)
        nu_, nv_ = 10, 9; OUTG = np.zeros((nv_ + 1, nu_ + 1, 3)); ING = np.zeros_like(OUTG); UV = np.zeros((nv_ + 1, nu_ + 1, 2))
        for i in range(nv_ + 1):
            for j in range(nu_ + 1):
                a, b = -1 + 2 * j / nu_, -1 + 2 * i / nv_; m_ = max(abs(a), abs(b)); q = (abs(a) ** 4 + abs(b) ** 4) ** 0.25
                if q > 0: a, b = a * m_ / q, b * m_ / q
                u = PI / 2 + 0.03 + a * 0.30; v = 1.657 + b * 0.040
                p, nn = ear_out(u, v); puff = 0.0125 * (1 - 0.55 * max(abs(a), abs(b)) ** 3)
                OUTG[i, j] = p; ING[i, j] = p - nn * puff; UV[i, j] = (j / nu_, i / nv_)
        add(slab('earpad%d' % sx, OUTG, ING, M['leather'], UV))
        # the pad's vent holes: small steel grommets on its face
        pc, nc_ = ear_out(PI / 2 + 0.03, 1.657); pc = pc - nc_ * 0.0124
        fm = kit.frame_y(Vector(pc), Vector(-nc_), (0, 1, 0))
        for (a, b) in [(0, 0)] + [(math.cos(k * 2 * PI / 5) * 0.0085, math.sin(k * 2 * PI / 5) * 0.0085) for k in range(5)]:
            add(kit.revolve('grom', [(0.0012, 0.0), (0.0026, 0.0), (0.0026, 0.0008), (0.0012, 0.0008)], 10, fm @ TM((a, 0.0, b)), M['steel']), True)
    # the brow pad: a quilted leather pad round the inside of the front edge, visible through the shield
    nu_, nv_ = 22, 4; OUTG = np.zeros((nv_ + 1, nu_ + 1, 3)); ING = np.zeros_like(OUTG); UV = np.zeros((nv_ + 1, nu_ + 1, 2)); Cb = np.array((0.0, 1.72, 0.0))
    for i in range(nv_ + 1):
        for j in range(nu_ + 1):
            u = -0.88 + 1.76 * j / nu_; v = lerp(1.736, 1.786 - 0.01 * (u / 0.88) ** 2, i / nv_)
            p, nn = shell_at(u, v, -SHELL_T - 0.0006); p = np.array(p)
            d = p - Cb; hp = on_head(Cb, d, 0.0105); seamk = abs(math.sin(PI * j / nu_ * 3)) ** 0.5  # three quilted panels
            gap = np.linalg.norm(p - Cb) - np.linalg.norm(hp - Cb); th_ = max(0.006, gap) * (0.82 + 0.18 * seamk)
            if i in (0, nv_): th_ *= 0.8
            OUTG[i, j] = p; ING[i, j] = p - d / np.linalg.norm(d) * th_; UV[i, j] = (j / nu_, i / nv_)
    add(slab('browpad', OUTG, ING, M['leather'], UV))
    # ---- the neck protector: quilted rows hanging from inside the back rim down to the collar, flaring out
    NT = 1.30; nu_ = 20; ns, rps = 4, 3
    def nk_bot(u):
        a = abs(u); y = 1.506 + 0.020 * (a / NT) ** 2; ru = 0.30
        if a > NT - ru: q = min(1.0, (a - (NT - ru)) / ru); y += 0.040 * (1 - math.sqrt(max(0.0, 1 - q * q)))
        return y
    def nk_r(th, y):  # outer face radius
        yr = rim_y(th); ri = dome_r(th, yr) - SHELL_T - 0.0022
        if y >= yr: return dome_r(th, y) - SHELL_T - 0.0022
        d = yr - y; return ri + 0.16 * d + 0.10 * d * d / 0.1
    rows = []  # v: the tuck inside the shell (two rows above 1), then ns padded rows of rps steps
    for k in range(2): rows.append(1.0 + 0.16 * (1 - k / 2))
    for k in range(ns * rps + 1): rows.append(1.0 - k / (ns * rps))
    rows = rows[::-1]  # bottom (v = 0) to top
    OUTG = np.zeros((len(rows), nu_ + 1, 3)); ING = np.zeros_like(OUTG); UV = np.zeros((len(rows), nu_ + 1, 2))
    for j in range(nu_ + 1):
        u = -NT + 2 * NT * j / nu_; th = PI + u; yb = nk_bot(u); yr = rim_y(th)
        for i, v in enumerate(rows):
            y = lerp(yb, yr, v) if v <= 1.0 else yr + (v - 1.0) / 0.16 * 0.020
            r = nk_r(th, y); puff = 0.0
            if v <= 1.0:
                f = (v * ns) % 1.0; puff = 0.0042 * math.sin(PI * f) ** 0.7
                edge = min(1.0, (NT - abs(u)) / 0.12); puff *= sm(edge)
            OUTG[i, j] = polar(th, y, r + puff); ING[i, j] = polar(th, y, r - 0.0058)
            UV[i, j] = (j / nu_ * 0.8, v)
    nk = slab('neck', OUTG, ING, M['quilt'], UV); add(nk, neck=True)
    # a leather binding round its edge below the rim
    bp = []
    for u in np.linspace(-NT, NT, 48):
        th = PI + u; y = nk_bot(u); bp.append(polar(th, y, nk_r(th, y) - 0.0026))
    side = lambda s: [polar(PI + s * NT, y, nk_r(PI + s * NT, y) - 0.0026) for y in np.linspace(rim_y(PI + s * NT) - 0.002, nk_bot(s * NT), 6)]
    bpath = side(-1)[:-1] + bp + side(1)[::-1][1:]
    add(kit.sweep('binding', kit.resample(bpath, 0.012), 0.0042, 6, M['leather'], caps=True), neck=True)
    # ---- the chin strap: front and rear straps from inside the shell meet below each ear, then run down the jaw to a moulded
    # chin cup; a quick-release buckle on the left
    C1 = np.array((0.0, 1.625, -0.015)); w_, h_ = 0.017, 0.0022
    prof = [(-w_ / 2, 0.0), (w_ / 2, 0.0), (w_ / 2, h_ * 0.6), (w_ * 0.42, h_), (-w_ * 0.42, h_), (-w_ / 2, h_ * 0.6)]
    CC = np.array((0.0, 1.600, -0.040))
    def cdir(u, v):  # chin-cup directions: u across (-1..1), v from under the chin (-1) to the front of the chin (1)
        b = lerp(-1.05, -0.30, (v + 1) / 2); a = u * 0.62; return np.array((math.sin(a) * math.cos(b), math.sin(b), -math.cos(a) * math.cos(b)))
    for sx in (-1, 1):
        J = Vector(on_head(C1, np.array((sx * 0.090, 1.590, -0.020)) - C1, 0.0115))
        E_ = Vector(on_head(CC, cdir(sx * 1.0, 0.0), 0.0135))
        for key in ('f', 'r'):
            A0 = ANCH[(sx, key)]; mid = Vector(on_head(C1, np.array(A0.lerp(J, 0.55)) - C1, 0.0125))
            pts = kit.resample(kit.bezier_path([A0, mid, J], 5), 0.007)
            add(kit.strip('strap', pts, [(Vector(p) - Vector(C1)).normalized() for p in pts], prof, M['strap']), True)
        way = [J] + [Vector(on_head(C1, np.array(J.lerp(E_, t)) - C1, 0.0118 + 0.002 * t)) for t in (0.35, 0.7)] + [E_]
        pts = kit.resample(kit.bezier_path(way, 5), 0.007)
        add(kit.strip('strap', pts, [(Vector(p) - Vector(C1)).normalized() for p in pts], prof, M['strap']), True)
        # the junction ring where the straps meet
        jn = (J - Vector(C1)).normalized(); add(kit.rbox('jring', (0.022, 0.014, 0.0045), kit.frame_to(J + jn * 0.002, jn, (0, 1, 0)), 0.0016, 1, M['polymer']), True)
        if sx < 0:  # the buckle half way down the left strap
            bpos = Vector(on_head(C1, np.array(J.lerp(E_, 0.5)) - C1, 0.0135)); bn = (bpos - Vector(C1)).normalized(); tg = (E_ - J).normalized()
            add(kit.rbox('buckle', (0.026, 0.032, 0.0075), kit.frame_to(bpos + bn * 0.002, bn, tg), 0.0022, 2, M['polymer']))
            add(kit.rbox('buckle_tab', (0.012, 0.010, 0.003), kit.frame_to(bpos + bn * 0.0062 + tg * 0.005, bn, tg), 0.0009, 1, M['polymer']), True)
    nu_, nv_ = 11, 6; OUTG = np.zeros((nv_ + 1, nu_ + 1, 3)); ING = np.zeros_like(OUTG)
    for i in range(nv_ + 1):
        for j in range(nu_ + 1):
            a, b = -1 + 2 * j / nu_, -1 + 2 * i / nv_; m_ = max(abs(a), abs(b)); q = (abs(a) ** 3 + abs(b) ** 3) ** (1 / 3)
            if q > 0: a, b = a * m_ / q, b * m_ / q
            d = cdir(a, b); hp = on_head(CC, d, 0.0105); ING[i, j] = hp; OUTG[i, j] = hp + d / np.linalg.norm(d) * 0.0055
    add(slab('chincup', OUTG, ING, M['polymer']))
    CROWN[0] = shell_at(PI - 0.50, 1.786)
    return P

CROWN = [None]

def shield_edge_pts(nu, nv):
    """(u, v) round the shield's outline: bottom edge (v = 0) left to right, right side up, top right to left, left side
    down, in the same steps the glass uses, so the edge and the glass meet."""
    us = [-TH_S + 2 * TH_S * j / nu for j in range(nu + 1)]; vs = [i / nv for i in range(nv + 1)]
    return [(u, 0.0) for u in us] + [(TH_S, v) for v in vs[1:]] + [(u, 1.0) for u in reversed(us[:-1])] + [(-TH_S, v) for v in reversed(vs[1:-1])]

def shield_edge_dir(u, v):
    """Outward direction along the shield's surface at an edge point."""
    e = 1e-3; p = sh_pt(u, v)
    if v <= 0.0: d = p - sh_pt(u, min(1.0, v + e))
    elif v >= 1.0: d = p - sh_pt(u, v - e)
    elif u >= TH_S: d = p - sh_pt(u - e, v)
    else: d = p - sh_pt(u + e, v)
    return d / max(1e-9, np.linalg.norm(d))

def glass(M_glass, lod):
    nu, nv = (32, 10) if lod == 0 else (18, 5) if lod == 1 else (10, 3)
    # the same outline as the edge at lod 0; coarser on the far levels
    OUTG = np.zeros((nv + 1, nu + 1, 3)); ING = np.zeros_like(OUTG); UV = np.zeros((nv + 1, nu + 1, 2))
    for i in range(nv + 1):
        for j in range(nu + 1):
            u = -TH_S + 2 * TH_S * j / nu; v = i / nv
            ING[i, j] = sh_pt(u, v, 0.0); OUTG[i, j] = sh_pt(u, v, SH_T)
    # UVs in metres / 0.25 along the surface (for the game's scratch texture)
    for i in range(nv + 1):
        s = 0.0
        for j in range(nu + 1):
            if j: s += np.linalg.norm(OUTG[i, j] - OUTG[i, j - 1])
            UV[i, j, 0] = s / 0.25
    for j in range(nu + 1):
        s = 0.0
        for i in range(nv + 1):
            if i: s += np.linalg.norm(OUTG[i, j] - OUTG[i - 1, j])
            UV[i, j, 1] = s / 0.25
    # only the two faces: the edge is the opaque cut edge of the main mesh
    bm = bmesh.new(); lay = bm.loops.layers.uv.new('UVMap')
    V = [[[bm.verts.new(kit.B(G_[i, j])) for j in range(nu + 1)] for i in range(nv + 1)] for G_ in (OUTG, ING)]
    for i in range(nv):
        for j in range(nu):
            q = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
            for side, qq in ((0, q), (1, tuple(reversed(q)))):
                f = bm.faces.new([V[side][a][b] for a, b in qq])
                for l, (a, b) in zip(f.loops, qq): l[lay].uv = tuple(UV[a, b])
    me = bpy.data.meshes.new(NAME + '_glass%d' % lod); bm.to_mesh(me); bm.free()
    ob = kit.link(bpy.data.objects.new(NAME + '_glass%d' % lod, me)); ob.data.materials.append(M_glass)
    # outward normals for the outer sheet, inward for the inner one
    c = kit.B((0, 1.66, CEQ[2])); bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    for k, f in enumerate(bm.faces):
        out = (f.calc_center_median() - c).dot(f.normal) > 0
        if (k % 2 == 0) != out: f.normal_flip()
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    return ob

# ================================================================== weights: the neck protector from the head through the neck to the chest
def neck_w(y):
    if y >= 1.600: return {'head': 1.0}
    if y >= 1.552: t = sm((1.600 - y) / 0.048); return {'head': 1 - t, 'neck': t}
    t = min(0.75, 0.75 * sm((1.552 - y) / 0.046)); return {'neck': 1 - t, 'chest': t}

def skin_neck(ob, rig):
    me = ob.data; a = me.attributes.get('neck'); vals = [0] * len(me.polygons)
    if a: a.data.foreach_get('value', vals)
    nv = set()
    for p in me.polygons:
        if vals[p.index]: nv.update(p.vertices)
    groups = {b: ob.vertex_groups.new(name=b) for b in ('head', 'neck', 'chest')}; n = {'head': 0, 'neck': 0, 'chest': 0}
    for v in me.vertices:
        w = neck_w(kit.G(v.co)[1]) if v.index in nv else {'head': 1.0}
        for b, x in w.items():
            if x > 0: groups[b].add([v.index], x, 'REPLACE'); n[b] += 1
    ob.parent = rig; ob.matrix_parent_inverse = Matrix.Identity(4)
    m = ob.modifiers.new('rig', 'ARMATURE'); m.object = rig
    log('%s weights: %d vertices on head, %d on neck, %d on chest' % (ob.name, n['head'], n['neck'], n['chest']))

def face_attr(ob, key):
    a = ob.data.attributes.get(key); vals = [0] * len(ob.data.polygons)
    if a: a.data.foreach_get('value', vals)
    return vals

# ================================================================== checks
def check(lods):
    for k, hl in ((0, 0), (2, 2)):
        hd = [('head%d' % t, kit.game_part('head%d' % t, hl)[0]) for t in range(6)]
        for nm, d, p, hp in kit.clearance([lods[k]], hd, below=1.545, with_hit=True):
            log('clearance lod%d / %s: %.1f mm at %s (hit %s)' % (k, nm, d * 1000, p, hp))

def lift_check(ob, gl):
    """With the shield raised (the visor faces and the glass turned LIFT about the hubs' axis), how close does it come to
    the rest of the helmet? Logs the smallest gap (negative: it cuts in)."""
    vis = face_attr(ob, 'visor'); me = ob.data
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    rest = bmesh.new(); vmap = {}
    for f in bm.faces:
        if vis[f.index]: continue
        vs = []
        for v in f.verts:
            if v.index not in vmap: vmap[v.index] = rest.verts.new(v.co)
            vs.append(vmap[v.index])
        try: rest.faces.new(vs)
        except ValueError: pass
    tree = BVHTree.FromBMesh(rest)
    o = Vector((0.0, HUB_Y, CEQ[2])); R = Matrix.Rotation(LIFT, 3, 'X')  # game-space rotation about +X
    pts = set()
    for f in bm.faces:
        if vis[f.index]: pts.update(v.index for v in f.verts)
    gmin = (1e9, None)
    def test(co_b):  # signed: negative when the turned point is inside the helmet (behind the nearest face)
        g = kit.G(co_b); q = o + R @ (Vector(g) - o); b = kit.B(q); loc, nrm, idx, dist = tree.find_nearest(b)
        s = 1.0 if (b - loc).dot(nrm) >= 0 else -1.0
        return s * dist, tuple(round(x, 4) for x in q), math.hypot(g[1] - o.y, g[2] - o.z)
    for co in [bm.verts[i].co for i in pts] + [v.co for v in gl.data.vertices]:
        d, q, ra = test(co)
        if ra > 0.045 and d < gmin[0]: gmin = (d, q)  # (round the hubs the band turns in place)
    log('lift %.2f rad: nearest approach of the raised shield to the helmet %.1f mm at %s' % (LIFT, gmin[0] * 1000, gmin[1]))
    bm.free(); rest.free()

# ================================================================== build
def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0)
    kit.reset()
    M = mats()
    parts = build(M)
    for o in parts: kit.apply(o)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts[:30]), '... total', sum(t for t, _ in counts))
    p, nn = CROWN[0]; log('ANCHOR crownBack p=[%.4f, %.4f, %.4f] n=[%.3f, %.3f, %.3f]' % (*p, *nn))
    hp, hn = shell_at(PI / 2, HUB_Y, BAND_OUT); log('LIFT o=[0, %.4f, %.4f] (hub centre x %.4f)' % (HUB_Y, CEQ[2], hp[0]))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo)
    log('lod0 opaque tris', kit.tris(lo))
    if FAST:
        gm = kit.gltf_material('fastglass', color=(0.6, 0.65, 0.66), rough=0.02, alpha=0.3); g = glass(gm, 0)
        b = [n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'][0]; kit.sock(b.inputs, 'Transmission Weight').default_value = 0.95; kit.sock(b.inputs, 'Alpha').default_value = 1.0
        kit.sock(b.inputs, 'Base Color').default_value = (0.9, 0.95, 0.95, 1)
        check([lo, lo, lo]); lift_check(lo, g)
        fast_preview(H); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'paint': 1.0, 'browpaint': 1.0, 'polymer': 1.15, 'steel': 1.0, 'rubber': 0.7, 'quilt': 1.0, 'leather': 0.9, 'liner': 0.3, 'strap': 0.7, 'polyedge': 0.6})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, colorways={'extro': lambda: kit.set_nation('extro')}, clean_tagged=True)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',))
    # material 0: the helmet; material 1: the shield's band, seal, screws and edge (same textures), which the game turns
    mat = kit.gltf_material(NAME, files); vism = mat.copy(); vism.name = NAME + '_visor'
    lo.data.materials.clear(); lo.data.materials.append(mat); lo.data.materials.append(vism)
    vis = face_attr(lo, 'visor'); lo.data.polygons.foreach_set('material_index', [1 if v else 0 for v in vis])
    l1 = kit.decimate(lo, ratio=0.32, name=NAME + '_lod1')
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=920, name=NAME + '_lod2x'); kit.remove(l2c)
    c = kit.B((0, 1.69, CEQ[2]))
    for v in l2.data.vertices:  # the far head is coarse: 2 % more room round the head's centre (unseen at that distance)
        if kit.G(v.co)[1] > 1.56: v.co = c + (v.co - c) * 1.02
    for o in (l1, l2): kit.sharp_by_angle(o, 55)
    glassm = kit.gltf_material(NAME + '_glass', color=(0.5, 0.55, 0.56), rough=0.03, metal=0.0, alpha=0.2)
    lift_check(lo, glass(glassm, 0))
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        g = glass(glassm, k); o2 = kit.join([o, g], NAME + '_lod%d' % k); lods.append(o2)
        log('lod%d: %d triangles' % (k, kit.tris(o2)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: skin_neck(o, rig)
    for o in lods:
        for key in ('visor', 'neck'):
            a = o.data.attributes.get(key)
            if a: o.data.attributes.remove(a)
    check(lods)
    kit.export_glb(OUT, lods, rig)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J.get('materials', [])], 'images:', [i.get('mimeType') for i in J.get('images', [])])
    preview(H)

V = [('front', (0, 1.66, -0.95), (0, 1.65, -0.02), 50), ('side', (0.95, 1.66, -0.01), (0, 1.65, -0.01), 50), ('back', (0, 1.70, 0.95), (0, 1.64, 0), 50),
     ('threequarter', (-0.62, 1.80, -0.70), (0, 1.65, -0.02), 50), ('photo', (-0.78, 1.86, -0.52), (0, 1.66, -0.02), 50), ('below', (0.35, 1.32, -0.75), (0, 1.60, -0.02), 50)]

def fast_preview(H):
    kit.studio()
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    body = kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME + '_fast', V, (700, 700), 32)
    body.hide_render = True
    kit.render_views(PREVIEW, NAME + '_fast_nobody', [V[4], V[2]], (700, 700), 32)
    kit.set_nation('extro'); body.hide_render = False
    kit.render_views(PREVIEW, NAME + '_fast_extro', [V[3]], (700, 700), 32)

def preview(H):
    kit.reset(); kit.studio()
    bpy.ops.import_scene.gltf(filepath=OUT)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    log('imported:', [(o.name, kit.tris(o)) for o in meshes])
    def show(k):
        for o in meshes: o.hide_render = not o.name.startswith(NAME + '_lod%d' % k)
    show(0)
    kit.render_views(PREVIEW, NAME + '_nobody', [V[4]], (900, 900), 96)
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME, V, (900, 900), 96)
    for k in (1, 2):
        show(k); kit.render_views(PREVIEW, NAME + '_lod%d' % k, [V[3]], (600, 600), 64)

main()
