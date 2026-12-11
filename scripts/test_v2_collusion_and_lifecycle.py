from __future__ import annotations

import hashlib
import json
import time
import urllib.error
import urllib.request

BASE = "https://quadillar-live-view.vercel.app"
STAMP = str(int(time.time()))[-6:]
PROJ = f"v2-home-house-{STAMP}"

REV1_HASH = hashlib.sha256(f"STR-S1-REV1-{STAMP}".encode()).hexdigest()
REV2_HASH = hashlib.sha256(f"STR-S1-REV2-{STAMP}".encode()).hexdigest()

passed: list[str] = []
failed: list[str] = []


def api(method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        BASE + path,
        data=data,
        headers={"Content-Type": "application/json"},
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as r:
            return r.status, json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"raw": raw[:240]}


def check(code: str, title: str, cond: bool, st: int, detail: str) -> None:
    line = f"{code}. {title} -> HTTP {st} | {detail}"
    if cond:
        passed.append(line)
        print(f"  [PASS] {line}", flush=True)
    else:
        failed.append(line)
        print(f"  [FAIL] {line}", flush=True)


print(f"=== LIVEVIEW v2: 6-PERSONA COLLUSION & FULL HOMEOWNER LIFECYCLE ({PROJ}) ===", flush=True)

# T1: Bootstrap HOME_VILLA project with 6 distinct human profiles + verify Layman Lens
st, r = api("POST", "/api/v2/governance", {
    "action": "BOOTSTRAP_PROJECT",
    "projectId": PROJ,
    "projectName": "Rathore Family Residence (G+2)",
    "scaleTier": "HOME_VILLA",
    "contractValueInr": 6500000,
    "members": [
        {"actorId": "usr_owner_rajesh", "displayName": "Rajesh (Homeowner)", "role": "HOMEOWNER"},
        {"actorId": "usr_arch_priya", "displayName": "Ar. Priya Sharma", "role": "ARCHITECT", "licenseRef": "CA/2018/99210"},
        {"actorId": "usr_seor_mehta", "displayName": "Er. R. Mehta (SEOR)", "role": "SEOR", "licenseRef": "STR-UP-4412"},
        {"actorId": "usr_mep_khan", "displayName": "Er. A. Khan (MEP)", "role": "MEP_ENGINEER", "licenseRef": "MEP-LKO-219"},
        {"actorId": "usr_cont_vikram", "displayName": "Vikram Builders", "role": "CONTRACTOR"},
        {"actorId": "usr_sup_raju", "displayName": "Raju (Site Supervisor)", "role": "SUPERVISOR"},
    ],
})
st_g, rg = api("GET", f"/api/v2/governance?projectId={PROJ}&actorId=usr_owner_rajesh")
check(
    "T1", "Bootstrap HOME_VILLA (6 Profiles) + Layman Traffic-Light Lens (Zero PLC Required)",
    st == 200 and st_g == 200
    and rg.get("viewer", {}).get("lens") == "LAYMAN_TRAFFIC_LIGHT"
    and rg.get("laymanSummary", {}).get("plcOrHardwareRequired") is False,
    st_g,
    f"lens={rg.get('viewer',{}).get('lens')} plcReq={rg.get('laymanSummary',{}).get('plcOrHardwareRequired')} safeEscrow=INR {rg.get('laymanSummary',{}).get('moneySafeInEscrowInr')}",
)

# T2: Contractor tries to freeze Structural GFC drawing -> 403; SEOR freezes Rev 1 then Rev 2 (Rev 1 superseded)
st_bad, rb = api("POST", "/api/v2/governance", {
    "action": "FREEZE_DRAWING",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "drawingCode": "STR-S1",
    "discipline": "STRUCTURAL",
    "fileSha256": REV1_HASH,
})
st_r1, _ = api("POST", "/api/v2/governance", {
    "action": "FREEZE_DRAWING",
    "projectId": PROJ,
    "actorId": "usr_seor_mehta",
    "drawingCode": "STR-S1",
    "discipline": "STRUCTURAL",
    "fileSha256": REV1_HASH,
})
st_r2, rr2 = api("POST", "/api/v2/governance", {
    "action": "FREEZE_DRAWING",
    "projectId": PROJ,
    "actorId": "usr_seor_mehta",
    "drawingCode": "STR-S1",
    "discipline": "STRUCTURAL",
    "fileSha256": REV2_HASH,
})
check(
    "T2", "Role-Locked GFC Drawing Freeze (Contractor Blocked 403 -> SEOR Freezes Rev 2)",
    st_bad == 403 and st_r1 == 200 and st_r2 == 200 and rr2.get("revisionNo") == 2 and rr2.get("supersededPreviousCount") == 1,
    st_r2,
    f"contractor=HTTP {st_bad} ({rb.get('code')}) | seorRev={rr2.get('revisionNo')} superseded={rr2.get('supersededPreviousCount')}",
)

G2_STEEL = f"{PROJ}:g2-slab-steel"
G4_MEP = f"{PROJ}:g4-concealed-mep"
G5_EXTRA = f"{PROJ}:g5-extra-work"

