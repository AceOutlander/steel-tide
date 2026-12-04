# Steel Tide: the marines' five melee weapons -> assets/weapons/melee/<id>.glb
#   blender -b --python tools/weapons/melee.py [-- navyknife machete hatchet karambit butterfly] [--probe] [--preview <folder>]
# (no ids: all five). Then the small copies:  blender -b --python tools/mobile/build.py -- --weapons
# and the checks:  node tools/tests/meleecheck.node.mjs   and meleecheck.js in the game.
#
# Our own designs, modelled and textured here by script: no maker's marks, no logos, no real model names, nothing copied.
#   navyknife   a plain fixed-blade service knife: a clip-point blade with a ground edge, a steel guard, a ribbed rubber
#               grip, a steel pommel with a lanyard hole. 304 mm.
#   machete     a long broad blade that widens toward the point, a moulded grip with a hooked pommel and a lanyard hole. 562 mm.
#   hatchet     the Tactical Hatchet: one piece of 6 mm steel, cut-outs in the head, a spike at the back, a cord-wrapped grip. 390 mm.
#   karambit    (Karambit run, 3 Dec 2026) a small claw: a short, deep blade hooked forward (the edge on the inside of the
#               curve), satin dark steel; a short curved black polymer handle with four finger grooves along its bottom; a round
#               steel safety ring at the back. Handle with ring 119 mm, 160 mm in all. Two material slots, for skins later:
#               `karambit_handle` (the handle and its screws) and `karambit_blade` (the blade and the ring).
#   butterfly   the Butterfly Knife: a blade and two skeletonised channel handles, each turning on its own tang pin, and a
#               latch on the bite handle. Modelled OPEN. 225 mm open, 125 mm closed.
#
# THE CONTRACT (docs/WEAPONS.md, "Melee weapons"; the game side is js/units/v2/melee.js):
#   Frame: metres, the blade toward -Z, +Y the back of the blade (the edge faces -Y), +X to the holder's right when it is
#   held point forward. Origin: the middle of the grip. Outlines below are (f, y): f = metres TOWARD THE POINT.
#   One-piece weapons: meshes <id>_lod0 / _lod1 / _lod2.  Every file: the empty `ap_tip` at the point.
#   karambit: the empty `ap_ring` at the middle of the finger ring, its own Z axis along the ring's axis (the weapon's X:
#     the axis the weapon spins about), with the custom property r = the ring's inner radius; `ap_grip_r` (extras grip: 1)
#     at the middle of the handle, where the fist closes (as on the guns).
#   butterfly: four empties `handle_safe`, `blade`, `handle_bite`, `latch`, each AT ITS PIVOT PIN, each the parent of its
#     own meshes (<node>_lod0 / _lod1 / _lod2, whose vertices are measured from that pin). `blade` and `handle_safe` are on
#     the safe pin (the blade turns about it against the safe handle, the one held); `handle_bite` is on the bite pin
#     beside it on the blade's tang; `latch` is on its pin at the far end of the bite handle.
# The measures in DIMS are also in js/units/v2/melee.js MELEE_DIMS (the stand-ins and the pivots): change both together.
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
import gunkit as gk
from gunkit import side, box, lathe, cyl, cut, add, extrude, arc, rrect, PI
import kit
from kit import B

DIMS = {
    'navyknife': {'tip': 0.236},
    'machete': {'tip': 0.48},
    'hatchet': {'tip': 0.3},
    'karambit': {'ring': (0.0, -0.063, 0.0122), 'ring_out': 0.0175, 'tip': (0.0795, -0.047)},     # ring: (y, f, inner radius)
    'butterfly': {'pin_safe': (0.058, 0.0056), 'pin_bite': (0.058, -0.0056), 'pin_latch': (-0.057, -0.0056), 'tip': 0.164},   # pins: (f, y)
}
GROUPS = ('body', 'blade', 'handle_safe', 'handle_bite', 'latch')
gk.GROUPS = GROUPS            # (gunkit files parts by these names: add(part, group))
OUT = os.path.join(gk.OUT, 'melee')

