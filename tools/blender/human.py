# Dekizone v1.0 — corps humain réaliste généré avec MakeHuman (extension MPFB2 pour Blender ≥ 4.2).
# Les données MakeHuman (maillage de base, cibles morphologiques, squelette, yeux) sont sous licence CC0.
# Ce module crée l'humain, plie les doigts (prise d'arme), retire la géométrie d'aide, le tourne vers +Y,
# découpe les zones de vêtements et renvoie les repères anatomiques utiles pour l'équipement et les animations.
import os
import math
import bpy
import bmesh
import addon_utils
from mathutils import Matrix, Vector, Euler

MPFB_MODULE = os.environ.get('MPFB_MODULE', 'bl_ext.user_default.mpfb')
MH_DATA = os.environ.get('MH_DATA', '')

# Silhouette : homme athlétique d'environ 1,83 m.
MACRO = dict(gender=1.0, age=0.5, muscle=0.7, weight=0.55, height=0.55, proportions=0.75)
RACE = dict(african=0.2, asian=0.15, caucasian=0.65)

# Os MPFB « game_engine » → os du soldat (le jeu anime hips/spine/chest/neck/head et les membres).
WEIGHT_MAP = {
    'pelvis': {'hips': 1.0},
    'spine_01': {'spine': 1.0},
    'spine_02': {'spine': 0.5, 'chest': 0.5},
    'spine_03': {'chest': 1.0},
    'neck_01': {'neck': 1.0},
    'head': {'head': 1.0},
}
for mh, me in (('r', 'R'), ('l', 'L')):
    WEIGHT_MAP.update({
        f'clavicle_{mh}': {'chest': 1.0},
        f'upperarm_{mh}': {f'upper_arm.{me}': 1.0},
        f'lowerarm_{mh}': {f'lower_arm.{me}': 1.0},
        f'hand_{mh}': {f'hand.{me}': 1.0},
        f'thigh_{mh}': {f'thigh.{me}': 1.0},
        f'calf_{mh}': {f'shin.{me}': 1.0},
        f'foot_{mh}': {f'foot.{me}': 1.0},
        f'ball_{mh}': {f'foot.{me}': 1.0},
    })
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        for i in (1, 2, 3):
            WEIGHT_MAP[f'{f}_0{i}_{mh}'] = {f'hand.{me}': 1.0}

# Zones (pour les vêtements) d'après l'os MPFB dominant de chaque sommet.
REGION_OF = {'head': 'skin', 'neck_01': 'skin', 'pelvis': 'pants'}
for mh in ('r', 'l'):
    REGION_OF.update({f'thigh_{mh}': 'pants', f'calf_{mh}': 'pants', f'foot_{mh}': 'boots', f'ball_{mh}': 'boots',
                      f'hand_{mh}': 'gloves', f'clavicle_{mh}': 'shirt', f'upperarm_{mh}': 'shirt', f'lowerarm_{mh}': 'shirt'})
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        for i in (1, 2, 3):
            REGION_OF[f'{f}_0{i}_{mh}'] = 'gloves'
for s in ('spine_01', 'spine_02', 'spine_03'):
    REGION_OF[s] = 'shirt'
REGIONS = ['skin', 'shirt', 'pants', 'gloves', 'boots']


def enable_mpfb():
    addon_utils.enable(MPFB_MODULE, default_set=True)
    import importlib
    return (importlib.import_module(MPFB_MODULE + '.services.humanservice').HumanService,
            importlib.import_module(MPFB_MODULE + '.services.targetservice').TargetService)


def _select_only(ob):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def _curl_fingers(rig):
    """Doigts refermés sur une poignée : on pose le squelette MPFB puis on fige la pose dans le maillage."""
    pb = rig.pose.bones
    for s in ('r', 'l'):
        for f, k in (('index', 0.8), ('middle', 1.0), ('ring', 1.05), ('pinky', 1.1)):
            for i, a in ((1, 42), (2, 62), (3, 40)):
                b = pb[f'{f}_0{i}_{s}']
                b.rotation_mode = 'XYZ'
                b.rotation_euler = Euler((math.radians(a * k), 0, 0))
        for i, a in ((2, 18), (3, 22)):
            b = pb[f'thumb_0{i}_{s}']
            b.rotation_mode = 'XYZ'
            b.rotation_euler = Euler((math.radians(a), 0, 0))
    bpy.context.view_layer.update()


