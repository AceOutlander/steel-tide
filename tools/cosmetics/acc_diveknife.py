# The Dive Knife accessory (belt slot; worn on the outside of the left lower leg): a diver's knife in a hard moulded
# sheath (collar at the mouth, drain slot, two strap keepers) held on the boot by two ribbed rubber straps with buckles;
# the knife shows its steel guard, a ridged high-visibility rubber handle, a steel butt, and a rubber keeper loop round
# the handle. The blade is in the sheath. Fictional design: no maker's marks. No cloth, so one colourway for both nations.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_diveknife.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_diveknife.glb: meshes acc_diveknife_lod0 / _lod1 / _lod2, each with two materials that
# share one set of baked textures: 'acc_diveknife' (sheath and knife) and 'acc_diveknife_opt' (the two straps and their
# buckles: the game scales those about the leg's axis for a thicker or thinner leg, gear.js 'acc.diveknife' `wrap`, and
# moves the rest sideways, `out`). Skinned 100% to the left lower leg. Modelled over the Fleet fatigues' boot.
import sys, os, math, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import kit
from kit import TM, log

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'preview')
FAST = '--fast' in ARGS
NAME = 'acc_diveknife'
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', NAME)
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', NAME + '.glb')
TEX = 1024
PI = math.pi
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
se = lambda v, n: math.copysign(abs(v) ** (2 / n), v)

# ================================================================== where it is worn (game space, metres)
# The knife's frame: a across (fore and aft), b along the knife (up), c out from the leg. The sheath's back lies on the
# boot and leans out with it (the leg widens upward); its mouth is at b = 0.
SLOPE = 0.169; LEAN = math.atan(SLOPE); OX, OY, OZ = -0.165, 0.315, 0.012
ca, sa = math.cos(LEAN), math.sin(LEAN)
KM = Matrix(((0, -sa, -ca, OX), (0, ca, -sa, OY), (1, 0, 0, OZ), (0, 0, 0, 1)))
P = lambda a, b, c=0.0: KM @ Vector((a, b, c))
KT = lambda pos, rot=(0, 0, 0): KM @ TM(pos, rot)
ST, SW = 0.0170, 0.0235                        # the sheath's thickness and half width at the mouth
backx = lambda y: OX + (OY - y) * SLOPE        # the sheath's back at height y
# the two straps: (height, leg centre x, half width, centre z, half depth) measured on the fatigues' boot, plus 3 mm
STRAPS = [(0.216, -0.100, 0.050, 0.0105, 0.0605), (0.285, -0.100, 0.0612, 0.0235, 0.0685)]
PUSH = {'fatigues': 0.0, 'drysuit': 0.0, 'heavy_suit': 0.020}