# ------------------------------------------------------------------ materials
def materials():
    S = gk.surface
    S('satin', (0.36, 0.37, 0.39), 0.3, 1.0, wearcol=(0.72, 0.73, 0.75), wear=0.5, wear_rough=0.2, grain=(1700, 0.05), mottle=0.3, dust=0.2, scuff=0.9)        # a satin-ground blade
    S('ground', (0.66, 0.67, 0.69), 0.17, 1.0, wearcol=(0.9, 0.9, 0.9), wear=0.7, wear_rough=0.1, grain=(2400, 0.035), mottle=0.2, dust=0.08, scuff=0.6)       # the ground edge bevel: bright, it catches the light
    S('coat', (0.035, 0.037, 0.04), 0.52, 0.7, wearcol=(0.5, 0.5, 0.52), wear=0.85, wear_rough=0.26, grain=(1100, 0.14), mottle=0.5, dust=0.3, scuff=0.8)       # a dark coated blade, the coating rubbed through on the edges
    S('bright', (0.5, 0.5, 0.51), 0.34, 1.0, wearcol=(0.8, 0.8, 0.8), wear=0.4, grain=(1500, 0.06), dust=0.3)                                                # guard, pommel, pins
    S('ti', (0.17, 0.172, 0.18), 0.46, 1.0, wearcol=(0.6, 0.6, 0.62), wear=0.75, wear_rough=0.24, grain=(1300, 0.11), mottle=0.45, dust=0.3, scuff=0.8)       # bead-blasted handles, worn bright where they are held
    S('kraton', (0.011, 0.011, 0.012), 0.74, 0.0, wearcol=(0.05, 0.05, 0.05), wear=0.45, wear_rough=0.56, wear_metal=0.0, grain=(600, 0.3), dust=0.4, pattern=gk.ribs(2, 0.0062, 0.9, 0.0011))   # a ribbed rubber grip
    S('mould', (0.013, 0.014, 0.014), 0.6, 0.0, wearcol=(0.07, 0.07, 0.07), wear=0.6, wear_rough=0.42, wear_metal=0.0, grain=(700, 0.25), dust=0.35, pattern=gk.checker(0.0034, 0.75, 0.0007))  # a moulded, checkered grip
    S('g10', (0.03, 0.036, 0.026), 0.58, 0.0, wearcol=(0.1, 0.11, 0.085), wear=0.6, wear_rough=0.4, wear_metal=0.0, grain=(900, 0.2), dust=0.3, pattern=gk.ribs(1, 0.0021, 0.5, 0.0004))        # layered laminate scales
    S('dsatin', (0.2, 0.205, 0.215), 0.36, 1.0, wearcol=(0.62, 0.63, 0.65), wear=0.55, wear_rough=0.2, grain=(1800, 0.05), mottle=0.35, dust=0.15, scuff=0.85)   # satin dark steel, lightly worn (the Karambit)
    S('poly', (0.012, 0.012, 0.013), 0.74, 0.0, wearcol=(0.06, 0.06, 0.062), wear=0.4, wear_rough=0.5, wear_metal=0.0, grain=(800, 0.2), mottle=0.4, dust=0.3, scuff=0.5)   # matte black polymer (the Karambit's handle)
    S('cord', (0.075, 0.066, 0.045), 0.86, 0.0, wearcol=(0.16, 0.14, 0.1), wear=0.35, wear_rough=0.8, wear_metal=0.0, grain=(420, 0.5), mottle=0.6, dust=0.5, pattern=gk.ribs(2, 0.0042, 1.0, 0.0016))  # a cord wrap, turn beside turn

# ------------------------------------------------------------------ shapes
def spline(pts, n=5):
    """a smooth curve through 2D points (Catmull-Rom), n steps a span"""
    P = [Vector(p) for p in pts]; out = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for k in range(n):
            t = k / n; t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)))
    out.append(tuple(P[-1])); return out

