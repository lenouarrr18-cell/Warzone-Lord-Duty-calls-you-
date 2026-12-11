# Dekizone — génère les 6 armes (vue FPS et 3e personne) + gants pour la vue FPS, en glTF binaire.
#   blender -b --factory-startup --python tools/blender/weapons.py -- build/weapons.glb
# Repère : canon vers +Y dans Blender (= -Z dans three.js), origine ~ au milieu de la carcasse.
import os
import sys
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import reset_scene, out_path, mat, box, cyl, cyl_between, join, export_glb  # noqa: E402

reset_scene()

GUN = mat('Gun', '#2e3238', 0.38, 0.7)
GUN2 = mat('Gun2', '#50565f', 0.5, 0.45)
POLY = mat('Polymer', '#1c1e22', 0.7)
WOOD = mat('Wood', '#6b4a2b', 0.65)
TAN = mat('Tan', '#a08a62', 0.75)
OLIVE = mat('Olive', '#4b5a3a', 0.7)
RED = mat('Red', '#b33a2a', 0.55)
LENS = mat('Lens', '#14202c', 0.1, 0.6, emit='#3a8fd0', emit_strength=0.8)
SIGHT = mat('Sight', '#ff5a3a', 0.4, emit='#ff3a1a', emit_strength=3.0)
GEAR = mat('Gear', '#2a2d33', 0.75)
TEAM = mat('Team', '#ffffff', 0.78)


def barrel(name, r, length, y0, z=0.015, m=GUN):
    return cyl(name, m, r, r, length, (0, y0 + length / 2, z), rot=(90, 0, 0), seg=10)


def rifle():
    o = [
        box('recv', GUN, (0.06, 0.36, 0.085), (0, 0.0, 0)),
        box('upper', GUN2, (0.055, 0.3, 0.03), (0, 0.02, 0.055)),
        box('rail', POLY, (0.03, 0.26, 0.012), (0, 0.02, 0.076), bevel=0.003),
        box('hguard', TAN, (0.07, 0.24, 0.075), (0, 0.29, 0.005), bevel=0.02),
        barrel('barrel', 0.014, 0.2, 0.41),
        cyl('brake', GUN, 0.022, 0.022, 0.06, (0, 0.63, 0.015), rot=(90, 0, 0), seg=8, smooth=False),
        box('mag', POLY, (0.045, 0.07, 0.16), (0, 0.07, -0.1), rot=(-14, 0, 0), bevel=0.01),
        box('grip', POLY, (0.04, 0.05, 0.11), (0, -0.07, -0.08), rot=(18, 0, 0), bevel=0.012),
        box('stock', TAN, (0.05, 0.22, 0.08), (0, -0.28, -0.01), bevel=0.02),
        box('butt', POLY, (0.055, 0.03, 0.11), (0, -0.4, -0.02), bevel=0.01),
        box('optic', POLY, (0.045, 0.1, 0.05), (0, 0.02, 0.105), bevel=0.012),
        cyl('optlens', LENS, 0.018, 0.018, 0.01, (0, 0.072, 0.108), rot=(90, 0, 0), seg=10),
        box('dot', SIGHT, (0.006, 0.004, 0.006), (0, 0.0, 0.112), bevel=0),
        box('fsight', GUN, (0.012, 0.012, 0.035), (0, 0.39, 0.06), bevel=0),
    ]
    return join(o, 'rifle')