# T3: Supervisor submits rebar photos citing outdated WhatsApp PDF (Rev 1 hash) -> 409 SUPERSEDED_DRAWING_USED
st_old, rold = api("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF",
    "projectId": PROJ,
    "actorId": "usr_sup_raju",
    "gateId": G2_STEEL,
    "proof": {"drawingSha256": REV1_HASH, "photoHashes": ["photo_rebar_01_sha", "photo_rebar_02_sha"]},
})
check(
    "T3", "Outdated WhatsApp Drawing Trap (Superseded Rev 1 Rejected 409)",
    st_old == 409 and rold.get("code") == "SUPERSEDED_DRAWING_USED",
    st_old,
    f"code={rold.get('code')}",
)

# T4: Stage-Skipping Trap — Contractor tries Stage 4 Concealed Plumbing before Stage 2 Roof Steel is approved
st_skip, rskip = api("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G4_MEP,
    "proof": {"photoHashes": ["photo_hydro_pressure_01"]},
})
check(
    "T4", "Stage-Skipping Trap (Stage 4 Plumbing Blocked Before Stage 2 Steel Approved)",
    st_skip == 409 and rskip.get("code") == "STAGE_SEQUENCE_LOCKED",
    st_skip,
    f"code={rskip.get('code')} blocking={rskip.get('blockingGates')}",
)

# T5: Contractor submits valid Rev 2 photos -> then attempts SELF-APPROVAL -> 403
st_sub, rsub = api("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G2_STEEL,
    "proof": {"drawingSha256": REV2_HASH, "photoHashes": ["photo_rebar_rev2_a", "photo_rebar_rev2_b"], "notes": "1st floor slab rebar tied"},
})
st_self, rself = api("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G2_STEEL,
    "decision": "APPROVE",
})
check(
    "T5", "Contractor Self-Approval Exploit Blocked (403 Separation of Duties)",
    st_sub == 200 and st_self == 403 and rself.get("code") == "SELF_APPROVAL_FORBIDDEN",
    st_self,
    f"submit=HTTP {st_sub} | selfApprove=HTTP {st_self} ({rself.get('code')})",
)

# T6: Impatient Homeowner tries to force-approve Structural Steel without SEOR -> 403 LIFE_SAFETY_LOCK
st_own, rown = api("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE",
    "projectId": PROJ,
    "actorId": "usr_owner_rajesh",
    "gateId": G2_STEEL,
    "decision": "APPROVE",
    "remarks": "Looks fine to me, start pouring today!",
})
check(
    "T6", "Impatient Homeowner Blocked from Overriding Structural Life-Safety Lock (403)",
    st_own == 403 and rown.get("code") == "LIFE_SAFETY_LOCK",
    st_own,
    f"code={rown.get('code')} msg={str(rown.get('error'))[:85]}",
)

# T7: Cross-Discipline Intrusion — Architect tries to approve Structural Engineer's steel gate -> 403
st_arch, rarch = api("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE",
    "projectId": PROJ,
    "actorId": "usr_arch_priya",
    "gateId": G2_STEEL,
    "decision": "APPROVE",
})
check(
    "T7", "Cross-Discipline Intrusion (Architect Blocked from Approving SEOR Gate 403)",
    st_arch == 403 and rarch.get("code") == "UNAUTHORIZED_ROLE",
    st_arch,
    f"code={rarch.get('code')}",
)

# T8: SEOR REJECTS slab steel -> locks Supabase escrow lien -> Contractor payout claim BLOCKED 409
st_rej, rrej = api("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE",
    "projectId": PROJ,
    "actorId": "usr_seor_mehta",
    "gateId": G2_STEEL,
    "decision": "REJECT",
    "remarks": "25mm cover blocks missing on south cantilever beam; add chairs and re-upload.",
})
st_pay_early, rpe = api("POST", "/api/v2/governance", {
    "action": "RELEASE_STAGE_PAYMENT",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G2_STEEL,
})
check(
    "T8", "SEOR Reject -> Auto Escrow Lock (INR 3.8L) -> Early Payment Claim Blocked 409",
    st_rej == 200 and rrej.get("status") == "REJECTED_REMEDIATION" and st_pay_early == 409,
    st_pay_early,
    f"ncr={rrej.get('ncrId')} lockedInr={rrej.get('escrowLockedInr')} earlyPay={rpe.get('decision')}",
)

