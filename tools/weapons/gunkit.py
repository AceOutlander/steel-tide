# Shared library for the Steel Tide marine weapons (guns and their attachments), built in Blender 5.1 by script.
# It stands on tools/cosmetics/kit.py (materials, UVs, Cycles baking, detail levels) and adds what a gun needs:
# hard-surface parts from outlines, rails, boolean cuts, a file with no skeleton, the ap_* nodes of docs/WEAPONS.md.
#
# Coordinates: everything is AUTHORED IN GAME SPACE, the frame of docs/WEAPONS.md: metres, barrel along -Z, +Y up,
# +X to the shooter's right; a gun's origin is the top of the pistol grip, an attachment's its mounting point.
# (Written into Blender as (x, -z, y); the glTF exporter's +Y-up change lands every vertex back in game space.)
# Side outlines are given as (f, y): f = metres FORWARD of the origin (toward the muzzle), so a drawing of the gun with
# the muzzle to the right reads straight off; F() turns them into (z, y).
#
# A model script does:
#   gk.reset()                                    empty scene, the materials
#   gk.add(gk.extrude(...), 'body' | 'mag' | 'irons', small=False)      parts (small ones are dropped far away)
#   gk.finish(name, path, tex, nodes={...})       join, unwrap, bake, detail levels, export, preview pictures
# Options after "--":  --probe (geometry and unbaked materials only: quick pictures, nothing written),
#                      --preview <folder> (where pictures go), --tex <pixels>, --fast (quick, noisy bake)
# Everything is modelled and textured here: no downloaded models, textures or HDRIs. No brand marks or text anywhere.
import bpy, bmesh, math, os, sys, tempfile
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(REPO, 'tools', 'cosmetics'))
import kit
from kit import B, TM

PI = math.pi
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS and ARGS.index(name) + 1 < len(ARGS) else default
PROBE = '--probe' in ARGS; FAST = '--fast' in ARGS
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-weapons')
PREVIEW = arg('--preview', os.path.join(WORK, 'preview'))
OUT = os.path.join(REPO, 'assets', 'weapons')
GROUPS = ('body', 'mag', 'irons', 'stock', 'cock', 'charge', 'bolt', 'hider')   # stock: a stock that moves (the SMGs' retractable stocks): its own node; hider: a fixed flash hider drawn only while the muzzle slot is empty (the M4A1's A2)
SMALL = ('irons', 'cock', 'charge', 'bolt')   # small parts of their own (a cocking handle, a charging handle, a bolt): near and mid levels only
MATS = {}; PARTS = []

def log(*a):
    print('[weapons]', *a); sys.stdout.flush()

def F(pts):
    """(f, y) side outline -> (z, y)"""
    return [(-f, y) for f, y in pts]

# ------------------------------------------------------------------ materials (procedural, baked later)
def surface(name, base, rough, metal, wearcol=None, wear=0.5, wear_rough=0.32, wear_metal=1.0, grain=(900, 0.12), mottle=0.5,
            dust=0.25, pattern=None, edge=0.0012, scuff=0.5):
    """One worn surface: a base colour with large handling blotches, bright wear on convex edges (never in crevices),
    pale dust in the crevices and a fine grain in the normal. pattern(n) -> (height socket, strength, distance) adds a
    modelled-looking relief (checkering, ribs, knurling)."""
    def b(n):
        bv = n.new('ShaderNodeBevel', samples=8); n.inp(bv, 'Radius', edge); geo = n.new('ShaderNodeNewGeometry')
        ed = n.ramp(n.math('SUBTRACT', 1.0, n.vmath('DOT_PRODUCT', bv.outputs['Normal'], geo.outputs['True Normal'])), 0, 1, 0.04, 0.3)   # 1 on an edge
        cav = n.ao(0.008, samples=12)
        big = n.noise(38, 5, 0.62); mid = n.noise(240, 4, 0.6); fine = n.noise(grain[0], 2, 0.5)
        w = n.math('MULTIPLY', n.math('MULTIPLY', ed, n.ramp(mid, 0, 1, 0.38, 0.6)), n.ramp(cav, 0, 1, 0.6, 0.93))
        w = n.math('MULTIPLY', w, wear, clamp=True)
        d = n.math('MULTIPLY', n.ramp(cav, 1, 0, 0.3, 0.9), dust)
        col = n.mix(n.ramp(big, 0, mottle, 0.3, 0.72), base, tuple(min(1.0, c * 1.7 + 0.004) for c in base))
        # handling: fine streaks along the gun where it has been rubbed, a shade lighter and smoother
        sc = n.math('MULTIPLY', n.math('MULTIPLY', n.ramp(n.noise(150, 6, 0.7, vec=n.vmath('MULTIPLY', n.coord(), (1.0, 0.09, 1.0))), 0, 1, 0.58, 0.72), n.ramp(n.noise(11, 3, 0.5), 0, 1, 0.4, 0.62)), scuff)
        col = n.mix(sc, col, tuple(min(1.0, c * 2.4 + 0.012) for c in base))
        col = n.mix(d, col, (0.11, 0.1, 0.085))
        col = n.mix(w, col, wearcol or tuple(min(1.0, c * 3 + 0.02) for c in base))
        r = n.math('SUBTRACT', n.math('ADD', rough, n.ramp(big, -0.07, 0.07, 0.3, 0.7)), n.math('MULTIPLY', sc, 0.14))
        r = n.mix(d, r, 0.86, kind='FLOAT'); r = n.mix(w, r, wear_rough, kind='FLOAT')
        m = n.mix(w, float(metal), float(wear_metal), kind='FLOAT'); m = n.math('MULTIPLY', m, n.math('SUBTRACT', 1.0, d))
        nrm = n.bump(fine, grain[1], 0.0005)
        if pattern:
            h, s, dist = pattern(n); nrm = n.bump(h, s, dist, normal=nrm)
        return dict(color=col, rough=r, metal=m, normal=nrm)
    m = kit.material(name, b); MATS[name] = m; return m

