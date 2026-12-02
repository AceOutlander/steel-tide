# The two marine shields (Heavy Ballistic Shield, Tactical Shield), built in Blender 5.1 by script, one file a nation:
#   assets/weapons/shield/<heavy|tactical>_<aethia|extro>.glb
# Our own designs: no maker's marks, no real insignia. The emblem is the game's own (Aethia's roundel, Extro's chevrons)
# and the name is the nation's. Everything is modelled and textured here; nothing is downloaded.
#
#   blender -b --python tools/weapons/shields.py -- [heavy] [tactical] [aethia] [extro] [--probe] [--preview <folder>] [--fast] [--tex <px>]
# (no names: all four files). Then the small copies for phones:  blender -b --python tools/mobile/build.py -- --weapons
#
# THE FILE'S FRAME (the game's, as docs/WEAPONS.md): metres, +Y up, +X to the holder's right, the face that takes the fire
# toward -Z. Origin: the middle of the bottom edge, in the middle of the slab's thickness.
# Meshes: shield_lod0 / shield_lod1 / shield_lod2 (one baked material) and glass (the viewport pane, with thickness).
# THE NUMBERS BELOW MUST STAY THE SAME AS `SHIELDS` IN js/core/arsenal.js (w, h, t, bow, win, gripL, gripR): the game holds,
# hits and looks through the model by those numbers.
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import kit

PI = math.pi
DIMS = {
    'heavy': dict(w=0.88, h=1.86, t=0.024, bow=1.5, corner=0.14, chamfer=0.0, win=(1.66, 0.30, 0.075), gripL=(-0.2, 1.25, 0.095), gripR=(0.2, 1.05, 0.095), emblem=(1.05, 0.13), name=(0.84, 0.05)),
    'tactical': dict(w=0.58, h=1.10, t=0.018, bow=1.1, corner=0.06, chamfer=0.10, win=(0.90, 0.34, 0.17), gripL=(0.03, 0.62, 0.085), gripR=None, emblem=(0.25, 0.082), name=(0.105, 0.034)),
}
# linear colours: the painted face, the trim, the emblem
NATION = {
    'aethia': dict(paint=kit.srgb('#56677c'), paint2=kit.srgb('#3f4d5f'), label='AETHIA', a=kit.srgb('#1d4f8f'), b=kit.srgb('#eef2f6')),
    'extro': dict(paint=kit.srgb('#39453b'), paint2=kit.srgb('#28312a'), label='EXTRO', a=kit.srgb('#d8321e'), b=kit.srgb('#f08a1c'), disc=kit.srgb('#1b2420')),
}
WANT = [a for a in gk.ARGS if a in DIMS] or list(DIMS); NATS = [a for a in gk.ARGS if a in NATION] or list(NATION)
OUT = os.path.join(gk.OUT, 'shield')

# ------------------------------------------------------------------ the bowed plate every part of a slab is cut from
def half_width(D, y, inset=0.0):
    """half the slab's width at height y: rounded corners (all four, or the bottom two) and chamfered top corners"""
    w, h, r, c = D['w'] / 2 - inset, D['h'] - inset, max(0.004, D['corner'] - inset), (max(0.0, D['chamfer'] - inset * 0.6) if D['chamfer'] > 0 else 0.0)
    y0 = inset
    def rnd(d): return w - r + math.sqrt(max(0.0, r * r - (r - d) ** 2)) if d < r else w
    hw = rnd(y - y0)
    if c > 0: hw = min(hw, w - c + (h - y)) if h - y < c else hw
    else: hw = min(hw, rnd(h - y))
    return max(0.002, hw)

def rows(D, y0, y1, inset=0.0):
    """heights at which the outline needs a row of points: close together through the corners"""
    r, c, h = max(0.004, D['corner'] - inset), D['chamfer'], D['h'] - inset; ys = {y0, y1}
    for k in range(1, 9):
        a = k / 8 * PI / 2
        for yy in (inset + r - r * math.cos(a), h - r + r * math.cos(a) if c == 0 else None):
            if yy is not None and y0 < yy < y1: ys.add(yy)
    if c > 0 and y0 < h - c < y1: ys.add(h - c)
    n = max(2, int((y1 - y0) / 0.09))
    for k in range(1, n): ys.add(y0 + (y1 - y0) * k / n)
    return sorted(ys)

