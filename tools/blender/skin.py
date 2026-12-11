# Dekizone v1.0 — peau et tissus réalistes, cuits (bake Cycles) dans des textures pour le jeu.
# Les shaders procéduraux (teint, rougeurs, lèvres, sourcils, barbe de trois jours, cheveux ras, pores,
# plis du tissu, camouflage) sont évalués sur le maillage haute définition puis projetés sur le maillage
# allégé : texture de couleur (avec occlusion ambiante) + normal map. Les masques UV des lèvres, paupières
# et oreilles viennent de MPFB (CC0).
import os
import bpy
import numpy as np
from mathutils import Vector


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


class G:
    """Petit constructeur de graphes de nœuds."""

    def __init__(self, mat):
        mat.use_nodes = True
        self.t = mat.node_tree
        self.t.nodes.clear()
        self.n = self.t.nodes
        self.l = self.t.links

    def node(self, kind, **props):
        nd = self.n.new(kind)
        for k, v in props.items():
            setattr(nd, k, v)
        return nd

    def link(self, a, b):
        self.l.new(a, b)

    def val(self, sock, v):
        if isinstance(sock, (int, float, tuple)):
            return sock
        return sock

    def inp(self, nd, key, v):
        if hasattr(v, 'is_output'):
            self.link(v, nd.inputs[key])
        else:
            nd.inputs[key].default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        m = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.inp(m, 0, a)
        self.inp(m, 1, b)
        return m.outputs[0]

    def vmath(self, op, a, b=(0, 0, 0)):
        m = self.node('ShaderNodeVectorMath', operation=op)
        self.inp(m, 0, a)
        self.inp(m, 1, b)
        return m.outputs['Value'] if op in ('LENGTH', 'DOT_PRODUCT', 'DISTANCE') else m.outputs['Vector']

    def mix(self, a, b, fac, blend='MIX'):
        m = self.node('ShaderNodeMix', data_type='RGBA', blend_type=blend, clamp_result=True)
        self.inp(m, 'Factor', fac)
        self.inp(m, 6, a)
        self.inp(m, 7, b)
        return m.outputs[2]

    def smooth(self, x, lo, hi):
        m = self.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        self.inp(m, 'Value', x)
        m.inputs['From Min'].default_value = lo
        m.inputs['From Max'].default_value = hi
        return m.outputs[0]

    def pos(self):
        return self.node('ShaderNodeTexCoord').outputs['Object']

    def noise(self, scale, detail=2.0, rough=0.5, distortion=0.0, vec=None):
        nd = self.node('ShaderNodeTexNoise')
        nd.inputs['Scale'].default_value = scale
        nd.inputs['Detail'].default_value = detail
        nd.inputs['Roughness'].default_value = rough
        nd.inputs['Distortion'].default_value = distortion
        self.link(vec or self.pos(), nd.inputs['Vector'])
        return nd.outputs['Fac']

    def voronoi(self, scale, vec=None, feature='F1', out='Distance'):
        nd = self.node('ShaderNodeTexVoronoi', feature=feature)
        nd.inputs['Scale'].default_value = scale
        self.link(vec or self.pos(), nd.inputs['Vector'])
        return nd.outputs[out]

    def ellipsoid(self, center, radii, soft=0.35):
        """1 au centre, 0 hors de l'ellipsoïde (bord adouci)."""
        d = self.vmath('SUBTRACT', self.pos(), tuple(center))
        d = self.vmath('DIVIDE', d, tuple(radii))
        d = self.vmath('LENGTH', d)
        return self.math('SUBTRACT', 1.0, self.smooth(d, 1.0 - soft, 1.0))

    def image(self, path):
        nd = self.node('ShaderNodeTexImage')
        nd.image = bpy.data.images.load(path, check_existing=True)
        nd.image.colorspace_settings.name = 'Non-Color'
        uv = self.node('ShaderNodeUVMap', uv_map='UVMap')
        self.link(uv.outputs[0], nd.inputs['Vector'])
        return nd.outputs['Color']

    def bump(self, height, strength, distance, normal=None):
        b = self.node('ShaderNodeBump')
        b.inputs['Strength'].default_value = strength
        b.inputs['Distance'].default_value = distance
        self.inp(b, 'Height', height)
        if normal is not None:
            self.link(normal, b.inputs['Normal'])
        return b.outputs['Normal']

    def output(self, color, normal):
        """Émission = couleur (cuite telle quelle), normale du BSDF = relief (cuite en normal map)."""
        bsdf = self.node('ShaderNodeBsdfPrincipled')
        self.inp(bsdf, 'Base Color', color)
        self.inp(bsdf, 'Emission Color', color)
        bsdf.inputs['Emission Strength'].default_value = 1.0
        if normal is not None:
            self.link(normal, bsdf.inputs['Normal'])
        out = self.node('ShaderNodeOutputMaterial')
        self.link(bsdf.outputs[0], out.inputs['Surface'])


