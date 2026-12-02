# Steel Tide: the smaller "mobile" copies of the people and cosmetics files, made FROM the finished full-size files
# (nothing is re-modelled or re-baked). Phones, tablets and Fast Graphics load these first; see js/gfx/perf.js (assetTier),
# js/units/v2/people.js and js/units/v2/gear.js.
#
#   blender -b --python tools/mobile/build.py            (every file)
#   blender -b --python tools/mobile/build.py -- fatigues combat_helmet      (only these cosmetics, plus the people files)
#   blender -b --python tools/mobile/build.py -- --weapons [m4a1 holo ...]   (only the weapons, or only these)
#
# What it writes:
#   assets/cosmetics/m/<file>.glb            the same .glb without its near level (_lod0): the mid and far levels are kept
#                                            byte for byte (same Draco data), the three textures are halved (1024 -> 512)
#   assets/cosmetics/m/<file>_<nation>.webp  the nation colourways, halved
#   assets/people/m/people.json + people.bin the human base without its near level (mid and far only)
#   assets/people/m/skin_<i>.webp            the skin atlases, halved (2048 x 1536 -> 1024 x 768)
#   assets/people/m/fparms.glb, fparms_*.webp the first-person arm: the model as it is, its two detail maps halved (-- --arms does only these)
#   assets/weapons/m/<id>.glb, m/att/<id>.glb the marine weapons with their textures halved (every detail level kept)
# Run it again after any script in tools/cosmetics/ or tools/people/ has written a new full-size file.
# Blender is used only to read and write WebP images; the .glb and .bin files are cut up as plain bytes.
import bpy, json, os, shutil, struct, sys, tempfile
import numpy as np

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
COS, PEO, WEP = os.path.join(REPO, 'assets', 'cosmetics'), os.path.join(REPO, 'assets', 'people'), os.path.join(REPO, 'assets', 'weapons')
QUALITY = 80           # WebP quality of the halved textures
DROP = '_lod0'         # the level left out
TOTAL = {'before': 0, 'after': 0}

def log(*a): print('[mobile]', *a); sys.stdout.flush()

def halve_webp(src, dst, quality=QUALITY):
    """Reads an image file, averages every 2 x 2 pixels, writes an 8-bit WebP. Returns (w, h) of the result."""
    im = bpy.data.images.load(src, check_existing=False); im.colorspace_settings.name = 'Non-Color'
    w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px); bpy.data.images.remove(im)
    a = px.reshape(h, w, 4); w2, h2 = max(1, w // 2), max(1, h // 2)
    a = a[:h2 * 2, :w2 * 2].reshape(h2, 2, w2, 2, 4).mean(axis=(1, 3))
    alpha = bool(a[..., 3].min() < 0.999)
    out = bpy.data.images.new('m', w2, h2, alpha=alpha, float_buffer=False); out.colorspace_settings.name = 'Non-Color'
    if not alpha: a[..., 3] = 1.0
    out.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel()); out.filepath_raw = dst; out.file_format = 'WEBP'; out.save(filepath=dst, quality=quality)
    bpy.data.images.remove(out); return w2, h2

def halve_bytes(data, tmp, quality=QUALITY):
    a, b = os.path.join(tmp, 'in.webp'), os.path.join(tmp, 'out.webp')
    with open(a, 'wb') as f: f.write(data)
    size = halve_webp(a, b, quality)
    with open(b, 'rb') as f: return f.read(), size

