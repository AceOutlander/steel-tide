# What the accessory scripts (acc_*.py, from the Binoculars on) share: the fit check against the uniform files, the
# pictures, and the last steps (unwrap, bake, detail levels, skin, export). Each script builds its parts with kit.py,
# then calls fitcheck(), finish() and preview().
import sys, os, math, tempfile
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import kit
from kit import log

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'preview')
FAST = '--fast' in ARGS
PICTURES = '--pictures' in ARGS
COS = os.path.join(kit.REPO, 'assets', 'cosmetics')
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
se = lambda v, n: math.copysign(abs(v) ** (2 / n), v)

def chest_move(ref, target, y0, y1):
    """The game's move for a chest item (human.js addAcc, gear.js `chest`): forward or back by the difference between
    this uniform's chest front and the one it was modelled on, fading out between the heights y0 and y1."""
    def f(co):
        k = np.array([1 - sm((y - y0) / (y1 - y0)) for y in co[:, 1]]); co[:, 2] -= (target - ref) * k; return co
    return f

def side_move(dx):
    def f(co): co[:, 0] += dx; return co
    return f

def fitcheck(ob, bones, moves, pick=None):
    """How far the nearest point stands off each uniform file (mm; negative: sunk in). bones: the uniform's faces that
    count (by their strongest bone). moves: {uniform file: fn(points) -> points as the game moves them, or None}."""
    co0 = np.array([kit.G(v.co)[:] for v in ob.data.vertices])
    if pick is not None: co0 = co0[pick(co0)]
    res = {}
    for f, mv in moves.items():
        co = mv(co0.copy()) if mv else co0
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(COS, f + '.glb'))
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            if o.type != 'MESH' or not o.name.endswith('_lod0'): continue
            names = [g.name for g in o.vertex_groups]; me = o.data; mw = o.matrix_world
            ok = [bool(v.groups) and names[max(v.groups, key=lambda g: g.weight).group] in bones for v in me.vertices]
            vs = [mw @ v.co for v in me.vertices]; polys = [tuple(p.vertices) for p in me.polygons if all(ok[i] for i in p.vertices)]
            if not polys: continue
            tree = BVHTree.FromPolygons(vs, polys); worst = (1e9, None); sunk = 0
            for p in co:
                q = kit.B((p[0], p[1], p[2])); loc, nrm, idx, dist = tree.find_nearest(q)
                if loc is None: continue
                s = dist if (q - loc).dot(nrm) >= 0 else -dist
                if s < -0.002: sunk += 1
                if s < worst[0]: worst = (s, tuple(round(float(v), 3) for v in p))
            res[f] = worst[0]; log('fit %-10s: nearest %.1f mm at %s, %d of %d points sunk more than 2 mm' % (f, worst[0] * 1000, worst[1], sunk, len(co)))
        for o in new: kit.remove(o) if o.type == 'MESH' else bpy.data.objects.remove(o, do_unlink=True)
    return res

def stage(at, body='fatigues', hide_bones=(), strength=0.5):
    """The studio, the lights turned to the item, and a uniform file as the body under it (hide_bones: its parts left out)."""
    kit.studio(strength)
    for nm, d in (('key', (-1.3, 1.0, -1.3)), ('fill', (1.2, 0.3, -1.3)), ('rim', (-0.2, 1.4, 0.6))):
        o = bpy.data.objects.get(nm)
        if o: kit._look(o, (at[0] + d[0], at[1] + d[1], at[2] + d[2]), at)
    if not body: return
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(COS, body + '.glb'))
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type != 'MESH': continue
        if not o.name.endswith('_lod0'): o.hide_render = True; continue
        if hide_bones:
            names = [g.name for g in o.vertex_groups]; bm = bmesh.new(); bm.from_mesh(o.data); dl = bm.verts.layers.deform.verify()
            gone = [v for v in bm.verts if v[dl] and names[max(v[dl].items(), key=lambda kv: kv[1])[0]] in hide_bones]
            bmesh.ops.delete(bm, geom=gone, context='VERTS'); bm.to_mesh(o.data); bm.free()

