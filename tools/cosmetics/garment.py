# Shared library for the Steel Tide uniforms (tools/cosmetics/fatigues.py, heavy_suit.py), used inside Blender 5.1 with
# kit.py. A uniform is modelled over the fitted MakeHuman body (tools/people/fit.py) and skinned to the game's 23 bones.
#
# How a garment is made (the conventions are also in the repo's CLAUDE.md, People section):
#  - Everything is authored in GAME space as numpy arrays (class Mesh) and becomes one Blender object at the end.
#  - The base cloth (blouse, trousers) is the body's own surface (the MakeHuman topology follows the muscles and the
#    joints) cut along clean lines (hem, cuffs, neckline, waist, ankles: boundary vertices snapped onto the cut plane),
#    pushed out by a per-vertex ease and relaxed so it bridges hollows the way cloth does, never closer to the body than
#    its ease. Each cloth vertex keeps the skin weights of the body vertex it came from, so it bends exactly as the skin
#    under it. Parts laid on the cloth (pockets, flaps, collar, cuffs, belt) take the weights of the cloth under them;
#    small rigid parts (buttons, buckles, eyelets) one set of weights for the whole part, so they never shear. At most two
#    bones a vertex, as the game draws figures.
#  - Openings have cloth thickness: hem() turns each cut edge under (a rolled edge and a facing inside).
#  - Seams and stitching come from two per-vertex fields baked by the material: 'seam' (signed distance in metres to the
#    nearest seam; stitch rows lie on its positive side) and 'along' (metres along that seam, for the stitch dashes).
#    Plane seams are exact under linear interpolation, so the lines stay crisp at any texture size.
#  - Folds: per-vertex weights 'fh' (horizontal folds: elbows, knees), 'fv' (vertical: blousing over a belt or a boot)
#    and 'fd' (diagonal: armpits, crotch) drive ridged noise in the bump; geometric folds are only the big ones.
#  - Two UV maps: 'UVMap' (the baked textures; made by kit.unwrap) and 'camo' (the cloth's own coordinates in tiles of
#    0.55 m, the game's camouflage scale, js/units/v2/humankit.js digitalCamo). Faces of the material 'cloth' are
#    exported with the material '<item>_camo': the game multiplies them by the nation's camouflage (gear.js).
import bpy, bmesh, math, os, sys, json
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import kit
from kit import log

BONES = [b[0] for b in kit.SK]; BI = {n: i for i, n in enumerate(BONES)}; NB = len(BONES)
SKP = np.array([b[2:5] for b in kit.SK], float)
ARMB = {s: [BI[n + s] for n in ('uarm', 'larm', 'hand', 'fin', 'fin2', 'thumb')] for s in 'LR'}
LEGB = {s: [BI[n + s] for n in ('uleg', 'lleg', 'foot')] for s in 'LR'}
NECK_N = np.array([0, 1.0, -0.39]) / np.linalg.norm([0, 1.0, -0.39]); NECK_P = np.array([0, 1.526, 0.0])  # the collar line (build.py)
TILE = 0.55
TAG_DETAIL, TAG_MID, TAG_HIDDEN = 1, 2, 4   # left out of: lod1 and lod2 / lod2 / both far levels
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0.0, 1.0))
unit = lambda v: np.asarray(v, float) / max(1e-12, float(np.linalg.norm(v)))

def limit2(W):
    """At most two bones a vertex, normalised (the game keeps the two strongest)."""
    W = np.asarray(W, float); o = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, o, 1); s = w.sum(1, keepdims=True); s[s <= 0] = 1
    out = np.zeros_like(W); np.put_along_axis(out, o, w / s, 1)
    z = W.sum(1) <= 0; out[z, BI['chest']] = 1.0
    return out

def triangulate(faces):
    T, F = [], []
    for i, f in enumerate(faces):
        for k in range(1, len(f) - 1): T.append((f[0], f[k], f[k + 1])); F.append(i)
    return np.array(T, np.int64), np.array(F, np.int64)

def vnormals(co, tris):
    n = np.zeros_like(co); a, b, c = co[tris[:, 0]], co[tris[:, 1]], co[tris[:, 2]]; fn = np.cross(b - a, c - a)
    for k in range(3): np.add.at(n, tris[:, k], fn)
    l = np.linalg.norm(n, axis=1, keepdims=True); l[l == 0] = 1; return n / l

def adjacency(n, faces):
    nb = [set() for _ in range(n)]
    for f in faces:
        for k in range(len(f)): a, b = f[k], f[(k + 1) % len(f)]; nb[a].add(b); nb[b].add(a)
    return [np.array(sorted(s), np.int64) for s in nb]

def boundary_loops(faces):
    """Closed boundary loops as ordered vertex lists (in the faces' own winding)."""
    cnt = {}
    for f in faces:
        for k in range(len(f)): a, b = f[k], f[(k + 1) % len(f)]; key = (min(a, b), max(a, b)); cnt[key] = cnt.get(key, 0) + 1
    nxt = {}
    for f in faces:
        for k in range(len(f)):
            a, b = f[k], f[(k + 1) % len(f)]
            if cnt[(min(a, b), max(a, b))] == 1: nxt[a] = b
    loops, seen = [], set()
    for s in list(nxt):
        if s in seen: continue
        L = [s]; seen.add(s); v = nxt[s]
        while v != s and v in nxt and v not in seen: L.append(v); seen.add(v); v = nxt[v]
        loops.append(L)
    return loops

# ================================================================== the mesh as arrays
class Mesh:
    """co (n, 3) game space; faces: lists of vertex indices; W (n, 23) skin weights; per face: mat (name), tag (bits),
    cuv (list of (u, v) per corner or None); per vertex float attributes A[name]."""
    DEF = {'seam': 1.0, 'along': 0.0, 'fh': 0.0, 'fv': 0.0, 'fd': 0.0, 'wear': 0.0}
    def __init__(self, co, faces, W=None, mat='cloth', tag=0):
        self.co = np.asarray(co, float).reshape(-1, 3).copy(); n = len(self.co)
        self.faces = [[int(i) for i in f] for f in faces]
        self.W = np.zeros((n, NB)) if W is None else np.asarray(W, float).reshape(n, NB).copy()
        self.mat = [mat] * len(self.faces); self.tag = [tag] * len(self.faces); self.cuv = [None] * len(self.faces); self.A = {}
    @property
    def n(self): return len(self.co)
    def attr(self, name):
        if name not in self.A: self.A[name] = np.full(self.n, self.DEF.get(name, 0.0))
        return self.A[name]
    def set_weights(self, w):  # one set of weights (dict bone -> weight, or a (23,) row) for every vertex: a rigid part
        row = np.zeros(NB)
        if isinstance(w, dict):
            for k, v in w.items(): row[BI[k]] = v
        else: row = np.asarray(w, float)
        self.W[:] = row; return self
    def add_vertex(self, p, W=None):
        self.co = np.vstack([self.co, np.asarray(p, float)[None]]); self.W = np.vstack([self.W, (np.zeros(NB) if W is None else W)[None]])
        for k in self.A: self.A[k] = np.append(self.A[k], self.DEF.get(k, 0.0))
        return self.n - 1

