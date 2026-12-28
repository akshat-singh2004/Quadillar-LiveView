"""
Quadillar LiveView — Blender 4.x Photorealistic QCT-HQ-01 Campus Generator & Batch Renderer
Run inside Blender 4.x:
  blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --save-blend docs/qct_hq_campus.blend
  blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --export-glb public/models/cinema/qct_hq_campus.glb
  blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --render-all
"""
import math
import os
import sys

try:
    import bpy
except ImportError:
    print("Run inside Blender 4.x: blender --background --python scripts/blender/build_quadillar_campus_scene.py")
    sys.exit(1)

TOWERS = [
    ("TOWER-N", 0.0, 17.5, 13.8, 12.2, 34.0),
    ("TOWER-W", -17.5, 0.0, 12.0, 12.8, 28.0),
    ("TOWER-E", 17.5, 0.0, 12.0, 12.8, 28.0),
    ("TOWER-S", 0.0, -17.5, 13.8, 12.2, 24.0),
]

CRANES = [
    ("CRANE-TC01", -16.0, 14.0, 42.0),
    ("CRANE-TC02", 16.5, -14.5, 38.0),
]

STAGES = [
    ("stage-01-excavation", 36, (-48.0, 46.0, 28.0), (-12.0, 8.0, -2.0)),
    ("stage-02-b1-waterstop", 35, (-16.0, -9.0, 3.2), (-10.5, 0.0, -4.1)),
    ("stage-03-4tower-pour", 31, (44.0, -42.0, 32.0), (0.0, 0.0, 12.0)),
    ("stage-04-dual-crane-wind", 27, (-52.0, 38.0, 38.0), (0.0, 0.0, 26.0)),
    ("stage-05-north-gate-scale", 32, (-46.0, 35.0, 9.5), (-32.8, 25.0, 2.0)),
    ("stage-06-floor5-xray", 40, (14.0, 34.0, 23.2), (0.4, 16.6, 19.7)),
    ("stage-07-campus-handover", 34, (48.0, -48.0, 34.0), (0.0, 0.0, 14.0)),
]


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def make_pbr_mat(name, base_color, roughness=0.5, metallic=0.0, transmission=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if emission and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(col, name, loc, dims, mat, rot_euler=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot_euler)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = dims
    if mat:
        obj.data.materials.append(mat)
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def setup_world_sky():
    world = bpy.data.worlds.new("QCT_Architectural_Sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "NISHITA"
    sky.sun_elevation = math.radians(32.0)
    sky.sun_rotation = math.radians(135.0)
    sky.air_density = 1.2
    sky.dust_density = 1.4
    bg.inputs["Strength"].default_value = 0.85
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def build_campus():
    clear_scene()
    setup_world_sky()

    col_site = get_or_create_collection("01_Site_And_Excavation")
    col_towers = get_or_create_collection("02_Four_Logo_Towers")
    col_plant = get_or_create_collection("03_Cranes_And_North_Gate")
    col_ghosts = get_or_create_collection("04_Deviation_Ghosts")

    mat_asphalt = make_pbr_mat("Mat_Asphalt", (0.09, 0.10, 0.12), roughness=0.88)
    mat_concrete = make_pbr_mat("Mat_BoardConcrete", (0.58, 0.61, 0.64), roughness=0.78)
    mat_glass = make_pbr_mat("Mat_CurtainGlass", (0.12, 0.26, 0.42), roughness=0.08, metallic=0.15, transmission=0.65)
    mat_crane = make_pbr_mat("Mat_CraneOchre", (0.76, 0.42, 0.03), roughness=0.38, metallic=0.55)
    mat_soil = make_pbr_mat("Mat_MurrumSoil", (0.32, 0.22, 0.15), roughness=0.95)
    mat_gasket = make_pbr_mat("Mat_RubberGasket", (0.06, 0.06, 0.07), roughness=0.55, emission=(0.85, 0.45, 0.02), emission_strength=0.6)
    mat_ghost = make_pbr_mat("Mat_AsDesignedGhost", (0.08, 0.82, 0.94), roughness=0.15, transmission=0.72, emission=(0.08, 0.82, 0.94), emission_strength=1.8)

    add_box(col_site, "GROUND-NORTH", (0.0, 93.0, -0.1), (240.0, 134.0, 0.2), mat_asphalt)
    add_box(col_site, "GROUND-SOUTH", (0.0, -93.0, -0.1), (240.0, 134.0, 0.2), mat_asphalt)
    add_box(col_site, "GROUND-WEST", (-93.5, 0.0, -0.1), (133.0, 52.0, 0.2), mat_asphalt)
    add_box(col_site, "GROUND-EAST", (93.5, 0.0, -0.1), (133.0, 52.0, 0.2), mat_asphalt)
    add_box(col_site, "PIT-FLOOR", (0.0, 0.0, -7.0), (54.4, 52.4, 0.4), mat_soil)
    slope = math.atan2(6.8, 16.0)
    add_box(col_site, "EARTHEN-RAMP", (-21.5, 18.2, -3.8), (5.8, math.hypot(16.0, 6.8), 0.9), mat_soil, rot_euler=(slope, 0.0, 0.0))

    for tid, cx, cy, w, d, h in TOWERS:
        add_box(col_towers, f"{tid}-CORE", (cx, cy, h * 0.5), (w * 0.48, d * 0.48, h), mat_concrete)
        add_box(col_towers, f"{tid}-GLASS", (cx, cy, h * 0.5), (w, d, h - 0.8), mat_glass)
        for fl in range(1, int(h // 3.8) + 1):
            add_box(col_towers, f"{tid}-SLAB-L{fl:02d}", (cx, cy, fl * 3.8), (w + 0.35, d + 0.35, 0.32), mat_concrete)

    for cid, cx, cy, h in CRANES:
        add_box(col_plant, f"{cid}-PILECAP", (cx, cy, -6.55), (4.6, 4.6, 1.0), mat_concrete)
        add_box(col_plant, f"{cid}-MAST", (cx, cy, (h - 6.5) * 0.5), (1.8, 1.8, h + 6.5), mat_crane)
        add_box(col_plant, f"{cid}-JIB", (cx + 10.0, cy, h), (34.0, 1.4, 1.8), mat_crane)

    add_box(col_plant, "GATE-WEIGHBRIDGE", (-33.0, 25.0, 0.14), (11.5, 4.8, 0.28), mat_concrete)
    add_box(col_plant, "GATE-CABIN", (-34.5, 20.6, 1.45), (3.2, 2.2, 2.9), mat_concrete)
    add_box(col_plant, "TRUCK-WB-0608", (-32.8, 25.0, 1.45), (10.4, 2.5, 2.4), mat_crane)

    add_box(col_ghosts, "DIORAMA-B1-DECK", (-10.5, -1.45, -5.18), (6.4, 5.4, 0.36), mat_concrete)
    add_box(col_ghosts, "DIORAMA-B1-SHIFTED-GASKET", (-9.92, -0.18, -3.82), (0.24, 0.62, 2.35), mat_gasket, rot_euler=(0.0, -0.18, 0.0))
    add_box(col_ghosts, "DIORAMA-B1-TARGET-GHOST", (-10.5, -0.02, -3.80), (0.34, 0.68, 2.42), mat_ghost)
    add_box(col_ghosts, "DIORAMA-L5-GIRDER-C3-GHOST", (0.15, 16.7, 20.0), (5.4, 0.92, 0.88), mat_ghost)

    cam_data = bpy.data.cameras.new("QCT_Director_Cam")
    cam_data.lens = 32.0
    cam_obj = bpy.data.objects.new("QCT_Director_Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    scene = bpy.context.scene
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.fps = 30
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    return cam_obj


def aim_camera(cam_obj, loc, target):
    from mathutils import Vector
    cam_obj.location = Vector(loc)
    direction = Vector(target) - Vector(loc)
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    cam_obj = build_campus()
    aim_camera(cam_obj, STAGES[0][2], STAGES[0][3])

    if "--save-blend" in argv:
        out_blend = os.path.abspath(argv[argv.index("--save-blend") + 1])
        os.makedirs(os.path.dirname(out_blend), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=out_blend)
        print(f"[BLENDER OK] Saved {out_blend}")

    if "--export-glb" in argv:
        out_glb = os.path.abspath(argv[argv.index("--export-glb") + 1])
        os.makedirs(os.path.dirname(out_glb), exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=out_glb, export_format="GLB", export_draco_mesh_compression_enable=True)
        print(f"[BLENDER OK] Exported Draco GLB -> {out_glb}")

    if "--render-all" in argv:
        scene = bpy.context.scene
        scene.render.image_settings.file_format = "FFMPEG"
        scene.render.ffmpeg.format = "MPEG4"
        scene.render.ffmpeg.codec = "H264"
        scene.render.ffmpeg.constant_rate_factor = "MEDIUM"
        out_dir = os.path.abspath("public/video/cinema")
        os.makedirs(out_dir, exist_ok=True)
        for slug, dur_sec, cam_pos, target in STAGES:
            aim_camera(cam_obj, cam_pos, target)
            scene.frame_start = 1
            scene.frame_end = max(30, int(dur_sec * 30))
            scene.render.filepath = os.path.join(out_dir, f"{slug}.mp4")
            bpy.ops.render.render(animation=True)
            print(f"[BLENDER RENDER OK] {slug}.mp4")


if __name__ == "__main__":
    main()