def _along(pts, n):
    """n points evenly spaced along a 2D polyline"""
    P = [Vector(p) for p in pts]; L = [0.0]
    for a, b in zip(P, P[1:]): L.append(L[-1] + (b - a).length)
    out = []
    for i in range(n):
        d = L[-1] * i / (n - 1); k = max(j for j in range(len(L) - 1) if L[j] <= d + 1e-12)
        u = (d - L[k]) / max(1e-12, L[k + 1] - L[k]); out.append(P[k].lerp(P[k + 1], min(1.0, u)))
    return out

def blade(name, spine, edge, th, grind=0.42, n=30, mat='satin', tip=0.14, x=0.0):
    """A blade from its two side lines, both (f, y) from the tang to the point where they meet: `spine` the back, `edge`
    the cutting edge. Flat sides `th` thick, then a ground bevel down to the edge over the last `grind` of the width; it
    thins toward the point over the last `tip` of the length. The bevel is painted 'ground' (bright steel)."""
    S, E = _along(spine, n), _along(edge, n); P = np.zeros((n, 5, 3))
    for i in range(n):
        u = i / (n - 1); t = th * (1.0 if u < 1 - tip else max(0.12, (1 - u) / tip) ** 0.7); s, e = S[i], E[i]; g = e + (s - e) * grind
        P[i] = [(x - t / 2, s.y, -s.x), (x + t / 2, s.y, -s.x), (x + t / 2, g.y, -g.x), (x, e.y, -e.x), (x - t / 2, g.y, -g.x)]
    ob = kit.from_grid(name, P, True, True, True, gk.MATS[mat], True); ob['bev'] = [0.0, 1.0, 30.0]
    me = ob.data; me.materials.append(gk.MATS['ground']); k = len(me.materials) - 1; uv = me.uv_layers.get('param')
    for p in me.polygons:   # round each station the faces run: back, right flat, right bevel, left bevel, left flat (from_grid's 'param' map says which)
        u = sum(uv.data[li].uv[0] for li in p.loop_indices) / max(1, p.loop_total)
        if len(p.loop_indices) == 4 and int(u * 5) in (2, 3): p.material_index = k
        p.use_smooth = False
    return ob

def ring(name, c, r_in, r_out, half, mat='coat', seg=28, bevel=0.0016):
    """a finger ring about the X axis through c = (y, z in game space)"""
    return lathe(name, [(-half, r_in), (-half, r_out), (half, r_out), (half, r_in), (-half, r_in)], seg, c, 'x', mat, False, False, bevel=bevel, bseg=2, angle=40)

def edge_grind(ob, y_edge, y_top, th, f0, f1, up=False):
    """grinds a straight edge onto a flat plate: two wedge cuts that meet on the line y = y_edge and run out at y_top"""
    h = abs(y_top - y_edge); a = math.atan2(th / 2, h); L = f1 - f0; sgn = -1 if up else 1
    for s in (-1, 1):   # (one cutter at a time: the two touch along the edge. Its faces are 'ground': the cut is the bright bevel)
        c = box('grind', (th, h * 2.4, L), (s * th / 2, y_edge, -(f0 + f1) / 2), mat='ground', bevel=0)
        # the cutter's inner face stands on the edge line; turn it about that line (the Z axis through x = 0, y = y_edge)
        p = Vector(B((0, y_edge, 0))); c.data.transform(Matrix.Translation(p) @ Matrix.Rotation(-s * sgn * a, 4, Vector(B((0, 0, 1)))) @ Matrix.Translation(-p))
        cut(ob, c)
    return ob

