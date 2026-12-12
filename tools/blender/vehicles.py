# Dekizone v1.2 — génère le quad militaire (châssis + 4 roues séparées pour tourner et braquer), en glTF.
#   blender -b --factory-startup --python tools/blender/vehicles.py -- build/vehicles.glb
# Repère : avant vers +Y dans Blender (= -Z dans three.js), origine au sol sous le centre du quad.
# Les roues sont des objets à part, origine au moyeu : le jeu les fait tourner (X) et braque l'avant (Y).
import math
import os
import sys
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import reset_scene, out_path, mat, box, cyl, cyl_between, sphere, join, export_glb  # noqa: E402

reset_scene()

BODY = mat('QuadBody', '#4d5536', 0.55, 0.1)      # carrosserie kaki
BODY2 = mat('QuadDark', '#33382a', 0.6)
FRAME = mat('Frame', '#1d1f22', 0.45, 0.6)
METAL = mat('Metal', '#7a7f86', 0.35, 0.85)
TIRE = mat('Tire', '#141414', 0.92)
RIM = mat('Rim', '#3b3f45', 0.4, 0.7)
SEAT = mat('Seat', '#17181a', 0.7)
LIGHT = mat('Headlight', '#fff6d8', 0.1, 0.0, emit='#fff1c4', emit_strength=4.0)
TAIL = mat('Taillight', '#5a0d0d', 0.2, 0.0, emit='#ff2a1a', emit_strength=2.5)
STRAP = mat('Strap', '#4b4233', 0.85)
OLIVE = mat('Olive', '#4b5236', 0.85)

WB = 0.62      # demi-empattement (avant/arrière)
TRACK = 0.5    # demi-voie (gauche/droite)
R = 0.3        # rayon des roues

parts = [
    # Châssis tubulaire et carter
    box('frame', FRAME, (0.42, 1.5, 0.12), (0, 0, 0.36), bevel=0.03),
    box('engine', FRAME, (0.36, 0.5, 0.28), (0, -0.05, 0.42), bevel=0.05),
    cyl('cyl1', METAL, 0.06, 0.06, 0.22, (0.1, 0.05, 0.5), rot=(0, 30, 0), seg=10),
    cyl_between('exhaust', METAL, 0.035, 0.03, (0.2, -0.05, 0.42), (0.3, -0.75, 0.62), seg=8),
    # Carrosserie : garde-boue avant et arrière, réservoir, selle
    box('fender_f', BODY, (1.12, 0.62, 0.12), (0, WB, 0.68), rot=(-6, 0, 0), bevel=0.05),
    box('nose', BODY, (0.56, 0.42, 0.22), (0, WB + 0.12, 0.6), rot=(18, 0, 0), bevel=0.06),
    box('fender_r', BODY, (1.12, 0.66, 0.12), (0, -WB, 0.7), rot=(5, 0, 0), bevel=0.05),
    box('tank', BODY2, (0.36, 0.4, 0.2), (0, 0.22, 0.72), bevel=0.07),
    box('seat', SEAT, (0.3, 0.62, 0.12), (0, -0.22, 0.8), bevel=0.05),
    box('seatbase', BODY2, (0.34, 0.66, 0.1), (0, -0.22, 0.72), bevel=0.03),
    # Porte-bagages avant/arrière, jerrican, sac
    box('rack_f', METAL, (0.9, 0.36, 0.025), (0, WB + 0.02, 0.8), bevel=0.01),
    box('rack_r', METAL, (0.9, 0.42, 0.025), (0, -WB - 0.02, 0.82), bevel=0.01),
    box('jerrycan', OLIVE, (0.34, 0.2, 0.3), (0, -WB - 0.06, 0.98), bevel=0.03),
    box('bag', STRAP, (0.5, 0.22, 0.2), (0, WB + 0.02, 0.92), bevel=0.06),
    # Pare-buffle
    cyl_between('bull1', FRAME, 0.025, 0.025, (-0.3, WB + 0.42, 0.42), (-0.3, WB + 0.4, 0.74), seg=8),
    cyl_between('bull2', FRAME, 0.025, 0.025, (0.3, WB + 0.42, 0.42), (0.3, WB + 0.4, 0.74), seg=8),
    cyl_between('bull3', FRAME, 0.025, 0.025, (-0.32, WB + 0.42, 0.5), (0.32, WB + 0.42, 0.5), seg=8),
    # Phares et feux
    cyl('lightL', LIGHT, 0.055, 0.055, 0.04, (-0.17, WB + 0.36, 0.66), rot=(90 - 18, 0, 0), seg=12),
    cyl('lightR', LIGHT, 0.055, 0.055, 0.04, (0.17, WB + 0.36, 0.66), rot=(90 - 18, 0, 0), seg=12),
    box('tail', TAIL, (0.24, 0.02, 0.05), (0, -WB - 0.34, 0.72), bevel=0.01),
    # Guidon
    cyl_between('stem', FRAME, 0.03, 0.03, (0, 0.38, 0.72), (0, 0.32, 0.98), seg=8),
    cyl_between('bar', METAL, 0.018, 0.018, (-0.34, 0.3, 0.99), (0.34, 0.3, 0.99), seg=8),
    cyl_between('gripL', SEAT, 0.025, 0.025, (-0.36, 0.3, 0.99), (-0.25, 0.3, 0.99), seg=8),
    cyl_between('gripR', SEAT, 0.025, 0.025, (0.25, 0.3, 0.99), (0.36, 0.3, 0.99), seg=8),
    # Suspensions (une par roue)
]
for sx in (-1, 1):
    for sy in (-1, 1):
        parts.append(cyl_between('shock', METAL, 0.025, 0.025, (sx * 0.2, sy * WB, 0.42), (sx * (TRACK - 0.12), sy * WB, R), seg=6))
        parts.append(cyl_between('arm', FRAME, 0.022, 0.022, (sx * 0.18, sy * (WB - 0.06), 0.33), (sx * (TRACK - 0.12), sy * WB, R - 0.02), seg=6))
body = join(parts, 'quad')

def wheel(name, x, y):
    """Roue : pneu à crampons + jante, centrée sur son moyeu (origine de l'objet)."""
    items = [cyl('tire', TIRE, R, R, 0.24, (0, 0, 0), rot=(0, 90, 0), seg=18)]
    for i in range(9):

        a = i / 9 * 2 * math.pi
        items.append(box('lug', TIRE, (0.25, 0.06, 0.035), (0, math.cos(a) * (R + 0.01), math.sin(a) * (R + 0.01)), rot=(math.degrees(-a), 0, 0), bevel=0.008))
    items.append(cyl('rim', RIM, 0.17, 0.17, 0.25, (0, 0, 0), rot=(0, 90, 0), seg=12))
    items.append(cyl('hub', METAL, 0.05, 0.05, 0.27, (0, 0, 0), rot=(0, 90, 0), seg=8))
    w = join(items, name)
    w.location = (x, y, R)
    return w

for n, x, y in (('wheel_fl', -TRACK, WB), ('wheel_fr', TRACK, WB), ('wheel_rl', -TRACK, -WB), ('wheel_rr', TRACK, -WB)):
    wheel(n, x, y)

out = out_path(os.path.join(os.getcwd(), 'vehicles.glb'))
export_glb(out)
print('OK', out, flush=True)
sys.stdout.flush()
os._exit(0)
