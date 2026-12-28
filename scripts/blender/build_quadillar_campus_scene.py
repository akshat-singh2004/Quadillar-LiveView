"""
Quadillar LiveView — Blender 4.2 LTS / 5.3+ Animated 7-Stage QCT-HQ-01 Campus Generator & Renderer
Commands:
  1) Save animated .blend:
     blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --save-blend docs/qct_hq_campus.blend
  2) Fast local lookdev stills (720p, 16 samples, ~12s/still on CPU):
     blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --preview-stills
     blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --preview-stills --stage 1
  3) Export Draco GLB for Three.js:
     blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --export-glb public/models/cinema/qct_hq_campus.glb
  4) Batch-render all 7 animated MP4s (auto-uses OPTIX/CUDA/HIP GPU on Colab/workstation, or CPU fallback):
     blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --render-all --fps 24 --samples 32
"""
import math
import os
import sys

try:
    import bpy
except ImportError:
    print("Run inside Blender 4.2+ / 5.3+: blender --background --python scripts/blender/build_quadillar_campus_scene.py")
    sys.exit(1)

# Canonical 4-Tower Diamond Campus Coordinates (1:1 match with Three.js meters: Blender X=X, Y=-Z, Z=Y)
TOWERS = [
    ("TOWER-N", 0.0, 17.5, 13.8, 12.2, 8),
    ("TOWER-W", -17.5, 0.0, 12.0, 12.8, 7),
    ("TOWER-E", 17.5, 0.0, 12.0, 12.8, 7),
    ("TOWER-S", 0.0, -17.5, 13.8, 12.2, 6),
]

SKYBRIDGES = [
    ("SKYBRIDGE-NW", -10.5, 9.5, 18.6, math.radians(-45.0), 18.6),
    ("SKYBRIDGE-NE", 10.5, 9.5, 18.6, math.radians(45.0), 18.6),
    ("SKYBRIDGE-SW", -10.5, -9.5, 18.6, math.radians(45.0), 15.0),
    ("SKYBRIDGE-SE", 10.5, -9.5, 18.6, math.radians(-45.0), 15.0),
]

CRANES = [
    ("CRANE-TC01", -16.0, 14.0, 42.0),
    ("CRANE-TC02", 16.5, -14.5, 38.0),
]