# ------------------------------------------------------------------ the five
def navyknife():
    sp = spline([(0.058, 0.0165), (0.12, 0.0168), (0.172, 0.0162), (0.196, 0.0128), (0.218, 0.0068), (0.236, 0.001)], 6)
    ed = spline([(0.058, -0.0165), (0.11, -0.0168), (0.165, -0.016), (0.2, -0.0122), (0.224, -0.006), (0.236, 0.001)], 6)
    bl = blade('blade', sp, ed, 0.0048, grind=0.5, n=34)
    for s in (-1, 1): cut(bl, lathe('fuller', [(-0.166, 0.004), (-0.072, 0.004)], 14, (s * 0.003, 0.0064), 'z', 'satin', True, True, sx=0.3))   # a shallow fuller down each flat
    add(bl)
    add(extrude('guard', rrect(-0.0085, -0.0315, 0.0085, 0.027, 0.0045, 4), -0.0625, -0.0545, 'xy', mat='bright', bevel=0.0012, seg=2))
    add(gk.loft('grip', [(-0.056, -0.0128, 0.0128, 0.0102), (-0.046, -0.0146, 0.0142, 0.0116), (-0.02, -0.0158, 0.015, 0.0125), (0.01, -0.0156, 0.0148, 0.0124), (0.036, -0.0146, 0.014, 0.0116), (0.0545, -0.0132, 0.013, 0.0104)], 24, 2.6, 'kraton'))
    pm = gk.loft('pommel', [(-0.068, -0.0118, 0.0118, 0.0088), (-0.0655, -0.0142, 0.0142, 0.0108), (-0.0585, -0.0146, 0.0146, 0.0112), (-0.056, -0.0138, 0.0138, 0.0106)], 20, 3.0, 'bright')
    cut(pm, cyl('lanyard', 0.0028, -0.02, 0.02, (-0.0015, 0.0625), 'x', 12, 'bright', bevel=0)); add(pm)
    return {'ap_tip': (0, 0.001, -0.236)}, dict(tex=1024, ratio1=0.32, tris2=180, size=0.34, at=(0, 0, -0.085))

def machete():
    sp = spline([(0.064, 0.0205), (0.2, 0.0238), (0.34, 0.0262), (0.42, 0.0248), (0.462, 0.0165), (0.48, 0.004)], 6)
    ed = spline([(0.064, -0.0195), (0.16, -0.0222), (0.28, -0.0292), (0.38, -0.0372), (0.43, -0.039), (0.462, -0.0275), (0.48, 0.004)], 6)
    add(blade('blade', sp, ed, 0.003, grind=0.3, n=46, mat='coat', tip=0.07))
    g = side('grip', [(-0.071, -0.004), (-0.074, -0.02), (-0.066, -0.0265), (-0.054, -0.0235), (-0.045, -0.0185), (-0.012, -0.0172), (0.02, -0.0185), (0.046, -0.0178), (0.056, -0.0205), (0.064, -0.0262),
                       (0.0685, -0.025), (0.0685, 0.0215), (0.06, 0.0205), (0.02, 0.0188), (-0.03, 0.0182), (-0.062, 0.0165), (-0.07, 0.0095)], 0.026, mat='mould', bevel=0.0062, seg=3, angle=40)
    cut(g, cyl('lanyard', 0.0042, -0.03, 0.03, (-0.0155, 0.0605), 'x', 14, 'mould', bevel=0)); add(g)
    for f in (-0.036, 0.004, 0.044): gk.pin('rivet', f, 0.001, 0.0034, 0.013, mat='bright', out=0.0006, grp='body')
    add(lathe('lanyard_tube', [(-0.0128, 0.0042), (-0.0128, 0.0054), (0.0128, 0.0054), (0.0128, 0.0042), (-0.0128, 0.0042)], 14, (-0.0155, 0.0605), 'x', 'bright', False, False), small=True)
    return {'ap_tip': (0, 0.004, -0.48)}, dict(tex=1024, ratio1=0.32, tris2=200, size=0.6, at=(0, 0, -0.2))

