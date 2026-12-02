# The Grenade Pouches accessory (chest slot): ONE grenade pouch, which the game draws twice (js/units/v2/gear.js
# 'acc.grenades' `inst`, human.js addAcc: on the sides of a vest, or on the chest where there is none). A rounded
# nylon cup sewn to a backing panel holds a hand grenade whose rounded body shows above it; a rounded flap comes over
# the top from the back and closes on the front with a side-release buckle; the fuze, the safety lever down the side
# and the pull ring show beside the flap. Its optional part is a chest band of webbing behind the pouch, drawn only
# where no vest carries it. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_grenades.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_grenades.glb (meshes _lod0 / _lod1 / _lod2; materials 'acc_grenades' and
# 'acc_grenades_opt', one set of baked textures) and acc_grenades_extro.webp (the nylon in Extro's colour). Modelled at
# x = 0 with its back on the plane z = 0 (the front toward -z), at the height it is worn; skinned half to the spine and
# half to the chest.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_grenades'
PI = math.pi
YC, ZC, RG = 1.200, -0.0350, 0.0300     # the grenade's middle (height, out from the back), its radius

def mats():
    M = {}
    M['nylon'] = ak.m_cloth('nylon', 0x46505a, 0x2c352d, 0.0026)
    M['web'] = ak.m_cloth('web', 0x343b42, 0x1c211f, 0.0018)
    M['bind'] = ak.m_cloth('bind', 0x262b31, 0x151918, 0.0015)
    M['body'] = ak.m_plastic('body', 0x3a4630, (0.42, 0.58), 900, 0.35)
    M['metal'] = ak.m_metal('metal', (0.16, 0.165, 0.17), (0.3, 0.305, 0.31), (0.34, 0.5))
    M['plate'] = ak.m_plastic('plate', 0x1a1c1e)
    M['lever'] = ak.m_plastic('lever', 0x2c3526, (0.4, 0.55), 1400, 0.4)
    return M

