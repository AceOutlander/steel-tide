# The Dog Tags accessory (detail slot): two stamped steel identity tags on a ball chain. The tags lie on the top of the
# chest, one over the other and a little askew, each with a rolled rim and rows of stamped characters (plain bars: no
# real text); the lower one wears a black rubber silencer. A short ring of chain holds them on the long chain, which
# runs up both sides of the chest and goes in under the collar. Fictional: no real markings.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_dogtags.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_dogtags.glb (meshes _lod0 / _lod1 / _lod2, one baked material; one colourway: it has no
# cloth). Skinned to the chest. Modelled in game space on the top of the Fleet fatigues' plate carrier (measured in the
# game with tools/tests/accshots.js probe(): its front leans back 0.39 m a metre there, 0.151 m in front of the body's
# axis at the tags' middle); the game moves it for the other uniforms (gear.js 'acc.dogtags' `chest`, human.js addAcc).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_dogtags'
PI = math.pi
SL = 0.39; KS = 1 / math.sqrt(1 + SL * SL)
zs = lambda y: -0.1625 + (y - 1.38) * SL          # the carrier's front at height y
XV, YV, NV = Vector((1, 0, 0)), Vector((0, KS, SL * KS)), Vector((0, SL * KS, -KS))   # across, up the surface, out of it
def P(c, lx, ly, lz, roll=0.0):
    ca, sa = math.cos(roll), math.sin(roll); return c + XV * (lx * ca - ly * sa) + YV * (lx * sa + ly * ca) + NV * lz
def outline(w, h, r, n=5):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, PI / 2), (-w / 2 + r, -h / 2 + r, PI), (w / 2 - r, -h / 2 + r, 1.5 * PI)):
        pts += [(cx + r * math.cos(a0 + PI / 2 * k / n), cy + r * math.sin(a0 + PI / 2 * k / n)) for k in range(n + 1)]
    return pts
def prism(name, pts, c, roll, z0, z1, mat, bevel=0.0003):
    n = len(pts); co = np.array([P(c, x, y, z, roll)[:] for z in (z0, z1) for x, y in pts])
    o = kit.mesh_object(name, co, [list(range(n)), list(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(o.data); bm.free()
    if bevel: kit.bevel_mod(o, bevel, 1, 40)
    return o

def mats():
    M = {}
    M['steel'] = ak.m_metal('steel', (0.50, 0.51, 0.52), (0.80, 0.81, 0.82), (0.2, 0.4))
    M['stamp'] = ak.m_metal('stamp', (0.30, 0.31, 0.32), (0.55, 0.56, 0.57), (0.3, 0.5))
    M['chain'] = ak.m_metal('chain', (0.45, 0.46, 0.47), (0.78, 0.79, 0.80), (0.22, 0.4))
    M['rubber'] = ak.m_rubber('rubber', 0x101112, None, 0.15)
    return M

def build(M):
    parts = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        parts.append(o); return o
    W, H = 0.029, 0.051; O = outline(W, H, 0.0075)
    for k, (cx, cy, roll, z0) in enumerate(((0.004, 1.4085, -0.10, 0.0008), (-0.004, 1.4125, 0.13, 0.0034))):
        c = Vector((cx, cy, zs(cy)))
        add(prism('tag', O, c, roll, z0, z0 + 0.0014, M['steel']))
        rim = [P(c, x, y, z0 + 0.0007, roll) for x, y in O]; mid = P(c, 0, 0, z0 + 0.0007, roll)
        pr = [(-0.0019, -0.0010), (0.0019, -0.0010), (0.0019, 0.0016), (-0.0019, 0.0016)] if k == 0 else [(-0.0011, -0.0006), (0.0011, -0.0006), (0.0011, 0.0006), (-0.0011, 0.0006)]
        add(kit.ring_strip('rim', rim, [(p - mid) for p in rim], pr, M['rubber'] if k == 0 else M['steel']))
        for i, (ly, w) in enumerate(((0.0100, 0.017), (0.0045, 0.013), (-0.0010, 0.018), (-0.0065, 0.011), (-0.0120, 0.015))):   # the stamped rows
            x0 = -0.0095; add(prism('row', [(x0, ly - 0.0012), (x0 + w, ly - 0.0012), (x0 + w, ly + 0.0012), (x0, ly + 0.0012)], c, roll, z0 + 0.0014, z0 + 0.0017, M['stamp'], 0.0), True)
    # the short ring of chain through both tags, and the long chain up to the collar on both sides
    top = Vector((0.0, 1.4395, zs(1.4395)))
    ring = [top + YV * (0.0048 * math.cos(a) - 0.0030) + NV * (0.0026 + 0.0048 * math.sin(a)) for a in np.linspace(0, 2 * PI, 22)[:-1]]
    beads = lambda k, s: 1.3 if k % 2 == 0 else 0.62
    add(kit.sweep('ring', ring + [ring[0]], 0.0011, 5, M['chain'], caps=False, ribs=beads))
    side = [(0.0, 1.4425, zs(1.4425) - 0.0030), (0.010, 1.452, -0.1310), (0.020, 1.463, -0.1200), (0.030, 1.476, -0.0990), (0.040, 1.489, -0.0830), (0.049, 1.500, -0.0680), (0.056, 1.510, -0.0480)]
    for s in (-1, 1):
        pts = kit.resample(kit.bezier_path([Vector((s * x, y, z)) for x, y, z in side], 4), 0.0013)
        add(kit.sweep('chain', pts, 0.0011, 5, M['chain'], caps=True, ribs=beads))
    return parts

AT = (0, 1.43, -0.14)
V = [('front', (0.0, 1.50, -0.75), AT, 85), ('threequarter', (0.42, 1.56, -0.62), AT, 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-dogtags', V, AT, None, nations=()); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    if ak.FAST:
        ak.stage(AT, None); ak.shots('acc-dogtags-fast', V[:2], (800, 800), 24); return
    ak.finish(NAME, lo, {'chest': 1.0}, tex=256, density={'steel': 1.4, 'stamp': 1.2}, lod1=500, lod2=120, nations=())
    ak.preview(NAME, 'acc-dogtags', V, AT, None, nations=())

main()
