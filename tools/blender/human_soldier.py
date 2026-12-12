# Dekizone v1.0 — soldat réaliste : corps et visage MakeHuman (MPFB2, CC0), peau et tissus cuits dans Cycles,
# équipement moulé sur le corps, squelette et animations du jeu, export glTF binaire.
#   tools/blender/build_human.sh          (installe Blender 4.2 en module Python + MPFB2, puis lance ce script)
# Convention : le personnage regarde vers +Y dans Blender (= -Z dans three.js).
import os
import sys
import math
import importlib
import bpy
import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import reset_scene, out_path, mat, box, cyl, sphere, join, weight  # noqa: E402
import human  # noqa: E402
import skin  # noqa: E402
import anim  # noqa: E402

TEX = int(os.environ.get('DZ_TEX', '2048'))        # taille de l'atlas couleur / normal map
BODY_RATIO = float(os.environ.get('DZ_RATIO', '0.35'))  # part des triangles gardés après simplification
LITE = bool(os.environ.get('DZ_LITE'))  # v1.1 : version allégée pour mobiles (coques et yeux simplifiés aussi)

reset_scene()
scene = bpy.context.scene

# ---------------------------------------------------------------- corps MakeHuman
body, eyes, J, region, L = human.build_human()
MASKS = os.path.join(os.path.dirname(importlib.import_module(human.MPFB_MODULE).__file__), 'data', 'textures')
EYE_TEX = os.path.join(human.MH_DATA, 'eyes', 'materials', 'brown_eye.png')
hi_mats = skin.hi_materials(L, MASKS)
human.tailor(body, region, hi_mats, J)
REG = human.REGIONS

# ---------------------------------------------------------------- matériaux de l'équipement
TEAMG = mat('TeamGear', '#ffffff', 0.7)       # casque : teinté par équipe dans le jeu
TEAMD = mat('TeamDark', '#9a9a9a', 0.85)      # béret, cape
GEAR = mat('Gear', '#2c2f2a', 0.8)
STRAP = mat('Strap', '#3f3a2e', 0.85)
BOOT = mat('Boot', '#1b1714', 0.55)
BLACK = mat('Black', '#121316', 0.9)
SOLE = mat('Sole', '#0d0d0e', 0.95)
LENS = mat('Lens', '#10161d', 0.1, 0.7, emit='#2a6f9a', emit_strength=0.35)
GOLD = mat('Gold', '#d9ad3c', 0.3, 0.85)
BONEM = mat('Bone', '#ece6d6', 0.6)
PLUME = mat('Plume', '#c0262d', 0.8)
OLIVE = mat('Olive', '#4b5236', 0.85)
METAL = mat('Metal', '#55585c', 0.4, 0.8)

# ---------------------------------------------------------------- repères
verts = [v.co.copy() for v in body.data.vertices]


def slab(z0, z1, xmax=0.06):
    vs = [c for c in verts if z0 <= c.z <= z1 and abs(c.x) <= xmax]
    return min(c.y for c in vs), max(c.y for c in vs)


def jn(name, i=0):
    return J[name][i].copy()


hip_z = jn('pelvis').z
K = hip_z / 0.93
waist_z = jn('spine_01').z - 0.005
shoulder_z = jn('upperarm_r').z
armpit_z = shoulder_z - 0.08
collar_z = jn('neck_01').z + 0.015
ankle = jn('foot_r')
chest_back, chest_front = slab(armpit_z - 0.08, armpit_z)
belly_back, belly_front = slab(waist_z + 0.02, waist_z + 0.08)
head_vs = [c for c in verts if c.z > L['chin'].z]
head_min = Vector((min(c.x for c in head_vs), min(c.y for c in head_vs), L['chin'].z - 0.01))
head_max = Vector((max(c.x for c in head_vs), max(c.y for c in head_vs), L['head_top']))
head_c = (head_min + head_max) / 2
head_r = (head_max - head_min) / 2
print('repères', dict(K=round(K, 3), waist=round(waist_z, 3), shoulder=round(shoulder_z, 3), chest=(round(chest_back, 3), round(chest_front, 3)),
                      head_c=tuple(round(x, 3) for x in head_c), head_r=tuple(round(x, 3) for x in head_r)))


