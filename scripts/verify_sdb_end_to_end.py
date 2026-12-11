from __future__ import annotations

import base64
import io
import json
import struct
import sys
import time
import urllib.error
import urllib.request
import zipfile
import zlib
from pathlib import Path

BASE = "https://quadillar-live-view.vercel.app"
PROJECT = "sdb-dream-city-surat"
CLEAN_ESCROW_PROJECT = "sdb-tower-5-clean-escrow"

passed = 0
failed = 0


def check(name: str, condition: bool, detail: str = "") -> None:
    global passed, failed
    if condition:
        passed += 1
        print(f"  [PASS] {name}" + (f" -> {detail}" if detail else ""), flush=True)
    else:
        failed += 1
        print(f"  [FAIL] {name}" + (f" -> {detail}" if detail else ""), flush=True)


def post_json(path: str, payload: dict, timeout: int = 180) -> tuple[int, dict]:
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"raw": raw[:300]}


def get_raw(path: str, timeout: int = 60) -> tuple[int, bytes]:
    try:
        with urllib.request.urlopen(BASE + path, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def tiny_png_b64(rgb: tuple[int, int, int]) -> str:
    r, g, b = rgb
    rows = [bytes([0] + [r, g, b] * 64) for _ in range(64)]
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", 64, 64, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(b"".join(rows)))
        + chunk(b"IEND", b"")
    )
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")


print("=== 0) WAITING FOR COMMIT 5c24793 (14-BUG FIX) ON VERCEL PRODUCTION ===", flush=True)
for attempt in range(1, 30):
    st, probe = post_json("/api/quality/nabl-verify", {
        "projectId": PROJECT,
        "elementTag": "SDB-PROBE-SCATTER",
        "ulrRawOrQrText": "https://nabl-india.org/verify?ulr=TC1089123000004801F",
        "reportDateIso": "2023-03-14",
    "pourDateIso": "2023-02-14",
        "concreteGrade": "M30",
        "testAgeDays": 28,
        "cubeStrengthsMpa": [32.0, 35.0, 38.0],
    })
    chk = probe.get("verdict", {}).get("is456Check", {})
    if "maxIndividualVariationPct" in chk and isinstance(probe.get("persistence", {}).get("chainSeq"), int):
        print(f"Production 5c24793 LIVE on attempt {attempt}! (chainSeq={probe['persistence']['chainSeq']})", flush=True)
        break
    print(f"  attempt {attempt}/29 -> waiting for new build (keys={list(chk.keys())[:4]})...", flush=True)
    time.sleep(5)
else:
    print("[ABORT] Timed out waiting for Vercel deployment 5c24793.", flush=True)
    sys.exit(1)

print("\n=== PHASE 2: LORAWAN ASTM C1074 CONCRETE MATURITY & IS 456 Cl. 11.3.1 ===", flush=True)
st, r_raft = post_json("/api/telemetry/lorawan-maturity", {
    "projectId": PROJECT,
    "pourId": "POUR-SDB-T5-RAFT",
    "elementClass": "BEAM_SOFFIT",
    "concreteGrade": "M50",
    "devEui": "a84041000181s001",
    "samples": [
        {"elapsedHours": 0, "coreTempC": 32.0, "surfaceTempC": 29.0},
        {"elapsedHours": 18, "coreTempC": 76.2, "surfaceTempC": 47.5},
        {"elapsedHours": 36, "coreTempC": 68.0, "surfaceTempC": 43.0},
    ],
})
mv = r_raft.get("verdict", {})
mp = r_raft.get("persistence", {})
check(
    "2.1 Mass Raft Thermal Shock (76.2C / dT=28.7C)",
    st == 409
    and mv.get("deshutteringDecision") == "THERMAL_CRACK_INTERVENTION"
    and abs(mv.get("metrics", {}).get("peakCoreTempC", 0) - 76.2) < 0.05
    and abs(mv.get("metrics", {}).get("maxThermalDifferentialC", 0) - 28.7) < 0.05
    and mp.get("persistedEscrowGate") is True
    and mp.get("persistedChain") is True,
    f"HTTP {st} | {mv.get('deshutteringDecision')} | peak={mv.get('metrics',{}).get('peakCoreTempC')}C dT={mv.get('metrics',{}).get('maxThermalDifferentialC')}C | lock={mp.get('ncrId')}",
)

