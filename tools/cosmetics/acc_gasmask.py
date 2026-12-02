# The Gas Mask accessory (face slot): a full-face respirator. A moulded rubber facepiece that follows the face from
# the brow to the chin with a snout over the nose and mouth, two large dark eyepieces in bolted rims, a round exhale
# valve cover on the front of the snout, a filter canister with a ribbed band on a threaded neck on the wearer's left
# cheek, and an elastic head harness (two straps a side with buckles at the facepiece, round the back of the head).
# Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_gasmask.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_gasmask.glb (meshes _lod0 / _lod1 / _lod2, one baked material; one colourway). Skinned to
# the head. Shaped round the game's six heads (assets/people, read with kit.game_part): the facepiece and the straps
# stand off the outermost of them. The game adds it as it is (js/units/v2/gear.js 'acc.gasmask', human.js addAcc).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_gasmask'
PI = math.pi; RAD = math.radians
Y0, DY, NY, NA = 1.560, 0.006, 38, 72
T = {}

def measure():
    """The heads' largest radius about the vertical axis x = z = 0, by height and by the angle round from the front."""
    H = np.concatenate([kit.game_part('head%d' % t, 0)[0] for t in range(6)]); H = H[H[:, 1] > 1.545]; T['heads'] = H
    R = np.zeros((NY, NA)); iy = np.clip(((H[:, 1] - Y0) / DY).round().astype(int), 0, NY - 1); a = np.arctan2(H[:, 0], -H[:, 2]); ia = ((a + PI) / (2 * PI) * NA).round().astype(int) % NA
    np.maximum.at(R, (iy, ia), np.hypot(H[:, 0], H[:, 2]))
    for _ in range(6):   # empty cells take their neighbours' largest
        P = np.pad(R, ((1, 1), (0, 0)), mode='edge'); P = np.concatenate([P[:, -1:], P, P[:, :1]], axis=1); N = np.max([P[i:i + NY, k:k + NA] for i in range(3) for k in range(3)], axis=0); R = np.where(R > 0, R, N)
    for it in range(2):  # the largest of each neighbourhood, then smoothed
        P = np.pad(R, ((1, 1), (0, 0)), mode='edge'); P = np.concatenate([P[:, -1:], P, P[:, :1]], axis=1); S = [P[i:i + NY, k:k + NA] for i in range(3) for k in range(3)]; R = np.max(S, axis=0) if it == 0 else np.mean(S, axis=0)
    T['R'] = R; log('head radius at y 1.69: front %.4f, side %.4f, back %.4f; at 1.63 front %.4f' % (rad(1.69, 0), rad(1.69, PI / 2), rad(1.69, PI), rad(1.63, 0)))
def rad(y, a):
    i = min(NY - 1.001, max(0.0, (y - Y0) / DY)); k = ((a + PI) / (2 * PI) * NA) % NA; i0 = int(i); k0 = int(k) % NA; k1 = (k0 + 1) % NA; fi = i - i0; fk = k - int(k); R = T['R']
    return R[i0, k0] * (1 - fi) * (1 - fk) + R[i0 + 1, k0] * fi * (1 - fk) + R[i0, k1] * (1 - fi) * fk + R[i0 + 1, k1] * fi * fk
snout = lambda y, a: 0.022 * math.exp(-((y - 1.630) / 0.032) ** 2 - (a / 0.55) ** 2)
def surf(y, a, off=0.0, sn=True):
    r = rad(y, a) + off + (snout(y, a) if sn else 0.0); return Vector((r * math.sin(a), y, -r * math.cos(a)))

def mats():
    M = {}
    M['rubber'] = ak.m_rubber('rubber', 0x17191a, None, 0.07)
    M['plate'] = ak.m_plastic('plate', 0x1c1e20, (0.38, 0.55), 1500, 0.35)
    M['lens'] = ak.m_plastic('lens', 0x0b1014, (0.05, 0.12), 6000, 0.05)
    M['can'] = ak.m_plastic('can', 0x4a5140, (0.4, 0.58), 1800, 0.45, 0.35)
    M['steel'] = ak.m_metal('steel', (0.30, 0.31, 0.32), (0.52, 0.53, 0.54), (0.3, 0.48))
    M['elastic'] = ak.m_cloth('elastic', 0x1b1d1f, 0x1b1d1f, 0.0020, 0.08)
    return M

YM, YH, AH = 1.662, 0.078, RAD(66)
def face(u, v, off):   # u: -1 the chin .. 1 the brow, v: -1 .. 1 across
    return surf(YM + u * math.sqrt(1 - v * v / 2) * YH, v * math.sqrt(1 - u * u / 2) * AH, off)   # (the square to an oval)

