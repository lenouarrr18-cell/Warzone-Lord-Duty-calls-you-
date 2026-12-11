# Outils partagés par les scripts Blender de Dekizone (géométrie low-poly, matériaux, export glTF).
# Utilisation : blender -b --factory-startup --python tools/blender/soldier.py -- sortie.glb
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler
import math
import sys


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def out_path(default):
    argv = sys.argv
    if '--' in argv and len(argv) > argv.index('--') + 1:
        return argv[argv.index('--') + 1]
    return default


_mats = {}


def mat(name, color, rough=0.7, metal=0.0, emit=None, emit_strength=1.0):
    """Matériau PBR simple (Principled BSDF), exporté tel quel en glTF."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    c = hex_rgb(color)
    bsdf.inputs['Base Color'].default_value = (*c, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = (*hex_rgb(emit), 1)
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    _mats[name] = m
    return m


def hex_rgb(h):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    # Blender travaille en linéaire.
    return tuple((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def _finish(bm, name, material, loc, rot, scale, smooth, bevel):
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges) + list(bm.verts), offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
    T = Matrix.Translation(Vector(loc)) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
    bmesh.ops.transform(bm, matrix=T, verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def box(name, material, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.012, smooth=False):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    return _finish(bm, name, material, loc, rot, (1, 1, 1), smooth, bevel)


def cyl(name, material, r1, r2, depth, loc=(0, 0, 0), rot=(0, 0, 0), seg=10, smooth=True, scale=(1, 1, 1)):
    """Cylindre (ou cône tronqué) le long de Z, centré."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=depth)
    return _finish(bm, name, material, loc, rot, scale, smooth, 0)


def cyl_between(name, material, r1, r2, p0, p1, seg=10):
    """Cylindre (cône tronqué) allant du point p0 (rayon r1) au point p1 (rayon r2)."""
    a, b = Vector(p0), Vector(p1)
    v = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=v.length)
    R = v.normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ R, verts=bm.verts)
    return _finish(bm, name, material, (0, 0, 0), (0, 0, 0), (1, 1, 1), True, 0)


def sphere(name, material, r, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), sub=2, smooth=True, half=False):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    if half:
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-4], context='VERTS')
        bmesh.ops.holes_fill(bm, edges=bm.edges, sides=0)
    return _finish(bm, name, material, loc, rot, scale, smooth, 0)


def join(objs, name):
    """Fusionne des objets en un seul maillage (les groupes de sommets et matériaux sont conservés)."""
    ctx = bpy.context
    for o in ctx.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    ctx.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = ctx.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def weight(ob, bone):
    """Peau rigide : tous les sommets suivent un seul os."""
    vg = ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
    return ob


def export_glb(path, animations=False):
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=False,
        export_normals=True,
        export_materials='EXPORT',
        export_skins=True,
        export_animations=animations,
        export_animation_mode='ACTIONS',
        export_force_sampling=True,
        export_frame_step=1,
        export_optimize_animation_size=True,
        export_def_bones=False,
        export_extras=False,
        export_cameras=False,
        export_lights=False,
    )