def merge(meshes):
    out = Mesh(np.zeros((0, 3)), [])
    names = set()
    for m in meshes: names.update(m.A)
    co, W, faces, mat, tag, cuv, A = [], [], [], [], [], [], {k: [] for k in names}; off = 0
    for m in meshes:
        co.append(m.co); W.append(m.W)
        faces += [[i + off for i in f] for f in m.faces]; mat += m.mat; tag += m.tag; cuv += m.cuv
        for k in names: A[k].append(m.A[k] if k in m.A else np.full(m.n, Mesh.DEF.get(k, 0.0)))
        off += m.n
    out.co = np.vstack(co); out.W = np.vstack(W); out.faces = faces; out.mat = mat; out.tag = tag; out.cuv = cuv
    out.A = {k: np.concatenate(v) for k, v in A.items()}
    return out

def to_object(M, name, mats):
    """mats: material name -> Blender material. One object: UV maps 'UVMap' (empty, for kit.unwrap) then 'camo', the float
    attributes, the face tags ('detail', 'mid', 'hidden'), vertex groups for the bones (two a vertex)."""
    keep = [i for i, f in enumerate(M.faces) if len(set(f)) >= 3]
    faces = [M.faces[i] for i in keep]
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(c) for c in kit.B_np(M.co)], [], faces); me.update()
    assert len(me.polygons) == len(faces), 'faces were dropped: %d of %d' % (len(me.polygons), len(faces))
    ob = kit.link(bpy.data.objects.new(name, me))
    order = []
    for i in keep:
        if M.mat[i] not in order: order.append(M.mat[i])
    for nm in order: me.materials.append(mats[nm])
    me.polygons.foreach_set('material_index', [order.index(M.mat[i]) for i in keep])
    me.uv_layers.new(name='UVMap'); cl = me.uv_layers.new(name='camo'); uvs = np.zeros((len(me.loops), 2))
    for p, i in zip(me.polygons, keep):
        c = M.cuv[i]
        if c is None: continue
        for k, li in enumerate(p.loop_indices): uvs[li] = c[k]
    cl.data.foreach_set('uv', uvs.ravel())
    for k, v in M.A.items():
        a = me.attributes.new(k, 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(v, np.float32))
    for key, bit in (('detail', TAG_DETAIL), ('mid', TAG_MID), ('hidden', TAG_HIDDEN)):
        a = me.attributes.new(key, 'INT', 'FACE'); a.data.foreach_set('value', [1 if (M.tag[i] & bit) else 0 for i in keep])
    W = limit2(M.W)
    for b in range(NB):
        idx = np.where(W[:, b] > 1e-4)[0]
        if not len(idx): continue
        vg = ob.vertex_groups.new(name=BONES[b])
        for j in idx: vg.add([int(j)], float(W[j, b]), 'REPLACE')
    for p in me.polygons: p.use_smooth = True
    return ob

def tidy_weights(ob):
    """After decimating: two bones a vertex, normalised (as the game draws)."""
    me = ob.data; names = {g.index: g.name for g in ob.vertex_groups}; W = np.zeros((len(me.vertices), NB))
    for v in me.vertices:
        for g in v.groups:
            if names[g.group] in BI: W[v.index, BI[names[g.group]]] = g.weight
    W = limit2(W)
    for g in list(ob.vertex_groups): ob.vertex_groups.remove(g)
    for b in range(NB):
        idx = np.where(W[:, b] > 1e-4)[0]
        if not len(idx): continue
        vg = ob.vertex_groups.new(name=BONES[b])
        for j in idx: vg.add([int(j)], float(W[j, b]), 'REPLACE')

def camo_first(ob):
    """Puts the 'camo' UV map right after 'UVMap' (glTF TEXCOORD_1) and drops any other."""
    me = ob.data; data = None
    if 'camo' in me.uv_layers:
        data = np.zeros(len(me.loops) * 2); me.uv_layers['camo'].data.foreach_get('uv', data)
    for uv in list(me.uv_layers):
        if uv.name != 'UVMap': me.uv_layers.remove(uv)
    cl = me.uv_layers.new(name='camo')
    if data is not None: cl.data.foreach_set('uv', data)
    me.uv_layers.active = me.uv_layers['UVMap']; me.uv_layers['UVMap'].active_render = True

# ================================================================== the body
class Body:
    """The fitted body (tone 0: every skin tone shares this body; only the heads differ)."""
    def __init__(self, H):
        self.co = np.asarray(H['fit'], float); self.faces = [list(f) for f in H['faces']]; self.W = limit2(H['W'])
        self.tris, _ = triangulate(self.faces); self.n = vnormals(self.co, self.tris)
        self.bvh = BVHTree.FromPolygons([Vector(c) for c in self.co], [tuple(int(i) for i in t) for t in self.tris])
        self.armw = {s: self.W[:, ARMB[s]].sum(1) for s in 'LR'}; self.legw = {s: self.W[:, LEGB[s]].sum(1) for s in 'LR'}
        self.anyarm = self.armw['L'] + self.armw['R']; self.anyleg = self.legw['L'] + self.legw['R']
        # one search tree per body part (torso and head, each arm, each leg): cloth is kept off its own part only, so a
        # sleeve hanging by the hip is not pushed away from the hip (through itself)
        rv = region_of(self.W); rf = np.array([np.bincount(rv[list(f)], minlength=5).argmax() for f in self.faces]); self.rbvh = {}
        for r in range(5):
            T = [tuple(int(i) for i in t) for fi, f in enumerate(self.faces) if rf[fi] == r for t in [(f[0], f[k], f[k + 1]) for k in range(1, len(f) - 1)]]
            if T: self.rbvh[r] = (BVHTree.FromPolygons([Vector(c) for c in self.co], T), np.array(T, np.int64))
    def nearest(self, p, r=None):
        """(point, smooth normal) of the body nearest p (game space); r: only that body part (region_of)."""
        if r is not None and r in self.rbvh:
            tree, tris = self.rbvh[r]; loc, fn, ti, d = tree.find_nearest(Vector(p))
            if loc is None: return None, None
            t = tris[ti]
        else:
            loc, fn, ti, d = self.bvh.find_nearest(Vector(p))
            if loc is None: return None, None
            t = self.tris[ti]
        b = bary(np.array(loc), self.co[t]); n = unit(b @ self.n[t])
        return np.array(loc), n

