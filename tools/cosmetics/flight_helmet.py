# The Flight Helmet (Rare; every pilot wears it, also seated in the cockpits): a smooth jet-pilot helmet. A glossy painted
# shell over the ears with a black rubber edge roll, a visor cover (the fairing on the front of the crown) with its lock
# knob, a tinted reflective visor slid down over the eyes (notched for the mask), bayonet receivers on both sides, an
# oxygen mask (hard shell, rubber face seal, exhalation valve) held on by its bayonet straps, a ribbed hose from the mask
# down to a quick-disconnect connector on the chest, and a chin strap. Both nations (Aethia light grey, Extro dark).
# Fictional design: no markings of any real maker.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\flight_helmet.py [-- --preview <folder>] [--fast]
# Writes assets/cosmetics/flight_helmet.glb (meshes flight_helmet_lod0 / _lod1 / _lod2; material 0 = everything but the
# visor, baked; material 1 = the visor glass) and flight_helmet_extro.webp (the Extro base colour; the .glb carries
# Aethia's). Skinned to the head bone, except the hose and its chest connector: they are weighted along their length from
# the head through the neck to the chest, so the hose bends with the head and the body instead of tearing.
import sys, os, math, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
import kit
from kit import TM, log

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'preview')
FAST = '--fast' in ARGS
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'flight_helmet')
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', 'flight_helmet.glb')
NAME = 'flight_helmet'
TEX = 1024
PI = math.pi
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
lerp = lambda a, b, t: a + (b - a) * t
wrapa = lambda a: math.atan2(math.sin(a), math.cos(a))

# ================================================================== shape (game space)
CEQ = (0.0, 1.701, -0.006)                     # centre of the shell's widest ring
RX, RZF, RZB, RY = 0.1205, 0.1385, 0.1415, 0.1295
NXZ, NY = 2.15, 2.2
TUCK = 0.05                                    # the skirt below the widest ring tucks in a little toward the neck
SHELL_T = 0.0075
NC, NR = 52, 17
# the rim: across the brow, down the sides of the face opening in front of the ears, low round the jaw and the nape
RIM = [(0.0, 1.743), (0.42, 1.741), (0.66, 1.728), (0.86, 1.676), (1.04, 1.618), (1.22, 1.596), (1.70, 1.592), (2.30, 1.600), (2.80, 1.612), (PI, 1.615)]

def rim_y(th):
    a = abs(wrapa(th))
    for (a0, y0), (a1, y1) in zip(RIM, RIM[1:]):
        if a <= a1: return lerp(y0, y1, sm((a - a0) / (a1 - a0)))
    return RIM[-1][1]

def sel(rx, rzf, rzb, th, n):
    s, c = abs(math.sin(th)), abs(math.cos(th)); rz = rzf if math.cos(th) > 0 else rzb
    return ((s / rx) ** n + (c / rz) ** n) ** (-1 / n) if s + c > 0 else rx

def bulge(th, y):  # the ear cups inside make a gentle swelling on each side
    a = abs(wrapa(th)); return 0.0065 * math.exp(-((a - 1.62) / 0.36) ** 2 - ((y - 1.657) / 0.042) ** 2)

def merid(th, m):
    R = sel(RX, RZF, RZB, th, NXZ)
    if m <= PI / 2:
        r = R * math.sin(m) ** (2 / NY) if m > 0 else 0.0; y = CEQ[1] + RY * math.cos(m) ** (2 / NY)
    else:
        d = m - PI / 2; y = CEQ[1] - d * RY * 0.9; r = R * (1 - TUCK * sm(d / 0.9) * sm(d / 0.9))
    r += bulge(th, y)
    return np.array([r * math.sin(th), y, CEQ[2] - r * math.cos(th)])

def m_at(th, y):
    if y >= CEQ[1]: return math.acos(min(1.0, max(0.0, (y - CEQ[1]) / RY) ** (NY / 2)))
    return PI / 2 + (CEQ[1] - y) / (RY * 0.9)

def m_rim(th): return m_at(th, rim_y(th))

def shell_at(th, y, out=0.0):
    m = m_at(th, y); e = 1e-4; p = merid(th, m)
    du = merid(th + e, m) - merid(th - e, m); dv = merid(th, m + e) - merid(th, max(0.0, m - e))
    n = Vector(np.cross(dv, du)).normalized()
    if n.dot(Vector(p) - Vector((0, 1.69, -0.006))) < 0: n = -n
    return tuple(Vector(p) + n * out), tuple(n)

