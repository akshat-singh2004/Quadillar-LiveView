from __future__ import annotations

import hashlib
import http.cookiejar
import json
import struct
import time
import urllib.error
import urllib.request
import zlib

BASE = "https://quadillar-live-view.vercel.app"
STAMP = str(int(time.time()))[-6:]
PROJ = f"ephemeral-audit-{STAMP}"


def make_png(r: int, g: int, b: int) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)
    raw = b"\x00" + bytes([r, g, b])
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


PNG_BLUEPRINT = make_png(20, 40, 80)
PNG_PHOTO_A = make_png(200, 50, 50)
PNG_PHOTO_B = make_png(50, 180, 90)
PNG_FOUNDATION_A = make_png(120, 90, 40)
PNG_FOUNDATION_B = make_png(95, 110, 60)
PNG_XRAY = make_png(10, 140, 210)
BP_SHA_EXPECTED = hashlib.sha256(PNG_BLUEPRINT).hexdigest()


class DeviceSession:
    def __init__(self, label: str):
        self.label = label
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def json_req(self, method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(BASE + path, data=data, headers={"Content-Type": "application/json"}, method=method)
        try:
            with self.opener.open(req, timeout=45) as r:
                return r.status, json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", errors="replace")
            try:
                return e.code, json.loads(raw)
            except Exception:
                return e.code, {"raw": raw[:200]}

    def upload_png(self, gate_id: str, asset_kind: str, room: str, filename: str, img_bytes: bytes) -> tuple[int, dict]:
        boundary = f"----QdlBoundary{STAMP}"
        parts = []
        for k, v in [("gateId", gate_id), ("assetKind", asset_kind), ("roomOrZone", room)]:
            parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode())
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\nContent-Type: image/png\r\n\r\n".encode()
            + img_bytes
            + b"\r\n"
        )
        parts.append(f"--{boundary}--\r\n".encode())
        body = b"".join(parts)
        req = urllib.request.Request(
            BASE + "/api/v2/media",
            data=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            method="POST",
        )
        try:
            with self.opener.open(req, timeout=45) as r:
                return r.status, json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", errors="replace")
            try:
                return e.code, json.loads(raw)
            except Exception:
                return e.code, {"raw": raw[:200]}


passed, failed = [], []


def check(code: str, title: str, cond: bool, st: int, detail: str) -> None:
    line = f"{code}. {title} -> HTTP {st} | {detail}"
    (passed if cond else failed).append(line)
    print(f"  [{'PASS' if cond else 'FAIL'}] {line}", flush=True)


anon = DeviceSession("anon")
owner = DeviceSession("owner_phone")
seor = DeviceSession("seor_laptop")
contractor = DeviceSession("contractor_phone")

print(f"=== PURE GOLD SPRINT 1+2: 12-CHECK ZERO-LEAKAGE FULL AUDIT ({PROJ}) ===", flush=True)

# S1: Zero cross-tenant leakage
st_g, rg = anon.json_req("GET", "/api/v2/governance")
st_m, rm = anon.json_req("POST", "/api/v2/governance", {"action": "ADD_MEMBER", "displayName": "Hacker", "role": "SEOR"})
check("S1", "Zero Cross-Tenant Leakage & Unauthenticated Mutation Blocked (401)",
      st_g == 200 and rg.get("authenticated") is False and rg.get("projects") == [] and st_m == 401,
      st_m, f"anonAuth={rg.get('authenticated')} mutationCode={rm.get('code')}")

# S2: Bootstrap 7-Stage Backbone (8 gates including optional change order) + Role Invites
st_b, rb = owner.json_req("POST", "/api/v2/governance", {
    "action": "BOOTSTRAP_PROJECT",
    "projectId": PROJ,
    "projectName": "Ephemeral Verification Bench",
    "scaleTier": "HOME_VILLA",
    "contractValueInr": 1000000,
    "members": [{"actorId": "usr_owner", "displayName": "Project Owner", "role": "HOMEOWNER"}],
})
st_add1, r_seor_inv = owner.json_req("POST", "/api/v2/governance", {
    "action": "ADD_MEMBER", "newActorId": "usr_seor", "displayName": "Lead SEOR", "role": "SEOR", "licenseRef": "SEOR-01",
})
st_add2, r_cont_inv = owner.json_req("POST", "/api/v2/governance", {
    "action": "ADD_MEMBER", "newActorId": "usr_contractor", "displayName": "Site Contractor", "role": "CONTRACTOR",
})
gate_count = len(rb.get("gatesInitialized", []))
check("S2", "7-Stage Backbone Initialized (Stages 0-6 + DLP + Change Order) & Role Invites Minted",
      st_b == 200 and gate_count == 8 and st_add1 == 200 and st_add2 == 200 and bool(r_seor_inv.get("inviteToken")),
      st_b, f"gatesInitialized={gate_count}")

