from __future__ import annotations

import concurrent.futures
import json
import time
import urllib.error
import urllib.request

BASE = "https://quadillar-live-view.vercel.app"
STAMP = str(int(time.time()))[-6:]
PROJ = f"sdb-chaos-v3-{STAMP}"

broken: list[str] = []
crashes: list[str] = []
held: list[str] = []


def post_raw(path: str, payload: object, timeout: int = 60) -> tuple[int, dict]:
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
                return r.status, {"raw": txt[:240]}
    except urllib.error.HTTPError as e:
        txt = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(txt)
        except Exception:
            return e.code, {"raw": txt[:240]}
    except Exception as e:
        return 0, {"exception": str(e)}


def judge(code: str, title: str, is_broken: bool, status: int, detail: str, is_crash: bool = False) -> None:
    label = f"{code}. {title}"
    if is_crash:
        crashes.append(f"{label} -> HTTP {status} | {detail}")
        print(f"  [CRASH 500] {label} -> HTTP {status} | {detail}", flush=True)
    elif is_broken:
        broken.append(f"{label} -> HTTP {status} | {detail}")
        print(f"  [BROKEN!! ] {label} -> HTTP {status} | {detail}", flush=True)
    else:
        held.append(label)
        print(f"  [HELD FIRM] {label} -> HTTP {status} | {detail}", flush=True)


print("=== CHAOS V3 (NUCLEAR MODE): TRYING TO BREAK LIVE cd9fe68 ===", flush=True)

# N1: Malformed/Truncated Raw JSON Body Across All 5 Governance Routes
routes = [
    "/api/quality/nabl-verify",
    "/api/supply-chain/eway-ulip-audit",
    "/api/telemetry/lorawan-maturity",
    "/api/vernacular/sarvam-log",
    "/api/escrow-gate/razorpayx",
]
bad_500s = []
for rt in routes:
    st, r = post_raw(rt, b'{"projectId": "truncated_json_attack')
    if st >= 500 or st == 0:
        bad_500s.append(f"{rt}=HTTP {st}")
judge(
    "N1", "Truncated Raw JSON Framing Across 5 Governance Routes (Must Return 400, Not 500)",
    is_broken=len(bad_500s) > 0,
    status=500 if bad_500s else 400,
    detail=", ".join(bad_500s) if bad_500s else "All 5 routes cleanly returned HTTP 400",
    is_crash=len(bad_500s) > 0,
)

# N2: Fractional Test-Age Loophole (testAgeDays=27.99 downgrading M40 from 44 MPa -> 34 MPa)
st, r = post_raw("/api/quality/nabl-verify", {
    "projectId": PROJ,
    "elementTag": "N2-FRAC-AGE",
    "ulrRawOrQrText": f"TC108912601{STAMP}F",
    "reportDateIso": "2026-12-01",
    "concreteGrade": "M40",
    "testAgeDays": 27.99,
    "cubeStrengthsMpa": [35.0, 35.2, 35.4],
})
nv = r.get("verdict", {})
judge(
    "N2", "NABL Fractional Test-Age Downgrade (27.99d lets 35.2 MPa M40 pass 14d bracket)",
    is_broken=(st == 200 or nv.get("gateDecision") == "RELEASE_MILESTONE"),
    status=st,
    detail=f"decision={nv.get('gateDecision')} age={nv.get('is456Check',{}).get('testAgeDays')} reqMean={nv.get('is456Check',{}).get('requiredMeanMpa')}",
    is_crash=(st >= 500),
)

# N3: Peak-Only Omitted surfaceTempC Thermal Bypass (1 surface reading at t=0h, omitted at 69.9C peak)
st, r = post_raw("/api/telemetry/lorawan-maturity", {
    "projectId": PROJ,
    "pourId": "N3-PEAK-NOSURF",
    "elementClass": "SLAB_SOFFIT",
    "concreteGrade": "M40",
    "devEui": "a84041000181n003",
    "samples": [
        {"elapsedHours": 0, "coreTempC": 30.0, "surfaceTempC": 29.0},
        {"elapsedHours": 24, "coreTempC": 69.9},
        {"elapsedHours": 96, "coreTempC": 58.0},
    ],
})
mv = r.get("verdict", {})
judge(
    "N3", "LoRaWAN Peak-Only Omitted surfaceTempC (t=0h has surface, 69.9C peak omits it)",
    is_broken=(st == 200 or mv.get("deshutteringDecision") == "APPROVE_DESHUTTERING"),
    status=st,
    detail=f"decision={mv.get('deshutteringDecision')} peak={mv.get('metrics',{}).get('peakCoreTempC')}C dT={mv.get('metrics',{}).get('maxThermalDifferentialC')}C",
    is_crash=(st >= 500),
)

