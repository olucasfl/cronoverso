"""Converte os modelos brutos dos 4 herois da Arena em GLB leve.

Uso (precisa do modulo `bpy`, ex.: pip install bpy numpy pillow):
  python convert_heroes.py <pasta_dos_brutos> <pasta_saida> [heroi ...] [--preview]

Cada heroi: tira animacoes embutidas (a animacao da Arena e procedural),
liga as texturas PBR, reduz texturas para 1024, corrige a frente para +Z
(glTF) e exporta em GLB com WEBP. A escala final de 1,80 m e feita no
AssetPipeline.ts, em runtime, a partir da caixa da malha com pele.
"""
import sys, os, math
import bpy
from mathutils import Vector

TEX = 1024
args = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else sys.argv[1:]
PREVIEW = '--preview' in args
args = [a for a in args if a != '--preview']
SRC, OUT = args[0], args[1]
ONLY = args[2:]

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def import_any(path):
    if path.endswith('.fbx'):
        bpy.ops.import_scene.fbx(filepath=path, use_image_search=True)
    else:
        bpy.ops.import_scene.gltf(filepath=path)

def strip_anim():
    for o in bpy.data.objects:
        if o.animation_data:
            o.animation_data_clear()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

def load_img(path, srgb=True):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    if max(img.size) > TEX:
        img.scale(TEX, TEX)
    img.pack()
    return img

def make_mat(name, base=None, normal=None, rough=None, emis=None, alpha=False,
             metallic=0.0, roughness=0.6, emis_strength=1.0, tint=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    def tex(img, label):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; n.label = label
        return n
    if base:
        n = tex(base, 'base'); nt.links.new(n.outputs['Color'], bsdf.inputs['Base Color'])
        nt.nodes.active = n
        if alpha: nt.links.new(n.outputs['Alpha'], bsdf.inputs['Alpha']); m.blend_method = 'HASHED' if hasattr(m, 'blend_method') else None
    elif tint:
        bsdf.inputs['Base Color'].default_value = tint
    if normal:
        n = tex(normal, 'normal'); nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if rough:
        n = tex(rough, 'rough'); sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(n.outputs['Color'], sep.inputs['Color']); nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    if emis:
        n = tex(emis, 'emis')
        nt.links.new(n.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = emis_strength
    return m

def meshes(): return [o for o in bpy.data.objects if o.type == 'MESH']
def armature(): return next(o for o in bpy.data.objects if o.type == 'ARMATURE')

def delete_obj(o): bpy.data.objects.remove(o, do_unlink=True)

def fix_facing(front_bone, ref_bone):
    """Gira o conjunto em torno de Z para a frente (dedo do pe) ficar em -Y do Blender (= +Z no glTF)."""
    arm = armature()
    bpy.context.view_layer.update()
    mw = arm.matrix_world
    f = mw @ arm.data.bones[front_bone].head_local
    r = mw @ arm.data.bones[ref_bone].head_local
    d = Vector((f.x - r.x, f.y - r.y, 0))
    if d.length < 1e-6: return
    ang = math.atan2(d.y, d.x)             # angulo atual do vetor frontal
    target = -math.pi / 2                  # -Y
    rot = target - ang
    if abs(rot) < 1e-3: return
    root = arm
    while root.parent: root = root.parent
    root.rotation_mode = 'XYZ'
    # rotacao em torno de Z do mundo, aplicada ao topo da hierarquia
    from mathutils import Matrix
    R = Matrix.Rotation(rot, 4, 'Z')
    root.matrix_world = R @ root.matrix_world
    bpy.context.view_layer.update()

def decimate_keep_skin(obj, target_tris):
    me = obj.data; me.calc_loop_triangles(); cur = len(me.loop_triangles)
    if cur <= target_tris: return
    arm_mod = next((m for m in obj.modifiers if m.type == 'ARMATURE'), None)
    arm_obj = arm_mod.object if arm_mod else None
    if arm_mod: obj.modifiers.remove(arm_mod)
    d = obj.modifiers.new('dec', 'DECIMATE'); d.ratio = target_tris / cur
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=d.name)
    if arm_obj:
        nm = obj.modifiers.new('Armature', 'ARMATURE'); nm.object = arm_obj

def drop_faces_by_slots(obj, slots):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    import bmesh
    bm = bmesh.from_edit_mesh(obj.data)
    kill = [f for f in bm.faces if f.material_index in slots]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.update_edit_mesh(obj.data)
    bpy.ops.object.mode_set(mode='OBJECT')

def tris():
    t = 0
    for o in meshes():
        o.data.calc_loop_triangles(); t += len(o.data.loop_triangles)
    return t

def export(name):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_animations=False,
                              export_skins=True, export_yup=True, export_image_format='WEBP',
                              export_image_quality=80, export_apply=False)
    print('EXPORT', name, os.path.getsize(path) // 1024, 'KB', 'tris', tris())

def render(name):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
    sc.display.shading.show_backface_culling = False
    sc.render.resolution_x = 500; sc.render.resolution_y = 800
    sc.render.film_transparent = False
    w = bpy.data.worlds.new('w'); w.color = (0.12, 0.13, 0.17); sc.world = w
    pts = []
    for o in meshes():
        pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    c = (mn + mx) / 2; h = mx.z - mn.z
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = h * 1.12
    os.makedirs(os.path.join(OUT, 'preview'), exist_ok=True)
    for tag, dirv in (('front', Vector((0, -1, 0))), ('side', Vector((1, 0, 0))), ('back', Vector((0, 1, 0)))):
        cam.location = c + dirv * (h * 3)
        cam.rotation_euler = (-dirv).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, 'preview', f'{name}_{tag}.png')
        bpy.ops.render.render(write_still=True)

