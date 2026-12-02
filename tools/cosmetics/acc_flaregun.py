# The Flare Gun accessory (belt slot, worn on the left hip): an orange break-action signal pistol (short, very wide
# barrel with reinforcing bands, hinge under the breech, exposed hammer with a spur, chunky chequered grip, trigger
# guard, lanyard ring on the butt) in an open-top nylon holster sewn round it (a welt down the back edge, bound mouth
# and toe, two rows of webbing, a retention strap over the back of the frame closed by a press stud, a belt hanger).
# The muzzle looks out of the toe; the grip and the hammer stand out of the top. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_flaregun.py [-- --preview <folder>] [--fast]
# Writes assets/cosmetics/acc_flaregun.glb (meshes acc_flaregun_lod0 / _lod1 / _lod2, one baked material) and
# acc_flaregun_extro.webp (the Extro colourway's base colour: the nylon and webbing; the .glb carries Aethia's).
# Skinned 100% to the hips bone. Modelled in game space where it is worn over the Fleet fatigues; the game moves it
# sideways for the other uniforms (js/units/v2/gear.js 'acc.flaregun' `out`, human.js addAcc). --fast: shapes, the fit
# check and quick pictures only (no baking, no files). --pictures: only the pictures, from the file as it is.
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
NAME = 'acc_flaregun'
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', NAME)
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', NAME + '.glb')
TEX = 1024
PI = math.pi

# ================================================================== where it is worn (game space, metres)
# The pistol is modelled in its own frame: +X to the muzzle, +Y up (the top of the barrel), Z across. In the holster the
# muzzle points down, the top of the barrel forward and the grip to the rear, canted a little (butt up).
HX, OY, OZ, CANT = -0.198, 0.968, -0.040, -0.2
BASIS = Matrix(((0, 0, 1, 0), (-1, 0, 0, 0), (0, -1, 0, 0), (0, 0, 0, 1)))  # gun X -> down, gun Y -> forward, gun Z -> the body (+x)
GM = TM((HX, OY, OZ), (CANT, 0, 0)) @ BASIS
R3 = GM.to_3x3()
P = lambda x, y, z=0.0: GM @ Vector((x, y, z))
D = lambda x, y, z=0.0: (R3 @ Vector((x, y, z))).normalized()
GT = lambda pos, rot=(0, 0, 0): GM @ TM(pos, rot)
AXY = 0.022                                    # the barrel's axis above the frame line
# the holster: round the barrel in front, drawn in to a sewn welt behind the trigger guard
HR, HW, HT = 0.0208, 0.0036, 0.0025            # mid-wall radius round the barrel, half thickness at the welt, wall
X0, X1 = -0.028, 0.100                         # mouth and toe along the barrel
PUSH = {'fatigues': 0.0, 'drysuit': 0.030, 'heavy_suit': 0.016}  # how far out the game moves it per uniform file (gear.js `out`)

def yr(x): return -0.066 + 0.062 * (x - X0) / (X1 - X0)   # the welt edge
def half(x, y):
    if y >= AXY: return math.sqrt(max(0.0, HR * HR - (y - AXY) ** 2))
    f = min(1.0, max(0.0, (AXY - y) / (AXY - yr(x)))); return HW + (HR - HW) * (1 - f ** 1.8)
FS = [1.0, 0.93, 0.8, 0.65, 0.5, 0.35, 0.2, 0.08]
def ring(x):
    """The holster's outline at x: [(y, z)], 32 points from the welt, along the outer side (z < 0), round the front, back."""
    r = yr(x); pts = []
    for f in FS: y = AXY - f * (AXY - r); pts.append((y, -half(x, y)))
    for k in range(16): a = -PI / 2 + PI * k / 15; pts.append((AXY + HR * math.cos(a), HR * math.sin(a)))
    for f in reversed(FS): y = AXY - f * (AXY - r); pts.append((y, half(x, y)))
    return pts
def ring_n(pts):
    n = len(pts); c = (sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n); out = []
    for k in range(n):
        a, b = pts[(k - 1) % n], pts[(k + 1) % n]; t = (b[0] - a[0], b[1] - a[1]); nn = (t[1], -t[0])
        if nn[0] * (pts[k][0] - c[0]) + nn[1] * (pts[k][1] - c[1]) < 0: nn = (-nn[0], -nn[1])
        L = math.hypot(*nn) or 1.0; out.append((nn[0] / L, nn[1] / L))
    return out