def shell_frame(th, y, out=0.0, up=(0, 1, 0)):
    p, n = shell_at(th, y, out); return kit.frame_to(p, n, up)

# the visor: an ellipsoid a little outside the shell, flattening slightly as it comes down over the eyes
VOFF = 0.0125
def visor_pt(th, y, out=0.0):
    R = sel(RX, RZF, RZB, th, NXZ) + VOFF
    if y >= CEQ[1]:
        m = m_at(th, y); r = R * math.sin(m) ** (2 / NY)
    else:
        d = (CEQ[1] - y) / 0.13; r = R * (1 - 0.30 * d * d)
    p = Vector((r * math.sin(th), y, CEQ[2] - r * math.cos(th)))
    n = Vector((math.sin(th) / sel(RX, RZF, RZB, th, NXZ), 0.0, -math.cos(th) / sel(RX, RZF, RZB, th, NXZ))).normalized()
    return p + n * out

def visor_bottom(th):
    a = abs(th); notch = 1.0 - sm((a - 0.20) / 0.26)  # a notch over the mask's nose
    return lerp(1.660 + 0.030 * sm((a - 0.5) / 0.6) ** 1.0, 1.688, notch)

# ================================================================== the six heads, and the body under the chest connector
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

def chest_front(y):
    """How far forward the flight suit's chest is at height y (the torso table of people.json + the game's offsets)."""
    T = kit.people_meta()['torso']; T = sorted(T)
    for a, b in zip(T, T[1:]):
        if a[0] <= y <= b[0]: t = (y - a[0]) / (b[0] - a[0]); return lerp(a[2], b[2], t) + 0.011 + 0.012
    return T[-1][2] + 0.023