def build_human():
    """Renvoie (corps, yeux, repères). Corps : un seul maillage pondéré sur les os du soldat, matériaux par zone."""
    HumanService, TargetService = enable_mpfb()
    macro = TargetService.get_default_macro_info_dict()
    macro.update(MACRO)
    macro['race'] = dict(RACE)
    body = HumanService.create_human(macro_detail_dict=macro, mask_helpers=False)
    eyes = HumanService.add_mhclo_asset(os.path.join(MH_DATA, 'eyes/high-poly/high-poly.mhclo'), body,
                                        asset_type='Eyes', subdiv_levels=0, material_type='MAKESKIN')
    rig = HumanService.add_builtin_rig(body, 'game_engine')

    # Figer les cibles morphologiques puis la pose des doigts.
    _select_only(body)
    if body.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    for m in list(body.modifiers):
        if m.type != 'ARMATURE':
            body.modifiers.remove(m)
    _curl_fingers(rig)
    bpy.ops.object.modifier_apply(modifier=body.modifiers[0].name)

    # Repères tirés du squelette (avant la rotation).
    R = Matrix.Rotation(math.pi, 4, 'Z')  # MakeHuman regarde vers -Y, le jeu attend +Y
    M = R @ rig.matrix_world
    J = {b.name: (M @ b.head_local, M @ b.tail_local) for b in rig.data.bones}

    for ob in (body, eyes):
        mw = ob.matrix_world.copy()
        ob.parent = None
        ob.data.transform(R @ mw)
        ob.matrix_world = Matrix.Identity(4)
    bpy.data.objects.remove(rig)

    # Retirer la géométrie d'aide (dents, cils, jupe, collants…) : on ne garde que le groupe « body ».
    bm = bmesh.new()
    bm.from_mesh(body.data)
    dl = bm.verts.layers.deform.active
    gi = body.vertex_groups['body'].index
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[dl].get(gi, 0.0) < 0.5], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()

    # Zone de chaque sommet : os MPFB dominant, puis coupes nettes (col, ceinture, poignets, tige des bottes).
    names = {g.index: g.name for g in body.vertex_groups}
    ankle_z = J['foot_r'][0].z
    waist_z = J['spine_01'][0].z - 0.005
    collar_z = J['neck_01'][0].z + 0.015
    wrist = {}
    for mh in ('r', 'l'):
        h0, e0 = J[f'hand_{mh}'][0], J[f'lowerarm_{mh}'][0]
        wrist[mh] = (h0, (h0 - e0).normalized())
    region = []
    for v in body.data.vertices:
        best, bw = None, 0
        for g in v.groups:
            n = names[g.group]
            if n in REGION_OF and g.weight > bw:
                best, bw = n, g.weight
        r = REGION_OF.get(best, 'shirt')
        co = v.co
        if r == 'skin' and co.z < collar_z:
            r = 'shirt'
        elif best and (best.startswith(('upperarm', 'lowerarm', 'hand')) or r == 'gloves'):
            h0, d = wrist['r' if co.x > 0 else 'l']
            r = 'gloves' if (co - h0).dot(d) > -0.03 else 'shirt'
        elif r in ('shirt', 'pants') and not (best or '').startswith(('upperarm', 'clavicle')):
            r = 'pants' if co.z < waist_z else 'shirt'
        if r in ('pants', 'boots'):
            r = 'boots' if co.z < ankle_z + 0.15 else 'pants'
        region.append(r)

    # Pondération vers les os du soldat.
    new = {}
    for v in body.data.vertices:
        acc = {}
        for g in v.groups:
            for tgt, k in WEIGHT_MAP.get(names[g.group], {}).items():
                acc[tgt] = acc.get(tgt, 0.0) + g.weight * k
        tot = sum(acc.values()) or 1.0
        new[v.index] = {k: w / tot for k, w in acc.items() if w / tot > 0.01}
    scalp = body.vertex_groups.get('scalp')
    scalp_w = {}
    if scalp:
        for v in body.data.vertices:
            for g in v.groups:
                if g.group == scalp.index:
                    scalp_w[v.index] = g.weight
    # Repères du visage.
    L = {}
    ev = [eyes.matrix_world @ v.co for v in eyes.data.vertices]
    L['eyeR'] = sum((v for v in ev if v.x > 0), Vector()) / max(1, len([v for v in ev if v.x > 0]))
    L['eyeL'] = sum((v for v in ev if v.x < 0), Vector()) / max(1, len([v for v in ev if v.x < 0]))
    lg = body.vertex_groups.get('lips')
    lv = [v.co for v in body.data.vertices if lg and any(g.group == lg.index and g.weight > 0.5 for g in v.groups)]
    L['mouth'] = sum(lv, Vector()) / len(lv)
    L['mouth'].y = max(v.y for v in lv)
    eye_z = (L['eyeR'].z + L['eyeL'].z) / 2
    mid = [v.co for v in body.data.vertices if abs(v.co.x) < 0.006 and L['mouth'].z < v.co.z < eye_z]
    L['nose'] = max(mid, key=lambda c: c.y).copy()
    low = [v.co for v in body.data.vertices if abs(v.co.x) < 0.006 and L['mouth'].z - 0.08 < v.co.z < L['mouth'].z - 0.02 and v.co.y > L['mouth'].y - 0.05]
    L['chin'] = max(low, key=lambda c: c.y - abs(c.z - (L['mouth'].z - 0.045)) * 0.3).copy()
    L['head_top'] = max(v.co.z for v in body.data.vertices)

    body.vertex_groups.clear()
    groups = {}
    for vi, ws in new.items():
        for bn, w in ws.items():
            if bn not in groups:
                groups[bn] = body.vertex_groups.new(name=bn)
            groups[bn].add([vi], w, 'REPLACE')
    hm = body.data.attributes.new('hairmask', 'FLOAT', 'POINT')
    for vi, w in scalp_w.items():
        hm.data[vi].value = w

    # Yeux : rigides sur la tête.
    eyes.vertex_groups.clear()
    eyes.vertex_groups.new(name='head').add(list(range(len(eyes.data.vertices))), 1.0, 'REPLACE')
    return body, eyes, J, region, L


