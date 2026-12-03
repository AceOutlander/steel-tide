# Steel Tide: the attachments -> assets/weapons/att/<file id>.glb
#   blender -b --python tools/weapons/attachments.py [-- holo acog ... --probe --preview <folder>]      (no ids: all eleven; the SIGHTS are tools/weapons/sights.py now)
# For the rifles: sights holo (1x holographic), acog (1.5x prism sight), scope3 (3x telescopic); under the barrel vgrip,
# agrip, laser, light; on the muzzle fhider, supp, brake. For the pistols (and later the SMGs): sights cobra (1x open
# sight with a tall window) and reflex (1x micro dot sight); and pistol-sized makes of four parts the rifles also take,
# kept under their own file ids p_laser, p_light, p_supp, p_brake (the attachment ids in js/core/arsenal.js stay laser,
# light, supp, brake: js/units/v2/guns.js takes the p_ file when the gun is a pistol). Frame and nodes: docs/WEAPONS.md. An attachment's origin is its mounting
# point: the top of the rail under a sight's clamp, the rail face above an under-barrel part, the muzzle crown for a
# muzzle device (whose rear collar reaches 15 mm back over the gun's thread protector). No marks, no text.
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, cut, add, extrude, kit, PI

def glass(name, w, h, pos):
    """a thin clear pane (a 1x window seen from outside); the reticle plane does the work in first person"""
    import bpy, bmesh
    bm = bmesh.new(); x, y, z = pos
    bm.faces.new([bm.verts.new(kit.B((x + u, y + v, z))) for u, v in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = kit.link(bpy.data.objects.new(name, me))
    me.materials.append(kit.gltf_material(name, color=(0.22, 0.32, 0.36), rough=0.04, metal=0.0, alpha=0.14)); return ob

def clamp(length, width=0.034, bolts=(0.0,), y=0.0, mat='anod', hex_=False):
    """a rail clamp under a sight: a base on the rail, a clamp bar on the left, its cross bolts"""
    add(box('base', (width, 0.011, length), (0, y + 0.0055, 0), mat=mat, bevel=0.0015))
    add(box('clamp_bar', (0.005, 0.012, length * 0.8), (-width / 2 - 0.0015, y + 0.0035, 0), mat='steel', bevel=0.001), small=True)
    for z in bolts:
        add(cyl('clamp_bolt', 0.0048, -width / 2 - 0.0085, -width / 2 - 0.004, (y + 0.0045, z), 'x', 6 if hex_ else 10, 'steel', bevel=0.0006), small=True)
        if not hex_: add(box('bolt_slot', (0.0006, 0.0012, 0.0085), (-width / 2 - 0.0085, y + 0.0045, z), mat='steel', bevel=0), small=True)

# ------------------------------------------------------------------ sights
def holo():
    """1x holographic: boxy body, protective hood over a rectangular window, side buttons, a two-screw rail clamp, battery cap."""
    clamp(0.084, 0.036, (-0.022, 0.022))
    add(side('body', [(-0.006, 0.011), (-0.006, 0.0305), (0.046, 0.0305), (0.048, 0.026), (0.048, 0.011)], 0.044, mat='anod', bevel=0.002, seg=2))
    add(side('rear', [(-0.036, 0.011), (-0.036, 0.0225), (-0.031, 0.027), (-0.004, 0.027), (0.002, 0.0305), (0.002, 0.011)], 0.034, mat='anod', bevel=0.002, seg=2))   # low and narrow behind the window: it must not fill the aimed view
    for s in (-1, 1): add(box('frame', (0.003, 0.034, 0.026), (s * 0.0205, 0.0472, -0.025), mat='anod', bevel=0.0008))
    add(box('frame_top', (0.044, 0.003, 0.026), (0, 0.064, -0.025), mat='anod', bevel=0.0008))
    hood = [(-0.0247, 0.018), (-0.0247, 0.063)] + gk.arc((-0.0187, 0.063), 0.006, 180, 90, 5)[1:] + gk.arc((0.0187, 0.063), 0.006, 90, 0, 5) + [(0.0247, 0.018)]
    add(extrude('hood', band(hood, 0.002), -0.043, -0.006, 'xy', mat='steel', bevel=0.0006))
    for s in (-1, 1):
        for z in (-0.012, -0.037): add(cyl('hood_screw', 0.0021, s * 0.0254, s * 0.0264, (0.024, z), 'x', 6, 'steel', bevel=0), small=True)
    for z in (0.012, 0.025): add(cyl('button', 0.0042, -0.0196, -0.0168, (0.019, z), 'x', 10, 'rubber', bevel=0.0008), small=True)
    add(cyl('battery', 0.0072, 0.0168, 0.0222, (0.019, 0.019), 'x', 12, 'knurl', bevel=0.0008), small=True)
    add(box('battery_slot', (0.0008, 0.0016, 0.01), (0.0222, 0.019, 0.019), mat='steel', bevel=0), small=True)
    for z in (-0.016, -0.034): add(cyl('adjuster', 0.0032, 0.0218, 0.0236, (0.022, z), 'x', 10, 'steel', bevel=0.0004), small=True)
    add(box('hood_rib', (0.03, 0.0012, 0.03), (0, 0.0703, -0.0245), mat='steel', bevel=0.0005), small=True)
    cy = 0.0465
    ex = [gk.reticle((0, cy, -0.034), w=0.038, h=0.032), glass('glass', 0.038, 0.032, (0, cy, -0.0365))]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, 0.115)}, extras=ex, size=0.24, at=(0, 0.03, 0))