def zf(D, x):
    """how far the slab's middle surface bows back toward the holder at x"""
    R = D['bow']; return R - math.sqrt(max(1e-9, R * R - x * x))

def plate(name, D, y0, y1, t, mat, inset=0.0, zoff=0.0, nx=22, xr=None, bevel=0.0015, seg=2):
    """A piece of the bowed slab between heights y0 and y1, `t` thick about the slab's middle surface (zoff moves it:
    negative toward the fire). inset: its outline stands this far inside the slab's own. xr = (x0, x1) limits it across."""
    ys = rows(D, y0, y1, inset); P = np.zeros((len(ys), 2 * (nx + 1), 3))
    for i, y in enumerate(ys):
        hw = half_width(D, y, inset); a, b = (-hw, hw) if xr is None else (max(-hw, xr[0]), min(hw, xr[1]))
        for j in range(nx + 1):
            x = a + (b - a) * j / nx; z = zf(D, x) + zoff
            P[i, j] = (x, y, z - t / 2); P[i, 2 * nx + 1 - j] = (x, y, z + t / 2)
    ob = kit.from_grid(name, P, True, True, True, gk.MATS[mat], False); ob['bev'] = [float(bevel), float(seg), 40.0]; return ob

def on_face(D, x, y, z=0.0, front=True, t=None):
    """a point `z` metres proud of the slab's front (or back) face at (x, y)"""
    t = D['t'] if t is None else t
    return (x, y, zf(D, x) - t / 2 - z) if front else (x, y, zf(D, x) + t / 2 + z)

def bolt(D, x, y, r=0.008, front=True, proud=0.004, mat='bolt'):
    """a dome-headed bolt on the face (dropped from the far levels)"""
    p = on_face(D, x, y, 0, front); s = -1 if front else 1
    gk.add(gk.lathe('bolt', [(p[2] - s * 0.001, r), (p[2] + s * proud * 0.55, r), (p[2] + s * proud, r * 0.55)], 8, (x, y), 'z', mat, True, True), 'body', True)

# The nation's name is drawn with our own letters: straight strokes on a unit square (x right, y up), each stroke a raised
# bar. No font file is used anywhere (nothing but this table decides their shapes).
GLYPH = {
    'A': [((0.0, 0.0), (0.5, 1.0)), ((0.5, 1.0), (1.0, 0.0)), ((0.2, 0.36), (0.8, 0.36))],
    'E': [((0.0, 0.0), (0.0, 1.0)), ((0.0, 1.0), (0.9, 1.0)), ((0.0, 0.5), (0.72, 0.5)), ((0.0, 0.0), (0.9, 0.0))],
    'T': [((0.5, 0.0), (0.5, 1.0)), ((0.0, 1.0), (1.0, 1.0))],
    'H': [((0.0, 0.0), (0.0, 1.0)), ((1.0, 0.0), (1.0, 1.0)), ((0.0, 0.5), (1.0, 0.5))],
    'I': [((0.5, 0.0), (0.5, 1.0))],
    'X': [((0.0, 0.0), (1.0, 1.0)), ((0.0, 1.0), (1.0, 0.0))],
    'R': [((0.0, 0.0), (0.0, 1.0)), ((0.0, 1.0), (0.68, 1.0)), ((0.68, 1.0), (0.96, 0.86)), ((0.96, 0.86), (0.96, 0.64)), ((0.96, 0.64), (0.68, 0.5)), ((0.68, 0.5), (0.0, 0.5)), ((0.5, 0.5), (1.0, 0.0))],
    'O': [((0.28, 0.0), (0.72, 0.0)), ((0.72, 0.0), (1.0, 0.26)), ((1.0, 0.26), (1.0, 0.74)), ((1.0, 0.74), (0.72, 1.0)), ((0.72, 1.0), (0.28, 1.0)), ((0.28, 1.0), (0.0, 0.74)), ((0.0, 0.74), (0.0, 0.26)), ((0.0, 0.26), (0.28, 0.0))],
}