# ================================================================== materials
def mats():
    M = {}
    def paint(n):  # glossy painted composite shell: Aethia light grey, Extro dark green-grey
        o = n.coord(); nat = kit.nation_value(n)
        base = n.mix(nat, n.mix(n.noise(8, 3, 0.5), kit.srgb(0xd3d7da), kit.srgb(0xc9ced2)), n.mix(n.noise(8, 3, 0.5), kit.srgb(0x2b322f), kit.srgb(0x313834)))
        grime = n.math('SUBTRACT', 1.0, n.ao(0.03, False, 16)); grime = n.math('MULTIPLY', grime, n.ramp(n.noise(26, 4, 0.6), 0.5, 1.1, 0.3, 0.7))
        col = n.mix(n.math('MULTIPLY', grime, 0.55), base, n.mix(nat, (0.16, 0.16, 0.155), (0.012, 0.013, 0.012)))
        # scuffs: small rubbed patches and fine scratches through the gloss on the exposed curves
        edge = n.ramp(n.ao(0.004, True, 8), 1.0, 0.0, 0.3, 0.85); chips = n.ramp(n.noise(120, 4, 0.65), 0.0, 1.0, 0.56, 0.66)
        wear = n.math('MULTIPLY', n.math('MULTIPLY', edge, chips), n.ramp(n.ao(0.01, False, 12), 0.0, 1.0, 0.6, 0.92))
        scr = n.ramp(n.noise(90, 2, 0.4, n.vmath('MULTIPLY', o, (1.0, 5.0, 1.0)), distortion=1.8), 0.0, 1.0, 0.73, 0.76)
        col = n.mix(n.math('MULTIPLY', wear, 0.8), col, n.mix(nat, (0.30, 0.30, 0.29), (0.11, 0.115, 0.11)))
        rough = n.math('ADD', n.math('ADD', 0.16, n.math('MULTIPLY', n.noise(30, 3), 0.05)), n.math('ADD', n.math('MULTIPLY', scr, 0.22), n.math('MULTIPLY', grime, 0.12)))
        rough = n.math('ADD', rough, n.math('MULTIPLY', wear, 0.35))
        peel = n.noise(700, 2, 0.5)  # a faint orange peel in the clear coat
        h = n.math('ADD', n.math('MULTIPLY', peel, 0.06), n.math('MULTIPLY', scr, -0.12))
        return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, 0.35, 0.0005))
    M['paint'] = kit.material('paint', paint)
    def rubber(n):  # edge roll, face seal, hose
        f = n.noise(400, 5, 0.6); dust = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 10))
        col = n.mix(n.math('MULTIPLY', dust, 0.6), n.mix(f, (0.014, 0.014, 0.015), (0.024, 0.024, 0.025)), (0.08, 0.078, 0.072))
        return dict(color=col, rough=n.math('ADD', 0.55, n.math('MULTIPLY', f, 0.2)), metal=0.0, normal=n.bump(n.noise(1500, 2, 0.5), 0.3, 0.0004))
    M['rubber'] = kit.material('rubber', rubber)
    def hose(n):  # the hose: dark olive rubber
        f = n.noise(300, 4, 0.6); dust = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 10))
        col = n.mix(n.math('MULTIPLY', dust, 0.7), n.mix(f, kit.srgb(0x2d3029), kit.srgb(0x363a31)), (0.012, 0.012, 0.011))
        return dict(color=col, rough=n.math('ADD', 0.5, n.math('MULTIPLY', f, 0.15)), metal=0.0, normal=n.bump(n.noise(1300, 2, 0.5), 0.25, 0.0003))
    M['hose'] = kit.material('hose', hose)
    def maskshell(n):  # the mask's hard shell: dark grey-green moulded composite, satin
        f = n.noise(600, 3, 0.5); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85)
        col = n.mix(n.math('MULTIPLY', edge, 0.4), n.mix(f, kit.srgb(0x3a403b), kit.srgb(0x414741)), kit.srgb(0x6a706a))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 10)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.01, 0.01, 0.01))
        return dict(color=col, rough=n.math('ADD', 0.42, n.math('MULTIPLY', f, 0.1)), metal=0.0, normal=n.bump(n.noise(1400, 1, 0.3), 0.15, 0.0003))
    M['maskshell'] = kit.material('maskshell', maskshell)
    def polymer(n):
        f = n.noise(500, 3); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85)
        col = n.mix(n.math('MULTIPLY', edge, 0.45), n.mix(f, (0.016, 0.016, 0.017), (0.025, 0.025, 0.026)), (0.075, 0.075, 0.075))
        return dict(color=col, rough=n.math('ADD', 0.45, n.math('MULTIPLY', f, 0.12)), metal=0.0, normal=n.bump(n.noise(1300, 1, 0.3), 0.15, 0.0003))
    M['polymer'] = kit.material('polymer', polymer)
    def metal(n):  # bayonet receivers, connector fittings: worn stainless and black anodising
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8)); f = n.noise(60, 3)
        col = n.mix(n.math('MULTIPLY', dirt, 1.2), n.mix(f, (0.36, 0.36, 0.37), (0.46, 0.46, 0.47)), (0.06, 0.055, 0.05))
        return dict(color=col, rough=n.math('ADD', 0.28, n.math('MULTIPLY', dirt, 0.4)), metal=0.95, normal=None)
    M['metal'] = kit.material('metal', metal)
    def strap(n):
        o = n.coord(); rib = n.math('SINE', n.math('MULTIPLY', n.sep(o)['Y'], 2600.0))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.06), (0.018, 0.018, 0.019), (0.0, 0.0, 0.0))
        return dict(color=col, rough=0.85, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', n.noise(1600, 1), 0.3)), 0.35, 0.0004))
    M['strap'] = kit.material('strap', strap)
    def liner(n):
        f = n.noise(260, 6, 0.7)
        return dict(color=n.mix(f, (0.018, 0.018, 0.019), (0.03, 0.03, 0.031)), rough=0.95, metal=0.0, normal=n.bump(n.voronoi(300), 0.4, 0.001))
    M['liner'] = kit.material('liner', liner)
    def reflect(n):  # retro-reflective tape: fine glass beads, pale silver-grey
        f = n.voronoi(1600); dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8))
        col = n.mix(f, (0.40, 0.41, 0.40), (0.52, 0.53, 0.52)); col = n.mix(n.math('MULTIPLY', dirt, 0.7), col, (0.05, 0.05, 0.05))
        return dict(color=col, rough=0.38, metal=0.0, normal=n.bump(f, 0.25, 0.0002))
    M['reflect'] = kit.material('reflect', reflect)
    return M

# ================================================================== the parts
HOSE = []          # the hose's centre line (game points), for weighting
CONNECTOR = [None]