# ================================================================== materials
def mats():
    M = {}
    def plastic(n):
        v = n.noise(70, 3, 0.5); col = n.mix(n.ramp(v, 0.0, 1.0, 0.3, 0.7), kit.srgb(0x17191b), kit.srgb(0x24272a))
        scuff = n.ramp(n.noise(230, 2, 0.6, distortion=1.4), 0.0, 1.0, 0.66, 0.8); col = n.mix(n.math('MULTIPLY', scuff, 0.3), col, (0.2, 0.2, 0.2))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 12)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.05, 0.045, 0.035))
        h = n.math('ADD', n.math('MULTIPLY', n.voronoi(1500), -0.5), n.math('MULTIPLY', scuff, -0.2))
        return dict(color=col, rough=n.ramp(v, 0.42, 0.6, 0.3, 0.7), metal=0.0, normal=n.bump(h, 0.3, 0.0004))
    M['sheath'] = kit.material('sheath', plastic)
    def rubber(n):
        rib = n.math('SINE', n.math('MULTIPLY', n.sep(n.coord())['Z'], 2 * PI / 0.004))   # grooves along the strap
        v = n.noise(90, 3, 0.5); col = n.mix(n.ramp(v, 0.0, 1.0, 0.3, 0.7), kit.srgb(0x0f1011), kit.srgb(0x1b1c1d))
        col = n.mix(n.ramp(rib, 0.25, 0.0, -1.0, -0.2), col, (0.0, 0.0, 0.0))
        dust = n.ramp(n.noise(160, 2, 0.6), 0.0, 1.0, 0.62, 0.8); col = n.mix(n.math('MULTIPLY', dust, 0.2), col, (0.3, 0.29, 0.27))   # dried salt
        return dict(color=col, rough=n.ramp(v, 0.62, 0.8, 0.3, 0.7), metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.6), n.math('MULTIPLY', n.noise(1300, 1, 0.3), 0.2)), 0.5, 0.0005))
    M['rubber'] = kit.material('rubber', rubber)
    def handle(n):
        v = n.noise(60, 3, 0.5); col = n.mix(1.0, kit.srgb(0xdcb318), n.ramp(v, 0.86, 1.06, 0.3, 0.7), 'RGBA', 'MULTIPLY')
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 12)); col = n.mix(n.math('MULTIPLY', dirt, 0.85), col, (0.07, 0.05, 0.02))
        scuff = n.ramp(n.noise(240, 2, 0.6, distortion=1.2), 0.0, 1.0, 0.68, 0.82); col = n.mix(n.math('MULTIPLY', scuff, 0.3), col, (0.25, 0.2, 0.08))
        return dict(color=col, rough=n.ramp(v, 0.58, 0.72, 0.3, 0.7), metal=0.0, normal=n.bump(n.math('MULTIPLY', n.voronoi(1100), -1.0), 0.45, 0.0005))
    M['handle'] = kit.material('handle', handle)
    def steel(n):
        v = n.noise(300, 3, 0.6, distortion=0.5); col = n.mix(n.ramp(v, 0.0, 1.0, 0.3, 0.7), (0.42, 0.43, 0.44), (0.6, 0.61, 0.62))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.005, False, 8)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.05, 0.045, 0.04))
        return dict(color=col, rough=n.ramp(v, 0.24, 0.42, 0.3, 0.7), metal=1.0, normal=n.bump(n.noise(1200, 2, 0.5), 0.1, 0.0003))
    M['steel'] = kit.material('steel', steel)
    return M