# Exact 7 slugs matching lib/demo/cinemaVideoManifest.ts (slug, dur_sec, cam_start, cam_end, target)
STAGES = [
    ("stage-01-excavation", 36, (-46.0, 44.0, 26.0), (-34.0, 48.0, 20.0), (-8.0, 6.0, -3.0)),
    ("stage-02-b1-waterstop", 35, (-16.5, -9.5, 2.8), (-13.0, -7.2, 1.4), (-10.5, 0.2, -3.9)),
    ("stage-03-4tower-pour", 31, (48.0, -44.0, 30.0), (54.0, -28.0, 34.0), (0.0, 0.0, 13.0)),
    ("stage-04-dual-crane-wind", 27, (-52.0, 40.0, 36.0), (-42.0, 50.0, 38.0), (0.0, 0.0, 26.0)),
    ("stage-05-north-gate-scale", 32, (-46.0, 35.0, 8.5), (-40.5, 33.0, 6.8), (-32.8, 25.0, 2.0)),
    ("stage-06-floor5-xray", 40, (13.0, 35.0, 23.8), (6.5, 37.0, 22.5), (0.3, 17.0, 19.6)),
    ("stage-07-campus-handover", 34, (54.0, -52.0, 36.0), (62.0, -36.0, 38.0), (0.0, 0.0, 14.0)),
]


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def make_pbr_mat(name, base_color, roughness=0.5, metallic=0.0, transmission=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    if bpy.app.version < (5, 0, 0) and hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def link_only(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def add_box(col, name, loc, dims, mat, rot_euler=(0.0, 0.0, 0.0), parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot_euler)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = dims
    if mat:
        obj.data.materials.append(mat)
    link_only(obj, col)
    if parent:
        obj.parent = parent
    return obj


def add_cyl(col, name, loc, radius, depth, mat, rot_euler=(0.0, 0.0, 0.0), parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=radius, depth=depth, location=loc, rotation=rot_euler)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    link_only(obj, col)
    if parent:
        obj.parent = parent
    return obj


def add_ring(col, name, loc, major_r, minor_r, mat):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=40,
        minor_segments=10,
        location=loc,
    )
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    link_only(obj, col)
    return obj


def set_vis(obj, visible, frame=None):
    obj.hide_viewport = not visible
    obj.hide_render = not visible
    if frame is not None:
        obj.keyframe_insert(data_path="hide_viewport", frame=frame)
        obj.keyframe_insert(data_path="hide_render", frame=frame)


def setup_world_sky():
    world = bpy.data.worlds.new("QCT_Architectural_Sky")
    bpy.context.scene.world = world
    if bpy.app.version < (5, 0, 0) and hasattr(world, "use_nodes"):
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky_modes = {i.identifier for i in sky.bl_rna.properties["sky_type"].enum_items}
    for mode in ("MULTIPLE_SCATTERING", "SINGLE_SCATTERING", "NISHITA"):
        if mode in sky_modes:
            sky.sky_type = mode
            break
    if hasattr(sky, "sun_elevation"):
        sky.sun_elevation = math.radians(32.0)
    if hasattr(sky, "sun_rotation"):
        sky.sun_rotation = math.radians(135.0)
    if hasattr(sky, "air_density"):
        sky.air_density = 1.2
    if hasattr(sky, "dust_density"):
        sky.dust_density = 1.4
    bg.inputs["Strength"].default_value = 0.85
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def configure_cycles_engine(scene, samples=32, res_x=1920, res_y=1080, fps=24, force_cpu=False):
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.fps = fps

    # Fast architectural Cycles bounce budget (~5-6x faster than default 12 bounces, zero glare)
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 4
    scene.cycles.volume_bounces = 0
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False

    selected_backend = "CPU"
    if not force_cpu:
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            for bt in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
                try:
                    prefs.compute_device_type = bt
                    prefs.get_devices()
                    gpu_devs = [d for d in prefs.devices if d.type == bt]
                    if gpu_devs:
                        for d in prefs.devices:
                            d.use = d.type == bt
                        scene.cycles.device = "GPU"
                        selected_backend = f"{bt} ({gpu_devs[0].name})"
                        break
                except Exception:
                    continue
        except Exception:
            pass
    if selected_backend == "CPU":
        scene.cycles.device = "CPU"

    vt_items = [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items]
    scene.view_settings.view_transform = "AgX" if "AgX" in vt_items else "Filmic"
    scene.view_settings.exposure = -0.15
    return selected_backend


def build_campus():
    clear_scene()
    setup_world_sky()

    col_site = get_or_create_collection("01_Site_And_Excavation")
    col_towers = get_or_create_collection("02_Four_Logo_Towers")
    col_plant = get_or_create_collection("03_Cranes_And_North_Gate")
    col_ghosts = get_or_create_collection("04_Deviation_Ghosts")
    col_park = get_or_create_collection("05_Skybridges_And_Park")

    mats = {
        "asphalt": make_pbr_mat("Mat_Asphalt", (0.09, 0.10, 0.12), roughness=0.88),
        "concrete": make_pbr_mat("Mat_BoardConcrete", (0.56, 0.59, 0.63), roughness=0.86),
        "raft": make_pbr_mat("Mat_MatteRaftConcrete", (0.44, 0.47, 0.51), roughness=0.96),
        "glass": make_pbr_mat("Mat_CurtainGlass", (0.14, 0.28, 0.44), roughness=0.10, metallic=0.22, transmission=0.35),
        "glass_xray": make_pbr_mat("Mat_CurtainGlass_XRay", (0.16, 0.34, 0.52), roughness=0.15, alpha=0.18),
        "crane": make_pbr_mat("Mat_CraneOchre", (0.78, 0.44, 0.03), roughness=0.38, metallic=0.55),
        "steel": make_pbr_mat("Mat_DarkSteel", (0.16, 0.19, 0.23), roughness=0.45, metallic=0.72),
        "soil_top": make_pbr_mat("Mat_Topsoil", (0.35, 0.25, 0.17), roughness=0.96),
        "soil_clay": make_pbr_mat("Mat_ClaySoil", (0.29, 0.20, 0.14), roughness=0.96),
        "gasket": make_pbr_mat("Mat_RubberGasket", (0.06, 0.06, 0.07), roughness=0.55, emission=(0.85, 0.45, 0.02), emission_strength=0.45),
        "ghost": make_pbr_mat("Mat_AsDesignedGhost", (0.06, 0.82, 0.94), roughness=0.20, alpha=0.45, emission=(0.06, 0.82, 0.94), emission_strength=1.4),
        "alert_red": make_pbr_mat("Mat_AlertRed", (0.92, 0.14, 0.14), roughness=0.35, emission=(0.95, 0.12, 0.12), emission_strength=1.5),
        "alert_amber": make_pbr_mat("Mat_AlertAmber", (0.95, 0.58, 0.06), roughness=0.35, emission=(0.95, 0.58, 0.06), emission_strength=1.3),
        "alert_green": make_pbr_mat("Mat_CertifiedEmerald", (0.06, 0.72, 0.48), roughness=0.35, emission=(0.06, 0.78, 0.50), emission_strength=1.2),
        "lawn": make_pbr_mat("Mat_CampusLawn", (0.16, 0.42, 0.24), roughness=0.90),
        "water": make_pbr_mat("Mat_ReflectionPool", (0.08, 0.34, 0.48), roughness=0.05, metallic=0.18),
        "stone": make_pbr_mat("Mat_StoneWalkway", (0.76, 0.79, 0.83), roughness=0.78),
        "truck_cab": make_pbr_mat("Mat_TruckCab", (0.85, 0.87, 0.90), roughness=0.32, metallic=0.20),
    }

    refs = {"towers": [], "crane_jibs": [], "crane_objs": [], "wind_rings": [], "park_objs": [], "tunnels": [], "curing_nodes": []}

    # 1. Ground Apron Framing Open 54m x 52m Pit + Flush Earthen Ramp (-6.80m -> 0.00m)
    add_box(col_site, "GROUND-NORTH", (0.0, 93.0, -0.1), (240.0, 134.0, 0.2), mats["asphalt"])
    add_box(col_site, "GROUND-SOUTH", (0.0, -93.0, -0.1), (240.0, 134.0, 0.2), mats["asphalt"])
    add_box(col_site, "GROUND-WEST", (-93.5, 0.0, -0.1), (133.0, 52.0, 0.2), mats["asphalt"])
    add_box(col_site, "GROUND-EAST", (93.5, 0.0, -0.1), (133.0, 52.0, 0.2), mats["asphalt"])
    add_box(col_site, "PIT-FLOOR", (0.0, 0.0, -7.0), (54.4, 52.4, 0.4), mats["soil_clay"])
    refs["soil_strata"] = add_box(col_site, "SOIL-STRATA-FILL", (0.0, 0.0, -3.5), (52.0, 50.0, 6.2), mats["soil_top"])
    slope = math.atan2(6.8, 16.0)
    refs["ramp"] = add_box(col_site, "EARTHEN-RAMP", (-21.5, 18.2, -3.8), (5.8, math.hypot(16.0, 6.8), 0.9), mats["soil_clay"], rot_euler=(slope, 0.0, 0.0))
    refs["raft"] = add_box(col_site, "FOUNDATION-RAFT-MATTE", (0.0, 0.0, -6.55), (52.4, 50.4, 0.85), mats["raft"])
    refs["pit_lid"] = add_box(col_site, "PODIUM-DECK-CAP", (0.0, 0.0, -0.08), (54.2, 52.2, 0.16), mats["concrete"])

    # Underground B1 Concourse & 4 Radial Tunnels (-4.4m RL)
    refs["tunnels"].append(add_box(col_site, "B1-CENTRAL-HUB", (0.0, 0.0, -4.4), (13.0, 13.0, 3.6), mats["concrete"]))
    for tname, tx, ty, sx, sy in [
        ("B1-TUNNEL-W", -12.0, 0.0, 14.0, 5.4),
        ("B1-TUNNEL-E", 12.0, 0.0, 14.0, 5.4),
        ("B1-TUNNEL-N", 0.0, 12.0, 5.4, 14.0),
        ("B1-TUNNEL-S", 0.0, -12.0, 5.4, 14.0),
    ]:
        refs["tunnels"].append(add_box(col_site, tname, (tx, ty, -4.4), (sx, sy, 3.3), mats["concrete"]))

    # Excavator A (animated in pit & up ramp during Stage 1)
    ex_root = bpy.data.objects.new("EXCAVATOR-A", None)
    link_only(ex_root, col_plant)
    ex_root.location = (-12.5, 7.5, -6.4)
    add_box(col_plant, "EX-A-TRACKS", (0.0, 0.0, 0.45), (2.8, 3.8, 0.9), mats["steel"], parent=ex_root)
    add_box(col_plant, "EX-A-CAB", (0.0, -0.2, 1.55), (2.4, 2.8, 1.4), mats["crane"], parent=ex_root)
    add_box(col_plant, "EX-A-BOOM", (0.0, 2.1, 2.45), (0.55, 3.6, 0.65), mats["crane"], rot_euler=(math.radians(24), 0, 0), parent=ex_root)
    refs["excavator"] = ex_root

    # 2. Four Diamond Towers (per-floor slabs + curtain glass so Stage 3 rises floor-by-floor & Stage 6 X-rays Tower N!)
    for tid, cx, cy, w, d, floors in TOWERS:
        t_data = {"id": tid, "slabs": [], "glass": [], "core": None}
        full_h = floors * 3.8
        t_data["core"] = add_box(col_towers, f"{tid}-CORE", (cx, cy, full_h * 0.5), (w * 0.46, d * 0.46, full_h), mats["concrete"])
        for fl in range(1, floors + 1):
            z_slab = fl * 3.8
            slab = add_box(col_towers, f"{tid}-SLAB-L{fl:02d}", (cx, cy, z_slab), (w + 0.35, d + 0.35, 0.34), mats["concrete"])
            glass_mat = mats["glass"] if tid != "TOWER-N" else mats["glass"].copy()
            glass = add_box(col_towers, f"{tid}-GLASS-L{fl:02d}", (cx, cy, z_slab - 1.9), (w, d, 3.45), glass_mat)
            t_data["slabs"].append(slab)
            t_data["glass"].append(glass)
            if fl == 3:
                for ox, oy in ((-w * 0.38, -d * 0.38), (w * 0.38, -d * 0.38), (-w * 0.38, d * 0.38), (w * 0.38, d * 0.38)):
                    refs["curing_nodes"].append(add_cyl(col_ghosts, f"{tid}-CURING-{len(refs['curing_nodes'])+1:02d}", (cx + ox, cy + oy, z_slab + 0.4), 0.24, 0.8, mats["ghost"]))
        refs["towers"].append(t_data)

    # 3. Dual Grounded Tower Cranes (Pile Cap @ Z=-6.8m -> Mast -> Slewing Jib + Wind Exclusion Rings)
    for cid, cx, cy, h in CRANES:
        pcap = add_box(col_plant, f"{cid}-PILECAP", (cx, cy, -6.55), (4.6, 4.6, 1.0), mats["concrete"])
        mast = add_box(col_plant, f"{cid}-MAST", (cx, cy, (h - 6.5) * 0.5), (1.8, 1.8, h + 6.5), mats["crane"])
        jib_pivot = bpy.data.objects.new(f"{cid}-JIB-PIVOT", None)
        jib_pivot.location = (cx, cy, h)
        link_only(jib_pivot, col_plant)
        add_box(col_plant, f"{cid}-JIB", (10.0, 0.0, 0.0), (34.0, 1.4, 1.8), mats["crane"], parent=jib_pivot)
        add_box(col_plant, f"{cid}-COUNTERWEIGHT", (-9.5, 0.0, 0.2), (4.2, 2.2, 2.0), mats["steel"], parent=jib_pivot)
        ring = add_ring(col_ghosts, f"{cid}-WIND-RING", (cx, cy, h - 2.0), 17.5, 0.35, mats["alert_red"])
        refs["crane_objs"].extend([pcap, mast, jib_pivot])
        refs["crane_jibs"].append(jib_pivot)
        refs["wind_rings"].append(ring)

    # 4. North Gate Weighbridge + Relocated South Cabin + Fixed Barrier Post + Pivoting Arm + WB-0608 Truck
    refs["gate_objs"] = [
        add_box(col_plant, "GATE-WEIGHBRIDGE", (-33.0, 25.0, 0.14), (11.5, 4.8, 0.28), mats["steel"]),
        add_box(col_plant, "GATE-CABIN", (-34.5, 20.6, 1.45), (3.2, 2.2, 2.9), mats["concrete"]),
        add_box(col_plant, "GATE-BARRIER-POST", (-26.7, 22.6, 0.70), (0.52, 0.52, 1.4), mats["crane"]),
    ]
    barrier_pivot = bpy.data.objects.new("GATE-BARRIER-PIVOT", None)
    barrier_pivot.location = (-26.7, 22.6, 1.25)
    link_only(barrier_pivot, col_plant)
    add_box(col_plant, "GATE-BARRIER-ARM", (0.0, 2.5, 0.0), (0.18, 5.2, 0.18), mats["alert_red"], parent=barrier_pivot)
    refs["barrier_pivot"] = barrier_pivot
    refs["gate_objs"].append(barrier_pivot)

    wb_root = bpy.data.objects.new("TRUCK-WB-0608", None)
    wb_root.location = (-32.8, 25.0, 0.0)
    link_only(wb_root, col_plant)
    add_box(col_plant, "WB0608-TRAILER", (-0.8, 0.0, 1.25), (7.6, 2.4, 0.9), mats["steel"], parent=wb_root)
    add_box(col_plant, "WB0608-CAB", (3.8, 0.0, 1.75), (2.4, 2.3, 2.2), mats["truck_cab"], parent=wb_root)
    add_cyl(col_plant, "WB0608-REBAR", (-0.8, 0.0, 1.95), 0.45, 7.2, mats["crane"], rot_euler=(0.0, math.pi / 2, 0.0), parent=wb_root)
    refs["wb0608"] = wb_root

    # 5. Stage 2 & Stage 6 Deviation Dioramas with Translucent As-Designed Target Ghosts
    refs["b1_diorama"] = [
        add_box(col_ghosts, "DIORAMA-B1-DECK", (-10.5, -1.45, -5.18), (6.4, 5.4, 0.36), mats["concrete"]),
        add_box(col_ghosts, "DIORAMA-B1-WALL-W", (-11.85, 0.35, -3.80), (2.2, 1.2, 2.4), mats["concrete"]),
        add_box(col_ghosts, "DIORAMA-B1-WALL-E", (-9.15, 0.35, -3.80), (2.2, 1.2, 2.4), mats["concrete"]),
        add_box(col_ghosts, "DIORAMA-B1-SHIFTED-GASKET", (-9.92, 0.18, -3.82), (0.24, 0.62, 2.35), mats["gasket"], rot_euler=(0.0, -0.18, 0.0)),
        add_box(col_ghosts, "DIORAMA-B1-TARGET-GHOST", (-10.5, 0.02, -3.80), (0.34, 0.68, 2.42), mats["ghost"]),
    ]
    refs["l5_holds"] = [
        add_box(col_ghosts, "DIORAMA-L5-GIRDER-C3-GHOST", (0.15, 16.7, 19.8), (5.4, 0.92, 0.88), mats["alert_red"]),
        add_box(col_ghosts, "DIORAMA-L5-CORE-B2-HOLD", (-1.8, 17.5, 19.6), (2.2, 2.2, 3.2), mats["alert_amber"]),
    ]

    # 6. Stage 7 Skybridges & Central Reflection Park
    for bname, bx, by, blen, rot_z, bz in SKYBRIDGES:
        refs["park_objs"].append(add_box(col_park, f"{bname}-DECK", (bx, by, bz), (blen, 3.6, 0.42), mats["concrete"], rot_euler=(0.0, 0.0, rot_z)))
        refs["park_objs"].append(add_box(col_park, f"{bname}-GLASS", (bx, by, bz + 1.8), (blen, 3.3, 3.1), mats["glass"], rot_euler=(0.0, 0.0, rot_z)))
    refs["park_objs"].append(add_box(col_park, "PARK-LAWN", (0.0, 0.0, 0.08), (18.5, 18.5, 0.12), mats["lawn"], rot_euler=(0.0, 0.0, math.pi / 4)))
    refs["park_objs"].append(add_box(col_park, "PARK-WALK-NS", (0.0, 0.0, 0.14), (2.6, 26.0, 0.08), mats["stone"]))
    refs["park_objs"].append(add_box(col_park, "PARK-WALK-EW", (0.0, 0.0, 0.14), (26.0, 2.6, 0.08), mats["stone"]))
    refs["park_objs"].append(add_box(col_park, "PARK-REFLECTION-POOL", (0.0, 0.0, 0.17), (7.2, 7.2, 0.08), mats["water"], rot_euler=(0.0, 0.0, math.pi / 4)))

    cam_data = bpy.data.cameras.new("QCT_Director_Cam")
    cam_data.lens = 32.0
    cam_obj = bpy.data.objects.new("QCT_Director_Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj
    return cam_obj, refs, mats


def aim_camera(cam_obj, loc, target):
    from mathutils import Vector
    cam_obj.location = Vector(loc)
    direction = Vector(target) - Vector(loc)
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def configure_stage_animation(stage_idx, total_frames, cam_obj, refs, mats, cam_start, cam_end, target):
    # Reset animations on key dynamic objects
    for obj in [cam_obj, refs["soil_strata"], refs["excavator"], refs["raft"], refs["wb0608"], refs["barrier_pivot"], *refs["crane_jibs"]]:
        obj.animation_data_clear()

    # Camera smooth glide from start to end
    aim_camera(cam_obj, cam_start, target)
    cam_obj.keyframe_insert(data_path="location", frame=1)
    cam_obj.keyframe_insert(data_path="rotation_euler", frame=1)
    aim_camera(cam_obj, cam_end, target)
    cam_obj.keyframe_insert(data_path="location", frame=total_frames)
    cam_obj.keyframe_insert(data_path="rotation_euler", frame=total_frames)

    # Visibility presets per stage (1..7)
    set_vis(refs["soil_strata"], stage_idx == 1)
    set_vis(refs["ramp"], stage_idx == 1)
    set_vis(refs["excavator"], stage_idx == 1)
    set_vis(refs["raft"], stage_idx >= 2)
    set_vis(refs["pit_lid"], stage_idx >= 3)
    for o in refs["tunnels"]:
        set_vis(o, stage_idx in (2, 3))
    for o in refs["b1_diorama"]:
        set_vis(o, stage_idx == 2)
    for o in refs["curing_nodes"]:
        set_vis(o, stage_idx == 3)
    for o in refs["crane_objs"]:
        set_vis(o, 2 <= stage_idx <= 6)
    for o in refs["wind_rings"]:
        set_vis(o, stage_idx == 4)
    for o in refs["gate_objs"]:
        set_vis(o, stage_idx <= 6)
    set_vis(refs["wb0608"], stage_idx == 5)
    for o in refs["l5_holds"]:
        set_vis(o, stage_idx == 6)
    for o in refs["park_objs"]:
        set_vis(o, stage_idx == 7)

    # Tower floor visibility & X-ray state
    for td in refs["towers"]:
        is_n = td["id"] == "TOWER-N"
        set_vis(td["core"], stage_idx >= 3)
        for fl_i, (slab, glass) in enumerate(zip(td["slabs"], td["glass"]), start=1):
            slab.animation_data_clear()
            glass.animation_data_clear()
            if stage_idx <= 2:
                set_vis(slab, False)
                set_vis(glass, False)
            elif stage_idx == 3:
                appear_f = max(1, int(((fl_i - 1) / max(1, len(td["slabs"]))) * total_frames * 0.85) + 1)
                set_vis(slab, False, frame=max(1, appear_f - 1))
                set_vis(slab, True, frame=appear_f)
                set_vis(glass, False, frame=max(1, appear_f + 4))
                set_vis(glass, True, frame=min(total_frames, appear_f + 5))
            else:
                set_vis(slab, True)
                set_vis(glass, True)
                if is_n and stage_idx == 6 and 4 <= fl_i <= 6:
                    glass.data.materials[0] = mats["glass_xray"]
                else:
                    glass.data.materials[0] = mats["glass"]

    # Stage-specific physical keyframes
    if stage_idx == 1:
        refs["soil_strata"].scale = (52.0, 50.0, 6.2)
        refs["soil_strata"].location = (0.0, 0.0, -3.5)
        refs["soil_strata"].keyframe_insert("scale", frame=1)
        refs["soil_strata"].keyframe_insert("location", frame=1)
        refs["soil_strata"].scale = (52.0, 50.0, 0.2)
        refs["soil_strata"].location = (0.0, 0.0, -6.7)
        refs["soil_strata"].keyframe_insert("scale", frame=max(2, int(total_frames * 0.65)))
        refs["soil_strata"].keyframe_insert("location", frame=max(2, int(total_frames * 0.65)))

        ex = refs["excavator"]
        ex.location = (-12.5, 7.5, -6.4)
        ex.rotation_euler = (0.0, 0.0, 0.4)
        ex.keyframe_insert("location", frame=1)
        ex.keyframe_insert("rotation_euler", frame=1)
        ex.location = (-21.5, 10.2, -6.4)
        ex.rotation_euler = (math.atan2(6.8, 16.0), 0.0, 0.0)
        ex.keyframe_insert("location", frame=max(2, int(total_frames * 0.65)))
        ex.keyframe_insert("rotation_euler", frame=max(2, int(total_frames * 0.65)))
        ex.location = (-21.5, 26.2, 0.0)
        ex.rotation_euler = (0.0, 0.0, 0.0)
        ex.keyframe_insert("location", frame=total_frames)
        ex.keyframe_insert("rotation_euler", frame=total_frames)

    elif stage_idx == 3:
        for i, jib in enumerate(refs["crane_jibs"]):
            jib.rotation_euler = (0.0, 0.0, 0.2 * i)
            jib.keyframe_insert("rotation_euler", frame=1)
            jib.rotation_euler = (0.0, 0.0, 0.2 * i + math.radians(110.0))
            jib.keyframe_insert("rotation_euler", frame=total_frames)

    elif stage_idx == 4:
        for jib in refs["crane_jibs"]:
            jib.rotation_euler = (0.0, 0.0, math.radians(-35.0))
            jib.keyframe_insert("rotation_euler", frame=1)
            jib.rotation_euler = (0.0, 0.0, math.radians(-42.0))
            jib.keyframe_insert("rotation_euler", frame=total_frames)

    elif stage_idx == 5:
        # WB-0608 arrives onto scale, stops under LOCKED RED barrier, then reverses West rejected!
        wb = refs["wb0608"]
        refs["barrier_pivot"].rotation_euler = (0.0, 0.0, 0.0)
        wb.location = (-54.0, 25.0, 0.0)
        wb.keyframe_insert("location", frame=1)
        wb.location = (-32.8, 25.0, 0.0)
        wb.keyframe_insert("location", frame=max(2, int(total_frames * 0.24)))
        wb.location = (-32.8, 25.0, 0.0)
        wb.keyframe_insert("location", frame=max(3, int(total_frames * 0.78)))
        wb.location = (-54.0, 25.0, 0.0)
        wb.keyframe_insert("location", frame=total_frames)

    elif stage_idx == 6:
        # Floor 5 holds flip visually to certified emerald in final quarter
        refs["l5_holds"][0].data.materials[0] = mats["alert_red"]
        refs["l5_holds"][1].data.materials[0] = mats["alert_amber"]


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    cam_obj, refs, mats = build_campus()
    scene = bpy.context.scene

    fps = int(argv[argv.index("--fps") + 1]) if "--fps" in argv else 24
    samples = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else 32
    res_x = int(argv[argv.index("--width") + 1]) if "--width" in argv else 1920
    res_y = int(argv[argv.index("--height") + 1]) if "--height" in argv else 1080
    stage_only = int(argv[argv.index("--stage") + 1]) if "--stage" in argv else None
    max_frames = int(argv[argv.index("--max-frames") + 1]) if "--max-frames" in argv else None
    force_cpu = "--cpu" in argv

    backend = configure_cycles_engine(scene, samples=samples, res_x=res_x, res_y=res_y, fps=fps, force_cpu=force_cpu)
    configure_stage_animation(7, 240, cam_obj, refs, mats, STAGES[6][2], STAGES[6][3], STAGES[6][4])
    scene.frame_set(120)

    if "--save-blend" in argv:
        out_blend = os.path.abspath(argv[argv.index("--save-blend") + 1])
        os.makedirs(os.path.dirname(out_blend), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=out_blend)
        print(f"[BLENDER OK] Saved {out_blend} (backend={backend})")

    if "--export-glb" in argv:
        out_glb = os.path.abspath(argv[argv.index("--export-glb") + 1])
        os.makedirs(os.path.dirname(out_glb), exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=out_glb, export_format="GLB", export_draco_mesh_compression_enable=True)
        print(f"[BLENDER OK] Exported Draco GLB -> {out_glb}")

    if "--preview-stills" in argv:
        configure_cycles_engine(scene, samples=min(samples, 16), res_x=1280, res_y=720, fps=fps, force_cpu=force_cpu)
        if hasattr(scene.render.image_settings, "media_type"):
            scene.render.image_settings.media_type = "IMAGE"
        scene.render.image_settings.file_format = "PNG"
        out_dir = os.path.abspath("docs/blender-previews")
        os.makedirs(out_dir, exist_ok=True)
        for idx, (slug, dur_sec, cam_start, cam_end, target) in enumerate(STAGES, start=1):
            if stage_only is not None and idx != stage_only:
                continue
            configure_stage_animation(idx, 100, cam_obj, refs, mats, cam_start, cam_end, target)
            scene.frame_set(50)
            out_png = os.path.join(out_dir, f"{slug}.png")
            scene.render.filepath = out_png
            bpy.ops.render.render(write_still=True)
            print(f"[BLENDER STILL OK] {out_png} (backend={backend})")

    if "--render-all" in argv:
        configure_cycles_engine(scene, samples=samples, res_x=res_x, res_y=res_y, fps=fps, force_cpu=force_cpu)
        if hasattr(scene.render.image_settings, "media_type"):
            scene.render.image_settings.media_type = "VIDEO"
        scene.render.image_settings.file_format = "FFMPEG"
        scene.render.ffmpeg.format = "MPEG4"
        scene.render.ffmpeg.codec = "H264"
        scene.render.ffmpeg.audio_codec = "NONE"
        scene.render.ffmpeg.constant_rate_factor = "MEDIUM"
        scene.render.ffmpeg.ffmpeg_preset = "GOOD"

        out_dir = os.path.abspath("public/video/cinema")
        os.makedirs(out_dir, exist_ok=True)
        for idx, (slug, dur_sec, cam_start, cam_end, target) in enumerate(STAGES, start=1):
            if stage_only is not None and idx != stage_only:
                continue
            total_frames = max(24, int(dur_sec * fps))
            if max_frames is not None:
                total_frames = max(1, min(total_frames, max_frames))
            scene.frame_start = 1
            scene.frame_end = total_frames
            configure_stage_animation(idx, total_frames, cam_obj, refs, mats, cam_start, cam_end, target)
            scene.render.filepath = os.path.join(out_dir, f"{slug}.mp4")
            bpy.ops.render.render(animation=True)
            print(f"[BLENDER RENDER OK] {slug}.mp4 ({total_frames} frames @ {fps}fps, backend={backend})")


if __name__ == "__main__":
    main()
