# Dekizone — génère le soldat animé (squelette + animations + accessoires de skin) en glTF binaire.
#   blender -b --factory-startup --python tools/blender/soldier.py -- build/soldier.glb
# Convention : le personnage regarde vers +Y dans Blender (= -Z dans three.js), hauteur ~1,85 m.
import os
import sys
import math
import bpy
from mathutils import Matrix, Vector, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import reset_scene, out_path, mat, box, cyl, sphere, join, weight, export_glb  # noqa: E402

reset_scene()
scene = bpy.context.scene
scene.render.fps = 24

# ---------------------------------------------------------------- matériaux
TEAM = mat('Team', '#ffffff', 0.78)          # teinté par équipe dans le jeu
TEAMD = mat('TeamDark', '#9a9a9a', 0.85)     # béret, cape (teinte plus sombre)
PANTS = mat('Pants', '#3a3f46', 0.9)
GEAR = mat('Gear', '#2a2d33', 0.75)
STRAP = mat('Strap', '#4b4233', 0.85)
BOOT = mat('Boot', '#18191c', 0.6)
SKIN = mat('Skin', '#c99b76', 0.75)
LENS = mat('Lens', '#14202c', 0.15, 0.6, emit='#3a8fd0', emit_strength=0.6)
GOLD = mat('Gold', '#d9ad3c', 0.3, 0.85)
BONEM = mat('Bone', '#ece6d6', 0.6)
BLACK = mat('Black', '#121316', 0.9)
PLUME = mat('Plume', '#c0262d', 0.8)
OLIVE = mat('Olive', '#4b5236', 0.85)
HAIR = mat('Hair', '#2a1d14', 0.9)
LIP = mat('Lip', '#8a4a3c', 0.7)
STUBBLE = mat('Stubble', '#8a6a55', 0.95)

# ---------------------------------------------------------------- squelette
BONES = [
    # nom, tête, queue, parent
    ('hips', (0, 0, 0.93), (0, 0, 1.05), None),
    ('spine', (0, 0, 1.05), (0, 0, 1.25), 'hips'),
    ('chest', (0, 0, 1.25), (0, 0, 1.48), 'spine'),
    ('neck', (0, 0, 1.48), (0, 0, 1.56), 'chest'),
    ('head', (0, 0, 1.56), (0, 0, 1.82), 'neck'),
    ('gun', (0.1, 0.22, 1.28), (0.1, 0.37, 1.28), 'chest'),
]
for s, x in (('R', 1), ('L', -1)):
    BONES += [
        (f'upper_arm.{s}', (0.2 * x, 0, 1.44), (0.22 * x, -0.03, 1.14), 'chest'),
        (f'lower_arm.{s}', (0.22 * x, -0.03, 1.14), (0.23 * x, 0, 0.87), f'upper_arm.{s}'),
        (f'hand.{s}', (0.23 * x, 0, 0.87), (0.23 * x, 0, 0.78), f'lower_arm.{s}'),
        (f'thigh.{s}', (0.1 * x, 0, 0.93), (0.1 * x, 0.02, 0.5), 'hips'),
        (f'shin.{s}', (0.1 * x, 0.02, 0.5), (0.1 * x, 0, 0.09), f'thigh.{s}'),
        (f'foot.{s}', (0.1 * x, 0, 0.09), (0.1 * x, 0.14, 0.03), f'shin.{s}'),
    ]

