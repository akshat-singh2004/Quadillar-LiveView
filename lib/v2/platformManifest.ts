/**
 * Single client-safe source of truth for Quadillar LiveView's version,
 * live capability rails, verified releases, active roadmap, and honest
 * engineering boundaries. Consumed by /api/v2/readiness, Sidebar, /sandbox,
 * /deck, /changelog, /manual, and verified in CI by check-manifest-sync.mjs.
 */

export const PLATFORM_VERSION = "12.3.0";

export const PLATFORM_METRICS = {
  iotStreamCount: 13,
  ciGateCount: 68,
  phaseChecksCount: 543,
  offlineSurvivalHours: 168,
  maxBimPayloadMb: 2048,
  connectedPushLatency: "1–3s connected push",
  reconciliationLagNote: "Eliminates 3–14 day manual spreadsheet reconciliation lag",
} as const;

export interface OperationalTruthItem {
  id: string;
  label: string;
  reality: string;
  boundary: string;
}

/**
 * Honest engineering boundaries displayed publicly so clients, engineers,
 * and investors know both what the software proves and where physical/human limits stay enforced.
 */
export const OPERATIONAL_TRUTHS: OperationalTruthItem[] = [
  {
    id: "event_driven_push",
    label: "Event-Driven Live Push (1–3s Connected)",
    reality:
      "Open War Room and Console dashboards receive zero-PII Realtime invalidation pulses within 1–3 seconds of a committed API event, backed by atomic O(1) Postgres ledger appends.",
    boundary:
      "No software bypasses basement RF physics: dead zones queue locally in IndexedDB for up to 168 hours and sync deterministically once signal returns.",
  },
  {
    id: "activity_vs_completion",
    label: "Choke-Point Signal Fusion (Activity ≠ Completion)",
    reality:
      "Material hoist counters, power clamps, weighbridges, batching PLCs, and Hindi/Hinglish voice notes detect site activity and route a single targeted question when signals disagree.",
    boundary:
      "Sensor activity alone never unlocks structural payments. Licensed SEOR verification and physical NABL cube/core tests remain hard-locked before payout release.",
  },
  {
    id: "human_maker_checker",
    label: "Deterministic Interlocks + Maker-Checker Control",
    reality:
      "CPWD Clause 42, IS 1200 e-MB, IS 875 crane wind lockouts, and SHA-256 hash chains run deterministically with selective downstream CPM re-planning across affected subcontracts.",
    boundary:
      "Quadillar enforces math, role separation, and compensating reversal audit trails—it never replaces licensed engineers or alters signed RA Bills retroactively.",
  },
  {
    id: "hardware_light_pilots",
    label: "Hardware-Light Choke Points First",
    reality:
      "Day-1 adoption starts with existing Excel BOQ/RA Bills, WhatsApp/voice notes, and choke-point sensors (weighbridge, batching PLC, hoist/power clamps) without requiring BIM or fragile cameras.",
    boundary:
      "Concrete strength testing still follows physical 7/28-day curing clocks (maturity wires provide early advisory estimates only); fixed cameras are deferred unless specifically commissioned.",
  },
];

export interface ManifestRail {
  id: string;
  label: string;
  status: "LIVE" | "STANDBY" | "SANDBOX" | "FALLBACK";
  detail: string;
}