st, r_slab = post_json("/api/telemetry/lorawan-maturity", {
    "projectId": PROJECT,
    "pourId": "POUR-SDB-T5-L07-SLAB",
    "elementClass": "SLAB_SOFFIT",
    "concreteGrade": "M35",
    "devEui": "a84041000181s002",
    "samples": [
        {"elapsedHours": 0, "coreTempC": 30.0, "surfaceTempC": 28.0},
        {"elapsedHours": 24, "coreTempC": 52.0, "surfaceTempC": 40.0},
        {"elapsedHours": 72, "coreTempC": 39.0, "surfaceTempC": 32.0},
        {"elapsedHours": 120, "coreTempC": 33.0, "surfaceTempC": 29.0},
    ],
})
mv = r_slab.get("verdict", {})
check(
    "2.2 M35 SLAB_SOFFIT 120h (M=6096.0 C-hr, Est=31.07 MPa)",
    st == 200
    and mv.get("deshutteringDecision") == "APPROVE_DESHUTTERING"
    and abs(mv.get("metrics", {}).get("nurseSaulMaturityDegCHr", 0) - 6096.0) < 0.2
    and abs(mv.get("metrics", {}).get("estimatedStrengthMpa", 0) - 31.07) < 0.1
    and mv.get("metrics", {}).get("minCuringHoursRequired") == 72,
    f"HTTP {st} | M={mv.get('metrics',{}).get('nurseSaulMaturityDegCHr')} | Est={mv.get('metrics',{}).get('estimatedStrengthMpa')} MPa (req {mv.get('metrics',{}).get('requiredStrippingMpa')})",
)

st, r_beam = post_json("/api/telemetry/lorawan-maturity", {
    "projectId": PROJECT,
    "pourId": "POUR-SDB-T5-L07-BEAM",
    "elementClass": "BEAM_SOFFIT",
    "concreteGrade": "M35",
    "devEui": "a84041000181s003",
    "samples": [
        {"elapsedHours": 0, "coreTempC": 30.0, "surfaceTempC": 28.0},
        {"elapsedHours": 24, "coreTempC": 52.0, "surfaceTempC": 40.0},
        {"elapsedHours": 72, "coreTempC": 39.0, "surfaceTempC": 32.0},
        {"elapsedHours": 120, "coreTempC": 33.0, "surfaceTempC": 29.0},
    ],
})
mv = r_beam.get("verdict", {})
check(
    "2.3 Bug #3 Guard: Same 120h pour as BEAM_SOFFIT blocked (<168h IS 456 floor)",
    st == 409
    and mv.get("deshutteringDecision") == "HOLD_FORMWORK_CURING"
    and mv.get("metrics", {}).get("minCuringHoursRequired") == 168,
    f"HTTP {st} | {mv.get('deshutteringDecision')} | minHours={mv.get('metrics',{}).get('minCuringHoursRequired')}",
)

print("\n=== PHASE 3A: BATCHING PLANT PLC + WEIGHBRIDGE (LOCAL MOLECULAR MATH) ===", flush=True)
sys.path.insert(0, str(Path("iot-plc-bridge").resolve()))
from batching_plc_bridge import decode_and_audit_registers