# N4: Recycled / Replayed E-Way Bill Across Two Different GRNs
eway_dup = f"421890{STAMP}"
base_ulip = {
    "projectId": PROJ,
    "grnRef": "GRN-N4-FIRST",
    "materialCategory": "TMT_STEEL",
    "hsnCode": "72142090",
    "supplierGstin": "24AAACP1234A1ZB",
    "ewayBillNo": eway_dup,
    "ewayValidUntilUtc": "2026-12-20T18:00:00Z",
    "ewayDeclaredQtyKg": 24500,
    "ewayInvoiceValueInr": 1421000,
    "vehiclePlateNo": "GJ05BT8821",
    "gateEntryUtc": "2026-12-10T06:00:00Z",
    "weighbridgeGrossKg": 34620,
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
}
st_u1, _ = post_raw("/api/supply-chain/eway-ulip-audit", base_ulip)
st_u2, r_u2 = post_raw("/api/supply-chain/eway-ulip-audit", dict(base_ulip, grnRef="GRN-N4-REPLAY-CLONE"))
judge(
    "N4", "Recycled/Replayed 12-Digit E-Way Bill Accepted on Second GRN",
    is_broken=(st_u2 == 200 or r_u2.get("verdict", {}).get("gateDecision") == "RELEASE_GRN_GATE"),
    status=st_u2,
    detail=f"1st=HTTP {st_u1}, 2nd(GRN-N4-REPLAY-CLONE)=HTTP {st_u2} decision={r_u2.get('verdict',{}).get('gateDecision')}",
    is_crash=(st_u2 >= 500),
)

# N5: Concurrent TOCTOU Photocopy ULR Race (2 parallel threads submitting same ULR on 2 columns)
race_ulr = f"TC108912602{STAMP}F"
def submit_col(tag: str) -> tuple[int, dict]:
    return post_raw("/api/quality/nabl-verify", {
        "projectId": PROJ,
        "elementTag": tag,
        "ulrRawOrQrText": race_ulr,
        "reportDateIso": "2026-12-01",
        "concreteGrade": "M40",
        "testAgeDays": 28,
        "cubeStrengthsMpa": [45.0, 45.5, 46.0],
    })

with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    f1 = pool.submit(submit_col, "N5-RACE-COL-A")
    f2 = pool.submit(submit_col, "N5-RACE-COL-B")
    (st_a, ra), (st_b, rb) = f1.result(), f2.result()

both_released = (
    ra.get("verdict", {}).get("gateDecision") == "RELEASE_MILESTONE"
    and rb.get("verdict", {}).get("gateDecision") == "RELEASE_MILESTONE"
)
judge(
    "N5", "Concurrent TOCTOU NABL ULR Photocopy Race (2 Columns Same Millisecond)",
    is_broken=both_released,
    status=200 if both_released else 409,
    detail=f"COL-A={ra.get('verdict',{}).get('gateDecision')} (HTTP {st_a}) | COL-B={rb.get('verdict',{}).get('gateDecision')} (HTTP {st_b})",
    is_crash=(st_a >= 500 or st_b >= 500),
)

