# Quadillar LiveView — Vernacular Voice-to-BIM Construction Governance OS

**Built for the Quadillar LiveView ("Build for the way India talks")**

**Live Production Deployment:** https://www.quadillarcontech.me  
**Team:** Quadillar ConTech Pvt. Ltd. — Akshat Singh Rathore (Founder & CEO) & Aryan Singh (Co-Founder & CMO)

## Why We Built This

Indian construction sites run on spoken Hindi, Hinglish, and regional dialects—not English ERP forms. That reporting gap leaks 5–12% of project cost to unverified billing padding, grade dilution, cement short-batching, and undocumented delays.

Quadillar LiveView turns natural spoken field updates dictated via **Field Voice Intake** (Hindi, Devanagari, Hinglish, or English) directly into **IFC BIM-grounded records, 5-way fraud triangulation, latching crane safety interlocks, and Bharatiya Sakshya Adhiniyam (BSA) Section 63 cryptographic proof**.

## 1-Command Quickstart (`docker compose up`)

Boots on a fresh clone with **zero external API keys** (local sandbox mode with deterministic vernacular grounding, correlated Vanguard dataset, and full verification APIs):

```bash
git clone https://github.com/akshat-singh2004/Quadillar-LiveView.git
cd Quadillar-LiveView
docker compose up --build
```

Open **http://localhost:3000** — and open **http://localhost:3000/voice** for the Field Voice Intake Vernacular Field Command Hub.

### Local Development (without Docker)

```bash
npm install --legacy-peer-deps
cp .env.example .env.local
npm run dev
```

## Core Architecture (Verified in Codebase)

| Stage | Capability | Codebase Source |
| :--- | :--- | :--- |
| **1. Vernacular Voice-to-BIM** | Grounds Hindi, Devanagari, Hinglish, and English dictation via Field Voice Intake into IFC elements (`IfcBeam`, `IfcSlab`, `IfcColumn`, `IfcFooting`), resolves self-corrections, and rejects non-construction chatter. | `lib/domain/vernacularGroundingEngine.ts`, `app/api/field/ground/route.ts` |
| **2. 5-Way Triangulation & Salami-Drift** | Cross-checks BIM volume, batching plant, weighbridge, cube strength, and billing; freezes escrow (`HTTP 422`) on ghost billing and slow-bleed rolling-window micro-padding. | `lib/domain/triangulationEngine.ts`, `lib/domain/salamiDriftDetector.ts` |
| **3. Latching Safety Interlocks** | Enforces IS 875 Part 3 tower crane wind lockout (>= 15.0 m/s) with stateful hysteresis latching until explicit manual clearance. | `lib/engines/molecularGovernor.ts`, `lib/server/windLatchStore.ts` |
| **4. HMAC IoT Ingress** | Hardware-ready webhook gateway (`x-iot-signature` + replay guard + sensor bounds quarantine) for weighbridges, batching PLCs, anemometers, and crane LMIs. | `lib/domain/iotTelemetryBridge.ts`, `app/api/telemetry/ingress/route.ts` |
| **5. BSA Section 63 Forensic Proof** | SHA-256 hash-chained ledger, sealed forensic dossier export (`/api/audit/dossier`), and offline zero-server Web Crypto verifier (`/closeout/verify-dossier`). | `lib/domain/forensicDossier.ts`, `app/closeout/verify-dossier/page.tsx` |
| **6. Strict RBAC & Security** | Server-stamped Supabase JWT claims (`DIRECTOR`, `SITE_ENGINEER`, `AUDITOR`), step-up PINs, SQLi/path-traversal guards, and rate limiting. | `lib/server/authSession.ts`, `lib/server/securityGuard.ts` |

## Environment Variables & API Keys

All variables are documented in [`.env.example`](./.env.example). **None are required to boot via `docker compose up`**—every external service degrades gracefully to deterministic local engines.

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY` | Optional | Live Gemini LLM vernacular extraction & QUADMAX queries (deterministic parser runs if unset). |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Optional | Persistent Postgres ledger, JWT auth, and SHA-256 evidence storage. |
| `REQUIRE_SUPABASE_AUTH` | Optional (`false` local / `true` prod) | Enforces strict Supabase JWT verification on write/admin routes. |
| `DIRECTOR_ACTION_PIN`, `SITE_ENGINEER_PIN`, `AUDITOR_ACCESS_PIN` | Optional | Step-up RBAC PINs (local sandbox defaults: 4220 / 1122 / 3344). |
| `IOT_INGRESS_SECRET` | Optional | HMAC-SHA256 secret for edge telemetry verification. |
| `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY` | Optional | Multi-model LLM router fallbacks. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional | Distributed rate limiting (in-memory fallback if unset). |
| `RESEND_API_KEY`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Optional | Outbound critical breach email & WhatsApp alerts. |

## Automated Verification Suites

```bash
npx tsx scripts/verify-vernacular-grounding.ts
npx tsx scripts/verify-triangulation-ledger.ts
npx tsx scripts/verify-sprint19b-hardening.ts
npx tsx scripts/verify-forensic-dossier.ts
npx tsx scripts/verify-offline-verifier.ts
npx tsx scripts/chaos-stress-test.ts
```