def acog():
    """1.5x prism sight: compact body, ocular and objective, a light-gathering fibre along the top, two thumbscrews."""
    cy = 0.034
    add(box('base', (0.03, 0.012, 0.062), (0, 0.006, 0), mat='anod', bevel=0.0015))
    for z in (-0.017, 0.017): add(cyl('thumbscrew', 0.0062, -0.0265, -0.0155, (0.006, z), 'x', 12, 'knurl', bevel=0.0008), small=True)
    add(lathe('ocular', [(0.0455, 0.0135), (0.05, 0.0138), (0.05, 0.0168), (0.03, 0.0172), (0.01, 0.0165)], 36, (0, cy), 'z', 'anod', bevel=0.0006))
    # (a RING: a solid plug here would cap the lens and the eye would see rubber, not the world)
    add(lathe('ocular_ring', [(0.036, 0.0176), (0.0495, 0.0176), (0.0495, 0.0166), (0.036, 0.0166), (0.036, 0.0176)], 36, (0, cy), 'z', 'rubber', False, False, bevel=0.0008))
    add(cyl('lens_rear', 0.0134, 0.0448, 0.0453, (0, cy), 'z', 36, 'lens', bevel=0))
    add(gk.loft('housing', [(-0.014, 0.012, 0.052, 0.017), (0.0, 0.012, 0.056, 0.0178), (0.02, 0.012, 0.056, 0.0178), (0.026, 0.016, 0.051, 0.016)], 16, 5.0, 'anod'))
    add(lathe('objective', [(-0.022, 0.016), (-0.03, 0.0176), (-0.05, 0.0176), (-0.052, 0.0166), (-0.052, 0.0146), (-0.046, 0.0146)], 20, (0, cy), 'z', 'anod', bevel=0.0006))
    add(cyl('lens_front', 0.0145, -0.0462, -0.0457, (0, cy), 'z', 20, 'lens', bevel=0))
    add(box('fibre_bed', (0.011, 0.005, 0.04), (0, 0.0575, -0.014), mat='anod', bevel=0.0012))
    add(cyl('fibre', 0.0031, -0.032, 0.004, (0, 0.0607), 'z', 8, 'red', bevel=0.0006))
    add(cyl('adjust_top', 0.0072, 0.055, 0.0615, (0, 0.014), 'y', 12, 'knurl', bevel=0.0008), small=True)
    add(cyl('adjust_side', 0.0072, 0.017, 0.0238, (0.036, -0.004), 'x', 12, 'knurl', bevel=0.0008), small=True)
    zr = 0.0462
    return dict(tex=1024, nodes={'ap_eye': (0, cy, zr + 0.068)}, extras=[gk.reticle((0, cy, zr), r=0.0135, mask=True)], size=0.2, at=(0, 0.03, 0))

