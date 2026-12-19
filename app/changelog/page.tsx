"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GitBranch,
  Presentation,
  Wrench,
} from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { WorkspaceControls } from "@/components/brand/WorkspaceControls";

const SHIPPED_RELEASES = [
  {
    version: "v5.9.4",
    tag: "STABLE • LIVE",
    title: "Mobile 60fps Scroll Polish & Statutory Export Hygiene",
    items: [
      "Eliminated mobile scroll choppiness by removing stacked backdrop-blur passes on touch chrome, replacing global transition:all with targeted color/opacity transitions, and fixing sticky-scroll overflow-x-clip in AppShell.",
      "Polished statutory BSA-63 exports: synced Section 63 certificate version header, word-wrapped full SEOR audit findings in PDF certificates, and fixed XML entity decoding for BOQ descriptions.",
    ],
  },
  {
    version: "v5.9.3",
    tag: "STABLE • LIVE",
    title: "Complete V2 Statutory Exporters (Multi-Page PDF, XLSX, Balanced Tally XML & BSA-63 ZIP)",
    items: [
      "Upgraded PDF exporter to multi-page PDF 1.4 with all BOQ rows (fixing 14-row cutoff), all Tier-1 V2 commercial/deduction lines, and clean signed SEOR release formatting.",
      "Updated Excel (.xlsx) summary and Tally Prime XML journal entries so every V2 head (Extra Items, Secured Advance, Mobilisation Interest, Material/Weighbridge/Ad-hoc recoveries, SEOR releases) reconciles with Dr === Cr = 0.00 drift.",
      "Fixed BSA-63 Dossier (.zip) download route and added Tally XML export directly on the /finance/ra-bills importer card.",
    ],
  },
  {
    version: "v5.9.2",
    tag: "STABLE • LIVE",
    title: "Tier-1 RA Bill Parity Engine & Zero-Friction Excel (.xlsx) Importer",
    items: [
      "Upgraded IS 1200 / CPWA Form 26 billing engine with part-rate differential releases, non-GST Form 26A secured advances, retention caps, mobilization interest, unsanctioned extra-item auto-exclusion, cement/steel wastage penal recovery, weighbridge short-delivery debits, and SEOR-only structural NCR hold releases.",
      "Added zero-dependency .xlsx RA Bill importer directly on /finance/ra-bills so PMCs, QSs, and LIEs can audit Excel bills on Day 1 without BIM/GFC gating.",
    ],
  },
  {
    version: "v5.9.1",
    tag: "STABLE • LIVE",
    title: "Canonical Production Schema Binding for All 8 Reconciliation Grid Shards",
    items: [
      "Mapped live Reconciliation Grid sweeps to canonical Production Supabase tables (quality_ncr_register, running_account_bills, material_weighbridge_inward, bar_bending_schedules, biometric_turnstile_events, daily_labor_muster_rolls, site_weather_telemetry, digital_permits_to_work) with automatic fallback resolution.",
    ],
  },
  {
    version: "v5.9.0",
    tag: "STABLE • LIVE",
    title: "Autonomous Sharded Cross-Tally Agent Grid, Corruption Quarantine Firewall & Synapse Dispatch Fix",
    items: [
      "Built deterministic sharded Reconciliation Grid (250 rows/page, 5,000-row shard safety cap) with a pre-math Corruption Firewall that quarantines NaN, negative, duplicate, or out-of-bounds site records before aggregation.",
      "Wired 4 cross-agent quorum tallies (Steel Clause 42, Quality-to-Payout Conflict, Biometric vs DPR Labor, Wind Safety Interlock), fixed CouncilSynapse acknowledged=false dispatch, upgraded SynapseDaemon to multi-batch fault-isolated drains, and hooked into shift-closeout cron.",
    ],
  },
  {
    version: "v5.8.9",
    tag: "STABLE • LIVE",
    title: "1:1 Audio-Caption Parity, Wind-Paused Erection, Lifts/Stairs/MEP/Hoist & Site Sensor Strip",
    items: [
      "Synced all 12 English beat captions and Quadmax dialogue lines 1:1 with the studio neural MP3 scripts.",
      "Paused structural erection smoothly during Crane TC-01 wind lockouts, fixed crane mast height jumps with damped braking, and restricted crane visibility strictly to structural hoisting (handing fit-out to an exterior Alimak hoist).",
      "Added twin lift shafts with moving cars and rooftop LMR, dog-leg staircases, color-coded MEP risers/plant (HVAC, Firefighting, Electrical, Solar PV), perimeter safety nets, bottom-anchored glazing, and an active Site Sensors strip.",
    ],
  },
  {
    version: "v5.8.8",
    tag: "STABLE • LIVE",
    title: "Silky Audio-Paced 60fps Cinema Engine, Delta-Time Camera & Zero-Flicker Transitions",
    items: [
      "Decoupled 60fps Three.js timeline updates from React state and synced each beat's 3D progression directly to MP3 playback duration, eliminating ceiling stalls, stage snaps, and 120Hz React re-renders.",
      "Added delta-time exponential camera lerping, an outer-corner North Gate waypoint, debounced ResizeObserver handling, a stable caption min-height, and clean intra-chapter override resets.",
    ],
  },
  {
    version: "v5.8.7",
    tag: "STABLE • LIVE",
    title: "Dynamic Full-Bleed 3D Stage & Hide/Show Transcription Toggle",
    items: [
      "Eliminated the blank gap above the transcription box by pinning the Three.js WebGL canvas to 100% of its flexible container so it automatically expands and shrinks with caption height and window geometry.",
      "Added a Hide/Show Text toggle in the cinema header (plus an inline Hide control and 'C' fullscreen shortcut) that seamlessly expands the 3D construction viewport into the reclaimed space.",
    ],
  },
  {
    version: "v5.8.6",
    tag: "STABLE • LIVE",
    title: "Expressive Studio Neural Voices (EN & Hinglish Same Speaker) + Hollow 3DCP Printed Room",
    items: [
      "Added pre-rendered neural MP3 voice tracks with a consistent expressive male speaker across EN and Hinglish toggles, plus authentic field ingress and Quadmax AI voices.",
      "Upgraded East 3DCP wing into an 18-course hollow concrete room with doorway, windows, interior partition, and path-tracing extruder nozzle.",
    ],
  },
  {
    version: "v5.8.5",
    tag: "STABLE • LIVE",
    title: "Speech-Paced Indian Voice Director, Self-Demonstrating Hinglish/Hindi Ingress & Live Quadmax AI Glimpse",
    items: [
      "Rebuilt cinema sequencer to pace each beat cleanly to speech completion at a calm Indian-accent tempo (0.85x), eliminating mid-sentence cutoffs, watchdog truncation, and literal symbol reading.",
      "Added hands-free self-demonstrating Voice Ingress #1 (Hinglish Basement B1 hold) and Voice Ingress #2 (Hindi North Gate steel shortage) with animated button taps and real 3D shockwave effects.",
      "Added Step 10 Live Quadmax AI Briefing where the Owner queries RA-BILL-06 holds and steel deviations aloud and Quadmax answers live while highlighting Floor 5 and North Gate in 3D.",
    ],
  },
  {
    version: "v5.8.4",
    tag: "STABLE • LIVE",
    title: "Background Voice Director, Live Word-by-Word Transcriptions & Dual Multilingual Audio Ingress",
    items: [
      "Added glitch-free CinemaAudioDirector with monotonic utterance guards, live word-by-word highlighted captions, volume/mute/replay controls, and acoustic cue chimes that narrate the entire 540-day build and verbally prompt interactive checkpoints.",
      "Added /api/v2/cinema-narration backend multilingual parser and 2 live English/Hindi/Hinglish Audio Ingress checkpoints (Basement B1 leak hold & North Gate 560kg steel deduction) with real-time 3D site shockwaves and optional live microphone capture.",
    ],
  },
  {
    version: "v5.8.3",
    tag: "STABLE • LIVE",
    title: "Guided Auto-Pause Interactive Checkpoints, Tall Portrait Phone & Zero-Gap Fullscreen Layout",
    items: [
      "Added 3 definitive Guided Interactive Checkpoints (Basement Leak, Crane Wind Stop, Floor 5 Hold) that auto-pause the 540-day film, prompt directly above the Phone/Watch with a glowing target button, trigger the live 3D site reaction on tap, and auto-resume cleanly.",
      "Removed fullscreen vertical dead space between the Office PC card and devices, placed a clear interactive hint directly above the Phone & Watch, and upgraded the Smartphone to true tall portrait proportions.",
    ],
  },
  {
    version: "v5.8.2",
    tag: "STABLE • LIVE",
    title: "Strict Portrait Fullscreen Phone, Interactive Phone/Watch-to-3D Site Controls & Plain-English UX",
    items: [
      "Locked the Smartphone mockup to strict portrait geometry (228px) inside a fixed-width right dock so fullscreen mode expands the 3D canvas cleanly without stretching the phone into landscape.",
      "Wired live Phone and Watch action buttons directly into the Three.js scene (Freeze/Resume Crane TC-01, Approve Floor 5 & Basement B1 fixes turning red holds emerald and unlocking payout, Flag North Gate truck, and Dispatch live Drone LiDAR swoops) with expanding 3D pulse waves.",
      "Simplified the header to 4 clear controls and rewrote all timeline steps and dialogue captions into zero-jargon plain English.",
    ],
  },
  {
    version: "v5.8.1",
    tag: "STABLE • LIVE",
    title: "Fixed Non-Jumping 3-Device Twin Dock, True-Contrast Phone/Watch Hardware & Voiceover Captions",
    items: [
      "Locked Desktop, Smartphone, and Smartwatch into consistent non-jumping positions with Light-Mode-proof hardware contrast and clean non-overlapping phone data cards.",
      "Moved the Story Dialogue Box beneath the 3D canvas with a live beat progress bar, optional Voiceover Narrator (SpeechSynthesis), and continuous Auto-Loop playback.",
    ],
  },
  {
    version: "v5.8.0",
    tag: "STABLE • LIVE",
    title: "Daylight Cinema, Story Dialogue Boxes, Authentic Phone/Watch Twin Screens & Orbital Camera",
    items: [
      "Rebuilt QCT-HQ-01 demo cinema with bright architectural white default theme, semantic spotlight highlighting, and non-clipping cylindrical orbital camera transitions.",
      "Added 11 plain-English documentary Story Dialogue Boxes and realistic paired Phone, Smartwatch, and Desktop data screens that auto-play cleanly with zero clutter, plus fixed /deck Slide 09 full-width alignment.",
    ],
  },
  {
    version: "v5.7.8",
    tag: "STABLE • LIVE",
    title: "Cross-Screen Responsive Cinema Director & Fullscreen Presenter Mode",
    items: [
      "Added aspect-ratio-aware Three.js FOV scaling (38-54 deg), adaptive DPR caps, and narrow-screen 3D callout decluttering so the 540-day QCT-HQ-01 cinema stays framed across ultrawide, 16:9, 4:3 projectors, short split-screens, and portrait mobile.",
      "Added container/height-aware Tabbed Dock Trays and one-click Cinema Fullscreen Presenter Mode with keyboard shortcuts (Space, Left/Right, L, R, Esc).",
    ],
  },
  {
    version: "v5.7.7",
    tag: "STABLE • LIVE",
    title: "Focus-and-Dock Multi-Window Broadcast Stage, Escalation Flowcharts & 3D World Callouts",
    items: [
      "Added Focus-and-Dock multi-window layout pairing 1 large Spotlight module (with Core Requirement and role-scoped Web/Phone/Watch views) alongside 2 interlocked Companion Windows and automatic off-stage decluttering.",
      "Added 5-step Escalation & Verification Flowcharts per lifecycle chapter and 60fps 3D-projected floating world callout labels tracking the drone, anemometer, NCR holds, and North Gate weighbridge.",
    ],
  },
  {
    version: "v5.7.6",
    tag: "STABLE • LIVE",
    title: "Site CCTV Frustums, Sensor Lifecycle Clusters & Autonomous LiDAR Drone",
    items: [
      "Added 4 perimeter CCTV poles with dynamic tilting frustums, 2 climbing edge cams, 4 pit settlement prisms, embedded ASTM C1074 slab maturity probes, IS 13311 NDT/UPV nodes, North Gate ANPR arch + 4 load-cells, TC-01 mast anemometer wind-lockout ring, and an autonomous spline-orbiting LiDAR inspection drone to the 540-day QCT-HQ-01 demo cinema.",
      "Added Field Rig 3D visibility toggle and synced hardware install/active/alert/removal strip across /sandbox, /deck (Slide 09), and /site/digital-twin.",
    ],
  },
  {
    version: "v5.7.5",
    tag: "STABLE • LIVE",
    title: "540-Day Micro-Construction 3D Cinema, Role-Scoped Multi-Device Views & Multimodal Ingestion",
    items: [
      "Built continuous 60fps Three.js InstancedMesh construction cinema engine (shoring piles, excavation, raft rebar, sequential plinth beams, floor-by-floor rebar->mould->pour->strip cycles, 3DCP robotic gantry printing, animated TC-01 crane with IS 875 wind-lockout freeze, glazing & rooftop MEP).",
      "Added live Day/Date/RL timestamp HUD, 5 RBAC stakeholder scope views (Owner, Site Engineer, SEOR/QA, QS/Finance, Lender), Desktop/Phone/Smartwatch interactive device frames, and Audio+Video+IoT multimodal ingestion strip for the QCT-HQ-01 demo.",
    ],
  },
  {
    version: "v5.7.4",
    tag: "STABLE • LIVE",
    title: "Occlusion-Free 3D Camera Cutaway & 7-Stage Project Lifecycle Time-Lapse",
    items: [
      "Added 10-angle unobstructed camera routing and dynamic line-of-sight wall cutaway translucency to the QCT-HQ-01 Three.js Digital Twin so interior core and basement elements are never blocked.",
      "Shipped the interactive 7-stage Start-to-Handover Project Time-Lapse slider across /sandbox, /deck (Slide 09), and /site/digital-twin, syncing 3D construction progression with live module halt windows.",
    ],
  },
  {
    version: "v5.7.3",
    tag: "STABLE • LIVE",
    title: "Quadmax-to-3D Spatial Ergonomics & Deep-Link Camera Focus",
    items: [
      "Wired global Quadmax (Ctrl+J) to fly the 3D Digital Twin camera directly to referenced QCT-HQ-01 elements when on /site/digital-twin, and attach one-click Inspect in 3D Twin (?focus=) deep-links from other routes.",
      "Cleared spatial focus payloads on off-topic boundary declines so non-operational prompts never trigger spatial navigation.",
    ],
  },
  {
    version: "v5.7.2",
    tag: "STABLE • LIVE",
    title: "Adaptive Light/Dark 3D Studio & Silent Backend Quadmax Routing",
    items: [
      "Synced the QCT-HQ-01 Three.js Digital Twin to render a white architectural studio in Light Theme and matte obsidian in Dark Theme.",
      "Kept specialist orchestration and telemetry strictly backend-only with a clean, label-free Quadmax interface inside /site/digital-twin.",
    ],
  },
  {
    version: "v5.7.1",
    tag: "STABLE • LIVE",
    title: "Canonical QCT-HQ-01 IFC4 Digital Twin & 5-Level Attestation Binding",
    items: [
      "Purged legacy Vanguard ghost twin from /site/digital-twin and locked it into the zero-ghost CI guardrail.",
      "Generated canonical ISO-10303-21 IFC4 asset QCT_HQ_Federated_LOD400_Arch_Str_MEP.ifc (G+8 + 2B + 3DCP R&D Wing) with SHA-256 provenance, Three.js interactive spatial twin, L0-L4 attestation inspector, and inline Quadmax swarm specialist streaming.",
    ],
  },
  {
    version: "v5.7.0",
    tag: "STABLE • LIVE",
    title: "Function-Mapped Quadmax Agent Swarm & Ergonomic Telemetry",
    items: [
      "Added Supervisor + 6 function-mapped specialist agents (QA-BIM, Site Physics, Materials/Cl.42, Commercial/Escrow, Schedule/EOT, Field/BSA-63) with deterministic sub-ms dispatch and spatial focus tags.",
      "Added B0-hardened append-only swarm telemetry migration, /api/v2/swarm-telemetry endpoint (401 fail-closed in production), and automated latency/grounding/ergonomic KPI aggregation.",
    ],
  },
  {
    version: "v5.6.9",
    tag: "STABLE • LIVE",
    title: "Fleet-Wide Gemini Model Chain Alignment & thinkingBudget Cleanup",
    items: [
      "Removed incompatible thinkingBudget: 0 from escalate-zone and vision-spoof-check, purged retired gemini-2.5-flash and overloaded gemini-3.8-flash slugs, and standardized all 9 AI routes on gemini-3.1-flash-lite -> gemini-3.5-flash-lite -> gemini-4-hydrogen.",
    ],
  },
  {
    version: "v5.6.8",
    tag: "STABLE • LIVE",
    title: "Hedged 3.2s First-Token Racing for Sub-5s Quadmax Streaming",
    items: [
      "Added hedged first-token failover in /api/v2/quadmax-chat: primary gemini-3.1-flash-lite runs solo for 3.2s before racing gemini-3.5-flash-lite, eliminating 14s tail-latency stalls.",
    ],
  },
  {
    version: "v5.6.7",
    tag: "STABLE • LIVE",
    title: "Verified Live Gemini Model Failover & Clean Streaming Config",
    items: [
      "Removed incompatible thinkingBudget: 0 and retired 2.5-* slugs from /api/v2/quadmax-chat and calibrated failover against verified low-latency AI Studio streaming models.",
    ],
  },
  {
    version: "v5.6.6",
    tag: "STABLE • LIVE",
    title: "Native AI Studio Routing for AQ.* Gemini Auth Keys",
    items: [
      "Fixed AQ.* key routing in /api/v2/quadmax-chat so Google AI Studio Free Tier keys route natively to generativelanguage.googleapis.com unless GEMINI_USE_VERTEXAI=true.",
    ],
  },
  {
    version: "v5.6.5",
    tag: "STABLE • LIVE",
    title: "Vertex AI Express Key Auto-Detection & Streaming Model Failover",
    items: [
      "Auto-detected Vertex AI Express Mode keys (AQ.*) vs Google AI Studio keys (AIza*) in /api/v2/quadmax-chat and accepted GEMINI_API_KEY / GOOGLE_API_KEY / VERTEX_API_KEY.",
      "Added multi-model streaming failover so Quadmax stays sub-second across both AI Studio and Vertex Express deployments.",
    ],
  },
  {
    version: "v5.6.4",
    tag: "STABLE • LIVE",
    title: "Quadmax Cloud-First Streaming Copilot & Strict Domain Boundary",
    items: [
      "Added streaming SSE endpoint /api/v2/quadmax-chat using DPDP-approved Gemini fast/lite failover, rate limits, and Production session auth.",
      "Flipped Quadmax orchestration from Browser-Native AI first (17s) to Cloud-First SSE streaming with multi-turn memory, Ollama LAN fallback, and offline browser fallback.",
      "Enforced strict Quadillar LiveView domain boundaries and conversational project-copilot tone across Cloud, Local Ollama, and Browser AI tiers.",
    ],
  },
  {
    version: "v5.6.3",
    tag: "STABLE • LIVE",
    title: "100% Light-Mode Primitive Parity (#0D0D10) & 40-View Mobile Crawler Sign-Off",
    items: [
      "Mapped #0D0D10 and all dark arbitrary-hex primitive card surfaces cleanly in Light Mode across NCR, Pour Cards, PTW, Weighbridge, and NDT registers.",
      "Verified 0 contrast failures, 0 CSS fixed-traps, 0 overflows, and 0 network/WebSocket errors across 40 Dark + Light 390px mobile views.",
    ],
  },
  {
    version: "v5.6.2",
    tag: "STABLE • LIVE",
    title: "Unified Dark/Light Theme Engine, Zero Fixed-Traps & Clean Sandbox Runtime",
    items: [
      "Collapsed 4 conflicting CSS theme overrides into one unified Dark/Light system synced to <html>, eliminating black-on-black inputs and contrast corruption.",
      "Removed CSS transform retention on .ql-surface-enter and moved ProjectArtifactGate sandbox pill outside transformed wrappers; fixed mobile Quadmax modal header clipping and sticky changelog overlap.",
      "Eliminated all Sandbox runtime 503/401/ws://localhost:54321 errors across RoleContext, Digital Twin, Field DPR, and Executive War Room; updated Deck metrics, Audit Vault BSA-63 wording, and Redlines mobile height.",
    ],
  },
  {
    version: "v5.6.1",
    tag: "STABLE • LIVE",
    title: "Backend Hardening — HTTP Security Headers, Outbound Timeouts & CI Lock-In",
    items: [
      "Added HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, and Permissions-Policy headers across all routes in next.config.ts.",
      "Added AbortSignal.timeout guards to outbound fetch() calls in /api/v2/voice, /api/v2/media/ai-audit, and /api/notifications/test.",
      "Replaced 5 silent catch {} blocks with structured console.warn logs and wired check-ui-trails.mjs into GitHub Actions CI.",
    ],
  },
  {
    version: "v5.6.0",
    tag: "STABLE • LIVE",
    title: "Collection 6 Governance & Closeout Sweep — Full C1–C6 UI Trail Sign-Off",
    items: [
      "Completed all 6 UI/UX button-trail collections (C1–C6) across 165 UI files: zero native browser popups, zero raw internal page reloads, and Escape-key plus backdrop dismissal on every modal and drawer including Audit Vault and Mobile Sidebar.",
      "Fixed invalid border-zinc-850 utility on As-Built COBie handover form and installed permanent static CI gate scripts/ci/check-ui-trails.mjs.",
      "Expanded automated live UI smoke verification across all 53 primary Production and Sandbox routes (133 total live verification checks).",
    ],
  },
  {
    version: "v5.5.5",
    tag: "STABLE • LIVE",
    title: "Collection 5 Engineering, Spatial & 3D BIM Button-Trail Cleanup",
    items: [
      "Upgraded all 11 raw internal <a> page links across 360° Reality Tour, 3D Digital Twin, and Site GIS to Next.js <Link> transitions and fixed concatenated file-input JSX attributes.",
      "Replaced the final 2 native browser alert() popups in LogHydrationReadingModal and PairThermocoupleNodeModal with inline error banners plus Escape-key and backdrop dismissal.",
      "Lifted ProjectArtifactGate sandbox preview pill above MobileFieldDock and expanded live UI smoke verification across all 16 Collection 5 routes (115 total live checks).",
    ],
  },
  {
    version: "v5.5.4",
    tag: "STABLE • LIVE",
    title: "Collection 4 Commercial, Billing & Contract Modal Hardening",
    items: [
      "Replaced 6 native browser alert() popups with inline error banners across AddMeasurementLineModal, AdjudicateEotModal, LogHindranceModal, OptimizeBbsModal, and ReconcileMaterialModal.",
      "Added Escape-key and backdrop click dismissal across all 7 Collection 4 commercial modals and certificate overlays, including Claims & Disputes.",
      "Expanded automated live UI smoke checks across all 10 Collection 4 commercial routes (83 total live Production and Sandbox checks).",
    ],
  },
  {
    version: "v5.5.3",
    tag: "STABLE • LIVE",
    title: "Collection 3 Field Ops, Drawers & Site Modals Button-Trail Cleanup",
    items: [
      "Upgraded 11 raw internal <a> page links across Scan-vs-BIM, Governance Hub, WhatsAppFieldCommsDrawer, and NCRDrawer to SPA Next.js <Link> transitions.",
      "Replaced native browser alert() popups with inline error banners across LogEquipmentShiftModal, RegisterPlantAssetModal, and RegisterWorkerModal.",
      "Added Escape-key and backdrop dismissal to all 8 Collection 3 modals and drawers, fixed malformed JSX attribute spacing in LiveWebcamSpoofScanner, and expanded live UI smoke verification to 40 routes.",
    ],
  },
  {
    version: "v5.5.2",
    tag: "STABLE • LIVE",
    title: "Collection 2 Entry, Auth & Core OS Button-Trail Fixes",
    items: [
      "Unified legacy /auth directly onto the hardened /login v2 session gateway and eliminated its client-only bypass.",
      "Replaced native window.confirm project-deletion dialog in UniversalOsWorkspace with an inline two-step confirmation bar.",
      "Added Escape-key and backdrop dismissal to InspectionCertificateModal and VisualProofLightbox, and upgraded all internal raw <a> reloads in /workspace and /verify/[id] to Next.js <Link>.",
    ],
  },
  {
    version: "v5.5.1",
    tag: "STABLE • LIVE",
    title: "Collection 1 Shell Button-Trail Audit & Dead-Click Elimination",
    items: [
      "Eliminated first-click and first-shortcut race conditions in CommandPalette (⌘K) and Quadmax Assistant mounting, and added hardware-ineligibility fallback plus Escape dismissal.",
      "Gated Governor simulation actions in ⌘K strictly to Sandbox mode, added missing workspace shortcuts, fixed header Sign-In routing to /login, lifted OfflineSyncBanner above MobileFieldDock, and removed unused DesktopCommandWorkspace.tsx.",
    ],
  },
  {
    version: "v5.5.0",
    tag: "STABLE • LIVE",
    title: "Shared UI Primitives, Unified Field Registers & Dead-Chrome Purge (Phase 2)",
    items: [
      "Created 6 atomic UI primitives (PageShell, StatStrip, SplitRegister, SlideOverForm, StatusDot, ToastNotice) with 1-click navigation across all 5 field registers.",
      "Rebuilt NCR Holds, Pour Cards, Permit to Work, Gate Weighbridge, and NDT Testing onto the unified split-pane and slide-over drawer system with full Supabase sync and Escrow interlock intact.",
      "Purged 8 zero-reference legacy chrome files (1,731 lines), fixed globals.css box-sizing syntax, and added a 20-route Production + Sandbox UI smoke audit.",
    ],
  },
  {
    version: "v5.4.0",
    tag: "STABLE • LIVE",
    title: "Ground-Up UI Shell Simplification (Phase 1)",
    items: [
      "Consolidated 3 colliding sticky top bars and floating theme/watermark/assistant badges into one 52px architectural header with zero overlap on desktop and mobile.",
      "Rebuilt Sidebar into 5 clean sans-serif workspaces with fixed collapsed-state icon alignment, SPA navigation for Settings, and NDT register routing.",
      "Fixed Command Palette header trigger mounting and upgraded MobileFieldDock with 5 icon-backed navigation targets.",
    ],
  },
  {
    version: "v5.3.0",
    tag: "STABLE • LIVE",
    title: "Sandbox Statutory Exports & RLS-Safe Cross-Device Live Sync",
    items: [
      "Enabled isolated QCT-HQ-01 statutory downloads (BSA Sec. 63 PDF, OpenXML .xlsx, Tally Prime XML, and BSA-63 Arbitration Dossier ZIP) on demo.quadillarcontech.me while keeping Production endpoints strictly session-locked (HTTP 401).",
      "Added RLS-safe foreground cross-device sync (tab focus, visibility resume, and 15s diff-checked heartbeat) across NCR, Pour Cards, PTW, Weighbridge, and NDT registers in Production.",
    ],
  },
  {
    version: "v5.2.1",
    tag: "STABLE • LIVE",
    title: "Zero-Migration v2 Field NCR-to-Ledger Escrow Aggregation",
    items: [
      "Wired projectLedger.ts to aggregate open field-register NCR withholding holds directly from v2_document_claims alongside Clause 42 holds, eliminating dependency on legacy public.ncr_escrow_gates.",
      "Hardened verify_v510_field_persistence.mjs with guaranteed try/finally zero-data teardown across all 27 live Production audit checks.",
    ],
  },
  {
    version: "v5.2.0",
    tag: "STABLE • LIVE",
    title: "Quadmax Phase 2: Noisy-Site Hinglish Audio & Site-Office LAN Hub",
    items: [
      "Upgraded Quadmax push-to-talk to capture compressed audio via MediaRecorder and route Production site commands through /api/v2/voice (Sarvam AI / Gemini Hinglish transcription) with automatic browser-speech fallback.",
      "Added 1-command Site-Office LAN Hub launcher (scripts/start-quadmax-lan-hub.mjs) so 2 GB site phones on Wi-Fi can share one office PC's local Gemma 4 / Qwen3.5 runtime with zero external egress.",
      "Expanded live Production automated verification suite to 27 checks covering cross-device field persistence, automatic NCR-to-escrow interlock, delegated RBAC, and red-team security.",
    ],
  },
  {
    version: "v5.1.0",
    tag: "STABLE • LIVE",
    title: "Cross-Device Supabase Field Persistence & Automatic NCR-to-Escrow Interlock",
    items: [
      "Added RBAC-enforced /api/v2/field-logs endpoint syncing NCRs, Pour Cards, Permits to Work, Gate Inward Weighbridge slips, and IS 13311 NDT readings across mobile and desktop devices in Production while preserving isolated Sandbox storage.",
      "Wired automatic NCR-to-Escrow synchronization so opening a withholding NCR locks ncr_escrow_gates and RA Bill certification immediately, and closing the NCR releases the hold to ₹0.",
      "Updated Quadmax HITL draft commits to persist directly to Supabase in Production.",
    ],
  },
  {
    version: "v5.0.4",
    tag: "STABLE • LIVE",
    title: "Complete QCT-HQ-01 Sandbox Unification & Isolated Engineering Compute",
    items: [
      "Enabled isolated Sandbox execution for CPM/Gantt, EVM S-Curve, IS 1200 e-MB & RA Bill Ledger, CPWD Clause 42 Reconciliation, Clause 10CA/10CC Escalation, SCL EOT, and IS 2502 Rebar BBS against Quadillar ConTech Headquarters (₹128.40 Cr) with zero HTTP 401 errors.",
      "Purged remaining legacy project strings across BIM Clashes, 4D Sequence Simulator, and 3D Digital Twin spatial pins while preserving all 21/21 Production security and RBAC invariants.",
      "Upgraded Next.js runtime to 16.5.2 (December 2026 security release).",
    ],
  },
  {
    version: "v5.0.3",
    tag: "STABLE • LIVE",
    title: "Quadmax Agentic Operations Assistant, Hardware Compatibility Preflight & Low-Memory Field Mode",
    items: [
      "Added opt-in Quadmax Agentic Operations Assistant controls in /settings and header bar with automatic Hardware Compatibility Preflight (auto-locks below 4 GB RAM) and live Requirements & Specs diagnostics.",
      "Implemented 4-tier hybrid execution (Tier 0 Deterministic MCP Parser, Browser-Native Local AI, OpenAI-Compatible Local/LAN Runtime for Gemma 4/Qwen3.5, and Enterprise Cloud Rail) with HITL Approval Gates and Class C governance locks.",
      "Added Low-Memory Field Optimization Mode (.ql-lite-field) and zero-idle lazy bundling so low-spec site handsets stay responsive.",
    ],
  },
  {
    version: "v5.0.2",
    tag: "STABLE • LIVE",
    title: "Quadillar ConTech Headquarters Sandbox, Light/Dark Surface Engine & Fullscreen Mode",
    items: [
      "Replaced sandbox baseline with the cross-wired Quadillar ConTech Headquarters (QCT-HQ-01, ₹128.40 Cr) engineering & commercial dataset.",
      "Shipped global Daylight Light / Matte Dark theme switching and Fullscreen Operation Mode (Shift+F / Esc) across Sandbox, Showcase, and Console routes.",
      "Standardized platform terminology across /deck, /manual, and /changelog to official AEC, ISO 19650, and CPWD conventions.",
    ],
  },
  {
    version: "v5.0.1",
    tag: "STABLE • LIVE",
    title: "Single-Repo Dual-Mode Interactive Sandbox (Quadillar ConTech Headquarters Reference Project)",
    items: [
      "Added NEXT_PUBLIC_APP_MODE=sandbox isolation layer powering demo.quadillarcontech.me directly from main.",
      "Created mathematically correlated Quadillar ConTech Headquarters (QCT-HQ-01) reference dataset across NCRs, Pour Cards, PTW, Weighbridge, NDT & 9/9 Artifact Gates.",
      "Added /sandbox Interactive Command Hub, persistent Sandbox Banner with 1-click Reset, and Preview Production Lock Gate toggle.",
    ],
  },
  {
    version: "v5.0.0",
    tag: "STABLE • LIVE",
    title: "Interactive Web Pitch Deck, Operator Manual & Logo-Only Loader System",
    items: [
      "Launched /deck with 8 interactive slides and embedded live IS/CPWD engineering calculators + browser SHA-256 sealing.",
      "Launched /manual covering all 6 stakeholder playbooks, the G0–G7 gate matrix, and 23 core modules.",
      "Added global app/loading.tsx logo-only harmonic wave loader and subtle persistent Quadillar watermark across all views.",
    ],
  },
  {
    version: "v4.9.3 – v4.9.6",
    tag: "STABLE • LIVE",
    title: "Molecular G1–G7 Artifact Gates, Fluid Brand System & Full Ghost-Data Purge",
    items: [
      "Shipped GET /api/v2/project-readiness and <ProjectArtifactGate /> with inline SHA-256 baseline uploader across 22 downstream routes.",
      "Built 2:1 isometric <QuadillarLogo /> vector mark + vector favicon + lazy Pro overlays (eliminated 4-second polling lag).",
      "Rebuilt NCR, Pour Cards, PTW, Gate Inward, and NDT views with zero legacy fixtures and expanded CI ghost-data guardrails (31 protected files).",
    ],
  },
  {
    version: "v4.7 – v4.9.2",
    tag: "STABLE • LIVE",
    title: "Hardened Security Architecture, 3-Layer Delegated RBAC & 21/21 Red-Team Suite",
    items: [
      "Enforced Primary Owner / Endorsed Admin / Custom Grants with anti-escalation and instant mid-session revocation.",
      "Locked all 30 legacy v1 APIs, enforced DPDP Gemini-only AI policy, Supabase RLS + append-only DB triggers, and MONEY_ACTIONS=false kill switch.",
      "Automated 21 live production security & RBAC tests executed on every release.",
    ],
  },
];

