# Steel Tide: the Extro service pistol (arsenal id usp45) -> assets/weapons/usp45.glb
#   blender -b --python tools/weapons/usp45.py [-- --probe --preview <folder>]
# A full-size hammer-fired .45: tall squared slide with slanted top flats and a stepped nose, an outside hammer, a
# polymer frame with a rail under the dust cover, a big squared trigger guard, a control lever and slide stop on the
# left, a twelve-round magazine (the `mag`: its base plate closes the grip), fixed three-dot sights (the rear one is the
# `irons`: an optic takes its place), a threaded barrel under a thread protector. 200 mm from the hammer to the slide's
# nose (215 mm to the protector's face). No marks, no text.
# Frame: docs/WEAPONS.md. Outlines are (f, y): f = metres forward of the gun's origin, which lies over the front strap
# of the grip, level with the underside of the slide (the back strap and the web of the hand are 5 cm behind it).
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, rail, cut, add, pin, extrude, arc, PI

NAME = 'usp45'
TOP = 0.029      # the top of the slide
BY = 0.0172      # the bore line
LINE = 0.0345    # the sight line
HW = 0.0144      # half the slide's width
HF = 0.0143      # half the frame's width
F0, F1 = -0.060, 0.128   # the slide's rear face and its nose
MUZ = 0.143      # the face of the thread protector

