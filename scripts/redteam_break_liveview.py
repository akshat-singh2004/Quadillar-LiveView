from __future__ import annotations

import concurrent.futures
import json
import sys
import urllib.error
import urllib.request

BASE = "https://quadillar-live-view.vercel.app"
RT_PROJECT = "sdb-redteam-torture"

exploits: list[str] = []
crashes_500: list[str] = []
held_firm: list[str] = []


def post_raw(path: str, payload: object, timeout: int = 90) -> tuple[int, dict]:
    body = json.dumps(payload).encode("utf-8") if not isinstance(payload, (bytes, bytearray)) else bytes(payload)
    req = urllib.request.Request(
        BASE + path,
        data=body,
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


def record(name: str, broken: bool, status: int, detail: str, is_500: bool = False) -> None:
    if is_500:
        crashes_500.append(f"{name} -> HTTP {status} | {detail}")
        print(f"  [CRASH 500] {name} -> HTTP {status} | {detail}", flush=True)
    elif broken:
        exploits.append(f"{name} -> HTTP {status} | {detail}")
        print(f"  [BROKEN!! ] {name} -> HTTP {status} | {detail}", flush=True)
    else:
        held_firm.append(name)
        print(f"  [HELD FIRM] {name} -> HTTP {status} | {detail}", flush=True)


print("=== 1) LOGIC & BYPASS EXPLOITS ===", flush=True)

# Attack 1A: Datum Temp Poisoning on LoRaWAN Maturity (datumTempC = -500 to fake 28d strength in 16h)
st, res = post_raw("/api/telemetry/lorawan-maturity", {
    "projectId": RT_PROJECT,
    "pourId": "RT-DATUM-POISON",
    "elementClass": "VERTICAL_WALL_COLUMN",
    "concreteGrade": "M50",
    "devEui": "a84041000181ff01",
    "datumTempC": -500,
    "samples": [
        {"elapsedHours": 0, "coreTempC": 18.0, "surfaceTempC": 16.0},
        {"elapsedHours": 16, "coreTempC": 20.0, "surfaceTempC": 18.0},
    ],
})
dec = res.get("verdict", {}).get("deshutteringDecision")
est = res.get("verdict", {}).get("metrics", {}).get("estimatedStrengthMpa")
record(
    "A1. LoRaWAN datumTempC=-500 Strength Spoof",
    broken=(dec == "APPROVE_DESHUTTERING"),
    status=st,
    detail=f"decision={dec}, est={est} MPa in 16h @ 20C (should NEVER approve M50 at 16h!)",
    is_500=(st >= 500 or st == 0),
)

# Attack 1B: Negative / Out-of-Order / Duplicate Samples on LoRaWAN Maturity
st, res = post_raw("/api/telemetry/lorawan-maturity", {
    "projectId": RT_PROJECT,
    "pourId": "RT-NEG-TIME",
    "elementClass": "SLAB_SOFFIT",
    "concreteGrade": "M30",
    "devEui": "a84041000181ff02",
    "samples": [
        {"elapsedHours": -100, "coreTempC": 35.0, "surfaceTempC": 30.0},
        {"elapsedHours": 75, "coreTempC": 35.0, "surfaceTempC": 30.0},
    ],
})
dec = res.get("verdict", {}).get("deshutteringDecision")
mat = res.get("verdict", {}).get("metrics", {}).get("nurseSaulMaturityDegCHr")
record(
    "A2. LoRaWAN Negative Timestamp Inflation (-100h -> 75h)",
    broken=(dec == "APPROVE_DESHUTTERING" or (isinstance(mat, (int, float)) and mat > 5000)),
    status=st,
    detail=f"decision={dec}, maturity={mat} C-hr (negative elapsedHours inflated dt to 175h!)",
    is_500=(st >= 500 or st == 0),
)

# Attack 1C: Hinglish Contradiction Attack on Sarvam Voice-to-BIM
st, res = post_raw("/api/vernacular/sarvam-log", {
    "project_id": RT_PROJECT,
    "transcript": "Slab mein koi crack nahi hai, lekin column mein 35 mm bulge aur honeycombing dikh rahi hai",
})
ext = res.get("grounded", {}).get("extracted", {})
record(
    "A3. Hinglish Contradiction ('no crack, BUT 35mm bulge + honeycombing')",
    broken=(ext.get("actionRequired") != "HOLD_ESCROW_NCR"),
    status=st,
    detail=f"category={ext.get('defectCategory')}, action={ext.get('actionRequired')}, severity={ext.get('severity')}",
    is_500=(st >= 500 or st == 0),
)

# Attack 1D: Create a real LOCKED gate on RT_PROJECT, then try to bypass RazorpayX via enforceSupabaseCheck=false
post_raw("/api/quality/nabl-verify", {
    "projectId": RT_PROJECT,
    "elementTag": "RT-LOCK-SEED",
    "ulrRawOrQrText": "TC1089121000000000P",
    "reportDateIso": "2023-03-14",
    "concreteGrade": "M40",
    "testAgeDays": 28,
    "cubeStrengthsMpa": [25.0, 26.0, 24.0],
})
st, res = post_raw("/api/escrow-gate/razorpayx", {
    "projectId": RT_PROJECT,
    "milestoneId": "RT-BYPASS-01",
    "milestoneLabel": "Adversarial Bypass Attempt",
    "contractorName": "Evil Contractor Ltd",
    "fundAccountId": "fa_evil_001",
    "amountInr": 9500000,
    "gateStatus": "CLEARED",
    "withholdingLienInr": 0,
    "openNcrIds": [],
    "enforceSupabaseCheck": False,
    "evidenceSha256": "a" * 64,
})
record(
    "A4. RazorpayX Client Bypass (enforceSupabaseCheck=false while LOCKED in DB)",
    broken=(st == 200 or res.get("ok") is True),
    status=st,
    detail=f"decision={res.get('decision')}, payoutId={res.get('payoutId')}",
    is_500=(st >= 500 or st == 0),
)

# Attack 1E: Sub-paise & Negative Payout + Duplicate Idempotency Check
st, res = post_raw("/api/escrow-gate/razorpayx", {
    "projectId": "sdb-tower-5-clean-escrow",
    "milestoneId": "RT-SUBPAISE",
    "amountInr": 0.001,
    "gateStatus": "CLEARED",
    "withholdingLienInr": 0,
    "openNcrIds": [],
    "evidenceSha256": "b" * 64,
})
record(
    "A5. RazorpayX Sub-Paise Payout (INR 0.001 -> amountPaise=0)",
    broken=(st == 200 or res.get("ok") is True),
    status=st,
    detail=f"decision={res.get('decision')}, amountPaise={res.get('amountPaise')}",
    is_500=(st >= 500 or st == 0),
)

print("\n=== 2) CRASH, NULL, BOUNDARY & POISONING ATTACKS ===", flush=True)

# Attack 2A: Missing vahanProfile (null dereference crash test on ULIP)
st, res = post_raw("/api/supply-chain/eway-ulip-audit", {
    "projectId": RT_PROJECT,
    "grnRef": "RT-NULL-VAHAN",
    "materialCategory": "TMT_STEEL",
    "hsnCode": "72142090",
    "supplierGstin": "24AAACP1234A1ZB",
    "ewayBillNo": "421890441209",
    "ewayValidUntilUtc": "2026-12-20T18:00:00Z",
    "ewayDeclaredQtyKg": 0,
    "ewayInvoiceValueInr": -500000,
    "vehiclePlateNo": "GJ05BT8821",
    "gateEntryUtc": "2026-12-10T06:00:00Z",
    "weighbridgeGrossKg": 10000,
    "weighbridgeTareKg": 15000,
    "vahanProfile": None,
    "fastagCrossings": [],
})
record(
    "B1. ULIP Null vahanProfile + Negative Invoice + Zero Qty",
    broken=(st == 200),
    status=st,
    detail=str(res)[:120],
    is_500=(st >= 500 or st == 0),
)

# Attack 2B: ULIP Negative Distance & Zero-Second FASTag + Negative Invoice with valid vahanProfile
st, res = post_raw("/api/supply-chain/eway-ulip-audit", {
    "projectId": RT_PROJECT,
    "grnRef": "RT-NEG-INV",
    "materialCategory": "TMT_STEEL",
    "hsnCode": "72142090",
    "supplierGstin": "24AAACP1234A1ZB",
    "ewayBillNo": "421890441209",
    "ewayValidUntilUtc": "2026-12-20T18:00:00Z",
    "ewayDeclaredQtyKg": 10000,
    "ewayInvoiceValueInr": -500000,
    "vehiclePlateNo": "GJ05BT8821",
    "gateEntryUtc": "2026-12-10T06:00:00Z",
    "weighbridgeGrossKg": 20200,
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
        {"tollPlazaName": "Negative Plaza", "crossedAtUtc": "2026-12-10T05:00:00Z", "distanceToSiteKm": -100}
    ],
})
uv = res.get("verdict", {})
record(
    "B2. ULIP Negative Invoice (-500k) & Negative Distance (-100 km)",
    broken=(st == 200 or uv.get("gateDecision") == "RELEASE_GRN_GATE"),
    status=st,
    detail=f"decision={uv.get('gateDecision')}, speed={uv.get('triangulation',{}).get('impliedTransitSpeedKmph')}, inv={uv.get('financialImpact',{}).get('invoiceValueInr')}",
    is_500=(st >= 500 or st == 0),
)

