# The Tac-Ops helmet (Epic): a high-cut tactical helmet, its shell cut away high over the ears for a headset, with side
# accessory rails, a bolted night-vision shroud and receiver on the front, loop (velcro) panels on the crown and sides, a
# counterweight pouch on the back, an occipital retention dial and a four-point chin strap, and an electronic headset:
# two ear cups hung from the rails on swivel arms, with a boom microphone from the left cup to the mouth. Black / dark
# colourway with a nation tint (Aethia blue-grey, Extro charcoal-green). Fictional design: no markings of any real maker.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\tacops_helmet.py [-- --preview <folder>] [--fast]
# Writes assets/cosmetics/tacops_helmet.glb (meshes tacops_helmet_lod0 / _lod1 / _lod2; material 0 = the helmet, baked;
# material 1 '<name>_opt' = the boom microphone, same textures, left off by the game when a gas mask is worn) and
# tacops_helmet_extro.webp (the Extro colourway's base colour; the .glb carries Aethia's). Skinned 100% to the head bone.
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
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'tacops_helmet')
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', 'tacops_helmet.glb')
NAME = 'tacops_helmet'
TEX = 1024
PI = math.pi
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
lerp = lambda a, b, t: a + (b - a) * t
wrapa = lambda a: math.atan2(math.sin(a), math.cos(a))

# ================================================================== shape (game space)
CEQ = (0.0, 1.703, -0.012)                     # centre of the shell's widest ring
RX, RZF, RZB, RY = 0.1135, 0.1345, 0.1335, 0.1245
NXZ, NY = 2.2, 2.25
FLARE = 0.03
SHELL_T = 0.0085
NC, NR = 48, 15
# the rim: low brow at the front, cut high over the ears (the headset's cups sit in the cut-out), low over the occiput
RIM = [(0.0, 1.736), (0.45, 1.735), (0.78, 1.729), (1.02, 1.748), (1.16, 1.753), (1.86, 1.751), (2.12, 1.722), (2.42, 1.676), (2.75, 1.660), (PI, 1.657)]

def rim_y(th):
    a = abs(wrapa(th))
    for (a0, y0), (a1, y1) in zip(RIM, RIM[1:]):
        if a <= a1: return lerp(y0, y1, sm((a - a0) / (a1 - a0)))
    return RIM[-1][1]

def sel(rx, rzf, rzb, th, n):
    s, c = abs(math.sin(th)), abs(math.cos(th)); rz = rzf if math.cos(th) > 0 else rzb
    return ((s / rx) ** n + (c / rz) ** n) ** (-1 / n) if s + c > 0 else rx

def merid(th, m):
    """The outer surface at angle th round the head (0 = front, + = the wearer's right), m down the meridian from the top."""
    R = sel(RX, RZF, RZB, th, NXZ)
    if m <= PI / 2:
        r = R * math.sin(m) ** (2 / NY) if m > 0 else 0.0; y = CEQ[1] + RY * math.cos(m) ** (2 / NY)
    else:
        d = m - PI / 2; y = CEQ[1] - d * RY * 0.9; r = R * (1 + FLARE * sm(d / 0.45))
    return np.array([r * math.sin(th), y, CEQ[2] - r * math.cos(th)])

def m_at(th, y):
    if y >= CEQ[1]: return math.acos(min(1.0, max(0.0, (y - CEQ[1]) / RY) ** (NY / 2)))
    return PI / 2 + (CEQ[1] - y) / (RY * 0.9)

def m_rim(th): return m_at(th, rim_y(th))

def shell_at(th, y, out=0.0):
    m = m_at(th, y); e = 1e-4; p = merid(th, m)
    du = merid(th + e, m) - merid(th - e, m); dv = merid(th, m + e) - merid(th, max(0.0, m - e))
    n = Vector(np.cross(dv, du)).normalized()
    if n.dot(Vector(p) - Vector((0, 1.69, -0.012))) < 0: n = -n
    return tuple(Vector(p) + n * out), tuple(n)

def shell_frame(th, y, out=0.0, up=(0, 1, 0)):
    p, n = shell_at(th, y, out); return kit.frame_to(p, n, up)

def top_pt(x, z, out=0.0):
    """The shell above a point (x, z) of the crown (for panels laid on the top)."""
    th = math.atan2(x, -(z - CEQ[2])); d = math.hypot(x, z - CEQ[2]); R = sel(RX, RZF, RZB, th, NXZ)
    s = min(1.0, (d / R) ** (NY / 2)); m = math.asin(s)
    p, n = shell_at(th, merid(th, m)[1], out) if m > 1e-3 else (tuple(merid(th, 0.0)), (0.0, 1.0, 0.0))
    if m <= 1e-3: p = tuple(Vector(p) + Vector(n) * out)
    return np.array(p)

def at(M, x, y, z=0.0): return M @ Vector((x, y, z))