# Regs: [id, grade, cement, water, agg20, agg10, sand, admix_g, vol_x100, gross_10kg, tare_10kg]
b501 = decode_and_audit_registers([501, 40, 410, 156, 680, 440, 710, 4000, 700, 2884, 1210], PROJECT, "127.0.0.1:5020", 1)
b502 = decode_and_audit_registers([502, 40, 315, 175, 690, 450, 766, 4000, 700, 2642, 1210], PROJECT, "127.0.0.1:5020", 1)
check(
    "3A.1 PLC Batch SDB-B501 Compliant M40 (W/C=0.380, 6.98m3)",
    b501["gate_decision"] == "RELEASE_POUR_PERMIT" and abs(b501["plc_mix_per_m3"]["wc_ratio"] - 0.380) < 0.002,
    f"{b501['gate_decision']} | W/C={b501['plc_mix_per_m3']['wc_ratio']} | actual={b501['weighbridge_triangulation']['actual_volume_m3']} m3",
)
check(
    "3A.2 PLC Batch SDB-B502 Diluted Ghost Pour (W/C=0.556, Hold=INR 52,500)",
    b502["gate_decision"] == "HOLD_ESCROW_NCR"
    and abs(b502["plc_mix_per_m3"]["wc_ratio"] - 0.556) < 0.002
    and b502["weighbridge_triangulation"]["ghost_shortfall_m3"] > 1.0
    and b502["financial_impact"]["recommended_escrow_hold_inr"] == 52500.0,
    f"{b502['gate_decision']} | W/C={b502['plc_mix_per_m3']['wc_ratio']} | short={b502['weighbridge_triangulation']['ghost_shortfall_m3']} m3 | hold=INR {b502['financial_impact']['recommended_escrow_hold_inr']}",
)

print("\n=== PHASE 3B: GSTN E-WAY + ULIP (VAHAN / FASTAG / MOD-36 GSTIN / TARE) ===", flush=True)
valid_ulip_payload = {
    "projectId": PROJECT,
    "grnRef": "GRN-SDB-0412",
    "materialCategory": "TMT_STEEL",
    "hsnCode": "72142090",
    "supplierGstin": "24AAACP1234A1ZB",
    "ewayBillNo": "421890441288",
    "ewayValidUntilUtc": "2026-12-20T18:00:00Z",
    "ewayDeclaredQtyKg": 24500,
    "ewayInvoiceValueInr": 1421000,
    "vehiclePlateNo": "GJ05BT8821",
    "gateEntryUtc": "2026-12-10T06:00:00Z",
    "weighbridgeGrossKg": 34620,
    "weighbridgeTareKg": 10200,
    "vahanProfile": {
        "registrationNo": "GJ05BT8821",
        "vehicleClass": "HGV 12-Wheeler",
        "gvwKg": 35000,
        "unladenKg": 10200,
        "fitnessValidUntilIso": "2027-08-30",
        "rcStatus": "ACTIVE",
    },
    "fastagCrossings": [
        {"tollPlazaName": "Bharthan Toll Plaza NH-48", "crossedAtUtc": "2026-12-10T05:00:00Z", "distanceToSiteKm": 42}
    ],
}
st, r_u_ok = post_json("/api/supply-chain/eway-ulip-audit", valid_ulip_payload)
uv = r_u_ok.get("verdict", {})
check(
    "3B.1 Valid Hazira->Khajod TMT (Mod-36 GSTIN 24AAACP1234A1ZB, 42.0 km/h)",
    st == 200
    and uv.get("gateDecision") == "RELEASE_GRN_GATE"
    and uv.get("triangulation", {}).get("gstinValid") is True
    and abs((uv.get("triangulation", {}).get("impliedTransitSpeedKmph") or 0) - 42.0) < 0.1,
    f"HTTP {st} | {uv.get('gateDecision')} | net={uv.get('triangulation',{}).get('netWeighbridgeKg')} kg | speed={uv.get('triangulation',{}).get('impliedTransitSpeedKmph')} km/h",
)

# Bug #6: Bad GSTIN check digit
bad_gstin = dict(valid_ulip_payload, grnRef="GRN-SDB-BADGST", supplierGstin="24AAACP1234A1Z9")
st, r_u_gst = post_json("/api/supply-chain/eway-ulip-audit", bad_gstin)
uv = r_u_gst.get("verdict", {})
check(
    "3B.2 Bug #6 Guard: Mod-36 GSTIN Checksum Catches Forged Digit ('9' vs 'B')",
    st == 409
    and uv.get("triangulation", {}).get("gstinValid") is False
    and uv.get("financialImpact", {}).get("recommendedPaymentHoldInr") == 1421000,
    f"HTTP {st} | flags={uv.get('fraudFlags', [''])[0][:72]}",
)

