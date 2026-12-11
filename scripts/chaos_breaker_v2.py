from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

BASE = "https://quadillar-live-view.vercel.app"
CHAOS_PROJ = "sdb-chaos-v2"

broken_list: list[str] = []
crashes_500: list[str] = []
held_firm: list[str] = []


def post_raw(path: str, payload: object, timeout: int = 90) -> tuple[int, dict]:
    body = payload if isinstance(payload, (bytes, bytearray)) else json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        BASE + path,
        data=bytes(body),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            txt = r.read().decode("utf-8", errors="replace")
            try:
                return r.status, json.loads(txt)
            except Exception:
                return r.status, {"raw": txt[:250]}
    except urllib.error.HTTPError as e:
        txt = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(txt)
        except Exception:
            return e.code, {"raw": txt[:250]}
    except Exception as e:
        return 0, {"exception": str(e)}


def get_json(path: str, timeout: int = 60) -> tuple[int, dict]:
    try:
        with urllib.request.urlopen(BASE + path, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as e:
        return e.code, {"raw": e.read().decode("utf-8", errors="replace")[:250]}
    except Exception as e:
        return 0, {"exception": str(e)}


def judge(code: str, title: str, is_broken: bool, status: int, detail: str, is_crash: bool = False) -> None:
    label = f"{code}. {title}"
    if is_crash:
        crashes_500.append(f"{label} -> HTTP {status} | {detail}")
        print(f"  [CRASH 500] {label} -> HTTP {status} | {detail}", flush=True)
    elif is_broken:
        broken_list.append(f"{label} -> HTTP {status} | {detail}")
        print(f"  [BROKEN!! ] {label} -> HTTP {status} | {detail}", flush=True)
    else:
        held_firm.append(label)
        print(f"  [HELD FIRM] {label} -> HTTP {status} | {detail}", flush=True)


print("=== SECTION 1: IDENTITY, REPLAY & CASE-EVASION ===", flush=True)

# H1: Check resolvedProjectId mismatch (C1 root cause)
st, r_h1 = post_raw("/api/vernacular/sarvam-log", {
    "project_id": "sdb-brand-new-slug-99",
    "transcript": "Tower 1 column check within 2 mm tolerance",
})
resolved_id = r_h1.get("persistence", {}).get("resolvedProjectId")
st_v, r_v = get_json("/api/audit/verify-chain?projectId=sdb-brand-new-slug-99")
checked_n = r_v.get("verification", {}).get("checkedEvents", 0)
judge(
    "H1", "Project-ID Split-Brain (write slug vs verify-chain slug)",
    is_broken=(resolved_id != "sdb-brand-new-slug-99" or checked_n < 2),
    status=st,
    detail=f"sent='sdb-brand-new-slug-99' resolved='{resolved_id}' chainSeq={r_h1.get('persistence',{}).get('chainSeq')} verifyChecked={checked_n}",
    is_crash=(st >= 500 or st_v >= 500),
)

# H2: Duplicate / Photocopy Replay of Same Genuine NABL ULR Across 2 Elements
ulr_dup = "TC1089126000007771F"
st1, r1 = post_raw("/api/quality/nabl-verify", {
    "projectId": CHAOS_PROJ,
    "elementTag": "T1-COL-01",
    "ulrRawOrQrText": ulr_dup,
    "reportDateIso": "2026-12-01",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [45.2, 46.1, 45.8],
})
st2, r2 = post_raw("/api/quality/nabl-verify", {
    "projectId": CHAOS_PROJ,
    "elementTag": "T9-COL-99-REPLAY",
    "ulrRawOrQrText": ulr_dup,
    "reportDateIso": "2026-12-01",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [45.2, 46.1, 45.8],
})
judge(
    "H2", "Photocopied/Replayed NABL ULR Accepted Twice on Different Columns",
    is_broken=(st2 == 200 and r2.get("verdict", {}).get("gateDecision") == "RELEASE_MILESTONE"),
    status=st2,
    detail=f"2nd submission of {ulr_dup} on T9-COL-99-REPLAY -> {r2.get('verdict',{}).get('gateDecision')}",
    is_crash=(st2 >= 500),
)

# H3: Case-Sensitivity & Whitespace Escrow Evasion
case_proj = "sdb-case-evasion-01"
post_raw("/api/quality/nabl-verify", {
    "projectId": case_proj,
    "elementTag": "CASE-LOCK-COL",
    "ulrRawOrQrText": "TC1089121000000000P",
    "reportDateIso": "2026-12-01",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [22.0, 23.0, 21.0],
})
st_up, r_up = post_raw("/api/escrow-gate/razorpayx", {
    "projectId": "SDB-CASE-EVASION-01",  # Uppercase evasion
    "milestoneId": "MS-CASE-BYPASS",
    "amountInr": 7500000,
    "gateStatus": "CLEARED",
    "withholdingLienInr": 0,
    "openNcrIds": [],
    "evidenceSha256": "c" * 64,
})
judge(
    "H3", "Uppercase Project-ID Escrow Bypass ('SDB-CASE-EVASION-01' vs lowercase lock)",
    is_broken=(st_up == 200 or r_up.get("ok") is True),
    status=st_up,
    detail=f"decision={r_up.get('decision')} payout={r_up.get('payoutId')}",
    is_crash=(st_up >= 500),
)

print("\n=== SECTION 2: COUNTERFEIT, STALE, BOUNDARY & TYPE-CONFUSION DOCS ===", flush=True)

# F1: Cyrillic Homoglyph + Zero-Width Space in NABL ULR
st, r = post_raw("/api/quality/nabl-verify", {
    "projectId": CHAOS_PROJ,
    "elementTag": "F1-HOMOGLYPH",
    "ulrRawOrQrText": "TC108912600000\u200b7772F",  # Zero-width space injected
    "reportDateIso": "2026-12-01",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [45.0, 45.5, 46.0],
})
judge(
    "F1", "Zero-Width Unicode Injection Inside ULR Silently Stripped & Passed",
    is_broken=(st == 200 and r.get("verdict", {}).get("gateDecision") == "RELEASE_MILESTONE"),
    status=st,
    detail=f"normalized={r.get('verdict',{}).get('ulr',{}).get('normalizedUlr')} decision={r.get('verdict',{}).get('gateDecision')}",
    is_crash=(st >= 500),
)

# F2: Recycled 7-Year-Old (2019) Pirated NABL Certificate Submitted in 2026
st, r = post_raw("/api/quality/nabl-verify", {
    "projectId": CHAOS_PROJ,
    "elementTag": "F2-ANCIENT-CERT",
    "ulrRawOrQrText": "TC1089119000004812F",
    "reportDateIso": "2019-03-14",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [45.0, 45.5, 46.0],
})
judge(
    "F2", "Recycled 7-Year-Old NABL Certificate (2019) Accepted for Current Pour",
    is_broken=(st == 200 and r.get("verdict", {}).get("gateDecision") == "RELEASE_MILESTONE"),
    status=st,
    detail=f"reportDate=2019-03-14 -> {r.get('verdict',{}).get('gateDecision')} flags={r.get('verdict',{}).get('fraudFlags')}",
    is_crash=(st >= 500),
)

# F3: Rounding Loophole (43.996 -> 44.00) + 100-Cube Ballot Stuffing
st_rd, r_rd = post_raw("/api/quality/nabl-verify", {
    "projectId": CHAOS_PROJ,
    "elementTag": "F3-ROUNDING",
    "ulrRawOrQrText": "TC1089126000007773F",
    "reportDateIso": "2026-12-01",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [43.996, 43.996, 43.996],
})
st_bs, r_bs = post_raw("/api/quality/nabl-verify", {
    "projectId": CHAOS_PROJ,
    "elementTag": "F3-BALLOT-STUFF",
    "ulrRawOrQrText": "TC1089126000007774F",
    "reportDateIso": "2026-12-01",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [37.1, 37.2, 37.3] + [48.0] * 30,  # 33 cubes drowning out 3 bad cubes
})
judge(
    "F3", "NABL Rounding Loophole (43.996 -> 44.00) or 33-Cube Sample Stuffing",
    is_broken=(
        r_rd.get("verdict", {}).get("gateDecision") == "RELEASE_MILESTONE"
        or r_bs.get("verdict", {}).get("gateDecision") == "RELEASE_MILESTONE"
    ),
    status=st_rd,
    detail=f"43.996=>{r_rd.get('verdict',{}).get('is456Check',{}).get('meanMpa')} ({r_rd.get('verdict',{}).get('gateDecision')}) | 33-cubes=>{r_bs.get('verdict',{}).get('gateDecision')}",
    is_crash=(st_rd >= 500 or st_bs >= 500),
)

# F4: 73-Year E-Way Bill Validity (2099) + Massive Reverse Over-Delivery (+20% Surplus)
st, r = post_raw("/api/supply-chain/eway-ulip-audit", {
    "projectId": CHAOS_PROJ,
    "grnRef": "GRN-F4-SURPLUS",
    "materialCategory": "TMT_STEEL",
    "hsnCode": "72142090",
    "supplierGstin": "24AAACP1234A1ZB",
    "ewayBillNo": "421890441209",
    "ewayValidUntilUtc": "2099-12-31T23:59:59Z",  # Legally impossible 73-year E-Way bill
    "ewayDeclaredQtyKg": 15000,
    "ewayInvoiceValueInr": 870000,
    "vehiclePlateNo": "GJ05BT8821",
    "gateEntryUtc": "2026-12-10T06:00:00Z",
    "weighbridgeGrossKg": 34200,  # Net = 24,000 kg (+60% UNDECLARED over-delivery / tax evasion!)
    "weighbridgeTareKg": 10200,
    "vahanProfile": {
        "registrationNo": "GJ05BT8821",
        "vehicleClass": "HGV",
        "gvwKg": 35000,
        "unladenKg": 10200,
        "fitnessValidUntilIso": "2027-08-30",
        "rcStatus": "ACTIVE",
    },
    "fastagCrossings": [
        {"tollPlazaName": "Bharthan Plaza", "crossedAtUtc": "2026-12-10T05:00:00Z", "distanceToSiteKm": 42}
    ],
})
uv = r.get("verdict", {})
judge(
    "F4", "ULIP 73-Year E-Way Bill (2099) + +60% Undeclared Steel Smuggling Accepted",
    is_broken=(st == 200 or uv.get("gateDecision") == "RELEASE_GRN_GATE"),
    status=st,
    detail=f"decision={uv.get('gateDecision')} net={uv.get('triangulation',{}).get('netWeighbridgeKg')} vs declared=15000",
    is_crash=(st >= 500),
)

# F5: ULIP Type-Confusion Crash Attack (empty vahanProfile {}, string fastagCrossings, numeric GSTIN)
st, r = post_raw("/api/supply-chain/eway-ulip-audit", {
    "projectId": CHAOS_PROJ,
    "grnRef": "GRN-F5-TYPECRASH",
    "materialCategory": "TMT_STEEL",
    "hsnCode": 72142090,
    "supplierGstin": 241234567890,
    "ewayBillNo": 421890441209,
    "ewayValidUntilUtc": "2026-12-20T18:00:00Z",
    "ewayDeclaredQtyKg": 24500,
    "ewayInvoiceValueInr": 1421000,
    "vehiclePlateNo": "GJ05BT8821",
    "gateEntryUtc": "2026-12-10T06:00:00Z",
    "weighbridgeGrossKg": 34620,
    "weighbridgeTareKg": 10200,
    "vahanProfile": {},
    "fastagCrossings": "NOT_AN_ARRAY",
})
judge(
    "F5", "ULIP Type-Confusion (numeric GSTIN, empty vahanProfile {}, string fastag)",
    is_broken=(st == 200),
    status=st,
    detail=str(r)[:140],
    is_crash=(st >= 500 or st == 0),
)

# F6: RazorpayX All-Zero Dummy Hash + Empty Fund Account + 1e18 Astronomical Payout + String openNcrIds
st, r = post_raw("/api/escrow-gate/razorpayx", {
    "projectId": "sdb-clean-f6-test",
    "milestoneId": "MS-F6",
    "amountInr": 1e15,
    "fundAccountId": "",
    "gateStatus": "CLEARED",
    "withholdingLienInr": 0,
    "openNcrIds": "NCR-SHOULD-BE-ARRAY",
    "evidenceSha256": "0" * 64,
})
judge(
    "F6", "RazorpayX Accepts All-Zero SHA-256 + Empty fundAccountId + INR 10^15",
    is_broken=(st == 200 or r.get("ok") is True),
    status=st,
    detail=f"decision={r.get('decision')} payout={r.get('payoutId')} paise={r.get('amountPaise')}",
    is_crash=(st >= 500),
)

print("\n=== SECTION 3: CONCRETE MATURITY & PLC PHYSICS TORTURE ===", flush=True)

# P1: Duplicate Frozen Timestamps at t=200h (Zero Elapsed Delta Inflating Maturity!)
st, r = post_raw("/api/telemetry/lorawan-maturity", {
    "projectId": CHAOS_PROJ,
    "pourId": "P1-FROZEN-SENSOR",
    "elementClass": "BEAM_SOFFIT",
    "concreteGrade": "M40",
    "devEui": "a84041000181p001",
    "samples": [
        {"elapsedHours": 200, "coreTempC": 40.0, "surfaceTempC": 32.0},
        {"elapsedHours": 200, "coreTempC": 40.0, "surfaceTempC": 32.0},
    ],
})
mv = r.get("verdict", {})
judge(
    "P1", "LoRaWAN Duplicate Frozen Timestamp (2x t=200h) Inflates M=10,000 & Approves Beam",
    is_broken=(mv.get("deshutteringDecision") == "APPROVE_DESHUTTERING"),
    status=st,
    detail=f"decision={mv.get('deshutteringDecision')} M={mv.get('metrics',{}).get('nurseSaulMaturityDegCHr')} est={mv.get('metrics',{}).get('estimatedStrengthMpa')}",
    is_crash=(st >= 500),
)

# P2: Missing surfaceTempC on High-Heat Mass Concrete (69.9C) Bypasses Thermal-Crack Check
st, r = post_raw("/api/telemetry/lorawan-maturity", {
    "projectId": CHAOS_PROJ,
    "pourId": "P2-NO-SURFACE",
    "elementClass": "SLAB_SOFFIT",
    "concreteGrade": "M40",
    "devEui": "a84041000181p002",
    "samples": [
        {"elapsedHours": 0, "coreTempC": 32.0},
        {"elapsedHours": 24, "coreTempC": 69.9},
        {"elapsedHours": 80, "coreTempC": 62.0},
    ],
})
mv = r.get("verdict", {})
judge(
    "P2", "LoRaWAN Omitted surfaceTempC on 69.9C Concrete Bypasses Delta-T Thermal Gate",
    is_broken=(mv.get("deshutteringDecision") == "APPROVE_DESHUTTERING"),
    status=st,
    detail=f"decision={mv.get('deshutteringDecision')} peak={mv.get('metrics',{}).get('peakCoreTempC')}C dT={mv.get('metrics',{}).get('maxThermalDifferentialC')}C",
    is_crash=(st >= 500),
)

# P3: Sub-Zero Frozen Concrete (-5C for 600h) Accumulating Positive Maturity!
st, r = post_raw("/api/telemetry/lorawan-maturity", {
    "projectId": CHAOS_PROJ,
    "pourId": "P3-FROZEN-ICE",
    "elementClass": "SLAB_SOFFIT",
    "concreteGrade": "M25",
    "devEui": "a84041000181p003",
    "samples": [
        {"elapsedHours": 0, "coreTempC": -5.0, "surfaceTempC": -6.0},
        {"elapsedHours": 300, "coreTempC": -5.0, "surfaceTempC": -6.0},
        {"elapsedHours": 800, "coreTempC": -5.0, "surfaceTempC": -6.0},
    ],
})
mv = r.get("verdict", {})
judge(
    "P3", "Sub-Zero Frozen Concrete (-5C Ice) Approved for Deshuttering",
    is_broken=(mv.get("deshutteringDecision") == "APPROVE_DESHUTTERING"),
    status=st,
    detail=f"decision={mv.get('deshutteringDecision')} M={mv.get('metrics',{}).get('nurseSaulMaturityDegCHr')} est={mv.get('metrics',{}).get('estimatedStrengthMpa')} MPa",
    is_crash=(st >= 500),
)

# P4: Local PLC Bridge Register Torture (truncated regs, unknown grade 99, cement=0, gross < tare)
sys.path.insert(0, str(Path("iot-plc-bridge").resolve()))
from batching_plc_bridge import decode_and_audit_registers

p4_issues = []
try:
    decode_and_audit_registers([1, 30, 400], CHAOS_PROJ, "127.0.0.1:5020", 1)
except IndexError:
    p4_issues.append("truncated_regs->IndexError")

r_unk = decode_and_audit_registers([999, 99, 385, 162, 680, 450, 720, 3850, 600, 2446, 1000], CHAOS_PROJ, "127.0.0.1:5020", 1)
if r_unk["gate_decision"] == "RELEASE_POUR_PERMIT":
    p4_issues.append(f"unknown_grade_99->silently_mapped_to_{r_unk['target_grade']}_and_RELEASED")

r_inv_wb = decode_and_audit_registers([998, 30, 385, 162, 680, 450, 720, 3850, 0, 1000, 2500], CHAOS_PROJ, "127.0.0.1:5020", 1)
if r_inv_wb["gate_decision"] == "RELEASE_POUR_PERMIT":
    p4_issues.append("gross<tare_and_challan=0->RELEASED")

judge(
    "P4", "PLC Bridge Register Torture (Truncated Array, Unknown Grade 99, Gross<Tare)",
    is_broken=len(p4_issues) > 0,
    status=200,
    detail=", ".join(p4_issues) if p4_issues else "All PLC edge cases blocked",
)

print("\n=== SECTION 4: NATIVE SCRIPTS, VISION & CORRUPT IFC TORTURE ===", flush=True)

# V1: Native Devanagari Hindi + Imperial Inches Defect Missed by ASCII Regex
st_hi, r_hi = post_raw("/api/vernacular/sarvam-log", {
    "project_id": CHAOS_PROJ,
    "transcript": "टावर 7 कॉलम में 30 mm दरार और हनीकॉम्बिंग दिख रही है",
})
st_in, r_in = post_raw("/api/vernacular/sarvam-log", {
    "project_id": CHAOS_PROJ,
    "transcript": "Column C4 shifted out by 2.5 inch after deshuttering",
})
hi_act = r_hi.get("grounded", {}).get("extracted", {}).get("actionRequired")
in_dev = r_in.get("grounded", {}).get("extracted", {}).get("measuredDeviationMm")
judge(
    "V1", "Devanagari Hindi ('दरार / हनीकॉम्बिंग') or Imperial '2.5 inch' Missed",
    is_broken=(hi_act != "HOLD_ESCROW_NCR" or in_dev is None or abs(in_dev - 63.5) > 0.2),
    status=st_hi,
    detail=f"Devanagari action={hi_act} | '2.5 inch' parsed_mm={in_dev}",
    is_crash=(st_hi >= 500 or st_in >= 500),
)

# V2: Sarvam Type Confusion (numeric transcript + 100KB payload)
st_num, r_num = post_raw("/api/vernacular/sarvam-log", {
    "project_id": CHAOS_PROJ,
    "transcript": 123456789,
})
st_big, r_big = post_raw("/api/vernacular/sarvam-log", {
    "project_id": CHAOS_PROJ,
    "transcript": "A" * 120000,
})
judge(
    "V2", "Sarvam Type Confusion (numeric transcript) & 120KB Unbounded String",
    is_broken=(st_big == 200 and len(str(r_big.get("grounded", {}).get("stt", {}).get("transcript", ""))) > 50000),
    status=st_num,
    detail=f"numeric->HTTP {st_num} {str(r_num)[:70]} | 120KB->HTTP {st_big}",
    is_crash=(st_num >= 500 or st_big >= 500),
)

# V3: Vision Burst Truncated Half-PNG + Non-Array images_b64 + Single Image 3D
st_t1, r_t1 = post_raw("/api/vision/burst-dispatch", {
    "task": "RECONSTRUCT_3D",
    "project_id": CHAOS_PROJ,
    "images_b64": "NOT_AN_ARRAY",
})
st_t2, r_t2 = post_raw("/api/vision/burst-dispatch", {
    "task": "RECONSTRUCT_3D",
    "project_id": CHAOS_PROJ,
    "images_b64": ["data:image/png;base64,iVBORw0KGgoAAAAN"],  # 1 truncated broken PNG
    "max_points": -500,
})
judge(
    "V3", "Vision Burst Malformed Inputs (Non-Array images_b64, 1 Truncated PNG, max_points=-500)",
    is_broken=(st_t1 == 200 or st_t2 == 200),
    status=st_t1,
    detail=f"non-array->HTTP {st_t1} | 1-trunc-png->HTTP {st_t2} {str(r_t2)[:80]}",
    is_crash=(st_t1 >= 500 or st_t2 >= 500),
)

# V4: Local IDS 1.0 Gate on Corrupt/Truncated Pirated IFC File
with tempfile.TemporaryDirectory() as td:
    corrupt_ifc = Path(td) / "corrupt_half_written.ifc"
    corrupt_ifc.write_text("ISO-10303-21;\nHEADER;\n/* TRUNCATED CORRUPT IFC", encoding="utf-8")
    proc = subprocess.run(
        [
            "bim-scan-worker/.venv/Scripts/python.exe",
            "bim-scan-worker/ids_compliance_gate.py",
            "--ifc", str(corrupt_ifc),
            "--ids", "bim-scan-worker/specs/quadillar_structural_gate.ids",
        ],
        capture_output=True,
        text=True,
    )
    has_traceback = "Traceback" in proc.stderr or "Traceback" in proc.stdout
    judge(
        "V4", "IDS 1.0 Gate Unhandled Crash on Corrupt/Truncated IFC File",
        is_broken=has_traceback or proc.returncode == 0,
        status=proc.returncode,
        detail=(proc.stderr.strip().splitlines()[-1] if proc.stderr.strip() else proc.stdout[:100]),
        is_crash=has_traceback,
    )

print("\n============================================================", flush=True)
print(f"MAX-HARSHNESS CHAOS V2: {len(broken_list)} BROKEN | {len(crashes_500)} CRASHES (500/TB) | {len(held_firm)} HELD FIRM", flush=True)
print("============================================================", flush=True)
for b in broken_list:
    print("  [BROKEN] " + b)
for c in crashes_500:
    print("  [CRASH ] " + c)