def hatchet():
    T = 0.006; YE = -0.0885
    out = [(-0.078, -0.0105), (-0.07, -0.0128), (0.06, -0.0122), (0.19, -0.0104), (0.208, -0.022), (0.2135, -0.05), (0.212, -0.08), (0.2135, YE), (0.262, YE - 0.0012), (0.3075, YE), (0.3095, -0.079),
           (0.3035, -0.046), (0.3005, -0.02), (0.3015, 0.0), (0.2965, 0.0128), (0.2895, 0.026), (0.2815, 0.05), (0.2735, 0.0775), (0.2665, 0.05), (0.2585, 0.026), (0.2475, 0.0142), (0.2, 0.0112),
           (0.06, 0.0122), (-0.07, 0.0128), (-0.078, 0.0105), (-0.0815, 0.0)]
    h = side('hatchet', out, T, mat='coat', bevel=0.0009, seg=2, angle=30)
    edge_grind(h, YE - 0.0012, -0.066, T, 0.2, 0.32)
    cut(h, cyl('eye', 0.0092, -0.02, 0.02, (-0.03, -0.2585), 'x', 20, 'coat', bevel=0))
    cut(h, [cyl('hole', 0.0052, -0.02, 0.02, (-0.054, -0.2375), 'x', 14, 'coat', bevel=0), cyl('hole', 0.0052, -0.02, 0.02, (-0.054, -0.2815), 'x', 14, 'coat', bevel=0)])
    cut(h, extrude('slot', rrect(-0.172, -0.0042, -0.092, 0.0042, 0.0042, 4), -0.02, 0.02, 'zy', mat='coat', bevel=0))
    cut(h, cyl('lanyard', 0.0036, -0.02, 0.02, (0.0, 0.0735), 'x', 12, 'coat', bevel=0))
    add(h)
    add(gk.loft('wrap', [(-0.066, -0.0156, 0.0156, 0.0068), (-0.062, -0.0172, 0.0172, 0.0082), (0.0, -0.0168, 0.0168, 0.0084), (0.06, -0.0164, 0.0164, 0.0082), (0.064, -0.015, 0.015, 0.0068)], 22, 2.4, 'cord'))
    return {'ap_tip': (0, -0.089, -0.262)}, dict(tex=1024, ratio1=0.34, tris2=200, size=0.42, at=(0, 0, -0.11))

def karambit():
    D = DIMS['karambit']; ry, rf, rin = D['ring']; rout = D['ring_out']; tf, ty = D['tip']
    # the blade: short and deep, hooked forward and down; spine and edge meet at the tip
    sp = spline([(0.034, 0.0108), (0.05, 0.0098), (0.062, 0.0042), (0.0715, -0.0062), (0.0785, -0.0195), (0.0815, -0.0335), (tf, ty)], 6)
    ed = spline([(0.034, -0.0118), (0.045, -0.0166), (0.054, -0.0236), (0.0615, -0.0318), (0.0675, -0.0395), (0.0735, -0.0452), (tf, ty)], 6)
    add(blade('blade', sp, ed, 0.0038, grind=0.5, n=30, mat='dsatin', tip=0.2), 'blade')
    # the tang's front, under the handle's nose, and the round steel safety ring at the back
    add(side('tang', [(0.026, -0.0112), (0.036, -0.0118), (0.036, 0.0108), (0.026, 0.0102)], 0.0038, mat='dsatin', bevel=0.0006), 'blade')
    add(ring('ring', (ry, -rf), rin, rout, 0.0046, 'dsatin', bevel=0.0012), 'blade')
    # the handle: polymer scales, gently curved (the back and the nose drop a little), four finger grooves along the bottom
    top = [(-0.049, 0.0072), (-0.04, 0.0105), (-0.02, 0.0128), (0.0, 0.0134), (0.02, 0.0126), (0.032, 0.0112), (0.0375, 0.0098)]
    nose = [(0.0395, 0.004), (0.0392, -0.0085), (0.0365, -0.0158), (0.031, -0.0172)]                    # the nose ends in a small guard under the first finger
    bot = [(0.0255, -0.0128), (0.0195, -0.0108), (0.0135, -0.0132), (0.0085, -0.0146), (0.003, -0.0122), (-0.003, -0.0108), (-0.009, -0.0124), (-0.0145, -0.0138),
           (-0.0195, -0.0118), (-0.0255, -0.0104), (-0.031, -0.0118), (-0.037, -0.0132), (-0.043, -0.0118), (-0.048, -0.0088)]
    g = side('grip', top[::-1][::-1] + nose + bot + [(-0.0505, -0.002)], 0.0142, mat='poly', bevel=0.0034, seg=3, angle=40)
    add(g)
    for fz in (-0.03, 0.022): gk.pin('screw', fz, 0.002, 0.0024, 0.0074, mat='bright', out=0.0003, grp='body')
    return ({'ap_tip': (0, ty, -tf), 'ap_ring': ((0, ry, -rf), {'r': rin}), 'ap_grip_r': ((0, -0.001, 0.004), {'grip': 1})},
            dict(tex=1024, ratio1=0.36, tris2=200, size=0.17, at=(0, -0.01, -0.005), slots=True))