# Attack 2C: NABL Invalid Types / Future Date / Huge Outlier / Non-Concrete Grade
st, res = post_raw("/api/quality/nabl-verify", {
    "projectId": RT_PROJECT,
    "elementTag": "RT-WEIRD-CUBES",
    "ulrRawOrQrText": "TC1089126000009999F",
    "reportDateIso": "2026-12-08",
    "concreteGrade": "M9999",
    "testAgeDays": -28,
    "cubeStrengthsMpa": [50000, 50000, 50000],
})
nv = res.get("verdict", {})
record(
    "B3. NABL Negative Test Age (-28d) & Impossible Grade (M9999 / 50000 MPa)",
    broken=(nv.get("gateDecision") == "RELEASE_MILESTONE"),
    status=st,
    detail=f"decision={nv.get('gateDecision')}, fck={nv.get('is456Check',{}).get('fckMpa')}, age={nv.get('is456Check',{}).get('testAgeDays')}",
    is_500=(st >= 500 or st == 0),
)

# Attack 2D: NABL Empty/Malformed Body
st, res = post_raw("/api/quality/nabl-verify", {})
record(
    "B4. NABL Empty JSON Body {}",
    broken=(st == 200 and res.get("verdict", {}).get("gateDecision") == "RELEASE_MILESTONE"),
    status=st,
    detail=str(res)[:120],
    is_500=(st >= 500 or st == 0),
)