def ex(p): return os.path.join(SRC, p)

def armadura():
    reset(); import_any(ex('iron/iron.fbx')); strip_anim()
    t = lambda n, s=True: load_img(ex('iron/tex/' + n), s)
    body = make_mat('armor_body', t('T_M_MED_HighTower_Tomato_Body_D.tga.png'), t('T_M_MED_HighTower_Tomato_Body_N.tga.png', False),
                    emis=t('T_M_MED_HighTower_Tomato_Body_E.tga.png'), metallic=0.55, roughness=0.42, emis_strength=2.0)
    face = make_mat('armor_face', t('T_M_MED_HighTower_Tomato_FaceAcc_D.tga.png'), t('T_M_MED_HighTower_Tomato_FaceAcc_N.tga.png', False),
                    emis=t('T_M_MED_HighTower_Tomato_FaceAcc_E.tga.png'), metallic=0.55, roughness=0.42, emis_strength=2.0)
    casual = make_mat('casual_dbg', tint=(1, 0, 1, 1))
    m = meshes()[0]
    names = [s.material.name if s.material else None for s in m.material_slots]
    print('IRON slots', names)
    for i, s in enumerate(m.material_slots):
        n = names[i] or ''
        s.material = face if 'FaceAcc' in n else (casual if 'Casual' in n else body)
    return 'armadura', ('hand_l', 'foot_l') and ('ball_l', 'foot_l')

def tecelao():
    reset(); import_any(ex('miles/scene.gltf')); strip_anim()
    for o in meshes():
        if o.name.startswith('Icosphere'): delete_obj(o)
    return 'tecelao', ('toes_01.l_437_57', 'foot.l_438_58')

def bastiao():
    reset(); import_any(ex('cap/cap.fbx')); strip_anim()
    t = lambda n, s=True: load_img(ex('cap/tex/' + n), s)
    mat = make_mat('cap_suit', t('Capitan_America_finaledit_diffuse.tga.png'), t('Capitan_America_finaledit_normal_map.tga.png', False),
                   t('Capitan_America_finaledit_roughness.tga.png', False), metallic=0.05, roughness=0.6)
    for m in meshes():
        m.data.materials.clear(); m.data.materials.append(mat)
        decimate_keep_skin(m, 15000)
    return 'bastiao', ('mixamorig:LeftToeBase', 'mixamorig:LeftFoot')