# S3: Multi-device invite claim
st_c1, rc1 = seor.json_req("POST", "/api/v2/session", {"action": "CLAIM_INVITE", "token": r_seor_inv.get("inviteToken", "")})
st_c2, rc2 = contractor.json_req("POST", "/api/v2/session", {"action": "CLAIM_INVITE", "token": r_cont_inv.get("inviteToken", "")})
check("S3", "Multi-Device Role Invite Claim Sets Independent HttpOnly Cookies",
      st_c1 == 200 and rc1.get("session", {}).get("role") == "SEOR" and st_c2 == 200 and rc2.get("session", {}).get("role") == "CONTRACTOR",
      st_c2, f"seor={rc1.get('session',{}).get('role')} contractor={rc2.get('session',{}).get('role')}")

# S4: Session Impersonation Blocked
st_imp, rimp = contractor.json_req("POST", "/api/v2/governance", {
    "action": "FREEZE_DRAWING", "actorId": "usr_seor", "drawingCode": "STR-S1", "discipline": "STRUCTURAL", "fileSha256": BP_SHA_EXPECTED,
})
check("S4", "Session Impersonation Exploit Blocked (Contractor Spoofing SEOR -> 403)",
      st_imp == 403 and rimp.get("code") == "SESSION_IMPERSONATION_BLOCKED",
      st_imp, f"code={rimp.get('code')}")

G0_GFC = f"{PROJ}:g0-gfc-struct"
G1_FOUND = f"{PROJ}:g1-foundation"
G2_STEEL = f"{PROJ}:g2-slab-steel"
G4_MEP = f"{PROJ}:g4-concealed-mep"

# S5: Private Blueprint Upload (Server SHA-256) + SEOR GFC Freeze
st_up0, rup0 = seor.upload_png(G0_GFC, "GFC_BLUEPRINT", "STR-S1", "blueprint_str_s1.png", PNG_BLUEPRINT)
bp_sha = rup0.get("asset", {}).get("sha256_hex", "")
st_frz, rfrz = seor.json_req("POST", "/api/v2/governance", {
    "action": "FREEZE_DRAWING", "drawingCode": "STR-S1", "discipline": "STRUCTURAL", "fileSha256": bp_sha,
})
check("S5", "Private Blueprint Upload (Authoritative Server SHA-256) + SEOR GFC Freeze",
      st_up0 == 200 and bp_sha == BP_SHA_EXPECTED and bool(rup0.get("asset", {}).get("signed_url")) and st_frz == 200,
      st_frz, f"shaMatch={bp_sha == BP_SHA_EXPECTED} rev={rfrz.get('revisionNo')}")

# S6: Clear Stage 1 Foundation (Anti-Duplicate Photo Fraud Test + 2 Distinct Photos Pass)
contractor.upload_png(G1_FOUND, "SITE_PHOTO", "Footing Pit A", "dup_1.png", PNG_FOUNDATION_A)
contractor.upload_png(G1_FOUND, "SITE_PHOTO", "Footing Pit A", "dup_2.png", PNG_FOUNDATION_A)  # identical bytes!
st_dup, rdup = contractor.json_req("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF", "gateId": G1_FOUND, "proof": {"drawingSha256": bp_sha, "notes": "Trying duplicate photo"},
})
contractor.upload_png(G1_FOUND, "SITE_PHOTO", "Footing Pit B", "distinct_2.png", PNG_FOUNDATION_B)
st_f_ok, rf_ok = contractor.json_req("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF", "gateId": G1_FOUND, "proof": {"drawingSha256": bp_sha, "notes": "Two distinct foundation photos"},
})
st_f_app, rf_app = seor.json_req("POST", "/api/v2/governance", {
    "action": "REVIEW_GATE", "gateId": G1_FOUND, "decision": "APPROVE", "remarks": "Foundation verified",
})
check("S6", "Anti-Duplicate-Photo Fraud Catch (Identical Twice -> 400) + 2 Distinct Photos Clear Stage 1 (200)",
      st_dup == 400 and st_f_ok == 200 and rf_ok.get("verifiedPhotoCount") == 2 and st_f_app == 200 and rf_app.get("fullyApproved") is True,
      st_f_app, f"dupAttempt=HTTP {st_dup} | distinctPhotos={rf_ok.get('verifiedPhotoCount')} seorApproved={rf_app.get('fullyApproved')}")