def butterfly():
    D = DIMS['butterfly']; pf, ys = D['pin_safe']; yb = D['pin_bite'][1]; lf, ly = D['pin_latch']; TH = 0.003; HW = 0.0125; HL = 0.118
    # ---- the blade: the tang carries both pins (and the two stop pins the handles close against)
    sp = spline([(0.07, 0.0088), (0.11, 0.009), (0.14, 0.0078), (0.155, 0.0045), (0.164, -0.0012)], 6)
    ed = spline([(0.07, -0.0098), (0.11, -0.0098), (0.138, -0.0082), (0.154, -0.0052), (0.164, -0.0012)], 6)
    add(blade('bl', sp, ed, TH, grind=0.5, n=28), 'blade')
    tang = side('tang', [(0.0485, -0.0086), (0.0515, -0.0106), (0.064, -0.0106), (0.0725, -0.0098), (0.0725, 0.0088), (0.064, 0.0102), (0.0515, 0.0102), (0.0485, 0.0082)], TH, mat='satin', bevel=0.0005)
    cut(tang, [cyl('pinhole', 0.0019, -0.01, 0.01, (y, -pf), 'x', 12, 'satin', bevel=0) for y in (ys, yb)]); add(tang, 'blade')
    for y in (0.0068, -0.0072): add(cyl('stop', 0.0013, -0.0046, 0.0046, (y, -0.0667), 'x', 10, 'bright', bevel=0.0003), 'blade', True)   # the tang pins
    # ---- a handle: a channel (open along its outer edge, where the blade goes in), skeletonised, with its pivot screw
    def handle(grp, yp, outer):
        o = side('h', [(-(HL - pf) + 0.002, yp - 0.0046), (-(HL - pf) + 0.0005, yp), (-(HL - pf) + 0.002, yp + 0.0046), (pf - 0.004, yp + 0.0052), (pf + 0.004, yp + 0.0046), (pf + 0.0062, yp), (pf + 0.004, yp - 0.0046), (pf - 0.004, yp - 0.0052)],
                 HW, mat='ti', bevel=0.0011, seg=2, angle=35)
        # the channel: 3.6 mm wide, cut from the outer edge to within 2.2 mm of the inner one, along the whole length
        y0, y1 = (yp - 0.003, yp + 0.02) if outer > 0 else (yp - 0.02, yp + 0.003)
        cut(o, extrude('chan', [(-0.0018, y0), (0.0018, y0), (0.0018, y1), (-0.0018, y1)], -(pf + 0.02), (HL - pf) - 0.0105, 'xy', mat='ti', bevel=0))
        # at the pivot the handle is a fork (no back wall for 22 mm): the blade's tang lives there and turns in it
        cut(o, extrude('fork', [(-0.0018, yp - 0.02), (0.0018, yp - 0.02), (0.0018, yp + 0.02), (-0.0018, yp + 0.02)], -(pf + 0.02), -(pf - 0.022), 'xy', mat='ti', bevel=0))
        if outer < 0: cut(o, box('latch_slot', (0.0036, 0.03, 0.014), (0, yp, (HL - pf) - 0.0045), mat='ti', bevel=0))   # the bite handle's end is slotted for the latch
        cut(o, [cyl('lite', 0.0029, -0.02, 0.02, (yp, -(pf - 0.022 - k * 0.0152)), 'x', 14, 'ti', bevel=0) for k in range(5)])          # skeletonised: five round windows
        cut(o, [extrude('flute', rrect(-(pf - 0.094), yp - 0.0013, -(pf - 0.107), yp + 0.0013, 0.0013, 3), -0.02, 0.02, 'zy', mat='ti', bevel=0)])   # and a slot near the end
        add(o, grp)
        add(cyl('pivot', 0.0031, -HW / 2 - 0.0007, HW / 2 + 0.0007, (yp, -pf), 'x', 14, 'bright', bevel=0.0005), grp, True)
        add(cyl('spacer', 0.0017, -HW / 2 - 0.0003, HW / 2 + 0.0003, (yp, HL - pf - 0.006), 'x', 10, 'bright', bevel=0.0003), grp, True)
    handle('handle_safe', ys, 1); handle('handle_bite', yb, -1)
    # ---- the latch: a T-bar on the end of the bite handle, hanging straight back in the open pose
    add(side('latch_bar', [(lf + 0.003, ly - 0.0021), (lf + 0.003, ly + 0.0021), (lf - 0.0125, ly + 0.0018), (lf - 0.0125, ly - 0.0018)], 0.0031, mat='bright', bevel=0.0006), 'latch')
    add(cyl('latch_head', 0.0021, -0.0074, 0.0074, (ly, -(lf - 0.0125)), 'x', 12, 'bright', bevel=0.0005), 'latch')
    piv = {'handle_safe': (0, ys, -pf), 'blade': (0, ys, -pf), 'handle_bite': (0, yb, -pf), 'latch': (0, ly, -lf)}
    return ({'ap_tip': (0, -0.0012, -0.164)}, dict(tex=1024, ratio1=0.4, tris2=140, size=0.27, at=(0, 0, -0.05), pivots=piv))

