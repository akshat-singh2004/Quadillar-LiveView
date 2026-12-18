---
trigger: always_on
description: Guardrails for Quadillar LiveView QCT-HQ-01 3D Cinema Time-Lapse demo development
---

# Quadillar Cinema Time-Lapse Demo Rules

1. **Demo-Only Tenant Isolation (Zero-Ghost):** All QCT-HQ-01 3D cinema assets, timelines, and stakeholder previews must remain strictly gated to `isSandboxMode() || activeProjectId === "QCT-HQ-01"`. Never render QCT-HQ-01 demo data for Production tenant projects.
2. **Backend-Only Orchestration:** Never display swarm labels, specialist agent names, or raw telemetry metrics in any UI component. Refer only to "Quadmax" or "Quadmax AI" in user-facing copy.
3. **Banned-Claims Compliance:** Never write unverified superlatives or banned claim phrases (`immutable`, `court-admissible`, `non-bypassable`, `cryptographically verified`, `tamper-proof`, `unhackable`, `guaranteed`) in UI files. Use factual terms (`SHA-256 hash-chained`, `audit-ready`, `enforced`, `server-gated`, `append-only`).
4. **Three.js 60fps Budget:** Use `THREE.InstancedMesh` for repeated elements (shoring piles, rebar, plinths, formwork moulds, glazing, sensors), keep draw calls under 100, avoid per-frame object allocations inside `requestAnimationFrame`, pause when `document.hidden`, and dispose geometries/materials/renderer on unmount.
5. **Pre-Push Verification:** Always run `check-banned-claims.mjs`, `check-no-ghost-data.mjs`, `check-ui-trails.mjs`, `npx tsc --noEmit`, and `npm run build` before committing.