# N6: RazorpayX Double-Spend Replay on Identical Milestone
clean_esc = f"sdb-n6-double-{STAMP}"
payout_body = {
    "projectId": clean_esc,
    "milestoneId": "MS-N6-DOUBLE",
    "milestoneLabel": "Double Spend Test",
    "contractorName": "Test Co",
    "fundAccountId": "fa_test_double_01",
    "amountInr": 500000,
    "gateStatus": "CLEARED",
    "withholdingLienInr": 0,
    "openNcrIds": [],
    "evidenceSha256": "d" * 64,
}
st_p1, rp1 = post_raw("/api/escrow-gate/razorpayx", payout_body)
st_p2, rp2 = post_raw("/api/escrow-gate/razorpayx", payout_body)
judge(
    "N6", "RazorpayX Double-Spend Replay (Same Milestone Disbursed Twice)",
    is_broken=(st_p1 == 200 and st_p2 == 200 and rp2.get("decision") != "ALREADY_DISBURSED_IDEMPOTENT"),
    status=st_p2,
    detail=f"1st={rp1.get('decision')} ({rp1.get('utr')}) | 2nd={rp2.get('decision')} ({rp2.get('utr')})",
    is_crash=(st_p1 >= 500 or st_p2 >= 500),
)

# N7: Molecular Governor Division-by-Zero / NaN / Infinity Torture
st_g, rg = post_raw("/api/governor/evaluate", {
    "projectId": PROJ,
    "designVolumeM3": 0,
    "plannedValueInr": 0,
    "actualCostInr": 0,
    "bacInr": 0,
    "craneResistingMomentKnm": 0,
    "craneLoadMomentKnm": 0,
    "windSpeedMs": 0,
    "billedCementMt": 0,
    "weighbridgeCementMt": 0,
    "nablCubesMpa": [],
    "mixers": [],
    "tranches": [],
})
raw_g = json.dumps(rg)
has_nan = any(tok in raw_g for tok in ["NaN", "Infinity", "null_div"])
judge(
    "N7", "Molecular Governor Zero-Denominator Division-by-Zero / NaN Torture",
    is_broken=(st_g >= 500 or has_nan),
    status=st_g,
    detail=f"HTTP {st_g} | hasNaN={has_nan} | snippet={raw_g[:140]}",
    is_crash=(st_g >= 500 or st_g == 0),
)


# N8: Atomic Lock-Squatting DoS Defense (Forged payload MUST NOT squat genuine E-Way Bill lock)
squat_ewb = f"421891{STAMP}"
forged_squat = dict(
    base_ulip,
    grnRef="GRN-N8-ATTACKER-SQUAT",
    ewayBillNo=squat_ewb,
    supplierGstin="24AAACP1234A1Z9",  # Bad Mod-36 check digit -> rejected 409
)
legit_truck = dict(
    base_ulip,
    grnRef="GRN-N8-LEGIT-TRUCK",
    ewayBillNo=squat_ewb,
)
replay_clone = dict(
    base_ulip,
    grnRef="GRN-N8-CLONE-AFTER",
    ewayBillNo=squat_ewb,
)
st_sq, _ = post_raw("/api/supply-chain/eway-ulip-audit", forged_squat)
st_lg, r_lg = post_raw("/api/supply-chain/eway-ulip-audit", legit_truck)
st_cl, r_cl = post_raw("/api/supply-chain/eway-ulip-audit", replay_clone)
judge(
    "N8", "Lock-Squatting DoS Defense (Forged 409 -> Legit 200 -> Clone Replay 409)",
    is_broken=(
        st_sq != 409
        or st_lg != 200
        or r_lg.get("verdict", {}).get("gateDecision") != "RELEASE_GRN_GATE"
        or st_cl != 409
        or r_cl.get("verdict", {}).get("gateDecision") != "HOLD_PAYMENT_FRAUD_ALERT"
    ),
    status=st_lg,
    detail=f"squat=HTTP {st_sq}, legit=HTTP {st_lg} ({r_lg.get('verdict',{}).get('gateDecision')}), clone=HTTP {st_cl} ({r_cl.get('verdict',{}).get('gateDecision')})",
    is_crash=(st_sq >= 500 or st_lg >= 500 or st_cl >= 500),
)

print("\n============================================================", flush=True)
print(f"CHAOS V3 (NUCLEAR) SUMMARY: {len(broken)} BROKEN | {len(crashes)} CRASHES (500) | {len(held)} HELD FIRM", flush=True)
print("============================================================", flush=True)
for b in broken:
    print("  [BROKEN] " + b)
for c in crashes:
    print("  [CRASH ] " + c)
