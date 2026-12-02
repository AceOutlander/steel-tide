# The Mag Pouches accessory (chest slot): ONE open-top rifle magazine pouch, which the game draws two or three times
# (js/units/v2/gear.js 'acc.magpouches' `inst`, human.js addAcc: on the sides of a vest, or three across the chest where
# there is none). A nylon sleeve with a bound mouth and two rows of webbing, a ribbed polymer magazine standing out of
# it (base plate up, with a rubber pull loop), and shock-cord retention: two cords from the back over the magazine to a
# pull tab on the front. Its optional part is a chest band of webbing behind the pouch, drawn only where no vest
# carries it. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_magpouches.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_magpouches.glb (meshes _lod0 / _lod1 / _lod2; materials 'acc_magpouches' and
# 'acc_magpouches_opt', one set of baked textures) and acc_magpouches_extro.webp (the nylon in Extro's colour).
# Modelled at x = 0 with its back on the plane z = 0 (the front toward -z), at the height it is worn; skinned half to
# the spine and half to the chest.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_magpouches'
PI = math.pi
Y0, Y1, YM = 1.148, 1.262, 1.300        # the pouch's bottom and mouth, the magazine's top
ZC, HX, HZ = -0.0165, 0.0372, 0.0150    # the pouch's middle plane, half width, half depth

def mats():
    M = {}
    M['nylon'] = ak.m_cloth('nylon', 0x46505a, 0x2c352d, 0.0026)
    M['web'] = ak.m_cloth('web', 0x343b42, 0x1c211f, 0.0018)
    M['bind'] = ak.m_cloth('bind', 0x262b31, 0x151918, 0.0015)
    M['mag'] = ak.m_rubber('mag', 0x24272a, ('X', 0.0105), 0.12, (0.42, 0.58))
    M['plate'] = ak.m_plastic('plate', 0x1a1c1e)
    M['rubber'] = ak.m_rubber('rubber', 0x121314, None, 0.2)
    def cord(n):  # shock cord: a braided sheath with a fleck
        s = n.sep(n.coord()); br = n.math('SINE', n.math('MULTIPLY', n.math('ADD', s['Z'], n.math('MULTIPLY', s['X'], 1.3)), 2 * PI / 0.0022))
        col = n.mix(n.ramp(br, 0.0, 1.0, -0.2, 0.6), kit.srgb(0x15171a), kit.srgb(0x4a4f45))
        return dict(color=col, rough=0.85, metal=0.0, normal=n.bump(br, 0.5, 0.0004))
    M['cord'] = kit.material('cord', cord)
    return M