const UPCOMING_WIRES = [
  {
    phase: "v5.0.1 • NEXT SPRINT",
    status: "SHIPPED IN v5.0.1",
    title: "Dual-Mode Sandbox Deployment (demo.quadillarcontech.me)",
    detail:
      "Single GitHub repo powering both strict zero-ghost Production and an auto-synced Interactive Sandbox pre-loaded with one mathematically consistent reference project for investor & builder demos.",
  },
  {
    phase: "v5.1 • STRUCTURAL WIRE",
    status: "PLANNED",
    title: "Cross-Device Supabase Persistence for Field Registers + Auto NCR-to-Escrow Link",
    detail:
      "Move the 5 rebuilt field registers (NCR, Pour Cards, PTW, Weighbridge, NDT) from browser storage to unified Supabase APIs so mobile site entries sync instantaneously to desktop and automatically freeze RA Bill liens in ncr_escrow_gates.",
  },
  {
    phase: "v5.2 • SPATIAL PIPELINE",
    status: "PLANNED",
    title: "2 GB Signed Direct-to-Storage Uploads & Native IFC/GLB 3D Parser",
    detail:
      "Bypass the 4.5 MB serverless body limit via direct signed storage URLs and mount uploaded .glb/.ifc/.rvt models directly into Three.js / Autodesk APS SVF2 with automatic storey & element extraction.",
  },
  {
    phase: "v5.3 • LIVE INTEGRATIONS",
    status: "EXPERIMENTAL",
    title: "Live Meta WhatsApp HMAC, LoRaWAN Maturity Streams & RazorpayX Live Cutover",
    detail:
      "Activate live WhatsApp Cloud API field intake, physical wireless concrete temperature nodes, Upstash distributed rate limiting, and controlled live escrow settlement after pilot validation.",
  },
];