def smg():
    o = [
        box('recv', GUN, (0.055, 0.28, 0.09), (0, 0, 0), bevel=0.015),
        box('top', GUN2, (0.05, 0.24, 0.03), (0, 0.01, 0.055)),
        barrel('barrel', 0.016, 0.1, 0.14),
        cyl('supp', POLY, 0.024, 0.024, 0.16, (0, 0.27, 0.015), rot=(90, 0, 0), seg=10),
        box('mag', POLY, (0.035, 0.045, 0.2), (0, 0.06, -0.13), rot=(-4, 0, 0), bevel=0.008),
        box('grip', POLY, (0.038, 0.05, 0.1), (0, -0.06, -0.08), rot=(15, 0, 0), bevel=0.012),
        box('vgrip', POLY, (0.03, 0.035, 0.08), (0, 0.12, -0.07), bevel=0.01),
        box('stock', GUN2, (0.02, 0.2, 0.02), (0.02, -0.22, 0.0), bevel=0.004),
        box('stock2', GUN2, (0.02, 0.2, 0.02), (-0.02, -0.22, 0.0), bevel=0.004),
        box('butt', POLY, (0.055, 0.025, 0.08), (0, -0.33, -0.005), bevel=0.008),
        box('sight', POLY, (0.035, 0.06, 0.04), (0, -0.02, 0.09), bevel=0.01),
        box('dot', SIGHT, (0.006, 0.004, 0.006), (0, -0.01, 0.1), bevel=0),
    ]
    return join(o, 'smg')


def sniper():
    o = [
        box('recv', GUN, (0.06, 0.32, 0.08), (0, 0.0, 0)),
        box('stock', OLIVE, (0.065, 0.5, 0.09), (0, -0.1, -0.015), bevel=0.025),
        box('cheek', OLIVE, (0.05, 0.16, 0.05), (0, -0.28, 0.045), bevel=0.02),
        box('butt', POLY, (0.06, 0.03, 0.14), (0, -0.37, -0.03), bevel=0.01),
        box('grip', OLIVE, (0.04, 0.06, 0.1), (0, -0.08, -0.08), rot=(22, 0, 0), bevel=0.015),
        barrel('barrel', 0.013, 0.6, 0.16),
        cyl('brake', GUN, 0.024, 0.024, 0.08, (0, 0.79, 0.015), rot=(90, 0, 0), seg=8, smooth=False),
        cyl('scope', POLY, 0.026, 0.026, 0.3, (0, 0.0, 0.09), rot=(90, 0, 0), seg=14),
        cyl('obj', POLY, 0.036, 0.03, 0.08, (0, 0.17, 0.09), rot=(90, 0, 0), seg=14),
        cyl('ocu', POLY, 0.03, 0.026, 0.06, (0, -0.17, 0.09), rot=(90, 0, 0), seg=14),
        cyl('lensF', LENS, 0.032, 0.032, 0.006, (0, 0.212, 0.09), rot=(90, 0, 0), seg=14),
        box('mount', GUN, (0.03, 0.18, 0.04), (0, 0.0, 0.055), bevel=0.005),
        box('bolt', GUN2, (0.05, 0.02, 0.02), (0.045, -0.03, 0.03), bevel=0.004),
        box('mag', POLY, (0.045, 0.07, 0.06), (0, 0.06, -0.065), bevel=0.008),
        box('bipod', GUN2, (0.05, 0.03, 0.03), (0, 0.42, -0.025), bevel=0.005),
    ]
    return join(o, 'sniper')


def shotgun():
    o = [
        box('recv', GUN, (0.065, 0.24, 0.085), (0, 0.0, 0)),
        barrel('barrel', 0.02, 0.48, 0.12, z=0.025),
        barrel('tube', 0.017, 0.4, 0.12, z=-0.022, m=GUN2),
        box('pump', WOOD, (0.07, 0.16, 0.06), (0, 0.3, -0.02), bevel=0.02),
        box('stock', WOOD, (0.06, 0.32, 0.09), (0, -0.25, -0.03), rot=(6, 0, 0), bevel=0.025),
        box('butt', POLY, (0.062, 0.03, 0.12), (0, -0.41, -0.05), bevel=0.01),
        box('grip', WOOD, (0.045, 0.06, 0.08), (0, -0.07, -0.07), rot=(25, 0, 0), bevel=0.015),
        box('bead', SIGHT, (0.008, 0.008, 0.008), (0, 0.59, 0.05), bevel=0),
        box('shells', RED, (0.012, 0.1, 0.05), (0.04, -0.02, 0.0), bevel=0.004),
    ]
    return join(o, 'shotgun')