def build(M):
    parts = []
    def add(o, small=False, strap=False):
        if small: kit.tag(o, 'detail', 1)
        kit.tag(o, 'strap', 1 if strap else 0)
        parts.append(o); return o
    ring = lambda y, hx, hz, n, e=5.0: [Vector((hx * ak.se(math.cos(2 * PI * k / n), e), y, ZC + hz * ak.se(math.sin(2 * PI * k / n), e))) for k in range(n)]
    # ---- the sleeve
    rows = [(Y0, 0.0330, 0.0122), (Y0 + 0.005, 0.0364, 0.0146), (1.200, HX, HZ), (Y1, HX + 0.0003, HZ + 0.0003)]
    NG = 28; G = np.zeros((len(rows), NG, 3))
    for i, (y, hx, hz) in enumerate(rows): G[i] = [p[:] for p in ring(y, hx, hz, NG)]
    add(kit.from_grid('sleeve', G, True, True, True, M['nylon']))
    mp = ring(Y1 - 0.003, HX + 0.0003, HZ + 0.0003, NG); c = Vector((0, Y1 - 0.003, ZC))
    b = kit.ring_strip('mouth', mp, [(p - c) for p in mp], [(-0.0042, -0.0004), (0.0042, -0.0004), (0.0042, 0.0013), (-0.0042, 0.0013)], M['bind']); kit.bevel_mod(b, 0.0006, 1, 40); add(b)
    for y in (1.181, 1.226):  # two rows of webbing across the front, sewn down at the ends and the middle
        xs = np.linspace(-HX + 0.003, HX - 0.003, 9)
        add(kit.strip('webrow', [Vector((x, y, ZC - HZ - 0.0002 - (0.0012 if k % 4 else 0.0))) for k, x in enumerate(xs)], [(0, 0, -1)] * 9, kit.band_profile(0.0245, 0.0016, 0.35, 0.0005), M['web']))
    add(kit.cylinder('drain', 0.0042, 0.0016, 10, kit.frame_y((0, Y0 + 0.016, ZC - HZ - 0.0002), (0, 0, -1)), 0.0005, 1, M['plate']), True)
    # ---- the magazine: a ribbed polymer box, a little curved, its base plate up, a rubber pull loop on it
    mr = [1.205, 1.262, 1.280, YM - 0.001]; MG = np.zeros((len(mr), 20, 3))
    for i, y in enumerate(mr):
        dz = -0.0016 * ((y - 1.205) / 0.095) ** 2
        MG[i] = [(p + Vector((0, 0, dz)))[:] for p in ring(y, 0.0312, 0.0112, 20, 6.0)]
    add(kit.from_grid('magazine', MG, True, True, True, M['mag']))
    add(kit.rbox('baseplate', (0.0672, 0.0072, 0.0262), TM((0, YM + 0.0026, ZC - 0.0016)), 0.0024, 2, M['plate']))
    lp = [Vector((x, y, ZC - 0.0016)) for x, y in ((-0.0200, YM + 0.0050), (-0.0190, YM + 0.0140), (-0.0100, YM + 0.0200), (0.0100, YM + 0.0200), (0.0190, YM + 0.0140), (0.0200, YM + 0.0050))]
    add(kit.sweep('pull', kit.bezier_path(lp, 3), 0.0030, 8, M['rubber'], caps=True, up=(0, 0, 1)))
    # ---- the shock cord: from the back, over the base plate between the loop's legs, down the front to a pull tab
    for s in (-1, 1):
        x = s * 0.0085
        cp = [(x, 1.214, ZC - HZ - 0.0022), (x, 1.240, ZC - HZ - 0.0024), (x, Y1 + 0.002, ZC - HZ - 0.0030), (x, YM - 0.006, ZC - HZ + 0.0008), (x, YM + 0.0078, ZC - 0.0110), (x, YM + 0.0090, ZC - 0.0016),
              (x, YM + 0.0078, ZC + 0.0080), (x, YM - 0.006, -0.0030), (x, Y1 + 0.002, -0.0006), (x, 1.236, -0.0012)]
        add(kit.sweep('cord', kit.bezier_path([Vector(p) for p in cp], 3), 0.0018, 6, M['cord'], caps=True, up=(1, 0, 0)))
    add(kit.rbox('pulltab', (0.0260, 0.0300, 0.0032), TM((0, 1.205, ZC - HZ - 0.0036)), 0.0010, 1, M['web']))
    add(kit.cylinder('bead', 0.0046, 0.0240, 10, kit.frame_y((0, 1.2215, ZC - HZ - 0.0034), (1, 0, 0)), 0.0012, 1, M['plate']), True)
    # ---- the chest band behind it (the optional part: only where no vest carries the pouch)
    add(kit.rbox('band', (0.0940, 0.0440, 0.0030), TM((0, 1.207, -0.0012)), 0.0010, 1, M['web']), False, True)
    return parts

AT = (0, 1.232, ZC)
V = [('front', (0, 1.26, -0.62), AT, 85), ('threequarter', (-0.34, 1.42, -0.48), AT, 85), ('side', (-0.62, 1.27, -0.04), AT, 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-magpouches', V, AT, None); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    if ak.FAST:
        ak.stage(AT, None); ak.shots('acc-magpouches-fast', V, (800, 800), 24); return
    ak.finish(NAME, lo, {'spine': 0.5, 'chest': 0.5}, tex=512, density={'nylon': 1.1, 'mag': 1.0, 'web': 0.9}, lod1=520, lod2=140, opt='strap')
    ak.preview(NAME, 'acc-magpouches', V, AT, None)

main()