export default function ChangelogRoadmapPage() {
  const [apiVersion, setApiVersion] = useState<string>("5.0.0");

  useEffect(() => {
    fetch("/api/v2/readiness", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { apiVersion?: string } | null) => {
        if (d?.apiVersion) setApiVersion(d.apiVersion);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-zinc-100">
      <header className="relative z-30 border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-xl px-4 sm:px-8 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg border border-zinc-800 bg-zinc-950 flex items-center justify-center group">
            <QuadillarLogo size={22} mode="mark" className="text-white" strokeWidth={2.4} />
          </div>
          <span className="text-sm font-semibold tracking-tight">Patch Notes & Structural Roadmap</span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/deck"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
          >
            <Presentation className="h-3.5 w-3.5" /> Deck
          </Link>
          <Link
            href="/manual"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
          >
            <BookOpen className="h-3.5 w-3.5" /> Manual
          </Link>
          <WorkspaceControls compact />
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 transition"
          >
            Open OS <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="ql-surface-enter max-w-5xl mx-auto px-4 sm:px-8 py-10 space-y-10">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-mono text-emerald-300">
            <GitBranch className="h-3 w-3" /> Live Production Build: v{apiVersion}
          </div>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Shipped Releases & Expected Structural Upgrades
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Full engineering transparency: what is live and verified today, and the exact architectural wires queued next.
          </p>
        </div>

        {/* Upcoming Structural Upgrades */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300">
            <Wrench className="h-4 w-4" /> Expected Structural Improvements & Open Wires
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {UPCOMING_WIRES.map((u) => (
              <div
                key={u.phase}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-zinc-400">{u.phase}</span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-mono border ${
                      u.status === "IN PROGRESS"
                        ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
                        : u.status === "PLANNED"
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                        : "border-zinc-700 bg-zinc-800 text-zinc-300"
                    }`}
                  >
                    {u.status}
                  </span>
                </div>
                <h2 className="text-sm font-semibold text-white">{u.title}</h2>
                <p className="text-xs text-zinc-400 leading-relaxed">{u.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Shipped History */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-emerald-300">
            <Clock className="h-4 w-4" /> Shipped & Verified Production Releases
          </div>
          <div className="space-y-4">
            {SHIPPED_RELEASES.map((rel) => (
              <div
                key={rel.version}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold text-white">{rel.version}</span>
                    <span className="text-sm font-medium text-zinc-300">— {rel.title}</span>
                  </div>
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                    {rel.tag}
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-zinc-400">
                  {rel.items.map((it) => (
                    <li key={it} className="flex items-start gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