def skin_material(L, mask_dir):
    """L : repères anatomiques (centres des yeux, nez, bouche, tête…), en mètres, personnage tourné vers +Y."""
    m = bpy.data.materials.new('HiSkin')
    g = G(m)
    eyeR, eyeL, nose, mouth, chin = L['eyeR'], L['eyeL'], L['nose'], L['mouth'], L['chin']
    # Teint de base, marbrures légères et variations fines.
    base = srgb('#dcae90')
    warm = srgb('#cf9278')
    pale = srgb('#e4bea4')
    c = g.mix(base, warm, g.math('MULTIPLY', g.smooth(g.noise(28, 3, 0.55), 0.4, 0.7), 0.55))
    c = g.mix(c, pale, g.math('MULTIPLY', g.smooth(g.noise(140, 2, 0.6), 0.45, 0.75), 0.35))
    # Rougeurs : joues, nez, oreilles.
    red = srgb('#c97a68')
    cheeks = g.math('MAXIMUM',
                    g.ellipsoid((eyeR.x + 0.012, eyeR.y - 0.005, eyeR.z - 0.04), (0.035, 0.05, 0.03), 0.8),
                    g.ellipsoid((eyeL.x - 0.012, eyeL.y - 0.005, eyeL.z - 0.04), (0.035, 0.05, 0.03), 0.8))
    nose_m = g.ellipsoid((nose.x, nose.y - 0.005, nose.z + 0.004), (0.02, 0.03, 0.022), 0.8)
    ears = g.image(os.path.join(mask_dir, 'mpfb_ears.jpg'))
    redness = g.math('ADD', g.math('MULTIPLY', cheeks, 0.32), g.math('MULTIPLY', nose_m, 0.3))
    redness = g.math('ADD', redness, g.math('MULTIPLY', ears, 0.35), clamp=True)
    c = g.mix(c, red, redness)
    # Cernes discrets sous les yeux.
    under = g.math('MAXIMUM',
                   g.ellipsoid((eyeR.x, eyeR.y, eyeR.z - 0.016), (0.02, 0.03, 0.009), 0.9),
                   g.ellipsoid((eyeL.x, eyeL.y, eyeL.z - 0.016), (0.02, 0.03, 0.009), 0.9))
    c = g.mix(c, srgb('#a8806e'), g.math('MULTIPLY', under, 0.35))
    # Paupières un peu plus sombres, lèvres.
    lids = g.image(os.path.join(mask_dir, 'mpfb_eyelids.jpg'))
    c = g.mix(c, srgb('#b98a78'), g.math('MULTIPLY', lids, 0.5))
    lips = g.image(os.path.join(mask_dir, 'mpfb_lips.jpg'))
    c = g.mix(c, srgb('#a65e55'), g.math('MULTIPLY', lips, 0.85))
    # Barbe de trois jours : mâchoire, menton, moustache, favoris (sans les lèvres).
    beard = g.math('MAXIMUM',
                   g.ellipsoid((0, mouth.y - 0.035, (mouth.z + chin.z) / 2 - 0.004), (0.072, 0.075, 0.05), 0.5),
                   g.ellipsoid((0, mouth.y - 0.06, chin.z - 0.01), (0.055, 0.07, 0.035), 0.6))
    beard = g.math('MAXIMUM', beard, g.ellipsoid((0, mouth.y + 0.004, (mouth.z + nose.z) / 2), (0.035, 0.02, 0.011), 0.6))
    for e in (eyeR, eyeL):
        beard = g.math('MAXIMUM', beard, g.ellipsoid((e.x * 1.95, e.y - 0.09, e.z - 0.045), (0.02, 0.035, 0.05), 0.6))
    beard = g.math('MULTIPLY', beard, g.math('SUBTRACT', 1.0, g.math('MULTIPLY', lips, 1.3), clamp=True))
    dots = g.smooth(g.noise(1100, 1, 0.5), 0.42, 0.62)
    stub = g.math('MULTIPLY', beard, g.math('ADD', 0.4, g.math('MULTIPLY', dots, 0.5)))
    c = g.mix(c, srgb('#3b2c25'), stub)
    # Cheveux ras (groupe « scalp » de MakeHuman) avec lisière irrégulière.
    attr = g.node('ShaderNodeAttribute', attribute_name='hairmask', attribute_type='GEOMETRY')
    hair = g.smooth(g.math('ADD', attr.outputs['Fac'], g.math('MULTIPLY', g.noise(70, 3), 0.3)), 0.82, 1.08)
    hair = g.math('MULTIPLY', hair, g.math('ADD', 0.72, g.math('MULTIPLY', g.smooth(g.noise(1400, 1), 0.35, 0.65), 0.26)))
    c = g.mix(c, srgb('#241913'), hair)
    # Sourcils : poils orientés (bandes déformées) dans un ellipsoïde au-dessus de chaque œil.
    brows = None
    for e, sgn in ((eyeR, 1), (eyeL, -1)):
        b = g.ellipsoid((e.x + 0.007 * sgn, e.y - 0.01, e.z + 0.0235), (0.03, 0.05, 0.0085), 0.7)
        brows = b if brows is None else g.math('MAXIMUM', brows, b)
    wave = g.node('ShaderNodeTexWave', wave_type='BANDS', bands_direction='X')
    wave.inputs['Scale'].default_value = 140
    wave.inputs['Distortion'].default_value = 6
    g.link(g.pos(), wave.inputs['Vector'])
    strands = g.smooth(wave.outputs['Fac'], 0.25, 0.75)
    brows = g.math('MULTIPLY', brows, g.math('ADD', 0.78, g.math('MULTIPLY', strands, 0.2)))
    c = g.mix(c, srgb('#1e1510'), brows)
    # Relief : pores fins + micro-rides.
    pores = g.voronoi(950)
    n = g.bump(g.smooth(pores, 0.0, 0.5), 0.22, 0.0007)
    n = g.bump(g.noise(260, 3, 0.6), 0.08, 0.0006, n)
    n = g.bump(stub, 0.06, 0.0005, n)
    g.output(c, n)
    return m