def cut_glb(src, dst, tmp, drop_name=DROP):
    """Copies a .glb leaving out every node (and its mesh) whose name holds DROP, with the images halved.
    drop_name=None keeps every node (the weapons: only their textures are halved)."""
    raw = open(src, 'rb').read()
    magic, ver, _ = struct.unpack_from('<4sII', raw, 0); assert magic == b'glTF' and ver == 2, src
    jl = struct.unpack_from('<I', raw, 12)[0]; J = json.loads(raw[20:20 + jl]); bo = 20 + jl
    bl = struct.unpack_from('<I', raw, bo)[0]; BIN = raw[bo + 8:bo + 8 + bl]
    nodes = J['nodes']; kids = lambda i: nodes[i].get('children', [])
    drop = set()
    def mark(i):
        drop.add(i)
        for c in kids(i): mark(c)
    for i, n in enumerate(nodes):
        if drop_name and drop_name in n.get('name', ''): mark(i)
    assert drop or not drop_name, 'no %s node in %s' % (DROP, src)
    nmap = {}; keep_nodes = []
    for i, n in enumerate(nodes):
        if i not in drop: nmap[i] = len(keep_nodes); keep_nodes.append(n)
    for n in keep_nodes:
        if 'children' in n:
            n['children'] = [nmap[c] for c in n['children'] if c in nmap]
            if not n['children']: del n['children']
    for s in J.get('scenes', []): s['nodes'] = [nmap[c] for c in s['nodes'] if c in nmap]
    for s in J.get('skins', []):
        s['joints'] = [nmap[c] for c in s['joints']]
        if 'skeleton' in s: s['skeleton'] = nmap[s['skeleton']]
    # meshes still in use
    used_m = sorted({n['mesh'] for n in keep_nodes if 'mesh' in n}); mmap = {m: i for i, m in enumerate(used_m)}
    for n in keep_nodes:
        if 'mesh' in n: n['mesh'] = mmap[n['mesh']]
    meshes = [J['meshes'][m] for m in used_m]
    # accessors and buffer views still in use
    acc = set(); views = set()
    for m in meshes:
        for p in m['primitives']:
            acc.update(p.get('attributes', {}).values())
            if 'indices' in p: acc.add(p['indices'])
            d = p.get('extensions', {}).get('KHR_draco_mesh_compression')
            if d: views.add(d['bufferView'])
    for s in J.get('skins', []):
        if 'inverseBindMatrices' in s: acc.add(s['inverseBindMatrices'])
    acc = sorted(acc); amap = {a: i for i, a in enumerate(acc)}
    accessors = [J['accessors'][a] for a in acc]
    for a in accessors:
        if 'bufferView' in a: views.add(a['bufferView'])
    for im in J.get('images', []): views.add(im['bufferView'])
    for m in meshes:
        for p in m['primitives']:
            p['attributes'] = {k: amap[v] for k, v in p['attributes'].items()}
            if 'indices' in p: p['indices'] = amap[p['indices']]
    for s in J.get('skins', []):
        if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = amap[s['inverseBindMatrices']]
    # rebuild the binary part: kept views in their old order, images replaced by their halved copies
    img_of = {im['bufferView']: im for im in J.get('images', [])}
    views = sorted(views); vmap = {v: i for i, v in enumerate(views)}; out = bytearray(); new_views = []; sizes = []
    for v in views:
        bv = dict(J['bufferViews'][v]); data = BIN[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
        if v in img_of:
            assert img_of[v].get('mimeType') == 'image/webp', img_of[v]
            data, size = halve_bytes(data, tmp); sizes.append('%s %dx%d' % (img_of[v].get('name', '?'), size[0], size[1]))
        while len(out) % 4: out.append(0)
        bv['byteOffset'] = len(out); bv['byteLength'] = len(data); bv['buffer'] = 0; out += data; new_views.append(bv)
    while len(out) % 4: out.append(0)
    for a in accessors:
        if 'bufferView' in a: a['bufferView'] = vmap[a['bufferView']]
    for m in meshes:
        for p in m['primitives']:
            d = p.get('extensions', {}).get('KHR_draco_mesh_compression')
            if d: d['bufferView'] = vmap[d['bufferView']]
    for im in J.get('images', []): im['bufferView'] = vmap[im['bufferView']]
    J['nodes'] = keep_nodes; J['meshes'] = meshes; J['accessors'] = accessors; J['bufferViews'] = new_views; J['buffers'] = [{'byteLength': len(out)}]
    js = json.dumps(J, separators=(',', ':')).encode('utf8')
    while len(js) % 4: js += b' '
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total)); f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(out), b'BIN\0')); f.write(out)
    return len(raw), total, [m.get('name', '?') for m in meshes], sizes