def letters(D, text, cy, hgt, mat='white'):
    """the nation's name in raised, painted letters on the face (read from in front), dropped from the mid and far levels"""
    lw, gap, sw = hgt * 0.64, hgt * 0.36, hgt * 0.17
    widths = [sw if ch == 'I' else lw for ch in text]; x = -(sum(widths) + gap * (len(text) - 1)) / 2
    for ch, w in zip(text, widths):
        for a, b in GLYPH[ch]:
            # (seen from in front the holder's right is on the left: the letters run toward -X)
            ax, ay, bx, by = -(x + a[0] * w), cy - hgt / 2 + a[1] * hgt, -(x + b[0] * w), cy - hgt / 2 + b[1] * hgt
            dx, dy = bx - ax, by - ay; n = math.hypot(dx, dy) or 1.0; dx, dy = dx / n * sw / 2, dy / n * sw / 2
            quad = [(ax - dx - dy, ay - dy + dx), (bx + dx - dy, by + dy + dx), (bx + dx + dy, by + dy - dx), (ax - dx + dy, ay - dy - dx)]
            z = on_face(D, (ax + bx) / 2, (ay + by) / 2)[2]
            ob = gk.add(gk.extrude('letter', quad, z - 0.0013, z + 0.0006, 'xy', mat=mat, bevel=0.0003), 'body', True); kit.tag(ob, 'detail', 2)
        x += w + gap
# ------------------------------------------------------------------ materials
def painted(name, base, dark, emblem=None, rough=0.5, metal=0.15):
    """Painted ballistic steel: two tones of paint in broad soft patches, the emblem painted on the face, long scuffs,
    chips down to bare steel on the edges and in patches, dirt in the corners."""
    def b(n):
        bv = n.new('ShaderNodeBevel', samples=8); n.inp(bv, 'Radius', 0.004); geo = n.new('ShaderNodeNewGeometry')
        ed = n.ramp(n.math('SUBTRACT', 1.0, n.vmath('DOT_PRODUCT', bv.outputs['Normal'], geo.outputs['True Normal'])), 0, 1, 0.03, 0.25)
        cav = n.ao(0.03, samples=12)
        big = n.noise(5, 5, 0.6); mid = n.noise(30, 4, 0.6); fine = n.noise(380, 2, 0.5)
        col = n.mix(n.ramp(big, 0, 1, 0.42, 0.6), base, dark)
        col = n.mix(n.ramp(n.noise(70, 3, 0.5), 0, 0.25, 0.35, 0.7), col, tuple(min(1.0, c * 1.3 + 0.004) for c in base))
        if emblem: col = emblem(n, col, geo)
        # scuffs: long pale scratches running up and down the face, more of them low down where it is set on the ground
        st = n.noise(46, 6, 0.7, vec=n.vmath('MULTIPLY', n.coord(), (1.0, 1.0, 0.05)))
        sc = n.math('MULTIPLY', n.ramp(st, 0, 1, 0.6, 0.68), n.ramp(n.noise(4, 3, 0.5), 0, 1, 0.4, 0.62))
        col = n.mix(n.math('MULTIPLY', sc, 0.55), col, tuple(min(1.0, c * 2.4 + 0.03) for c in base))
        chip = n.math('MULTIPLY', n.ramp(mid, 0, 1, 0.68, 0.73), n.ramp(big, 0, 1, 0.4, 0.62))
        w = n.math('MAXIMUM', n.math('MULTIPLY', ed, n.ramp(mid, 0.25, 1, 0.3, 0.62)), chip)
        d = n.math('MULTIPLY', n.ramp(cav, 1, 0, 0.35, 0.92), 0.55)
        col = n.mix(d, col, (0.05, 0.045, 0.04)); col = n.mix(w, col, (0.3, 0.3, 0.31))
        r = n.mix(w, n.math('ADD', rough, n.ramp(big, -0.07, 0.07, 0.3, 0.7)), 0.34, kind='FLOAT'); r = n.mix(d, r, 0.88, kind='FLOAT')
        r = n.math('SUBTRACT', r, n.math('MULTIPLY', sc, 0.1))
        m = n.mix(w, float(metal), 1.0, kind='FLOAT')
        nrm = n.bump(fine, 0.14, 0.0006); nrm = n.bump(n.math('SUBTRACT', 1.0, w), 0.6, 0.0004, normal=nrm)
        return dict(color=col, rough=r, metal=m, normal=nrm)
    m = kit.material(name, b); gk.MATS[name] = m; return m