# Bug #4 & #5: Cloned plate + Tare tampering + 336 km/h FASTag -> full 100% hold
fraud_ulip = {
    "projectId": PROJECT,
    "grnRef": "GRN-SDB-0413",
    "materialCategory": "TMT_STEEL",
    "hsnCode": "72142090",
    "supplierGstin": "24AAACP1234A1ZB",
    "ewayBillNo": "421890441299",
    "ewayValidUntilUtc": "2026-12-20T18:00:00Z",
    "ewayDeclaredQtyKg": 22000,
    "ewayInvoiceValueInr": 1276000,
    "vehiclePlateNo": "GJ05CU4190",
    "gateEntryUtc": "2026-12-10T06:00:00Z",
    "weighbridgeGrossKg": 24900,
    "weighbridgeTareKg": 4500,  # Tampered tare vs 6100 unladen (26.2% off)
    "vahanProfile": {
        "registrationNo": "GJ05CU9999",  # Cloned/swapped plate mismatch
        "vehicleClass": "MGV 6-Wheeler",
        "gvwKg": 16200,
        "unladenKg": 6100,
        "fitnessValidUntilIso": "2027-08-30",
        "rcStatus": "ACTIVE",
    },
    "fastagCrossings": [
        {"tollPlazaName": "Bharuch NH-48 Toll", "crossedAtUtc": "2026-12-10T05:40:00Z", "distanceToSiteKm": 112}
    ],
}
st, r_u_fr = post_json("/api/supply-chain/eway-ulip-audit", fraud_ulip)
uv = r_u_fr.get("verdict", {})
check(
    "3B.3 Bugs #4/#5 Guard: Cloned Plate + Tare Tampering + 336 km/h -> 100% Hold",
    st == 409
    and uv.get("gateDecision") == "HOLD_PAYMENT_FRAUD_ALERT"
    and abs((uv.get("triangulation", {}).get("impliedTransitSpeedKmph") or 0) - 336.0) < 0.2
    and uv.get("triangulation", {}).get("tareDeviationPct", 0) > 25.0
    and uv.get("financialImpact", {}).get("recommendedPaymentHoldInr") == 1276000
    and r_u_fr.get("persistence", {}).get("persistedEscrowGate") is True,
    f"HTTP {st} | speed={uv.get('triangulation',{}).get('impliedTransitSpeedKmph')} km/h | tareDev={uv.get('triangulation',{}).get('tareDeviationPct')}% | hold=INR {uv.get('financialImpact',{}).get('recommendedPaymentHoldInr')}",
)

print("\n=== PHASE 3C: NABL ULR ANTI-FRAUD & IS 456:2000 AMD.4 TABLE 11 ===", flush=True)
st, r_n_ok = post_json("/api/quality/nabl-verify", {
    "projectId": PROJECT,
    "elementTag": "SDB-T5-C14",
    "ulrRawOrQrText": "https://nabl-india.org/verify?ulr=TC1089123000004812F",
    "reportDateIso": "2023-03-14",
    "pourDateIso": "2023-02-14",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [44.8, 45.6, 44.2],
})
nv = r_n_ok.get("verdict", {})
check(
    "3C.1 Valid M40 Cube Set (Mean 44.87 >= 44.0 MPa)",
    st == 200 and nv.get("gateDecision") == "RELEASE_MILESTONE" and abs(nv.get("is456Check", {}).get("meanMpa", 0) - 44.87) < 0.02,
    f"HTTP {st} | Mean={nv.get('is456Check',{}).get('meanMpa')} MPa (req {nv.get('is456Check',{}).get('requiredMeanMpa')})",
)

