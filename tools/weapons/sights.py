# Steel Tide: the sights rebuilt (Mega Build run 6; item 8 of 5 Dec 2026 rebuilt Red Dot A, Holographic A and Reflex A and added
# the 2x / 2.5x Compact and the 4x Prism: see "item 8" below) -> assets/weapons/att/<file id>.glb
#   blender -b --python tools/weapons/sights.py [-- scope3 ... --probe --preview <folder>]      (no ids: all of them)
# scope3: a variable-power riflescope (the 3x Telescopic's model; any later magnified scope can use the same file): a long
# one-inch tube, a large objective bell, two ring mounts with their bolts, an elevation turret on top and a windage turret
# on the right with numbered scales, a parallax / illumination knob on the left, a numbered power ring in front of the
# eyepiece, coated glass at both ends. Frame and nodes: docs/WEAPONS.md. The origin is the mounting point: the top of the
# rail under the ring mounts. Everything is modelled here: no marks, no maker's names, no logos; the only writing is the
# plain numbers of the scales.
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, cut, add, extrude, kit, PI

# ------------------------------------------------------------------ helpers
def disc(name, r, pos, color, alpha, toward=1, seg=28, rough=0.04):
    """a round pane of coated glass facing the eye (toward = 1) or the target (-1): exported as it is (a `glass*` mesh;
    the game gives it its own see-through material, js/units/v2/guns.js sightGlass)"""
    bm = bmesh.new(); x, y, z = pos
    f = bm.faces.new([bm.verts.new(kit.B((x + math.cos(2 * PI * i / seg) * r, y + math.sin(2 * PI * i / seg) * r, z))) for i in range(seg)])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = kit.link(bpy.data.objects.new(name, me))
    if (me.polygons[0].normal.y > 0) == (toward > 0): me.flip_normals()     # Blender -Y is game +Z: toward the eye
    me.materials.append(kit.gltf_material(name, color=color, rough=rough, metal=0.0, alpha=alpha)); return ob

def pane(name, pts, z, color, alpha, rough=0.04):
    """a flat window pane of any outline [(x, y), ...] at z, facing the eye"""
    bm = bmesh.new(); bm.faces.new([bm.verts.new(kit.B((x, y, z))) for x, y in pts])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = kit.link(bpy.data.objects.new(name, me))
    if me.polygons[0].normal.y > 0: me.flip_normals()
    me.materials.append(kit.gltf_material(name, color=color, rough=rough, metal=0.0, alpha=alpha)); return ob

def gear(name, r, depth, n, t0, t1, plane, c=(0.0, 0.0), mat='knurl', bevel=0.0):
    """a knurled knob: a toothed outline of n grooves pushed along the axis. plane 'xz': axis Y, 'zy': axis X, 'xy': axis Z."""
    pts = []
    for i in range(n * 2):
        a = PI * i / n; rr = r if i % 2 == 0 else r - depth
        pts.append((c[0] + math.cos(a) * rr, c[1] + math.sin(a) * rr))
    return extrude(name, pts, t0, t1, plane, mat=mat, bevel=bevel)

SEG = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg'}
class Marks:
    """Paint-filled scale marks: small flat patches a hair above the surface (baked into the texture as white paint).
    Each is placed in a frame (c: a point on the surface, n: out of it, u: to the reader's right, v: up the digit)."""
    def __init__(self, name): self.bm = bmesh.new(); self.name = name; self.out = []
    def quad(self, F, x0, y0, x1, y1, lift=0.00009):
        c, n, u, v = F; P = lambda x, y: kit.B(tuple(c + n * lift + u * x + v * y))
        f = self.bm.faces.new([self.bm.verts.new(P(x0, y0)), self.bm.verts.new(P(x1, y0)), self.bm.verts.new(P(x1, y1)), self.bm.verts.new(P(x0, y1))]); self.out.append(Vector(kit.B(tuple(n))))
    def tick(self, F, w, h, y=0.0): self.quad(F, -w / 2, y, w / 2, y + h)
    def digit(self, F, ch, h):
        w = h * 0.56; s = h * 0.17; x0, x1 = -w / 2, w / 2; m = h / 2
        seg = dict(a=(x0, h - s, x1, h), d=(x0, 0, x1, s), g=(x0, m - s / 2, x1, m + s / 2), f=(x0, m, x0 + s, h), b=(x1 - s, m, x1, h), e=(x0, 0, x0 + s, m), c=(x1 - s, 0, x1, m))
        for k in SEG[ch]: self.quad(F, *seg[k])
    def done(self, mat='white'):
        me = bpy.data.meshes.new(self.name); self.bm.to_mesh(me); self.bm.free(); ob = kit.link(bpy.data.objects.new(self.name, me))
        me.materials.append(gk.MATS[mat]); ob['bev'] = [0.0, 1.0, 30.0]; add(ob, small=True)
        for p, n in zip(ob.data.polygons, self.out):       # (every patch faces out of its surface, whatever the clean-up made of it)
            if p.normal.dot(n) < 0: p.flip()
        ob.data.update(); return ob

V3 = lambda *a: Vector(a)
def f_top(c, R, a, y):
    """a frame on a knob standing on a Y axis through c (x, z): angle a from the side facing the eye"""
    return (V3(c[0] + math.sin(a) * R, y, c[1] + math.cos(a) * R), V3(math.sin(a), 0, math.cos(a)), V3(math.cos(a), 0, -math.sin(a)), V3(0, 1, 0))
def f_side(c, R, a, x):
    """a frame on a knob lying on an X axis through c (y, z): angle a from the side facing the eye, going over the top"""
    return (V3(x, c[0] + math.sin(a) * R, c[1] + math.cos(a) * R), V3(0, math.sin(a), math.cos(a)), V3(1, 0, 0), V3(0, math.cos(a), -math.sin(a)))
def f_ring(c, R, a, z):
    """a frame on a ring about the Z axis through c (x, y): angle a from the top, read from behind (digits stand toward the muzzle)"""
    return (V3(c[0] + math.sin(a) * R, c[1] + math.cos(a) * R, z), V3(math.sin(a), math.cos(a), 0), V3(math.cos(a), -math.sin(a), 0), V3(0, 0, -1))

def ring_mount(z, cy, R, mat='scope'):
    """one scope ring on its own rail clamp: a base on the rail with a clamp bar and a hex nut on the left, a pillar,
    the ring in two halves joined by flanges, two cap bolts a side"""
    add(box('mount_base', (0.031, 0.011, 0.02), (0, 0.0055, z), mat=mat, bevel=0.0014))
    add(box('mount_clamp', (0.0055, 0.0105, 0.02), (-0.018, 0.0046, z), mat='steel', bevel=0.001), small=True)
    add(cyl('mount_nut', 0.0056, -0.0268, -0.0208, (0.0052, z), 'x', 6, 'steel', bevel=0.0007), small=True)
    add(cyl('mount_stud', 0.0026, -0.0284, -0.0268, (0.0052, z), 'x', 8, 'steel', bevel=0.0003), small=True)
    add(box('mount_pillar', (0.019, cy - R - 0.0105, 0.017), (0, 0.011 + (cy - R - 0.0105) / 2 - 0.001, z), mat=mat, bevel=0.0016))   # (its top stays inside the ring: a tube sight's bore is clear)
    add(lathe('ring', [(z - 0.0085, R + 0.0048), (z + 0.0085, R + 0.0048), (z + 0.0085, R - 0.0002), (z - 0.0085, R - 0.0002), (z - 0.0085, R + 0.0048)], 20, (0, cy), 'z', mat, False, False, bevel=0.0009))
    for s in (-1, 1):
        add(box('ring_flange', (0.0085, 0.0125, 0.017), (s * (R + 0.0068), cy, z), mat=mat, bevel=0.0012))
        add(box('ring_split', (0.0088, 0.0007, 0.0172), (s * (R + 0.0068), cy, z), mat='rubber', bevel=0), small=True)
        for dz in (-0.0044, 0.0044):
            add(cyl('ring_bolt', 0.0024, cy + 0.0052, cy + 0.0069, (s * (R + 0.0072), z + dz), 'y', 6, 'steel', bevel=0), small=True)