def build(M):
    parts = []
    def add(o, small=False, strap=False):
        if small: kit.tag(o, 'detail', 1)
        kit.tag(o, 'strap', 1 if strap else 0)
        parts.append(o); return o
    GM = TM((0, YC, ZC))
    # ---- the grenade: a rounded body with a seam, the fuze, the safety lever, the pull ring
    prof = [(0.0100, -0.0390), (0.0200, -0.0350), (0.0270, -0.0240), (RG, -0.0060), (RG + 0.0008, -0.0020), (RG + 0.0008, 0.0020), (RG, 0.0060), (0.0265, 0.0230), (0.0180, 0.0340), (0.0120, 0.0380)]
    add(kit.revolve('grenade', prof, 22, GM, M['body'], cap0=True, cap1=True))
    add(kit.cylinder('fuze', 0.0112, 0.0200, 14, GM @ TM((0, 0.0470, 0)), 0.0016, 2, M['metal']))
    add(kit.rbox('fuzehead', (0.0260, 0.0090, 0.0190), GM @ TM((0, 0.0600, 0)), 0.0024, 2, M['metal']))
    lv = [Vector((x, YC + y, ZC)) for x, y in ((-0.0080, 0.0655), (-0.0200, 0.0640), (-0.0290, 0.0520), (-0.0345, 0.0300), (-0.0350, 0.0050), (-0.0325, -0.0150))]
    lz = kit.bezier_path(lv, 3); lc = Vector((0, YC + 0.005, ZC))
    add(kit.strip('lever', lz, [(p - lc) for p in lz], kit.band_profile(0.0110, 0.0016, 0.3, 0.0), M['lever']))
    rc = Vector((0.0215, YC + 0.0560, ZC - 0.004)); rp = [rc + Vector((0.0105 * math.cos(2 * PI * k / 14), 0.0105 * math.sin(2 * PI * k / 14) * 0.9, -0.0105 * math.sin(2 * PI * k / 14) * 0.45)) for k in range(15)]
    add(kit.sweep('ring', rp, 0.0012, 6, M['metal'], caps=False), True)
    # ---- the pouch: a backing panel, a rounded cup round the lower half, a bound rim
    add(kit.rbox('backing', (0.0720, 0.1040, 0.0040), TM((0, YC + 0.004, -0.0022)), 0.0014, 1, M['nylon']))
    cup = lambda y, k, n=26: [Vector(((RG + 0.0034) * k * ak.se(math.cos(2 * PI * j / n), 2.6), y, ZC + 0.0015 + (RG + 0.0034) * min(1.0, k * 1.04) * ak.se(math.sin(2 * PI * j / n), 2.6))) for j in range(n)]
    rows = [(YC - 0.0425, 0.42), (YC - 0.0385, 0.72), (YC - 0.0280, 0.92), (YC - 0.0080, 1.0), (YC + 0.0090, 1.0)]
    G = np.zeros((len(rows), 26, 3))
    for i, (y, k) in enumerate(rows): G[i] = [p[:] for p in cup(y, k)]
    add(kit.from_grid('cup', G, True, True, False, M['nylon']))
    mp = cup(YC + 0.0070, 1.0); c = Vector((0, YC + 0.0070, ZC))
    b = kit.ring_strip('rim', mp, [(p - c) for p in mp], [(-0.0040, -0.0004), (0.0040, -0.0004), (0.0040, 0.0013), (-0.0040, 0.0013)], M['bind']); kit.bevel_mod(b, 0.0006, 1, 40); add(b)
    # ---- the rounded flap: from the backing over the fuze and down the front to a side-release buckle
    fp = [(0, YC + 0.0300, -0.0045), (0, YC + 0.0620, -0.0080), (0, YC + 0.0730, -0.0220), (0, YC + 0.0730, ZC - 0.004), (0, YC + 0.0600, ZC - 0.0200), (0, YC + 0.0380, ZC - 0.0300), (0, YC + 0.0120, ZC - RG - 0.0050), (0, YC - 0.0060, ZC - RG - 0.0052)]
    fn = [(0, 0.2, -1), (0, 0.6, -0.8), (0, 1, -0.3), (0, 1, -0.2), (0, 0.8, -0.6), (0, 0.5, -0.85), (0, 0.15, -1), (0, 0, -1)]
    fz = kit.bezier_path([Vector(p) for p in fp], 3); n = len(fz); fi = np.linspace(0, len(fp) - 1, n)
    nn = [Vector(fn[int(math.floor(i))]).lerp(Vector(fn[min(len(fn) - 1, int(math.floor(i)) + 1)]), i - math.floor(i)) for i in fi]
    sc = [(1.0 - 0.45 * ak.sm((k / (n - 1) - 0.78) / 0.22), 1.0) for k in range(n)]   # the flap narrows to a rounded tongue
    add(kit.strip('flap', fz, nn, kit.band_profile(0.0400, 0.0022, 0.35, 0.0003), M['nylon'], scale=sc))
    add(kit.rbox('buckle', (0.0250, 0.0300, 0.0070), TM((0, YC - 0.0150, ZC - RG - 0.0075)), 0.0022, 2, M['plate']))
    add(kit.rbox('bucklebar', (0.0290, 0.0060, 0.0050), TM((0, YC - 0.0150, ZC - RG - 0.0100)), 0.0012, 1, M['plate']), True)
    add(kit.rbox('tail', (0.0200, 0.0180, 0.0020), TM((0, YC - 0.0380, ZC - RG * 0.86 - 0.0030), (-0.45, 0, 0)), 0.0007, 1, M['web']), True)
    # ---- the chest band behind it (the optional part: only where no vest carries the pouch)
    add(kit.rbox('band', (0.1150, 0.0440, 0.0030), TM((0, YC + 0.004, -0.0012)), 0.0010, 1, M['web']), False, True)
    return parts

AT = (0, YC + 0.012, ZC)
V = [('front', (0, 1.25, -0.56), AT, 85), ('threequarter', (-0.32, 1.40, -0.44), AT, 85), ('side', (-0.58, 1.25, -0.04), AT, 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-grenades', V, AT, None); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    if ak.FAST:
        ak.stage(AT, None); ak.shots('acc-grenades-fast', V, (800, 800), 24); return
    ak.finish(NAME, lo, {'spine': 0.5, 'chest': 0.5}, tex=512, density={'nylon': 1.1, 'body': 1.0, 'web': 0.9}, lod1=560, lod2=150, opt='strap')
    ak.preview(NAME, 'acc-grenades', V, AT, None)

main()