st, r_n_sc = post_json("/api/quality/nabl-verify", {
    "projectId": PROJECT,
    "elementTag": "SDB-T5-C15-SCATTER",
    "ulrRawOrQrText": "TC1089123000004813F",
    "reportDateIso": "2023-03-14",
    "pourDateIso": "2023-02-14",
    "concreteGrade": "M30",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [32.0, 35.0, 38.0],
})
nv = r_n_sc.get("verdict", {})
check(
    "3C.2 Bug #1 Guard: M30 [32,35,38] (8.57% individual var <= 15% passes IS 456 Cl.15.4)",
    st == 200
    and nv.get("gateDecision") == "RELEASE_MILESTONE"
    and abs(nv.get("is456Check", {}).get("maxIndividualVariationPct", 0) - 8.57) < 0.05,
    f"HTTP {st} | maxVar={nv.get('is456Check',{}).get('maxIndividualVariationPct')}% | {nv.get('gateDecision')}",
)

st, r_n_a4 = post_json("/api/quality/nabl-verify", {
    "projectId": PROJECT,
    "elementTag": "SDB-T2-C09-AMD4",
    "ulrRawOrQrText": "TC1089123000004814F",
    "reportDateIso": "2023-03-14",
    "pourDateIso": "2023-02-14",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [43.0, 43.2, 43.4],
})
nv = r_n_a4.get("verdict", {})
check(
    "3C.3 Bug #2 Guard: M40 Mean 43.2 < 44.0 Amd.4 single-sample limit -> HOLD",
    nv.get("gateDecision") == "HOLD_ESCROW_NCR" and nv.get("is456Check", {}).get("requiredMeanMpa") == 44,
    f"HTTP {st} | Mean={nv.get('is456Check',{}).get('meanMpa')} < Req={nv.get('is456Check',{}).get('requiredMeanMpa')} -> {nv.get('gateDecision')}",
)

st, r_n_fg = post_json("/api/quality/nabl-verify", {
    "projectId": PROJECT,
    "elementTag": "SDB-T2-W08",
    "ulrRawOrQrText": "TC1089121000000000P",
    "reportDateIso": "2023-03-14",
    "pourDateIso": "2023-02-14",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [35.2, 39.8, 42.1],
})
nv = r_n_fg.get("verdict", {})
check(
    "3C.4 Forged ULR (Year Mismatch + Zero Serial + Partial 'P') + Failed M40 -> LOCKED",
    nv.get("gateDecision") == "HOLD_ESCROW_NCR"
    and len(nv.get("fraudFlags", [])) >= 3
    and r_n_fg.get("persistence", {}).get("persistedEscrowGate") is True,
    f"flags={len(nv.get('fraudFlags', []))} | lock={r_n_fg.get('persistence',{}).get('ncrId')}",
)

print("\n=== PHASE 4: VERNACULAR VOICE-TO-BIM & 9-TOWER IDENTICAL-UNIT SPATIAL LOCK ===", flush=True)
st, r_v_ok = post_json("/api/vernacular/sarvam-log", {
    "project_id": PROJECT,
    "transcript": "Tower 5 core wall checked, koi honeycombing ya crack nahi hai, water curing done properly",
})
vg = r_v_ok.get("grounded", {})
check(
    "4.1 Bug #9 Guard: Hinglish Clean Sign-Off ('koi honeycombing nahi hai, water curing') -> LOG_ONLY",
    st == 200
    and vg.get("extracted", {}).get("defectCategory") == "COMPLIANT_INSPECTION_SIGNOFF"
    and vg.get("extracted", {}).get("actionRequired") == "LOG_ONLY"
    and r_v_ok.get("persistence", {}).get("persistedEscrowGate") is False,
    f"{vg.get('extracted',{}).get('defectCategory')} | {vg.get('extracted',{}).get('actionRequired')}",
)