# ------------------------------------------------------------------ the riflescope
def scope3():
    """A variable-power riflescope, about 33 cm long: one-inch tube, 40 mm class objective, see the head of this file."""
    cy = 0.040; R = 0.0127
    gk.surface('scope', (0.019, 0.02, 0.022), 0.5, 0.5, wearcol=(0.4, 0.41, 0.43), wear=0.3, grain=(1400, 0.07), scuff=0.35)     # matte black anodising, a little worn on its edges
    gk.surface('coat', (0.035, 0.012, 0.06), 0.05, 0.0, wearcol=(0.02, 0.06, 0.05), wear=0.0, wear_metal=0.0, grain=(300, 0.0), mottle=0.9, dust=0.0, scuff=0.0)   # the dark lens behind the glass
    for z in (-0.046, 0.036): ring_mount(z, cy, R)
    # the body, turned in one piece from the ocular (toward the eye) to the objective bell
    add(lathe('body', [(0.1325, 0.0172), (0.1395, 0.0174), (0.1395, 0.0197), (0.119, 0.0197), (0.118, 0.0191), (0.116, 0.0191), (0.115, 0.0197), (0.0915, 0.0197), (0.0905, 0.0186), (0.073, 0.0186), (0.066, 0.0168), (0.058, R),
                       (-0.066, R), (-0.078, 0.0138), (-0.124, 0.0222), (-0.136, 0.0238), (-0.176, 0.0238), (-0.1775, 0.0232), (-0.179, 0.0238), (-0.1845, 0.0238), (-0.186, 0.0231), (-0.186, 0.0213), (-0.172, 0.0211), (-0.1705, 0.0204)], 36, (0, cy), 'z', 'scope'))
    # the eyepiece: a rubber ring round the rear lens (a RING: nothing may lie between the eye and the lens)
    add(lathe('eyepiece', [(0.129, 0.0214), (0.1445, 0.0214), (0.1445, 0.0176), (0.129, 0.0176), (0.129, 0.0214)], 48, (0, cy), 'z', 'rubber', False, False, bevel=0.0012))
    add(gear('focus_ring', 0.0206, 0.0005, 22, 0.1195, 0.1285, 'xy', (0, cy), 'scope'))
    # the power ring: knurled, with a raised fin to turn it by, its numbers on the smooth band behind the knurling
    add(gear('power_ring', 0.0212, 0.0008, 26, 0.0745, 0.0895, 'xy', (0, cy), 'knurl'))
    add(side('power_fin', [(-0.0885, cy + 0.0205), (-0.0885, cy + 0.0262), (-0.0775, cy + 0.0262), (-0.0755, cy + 0.0205)], 0.0056, mat='knurl', bevel=0.0012), small=True)
    add(cyl('lens_rear', 0.0171, 0.1326, 0.1331, (0, cy), 'z', 24, 'coat', bevel=0))
    add(cyl('lens_front', 0.0206, -0.1712, -0.1706, (0, cy), 'z', 24, 'coat', bevel=0))
    # the turret saddle and its three knobs
    zs = -0.005
    add(box('saddle', (0.0305, 0.0305, 0.036), (0, cy, zs), mat='scope', bevel=0.0065, seg=2))
    Rk = 0.0112
    for nm, plane, ax, sgn in (('elev', 'xz', 'y', 1), ('wind', 'zy', 'x', 1)):
        c2 = (0, zs) if ax == 'y' else (cy, zs); o = cy if ax == 'y' else 0.0
        if plane == 'zy': gc = (zs, cy)
        else: gc = (0, zs)
        add(cyl(nm + '_base', 0.0128, o + 0.0145, o + 0.0172, c2, ax, 20, 'scope', bevel=0.0005))
        add(cyl(nm + '_scale', Rk, o + 0.0172, o + 0.0232, c2, ax, 24, 'scope', bevel=0))
        add(gear(nm + '_knob', 0.0124, 0.0007, 20, o + 0.0232, o + 0.0318, plane, gc, 'knurl'))
        add(cyl(nm + '_cap', 0.0112, o + 0.0318, o + 0.0332, c2, ax, 20, 'scope', bevel=0.0005))
        add(cyl(nm + '_cap_slot', 0.0045, o + 0.0332, o + 0.0336, c2, ax, 8, 'steel', bevel=0.0002), small=True)
        M = Marks(nm + '_marks'); fr = f_top if ax == 'y' else f_side
        for i in range(40):
            a = 2 * PI * i / 40; long_ = i % 4 == 0
            F = fr(c2 if ax == 'y' else (cy, zs), Rk, a, o + 0.0174)
            if ax == 'y': M.tick(F, 0.00034, 0.0017 if long_ else 0.001)
            else: M.quad(F, 0.0, -0.00017, 0.0017 if long_ else 0.001, 0.00017)
        for i in range(10):
            a = 2 * PI * i / 10
            if ax == 'y': M.digit(fr(c2, Rk, a, o + 0.0196), str(i), 0.0029)
            else:
                c, n, u, v = fr((cy, zs), Rk, a, o + 0.0212); M.digit((c - v * 0.00145, n, u, v), str(i), 0.0029)
        M.done()
    # the parallax / illumination knob on the left: wider, in two steps, a battery cap in its end
    add(cyl('para_base', 0.0138, -0.0172, -0.0145, (cy, zs), 'x', 20, 'scope', bevel=0.0005))
    add(cyl('para_scale', 0.0142, -0.0222, -0.0172, (cy, zs), 'x', 24, 'scope', bevel=0))
    add(gear('para_knob', 0.0152, 0.0008, 22, -0.0298, -0.0222, 'zy', (zs, cy), 'knurl'))
    add(gear('illum_knob', 0.0118, 0.0006, 16, -0.0362, -0.0298, 'zy', (zs, cy), 'knurl'))
    add(cyl('illum_cap', 0.0098, -0.0374, -0.0362, (cy, zs), 'x', 20, 'scope', bevel=0.0004))
    add(box('illum_coin_slot', (0.0005, 0.0012, 0.011), (-0.0374, cy, zs), mat='steel', bevel=0), small=True)
    M = Marks('para_marks')
    for i in range(24):
        a = 2 * PI * i / 24; F = f_side((cy, zs), 0.0142, a, -0.0176); M.quad(F, -(0.0016 if i % 3 == 0 else 0.0009), -0.00017, 0.0, 0.00017)
    for i, ch in enumerate('12345678'):
        c, n, u, v = f_side((cy, zs), 0.0142, 2 * PI * i / 8, -0.0206); M.digit((c - v * 0.0013, n, u, v), ch, 0.0026)
    M.done()
    # index marks on the saddle under each scale, the power ring's numbers and its index dot on the ocular
    M = Marks('index_marks')
    M.tick(f_top((0, zs), 0.0129, 0.0, cy + 0.0148), 0.0005, 0.0022)
    for i, ch in enumerate('345679'):
        M.digit(f_ring((0, cy), 0.0197, math.radians(-62 + i * 25), 0.0972), ch, 0.0034)
    for i in range(11): M.tick(f_ring((0, cy), 0.0197, math.radians(-62 + i * 12.5), 0.0925), 0.0004, 0.0012 if i % 2 == 0 else 0.0007, 0.0)
    M.quad(f_ring((0, cy), 0.0197, 0.0, 0.103), -0.0007, -0.0007, 0.0007, 0.0007)
    M.done()
    # small things: the objective's thread ring, a nitrogen-fill screw on the saddle
    add(cyl('fill_screw', 0.0024, cy - 0.0158, cy - 0.0151, (0.006, zs + 0.008), 'y', 8, 'steel', bevel=0.0003), small=True)
    zr = 0.1338
    ex = [gk.reticle((0, cy, zr), r=0.0172, mask=True),
          disc('glass_rear', 0.0171, (0, cy, 0.1334), (0.05, 0.035, 0.11), 0.5, 1, 32),
          disc('glass_front', 0.0206, (0, cy, -0.1716), (0.035, 0.07, 0.12), 0.55, -1, 32)]
    views = [('front', (0.16, 0.1, -0.52), (0, cy, -0.03), 60), ('quarter', (0.34, 0.2, 0.34), (0, cy, -0.02), 60), ('left', (-0.36, 0.16, 0.26), (0, cy, -0.02), 60), ('top', (0.05, 0.5, 0.12), (0, cy, -0.02), 60)]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, zr + 0.08)}, extras=ex, size=0.5, at=(0, cy, -0.02), views=views, ratio1=0.34)