def shots(prefix, views, res=(1000, 1000), samples=64):
    os.makedirs(PREVIEW, exist_ok=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.render.resolution_x, sc.render.resolution_y = res; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 88
    cd = bpy.data.cameras.new('cam'); cam = kit.link(bpy.data.objects.new('cam', cd)); sc.camera = cam; cd.clip_start = 0.01
    for name, pos, at, f in views:
        cd.lens = f; kit._look(cam, pos, at); sc.render.filepath = os.path.join(PREVIEW, '%s-%s.jpg' % (prefix, name)); bpy.ops.render.render(write_still=True); log('render', sc.render.filepath)

def skin(ob, rig, weights):
    """weights: {bone: weight} for every vertex, or fn(game point) -> {bone: weight} for each."""
    if not callable(weights): return kit.skin(ob, rig, weights)
    for i, v in enumerate(ob.data.vertices):
        for bn, w in weights(kit.G(v.co)).items():
            if w <= 0: continue
            vg = ob.vertex_groups.get(bn) or ob.vertex_groups.new(name=bn); vg.add([i], w, 'REPLACE')
    ob.parent = rig; ob.matrix_parent_inverse = Matrix.Identity(4)
    m = ob.modifiers.new('rig', 'ARMATURE'); m.object = rig
    return ob

def join(name, parts):
    for o in parts: kit.apply(o)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts[:14]), '... total', sum(t for t, _ in counts))
    lo = kit.join(parts, name + '_lod0'); kit.clean(lo)
    co = np.array([kit.G(v.co)[:] for v in lo.data.vertices]); log('lod0 tris', kit.tris(lo), 'box', co.min(0).round(3), co.max(0).round(3))
    return lo

def finish(name, lo, weights, tex=512, density=None, lod1=1300, lod2=320, nations=('extro',), opt=None, angle=52):
    """Unwrap, bake (with the nations' colourways), the two coarser levels, skin, export assets/cosmetics/<name>.glb.
    opt: a face tag ('strap'): those faces take the second material '<name>_opt' (the same textures)."""
    work = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', name); os.makedirs(work, exist_ok=True); out = os.path.join(COS, name + '.glb')
    kit.unwrap(lo, angle=angle, margin=0.004, density=density or {})
    maps = kit.bake(lo, tex, samples_ao=96, colorways={n: (lambda n=n: kit.set_nation(n)) for n in nations} if nations else None, clean_tagged=True)
    files = kit.write_maps(maps, work, name)
    if nations: kit.write_colorways(maps, name, tuple(nations))
    mat = kit.gltf_material(name, files); lo.data.materials.clear() if not opt else None
    if opt:
        a = lo.data.attributes.get(opt); vals = [0] * len(lo.data.polygons); a.data.foreach_get('value', vals)
        mat2 = mat.copy(); mat2.name = name + '_opt'; lo.data.materials.clear(); lo.data.materials.append(mat); lo.data.materials.append(mat2)
        lo.data.polygons.foreach_set('material_index', [1 if v else 0 for v in vals]); lo.data.update()
    else:
        lo.data.materials.append(mat)
        for p in lo.data.polygons: p.material_index = 0
    l1 = kit.decimate(lo, target_tris=lod1, name=name + '_lod1')
    l2c = kit.copy(lo, name + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=lod2, name=name + '_lod2'); kit.remove(l2c)
    for o in (l1, l2): kit.sharp_by_angle(o, 55)
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        o.name = name + '_lod%d' % k; o.data.name = o.name; lods.append(o); log('lod%d: %d triangles' % (k, kit.tris(o)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: skin(o, rig, weights)
    kit.export_glb(out, lods, rig)
    J = kit.read_glb_json(out); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J['materials']], 'bytes:', os.path.getsize(out))
    return out