# ================================================================== the parts
def build(M):
    parts = []
    def add(o, small=False, strap=False):
        if small: kit.tag(o, 'detail', 1)
        kit.tag(o, 'strap', 1 if strap else 0)
        parts.append(o); return o
    # ---- the sheath: a tapered moulded shell with a rounded tip
    rows = [(0.0, SW, ST), (-0.006, SW, ST), (-0.013, 0.0222, 0.0160), (-0.06, 0.0206, 0.0155), (-0.108, 0.0186, 0.0146), (-0.128, 0.0152, 0.0130), (-0.137, 0.0104, 0.0106), (-0.141, 0.0052, 0.0080)]
    NG = 20; G = np.zeros((len(rows), NG, 3))
    for i, (b, hw, t) in enumerate(rows):
        for k in range(NG):
            ph = 2 * PI * k / NG; G[i, k] = P(hw * se(math.cos(ph), 4.0), b, t / 2 + t / 2 * se(math.sin(ph), 4.0))[:]
    add(kit.from_grid('sheath', G, True, True, True, M['sheath']))
    add(kit.rbox('collar', (0.0515, 0.0115, 0.0204), KT((0, -0.0056, 0.0088)), 0.003, 2, M['sheath']))
    add(kit.rbox('drain', (0.010, 0.034, 0.0022), KT((0, -0.068, 0.0152)), 0.0009, 1, M['rubber']), True)
    for b in (-0.0304, -0.1004):  # a keeper over each strap: two rails and a bridge
        hw = 0.0206 if b > -0.06 else 0.0186
        for db in (-0.0152, 0.0152): add(kit.rbox('rail', (hw * 1.5, 0.0052, 0.0080), KT((0, b + db, 0.0186)), 0.0014, 1, M['sheath']))
        add(kit.rbox('bridge', (hw * 1.5, 0.0356, 0.0030), KT((0, b, 0.0236)), 0.0012, 2, M['sheath']))
    # ---- the knife: guard, ridged handle, butt; a rubber keeper loop round the handle
    add(kit.rbox('guard', (0.047, 0.0066, 0.0178), KT((0, 0.0042, 0.0085)), 0.0022, 2, M['steel']))
    NH = 30; NGH = 18; H = np.zeros((NH, NGH, 3))
    for i in range(NH):
        t = i / (NH - 1); b = 0.008 + 0.100 * t; k = 1 + 0.07 * math.sin(2 * PI * (b - 0.008) / 0.0125 - PI / 2) * sm(t / 0.08) * sm((1 - t) / 0.08) + 0.08 * sm((t - 0.7) / 0.3)
        for j in range(NGH):
            ph = 2 * PI * j / NGH; H[i, j] = P(0.0140 * k * se(math.cos(ph), 2.4), b, 0.0085 + 0.0106 * k * se(math.sin(ph), 2.4))[:]
    add(kit.from_grid('handle', H, True, True, True, M['handle']))
    add(kit.rbox('butt', (0.0285, 0.0105, 0.0215), KT((0, 0.1128, 0.0085)), 0.0042, 3, M['steel']))
    lp = [P(0.0172 * math.cos(2 * PI * k / 18), 0.030, 0.0085 + 0.0138 * math.sin(2 * PI * k / 18)) for k in range(18)]; lc = P(0, 0.030, 0.0085)
    kp = kit.ring_strip('keeper', lp, [(p - lc) for p in lp], [(-0.0045, -0.0004), (0.0045, -0.0004), (0.0045, 0.0026), (-0.0045, 0.0026)], M['rubber']); kit.bevel_mod(kp, 0.0008, 1, 40); add(kp)
    add(kit.rbox('keeper_tab', (0.013, 0.034, 0.0030), KT((0, 0.0125, 0.0226)), 0.0012, 1, M['rubber']), True)
    # ---- the two rubber straps round the leg, over the sheath, each with a buckle at the front
    for y, cx, rx, cz, rz in STRAPS:
        xo = backx(y) - ST * ca - 0.0014; N = 48; pts = []
        for k in range(N):
            th = 2 * PI * k / N; x = cx + rx * se(math.cos(th), 2.5); z = cz + rz * se(math.sin(th), 2.5)
            if x < cx: x = min(x, xo + (x - xo) * sm((abs(z - OZ) - 0.027) / 0.020))
            pts.append(Vector((x, y, z)))
        c = Vector((cx, y, cz))
        s = kit.ring_strip('strap', pts, [(p - c) for p in pts], [(-0.012, -0.0003), (0.012, -0.0003), (0.012, 0.0030), (-0.012, 0.0030)], M['rubber'])
        kit.bevel_mod(s, 0.0008, 1, 40); add(s, False, True)
        f = kit.frame_to((cx - 0.012, y, cz - rz - 0.0034), (0.15, 0, -1), (0, 1, 0))
        add(kit.rbox('buckle', (0.026, 0.031, 0.0058), f, 0.0018, 2, M['sheath']), False, True)
        add(kit.rbox('buckle_bar', (0.006, 0.027, 0.0074), f @ TM((0.004, 0, 0.0004)), 0.0012, 1, M['steel']), True, True)
    return parts

# ================================================================== the fit over each uniform file
def fitcheck(ob):
    """How far the nearest point stands off each uniform file's left leg (mm; negative: sunk in), as modelled plus `out`."""
    co = np.array([kit.G(v.co)[:] for v in ob.data.vertices])
    for f, push in PUSH.items():
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(kit.REPO, 'assets', 'cosmetics', f + '.glb'))
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            if o.type != 'MESH' or not o.name.endswith('_lod0'): continue
            names = [g.name for g in o.vertex_groups]; me = o.data; mw = o.matrix_world
            ok = [bool(v.groups) and names[max(v.groups, key=lambda g: g.weight).group] in ('llegL', 'footL', 'ulegL') for v in me.vertices]
            vs = [mw @ v.co for v in me.vertices]; polys = [tuple(p.vertices) for p in me.polygons if all(ok[i] for i in p.vertices)]
            tree = BVHTree.FromPolygons(vs, polys); worst = (1e9, None); sunk = 0
            for p in co:
                q = kit.B((p[0] - push, p[1], p[2])); loc, nrm, idx, dist = tree.find_nearest(q)
                if loc is None: continue
                s = dist if (q - loc).dot(nrm) >= 0 else -dist
                if s < -0.002: sunk += 1
                if s < worst[0]: worst = (s, tuple(round(float(v), 3) for v in p))
            log('fit %-10s moved out %2.0f mm: nearest %.1f mm at %s, %d of %d points sunk more than 2 mm' % (f, push * 1000, worst[0] * 1000, worst[1], sunk, len(co)))
        for o in new: kit.remove(o) if o.type == 'MESH' else bpy.data.objects.remove(o, do_unlink=True)