def build(M):
    P = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        P.append(o); return o
    # ---- shell
    G = np.zeros((NR, NC, 3))
    for j in range(NC):
        th = -PI + 2 * PI * j / NC; mr = m_rim(th)
        for i in range(NR):
            t = i / (NR - 1); G[i, j] = merid(th, mr * (0.55 * t + 0.45 * (1 - (1 - t) ** 1.6)))
    sh = kit.from_grid('shell', G, True, False, False, M['paint'], center=(0, 1.69, -0.006)); sh.data.materials.append(M['liner'])
    s = kit.solidify(sh, SHELL_T, -1.0); s.material_offset = 1; s.material_offset_rim = 0
    kit.apply(sh); kit.bevel_mod(sh, 0.0022, 1, 60); kit.apply(sh); add(sh)
    # ---- the rubber edge roll round the whole rim
    NE = 64; ep = []
    for k in range(NE):
        th = -PI + 2 * PI * k / NE; y = rim_y(th); p, nn = shell_at(th, y)
        q = merid(th, m_rim(th) - 0.02); up = (Vector(q) - Vector(p)).normalized()
        ep.append(Vector(p) - Vector(nn) * (SHELL_T * 0.5) - up * 0.0005)
    ep = kit.resample(ep + [ep[0]], 0.009)[:-1]; n_ = len(ep); en = []
    for k in range(n_):
        t = (ep[(k + 1) % n_] - ep[(k - 1) % n_]).normalized(); c = Vector((0, ep[k].y, CEQ[2])); out = (ep[k] - c); out.y = 0; out.normalize()
        d = t.cross(out).normalized(); en.append(d if d.dot(Vector((0, 1, 0)) - out * 0.0) < 0 else -d)
    prof = [(math.cos(a) * 0.0062, math.sin(a) * 0.0062) for a in np.linspace(0, 2 * PI, 9)[:-1]]
    add(kit.ring_strip('edgeroll', ep, en, prof, M['rubber']))
    # ---- reflective tape on the back (two strips and a patch on the crown), as on carrier pilots' helmets
    for th, y, dth, dy in ((PI - 0.40, 1.700, 0.19, 0.009), (PI + 0.40, 1.700, 0.19, 0.009), (PI, 1.772, 0.16, 0.015)):
        tp = kit.sheet('tape', lambda u, v: np.array(shell_at(u, v, 0.0002)[0]), th - dth, th + dth, y - dy, y + dy, 5, 2, M['reflect'], p=8, center=(0, 1.69, -0.006))
        kit.solidify(tp, 0.0008, 1.0); kit.apply(tp); add(tp, True)
    # ---- the communications lead: a connector low on the left of the back, its cord tucked up under the rim
    cf_ = shell_frame(-2.45, rim_y(-2.45) + 0.020, 0.0, (0, 1, 0))
    add(kit.rbox('comm', (0.020, 0.028, 0.008), cf_ @ TM((0, 0, 0.0030)), 0.0022, 2, M['polymer']))
    c0 = at(cf_, 0, -0.016, 0.004); c1 = Vector(shell_at(-2.30, rim_y(-2.30) + 0.006, -SHELL_T - 0.003)[0])
    add(kit.sweep('commcord', kit.bezier(c0, c0 + Vector((0, -0.012, 0.004)), c1 + Vector((0, -0.014, 0.002)), c1, 8), 0.0026, 7, M['rubber']), True)
    # ---- the visor cover: a fairing over the top of the visor, flush with the crown at its top and sides
    def cover_off(th, y):
        a = abs(th); yb = 1.751 + 0.016 * sm((a - 0.35) / 0.6); yt = 1.807 - 0.030 * (a / 0.98) ** 2
        f = 1 - sm((y - yb - 0.018) / max(0.01, yt - yb - 0.018)); g = 1 - sm((a - 0.80) / 0.18)
        return 0.0035 + 0.0185 * f * g
    def cover_pt(u, v):
        a = abs(u); yb = 1.751 + 0.016 * sm((a - 0.35) / 0.6); yt = 1.807 - 0.030 * (a / 0.98) ** 2
        y = lerp(yb, yt, v); return np.array(shell_at(u, y, cover_off(u, y) - 0.0050)[0])
    cv = kit.sheet('cover', cover_pt, -0.98, 0.98, 0.0, 1.0, 26, 8, M['paint'], p=6, center=(0, 1.69, -0.006))
    kit.solidify(cv, 0.0035, 1.0); kit.apply(cv); kit.bevel_mod(cv, 0.0014, 2, 40); kit.apply(cv); add(cv)
    # the visor lock knob on top of the cover, on a short track
    kp, kn = shell_at(0.0, 1.792, cover_off(0.0, 1.792) - 0.0012); km = kit.frame_y(Vector(kp), Vector(kn), (0, 0, -1))
    add(kit.rbox('track', (0.016, 0.003, 0.050), km @ TM((0, 0.0005, 0.004)), 0.0012, 1, M['polymer']), True)
    def knurl(t, i): return 1.0 + 0.07 * (1 if int(t / (2 * PI) * 20) % 2 else -1) * (1 if 0 < i < 3 else 0)
    add(kit.revolve('knob', [(0.0, 0.0), (0.0105, 0.0), (0.0112, 0.002), (0.0112, 0.0085), (0.0098, 0.0110), (0.0, 0.0118)], 20, km, M['polymer'], wobble=knurl))
    add(kit.revolve('knobcap', [(0.0, 0.0112), (0.0055, 0.0112), (0.0058, 0.0126), (0.0, 0.013)], 12, km, M['metal']), True)
    # cover screws at its two lower corners
    for sx in (-1, 1):
        p, nn = shell_at(sx * 0.86, 1.770, cover_off(sx * 0.86, 1.770) - 0.0014)
        add(kit.hexbolt('cs', 0.0034, 0.0016, kit.frame_y(Vector(p), Vector(nn)), M['metal'], washer=True), True)
    # ---- bayonet receivers on both sides, at the front edge by the cheek
    REC = {}
    for sx in (-1, 1):
        th = sx * 1.08; y = 1.640; rf = shell_frame(th, y, 0.0, (0, 1, 0))
        add(kit.rbox('rec_plate', (0.026, 0.036, 0.0035), rf @ TM((0, 0, 0.0016)), 0.0012, 1, M['metal']))
        add(kit.rbox('rec_body', (0.018, 0.024, 0.0085), rf @ TM((0, -0.002, 0.0060)), 0.0022, 2, M['polymer']))
        add(kit.rbox('rec_slot', (0.010, 0.010, 0.002), rf @ TM((0, -0.004, 0.0102)), 0.0006, 1, M['liner']), True)
        for dy in (-0.013, 0.013): add(kit.hexbolt('rb', 0.0022, 0.0012, rf @ TM((0, dy, 0.0033), (PI / 2, 0, 0)), M['metal'], washer=False), True)
        REC[sx] = at(rf, 0, -0.004, 0.0105)
    # ---- the oxygen mask: a hard shell over the nose and mouth, standing off the face on its rubber seal
    MC = (0.0, 1.632, -0.035)
    def mdir(u, v):  # direction from inside the face for mask coordinates u (across, -1..1) and v (chin -1 .. nose bridge 1)
        b = lerp(-0.56, 0.46, (v + 1) / 2); w = 0.60 * (1 - 0.62 * sm((v + 0.1) / 1.1)) + 0.04 * (1 - sm((v + 1) / 0.6))
        a = u * w; return np.array((math.sin(a) * math.cos(b), math.sin(b), -math.cos(a) * math.cos(b)))
    def moff(u, v, base=0.0125):  # the cup stands off the face: deep in the middle, close at the seal
        q = (abs(u) ** 3 + abs(v) ** 3) ** (1 / 3); return base + 0.026 * (1 - q * q) * (0.75 + 0.25 * sm((0.2 - v) / 1.0))
    inner = kit.sheet('maskcup', lambda u, v: on_head(MC, mdir(u, v), moff(u, v)), -1, 1, -1, 1, 16, 14, M['maskshell'], p=4, center=MC)
    kit.solidify(inner, 0.0042, 1.0); kit.apply(inner); kit.bevel_mod(inner, 0.0014, 1, 40); kit.apply(inner); add(inner)
    # the face seal: a soft rubber lip round the edge, between the shell and the face
    ol = []
    for k in range(48):
        a = 2 * PI * k / 48; ca, sa = math.cos(a), math.sin(a); q = (abs(ca) ** 4 + abs(sa) ** 4) ** (-1 / 4)
        ol.append((ca * q * 0.985, sa * q * 0.985))
    sp = [Vector(on_head(MC, mdir(u, v), 0.0150)) for u, v in ol]; sn = [(p - Vector(MC)).normalized() for p in sp]
    add(kit.ring_strip('seal', sp, sn, [(math.cos(a) * 0.0042, math.sin(a) * 0.0034) for a in np.linspace(0, 2 * PI, 8)[:-1]], M['rubber']))
    # exhalation valve: a round housing low on the front, with a grille
    vpos = Vector(on_head(MC, mdir(0.0, -0.32), moff(0.0, -0.32) + 0.0042)); vn = (vpos - Vector(MC)).normalized()
    vm = kit.frame_y(vpos - vn * 0.002, vn, (0, 1, 0))
    add(kit.revolve('valve', [(0.0, 0.0), (0.0175, 0.0), (0.0185, 0.003), (0.0182, 0.0105), (0.0160, 0.0130), (0.0, 0.0134)], 22, vm, M['maskshell']))
    for k in range(4): add(kit.rbox('vslat', (0.024 - abs(k - 1.5) * 0.004, 0.0022, 0.0022), vm @ TM((0, 0.0138, -0.0068 + k * 0.0045)), 0.0005, 1, M['polymer']), True)
    # bayonet straps: from each side of the mask back to the receiver on the helmet
    for sx in (-1, 1):
        a0 = Vector(on_head(MC, mdir(sx * 0.97, 0.18), moff(sx * 0.97, 0.18) + 0.003)); a1 = REC[sx]
        mids = [Vector(on_head(MC, a0.lerp(a1, t) - Vector(MC), 0.0128)) for t in (0.3, 0.55, 0.8)]
        pts = kit.resample(kit.bezier_path([a0] + mids + [a1], 4), 0.006)
        add(kit.strip('bayonet', pts, [(Vector(p) - Vector(MC)).normalized() for p in pts], kit.band_profile(0.0125, 0.0032, 0.5, 0.0012), M['polymer']))
        add(kit.rbox('bay_tip', (0.012, 0.016, 0.006), kit.frame_to(a1 + (a1 - Vector(MC)).normalized() * 0.001, (a1 - Vector(MC)).normalized(), (0, 1, 0)), 0.0016, 1, M['metal']), True)
        # the strap's buckle on the mask's side
        bn = (a0 - Vector(MC)).normalized(); add(kit.rbox('bay_buckle', (0.014, 0.018, 0.0055), kit.frame_to(a0 + bn * 0.002, bn, (0, 1, 0)), 0.0015, 1, M['metal']), True)
    # ---- the hose: from the mask's outlet under the chin, a ribbed tube down to the connector on the right of the chest
    op = Vector(on_head(MC, mdir(0.0, -0.80), moff(0.0, -0.80) + 0.004)); on_ = (op - Vector(MC)).normalized()
    om = kit.frame_y(op - on_ * 0.003, (on_ + Vector((0, -0.8, 0))).normalized(), (0, 0, -1))
    add(kit.cylinder('outlet', 0.0118, 0.022, 16, om @ TM((0, 0.006, 0)), 0.0012, 1, M['maskshell']))
    add(kit.cylinder('outlet_ring', 0.0128, 0.006, 16, om @ TM((0, 0.016, 0)), 0.0010, 1, M['metal']), True)
    ax = (om.to_3x3() @ Vector((0, 1, 0))).normalized(); h0 = op + ax * 0.019
    yc = 1.402; cz = -(chest_front(yc) + 0.016); cpos = Vector((0.058, yc, cz))
    path = kit.bezier(h0, h0 + ax * 0.04, cpos + Vector((-0.012, 0.075, -0.026)), cpos + Vector((0, 0.022, 0)), 24)
    path = kit.resample(path, 0.0042)
    HOSE[:] = [Vector(p) for p in path]
    add(kit.sweep('hose', path, 0.0102, 10, M['hose'], ribs=lambda k, s: 1.0 + (0.13 if k % 2 else 0.0)))
    for p in (path[0], path[-1]):  # smooth cuffs at each end
        t = (path[1] - path[0]).normalized() if p is path[0] else (path[-1] - path[-2]).normalized()
        add(kit.cylinder('cuff', 0.0124, 0.012, 14, kit.frame_y(p, t, (0, 0, -1)), 0.0012, 1, M['hose']))
    # the quick-disconnect connector, clipped to the harness on the chest
    cb = Vector((cpos.x, cpos.y - 0.004, -(chest_front(yc - 0.004) + 0.0045)))
    cm = kit.frame_to(cb, (0, 0, -1), (0, 1, 0))
    add(kit.rbox('clip', (0.040, 0.050, 0.004), cm @ TM((0, -0.004, 0.0)), 0.0013, 1, M['polymer']))
    add(kit.rbox('qd_body', (0.030, 0.034, 0.016), cm @ TM((0, 0.002, 0.0095)), 0.0040, 2, M['metal']))
    add(kit.cylinder('qd_coupling', 0.0128, 0.016, 16, kit.frame_y(cpos + Vector((0, 0.010, 0)), (0, 1, 0), (0, 0, -1)), 0.0014, 1, M['metal']))
    add(kit.rbox('qd_lever', (0.010, 0.020, 0.004), cm @ TM((0.016, 0.0, 0.0175)), 0.0012, 1, M['polymer']), True)
    CONNECTOR[0] = cb
    # ---- chin strap under the mask, from inside the shell behind the receivers
    C1 = (0.0, 1.630, -0.040); w_, h_ = 0.017, 0.0022
    prof = [(-w_ / 2, 0.0), (w_ / 2, 0.0), (w_ / 2, h_ * 0.6), (w_ * 0.42, h_), (-w_ * 0.42, h_), (-w_ / 2, h_ * 0.6)]
    ends = {}
    for sx in (-1, 1):
        pin, _ = shell_at(sx * 1.30, 1.625, -SHELL_T - 0.003); ends[sx] = Vector(pin)
    way = [ends[-1]] + [Vector(on_head(C1, np.array(p) - np.array(C1), 0.0108)) for p in ((-0.068, 1.590, -0.046), (-0.050, 1.566, -0.074), (-0.026, 1.552, -0.092), (0.0, 1.548, -0.098), (0.026, 1.552, -0.092), (0.050, 1.566, -0.074), (0.068, 1.590, -0.046))] + [ends[1]]
    chin = kit.resample(kit.bezier_path(way, 5), 0.009)
    add(kit.strip('chinstrap', chin, [(Vector(p) - Vector(C1)).normalized() for p in chin], prof, M['strap']), True)
    return P