def scope3():
    """3x telescopic: a short tube scope on a one-piece mount with two rings, two turrets, a power ring, a rubber eyepiece."""
    cy = 0.036
    clamp(0.1, 0.03, (-0.03, 0.03), hex_=True)
    for z in (-0.032, 0.032):
        add(box('pillar', (0.022, 0.016, 0.014), (0, 0.016, z), mat='anod', bevel=0.0015))
        add(lathe('ring', [(z - 0.007, 0.0196), (z + 0.007, 0.0196), (z + 0.007, 0.0149), (z - 0.007, 0.0149), (z - 0.007, 0.0196)], 20, (0, cy), 'z', 'anod', False, False, bevel=0.0008))
        for s in (-1, 1): add(cyl('ring_screw', 0.0022, cy + 0.0165, cy + 0.0185, (s * 0.011, z), 'y', 6, 'steel', bevel=0), small=True)
    add(lathe('tube', [(0.0985, 0.017), (0.105, 0.0172), (0.105, 0.02), (0.085, 0.02), (0.066, 0.0175), (0.058, 0.015), (-0.058, 0.015), (-0.066, 0.0165), (-0.085, 0.0205), (-0.105, 0.0205), (-0.105, 0.018), (-0.097, 0.018)], 36, (0, cy), 'z', 'anod', bevel=0.0006))
    # (a RING, as on the prism sight: nothing may lie between the eye and the lens)
    add(lathe('eyepiece', [(0.094, 0.0207), (0.1056, 0.0207), (0.1056, 0.0173), (0.094, 0.0173), (0.094, 0.0207)], 36, (0, cy), 'z', 'rubber', False, False, bevel=0.001))
    add(cyl('power_ring', 0.0188, 0.064, 0.076, (0, cy), 'z', 24, 'knurl', bevel=0.0008))
    add(cyl('lens_rear', 0.0171, 0.0975, 0.098, (0, cy), 'z', 36, 'lens', bevel=0))
    add(cyl('lens_front', 0.0181, -0.0975, -0.097, (0, cy), 'z', 24, 'lens', bevel=0))
    add(box('saddle', (0.031, 0.031, 0.026), (0, cy, -0.004), mat='anod', bevel=0.005, seg=2))
    add(cyl('turret_top', 0.0105, cy + 0.014, cy + 0.028, (0, -0.004), 'y', 16, 'knurl', bevel=0.001))
    add(cyl('turret_side', 0.0105, 0.014, 0.028, (cy, -0.004), 'x', 16, 'knurl', bevel=0.001))
    zr = 0.0988
    return dict(tex=1024, nodes={'ap_eye': (0, cy, zr + 0.085)}, extras=[gk.reticle((0, cy, zr), r=0.0172, mask=True)], size=0.32, at=(0, 0.03, 0))

def cobra():
    """1x open sight: a squat body on a low base, one tall rectangular window frame braced by two side plates. Chevron.
    Everything behind the window is kept under the line from the eye to the window's lower edge."""
    cy = 0.0325
    add(box('base', (0.03, 0.006, 0.054), (0, 0.003, 0.002), mat='anod', bevel=0.0012))
    add(side('body', [(-0.028, 0.006), (-0.028, 0.0125), (-0.022, 0.016), (0.014, 0.016), (0.014, 0.006)], 0.03, mat='anod', bevel=0.0018, seg=2))
    for s in (-1, 1):
        add(box('post', (0.0034, 0.033, 0.0075), (s * 0.0167, 0.0325, -0.0178), mat='anod', bevel=0.001))
        add(side('brace', [(0.0145, 0.0478), (0.0205, 0.0478), (0.0205, 0.016), (-0.024, 0.0125), (-0.024, 0.016)], 0.0022, s * 0.0173, mat='anod', bevel=0.0007))
        add(cyl('brace_screw', 0.002, s * 0.0184, s * 0.0191, (0.02, -0.0178), 'x', 6, 'steel', bevel=0), small=True)
    add(box('sill', (0.0368, 0.0038, 0.0075), (0, 0.0171, -0.0178), mat='anod', bevel=0.0008))
    add(box('top_bar', (0.0368, 0.0034, 0.0075), (0, 0.0478, -0.0178), mat='anod', bevel=0.001))
    add(box('emitter', (0.007, 0.0026, 0.007), (0, 0.0168, 0.014), mat='lens', bevel=0.0006), small=True)
    add(cyl('battery', 0.0066, 0.015, 0.0196, (0.0105, 0.004), 'x', 14, 'knurl', bevel=0.0008), small=True)
    add(box('battery_slot', (0.0007, 0.0014, 0.009), (0.0196, 0.0105, 0.004), mat='steel', bevel=0), small=True)
    for z in (0.008, 0.019): add(cyl('button', 0.0034, -0.0172, -0.015, (0.0108, z), 'x', 10, 'rubber', bevel=0.0007), small=True)
    add(cyl('adjust_top', 0.0034, 0.016, 0.0172, (0, -0.004), 'y', 10, 'steel', bevel=0.0004), small=True)
    for x, z in ((-0.0095, 0.024), (0.0095, 0.024)): add(cyl('screw', 0.0022, 0.0125, 0.0133, (x, z), 'y', 6, 'steel', bevel=0), small=True)
    ex = [gk.reticle((0, cy, -0.0168), w=0.03, h=0.0272), glass('glass', 0.03, 0.0272, (0, cy, -0.0185))]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, 0.14)}, extras=ex, size=0.17, at=(0, 0.024, 0))

