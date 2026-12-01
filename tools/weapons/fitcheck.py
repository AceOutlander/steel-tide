# Steel Tide: pictures of the finished weapon files put together the way the game does it (js/units/v2/guns.js):
# a gun file, its attachments set on its ap_* points, seen from the side and through the sights with the game's own
# first-person camera numbers (js/sim/v2/fpview.js: the eye on the gun's or the sight's ap_eye, 46 degrees of view up and
# down when aiming, 58 at the hip with the gun at its `hip` point). A check of the FILES, before the game is opened:
# do the parts sit on the rails, do the iron sights line up, how much of the screen does each sight take.
#   blender -b --python tools/weapons/fitcheck.py -- <folder for the pictures> [m4a1 aug] [--only side|aim|hip]
# (A magnifying sight's lens shows dark here; in the game the world is drawn through it.)
import bpy, os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import kit
from mathutils import Matrix, Euler, Vector

OUT = next((a for a in gk.ARGS if not a.startswith('-') and a not in ('m4a1', 'aug', 'side', 'aim', 'hip')), os.path.join(gk.WORK, 'fit'))
GUNS = [a for a in gk.ARGS if a in ('m4a1', 'aug')] or ['m4a1', 'aug']
ONLY = gk.arg('--only')
HIP = {'m4a1': (0.108, -0.168, -0.4), 'aug': (0.1, -0.175, -0.3)}     # MODELS[...].hip in js/units/v2/guns.js
FITS = {'bare': {}, 'holo': dict(sight='holo', under='vgrip', muzzle='supp'), 'acog': dict(sight='acog', under='agrip', muzzle='fhider'), 'scope3': dict(sight='scope3', under='laser', muzzle='brake'), 'light': dict(sight='holo', under='light', muzzle='brake')}
C4 = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # game -> Blender

def load(path, at=(0, 0, 0)):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    bpy.ops.import_scene.gltf(filepath=path); objs = list(bpy.context.selected_objects); ap = {}
    for o in objs:
        if o.type == 'EMPTY': ap[o.name.split('.')[0]] = Vector(at) + kit.G(o.location); o.hide_render = True; continue
        o.location = o.location + kit.B(at)
        o.hide_render = ('_lod' in o.name and '_lod0' not in o.name) or o.name.startswith('reticle')
    return objs, ap

def camera(Mg, fov, name):
    sc = bpy.context.scene; cam = sc.camera
    cam.data.sensor_fit = 'VERTICAL'; cam.data.angle_y = math.radians(fov); cam.data.clip_start = 0.02; cam.data.clip_end = 50
    cam.matrix_world = C4 @ Mg
    sc.render.filepath = os.path.join(OUT, name + '.jpg'); bpy.ops.render.render(write_still=True); gk.log('picture', sc.render.filepath)

def scene(gun, fit):
    gk.reset(); os.makedirs(OUT, exist_ok=True)
    objs, ap = load(os.path.join(gk.OUT, gun + '.glb')); eye = ap['ap_eye'].copy(); muzzle = ap['ap_muzzle'].copy()
    for o in objs:
        if o.name.startswith('irons') and fit.get('sight'): o.hide_render = True
    for slot, a in fit.items():
        p = ap['ap_' + slot]; _, aap = load(os.path.join(gk.OUT, 'att', a + '.glb'), p)
        if 'ap_eye' in aap: eye = aap['ap_eye']
        if 'ap_muzzle' in aap: muzzle = aap['ap_muzzle']
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90
    gk.studio(1.2, (0, 0, -0.05)); sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
    cd = bpy.data.cameras.new('cam'); sc.camera = kit.link(bpy.data.objects.new('cam', cd))
    return eye, muzzle

def look(pos, at):
    p, t = Vector(pos), Vector(at); z = (p - t).normalized(); x = Vector((0, 1, 0)).cross(z).normalized(); y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = p; return m

for gun in GUNS:
    mid = -0.09 if gun == 'm4a1' else 0.0
    for name, fit in FITS.items():
        if name == 'light' and ONLY != 'side': continue
        eye, muzzle = scene(gun, fit)
        if ONLY in (None, 'side'):
            zc = (muzzle.z + 0.3) / 2
            camera(look((1.5, 0.12, zc - 0.25), (0, 0, zc)), 22, '%s-side-%s' % (gun, name))
            if name in ('bare', 'holo'): camera(look((-0.75, 0.42, zc - 1.05), (0, 0, zc)), 28, '%s-left-%s' % (gun, name))
        if ONLY in (None, 'aim'):   # the eye on the sight line, looking down the barrel
            camera(Matrix.Translation(eye), 46, '%s-aim-%s' % (gun, 'irons' if name == 'bare' else name))
        if ONLY in (None, 'hip') and name in ('bare', 'holo'):   # the camera at the shoulder, the gun at its hip point
            T = Matrix.Translation(HIP[gun]) @ Euler((0.02, 0.04, 0), 'YXZ').to_matrix().to_4x4()
            camera(T.inverted(), 58, '%s-hip-%s' % (gun, name))