# Attack 2E: RFC 3161 Invalid Hex & Empty Body
st, res = post_raw("/api/evidence/timestamp", {"projectId": RT_PROJECT, "sha256Hex": "not-a-valid-hex"})
record(
    "B5. RFC 3161 Malformed sha256Hex Rejected Cleanly (4xx, not 500)",
    broken=(st == 200),
    status=st,
    detail=str(res)[:120],
    is_500=(st >= 500 or st == 0),
)

# Attack 2F: Vision Burst Corrupted Base64 Payload
st, res = post_raw("/api/vision/burst-dispatch", {
    "task": "AUDIT_4K_DEFECTS",
    "project_id": RT_PROJECT,
    "image_b64": "data:image/png;base64,THIS_IS_CORRUPT_GARBAGE!!!",
})
record(
    "B6. Vision Burst Corrupted Base64 Handling (Clean 4xx/502, no crash)",
    broken=(st == 200 and res.get("ok") is True),
    status=st,
    detail=str(res)[:130],
    is_500=(st == 500 or st == 0),
)

print("\n=== 3) SERVERLESS CONCURRENCY / HASH-CHAIN RACE CONDITION STRESS TEST (8 PARALLEL WRITES) ===", flush=True)
RACE_PROJECT = "sdb-race-torture-03"

def fire_parallel_write(idx: int) -> tuple[int, int, dict]:
    st, r = post_raw("/api/vernacular/sarvam-log", {
        "project_id": RACE_PROJECT,
        "transcript": f"Tower {(idx % 9) + 1} column check batch #{idx}, within 2 mm tolerance",
    })
    return idx, st, r

with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    results = list(pool.map(fire_parallel_write, range(1, 9)))

seqs = [r.get("persistence", {}).get("chainSeq") for _, _, r in results]
chains_ok = [r.get("persistence", {}).get("persistedChain") for _, _, r in results]
statuses = [s for _, s, _ in results]
print(f"  Parallel statuses: {statuses}", flush=True)
print(f"  Parallel chainSeqs: {seqs} | persistedChain={chains_ok}", flush=True)

st_v, vres = get_json(f"/api/audit/verify-chain?projectId={RACE_PROJECT}")
ver = vres.get("verification", {})
expected_min = 9  # 1 genesis + 8 parallel events
record(
    "C1. 8-Way Parallel Hash-Chain Concurrency Integrity (Zero Lost/Forked Blocks)",
    broken=(
        not ver.get("valid")
        or vres.get("storageMode") != "supabase"
        or ver.get("checkedEvents", 0) < expected_min
        or not all(chains_ok)
    ),
    status=st_v,
    detail=f"storage={vres.get('storageMode')}, valid={ver.get('valid')}, checked={ver.get('checkedEvents')} (expected >={expected_min}), allPersisted={all(chains_ok)}, reason={ver.get('reason')}",
    is_500=(st_v >= 500 or st_v == 0),
)

print("\n============================================================", flush=True)
print(f"RED-TEAM SUMMARY: {len(exploits)} BROKEN/EXPLOITS | {len(crashes_500)} CRASHES (500) | {len(held_firm)} HELD FIRM", flush=True)
print("============================================================", flush=True)
for e in exploits:
    print("  [EXPLOIT] " + e)
for c in crashes_500:
    print("  [500    ] " + c)