def tailor(body, region, mats, J):
    """Vêtements : les zones couvertes sont lissées (plus de muscles visibles) puis gonflées le long des normales."""
    me = body.data
    me.materials.clear()
    for r in REGIONS:
        me.materials.append(mats[r])
    idx = {r: i for i, r in enumerate(REGIONS)}
    for p in me.polygons:
        votes = {}
        for vi in p.vertices:
            votes[region[vi]] = votes.get(region[vi], 0) + 1
        p.material_index = idx[max(votes, key=votes.get)]
        p.use_smooth = True

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    # Un sommet est « vêtu » s'il ne touche aucune face de peau.
    cloth = {}
    for v in bm.verts:
        rs = {REGIONS[f.material_index] for f in v.link_faces}
        if 'skin' not in rs and rs:
            cloth[v.index] = max(rs, key=lambda r: {'boots': 3, 'gloves': 2, 'pants': 1, 'shirt': 0}[r])
    SMOOTH = {'shirt': 6, 'pants': 6, 'boots': 6, 'gloves': 1}
    PUFF = {'shirt': 0.011, 'pants': 0.012, 'boots': 0.014, 'gloves': 0.0035}
    for r, it in SMOOTH.items():
        vs = [bm.verts[i] for i, rr in cloth.items() if rr == r]
        for _ in range(it):
            bmesh.ops.smooth_vert(bm, verts=vs, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for i, r in cloth.items():
        v = bm.verts[i]
        v.co += v.normal * PUFF[r]
    # Le pied (orteils) est remplacé par une chaussure modelée : on ne garde que la tige de la botte.
    cut = J['foot_r'][0].z + 0.03
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i, r in cloth.items() if r == 'boots' and bm.verts[i].co.z < cut], context='VERTS')
    bm.to_mesh(me)
    bm.free()
    return cloth