def _axis(n, k):
    """object-space coordinate along a GAME axis (0 x, 1 y, 2 z) as a socket"""
    s = n.sep(n.coord()); return s[0] if k == 0 else s[2] if k == 1 else s[1]

def ribs(axis, pitch, strength=0.6, depth=0.0006, sharp=False):
    """grooves across a game axis, `pitch` metres apart"""
    def p(n):
        v = n.math('SINE', n.math('MULTIPLY', _axis(n, axis), 2 * PI / pitch))
        if sharp: v = n.ramp(v, 0, 1, -0.2, 0.2)
        return v, strength, depth
    return p

def studs(scale, strength=0.7, depth=0.0005):
    """a field of small raised points (stippling, knurling)"""
    def p(n):
        return n.ramp(n.voronoi(scale), 1, 0, 0.0, 0.55), strength, depth
    return p

def materials():
    """The stock of gun materials. Linear colours. Dark, but never so black that the shape is lost."""
    S = surface
    S('anod', (0.026, 0.027, 0.03), 0.42, 0.55, wearcol=(0.5, 0.51, 0.53), wear=0.6, grain=(1300, 0.06))                    # hard-anodised aluminium
    S('steel', (0.04, 0.041, 0.044), 0.56, 0.65, wearcol=(0.36, 0.36, 0.37), wear=0.7, grain=(1100, 0.16))                    # parkerised steel
    S('barrel', (0.03, 0.031, 0.034), 0.46, 0.7, wearcol=(0.3, 0.3, 0.31), wear=0.45, grain=(1500, 0.08))                   # barrel steel, a smoother finish
    S('bolt', (0.2, 0.2, 0.2), 0.36, 1.0, wearcol=(0.5, 0.5, 0.5), wear=0.4, grain=(1500, 0.05), dust=0.5)                   # the bolt carrier, seen through the port
    S('poly', (0.013, 0.013, 0.014), 0.55, 0.0, wearcol=(0.075, 0.075, 0.075), wear=0.7, wear_rough=0.4, wear_metal=0.0, grain=(700, 0.3))   # moulded polymer
    S('grip', (0.012, 0.012, 0.013), 0.6, 0.0, wearcol=(0.05, 0.05, 0.05), wear=0.5, wear_rough=0.42, wear_metal=0.0, grain=(700, 0.2), pattern=studs(620, 0.5, 0.0006))
    S('rubber', (0.01, 0.01, 0.01), 0.8, 0.0, wearcol=(0.04, 0.04, 0.04), wear=0.4, wear_rough=0.7, wear_metal=0.0, grain=(500, 0.35), dust=0.45)
    S('mag', (0.07, 0.072, 0.076), 0.5, 0.85, wearcol=(0.5, 0.51, 0.52), wear=0.3, grain=(1200, 0.1))                      # grey aluminium magazine
    S('olive', (0.038, 0.045, 0.025), 0.55, 0.0, wearcol=(0.13, 0.145, 0.09), wear=0.6, wear_rough=0.4, wear_metal=0.0, grain=(650, 0.3))     # olive polymer
    S('knurl', (0.034, 0.035, 0.038), 0.5, 0.7, wearcol=(0.36, 0.36, 0.37), wear=0.45, grain=(1200, 0.1), )     # knurled steel
    S('lens', (0.012, 0.016, 0.04), 0.06, 0.0, wearcol=(0.05, 0.03, 0.09), wear=0.0, wear_metal=0.0, grain=(300, 0.0), mottle=0.9, dust=0.0)  # a coated lens, seen from outside
    S('red', (0.55, 0.035, 0.02), 0.25, 0.0, wearcol=(0.8, 0.1, 0.05), wear=0.3, wear_rough=0.2, wear_metal=0.0, grain=(900, 0.05), dust=0.05) # light-gathering fibre, laser window
    S('mirror', (0.62, 0.63, 0.64), 0.12, 1.0, wearcol=(0.8, 0.8, 0.8), wear=0.0, grain=(900, 0.0), dust=0.1)                # a flashlight's reflector
    S('white', (0.6, 0.6, 0.57), 0.6, 0.0, wearcol=(0.3, 0.3, 0.3), wear=0.6, wear_metal=0.0, dust=0.3)                       # paint-filled marks
    S('redp', (0.5, 0.03, 0.02), 0.55, 0.0, wearcol=(0.2, 0.05, 0.04), wear=0.5, wear_metal=0.0, dust=0.3)
    return MATS