# ================================================================== pictures
AT = (-0.165, 0.30, 0.012)
V = [('front', (-0.90, 0.33, 0.012), AT, 85), ('threequarter', (-0.66, 0.56, -0.50), AT, 85), ('rear', (-0.60, 0.52, 0.52), AT, 85)]

def stage():
    kit.studio(0.5)
    for nm, pos in (('key', (-1.5, 1.3, -1.3)), ('fill', (-1.2, 0.6, 1.3)), ('rim', (-0.3, 1.7, 0.4))):
        o = bpy.data.objects.get(nm)
        if o: kit._look(o, pos, AT)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(kit.REPO, 'assets', 'cosmetics', 'fatigues.glb'))
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type == 'MESH' and not o.name.endswith('_lod0'): o.hide_render = True

def shots(prefix, views, res=(1000, 1000), samples=64):
    os.makedirs(PREVIEW, exist_ok=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.render.resolution_x, sc.render.resolution_y = res; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 88
    cd = bpy.data.cameras.new('cam'); cam = kit.link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.01
    for name, pos, at, f in views:
        cd.lens = f; kit._look(cam, pos, at); sc.render.filepath = os.path.join(PREVIEW, '%s-%s.jpg' % (prefix, name)); bpy.ops.render.render(write_still=True); log('render', sc.render.filepath)

def main():
    if '--pictures' in ARGS: preview(); return
    kit.reset()
    M = mats()
    parts = build(M)
    for o in parts: kit.apply(o)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts), '... total', sum(t for t, _ in counts))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo)
    co = np.array([kit.G(v.co)[:] for v in lo.data.vertices]); log('lod0 tris', kit.tris(lo), 'box', co.min(0).round(3), co.max(0).round(3))
    fitcheck(lo)
    if FAST:
        stage(); shots('acc-diveknife-fast', V, (800, 800), 24); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'handle': 1.2, 'sheath': 1.1, 'rubber': 0.8, 'steel': 0.9})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, clean_tagged=True)
    files = kit.write_maps(maps, WORK, NAME)
    mat = kit.gltf_material(NAME, files); mat2 = mat.copy(); mat2.name = NAME + '_opt'   # the straps: the same textures under a second name
    a = lo.data.attributes.get('strap'); vals = [0] * len(lo.data.polygons); a.data.foreach_get('value', vals)
    lo.data.materials.clear(); lo.data.materials.append(mat); lo.data.materials.append(mat2)
    lo.data.polygons.foreach_set('material_index', [1 if v else 0 for v in vals]); lo.data.update()
    l1 = kit.decimate(lo, target_tris=1500, name=NAME + '_lod1')
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=340, name=NAME + '_lod2'); kit.remove(l2c)
    for o in (l1, l2): kit.sharp_by_angle(o, 55)
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        o.name = NAME + '_lod%d' % k; o.data.name = o.name; lods.append(o)
        log('lod%d: %d triangles, %d in the straps' % (k, kit.tris(o), sum(1 for p in o.data.polygons if p.material_index == 1)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: kit.skin(o, rig, {'llegL': 1.0})
    kit.export_glb(OUT, lods, rig)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J['materials']], 'images:', len(J.get('images', [])))
    preview()

def preview():
    kit.reset()
    bpy.ops.import_scene.gltf(filepath=OUT)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    def show(k):
        for o in meshes: o.hide_render = not o.name.startswith(NAME + '_lod%d' % k)
    show(0); stage()
    shots('acc-diveknife-blender', V, (1000, 1000), 96)
    show(1); shots('acc-diveknife-blender-lod1', [V[1]], (700, 700), 48)

main()