def reflex():
    """1x micro dot sight: a low body on a flat base and a small rounded hood over the window. Dot."""
    cy = 0.0195
    add(box('base', (0.027, 0.005, 0.046), (0, 0.0025, 0), mat='anod', bevel=0.001))
    add(side('body', [(-0.0225, 0.005), (-0.0225, 0.0078), (-0.0195, 0.0096), (-0.004, 0.0096), (-0.004, 0.005)], 0.027, mat='anod', bevel=0.0012, seg=2))
    add(box('deck', (0.027, 0.0056, 0.02), (0, 0.0078, -0.013), mat='anod', bevel=0.0008))
    hood = [(-0.0124, 0.0085), (-0.0124, 0.0245)] + gk.arc((-0.0074, 0.0245), 0.005, 180, 90, 6)[1:] + gk.arc((0.0074, 0.0245), 0.005, 90, 0, 6) + [(0.0124, 0.0085)]
    add(extrude('hood', band(hood, 0.0024), -0.0225, -0.0085, 'xy', mat='anod', bevel=0.0007))
    for s in (-1, 1): add(side('cheek', [(0.0085, 0.0235), (0.0085, 0.0096), (-0.002, 0.0096)], 0.002, s * 0.0124, mat='anod', bevel=0.0005), small=True)
    add(box('emitter', (0.006, 0.002, 0.005), (0, 0.0098, 0.012), mat='lens', bevel=0.0005), small=True)
    for s in (-1, 1): add(box('button', (0.0014, 0.0034, 0.008), (s * 0.0139, 0.0068, 0.011), mat='rubber', bevel=0.0005), small=True)
    add(cyl('adjust_top', 0.0026, 0.0294, 0.0302, (0, -0.0155), 'y', 10, 'steel', bevel=0.0003), small=True)
    add(cyl('adjust_side', 0.0026, 0.0134, 0.0142, (0.0072, -0.0155), 'x', 10, 'steel', bevel=0.0003), small=True)
    for x in (-0.0085, 0.0085): add(cyl('screw', 0.002, 0.0094, 0.0101, (x, 0.004), 'y', 6, 'steel', bevel=0), small=True)
    add(box('battery_tray', (0.0012, 0.0036, 0.016), (0.0138, 0.0052, -0.012), mat='steel', bevel=0.0004), small=True)
    ex = [gk.reticle((0, cy, -0.0145), w=0.0224, h=0.0175), glass('glass', 0.0224, 0.0175, (0, cy, -0.0165))]
    return dict(tex=1024, nodes={'ap_eye': (0, cy, 0.14)}, extras=ex, size=0.13, at=(0, 0.014, 0))

# ------------------------------------------------------------------ under the barrel
def under_clamp(length, width=0.03, mat='poly'):
    add(box('base', (width, 0.01, length), (0, -0.005, 0), mat=mat, bevel=0.0015))
    add(cyl('clamp_nut', 0.006, -width / 2 - 0.0065, -width / 2 + 0.001, (-0.005, 0), 'x', 12, 'knurl', bevel=0.0008), small=True)

