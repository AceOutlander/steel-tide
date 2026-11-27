# The Heavy Ballistic helmet (Elite): a heavy armoured helmet with a thick composite shell, a full-face armoured visor
# (thick tinted glass in a bolted metal frame, hinged at two side hubs), a jaw / mandible guard with a breathing vent, a
# segmented neck protector, a brow plate, a crown rib, side rails and a visor-defog fan housing. Fictional design: no
# markings of any real maker.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\heavy_helmet.py [-- --preview <folder>] [--fast]
# Writes assets/cosmetics/heavy_helmet.glb (meshes heavy_helmet_lod0 / _lod1 / _lod2; material 0 = everything but the
# glass, baked; material 1 = the visor glass) and heavy_helmet_extro.webp (the Extro colourway's base colour; the .glb
# carries Aethia's). Skinned 100% to the head bone. --fast renders shape previews with the procedural materials and
# writes nothing to the repo.
#
# Modelled in game space round the real heads (all six, measured from assets/people): crown 1.802, forehead z -0.123 at
# y 1.71, nose tip z -0.140 at y 1.64, chin z -0.116 at y 1.57, ears out to x 0.093, back of the head z 0.095.
import sys, os, math, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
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
CEQ = (0.0, 1.705, -0.010)                    # centre of the dome's widest ring
RX, RZF, RZB, RY = 0.140, 0.168, 0.147, 0.138  # half width, front and back depth there, dome height above it
NXZ, NY = 2.3, 2.4
T_EQ = 0.56
RIM_R = (0.133, 0.152, 0.131)                  # bottom rim radii: side, front, back
SHELL_T = 0.014                                # composite shell thickness
# the visor: a gently curved, slightly forward-tilted face shield. Its outer surface is z = land_z(x, y)
VY0, VA, VB, VK, VT, VZC = 1.678, 0.150, 0.177, 3.2, math.tan(math.radians(7)), -0.001
WIN_C, WIN_HW, WIN_HH, WIN_R, WIN_TAPER = (0.0, 1.678), 0.098, 0.073, 0.025, 0.17
FRAME_IN, FRAME_OUT = 0.004, 0.016
LAND_SOFT = 0.024
HUB_Y = 1.676

def rim_y(th):
    a = abs(wrapa(th)) / PI
    return lerp(1.590, 1.581, sm(a / 0.5)) if a < 0.5 else lerp(1.581, 1.617, sm((a - 0.5) / 0.5))

def sel(rx, rzf, rzb, th, n):
    s, c = abs(math.sin(th)), abs(math.cos(th)); rz = rzf if math.cos(th) > 0 else rzb
    return ((s / rx) ** n + (c / rz) ** n) ** (-1 / n) if s + c > 0 else rx

def land_z(x, y):
    q = max(0.03, 1 - (x / VA) ** 2); return VZC + (y - VY0) * VT - VB * math.sqrt(q) * (1 - VK * (y - VY0) ** 2)

land = kit.surface_sampler(lambda x, y: (x, y, land_z(x, y)), center=(0, 1.69, -0.01))