def cloth_material(name, palette, wrinkle=0.5, camo=True, leather=False):
    m = bpy.data.materials.new(name)
    g = G(m)
    a, b, c3 = (srgb(x) for x in palette)
    if camo:
        n1 = g.noise(5.5, 3, 0.55, 0.4)
        n2 = g.noise(9, 3, 0.55, 0.4, vec=g.vmath('ADD', g.pos(), (3.1, 7.7, 1.3)))
        col = g.mix(a, b, g.smooth(n1, 0.5, 0.53))
        col = g.mix(col, c3, g.smooth(n2, 0.56, 0.59))
    else:
        col = g.mix(a, b, g.smooth(g.noise(40, 3, 0.6), 0.3, 0.7))
    grain = g.noise(600 if leather else 1400, 2, 0.6)
    col = g.mix(col, (0, 0, 0, 1), g.math('MULTIPLY', grain, 0.08))
    folds = g.noise(14, 2, 0.5, 2.5)
    n = g.bump(folds, wrinkle, 0.006)
    n = g.bump(grain, 0.12, 0.0004, n)
    g.output(col, n)
    return m


def hi_materials(L, mask_dir):
    return {
        'skin': skin_material(L, mask_dir),
        # Uniforme : camouflage en niveaux de gris clairs, teinté par la couleur d'équipe dans le jeu.
        'shirt': cloth_material('HiShirt', ('#f2f2f2', '#c4c4c4', '#9a9a9a'), 0.55),
        'pants': cloth_material('HiPants', ('#4a4d40', '#383b31', '#5b5848'), 0.5),
        'gloves': cloth_material('HiGloves', ('#232323', '#1a1a1a', '#2c2a28'), 0.15, camo=False, leather=True),
        'boots': cloth_material('HiBoots', ('#2b231d', '#1c1712', '#33291f'), 0.3, camo=False, leather=True),
    }