def _front(n, geo):
    return n.ramp(n.sep(geo.outputs['True Normal'])[1], 0, 1, 0.35, 0.6)       # 1 on faces turned toward the fire (Blender +Y)

def roundel(cy, R, a, b):
    """Aethia: the game's roundel (blue, white, blue) painted on the face, centred at height cy"""
    def f(n, col, geo):
        s = n.sep(n.coord()); dx = s[0]; dy = n.math('SUBTRACT', s[2], cy)
        d = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', dx, dx), n.math('MULTIPLY', dy, dy))); fr = _front(n, geo)
        for k, c in ((1.0, a), (0.674, b), (0.304, a)):
            col = n.mix(n.math('MULTIPLY', fr, n.ramp(d, 1, 0, R * k - 0.0009, R * k + 0.0009)), col, c)
        return col
    return f

def chevrons(cy, R, a, b, disc):
    """Extro: the game's two chevrons (red over orange) on a dark disc, painted on the face, centred at height cy"""
    def f(n, col, geo):
        s = n.sep(n.coord()); u = R / 46.0; ax = n.math('DIVIDE', n.math('ABSOLUTE', s[0]), u); ys = n.math('SUBTRACT', 50.0, n.math('DIVIDE', n.math('SUBTRACT', s[2], cy), u))
        d = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', ax, ax), n.math('MULTIPLY', n.math('SUBTRACT', ys, 50.0), n.math('SUBTRACT', ys, 50.0)))); fr = _front(n, geo)
        col = n.mix(n.math('MULTIPLY', fr, n.ramp(d, 1, 0, 45.6, 46.4)), col, disc)
        v = n.math('SUBTRACT', ys, ax); sm = n.math('ADD', ys, ax)
        for lo, hi, cut, c in ((26.0, 44.0, 58.0, a), (53.0, 69.0, 67.0, b)):
            m = n.math('MULTIPLY', n.math('MULTIPLY', n.math('GREATER_THAN', v, lo), n.math('LESS_THAN', v, hi)), n.math('LESS_THAN', sm, cut + 32.0 if lo < 30 else cut + 32.0))
            col = n.mix(n.math('MULTIPLY', fr, m), col, c)
        return col
    return f

def materials(nat):
    N = NATION[nat]; S = gk.surface
    S('trim', (0.05, 0.052, 0.056), 0.5, 0.75, wearcol=(0.4, 0.4, 0.41), wear=0.75, grain=(600, 0.18), edge=0.003)              # heavy steel edge trim, bezels
    S('bolt', (0.11, 0.11, 0.115), 0.4, 0.9, wearcol=(0.5, 0.5, 0.5), wear=0.6, grain=(900, 0.08), dust=0.5, edge=0.002)
    S('rubber', (0.012, 0.012, 0.012), 0.82, 0.0, wearcol=(0.05, 0.05, 0.05), wear=0.5, wear_rough=0.7, wear_metal=0.0, grain=(260, 0.4), dust=0.5, edge=0.003)
    S('strap', (0.045, 0.05, 0.04), 0.9, 0.0, wearcol=(0.12, 0.12, 0.1), wear=0.4, wear_rough=0.85, wear_metal=0.0, grain=(900, 0.5), dust=0.3, edge=0.002,
      pattern=gk.ribs(1, 0.004, 0.5, 0.0005))                                                                                  # woven webbing
    S('pad', (0.05, 0.052, 0.056), 0.75, 0.0, wearcol=(0.12, 0.12, 0.12), wear=0.3, wear_rough=0.7, wear_metal=0.0, grain=(300, 0.5), dust=0.4, edge=0.004)
    S('louver', (0.02, 0.021, 0.023), 0.5, 0.6, wearcol=(0.32, 0.32, 0.33), wear=0.7, grain=(700, 0.15), edge=0.002)
    return N