def rrect(hw, hh, r, n=56, c=WIN_C, taper=WIN_TAPER):
    """The window's rounded outline grown or shrunk (hw, hh, r), as n points with the same layout for every size (m
    points on each corner arc, then the straight side up to the next arc; side counts from the window's own shape), so
    the k-th points of two such outlines face each other: the frame between them has no twisted faces. Narrower at the
    bottom by `taper` (relative to the window's half height, the same for every size)."""
    m = max(3, n // 8); rest = n - 4 * m; sh, sv = WIN_HW - WIN_R, WIN_HH - WIN_R
    nh = max(1, round(rest * sh / (2 * (sh + sv)))); nv = max(1, rest // 2 - nh)
    C = [(hw - r, hh - r), (-(hw - r), hh - r), (-(hw - r), -(hh - r)), (hw - r, -(hh - r))]
    pts = []
    for k in range(4):
        cx, cy = C[k]
        for i in range(m): a = k * PI / 2 + PI / 2 * i / m; pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        a = (k + 1) * PI / 2; p0 = (cx + r * math.cos(a), cy + r * math.sin(a)); nx, ny = C[(k + 1) % 4]; p1 = (nx + r * math.cos(a), ny + r * math.sin(a))
        ns = nh if k % 2 == 0 else nv
        for i in range(ns): t = i / ns; pts.append((lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t)))
    return [(c[0] + x * (1 + taper * max(-1.3, min(1.3, y / WIN_HH))), c[1] + y) for x, y in pts]

def rrect_even(hw, hh, r, n):
    """The same outline with its n points spaced evenly along it (for rows of bolts)."""
    fine = rrect(hw, hh, r, 400); fine = fine + [fine[0]]; L = [0.0]
    for i in range(1, len(fine)): L.append(L[-1] + math.dist(fine[i], fine[i - 1]))
    out = []
    for k in range(n):
        t = L[-1] * k / n; i = max(1, int(np.searchsorted(L, t))); f = (t - L[i - 1]) / max(1e-9, L[i] - L[i - 1])
        out.append((lerp(fine[i - 1][0], fine[i][0], f), lerp(fine[i - 1][1], fine[i][1], f)))
    return out

def rrect_sdf(x, y, hw, hh, r, c=WIN_C, taper=WIN_TAPER):
    yy = y - c[1]; xx = (x - c[0]) / (1 + taper * max(-1.3, min(1.3, yy / WIN_HH)))
    qx, qy = abs(xx) - (hw - r), abs(yy) - (hh - r)
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r

def shell_point(th, t, landed=True):
    """The outer shell: th round the head (0 = front, + = the wearer's right), t from the crown (0) to the rim (1)."""
    if t <= T_EQ:
        ph = (t / T_EQ) * PI / 2; k = math.sin(ph) ** (2 / NY) if ph > 0 else 0.0; h = math.cos(ph) ** (2 / NY)
        r = sel(RX, RZF, RZB, th, NXZ) * k; y = CEQ[1] + RY * h
    else:
        s = (t - T_EQ) / (1 - T_EQ); Re = sel(RX, RZF, RZB, th, NXZ); Rr = sel(*RIM_R, th, 2.2)
        r = Rr + (Re - Rr) * (1 - s * s); y = CEQ[1] - (CEQ[1] - rim_y(th)) * s  # the skirt hangs nearly straight, tucking in a little
    x = r * math.sin(th); z = CEQ[2] - r * math.cos(th)
    if landed and math.cos(th) > 0.05:  # round the visor the shell becomes the visor's seat
        d = rrect_sdf(x, y, WIN_HW + FRAME_OUT + 0.006, WIN_HH + FRAME_OUT + 0.006, WIN_R + FRAME_OUT)
        w = (1 - sm(d / LAND_SOFT)) * sm((math.cos(th) - 0.05) / 0.35) * sm((y - 1.600) / 0.042)
        z = lerp(z, land_z(x, y), w)
    return np.array([x, y, z])

def t_at(th, y):
    lo, hi = 0.0, 1.0
    if y <= shell_point(th, 1.0)[1]: return 1.0
    for _ in range(36):
        m = (lo + hi) / 2
        if shell_point(th, m)[1] > y: lo = m
        else: hi = m
    return (lo + hi) / 2

def shell_at(th, y, out=0.0):
    """Point and outward normal of the shell at angle th, height y (clamped to the rim)."""
    t = t_at(th, y); e = 1e-4; p = shell_point(th, t)
    du = shell_point(th + e, t) - shell_point(th - e, t); dv = shell_point(th, min(1, t + e)) - shell_point(th, max(0, t - e))
    n = Vector(np.cross(dv, du)).normalized()
    if n.dot(Vector(p) - Vector((0, 1.69, -0.01))) < 0: n = -n
    return tuple(Vector(p) + n * out), tuple(n)

def shell_frame(th, y, out=0.0, up=(0, 1, 0)):
    p, n = shell_at(th, y, out); return kit.frame_to(p, n, up)

def shell_r(th, y):
    """Horizontal distance of the shell's outer surface from the dome's axis (for parts that must lie outside it)."""
    if y < rim_y(th): return 0.0
    p, _ = shell_at(th, y); return math.hypot(p[0], p[2] - CEQ[2])

def at(M, x, y, z=0.0): return M @ Vector((x, y, z))

def param_rrect(u0, u1, v0, v1, ru, rv, n=40, su=0.13):
    """A rounded rectangle in a 2D parameter space (corner radii ru, rv in each axis), as a closed list of n (u, v) points
    spaced evenly along its edge (su: metres per unit of u, so the spacing is even on the part). The plate between two
    points is a straight edge, so long sides need their points."""
    cu, cv, hu, hv = (u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2, (v1 - v0) / 2; fine = []
    for k in range(4):
        sx = 1 if k in (0, 3) else -1; sy = 1 if k in (0, 1) else -1
        for i in range(17):
            a = k * PI / 2 + PI / 2 * i / 16; fine.append((cu + sx * (hu - ru) + ru * math.cos(a), cv + sy * (hv - rv) + rv * math.sin(a)))
    fine.append(fine[0]); L = [0.0]
    for i in range(1, len(fine)): L.append(L[-1] + math.hypot((fine[i][0] - fine[i - 1][0]) * su, fine[i][1] - fine[i - 1][1]))
    out = []
    for k in range(n):
        t = L[-1] * k / n; i = max(1, int(np.searchsorted(L, t))); f = (t - L[i - 1]) / max(1e-12, L[i] - L[i - 1])
        out.append((lerp(fine[i - 1][0], fine[i][0], f), lerp(fine[i - 1][1], fine[i][1], f)))
    return out

# ================================================================== materials (procedural; baked onto one texture set)
def mats():
    M = {}
    def paint(n):
        o = n.coord(); nat = kit.nation_value(n)
        base_a = n.mix(n.noise(7, 3, 0.5), kit.srgb(0x46505c), kit.srgb(0x525d6a))
        base_e = n.mix(n.noise(7, 3, 0.5), kit.srgb(0x262e2a), kit.srgb(0x313a34))
        base = n.mix(nat, base_a, base_e)
        mottle = n.ramp(n.noise(22, 4, 0.6), 0.88, 1.08, 0.3, 0.7)  # uneven spray and fading
        base = n.mix(1.0, base, mottle, 'RGBA', 'MULTIPLY')
        grime = n.math('SUBTRACT', 1.0, n.ao(0.03, False, 16)); grime = n.math('MULTIPLY', grime, n.ramp(n.noise(26, 4, 0.6), 0.55, 1.15, 0.3, 0.7))
        col = n.mix(n.math('MINIMUM', grime, 0.8), base, (0.035, 0.033, 0.03))
        # worn edges: the paint rubbed through to the grey composite on every corner and rim, in broken patches
        edge = n.ramp(n.ao(0.005, True, 8), 1.0, 0.0, 0.25, 0.8)
        chips = n.ramp(n.noise(95, 4, 0.65), 0.0, 1.0, 0.53, 0.64)
        wear = n.math('MULTIPLY', n.math('MULTIPLY', edge, chips), n.ramp(n.ao(0.012, False, 12), 0.0, 1.0, 0.6, 0.92))  # no wear where parts meet
        scr = n.ramp(n.noise(70, 2, 0.4, n.vmath('MULTIPLY', o, (1.0, 7.0, 1.0)), distortion=1.8), 0.0, 1.0, 0.71, 0.75)
        wear = n.math('MAXIMUM', n.math('MULTIPLY', wear, 0.8), n.math('MULTIPLY', scr, 0.35))
        col = n.mix(wear, col, kit.srgb(0x606366))
        rough = n.math('ADD', n.math('ADD', 0.6, n.math('MULTIPLY', n.noise(40, 3), 0.1)), n.math('MULTIPLY', grime, 0.25))
        rough = n.math('SUBTRACT', rough, n.math('MULTIPLY', wear, 0.18))
        peel = n.noise(650, 2, 0.5)  # the textured armour coating
        h = n.math('ADD', n.math('MULTIPLY', peel, 0.22), n.math('MULTIPLY', n.noise(160, 3, 0.6), 0.08))
        h = n.math('SUBTRACT', h, n.math('MULTIPLY', scr, 0.3)); h = n.math('SUBTRACT', h, n.math('MULTIPLY', wear, 0.12))
        return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, 0.55, 0.0008))
    M['paint'] = kit.material('paint', paint)
    def gunmetal(n):  # the visor frame, arms and hubs: dark coated steel with bright worn edges
        o = n.coord(); edge = n.ramp(n.ao(0.004, True, 8), 1.0, 0.0, 0.3, 0.8); edge = n.math('MULTIPLY', edge, n.ramp(n.noise(80, 3, 0.6), 0, 1, 0.48, 0.62))
        edge = n.math('MULTIPLY', edge, n.ramp(n.ao(0.008, False, 12), 0.0, 1.0, 0.6, 0.92))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 12))
        col = n.mix(edge, n.mix(n.noise(18, 3), (0.034, 0.036, 0.039), (0.05, 0.052, 0.056)), (0.2, 0.205, 0.21))
        col = n.mix(n.math('MULTIPLY', dirt, 0.8), col, (0.02, 0.02, 0.02))
        scr = n.ramp(n.noise(110, 2, 0.4, n.vmath('MULTIPLY', o, (1, 10, 1)), distortion=2.0), 0, 1, 0.66, 0.7)
        rough = n.math('ADD', n.math('ADD', 0.42, n.math('MULTIPLY', edge, -0.2)), n.math('ADD', n.math('MULTIPLY', scr, 0.12), n.math('MULTIPLY', dirt, 0.25)))
        return dict(color=col, rough=rough, metal=n.ramp(edge, 0.55, 1.0, 0.0, 1.0), normal=n.bump(n.math('ADD', n.math('MULTIPLY', n.noise(900, 1, 0.3), 0.2), n.math('MULTIPLY', scr, 0.25)), 0.3, 0.0004))
    M['gunmetal'] = kit.material('gunmetal', gunmetal)
    def steel(n):  # bolts and rivets
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8)); f = n.noise(60, 3)
        col = n.mix(n.math('MULTIPLY', dirt, 1.2), n.mix(f, (0.3, 0.3, 0.31), (0.42, 0.42, 0.43)), (0.06, 0.055, 0.05))
        return dict(color=col, rough=n.math('ADD', 0.32, n.math('MULTIPLY', dirt, 0.4)), metal=0.95, normal=None)
    M['steel'] = kit.material('steel', steel)
    def rubber(n):
        f = n.noise(400, 5, 0.6); dust = n.math('SUBTRACT', 1.0, n.ao(0.015, False, 12))
        col = n.mix(n.math('MULTIPLY', dust, 0.7), n.mix(f, (0.016, 0.016, 0.017), (0.028, 0.028, 0.029)), (0.09, 0.088, 0.082))
        return dict(color=col, rough=n.math('ADD', 0.66, n.math('MULTIPLY', f, 0.18)), metal=0.0, normal=n.bump(n.noise(1400, 2, 0.5), 0.35, 0.0004))
    M['rubber'] = kit.material('rubber', rubber)
    def liner(n):
        f = n.noise(260, 6, 0.7)
        return dict(color=n.mix(f, (0.017, 0.018, 0.019), (0.03, 0.031, 0.033)), rough=0.94, metal=0.0, normal=n.bump(n.voronoi(300, out='Distance'), 0.4, 0.001))
    M['liner'] = kit.material('liner', liner)
    def grille(n):  # black powder-coated vent grilles and rail slots
        f = n.noise(300, 3)
        return dict(color=n.mix(f, (0.012, 0.012, 0.013), (0.02, 0.02, 0.021)), rough=0.55, metal=0.3, normal=n.bump(n.noise(1200, 1), 0.2, 0.0003))
    M['grille'] = kit.material('grille', grille)
    def lens(n):  # the brow lamps' lenses: frosted glass over the LEDs
        f = n.voronoi(2600)
        return dict(color=n.mix(f, (0.62, 0.66, 0.7), (0.8, 0.83, 0.86)), rough=0.12, metal=0.0, normal=n.bump(f, 0.25, 0.0002))
    M['lens'] = kit.material('lens', lens)
    return M

