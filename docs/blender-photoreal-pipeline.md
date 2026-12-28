# Quadillar LiveView — Blender 4.x Photoreal Render & GLB Pipeline (v11.4.0)

Bridges Blender 4.x directly into ProjectLifecycleTimelapse.tsx's Hybrid Video-Synced Stage (lib/demo/cinemaVideoManifest.ts) using the exact same Entity IDs and coordinates as spatialClashRegistry.ts and campusGroundTruth.ts.

## 1. Generate the Editable 4-Tower Campus .blend File

    blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --save-blend docs/qct_hq_campus.blend

Open docs/qct_hq_campus.blend in Blender 4.x to drop in high-poly Caterpillar excavator, Liebherr crane, and rigged worker models into collections 01_Site_And_Excavation through 04_Deviation_Ghosts.

## 2. Batch-Render All 7 Photoreal MP4 Clips (Auto-Synced to timings.json)

    blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --render-all

Then set CINEMA_VIDEO_MANIFEST.enabled = true in lib/demo/cinemaVideoManifest.ts for instant 1080p photorealistic playback synced to Quadmax AI, RA Bill 06, and all 28 neural MP3s.

## 3. Or Export a Draco-Compressed .glb for Interactive WebGL/WebGPU

    blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --export-glb public/models/cinema/qct_hq_campus.glb