def mouth_x(x, y):  # the mouth is cut higher at the back
    s = (x - X0) / (X1 - X0); f = min(1.0, max(0.0, (AXY - y) / (AXY - yr(x)))); return x - 0.012 * (1 - s) ** 3 * f

# ================================================================== materials
def guncoord(n):
    o = n.coord(); v = n.vmath('SUBTRACT', o, tuple(kit.B(Vector((HX, OY, OZ)))))
    return [n.vmath('DOT_PRODUCT', v, tuple(kit.B(R3 @ Vector(e)))) for e in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]

def mats():
    M = {}
    def orange(chequer):
        def b(n):
            xg, yg, zg = guncoord(n)
            mott = n.ramp(n.noise(55, 3, 0.5), 0.88, 1.06, 0.3, 0.7)
            col = n.mix(1.0, kit.srgb(0xe6581a if not chequer else 0xdc5016), mott, 'RGBA', 'MULTIPLY')
            scuff = n.ramp(n.noise(260, 2, 0.6, distortion=1.5), 0.0, 1.0, 0.66, 0.8)
            col = n.mix(n.math('MULTIPLY', scuff, 0.22), col, (0.95, 0.5, 0.3))
            dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 12)); col = n.mix(n.math('MULTIPLY', dirt, 0.8), col, (0.05, 0.028, 0.02))
            h = n.math('MULTIPLY', n.noise(1800, 1, 0.3), 0.12); rough = n.ramp(n.noise(120, 2, 0.5), 0.36, 0.5, 0.3, 0.7); st = 0.2
            if chequer:  # moulded diamond chequering
                k = 2 * PI / 0.0032
                c = n.math('MULTIPLY', n.math('SINE', n.math('MULTIPLY', n.math('ADD', xg, yg), k)), n.math('SINE', n.math('MULTIPLY', n.math('SUBTRACT', xg, yg), k)))
                h = n.math('ADD', h, n.math('MULTIPLY', c, 0.9)); rough = n.ramp(c, 0.5, 0.66, -1.0, 1.0); st = 0.75
                col = n.mix(n.ramp(c, 0.22, 0.0, -1.0, 0.2), col, (0.2, 0.07, 0.03))
            return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, st, 0.0005))
        return b
    M['orange'] = kit.material('orange', orange(False)); M['grip'] = kit.material('grip', orange(True))
    def steel(n):
        v = n.noise(240, 3, 0.6)
        col = n.mix(n.ramp(v, 0.0, 1.0, 0.35, 0.7), (0.12, 0.125, 0.13), (0.24, 0.245, 0.25))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.03, 0.028, 0.025))
        return dict(color=col, rough=n.ramp(v, 0.3, 0.5, 0.3, 0.7), metal=1.0, normal=n.bump(n.noise(900, 2, 0.5), 0.12, 0.0004))
    M['steel'] = kit.material('steel', steel)
    def cloth(ca, ce, pitch, stitched):
        def b(n):
            nat = kit.nation_value(n); xg, yg, zg = guncoord(n)
            base = n.mix(nat, kit.srgb(ca), kit.srgb(ce)); k = 2 * PI / pitch
            wv = n.math('MULTIPLY', n.math('SINE', n.math('MULTIPLY', xg, k)), n.math('SINE', n.math('MULTIPLY', n.math('ADD', yg, n.math('MULTIPLY', zg, 0.6)), k)))
            fade = n.ramp(n.noise(38, 3, 0.5), 0.84, 1.1, 0.3, 0.7)
            col = n.mix(1.0, base, n.math('MULTIPLY', fade, n.ramp(wv, 0.9, 1.08, -1.0, 1.0)), 'RGBA', 'MULTIPLY')
            dirt = n.math('SUBTRACT', 1.0, n.ao(0.014, False, 12)); col = n.mix(n.math('MULTIPLY', dirt, 0.65), col, (0.022, 0.021, 0.018))
            edge = n.ramp(n.noise(170, 2, 0.6), 0.0, 1.0, 0.7, 0.85); col = n.mix(n.math('MULTIPLY', edge, 0.18), col, (0.4, 0.41, 0.4))  # a little fuzz and fading
            h = n.math('ADD', n.math('MULTIPLY', wv, 0.45), n.math('MULTIPLY', n.noise(1400, 1, 0.3), 0.2)); rough = 0.9
            if stitched:  # two rows of stitches along the welt, one under the mouth binding
                d = n.math('SUBTRACT', n.math('ADD', yg, 0.066), n.math('MULTIPLY', n.math('ADD', xg, -X0), 0.062 / (X1 - X0)))
                dash = n.ramp(n.math('PINGPONG', xg, 0.0021), 0.0, 1.0, 0.0005, 0.0011)
                row = lambda at: n.math('MULTIPLY', n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', d, at)), 1.0, 0.0, 0.0, 0.0007), dash)
                st = n.math('MAXIMUM', row(0.0065), row(0.0105))
                col = n.mix(n.math('MULTIPLY', st, 0.55), col, (0.2, 0.21, 0.2))
                h = n.math('ADD', h, n.math('MULTIPLY', st, 0.9))
                h = n.math('SUBTRACT', h, n.math('MULTIPLY', n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', d, 0.0085)), 1.0, 0.0, 0.0, 0.004), 0.5))  # the cloth is pulled in between the rows
            return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, 0.55, 0.0006))
        return b
    M['nylon'] = kit.material('nylon', cloth(0x46505a, 0x2c352d, 0.0017, True))
    M['web'] = kit.material('web', cloth(0x343b42, 0x1c211f, 0.0011, False))
    M['bind'] = kit.material('bind', cloth(0x262b31, 0x151918, 0.0009, False))
    return M

# ================================================================== the parts
def build(M):
    parts = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        parts.append(o); return o
    # ---- the pistol
    MB = GM @ TM((0, AXY, 0)) @ Matrix(((0, 1, 0, 0), (1, 0, 0, 0), (0, 0, -1, 0), (0, 0, 0, 1)))  # local Y along the barrel
    prof = [(0.0166, -0.036), (0.0182, -0.034), (0.0182, -0.022), (0.016, -0.020), (0.016, 0.040), (0.0168, 0.041), (0.0168, 0.047), (0.016, 0.048),
            (0.016, 0.098), (0.0178, 0.100), (0.0178, 0.112), (0.0170, 0.114), (0.0142, 0.114), (0.0134, 0.112), (0.0134, 0.030)]
    o = kit.revolve('barrel', prof, 22, MB, M['orange'], cap0=True, cap1=True); kit.bevel_mod(o, 0.0005, 1, 35); add(o)
    add(kit.rbox('breech', (0.026, 0.062, 0.030), GT((-0.049, 0.014, 0)), 0.0045, 3, M['orange']))
    add(kit.rbox('frame', (0.068, 0.021, 0.026), GT((-0.022, -0.0085, 0)), 0.0035, 2, M['orange']))
    add(kit.rbox('lug', (0.024, 0.014, 0.015), GT((0.008, 0.002, 0)), 0.002, 2, M['orange']))
    hz = kit.frame_y(P(0.013, -0.007, 0), D(0, 0, 1), D(1, 0, 0))
    add(kit.cylinder('knuckle', 0.0085, 0.0262, 16, hz, 0.0012, 2, M['orange']))
    add(kit.cylinder('hingepin', 0.0042, 0.0300, 10, hz, 0.0008, 1, M['steel']), True)
    for x, y, r in ((-0.045, -0.004, 0.0028), (-0.026, -0.012, 0.0024), (-0.052, 0.030, 0.0026)):
        add(kit.cylinder('pin', r, 0.0312 if y > 0.01 else 0.0272, 8, kit.frame_y(P(x, y, 0), D(0, 0, 1), D(1, 0, 0)), 0.0005, 1, M['steel']), True)
    add(kit.rbox('latch', (0.020, 0.0055, 0.013), GT((-0.050, 0.0475, 0), (0, 0, 0.08)), 0.0016, 2, M['steel']))
    # the exposed hammer: a body pivoted in the breech and a wide spur
    add(kit.rbox('hammer', (0.012, 0.036, 0.0105), GT((-0.0685, 0.030, 0), (0, 0, 0.35)), 0.0028, 2, M['orange']))
    add(kit.rbox('spur', (0.020, 0.0075, 0.0145), GT((-0.0835, 0.0475, 0), (0, 0, -0.28)), 0.0022, 2, M['orange']))
    # trigger and guard
    add(kit.rbox('trigger', (0.0058, 0.024, 0.0068), GT((-0.027, -0.031, 0), (0, 0, 0.3)), 0.002, 2, M['steel']))
    gp = [(-0.047, -0.016), (-0.047, -0.034), (-0.040, -0.048), (-0.024, -0.0535), (-0.007, -0.049), (0.003, -0.036), (0.005, -0.016)]
    gpts = kit.resample(kit.bezier_path([P(x, y) for x, y in gp], 4), 0.007); gc = P(-0.021, -0.028)
    g = kit.strip('guard', gpts, [(p - gc) for p in gpts], [(-0.0058, -0.0019), (0.0058, -0.0019), (0.0058, 0.0019), (-0.0058, 0.0019)], M['orange'])
    kit.bevel_mod(g, 0.0012, 2, 40); add(g)
    # the grip: chunky, raked, swelling to the butt
    A, Bt = Vector((-0.052, -0.012)), Vector((-0.079, -0.097)); d2 = (Bt - A).normalized(); e2 = Vector((-d2.y, d2.x))
    if e2.x < 0: e2 = -e2
    rows = [(-0.14, 0.017, 0.0125), (0.0, 0.0190, 0.0140), (0.12, 0.0186, 0.0150), (0.3, 0.0178, 0.0160), (0.5, 0.0180, 0.0166), (0.7, 0.0192, 0.0166),
            (0.84, 0.0214, 0.0168), (0.94, 0.0238, 0.0176), (0.985, 0.0240, 0.0178), (1.0, 0.0232, 0.0170), (1.03, 0.0196, 0.0138)]
    NG = 22; G = np.zeros((len(rows), NG, 3)); se = lambda v: math.copysign(abs(v) ** (2 / 2.7), v)
    for i, (t, a, b) in enumerate(rows):
        c = A + (Bt - A) * t + e2 * (0.0035 * math.sin(PI * min(1, max(0, t))))  # a slight arch to the backstrap
        for k in range(NG):
            ph = 2 * PI * k / NG; q = c + e2 * (a * se(math.cos(ph))); G[i, k] = P(q.x, q.y, b * se(math.sin(ph)))[:]
    add(kit.from_grid('grip', G, True, True, True, M['grip']))
    # lanyard stud and ring on the butt
    bc = Bt + d2 * 0.004
    add(kit.cylinder('stud', 0.0036, 0.011, 8, kit.frame_y(P(bc.x, bc.y), D(d2.x, d2.y, 0)), 0.0006, 1, M['steel']), True)
    rc = Bt + d2 * 0.0165; rp = []
    for k in range(17):
        a = 2 * PI * k / 16; q = rc + d2 * (0.0086 * math.cos(a)); rp.append(P(q.x, q.y, 0.0086 * math.sin(a)))
    add(kit.sweep('ring', rp, 0.0013, 6, M['steel'], caps=False), True)
    # ---- the holster
    NR = 12; H = np.zeros((NR, 32, 3))
    for i in range(NR):
        x = X0 + (X1 - X0) * i / (NR - 1)
        for k, (y, z) in enumerate(ring(x)): H[i, k] = P(mouth_x(x, y), y, z)[:]
    ho = kit.from_grid('holster', H, True, False, False, M['nylon']); kit.solidify(ho, HT, 0.0); kit.apply(ho); add(ho)
    for nm, x, w in (('mouth', X0, 0.0042), ('toe', X1, 0.0034)):
        rg = ring(x); rn = ring_n(rg)
        bd = kit.ring_strip('bind_' + nm, [P(mouth_x(x, y), y, z) for y, z in rg], [D(0, n[0], n[1]) for n in rn],
                            [(-w, -HT / 2 - 0.0011), (w, -HT / 2 - 0.0011), (w, HT / 2 + 0.0011), (-w, HT / 2 + 0.0011)], M['bind'])
        kit.bevel_mod(bd, 0.0010, 1, 40); add(bd)
    # two rows of webbing across the outer side, round the front
    for x in (0.014, 0.054):
        rg = ring(x); rn = ring_n(rg); ks = range(1, 20)
        add(kit.strip('web', [P(x, rg[k][0], rg[k][1]) + D(0, rn[k][0], rn[k][1]) * (HT / 2) for k in ks], [D(0, rn[k][0], rn[k][1]) for k in ks],
                      kit.band_profile(0.024, 0.0017, 0.35, 0.0006), M['web']))
    # retention strap: from the inner side up over the back of the frame, down the outer side to a press stud
    YS = 0.006; zs = lambda x: half(x, YS) + HT / 2 + 0.0007
    path = [(x, -zs(x)) for x in (0.026, 0.012, -0.004, -0.018, -0.031)] + [(-0.046, -0.0186), (-0.060, -0.0166), (-0.072, -0.0102), (-0.0768, 0.0), (-0.072, 0.0102), (-0.060, 0.0166), (-0.046, 0.0186)]
    path += [(x, zs(x)) for x in (-0.031, -0.018, -0.004, 0.012)]
    sp = kit.resample(kit.bezier_path([P(x, YS, z) for x, z in path], 4), 0.0075); sc_ = P(-0.03, YS, 0)
    add(kit.strip('strap', sp, [(p - sc_) for p in sp], kit.band_profile(0.017, 0.0019, 0.35, 0.0005), M['web']))
    sf = kit.frame_y(P(0.014, YS, -zs(0.014) - 0.0026), D(0, 0, -1), D(1, 0, 0))
    add(kit.cylinder('snap', 0.0064, 0.0024, 14, sf, 0.0007, 1, M['steel']))
    add(kit.cylinder('snapcap', 0.0040, 0.0042, 12, sf @ TM((0, 0.0012, 0)), 0.0012, 2, M['steel']), True)
    # belt hanger: a webbing panel up the back to the belt, folded over it
    xh = HX + HR + HT / 2 + 0.0006; zc = P(-0.005, 0.0, 0).z
    hp = [(xh, 0.905, zc + 0.006), (xh, 0.96, zc + 0.002), (xh, 1.015, zc - 0.003), (xh, 1.046, zc - 0.005), (xh + 0.0035, 1.0535, zc - 0.005), (xh + 0.012, 1.0555, zc - 0.005), (xh + 0.042, 1.053, zc - 0.005)]
    hn = [(-1, 0, 0)] * 4 + [(-0.7, 0.7, 0), (0, 1, 0), (0, 1, 0)]
    add(kit.strip('hanger', [Vector(p) for p in hp], hn, kit.band_profile(0.044, 0.0022, 0.3, 0.0), M['web']))
    return parts, xh

# ================================================================== the fit over each uniform file
def fitcheck(ob, xh):
    """How far the nearest point of the holster stands off each uniform file's hips and left leg (mm; negative: sunk in)."""
    co = np.array([kit.G(v.co)[:] for v in ob.data.vertices]); co = co[co[:, 0] < xh + 0.004]  # (the hanger's end is tucked behind the belt on purpose)
    res = {}
    for f, push in PUSH.items():
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(kit.REPO, 'assets', 'cosmetics', f + '.glb'))
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            if o.type != 'MESH' or not o.name.endswith('_lod0'): continue
            names = [g.name for g in o.vertex_groups]; me = o.data; mw = o.matrix_world
            ok = [bool(v.groups) and names[max(v.groups, key=lambda g: g.weight).group] in ('hips', 'spine', 'ulegL') for v in me.vertices]
            vs = [mw @ v.co for v in me.vertices]; polys = [tuple(p.vertices) for p in me.polygons if all(ok[i] for i in p.vertices)]
            tree = BVHTree.FromPolygons(vs, polys); worst = (1e9, None); sunk = 0
            for p in co:
                q = kit.B((p[0] - push, p[1], p[2])); loc, nrm, idx, dist = tree.find_nearest(q)
                if loc is None: continue
                s = (q - loc).dot(nrm); s = dist if s >= 0 else -dist
                if s < -0.002: sunk += 1
                if s < worst[0]: worst = (s, tuple(round(float(v), 3) for v in p))
            res[f] = worst[0]; log('fit %-10s moved out %2.0f mm: nearest %.1f mm at %s, %d of %d points sunk more than 2 mm' % (f, push * 1000, worst[0] * 1000, worst[1], sunk, len(co)))
        for o in new: kit.remove(o) if o.type == 'MESH' else bpy.data.objects.remove(o, do_unlink=True)
    return res