def pistol():
    o = [
        box('slide', GUN, (0.04, 0.2, 0.05), (0, 0.06, 0.03), bevel=0.008),
        box('frame', POLY, (0.038, 0.17, 0.03), (0, 0.05, -0.005), bevel=0.006),
        box('grip', POLY, (0.036, 0.055, 0.12), (0, -0.015, -0.07), rot=(16, 0, 0), bevel=0.012),
        box('trig', POLY, (0.012, 0.04, 0.025), (0, 0.04, -0.03), bevel=0.003),
        cyl('muzzle', GUN2, 0.01, 0.01, 0.01, (0, 0.165, 0.035), rot=(90, 0, 0), seg=8),
        box('dot', SIGHT, (0.006, 0.006, 0.006), (0, 0.15, 0.058), bevel=0),
        box('rsight', GUN, (0.03, 0.01, 0.012), (0, -0.03, 0.06), bevel=0),
    ]
    return join(o, 'pistol')


def rocket():
    o = [
        cyl('tube', OLIVE, 0.065, 0.065, 0.9, (0, 0.12, 0.03), rot=(90, 0, 0), seg=14),
        cyl('ringF', GUN, 0.072, 0.072, 0.05, (0, 0.55, 0.03), rot=(90, 0, 0), seg=14),
        cyl('ringB', GUN, 0.075, 0.068, 0.08, (0, -0.33, 0.03), rot=(90, 0, 0), seg=14),
        cyl('tip', RED, 0.0, 0.058, 0.16, (0, 0.66, 0.03), rot=(-90, 0, 0), seg=10),
        box('grip', POLY, (0.04, 0.05, 0.11), (0, -0.02, -0.08), rot=(10, 0, 0), bevel=0.012),
        box('fgrip', POLY, (0.035, 0.04, 0.09), (0, 0.22, -0.07), bevel=0.01),
        box('sight', GUN2, (0.05, 0.12, 0.07), (-0.07, 0.08, 0.08), bevel=0.012),
        cyl('slens', LENS, 0.018, 0.018, 0.01, (-0.07, 0.145, 0.09), rot=(90, 0, 0), seg=10),
        box('warn', TAN, (0.01, 0.18, 0.03), (0.066, 0.2, 0.03), bevel=0),
    ]
    return join(o, 'rocket')


def hands(name, r, l):
    """Gants + avant-bras (manche teintée) qui partent vers le bas de l'écran, comme dans un vrai FPS."""
    rx, ry, rz = r
    o = [box('gR', GEAR, (0.075, 0.1, 0.07), r, bevel=0.022),
         cyl_between('cuffR', GEAR, 0.036, 0.04, (rx, ry - 0.04, rz - 0.02), (rx + 0.02, ry - 0.09, rz - 0.06), seg=10),
         cyl_between('sR', TEAM, 0.038, 0.05, (rx + 0.02, ry - 0.08, rz - 0.05), (rx + 0.13, ry - 0.36, rz - 0.3), seg=10)]
    if l:
        lx, ly, lz = l
        o += [box('gL', GEAR, (0.075, 0.1, 0.07), l, bevel=0.022),
              cyl_between('cuffL', GEAR, 0.036, 0.04, (lx, ly - 0.04, lz - 0.02), (lx - 0.03, ly - 0.09, lz - 0.06), seg=10),
              cyl_between('sL', TEAM, 0.038, 0.05, (lx - 0.03, ly - 0.08, lz - 0.05), (lx - 0.22, ly - 0.42, lz - 0.28), seg=10)]
    return join(o, f'hands_{name}')


rifle(); smg(); sniper(); shotgun(); pistol(); rocket()
hands('rifle', (0, -0.08, -0.07), (0, 0.24, -0.05))
hands('smg', (0, -0.06, -0.07), (0, 0.12, -0.08))
hands('sniper', (0, -0.1, -0.07), (0, 0.26, -0.05))
hands('shotgun', (0, -0.1, -0.06), (0, 0.3, -0.05))
hands('pistol', (0, -0.02, -0.08), (-0.03, 0.02, -0.11))
hands('rocket', (0, -0.08, -0.07), (0, 0.22, -0.06))

export_glb(out_path(os.path.join(os.getcwd(), 'weapons.glb')))
print('OK')