export const RECENT_CORE_RAILS: ManifestRail[] = [
  {
    id: "v123_trilevel_ergonomics_sw_hardening_and_zip_core",
    label: "Tri-Level Overhaul: Shared ZIP Core, Strict SW Route Integrity, Role-Adaptive Chrome & Quadmax Demo Launcher",
    status: "LIVE",
    detail:
      "L1 unified CRC32/ZIP packaging in lib/v2/zipCore.ts; L2 hardened public/sw.js (v45) to eliminate cross-route /site/dpr hydration hijacks (React #418), enabled sandbox-only 6-role perspective preview (?role=), tightened 3D-to-video sync lock to 0.12s, and upgraded cinema voices; L3 shipped role-adaptive MobileFieldDock, 44px 3-slot mobile header, active-section Sidebar accordion, RA Bill escrow progress bar, non-overlapping 3D gate controls, and 1-click Quadmax AI demo preview (68 CI gates / 543 checks).",
  },
  {
    id: "v122_playwright_headless_e2e_field_to_erp_suite",
    label: "Playwright Headless Chromium E2E Verification Suite (Field-to-3D-to-ERP & PROD Auth Wall)",
    status: "LIVE",
    detail:
      "Shipped tests/e2e/v12-field-to-erp.spec.ts, remote-safe playwright.config.ts, and cross-platform scripts/e2e/run-v12-e2e.mjs (npm run e2e:v12) verifying zero uncaught pageerror exceptions across /quality/ncr (?globalId= prefill, VoiceToNcrCaptureBar, .BCFZIP), /quality/scan-vs-bim (LiDAR/3DCP QOS), /finance/ra-bills (TallyPrime Port-9000), /site/digital-twin, and PROD fail-closed /login redirects + 401 API parity (67 CI gates / 533 checks).",
  },
  {
    id: "v121_bcf_revit_navisworks_3surface_export_and_node24_parity",
    label: "3-Surface BCF 3.0 (.bcfzip) Revit/Navisworks Exporter & Node 24.x PROD/DEMO Runtime Parity",
    status: "LIVE",
    detail:
      "Shipped lib/v2/bcfExportClient.ts wired to fail-closed /api/v2/bcf-export across /quality/ncr, RealIfcProductionViewer (/site/digital-twin), and QosDualModeAuditPanel (/quality/scan-vs-bim) so open NCR, Voice-to-NCR, IDS 1.0, and Drone LiDAR/3DCP holds export as SHA-256-sealed .bcfzip archives ready for Revit and Navisworks; pinned package.json engines.node=24.x for PROD/DEMO runtime parity (66 CI gates / 523 checks).",
  },
  {
    id: "v120_hinglish_voice_to_ncr_and_live_3d_ncr_hydration",
    label: "v12.0.0 Hinglish Voice-to-NCR Intake (Sarvam Saaras V4) & Live 3D IFC NCR Lien Hydration",
    status: "LIVE",
    detail:
      "Shipped fail-closed /api/v2/voice-to-ncr & VoiceToNcrCaptureBar on /quality/ncr connecting live mic audio, uploaded field voice clips, and Hinglish text through Sarvam Saaras V4 + groundTranscriptToBim (negation-safe extraction, SHA-256 voice digest, and [IFC:GlobalId] tagging) directly into NCR drafting; fixed RealIfcProductionViewer open-NCR hydration via res.records & activeProject.projectId so Voice/QOS holds highlight live in 3D (65 CI gates / 513 checks).",
  },
  {
    id: "v119_qos_dual_mode_workbench_and_ifc_direct_s3_ledger_seal",
    label: "Dual-Mode LiDAR/3DCP QOS Frequency Workbench & 1-Click Production .IFC Direct-to-S3 Ledger Archival",
    status: "LIVE",
    detail:
      "Mounted components/quality/QosDualModeAuditPanel.tsx on /quality/scan-vs-bim wired to /api/v2/qos-audit for real Drone LiDAR (IS 456 Table 20) and 3DCP Slic3r CSV audits, contractor/zone/defect repeat-offender frequency matrices, 1-click Raise NCR (?globalId=) deep-links, and QuadMax escalation; wired uploadLargeBimDirectToS3 into RealIfcProductionViewer for chunked S3 upload with live URN and ledgerEntryId provenance receipts (64 CI gates / 503 checks).",
  },
  {
    id: "v118_qos_lidar_3dcp_defect_frequency_and_3d_ncr_closed_loop",
    label: "Dual-Mode Drone LiDAR & 3DCP Slic3r QOS Defect Frequency Engine + Closed-Loop 3D IFC GlobalId <-> NCR Lien Sync",
    status: "LIVE",
    detail:
      "Built lib/v2/qosDefectFrequencyEngine.ts & /api/v2/qos-audit evaluating IS 456 Table 20 Drone LiDAR deviations and 3DCP Slic3r nozzle-drift/cold-joint tolerances with contractor/zone/defect recurrence frequency tracking and >=3 repeat-offender escalation; closed the 3D loop by auto-prefilling /quality/ncr from clicked IFC GlobalIds and highlighting active open NCR GlobalIds directly inside RealIfcProductionViewer (63 CI gates / 493 checks).",
  },
  {
    id: "v117_bidirectional_tallyprime_port9000_bridge_and_ifc_opfs_cache",
    label: "Bi-Directional TallyPrime Port-9000 XML Bridge, On-Prem Workstation Relay & Browser OPFS .IFC Persistence",
    status: "LIVE",
    detail:
      "Built lib/v2/tallyPrimeConnector.ts, /api/v2/tally-sync, scripts/edge/tally-prime-bridge.mjs (verified via live HTTP loopback dry-run), and TallyPrimeSyncPanel on /finance/ra-bills for Dr===Cr parity checks, Tally Ledger Master pulls, and direct Port-9000 voucher posting; added lib/bim/ifcOpfsCache.ts (OPFS + IndexedDB fallback up to 150 MB) and GlobalId -> /quality/ncr deep-linking inside RealIfcProductionViewer (62 CI gates / 483 checks).",
  },
  {
    id: "v116_real_ifc_wasm_twin_and_5pillar_flagship_cockpit",
    label: "Real Production .IFC WASM 3D Digital Twin, Always-On QuadMax Command Rail, Sensor-Cluster Sentinel & 3D Leader-Stem Parity",
    status: "LIVE",
    detail:
      "Built lib/bim/realIfcThreeLoader.ts & components/bim/RealIfcProductionViewer.tsx using single-threaded /wasm/web-ifc.wasm for zero-ghost production .ifc streaming, WebCrypto SHA-256 attestation, GlobalId picking, and live buildingSMART IDS 1.0 hold highlighting; unified the always-on Antigravity QuadMax rail (Chat | Signals + SENSOR_CLUSTER stream + launch auto-briefing settings), 60fps MasterplanScrollFrame, Dark/Light glass /projects & Universal OS shell, 2-line 3D leader-stem pins, and /sandbox/workspace 4-tower parity (61 CI gates / 473 checks).",
  },
  {
    id: "v115_stage2_clean_joint_matte_raft_bloom_fix_and_container_query_microscreen_hud",
    label: "Stage 2 Non-Swallowing Joint Strip, Matte Post-Exit Foundation Raft, Bloom Glare Fix & Container-Query Micro-Screen HUD",
    status: "LIVE",
    detail:
      "Eliminated the expanding 5.5m Stage 2 cube swallowing the Site Engineer (shrunk b1JointMesh to a 0.42m groove strip at z=-0.35 and grounded b1HaloGroup 2.9m clear), added matte raftConcreteMat (roughness 0.96, zero emissive) delayed until rawT>=0.148 after excavators clear the ramp, raised UnrealBloomPass threshold to 1.18 so daylight concrete never emits glow, grounded Stage 3 pourStream to active highestBuiltY, and rebuilt ProjectLifecycleTimelapse HUD using CSS Container Queries (128px micro-screen to 4K) with a centered 3D-viewport Play/Pause button, equal 5-column mobile dock, and collision-proof Top Safe-Zone flex bar (60 CI gates / 463 checks).",
  },
  {
    id: "v114_spatial_clash_registry_ackermann_kinematics_real_gate_and_blender_pipeline",
    label: "One-Go ID Spatial Clash Auditor, Ackermann Vehicle Kinematics, Zero-Moonwalk Crew, Real Gate Logic & Blender 4.x Pipeline",
    status: "LIVE",
    detail:
      "Built lib/bim/cinema/spatialClashRegistry.ts & lib/bim/cinema/vehicleKinematics.ts assigning Class + Individual IDs to every static and dynamic site entity with one-command npm run audit:clashes auditing static clashes, dynamic crossovers, vehicle drift, worker moonwalk, and North Gate logic across 121 frames; relocated weighbridge cabin clear of outbound lane, detached fixed barrier post from rotating boom arm, locked barrier closed during WB-0608 rejected reversal, added tangent-aligned S-curves & rolling wheels, and shipped scripts/blender/build_quadillar_campus_scene.py for Blender 4.x photoreal rendering (59 CI gates / 453 checks).",
  },
  {
    id: "v113_canonical_4tower_campus_truth_and_minute_demo_to_3d_parity",
    label: "Canonical QCT-HQ-01 4-Tower Campus Ground-Truth & Minute-Level Demo-to-3D Parity",
    status: "LIVE",
    detail:
      "Created lib/sandbox/campusGroundTruth.ts and synchronized referenceProject.ts, serverEngines.ts, cinemaTimelineData.ts, /sandbox/workspace, and all inner spatial pages (/site/qr-anchors, /site/vr-walkthrough, /site/360-tour, /site/gis, /site/digital-twin) to 100% minute-level parity with the 7-stage 4-Tower Diamond Campus walkthrough (Towers N/W/E/S, West B1 Link Tunnel 18mm waterstop, 16 ASTM C1074 curing wires at 54.2C, Dual Cranes TC-01 & TC-02 at 16.4 m/s, WB-HQ-2026-0608 -560kg/-₹72,800, Tower N Floor 5 Girder C-3 380x140mm & Core B-2 37.56 MPa, ₹3.42 Cr RA Bill 06), enforced permanently by Phase 44 CI parity gate (58 CI gates / 443 checks).",
  },
  {
    id: "v112_unified_site_physics_100frame_audit_and_hybrid_video_stage",
    label: "Unified Site Physics Engine, 100-Frame Zero-Float Audit & Hybrid D5/Enscape Video-Synced Cinema Stage",
    status: "LIVE",
    detail:
      "Built lib/bim/cinema/sitePhysicsEngine.ts as the single source of truth for pit bounds, flush earthen haul ramp top-face geometry, proven uphill YXZ pitch, pit-safe North concrete apron vehicle lanes, grounded Site Engineer decks & 9.81 m/s^2 gravity welding sparks; verified via a 100-frame automated CI physics gate and mounted a non-breaking Hybrid Video-Synced Cinema Layer (lib/demo/cinemaVideoManifest.ts + docs/cinema-d5-render-shotlist.md) inside ProjectLifecycleTimelapse.tsx (57 CI gates / 433 checks).",
  },
  {
    id: "v111_grounded_cranes_workers_6_trades_and_deviation_ghost_macro_zooms",
    label: "Grounded Crane Pile Caps, Zero-Float Crew, 6 Real-World Trades & Blinking Dotted Deviation Ghosts",
    status: "LIVE",
    detail:
      "Anchored TC-01 & TC-02 with deep -6.8m reinforced concrete pile caps and steel sub-masts, physics-grounded every worker via resolveGroundY, fixed uphill +0.42 excavator ramp climb & shoring gap, upgraded workers into 6 active real-world trades (welders with flickering blue-white arcs & sparks, screed/vibrator crew, rebar fixers, carpenters, Total Station surveyor with laser, material carriers), built lib/bim/cinema/deviationDioramas.ts with blinking dotted wireframe + translucent As-Designed ghosts for Stage 2 B1 rubber gasket, Stage 5 missing 560kg steel & Stage 6 Floor 5 Girder C-3/Core B-2 with macro zoom-ins, and fixed every HUD/Drone POV overlap (56 CI gates / 423 checks).",
  },
  {
    id: "v110_gtao_pbr_atlas_site_details_zero_cull_and_reload_proof_cinema",
    label: "Real-Time GTAO + Bloom Post-FX, 1024px Multi-Channel PBR Atlas, Site Props, Zero-Cull Crew & Reload-Proof Engine",
    status: "LIVE",
    detail:
      "Eliminated origin-box frustum culling across all InstancedMeshes (fixing missing workers and reload breaks permanently), hardened mount/resize/context recovery, added Three.js GTAOPass + UnrealBloomPass EffectComposer on desktop, built lib/bim/cinema/pbrTextureAtlas.ts (1024px interior-lit glass, board-formed concrete, asphalt, ribbed hoarding) and lib/bim/cinema/siteRealismDetails.ts (portacabin office, Jersey barriers, rebar racks, pallets, floodlights, boulevard street lamps), and rebuilt the inspection drone with spinning rotors and smooth damped flight (55 CI gates / 413 checks).",
  },
  {
    id: "v109_aces_pbr_realism_equal_crew_scale_ramp_physics_and_live_ra_bill_quadmax",
    label: "ACES Filmic PBR Realism, 1:1 Crew Scale, True Ramp Physics, Visible Drone Cuts & Quadmax Live RA Bill",
    status: "LIVE",
    detail:
      "Matched Site Engineer and worker scale 1:1 (1.0x), fixed uphill YXZ sloped ramp climb for excavators, synced 24 trade workers directly onto rising floor decks, fixed drone visibility with approach/full-screen-POV/bank-away beats, added ACES Filmic tone mapping + sky dome + concrete/soil bump maps, toned down highlighters, and upgraded Quadmax AI with a Live RA Bill 06 commercial ledger sheet (54 CI gates / 403 checks).",
  },
  {
    id: "v108_open_pit_cutout_fullscreen_drone_pov_and_engineer_workflow",
    label: "True Ground Pit Cutout, Full-Screen Drone POV Cuts, Point-Draw-Record Site Engineer & Open Gate Gap",
    status: "LIVE",
    detail:
      "Carved a true 54m x 52m cutout in the global ground plane with interior pit/tunnel fill lighting (zero lid hiding excavators or Stage 2 tunnels), replaced small Drone PiP with full-screen main-viewport Drone POV cuts during the 4 capture glimpses, upgraded Hero Site Engineer to a 3-step Point -> Draw Smartphone -> Record workflow, opened an 11.8m physical West hoarding gate gap, and polished mobile overlays (53 CI gates / 393 checks).",
  },
  {
    id: "v107_zero_collision_gate_slots_and_causal_drone_glimpses",
    label: "Zero-Collision Dual-Lane North Gate Schedule & Brief Causal Drone Capture Glimpses",
    status: "LIVE",
    detail:
      "Separated North Gate traffic into Inbound (z=-24.6) and Outbound (z=-30.2) lanes with strict non-overlapping time slots across dump trucks, ramp-exiting excavators, mobile crane, crane flatbed, transit mixers & WB-0608; converted the Drone POV from constant clutter into 4 brief causal capture glimpses explicitly pairing what the drone sees with the exact Quadillar rule triggered (52 CI gates / 383 checks).",
  },
  {
    id: "v106_explainer_short_dynamic_pacing_and_synced_audio",
    label: "Explainer-Short Variable Time-Lapse Pacing, Live Pace HUD & Synced Real-Life Campus Audio",
    status: "LIVE",
    detail:
      "Added boundary-preserving variable time-lapse pacing (mapExplainerTimelapseT) that runs excavation, 4-tower pours & demobilization in 4x-8x time-lapse while slowing to 1x hero focus on excavator ramp exit, mobile crane erection, Site Engineer phone capture, North Gate lock & Drone POV inspection, paired with regenerated 28-clip neural studio audio + SentenceBoundary timings (51 CI gates / 373 checks).",
  },
  {
    id: "v105_hero_site_engineer_trade_crews_and_drone_pov_pip",
    label: "Hero Site Engineer with Smartphone Capture, Trade-Grounded Crews & Live Drone POV PiP",
    status: "LIVE",
    detail:
      "Added lib/bim/cinema/heroSiteEngineer.ts depicting a white-helmet Site Engineer raising a glowing smartphone right beside every stage deviation (West B1 tunnel seal, North Gate WB-0608, Floor 5 Girder C-3), equipped trade crews with rebar/screed tools while clearing them before park bloom, and mounted a secondary WebGL scissor Drone POV Picture-in-Picture gimbal feed (50 CI gates / 363 checks).",
  },
  {
    id: "v104_real_hydraulics_ramp_exit_gate_traffic_and_crane_assembly",
    label: "Real Hydraulic Excavators, Earthen Ramp Exit, Gate-Controlled Fleet & Section-by-Section Crane Assembly",
    status: "LIVE",
    detail:
      "Upgraded excavators with full undercarriage rollers, counterweight, twin hydraulic lift/stick/bucket cylinders & 4-tooth bucket; added a sloped earthen haul ramp so diggers climb out and exit via the opening North Gate; made dump trucks, mixers & WB-0608 enter/exit dynamically; and added a crane-parts flatbed + telescopic mobile truck crane assembling TC-01 and TC-02 progressively (49 CI gates / 353 checks).",
  },
  {
    id: "v103_exact_soil_grounding_gate_clearance_and_camera_framing",
    label: "Exact Soil-Surface Excavator Grounding, Gate Barrier Clearance & Camera Framing Polish",
    status: "LIVE",
    detail:
      "Exported exact live pitSurfaceY from quadillarCampusMasterplan so excavators and pit crew sit strictly on the receding soil strata with zero dipping, moved the North Gate boom barrier clear of the truck cab (x=6.3), brightened underground tunnels, seated skybridges solidly (18.6m), and refined Stage 2/4/6 camera framing (48 CI gates / 343 checks).",
  },
  {
    id: "v102_open_pit_articulated_crew_grounded_hoists_and_speed_controls",
    label: "Open Stepped Excavation Pit, Articulated Human Crew, Grounded Hoist Masts, True-Axis Mixers & 1x/1.15x/1.5x Controls",
    status: "LIVE",
    detail:
      "Carved a true open stepped excavation pit inside a strictly contained perimeter plinth (zero ground overhang), rebuilt 36 workers as articulated human figures at real stations, grounded Alimak hoists on live steel masts clamped to each tower's built height, fixed axial mixer drum spin, re-engaged Director Camera on every stage transition, and unified header controls with always-visible 1x/1.15x/1.5x speed presets (47 CI gates / 333 checks).",
  },
  {
    id: "v101_megacampus_vc_story_and_neural_audio",
    label: "Mega-Campus VC ELI5 Narration, Verbatim Audio Sync & Complete 4-Piece 3D Suite",
    status: "LIVE",
    detail:
      "Rewrote all 7 stages and regenerated all 28 unified studio neural MP3 clips + SentenceBoundary timings.json (en-IN-PrabhatNeural / en-IN-NeerjaNeural / hi-IN-MadhurNeural) to narrate the 4-tower logo campus, excavators, underground tunnels, mixers, dual cranes, North Gate RFID + scale, glass skybridges, and central park in VC-ready plain English (46 CI gates / 323 checks).",
  },
  {
    id: "v100_causal_choreography_and_stage_locked_director",
    label: "Causal Problem-to-Solution 3D Choreography & Stage-Locked Director Camera",
    status: "LIVE",
    detail:
      "Built lib/bim/cinema/cinemaChoreography.ts with 7 stage-locked director camera envelopes (16% ease-in, zero mid-sentence drift), IS 6403 geotech probes, B1 tunnel containment beacon, multi-tower curing beams & concrete pour stream, dual-crane IS 875 exclusion rings, North Gate weighbridge data-link packets, Floor 5 X-ray laser slice, and 45° logo handover halo (45 CI gates / 313 checks).",
  },
  {
    id: "v99_living_construction_fleet_and_workforce",
    label: "Living Construction Fleet: Excavators, Dump Trucks, Mixers, Boom Pump, Dual Cranes, Hoists & 36 Crew",
    status: "LIVE",
    detail:
      "Added lib/bim/cinema/constructionFleet.ts with 2 tracked excavators, 2 haulage dump trucks, 2 transit mixers, an articulated boom pump, second lattice tower crane TC-02, Alimak exterior hoists, RFID helmet portal, 36 animated workers, and welding sparks (44 CI gates / 303 checks).",
  },
  {
    id: "v98_4tower_logo_masterplan_tunnels_and_skybridges",
    label: "4-Tower Quadillar Logo Masterplan, Underground Concourse Tunnels, Skybridges & Central Park",
    status: "LIVE",
    detail:
      "Architected modular lib/bim/cinema/quadillarCampusMasterplan.ts matching the isometric diamond Quadillar logo (10F Flagship North, 8F West, 8F East, 7F South) linked by 4 radial underground tunnels, 4 elevated ±45° glass skybridges, layered receding soil strata, and a central park with reflection pool (43 CI gates / 293 checks).",
  },
  {
    id: "v97_vc_eli5_narration_sentence_sync_and_catalyst_camera",
    label: "VC-Ready ELI5 Narration, SentenceBoundary Audio Sync & Catalyst X-Ray Camera",
    status: "LIVE",
    detail:
      "Unified narration on en-IN-PrabhatNeural / en-IN-NeerjaNeural with SentenceBoundary timings.json sync, added plain-English ELI5 explanations for non-technical VCs, X-ray cutaway spotlight on Floor 5, glowing curing nodes, viewport-clamped 3D callouts, and 01-07 mobile scrubber tabs (42 CI gates / 283 checks).",
  },
  {
    id: "v96_cinema_pbr_architecture_and_7stage_engine",
    label: "Studio-Grade PBR Architectural 3D Engine, Open-Lattice Crane & 7-Stage Camera Parity",
    status: "LIVE",
    detail:
      "Rebuilt qctHqCinemaEngine with RoomEnvironment PMREM reflections, 4 procedural PBR canvas textures, physical reflective curtain walls with 300 vertical mullions & warm interiors, an open-lattice TC-01 tower crane with wind ribbons, a detailed North Gate weighbridge + 10-wheeler rebar carrier, and full GPU disposal (41 CI gates / 273 checks).",
  },
  {
    id: "v95_single_focus_keynote_ui_and_oled_shield",
    label: "Zero-Clutter Keynote Cinema UI, Single-Focus Hardware Stage & Light-Mode OLED Shield",
    status: "LIVE",
    detail:
      "Eliminated Light-Mode inversion bugs (.ql-cinema-oled-shield), fixed mobile fullscreen overlap with explicit 44dvh canvas framing, rebuilt StakeholderDeviceStage into a Single-Focus Keynote Hero (Mac/iPhone/Watch), and collapsed 4 bottom clutter strips into a sleek 7-segment chapter scrubber (40 CI gates / 263 checks).",
  },
  {
    id: "v94_studio_neural_audio_and_7stage_flow",
    label: "Studio Neural MP3 Voiceover Regeneration & True 7-Stage Governance Project Flow",
    status: "LIVE",
    detail:
      "Eliminated robotic browser speechSynthesis and 9-second audio chopping by generating 28 fresh Microsoft Neural Studio MP3 clips (Andrew/Ava/Prabhat/Madhur) directly from a clean, chronological 7-stage construction governance script with zero stale SAFE TO PAY or drone-scan strings (39 CI gates / 253 checks).",
  },
  {
    id: "v93_cinema_webgl_studio_lighting_and_poster_polish",
    label: "3D WebGL Architectural Studio Lighting, Honest Viewport Pins & Keynote Poster Entrance",
    status: "LIVE",
    detail:
      "Completes the 3-piece cinema overhaul: adaptive 2048px desktop / 1024px mobile shadows, deep obsidian stage lighting, specular hairline 3D callout pills tagged cleanly for simulated visuals, and Keynote poster ambient halo & spotlight cards (38 CI gates / 243 checks).",
  },
  {
    id: "v92_keynote_hardware_stage_and_autonomous_micro_motion",
    label: "Apple Keynote Hardware Stage Rebuild, Exact Device Proportions & Autonomous Micro-Motion",
    status: "LIVE",
    detail:
      "Rebuilt StakeholderDeviceStage from the ground up with exact brushed-titanium iPhone Pro (196x394px) and sculpted 45mm Watch (144x178px) geometry, zero-CLS 186px Mac Command Display, pure autonomous non-clickable devices, concentric auto-tap/haptic ripples, and staggered 14-bar voice equalizer (37 CI gates / 233 checks).",
  },
  {
    id: "v91_cinema_engine_splits_rollover_and_audio_hardening",
    label: "3D Cinema Zero-Stall Playback, Contiguous Splits, Clean Rollover & Hardened Audio Director",
    status: "LIVE",
    detail:
      "Fixed the 4-beat playback stall bug, aligned contiguous 0.0->1.0 chapter/beat splits, hardened Chrome speechSynthesis with a 9s keep-alive + voiceschanged voice picker + punctuation-weighted caption timing, and eliminated unauthenticated 401 console errors on www (36 CI gates / 223 checks).",
  },
  {
    id: "v90_pixel_hig_polish_and_multiscreen_gatekeeper",
    label: "v9.0.0 Pixel-Level Apple HIG Polish, Multi-Screen Surface Wiring & Design-Token CI Gate",
    status: "LIVE",
    detail:
      "Completes the 4-phase Quiet Luxury & Engineering Truth overhaul: optical heading balance, specular hairlines, touch-smooth desktop blur, safe-area & 4K/watch adaptation across /sandbox, /deck, and /manual, locked behind 35 CI gates and 213 automated checks.",
  },
  {
    id: "v89_cinema_audio_sync_and_device_stage_truth",
    label: "3D Walkthrough Verbatim Audio Sync, Hinglish Script Parity & Device-Frame Truth",
    status: "LIVE",
    detail:
      "Routed 3D simulation narrator beats through verbatim speech synthesis to eliminate stale MP3 drift, aligned Hinglish scripts and timeline cards to SEOR+NABL / HTTP 423 reality, and upgraded player/device chrome with HIG touch targets and honest Live-vs-Simulated telemetry labels (34 CI gates / 203 checks).",
  },
  {
    id: "v88_sandbox_inner_route_ground_truth",
    label: "QCT-HQ-01 Sandbox Ground-Truth & Inner Spatial Route Honesty Alignment",
    status: "LIVE",
    detail:
      "Purged stale live-scanner and headset overclaims across /workspace, /quality/scan-vs-bim, /site/vr-walkthrough, /site/360-tour, /site/digital-twin, and QCT-HQ-01 sandbox metadata, anchoring every deep route to Triple-Physics & HTTP 423 reality (33 CI gates / 193 checks).",
  },
  {
    id: "v87_hig_multiscreen_design_system",
    label: "Apple HIG Quiet-Luxury Design System & Universal 5-Tier Multi-Screen Adaptation",
    status: "LIVE",
    detail:
      "Ships optical typography, hairline surfaces, safe-area insets, >=44px touch targets, reduced-motion compliance, and fluid adaptation from <=340px watches/smart glasses up to >=1920px 4K/wall displays (32 CI gates / 183 checks).",
  },
  {
    id: "v86_all_dimension_honesty_deck_and_simulation_truth",
    label: "All-Dimension Honesty Audit, Deck Parity & 3D Simulation Transparency Guardrails",
    status: "LIVE",
    detail:
      "Re-aligned /sandbox, /deck, /manual, WebsiteMotion, and 3D simulation beats to Day-1 verified reality (Excel/Hinglish/choke-point sensors first; optional BIM/LiDAR; SEOR+NABL mandatory; explicit Live-vs-Simulated disclosures & expanded banned-claims CI across 31 gates / 173 checks).",
  },
  {
    id: "v85_live_o1_readiness_probe_and_triple_physics_probes",
    label: "Live O(1) Postgres Readiness Probe & Triple-Physics Hardware Probe / Edge Adapter Parity",
    status: "LIVE",
    detail:
      "Dynamically probes project_ledger_heads reachability inside /api/v2/readiness (asserted on prod by verify:live) and adds Curing Thermal Spike & IS 6403 Geotech SBC probes to HARDWARE_PROBE_CATALOG (9 presets), Sandbox Probe Deck, and Edge Adapter (30 CI gates / 163 checks).",
  },
  {
    id: "v84_o1_rpc_live_and_triple_physics_billing_ui",
    label: "Live Prod O(1) Atomic Ledger RPC, Canonical Triple-Physics Telemetry & HTTP 423 Billing UI",
    status: "LIVE",
    detail:
      "Activates row-locked O(1) Postgres append_project_ledger_atomic RPC (RLS-enabled project_ledger_heads) in production, aligns live CURING_MATURITY_WIRE/THERMOCOUPLE_RTD + IS 6403 geotech hydration, and renders HTTP 423 write-freeze remediation in RA Bill & XLSX UIs (29 CI gates / 153 checks).",
  },
  {
    id: "v83_write_time_ra_bill_freeze_and_maturity_telemetry",
    label: "Write-Time RA Bill Interlock Freeze (HTTP 423) & Live Curing-Wire Maturity Ingestion",
    status: "LIVE",
    detail:
      "Hard-blocks PERSIST_RA_BILL with HTTP 423 whenever SHA-256 chain integrity breaks or live IS 875/ASTM C1074/IS 6403/Signal Fusion interlocks remain open, and maps live CONCRETE_MATURITY_WIRE telemetry directly into stripping & billing locks (28 CI gates / 143 checks).",
  },
  {
    id: "v82_dry_interlock_console_and_live_verifier",
    label: "DRY Live Interlock Bridge, Console Parity & Automated Live-Site Verifier",
    status: "LIVE",
    detail:
      "Unifies /api/v2/ripple-cascade, /api/v2/defense-gate, /api/v2/project-ledger/dossier & /console onto one reversal-filtered interlock bridge and adds npm run verify:live to audit all public pages + fail-closed prod APIs after deploy (27 CI gates / 133 checks).",
  },
  {
    id: "v81_unified_war_room_dossier_interlock_parity",
    label: "Unified War Room, Defense Gate & BSA-63 Dossier Live Interlock Parity",
    status: "LIVE",
    detail:
      "Unifies /api/v2/defense-gate, /api/v2/project-ledger/dossier, and /executive/war-room onto one reversal-filtered live physics+fusion interlock bridge (prod fail-closed 401; full live War Room showcase on sandbox) across 26 CI gates (123 checks).",
  },
  {
    id: "v80_hop3_commercial_rtgs_freeze_and_math_armor",
    label: "Hop-3 Physics/Fusion RTGS Hard-Freeze, Hostile Math Armor & 8/8 Manifest Sync",
    status: "LIVE",
    detail:
      "Hard-freezes clean zero-lien RA Bill RTGS payouts whenever upstream IS 875/ASTM C1074/IS 6403 safety locks, Signal Fusion conflicts, or CPM cycles remain open; hardens NaN/Infinity physics inputs and binds BSA-63 legal certificates to the universal manifest (25 CI gates / 113 checks).",
  },
  {
    id: "v79_geotech_triple_physics_interlock",
    label: "IS 6403 Geotech & Excavation Interlock + Triple-Physics Multi-Cause PTW Cascade",
    status: "LIVE",
    detail:
      "Couples IS 6403 shallow footing SBC & water-table dewatering checks alongside IS 875 wind and ASTM C1074 maturity into independent multi-cause PTW locks, SCL hindrances, and substructure billing holds across 24 CI gates (103 checks).",
  },
  {
    id: "v78_maturity_reverse_ripple_and_universal_sync",
    label: "Pour-to-Maturity Stripping Interlock, Reverse-Ripple Trace & 7/7 Website Truth Sync",
    status: "LIVE",
    detail:
      "Couples ASTM C1074 maturity & thermal-crack ceilings into multi-cause stripping locks, emits explicit REVERSE_RIPPLE audit edges, mounts a sandbox-only shock switcher, and locks all 7/7 public surfaces to one manifest (23 gates / 93 checks).",
  },
  {
    id: "v77_reversal_fusion_shift_trace",
    label: "Reversal-to-Fusion Reverse-Ripple, Shift Pour Isolation & Multi-Cause Trace UI",
    status: "LIVE",
    detail:
      "Couples compensating ledger reversals into Signal Fusion (restoring questions & CPM slips), isolates concrete pours by IST shift boundary, and surfaces multi-cause lockout badges in War Room & Console across 22 CI gates (83 checks).",
  },
  {
    id: "v76_deep_ripple_hardening",
    label: "Deep Causal Ripple-Wall Hardening (Replay Dedup, Cycle Trap & 1-Hop Damping)",
    status: "LIVE",
    detail:
      "Hardens out-of-order offline replay dedup, temporal superseding vs post-cert invalidation, Kahn CPM cycle detection, diamond lien dedup, multi-cause safety locks, and 1-hop portfolio damping across 21 CI gates (73 checks).",
  },
  {
    id: "v75_unified_ci_and_pilot_kit",
    label: "Automated 20-Gate Main-Branch CI & Single-Floor Pilot Hardware Kit",
    status: "LIVE",
    detail:
      "GitHub Actions enforces npm run verify:all (tsc + 63 adversarial checks + guardrails) on every main push/PR; ships systemd edge service, sensor adapter & field runbook.",
  },
  {
    id: "v74_edge_gateway_and_probes",
    label: "Offline-Buffered HMAC Choke-Point Edge Gateway & Sandbox Probe Deck",
    status: "LIVE",
    detail:
      "Crash-safe NDJSON spooler with flush-time HMAC-SHA256 signing (survives basement drops past 300s replay guard) + live sandbox probe triggers.",
  },
  {
    id: "v73_sandbox_fusion_probes",
    label: "Sandbox Signal-Fusion Showcase & Hoist/Power-Clamp Hardware Probes",
    status: "LIVE",
    detail:
      "Deterministic 5-zone sandbox signal fusion & selective CPM re-plan on demo (zero prod DB writes) + Hoist/Power Clamp probe presets.",
  },
  {
    id: "v72_signal_fusion_ui",
    label: "Live Signal Fusion & Single-Question Discrepancy Inbox UI",
    status: "LIVE",
    detail:
      "Mounts tiered zone confidence cards, 1-person discrepancy Q&A with SHA-256 ledger sealing, and live-push auto-refresh in War Room & Console.",
  },
  {
    id: "v71_dynamic_truth_manifest",
    label: "Dynamic Website Truth Manifest & Anti-Overpromise CI Guard",
    status: "LIVE",
    detail:
      "Single manifest drives live version, rail counts, releases, and operational boundaries across public surfaces with CI drift protection.",
  },
  {
    id: "v70_signal_fusion_replan",
    label: "Choke-Point Signal Fusion, Single-Question Router & Selective CPM Re-Plan",
    status: "LIVE",
    detail:
      "Hot-path Hoist/Power Clamp/PLC telemetry + Hinglish voice -> tiered zone confidence (SEOR-locked), 1-person discrepancy questions & affected-subcontract re-planning.",
  },
  {
    id: "v69_realtime_o1_ledger",
    label: "Zero-PII Realtime Dashboard Push & Atomic O(1) Postgres Ledger RPC",
    status: "LIVE",
    detail:
      "REST Broadcast invalidation updates War Room & Console in <2s without server WebSockets; row-locked head-pointer RPC eliminates full-ledger scans.",
  },
  {
    id: "v68_compensating_reversals",
    label: "Maker-Checker Compensating Reversals, Reverse-Ripple & One-Time RA Credits",
    status: "LIVE",
    detail:
      "Append-only error correction with Life-Safety SEOR locks, 24h escalation, anti-coercion churn alerts, and balanced Tally credit settlement.",
  },
  {
    id: "v596_cross_site_contagion",
    label: "Multi-Project Portfolio Ripple & Shared-Contractor Contagion Engine",
    status: "LIVE",
    detail:
      "Detects shared-contractor liens, BOQ drift, and tamper freezes across sister sites in <5ms with strict rival-tenant isolation.",
  },
  {
    id: "v595_scale_and_ra_parity",
    label: "Tier-1 IS 1200 RA Bill Parity, .XLSX Importer & 10x Scale Hardening",
    status: "LIVE",
    detail:
      "Day-1 Excel RA Bill audits (part-rate releases, Form 26A advances, Clause 42 recoveries) + DEFLATE BSA-63 ZIPs verified at 30k BOQ / 25k recon rows.",
  },
];