def reset(samples=48):
    kit.reset(samples); kit.PBR.clear(); MATS.clear(); PARTS.clear()
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w
    try: w.light_settings.distance = 0.05    # how far the baked ambient shadow reaches
    except Exception: pass
    return materials()

# ------------------------------------------------------------------ parts (game space in, Blender object out)
def _obj(name, bm, mat, bevel, seg, angle):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = kit.link(bpy.data.objects.new(name, me))
    if mat: me.materials.append(MATS[mat])
    ob['bev'] = [float(bevel), float(seg), float(angle)]
    return ob

def _p3(plane, a, b, t):
    return (t, b, a) if plane == 'zy' else (a, b, t) if plane == 'xy' else (a, t, b)

def extrude(name, pts, t0, t1, plane='zy', mat='steel', bevel=0.001, seg=1, angle=30):
    """A closed outline pushed through a thickness. plane 'zy': pts are (z, y), pushed along X from t0 to t1 (a side
    outline: use F() for (f, y)); 'xy': pts (x, y) pushed along Z; 'xz': pts (x, z) pushed along Y."""
    bm = bmesh.new(); n = len(pts)
    A = [bm.verts.new(B(_p3(plane, a, b, t0))) for a, b in pts]; Z = [bm.verts.new(B(_p3(plane, a, b, t1))) for a, b in pts]
    bm.faces.new(A); bm.faces.new(Z[::-1])
    for i in range(n): bm.faces.new((A[i], Z[i], Z[(i + 1) % n], A[(i + 1) % n]))
    return _obj(name, bm, mat, bevel, seg, angle)

def side(name, fy, w, x=0.0, **kw):
    """A side outline (f, y) made `w` thick, centred on x."""
    return extrude(name, F(fy), x - w / 2, x + w / 2, 'zy', **kw)

def box(name, size, pos, rot=(0, 0, 0), mat='steel', bevel=0.001, seg=1, angle=30):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); M = TM(pos, rot)
    for v in bm.verts: v.co = B(M @ Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])))
    return _obj(name, bm, mat, bevel, seg, angle)

def lathe(name, prof, seg=16, c=(0.0, 0.0), axis='z', mat='steel', cap0=True, cap1=True, bevel=0.0, bseg=1, angle=30, sx=1.0, sy=1.0, a0=None):
    """A turned part: prof = [(t, radius), ...] along the axis through c. axis 'z': t is z, c = (x, y); 'x': t is x,
    c = (y, z); 'y': t is y, c = (x, z). A profile may come back inside itself (a bore). sx / sy make it oval."""
    P = np.zeros((len(prof), seg, 3)); a0 = PI / seg if a0 is None else a0
    for i, (t, r) in enumerate(prof):
        for j in range(seg):
            a = a0 + 2 * PI * j / seg; u, v = c[0] + math.cos(a) * r * sx, c[1] + math.sin(a) * r * sy
            P[i, j] = (u, v, t) if axis == 'z' else (t, u, v) if axis == 'x' else (u, t, v)
    ob = kit.from_grid(name, P, True, cap0, cap1, MATS[mat] if mat else None, False)
    ob['bev'] = [float(bevel), float(bseg), float(angle)]; return ob