# ================================================================== pictures
AT = (HX, 0.965, -0.015)
V = [('front', (-0.86, 0.99, -0.015), AT, 85), ('threequarter', (-0.62, 1.27, -0.50), AT, 85), ('rear', (-0.56, 1.22, 0.52), AT, 85), ('above', (-0.36, 1.50, -0.05), AT, 70)]

def stage(body=True):
    kit.studio(0.5)
    for nm, pos in (('key', (-1.5, 1.9, -1.3)), ('fill', (-1.2, 1.2, 1.3)), ('rim', (-0.3, 2.3, 0.4))):
        o = bpy.data.objects.get(nm)
        if o: kit._look(o, pos, AT)
    if not body: return
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(kit.REPO, 'assets', 'cosmetics', 'fatigues.glb'))
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type != 'MESH': continue
        if not o.name.endswith('_lod0'): o.hide_render = True; continue
        names = [g.name for g in o.vertex_groups]; bm = bmesh.new(); bm.from_mesh(o.data); dl = bm.verts.layers.deform.verify()  # the left arm is taken off: it hangs in front of the hip
        gone = [v for v in bm.verts if v[dl] and names[max(v[dl].items(), key=lambda kv: kv[1])[0]] in ('uarmL', 'larmL', 'handL', 'finL', 'fin2L', 'thumbL')]
        bmesh.ops.delete(bm, geom=gone, context='VERTS'); bm.to_mesh(o.data); bm.free()