def region_of(W):
    """Body part of each vertex from its weights: 0 torso and head, 1 left arm, 2 right arm, 3 left leg, 4 right leg."""
    W = np.asarray(W); out = np.zeros(len(W), np.int64)
    for r, idx in ((1, ARMB['L']), (2, ARMB['R']), (3, LEGB['L']), (4, LEGB['R'])): out[W[:, idx].sum(1) > 0.5] = r
    return out

def bary(p, T):
    a, b, c = T; v0 = b - a; v1 = c - a; v2 = p - a
    d00 = v0 @ v0; d01 = v0 @ v1; d11 = v1 @ v1; d20 = v2 @ v0; d21 = v2 @ v1; den = d00 * d11 - d01 * d01
    if abs(den) < 1e-18: return np.array([1.0, 0, 0])
    v = (d11 * d20 - d01 * d21) / den; w = (d00 * d21 - d01 * d20) / den; u = 1 - v - w
    r = np.clip([u, v, w], 0, 1); return r / max(1e-12, r.sum())

def region(body, keep_face):
    """A Mesh of the body faces for which keep_face(face index, centre, vertex indices) is true; M.src = body vertex ids."""
    idx = [i for i, f in enumerate(body.faces) if keep_face(i, body.co[f].mean(0), f)]
    vs = sorted(set(v for i in idx for v in body.faces[i])); remap = {v: k for k, v in enumerate(vs)}
    M = Mesh(body.co[vs], [[remap[v] for v in body.faces[i]] for i in idx], body.W[vs]); M.src = np.array(vs)
    return M

def snap(M, loop, p0, nrm):
    """Moves the loop's vertices along nrm onto the plane (p0, nrm): a clean cut line."""
    n = unit(nrm)
    for v in loop: M.co[v] -= n * ((M.co[v] - p0) @ n)

def dress(M, body, ease, iters=14, planes=(), kmin=0.72, P=None):
    """Pushes the cloth out by ease (per vertex, metres along the body's normal), then relaxes it with volume-keeping
    (Taubin) smoothing, which irons out the body's small forms (nipples, navel, muscle lines) and bridges hollows, while
    no vertex may come closer to the body than kmin x its ease. planes: [(loop, p0, nrm)] keep the cut edges on their
    planes. The ease is kept as the attribute 'ease' (for later clearance passes)."""
    if P is None: src = M.src; P = body.co[src] + body.n[src] * ease[:, None]
    nb = adjacency(M.n, M.faces); bnd = {}
    for loop, p0, nrm in planes:
        for k, v in enumerate(loop): bnd[v] = (loop[k - 1], loop[(k + 1) % len(loop)], p0, unit(nrm))
    inner = np.array([i not in bnd and len(nb[i]) > 0 for i in range(M.n)]); bi = np.array(sorted(bnd), np.int64)
    nbm = [nb[i] for i in range(M.n)]
    def step(P, f):
        Q = P.copy()
        for i in np.where(inner)[0]: Q[i] = P[i] + f * (P[nbm[i]].mean(0) - P[i])
        for i in bi: a, b, _, _ = bnd[i]; Q[i] = P[i] + f * ((P[a] + P[b]) / 2 - P[i])
        return Q
    rg = region_of(M.W)
    for it in range(iters):
        P = step(step(P, 0.5), -0.53)
        P = clear(P, body, ease * kmin, bnd, rg)
    M.co = P; M.A['ease'] = np.asarray(ease, float).copy()
    return M

def clear(P, body, dmin, bnd={}, rg=None):
    """Puts back any vertex closer to its own body part (rg: region_of) than dmin (along the body's normal); cut edges
    stay on their planes."""
    P = P.copy()
    for i in range(len(P)):
        loc, n = body.nearest(P[i], None if rg is None else int(rg[i]))
        if loc is None: continue
        s = (P[i] - loc) @ n
        if s < dmin[i]:
            d = n * (dmin[i] - s)
            if i in bnd: nn = bnd[i][3]; d = d - nn * (d @ nn)
            P[i] = P[i] + d
        if i in bnd: _, _, p0, nn = bnd[i]; P[i] -= nn * ((P[i] - p0) @ nn)
    return P