# T9: CLOSED-LOOP REMEDIATION — Contractor fixes & re-submits -> SEOR approves -> Lien CLEARS -> Payout Releases 200
st_fix, rfix = api("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G2_STEEL,
    "proof": {"drawingSha256": REV2_HASH, "photoHashes": ["photo_cover_blocks_fixed_1", "photo_chairs_fixed_2"], "notes": "25mm cover blocks & chairs installed"},
})
st_app, rapp = api("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE",
    "projectId": PROJ,
    "actorId": "usr_seor_mehta",
    "gateId": G2_STEEL,
    "decision": "APPROVE",
    "remarks": "Cover blocks & lapping verified per STR-S1 Rev 2. Cleared for pour.",
})
st_pay, rpay = api("POST", "/api/v2/governance", {
    "action": "RELEASE_STAGE_PAYMENT",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G2_STEEL,
})
check(
    "T9", "Full Remediation Loop (Fix -> SEOR Approve -> Lien Cleared -> Escrow Releases INR 3.8L)",
    st_fix == 200 and st_app == 200 and rapp.get("fullyApproved") is True and rapp.get("lienCleared") is True and st_pay == 200 and rpay.get("decision") == "DISBURSED_ESCROW_RELEASED",
    st_pay,
    f"remCycle={rfix.get('remediationCycle')} lienCleared={rapp.get('lienCleared')} ref={rpay.get('payoutRef')} amt=INR {rpay.get('amountInr')}",
)

# T10: Atomic Double-Spend Block via dedicated v2_document_claims table -> 409
st_dup, rdup = api("POST", "/api/v2/governance", {
    "action": "RELEASE_STAGE_PAYMENT",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G2_STEEL,
})
check(
    "T10", "Atomic Double-Spend Blocked via Dedicated v2_document_claims Table (409)",
    st_dup == 409 and rdup.get("code") == "ALREADY_DISBURSED",
    st_dup,
    f"decision={rdup.get('decision')}",
)

# T11: Dual-Signature Anti-Surprise-Bill Extra Work Lock (Architect signs 1/2 -> Payout still BLOCKED until Homeowner signs 2/2)
st_ex_sub, _ = api("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G5_EXTRA,
    "proof": {"quoteInr": 120000, "notes": "Additional pergola steel framing on terrace"},
})
st_ex_a, rexa = api("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE",
    "projectId": PROJ,
    "actorId": "usr_arch_priya",
    "gateId": G5_EXTRA,
    "decision": "APPROVE",
    "remarks": "Rate is fair market value.",
})
st_ex_pay1, rexp1 = api("POST", "/api/v2/governance", {
    "action": "RELEASE_STAGE_PAYMENT",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G5_EXTRA,
})
st_ex_o, rexo = api("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE",
    "projectId": PROJ,
    "actorId": "usr_owner_rajesh",
    "gateId": G5_EXTRA,
    "decision": "APPROVE",
    "remarks": "Budget approved for terrace pergola.",
})
st_ex_pay2, rexp2 = api("POST", "/api/v2/governance", {
    "action": "RELEASE_STAGE_PAYMENT",
    "projectId": PROJ,
    "actorId": "usr_cont_vikram",
    "gateId": G5_EXTRA,
})
check(
    "T11", "Dual-Signature Extra Work Lock (1/2 Arch Blocked 409 -> 2/2 Homeowner Unlocks 200)",
    st_ex_sub == 200
    and st_ex_a == 200 and rexa.get("fullyApproved") is False
    and st_ex_pay1 == 409
    and st_ex_o == 200 and rexo.get("fullyApproved") is True
    and st_ex_pay2 == 200,
    st_ex_pay2,
    f"afterArch={rexa.get('status')} payBeforeOwner=HTTP {st_ex_pay1} | afterOwner={rexo.get('status')} payAfterOwner={rexp2.get('payoutRef')}",
)

# T12: Concealed MEP & Waterproofing Point-of-No-Return (Now unlocked after Stage 2; Owner blocked 403; MEP clears 200)
st_mep_sub, _ = api("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF",
    "projectId": PROJ,
    "actorId": "usr_sup_raju",
    "gateId": G4_MEP,
    "proof": {"photoHashes": ["photo_ponding_48h_gauge_6bar"], "notes": "48h sunken slab ponding + 6-bar pressure hold"},
})
st_mep_own, rmepo = api("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE",
    "projectId": PROJ,
    "actorId": "usr_owner_rajesh",
    "gateId": G4_MEP,
    "decision": "APPROVE",
})
st_mep_eng, rmepe = api("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE",
    "projectId": PROJ,
    "actorId": "usr_mep_khan",
    "gateId": G4_MEP,
    "decision": "APPROVE",
    "remarks": "Zero pressure drop over 2h; zero dampness under slab.",
})
check(
    "T12", "Concealed MEP Point-of-No-Return (Owner Blocked 403 -> MEP Engineer Clears 200)",
    st_mep_sub == 200 and st_mep_own == 403 and rmepo.get("code") == "LIFE_SAFETY_LOCK" and st_mep_eng == 200 and rmepe.get("fullyApproved") is True,
    st_mep_eng,
    f"ownerBypass=HTTP {st_mep_own} ({rmepo.get('code')}) | mepClear={rmepe.get('status')}",
)

print("\n============================================================", flush=True)
print(f"LIVEVIEW v2 COLLUSION & LIFECYCLE SUITE: {len(passed)} PASSED / {len(failed)} FAILED", flush=True)
print("============================================================", flush=True)
for f in failed:
    print("  [FAILED] " + f)