def at(M, x, y, z=0.0): return M @ Vector((x, y, z))

# ================================================================== the visor (glass)
def visor(M_glass, lod):
    nu, nv = (28, 7) if lod == 0 else (16, 4) if lod == 1 else (10, 2)
    TH = 1.12
    P = np.zeros((2, nv + 1, nu + 1, 3))
    for i in range(nv + 1):
        for j in range(nu + 1):
            th = -TH + 2 * TH * j / nu; y = lerp(visor_bottom(th), 1.770, i / nv)
            for k, off in enumerate((0.0, 0.0026)): P[k, i, j] = visor_pt(th, y, off)[:]
    # a closed slab: outer sheet, inner sheet and the edges between them
    bm = bmesh.new(); V = [[[bm.verts.new(kit.B(P[k, i, j])) for j in range(nu + 1)] for i in range(nv + 1)] for k in range(2)]
    for i in range(nv):
        for j in range(nu):
            bm.faces.new((V[1][i][j], V[1][i][j + 1], V[1][i + 1][j + 1], V[1][i + 1][j]))
            bm.faces.new((V[0][i][j], V[0][i + 1][j], V[0][i + 1][j + 1], V[0][i][j + 1]))
    ring = [(i, 0) for i in range(nv + 1)] + [(nv, j) for j in range(1, nu + 1)] + [(i, nu) for i in range(nv - 1, -1, -1)] + [(0, j) for j in range(nu - 1, 0, -1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        try: bm.faces.new((V[0][a[0]][a[1]], V[0][b[0]][b[1]], V[1][b[0]][b[1]], V[1][a[0]][a[1]]))
        except ValueError: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(NAME + '_visor%d' % lod); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = kit.link(bpy.data.objects.new(NAME + '_visor%d' % lod, me)); ob.data.materials.append(M_glass)
    # UVs: the game's glass material needs none, but every vertex gets one so the mesh joins the others cleanly
    me.uv_layers.new(name='UVMap')
    return ob

# ================================================================== weights: head, then along the hose through the neck to the chest
def hose_weights(co):
    """co: game point -> {bone: weight}. Hose and connector vertices blend head -> neck -> chest by where they are
    along the hose; everything else follows the head."""
    if CONNECTOR[0] is not None and (Vector(co) - CONNECTOR[0]).length < 0.038 and co[1] < 1.44: return {'chest': 1.0}
    best, bi = 1e9, 0
    for i, p in enumerate(HOSE):
        d = (Vector(co) - p).length
        if d < best: best, bi = d, i
    if best > 0.0175: return {'head': 1.0}
    s = bi / max(1, len(HOSE) - 1)
    if s < 0.12: return {'head': 1.0}
    if s < 0.50: t = sm((s - 0.12) / 0.38); return {'head': 1 - t, 'neck': t}
    if s < 0.86: t = sm((s - 0.50) / 0.36); return {'neck': 1 - t, 'chest': t}
    return {'chest': 1.0}

def skin_hose(ob, rig):
    co = kit.G_np(np.array([v.co[:] for v in ob.data.vertices]))
    groups = {b: ob.vertex_groups.new(name=b) for b in ('head', 'neck', 'chest')}
    n = {'head': 0, 'neck': 0, 'chest': 0}
    for i, p in enumerate(co):
        for b, w in hose_weights(p).items():
            if w > 0: groups[b].add([i], w, 'REPLACE'); n[b] += 1
    ob.parent = rig; ob.matrix_parent_inverse = Matrix.Identity(4)
    m = ob.modifiers.new('rig', 'ARMATURE'); m.object = rig
    log('%s weights: %s vertices on head, %s on neck, %s on chest' % (ob.name, n['head'], n['neck'], n['chest']))

def check(lods):
    for k, hl in ((0, 0), (2, 2)):
        hd = [('head%d' % t, kit.game_part('head%d' % t, hl)[0]) for t in range(6)]
        for nm, d, p, hp in kit.clearance([lods[k]], hd, below=1.545, with_hit=True):
            log('clearance lod%d / %s: %.1f mm at %s (hit %s)' % (k, nm, d * 1000, p, hp))

# ================================================================== build
def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0)
    kit.reset()
    M = mats()
    parts = build(M)
    for o in parts: kit.apply(o)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts[:30]), '... total', sum(t for t, _ in counts))
    p, nn = shell_at(PI, 1.792); log('ANCHOR crownBack p=[%.4f, %.4f, %.4f] n=[%.3f, %.3f, %.3f]' % (*p, *nn))
    log('connector at', tuple(round(v, 4) for v in CONNECTOR[0]), 'chest front there', round(chest_front(1.398), 4))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo)
    log('lod0 opaque tris', kit.tris(lo))
    if FAST:
        gm = kit.gltf_material('fastglass', color=(0.05, 0.04, 0.02), rough=0.03, alpha=0.5); g = visor(gm, 0)
        b = [n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'][0]; kit.sock(b.inputs, 'Transmission Weight').default_value = 0.7; kit.sock(b.inputs, 'Alpha').default_value = 1.0
        kit.sock(b.inputs, 'Base Color').default_value = (0.3, 0.22, 0.08, 1)
        hd = [('head%d' % t, kit.game_part('head%d' % t, 0)[0]) for t in range(6)]
        for nm, d, p, hp in kit.clearance([lo, g], hd, below=1.545, with_hit=True): log('clearance (fast) %s: %.1f mm at %s, hit %s' % (nm, d * 1000, p, hp))
        fast_preview(H); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'paint': 1.0, 'rubber': 0.8, 'hose': 0.8, 'maskshell': 1.2, 'polymer': 1.0, 'metal': 1.0, 'strap': 0.7, 'liner': 0.3})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, colorways={'extro': lambda: kit.set_nation('extro')}, clean_tagged=True)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',))
    l1 = kit.decimate(lo, ratio=0.33, name=NAME + '_lod1')
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=1000, name=NAME + '_lod2x'); kit.remove(l2c)
    c = kit.B((0, 1.69, -0.006))
    for v in l2.data.vertices:  # the far head is coarse: 2 % more room round the head's centre (unseen at that distance)
        if kit.G(v.co)[1] > 1.50: v.co = c + (v.co - c) * 1.02
    for o in (l1, l2): kit.sharp_by_angle(o, 55)
    shellm = kit.gltf_material(NAME, files); glassm = kit.gltf_material(NAME + '_glass', color=(0.06, 0.045, 0.02), rough=0.03, metal=0.0, alpha=0.7)
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        o.data.materials.clear(); o.data.materials.append(shellm)
        for p in o.data.polygons: p.material_index = 0
        g = visor(glassm, k); o = kit.join([o, g], NAME + '_lod%d' % k); lods.append(o)
        log('lod%d: %d triangles' % (k, kit.tris(o)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: skin_hose(o, rig)
    check(lods)
    kit.export_glb(OUT, lods, rig)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J.get('materials', [])], 'images:', [i.get('mimeType') for i in J.get('images', [])])
    preview(H)

V = [('front', (0, 1.66, -0.85), (0, 1.63, -0.02), 50), ('side', (0.85, 1.64, -0.01), (0, 1.62, -0.01), 50), ('back', (0, 1.72, 0.85), (0, 1.66, 0), 50),
     ('threequarter', (-0.55, 1.78, -0.66), (0, 1.62, -0.02), 50), ('below', (0.3, 1.32, -0.7), (0, 1.58, -0.02), 50), ('lside', (-0.85, 1.66, 0.12), (0, 1.62, -0.01), 50)]

def fast_preview(H):
    kit.studio()
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME + '_fast', V, (700, 700), 32)
    kit.set_nation('extro'); kit.render_views(PREVIEW, NAME + '_fast_extro', [V[3]], (700, 700), 32)

def preview(H):
    kit.reset(); kit.studio()
    bpy.ops.import_scene.gltf(filepath=OUT)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    def show(k):
        for o in meshes: o.hide_render = not o.name.startswith(NAME + '_lod%d' % k)
    show(0)
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME, V, (900, 900), 96)
    for k in (1, 2):
        show(k); kit.render_views(PREVIEW, NAME + '_lod%d' % k, [V[3]], (600, 600), 64)

main()