st, r_v_ncr = post_json("/api/vernacular/sarvam-log", {
    "project_id": PROJECT,
    "transcript": "Sir, Tower 7 core wall shuttering kholne par 26 mm bulge aur M40 concrete mein honeycombing dikh rahi hai",
})
vg = r_v_ncr.get("grounded", {})
check(
    "4.2 Bug #10 Guard: Tower 7 M40 26mm Bulge -> CRITICAL_NCR + Zero Foreign GUID Leakage",
    st == 200
    and vg.get("extracted", {}).get("concreteGrade") == "M40"
    and vg.get("extracted", {}).get("measuredDeviationMm") == 26
    and vg.get("extracted", {}).get("actionRequired") == "HOLD_ESCROW_NCR"
    and vg.get("bimGrounding", {}).get("matchedGlobalIds") == []
    and r_v_ncr.get("persistence", {}).get("persistedEscrowGate") is True,
    f"grade={vg.get('extracted',{}).get('concreteGrade')} delta={vg.get('extracted',{}).get('measuredDeviationMm')}mm | lock={r_v_ncr.get('persistence',{}).get('ncrId')}",
)

st3, r_vis3 = post_json("/api/vision/burst-dispatch", {
    "task": "AUDIT_4K_DEFECTS",
    "project_id": PROJECT,
    "unit_id": "SDB-T3-L08-O304",
    "gps_lock": "21.10910, 72.79480 (±4m)",
    "image_b64": tiny_png_b64((170, 95, 80)),
})
st7, r_vis7 = post_json("/api/vision/burst-dispatch", {
    "task": "AUDIT_4K_DEFECTS",
    "project_id": PROJECT,
    "unit_id": "SDB-T7-L08-O304",
    "gps_lock": "21.11020, 72.79610 (±4m)",
    "image_b64": tiny_png_b64((170, 95, 80)),
})
check(
    "4.3 Identical Offices (T3-O304 vs T7-O304) Sealed Separately to Modal + Supabase Chain",
    st3 == 200 and st7 == 200
    and r_vis3.get("persistence", {}).get("persistedChain") is True
    and r_vis7.get("persistence", {}).get("persistedChain") is True
    and r_vis3.get("persistence", {}).get("chainSeq") != r_vis7.get("persistence", {}).get("chainSeq"),
    f"T3 seq={r_vis3.get('persistence',{}).get('chainSeq')} ({r_vis3.get('runtime_sec')}s) | T7 seq={r_vis7.get('persistence',{}).get('chainSeq')} ({r_vis7.get('runtime_sec')}s)",
)

print("\n=== PHASE 5: RFC 3161 LEGAL NOTARY & FAIL-CLOSED RAZORPAYX ESCROW ===", flush=True)
defect_hash = r_n_fg.get("verdict", {}).get("evidenceSha256") or ("a" * 64)
st, r_tsa = post_json("/api/evidence/timestamp", {"projectId": PROJECT, "sha256Hex": defect_hash})
check(
    "5.1 Live RFC 3161 TSA Notary (BSA Sec. 63 Proof Bound)",
    st == 200
    and r_tsa.get("ok") is True
    and r_tsa.get("digestBoundInToken") is True
    and r_tsa.get("nonceBoundInToken") is True
    and r_tsa.get("persistence", {}).get("persistedChain") is True,
    f"{r_tsa.get('tsaProvider')} | {r_tsa.get('tsrTokenBytes')}B | seq={r_tsa.get('persistence',{}).get('chainSeq')}",
)

# Bug #13 Attack Test: Spoof CLEARED + lien=0 against project that HAS active LOCKED rows in Supabase
st, r_esc_blk = post_json("/api/escrow-gate/razorpayx", {
    "projectId": PROJECT,
    "milestoneId": "SDB-RA-18",
    "milestoneLabel": "SDB Tower 2 & 5 Superstructure RA-18",
    "contractorName": "PSP Projects Ltd.",
    "fundAccountId": "fa_sdb_psp_001",
    "amountInr": 4500000,
    "gateStatus": "CLEARED",        # Deliberate client spoof
    "withholdingLienInr": 0,        # Deliberate client spoof
    "openNcrIds": [],               # Deliberate client spoof
    "evidenceSha256": defect_hash,
    "rfc3161TokenSha256": r_tsa.get("tsrTokenSha256"),
})
check(
    "5.2 Bug #13 Guard: Client Spoof 'CLEARED' Overridden by Live Supabase LOCKED Gates -> HTTP 409",
    st == 409
    and r_esc_blk.get("decision") == "BLOCKED_BY_ESCROW_GATE"
    and r_esc_blk.get("withholdingLienInr", 0) > 0,
    f"HTTP {st} | {r_esc_blk.get('decision')} | liveLiens=INR {r_esc_blk.get('withholdingLienInr'):,}",
)