def build():
    gk.surface('slide', (0.021, 0.022, 0.025), 0.46, 0.7, wearcol=(0.34, 0.345, 0.36), wear=0.55, grain=(1400, 0.07))          # black nitrided steel
    gk.surface('hood', (0.13, 0.13, 0.135), 0.34, 1.0, wearcol=(0.5, 0.5, 0.5), wear=0.4, grain=(1500, 0.05), dust=0.4)       # the barrel's chamber end, polished by the slide
    gk.surface('chk', (0.012, 0.012, 0.013), 0.62, 0.0, wearcol=(0.05, 0.05, 0.05), wear=0.5, wear_rough=0.42, wear_metal=0.0, grain=(700, 0.2), pattern=gk.checker(0.0022, 0.8, 0.0006))
    gk.surface('stip', (0.012, 0.012, 0.013), 0.66, 0.0, wearcol=(0.05, 0.05, 0.05), wear=0.5, wear_rough=0.45, wear_metal=0.0, grain=(700, 0.2), pattern=gk.studs(1100, 0.6, 0.0005))
    # ---- the slide: flat sides, slanted top flats, an ejection port over the right shoulder, a stepped nose, a hammer slot
    sec = [(-HW, 0.0006), (HW, 0.0006), (HW, 0.02), (0.0092, TOP), (-0.0092, TOP), (-HW, 0.02)]
    sl = extrude('slide', sec, -F1, -F0, 'xy', mat='slide', bevel=0.0013, seg=3, angle=20)
    # (one cut at a time where cutters touch each other: joined, overlapping cutters leave nothing of the part)
    cut(sl, [box('port', (0.02, 0.03, 0.042), (0.0125, 0.0285, -0.043), mat='slide', bevel=0), box('hammer_slot', (0.0086, 0.022, 0.012), (0, 0.0105, 0.058), mat='slide', bevel=0)])
    cut(sl, cyl('bore', 0.0079, -0.14, -0.11, (0, BY), 'z', 20, 'slide', bevel=0)); cut(sl, cyl('rod_hole', 0.0046, -0.14, -0.122, (0, 0.0064), 'z', 14, 'slide', bevel=0))
    cut(sl, [box('step', (0.004, 0.0105, 0.062), (s * (HW + 0.0009), 0.0052, -0.101), mat='slide', bevel=0) for s in (-1, 1)])
    gk.prebevel(sl)
    cut(sl, [box('serration', (0.0018, 0.0172, 0.0017), (s * HW, 0.0114, 0.052 - k * 0.0042), mat='slide', bevel=0) for s in (-1, 1) for k in range(9)])
    add(sl)
    add(extrude('hood', [(-0.011, 0.0075), (0.0132, 0.0075), (0.0132, 0.0195), (0.0086, 0.0281), (-0.011, 0.0281)], -0.066, -0.02, 'xy', mat='hood', bevel=0.0008), small=True)
    add(box('extractor', (0.001, 0.0032, 0.019), (HW - 0.0001, 0.0158, -0.0105), mat='steel', bevel=0.0004), small=True)
    add(box('breech', (0.0074, 0.0185, 0.003), (0, 0.0105, 0.0535), mat='steel', bevel=0), small=True)          # the breech face behind the hammer
    gk.pistol_muzzle(F1, MUZ, BY, 0.0071, 0.0082, 0.0057, 0.0125)
    add(cyl('guide_rod', 0.0038, -F1 - 0.0006, -F1 + 0.006, (0, 0.0064), 'z', 14, 'steel', bevel=0.0006), small=True)
    add(side('hammer', [(-0.0535, 0.003), (-0.0535, 0.0185), (-0.06, 0.0245), (-0.069, 0.0262), (-0.0728, 0.0228), (-0.0705, 0.0185), (-0.0645, 0.0168), (-0.063, 0.003)], 0.0072, mat='steel', bevel=0.0012, seg=2))
    # ---- the frame: one moulding with a beavertail, a dust cover and its rail; the grip is a rounded shell under it
    fr = side('frame', [(-0.05, 0.0004), (0.1185, 0.0004), (0.1185, -0.0085), (0.115, -0.016), (0.066, -0.016), (0.0625, -0.0205), (0.004, -0.0205), (-0.003, -0.024), (-0.042, -0.024), (-0.051, -0.018),
                        (-0.0585, -0.01), (-0.0605, -0.004), (-0.0575, 0.0004)], HF * 2, mat='poly', bevel=0.0022, seg=3)
    gk.prebevel(fr)
    # a shallow rest for the trigger finger above the guard on both sides, and a thumb scoop behind it on the left
    cut(fr, [extrude('rest', gk.rrect(-0.06, -0.0172, -0.012, -0.0062, 0.003), s * HF - 0.0008, s * HF + 0.0008, 'zy', mat='poly', bevel=0) for s in (-1, 1)])
    add(fr)
    add(rail('rail', 0.07, 0.114, 0.0192, PI, (0, 0), 'poly', base=0.0045), small=True)
    grip = gk.shell('grip', [(-0.012, 0.006, -0.053, 0.0138), (-0.022, 0.004, -0.0475, 0.0143), (-0.034, 0.0005, -0.0492, 0.015), (-0.05, -0.0042, -0.0545, 0.0155), (-0.068, -0.009, -0.0604, 0.0156),
                             (-0.086, -0.014, -0.0658, 0.0153), (-0.099, -0.0176, -0.07, 0.0152), (-0.1035, -0.0188, -0.0716, 0.0156), (-0.1065, -0.0196, -0.0726, 0.0161)], 36, 3.2, 3.0)
    gk.paint(grip, 'stip', lambda x, y, z: abs(x) > 0.0118 and -0.097 < y < -0.03)                               # stippled side panels
    gk.paint(grip, 'chk', lambda x, y, z: abs(x) < 0.0085 and -0.099 < y < -0.036)                               # checkered front and back straps
    add(grip)
    guard = [(0.0655, -0.012), (0.0685, -0.028), (0.0705, -0.0415)] + arc((0.0625, -0.0415), 0.008, 0, -90, 7)[1:] + [(0.04, -0.0495)] + arc((0.014, -0.0385), 0.011, 270, 180, 8) + [(0.002, -0.031), (0.0, -0.024)]
    add(side('guard', band(guard, 0.0058), 0.015, mat='poly', bevel=0.0019, seg=3))
    add(side('trigger', band([(0.036, -0.016), (0.0325, -0.024), (0.0305, -0.031), (0.0305, -0.037), (0.033, -0.0425)], 0.006, 0.0034), 0.0078, mat='steel', bevel=0.0013), small=True)
    # ---- controls
    add(box('slide_stop', (0.0022, 0.0052, 0.04), (-HF - 0.0006, -0.0035, -0.03), mat='steel', bevel=0.0008), small=True)
    add(box('stop_pad', (0.0042, 0.0064, 0.013), (-HF - 0.0014, -0.003, -0.01), mat='steel', bevel=0.001), small=True)
    pin('stop_axle', 0.05, -0.0045, 0.003, HF, out=0.0007)
    add(cyl('lever_hub', 0.0052, -HF - 0.0028, -HF + 0.001, (-0.0105, 0.038), 'x', 14, 'steel', bevel=0.0006), small=True)
    add(side('lever', [(-0.04, -0.0128), (-0.04, -0.0078), (-0.014, -0.0068), (-0.0095, -0.0092), (-0.014, -0.012)], 0.003, -HF - 0.0018, mat='steel', bevel=0.0009), small=True)
    for s in (-1, 1): add(box('mag_release', (0.0018, 0.0055, 0.0115), (s * 0.0082, -0.0368, -0.0048), mat='poly', bevel=0.001), small=True)
    pin('pin_trigger', 0.031, -0.012, 0.0019, HF, out=0.0003); pin('pin_rear', -0.03, -0.0145, 0.0019, HF, out=0.0003)
    # ---- the magazine: twelve rounds in a single-and-a-half stack; only its base plate shows until it is drawn
    add(side('mag', [(-0.037, -0.006), (-0.003, -0.006), (-0.0293, -0.107), (-0.0633, -0.107)], 0.0205, mat='steel', bevel=0.0015), 'mag')
    add(side('mag_base', [(-0.0745, -0.1062), (-0.0765, -0.11), (-0.0755, -0.114), (-0.018, -0.114), (-0.015, -0.111), (-0.017, -0.1062)], 0.0316, mat='poly', bevel=0.0018, seg=2), 'mag')
    # ---- sights
    gk.pistol_sights(-0.058, 0.1125, TOP, LINE)

NODES = {
    'ap_sight': (0, TOP, 0.04), 'ap_under': (0, -0.0192, -0.092), 'ap_muzzle': (0, BY, -MUZ), 'ap_mag': (0, -0.004, 0.046),
    'ap_grip_r': ((0.031, -0.042, 0.116), {'grip': 1}), 'ap_grip_l': (0.004, -0.085, 0.04), 'ap_eject': (0.016, 0.022, -0.043), 'ap_eye': (0, LINE, 0.4),
}

gk.reset(); build()
gk.finish(NAME, os.path.join(gk.OUT, NAME + '.glb'), 1024, NODES, ratio1=0.3, tris2=400, size=0.36, at=(0, -0.035, -0.035))