# ------------------------------------------------------------------ shared parts
def viewport(D, N, bezel, proud, lip):
    """The window: an opening through the slab, an armoured bezel bolted round it, and the pane (returned: not baked)."""
    y, ww, wh = D['win']; t = D['t']
    slab_cut = gk.box('wcut', (ww, wh, 0.3), (0, y, 0), mat='trim', bevel=0)
    fz = on_face(D, 0, y)[2]; depth = t + proud + 0.012
    fr = gk.box('bezel', (ww + 2 * bezel, wh + 2 * bezel, depth), (0, y, fz - proud + depth / 2), mat='trim', bevel=0.004, seg=2)
    gk.cut(fr, gk.box('bcut', (ww, wh, 0.3), (0, y, 0), mat='trim', bevel=0)); gk.add(fr)
    if lip: gk.add(gk.box('visor', (ww + 2 * bezel + 0.02, 0.012, lip), (0, y + wh / 2 + bezel + 0.004, fz - proud - lip / 2 + 0.01), (0.12, 0, 0), mat='trim', bevel=0.003, seg=2))
    for sx in (-1, 1):
        for sy in (-1, 1):
            gk.add(gk.cyl('bz_bolt', 0.0065, fz - proud - 0.003, fz - proud + 0.002, (sx * (ww / 2 + bezel / 2), y + sy * (wh / 2 + bezel / 2)), 'z', 8, 'bolt', bevel=0.001), 'body', True)
    gt = 0.012 if D is DIMS['tactical'] else 0.03
    pane = gk.box('glass', (ww + 0.008, wh + 0.008, gt), (0, y, fz + t / 2 - proud * 0.3), mat=None, bevel=0.0)
    kit.apply(pane); pane.data.materials.append(kit.gltf_material('glass', color=(0.55, 0.72, 0.78), rough=0.04, alpha=0.3)); kit.sharp_by_angle(pane, 40)
    # the pane's UVs: 0..1 across the window as seen from in front or behind (the game draws the cracks with them). The
    # exporter turns V over, so V is written upside down here and arrives with 0 at the window's bottom edge.
    uv = pane.data.uv_layers.new(name='UVMap')
    for lp in pane.data.loops:
        g = kit.G(pane.data.vertices[lp.vertex_index].co); uv.data[lp.index].uv = ((g[0] + ww / 2) / ww, 1.0 - (g[1] - (y - wh / 2)) / wh)
    return slab_cut, pane

def handle(D, x, y, length, vertical, stand=0.07, r=0.014):
    """a grab handle on the back: a bar on two posts"""
    bz = on_face(D, x, y, stand, False)[2]; h = length / 2
    for s in (-1, 1):
        px, py = (x, y + s * h) if vertical else (x + s * h, y); z0 = on_face(D, px, py, 0, False)[2]
        gk.add(gk.box('post', (0.026, 0.026, bz - z0 + 0.012), (px, py, (bz + z0) / 2 - 0.002), mat='trim', bevel=0.004, seg=2))
        gk.add(gk.cyl('post_bolt', 0.007, z0 - 0.001, z0 + 0.003, (px + (0.022 if vertical else 0), py + (0 if vertical else 0.022)), 'z', 6, 'bolt', bevel=0.001), 'body', True)
    if vertical: gk.add(gk.lathe('bar', [(y - h - 0.016, r), (y + h + 0.016, r)], 12, (x, bz), 'y', 'rubber', True, True, bevel=0.003, bseg=2))
    else: gk.add(gk.lathe('bar', [(x - h - 0.016, r), (x + h + 0.016, r)], 12, (y, bz), 'x', 'rubber', True, True, bevel=0.003, bseg=2))