def cyl(name, r, t0, t1, c=(0.0, 0.0), axis='z', seg=12, mat='steel', bevel=0.0006, r1=None, **kw):
    return lathe(name, [(t0, r), (t1, r if r1 is None else r1)], seg, c, axis, mat, bevel=bevel, **kw)

def band(path, th, th1=None):
    """The outline of a strip `th` thick along an open path of 2D points (a trigger guard, a lever)."""
    P = [Vector(p) for p in path]; n = len(P); L = []; R = []
    for i in range(n):
        t = (P[min(n - 1, i + 1)] - P[max(0, i - 1)]).normalized(); nr = Vector((-t.y, t.x)); k = th if th1 is None else th + (th1 - th) * i / (n - 1)
        L.append(tuple(P[i] + nr * k / 2)); R.append(tuple(P[i] - nr * k / 2))
    return L + R[::-1]

def arc(c, r, a0, a1, n=6):
    """points on a circle about c from angle a0 to a1 (degrees)"""
    return [(c[0] + r * math.cos(math.radians(a0 + (a1 - a0) * i / (n - 1))), c[1] + r * math.sin(math.radians(a0 + (a1 - a0) * i / (n - 1)))) for i in range(n)]

def rrect(u0, v0, u1, v1, r, n=3):
    """a rounded rectangle outline"""
    r = min(r, abs(u1 - u0) / 2, abs(v1 - v0) / 2)
    return arc((u1 - r, v1 - r), r, 0, 90, n) + arc((u0 + r, v1 - r), r, 90, 180, n) + arc((u0 + r, v0 + r), r, 180, 270, n) + arc((u1 - r, v0 + r), r, 270, 360, n)

def rail(name, f0, f1, top, roll=0.0, c=(0.0, 0.0), mat='anod', base=0.007, pitch=0.010, tooth=0.0048, x=0.0):
    """A slotted accessory rail from f0 to f1 (metres forward), its top face `top` metres from the axis through c (x, y),
    turned `roll` about that axis (0: on top, pi: underneath, -pi/2: on the right side, pi/2: on the left). Real pitch
    (10 mm) and tooth section; the teeth are cut square, the body under them is one piece `base` deep below the slots."""
    cs, sn = math.cos(roll), math.sin(roll)
    def P(u, v, z): return B((c[0] + u * cs - v * sn, c[1] + u * sn + v * cs, z))
    bm = bmesh.new()
    def ex(sec, z0, z1):
        n = len(sec); A = [bm.verts.new(P(u, v, z0)) for u, v in sec]; Z = [bm.verts.new(P(u, v, z1)) for u, v in sec]
        bm.faces.new(A); bm.faces.new(Z[::-1])
        for i in range(n): bm.faces.new((A[i], Z[i], Z[(i + 1) % n], A[(i + 1) % n]))
    t = top
    ex([(-0.0098 + x, t - 0.003), (0.0098 + x, t - 0.003), (0.0078 + x, t - 0.0052), (0.0078 + x, t - 0.003 - base), (-0.0078 + x, t - 0.003 - base), (-0.0078 + x, t - 0.0052)], -f0, -f1)
    tooth_sec = [(-0.0084 + x, t), (0.0084 + x, t), (0.0106 + x, t - 0.0022), (0.0098 + x, t - 0.0031), (-0.0098 + x, t - 0.0031), (-0.0106 + x, t - 0.0022)]
    n = int((f1 - f0 + pitch - tooth + 1e-6) / pitch); pad = ((f1 - f0) - ((n - 1) * pitch + tooth)) / 2
    for k in range(n):
        a = f0 + pad + k * pitch; ex(tooth_sec, -a, -(a + tooth))
    return _obj(name, bm, mat, 0.0, 1, 30)

def cut(ob, cutters, op='DIFFERENCE'):
    """Boolean now (before the bevel, which add() puts on): the cutters are used up."""
    cutters = [c for c in (cutters if isinstance(cutters, (list, tuple)) else [cutters]) if c is not None]
    c = kit.join(cutters, 'cutter'); m = kit.boolean(ob, c, op)
    try: m.material_mode = 'TRANSFER'
    except Exception: pass
    bev = list(ob['bev']); kit.apply(ob); ob['bev'] = bev; kit.remove(c); return ob

def add(ob, grp='body', small=False):
    """Finishes a part (its bevel, hard edges where there is none) and files it under 'body', 'mag' or 'irons'.
    small: left out of the far detail level."""
    if isinstance(ob, (list, tuple)): return [add(o, grp, small) for o in ob]
    bv = ob.get('bev')
    if bv and bv[0] > 0: kit.bevel_mod(ob, bv[0], int(bv[1]), angle=bv[2])
    kit.apply(ob); kit.clean(ob, 2e-6); kit.sharp_by_angle(ob, 50)
    kit.tag(ob, 'detail', 1 if small else 0); kit.tag(ob, 'part', GROUPS.index(grp))
    PARTS.append(ob); return ob

