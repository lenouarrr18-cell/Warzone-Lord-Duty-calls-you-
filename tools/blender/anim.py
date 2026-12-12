# Dekizone — poses du soldat (IK) cuites en animations FK : strafe, idle, run, death, downed, crouch, slide, drive.
# Partagé par les générateurs de personnages. Le squelette attendu : hips, spine, chest, neck, head, gun,
# upper_arm/lower_arm/hand/thigh/shin/foot .R/.L (personnage tourné vers +Y, ~1,85 m).
# K met les positions à l'échelle de la morphologie (1 = bassin à 0,93 m).
import math
import bpy
from mathutils import Matrix, Vector, Euler


def bake_animations(arm, K=1.0):
    scene = bpy.context.scene
    scene.render.fps = 24
    arm_data = arm.data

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


    def anim_drive(t):
        """v1.2 : assis sur le quad, mains au guidon (repère du quad : selle à 0,86 m, guidon à 0,99 m)."""
        b = math.sin(t * 2 * math.pi)
        p = stance()
        p['hips'] = ((0, -0.2, 0.95 + 0.006 * b), (0, 0, 0))
        p['spine'] = (-14, 0, 0)
        p['chest'] = (-6 + b, 0, 0)
        p['neck'] = (6, 0, 0)
        p['head'] = (10, 0, 0)
        p['gun'] = ((0, -0.15, 0), (0, 0, 0), 0.001)
        p['hand.R'] = ('world', (0.3, 0.3, 1.0))
        p['hand.L'] = ('world', (-0.3, 0.3, 1.0))
        p['foot.L'] = (-0.26, 0.1, 0.46)
        p['foot.R'] = (0.26, 0.1, 0.46)
        p['poles'] = {'R': (0.9, -0.3, 0.9), 'L': (-0.9, -0.3, 0.9), 'kR': (0.35, 1.0, 1.2), 'kL': (-0.35, 1.0, 1.2)}
        return p


    ANIMS = [  # nom, images, fonction
        ('strafe', 16, anim_strafe),
        ('idle', 48, anim_idle),
        ('run', 16, anim_run),
        ('death', 24, anim_death),
        ('downed', 32, anim_downed),
        ('crouch', 48, anim_crouch),
        ('slide', 12, anim_slide),
        ('drive', 24, anim_drive),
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
        pb['hips'].matrix = Matrix.Translation(Vector(pos) * K) @ euler(rot).to_matrix().to_4x4() @ rest.to_3x3().to_4x4()
        for n in ('spine', 'chest', 'neck', 'head'):
            set_local_rot(n, p[n])
        loc, rot, sc = p['gun']
        pb['gun'].location = Vector(loc) * K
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
                tgt = Vector(h[1]) * K
            else:  # 'blend' : de la poignée vers un point libre
                tgt = g.lerp(Vector(h[1]) * K, h[2])
            ctl[f'tgt.hand.{s}'].location = tgt
            ctl[f'tgt.foot.{s}'].location = Vector(p[f'foot.{s}']) * K
        po = p['poles']
        ctl['pole.R'].location, ctl['pole.L'].location = Vector(po['R']) * K, Vector(po['L']) * K
        ctl['kpole.R'].location, ctl['kpole.L'].location = Vector(po['kR']) * K, Vector(po['kL']) * K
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