def estrondo():
    reset(); import_any(ex('thor/thor.fbx')); strip_anim()
    t = lambda n, s=True: load_img(ex('thor/tex/' + n), s)
    m = meshes()[0]
    for s in m.material_slots:
        n = s.material.name if s.material else ''
        if 'CAPE' in n: s.material = make_mat('thor_cape', t('Seq_NPC_Thor_CAPE_C.png'), roughness=0.8)
        elif 'FACE' in n: s.material = make_mat('thor_face', t('Seq_NPC_Thor_FACE_C.png'), roughness=0.55)
        elif 'HAIR' in n: s.material = make_mat('thor_hair', t('Seq_NPC_Thor_FACE_C.png'), roughness=0.5, tint=(0.62, 0.45, 0.2, 1))
        else: s.material = make_mat('thor_body', t('Seq_NPC_Thor_C.png'), metallic=0.25, roughness=0.5)
    for o in meshes():
        if any(sl.material and sl.material.name == 'thor_body' for sl in o.material_slots):
            split_hammer(o); break
    return 'estrondo', ('Bip001-L-Toe0', 'Bip001-L-Foot')

def split_hammer(obj, groups=('Bone010', 'Bone012')):
    """O Thor vem com o martelo colado na malha do corpo, pesado nos ossos soltos Bone010/Bone012.
    Separa esses vertices como objeto proprio 'Mjolnir' (sem pele), com a origem no meio do cabo."""
    import bmesh
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(obj.data)
    dl = bm.verts.layers.deform.active
    idx = {obj.vertex_groups[g].index for g in groups if g in obj.vertex_groups}
    bpy.ops.mesh.select_all(action='DESELECT')
    n = 0
    for v in bm.verts:
        d = v[dl]
        if d and max(d.items(), key=lambda kv: kv[1])[0] in idx:
            v.select = True; n += 1
    bm.select_flush(True)
    bmesh.update_edit_mesh(obj.data)
    print('HAMMER verts selected', n)
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    ham = next((o for o in meshes() if o != obj and o.select_get()), None)
    if not ham: print('HAMMER NOT FOUND'); return
    ham.name = 'Mjolnir'
    for vg in list(ham.vertex_groups): ham.vertex_groups.remove(vg)
    for m in list(ham.modifiers): ham.modifiers.remove(m)
    ham.parent = None
    pts = [ham.matrix_world @ Vector(c) for c in ham.bound_box]
    cx = sum(p.x for p in pts) / 8; cy = sum(p.y for p in pts) / 8
    zmin = min(p.z for p in pts); zmax = max(p.z for p in pts)
    bpy.context.scene.cursor.location = (cx, cy, zmin + (zmax - zmin) * 0.42)
    bpy.ops.object.select_all(action='DESELECT'); ham.select_set(True)
    bpy.context.view_layer.objects.active = ham
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    print('HAMMER size', tuple(round(x, 3) for x in ham.dimensions), 'tris', len(ham.data.polygons))

def escudo():
    """Escudo do Bastiao como no proprio GLB (no 'ShieldMesh'): disco de 0,76 m, face (domo) para +Z."""
    reset()
    bpy.ops.wm.obj_import(filepath=ex('shield/source/Escudo_capitán_América.obj'))
    o = meshes()[0]; o.name = 'ShieldMesh'
    d = max(o.dimensions.x, o.dimensions.y)
    o.scale = (0.76 / d,) * 3
    o.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    t = lambda n, srgb=True: load_img(ex('shield/textures/escudo_initialShadingGroup_' + n + '.png'), srgb)
    m = make_mat('shield', t('BaseColor'), None, t('Roughness', False), metallic=0.85, roughness=0.35)
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = t('Metallic', False)
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(n.outputs['Color'], sep.inputs['Color']); nt.links.new(sep.outputs['Red'], b.inputs['Metallic'])
    o.data.materials.clear(); o.data.materials.append(m)
    return None, None

HEROES = {'escudo': escudo, 'armadura': armadura, 'tecelao': tecelao, 'bastiao': bastiao, 'estrondo': estrondo}
for key, fn in HEROES.items():
    if ONLY and key not in ONLY: continue
    name, bones = fn()
    if name is None:
        export(key); continue
    try:
        fix_facing(*bones)
    except Exception as e:
        print('FACING SKIPPED', key, e)
    if PREVIEW: render(name)
    export(name)