# ------------------------------------------------------------------ the pistol red dots (p_<variant id>)
# A miniature sight that sits FLUSH on the slide where the rear sight stood: a thin mounting plate, a low body with the
# emitter behind the window, and a protective hood, thicker over the top and raked back at the front, round a real pane
# of coated glass. Three housings on one plan: p_reflex_a (a curved-top window), p_reflex_c (a square window, the battery
# in a tube along the right side), p_reddot_b (a round window). Everything behind the window stays under the line from
# the eye (arm's length away) to the window's lower edge. No wider than a slide but for the side battery.
def pistol_dot(kind):
    arc = gk.arc; W = 0.0246; hw = W / 2; ho = hw + 0.0005; y0 = 0.0022; deck = 0.0078; wy0 = 0.0088; wh = 0.0172; wy1 = wy0 + wh; cy = wy0 + wh / 2; zf = -0.0225; zb = -0.0085
    gk.surface('dotblk', (0.018, 0.019, 0.021), 0.52, 0.45, wearcol=(0.38, 0.39, 0.41), wear=0.32, grain=(1400, 0.08), scuff=0.3)
    if kind == 'a':      # curved top
        r = 0.0062; ww = 0.0205; top = wy1 + 0.0036
        win = [(-ww / 2, wy0), (ww / 2, wy0)] + arc((ww / 2 - r, wy1 - r), r, 0, 90, 6) + arc((-ww / 2 + r, wy1 - r), r, 90, 180, 6)
        ro = r + 0.0022; outer = [(-ho, y0), (ho, y0)] + arc((ho - ro, top - ro), ro, 0, 90, 6) + arc((-ho + ro, top - ro), ro, 90, 180, 6)
    elif kind == 'c':    # square, boxy
        ww = 0.0202; top = wy1 + 0.0034
        win = gk.rrect(-ww / 2, wy0, ww / 2, wy1, 0.0014, 3)
        outer = [(-ho, y0), (ho, y0), (ho, top - 0.0022), (ho - 0.0022, top), (-ho + 0.0022, top), (-ho, top - 0.0022)]
    else:                # round
        rw = 0.0098; cy = wy0 + rw; wy1 = wy0 + 2 * rw; top = wy1 + 0.0034; ww = 2 * rw; R = rw + 0.0026
        win = arc((0, cy), rw, 0, 360, 25)[:-1]
        outer = [(-ho, y0), (ho, y0), (ho, cy - 0.004)] + arc((0, cy + 0.0006), R + 0.0004, 8, 172, 15) + [(-ho, cy - 0.004)]
    add(box('plate', (W + 0.0008, y0, 0.047), (0, y0 / 2, 0.0005), mat='steel', bevel=0.0006))
    add(side('body', [(-0.0235, y0), (-0.0235, deck - 0.0016), (-0.0215, deck), (0.0225, deck), (0.0225, y0)], W, mat='dotblk', bevel=0.0009, seg=2))
    # the hood: one piece, raked back at the front, thick over the top; the window is cut through it
    h = side('hood', [(0.0085, deck - 0.001), (0.0085, top + 0.001), (0.0168, top + 0.001), (0.0218, deck - 0.001)], W + 0.004, mat='dotblk', bevel=0.0007)
    cut(h, extrude('hood_outer', outer, -0.03, 0.0, 'xy', mat='dotblk', bevel=0), 'INTERSECT')
    cut(h, extrude('hood_window', win, -0.03, 0.0, 'xy', mat='dotblk', bevel=0))
    add(h)
    # the emitter: a small window looking forward out of a low block at the back of the deck
    add(box('emitter_block', (0.0085, 0.0014, 0.007), (0, deck + 0.0005, 0.0125), mat='dotblk', bevel=0.0005), small=True)
    add(box('emitter', (0.0044, 0.0012, 0.0008), (0, deck + 0.0005, 0.0088), mat='lens', bevel=0), small=True)
    # adjustment screws (slotted): elevation on top of the hood, windage on its right wall
    add(cyl('adjust_top', 0.0026, top - 0.0002, top + 0.0005, (0, -0.0128), 'y', 10, 'steel', bevel=0.0002), small=True)
    add(box('adjust_top_slot', (0.0042, 0.0003, 0.0007), (0, top + 0.0005, -0.0128), mat='rubber', bevel=0), small=True)
    add(cyl('adjust_side', 0.0024, hw - 0.0002, hw + 0.0005, (wy0 + 0.0045, -0.0128), 'x', 10, 'steel', bevel=0.0002), small=True)
    add(box('adjust_side_slot', (0.0003, 0.0007, 0.004), (ho + 0.0005, wy0 + 0.0045, -0.0128), mat='rubber', bevel=0), small=True)
    # the two plate screws either side of the emitter
    for s in (-1, 1): add(cyl('plate_screw', 0.0021, deck - 0.0002, deck + 0.0004, (s * 0.0078, 0.0165), 'y', 6, 'steel', bevel=0), small=True)
    # the brightness button on the left wall of the body
    add(box('button', (0.0012, 0.0034, 0.0075), (-hw - 0.0004, 0.0052, 0.004), mat='rubber', bevel=0.0005), small=True)
    if kind == 'c':      # the battery in a tube along the right side, its slotted cap at the back
        add(cyl('battery_tube', 0.0047, -0.012, 0.012, (hw + 0.0036, 0.0058), 'z', 14, 'dotblk', bevel=0.0005))
        add(cyl('battery_cap', 0.0051, 0.012, 0.0152, (hw + 0.0036, 0.0058), 'z', 14, 'knurl', bevel=0.0005), small=True)
        add(box('battery_slot', (0.006, 0.0008, 0.0005), (hw + 0.0036, 0.0058, 0.0152), mat='rubber', bevel=0), small=True)
    else:                # a coin-slot battery cap let into the deck behind the emitter (a) or into the right wall (b)
        if kind == 'a':
            add(cyl('battery_cap', 0.0068, deck - 0.0002, deck + 0.0006, (0, 0.0015), 'y', 16, 'knurl', bevel=0.0003), small=True)
            add(box('battery_slot', (0.0085, 0.0003, 0.0009), (0, deck + 0.0006, 0.0015), mat='rubber', bevel=0), small=True)
            add(box('button_r', (0.0012, 0.0034, 0.0075), (hw + 0.0004, 0.0052, 0.004), mat='rubber', bevel=0.0005), small=True)
        else:
            add(cyl('battery_cap', 0.0026, hw - 0.0002, hw + 0.0012, (0.005, 0.006), 'x', 14, 'knurl', bevel=0.0003, sy=2.2), small=True)
    wc = (0, (wy0 + wy1) / 2, -0.0152)
    ex = [gk.reticle((0, cy, -0.014), r=ww / 2) if kind == 'b' else gk.reticle((0, cy, -0.014), w=ww, h=wy1 - wy0),
          pane('glass', win, -0.0158, (0.2, 0.3, 0.34), 0.15)]
    views = [('front', (0.035, 0.03, -0.12), (0, 0.014, 0), 60), ('quarter', (0.075, 0.055, 0.085), (0, 0.014, 0), 60)]
    return dict(tex=512, nodes={'ap_eye': (0, cy, 0.14)}, extras=ex, size=0.13, at=(0, 0.014, 0), views=views)

def p_reflex_a(): return pistol_dot('a')
def p_reflex_c(): return pistol_dot('c')
def p_reddot_b(): return pistol_dot('b')

# ------------------------------------------------------------------ the rifle sights (one file each: <variant id>.glb)
def clamp(length, width=0.034, bolts=(0.0,), mat='dotblk'):
    """a rail clamp under a sight: a base on the rail, a clamp bar on the left, a slotted cross-bolt through each"""
    add(box('base', (width, 0.011, length), (0, 0.0055, 0), mat=mat, bevel=0.0015))
    add(box('clamp_bar', (0.005, 0.012, length * 0.8), (-width / 2 - 0.0015, 0.0035, 0), mat='steel', bevel=0.001), small=True)
    for z in bolts:
        add(cyl('cross_bolt', 0.0048, -width / 2 - 0.0085, -width / 2 - 0.004, (0.0045, z), 'x', 10, 'steel', bevel=0.0006), small=True)
        add(box('bolt_slot', (0.0006, 0.0012, 0.0085), (-width / 2 - 0.0085, 0.0045, z), mat='rubber', bevel=0), small=True)
        add(cyl('cross_bolt_end', 0.0034, width / 2, width / 2 + 0.0022, (0.0045, z), 'x', 6, 'steel', bevel=0.0004), small=True)