export interface ShippedReleaseNote {
  version: string;
  tag: string;
  title: string;
  items: string[];
}

export const RECENT_SHIPPED_RELEASES: ShippedReleaseNote[] = [
  {
    version: "v12.3.0",
    tag: "STABLE • LIVE",
    title: "Tri-Level Code, Connectivity & Multi-Persona Ergonomics Overhaul (68 CI Gates / 543 Checks)",
    items: [
      "L1: Consolidated duplicate CRC32/ZIP packers across bcf3Engine, ledgerExporters, and bcfZipExporter into shared lib/v2/zipCore.ts.",
      "L2: Hardened public/sw.js (v45) with strict exact-pathname caching (killing React #418 cross-route fallback), enabled sandbox-only 6-role preview + Architect/QA /quality/scan-vs-bim access, and tightened 3D-video sync to 0.12s.",
      "L3: Shipped role-adaptive MobileFieldDock + AppShell safe-zone, 3-slot 44px mobile header, active-section Sidebar accordion, matte non-wrapping Scan-vs-BIM nav, live RA Bill escrow progress bar, and visible Quadmax AI preview launcher on /sandbox.",
    ],
  },
  {
    version: "v12.2.0",
    tag: "STABLE • LIVE",
    title: "Playwright Headless Chromium E2E Verification Suite (67 CI Gates / 533 Checks)",
    items: [
      "Added 6-spec headless Chromium E2E suite (tests/e2e/v12-field-to-erp.spec.ts) and cross-platform npm run e2e:v12 runner validating zero page errors across NCR Voice/.BCFZIP/?globalId=, QOS LiDAR/3DCP, TallyPrime RA Bills, 3D Digital Twin, and PROD 401 + /login?next= auth walls.",
      "Updated playwright.config.ts to skip local webServer boot on remote live targets via PLAYWRIGHT_SKIP_WEBSERVER=1.",
    ],
  },
  {
    version: "v12.1.0",
    tag: "STABLE • LIVE",
    title: "3-Surface BCF 3.0 Revit/Navisworks Exporter & Node 24.x Runtime Parity (66 CI Gates)",
    items: [
      "Added 1-click BCF 3.0 (.bcfzip) downloads wired to /api/v2/bcf-export across /quality/ncr, RealIfcProductionViewer, and QosDualModeAuditPanel with [IFC:GlobalId] extraction and X-Quadillar-SHA256 verification receipts.",
      "Pinned engines.node=24.x in package.json to eliminate Node 24.x vs 26.x runtime drift between www.quadillarcontech.me and demo.quadillarcontech.me.",
    ],
  },
  {
    version: "v12.0.0",
    tag: "MAJOR • LIVE",
    title: "v12.0.0 Field-to-3D-to-ERP Loop: Hinglish Voice-to-NCR & Full Production Bundle (65 CI Gates)",
    items: [
      "Added /api/v2/voice-to-ncr and VoiceToNcrCaptureBar on /quality/ncr so site supervisors can record or upload Hinglish voice notes (or paste site text), ground defects to project IFC GlobalIds with SHA-256 evidence digests, and auto-fill NCR holds in one tap.",
      "Closed the live 3D NCR hydration loop in RealIfcProductionViewer (res.records + activeProject.projectId) so open Voice/QOS NCR holds highlight crimson directly inside the production WebGL WASM twin alongside IDS 1.0 violations.",
    ],
  },
  {
    version: "v11.9.0",
    tag: "STABLE • LIVE",
    title: "Phase 50 Milestone: Dual-Mode QOS Workbench & 1-Click .IFC S3 Ledger Seal (64 CI Gates)",
    items: [
      "Mounted QosDualModeAuditPanel on /quality/scan-vs-bim for real Drone LiDAR & 3DCP Slic3r CSV tolerance audits, contractor/zone repeat-offender escalation (>=3 holds), 1-click Raise NCR GlobalId handoff, and QuadMax escalation.",
      "Wired Direct-to-S3 multipart archival (uploadLargeBimDirectToS3) inside RealIfcProductionViewer so inspected production .ifc models seal directly to S3 + the immutable project ledger with live chunk progress and URN receipts.",
    ],
  },
  {
    version: "v11.8.0",
    tag: "STABLE • LIVE",
    title: "Dual-Mode Drone LiDAR & 3DCP Slic3r QOS Frequency Engine + 3D-NCR Loop (63 CI Gates)",
    items: [
      "Shipped lib/v2/qosDefectFrequencyEngine.ts & fail-closed /api/v2/qos-audit scoring traditional RCC Drone LiDAR CSVs (IS 456 Table 20) and 3D Concrete Printing Slic3r layer-drift/cold-joint logs with contractor/zone defect frequency escalation.",
      "Closed the 3D spatial-to-commercial loop: /quality/ncr auto-prefills from ?globalId=&element= deep-links and RealIfcProductionViewer highlights open NCR GlobalIds live in crimson alongside IDS 1.0 holds.",
    ],
  },
  {
    version: "v11.7.0",
    tag: "STABLE • LIVE",
    title: "Bi-Directional TallyPrime Port-9000 Sync & Production .IFC OPFS Cache (62 CI Gates)",
    items: [
      "Added fail-closed /api/v2/tally-sync, TallyPrimeSyncPanel on /finance/ra-bills, and standalone scripts/edge/tally-prime-bridge.mjs for Dr === Cr double-entry checks, Tally Ledger Master pulls, and live XML-over-HTTP Port-9000 voucher posting.",
      "Added browser OPFS + IndexedDB caching (lib/bim/ifcOpfsCache.ts) in production /site/digital-twin so real client .ifc models reload in one click and deep-link clicked IFC GlobalIds directly to /quality/ncr.",
    ],
  },
  {
    version: "v11.6.0",
    tag: "STABLE • LIVE",
    title: "Real Production .IFC WASM 3D Twin & 5-Pillar Flagship Cockpit (61 CI Gates)",
    items: [
      "Enabled real client .ifc (IFC2X3/IFC4) WebGL streaming in production /site/digital-twin via local web-ifc WASM with SHA-256 attestation, GlobalId picking, buildingSMART IDS 1.0 hold highlighting, and strict Zero-Ghost tenant isolation.",
      "Shipped the persistent Antigravity QuadMax Command Rail (Chat | Signals switcher, live SENSOR_CLUSTER sentinel alerts, 0-project onboarding, ambient prompts & /settings launch auto-briefing), 60fps MasterplanScrollFrame, 2-line 3D leader-stem callouts, and /sandbox/workspace 4-tower campus parity.",
    ],
  },
  {
    version: "v11.5.0",
    tag: "CURRENT • LIVE",
    title: "Stage 2 Clear Joint, Matte Post-Exit Raft, Zero Concrete Glow & Container-Query Micro-Screen HUD (v11.5.0 • 60 Gates / 463 Checks)",
    items: [
      "Shrunk Stage 2 b1JointMesh from an expanding 5.5m cube to a crisp 0.42m groove strip at z=-0.35 (2.9m clear of the Site Engineer) with grounded b1HaloGroup, switched centralRaft to matte raftConcreteMat poured strictly after excavators exit (rawT>=0.148), raised UnrealBloomPass threshold to 1.18 to stop concrete light glare, and grounded Stage 3 pourStream to active slab height.",
      "Rebuilt the walkthrough control & HUD layout using CSS Container Queries (@container down to 128px width) with a centered Play/Pause button inside the 3D viewport, equal 5-column mobile grid dock, and collision-proof Top Safe-Zone flex bar (60/60 CI gates, 463 checks).",
    ],
  },
  {
    version: "v11.4.0",
    tag: "STABLE • LIVE",
    title: "ID-Indexed Clash Auditor, Real Vehicle/Worker Kinematics, Fixed Gate & Blender 4.x Pipeline (v11.4.0 • 59 Gates / 453 Checks)",
    items: [
      "Built an ID-indexed OBB spatial clash & kinematic registry (spatialClashRegistry.ts + npm run audit:clashes) catching static clashes, dynamic crossovers, vehicle drift, worker moonwalking, and gate faults in one command across 121 frames with zero violations.",
      "Replaced sideways sliding vehicles with Ackermann tangent-aligned S-curves and rolling tires, fixed North Gate physics (relocated weighbridge cabin clear of outbound lane, vertical fixed barrier post, locked barrier on rejected WB-0608 reversal), eliminated worker moonwalking & prop clipping, and shipped the Blender 4.x Python photoreal scene builder & batch renderer (59/59 CI gates, 453 checks).",
    ],
  },
  {
    version: "v11.3.0",
    tag: "STABLE • LIVE",
    title: "Minute-Level 3D-to-Demo Parity Across Every QCT-HQ-01 Module (v11.3.0 • 58 Gates / 443 Checks)",
    items: [
      "Created lib/sandbox/campusGroundTruth.ts and locked every metric across referenceProject.ts, serverEngines.ts, cinemaTimelineData.ts, and /sandbox/workspace to match the 3D walkthrough down to the last millimeter and rupee (4-Tower Diamond Campus, West B1 Link Tunnel 18mm gasket, Dual Cranes TC-01 & TC-02 at 16.4 m/s, WB-0608 -560 kg / -₹72,800, Tower N Floor 5 Girder C-3 380x140mm & Core B-2 37.56 MPa).",
      "Purged legacy Hotel/Level-14/BIT-3 mockup strings across /site/qr-anchors, /site/vr-walkthrough, /site/360-tour, /site/gis, and /site/digital-twin, guarded permanently by Phase 44 CI parity assertions (58/58 CI gates, 443 checks).",
    ],
  },
  {
    version: "v11.2.0",
    tag: "STABLE • LIVE",
    title: "Unified Site Physics, 100-Frame Automated Audit & Hybrid Video-Synced Stage (v11.2.0 • 57 Gates / 433 Checks)",
    items: [
      "Built lib/bim/cinema/sitePhysicsEngine.ts unifying the earthen ramp top surface (-6.80m -> 0.00m flush), mathematically proven uphill excavator pitch, pit-safe North apron routes for dump trucks/flatbed/crane/mixers, exact TC-02 pile cap alignment (16.5, 14.5), solid concrete decks beneath the Site Engineer, and 9.81 m/s^2 gravity welding sparks — proven by a 100-frame CI physics audit.",
      "Mounted the non-breaking Hybrid Photorealistic Video-Synced Cinema Layer (lib/demo/cinemaVideoManifest.ts + exact millisecond D5 Render/Enscape shot list in docs/cinema-d5-render-shotlist.md) with 1-tap Interactive 3D fallback and fixed mobile toast/Auto Camera HUD overlaps (57/57 CI gates, 433 checks).",
    ],
  },
  {
    version: "v11.1.0",
    tag: "STABLE • LIVE",
    title: "Grounded Cranes & Workers, 6 Active Trades & Macro Deviation Ghosts (v11.1.0 • 56 Gates / 423 Checks)",
    items: [
      "Eliminated floating tower cranes and floating workers via -6.8m crane foundation pile caps, physics surface grounding (resolveGroundY), true uphill +0.42 excavator ramp climb with shoring-pile opening, and 6 distinct real-world trades including welding arc flashes, falling sparks, and a yellow Total Station laser surveyor.",
      "Built close-up Deviation Dioramas with blinking dotted-wireframe & translucent As-Designed target overlays + macro camera zoom-ins for the 18mm shifted B1 rubber water-seal gasket, missing 560 kg WB-0608 steel bundle, and Floor 5 Girder C-3/Core B-2 holds, while eliminating Drone POV callout and toast overlaps (56/56 CI gates, 423 checks).",
    ],
  },
  {
    version: "v11.0.0",
    tag: "STABLE • LIVE",
    title: "Next-Gen WebGL Realism & Zero-Break Reload (v11.0.0 • 55 Gates / 413 Checks)",
    items: [
      "Fixed missing workers and broken architecture on reload by disabling origin-box frustum culling across all InstancedMeshes, purging stale canvases on remount, guarding 0x0 ResizeObserver ticks, and forcing deterministic frame-1 evaluation.",
      "Upgraded visual fidelity with desktop real-time Ground-Truth Ambient Occlusion (GTAOPass) + subtle UnrealBloomPass, a 1024px multi-channel PBR atlas (interior-lit curtain wall glass, tie-rod concrete, worn asphalt, corrugated hoarding), real construction site & boulevard props, and a smooth spinning-rotor inspection drone (55/55 CI gates, 413 checks).",
    ],
  },
  {
    version: "v10.9.0",
    tag: "STABLE • LIVE",
    title: "Architectural PBR Realism, Fixed Scale/Ramp/Drone & Quadmax Live RA Bill 06 (v10.9.0 • 54 Gates / 403 Checks)",
    items: [
      "Locked Site Supervisor and workers to identical 1:1 human scale, fixed excavator uphill YXZ ramp climb physics, synced tower crews onto active rising floor decks, made the 3D drone visibly fly in and bank away around each full-screen POV cut, and added ACES Filmic tone mapping, procedural sky dome, fog, and concrete/soil bump maps.",
      "Redesigned Quadmax AI into an executive ledger brief with citation chips and mounted a Live RA Bill 06 financial table showing Clause 42 (-₹72,800), Floor 5 hold (-₹2,45,000), HTTP 423 freeze, and certified Tally payout across all finance stages (54/54 CI gates, 403 checks).",
    ],
  },
  {
    version: "v10.8.0",
    tag: "STABLE • LIVE",
    title: "True Open Pit, Full-Screen Drone POV & Point-to-Phone Site Engineer (v10.8.0 • 53 Gates / 393 Checks)",
    items: [
      "Carved a real 54m x 52m cutout in the global ground plane with dedicated pit/tunnel fill lighting so hydraulic excavators and all 4 Stage 2 underground tunnels are crystal clear, opened a physical 11.8m North Gate gap in the West hoarding, and hid temporary gate structures cleanly at campus handover.",
      "Replaced the small Drone PiP with full-screen main-viewport Drone POV cuts during the 4 causal capture snippets and upgraded the Hero Site Engineer to physically point at each defect, pull out his smartphone, and transmit the hold to Quadillar (53/53 CI gates, 393 checks).",
    ],
  },
  {
    version: "v10.7.0",
    tag: "STABLE • LIVE",
    title: "Gate Traffic & Causal Drone Polish (v10.7.0): Zero-Collision Dual-Lane Gate & Brief Capture Glimpses (52 Gates / 383 Checks)",
    items: [
      "Eliminated all North Gate vehicle collisions by assigning dual inbound/outbound lanes (z=-24.6 / z=-30.2) and strict non-overlapping arrival/departure time slots across dump trucks, excavators, mobile crane, crane flatbed, concrete mixers, and steel carrier WB-0608.",
      "Replaced the constant Drone POV overlay with 4 brief causal capture glimpses (Pit Cut, 4-Tower Pour, North Gate WB-0608, Floor 5 Girder C-3) that pop in strictly during capture and display the exact Quadillar system trigger fired (52/52 CI gates, 383 checks).",
    ],
  },
  {
    version: "v10.6.0",
    tag: "STABLE • LIVE",
    title: "Real-Life Construction (Piece 3): Explainer-Short Dynamic Time-Lapse Pacing & Synced Neural Audio (51 Gates / 373 Checks)",
    items: [
      "Added boundary-preserving variable time-lapse pacing (4x-8x timelapse bursts over repetitive excavation/pours + 1x hero focus on digger ramp exit, flatbed crane assembly, Site Engineer smartphone capture & Floor 5 X-ray) with a live top-left pacing HUD pill.",
      "Updated all 7 English and Hinglish stages verbatim to match every real-life detail on screen and regenerated all 28 studio neural MP3 clips + SentenceBoundary timings.json (51/51 CI gates, 373 checks).",
    ],
  },
  {
    version: "v10.5.0",
    tag: "STABLE • LIVE",
    title: "Real-Life Construction (Piece 2): Hero Site Engineer, Trade Crews & Live Drone POV PiP (50 Gates / 363 Checks)",
    items: [
      "Built lib/bim/cinema/heroSiteEngineer.ts positioning a white-helmet Site Engineer right next to each site deviation (B1 tunnel seal, North Gate steel truck, Tower N Floor 5) raising a glowing smartphone with a capture pulse, and equipped trade crews with active tools while demobilizing them cleanly before park bloom.",
      "Replaced generic drone orbiting with stage-targeted inspection passes and a live secondary WebGL scissor Drone POV Picture-in-Picture inset showing what the drone records and feeds into Quadillar (50/50 CI gates, 363 checks).",
    ],
  },
  {
    version: "v10.4.0",
    tag: "STABLE • LIVE",
    title: "Real-Life Construction (Piece 1): Hydraulic Excavators, Ramp Exit, Dynamic Gate Fleet & Crane Assembly (49 Gates / 353 Checks)",
    items: [
      "Rebuilt excavators with true hydraulic cylinders, rollers, counterweight & 4-tooth buckets; added a sloped earthen haul ramp so both diggers physically climb out and exit through the opening North Gate before underground tunnels appear.",
      "Replaced static trucks with gate-triggered arrival/departure cycles for dump trucks, transit mixers & steel carrier WB-0608, and added a crane-parts flatbed plus telescopic mobile crane erecting TC-01 and TC-02 section-by-section (49/49 CI gates, 353 checks).",
    ],
  },
  {
    version: "v10.3.0",
    tag: "STABLE • LIVE",
    title: "Zero-Clip 3D Polish (v10.3.0): Exact Soil Grounding, Gate Clearance & Camera Framing (48 Gates / 343 Checks)",
    items: [
      "Synced tracked excavators and pit workers directly to the live soil stratum top (pitSurfaceY) so diggers never dip into the ground, moved the North Gate boom barrier clear of the truck bumper (x=6.3), and extended all 4 skybridges to 18.6m for flush facade seating.",
      "Brightened underground concourse tunnels and tuned Stage 2, Stage 4 (dual-crane wind lock), and Stage 6 (Floor 5 X-ray) camera envelopes for unobstructed mobile and desktop framing (48/48 CI gates, 343 checks).",
    ],
  },
  {
    version: "v10.2.0",
    tag: "STABLE • LIVE",
    title: "3D Realism & Controls Polish (v10.2.0): Open Excavation Pit, Articulated Crew, Grounded Hoists & 1.15x/1.5x Speed (47 Gates / 333 Checks)",
    items: [
      "Opened the central excavation pit during Stages 1-2 inside a strictly bounded perimeter plinth so excavators and underground tunnels are immediately visible from above with zero ground leaking past site hoarding, and rebuilt workers as articulated human figures, Alimak hoists on live steel guide masts, and transit mixers with true local-axis drum rotation.",
      "Auto-re-engaged the Director Camera at every stage transition, clamped 3D callouts dynamically by live pill width, and unified header controls with an always-visible 1x / 1.15x / 1.5x playback speed toggle on mobile and desktop (47/47 CI gates, 333 checks).",
    ],
  },
  {
    version: "v10.1.0",
    tag: "STABLE • LIVE",
    title: "Mega-Campus Rebuild (Piece 4): VC-Ready ELI5 Narrative & Regenerated Studio Neural Audio (46 Gates / 323 Checks)",
    items: [
      "Aligned all 7 English and Hinglish narration stages verbatim to the 4-tower Quadillar logo mega-campus, tracked excavators, underground utility tunnels, transit mixers, 36-worker crew, dual cranes, North Gate scale + RFID portal, glass skybridges, and central park.",
      "Regenerated all 28 studio neural MP3s + SentenceBoundary timings.json on the unified Indian executive voice cast and locked the complete 4-piece overhaul under Phase 32 CI verification (46/46 CI gates, 323 checks).",
    ],
  },
  {
    version: "v10.0.0",
    tag: "STABLE • LIVE",
    title: "Mega-Campus Rebuild (Piece 3): Causal Problem-to-Solution 3D Choreography & Stage-Locked Director (45 Gates / 313 Checks)",
    items: [
      "Added lib/bim/cinema/cinemaChoreography.ts locking the camera onto the exact spoken subject across all 7 stages (eliminating mid-sentence drift) and culminating in a 45° isometric Quadillar logo campus finale.",
      "Added live 3D visual catalysts for every governance rail — geotech piezometer probes, B1 tunnel hold beacon, concrete pour stream, hoisted steel rebar load, dual-crane wind exclusion zones, North Gate-to-HQ data packets, and an X-ray Floor 5 laser slice plane (45/45 CI gates, 313 checks).",
    ],
  },
  {
    version: "v9.9.0",
    tag: "STABLE • LIVE",
    title: "Mega-Campus Rebuild (Piece 2): Living Construction Fleet, Dual Cranes, Hoists & 36 Crew (44 Gates / 303 Checks)",
    items: [
      "Built lib/bim/cinema/constructionFleet.ts with articulated excavators, moving dump trucks, rotating transit mixers, boom pump, dual lattice cranes (TC-01 & TC-02), and climbing Alimak hoists.",
      "Added an RFID helmet gate, 36 animated hard-hat workers, and welding spark bursts wired into qctHqCinemaEngine with clean GPU disposal (44/44 CI gates, 303 checks).",
    ],
  },
  {
    version: "v9.8.0",
    tag: "STABLE • LIVE",
    title: "Mega-Campus Rebuild (Piece 1): 4-Tower Quadillar Logo HQ, Underground Tunnels, Skybridges & Park (43 Gates / 293 Checks)",
    items: [
      "Built lib/bim/cinema/quadillarCampusMasterplan.ts arranging 4 distinct towers (10F North Flagship, 8F West, 8F East, 7F South) on a 45° diamond plinth directly echoing the Quadillar logo, connected underground by 4 radial utility/pedestrian tunnels and above ground by 4 elevated glass skybridges.",
      "Added multi-strata soil excavation (topsoil, clay, murrum receding sequentially), a central landscaped campus park with mirror reflection pool, and 16 multi-tower curing sensors ahead of Piece 2 living machinery & workforce (43/43 CI gates, 293 checks).",
    ],
  },
  {
    version: "v9.7.0",
    tag: "STABLE • LIVE",
    title: "Pitch-Deck Master (v9.7.0): ELI5 Narration, Exact Audio Sync & Catalyst X-Ray 3D (42 Gates / 283 Checks)",
    items: [
      "Unified all narration on a single Indian executive voice cast, exported SentenceBoundary timings.json alongside all 28 studio MP3s, and added plain-English explanations after technical terms for non-technical VCs.",
      "Turned camera movement into a subject-locked catalyst with a Floor 5 X-ray cutaway, curing sensors, wind ribbons, clean plaza markings, and viewport-clamped callouts (42/42 CI gates, 283 checks).",
    ],
  },
  {
    version: "v9.6.0",
    tag: "STABLE • LIVE",
    title: "Studio Rebuild (Piece 3): PBR Architectural 3D Engine, Open-Lattice Crane & 7-Stage Camera Parity (41 Gates / 273 Checks)",
    items: [
      "Rebuilt qctHqCinemaEngine with RoomEnvironment PMREM reflections, 4 procedural canvas PBR textures (board-formed concrete, asphalt, safety chevrons, curtain glazing), physical reflective glass with 300 anodized vertical mullions, warm interior ceiling lights, Level 5 cantilever deck, and a rooftop louver + solar crown.",
      "Upgraded TC-01 into an open 4-chord lattice tower crane with pendant cables, operator cab & 3D wind ribbons, rebuilt North Gate WB-0608 with an architectural cabin, ANPR mast & 10-wheeler rebar carrier, and purged the crude laser cone (41/41 CI gates, 273 checks).",
    ],
  },
  {
    version: "v9.5.0",
    tag: "STABLE • LIVE",
    title: "Studio Rebuild (Piece 2): Zero-Clutter Keynote UI, Single-Focus Hardware & OLED Shield (40 Gates / 263 Checks)",
    items: [
      "Added .ql-cinema-oled-shield in globals.css so Light Mode never inverts the Watch OLED face, Dynamic Island, or Quadmax AI briefing card, and fixed mobile fullscreen overlap with explicit 44dvh 3D viewport sizing.",
      "Rebuilt StakeholderDeviceStage into a Single-Focus Keynote Hero (showing the active Mac, Titanium iPhone Pro, or 45mm Watch cleanly) and replaced 4 stacked bottom control bars with one 7-segment interactive scrubber (40/40 CI gates, 263 checks).",
    ],
  },
  {
    version: "v9.4.0",
    tag: "STABLE • LIVE",
    title: "Studio Rebuild (Piece 1): Neural MP3 Audio & True 7-Stage Project Flow (39 Gates / 253 Checks)",
    items: [
      "Replaced robotic/chopping browser speechSynthesis with 28 freshly rendered Microsoft Neural Studio MP3 clips (en-US-AndrewMultilingualNeural, AvaMultilingualNeural, en-IN-PrabhatNeural, hi-IN-MadhurNeural) synchronized to exact audio.currentTime.",
      "Refactored the walkthrough into the true 7-stage chronological construction governance flow (Baseline & IS 6403 -> Offline Hinglish Hold -> ASTM C1074 Curing -> IS 875 Wind -> Clause 42 Steel Gate -> L5 HTTP 423 + Quadmax + SEOR -> Certified RA-06, Tally XML & BSA-63 Handover) and purged all stale SAFE TO PAY / Drone Scan strings (39/39 CI gates, 253 checks).",
    ],
  },
  {
    version: "v9.3.0",
    tag: "STABLE • LIVE",
    title: "3D Cinema Overhaul (Piece 3): WebGL Studio Lighting, Honest 3D Pins & Keynote Poster (38 Gates / 243 Checks)",
    items: [
      "Upgraded qctHqCinemaEngine with adaptive 2048px desktop / 1024px mobile shadows, deep obsidian studio backdrop (#0c0e13), warm architectural key lighting, specular hairline 3D callout pills, and honest simulated-visual labels.",
      "Refined LazyCinemaStage with an architectural ambient poster halo, HIG >=44px touch targets, spotlight chapter cards, and smooth stage entrance choreography (38/38 CI gates, 243 checks).",
    ],
  },
  {
    version: "v9.2.0",
    tag: "STABLE • LIVE",
    title: "3D Cinema Overhaul (Piece 2): Apple Keynote Hardware Stage & Autonomous Micro-Motion (37 Gates / 233 Checks)",
    items: [
      "Rebuilt StakeholderDeviceStage with brushed-titanium iPhone Pro (1:2.01), sculpted 45mm Watch with tapered lugs & Digital Crown, and zero-CLS 186px Mac Command Display.",
      "Removed all manual phone/watch buttons and loud click-hint banners in favor of pure autonomous Keynote choreography with concentric auto-tap ripples, haptic alert rings, staggered voice equalizer bars, and responsive wrap protection (37/37 CI gates, 233 checks).",
    ],
  },
  {
    version: "v9.1.0",
    tag: "STABLE • LIVE",
    title: "3D Cinema Engine Overhaul (Piece 1): Zero-Stall Splits, Clean Rollover & Hardened Audio (36 Gates / 223 Checks)",
    items: [
      "Fixed the 4-beat choreography stall bug (Beats 3, 6, 8, and 9 now transition seamlessly), made all 12 beats strictly contiguous (0.0 -> 1.0), aligned Chapter 5/6 boundaries so RA-06 certification is never skipped, and added full state cleanup on loop rollover.",
      "Hardened CinemaAudioDirector with Chrome 15s keep-alive, voiceschanged neural-voice selection, 950ms silent-block fallback, punctuation-weighted transcription sync, dark-safe initial theme, and zero-401 sandbox-gated ingress parsing (36/36 CI gates, 223 checks).",
    ],
  },
  {
    version: "v9.0.0",
    tag: "STABLE • LIVE",
    title: "Pixel-Level Apple HIG Polish, Universal Multi-Screen Surface Wiring & Design-Token CI Gatekeeper (35 Gates / 213 Checks)",
    items: [
      "Added optical heading balance (text-wrap: balance) and subtle top-edge specular hairline lighting across dark and light cards in app/globals.css.",
      "Wired 5-tier multi-screen adaptation (ql-wall-container, ql-safe-x, ql-safe-bottom, ql-touch-target, ql-hide-micro, ql-micro-stack, tabular-nums, and touch-safe lg:backdrop-blur-xl) across /sandbox, /deck, and /manual, enforced permanently by Phase 21 CI (35/35 gates, 213 checks).",
    ],
  },
  {
    version: "v8.9.0",
    tag: "STABLE • LIVE",
    title: "3D Walkthrough Verbatim Audio Sync, Hinglish Parity & Multi-Device Truth (34 Gates / 203 Checks)",
    items: [
      "Upgraded CinemaAudioDirector to synthesize updated narrator beats verbatim via browser speechSynthesis (en-IN/hi-IN) with 60fps RAF caption sync—eliminating stale pre-recorded MP3 drift while preserving studio MP3s for verified Field Voice Ingress & Quadmax Q&A.",
      "Aligned all Hinglish narration lines, cinemaTimelineData stakeholder views, ProjectLifecycleTimelapse header/telemetry strip, and StakeholderDeviceStage badges (CERTIFIED / SIMULATED 3D) with Apple HIG touch targets and 34/34 CI gates (203 checks).",
    ],
  },
  {
    version: "v8.8.0",
    tag: "STABLE • LIVE",
    title: "QCT-HQ-01 Sandbox Ground-Truth & Inner Spatial Route Honesty (33 Gates / 193 Checks)",
    items: [
      "Aligned QCT-HQ-01 sandbox reference metadata and /workspace milestone rules to IS 6403 Geotech, ASTM C1074 Maturity, IS 875 Wind, BCF 3.0, and HTTP 423 SEOR+NABL write-freeze controls.",
      "Replaced stale hardware badges across /quality/scan-vs-bim (Leica RTC360 -> Optional Scan Preview / AWS Sidecar Standby), /site/vr-walkthrough (WebGL / Optional WebXR Preview), /site/360-tour, and /site/digital-twin (33/33 CI gates, 193 checks).",
    ],
  },
  {
    version: "v8.7.0",
    tag: "STABLE • LIVE",
    title: "Apple HIG Quiet-Luxury Design System & Universal 5-Tier Multi-Screen Shell (32 Gates / 183 Checks)",
    items: [
      "Added Apple HIG molecular design tokens (optical font-feature-settings, hairline borders, precision :focus-visible rings, reduced-motion compliance, and safe-area insets) in app/globals.css.",
      "Built 5-tier adaptive viewport support spanning <=340px watches/smart glasses (.ql-hide-micro / .ql-micro-stack), >=44px coarse-pointer touch targets, tablets, desktop, and >=1920px 4K/wall/smart-fridge displays, plus aligned root OpenGraph/Twitter metadata (32/32 CI gates, 183 checks).",
    ],
  },
  {
    version: "v8.6.0",
    tag: "STABLE • LIVE",
    title: "All-Dimension Honesty Alignment, Pitch Deck Accuracy & 3D Simulation Disclosures (31 Gates / 173 Checks)",
    items: [
      "Re-aligned /sandbox, /deck, /manual, and Hero Governance Showcase copy to Day-1 verified capabilities (existing Excel BOQs, Hinglish/offline PWA intake, Triple-Physics HTTP 423 locks, Tally XML & BSA-63 packs) while explicitly marking optional BIM/LiDAR and standby/sandbox rails.",
      "Updated /deck Slide 1 metrics dynamically, upgraded Slide 3 & 7 to current HTTP 423 / LIFE_SAFETY_LOCK / O(1) RPC architecture, added a realistic 3-stage pilot + 'What We Do Not Promise Today' boundary card on Slide 8, and added Live-Software vs. Simulated-Visual disclosures across Slide 9, WebsiteMotion, and 3D cinema beats (31/31 CI gates, 173 checks).",
    ],
  },
  {
    version: "v8.5.0",
    tag: "STABLE • LIVE",
    title: "Live O(1) Postgres Readiness Probe & Triple-Physics Hardware Probes / Edge Adapter Parity (30 Gates / 163 Checks)",
    items: [
      "Added a live non-tenant head-only Postgres probe on project_ledger_heads inside /api/v2/readiness (o1LedgerRpcStatus / o1LedgerRpcLive) and wired npm run verify:live to enforce O(1) RPC liveness on production deployments.",
      "Wired IS 6403 Geotech evaluation into evaluateHardwareBridge (MULTI_RAY_SPATIAL_SENSOR), added CURING_THERMAL_SPIKE_74C & GEOTECH_BEARING_FAILURE to HARDWARE_PROBE_CATALOG (9 presets) + Sandbox Probe Deck, and extended scripts/edge/adapters/choke-point-adapter.mjs to normalize curing-wire & piezometer field frames (30/30 CI gates, 163 checks).",
    ],
  },
  {
    version: "v8.4.0",
    tag: "STABLE • LIVE",
    title: "Prod O(1) Atomic Ledger RPC Activated, Canonical Triple-Physics Telemetry & HTTP 423 Billing UI (29 Gates / 153 Checks)",
    items: [
      "Graduated production Supabase O(1) Atomic Ledger Head-Pointer RPC (project_ledger_heads with RLS + append_project_ledger_atomic) from Roadmap IN PROGRESS to LIVE across all 8/8 public & statutory surfaces.",
      "Aligned live maturity hydration with canonical CURING_MATURITY_WIRE & THERMOCOUPLE_RTD streams, added live IS 6403 geotech hydration from telemetry & reversal-filtered ledger entries, and mounted actionable HTTP 423 write-freeze & clearsWith guidance in Measurement Book and Excel RA Bill Importer UIs (29/29 CI gates, 153 checks).",
    ],
  },
  {
    version: "v8.3.0",
    tag: "STABLE • LIVE",
    title: "Write-Time RA Bill Interlock Freeze (HTTP 423) & Live Curing-Wire Maturity Telemetry (28 Gates / 143 Checks)",
    items: [
      "Closed the write-time commercial seam: POST /api/v2/project-ledger (PERSIST_RA_BILL) now runs evaluateRaBillWriteGate() before certification and fails closed with HTTP 423 (LEDGER_TAMPER_FREEZE_BLOCKED / RA_BILL_WRITE_INTERLOCK_FROZEN) whenever chain tamper, triple-physics locks, or Signal Fusion conflicts are open.",
      "Wired live CONCRETE_MATURITY_WIRE telemetry directly into ASTM C1074 stripping & billing interlocks in liveInterlockBridge.ts, expanded npm run verify:live to audit /api/v2/project-ledger, and hardened check-manifest-sync.mjs across v7/v8 surfaces (28/28 CI gates, 143 checks).",
    ],
  },
  {
    version: "v8.2.0",
    tag: "STABLE • LIVE",
    title: "DRY Interlock Bridge, Console Parity & Automated Live-Surface Verifier (27 Gates / 133 Checks)",
    items: [
      "Refactored /api/v2/ripple-cascade onto lib/v2/liveInterlockBridge.ts so all three live governance endpoints share one reversal-filtered telemetry evaluator, and wired live interventions & RTGS Freeze status directly into /console.",
      "Added scripts/ci/verify-live-surfaces.mjs (npm run verify:live) to verify HTTP 200 public rendering, exact manifest lockstep, and sandbox-200 vs prod-401 security parity across both demo and production deployments (27/27 CI gates, 133 checks).",
    ],
  },
  {
    version: "v8.1.0",
    tag: "STABLE • LIVE",
    title: "Unified War Room, Defense Gate & BSA-63 Dossier Live Interlock Parity (26 Gates / 123 Checks)",
    items: [
      "Built lib/v2/liveInterlockBridge.ts and wired /api/v2/defense-gate + /api/v2/project-ledger/dossier so production Defense Scores, RTGS Freeze statuses, and BSA-63 statutory certificates reflect live reversal-filtered physics and Signal Fusion interlocks with zero divergence.",
      "Enabled deterministic sandbox Defense Gate hydration on /executive/war-room (strictly behind isServerSandboxMode(); prod remains fail-closed 401) so sandbox visitors can inspect live RTGS Freeze badges, the 5-scenario CausalRippleStrip Shock Switcher, and SignalFusionPanel Hardware Probes end-to-end.",
    ],
  },
  {
    version: "v8.0.0",
    tag: "STABLE • LIVE",
    title: "Hop-3 Physics/Fusion RTGS Hard-Freeze, Hostile Math Armor & 8/8 Universal Sync (25 Gates / 113 Checks)",
    items: [
      "Closed the structural-to-commercial seam: even zero-lien RA Bills now hard-freeze RTGS payout (HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT) when IS 875 crane, ASTM C1074 maturity, IS 6403 bearing/dewatering, Signal Fusion conflicts, or CPM cycles are active, surfaced via the live RTGS Payout Frozen badge in CausalRippleStrip.",
      "Hardened all three site-physics engines against hostile NaN/Infinity/negative inputs, eliminated the last hardcoded v5.9.6 stamp inside BSA-63 statutory certificates, and expanded CI manifest-sync enforcement to 8/8 surfaces across 25 gates and 113 adversarial checks.",
    ],
  },
  {
    version: "v7.9.0",
    tag: "STABLE • LIVE",
    title: "IS 6403 Geotech & Excavation Interlock + Triple-Physics Multi-Cause Cascade (24 Gates / 103 Checks)",
    items: [
      "Coupled computeIs6403GeotechSbc (bearing safety factor & groundwater factor W<=0.55) plus vernacular excavation/shoring alerts into Dynamic Ripple excavationPtwLocked with independent partial-unwind safety, 3-day SCL hindrance attribution, and substructure billing freezes.",
      "Added the Geotech SBC Hold sandbox shock scenario and Excavation / Footing PTW Locked multi-cause badge to CausalRippleStrip, verified across 10 Phase 10 adversarial checks (24/24 CI gates, 103 checks) and synced simultaneously across all 7/7 public website surfaces.",
    ],
  },
  {
    version: "v7.8.0",
    tag: "STABLE • LIVE",
    title: "Pour-to-Maturity Stripping Interlock, Reverse-Ripple Audit & Universal 7/7 Website Sync (23 Gates / 93 Checks)",
    items: [
      "Coupled ASTM C1074 concrete maturity & 70C thermal-crack checks directly into Dynamic Ripple multi-cause stripping lockouts so premature deshuttering stays blocked on partial unwind until every structural element reaches required MPa.",
      "Added explicit Hop-2 REVERSE_RIPPLE audit edges, a sandbox-only CausalRippleStrip shock switcher (Cyclone+Maturity, Day-2 Short Pour, SEOR Cert Reversal, All Clear), and expanded check-manifest-sync.mjs to enforce 7/7 public surface binding (including /) and live CI gate-count parity.",
    ],
  },
  {
    version: "v7.7.0",
    tag: "STABLE • LIVE",
    title: "Reversal-to-Fusion Reverse-Ripple, Shift Pour Isolation & Live Causal Trace Visualizer (22 Gates / 83 Checks)",
    items: [
      "Coupled Phase 4 compensating reversals into Signal Fusion and live /api/v2/signal-fusion + /api/v2/ripple-cascade APIs so reversing a mistaken certification immediately restores the discrepancy question, re-locks payout, and re-propagates the selective CPM slip (and reinstating unwinds cleanly).",
      "Added IST shift-boundary & explicit shiftKey pour isolation preventing Day-1 PLC volumes from diluting or falsely corroborating Day-2 DPR claims, and upgraded CausalRippleStrip in War Room & Console with live multi-cause crane/stripping lockout badges and Hop 1-4 counters.",
    ],
  },
  {
    version: "v7.6.0",
    tag: "STABLE • LIVE",
    title: "Deep Ripple-Wall Hardening & Phase 7 Adversarial Suite (21 Gates / 73 Checks)",
    items: [
      "Hardened Signal Fusion against out-of-order offline replay poisoning (signalId + content fingerprint dedup), added temporal superseding vs post-certification conflict invalidation, and added Kahn topological cycle detection with diamond concurrency verification.",
      "Hardened Dynamic Ripple Orchestrator with diamond NCR lien dedup, explicit multi-cause crane/stripping safety lockout tracking for partial-unwind safety, Signal Fusion Hop-2 coupling, and 1-hop input-order-invariant portfolio contagion damping.",
    ],
  },
  {
    version: "v7.5.0",
    tag: "STABLE • LIVE",
    title: "Automated 20-Gate Main-Branch CI & 2-Week Single-Floor Pilot Hardware Kit",
    items: [
      "Unified all 20 verification gates (tsc, Phases 1-6, scale/billing parity, edge outage spooling, ghost-data, banned-claims, and manifest-sync) into npm run verify:all and wired it into .github/workflows/liveview-ci.yml on main.",
      "Added scripts/edge/adapters/choke-point-adapter.mjs (hoist/CT-clamp/weighbridge normalizer), quadillar-edge.service (systemd unit), pilot.env.example, and PILOT_RUNBOOK.md for single-floor field deployment.",
    ],
  },
  {
    version: "v7.4.0",
    tag: "STABLE • LIVE",
    title: "Offline-Buffered HMAC Choke-Point Edge Gateway & Live Sandbox Probe Deck",
    items: [
      "Built zero-dependency scripts/edge/choke-point-gateway.mjs with local NDJSON disk spooling and flush-time HMAC-SHA256 signing so multi-hour site connectivity drops never trip the 300s anti-replay guard on reconnect.",
      "Mounted interactive sandbox-only Choke-Point Hardware Probes (Hoist Nominal, Hoist Overload, Mixer Power Clamp Overload, Crane Cyclone Gust) inside SignalFusionPanel using live evaluateHardwareBridge() evaluation.",
    ],
  },
  {
    version: "v7.3.0",
    tag: "STABLE • LIVE",
    title: "Sandbox Signal-Fusion Engine Fix & Choke-Point Hardware Probe Presets",
    items: [
      "Fixed HTTP 500 on demo.quadillarcontech.me /api/v2/signal-fusion by routing sandbox mode to a deterministic 5-zone Signal Fusion & selective CPM re-plan engine (zero prod DB writes; prod remains fail-closed 401).",
      "Added Hoist Overload Lockout, Hoist Nominal Trips, and Mixer Power Clamp Overload presets to HARDWARE_PROBE_CATALOG and interactive stateless Q&A resolution in SignalFusionPanel.",
    ],
  },
  {
    version: "v7.2.0",
    tag: "STABLE • LIVE",
    title: "Live Signal Fusion & Single-Question Discrepancy Inbox in War Room & Console",
    items: [
      "Built components/v2/SignalFusionPanel.tsx displaying tiered zone confidence (ACTIVITY_SENSED -> CORROBORATED -> ENGINEER_CERTIFIED), SEOR/NABL payout lock badges, and selective subcontract CPM re-plan deltas.",
      "Mounted the live-push auto-refreshing discrepancy inbox directly in /executive/war-room and /console so named roles can answer sensor-vs-DPR conflicts and seal proof straight into the SHA-256 ledger.",
    ],
  },
  {
    version: "v7.1.0",
    tag: "STABLE • LIVE",
    title: "Dynamic Website Truth System & Honest Operational Boundaries",
    items: [
      "Unified all public surfaces (/sandbox, /deck, /changelog, /manual, Sidebar, and /api/v2/readiness) onto a single platform manifest so version numbers, rail counts, and capabilities never drift stale.",
      "Published explicit engineering boundaries (1–3s connected push, 168h offline basement queue, activity ≠ structural completion, SEOR/NABL mandatory) and added automated CI checks blocking overpromises and stale versions.",
    ],
  },
  {
    version: "v7.0.0",
    tag: "STABLE • LIVE",
    title: "Choke-Point Signal Fusion, Single-Question Discrepancy Router & Selective CPM Re-Plan",
    items: [
      "Added MATERIAL_HOIST_COUNTER and POWER_CLAMP_SENSOR streams (13 total IoT categories) with hot-path telemetry ingestion and cold-path ledger escalation only on material interlocks.",
      "Built lib/v2/signalFusionEngine.ts and /api/v2/signal-fusion to score zones (ACTIVITY_SENSED -> CORROBORATED -> ENGINEER_CERTIFIED), hard-lock structural payments to SEOR+NABL, route 1 targeted question per conflict, and re-plan only affected downstream subcontracts via deterministic CPM.",
    ],
  },
  {
    version: "v6.9.0",
    tag: "STABLE • LIVE",
    title: "Zero-PII Supabase Realtime Live Push & Atomic O(1) Postgres Ledger RPC",
    items: [
      "Added REST-only Supabase Broadcast pulse publisher (zero serverless WebSocket connections) with unguessable per-project HMAC topics and live-sync status indicators in /executive/war-room and /console.",
      "Shipped atomic O(1) Postgres head-pointer migration (project_ledger_heads + append_project_ledger_atomic) with advisory + row locks and byte-for-byte SHA-256 parity with Node verification.",
    ],
  },
  {
    version: "v6.8.0",
    tag: "STABLE • LIVE",
    title: "Compensating Ledger Reversals, Maker-Checker Co-Sign & Selective Reverse-Ripple",
    items: [
      "Built append-only reversal and reinstatement workflows with separation of duties, SEOR Life-Safety Locks, 24-hour dual-sign escalation, anti-coercion churn alerts, and one-time post-certification RA Bill credit carry-forward.",
      "Verified end-to-end across a 48-check adversarial gauntlet covering hostile CSV/XLSX ingestion, Mumbai Hinglish slang, espionage attempts, 4-hop ripple storms, and balanced Tally Prime XML exports.",
    ],
  },
  {
    version: "v5.9.6",
    tag: "STABLE • LIVE",
    title: "Multi-Project Ripple Orchestration, Day-1 Ungating & 10x Scale Hardening",
    items: [
      "Ungated /materials/reconciliation and /quality/ncr for Day-1 use without requiring BIM uploads first, and added portfolio-wide cross-site contractor contagion detection.",
      "Added DEFLATE compression for BSA-63 dossier ZIPs (28 MB -> 0.36 MB) and verified 30,000 BOQ rows, 10,000 CPM/BBS rows, and 25,000 reconciliation rows under sub-second budgets.",
    ],
  },
];