def vgrip():
    gk.surface('gripr', (0.012, 0.012, 0.013), 0.62, 0.0, wearcol=(0.05, 0.05, 0.05), wear=0.5, wear_rough=0.42, wear_metal=0.0, grain=(700, 0.2), pattern=gk.ribs(1, 0.0065, 0.8, 0.0007))
    under_clamp(0.036)
    add(lathe('grip', [(-0.009, 0.012), (-0.02, 0.0135), (-0.05, 0.0148), (-0.085, 0.0158), (-0.096, 0.0166), (-0.1, 0.0173), (-0.104, 0.0166)], 16, (0, 0), 'y', 'gripr', sx=0.92, sy=1.14, bevel=0.001))
    add(cyl('cap', 0.0115, -0.1055, -0.103, (0, 0), 'y', 12, 'knurl', bevel=0.0006, sy=1.14), small=True)
    return dict(tex=512, nodes={'ap_grip_l': (0, -0.06, 0)}, size=0.26, at=(0, -0.05, 0))

def agrip():
    under_clamp(0.118)
    add(side('grip', [(-0.06, -0.004), (-0.064, -0.03), (-0.052, -0.047), (-0.03, -0.046), (0.046, -0.017), (0.066, -0.013), (0.066, -0.004)], 0.036, mat='grip', bevel=0.006, seg=3))
    return dict(tex=512, nodes={'ap_grip_l': (0, -0.02, 0.01)}, size=0.28, at=(0, -0.02, 0))

def laser():
    gk.surface('redglass', (0.16, 0.01, 0.008), 0.08, 0.0, wearcol=(0.3, 0.02, 0.02), wear=0.0, wear_metal=0.0, grain=(300, 0.0), mottle=0.9, dust=0.0, scuff=0.0)
    under_clamp(0.04, 0.028, 'anod')
    add(box('body', (0.032, 0.024, 0.056), (0, -0.021, -0.002), mat='anod', bevel=0.003, seg=2))
    add(lathe('bezel', [(-0.029, 0.0066), (-0.0336, 0.0066), (-0.0336, 0.0046), (-0.0322, 0.0046)], 16, (0.004, -0.021), 'z', 'steel', bevel=0.0005))
    add(cyl('window', 0.0046, -0.0324, -0.032, (0.004, -0.021), 'z', 16, 'redglass', bevel=0))
    add(cyl('window2', 0.0032, -0.0306, -0.0298, (-0.0095, -0.0165), 'z', 10, 'lens', bevel=0), small=True)
    add(cyl('adjust_side', 0.003, 0.0155, 0.0172, (-0.017, -0.016), 'x', 8, 'steel', bevel=0.0003), small=True)
    add(cyl('adjust_under', 0.003, -0.0342, -0.0325, (0.006, -0.016), 'y', 8, 'steel', bevel=0.0003), small=True)
    add(cyl('battery', 0.0088, 0.0255, 0.031, (0.004, -0.021), 'z', 12, 'knurl', bevel=0.0008), small=True)
    add(box('switch', (0.0022, 0.011, 0.015), (-0.0167, -0.021, 0.008), mat='rubber', bevel=0.0008), small=True)
    return dict(tex=512, nodes={'ap_emit': (0.004, -0.021, -0.0338)}, size=0.16, at=(0, -0.018, 0))

def light():
    cy = -0.0245
    under_clamp(0.03, 0.024, 'anod')
    add(cyl('mount_ring', 0.0148, -0.012, 0.012, (0, cy), 'z', 20, 'anod', bevel=0.001))
    add(lathe('body', [(0.05, 0.0085), (0.052, 0.0105), (0.046, 0.0118), (0.04, 0.0118), (0.04, 0.0112), (-0.03, 0.0112), (-0.036, 0.0135), (-0.044, 0.0158), (-0.064, 0.0158), (-0.066, 0.015), (-0.066, 0.0128), (-0.0652, 0.0128)], 20, (0, cy), 'z', 'anod', True, False, bevel=0.0005))
    add(lathe('reflector', [(-0.0652, 0.0128), (-0.061, 0.0105), (-0.057, 0.0045)], 20, (0, cy), 'z', 'mirror', False, True))
    add(cyl('bulb', 0.0022, -0.0585, -0.0565, (0, cy), 'z', 8, 'white', bevel=0), small=True)
    add(cyl('knurl_band', 0.0121, 0.014, 0.032, (0, cy), 'z', 20, 'knurl', bevel=0.0006))
    add(cyl('tail_button', 0.006, 0.052, 0.0562, (0, cy), 'z', 12, 'rubber', bevel=0.001), small=True)
    return dict(tex=512, nodes={'ap_emit': ((0, cy, -0.0662), {'lamp': 0.0125})}, size=0.22, at=(0, -0.02, 0))