def raised(kind, k, lift):
    """the miniature's housing made k times the size and stood `lift` above the rail (the mount is added by the caller)"""
    from mathutils import Matrix
    o = pistol_dot(kind); M = Matrix.Translation((0, 0, lift)) @ Matrix.Scale(k, 4)
    for ob in list(gk.PARTS) + list(o['extras']): ob.data.transform(M); ob.data.update()
    cy = o['nodes']['ap_eye'][1] * k + lift
    o.update(tex=1024, nodes={'ap_eye': (0, cy, 0.14)}, size=0.2, at=(0, cy * 0.6, 0),
             views=[('front', (0.06, 0.05, -0.2), (0, cy * 0.6, 0), 60), ('quarter', (0.13, 0.09, 0.14), (0, cy * 0.6, 0), 60)])
    return o

def reddot_b():
    """Red Dot B: a round window on a tall box mount: two battery doors in the mount's rear face, a knob on its right"""
    lift = 0.031; o = raised('b', 1.5, lift); clamp(0.064, 0.036, (-0.018, 0.018))
    add(box('mount', (0.0335, lift - 0.011 + 0.001, 0.058), (0, 0.011 + (lift - 0.011) / 2, 0.002), mat='dotblk', bevel=0.0022, seg=2))
    for s in (-1, 1):
        add(box('door', (0.0125, 0.0135, 0.0012), (s * 0.0075, 0.0212, 0.0312), mat='dotblk', bevel=0.0005), small=True)
        add(cyl('door_screw', 0.0016, 0.0318, 0.0322, (s * 0.0075, 0.0165), 'z', 6, 'steel', bevel=0), small=True)
    add(cyl('mount_knob', 0.0052, 0.0167, 0.0215, (0.021, 0.004), 'x', 12, 'knurl', bevel=0.0006), small=True)
    return o

def tube(cy, prof, seg=32, mat='dotblk'):
    """a sight tube the eye looks through: a hollow turned ring (both caps off), prof going round its section"""
    add(lathe('tube', prof + [prof[0]], seg, (0, cy), 'z', mat, False, False, bevel=0.0006))

def reddot_c():
    """Red Dot C: a longer tube in two ring mounts, turrets on top and on the right, a big illumination dial low on the left"""
    gk.surface('dotblk', (0.018, 0.019, 0.021), 0.52, 0.45, wearcol=(0.38, 0.39, 0.41), wear=0.32, grain=(1400, 0.08), scuff=0.3)
    cy = 0.042; R = 0.015
    for z in (-0.024, 0.026): ring_mount(z, cy, R, 'dotblk')
    tube(cy, [(0.05, 0.0138), (0.05, 0.0186), (0.04, 0.0186), (0.038, R), (-0.036, R), (-0.04, 0.0196), (-0.054, 0.0196), (-0.054, 0.0138)])
    add(cyl('elev_base', 0.0092, cy + 0.0142, cy + 0.0175, (0, 0.001), 'y', 16, 'dotblk', bevel=0.0005))
    add(gear('elev_knob', 0.0088, 0.0006, 18, cy + 0.0175, cy + 0.0275, 'xz', (0, 0.001), 'knurl'))
    add(cyl('wind_base', 0.0092, 0.0142, 0.0175, (cy, 0.001), 'x', 16, 'dotblk', bevel=0.0005))
    add(gear('wind_knob', 0.0088, 0.0006, 18, 0.0175, 0.0275, 'zy', (0.001, cy), 'knurl'))
    dy = cy - 0.009; dz = 0.001
    add(cyl('dial_boss', 0.0085, -0.0195, -0.012, (dy, dz), 'x', 14, 'dotblk', bevel=0.0005))
    add(gear('dial', 0.013, 0.0009, 22, -0.0305, -0.0195, 'zy', (dz, dy), 'knurl'))
    add(cyl('dial_face', 0.0105, -0.0312, -0.0305, (dy, dz), 'x', 18, 'dotblk', bevel=0.0003), small=True)
    add(box('dial_pointer', (0.0005, 0.0085, 0.0012), (-0.0313, dy + 0.004, dz), mat='red', bevel=0), small=True)
    M = Marks('dial_marks')
    for i in range(11): M.quad(f_side((dy, dz), 0.0131, math.radians(-150 + i * 30), -0.0212), -0.0012 if i % 2 else -0.002, -0.0002, 0.0, 0.0002)
    M.done()
    ex = [gk.reticle((0, cy, -0.04), r=0.0137), disc('glass', 0.0138, (0, cy, -0.046), (0.2, 0.3, 0.34), 0.16, 1, 28)]
    views = [('front', (0.08, 0.06, -0.26), (0, 0.035, 0), 60), ('quarter', (0.17, 0.11, 0.19), (0, 0.035, 0), 60)]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, 0.15)}, extras=ex, size=0.26, at=(0, 0.035, 0), views=views)

def reflex_c():
    """Reflex C: a small boxy housing round a square window, the battery in a tube along its right side, on a short clamp"""
    o = raised('c', 1.35, 0.011); clamp(0.066, 0.034, (0.004,)); return o

def reflex_b():
    """Reflex B: a round window in a ring, a box on its left side with a screw, a small post at the back of the rail"""
    o = raised('b', 1.55, 0.011); clamp(0.074, 0.034, (0.0,))
    add(box('side_box', (0.013, 0.02, 0.028), (-0.0262, 0.0235, -0.012), mat='dotblk', bevel=0.002, seg=2))
    add(cyl('side_box_screw', 0.0042, -0.0342, -0.0327, (0.0235, -0.012), 'x', 8, 'steel', bevel=0.0004), small=True)
    add(box('side_box_slot', (0.0004, 0.001, 0.0064), (-0.0342, 0.0235, -0.012), mat='rubber', bevel=0), small=True)
    add(box('rail_post', (0.0062, 0.0055, 0.0062), (0, 0.0258, 0.0318), mat='steel', bevel=0.0008), small=True)   # (low: under the line of sight)
    return o