export interface RoadmapWire {
  phase: string;
  status: "IN PROGRESS" | "PLANNED" | "PILOT-GATED";
  title: string;
  detail: string;
}

export const ACTIVE_ROADMAP_ITEMS: RoadmapWire[] = [
  {
    phase: "PILOT VALIDATION • FIELD TRUTH",
    status: "IN PROGRESS",
    title: "Two-Week Single-Floor Choke-Point Pilot (Hoist + Voice vs. Engineer Record)",
    detail:
      "Validate hoist trip counters, mixer/cutter power clamps, and Hindi/Hinglish voice notes against daily site engineer records on one active floor before commissioning additional sensor hardware.",
  },
  {
    phase: "EDGE TELEMETRY • HARDWARE BRIDGE",
    status: "IN PROGRESS",
    title: "Field Deployment of Offline-Buffered Choke-Point Edge Gateway (Raspberry Pi / Site Box)",
    detail:
      "Software collector (scripts/edge/choke-point-gateway.mjs) is live with crash-safe NDJSON spooling and flush-time HMAC signing; next step is pairing with physical hoist/CT-clamp Modbus adapters on a pilot floor.",
  },
  {
    phase: "COMMERCIAL SETTLEMENT • LIVE CUTOVER",
    status: "PILOT-GATED",
    title: "Controlled RazorpayX Live Escrow & eMudhra RFC 3161 Cutover",
    detail:
      "Keep MONEY_ACTIONS=false during pilot onboarding; activate live NEFT/IMPS escrow release and Indian CCA eMudhra timestamping only after signed client & lender sign-off.",
  },
];