# ------------------------------------------------------------------ on the muzzle
def fhider():
    b = lathe('body', [(0.015, 0.0105), (0.0, 0.0105), (-0.001, 0.011), (-0.03, 0.011), (-0.031, 0.0102), (-0.031, 0.0072), (-0.006, 0.0072), (-0.004, 0.0035)], 16, (0, 0), 'z', 'steel', bevel=0.0005)
    slots = [box('slot', (0.0036, 0.012, 0.0175), (0.009 * math.cos(a), 0.009 * math.sin(a), -0.0175), (0, 0, a - PI / 2), mat='steel', bevel=0) for a in (math.radians(d) for d in (90, 18, 162, -36, 216))]
    cut(b, slots); add(b)
    add(cyl('collar', 0.0112, 0.004, 0.0152, (0, 0), 'z', 6, 'steel', bevel=0.0008), small=True)
    return dict(tex=512, nodes={'ap_muzzle': (0, 0, -0.031)}, size=0.1, at=(0, 0, -0.008))

def supp():
    gk.surface('can', (0.017, 0.017, 0.018), 0.6, 0.7, wearcol=(0.3, 0.3, 0.31), wear=0.35, grain=(1000, 0.18), mottle=0.9)
    add(lathe('body', [(0.015, 0.0115), (0.015, 0.0128), (0.002, 0.0128), (0.0, 0.019), (-0.16, 0.019), (-0.165, 0.0165), (-0.165, 0.0048), (-0.15, 0.0048)], 24, (0, 0), 'z', 'can', bevel=0.0008))
    add(cyl('collar', 0.0134, 0.003, 0.0152, (0, 0), 'z', 24, 'knurl', bevel=0.0006))
    for z in (-0.012, -0.148): add(cyl('band', 0.0194, z - 0.009, z, (0, 0), 'z', 24, 'knurl', bevel=0.0005))
    return dict(tex=512, nodes={'ap_muzzle': (0, 0, -0.165)}, size=0.36, at=(0, 0, -0.075))

def brake():
    b = box('body', (0.024, 0.022, 0.046), (0, 0, -0.023), mat='steel', bevel=0.0032, seg=2)
    cut(b, [box('port', (0.05, 0.0115, 0.009), (0, 0, z), mat='steel', bevel=0) for z in (-0.014, -0.031)] + [cyl('bore', 0.0046, -0.05, 0.002, (0, 0), 'z', 12, None, bevel=0), box('top_port', (0.006, 0.02, 0.006), (0, 0.008, -0.0225), mat='steel', bevel=0)])
    add(b)
    add(cyl('collar', 0.0108, 0.0, 0.0152, (0, 0), 'z', 16, 'steel', bevel=0.0008))
    return dict(tex=512, nodes={'ap_muzzle': (0, 0, -0.046)}, size=0.12, at=(0, 0, -0.015))

# ------------------------------------------------------------------ pistol-sized parts (their own files: p_<attachment id>)
def pistol_clamp(length, width=0.0262):
    """a small clamp for a pistol's dust-cover rail: its top face is the mounting point"""
    add(box('base', (width, 0.0062, length), (0, -0.0031, 0), mat='anod', bevel=0.0012))
    add(cyl('clamp_bolt', 0.0036, -width / 2 - 0.0024, width / 2 + 0.0012, (-0.0034, 0), 'x', 10, 'steel', bevel=0.0006), small=True)
    add(box('bolt_slot', (0.0005, 0.001, 0.0062), (-width / 2 - 0.0024, -0.0034, 0), mat='steel', bevel=0), small=True)