def bake(low, size, ao_size):
    """Cuit les shaders procéduraux de `low` : couleur (+ occlusion ambiante) et normal map. Renvoie deux images.
    Le relief fin (pores, grain, plis) vient du bump des shaders ; la forme vient du maillage lui-même."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.render.bake.use_selected_to_active = False
    sc.render.bake.margin = 6
    albedo = bpy.data.images.new('albedo', size, size, alpha=False)
    normal = bpy.data.images.new('normal', size, size, alpha=False)
    normal.colorspace_settings.name = 'Non-Color'
    ao = bpy.data.images.new('ao', ao_size, ao_size, alpha=False)
    ao.colorspace_settings.name = 'Non-Color'
    hidden = [o for o in sc.objects if o is not low and o.type == 'MESH' and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    targets = []
    for m in low.data.materials:
        nd = m.node_tree.nodes.new('ShaderNodeTexImage')
        m.node_tree.nodes.active = nd
        targets.append(nd)
    for o in sc.objects:
        o.select_set(False)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    for kind, img, samples, kw in (('EMIT', albedo, 1, {}), ('NORMAL', normal, 1, {'normal_space': 'TANGENT'}),
                                   ('AO', ao, 48, {})):
        for nd in targets:
            nd.image = img
        sc.cycles.samples = samples
        bpy.ops.object.bake(type=kind, **kw)
    for o in hidden:
        o.hide_render = False
    for m, nd in zip(low.data.materials, targets):
        m.node_tree.nodes.remove(nd)

    # Couleur × occlusion (adoucie) : numpy.
    a = np.array(albedo.pixels[:], dtype=np.float32).reshape(size, size, 4)
    o = np.array(ao.pixels[:], dtype=np.float32).reshape(ao_size, ao_size, 4)[..., 0]
    k = size // ao_size
    o = np.repeat(np.repeat(o, k, 0), k, 1)
    occ = 0.35 + 0.65 * np.clip(o, 0, 1) ** 0.8
    a[..., :3] *= occ[..., None]
    albedo.pixels[:] = a.ravel()
    return albedo, normal


def game_materials(albedo, normal):
    """Matériaux exportés : même atlas couleur + normal map, rugosité par matière.
    « Team » est recoloré par équipe dans le jeu (la texture claire est multipliée par la couleur)."""
    spec = {'skin': ('Skin', 0.52), 'shirt': ('Team', 0.86), 'pants': ('Pants', 0.88),
            'gloves': ('Gloves', 0.62), 'boots': ('Boots', 0.55)}
    out = {}
    for r, (name, rough) in spec.items():
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        t = m.node_tree
        bsdf = t.nodes.get('Principled BSDF')
        bsdf.inputs['Roughness'].default_value = rough
        tex = t.nodes.new('ShaderNodeTexImage')
        tex.image = albedo
        t.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
        nt = t.nodes.new('ShaderNodeTexImage')
        nt.image = normal
        nm = t.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 1.0
        t.links.new(nt.outputs['Color'], nm.inputs['Color'])
        t.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        out[r] = m
    return out


def eye_material(path):
    m = bpy.data.materials.new('Eye')
    m.use_nodes = True
    t = m.node_tree
    bsdf = t.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = 0.12
    tex = t.nodes.new('ShaderNodeTexImage')
    img = bpy.data.images.load(path, check_existing=True).copy()
    img.scale(256, 256)  # l'œil fait 2,5 cm à l'écran : inutile d'embarquer 1024²
    img.pack()
    tex.image = img
    t.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return m


def strip_cornea(eyes, path):
    """Les yeux MakeHuman ont une cornée transparente (alpha de la texture) : on la retire, le jeu les veut opaques."""
    import bmesh
    img = bpy.data.images.load(path, check_existing=True)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    bm = bmesh.new()
    bm.from_mesh(eyes.data)
    uv = bm.loops.layers.uv.active
    kill = []
    for f in bm.faces:
        a = 0.0
        for lp in f.loops:
            u, v = lp[uv].uv
            a += px[min(h - 1, max(0, int(v * h))), min(w - 1, max(0, int(u * w))), 3]
        if a / len(f.loops) < 0.5:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(eyes.data)
    bm.free()