# S7: Stage 2 Slab Steel Distinct Photos + Fault Pin-Drop Authority
st_p1, rp1 = contractor.upload_png(G2_STEEL, "SITE_PHOTO", "First Floor Slab", "rebar_01.png", PNG_PHOTO_A)
st_p2, rp2 = contractor.upload_png(G2_STEEL, "SITE_PHOTO", "First Floor Slab", "cover_02.png", PNG_PHOTO_B)
asset_id = rp1.get("asset", {}).get("asset_id", "")
st_sub2, rsub2 = contractor.json_req("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF", "gateId": G2_STEEL, "proof": {"drawingSha256": bp_sha, "notes": "First floor rebar tied"},
})
st_cpin, rcpin = contractor.json_req("PATCH", "/api/v2/media", {
    "assetId": asset_id, "action": "ADD_PIN", "xPct": 50, "yPct": 50, "note": "Unauthorized",
})
st_spin, rspin = seor.json_req("PATCH", "/api/v2/media", {
    "assetId": asset_id, "action": "ADD_PIN", "xPct": 42.5, "yPct": 61.2, "note": "Missing 25mm cover block",
})
check("S7", "Stage 2 Distinct Upload + Fault Pin-Drop Authority (Contractor 403 -> SEOR Pin 200)",
      st_p1 == 200 and st_p2 == 200 and st_sub2 == 200 and st_cpin == 403 and st_spin == 200 and len(rspin.get("faultPins", [])) == 1,
      st_spin, f"contractorPin=HTTP {st_cpin} | seorPins={len(rspin.get('faultPins', []))}")

# S8: Owner Wall X-Ray Vault Auto-Archives Concealed MEP Photo
st_xr, _ = contractor.upload_png(G4_MEP, "XRAY_CONCEALED_MEP", "Master Bath South Wall", "pipes_xray.png", PNG_XRAY)
st_og, rog = owner.json_req("GET", "/api/v2/governance")
xray_items = rog.get("xrayVault", [])
check("S8", "Owner Wall X-Ray Vault Auto-Archives Concealed MEP Photo by Room with Signed URL",
      st_xr == 200 and st_og == 200 and len(xray_items) == 1 and xray_items[0].get("room_or_zone") == "Master Bath South Wall" and bool(xray_items[0].get("signed_url")),
      st_og, f"vaultCount={len(xray_items)} room={xray_items[0].get('room_or_zone') if xray_items else None}")

# S9: Dynamic Per-Floor Composer (Contractor Blocked 403 -> SEOR Clones 'Second Floor' Structural + MEP Gates 200)
st_cf, rcf = contractor.json_req("POST", "/api/v2/governance", {"action": "ADD_FLOOR_GATES", "floorLabel": "Second Floor", "stagePayoutInr": 500000})
st_sf, rsf = seor.json_req("POST", "/api/v2/governance", {"action": "ADD_FLOOR_GATES", "floorLabel": "Second Floor", "stagePayoutInr": 500000})
check("S9", "Dynamic Per-Floor Composer (Contractor Blocked 403 -> SEOR Adds Second Floor Pair 200)",
      st_cf == 403 and st_sf == 200 and len(rsf.get("createdGates", [])) == 2,
      st_sf, f"contractor=HTTP {st_cf} | created={len(rsf.get('createdGates', []))}")

# S10: Approved Stage Carries Full Signer Metadata for Printable BSA-63 Certificate
gates_list = rog.get("gates", [])
g1_view = next((g for g in gates_list if g.get("gateId") == G1_FOUND), {})
signers = g1_view.get("proView", {}).get("approvedByActors", [])
check("S10", "BSA-63 Signed Certificate Data Ready (Approved Gate Carries Verified Signer Timestamp & Media)",
      g1_view.get("proView", {}).get("status") == "APPROVED" and len(signers) == 1 and len(g1_view.get("media", [])) >= 3,
      st_og, f"status={g1_view.get('proView',{}).get('status')} signers={len(signers)} photos={len(g1_view.get('media', []))}")

# S11: Self-Cleaning Zero-Data Teardown
st_cdel, _ = contractor.json_req("POST", "/api/v2/governance", {"action": "DELETE_PROJECT"})
st_odel, rodel = owner.json_req("POST", "/api/v2/governance", {"action": "DELETE_PROJECT"})
check("S11", "Self-Cleaning Zero-Data Teardown (Contractor Blocked 403 -> Owner Wipes DB + All Storage 200)",
      st_cdel == 403 and st_odel == 200 and rodel.get("storageFilesRemoved", 0) >= 7,
      st_odel, f"contractorDel=HTTP {st_cdel} | storageFilesRemoved={rodel.get('storageFilesRemoved')}")

# S12: Confirm Zero Residual Data
st_after, rafter = owner.json_req("GET", "/api/v2/governance")
check("S12", "Post-Teardown Clean-Slate Confirmed (Authenticated=False, Zero Residual Data)",
      st_after == 200 and rafter.get("authenticated") is False and rafter.get("project") is None,
      st_after, f"authenticated={rafter.get('authenticated')} project={rafter.get('project')}")

print("\n============================================================", flush=True)
print(f"PURE GOLD SPRINT 1+2 FULL AUDIT: {len(passed)} PASSED / {len(failed)} FAILED", flush=True)
print("============================================================", flush=True)
for f in failed:
    print("  [FAILED] " + f)