def p_laser():
    gk.surface('redglass', (0.16, 0.01, 0.008), 0.08, 0.0, wearcol=(0.3, 0.02, 0.02), wear=0.0, wear_metal=0.0, grain=(300, 0.0), mottle=0.9, dust=0.0, scuff=0.0)
    cy = -0.0145
    pistol_clamp(0.03)
    add(box('body', (0.027, 0.0185, 0.038), (0, cy, -0.004), mat='anod', bevel=0.0034, seg=3))
    add(lathe('bezel', [(-0.022, 0.0056), (-0.0252, 0.0056), (-0.0252, 0.0038), (-0.024, 0.0038)], 16, (0, cy), 'z', 'steel', bevel=0.0004))
    add(cyl('window', 0.0038, -0.0242, -0.0238, (0, cy), 'z', 16, 'redglass', bevel=0))
    for s in (-1, 1): add(box('paddle', (0.0034, 0.0085, 0.0075), (s * 0.0118, cy, 0.0185), mat='rubber', bevel=0.001), small=True)
    add(cyl('adjust_side', 0.0024, 0.0135, 0.0146, (cy + 0.002, -0.012), 'x', 8, 'steel', bevel=0.0003), small=True)
    add(cyl('adjust_under', 0.0024, cy - 0.0103, cy - 0.0092, (0.004, -0.012), 'y', 8, 'steel', bevel=0.0003), small=True)
    add(cyl('battery', 0.0058, 0.015, 0.0178, (-0.0045, cy - 0.0015), 'z', 12, 'knurl', bevel=0.0006), small=True)
    return dict(tex=512, nodes={'ap_emit': (0, cy, -0.0254)}, size=0.11, at=(0, -0.012, 0))

def p_light():
    cy = -0.0172
    pistol_clamp(0.03)
    add(box('body', (0.0275, 0.021, 0.034), (0, cy + 0.0012, 0.004), mat='anod', bevel=0.0034, seg=3))
    add(lathe('head', [(-0.011, 0.0118), (-0.016, 0.0136), (-0.04, 0.0136), (-0.0445, 0.0128), (-0.0445, 0.0108), (-0.0438, 0.0108)], 20, (0, cy), 'z', 'anod', True, False, bevel=0.0005))
    add(lathe('reflector', [(-0.0438, 0.0108), (-0.04, 0.009), (-0.036, 0.0038)], 20, (0, cy), 'z', 'mirror', False, True))
    add(cyl('bulb', 0.002, -0.0375, -0.0358, (0, cy), 'z', 8, 'white', bevel=0), small=True)
    add(cyl('head_band', 0.0141, -0.032, -0.024, (0, cy), 'z', 20, 'knurl', bevel=0.0005))
    for s in (-1, 1): add(box('paddle', (0.0045, 0.0105, 0.0075), (s * 0.0122, cy + 0.001, 0.0228), mat='rubber', bevel=0.0012), small=True)
    add(cyl('battery_cap', 0.0078, 0.0205, 0.0228, (0, cy + 0.001), 'z', 14, 'knurl', bevel=0.0006), small=True)
    return dict(tex=512, nodes={'ap_emit': ((0, cy, -0.0446), {'lamp': 0.0106})}, size=0.13, at=(0, -0.014, -0.008))

def p_supp():
    gk.surface('can', (0.017, 0.017, 0.018), 0.6, 0.7, wearcol=(0.3, 0.3, 0.31), wear=0.35, grain=(1000, 0.18), mottle=0.9)
    add(lathe('body', [(0.013, 0.0092), (0.013, 0.0108), (0.002, 0.0108), (0.0, 0.0138), (-0.136, 0.0138), (-0.14, 0.012), (-0.14, 0.0052), (-0.128, 0.0052)], 24, (0, 0), 'z', 'can', bevel=0.0007))
    add(cyl('collar', 0.0114, 0.003, 0.0132, (0, 0), 'z', 24, 'knurl', bevel=0.0005))
    for z in (-0.01, -0.126): add(cyl('band', 0.0141, z - 0.008, z, (0, 0), 'z', 24, 'knurl', bevel=0.0004))
    return dict(tex=512, nodes={'ap_muzzle': (0, 0, -0.14)}, size=0.3, at=(0, 0, -0.064))