# ---------------------------------------------------------------- coques moulées sur le corps (gilet, ceinture…)
def deform_weight(bm, v, names):
    dl = bm.verts.layers.deform.active
    return sum(v[dl].get(body.vertex_groups[n].index, 0.0) for n in names if n in body.vertex_groups)


ARMS = [f'{p}.{s}' for p in ('upper_arm', 'lower_arm', 'hand') for s in ('R', 'L')]


def shell(name, keep, offset, material, smooth_it=3, thick=0.0, ratio=None, smooth_edges=False):
    """Copie des faces du corps choisies par keep(face, bm), lissées, gonflées, épaissies : suit la peau à l'animation."""
    ob = body.copy()
    ob.data = body.data.copy()
    ob.name = ob.data.name = name
    scene.collection.objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f, bm)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    inner = [v for v in bm.verts if not v.is_boundary]
    edge = [v for v in bm.verts if v.is_boundary]
    for _ in range(smooth_it):
        bmesh.ops.smooth_vert(bm, verts=inner, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        if smooth_edges:
            bmesh.ops.smooth_vert(bm, verts=edge, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * offset
    for f in bm.faces:
        f.material_index = 0
        f.smooth = True
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.clear()
    ob.data.materials.append(material)
    bpy.context.view_layer.objects.active = ob
    if thick:
        m = ob.modifiers.new('solid', 'SOLIDIFY')
        m.thickness = thick
        m.offset = 1.0
        bpy.ops.object.modifier_apply(modifier=m.name)
    if ratio:
        m = ob.modifiers.new('dec', 'DECIMATE')
        m.ratio = ratio * (0.5 if LITE else 1.0)
        bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def fc(f):
    return f.calc_center_median()


def vest_keep(f, bm):
    c = fc(f)
    if REG[f.material_index] != 'shirt' or any(deform_weight(bm, v, ARMS) > 0.25 for v in f.verts):
        return False
    if c.z < waist_z + 0.005 or c.z > collar_z - 0.03:
        return False
    return c.z < armpit_z or abs(c.x) < 0.125 and abs(abs(c.x) - 0.075) < 0.05


def belt_keep(f, bm):
    c = fc(f)
    return waist_z - 0.04 < c.z < waist_z + 0.03 and abs(c.x) < 0.3 and not any(deform_weight(bm, v, ARMS) > 0.2 for v in f.verts)


def wrist_t(c):
    mh = 'r' if c.x > 0 else 'l'
    h0, e0 = J[f'hand_{mh}'][0], J[f'lowerarm_{mh}'][0]
    return (c - h0).dot((h0 - e0).normalized())


def cuff_keep(f, bm):
    c = fc(f)
    return REG[f.material_index] in ('gloves', 'shirt') and abs(c.x) > 0.25 and -0.075 < wrist_t(c) < -0.02


def boot_top_keep(f, bm):
    c = fc(f)
    return REG[f.material_index] == 'boots' and ankle.z + 0.1 < c.z < ankle.z + 0.17


def collar_keep(f, bm):
    c = fc(f)
    return REG[f.material_index] in ('shirt', 'skin') and collar_z - 0.045 < c.z < collar_z + 0.012 and abs(c.x) < 0.12


eye_z = (L['eyeR'].z + L['eyeL'].z) / 2


def bala_keep(f, bm):
    c = fc(f)
    if REG[f.material_index] != 'skin':
        return False
    return not (eye_z - 0.02 < c.z < eye_z + 0.017 and c.y > L['eyeR'].y - 0.035 and abs(c.x) < 0.075)


vest = shell('vest', vest_keep, 0.03, GEAR, smooth_it=8, thick=0.014, ratio=0.4, smooth_edges=True)
belt = shell('belt', belt_keep, 0.022, STRAP, smooth_it=4, thick=0.012, ratio=0.5, smooth_edges=True)
collar = shell('collar', collar_keep, 0.01, GEAR, smooth_it=4, thick=0.008, ratio=0.6, smooth_edges=True)
cuffs = shell('cuffs', cuff_keep, 0.011, GEAR, smooth_it=3, thick=0.006, ratio=0.6, smooth_edges=True)
boot_tops = shell('boottops', boot_top_keep, 0.012, BOOT, smooth_it=3, thick=0.008, ratio=0.6, smooth_edges=True)
bala = shell('balaclava', bala_keep, 0.005, BLACK, smooth_it=2, ratio=0.35)

vb = [vest.matrix_world @ Vector(c) for c in vest.bound_box]
vest_min = Vector((min(v.x for v in vb), min(v.y for v in vb), min(v.z for v in vb)))
vest_max = Vector((max(v.x for v in vb), max(v.y for v in vb), max(v.z for v in vb)))
vest_front = slab(waist_z + 0.05, armpit_z)[1] + 0.045
vest_back = chest_back - 0.045

# ---------------------------------------------------------------- maillage de jeu : simplification + cuisson
low = body.copy()
low.data = body.data.copy()
low.name = low.data.name = 'body'
scene.collection.objects.link(low)
bpy.context.view_layer.objects.active = low
dec = low.modifiers.new('dec', 'DECIMATE')
dec.ratio = BODY_RATIO
bpy.ops.object.modifier_apply(modifier=dec.name)
body.hide_render = True
albedo, normal = skin.bake(low, TEX, TEX // 2)
albedo.pack()
normal.pack()
game = skin.game_materials(albedo, normal)
for i, r in enumerate(REG):
    low.data.materials[i] = game[r]
bpy.data.objects.remove(body)
skin.strip_cornea(eyes, EYE_TEX)
eyes.data.materials.clear()
eyes.data.materials.append(skin.eye_material(EYE_TEX))
eyes.name = eyes.data.name = 'eyes'
if LITE:
    bpy.context.view_layer.objects.active = eyes
    dm = eyes.modifiers.new('dec', 'DECIMATE')
    dm.ratio = 0.4
    bpy.ops.object.modifier_apply(modifier=dm.name)

# ---------------------------------------------------------------- squelette du jeu ajusté aux articulations MakeHuman
arm_data = bpy.data.armatures.new('SoldierRig')
arm = bpy.data.objects.new('Soldier', arm_data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')


def vertical(name, z0, z1, y, parent):
    b = arm_data.edit_bones.new(name)
    b.head, b.tail, b.roll = Vector((0, y, z0)), Vector((0, y, z1)), 0
    if parent:
        b.parent = arm_data.edit_bones[parent]
    return b


pel = jn('pelvis')
vertical('hips', pel.z, jn('spine_01').z, pel.y, None)
vertical('spine', jn('spine_01').z, jn('spine_03').z, pel.y, 'hips')
vertical('chest', jn('spine_03').z, jn('neck_01').z, pel.y, 'spine')
vertical('neck', jn('neck_01').z, jn('head').z, jn('neck_01').y, 'chest')
vertical('head', jn('head').z, L['head_top'], jn('head').y, 'neck')
# Arme : aussi en avant que le permet l'allonge du bras gauche (main sur le garde-main).
arm_len = (jn('lowerarm_l') - jn('upperarm_l')).length + (jn('hand_l') - jn('lowerarm_l')).length
GUN = Vector((0.1, vest_front + 0.075, 1.28 * K))
while GUN.y > vest_front + 0.01:
    grip_l = GUN + Matrix.Rotation(math.radians(-14), 3, 'Z') @ Vector((0.0, 0.2, -0.045))
    if (grip_l - jn('upperarm_l')).length < 0.9 * arm_len:
        break
    GUN.y -= 0.005
g = arm_data.edit_bones.new('gun')
g.head, g.tail, g.roll = GUN, GUN + Vector((0, 0.15, 0)), 0
g.parent = arm_data.edit_bones['chest']
# v1.1 : os de la cape (accroché au dos), balancé par le jeu selon la vitesse.
knee_z = jn('calf_r').z
CAPE_P = [Vector((0, jn('neck_01').y - 0.07, shoulder_z + 0.05)),
          Vector((0, vest_back - 0.17, armpit_z + 0.04)),
          Vector((0, vest_back - 0.26, knee_z + 0.06))]
cb = arm_data.edit_bones.new('cape')
cb.head, cb.tail, cb.roll = CAPE_P[1], CAPE_P[1] + Vector((0, -0.02, -0.3)), 0
cb.parent = arm_data.edit_bones['chest']
for s, mh in (('R', 'r'), ('L', 'l')):
    chain = [
        (f'upper_arm.{s}', jn(f'upperarm_{mh}'), jn(f'lowerarm_{mh}'), 'chest'),
        (f'lower_arm.{s}', jn(f'lowerarm_{mh}'), jn(f'hand_{mh}'), f'upper_arm.{s}'),
        (f'hand.{s}', jn(f'hand_{mh}'), jn(f'middle_01_{mh}'), f'lower_arm.{s}'),
        (f'thigh.{s}', jn(f'thigh_{mh}'), jn(f'calf_{mh}'), 'hips'),
        (f'shin.{s}', jn(f'calf_{mh}'), jn(f'foot_{mh}'), f'thigh.{s}'),
        (f'foot.{s}', jn(f'foot_{mh}'), Vector((jn(f'ball_{mh}', 1).x, jn(f'ball_{mh}', 1).y, 0.03)), f'shin.{s}'),
    ]
    for name, h, t, parent in chain:
        b = arm_data.edit_bones.new(name)
        b.head, b.tail, b.roll = h, t, 0
        b.parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- équipement rigide
parts = []


def P(bone, ob):
    parts.append(weight(ob, bone))


def shoe(s):
    """Chaussure de combat : bloc arrondi (subdivision) avec semelle crantée."""
    mh = 'r' if s == 'R' else 'l'
    a = jn(f'foot_{mh}')
    toe = jn(f'ball_{mh}', 1)
    heel_y, toe_y = a.y - 0.07, toe.y + 0.035
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=2, use_grid_fill=True)
    for v in bm.verts:
        u = v.co.y + 0.5            # 0 talon → 1 pointe
        top = (a.z + 0.075) * (1 - u) + 0.085 * u
        top = max(top, 0.07) if u > 0.75 else top
        half_w = 0.052 + 0.008 * math.sin(u * math.pi * 0.9)
        v.co = Vector((a.x + v.co.x * 2 * half_w, heel_y + u * (toe_y - heel_y), 0.022 + (v.co.z + 0.5) * (top - 0.022)))
    me = bpy.data.meshes.new('shoe')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('shoe', me)
    scene.collection.objects.link(ob)
    me.materials.append(BOOT)
    m = ob.modifiers.new('sub', 'SUBSURF')
    m.levels = 1
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)
    for p in me.polygons:
        p.use_smooth = True
    P(f'foot.{s}', ob)
    P(f'foot.{s}', box('sole', SOLE, (0.118, toe_y - heel_y + 0.012, 0.026), (a.x, (heel_y + toe_y) / 2, 0.013), bevel=0.008))


for s, x, mh in (('R', 1, 'r'), ('L', -1, 'l')):
    shoe(s)
    knee = jn(f'calf_{mh}')
    th0, th1 = jn(f'thigh_{mh}'), knee
    P(f'shin.{s}', box('kneepad', GEAR, (0.105, 0.05, 0.12), (knee.x, knee.y + 0.085, knee.z + 0.01), rot=(-6, 0, 0), bevel=0.02))
    mid = th0.lerp(th1, 0.42)
    P(f'thigh.{s}', box('pocket', OLIVE, (0.035, 0.12, 0.14), (mid.x + 0.085 * x, mid.y, mid.z), bevel=0.012))
    if s == 'R':
        hol = th0.lerp(th1, 0.25)
        P('thigh.R', box('holster', GEAR, (0.045, 0.1, 0.17), (hol.x + 0.09, hol.y - 0.02, hol.z), bevel=0.015))
    sh = jn(f'upperarm_{mh}')
    P(f'upper_arm.{s}', sphere('shoulder', GEAR, 0.075, (sh.x + 0.01 * x, sh.y, sh.z + 0.01), scale=(1, 1.1, 0.7), sub=1, smooth=True))

pz = waist_z + 0.13
for i, px in enumerate((-0.11, 0, 0.11)):
    P('chest', box(f'pouch{i}', OLIVE, (0.095, 0.045, 0.12), (px, vest_front + 0.02, pz), bevel=0.014))
P('chest', box('radio', BLACK, (0.055, 0.04, 0.11), (-0.13, vest_front + 0.01, armpit_z + 0.01), bevel=0.01))
P('chest', cyl('antenna', BLACK, 0.005, 0.0035, 0.22, (-0.14, vest_front + 0.005, armpit_z + 0.16), seg=5, smooth=False))
P('chest', box('backpack', OLIVE, (0.28, 0.12, 0.32), (0, vest_back - 0.05, armpit_z - 0.08), bevel=0.04))
P('chest', box('bedroll', OLIVE, (0.3, 0.095, 0.09), (0, vest_back - 0.06, armpit_z + 0.12), bevel=0.04))
P('hips', box('buckle', METAL, (0.055, 0.015, 0.035), (0, belly_front + 0.035, waist_z - 0.012), bevel=0.004))
for i, px in enumerate((-0.15, 0.15)):
    P('hips', box(f'mag{i}', OLIVE, (0.07, 0.04, 0.09), (px, belly_front + 0.01, waist_z - 0.035), bevel=0.01))

gear = join(parts, 'gear')
body_parts = [low, eyes, vest, belt, collar, cuffs, boot_tops, gear]

# ---------------------------------------------------------------- accessoires de skin (un objet par élément)
# Modélisés autour d'une tête de référence (centre (0, 0.005, 1.66), rayons 0.105/0.113/0.123)
# puis ajustés à la vraie tête MakeHuman.
OLD_HEAD_C, OLD_HEAD_R = Vector((0, 0.005, 1.66)), Vector((0.105, 0.1134, 0.123))
HS = Vector((head_r.x / OLD_HEAD_R.x, head_r.y / OLD_HEAD_R.y, head_r.z / OLD_HEAD_R.z))
OLD_TORSO_C, OLD_TORSO_R = Vector((0, 0.005, 1.31)), Vector((0.21, 0.135, 0.15))
torso_c = Vector((0, (vest_front + vest_back) / 2, (waist_z + 0.02 + armpit_z) / 2))
torso_r = Vector(((vest_max.x - vest_min.x) / 2, (vest_front - vest_back) / 2, (armpit_z - waist_z) / 2))
TS = Vector((torso_r.x / OLD_TORSO_R.x, torso_r.y / OLD_TORSO_R.y, torso_r.z / OLD_TORSO_R.z))


def fit(ob, c_old, scale, c_new):
    M = Matrix.Translation(c_new) @ Matrix.Diagonal((*scale, 1)) @ Matrix.Translation(-c_old)
    ob.data.transform(M)
    return ob


acc = {}


def A(name, items, frame='head'):
    for bone, ob in items:
        weight(ob, bone)
        if frame == 'head':
            fit(ob, OLD_HEAD_C, HS, head_c)
        else:
            fit(ob, OLD_TORSO_C, TS, torso_c)
    acc[name] = join([o for _, o in items], f'acc_{name}')


# Casque et lunettes : dimensionnés directement sur la tête (le casque descend jusqu'au haut du front).
brow_z = eye_z + 0.026
helm_c = Vector((0, head_c.y - 0.012, brow_z - 0.002))
helm_r = Vector((head_r.x + 0.036, head_r.y + 0.03, L['head_top'] - helm_c.z + 0.036))
helm_top = helm_c.z + helm_r.z
def helmet_shell():
    """Casque de combat moderne : calotte qui descend sur la nuque et les tempes, ouverte au-dessus des yeux."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.5 or (v.co.z < 0.04 and v.co.y > 0.55)
                               or (v.co.z < -0.22 and v.co.y > 0.15)], context='VERTS')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(helm_c) @ Matrix.Diagonal((*helm_r, 1)), verts=bm.verts)
    me = bpy.data.meshes.new('helm')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('helm', me)
    scene.collection.objects.link(ob)
    me.materials.append(TEAMG)
    for p in me.polygons:
        p.use_smooth = True
    m = ob.modifiers.new('solid', 'SOLIDIFY')
    m.thickness = 0.012
    m.offset = -1.0
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


acc['helmet'] = join([weight(o, 'head') for o in (
    helmet_shell(),
    box('nvgmount', BLACK, (0.04, 0.025, 0.03), (0, helm_c.y + helm_r.y - 0.002, helm_c.z + 0.055), rot=(-30, 0, 0), bevel=0.006),
)], 'acc_helmet')
gz = helm_c.z + 0.04
gy = helm_c.y + helm_r.y * 0.95
acc['goggles'] = join([weight(o, 'head') for o in (
    cyl('gband', BLACK, 1.0, 1.0, 0.026, (helm_c.x, helm_c.y, gz), seg=28, scale=(helm_r.x * 0.985 + 0.004, helm_r.y * 0.97 + 0.004, 1)),
    cyl('lensL', LENS, 0.022, 0.022, 0.02, (-0.036, gy, gz), rot=(90, 0, 0), seg=14),
    cyl('lensR', LENS, 0.022, 0.022, 0.02, (0.036, gy, gz), rot=(90, 0, 0), seg=14),
)], 'acc_goggles')
acc['beret'] = join([weight(o, 'head') for o in (
    sphere('beret', TEAMD, 1.0, (0.012, head_c.y - 0.012, L['head_top'] - 0.03), scale=(head_r.x + 0.014, head_r.y + 0.008, 0.042), rot=(0, -10, 0), sub=3),
    box('badge', GOLD, (0.028, 0.008, 0.034), (-0.045, head_c.y + head_r.y - 0.012, L['head_top'] - 0.04), bevel=0.004),
)], 'acc_beret')
acc['plume'] = join([weight(o, 'head') for o in (
    box('plume', PLUME, (0.035, 0.17, 0.15), (0, helm_c.y - 0.05, helm_top + 0.075), rot=(-20, 0, 0), bevel=0.015),
    box('plumebase', GOLD, (0.04, 0.05, 0.03), (0, helm_c.y - 0.005, helm_top + 0.005), bevel=0.008),
)], 'acc_plume')
A('skull', [
    ('head', box('mask', BONEM, (0.2, 0.03, 0.17), (0, 0.128, 1.635), bevel=0.03)),
    ('head', box('sockL', BLACK, (0.05, 0.012, 0.04), (-0.045, 0.144, 1.67), bevel=0.01)),
    ('head', box('sockR', BLACK, (0.05, 0.012, 0.04), (0.045, 0.144, 1.67), bevel=0.01)),
    ('head', box('teeth', BLACK, (0.1, 0.012, 0.012), (0, 0.144, 1.59), bevel=0)),
])


def cape_cloth():
    """Cape en tissu : part des épaules, passe derrière le sac et s'évase jusqu'aux genoux.
    Le haut suit le buste, le bas suit l'os « cape » (qui se balance en jeu)."""
    rows, cols = 14, 8
    bm = bmesh.new()
    grid = []
    for i in range(rows + 1):
        t = i / rows
        if t < 0.15:
            k = t / 0.15
            p = CAPE_P[0].lerp(CAPE_P[1], k)
            w = 0.36 + 0.1 * k
        else:
            k = (t - 0.15) / 0.85
            p = CAPE_P[1].lerp(CAPE_P[2], k)
            w = 0.46 + 0.18 * k
        row = []
        for j in range(cols + 1):
            u = j / cols - 0.5
            # Le tissu s'enroule un peu autour du dos et forme des plis verticaux.
            y = p.y + (abs(u) * 2) ** 2 * 0.07 + 0.012 * math.cos(u * math.pi * 6) * min(1, t * 3)
            row.append(bm.verts.new((u * w, y, p.z)))
        grid.append(row)
    for i in range(rows):
        for j in range(cols):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    me = bpy.data.meshes.new('cape')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('cape', me)
    scene.collection.objects.link(ob)
    me.materials.append(TEAMD)
    for p in me.polygons:
        p.use_smooth = True
    m = ob.modifiers.new('solid', 'SOLIDIFY')
    m.thickness = 0.008
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)
    top, bottom = CAPE_P[0].z, CAPE_P[2].z
    gc, gk = ob.vertex_groups.new(name='chest'), ob.vertex_groups.new(name='cape')
    for v in me.vertices:
        t = (top - v.co.z) / (top - bottom)
        k = max(0.0, min(1.0, (t - 0.12) / 0.4))
        k = k * k * (3 - 2 * k)
        if k < 1:
            gc.add([v.index], 1 - k, 'REPLACE')
        if k > 0:
            gk.add([v.index], k, 'REPLACE')
    return ob


clasp = weight(box('clasp', GOLD, (0.4, 0.03, 0.04), (0, CAPE_P[0].y + 0.01, CAPE_P[0].z - 0.01), bevel=0.01), 'chest')
acc['cape'] = join([cape_cloth(), clasp], 'acc_cape')
A('epaulettes', [
    ('upper_arm.R', box('epR', GOLD, (0.15, 0.18, 0.05), (0.22, -0.005, 1.5), rot=(0, -12, 0), bevel=0.015)),
    ('upper_arm.L', box('epL', GOLD, (0.15, 0.18, 0.05), (-0.22, -0.005, 1.5), rot=(0, 12, 0), bevel=0.015)),
    ('upper_arm.R', box('fringeR', GOLD, (0.15, 0.17, 0.05), (0.27, -0.005, 1.46), rot=(0, -60, 0), bevel=0.005)),
    ('upper_arm.L', box('fringeL', GOLD, (0.15, 0.17, 0.05), (-0.27, -0.005, 1.46), rot=(0, 60, 0), bevel=0.005)),
], frame='torso')
A('royal', [
    ('chest', box('cuirass', GOLD, (0.45, 0.3, 0.34), (0, 0.01, 1.32), bevel=0.06)),
    ('chest', box('crest', GOLD, (0.08, 0.02, 0.12), (0, 0.165, 1.34), bevel=0.01)),
    ('spine', box('tasset', GOLD, (0.36, 0.23, 0.12), (0, 0.0, 1.12), bevel=0.03)),
], frame='torso')
# Cimier royal sur le casque (repère de la tête).
crest = weight(box('helmcrest', GOLD, (0.03, 0.22, 0.06), (0, helm_c.y - 0.01, helm_top + 0.012), bevel=0.01), 'head')
acc['royal'] = join([acc['royal'], crest], 'acc_royal')
bala.name = bala.data.name = 'acc_balaclava'
acc['balaclava'] = bala

for ob in [*body_parts, *acc.values()]:
    ob.parent = arm
    mod = ob.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm


# ---------------------------------------------------------------- douilles (empties attachés aux os)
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


socket('gun_socket', 'gun', GUN)
socket('head_socket', 'head', head_c)

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in [*body_parts, *acc.values()])
print('triangles (tout compris, accessoires inclus) :', tris, '| corps :', sum(len(p.vertices) - 2 for p in low.data.polygons))

# ---------------------------------------------------------------- animations (IK cuite en FK)
anim.bake_animations(arm, K)

# ---------------------------------------------------------------- export
out = out_path(os.path.join(os.getcwd(), 'soldier.glb'))
if os.environ.get('DZ_BLEND'):
    bpy.ops.wm.save_as_mainfile(filepath=os.environ['DZ_BLEND'])
bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', export_yup=True, export_apply=True,
    export_texcoords=True, export_normals=True, export_tangents=False,
    export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=86,
    export_skins=True, export_animations=True, export_animation_mode='ACTIONS',
    export_force_sampling=True, export_frame_step=1, export_optimize_animation_size=True,
    export_def_bones=False, export_extras=False, export_cameras=False, export_lights=False,
)
print('OK', out, flush=True)
# bpy (module pip) plante parfois en se déchargeant : on sort directement une fois le fichier écrit.
sys.stdout.flush()
os._exit(0)