def holo_x(kind):
    """Holo B, C and D on the plan of Holo A. b: a rounder window over a rear face with a minus and a plus button. c: a wide,
    low armoured housing with slanted wings and an angular button on each side. d: a tall hooded window on a riser."""
    gk.surface('dotblk', (0.018, 0.019, 0.021), 0.52, 0.45, wearcol=(0.38, 0.39, 0.41), wear=0.32, grain=(1400, 0.08), scuff=0.3)
    arc = gk.arc
    hw, cy, ww, wh, rw, ro, z1 = dict(b=(0.0235, 0.0605, 0.036, 0.034, 0.008, 0.009, 0.04), c=(0.0315, 0.054, 0.052, 0.03, 0.004, 0.006, 0.046), d=(0.0215, 0.078, 0.034, 0.04, 0.005, 0.007, 0.05))[kind]
    wy0 = cy - wh / 2; wy1 = cy + wh / 2; top = wy1 + 0.0045
    clamp(0.08, 0.036 if kind != 'c' else 0.04, (-0.022, 0.022))
    h = side('housing', [(0.004, 0.0105), (0.004, top + 0.001), (z1 - 0.008, top + 0.001), (z1, wy0 + 0.004), (z1, 0.0105)], hw * 2 + 0.004, mat='dotblk', bevel=0.0008)
    if kind == 'c':     # chamfered top corners, the sides slanting out to the wings
        outer = [(-hw + 0.004, 0.01), (hw - 0.004, 0.01), (hw, 0.03), (hw, top - 0.007), (hw - 0.007, top), (-hw + 0.007, top), (-hw, top - 0.007), (-hw, 0.03)]
    elif kind == 'd':   # a narrow riser under a wider hooded head
        rz = 0.014; outer = [(-rz, 0.01), (rz, 0.01), (rz, wy0 - 0.012), (hw, wy0 - 0.006)] + arc((hw - ro, top - ro), ro, 0, 90, 5) + arc((-hw + ro, top - ro), ro, 90, 180, 5) + [(-hw, wy0 - 0.006), (-rz, wy0 - 0.012)]
    else:
        outer = [(-hw, 0.01), (hw, 0.01)] + arc((hw - ro, top - ro), ro, 0, 90, 5) + arc((-hw + ro, top - ro), ro, 90, 180, 5)
    cut(h, extrude('h_outer', outer, -0.07, 0.02, 'xy', mat='dotblk', bevel=0), 'INTERSECT')
    win = gk.rrect(-ww / 2, wy0, ww / 2, wy1, rw, 4)
    cut(h, extrude('h_window', win, -0.07, 0.02, 'xy', mat='dotblk', bevel=0))
    add(h)
    add(side('rear_box', [(-0.034, 0.0105), (-0.034, 0.0175), (-0.03, 0.021), (0.005, 0.021), (0.005, 0.0105)], 0.034, mat='dotblk', bevel=0.0018, seg=2))
    zf = -0.0038      # the rear face under the window
    if kind == 'b':     # the minus and plus buttons, a paint-filled sign on each, a small screw in each corner
        for s in (-1, 1):
            add(box('button', (0.0135, 0.0105, 0.0016), (s * 0.0102, 0.0325, zf), mat='rubber', bevel=0.0006), small=True)
            add(box('sign_bar', (0.0062, 0.0011, 0.0004), (s * 0.0102, 0.0325, zf + 0.001), mat='white', bevel=0), small=True)
            for y in (0.0245, 0.0405): add(cyl('face_screw', 0.0017, zf - 0.0002, zf + 0.0006, (s * 0.0195, y), 'z', 6, 'steel', bevel=0), small=True)
        add(box('sign_upright', (0.0011, 0.0062, 0.0004), (0.0102, 0.0325, zf + 0.001), mat='white', bevel=0), small=True)
        add(cyl('battery_cap', 0.008, hw - 0.0004, hw + 0.0052, (0.028, -0.024), 'x', 16, 'knurl', bevel=0.0008), small=True)
    elif kind == 'c':   # slanted armour wings, an angular button on each, two screws in the rear face
        for s in (-1, 1):
            add(extrude('wing', [(s * (hw - 0.001), 0.012), (s * (hw + 0.0065), 0.02), (s * (hw + 0.0065), 0.034), (s * (hw - 0.001), 0.042)][::s], -0.04, 0.0, 'xy', mat='dotblk', bevel=0.001))
            add(extrude('wing_button', [(s * (hw + 0.006), 0.0225), (s * (hw + 0.0082), 0.0245), (s * (hw + 0.0082), 0.0305), (s * (hw + 0.006), 0.0325)][::s], -0.028, -0.012, 'xy', mat='rubber', bevel=0.0005), small=True)
            add(cyl('face_screw', 0.0022, zf - 0.0002, zf + 0.0007, (s * 0.021, 0.03), 'z', 6, 'steel', bevel=0), small=True)
        add(box('face_plate', (0.02, 0.011, 0.0012), (0, 0.03, zf), mat='dotblk', bevel=0.0005), small=True)
    else:               # the battery housing across the back of the head, a lever on the riser
        add(cyl('battery', 0.0078, -hw - 0.003, hw + 0.003, (wy0 - 0.0105, 0.004), 'x', 14, 'dotblk', bevel=0.0007))
        add(cyl('battery_cap', 0.0084, hw + 0.003, hw + 0.0062, (wy0 - 0.0105, 0.004), 'x', 14, 'knurl', bevel=0.0006), small=True)
        add(box('riser_lever', (0.004, 0.006, 0.024), (-0.016, 0.03, -0.02), mat='steel', bevel=0.001), small=True)
        for z in (-0.012, -0.034): add(cyl('riser_bolt', 0.0026, 0.0138, 0.0152, (0.03, z), 'x', 6, 'steel', bevel=0.0003), small=True)
    for z in (-0.014, -0.03): add(cyl('adjuster', 0.003, -hw - 0.0013, -hw + 0.0003, (cy - 0.004, z), 'x', 10, 'steel', bevel=0.0004), small=True)
    ex = [gk.reticle((0, cy, -0.03), w=ww, h=wh), pane('glass', win, -0.033, (0.2, 0.3, 0.34), 0.15)]
    views = [('front', (0.1, 0.09, -0.34), (0, 0.045, -0.01), 60), ('quarter', (0.21, 0.15, 0.25), (0, 0.045, -0.01), 60)]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, 0.15 if kind == 'd' else 0.13)}, extras=ex, size=0.34, at=(0, 0.045, -0.01), views=views)

def acog():
    """1.5x prism sight: a compact moulded body, ocular and hooded objective with coated glass, a light-gathering fibre
    along the top, two knurled thumbscrews on the mount, knurled adjuster caps on top and on the right."""
    gk.surface('dotblk', (0.018, 0.019, 0.021), 0.52, 0.45, wearcol=(0.38, 0.39, 0.41), wear=0.32, grain=(1400, 0.08), scuff=0.3)
    gk.surface('coat', (0.035, 0.012, 0.06), 0.05, 0.0, wearcol=(0.02, 0.06, 0.05), wear=0.0, wear_metal=0.0, grain=(300, 0.0), mottle=0.9, dust=0.0, scuff=0.0)
    cy = 0.034
    add(box('base', (0.031, 0.012, 0.066), (0, 0.006, 0), mat='dotblk', bevel=0.0015))
    add(box('base_bar', (0.005, 0.011, 0.054), (-0.018, 0.0045, 0), mat='steel', bevel=0.001), small=True)
    for z in (-0.018, 0.018):
        add(gear('thumbscrew', 0.0066, 0.0006, 14, -0.0285, -0.0205, 'zy', (z, 0.006), 'knurl'), small=True)
        add(cyl('cross_bolt_end', 0.0034, 0.0155, 0.0177, (0.006, z), 'x', 6, 'steel', bevel=0.0004), small=True)
    add(lathe('ocular', [(0.0455, 0.0135), (0.05, 0.0138), (0.05, 0.0168), (0.03, 0.0172), (0.01, 0.0165)], 36, (0, cy), 'z', 'dotblk', bevel=0.0006))
    # (a RING: a solid plug here would cap the lens and the eye would see rubber, not the world)
    add(lathe('ocular_ring', [(0.036, 0.0178), (0.0505, 0.0178), (0.0505, 0.0166), (0.036, 0.0166), (0.036, 0.0178)], 40, (0, cy), 'z', 'rubber', False, False, bevel=0.0008))
    add(cyl('lens_rear', 0.0134, 0.0448, 0.0453, (0, cy), 'z', 28, 'coat', bevel=0))
    add(gk.loft('housing', [(-0.014, 0.012, 0.052, 0.017), (0.0, 0.012, 0.056, 0.0178), (0.02, 0.012, 0.056, 0.0178), (0.026, 0.016, 0.051, 0.016)], 16, 5.0, 'dotblk'))
    add(lathe('objective', [(-0.022, 0.016), (-0.03, 0.0178), (-0.056, 0.0178), (-0.058, 0.0168), (-0.058, 0.0148), (-0.046, 0.0146)], 24, (0, cy), 'z', 'dotblk', bevel=0.0006))
    add(cyl('lens_front', 0.0145, -0.0462, -0.0457, (0, cy), 'z', 24, 'coat', bevel=0))
    for s in (-1, 1):
        for z in (-0.006, 0.002, 0.01): add(box('rib', (0.0014, 0.022, 0.0032), (s * 0.0181, cy, z), mat='dotblk', bevel=0.0005), small=True)
    add(box('fibre_bed', (0.011, 0.005, 0.04), (0, 0.0575, -0.014), mat='dotblk', bevel=0.0012))
    add(cyl('fibre', 0.0031, -0.032, 0.004, (0, 0.0607), 'z', 8, 'red', bevel=0.0006))
    for z in (-0.03, 0.002): add(box('fibre_band', (0.0085, 0.0045, 0.003), (0, 0.0607, z), mat='dotblk', bevel=0.0006), small=True)
    add(gear('adjust_top', 0.0074, 0.0005, 14, 0.055, 0.0618, 'xz', (0, 0.014), 'knurl'), small=True)
    add(gear('adjust_side', 0.0074, 0.0005, 14, 0.017, 0.0242, 'zy', (-0.004, 0.036), 'knurl'), small=True)
    zr = 0.0462
    ex = [gk.reticle((0, cy, zr), r=0.0135, mask=True), disc('glass_rear', 0.0134, (0, cy, 0.0457), (0.05, 0.035, 0.11), 0.5, 1, 28), disc('glass_front', 0.0145, (0, cy, -0.0466), (0.12, 0.04, 0.03), 0.55, -1, 24)]
    views = [('front', (0.07, 0.06, -0.24), (0, 0.03, 0), 60), ('quarter', (0.16, 0.1, 0.17), (0, 0.03, 0), 60)]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, zr + 0.068)}, extras=ex, size=0.24, at=(0, 0.03, 0), views=views)


