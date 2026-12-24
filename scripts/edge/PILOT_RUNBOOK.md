# Quadillar LiveView — 2-Week Single-Floor Choke-Point Pilot Runbook

## Scope (Hardware-Light First)
Validate **one active floor** using only choke-point signals against the site engineer's daily register before deploying site-wide hardware:
1. **Material Hoist Counter** (`MATERIAL_HOIST_COUNTER`) — trip count, target floor, load-cell payload kg.
2. **Mixer / Bar-Bender CT Clamp** (`POWER_CLAMP_SENSOR`) — current draw (A) and active minutes.
3. **Foreman Hindi/Hinglish Voice DPR** (`/voice`) — daily verbal progress and defect intake.

## Day 0: Site Box Setup (Raspberry Pi 4 / Spare Linux Laptop)
1. Copy `scripts/edge/pilot.env.example` to `/etc/quadillar-edge.env` and set `IOT_INGRESS_SECRET` and `PROJECT_ID`.
2. Create spool directory: `sudo mkdir -p /var/lib/quadillar-edge && sudo chown quadillar:quadillar /var/lib/quadillar-edge`.
3. Install unit: `sudo cp scripts/edge/quadillar-edge.service /etc/systemd/system/ && sudo systemctl enable --now quadillar-edge`.
4. Verify local health: `curl http://127.0.0.1:4190/health`.

## Day 1: Calibration & Outage Survival Drill
1. **Hoist Calibration:** Run 3 known loads (empty cage, half-load AAC blocks, rated 1,500 kg test) and confirm `payloadKg` within ±5% of weigh-slip.
2. **CT-Clamp Calibration:** Record idle vs. loaded mixer draw (typically 14–28A nominal) and confirm `maxSafeAmps` breaker rating.
3. **30-Minute RF Outage Test:** Disconnect site Wi-Fi/4G, post 5 test pulses via `scripts/edge/adapters/choke-point-adapter.mjs`, confirm `pendingSpool: 5` on `/health`, reconnect network, and verify flush drains to `pendingSpool: 0` with zero 300s replay rejections (signatures are computed fresh at flush time).

## Days 2–14: Daily Ground-Truth Comparison
* Compare `SignalFusionPanel` confidence tiers (`ACTIVITY_SENSED` vs. `CORROBORATED`) and any single-person discrepancy questions against the Site Engineer's manual DPR.
* **Hard Rule:** Sensor activity never authorizes structural milestone release; SEOR + physical NABL test reports remain mandatory.