export interface ExtraManualModule {
  name: string;
  route: string;
  gate: string;
  standard: string;
  who: string;
  simpleAction: string;
  systemOutput: string;
}

export const RECENT_MANUAL_MODULES: ExtraManualModule[] = [
  {
    name: "4-Hop Triple-Physics Causal Ripple & Lockouts",
    route: "/api/v2/ripple-cascade",
    gate: "G3 + G5 + G7",
    standard: "IS 875 + ASTM C1074 + IS 6403 + BSA-63",
    who: "SEOR / HSE / QS / Owner",
    simpleAction: "Inspect multi-cause crane, formwork stripping & excavation/footing locks, shift-isolated pour conflicts & reverse-ripples.",
    systemOutput: "4-hop causal trace with partial-unwind safety locks & deterministic SHA-256 cascade digest.",
  },
  {
    name: "Signal Fusion & Discrepancy Router",
    route: "/api/v2/signal-fusion",
    gate: "G5 + G7",
    standard: "Hot/Cold Telemetry + CPM",
    who: "Site Eng / Planner / SEOR",
    simpleAction: "Fuse hoist, power clamp, PLC & voice notes; answer single discrepancy question.",
    systemOutput: "Tiered zone confidence, SEOR payment lock & affected-subcontract re-plan.",
  },
  {
    name: "Executive Defense War Room & Reversals",
    route: "/executive/war-room",
    gate: "G0",
    standard: "Maker-Checker + Live Push",
    who: "Owner / QS / SEOR / Lender",
    simpleAction: "Monitor live defense score, cross-site contagion & co-sign compensating reversals.",
    systemOutput: "1–3s connected push updates & audit-sealed credit carry-forward.",
  },
];