arm_data = bpy.data.armatures.new('SoldierRig')
arm = bpy.data.objects.new('Soldier', arm_data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for name, h, t, parent in BONES:
    b = arm_data.edit_bones.new(name)
    b.head, b.tail, b.roll = Vector(h), Vector(t), 0
    if parent:
        b.parent = arm_data.edit_bones[parent]
        b.use_connect = False
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- maillage du corps
parts = []


def P(bone, ob):
    parts.append(weight(ob, bone))


for s, x in (('R', 1), ('L', -1)):
    # jambes
    P(f'foot.{s}', box('boot', BOOT, (0.13, 0.27, 0.11), (0.1 * x, 0.04, 0.055), bevel=0.03))
    P(f'foot.{s}', box('sole', BLACK, (0.135, 0.28, 0.025), (0.1 * x, 0.04, 0.0125), bevel=0.008))
    P(f'shin.{s}', cyl('shin', PANTS, 0.058, 0.072, 0.44, (0.1 * x, 0.01, 0.3), seg=10))
    P(f'shin.{s}', box('kneepad', GEAR, (0.11, 0.06, 0.12), (0.1 * x, 0.075, 0.5), rot=(-8, 0, 0), bevel=0.02))
    P(f'thigh.{s}', cyl('thigh', PANTS, 0.075, 0.092, 0.46, (0.1 * x, 0.01, 0.72), seg=10))
    P(f'thigh.{s}', box('pocket', PANTS, (0.04, 0.12, 0.13), (0.16 * x, 0.01, 0.68), bevel=0.012))
    P(f'thigh.{s}', box('holster', GEAR, (0.05, 0.1, 0.16), (0.17 * x, -0.02, 0.8), bevel=0.015))
    # bras
    P(f'upper_arm.{s}', cyl('uarm', TEAM, 0.058, 0.066, 0.3, (0.21 * x, -0.015, 1.29), seg=10))
    P(f'upper_arm.{s}', sphere('shoulder', GEAR, 0.085, (0.205 * x, -0.005, 1.42), scale=(1, 1.05, 0.8), sub=1, smooth=False))
    P(f'lower_arm.{s}', cyl('farm', TEAM, 0.045, 0.058, 0.26, (0.225 * x, -0.015, 1.01), seg=10))
    P(f'lower_arm.{s}', cyl('cuff', GEAR, 0.05, 0.05, 0.05, (0.228 * x, -0.008, 0.9), seg=10))
    P(f'hand.{s}', box('glove', GEAR, (0.07, 0.095, 0.11), (0.23 * x, 0.005, 0.83), bevel=0.025))
    P(f'hand.{s}', box('thumb', GEAR, (0.03, 0.03, 0.06), (0.2 * x, 0.045, 0.85), bevel=0.01))

# bassin, torse
P('hips', box('pelvis', PANTS, (0.34, 0.21, 0.2), (0, 0, 0.94), bevel=0.04))
P('hips', box('belt', STRAP, (0.36, 0.23, 0.055), (0, 0, 1.02), bevel=0.015))
P('hips', box('buckle', GOLD, (0.06, 0.02, 0.04), (0, 0.118, 1.02), bevel=0.005))
P('spine', box('belly', TEAM, (0.32, 0.2, 0.22), (0, 0, 1.15), bevel=0.05))
P('chest', box('torso', TEAM, (0.4, 0.23, 0.26), (0, 0, 1.36), bevel=0.06))
P('chest', box('vest', GEAR, (0.42, 0.27, 0.3), (0, 0.005, 1.31), bevel=0.04))
for i, px in enumerate((-0.12, 0, 0.12)):
    P('chest', box(f'pouch{i}', OLIVE, (0.1, 0.05, 0.12), (px, 0.15, 1.24), bevel=0.015))
P('chest', box('radio', BLACK, (0.06, 0.04, 0.12), (-0.14, 0.14, 1.4), bevel=0.01))
P('chest', cyl('antenna', BLACK, 0.006, 0.004, 0.22, (-0.15, 0.14, 1.55), seg=5, smooth=False))
for px in (-0.12, 0.12):
    P('chest', box('strap', STRAP, (0.06, 0.29, 0.04), (px, 0, 1.465), bevel=0.01))
P('chest', box('backpack', OLIVE, (0.3, 0.13, 0.32), (0, -0.19, 1.3), bevel=0.04))
P('chest', box('bedroll', PANTS, (0.32, 0.1, 0.09), (0, -0.2, 1.5), bevel=0.04))
P('chest', box('collar', GEAR, (0.24, 0.19, 0.06), (0, -0.01, 1.49), bevel=0.02))
# tête
P('neck', cyl('neck', SKIN, 0.055, 0.06, 0.1, (0, 0, 1.53), seg=8))
P('head', sphere('head', SKIN, 0.105, (0, 0.005, 1.66), scale=(1, 1.08, 1.17), sub=2))
P('head', box('nose', SKIN, (0.03, 0.04, 0.05), (0, 0.115, 1.65), bevel=0.01))
P('head', box('jaw', SKIN, (0.15, 0.11, 0.06), (0, 0.05, 1.575), bevel=0.025))
for px in (-0.105, 0.105):
    P('head', box('ear', SKIN, (0.02, 0.04, 0.05), (px, -0.005, 1.665), bevel=0.008))
for px in (-0.04, 0.04):
    P('head', box('eye', BLACK, (0.025, 0.01, 0.015), (px, 0.108, 1.685), bevel=0))
    P('head', box('eyewhite', BONEM, (0.04, 0.008, 0.022), (px, 0.104, 1.685), bevel=0))
    P('head', box('brow', HAIR, (0.05, 0.018, 0.014), (px, 0.106, 1.712), rot=(0, 8 if px > 0 else -8, 0), bevel=0.003))
# v0.9 : visage plus expressif (bouche, barbe de trois jours, cheveux sur la nuque)
P('head', box('mouth', LIP, (0.05, 0.01, 0.012), (0, 0.11, 1.608), bevel=0.003))
P('head', box('stubble', STUBBLE, (0.13, 0.08, 0.04), (0, 0.075, 1.572), bevel=0.015))
P('head', box('nape', HAIR, (0.17, 0.05, 0.07), (0, -0.085, 1.66), bevel=0.02))

body = join(parts, 'body')
parts = []

# ---------------------------------------------------------------- accessoires (un objet par élément de skin)
acc = {}


def A(name, items):
    for bone, ob in items:
        weight(ob, bone)
    acc[name] = join([o for _, o in items], f'acc_{name}')


A('helmet', [
    ('head', sphere('helm', TEAM, 0.142, (0, -0.005, 1.7), scale=(1, 1.1, 0.95), sub=2, half=True)),
    ('head', cyl('rim', TEAM, 0.152, 0.152, 0.025, (0, -0.005, 1.705), seg=16, scale=(1, 1.1, 1))),
    ('head', box('helmstrap', STRAP, (0.22, 0.02, 0.02), (0, 0.02, 1.58), bevel=0)),
    ('head', box('helmnet', OLIVE, (0.2, 0.2, 0.012), (0, -0.01, 1.835), bevel=0.004)),
])
A('goggles', [
    ('head', cyl('gband', BLACK, 0.142, 0.142, 0.03, (0, 0.0, 1.725), seg=16, scale=(1, 1.1, 1))),
    ('head', cyl('lensL', LENS, 0.035, 0.035, 0.03, (-0.045, 0.15, 1.735), rot=(90, 0, 0), seg=10)),
    ('head', cyl('lensR', LENS, 0.035, 0.035, 0.03, (0.045, 0.15, 1.735), rot=(90, 0, 0), seg=10)),
])
A('beret', [
    ('head', sphere('beret', TEAMD, 0.13, (0.02, -0.01, 1.76), scale=(1.12, 1.12, 0.38), rot=(0, -14, 0), sub=2)),
    ('head', box('badge', GOLD, (0.035, 0.01, 0.04), (-0.07, 0.11, 1.76), bevel=0.004)),
])
A('balaclava', [
    ('head', sphere('bala', BLACK, 0.115, (0, 0.005, 1.66), scale=(1.03, 1.1, 1.2), sub=2)),
    ('head', box('slit', SKIN, (0.13, 0.02, 0.035), (0, 0.118, 1.69), bevel=0.008)),
    ('head', box('eyeL', BLACK, (0.025, 0.01, 0.015), (-0.04, 0.128, 1.69), bevel=0)),
    ('head', box('eyeR', BLACK, (0.025, 0.01, 0.015), (0.04, 0.128, 1.69), bevel=0)),
])
A('plume', [
    ('head', box('plume', PLUME, (0.05, 0.22, 0.24), (0, -0.04, 1.92), rot=(-22, 0, 0), bevel=0.02)),
    ('head', box('plumebase', GOLD, (0.05, 0.06, 0.04), (0, 0.0, 1.84), bevel=0.01)),
])
A('cape', [
    ('chest', box('cape', TEAMD, (0.5, 0.025, 0.95), (0, -0.28, 1.0), rot=(-8, 0, 0), bevel=0.01)),
    ('chest', box('clasp', GOLD, (0.46, 0.04, 0.05), (0, -0.16, 1.47), bevel=0.01)),
])
A('skull', [
    ('head', box('mask', BONEM, (0.2, 0.03, 0.17), (0, 0.118, 1.635), bevel=0.03)),
    ('head', box('sockL', BLACK, (0.05, 0.012, 0.04), (-0.045, 0.134, 1.67), bevel=0.01)),
    ('head', box('sockR', BLACK, (0.05, 0.012, 0.04), (0.045, 0.134, 1.67), bevel=0.01)),
    ('head', box('teeth', BLACK, (0.1, 0.012, 0.012), (0, 0.134, 1.59), bevel=0)),
])
A('epaulettes', [
    ('upper_arm.R', box('epR', GOLD, (0.15, 0.18, 0.05), (0.22, -0.005, 1.5), rot=(0, -12, 0), bevel=0.015)),
    ('upper_arm.L', box('epL', GOLD, (0.15, 0.18, 0.05), (-0.22, -0.005, 1.5), rot=(0, 12, 0), bevel=0.015)),
    ('upper_arm.R', box('fringeR', GOLD, (0.15, 0.17, 0.05), (0.27, -0.005, 1.46), rot=(0, -60, 0), bevel=0.005)),
    ('upper_arm.L', box('fringeL', GOLD, (0.15, 0.17, 0.05), (-0.27, -0.005, 1.46), rot=(0, 60, 0), bevel=0.005)),
])
A('royal', [
    ('chest', box('cuirass', GOLD, (0.45, 0.3, 0.34), (0, 0.01, 1.32), bevel=0.06)),
    ('chest', box('crest', GOLD, (0.08, 0.02, 0.12), (0, 0.165, 1.34), bevel=0.01)),
    ('spine', box('tasset', GOLD, (0.36, 0.23, 0.12), (0, 0.0, 1.12), bevel=0.03)),
    ('head', box('helmcrest', GOLD, (0.035, 0.26, 0.09), (0, -0.01, 1.86), bevel=0.012)),
])

for ob in [body, *acc.values()]:
    ob.parent = arm
    mod = ob.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm

# ---------------------------------------------------------------- douille d'arme (empty attaché à l'os « gun »)
def socket(name, bone, world_pos):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.05
    scene.collection.objects.link(e)
    e.parent = arm
    e.parent_type = 'BONE'
    e.parent_bone = bone
    bpy.context.view_layer.update()
    e.matrix_world = Matrix.Translation(Vector(world_pos))
    return e


socket('gun_socket', 'gun', (0.1, 0.22, 1.28))
socket('head_socket', 'head', (0, 0, 1.7))

# ---------------------------------------------------------------- contrôleurs IK (cibles + pôles)
def empty(name):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    return e


ctl = {n: empty(n) for n in ('tgt.hand.R', 'tgt.hand.L', 'tgt.foot.R', 'tgt.foot.L', 'pole.R', 'pole.L', 'kpole.R', 'kpole.L')}
pb = arm.pose.bones
iks = {}
for s in ('R', 'L'):
    c = pb[f'lower_arm.{s}'].constraints.new('IK')
    c.target, c.pole_target, c.chain_count = ctl[f'tgt.hand.{s}'], ctl[f'pole.{s}'], 2
    iks[f'arm.{s}'] = c
    c = pb[f'shin.{s}'].constraints.new('IK')
    c.target, c.pole_target, c.chain_count = ctl[f'tgt.foot.{s}'], ctl[f'kpole.{s}'], 2
    iks[f'leg.{s}'] = c
for b in pb:
    b.rotation_mode = 'QUATERNION'

REST = {b.name: b.matrix_local.copy() for b in arm_data.bones}
GRIP_R = Vector((0.0, -0.07, -0.075))   # poignée (repère de l'os « gun »)
GRIP_L = Vector((0.0, 0.2, -0.045))     # garde-main

# ---------------------------------------------------------------- poses
def euler(deg):
    return Euler([math.radians(a) for a in deg], 'XYZ')


def lerp(a, b, k):
    return [x + (y - x) * k for x, y in zip(a, b)]


def smooth(k):
    k = max(0.0, min(1.0, k))
    return k * k * (3 - 2 * k)


def stance(t=0.0, crouch=0.0):
    """Pose de base fusil en main (idle)."""
    return {
        'hips': ((0, 0, 0.9 - crouch), (0, 0, 0)),
        'spine': (-4 - crouch * 25, 0, 0), 'chest': (-2, -14, 0), 'neck': (0, 8, 0), 'head': (3, 6, 0),
        'gun': ((0, 0, 0), (0, 0, 14), 1.0),
        'hand.R': 'grip', 'hand.L': 'grip',
        'foot.L': (-0.13, 0.09 + crouch * 0.2, 0.09), 'foot.R': (0.14, -0.07 - crouch * 0.15, 0.09),
        'poles': {'R': (0.7, -0.2, 0.85), 'L': (-0.7, 0.3, 0.8), 'kR': (0.15, 1.0, 0.5), 'kL': (-0.15, 1.0, 0.5)},
    }


def anim_idle(t):
    p = stance()
    b = math.sin(t * 2 * math.pi)
    p['chest'] = (-2 - 1.5 * b, -14, 0)
    p['gun'] = ((0, 0, 0.006 * b), (0, 0, 14), 1.0)
    p['head'] = (3 + b, 6, 0)
    return p


def anim_run(t):
    p = stance()
    w = 2 * math.pi * t
    p['hips'] = ((0, 0, 0.885 - 0.035 * math.cos(2 * w)), (0, 0, 7 * math.sin(w)))
    p['spine'] = (-12, 0, 0)
    p['chest'] = (-2, -14 - 7 * math.sin(w), 0)
    p['gun'] = ((0, 0, 0.012 * math.sin(2 * w)), (0, 0, 14), 1.0)
    for s, x, ph in (('L', -0.11, 0.0), ('R', 0.11, math.pi)):
        a = w + ph
        lift = 0.17 * max(0.0, -math.sin(a))
        p[f'foot.{s}'] = (x, 0.36 * math.cos(a) + 0.02, 0.09 + lift)
    return p


def anim_death(t):
    k = smooth(t * 1.25)
    k2 = smooth(t * 1.6)
    p = stance()
    p['hips'] = (lerp((0, 0, 0.9), (0.05, -0.45, 0.16), k), (80 * k, 0, 12 * k))
    p['spine'] = (-4 + 14 * k, 0, 0)
    p['chest'] = (-2 + 12 * k, -14 + 8 * k, 4 * k)
    p['head'] = (3 + 35 * k, 6 + 20 * k, 0)
    p['gun'] = ((0.25 * k2, -0.1 * k2, -0.12 * k2), (-30 * k2, 70 * k2, 14), 1.0)
    p['hand.R'] = ('blend', (0.62, -0.75, 0.08), k2)
    p['hand.L'] = ('blend', (-0.6, -0.55, 0.08), k2)
    p['foot.L'] = tuple(lerp((-0.13, 0.09, 0.09), (-0.2, 0.42, 0.08), k))
    p['foot.R'] = tuple(lerp((0.14, -0.07, 0.09), (0.16, 0.3, 0.12), k))
    p['poles'] = {'R': (0.8, -0.4, 0.9 - 0.6 * k), 'L': (-0.8, -0.2, 0.9 - 0.6 * k), 'kR': (0.2, 0.6, 1.2), 'kL': (-0.2, 0.6, 1.2)}
    return p


def anim_downed(t):
    w = 2 * math.pi * t
    p = stance()
    p['hips'] = ((0, -0.05 + 0.03 * math.sin(w * 2), 0.21), (-84, 0, 6 * math.sin(w)))
    p['spine'] = (8, 0, 0)
    p['chest'] = (8, 6 * math.sin(w), 0)
    p['neck'] = (25, 0, 0)
    p['head'] = (30, 0, 0)
    p['gun'] = ((0, -0.15, 0), (0, 0, 0), 0.001)
    p['hand.R'] = ('world', (0.26, 0.78 + 0.16 * math.sin(w), 0.07 + 0.05 * max(0.0, math.cos(w))))
    p['hand.L'] = ('world', (-0.26, 0.78 - 0.16 * math.sin(w), 0.07 + 0.05 * max(0.0, -math.cos(w))))
    p['foot.L'] = (-0.17, -0.92 + 0.06 * math.sin(w), 0.06)
    p['foot.R'] = (0.17, -0.92 - 0.06 * math.sin(w), 0.06)
    p['poles'] = {'R': (0.9, 0.3, 0.6), 'L': (-0.9, 0.3, 0.6), 'kR': (0.25, -0.5, -1.0), 'kL': (-0.25, -0.5, -1.0)}
    return p


def anim_crouch(t):
    p = stance(crouch=0.32)
    b = math.sin(t * 2 * math.pi)
    p['gun'] = ((0, 0, 0.005 * b), (0, 0, 14), 1.0)
    p['foot.L'] = (-0.15, 0.26, 0.09)
    p['foot.R'] = (0.15, -0.22, 0.09)
    return p


def anim_slide(t):
    p = stance()
    p['hips'] = ((0, -0.1, 0.36), (32, 0, 0))
    p['spine'] = (-22, 0, 0)
    p['chest'] = (-14, -14, 0)
    p['head'] = (-10, 6, 0)
    p['foot.L'] = (-0.14, 0.62, 0.08)
    p['foot.R'] = (0.15, 0.02, 0.07)
    p['poles'] = {'R': (0.7, -0.2, 0.85), 'L': (-0.7, 0.3, 0.8), 'kR': (0.2, 0.4, 1.2), 'kL': (-0.2, 1.0, 0.9)}
    return p


def anim_strafe(t):
    """Pas chassés vers la droite (joué à l'envers pour la gauche)."""
    p = stance()
    w = 2 * math.pi * t
    p['hips'] = ((0.0, 0, 0.885 - 0.03 * math.cos(2 * w)), (0, 0, 0))
    p['spine'] = (-8, 0, 4 * math.sin(w))
    p['gun'] = ((0, 0, 0.01 * math.sin(2 * w)), (0, 0, 14), 1.0)
    for s, x, ph in (('L', -0.12, 0.0), ('R', 0.12, math.pi)):
        a = w + ph
        lift = 0.14 * max(0.0, math.sin(a))
        p[f'foot.{s}'] = (x + 0.2 * math.cos(a), 0.02 + 0.04 * math.sin(a), 0.09 + lift)
    return p


ANIMS = [  # nom, images, fonction
    ('strafe', 16, anim_strafe),
    ('idle', 48, anim_idle),
    ('run', 16, anim_run),
    ('death', 24, anim_death),
    ('downed', 32, anim_downed),
    ('crouch', 48, anim_crouch),
    ('slide', 12, anim_slide),
]

ORDER = [b.name for b in arm_data.bones]  # parents avant enfants
FK = ['hips', 'spine', 'chest', 'neck', 'head', 'gun']


def set_local_rot(name, deg):
    """Rotation dans le repère de l'os. Os verticaux : X>0 = pencher en arrière, Y = torsion, Z = inclinaison."""
    pb[name].rotation_quaternion = euler(deg).to_quaternion()


def apply_pose(p):
    for b in pb:
        b.location = (0, 0, 0)
        b.rotation_quaternion = (1, 0, 0, 0)
        b.scale = (1, 1, 1)
    pos, rot = p['hips']
    rest = REST['hips']
    pb['hips'].matrix = Matrix.Translation(Vector(pos)) @ euler(rot).to_matrix().to_4x4() @ rest.to_3x3().to_4x4()
    for n in ('spine', 'chest', 'neck', 'head'):
        set_local_rot(n, p[n])
    loc, rot, sc = p['gun']
    pb['gun'].location = loc
    pb['gun'].rotation_quaternion = euler(rot).to_quaternion()
    pb['gun'].scale = (sc, sc, sc)
    bpy.context.view_layer.update()
    gm = arm.matrix_world @ pb['gun'].matrix
    for s, grip in (('R', GRIP_R), ('L', GRIP_L)):
        h = p[f'hand.{s}']
        g = gm.to_translation() + gm.to_3x3().normalized() @ grip
        if h == 'grip':
            tgt = g
        elif h[0] == 'world':
            tgt = Vector(h[1])
        else:  # 'blend' : de la poignée vers un point libre
            tgt = g.lerp(Vector(h[1]), h[2])
        ctl[f'tgt.hand.{s}'].location = tgt
        ctl[f'tgt.foot.{s}'].location = p[f'foot.{s}']
    po = p['poles']
    ctl['pole.R'].location, ctl['pole.L'].location = po['R'], po['L']
    ctl['kpole.R'].location, ctl['kpole.L'].location = po['kR'], po['kL']
    bpy.context.view_layer.update()
    # pieds à plat (orientation de repos) une fois l'IK résolu
    for s in ('R', 'L'):
        f = pb[f'foot.{s}']
        head = f.matrix.to_translation()
        f.matrix = Matrix.Translation(head) @ REST[f'foot.{s}'].to_3x3().to_4x4()
        bpy.context.view_layer.update()


# Angle de pôle : on choisit celui qui plie vraiment le coude/genou vers le pôle.
def solve_poles():
    apply_pose(stance())
    for key, c in iks.items():
        best, bestv = 0, -9
        side = key[-1]
        joint = f'lower_arm.{side}' if key.startswith('arm') else f'shin.{side}'
        for ang in range(-180, 180, 15):
            c.pole_angle = math.radians(ang)
            apply_pose(stance())
            j = pb[joint].head
            root = pb[c.id_data.pose.bones[joint].parent.name].head
            end = pb[joint].tail
            mid = (root + end) / 2
            pole = c.pole_target.location
            v = (j - mid).normalized().dot((pole - mid).normalized()) if (j - mid).length > 1e-4 else -1
            if v > bestv:
                best, bestv = ang, v
        c.pole_angle = math.radians(best)
        print(f'pôle {key}: {best}° (score {bestv:.2f})')


solve_poles()

# ---------------------------------------------------------------- cuisson des animations (IK → FK clés)
bakes = {}
for name, frames, fn in ANIMS:
    data = []
    for f in range(frames + 1):
        t = f / frames
        apply_pose(fn(t))
        row = {}
        for bn in ORDER:
            b = pb[bn]
            m = arm.convert_space(pose_bone=b, matrix=b.matrix, from_space='POSE', to_space='LOCAL')
            row[bn] = m.decompose()
        data.append(row)
    bakes[name] = (frames, data)

for b in pb:
    for c in list(b.constraints):
        b.constraints.remove(c)
for e in ctl.values():
    bpy.data.objects.remove(e)

arm.animation_data_create()
for name, (frames, data) in bakes.items():
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    for f, row in enumerate(data):
        for bn, (loc, rot, sc) in row.items():
            b = pb[bn]
            b.location, b.rotation_quaternion, b.scale = loc, rot, sc
            b.keyframe_insert('location', frame=f, group=bn)
            b.keyframe_insert('rotation_quaternion', frame=f, group=bn)
            b.keyframe_insert('scale', frame=f, group=bn)
    for fc in act.fcurves:
        for k in fc.keyframe_points:
            k.interpolation = 'LINEAR'
arm.animation_data.action = bpy.data.actions['idle']
scene.frame_set(0)

out = out_path(os.path.join(os.getcwd(), 'soldier.glb'))
export_glb(out, animations=True)
print('OK', out)