# ================================================================== materials
def mats():
    M = {}
    def paint(n):  # the shell: a matte textured ballistic coating, nation-tinted near-black, worn pale at the edges
        o = n.coord(); nat = kit.nation_value(n)
        base = n.mix(nat, n.mix(n.noise(9, 3, 0.5), kit.srgb(0x2a2f36), kit.srgb(0x30363e)), n.mix(n.noise(9, 3, 0.5), kit.srgb(0x282c27), kit.srgb(0x2e332c)))
        base = n.mix(1.0, base, n.ramp(n.noise(24, 4, 0.6), 0.9, 1.07, 0.3, 0.7), 'RGBA', 'MULTIPLY')
        grime = n.math('SUBTRACT', 1.0, n.ao(0.025, False, 16)); grime = n.math('MULTIPLY', grime, n.ramp(n.noise(30, 4, 0.6), 0.5, 1.1, 0.3, 0.7))
        col = n.mix(n.math('MINIMUM', grime, 0.75), base, (0.016, 0.016, 0.015))
        edge = n.ramp(n.ao(0.004, True, 8), 1.0, 0.0, 0.25, 0.8); chips = n.ramp(n.noise(110, 4, 0.65), 0.0, 1.0, 0.52, 0.64)
        wear = n.math('MULTIPLY', n.math('MULTIPLY', edge, chips), n.ramp(n.ao(0.01, False, 12), 0.0, 1.0, 0.6, 0.92))
        scr = n.ramp(n.noise(80, 2, 0.4, n.vmath('MULTIPLY', o, (1.0, 6.0, 1.0)), distortion=1.8), 0.0, 1.0, 0.72, 0.76)
        wear = n.math('MAXIMUM', n.math('MULTIPLY', wear, 0.75), n.math('MULTIPLY', scr, 0.3))
        col = n.mix(wear, col, kit.srgb(0x55585a))
        rough = n.math('ADD', n.math('ADD', 0.72, n.math('MULTIPLY', n.noise(40, 3), 0.08)), n.math('MULTIPLY', grime, 0.15))
        rough = n.math('SUBTRACT', rough, n.math('MULTIPLY', wear, 0.2))
        grain = n.noise(900, 2, 0.6)  # the sprayed texture coat: a fine orange-peel grain
        h = n.math('ADD', n.math('MULTIPLY', grain, 0.3), n.math('MULTIPLY', n.noise(200, 3, 0.6), 0.08)); h = n.math('SUBTRACT', h, n.math('MULTIPLY', scr, 0.25))
        return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, 0.5, 0.0006))
    M['paint'] = kit.material('paint', paint)
    def loop(n):  # loop (velcro) panels: a dense fuzzy pile, a shade lighter than the shell
        nat = kit.nation_value(n); f = n.noise(1100, 4, 0.8); g = n.noise(160, 3, 0.6)
        base = n.mix(nat, kit.srgb(0x363c44), kit.srgb(0x333830))
        base = n.mix(n.math('MULTIPLY', g, 0.5), base, n.mix(0.5, base, (0.0, 0.0, 0.0)))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 8))
        col = n.mix(n.math('MULTIPLY', dirt, 0.7), n.mix(f, n.mix(0.45, base, (0, 0, 0)), base), (0.012, 0.012, 0.012))
        stitch_e = n.ramp(n.ao(0.003, True, 6), 1.0, 0.0, 0.3, 0.8)  # a sewn binding round each panel
        col = n.mix(n.math('MULTIPLY', stitch_e, 0.6), col, (0.018, 0.019, 0.02))
        return dict(color=col, rough=0.97, metal=0.0, normal=n.bump(n.math('ADD', f, n.math('MULTIPLY', g, 0.3)), 0.7, 0.0007))
    M['loop'] = kit.material('loop', loop)
    def polymer(n):  # rails, shroud receiver, arms, cups: black glass-filled nylon
        f = n.noise(500, 3); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85)
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 8))
        col = n.mix(n.math('MULTIPLY', edge, 0.45), n.mix(f, (0.016, 0.016, 0.017), (0.025, 0.025, 0.026)), (0.075, 0.075, 0.075))
        col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.008, 0.008, 0.008))
        return dict(color=col, rough=n.math('ADD', 0.5, n.math('MULTIPLY', f, 0.12)), metal=0.0, normal=n.bump(n.noise(1300, 1, 0.3), 0.15, 0.0003))
    M['polymer'] = kit.material('polymer', polymer)
    def cup(n):  # the headset's cups: soft-touch dark grey plastic with a fine stipple
        f = n.noise(1500, 2, 0.5); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85)
        col = n.mix(n.math('MULTIPLY', edge, 0.35), n.mix(n.noise(30, 3), (0.03, 0.031, 0.032), (0.038, 0.039, 0.04)), (0.09, 0.09, 0.092))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 8)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.01, 0.01, 0.01))
        return dict(color=col, rough=n.math('ADD', 0.62, n.math('MULTIPLY', f, 0.1)), metal=0.0, normal=n.bump(f, 0.25, 0.0003))
    M['cup'] = kit.material('cup', cup)
    def anod(n):  # the shroud plate: black anodised aluminium, worn bright at the edges
        edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.3, 0.8); edge = n.math('MULTIPLY', edge, n.ramp(n.noise(70, 3), 0, 1, 0.45, 0.6))
        col = n.mix(edge, n.mix(n.noise(20, 3), (0.018, 0.019, 0.021), (0.028, 0.029, 0.032)), (0.5, 0.51, 0.52))
        return dict(color=col, rough=n.math('ADD', 0.36, n.math('MULTIPLY', edge, -0.12)), metal=n.math('ADD', 0.4, n.math('MULTIPLY', edge, 0.6)), normal=n.bump(n.noise(1100, 1, 0.3), 0.15, 0.0003))
    M['anod'] = kit.material('anod', anod)
    def steel(n):
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8))
        return dict(color=n.mix(n.math('MULTIPLY', dirt, 1.2), (0.26, 0.26, 0.27), (0.05, 0.048, 0.045)), rough=n.math('ADD', 0.35, n.math('MULTIPLY', dirt, 0.4)), metal=0.95, normal=None)
    M['steel'] = kit.material('steel', steel)
    def rubber(n):
        f = n.noise(400, 5, 0.6); dust = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 10))
        col = n.mix(n.math('MULTIPLY', dust, 0.6), n.mix(f, (0.013, 0.013, 0.014), (0.022, 0.022, 0.023)), (0.07, 0.068, 0.064))
        return dict(color=col, rough=n.math('ADD', 0.6, n.math('MULTIPLY', f, 0.2)), metal=0.0, normal=n.bump(n.noise(1500, 2, 0.5), 0.3, 0.0004))
    M['rubber'] = kit.material('rubber', rubber)
    def leather(n):  # the cups' sealing cushions: synthetic leather over foam, creased
        f = n.noise(900, 3, 0.6); cr = n.ramp(n.noise(60, 3, 0.5, distortion=1.5), 0.0, 1.0, 0.45, 0.55)
        col = n.mix(f, (0.012, 0.012, 0.013), (0.02, 0.02, 0.021))
        return dict(color=col, rough=n.math('ADD', 0.42, n.math('MULTIPLY', f, 0.15)), metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', cr, 0.5), n.math('MULTIPLY', f, 0.2)), 0.45, 0.0006))
    M['leather'] = kit.material('leather', leather)
    def liner(n):
        f = n.noise(260, 6, 0.7)
        return dict(color=n.mix(f, (0.016, 0.017, 0.018), (0.028, 0.029, 0.03)), rough=0.95, metal=0.0, normal=n.bump(n.voronoi(300), 0.4, 0.001))
    M['liner'] = kit.material('liner', liner)
    def cordura(n):  # the counterweight pouch: nylon cloth with a visible weave, nation-tinted
        nat = kit.nation_value(n); o = n.coord(); sp = n.sep(o)
        wv = n.math('MULTIPLY', n.math('SINE', n.math('MULTIPLY', sp['X'], 2400.0)), n.math('SINE', n.math('MULTIPLY', sp['Z'], 2400.0)))
        base = n.mix(nat, kit.srgb(0x2f353d), kit.srgb(0x2c3129))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', wv, 1.0), 0.07), base, (0.0, 0.0, 0.0))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 10)); col = n.mix(n.math('MULTIPLY', dirt, 0.65), col, (0.012, 0.012, 0.011))
        wr = n.noise(70, 3, 0.55, distortion=0.6)
        return dict(color=col, rough=0.88, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', wv, 0.25), n.math('MULTIPLY', wr, 0.35)), 0.45, 0.0006))
    M['cordura'] = kit.material('cordura', cordura)
    def webbing(n):
        o = n.coord(); rib = n.math('SINE', n.math('MULTIPLY', n.sep(o)['Y'], 2600.0))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.06), (0.016, 0.017, 0.017), (0.0, 0.0, 0.0))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 8)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.008, 0.008, 0.008))
        return dict(color=col, rough=0.86, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', n.noise(1600, 1), 0.3)), 0.35, 0.0004))
    M['strap'] = kit.material('strap', webbing)
    def foam(n):  # microphone windscreen, chin cup
        f = n.noise(1400, 4, 0.75); v = n.voronoi(900)
        return dict(color=n.mix(f, (0.01, 0.01, 0.011), (0.02, 0.02, 0.021)), rough=0.96, metal=0.0, normal=n.bump(n.math('ADD', f, v), 0.6, 0.0006))
    M['foam'] = kit.material('foam', foam)
    return M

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

def head_path(c, a, b, n, off, bend=None):
    c = np.asarray(c, float); da = np.asarray(a, float) - c; db = np.asarray(b, float) - c; out = []
    for k in range(n):
        t = k / (n - 1); d = da * (1 - t) + db * t
        if bend is not None: d = d + np.asarray(bend, float) * math.sin(PI * t)
        out.append(on_head(c, d, off))
    return out

# ================================================================== the headset (a cup each side)
CUP_C = {s: Vector((s * 0.0925, 1.6665, -0.0075)) for s in (-1, 1)}   # where each cushion meets the head (its centre)
CUP_K = 1.22                                                        # the cups are this much taller than deep

def cup_frame(s):
    return kit.frame_y(CUP_C[s], (s, 0.0, 0.0), (0, 0, -1))  # local +Y out from the head, local +X up, local +Z forward

def cup_pt(s, ang, r, y):
    """A point on the cup: ang round its outline (0 = up, pi/2 = forward), r out from its axis, y out from the head."""
    return cup_frame(s) @ Vector((math.cos(ang) * r * CUP_K, y, math.sin(ang) * r))

def build(M):
    P = []; OPT = []
    def add(o, small=False, opt=False):
        if small: kit.tag(o, 'detail', 1)
        if opt: kit.tag(o, 'opt', 1); OPT.append(o)
        P.append(o); return o
    # ---- shell: grid from the crown to the rim, thick, rounded edges; the liner inside
    G = np.zeros((NR, NC, 3))
    for j in range(NC):
        th = -PI + 2 * PI * j / NC; mr = m_rim(th)
        for i in range(NR):
            t = i / (NR - 1); G[i, j] = merid(th, mr * (0.55 * t + 0.45 * (1 - (1 - t) ** 1.6)))
    sh = kit.from_grid('shell', G, True, False, False, M['paint'], center=(0, 1.69, -0.012)); sh.data.materials.append(M['liner'])
    s = kit.solidify(sh, SHELL_T, -1.0); s.material_offset = 1; s.material_offset_rim = 0
    kit.apply(sh); kit.bevel_mod(sh, 0.0024, 1, 60); kit.apply(sh); add(sh)
    # rubber edge trim: a U-channel over the shell's edge, all the way round
    ep = []; NE = 44
    for k in range(NE):
        th = -PI + 2 * PI * k / NE; y = rim_y(th); p, nn = shell_at(th, y); q, _ = shell_at(th, y + 0.004)
        up = (Vector(q) - Vector(p)).normalized(); ep.append(Vector(p) - Vector(nn) * (SHELL_T * 0.5) + up * 0.0010)
    epn = []
    for k in range(NE):
        a, b = ep[(k - 1) % NE], ep[(k + 1) % NE]; t = (b - a).normalized(); th = -PI + 2 * PI * k / NE
        out = Vector((math.sin(th), 0, -math.cos(th))); dn = t.cross(out).normalized()
        if dn.y > 0: dn = -dn
        epn.append(dn)
    prof = [(math.cos(a) * 0.0058, math.sin(a) * 0.0050) for a in np.linspace(0, 2 * PI, 7)[:-1]]
    add(kit.ring_strip('edging', ep, epn, prof, M['rubber']))
    # ---- loop panels: a long one over the crown, one on each side above the rail
    cp = kit.sheet('loop_crown', lambda u, v: top_pt(u, v, 0.0003), -0.043, 0.043, -0.095, 0.070, 6, 10, M['loop'], p=4, center=(0, 1.69, -0.012))
    kit.solidify(cp, 0.0021, 1.0); kit.apply(cp); kit.bevel_mod(cp, 0.0007, 1, 40); kit.apply(cp); add(cp)
    for sx in (-1, 1):
        lp = kit.sheet('loop_side', lambda u, v: np.array(shell_at(u, v, 0.0003)[0]), sx * 1.06, sx * 2.02, 1.770, 1.797, 11, 2, M['loop'], p=5, center=(0, 1.69, -0.012))
        kit.solidify(lp, 0.0021, 1.0); kit.apply(lp); kit.bevel_mod(lp, 0.0007, 1, 40); kit.apply(lp); add(lp)
    # ---- night-vision shroud: an anodised plate bolted to the front, with its receiver, slot and release lever
    sh2 = kit.sheet('shroud', lambda u, v: np.array(shell_at(u * (1 - 0.25 * (v - 1.741) / 0.050), v, 0.0003)[0]), -0.30, 0.30, 1.741, 1.791, 12, 5, M['anod'], p=5, center=(0, 1.69, -0.012))
    kit.solidify(sh2, 0.0034, 1.0); kit.apply(sh2); kit.bevel_mod(sh2, 0.0011, 1, 40); kit.apply(sh2); add(sh2)
    rf = shell_frame(0.0, 1.762, 0.0034, (0, 1, 0))
    add(kit.rbox('receiver', (0.046, 0.034, 0.012), rf @ TM((0, 0, 0.0048)), 0.0026, 2, M['polymer']))
    add(kit.rbox('rec_mouth', (0.030, 0.014, 0.004), rf @ TM((0, -0.004, 0.0112)), 0.0010, 1, M['anod']), True)
    add(kit.rbox('rec_slot', (0.020, 0.006, 0.003), rf @ TM((0, -0.004, 0.0128)), 0.0006, 1, M['liner']), True)
    add(kit.rbox('rec_lever', (0.008, 0.020, 0.006), rf @ TM((0.019, 0.003, 0.0118)), 0.0012, 1, M['anod']), True)
    add(kit.rbox('rec_btn', (0.007, 0.007, 0.004), rf @ TM((-0.018, 0.009, 0.0118)), 0.0010, 1, M['steel']), True)
    for u, v in ((0.0, 1.785), (-0.235, 1.748), (0.235, 1.748)):
        f = shell_frame(u, v, 0.0034); add(kit.hexbolt('ssc', 0.0027, 0.0016, f @ TM((0, 0, -0.0003), (PI / 2, 0, 0)), M['steel'], washer=False), True)
    # ---- accessory rails: follow the cut-out 13 mm above the rim, from the temple round behind the ear; slotted, screwed
    rail_prof = [(-0.0105, -0.0008), (0.0105, -0.0008), (0.0105, 0.0024), (0.0078, 0.0036), (0.0078, 0.0052), (0.0098, 0.0064), (0.0092, 0.0074), (-0.0092, 0.0074), (-0.0098, 0.0064), (-0.0078, 0.0052), (-0.0078, 0.0036), (-0.0105, 0.0024)]
    RAIL = lambda th: rim_y(th) + 0.0135
    for sx in (-1, 1):
        ths = np.linspace(sx * 0.66, sx * 2.30, 17); rp, rn = [], []
        for th in ths: p, nn = shell_at(th, RAIL(th)); rp.append(p); rn.append(nn)
        nr_ = len(rp); sc = [(1.0, lerp(0.55, 1.0, sm(min(i, nr_ - 1 - i) / 2.5))) for i in range(nr_)]
        add(kit.strip('rail%d' % sx, rp, rn, rail_prof, M['polymer'], scale=sc))
        for th in np.linspace(sx * 0.80, sx * 2.16, 12):
            f = shell_frame(th, RAIL(th), 0.0073); add(kit.rbox('rslot', (0.0040, 0.0130, 0.0016), f, 0.0004, 1, M['liner']), True)
        for th in (sx * 0.86, sx * 1.48, sx * 2.10):
            f = shell_frame(th, RAIL(th), 0.0074); add(kit.hexbolt('rsc', 0.0029, 0.0012, f @ TM((0, 0, -0.0004), (PI / 2, 0, 0)), M['steel'], washer=False), True)
    # ---- counterweight pouch on the back: a padded nylon pouch on the loop, its lid, two rows of webbing, a pull tab
    def pouch_pt(u, v, out):  # u: angle round the back, v: height
        p, nn = shell_at(PI + u, v); return np.array(p) + np.array(nn) * out
    ol = []
    for k in range(28):
        a = 2 * PI * k / 28; ca, sa = math.cos(a), math.sin(a)
        e = 5.0; q = (abs(ca) ** e + abs(sa) ** e) ** (-1 / e)
        ol.append((0.46 * ca * q, 1.712 + 0.034 * sa * q))
    pb = kit.plate('pouch', ol, lambda u, v: (tuple(pouch_pt(u, v, 0.0)), tuple(shell_at(PI + u, v)[1])), 0.027, 0.0005, 5, M['cordura'])
    kit.bevel_mod(pb, 0.004, 2, 30); kit.apply(pb); add(pb)
    # its lid: a flap over the top third, a little proud of the body
    ol2 = []
    for k in range(24):
        a = 2 * PI * k / 24; ca, sa = math.cos(a), math.sin(a); q = (abs(ca) ** 5 + abs(sa) ** 5) ** (-1 / 5)
        ol2.append((0.475 * ca * q, 1.738 + 0.013 * sa * q))
    fl = kit.plate('lid', ol2, lambda u, v: (tuple(pouch_pt(u, v, 0.0262)), tuple(shell_at(PI + u, v)[1])), 0.0058, 0.0, 4, M['cordura'])
    kit.bevel_mod(fl, 0.0018, 1, 30); kit.apply(fl); add(fl)
    for v in (1.694, 1.712):  # webbing rows across the face
        pts, nrm = [], []
        for u in np.linspace(-0.43, 0.43, 9):
            p, nn = shell_at(PI + u, v); pts.append(tuple(Vector(p) + Vector(nn) * 0.0268)); nrm.append(nn)
        add(kit.strip('pweb', pts, nrm, kit.band_profile(0.0115, 0.0022, 0.4, 0.0008), M['strap']))
    tp, tn = shell_at(PI, 1.7225); tf = kit.frame_to(Vector(tp) + Vector(tn) * 0.0292, tn, (0, 1, 0))
    add(kit.rbox('pull', (0.012, 0.026, 0.0025), tf @ TM((0, -0.004, 0)), 0.0009, 1, M['rubber']), True)
    # ---- retention: an occipital pad and dial under the back edge, a four-point chin strap
    def nape_pt(u, v):  # a curved pad round the back of the skull, below the rim
        p = on_head((0, 1.66, -0.02), (math.sin(u), v, math.cos(u)), 0.0095); return p
    nap = kit.sheet('nape', lambda u, v: nape_pt(u, v), -0.60, 0.60, -0.55, -0.32, 10, 3, M['liner'], p=5, center=(0, 1.66, -0.02))
    kit.solidify(nap, 0.006, 1.0); kit.apply(nap); kit.bevel_mod(nap, 0.0018, 1, 40); kit.apply(nap); add(nap)
    dc = Vector(on_head((0, 1.66, -0.02), (0.0, -0.44, 1.0), 0.0155)); dn = (dc - Vector((0, 1.66, -0.02))).normalized()
    dm = kit.frame_y(dc, dn, (0, 1, 0))
    def knurl(t, i): return 1.0 + 0.06 * (1 if int(t / (2 * PI) * 24) % 2 else -1) * (1 if 0 < i < 3 else 0)
    add(kit.revolve('dial', [(0.0, -0.002), (0.0155, -0.002), (0.0165, 0.001), (0.0165, 0.0075), (0.015, 0.0095), (0.0, 0.010)], 24, dm, M['polymer'], wobble=knurl))
    add(kit.revolve('dialcap', [(0.0, 0.0094), (0.0085, 0.0094), (0.009, 0.0108), (0.0, 0.0112)], 12, dm, M['rubber']), True)
    # straps from the dial's harness up into the shell behind the cups
    for sx in (-1, 1):
        a = on_head((0, 1.66, -0.02), (sx * math.sin(0.55), -0.43, math.cos(0.55)), 0.0115)
        pin, _ = shell_at(sx * 2.45, rim_y(sx * 2.45) + 0.010, -SHELL_T - 0.0035)
        pts = kit.resample([Vector(a), Vector(a) * 0.5 + Vector(pin) * 0.5 + Vector((0, 0, 0.003)), Vector(pin)], 0.008)
        add(kit.strip('nstrap', pts, [(Vector(p) - Vector((0, 1.66, -0.02))).normalized() for p in pts], kit.band_profile(0.016, 0.0020, 0.4, 0.0), M['strap']), True)
    # four-point chin strap: front and back straps meet at an adjuster on the jaw below each cup; one strap under the chin
    C0 = (0.0, 1.655, -0.018)
    w_, h_ = 0.0175, 0.0021; prof = [(-w_ / 2, 0.0), (w_ / 2, 0.0), (w_ / 2, h_ * 0.6), (w_ * 0.42, h_), (-w_ * 0.42, h_), (-w_ / 2, h_ * 0.6)]
    J = {}
    for sx in (-1, 1):
        J[sx] = on_head(C0, np.array((sx * 0.070, 1.598, -0.040)) - np.array(C0), 0.0135)
        # front strap: inside the shell at the front of the cut-out, down past the front of the cup
        pin, _ = shell_at(sx * 0.70, rim_y(sx * 0.70) + 0.012, -SHELL_T - 0.0035); prim, _ = shell_at(sx * 0.70, rim_y(sx * 0.70) - 0.001, -SHELL_T - 0.0035)
        path = [Vector(pin), Vector(prim)] + [Vector(p) for p in head_path(C0, np.array(prim) + np.array((0, -0.012, 0)), J[sx], 7, 0.0112)[1:]]
        pts = kit.resample(path, 0.008); add(kit.strip('fstrap', pts, [(Vector(p) - Vector(C0)).normalized() for p in pts], prof, M['strap']), True)
        # back strap: from the nape harness forward under the cup
        a = on_head((0, 1.66, -0.02), (sx * math.sin(1.0), -0.45, math.cos(1.0)), 0.0105)
        path = [Vector(a)] + [Vector(p) for p in head_path(C0, a, J[sx], 6, 0.0112)[1:]]
        pts = kit.resample(path, 0.008); add(kit.strip('bstrap', pts, [(Vector(p) - Vector(C0)).normalized() for p in pts], prof, M['strap']), True)
        jn = (Vector(J[sx]) - Vector(C0)).normalized(); jm = kit.frame_to(Vector(J[sx]) + jn * 0.002, jn, (0, 1, 0))
        add(kit.rbox('adjuster', (0.024, 0.028, 0.0048), jm, 0.0016, 2, M['polymer']), True)
        add(kit.rbox('adj_bar', (0.020, 0.004, 0.0062), jm @ TM((0, 0.006, 0)), 0.0008, 1, M['polymer']), True)
    C1 = (0.0, 1.635, -0.045)
    way = [J[-1]] + [np.array(p) for p in ((-0.058, 1.584, -0.07), (-0.036, 1.562, -0.092), (0.0, 1.553, -0.103), (0.036, 1.562, -0.092), (0.058, 1.584, -0.07))] + [J[1]]
    chin = [Vector(J[-1])] + [Vector(on_head(C1, np.array(p) - np.array(C1), 0.0112)) for p in way[1:-1]] + [Vector(J[1])]
    chin = kit.resample(kit.bezier_path(chin, 5), 0.009)
    add(kit.strip('chinstrap', chin, [(Vector(p) - Vector(C1)).normalized() for p in chin], prof, M['strap']), True)
    cc = on_head(C1, np.array((0.0, 1.560, -0.110)) - np.array(C1), 0.0115); cn = (Vector(cc) - Vector(C1)).normalized()
    cm = kit.frame_y(Vector(cc) - cn * 0.002, cn, (0, 0, -1))
    add(kit.revolve('chincup', [(0.0, 0.0), (0.0205, 0.0), (0.0224, 0.002), (0.0222, 0.0048), (0.019, 0.0068), (0.0, 0.0073)], 20, cm, M['foam'], sx=1.3, sz=1.0), True)
    bi = len(chin) // 4; bpnt = chin[bi]; bt = (chin[bi + 1] - chin[bi - 1]).normalized(); bnn = (bpnt - Vector(C1)).normalized()
    bm_ = kit.frame_to(bpnt + bnn * 0.003, bnn, bt)
    add(kit.rbox('buckle', (0.022, 0.034, 0.0070), bm_, 0.0021, 2, M['polymer']), True)
    add(kit.rbox('buckle_tab', (0.016, 0.010, 0.0078), bm_ @ TM((0, 0.011, 0.0006)), 0.0012, 1, M['polymer']), True)
    # ---- the headset: a cup over each ear, hung from the rail on a swivel arm
    for sx in (-1, 1):
        cf = cup_frame(sx)
        # sealing cushion: a soft ring, flat against the head, rounded outside
        ring = [(0.0265, 0.0000), (0.0330, -0.0012), (0.0415, 0.0005), (0.0440, 0.0065), (0.0420, 0.0140), (0.0290, 0.0150), (0.0252, 0.0080), (0.0265, 0.0000)]
        add(kit.revolve('cushion', ring, 28, cf, M['leather'], sx=CUP_K, sz=1.0))
        # cup body: a deep oval dome, a raised rim where it meets the cushion
        body = [(0.0, 0.0145), (0.0405, 0.0145), (0.0420, 0.0190), (0.0408, 0.0235), (0.0412, 0.0275), (0.0392, 0.0360), (0.0335, 0.0435), (0.0215, 0.0488), (0.0, 0.0505)]
        add(kit.revolve('cup', body, 28, cf, M['cup'], sx=CUP_K, sz=1.0))
        # a raised oval panel on the outside (the grip), with ribs
        add(kit.revolve('cuppanel', [(0.0, 0.0490), (0.0215, 0.0490), (0.0225, 0.0505), (0.0210, 0.0530), (0.0, 0.0536)], 24, cf @ TM((0.003, 0, 0)), M['polymer'], sx=1.3, sz=1.0), True)
        for k in range(5):
            add(kit.rbox('rib', (0.0022, 0.0028, 0.030), cf @ TM((-0.018 + k * 0.0085, 0.0538, 0.0)), 0.0007, 1, M['polymer']), True)
        # buttons on top of the cup (volume) and a battery housing below
        for k, a in enumerate((-0.35, 0.25)):
            p = cup_pt(sx, a, 0.0395, 0.034); n_ = (p - cup_pt(sx, a, 0.0, 0.034)).normalized()
            add(kit.cylinder('btn', 0.0042, 0.0048, 10, kit.frame_y(p + n_ * 0.0012, n_), 0.0008, 1, M['rubber']), True)
        bp = cup_pt(sx, PI * 0.98, 0.036, 0.030); bn = (bp - cup_pt(sx, PI * 0.98, 0.0, 0.030)).normalized()
        add(kit.cylinder('batt', 0.0085, 0.024, 14, kit.frame_y(bp + bn * 0.004, (cf.to_3x3() @ Vector((0, 0, 1))).normalized(), bn), 0.0012, 1, M['cup']))
        add(kit.cylinder('battcap', 0.0088, 0.004, 14, kit.frame_y(bp + bn * 0.004 + (cf.to_3x3() @ Vector((0, 0, 1))).normalized() * 0.013, (cf.to_3x3() @ Vector((0, 0, 1))).normalized(), bn), 0.0008, 1, M['polymer']), True)
        # the swivel arm: a flat bar from a clamp on the rail down to a pivot on top of the cup
        thA = sx * 1.50; ra, rn = shell_at(thA, RAIL(thA), 0.0045)
        top = cup_pt(sx, 0.0, 0.0455, 0.030); topn = (cup_pt(sx, 0.0, 0.05, 0.030) - cup_pt(sx, 0.0, 0.0, 0.030)).normalized()
        clamp_m = kit.frame_to(Vector(ra), Vector(rn), (0, 0, -1))
        add(kit.rbox('clamp', (0.024, 0.030, 0.012), clamp_m @ TM((0, 0, 0.0035)), 0.0022, 2, M['polymer']))
        add(kit.cylinder('clampknob', 0.0058, 0.006, 14, clamp_m @ TM((0, 0, 0.0115), (PI / 2, 0, 0)), 0.0010, 1, M['polymer']), True)
        a0 = Vector(ra) + Vector(rn) * 0.009 + Vector((0, -0.010, 0)); a1 = top + topn * 0.006
        arm_pts = kit.bezier(a0, a0 + Vector((sx * 0.012, -0.012, 0)), a1 + Vector((sx * 0.004, 0.012, 0)), a1, 8)
        add(kit.strip('arm', arm_pts, [Vector((sx, 0.0, 0.0))] * len(arm_pts), kit.band_profile(0.013, 0.0042, 0.5, 0.0021), M['polymer']))
        pm = kit.frame_y(a1, (cf.to_3x3() @ Vector((0, 0, 1))).normalized(), topn)
        add(kit.cylinder('pivot', 0.0068, 0.016, 14, pm, 0.0012, 1, M['polymer']))
        add(kit.cylinder('pivotpin', 0.0030, 0.019, 8, pm, 0.0006, 1, M['steel']), True)
        # a cable from each cup's back edge up under the shell (the left one carries the push-to-talk lead)
        c0 = cup_pt(sx, PI * 0.62, 0.040, 0.026); c1v, _ = shell_at(sx * 2.15, rim_y(sx * 2.15) + 0.004, -SHELL_T - 0.002)
        cpts = kit.bezier(c0, c0 + Vector((0, -0.004, 0.012)), Vector(c1v) + Vector((sx * 0.004, -0.014, 0.006)), Vector(c1v), 9)
        add(kit.sweep('cable', cpts, 0.0026, 7, M['rubber']), True)
    # ---- boom microphone from the left cup to the corner of the mouth (left off under a gas mask)
    sx = -1; cf = cup_frame(sx)
    mb = cup_pt(sx, PI * 0.50, 0.0405, 0.026); mbn = (mb - cup_pt(sx, PI * 0.5, 0.0, 0.026)).normalized()
    add(kit.cylinder('micbase', 0.0072, 0.012, 14, kit.frame_y(mb + mbn * 0.003, mbn, (0, 1, 0)), 0.0012, 1, M['polymer']), True, opt=True)
    m0 = mb + mbn * 0.009
    tip = Vector(on_head((0, 1.635, -0.03), (-0.30, -0.08, -1.0), 0.019))  # the windscreen sits off the corner of the mouth
    mid1 = Vector(on_head((0, 1.635, -0.03), (-0.85, -0.12, -0.80), 0.016)); mid2 = Vector(on_head((0, 1.635, -0.03), (-0.60, -0.12, -1.0), 0.016))
    boom = kit.bezier_path([m0, m0 + mbn * 0.012 + Vector((0, -0.006, -0.008)), mid1, mid2, tip], 5)
    boom = kit.resample(boom, 0.006)
    add(kit.sweep('boom', boom[:-1], 0.0023, 6, M['rubber']), True, opt=True)
    td = (boom[-1] - boom[-3]).normalized()
    add(kit.revolve('windscreen', [(0.0, -0.012), (0.0052, -0.0112), (0.0074, -0.0080), (0.0082, -0.002), (0.0080, 0.004), (0.0068, 0.0092), (0.0040, 0.0122), (0.0, 0.0130)], 16, kit.frame_y(tip + td * 0.004, td), M['foam']), True, opt=True)
    return P

def check(objs, tag='lod0', hl=0):
    hd = [('head%d' % t, kit.game_part('head%d' % t, hl)[0]) for t in range(6)]
    worst = 1e9
    for nm, d, p, hp in kit.clearance(objs, hd, below=1.545, with_hit=True):
        log('clearance %s / %s: %.1f mm at %s (hit %s)' % (tag, nm, d * 1000, p, hp)); worst = min(worst, d)
    return worst

def face_attr(ob, key):
    a = ob.data.attributes.get(key); vals = [0] * len(ob.data.polygons)
    if a: a.data.foreach_get('value', vals)
    return vals

# ================================================================== build
def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0)
    kit.reset()
    M = mats()
    parts = build(M)
    for o in parts: kit.apply(o)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts[:30]), '... total', sum(t for t, _ in counts))
    e = 0.0005; p = top_pt(0.0, 0.050, 0.0021)
    nrm = Vector(np.cross(top_pt(e, 0.050, 0.0021) - top_pt(-e, 0.050, 0.0021), top_pt(0.0, 0.050 + e, 0.0021) - top_pt(0.0, 0.050 - e, 0.0021))).normalized()
    if nrm.y < 0: nrm = -nrm
    log('ANCHOR crownBack p=[%.4f, %.4f, %.4f] n=[%.3f, %.3f, %.3f]' % (*p, *nrm))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo)
    log('lod0 tris', kit.tris(lo))
    if FAST:
        check([lo]); fast_preview(H); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'paint': 1.0, 'loop': 0.9, 'polymer': 1.0, 'cup': 1.1, 'anod': 1.2, 'liner': 0.35, 'strap': 0.8, 'rubber': 0.7, 'leather': 0.9, 'cordura': 1.0, 'foam': 0.8, 'steel': 0.9})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, colorways={'extro': lambda: kit.set_nation('extro')}, clean_tagged=True)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',))
    # material 0: the helmet; material 1: the boom microphone (same textures), which the game leaves off under a gas mask
    mat = kit.gltf_material(NAME, files); optm = mat.copy(); optm.name = NAME + '_opt'
    lo.data.materials.clear(); lo.data.materials.append(mat); lo.data.materials.append(optm)
    opt = face_attr(lo, 'opt'); lo.data.polygons.foreach_set('material_index', [1 if v else 0 for v in opt])
    l1 = kit.decimate(lo, ratio=0.33, name=NAME + '_lod1')
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=1050, name=NAME + '_lod2'); kit.remove(l2c)
    # the far head is coarse: give the far helmet 2 % more room round the head's centre (a few millimetres, unseen at that distance)
    c = kit.B((0, 1.69, -0.012))
    for v in l2.data.vertices: v.co = c + (v.co - c) * 1.02
    for o in (l1, l2): kit.sharp_by_angle(o, 55)
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        for key in ('opt',):
            a = o.data.attributes.get(key)
            if a: o.data.attributes.remove(a)
        o.name = NAME + '_lod%d' % k; o.data.name = o.name; lods.append(o)
        log('lod%d: %d triangles (%d of them the microphone)' % (k, kit.tris(o), sum(1 for t in o.data.loop_triangles if o.data.polygons[t.polygon_index].material_index == 1)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: kit.skin(o, rig, {'head': 1.0})
    check([lods[0]], 'lod0', 0); check([lods[2]], 'lod2', 2)
    kit.export_glb(OUT, lods, rig)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J.get('materials', [])], 'images:', [i.get('mimeType') for i in J.get('images', [])])
    preview(H)

V = [('front', (0, 1.70, -0.85), (0, 1.67, -0.02), 50), ('side', (-0.85, 1.70, -0.01), (0, 1.67, -0.01), 50), ('back', (0, 1.72, 0.85), (0, 1.67, 0), 50),
     ('threequarter', (-0.55, 1.82, -0.66), (0, 1.66, -0.02), 50), ('below', (0.3, 1.36, -0.7), (0, 1.62, -0.02), 50), ('rside', (0.85, 1.72, 0.1), (0, 1.67, -0.01), 50)]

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