def p_brake():
    b = extrude('body', [(-0.0118, -0.0105), (0.0118, -0.0105), (0.0118, 0.0062), (0.0082, 0.0112), (-0.0082, 0.0112), (-0.0118, 0.0062)], -0.032, 0.0, 'xy', mat='steel', bevel=0.0014, seg=2)
    cut(b, [box('top_port', (0.0125, 0.02, 0.0062), (0, 0.011, z), mat='steel', bevel=0) for z in (-0.0095, -0.0215)])
    cut(b, cyl('bore', 0.006, -0.04, 0.002, (0, 0), 'z', 14, 'steel', bevel=0))
    cut(b, [box('side_port', (0.04, 0.0052, 0.0052), (0, 0.001, z), mat='steel', bevel=0) for z in (-0.0095, -0.0215)])
    add(b)
    add(cyl('collar', 0.0104, 0.0, 0.0132, (0, 0), 'z', 16, 'steel', bevel=0.0007))
    return dict(tex=512, nodes={'ap_muzzle': (0, 0, -0.032)}, size=0.1, at=(0, 0, -0.012))

# ------------------------------------------------------------------ parts one gun alone takes (their own files: <gun id>_<attachment id>)
def mac11_supp():
    """The MAC-11's own suppressor (js/units/v2/guns.js GUN_PARTS): the big two-stage can, a wide rear stage and a
    slimmer front stage under a heat-proof cloth cover held by two straps, a knurled end cap."""
    gk.surface('can', (0.017, 0.017, 0.018), 0.6, 0.7, wearcol=(0.3, 0.3, 0.31), wear=0.35, grain=(1000, 0.18), mottle=0.9)
    gk.surface('cover', (0.013, 0.014, 0.012), 0.9, 0.0, wearcol=(0.06, 0.065, 0.055), wear=0.35, wear_rough=0.85, wear_metal=0.0, grain=(420, 0.45), dust=0.4, pattern=gk.studs(900, 0.5, 0.0004))
    add(lathe('body', [(0.014, 0.0098), (0.014, 0.0128), (0.003, 0.0128), (0.0, 0.0225), (-0.002, 0.0245), (-0.116, 0.0245), (-0.119, 0.0225), (-0.119, 0.0165), (-0.224, 0.0165), (-0.226, 0.015), (-0.226, 0.0052), (-0.212, 0.0052)], 28, (0, 0), 'z', 'can', bevel=0.0008))
    add(cyl('collar', 0.0134, 0.004, 0.0142, (0, 0), 'z', 24, 'knurl', bevel=0.0006))
    for z in (-0.008, -0.104): add(cyl('band', 0.0249, z - 0.009, z, (0, 0), 'z', 28, 'knurl', bevel=0.0005))
    add(cyl('cover', 0.0182, -0.126, -0.212, (0, 0), 'z', 28, 'cover', bevel=0.0012))                        # the cloth cover on the front stage
    for z in (-0.138, -0.2): add(cyl('cover_strap', 0.0188, z - 0.007, z, (0, 0), 'z', 28, 'rubber', bevel=0.0005), small=True)
    add(cyl('end_cap', 0.0172, -0.2135, -0.2262, (0, 0), 'z', 28, 'knurl', bevel=0.0008))
    add(cyl('wipe', 0.0056, -0.2264, -0.2255, (0, 0), 'z', 14, 'rubber', bevel=0), small=True)
    return dict(tex=512, nodes={'ap_muzzle': (0, 0, -0.2265)}, size=0.42, at=(0, 0, -0.105))

# (the sights are built by tools/weapons/sights.py since Mega Build run 6: holo, acog, scope3, cobra and reflex above are the old makes, kept to read, no longer built)
BUILD = dict(vgrip=vgrip, agrip=agrip, laser=laser, light=light, fhider=fhider, supp=supp, brake=brake,
             p_laser=p_laser, p_light=p_light, p_supp=p_supp, p_brake=p_brake, mac11_supp=mac11_supp)
ids = [a for a in gk.ARGS if a in BUILD] or list(BUILD)
for i in ids:
    gk.reset(); o = BUILD[i]()
    gk.finish(i, os.path.join(gk.OUT, 'att', i + '.glb'), o['tex'], o['nodes'], ratio1=0.45, extras=o.get('extras', ()), size=o['size'], at=o['at'])