BUILD = {'navyknife': navyknife, 'machete': machete, 'hatchet': hatchet, 'karambit': karambit, 'butterfly': butterfly}

# ------------------------------------------------------------------ the file
def export(path, objects):
    """gunkit's export, keeping the ring's radius (`r`) as a glTF extra and the parents of the Butterfly Knife's parts"""
    os.makedirs(os.path.dirname(path), exist_ok=True); bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        if o is not None: o.select_set(False)
    for o in objects:
        o.hide_render = False; o.select_set(True)
        for k in list(o.keys()):
            if k not in ('r', 'grip'): del o[k]
        if o.type != 'MESH': continue
        for uv in list(o.data.uv_layers):
            if uv.name != 'UVMap': o.data.uv_layers.remove(uv)
        for a in list(o.data.attributes):
            if a.name in ('detail', 'part'): o.data.attributes.remove(a)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False, export_skins=False, export_animations=False,
        export_morph=False, export_yup=True, export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
        export_image_format='WEBP', export_image_quality=84, export_extras=True, export_cameras=False, export_lights=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=14,
        export_draco_normal_quantization=10, export_draco_texcoord_quantization=12, export_draco_generic_quantization=12)
    gk.log('wrote %s (%d bytes)' % (path, os.path.getsize(path)))