def build(M):
    parts = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        parts.append(o); return o
    # ---- the facepiece, and a thicker sealing rim round its edge
    NU, NV = 17, 21; G = np.zeros((NU, NV, 3))
    for i in range(NU):
        for k in range(NV): G[i, k] = face(-1 + 2 * i / (NU - 1), -1 + 2 * k / (NV - 1), 0.0045)[:]
    o = kit.from_grid('facepiece', G, False, False, False, M['rubber'], center=(0, YM, 0.0)); kit.solidify(o, 0.0040, 1.0); kit.bevel_mod(o, 0.0014, 2, 40); add(o)
    edge = [face(-1, v, 0.0050) for v in np.linspace(-1, 1, 9)] + [face(u, 1, 0.0050) for u in np.linspace(-1, 1, 13)[1:]] + [face(1, v, 0.0050) for v in np.linspace(1, -1, 9)[1:]] + [face(u, -1, 0.0050) for u in np.linspace(1, -1, 13)[1:-1]]
    add(kit.ring_strip('seal', edge, [Vector((p.x, 0, p.z)).normalized() for p in edge], [(-0.0045, -0.0010), (0.0045, -0.0010), (0.0045, 0.0052), (-0.0045, 0.0052)], M['rubber']))
    # ---- the eyepieces: a dark lens in a rim with four bolts
    for s in (-1, 1):
        a = s * 0.37; y = 1.693; n = Vector((math.sin(a), 0.10, -math.cos(a))).normalized(); p = surf(y, a, 0.0085)
        add(kit.cylinder('rim', 0.0300, 0.0070, 20, kit.frame_y(p - n * 0.0010, n), 0.0020, 2, M['plate']))
        add(kit.cylinder('lens', 0.0252, 0.0060, 20, kit.frame_y(p + n * 0.0026, n), 0.0026, 3, M['lens']))
        u = n.cross(Vector((0, 1, 0))).normalized(); w = n.cross(u)
        for k in range(4):
            q = p + (u * math.cos(PI / 4 + k * PI / 2) + w * math.sin(PI / 4 + k * PI / 2)) * 0.0276 + n * 0.0028
            add(kit.cylinder('bolt', 0.0017, 0.0016, 6, kit.frame_y(q, n), 0.0004, 1, M['steel']), True)
    # ---- the exhale valve on the front of the snout
    n = Vector((0, -0.28, -1)).normalized(); p = surf(1.628, 0.0, 0.0085)
    add(kit.cylinder('valve', 0.0225, 0.0180, 18, kit.frame_y(p + n * 0.0040, n), 0.0030, 2, M['plate']))
    add(kit.cylinder('valvecover', 0.0170, 0.0050, 16, kit.frame_y(p + n * 0.0140, n), 0.0018, 2, M['rubber']))
    u = Vector((1, 0, 0)); w = n.cross(u)
    for k in range(5): add(kit.rbox('slot', (0.0240 - abs(k - 2) * 0.0050, 0.0018, 0.0016), Matrix.Translation(p + n * 0.0168 + w * (k - 2) * 0.0056) @ kit.frame_y(Vector((0, 0, 0)), w, n), 0.0005, 1, M['plate']), True)
    # ---- the filter canister on the wearer's left cheek: a threaded neck, the can, a ribbed band, the inlet cover
    a = -0.66; n = Vector((-0.62, -0.30, -0.72)).normalized(); p = surf(1.624, a, 0.0085)
    add(kit.cylinder('neck', 0.0200, 0.0160, 16, kit.frame_y(p + n * 0.0040, n), 0.0016, 1, M['plate']))
    add(kit.cylinder('can', 0.0390, 0.0400, 24, kit.frame_y(p + n * 0.0310, n), 0.0050, 3, M['can']))
    for d in (0.0200, 0.0420): add(kit.cylinder('band', 0.0398, 0.0044, 24, kit.frame_y(p + n * d, n), 0.0012, 1, M['steel']), True)
    add(kit.cylinder('inlet', 0.0260, 0.0040, 18, kit.frame_y(p + n * 0.0520, n), 0.0014, 1, M['plate']))
    # ---- the head harness: two elastic straps a side from buckles on the facepiece round the back of the head
    for s in (-1, 1):
        for (ya, yb, a0) in ((1.712, 1.690, 0.92), (1.612, 1.598, 0.98)):
            aa = np.linspace(a0, PI, 14); pts = [surf(ya + (yb - ya) * (t - a0) / (PI - a0), s * t, 0.0040 + 0.0040 * max(0.0, 1 - (t - a0) / 0.5), False) for t in aa]
            add(kit.strip('strap', pts, [Vector((p.x, 0, p.z)).normalized() for p in pts], kit.band_profile(0.0180, 0.0022, 0.35, 0.0), M['elastic']))
            q = pts[1]; add(kit.rbox('buckle', (0.0220, 0.0240, 0.0050), kit.frame_to(q + Vector((q.x, 0, q.z)).normalized() * 0.0030, Vector((q.x, 0, q.z)), (0, 1, 0)), 0.0016, 1, M['plate']), True)
    return parts

AT = (0, 1.655, -0.06)
V = [('front', (0.0, 1.68, -0.85), AT, 85), ('threequarter', (-0.55, 1.74, -0.65), AT, 85), ('side', (-0.9, 1.66, 0.0), AT, 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-gasmask', V, AT, None, nations=()); return
    kit.reset(); measure()
    lo = ak.join(NAME, build(mats()))
    for nm, d, p in kit.clearance([lo], [('heads', T['heads'])], below=1.585, center=(0, 1.67, 0.0)): log('clearance %s: %.1f mm at %s' % (nm, d * 1000, p))
    if ak.FAST:
        ak.stage(AT, None); ak.shots('acc-gasmask-fast', V[:2], (800, 800), 24); return
    ak.finish(NAME, lo, {'head': 1.0}, tex=512, density={'rubber': 1.0, 'lens': 1.2, 'can': 1.1, 'elastic': 0.7}, lod1=1300, lod2=320, nations=())
    ak.preview(NAME, 'acc-gasmask', V, AT, None, nations=())

main()