def from_object(ob, mat='cloth'):
    """A Blender object (after subdividing or decimating) back to a Mesh: positions, faces, weights, 'camo' UVs, float
    attributes. Material names per face from the object's slots."""
    me = ob.data; n = len(me.vertices); co = np.zeros(n * 3); me.vertices.foreach_get('co', co); co = kit.G_np(co.reshape(-1, 3))
    faces = [list(p.vertices) for p in me.polygons]
    M = Mesh(co, faces, None, mat)
    names = {g.index: g.name for g in ob.vertex_groups}
    for v in me.vertices:
        for gg in v.groups:
            if names[gg.group] in BI: M.W[v.index, BI[names[gg.group]]] = gg.weight
    M.W = limit2(M.W)
    slots = [s.material.name if s.material else mat for s in ob.material_slots]
    if slots: M.mat = [slots[p.material_index] for p in me.polygons]
    if 'camo' in me.uv_layers:
        uv = np.zeros(len(me.loops) * 2); me.uv_layers['camo'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        M.cuv = [[tuple(uv[li]) for li in p.loop_indices] for p in me.polygons]
    for a in me.attributes:
        if a.domain == 'POINT' and a.data_type == 'FLOAT' and not a.name.startswith('.'):
            v = np.zeros(n); a.data.foreach_get('value', v); M.A[a.name] = v
    return M

def refine(M, body, name, target, planes_y=()):
    """Subdivides the cloth once (Catmull-Clark: a smooth silhouette), puts it back off the body (by its 'ease'), then
    decimates it to `target` triangles with its open edges held. Weights, 'camo' UVs and attributes are carried.
    planes_y: heights of horizontal cut edges to keep exact."""
    mats = {m: bpy.data.materials.get(m) or bpy.data.materials.new(m) for m in set(M.mat)}
    ob = to_object(M, name, mats)
    s = ob.modifiers.new('ss', 'SUBSURF'); s.levels = 1; s.render_levels = 1; s.boundary_smooth = 'PRESERVE_CORNERS'; s.uv_smooth = 'PRESERVE_BOUNDARIES'
    kit.apply(ob); M2 = from_object(ob); kit.remove(ob)
    # the subdivided surface sank a little on convex parts: clear it again (cut edges held on their planes)
    bnd = {}
    for L in boundary_loops(M2.faces):
        y = M2.co[L, 1].mean()
        for k, v in enumerate(L): bnd[v] = (L[k - 1], L[(k + 1) % len(L)], np.array([0, y, 0]), np.array([0, 1.0, 0]))
    for L in boundary_loops(M2.faces):
        c = M2.co[L].mean(0)
        if c[1] > 1.35:  # the neckline: its own plane
            for v in L: bnd[v] = (0, 0, NECK_P, NECK_N)
    M2.co = clear(M2.co, body, M2.A['ease'] * 0.8, bnd, region_of(M2.W))
    ob = to_object(M2, name, mats); lo = lod_from(ob, name + '_d', target); kit.remove(ob)
    M3 = from_object(lo); kit.remove(lo)
    log('%s refined: %d faces' % (name, len(M3.faces)))
    return M3

def mesh_normals(M):
    T, _ = triangulate(M.faces); return vnormals(M.co, T)

def hem(M, loop, th=0.0026, depth=0.016, roll=0.0011, inward=None, mat=None):
    """Turns a cut edge under: a rounded fold just past the edge, the inner face, and a facing `depth` up inside. The
    new faces copy the edge's weights and camouflage coordinates. inward: optional per-vertex direction into the cloth
    (default: from the edge toward its neighbours)."""
    N = mesh_normals(M); nb = adjacency(M.n, M.faces); L = list(loop); n = len(L); ring = set(L)
    T = []
    for k, v in enumerate(L):
        if inward is not None: t = unit(inward(v))
        else:
            ins = [u for u in nb[v] if u not in ring]
            t = unit(M.co[ins].mean(0) - M.co[v]) if ins else -N[v]
        e = unit(M.co[L[(k + 1) % n]] - M.co[L[k - 1]]); t = unit(t - e * (t @ e) - N[v] * (t @ N[v])); T.append(t)
    T = np.array(T); base = [L]
    cu = vertex_cuv(M)
    rings = [(-T * roll * 0.9 - N[L] * th * 0.5), (-N[L] * th), (-N[L] * th + T * depth)]
    new = []
    for off in rings:
        idx = []
        for k, v in enumerate(L): j = M.add_vertex(M.co[v] + off[k], M.W[v]); idx.append(j)
        new.append(idx)
    allr = [L] + new; m = mat or M.mat[0]
    for r in range(3):
        A, Bn = allr[r], allr[r + 1]
        for k in range(n):
            q = [A[k], A[(k + 1) % n], Bn[(k + 1) % n], Bn[k]]
            M.faces.append(q); M.mat.append(m); M.tag.append(0); M.cuv.append([tuple(cu[v]) for v in (L[k], L[(k + 1) % n], L[(k + 1) % n], L[k])])
    # the outer strip continues the cloth's winding; orient the rest to match
    orient_strip(M, len(M.faces) - 3 * n, 3 * n, L)
    return new

def orient_strip(M, f0, cnt, loop):
    """Makes the hem's faces wind like the cloth face next to the loop (shared edges run opposite ways)."""
    own = {}
    for f in M.faces[:f0]:
        for k in range(len(f)): own[(f[k], f[(k + 1) % len(f)])] = True
    a, b = loop[0], loop[1]
    first = M.faces[f0]
    # the hem's first face uses edge (loop[0] -> loop[1]); the cloth face has it too: if the cloth has (a, b), flip ours
    flip = (a, b) in own
    if flip:
        for i in range(f0, f0 + cnt):
            M.faces[i] = M.faces[i][::-1]; c = M.cuv[i]
            if c: M.cuv[i] = c[::-1]

def vertex_cuv(M):
    cu = np.zeros((M.n, 2)); c = np.zeros(M.n)
    for f, uv in zip(M.faces, M.cuv):
        if uv is None: continue
        for v, q in zip(f, uv): cu[v] += q; c[v] += 1
    return cu / np.maximum(1, c)[:, None]

# ================================================================== a surface to lay parts on
def subset(M, keep_face):
    """A Mesh of the faces of M for which keep_face(face index) is true (vertices, weights and attributes carried)."""
    idx = [i for i in range(len(M.faces)) if keep_face(i)]; vs = sorted(set(v for i in idx for v in M.faces[i])); remap = {v: k for k, v in enumerate(vs)}
    S = Mesh(M.co[vs], [[remap[v] for v in M.faces[i]] for i in idx], M.W[vs]); S.mat = [M.mat[i] for i in idx]; S.cuv = [M.cuv[i] for i in idx]
    S.A = {k: v[vs] for k, v in M.A.items()}; return S

class Surf:
    def __init__(self, M):
        self.M = M; self.T, self.F = triangulate(M.faces); self.co = M.co.copy(); self.n = vnormals(self.co, self.T)
        self.bvh = BVHTree.FromPolygons([Vector(c) for c in self.co], [tuple(int(i) for i in t) for t in self.T]); self.W = M.W.copy()
    def hit(self, o, d):
        loc, fn, ti, dist = self.bvh.ray_cast(Vector(o), Vector(unit(d)), 2.0)
        if loc is None: return None
        t = self.T[ti]; b = bary(np.array(loc), self.co[t]); return np.array(loc), unit(b @ self.n[t]), b @ self.W[t]
    def nearest(self, p):
        loc, fn, ti, d = self.bvh.find_nearest(Vector(p))
        t = self.T[ti]; b = bary(np.array(loc), self.co[t]); return np.array(loc), unit(b @ self.n[t]), b @ self.W[t]

def outline_rect(w, h, r, seg=4, chamfer=None):
    """A closed outline (CCW, (a, b)) of a w x h rectangle with corner radius r; chamfer: (bottom corner cut) as a fraction."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, -h / 2 + r, -math.pi / 2), (w / 2 - r, h / 2 - r, 0.0), (-w / 2 + r, h / 2 - r, math.pi / 2), (-w / 2 + r, -h / 2 + r, math.pi)):
        for k in range(seg + 1):
            a = a0 + (math.pi / 2) * k / seg; pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def resample2(pts, step):
    P = [np.array(p, float) for p in pts] + [np.array(pts[0], float)]; L = [0.0]
    for i in range(len(P) - 1): L.append(L[-1] + np.linalg.norm(P[i + 1] - P[i]))
    n = max(8, int(round(L[-1] / step))); out = []
    for k in range(n):
        t = L[-1] * k / n; i = max(0, min(len(P) - 2, int(np.searchsorted(L, t) - 1))); f = (t - L[i]) / max(1e-9, L[i + 1] - L[i]); out.append(P[i] * (1 - f) + P[i + 1] * f)
    return np.array(out), L[-1]

def plate(surf, C, U, V, outline, front, back=-0.0008, step=0.012, insets=(0.0, 0.0022, 0.0075), bulge=0.0, mat='cloth', tag=0, lift=None, rigid=False, cuv_off=(0.0, 0.0), D=None, edge=0.55):
    """A panel laid on the surface (pocket, flap, tape, placket): the outline (a, b) in the frame (C, U, V) is projected
    onto the surface along D (default U x V, pointing into the cloth), raised `front` off it (an edge rounded down to
    `edge` x front), bulged in the middle, with a rim down to `back` (into the cloth). 'seam' = distance in from the
    outline (stitching), 'along' = metres round it. lift(a, b) -> extra height (a flap standing off a pocket)."""
    C = np.asarray(C, float); U = unit(U); V = unit(V); D = unit(D if D is not None else np.cross(U, V))
    O, per = resample2(outline, step); n = len(O)
    inn = []
    for i in range(n):
        a = O[i - 1]; b = O[(i + 1) % n]; t = unit(b - a); inn.append(np.array([-t[1], t[0]]))
    inn = np.array(inn); cen = O.mean(0)
    inr = np.min(np.abs([[((q - O[i]) @ inn[i]) for i in range(n)] for q in [cen]]))  # (rough) inradius
    ins = [e for e in insets if e < inr * 0.55]
    rings = [O + inn * e for e in ins]; last = rings[-1]
    for s in (0.66, 0.33): rings.append(cen + (last - cen) * s)
    al = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(O, -1, 0) - O, axis=1))[:-1]])
    seg = [(O[i], O[(i + 1) % n]) for i in range(n)]
    def edist(q):  # distance of a point inside the outline to the outline
        best = 1e9
        for a, b in seg:
            d = b - a; t = max(0.0, min(1.0, ((q - a) @ d) / max(1e-12, d @ d))); best = min(best, float(np.linalg.norm(q - (a + d * t))))
        return best
    def at(ab):
        p0 = C + U * ab[0] + V * ab[1]; h = surf.hit(p0 - D * 0.25, D)
        if h is None: h = surf.nearest(p0)
        return h
    pts, nrm, W, seam, along = [], [], [], [], []
    for r, ring in enumerate(rings):
        for i in range(n):
            ab = ring[i]; p, nn, w = at(ab); e = edist(ab) if r else 0.0
            k = min(1.0, edge + (1 - edge) * (e / 0.0022)); h = front * k + bulge * float(sm(e / 0.03)) + (lift(ab[0], ab[1]) if lift else 0.0)
            pts.append(p + nn * h); nrm.append(nn); W.append(w); seam.append(e); along.append(al[i])
    nr = len(rings); faces = []
    for r in range(nr - 1):
        for i in range(n): faces.append([r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i])
    c0 = len(pts); cp = at(cen); ec = edist(cen); pts.append(cp[0] + cp[1] * (front + bulge * float(sm(ec / 0.03)) + (lift(cen[0], cen[1]) if lift else 0.0))); nrm.append(cp[1]); W.append(cp[2]); seam.append(ec); along.append(0.0)
    for i in range(n): faces.append([(nr - 1) * n + i, (nr - 1) * n + (i + 1) % n, c0])
    # rim: from the front edge down to `back`
    b0 = len(pts)
    for i in range(n):
        p, nn, w = at(O[i]); pts.append(p + nn * (back + (lift(O[i][0], O[i][1]) * 0.85 if lift else 0.0))); nrm.append(nn); W.append(w); seam.append(0.0); along.append(al[i])
    for i in range(n): faces.append([b0 + i, b0 + (i + 1) % n, (i + 1) % n, i])
    M = Mesh(np.array(pts), faces, np.array(W), mat, tag)
    # face winding: the front must face along the surface normal
    Tn = mesh_normals(M); s = sum((Tn[i] @ nrm[i]) for i in range(n, 2 * n))
    if s < 0: M.faces = [f[::-1] for f in M.faces]
    M.A['seam'] = np.array(seam); M.A['along'] = np.array(along)
    ab = np.array([[(p - C) @ U, (p - C) @ V] for p in M.co])
    M.cuv = [[tuple((ab[v] + np.array(cuv_off)) / TILE) for v in f] for f in M.faces]
    if rigid: M.W[:] = limit2(np.mean(M.W, 0, keepdims=True))
    return M

def edge_steps(L, step, near=(0.0022, 0.0075)):
    """Positions across a length L, dense at both edges (rows at `near` from each edge), at most `step` apart inside."""
    a = [e for e in near if e < L * 0.3]; inner0, inner1 = (a[-1] if a else 0.0), L - (a[-1] if a else 0.0)
    k = max(1, int(math.ceil((inner1 - inner0) / step)))
    mid = list(np.linspace(inner0, inner1, k + 1))
    return np.array([0.0] + a[:-1] + mid + [L - e for e in a[:-1][::-1]] + [L])

def panel(surf, C, U, V, w, h, front, back=-0.0008, r=0.01, rb=None, step=0.014, bulge=0.0, mat='cloth', tag=0, lift=None, rigid=False, cuv_off=(0.0, 0.0), D=None, edge=0.55, th=None, near=(0.0022, 0.0075)):
    """A panel laid on the surface (pocket, flap, tape, placket, pad): a w x h grid in the frame (C, U, V) with rounded
    corners (r at the top, rb at the bottom: a flap's cut corners), its rows dense at the edges, projected onto the
    surface along D (default U x V, into the cloth) and raised `front` (the edge rounded down to `edge` x front), bulged
    in the middle; a rim goes down to `back` (into the cloth: sewn on) or, with th, to `th` under the top (a free edge:
    flaps). 'seam' = distance in from the edge (stitching), 'along' = metres along it. lift(a, b) -> extra height."""
    C = np.asarray(C, float); U = unit(U); V = unit(V); D = unit(D if D is not None else np.cross(U, V)); rb = r if rb is None else rb
    A_ = edge_steps(w, step, near) - w / 2; B_ = edge_steps(h, step, near) - h / 2; na, nb = len(A_), len(B_)
    def corner(a, b):
        rr = r if b > 0 else rb
        ca = abs(a) - (w / 2 - rr); cb = abs(b) - (h / 2 - rr)
        if rr <= 0 or ca <= 0 or cb <= 0: return a, b
        m = max(ca, cb); q = math.hypot(ca, cb); k = m / q
        return math.copysign(w / 2 - rr + ca * k, a), math.copysign(h / 2 - rr + cb * k, b)
    G2 = np.array([[corner(a, b) for a in A_] for b in B_])  # (nb, na, 2)
    ring = [G2[0, i] for i in range(na)] + [G2[j, -1] for j in range(1, nb)] + [G2[-1, i] for i in range(na - 2, -1, -1)] + [G2[j, 0] for j in range(nb - 2, 0, -1)]
    O = np.array(ring); n = len(O); segs = [(O[i], O[(i + 1) % n]) for i in range(n)]
    al = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(O, -1, 0) - O, axis=1))[:-1]])
    def edist(q):
        best = 1e9; bi = 0
        for i, (a, b) in enumerate(segs):
            d = b - a; t = max(0.0, min(1.0, ((q - a) @ d) / max(1e-12, d @ d))); dd = float(np.linalg.norm(q - (a + d * t)))
            if dd < best: best = dd; bi = i
        return best, al[bi] + float(np.linalg.norm(q - segs[bi][0]))
    def at(ab):
        p0 = C + U * ab[0] + V * ab[1]; hh = surf.hit(p0 - D * 0.25, D)
        return hh if hh is not None else surf.nearest(p0)
    pts, Wv, seam, along, base = [], [], [], [], []
    for j in range(nb):
        for i in range(na):
            ab = G2[j, i]; p, nn, wv = at(ab); e, s_al = edist(ab)
            k = min(1.0, edge + (1 - edge) * (e / max(1e-6, near[0])))
            hgt = front * k + bulge * float(sm(e / 0.03)) + (lift(ab[0], ab[1]) if lift else 0.0)
            pts.append(p + nn * hgt); Wv.append(wv); seam.append(e); along.append(s_al); base.append((p, nn, hgt))
    faces = [[j * na + i, j * na + i + 1, (j + 1) * na + i + 1, (j + 1) * na + i] for j in range(nb - 1) for i in range(na - 1)]
    bidx = [i for i in range(na)] + [j * na + na - 1 for j in range(1, nb)] + [(nb - 1) * na + i for i in range(na - 2, -1, -1)] + [j * na for j in range(nb - 2, 0, -1)]
    r0 = len(pts)
    for k, vi in enumerate(bidx):
        p, nn, hgt = base[vi]; pts.append(p + nn * ((hgt - th) if th is not None else back)); Wv.append(Wv[vi]); seam.append(0.0); along.append(al[k])
    m = len(bidx)
    for k in range(m): faces.append([bidx[(k + 1) % m], bidx[k], r0 + k, r0 + (k + 1) % m])  # shared edges run opposite ways
    M = Mesh(np.array(pts), faces, np.array(Wv), mat, tag)
    Tn = mesh_normals(M); c = (nb // 2) * na + na // 2
    if Tn[c] @ base[c][1] < 0: M.faces = [f[::-1] for f in M.faces]
    M.A['seam'] = np.array(seam); M.A['along'] = np.array(along)
    ab = np.array([[(p - C) @ U, (p - C) @ V] for p in M.co])
    M.cuv = [[tuple((ab[v] + np.array(cuv_off)) / TILE) for v in f] for f in M.faces]
    if rigid: M.W[:] = limit2(np.mean(M.W, 0, keepdims=True))
    return M

def button(surf, C, D, r=0.0062, h=0.0026, U=None, mat='button', seg=10, tag=TAG_DETAIL, sink=0.0004):
    """A sewn button lying on the surface hit from C along D: a dished disc with a raised rim."""
    hp = surf.hit(np.asarray(C) - unit(D) * 0.2, D) or surf.nearest(C); p, n, w = hp
    U = unit(np.cross(n, [0, 1, 0]) if U is None else U); V = np.cross(n, U)
    prof = [(0.0, h * 0.55), (r * 0.6, h * 0.7), (r * 0.88, h), (r, h * 0.7), (r * 1.02, -sink)]
    pts = []; faces = []
    for (rad, y) in prof:
        for j in range(seg): a = 2 * math.pi * j / seg; pts.append(p + n * y + (U * math.cos(a) + V * math.sin(a)) * rad)
    for i in range(len(prof) - 1):
        for j in range(seg): faces.append([i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg])
    M = Mesh(np.array(pts), faces, None, mat, tag); M.W[:] = limit2(w[None])
    Tn = mesh_normals(M)
    fix_out(M, p - n * 0.02)
    return M

def fix_out(M, centre):
    """Winds every face away from a point inside the part (small convex parts)."""
    c = np.asarray(centre, float)
    for i, f in enumerate(M.faces):
        P = M.co[f]; nn = np.cross(P[1] - P[0], P[2] - P[0])
        if nn @ (P.mean(0) - c) < 0:
            M.faces[i] = f[::-1]
            if M.cuv[i]: M.cuv[i] = M.cuv[i][::-1]
    return M

def band(surf, axis, ys, seg, off, th, mat='cloth', tag=0, a0=0.0, cuv_r=None, roll=0.0012, open_gap=None):
    """A band round a body part (cuff, waistband, belt): rows at heights ys (or along an axis function), columns round
    axis(y) -> (centre, side direction for angle 0, up). Each point is the surface hit from outside toward the axis,
    raised `off`; the band has thickness th with rolled top and bottom edges. 'seam' = distance from the nearer edge,
    'along' = metres round. open_gap: (angle0, angle1) left open (a belt's buckle)."""
    rows = []; Wr = []; N = []
    angs = [a0 + 2 * math.pi * j / seg for j in range(seg)] if open_gap is None else list(np.linspace(open_gap[1], open_gap[0] + 2 * math.pi, seg))
    closed = open_gap is None
    for y in ys:
        c, side, up = axis(y); c = np.asarray(c, float); side = unit(side); fw = np.cross(up, side); row = []; wr = []; nr = []
        for a in angs:
            d = side * math.cos(a) + fw * math.sin(a); h = surf.hit(c + d * 0.4, -d)
            if h is None: h = surf.nearest(c + d * 0.1)
            row.append(h[0] + h[1] * off); wr.append(h[2]); nr.append(h[1])
        rows.append(row); Wr.append(wr); N.append(nr)
    rows = np.array(rows); Wr = np.array(Wr); N = np.array(N); R, S = rows.shape[:2]
    # outer face rows, then the rolled bottom and top edges and the inner face
    up0 = unit(rows[-1].mean(0) - rows[0].mean(0))
    layers = [rows[0] - N[0] * th * 0.5 - up0 * roll] + [rows[i] for i in range(R)] + [rows[-1] - N[-1] * th * 0.5 + up0 * roll, rows[-1] - N[-1] * th] + [rows[i] - N[i] * th for i in range(R - 2, 0, -1)] + [rows[0] - N[0] * th]
    wl = [Wr[0]] + [Wr[i] for i in range(R)] + [Wr[-1], Wr[-1]] + [Wr[i] for i in range(R - 2, 0, -1)] + [Wr[0]]
    nl = len(layers); pts = np.concatenate(layers); W = np.concatenate(wl)
    faces = []; cols = S if closed else S - 1; sgn = []
    for r in range(nl):
        r2 = (r + 1) % nl
        for j in range(cols): faces.append([r * S + j, r * S + (j + 1) % S, r2 * S + (j + 1) % S, r2 * S + j]); sgn.append(1 if (r <= R + 1 or r == nl - 1) else -1)
    if not closed:  # the ends of an open band (a belt's tip): close each end's cross-section
        for j in (0, S - 1):
            cap = [r * S + j for r in range(nl)]; faces.append(cap if j else cap[::-1]); sgn.append(0)
    M = Mesh(pts, faces, W, mat, tag)
    M._sgn = sgn
    ylen = [0.0] + list(np.cumsum([np.linalg.norm(rows[i + 1].mean(0) - rows[i].mean(0)) for i in range(R - 1)])); H = ylen[-1]
    lay_y = [-0.002] + ylen + [H + 0.002, H] + [ylen[i] for i in range(R - 2, 0, -1)] + [0.0]
    circ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rows[0], axis=0), axis=1))])
    seam = np.concatenate([[min(y, H - y) if 0 < r <= R else 0.0] * S for r, y in enumerate(lay_y)])
    M.A['seam'] = np.maximum(seam, 0.0); M.A['along'] = np.tile(circ, nl)
    rad = cuv_r or 1.0
    M.cuv = [[(M.A['along'][v] / TILE, lay_y[v // S] / TILE) for v in f] for f in M.faces]
    fix_out_axis(M, axis)
    return M

def fix_out_axis(M, axis):
    """Winds the band's outer faces away from its axis and its inner faces toward it."""
    sg = getattr(M, '_sgn', [1] * len(M.faces))
    for i, f in enumerate(M.faces):
        if sg[i] == 0: continue
        P = M.co[f]; nn = np.cross(P[1] - P[0], P[2] - P[0]); c = P.mean(0); ax, _, _ = axis(c[1])
        if (nn @ (c - np.asarray(ax))) * sg[i] < 0:
            M.faces[i] = f[::-1]
            if M.cuv[i]: M.cuv[i] = M.cuv[i][::-1]

def strap_path(surf, pts, w, th, mat, tag=0, step=0.006, D=None, rigid=False, seam_edge=True):
    """A flat strap (belt loop, tab) lying on the surface along a polyline of game points (each projected onto the
    surface along its normal): width w, thickness th, rounded ends."""
    P = [np.asarray(p, float) for p in pts]; L = [0.0]
    for i in range(len(P) - 1): L.append(L[-1] + np.linalg.norm(P[i + 1] - P[i]))
    n = max(2, int(round(L[-1] / step)) + 1); S = []
    for k in range(n):
        t = L[-1] * k / (n - 1); i = max(0, min(len(P) - 2, int(np.searchsorted(L, t) - 1))); f = (t - L[i]) / max(1e-9, L[i + 1] - L[i]); S.append(P[i] * (1 - f) + P[i + 1] * f)
    H = [surf.nearest(p) for p in S]; pts_, Wv, seam, along = [], [], [], []
    prof = [(-0.5, 0.0), (-0.5, 0.8), (-0.42, 1.0), (0.42, 1.0), (0.5, 0.8), (0.5, 0.0)]
    for k, (p, nn, wv) in enumerate(H):
        t = unit(S[min(n - 1, k + 1)] - S[max(0, k - 1)]); s = unit(np.cross(t, nn))
        for (a, o) in prof: pts_.append(p + s * a * w + nn * (o * th - 0.0006)); Wv.append(wv); seam.append(min(0.5 * w - abs(a * w), L[-1] * min(k, n - 1 - k) / (n - 1))); along.append(L[-1] * k / (n - 1))
    m = len(prof); faces = []
    for k in range(n - 1):
        for j in range(m - 1): faces.append([k * m + j, k * m + j + 1, (k + 1) * m + j + 1, (k + 1) * m + j])
    faces.append(list(range(m))[::-1]); faces.append([(n - 1) * m + j for j in range(m)])
    M = Mesh(np.array(pts_), faces, np.array(Wv), mat, tag); M.A['seam'] = np.array(seam); M.A['along'] = np.array(along)
    if rigid: M.W[:] = limit2(M.W.mean(0, keepdims=True))
    c = np.mean([h[0] for h in H], 0) - np.mean([h[1] for h in H], 0) * 0.05; fix_out(M, c)
    M.cuv = [[(M.A['along'][v] / TILE, 0.0) for v in f] for f in M.faces]
    return M

def solidify(M, th):
    """Gives an open sheet thickness: an inner copy `th` behind its faces (facing the other way) and a rim round its
    open edges. Attributes and weights are copied; the rim's 'seam' is 0."""
    N = mesh_normals(M); n0 = M.n; F0 = list(M.faces); loops = boundary_loops(F0)
    inner = M.co - N * th
    M.co = np.vstack([M.co, inner]); M.W = np.vstack([M.W, M.W])
    for k in M.A: M.A[k] = np.concatenate([M.A[k], M.A[k]])
    for i in range(len(F0)):
        M.faces.append([v + n0 for v in F0[i][::-1]]); M.mat.append(M.mat[i]); M.tag.append(M.tag[i]); M.cuv.append(M.cuv[i][::-1] if M.cuv[i] else None)
    for L in loops:
        for k in range(len(L)):
            a, b = L[k], L[(k + 1) % len(L)]
            M.faces.append([b, a, a + n0, b + n0]); M.mat.append(M.mat[0]); M.tag.append(M.tag[0]); M.cuv.append(None)
    return M

def ring_part(c, n, R, r, seg, mat, tag=TAG_DETAIL, k=4):
    """A small ring (an eyelet) lying on a surface at c with normal n: a torus of radius R and tube r, half sunk."""
    n = unit(n); U = unit(np.cross(n, [0, 1, 0]) if abs(n[1]) < 0.9 else np.cross(n, [1, 0, 0])); V = np.cross(n, U); pts = []
    for j in range(seg):
        a = 2 * math.pi * j / seg; d = U * math.cos(a) + V * math.sin(a)
        for q in range(k): b = 2 * math.pi * q / k; pts.append(c + d * (R + r * math.cos(b)) + n * (r * math.sin(b) + r * 0.3))
    faces = [[j * k + q, j * k + (q + 1) % k, ((j + 1) % seg) * k + (q + 1) % k, ((j + 1) % seg) * k + q] for j in range(seg) for q in range(k)]
    M = Mesh(np.array(pts), faces, None, mat, tag)
    for i, f in enumerate(M.faces):  # wind away from the tube's own centre line
        P = M.co[f]; nn = np.cross(P[1] - P[0], P[2] - P[0]); j = f[0] // k; a = 2 * math.pi * (j + 0.5) / seg
        cc = c + (U * math.cos(a) + V * math.sin(a)) * R + n * r * 0.3
        if nn @ (P.mean(0) - cc) < 0: M.faces[i] = f[::-1]
    return M

def tube(pts, r, sides, mat, tag=0, surf=None):
    """A thin tube along a polyline (laces, cords); weights from the surface under each ring."""
    P = [np.asarray(p, float) for p in pts]; n = len(P); out = []; Wv = []
    up = np.array([0, 1.0, 0])
    for i in range(n):
        t = unit(P[min(n - 1, i + 1)] - P[max(0, i - 1)]); u = unit(np.cross(t, up) if abs(t @ up) < 0.95 else np.cross(t, [1.0, 0, 0])); v = np.cross(t, u)
        for q in range(sides): a = 2 * math.pi * q / sides; out.append(P[i] + (u * math.cos(a) + v * math.sin(a)) * r)
        Wv.append(surf.nearest(P[i])[2] if surf is not None else np.zeros(NB))
    faces = [[i * sides + q, i * sides + (q + 1) % sides, (i + 1) * sides + (q + 1) % sides, (i + 1) * sides + q] for i in range(n - 1) for q in range(sides)]
    M = Mesh(np.array(out), faces, np.repeat(np.array(Wv), sides, 0), mat, tag)
    for i, f in enumerate(M.faces):
        Q = M.co[f]; nn = np.cross(Q[1] - Q[0], Q[2] - Q[0]); ring = f[0] // sides; cc = (P[ring] + P[min(n - 1, ring + 1)]) / 2
        if nn @ (Q.mean(0) - cc) < 0: M.faces[i] = f[::-1]
    M.W = limit2(M.W); return M

# ================================================================== people.bin parts (hands for gloves)
def load_part(name, lod=0):
    d = os.path.join(kit.REPO, 'assets', 'people'); meta = json.load(open(os.path.join(d, 'people.json'))); raw = open(os.path.join(d, 'people.bin'), 'rb').read()
    p = meta['parts'][name][str(lod)]; n = p['nv']
    co = np.frombuffer(raw, np.float32, n * 3, p['pos']).reshape(-1, 3).astype(np.float64)
    bw = np.frombuffer(raw, np.uint8, n * 4, p['bw']).reshape(-1, 4).astype(np.int64)
    weld = np.frombuffer(raw, np.uint32, n, p['weld']).astype(np.int64)
    idx = np.frombuffer(raw, np.uint32 if p['i32'] else np.uint16, p['ni'], p['idx']).astype(np.int64).reshape(-1, 3)
    W = np.zeros((n, NB)); t = bw[:, 2] / 255.0
    for i in range(n): W[i, bw[i, 0]] += 1 - t[i]; W[i, bw[i, 1]] += t[i]
    # weld the UV seams: one vertex per point of the surface
    u, first, inv = np.unique(weld, return_index=True, return_inverse=True)
    return co[first], inv[idx], W[first]

# ================================================================== Blender helpers
def attr_node(n, name):
    a = n.new('ShaderNodeAttribute'); a.attribute_name = name; a.attribute_type = 'GEOMETRY'; return a.outputs['Fac']

def smoothstep(n, x, a, b):
    """0 below a, 1 above b (a > b reverses)."""
    return n.ramp(x, 0.0, 1.0, a, b) if a < b else n.ramp(x, 1.0, 0.0, b, a)

def bake_pose(ob, rig, arm=0.75, leg=0.12):
    """Poses the item through an Armature modifier for baking: arms out, legs apart, so the sleeves, gloves and legs do
    not leave their shadows on the torso and the thighs (they move apart in the game). Returns the modifier."""
    m = ob.modifiers.new('bakepose', 'ARMATURE'); m.object = rig
    for name, ang in (('uarmR', arm), ('uarmL', -arm), ('ulegR', leg), ('ulegL', -leg)):
        pb = rig.pose.bones[name]; h = (rig.matrix_world @ pb.bone.head_local)
        R = Matrix.Rotation(ang, 4, Vector((0, -1, 0)))  # about the game's +z (Blender -y): the right arm and leg swing out to +x
        pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix
        bpy.context.view_layer.update()
    return m

def denoise(maps, k_orm=2, k_col=1):
    """The Cycles AO bake and the AO-driven grime are grainy; the grain is invisible on screen but costs the WebP files a
    lot. A soft blur takes it out (the occlusion, roughness and metalness k_orm px, the colours k_col px)."""
    def blur(a, k):
        for _ in range(k):
            a = (np.roll(a, 1, 0) + 2 * a + np.roll(a, -1, 0)) / 4; a = (np.roll(a, 1, 1) + 2 * a + np.roll(a, -1, 1)) / 4
        return a
    for key in ('ao', 'rough', 'metal'): maps[key] = blur(maps[key], k_orm)
    for key in list(maps):
        if key.startswith('color'): maps[key] = blur(maps[key], k_col)

def lod_from(src, name, target, drop=0, keep_boundary=True):
    """A lower detail level: the faces tagged with any bit of `drop` left out, then decimated (UVs and weights carried),
    with the open edges (hems, cuffs) held so they stay clean lines."""
    o = kit.copy(src, name)
    for key, bit in (('detail', TAG_DETAIL), ('mid', TAG_MID), ('hidden', TAG_HIDDEN)):
        if drop & bit: kit.drop_tagged(o, key)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free()
    if keep_boundary:
        bm = bmesh.new(); bm.from_mesh(o.data); edge = set()
        for e in bm.edges:
            if e.is_boundary: edge.update(v.index for v in e.verts)
        bm.free(); vg = o.vertex_groups.new(name='__dec')
        vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        if edge: vg.add(sorted(edge), 0.0, 'REPLACE')
    n0 = kit.tris(o)
    for _ in range(4):
        n = kit.tris(o)
        if n <= target * 1.04: break
        m = o.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = max(0.02, target / n); m.use_collapse_triangulate = True
        if keep_boundary: m.vertex_group = '__dec'; m.vertex_group_factor = 1.0; m.invert_vertex_group = False
        kit.apply(o)
    if keep_boundary and '__dec' in o.vertex_groups: o.vertex_groups.remove(o.vertex_groups['__dec'])
    tidy_weights(o); log('%s: %d -> %d triangles' % (name, n0, kit.tris(o)))
    return o