# ================================================================== the parts
def knurl(t, i): return 1.0 + 0.05 * (1 if int(t / (2 * PI) * 30) % 2 else -1) * (1 if 0 < i < 3 else 0)

def build(M):
    P = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        P.append(o); return o
    # ---- the shell: grid denser toward the front, thick composite, the face opening cut out, rounded edges
    nc, nr = 40, 21
    thmap = lambda u: PI * u * (0.55 + 0.45 * u * u)
    G = np.zeros((nr, nc, 3))
    for i in range(nr):
        t = i / (nr - 1)
        for j in range(nc): G[i, j] = shell_point(thmap(-1 + 2 * j / nc), t)
    sh = kit.from_grid('shell', G, True, False, False, M['paint'], center=(0, 1.69, -0.01)); sh.data.materials.append(M['liner'])
    s = kit.solidify(sh, SHELL_T, -1.0); s.material_offset = 1; s.material_offset_rim = 0
    kit.apply(sh)
    # the opening: the window's top half, then straight down through the rim (the mandible closes the lower face)
    win2 = rrect(WIN_HW + 0.002, WIN_HH + 0.002, WIN_R + 0.002, 64)
    ylo = WIN_C[1] - (WIN_HH + 0.002 - WIN_R - 0.002)  # where the window's sides end and its bottom corners begin
    top = [p for p in win2 if p[1] >= ylo - 1e-6]
    top.sort(key=lambda p: math.atan2(p[1] - ylo + 0.03, p[0]))  # right side -> top -> left side
    xr = max(p[0] for p in top if p[1] < ylo + 0.004); xl = min(p[0] for p in top if p[1] < ylo + 0.004)
    # the cut runs straight down from there, well inside the frame, so its wall hides behind the frame and the mandible
    uo = [(xr, 1.50)] + top + [(xl, 1.50)]
    cut = kit.plate('cut', uo, land, 0.06, -0.06, 2); kit.boolean(sh, cut); kit.apply(sh); kit.remove(cut)
    kit.bevel_mod(sh, 0.0032, 2, 55); kit.apply(sh); kit.sharp_by_angle(sh, 50); add(sh)
    # rubber edge trim round the rim (sides and back; the mandible covers its ends)
    tp = []
    for th in np.linspace(0.62, 2 * PI - 0.62, 36):
        p = shell_point(th, 1.0); q = shell_point(th, 0.985); d = Vector(q) - Vector(p)  # up the wall
        nn = Vector((math.sin(th), 0, -math.cos(th)))
        tp.append(Vector(p) - nn * (SHELL_T * 0.5) + d.normalized() * 0.001)
    add(kit.sweep('trim', tp, 0.0092, 7, M['rubber'], caps=True))
    # ---- visor frame: a thick machined band round the glass, its bolts
    inner = rrect(WIN_HW - FRAME_IN, WIN_HH - FRAME_IN, WIN_R - FRAME_IN, 52); outer = rrect(WIN_HW + FRAME_OUT, WIN_HH + FRAME_OUT, WIN_R + FRAME_OUT, 52)
    prof = [(inner, -0.002), (inner, 0.0080), (outer, 0.0104), (outer, 0.0016), (outer, -0.003)]
    FP = np.zeros((len(prof) + 1, 52, 3))
    for k, (ol, off) in enumerate(prof + [prof[0]]):
        for j, (x, y) in enumerate(ol):
            p, nn = land(x, y); FP[k, j] = np.array(p) + np.array(nn) * off
    fr = kit.from_grid('frame', FP, True, False, False, M['gunmetal']); kit.bevel_mod(fr, 0.0016, 1, 30); kit.apply(fr); add(fr)
    mid = rrect_even(WIN_HW + (FRAME_OUT - FRAME_IN) / 2 + 0.0007, WIN_HH + (FRAME_OUT - FRAME_IN) / 2 + 0.0007, WIN_R + 0.005, 14)
    for k, (x, y) in enumerate(mid):
        p, nn = land(x, y); add(kit.hexbolt('vb%d' % k, 0.0042, 0.0026, kit.frame_y(Vector(p) + Vector(nn) * 0.0095, nn, (0, 1, 0)), M['steel'], washer=False), True)
    # visor latches on the frame's two lower corners: they lock the visor down onto the mandible
    for sx in (-1, 1):
        r_ = WIN_R + FRAME_OUT - 0.005; cx = sx * (WIN_HW + FRAME_OUT - (WIN_R + FRAME_OUT)); cy = -(WIN_HH + FRAME_OUT - (WIN_R + FRAME_OUT))
        lx, ly = cx + sx * r_ * math.cos(PI / 4), cy - r_ * math.sin(PI / 4); lx *= 1 + WIN_TAPER * ly / WIN_HH
        p, nn = land(WIN_C[0] + lx, WIN_C[1] + ly); lfm = kit.frame_to(Vector(p) + Vector(nn) * 0.0075, nn, (0, 1, 0))
        add(kit.rbox('latch%d' % sx, (0.030, 0.019, 0.011), lfm @ TM((0, 0, 0), (0, 0, sx * PI / 4)), 0.0028, 2, M['gunmetal']))
        add(kit.rbox('latch_lever%d' % sx, (0.020, 0.006, 0.004), lfm @ TM((0, -0.002, 0.0062), (0, 0, sx * PI / 4)), 0.0012, 1, M['steel']), True)
    # ---- hinge hubs on both sides (they carry the visor arms), with a bolt ring and a knurled lock knob
    for sx in (-1, 1):
        hf = shell_frame(sx * PI / 2, HUB_Y)
        hm = kit.frame_y(hf.translation, hf.to_3x3() @ Vector((0, 0, 1)), (0, 1, 0))
        add(kit.revolve('hub%d' % sx, [(0.0, -0.003), (0.034, -0.003), (0.0352, 0.001), (0.0352, 0.0085), (0.033, 0.0125), (0.019, 0.0138), (0.0, 0.0138)], 28, hm, M['gunmetal']))
        for k in range(6):
            a = 2 * PI * k / 6 + PI / 6; add(kit.hexbolt('hb', 0.0034, 0.0022, hm @ TM((0.0255 * math.cos(a), 0.0115, 0.0255 * math.sin(a)), (0, -a, 0)), M['steel'], washer=False), True)
        add(kit.revolve('knob%d' % sx, [(0.0, 0.013), (0.0135, 0.013), (0.0145, 0.0155), (0.0145, 0.0235), (0.0132, 0.026), (0.006, 0.0268), (0.0, 0.027)], 20, hm, M['gunmetal'], wobble=knurl))
        add(kit.revolve('knobcap%d' % sx, [(0.0, 0.0266), (0.0055, 0.0266), (0.0058, 0.0285), (0.0, 0.029)], 16, hm, M['steel']), True)
        # visor arm: from the frame's side along the shell to the hub
        xo = sx * (WIN_HW * (1 + 0.0) + FRAME_OUT - 0.004); p0, _ = land(xo, HUB_Y); th0 = math.atan2(p0[0], -(p0[2] - CEQ[2]))
        ths = np.linspace(th0, sx * PI / 2, 12); pts, nrm = [], []
        for th in ths:
            p, nn = shell_at(th, HUB_Y + 0.004 * math.cos(th * 2)); pts.append(p); nrm.append(nn)
        pts[0] = tuple(Vector(p0) + Vector(land(xo, HUB_Y)[1]) * 0.002)
        add(kit.strip('arm%d' % sx, pts, nrm, kit.band_profile(0.026, 0.0075, 0.45, 0.002), M['gunmetal']))
        # side rail above the hub: a short accessory rail with slots
        rf = shell_frame(sx * 1.62, 1.752)
        add(kit.rbox('rail%d' % sx, (0.084, 0.019, 0.009), rf @ TM((0, 0, 0.003)), 0.0022, 2, M['grille']))
        for k in range(5): add(kit.rbox('slot', (0.0055, 0.021, 0.0035), rf @ TM((-0.03 + k * 0.015, 0, 0.0078)), 0.0008, 1, M['gunmetal']), True)
    # ---- mandible: a separate armoured jaw guard, thick at the chin, thinner where it laps over the shell sides
    TH_M = 1.70
    def mtop(th): a = abs(th); return lerp(1.597, 1.630, sm((a - 0.3) / 0.6)) + 0.026 * sm((a - 1.0) / 0.45)
    def mbot(th): a = abs(th); return lerp(1.543, 1.579, sm((a - 0.75) / 0.6))
    def mthk(th): return lerp(0.012, 0.0065, sm((abs(th) - 0.7) / 0.6))
    def mr(th, y):
        mf = lerp(0.155, 0.171, sm((y - 1.543) / 0.032)) - 0.004 * sm((y - 1.585) / 0.014)
        r = sel(0.147, mf, mf, th, 3.0)
        r += 0.0065 * math.exp(-(th / 0.15) ** 2) * sm((1.596 - y) / 0.03)  # a ridge down the chin
        rs = shell_r(th, y)
        return max(r, rs + mthk(th) + 0.0015) if rs > 0 else r
    nth, ny = 32, 6
    ths = [TH_M * (-1 + 2 * j / (nth - 1)) for j in range(nth)]
    MP = np.zeros((nth, 2 * ny + 2, 3))
    for j, th in enumerate(ths):
        y0, y1, tk = mbot(th), mtop(th), mthk(th); loop = []
        ys = [lerp(y0, y1, sm(i / (ny - 1)) * 0.5 + 0.5 * i / (ny - 1)) for i in range(ny)]
        for y in ys: r = mr(th, y); loop.append((r * math.sin(th), y, CEQ[2] - r * math.cos(th)))
        rt = mr(th, y1) - tk * 0.5; loop.append((rt * math.sin(th), y1 + 0.0035, CEQ[2] - rt * math.cos(th)))  # rounded top lip
        for y in reversed(ys): r = mr(th, y) - tk; loop.append((r * math.sin(th), y, CEQ[2] - r * math.cos(th)))
        rb = mr(th, y0) - tk * 0.5; loop.append((rb * math.sin(th), y0 - 0.004, CEQ[2] - rb * math.cos(th)))  # rounded bottom lip
        MP[j] = loop
    md = kit.from_grid('mandible', MP, True, True, True, M['paint'])  # rows run round the jaw, each a closed cross-section; the ends are capped
    kit.bevel_mod(md, 0.0024, 1, 40); kit.apply(md); kit.sharp_by_angle(md, 50); add(md)
    # breathing vent on the chin: a raised housing with slats
    def mframe(th, y, out=0.0):
        r = mr(th, y); e = 1e-3
        p = Vector((r * math.sin(th), y, CEQ[2] - r * math.cos(th)))
        ra = mr(th + e, y); pa = Vector((ra * math.sin(th + e), y, CEQ[2] - ra * math.cos(th + e)))
        rb = mr(th, y + e); pb = Vector((rb * math.sin(th), y + e, CEQ[2] - rb * math.cos(th)))
        nn = (pb - p).cross(pa - p).normalized()
        if nn.dot(p - Vector((0, 1.6, -0.01))) < 0: nn = -nn
        return kit.frame_to(p + nn * out, nn, (0, 1, 0))
    for sx in (-1, 1):  # a vent each side of the chin ridge, and the screws that hold the mandible to the shell
        vf = mframe(sx * 0.29, 1.568)
        add(kit.rbox('vent', (0.040, 0.032, 0.011), vf @ TM((0, 0, 0.002)), 0.004, 3, M['grille']))
        for k in range(4): add(kit.rbox('vslat', (0.033, 0.0034, 0.0042), vf @ TM((0, -0.0105 + k * 0.007, 0.0085), (0.4, 0, 0)), 0.0008, 1, M['gunmetal']), True)
        for th, y in ((1.42, 1.612), (1.30, 1.590)):
            add(kit.hexbolt('mb', 0.0038, 0.0024, mframe(sx * th, y) @ TM((0, 0, -0.0005), (PI / 2, 0, 0)), M['steel']), True)
    # ---- neck protector: two overlapping lames hanging from the back of the shell, flaring out
    # each lame starts tucked inside the one above (the first inside the shell's rim) and flares out below it
    def lame_r(k, th, y):
        Rr = sel(*RIM_R, th, 2.2); ry = rim_y(th) - 0.003
        soft = lambda x, w=0.005: w * math.log1p(math.exp(x / w))  # a rounded max(0, x): the plate bends, it does not kink
        r0 = lambda y: Rr - SHELL_T - 0.010 + 0.08 * (1.630 - y) + 0.6 * soft(ry - y)
        return r0(y) if k == 0 else r0(1.597) - 0.0075 + 0.75 * soft(1.597 - y, 0.008)
    for k, (ytop, ybot, sp) in enumerate(((1.630, 1.580, 1.30), (1.597, 1.548, 1.24))):
        def lame_pt(th, y, k=k):
            r = lame_r(k, th, y); return (r * math.sin(th), y, CEQ[2] - r * math.cos(th))
        sf = kit.surface_sampler(lame_pt, center=(0, 1.65, -0.01))
        lm = kit.sheet('lame%d' % k, lame_pt, PI - sp, PI + sp, ybot, ytop, 18, 3, M['paint'], p=7, center=(0, 1.65, -0.01))
        kit.solidify(lm, 0.0055, 1.0); kit.apply(lm); kit.bevel_mod(lm, 0.0016, 1, 50); kit.apply(lm); kit.sharp_by_angle(lm, 50); add(lm)
        for q in np.linspace(-sp + 0.22, sp - 0.22, 5):  # rivets along the visible lower band of each lame
            p, nn = sf(PI + q, ybot + 0.010)
            add(kit.revolve('rivet', [(0.0, 0.0), (0.0042, 0.0), (0.0042, 0.0012), (0.0032, 0.0028), (0.0, 0.0033)], 10, kit.frame_y(Vector(p) + Vector(nn) * 0.0045, nn), M['steel']), True)
    # ---- brow plate above the visor, bolted on
    # its surface leans forward at the bottom, so the plate overhangs the visor like a heavy brow
    def brow_pt(th, y):
        p = shell_point(th, t_at(th, y)); c = np.array([0.0, 1.69, -0.01]); d = p - c; d /= np.linalg.norm(d)
        return p + d * (0.007 * sm((1.79 - y) / 0.018) - 0.0008)
    bsf = kit.surface_sampler(brow_pt)
    brow_uv = lambda u, v: brow_pt(u, lerp(1.7705 + 0.007 * (u / 0.74) ** 2, 1.809 - 0.022 * (u / 0.74) ** 2, v))
    bw = kit.sheet('brow', brow_uv, -0.74, 0.74, 0.0, 1.0, 20, 3, M['paint'], p=6)
    kit.solidify(bw, 0.0105, 1.0); kit.apply(bw); kit.bevel_mod(bw, 0.0022, 2, 50); kit.apply(bw); kit.sharp_by_angle(bw, 50); add(bw)
    for u in (-0.5, 0.0, 0.5):
        p, nn = bsf(u, 1.790 - 0.005 * (u / 0.5) ** 2); add(kit.hexbolt('bb', 0.0038, 0.0024, kit.frame_y(Vector(p) + Vector(nn) * 0.0100, nn, (0, 1, 0)), M['steel']), True)
    # two lamps on the brow, looking ahead
    for sx in (-1, 1):
        p, nn = bsf(sx * 0.40, 1.789); base = Vector(p) + Vector(nn) * 0.0095
        ax = (Vector(nn) * 0.35 + Vector((0, -0.05, -1))).normalized(); lm = kit.frame_y(base, ax, (0, 1, 0))
        add(kit.revolve('lamp%d' % sx, [(0.0, -0.004), (0.0105, -0.004), (0.0118, 0.0), (0.0118, 0.011), (0.0128, 0.0125), (0.0128, 0.0155), (0.0, 0.0155)], 12, lm, M['gunmetal']), True)
        add(kit.revolve('lens%d' % sx, [(0.0, 0.0154), (0.0098, 0.0154), (0.0098, 0.0162), (0.0, 0.0166)], 12, lm, M['lens']), True)
    # ---- crown rib: front to back over the top, fading out at both ends
    rp, rn = [], []
    tf = t_at(0.0, 1.812); tb = t_at(PI, 1.774)
    for tt in np.linspace(tf, 0.0, 10)[:-1]: p, nn = shell_at(0.0, shell_point(0.0, tt)[1]); rp.append(p); rn.append(nn)
    rp.append(tuple(shell_point(0.0, 0.0))); rn.append((0, 1, 0))
    for tt in np.linspace(0.0, tb, 10)[1:]: p, nn = shell_at(PI, shell_point(PI, tt)[1]); rp.append(p); rn.append(nn)
    nr_ = len(rp); sc = [(lerp(0.7, 1.0, sm(min(i, nr_ - 1 - i) / 3)), lerp(0.15, 1.0, sm(min(i, nr_ - 1 - i) / 3))) for i in range(nr_)]
    add(kit.strip('rib', rp, rn, kit.band_profile(0.030, 0.0048, 0.5, 0.002), M['paint'], scale=sc))
    # ---- visor-defog fan housing low on the back, with an intake grille
    ff = shell_frame(PI, 1.752)
    add(kit.rbox('fan', (0.082, 0.052, 0.020), ff @ TM((0, 0, 0.006)), 0.0055, 3, M['gunmetal']))
    add(kit.rbox('fan_grille', (0.062, 0.034, 0.004), ff @ TM((0, 0.002, 0.0165)), 0.0015, 2, M['grille']))
    for k in range(6): add(kit.rbox('fslat', (0.058, 0.0028, 0.003), ff @ TM((0, -0.0125 + k * 0.005, 0.0188)), 0.0006, 1, M['gunmetal']), True)
    for dx in (-0.034, 0.034):
        for dy in (-0.019, 0.019): add(kit.hexbolt('fb', 0.0026, 0.0018, ff @ TM((dx, dy, 0.0155), (PI / 2, 0, 0)), M['steel'], washer=False), True)
    # a cable from the fan down to the neck (power from the suit), clipped to the rim
    c0 = at(ff, 0.03, -0.026, 0.006); c1 = Vector(shell_at(PI - 0.3, 1.628, 0.0035)[0]); cm = Vector(shell_at(PI - 0.22, 1.69, 0.0045)[0])  # runs under the first neck lame
    add(kit.sweep('fan_cable', kit.resample(kit.bezier(c0, c0 + Vector((0.004, -0.02, 0.006)), cm + Vector((0, 0.02, 0.004)), cm, 10)[:-1] + kit.bezier(cm, cm + Vector((0, -0.02, -0.002)), c1 + Vector((0, 0.02, 0)), c1, 8), 0.007), 0.0036, 8, M['rubber']), True)
    return P