def preview(name, prefix, views, at, body='fatigues', hide_bones=(), nations=('extro',), move=None):
    """The pictures, from the file as it is: every view at the near level, one at the mid level, one in each other colourway.
    move: (dx, dy, dz) for the item in the pictures (a chest item is modelled over the plate carrier the game adds, so
    over the bare uniform file it is shown moved back onto the cloth)."""
    kit.reset(); out = os.path.join(COS, name + '.glb')
    bpy.ops.import_scene.gltf(filepath=out)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    if move:
        for o in bpy.data.objects:
            if o.parent is None: o.location = o.location + kit.B(move)
    def show(k):
        for o in meshes: o.hide_render = not o.name.startswith(name + '_lod%d' % k)
    show(0); stage(at, body, hide_bones)
    shots(prefix + '-blender', views, (1000, 1000), 96)
    show(1); shots(prefix + '-blender-lod1', [views[1]], (700, 700), 48); show(0)
    for n in nations or ():
        im = bpy.data.images.load(os.path.join(COS, '%s_%s.webp' % (name, n)))
        for m in meshes[0].data.materials:
            for nd in m.node_tree.nodes:
                if nd.type == 'BSDF_PRINCIPLED':
                    l = nd.inputs['Base Color'].links
                    if l and l[0].from_node.type == 'TEX_IMAGE': l[0].from_node.image = im
        shots(prefix + '-blender-' + n, [views[1]], (1000, 1000), 96)

# ------------------------------------------------------------------ materials the accessories share (kit.material builders)
PI = math.pi
def m_plastic(name, hexv, rough=(0.42, 0.6), pebble=1500, scuff=0.3, metal=0.0):
    """Moulded plastic or painted metal: a fine pebble grain, scuffs, grime in the corners."""
    def b(n):
        v = n.noise(70, 3, 0.5); c = kit.srgb(hexv); col = n.mix(n.ramp(v, 0.0, 1.0, 0.3, 0.7), tuple(x * 0.82 for x in c[:3]) + (1,), tuple(min(1, x * 1.15) for x in c[:3]) + (1,))
        sc = n.ramp(n.noise(230, 2, 0.6, distortion=1.4), 0.0, 1.0, 0.66, 0.8); col = n.mix(n.math('MULTIPLY', sc, scuff), col, tuple(min(1, x * 2.2 + 0.08) for x in c[:3]) + (1,))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 12)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.05, 0.045, 0.035))
        h = n.math('ADD', n.math('MULTIPLY', n.voronoi(pebble), -0.5), n.math('MULTIPLY', sc, -0.2))
        return dict(color=col, rough=n.ramp(v, rough[0], rough[1], 0.3, 0.7), metal=metal, normal=n.bump(h, 0.3, 0.0004))
    return kit.material(name, b)

def m_rubber(name, hexv, rib=None, dust=0.2, rough=(0.62, 0.8)):
    """Rubber: matt, dusty; rib = (Blender axis 'X' / 'Y' / 'Z', pitch in metres) moulds grooves across that axis."""
    def b(n):
        v = n.noise(90, 3, 0.5); c = kit.srgb(hexv); col = n.mix(n.ramp(v, 0.0, 1.0, 0.3, 0.7), tuple(x * 0.8 for x in c[:3]) + (1,), tuple(min(1, x * 1.2) for x in c[:3]) + (1,))
        h = n.math('MULTIPLY', n.noise(1300, 1, 0.3), 0.2)
        if rib:
            r = n.math('SINE', n.math('MULTIPLY', n.sep(n.coord())[rib[0]], 2 * PI / rib[1]))
            col = n.mix(n.ramp(r, 0.3, 0.0, -1.0, -0.2), col, (0.0, 0.0, 0.0)); h = n.math('ADD', h, n.math('MULTIPLY', r, 0.6))
        d = n.ramp(n.noise(160, 2, 0.6), 0.0, 1.0, 0.62, 0.8); col = n.mix(n.math('MULTIPLY', d, dust), col, (0.3, 0.29, 0.27))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 12)); col = n.mix(n.math('MULTIPLY', dirt, 0.5), col, (0.02, 0.02, 0.018))
        return dict(color=col, rough=n.ramp(v, rough[0], rough[1], 0.3, 0.7), metal=0.0, normal=n.bump(h, 0.5, 0.0005))
    return kit.material(name, b)