def strap(D, x, y, width=0.05, span=0.15, stand=0.085):
    """the forearm strap: a webbing loop standing off the back, a pad under the forearm and a buckle"""
    z0 = on_face(D, x, y, 0, False)[2]
    pts = [(x - span / 2, z0 - 0.002)] + [(x + math.cos(a) * span / 2 * -1, z0 + math.sin(a) * stand) for a in [PI * k / 10 for k in range(1, 10)]] + [(x + span / 2, z0 - 0.002)]
    gk.add(gk.extrude('strap', gk.band(pts, 0.004), y - width / 2, y + width / 2, 'xz', mat='strap', bevel=0.001))
    gk.add(gk.box('pad', (span + 0.1, 0.24, 0.016), (x, y, z0 + 0.008), mat='pad', bevel=0.006, seg=2))
    gk.add(gk.box('buckle', (0.03, width + 0.012, 0.006), (x + span / 2 - 0.004, y, z0 + 0.012), mat='bolt', bevel=0.0015), 'body', True)

def back(D, liner_inset, nuts):
    """the back of the slab: a dark spall liner inside the trim, a frame round the window, and the nuts of the face's bolts"""
    t = D['t']; y, ww, wh = D['win']
    ln = plate('liner', D, liner_inset, D['h'] - liner_inset, 0.006, 'pad', inset=liner_inset, zoff=t / 2 + 0.002, nx=12, bevel=0.002, seg=1)
    gk.cut(ln, gk.box('lcut', (ww + 0.06, wh + 0.06, 0.3), (0, y, 0), mat='pad', bevel=0)); gk.add(ln)
    bz = on_face(D, 0, y, 0, False)[2]
    fr = gk.box('backframe', (ww + 0.07, wh + 0.07, 0.016), (0, y, bz + 0.006), mat='trim', bevel=0.004, seg=2)
    gk.cut(fr, gk.box('bfcut', (ww + 0.004, wh + 0.004, 0.3), (0, y, 0), mat='trim', bevel=0)); gk.add(fr)
    for x, yy in nuts:
        p = on_face(D, x, yy, 0, False); gk.add(gk.cyl('nut', 0.0075, p[2] + 0.004, p[2] + 0.011, (x, yy), 'z', 6, 'bolt', bevel=0.001), 'body', True)

def emblem_for(nat, D):
    N = NATION[nat]; cy, R = D['emblem']
    return roundel(cy, R, N['a'], N['b']) if nat == 'aethia' else chevrons(cy, R, N['a'], N['b'], N['disc'])