def glass(M_glass, lod):
    win = rrect(WIN_HW + 0.006, WIN_HH + 0.006, WIN_R + 0.006, 52 if lod == 0 else 28 if lod == 1 else 16)
    g = kit.plate(NAME + '_glass%d' % lod, win, land, 0.003, -0.011 if lod < 2 else -0.006, 2 if lod == 0 else 1, M_glass)
    return g

# ================================================================== build
def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0)
    kit.reset()
    M = mats()
    parts = build(M)
    for o in parts: kit.apply(o)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts[:30]), '... total', sum(t for t, _ in counts))
    p, nn = shell_at(PI - 0.42, 1.800); log('ANCHOR crownBack p=[%.4f, %.4f, %.4f] n=[%.3f, %.3f, %.3f]' % (*p, *nn))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo)
    log('lod0 opaque tris', kit.tris(lo))
    if FAST:
        gm = kit.gltf_material('fastglass', color=(0.03, 0.028, 0.015), rough=0.03, alpha=0.5); g = glass(gm, 0)
        set_glass_preview(gm)
        heads = [('head%d' % t, kit.game_part('head%d' % t, 0)[0]) for t in range(6)]
        for nm, d, p, hp in kit.clearance([lo, g], heads, below=1.545, with_hit=True): log('clearance (fast) %s: %.1f mm at %s, hit %s' % (nm, d * 1000, p, hp))
        fast_preview(H, [lo, g]); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'paint': 1.0, 'gunmetal': 1.25, 'steel': 1.1, 'liner': 0.35, 'rubber': 0.8, 'grille': 0.9})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, colorways={'extro': lambda: kit.set_nation('extro')}, clean_tagged=True)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',))
    l1 = kit.decimate(lo, ratio=0.33, name=NAME + '_lod1')
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=1040, name=NAME + '_lod2x'); kit.remove(l2c)
    for o in (l1, l2): kit.sharp_by_angle(o, 55)
    shellm = kit.gltf_material(NAME, files); glassm = kit.gltf_material(NAME + '_glass', color=(0.03, 0.028, 0.015), rough=0.03, metal=0.0, alpha=0.6)
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        o.data.materials.clear(); o.data.materials.append(shellm)
        for p in o.data.polygons: p.material_index = 0
        g = glass(glassm, k); o = kit.join([o, g], NAME + '_lod%d' % k); lods.append(o)
        log('lod%d: %d triangles' % (k, kit.tris(o)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: kit.skin(o, rig, {'head': 1.0})
    check(lods)
    kit.export_glb(OUT, lods, rig)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'images:', [i.get('mimeType') for i in J.get('images', [])], 'extensions:', J.get('extensionsUsed'))
    preview(H)

def check(lods):
    heads = []
    for tone in range(6):
        for hl in (0, 2):
            co, _ = kit.game_part('head%d' % tone, hl); heads.append(('head%d lod%d' % (tone, hl), co))
    for k in (0, 2):
        res = kit.clearance([lods[k]], [h for h in heads if h[0].endswith('lod%d' % (0 if k == 0 else 2))], below=1.545)
        for nm, d, p in res: log('clearance helmet lod%d / %s: %.1f mm at %s' % (k, nm, d * 1000, p))

def set_glass_preview(m):
    b = [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'][0]
    kit.sock(b.inputs, 'Transmission Weight').default_value = 0.85; kit.sock(b.inputs, 'Base Color').default_value = (0.25, 0.2, 0.09, 1); kit.sock(b.inputs, 'Alpha').default_value = 1.0
    kit.sock(b.inputs, 'Roughness').default_value = 0.02

V = [('front', (0, 1.70, -0.95), (0, 1.69, -0.02), 50), ('side', (0.95, 1.70, -0.01), (0, 1.69, -0.01), 50), ('back', (0, 1.72, 0.95), (0, 1.68, 0), 50),
     ('threequarter', (-0.62, 1.86, -0.72), (0, 1.68, -0.02), 50), ('below', (0.35, 1.32, -0.75), (0, 1.62, -0.02), 50)]

def fast_preview(H, objs):
    kit.studio()
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    body = kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME + '_fast', V, (700, 700), 32)
    body.hide_render = True
    kit.render_views(PREVIEW, NAME + '_fast_nobody', V[:4], (600, 600), 24)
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
    kit.render_views(PREVIEW, NAME, V[:4], (900, 900), 96)
    for k in (1, 2):
        show(k); kit.render_views(PREVIEW, NAME + '_lod%d' % k, [V[3]], (600, 600), 64)
    show(0)
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME + '_onhead', [('threequarter', (-0.9, 1.75, -1.05), (0, 1.55, 0), 50), ('front', (0, 1.6, -1.6), (0, 1.5, 0), 50), ('side', (1.4, 1.62, 0), (0, 1.52, 0), 50)], (900, 900), 96)

main()