def pin(name, f, y, r, half, mat='steel', out=0.0008, grp='body', seg=10):
    """a cross pin: a head showing on both sides of a body `half` wide each way"""
    add(cyl(name, r, -half - out, half + out, (y, -f), 'x', seg, mat, bevel=0.0004), grp, True)

def loft(name, stations, n=20, p=3.2, mat='poly'):
    """A moulded shell: stations [(f, y bottom, y top, half width), ...] along the gun, each a rounded section
    (a superellipse of power p), joined into one skin and closed at both ends."""
    P = np.zeros((len(stations), n, 3))
    for i, (f, y0, y1, hw) in enumerate(stations):
        yc, hh = (y0 + y1) / 2, (y1 - y0) / 2
        for j in range(n):
            t = 2 * PI * (j + 0.5) / n; c, s = math.cos(t), math.sin(t)
            P[i, j] = (hw * math.copysign(abs(c) ** (2 / p), c), yc + hh * math.copysign(abs(s) ** (2 / p), s), -f)
    ob = kit.from_grid(name, P, True, True, True, MATS[mat], False); ob['bev'] = [0.0, 1.0, 30.0]; return ob

# ------------------------------------------------------------------ parts both rifles share
def rear_sight(f, rt, line, grp='irons'):
    """A flip-up rear sight standing on a rail whose top is at rt: clamp base, two wings, an aperture on the sight line."""
    z = -f
    add(box('rs_base', (0.026, 0.009, 0.03), (0, rt + 0.0045, z), mat='steel', bevel=0.0012), grp)
    add(box('rs_clamp', (0.004, 0.009, 0.026), (-0.0142, rt + 0.0005, z), mat='steel', bevel=0.0008), grp, True)
    add(cyl('rs_bolt', 0.0042, -0.0195, -0.016, (rt + 0.002, z), 'x', 8, 'knurl', bevel=0.0005), grp, True)
    for s in (-1, 1):
        add(side('rs_wing', [(f - 0.007, rt + 0.008), (f + 0.007, rt + 0.008), (f + 0.0035, line + 0.0075), (f - 0.0035, line + 0.0075)], 0.0028, s * 0.0098, mat='steel', bevel=0.0008), grp)
    add(box('rs_bar', (0.0175, 0.0075, 0.003), (0, line - 0.0095, z), mat='steel', bevel=0.0006), grp)
    add(lathe('rs_ring', [(z - 0.0012, 0.0062), (z + 0.0012, 0.0062), (z + 0.0012, 0.0033), (z - 0.0012, 0.0033), (z - 0.0012, 0.0062)], 24, (0, line), 'z', 'steel', False, False), grp)
    add(cyl('rs_knob', 0.0052, 0.0112, 0.0168, (line - 0.0095, z), 'x', 10, 'knurl', bevel=0.0006), grp, True)

def front_sight(f, rt, line, grp='irons'):
    """A flip-up front sight: clamp base, a tower, two ears and a post whose tip is on the sight line."""
    z = -f
    add(box('fs_base', (0.026, 0.009, 0.03), (0, rt + 0.0045, z), mat='steel', bevel=0.0012), grp)
    add(box('fs_clamp', (0.004, 0.009, 0.026), (-0.0142, rt + 0.0005, z), mat='steel', bevel=0.0008), grp, True)
    add(cyl('fs_bolt', 0.0042, -0.0195, -0.016, (rt + 0.002, z), 'x', 8, 'knurl', bevel=0.0005), grp, True)
    add(side('fs_tower', [(f - 0.008, rt + 0.008), (f + 0.008, rt + 0.008), (f + 0.0045, line - 0.012), (f - 0.0045, line - 0.012)], 0.014, mat='steel', bevel=0.001), grp)
    for s in (-1, 1):
        add(side('fs_ear', [(f - 0.0045, line - 0.014), (f + 0.0045, line - 0.014), (f + 0.003, line + 0.0045), (f - 0.003, line + 0.0045)], 0.0024, s * 0.0062, mat='steel', bevel=0.0007), grp)
    add(cyl('fs_post', 0.0011, line - 0.013, line, (0, z), 'y', 6, 'steel', bevel=0.0), grp)