# Clean project disbursement with valid RFC 3161 proof
st, r_esc_ok = post_json("/api/escrow-gate/razorpayx", {
    "projectId": CLEAN_ESCROW_PROJECT,
    "milestoneId": f"SDB-T5-RA-{int(time.time()) % 100000}",
    "milestoneLabel": "SDB Tower 5 Verified Release",
    "contractorName": "PSP Projects Ltd.",
    "fundAccountId": "fa_sdb_psp_001",
    "amountInr": 4500000,
    "gateStatus": "CLEARED",
    "withholdingLienInr": 0,
    "openNcrIds": [],
    "evidenceSha256": defect_hash,
    "rfc3161TokenSha256": r_tsa.get("tsrTokenSha256"),
})
check(
    "5.3 Clean-Project Escrow Disbursement + Idempotent UTR + Chain Seal",
    st == 200
    and r_esc_ok.get("ok") is True
    and bool(r_esc_ok.get("utr"))
    and r_esc_ok.get("persistence", {}).get("persistedChain") is True,
    f"HTTP {st} | {r_esc_ok.get('decision')} | UTR={r_esc_ok.get('utr')}",
)

print("\n=== PHASE 6 & 7: REVIT BCF 3.0 HANDOVER & BSA-63 HASH-CHAIN INTEGRITY ===", flush=True)
st_bcf, bcf_bytes = get_raw("/api/quality/bcf-export")
bcf_names = []
if st_bcf == 200:
    with zipfile.ZipFile(io.BytesIO(bcf_bytes)) as zf:
        bcf_names = zf.namelist()
check(
    "6.1 buildingSMART BCF 3.0 .bcfzip Archive Integrity",
    st_bcf == 200 and "bcf.version" in bcf_names and any(n.endswith(".bcf") for n in bcf_names),
    f"HTTP {st_bcf} | {len(bcf_bytes)} bytes | entries={bcf_names}",
)

st_c1, raw_c1 = get_raw(f"/api/audit/verify-chain?projectId={PROJECT}")
c1 = json.loads(raw_c1.decode("utf-8"))
v1 = c1.get("verification", {})
check(
    "7.1 Bug #14 Guard: Cryptographic Hash Chain Intact on Supabase (All Governance Audits Linked)",
    st_c1 == 200
    and c1.get("storageMode") == "supabase"
    and v1.get("valid") is True
    and v1.get("checkedEvents", 0) >= 12,
    f"storage={c1.get('storageMode')} | valid={v1.get('valid')} | checkedEvents={v1.get('checkedEvents')} | headSeq={v1.get('headSeq')}",
)

st_c2, raw_c2 = get_raw(f"/api/audit/verify-chain?projectId={PROJECT}&simulateTamper=1")
c2 = json.loads(raw_c2.decode("utf-8"))
v2 = c2.get("verification", {})
check(
    "7.2 Cryptographic Tamper Detection (+1 INR Mutation Caught Immediately)",
    st_c2 == 200 and v2.get("valid") is False and "TAMPER DETECTED" in str(v2.get("reason", "")),
    f"valid={v2.get('valid')} | tamperedSeq={v2.get('tamperedSeq')} | {str(v2.get('reason',''))[:72]}",
)

print(f"\n============================================================", flush=True)
print(f"SURAT DIAMOND BOURSE END-TO-END AUDIT: {passed} PASSED / {failed} FAILED", flush=True)
print(f"============================================================", flush=True)
sys.exit(0 if failed == 0 else 1)