# ------------------------------------------------------------------ item 8: the five clean optics (5 Dec 2026)
# Red Dot, Holographic and Reflex (the A variant of each type: Red Dot A, Holographic A, Reflex A keep their ids, so saves
# keep working), the 2x and 2.5x Compact and the 4x Prism. Our own designs, no names or logos. Each sits LOW on the rail:
# the optical axis (ap_eye's height, the centre of the reticle plane) 36-40 mm over the rail's top, about where an M4's
# iron sights look. A clear pane or lens, a thin TINTED EDGE round it (`glass_edge`: drawn by the game's sight glass,
# its own colour and alpha the tint), the reticle plane just behind the glass (the eye sees the reticle only through it).
def glass_ring(name, outer, inner, z, color, alpha):
    """a flat ring of glass between two outlines of as many points (the tinted edge of a pane), facing the eye"""
    bm = bmesh.new(); O = [bm.verts.new(kit.B((x, y, z))) for x, y in outer]; I = [bm.verts.new(kit.B((x, y, z))) for x, y in inner]; n = len(O)
    for i in range(n): bm.faces.new((O[i], O[(i + 1) % n], I[(i + 1) % n], I[i]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = kit.link(bpy.data.objects.new(name, me))
    for p in me.polygons:
        if p.normal.y > 0: p.flip()
    me.materials.append(kit.gltf_material(name, color=color, rough=0.04, metal=0.0, alpha=alpha)); return ob

def circle(c, r, n=32): return [(c[0] + math.cos(2 * PI * i / n) * r, c[1] + math.sin(2 * PI * i / n) * r) for i in range(n)]
EDGE = (0.09, 0.2, 0.26)     # the tint of a pane's edge: a cool blue-green, as coated glass looks seen through its edge
def blk(): gk.surface('dotblk', (0.018, 0.019, 0.021), 0.52, 0.45, wearcol=(0.38, 0.39, 0.41), wear=0.32, grain=(1400, 0.08), scuff=0.3)

def reddot_a():
    """Red Dot: a small tube sight. A short tube 37 mm long, a little wider at the lens, a low saddle on a one-bolt clamp,
    a capped elevation turret on top, the brightness dial on the right (the battery is under its cap), a windage cap on
    the left. The bore narrows toward the eye, from 25 mm at the lens to 19.6 at the rear rim: seen from the eye the
    inside wall lies edge-on, so the eye sees the lens through a thin rim, not down a tunnel."""
    blk(); cy = 0.036
    clamp(0.046, 0.03, (0.0,))
    add(box('saddle', (0.017, cy - 0.0158 - 0.0105 + 0.002, 0.028), (0, 0.0105 + (cy - 0.0158 - 0.0105) / 2, 0.0), mat='dotblk', bevel=0.0015))
    tube(cy, [(0.018, 0.0098), (0.018, 0.0133), (0.0152, 0.0142), (-0.011, 0.0152), (-0.0135, 0.0164), (-0.019, 0.0164), (-0.019, 0.0126)], 40)
    add(cyl('elev_base', 0.0075, cy + 0.0148, cy + 0.0172, (0, 0.0), 'y', 18, 'dotblk', bevel=0.0004))
    add(gear('elev_cap', 0.0068, 0.0004, 18, cy + 0.0172, cy + 0.0218, 'xz', (0, 0.0), 'knurl'))
    add(cyl('dial_base', 0.0088, 0.0148, 0.0175, (cy, 0.0), 'x', 18, 'dotblk', bevel=0.0004))
    add(gear('dial', 0.0092, 0.0006, 20, 0.0175, 0.0235, 'zy', (0.0, cy), 'knurl'))
    add(cyl('dial_cap', 0.0072, 0.0235, 0.0242, (cy, 0.0), 'x', 18, 'dotblk', bevel=0.0003), small=True)
    add(box('dial_slot', (0.0005, 0.0012, 0.009), (0.0243, cy, 0.0), mat='rubber', bevel=0), small=True)
    add(cyl('wind_cap', 0.0062, -0.0205, -0.0148, (cy, 0.0), 'x', 16, 'knurl', bevel=0.0005), small=True)
    M = Marks('dial_marks')
    for i in range(9): M.quad(f_side((cy, 0.0), 0.0093, math.radians(-120 + i * 30), 0.0176), 0.0, -0.0002, 0.0014 if i % 2 == 0 else 0.0008, 0.0002)
    M.done()
    zg = -0.0165; rg = 0.0122
    ex = [gk.reticle((0, cy, zg + 0.0025), r=rg - 0.0004), disc('glass', rg - 0.0016, (0, cy, zg), (0.2, 0.3, 0.34), 0.12, 1, 40),
          glass_ring('glass_edge', circle((0, cy), rg, 40), circle((0, cy), rg - 0.0016, 40), zg, EDGE, 0.5)]
    views = [('front', (0.07, 0.06, -0.22), (0, 0.028, 0), 60), ('quarter', (0.15, 0.1, 0.16), (0, 0.028, 0), 60), ('eye', (0.0, cy, 0.14), (0, cy, -0.05), 40)]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, 0.14)}, extras=ex, size=0.2, at=(0, 0.028, 0), views=views)

def holo_a():
    """Holographic: a rectangular window 33 x 27.5 mm (a fifth of the aimed view's height, gunfiles.node.mjs) under a hood that is thicker over the top, the body below it low
    and narrow, the battery across the front, minus and plus buttons on the rear face, a two-bolt clamp."""
    blk(); arc = gk.arc; hw = 0.02; cy = 0.04; ww = 0.033; wh = 0.0275; wy0 = cy - wh / 2; wy1 = cy + wh / 2; top = wy1 + 0.0042; ro = 0.0055
    clamp(0.07, 0.034, (-0.02, 0.018))
    # the hood: one piece round the window, raked back at the front, the window cut through it
    h = side('hood', [(0.006, 0.0105), (0.006, top + 0.001), (0.034, top + 0.001), (0.044, wy0 + 0.002), (0.044, 0.0105)], hw * 2 + 0.004, mat='dotblk', bevel=0.0008)
    outer = [(-hw, 0.0105), (hw, 0.0105)] + arc((hw - ro, top - ro), ro, 0, 90, 5) + arc((-hw + ro, top - ro), ro, 90, 180, 5)
    cut(h, extrude('h_outer', outer, -0.06, 0.02, 'xy', mat='dotblk', bevel=0), 'INTERSECT')
    win = gk.rrect(-ww / 2, wy0, ww / 2, wy1, 0.003, 4)
    cut(h, extrude('h_window', win, -0.06, 0.02, 'xy', mat='dotblk', bevel=0))
    add(h)
    # the body behind, low: under the line from the eye to the window's lower edge
    add(side('rear_box', [(-0.03, 0.0105), (-0.03, 0.0185), (-0.027, 0.0215), (0.0065, 0.0215), (0.0065, 0.0105)], 0.033, mat='dotblk', bevel=0.0016, seg=2))
    for s in (-1, 1):       # minus and plus on the rear face, a paint-filled sign on each
        add(box('button', (0.011, 0.0065, 0.0016), (s * 0.0085, 0.016, 0.0303), mat='rubber', bevel=0.0006), small=True)
        add(box('sign_bar', (0.0048, 0.0009, 0.0004), (s * 0.0085, 0.016, 0.0313), mat='white', bevel=0), small=True)
    add(box('sign_upright', (0.0009, 0.0048, 0.0004), (0.0085, 0.016, 0.0313), mat='white', bevel=0), small=True)
    # the battery across the front, its knurled cap on the right
    add(cyl('battery', 0.0064, -hw - 0.001, hw + 0.001, (0.0185, -0.05), 'x', 16, 'dotblk', bevel=0.0006))
    add(gear('battery_cap', 0.0068, 0.0004, 16, hw + 0.001, hw + 0.0055, 'zy', (-0.05, 0.0185), 'knurl'), small=True)
    add(box('battery_web', (hw * 2, 0.008, 0.008), (0, 0.0145, -0.046), mat='dotblk', bevel=0.001))
    for z in (-0.016, -0.03): add(cyl('adjuster', 0.0026, hw + 0.0015, hw + 0.003, (cy - 0.006, z), 'x', 10, 'steel', bevel=0.0003), small=True)
    add(cyl('adjuster_top', 0.0026, top, top + 0.0014, (0.0, -0.024), 'y', 10, 'steel', bevel=0.0003), small=True)
    zg = -0.034; e = 0.0016
    ex = [gk.reticle((0, cy, zg + 0.003), w=ww, h=wh), pane('glass', gk.rrect(-ww / 2 + e, wy0 + e, ww / 2 - e, wy1 - e, 0.0016, 4), zg, (0.2, 0.3, 0.34), 0.12),
          glass_ring('glass_edge', win, gk.rrect(-ww / 2 + e, wy0 + e, ww / 2 - e, wy1 - e, 0.0016, 4), zg, EDGE, 0.5)]
    views = [('front', (0.09, 0.08, -0.3), (0, 0.032, -0.01), 60), ('quarter', (0.19, 0.13, 0.22), (0, 0.032, -0.01), 60), ('eye', (0.0, cy, 0.13), (0, cy, -0.05), 40)]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, 0.125)}, extras=ex, size=0.28, at=(0, 0.032, -0.01), views=views)