def muzzle_cap(f0, f1, by, grp='body'):
    """The bare threaded muzzle under its knurled thread protector, from the shoulder f0 to the crown f1."""
    add(lathe('thread_cap', [(-f0 - 0.0012, 0.0086), (-f1, 0.0086), (-f1, 0.003), (-f1 + 0.009, 0.003)], 12, (0, by), 'z', 'knurl', True, True, bevel=0.0006), grp)

# ------------------------------------------------------------------ parts both pistols share
def shell(name, stations, n=28, pf=3.2, pb=2.3, mat='poly', cap0=True, cap1=True):
    """A moulded pistol grip: stations [(y, f front strap, f back strap, half width), ...] going DOWN the grip, each a
    level rounded section (a superellipse: power pf on the front half, pb on the rounder back), joined into one skin."""
    P = np.zeros((len(stations), n, 3))
    for i, (y, ff, fb, hw) in enumerate(stations):
        fc, hd = (ff + fb) / 2, (ff - fb) / 2
        for j in range(n):
            t = 2 * PI * (j + 0.5) / n; c, s = math.cos(t), math.sin(t); p = pf if s > 0 else pb
            P[i, j] = (hw * math.copysign(abs(c) ** (2 / p), c), y, -(fc + hd * math.copysign(abs(s) ** (2 / p), s)))
    ob = kit.from_grid(name, P, True, cap0, cap1, MATS[mat], False); ob['bev'] = [0.0, 1.0, 30.0]; return ob

def paint(ob, mat, test):
    """gives the faces whose centre (game space x, y, z) passes test() another material: a textured panel on a moulded part"""
    me = ob.data; me.materials.append(MATS[mat]); k = len(me.materials) - 1
    for p in me.polygons:
        g = kit.G(p.center)
        if test(g[0], g[1], g[2]): p.material_index = k
    return ob

def prebevel(ob):
    """puts the part's bevel on now, so that later cuts (slide serrations) keep crisp edges"""
    bv = list(ob['bev'])
    if bv[0] > 0: kit.bevel_mod(ob, bv[0], int(bv[1]), angle=bv[2]); kit.apply(ob)
    ob['bev'] = [0.0, 1.0, 30.0]; return ob

def checker(pitch, strength=0.7, depth=0.0005):
    """cut checkering: small pyramids `pitch` metres apart, on the diagonals of the gun's side"""
    def p(n):
        y, z = _axis(n, 1), _axis(n, 2); k = 2 * PI / pitch * 0.7071
        a = n.math('SINE', n.math('MULTIPLY', n.math('ADD', y, z), k)); b = n.math('SINE', n.math('MULTIPLY', n.math('SUBTRACT', y, z), k))
        return n.math('MINIMUM', n.math('ABSOLUTE', a), n.math('ABSOLUTE', b)), strength, depth
    return p

def pistol_sights(fr, ff, top, line, half=0.0105, u=False):
    """A pistol's fixed sights on a slide whose top is at `top`: the rear notch (the `irons`: it comes off when an optic
    takes its place) with its rear face at fr, and the front blade (part of the gun) with its rear face at ff. White
    dots, or a white U round the notch. The sight line is at `line`."""
    r = side('rear_sight', [(fr, top - 0.0004), (fr, line + 0.0002), (fr + 0.0065, line + 0.0002), (fr + 0.0185, top + 0.0012), (fr + 0.0185, top - 0.0004)], half * 2, mat='steel', bevel=0.0007)
    cut(r, box('notch', (0.0036, 0.008, 0.03), (0, line - 0.0032 + 0.004, -fr), mat='steel', bevel=0))
    add(r, 'irons')
    zr = -fr
    if u:
        for x, w, y, h in ((-0.0026, 0.0007, line - 0.002, 0.0034), (0.0026, 0.0007, line - 0.002, 0.0034), (0, 0.0059, line - 0.004, 0.0007)):
            add(box('rear_u', (w, h, 0.0003), (x, y, zr + 0.00012), mat='white', bevel=0), 'irons', True)
    else:
        for s in (-1, 1): add(cyl('rear_dot', 0.0011, zr, zr + 0.00028, (s * 0.0053, line - 0.0021), 'z', 10, 'white', bevel=0), 'irons', True)
    add(side('front_sight', [(ff, top - 0.0004), (ff, line), (ff + 0.005, line), (ff + 0.0115, top + 0.0006), (ff + 0.0115, top - 0.0004)], 0.0035, mat='steel', bevel=0.0005))
    add(cyl('front_dot', 0.0011, -ff, -ff + 0.00028, (0, line - 0.002), 'z', 10, 'white', bevel=0), 'body', True)