def finish(name, nodes, tex=1024, ratio1=0.35, tris2=200, size=0.3, at=(0, 0, 0), pivots=None, slots=False):
    """PARTS -> the file: one texture set for the whole weapon, three detail levels a part, each part's meshes hung on an
    empty at its pivot when the weapon has moving parts, the ap_* empties, and four pictures of what the game gets."""
    tex = int(gk.arg('--tex', tex)); path = os.path.join(OUT, name + '.glb')
    for o in gk.PARTS: o.select_set(False)
    allo = kit.join(list(gk.PARTS), name + '_all'); gk.PARTS.clear()
    gk.log('%s: %d triangles in all' % (name, kit.tris(allo)))
    a = Vector(at)
    views = [('front', tuple(a + Vector((2.5, 0.0, 0.0)) * size), at, 70), ('threequarter', tuple(a + Vector((1.55, 0.95, -1.6)) * size), at, 70), ('back', tuple(a + Vector((-2.5, 0.08, 0.0)) * size), at, 70), ('top', tuple(a + Vector((0.7, 2.3, 0.6)) * size), at, 70)]
    if gk.PROBE:
        for g, gn in enumerate(GROUPS):
            p = gk._split(allo, g, 'p')
            if p: gk.log('  %s: %d triangles' % (gn, kit.tris(p))); kit.remove(p)
        gk.studio(size, at); gk.render(gk.PREVIEW, name + '_probe', views[:3], (1100, 620), 24); return None
    kit.unwrap(allo, angle=50, margin=0.004)
    maps = kit.bake(allo, tex, samples_ao=24 if gk.FAST else 96, margin=8)
    files = kit.write_maps(maps, gk.WORK, name); mat = kit.gltf_material(name + '_handle' if slots else name, files)
    # slots: the blade group gets a material of its own (the same baked maps), so a skin can colour the handle and the blade apart
    mat2 = mat.copy() if slots else None
    if mat2: mat2.name = name + '_blade'
    allo.data.materials.clear(); allo.data.materials.append(mat)
    for p in allo.data.polygons: p.material_index = 0
    out = []; counts = {}; present = []
    for g, gn in enumerate(GROUPS):
        p0 = gk._split(allo, g, 'tmp')
        if p0 is not None: present.append((gn, p0))
    total = sum(kit.tris(p) for _, p in present)
    for gn, p0 in present:
        base = name if gn == 'body' else gn; share = kit.tris(p0) / max(1, total)
        l1 = gk._far(kit.decimate(p0, ratio=ratio1, name=base + '_lod1'))
        c = kit.copy(p0, 'c'); kit.drop_tagged(c)
        l2 = gk._far(kit.decimate(c, target_tris=max(12, int(tris2 * share)), name=base + '_lod2')); kit.remove(c)
        p0.name = base + '_lod0'; p0.data.name = p0.name; gk._weighted(p0)
        lods = [p0, l1, l2]
        if mat2 and gn == 'blade':
            for o in lods: o.data.materials.clear(); o.data.materials.append(mat2)
        for o in lods: counts[o.name] = kit.tris(o)
        if pivots and gn in pivots:      # the part's meshes are measured from its pin and hang on an empty that stands on it
            pv = Vector(B(pivots[gn])); e = gk.empty(gn, pivots[gn]); out.append(e)
            for o in lods: o.data.transform(Matrix.Translation(-pv)); o.parent = e; o.matrix_parent_inverse = Matrix.Identity(4); o.location = (0, 0, 0)
        out += lods
    kit.remove(allo)
    for k, v in (nodes or {}).items():
        pos, props = (v if isinstance(v[0], (tuple, list)) else (v, None)); e = gk.empty(k, pos, props)
        if k == 'ap_ring': e.rotation_euler = (0, 0, math.pi / 2)     # in the file (+Y up) this is a quarter turn about Y: the node's own Z lies along the weapon's X, the axis the ring turns about
        out.append(e)
    export(path, out)
    gk.log('%s: %s; textures %d px; file %d bytes' % (name, ', '.join('%s %d' % kv for kv in counts.items()), tex, os.path.getsize(path)))
    for o in out: o.hide_render = not o.name.endswith('_lod0')
    gk.studio(size, at); gk.render(gk.PREVIEW, name, views, (1280, 720), 96)
    return counts

ids = [a for a in gk.ARGS if a in BUILD] or list(BUILD)
for wid in ids:
    gk.reset(); materials(); nodes, opt = BUILD[wid](); finish(wid, nodes, **opt)