def cut_people(tmp):
    """The human base without its near level."""
    out_dir = os.path.join(PEO, 'm'); os.makedirs(out_dir, exist_ok=True)
    meta = json.load(open(os.path.join(PEO, 'people.json'), 'r', encoding='utf8')); src = open(os.path.join(PEO, 'people.bin'), 'rb').read()
    out = bytearray()
    def put(off, n):
        nonlocal out
        while len(out) % 4: out.append(0)
        o = len(out); out += src[off:off + n]; return o
    for name, lods in meta['parts'].items():
        for lod in list(lods.keys()):
            if lod == '0': del lods[lod]; continue
            p = lods[lod]; nv = p['nv']
            p['pos'] = put(p['pos'], nv * 12); p['nrm'] = put(p['nrm'], nv * 4); p['uv'] = put(p['uv'], nv * 4); p['bw'] = put(p['bw'], nv * 4)
            p['weld'] = put(p['weld'], nv * 4); p['idx'] = put(p['idx'], p['ni'] * (4 if p['i32'] else 2))
    meta['mobile'] = True; meta['atlas'] = [meta['atlas'][0] // 2, meta['atlas'][1] // 2]
    js = json.dumps(meta, separators=(',', ':'))
    open(os.path.join(out_dir, 'people.json'), 'w', encoding='utf8').write(js); open(os.path.join(out_dir, 'people.bin'), 'wb').write(out)
    before = len(src) + os.path.getsize(os.path.join(PEO, 'people.json')); after = len(out) + len(js)
    log('people.bin + people.json: %d -> %d bytes' % (before, after))
    for i in range(len(meta['tones'])):
        a, b = os.path.join(PEO, 'skin_%d.webp' % i), os.path.join(out_dir, 'skin_%d.webp' % i)
        size = halve_webp(a, b, 84); before += os.path.getsize(a); after += os.path.getsize(b)
        log('skin_%d.webp: %d -> %d bytes (%d x %d)' % (i, os.path.getsize(a), os.path.getsize(b), size[0], size[1]))
    TOTAL['before'] += before; TOTAL['after'] += after
    cut_arms()

def cut_arms():
    """The first-person arm (tools/people/fparms.py): the model as it is (one level, 61 KB), its two detail maps halved (512 x 1024 -> 256 x 512)."""
    out_dir = os.path.join(PEO, 'm'); os.makedirs(out_dir, exist_ok=True); before = after = 0
    fa = os.path.join(PEO, 'fparms.glb')
    if os.path.isfile(fa): shutil.copyfile(fa, os.path.join(out_dir, 'fparms.glb')); before += os.path.getsize(fa); after += os.path.getsize(fa); log('fparms.glb: %d bytes, copied as it is' % os.path.getsize(fa))
    for f in ('fparms_n.webp', 'fparms_orm.webp'):
        a, b = os.path.join(PEO, f), os.path.join(out_dir, f)
        if os.path.isfile(a): size = halve_webp(a, b, 86); before += os.path.getsize(a); after += os.path.getsize(b); log('%s: %d -> %d bytes (%d x %d)' % (f, os.path.getsize(a), os.path.getsize(b), size[0], size[1]))
    TOTAL['before'] += before; TOTAL['after'] += after

def cut_weapons(tmp, only=()):
    """The marine weapons (tools/weapons/): every detail level kept (the one first-person gun is drawn from the near
    level on a phone too, and the geometry is small), textures halved (rifles 2048 -> 1024, sights 1024 -> 512, the
    other parts 512 -> 256, the shields 1024 -> 512). assets/weapons/<id>.glb -> assets/weapons/m/<id>.glb,
    att/<id>.glb -> m/att/<id>.glb, shield/<id>_<nation>.glb -> m/shield/<id>_<nation>.glb, melee/<id>.glb ->
    m/melee/<id>.glb (1024 -> 512)."""
    for sub in ('', 'att', 'shield', 'melee'):
        src_dir = os.path.join(WEP, sub); out_dir = os.path.join(WEP, 'm', sub)
        if not os.path.isdir(src_dir): continue
        os.makedirs(out_dir, exist_ok=True)
        for f in sorted(os.listdir(src_dir)):
            base, ext = os.path.splitext(f)
            if ext != '.glb' or (only and base not in only): continue
            before, after, meshes, sizes = cut_glb(os.path.join(src_dir, f), os.path.join(out_dir, f), tmp, None)
            log('weapons/%s%s: %d -> %d bytes; %s' % (sub + '/' if sub else '', f, before, after, ', '.join(sizes)))
            TOTAL['before'] += before; TOTAL['after'] += after

def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = set(a for a in argv if not a.startswith('-'))
    out_dir = os.path.join(COS, 'm'); os.makedirs(out_dir, exist_ok=True)
    if '--arms' in argv: cut_arms(); log('arms: %d -> %d bytes' % (TOTAL['before'], TOTAL['after'])); return   # only the first-person arm
    with tempfile.TemporaryDirectory() as tmp:
        cut_weapons(tmp, only)
        if '--weapons' in argv:   # only the weapons: the people and cosmetics files are left as they are
            log('weapons: %d -> %d bytes' % (TOTAL['before'], TOTAL['after'])); return
        cut_people(tmp)
        for f in sorted(os.listdir(COS)):
            base, ext = os.path.splitext(f); src = os.path.join(COS, f); dst = os.path.join(out_dir, f)
            if not os.path.isfile(src): continue
            item = base.rsplit('_', 1)[0] if ext == '.webp' else base
            if only and item not in only and base not in only: continue
            if ext == '.glb':
                before, after, meshes, sizes = cut_glb(src, dst, tmp)
                log('%s: %d -> %d bytes; keeps %s; %s' % (f, before, after, ', '.join(meshes), ', '.join(sizes)))
            elif ext == '.webp':
                size = halve_webp(src, dst); before, after = os.path.getsize(src), os.path.getsize(dst)
                log('%s: %d -> %d bytes (%d x %d)' % (f, before, after, size[0], size[1]))
            else: continue
            TOTAL['before'] += before; TOTAL['after'] += after
    log('all files: %d -> %d bytes' % (TOTAL['before'], TOTAL['after']))

main()