# ------------------------------------------------------------------ the two shields
def heavy(nat):
    D = DIMS['heavy']; gk.reset(); N = materials(nat); painted('paint', N['paint'], N['paint2'], emblem_for(nat, D)); w, h, t = D['w'], D['h'], D['t']
    slab = plate('slab', D, 0.0, h, t, 'paint', nx=18, bevel=0.003)
    cutter, pane = viewport(D, N, 0.042, 0.02, 0.05); gk.cut(slab, cutter); gk.add(slab)
    # the heavy edge trim: a steel channel right round the edge, bolted through every hand's width
    rim = plate('trim', D, -0.004, h + 0.004, t + 0.018, 'trim', inset=-0.004, nx=18, bevel=0.004)
    gk.cut(rim, plate('trimcut', D, 0.046, h - 0.046, 0.2, 'trim', inset=0.046, nx=18, bevel=0)); gk.add(rim)

    for y in [0.06 + k * (h - 0.12) / 9 for k in range(10)]:
        for s in (-1, 1): bolt(D, s * (half_width(D, y) - 0.022), y, 0.0085)
    for x in (-0.24, -0.08, 0.08, 0.24):
        bolt(D, x, 0.022, 0.0085); bolt(D, x, h - 0.022, 0.0085)
    # two raised bands across the face and a kick plate along the bottom
    for y0, y1 in ((0.58, 0.66), (1.34, 1.42)):
        gk.add(plate('band', D, y0, y1, 0.012, 'trim', inset=0.05, zoff=-t / 2 - 0.003, nx=18, bevel=0.003))
        for x in (-0.3, -0.1, 0.1, 0.3): bolt(D, x, (y0 + y1) / 2, 0.007, proud=0.004 + 0.006)
    gk.add(plate('kick', D, 0.05, 0.3, 0.01, 'louver', inset=0.05, zoff=-t / 2 - 0.002, nx=18, bevel=0.003))
    for sx in (-1, 1): gk.add(gk.box('foot', (0.16, 0.03, 0.06), (sx * 0.2, -0.008, zf(D, 0.2)), mat='rubber', bevel=0.008, seg=2))
    letters(D, N['label'], D['name'][0], D['name'][1])
    # the back: two grab handles, a carrying handle under the viewport, the forearm strap and its pad
    handle(D, D['gripL'][0], D['gripL'][1], 0.16, True, D['gripL'][2] - 0.012); handle(D, D['gripR'][0], D['gripR'][1], 0.16, True, D['gripR'][2] - 0.012)
    handle(D, 0.0, 1.5, 0.2, False, 0.06)
    strap(D, -0.2, 0.98, 0.055, 0.16, 0.09)
    back(D, 0.05, [(s * (half_width(D, y) - 0.022), y) for y in (0.06 + k * (h - 0.12) / 9 for k in range(10)) for s in (-1, 1)])
    gk.add(gk.box('backpad', (0.5, 0.5, 0.02), (0, 0.72, zf(D, 0) + t / 2 + 0.014), mat='strap', bevel=0.008, seg=2))
    return finish('heavy', nat, D, pane, 1024, 0.16, 700)

def tactical(nat):
    D = DIMS['tactical']; gk.reset(); N = materials(nat); painted('paint', N['paint'], N['paint2'], emblem_for(nat, D)); w, h, t = D['w'], D['h'], D['t']
    slab = plate('slab', D, 0.0, h, t, 'paint', nx=20, bevel=0.0025)
    cutter, pane = viewport(D, N, 0.03, 0.01, 0.0); gk.cut(slab, cutter); gk.add(slab)
    # rubber edge trim right round
    rim = plate('trim', D, -0.003, h + 0.003, t + 0.012, 'rubber', inset=-0.003, nx=20, bevel=0.004)
    gk.cut(rim, plate('trimcut', D, 0.024, h - 0.024, 0.2, 'rubber', inset=0.024, nx=20, bevel=0)); gk.add(rim)
    FB = ((-0.235, 0.06), (0.235, 0.06), (-0.25, 0.5), (0.25, 0.5), (-0.25, 0.86), (0.25, 0.86), (-0.16, h - 0.04), (0.16, h - 0.04))
    for x, y in FB: bolt(D, x, y, 0.0075)
    back(D, 0.03, FB)
    # the armoured louver block in the middle of the face: a raised frame, a dark recess, six slanted slats
    ly, lw, lh, lp = 0.53, 0.36, 0.215, 0.034; fz = on_face(D, 0, ly)[2]
    blk = gk.box('louver', (lw, lh, lp + 0.006), (0, ly, fz - lp / 2 + 0.003), mat='louver', bevel=0.006, seg=2)
    gk.cut(blk, gk.box('lcut', (lw - 0.05, lh - 0.05, lp), (0, ly, fz - lp + 0.006 - 0.002), mat='louver', bevel=0)); gk.add(blk)
    for k in range(6):
        x = -0.125 + k * 0.05
        gk.add(gk.box('slat', (0.03, lh - 0.056, 0.006), (x, ly, fz - lp * 0.55), (0, 0.55, 0), mat='louver', bevel=0.001))
    gk.add(gk.box('sill', (lw - 0.02, 0.012, 0.016), (0, ly - lh / 2 - 0.004, fz - 0.006), (-0.3, 0, 0), mat='louver', bevel=0.003))
    for sx in (-1, 1):
        for sy in (-1, 1): gk.add(gk.cyl('lv_bolt', 0.006, fz - lp - 0.0025, fz - lp + 0.002, (sx * (lw / 2 - 0.013), ly + sy * (lh / 2 - 0.013)), 'z', 8, 'bolt', bevel=0.001), 'body', True)
    # a lamp housing on the strong-side edge (as on the owner's sketch): a small box with a lens
    lx, lyy = w / 2 - 0.045, 0.74; lz = on_face(D, lx, lyy)[2]
    gk.add(gk.box('lampbox', (0.05, 0.085, 0.045), (lx, lyy, lz - 0.02), mat='louver', bevel=0.006, seg=2))
    gk.add(gk.cyl('lamplens', 0.015, lz - 0.0445, lz - 0.04, (lx, lyy + 0.014), 'z', 12, 'lens', bevel=0.001), 'body', True)
    letters(D, N['label'], D['name'][0], D['name'][1])
    # the back: the handle, the forearm strap with its pad, a carrying loop at the top
    handle(D, D['gripL'][0], D['gripL'][1], 0.13, False, D['gripL'][2] - 0.012)
    strap(D, -0.13, 0.62, 0.05, 0.13, 0.08)
    return finish('tactical', nat, D, pane, 1024, 0.26, 520)

