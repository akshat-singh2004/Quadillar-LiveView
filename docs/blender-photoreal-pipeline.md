# Quadillar LiveView — Blender 4.2+ / 5.3+ Photoreal Render & Cloud GPU Pipeline

Bridges Blender directly into ProjectLifecycleTimelapse.tsx's Hybrid Video-Synced Stage (lib/demo/cinemaVideoManifest.ts) using the exact same Entity IDs and coordinates as spatialClashRegistry.ts and campusGroundTruth.ts.

## 1. Local Lookdev: Save Animated .blend & Render Fast 720p Stage Stills (~12s/still on CPU)

    blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --save-blend docs/qct_hq_campus.blend
    blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --preview-stills --stage 1

Check the PNG previews in docs/blender-previews/ before committing GPU time to full video clips.

## 2. Cloud GPU Batch Render (All 7 Animated 1080p MP4s in ~15-20 min on Free Colab T4 GPU)

1. Upload scripts/blender/Quadillar_Colab_Cycles_GPU_Render.ipynb to Google Colab.
2. Select Runtime -> Change runtime type -> T4 GPU and run all cells.
3. Extract quadillar_cinema_mp4s.zip into public/video/cinema/.
4. Set CINEMA_VIDEO_MANIFEST.enabled = true in lib/demo/cinemaVideoManifest.ts.

## 3. Optional: Export Draco-Compressed .glb for Interactive Three.js

    blender --background --python scripts/blender/build_quadillar_campus_scene.py -- --export-glb public/models/cinema/qct_hq_campus.glb