def m_cloth(name, ca, ce, pitch=0.0022, fuzz=0.18):
    """Woven nylon or webbing in the nation's colour (ca: Aethia, ce: Extro): weave, fading, grime, a little fuzz."""
    def b(n):
        nat = kit.nation_value(n); s = n.sep(n.coord()); base = n.mix(nat, kit.srgb(ca), kit.srgb(ce)); k = 2 * PI / pitch
        wv = n.math('MULTIPLY', n.math('SINE', n.math('MULTIPLY', n.math('ADD', s['X'], n.math('MULTIPLY', s['Y'], 0.7)), k)), n.math('SINE', n.math('MULTIPLY', n.math('ADD', s['Z'], n.math('MULTIPLY', s['Y'], 0.4)), k)))
        fade = n.ramp(n.noise(38, 3, 0.5), 0.84, 1.1, 0.3, 0.7)
        col = n.mix(1.0, base, n.math('MULTIPLY', fade, n.ramp(wv, 0.9, 1.08, -1.0, 1.0)), 'RGBA', 'MULTIPLY')
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.014, False, 12)); col = n.mix(n.math('MULTIPLY', dirt, 0.65), col, (0.022, 0.021, 0.018))
        edge = n.ramp(n.noise(170, 2, 0.6), 0.0, 1.0, 0.7, 0.85); col = n.mix(n.math('MULTIPLY', edge, fuzz), col, (0.4, 0.41, 0.4))
        h = n.math('ADD', n.math('MULTIPLY', wv, 0.45), n.math('MULTIPLY', n.noise(1400, 1, 0.3), 0.2))
        return dict(color=col, rough=0.9, metal=0.0, normal=n.bump(h, 0.55, 0.0006))
    return kit.material(name, b)

def m_metal(name, lo=(0.12, 0.125, 0.13), hi=(0.24, 0.245, 0.25), rough=(0.3, 0.5)):
    def b(n):
        v = n.noise(240, 3, 0.6); col = n.mix(n.ramp(v, 0.0, 1.0, 0.35, 0.7), tuple(lo) + (1,), tuple(hi) + (1,))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.03, 0.028, 0.025))
        return dict(color=col, rough=n.ramp(v, rough[0], rough[1], 0.3, 0.7), metal=1.0, normal=n.bump(n.noise(900, 2, 0.5), 0.12, 0.0004))
    return kit.material(name, b)

# ------------------------------------------------------------------ measuring a uniform file (for items shaped to the body)
def spread_move(d):
    """The game's move for a two-sided item (gear.js `spread`): each side `d` metres away from the middle."""
    def f(co): co[:, 0] += np.sign(co[:, 0]) * d; return co
    return f

def body_tree(f='fatigues'):
    """Every near-level face of a uniform file as a BVH tree (Blender space); use ray() on it."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(COS, f + '.glb'))
    new = [o for o in bpy.data.objects if o not in before]; vs = []; polys = []
    for o in new:
        if o.type == 'MESH' and o.name.endswith('_lod0'):
            n = len(vs); mw = o.matrix_world; vs += [mw @ v.co for v in o.data.vertices]; polys += [tuple(n + i for i in p.vertices) for p in o.data.polygons]
    tree = BVHTree.FromPolygons(vs, polys)
    for o in new: kit.remove(o) if o.type == 'MESH' else bpy.data.objects.remove(o, do_unlink=True)
    return tree

def ray(tree, o, d, far=2.0):
    """How far (m) from the game-space point o along d the uniform's surface is (None: a miss)."""
    a = Vector(kit.B(tuple(o))); b = Vector(kit.B((o[0] + d[0], o[1] + d[1], o[2] + d[2]))); loc, nrm, idx, dist = tree.ray_cast(a, (b - a).normalized(), far)
    return None if loc is None else dist