# ------------------------------------------------------------------ the file
def _drop(ob, level):
    a = ob.data.attributes.get('detail')
    if not a: return ob
    vals = [0] * len(ob.data.polygons); a.data.foreach_get('value', vals)
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i, v in enumerate(vals) if v >= level], context='FACES'); bm.to_mesh(ob.data); bm.free(); ob.data.update(); return ob

def finish(kind, nat, D, pane, tex, ratio1, tris2):
    name = '%s_%s' % (kind, nat); tex = int(gk.arg('--tex', tex)); path = os.path.join(OUT, name + '.glb'); h = D['h']
    allo = kit.join(list(gk.PARTS), name + '_all'); gk.PARTS.clear()
    gk.log('%s: %d triangles in all' % (name, kit.tris(allo)))
    at = (0, h / 2, 0); views = [('front', (-0.55 * h, h * 0.62, -1.75 * h), at, 60), ('back', (0.6 * h, h * 0.66, 1.75 * h), at, 60), ('window', (-0.14, D['win'][0] + 0.06, -0.62), (0, D['win'][0] - 0.05, 0), 50)]
    if gk.PROBE:
        gk.studio(h, at); gk.render(gk.PREVIEW, name + '_probe', views, (900, 900), 24); return None
    kit.unwrap(allo, angle=50, margin=0.003)
    maps = kit.bake(allo, tex, samples_ao=24 if gk.FAST else 96, margin=8, hide=(pane,), ao_distance=0.06)
    files = kit.write_maps(maps, gk.WORK, name); mat = kit.gltf_material(name, files)
    allo.data.materials.clear(); allo.data.materials.append(mat)
    for p in allo.data.polygons: p.material_index = 0
    c1 = _drop(kit.copy(allo, 'c1'), 2); l1 = gk._far(kit.decimate(c1, ratio=ratio1, name='shield_lod1')); kit.remove(c1)
    c2 = _drop(kit.copy(allo, 'c2'), 1); l2 = gk._far(kit.decimate(c2, target_tris=tris2, name='shield_lod2')); kit.remove(c2)
    allo.name = 'shield_lod0'; allo.data.name = 'shield_lod0'; gk._weighted(allo)
    counts = {o.name: kit.tris(o) for o in (allo, l1, l2)}; counts['glass'] = kit.tris(pane)
    gk.export(path, [allo, l1, l2, pane])
    gk.log('%s: %s; textures %d px; file %d bytes' % (name, ', '.join('%s %d' % kv for kv in counts.items()), tex, os.path.getsize(path)))
    for o in (l1, l2): o.hide_render = True
    gk.studio(h, at); gk.render(gk.PREVIEW, name, views, (900, 900), 64)
    return counts

for kind in WANT:
    for nat in NATS:
        (heavy if kind == 'heavy' else tactical)(nat)