def reflex_a():
    """Reflex: a small open sight. A low deck on a one-bolt clamp, a thin frame (2 mm walls) round a window with a curved
    top, the emitter at the back of the deck, the brightness button on the left, an elevation screw in the frame's top."""
    blk(); arc = gk.arc; ww = 0.026; wy0 = 0.0168; wy1 = 0.0378; cy = (wy0 + wy1) / 2; r = 0.0065; t = 0.0021; deck = 0.0152
    clamp(0.054, 0.03, (0.004,))
    add(side('deck', [(0.026, 0.0105), (0.026, deck - 0.0012), (0.023, deck), (-0.022, deck), (-0.025, deck - 0.002), (-0.025, 0.0105)], 0.028, mat='dotblk', bevel=0.0009, seg=2))
    win = [(-ww / 2, wy0), (ww / 2, wy0)] + arc((ww / 2 - r, wy1 - r), r, 0, 90, 7) + arc((-ww / 2 + r, wy1 - r), r, 90, 180, 7)
    ro = r + t; outer = [(-ww / 2 - t, deck - 0.001), (ww / 2 + t, deck - 0.001)] + arc((ww / 2 + t - ro, wy1 + t - ro), ro, 0, 90, 7) + arc((-ww / 2 - t + ro, wy1 + t - ro), ro, 90, 180, 7)
    h = side('frame', [(0.012, deck - 0.001), (0.012, wy1 + t + 0.001), (0.0175, wy1 + t + 0.001), (0.0215, deck - 0.001)], ww + 2 * t + 0.002, mat='dotblk', bevel=0.0005)
    cut(h, extrude('f_outer', outer, -0.03, 0.0, 'xy', mat='dotblk', bevel=0), 'INTERSECT')
    cut(h, extrude('f_window', win, -0.03, 0.0, 'xy', mat='dotblk', bevel=0))
    add(h)
    add(box('emitter_block', (0.008, 0.0022, 0.0065), (0, deck + 0.0011, 0.014), mat='dotblk', bevel=0.0005), small=True)
    add(box('emitter', (0.0036, 0.0012, 0.0007), (0, deck + 0.0011, 0.0106), mat='lens', bevel=0), small=True)
    add(box('button', (0.0012, 0.0032, 0.0068), (-0.0146, 0.0128, 0.004), mat='rubber', bevel=0.0005), small=True)
    add(cyl('battery_cap', 0.0058, deck - 0.0002, deck + 0.0005, (0, -0.004), 'y', 16, 'knurl', bevel=0.0003), small=True)
    add(box('battery_slot', (0.0072, 0.0003, 0.0008), (0, deck + 0.0005, -0.004), mat='rubber', bevel=0), small=True)
    add(cyl('adjust_top', 0.0022, wy1 + t - 0.0002, wy1 + t + 0.0004, (0, -0.0155), 'y', 10, 'steel', bevel=0.0002), small=True)
    zg = -0.0148; e = 0.0014
    inner = [(-ww / 2 + e, wy0 + e), (ww / 2 - e, wy0 + e)] + arc((ww / 2 - r, wy1 - r), r - e, 0, 90, 7) + arc((-ww / 2 + r, wy1 - r), r - e, 90, 180, 7)
    ex = [gk.reticle((0, cy, zg + 0.0016), w=ww, h=wy1 - wy0), pane('glass', inner, zg, (0.2, 0.3, 0.34), 0.12), glass_ring('glass_edge', win, inner, zg, EDGE, 0.5)]
    views = [('front', (0.06, 0.05, -0.2), (0, 0.022, 0), 60), ('quarter', (0.13, 0.09, 0.14), (0, 0.022, 0), 60), ('eye', (0.0, cy, 0.14), (0, cy, -0.05), 40)]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, 0.14)}, extras=ex, size=0.18, at=(0, 0.022, 0), views=views)

def mount_block(z0, z1, cy, R):
    """a magnifier's integrated low mount: a block from the rail up under the body, a clamp bar on the left with two
    knurled thumb nuts, the cross-bolts' ends on the right"""
    L = z1 - z0; zc = (z0 + z1) / 2
    add(box('mount', (0.03, 0.012, L), (0, 0.006, zc), mat='dotblk', bevel=0.0015))
    add(box('mount_web', (0.018, cy - R - 0.011 + 0.002, L * 0.8), (0, 0.011 + (cy - R - 0.011) / 2, zc), mat='dotblk', bevel=0.0015))
    add(box('clamp_bar', (0.005, 0.011, L * 0.85), (-0.0175, 0.0045, zc), mat='steel', bevel=0.001), small=True)
    for z in (zc - L * 0.28, zc + L * 0.28):
        add(gear('thumb_nut', 0.0058, 0.0005, 14, -0.027, -0.02, 'zy', (z, 0.005), 'knurl'), small=True)
        add(cyl('bolt_end', 0.003, 0.015, 0.017, (0.005, z), 'x', 6, 'steel', bevel=0.0003), small=True)

def magnifier_glass(cy, zr, rr, zf, rf):
    """a magnifier's two lenses (the rear one just in front of the reticle plane, which masks), each with a tinted edge"""
    e = 0.0018
    return [gk.reticle((0, cy, zr), r=rr, mask=True), disc('glass_rear', rr - e, (0, cy, zr - 0.0005), (0.05, 0.035, 0.11), 0.45, 1, 36),
            glass_ring('glass_rear_edge', circle((0, cy), rr, 36), circle((0, cy), rr - e, 36), zr - 0.0005, EDGE, 0.6),
            disc('glass_front', rf - e, (0, cy, zf), (0.035, 0.07, 0.12), 0.5, -1, 36), glass_ring('glass_front_edge', circle((0, cy), rf, 36), circle((0, cy), rf - e, 36), zf, EDGE, 0.6)]