def pistol_muzzle(f0, f1, by, r_barrel, r_cap, bore, cap_len):
    """The barrel standing out of the slide's nose from f0, threaded, under a knurled thread protector whose front face
    (the crown, f1) is where a muzzle device fits."""
    add(lathe('barrel', [(-f0 + 0.03, r_barrel), (-(f1 - cap_len) + 0.0002, r_barrel)], 20, (0, by), 'z', 'barrel', False, False))
    add(lathe('thread_cap', [(-(f1 - cap_len), r_cap - 0.0006), (-(f1 - cap_len) - 0.0006, r_cap), (-f1 + 0.0006, r_cap), (-f1, r_cap - 0.0006), (-f1, bore), (-f1 + 0.01, bore)], 20, (0, by), 'z', 'knurl', True, True))

# ------------------------------------------------------------------ putting the file together
def _split(ob, val, name):
    o = kit.copy(ob, name); me = o.data; vals = [0] * len(me.polygons); me.attributes['part'].data.foreach_get('value', vals)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i, v in enumerate(vals) if v != val], context='FACES'); bm.to_mesh(me); bm.free(); me.update()
    return o if len(me.polygons) else (kit.remove(o), None)[1]

def _weighted(ob):
    m = ob.modifiers.new('wn', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 60; kit.apply(ob); return ob

def _far(ob):
    for a in list(ob.data.attributes):
        if a.name == 'custom_normal': ob.data.attributes.remove(a)
    kit.sharp_by_angle(ob, 38); return ob

def empty(name, pos, props=None):
    e = kit.link(bpy.data.objects.new(name, None)); e.location = B(pos); e.empty_display_size = 0.01
    for k, v in (props or {}).items(): e[k] = v
    return e

def reticle(pos, r=None, w=None, h=None, mask=False, seg=40):
    """The reticle plane of a sight (docs/WEAPONS.md): facing the eye (+Z), UVs 0..1 across it, the optical axis at the
    UV centre. r: a round lens; w, h: a window. mask = 1 marks a magnifying sight's lens."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); x, y, z = pos
    pts = [(math.cos(2 * PI * i / seg) * r, math.sin(2 * PI * i / seg) * r) for i in range(seg)] if r else [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    hw, hh = (r, r) if r else (w / 2, h / 2)
    f = bm.faces.new([bm.verts.new(B((x + u, y + v, z))) for u, v in pts])
    # (the glTF exporter turns V over, and the game's reticle shader reads the file's V as up: so V is written upside down here)
    for l, (u, v) in zip(f.loops, pts): l[uv].uv = (0.5 + u / hw / 2, 0.5 - v / hh / 2)
    me = bpy.data.meshes.new('reticle'); bm.to_mesh(me); bm.free(); ob = kit.link(bpy.data.objects.new('reticle', me))
    if (ob.data.polygons[0].normal.y > 0): ob.data.flip_normals()     # Blender -Y is game +Z: toward the eye
    me.materials.append(kit.gltf_material('reticle', color=(0.01, 0.01, 0.012), rough=0.1, alpha=0.2))
    if mask: ob['mask'] = 1
    return ob

def export(path, objects):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        if o is not None: o.select_set(False)
    for o in objects:
        o.hide_render = False; o.select_set(True)
        for k in list(o.keys()):
            if k not in ('mask', 'lamp', 'grip'): del o[k]     # (only the contract's properties go out as glTF extras; grip: a fitted ap_grip_r)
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
    log('wrote %s (%d bytes)' % (path, os.path.getsize(path)))

def studio(size=1.0, at=(0, 0, 0)):
    """A neutral studio round `at` (game space): a grey gradient sky for reflections, key, fill and rim lights."""
    sc = bpy.context.scene; w = sc.world or bpy.data.worlds.new('studio'); sc.world = w
    try: w.use_nodes = True
    except Exception: pass
    nt = w.node_tree; nt.nodes.clear(); N = nt.nodes; L = nt.links
    out = N.new('ShaderNodeOutputWorld'); bg = N.new('ShaderNodeBackground'); L.new(bg.outputs[0], out.inputs[0])
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sep.inputs[0])
    ramp = N.new('ShaderNodeValToRGB'); L.new(sep.outputs['Z'], ramp.inputs[0])
    ramp.color_ramp.elements[0].position = 0.42; ramp.color_ramp.elements[0].color = (0.2, 0.205, 0.215, 1)
    ramp.color_ramp.elements[1].position = 0.7; ramp.color_ramp.elements[1].color = (0.95, 0.96, 0.98, 1)
    L.new(ramp.outputs[0], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.45
    a = Vector(at)
    for nm, pos, en, sz in (('key', (1.1, 1.3, -0.9), 90, 1.0), ('fill', (-1.3, 0.5, -0.8), 18, 1.6), ('rim', (0.4, 1.0, 1.4), 90, 0.8), ('low', (0.9, -0.7, -0.3), 8, 1.4)):
        ld = bpy.data.lights.new(nm, 'AREA'); ld.energy = en * size * size; ld.size = sz * size; lo = kit.link(bpy.data.objects.new(nm, ld)); kit._look(lo, tuple(a + Vector(pos) * size), tuple(a))

def render(folder, prefix, views, res=(1280, 720), samples=64):
    """views: [(name, camera position, look at, focal length mm)] in game space. Cycles pictures written as JPEG."""
    os.makedirs(folder, exist_ok=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.render.resolution_x, sc.render.resolution_y = res; sc.render.resolution_percentage = 100; sc.render.film_transparent = False
    sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90
    cd = bpy.data.cameras.new('cam'); cam = kit.link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.005; cd.clip_end = 20
    for name, pos, at, f in views:
        cd.lens = f; kit._look(cam, pos, at); sc.render.filepath = os.path.join(folder, '%s_%s.jpg' % (prefix, name))
        bpy.ops.render.render(write_still=True); log('picture', sc.render.filepath)

def finish(name, path, tex=1024, nodes=None, ratio1=0.4, tris2=None, far_ratio=0.25, density=None, extras=(), views=None, size=1.0, at=(0, 0, 0), angle=50):
    """PARTS -> the file. Guns (tris2 given): <name>_lod0/1/2, mag_lod0/1/2, irons_lod0/1. Attachments: <name>_lod0/1.
    extras: objects exported as they are (the reticle plane, window glass). nodes: {name: position | (position, props)}."""
    tex = int(arg('--tex', tex)); gun = tris2 is not None
    for o in PARTS: o.select_set(False)
    allo = kit.join(list(PARTS), name + '_all'); PARTS.clear()
    log('%s: %d triangles in all' % (name, kit.tris(allo)))
    views = views or [(nm, tuple(Vector(at) + Vector(off) * size), at, 60) for nm, off in (('right', (1.25, 0.2, -0.25)), ('left', (-1.0, 0.35, -0.75)))]
    if PROBE:
        for g, gn in enumerate(GROUPS):
            p = _split(allo, g, 'p')
            if p: log('  %s: %d triangles' % (gn, kit.tris(p))); kit.remove(p)
        studio(size, at); render(PREVIEW, name + '_probe', views, (1100, 620), 24); return None
    kit.unwrap(allo, angle=angle, margin=0.003 if tex >= 1024 else 0.006, density=density)
    maps = kit.bake(allo, tex, samples_ao=24 if FAST else 96, margin=8)
    files = kit.write_maps(maps, WORK, name); mat = kit.gltf_material(name, files)
    allo.data.materials.clear(); allo.data.materials.append(mat)
    for p in allo.data.polygons: p.material_index = 0
    out = []; counts = {}
    for g, gn in enumerate(GROUPS):
        p0 = _split(allo, g, 'tmp')
        if p0 is None: continue
        base = name if gn == 'body' else gn
        l1 = _far(kit.decimate(p0, ratio=ratio1, name=base + '_lod1'))
        l2 = None
        if gun and gn not in SMALL:
            c = kit.copy(p0, 'c'); kit.drop_tagged(c)
            l2 = _far(kit.decimate(c, target_tris=tris2 if gn == 'body' else max(40, int(kit.tris(c) * far_ratio)), name=base + '_lod2')); kit.remove(c)
        p0.name = base + '_lod0'; p0.data.name = p0.name; _weighted(p0)
        for o in (p0, l1, l2):
            if o is not None: out.append(o); counts[o.name] = kit.tris(o)
    kit.remove(allo)
    empties = []
    for k, v in (nodes or {}).items():
        pos, props = (v if isinstance(v[0], (tuple, list)) else (v, None)); empties.append(empty(k, pos, props))
    export(path, out + list(extras) + empties)
    log('%s: %s; textures %d px; file %d bytes' % (name, ', '.join('%s %d' % kv for kv in counts.items()), tex, os.path.getsize(path)))
    # pictures of what the game gets (the baked near level)
    for o in out: o.hide_render = not o.name.endswith('_lod0')
    for o in extras: o.hide_render = o.name == 'reticle'
    studio(size, at); render(PREVIEW, name, views, (1280, 720), 96)
    return counts