def shots(prefix, views, res=(1000, 1000), samples=64):
    os.makedirs(PREVIEW, exist_ok=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.render.resolution_x, sc.render.resolution_y = res; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 88
    cd = bpy.data.cameras.new('cam'); cam = kit.link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.01
    for name, pos, at, f in views:
        cd.lens = f; kit._look(cam, pos, at); sc.render.filepath = os.path.join(PREVIEW, '%s-%s.jpg' % (prefix, name)); bpy.ops.render.render(write_still=True); log('render', sc.render.filepath)

def main():
    if '--pictures' in ARGS: preview(); return   # only the pictures, from the file as it is
    kit.reset()
    M = mats()
    parts, xh = build(M)
    for o in parts: kit.apply(o)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts), '... total', sum(t for t, _ in counts))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo)
    co = np.array([kit.G(v.co)[:] for v in lo.data.vertices]); log('lod0 tris', kit.tris(lo), 'box', co.min(0).round(3), co.max(0).round(3))
    fitcheck(lo, xh)
    if FAST:
        stage(); shots('acc-flaregun-fast', V[:3], (800, 800), 24); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'grip': 1.25, 'orange': 1.1, 'nylon': 1.0, 'web': 0.9, 'bind': 0.7, 'steel': 0.7})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, colorways={'extro': lambda: kit.set_nation('extro')}, clean_tagged=True)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',))
    l1 = kit.decimate(lo, target_tris=1700, name=NAME + '_lod1')
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=380, name=NAME + '_lod2'); kit.remove(l2c)
    for o in (l1, l2): kit.sharp_by_angle(o, 55)
    mat = kit.gltf_material(NAME, files)
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        o.data.materials.clear(); o.data.materials.append(mat)
        for p in o.data.polygons: p.material_index = 0
        o.name = NAME + '_lod%d' % k; o.data.name = o.name; lods.append(o)
        log('lod%d: %d triangles' % (k, kit.tris(o)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: kit.skin(o, rig, {'hips': 1.0})
    kit.export_glb(OUT, lods, rig)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'images:', [i.get('mimeType') for i in J.get('images', [])])
    preview()

def preview():
    kit.reset()
    bpy.ops.import_scene.gltf(filepath=OUT)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    def show(k):
        for o in meshes: o.hide_render = not o.name.startswith(NAME + '_lod%d' % k)
    show(0); stage()
    shots('acc-flaregun-blender', V, (1000, 1000), 96)
    show(1); shots('acc-flaregun-blender-lod1', [V[1]], (700, 700), 48); show(0)
    # the Extro colourway: the same model with the other base colour
    m = meshes[0].data.materials[0]; im = bpy.data.images.load(os.path.join(kit.REPO, 'assets', 'cosmetics', NAME + '_extro.webp'))
    for nd in m.node_tree.nodes:
        if nd.type == 'BSDF_PRINCIPLED':
            l = nd.inputs['Base Color'].links
            if l and l[0].from_node.type == 'TEX_IMAGE': l[0].from_node.image = im
    shots('acc-flaregun-blender-extro', [V[1]], (1000, 1000), 96)

main()