def compact(power):
    """2x / 2.5x Compact: a short scope on an integrated low mount. Rubber eyepiece ring, a 26 mm body with a flat-topped
    turret saddle (capped elevation on top, windage on the right), a slightly flared objective with a short sunshade.
    The 2.5x is 10 mm longer and its power is painted on the left of the saddle (a plain number, nothing else)."""
    blk(); gk.surface('coat', (0.035, 0.012, 0.06), 0.05, 0.0, wearcol=(0.02, 0.06, 0.05), wear=0.0, wear_metal=0.0, grain=(300, 0.0), mottle=0.9, dust=0.0, scuff=0.0)
    cy = 0.038; R = 0.013; k = 0.01 if power > 2 else 0.0
    zb = 0.05; zf = -0.05 - k          # the rear (eye) end and the front end
    mount_block(-0.026 - k / 2, 0.022, cy, R)
    add(lathe('body', [(zb - 0.012, 0.0158), (zb - 0.016, 0.0152), (0.026, R + 0.0002), (-0.024 - k, R + 0.0002), (zf + 0.014, 0.0158), (zf + 0.001, 0.0163), (zf, 0.0158), (zf, 0.0143), (zf + 0.012, 0.0141)], 36, (0, cy), 'z', 'dotblk', cap0=False, bevel=0.0005))
    add(lathe('eyepiece', [(zb - 0.0125, 0.0166), (zb, 0.0166), (zb, 0.0146), (zb - 0.0125, 0.0146), (zb - 0.0125, 0.0166)], 40, (0, cy), 'z', 'rubber', False, False, bevel=0.001))
    add(cyl('lens_rear', 0.0145, zb - 0.0135, zb - 0.013, (0, cy), 'z', 28, 'coat', bevel=0))
    add(cyl('lens_front', 0.0141, zf + 0.0112, zf + 0.0117, (0, cy), 'z', 28, 'coat', bevel=0))
    zs = -0.002 - k / 2
    add(box('saddle', (0.031, 0.029, 0.026), (0, cy, zs), mat='dotblk', bevel=0.0045, seg=2))
    add(cyl('elev_base', 0.0078, cy + 0.0142, cy + 0.0162, (0, zs), 'y', 18, 'dotblk', bevel=0.0004))
    add(gear('elev_cap', 0.0074, 0.0004, 18, cy + 0.0162, cy + 0.021, 'xz', (0, zs), 'knurl'))
    add(cyl('wind_base', 0.0078, 0.0152, 0.0172, (cy, zs), 'x', 18, 'dotblk', bevel=0.0004))
    add(gear('wind_cap', 0.0074, 0.0004, 18, 0.0172, 0.022, 'zy', (zs, cy), 'knurl'))
    M = Marks('power_mark')
    F = (V3(-0.0156, cy, zs), V3(-1, 0, 0), V3(0, 0, 1), V3(0, 1, 0))
    if power > 2:
        c, n, u, v = F; M.digit((c - u * 0.0036 - v * 0.0022, n, u, v), '2', 0.0044); M.quad((c - v * 0.0022, n, u, v), -0.0005, 0, 0.0005, 0.001); M.digit((c + u * 0.0036 - v * 0.0022, n, u, v), '5', 0.0044)
    else:
        c, n, u, v = F; M.digit((c - v * 0.0022, n, u, v), '2', 0.0044)
    M.done()
    zr = zb - 0.0128
    ex = magnifier_glass(cy, zr, 0.0145, zf + 0.0109, 0.0141)
    views = [('front', (0.09, 0.07, -0.3), (0, 0.03, 0), 60), ('quarter', (0.19, 0.12, 0.2), (0, 0.03, 0), 60), ('left', (-0.2, 0.1, 0.1), (0, 0.03, 0), 60)]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, zr + 0.07)}, extras=ex, size=0.26, at=(0, 0.03, 0), views=views)

def compact2(): return compact(2)
def compact25(): return compact(2.5)

def prism4():
    """4x Prism: a compact prism scope. An eight-sided body (the prism housing), wider than it is round, stepping down to
    a rubber-ringed eyepiece behind and out to a hooded objective in front, a flat top strip with the elevation cap, the
    windage cap on the right, on an integrated low mount with two thumb nuts."""
    blk(); gk.surface('coat', (0.035, 0.012, 0.06), 0.05, 0.0, wearcol=(0.02, 0.06, 0.05), wear=0.0, wear_metal=0.0, grain=(300, 0.0), mottle=0.9, dust=0.0, scuff=0.0)
    cy = 0.04; zb = 0.052; zf = -0.072
    mount_block(-0.034, 0.03, cy, 0.017)
    add(lathe('prism_body', [(0.028, 0.0145), (0.024, 0.0188), (-0.026, 0.0188), (-0.032, 0.0168)], 8, (0, cy), 'z', 'dotblk', bevel=0.0012, sx=1.12, a0=PI / 8))
    add(lathe('ocular', [(zb - 0.013, 0.0162), (zb - 0.016, 0.0158), (0.028, 0.0148), (0.022, 0.0146)], 32, (0, cy), 'z', 'dotblk', cap0=False, bevel=0.0005))
    add(lathe('eyepiece', [(zb - 0.0125, 0.0172), (zb, 0.0172), (zb, 0.0152), (zb - 0.0125, 0.0152), (zb - 0.0125, 0.0172)], 40, (0, cy), 'z', 'rubber', False, False, bevel=0.001))
    add(cyl('lens_rear', 0.0152, zb - 0.0135, zb - 0.013, (0, cy), 'z', 28, 'coat', bevel=0))
    add(lathe('objective', [(-0.03, 0.0166), (-0.036, 0.0178), (zf + 0.004, 0.0182), (zf + 0.001, 0.0187), (zf, 0.0182), (zf, 0.0166), (zf + 0.014, 0.0164)], 32, (0, cy), 'z', 'dotblk', bevel=0.0005))
    add(cyl('lens_front', 0.0164, zf + 0.0136, zf + 0.0141, (0, cy), 'z', 28, 'coat', bevel=0))
    add(box('top_strip', (0.012, 0.004, 0.044), (0, cy + 0.0198, -0.002), mat='dotblk', bevel=0.0008))
    add(cyl('elev_base', 0.0072, cy + 0.0218, cy + 0.0232, (0, -0.008), 'y', 18, 'dotblk', bevel=0.0004))
    add(gear('elev_cap', 0.0068, 0.0004, 18, cy + 0.0232, cy + 0.0274, 'xz', (0, -0.008), 'knurl'))
    add(cyl('wind_base', 0.0072, 0.0205, 0.022, (cy, -0.008), 'x', 18, 'dotblk', bevel=0.0004))
    add(gear('wind_cap', 0.0068, 0.0004, 18, 0.022, 0.0262, 'zy', (-0.008, cy), 'knurl'))
    for s in (-1, 1):
        for z in (0.008, 0.0, -0.008): add(box('rib', (0.0012, 0.012, 0.0026), (s * 0.0212, cy - 0.002, 0.0145 + z), mat='dotblk', bevel=0.0004), small=True)
    zr = zb - 0.0128
    ex = magnifier_glass(cy, zr, 0.0152, zf + 0.0133, 0.0164)
    views = [('front', (0.1, 0.08, -0.34), (0, 0.032, -0.01), 60), ('quarter', (0.21, 0.14, 0.22), (0, 0.032, -0.01), 60), ('left', (-0.22, 0.1, 0.1), (0, 0.032, -0.01), 60)]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, zr + 0.072)}, extras=ex, size=0.3, at=(0, 0.032, -0.01), views=views)

def holo_b(): return holo_x('b')
def holo_c(): return holo_x('c')
def holo_d(): return holo_x('d')

BUILD = dict(scope3=scope3, p_reflex_a=p_reflex_a, p_reflex_c=p_reflex_c, p_reddot_b=p_reddot_b, holo_a=holo_a, reflex_a=reflex_a, reddot_b=reddot_b, reddot_a=reddot_a, reddot_c=reddot_c,
             holo_b=holo_b, holo_c=holo_c, holo_d=holo_d, reflex_b=reflex_b, reflex_c=reflex_c, acog=acog,
             compact2=compact2, compact25=compact25, prism4=prism4)
if __name__ == '__main__':
    ids = [a for a in gk.ARGS if a in BUILD] or list(BUILD)
    for i in ids:
        gk.reset(); o = BUILD[i]()
        gk.finish(i, os.path.join(gk.OUT, 'att', i + '.glb'), o['tex'], o['nodes'], ratio1=o.get('ratio1', 0.45), extras=o.get('extras', ()), size=o['size'], at=o['at'], views=o.get('views'))
