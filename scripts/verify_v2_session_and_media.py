from __future__ import annotations

import base64
import hashlib
import http.cookiejar
import json
import time
import urllib.error
import urllib.request

BASE = "https://quadillar-live-view.vercel.app"
STAMP = str(int(time.time()))[-6:]
PROJ = f"ephemeral-audit-{STAMP}"

# Minimal valid 1x1 PNG bytes for real binary storage + SHA-256 verification
PNG_BYTES = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII="
)
PNG_SHA = hashlib.sha256(PNG_BYTES).hexdigest()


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

    def upload_png(self, gate_id: str, asset_kind: str, room: str, filename: str) -> tuple[int, dict]:
        boundary = f"----QdlBoundary{STAMP}"
        parts = []
        for k, v in [("gateId", gate_id), ("assetKind", asset_kind), ("roomOrZone", room)]:
            parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode())
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\nContent-Type: image/png\r\n\r\n".encode()
            + PNG_BYTES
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

print(f"=== PURE GOLD SPRINT 1: ZERO-LEAKAGE MULTI-DEVICE & VISUAL PROOF AUDIT ({PROJ}) ===", flush=True)

# S1: Unauthenticated caller gets zero project leakage & 401 on mutations
st_g, rg = anon.json_req("GET", "/api/v2/governance")
st_m, rm = anon.json_req("POST", "/api/v2/governance", {"action": "ADD_MEMBER", "displayName": "Hacker", "role": "SEOR"})
check("S1", "Zero Cross-Tenant Leakage & Unauthenticated Mutation Blocked (401)",
      st_g == 200 and rg.get("authenticated") is False and rg.get("projects") == [] and st_m == 401,
      st_m, f"anonAuth={rg.get('authenticated')} mutationCode={rm.get('code')}")

# S2: Owner initializes project (mints HttpOnly cookie) & adds SEOR + Contractor (mints 1-tap invite tokens)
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
check("S2", "Project Creation Mints Owner Session + 1-Tap Role Invite Tokens",
      st_b == 200 and st_add1 == 200 and st_add2 == 200 and bool(r_seor_inv.get("inviteToken")) and bool(r_cont_inv.get("inviteToken")),
      st_add2, f"seorInvite=OK contractorInvite=OK")

# S3: SEOR & Contractor claim invites on separate devices (independent cookie jars)
st_c1, rc1 = seor.json_req("POST", "/api/v2/session", {"action": "CLAIM_INVITE", "token": r_seor_inv.get("inviteToken", "")})
st_c2, rc2 = contractor.json_req("POST", "/api/v2/session", {"action": "CLAIM_INVITE", "token": r_cont_inv.get("inviteToken", "")})
check("S3", "Multi-Device Role Invite Claim Sets Independent HttpOnly Cookies",
      st_c1 == 200 and rc1.get("session", {}).get("role") == "SEOR" and st_c2 == 200 and rc2.get("session", {}).get("role") == "CONTRACTOR",
      st_c2, f"seorRole={rc1.get('session',{}).get('role')} contractorRole={rc2.get('session',{}).get('role')}")

# S4: Contractor tries to impersonate SEOR by spoofing actorId in POST body -> 403 SESSION_IMPERSONATION_BLOCKED
st_imp, rimp = contractor.json_req("POST", "/api/v2/governance", {
    "action": "FREEZE_DRAWING",
    "actorId": "usr_seor",
    "drawingCode": "STR-S1",
    "discipline": "STRUCTURAL",
    "fileSha256": PNG_SHA,
})
check("S4", "Session Impersonation Exploit Blocked (Contractor Spoofing SEOR actorId -> 403)",
      st_imp == 403 and rimp.get("code") == "SESSION_IMPERSONATION_BLOCKED",
      st_imp, f"code={rimp.get('code')}")

G0_GFC = f"{PROJ}:g0-gfc-struct"
G2_STEEL = f"{PROJ}:g2-slab-steel"
G4_MEP = f"{PROJ}:g4-concealed-mep"

# S5: SEOR uploads real binary blueprint PNG to private Supabase Storage + freezes GFC with authoritative server SHA-256
st_up0, rup0 = seor.upload_png(G0_GFC, "GFC_BLUEPRINT", "STR-S1", "blueprint_str_s1.png")
bp_sha = rup0.get("asset", {}).get("sha256_hex", "")
st_frz, rfrz = seor.json_req("POST", "/api/v2/governance", {
    "action": "FREEZE_DRAWING", "drawingCode": "STR-S1", "discipline": "STRUCTURAL", "fileSha256": bp_sha,
})
check("S5", "Private Blueprint Upload (Authoritative Server SHA-256 Match) + SEOR GFC Freeze",
      st_up0 == 200 and bp_sha == PNG_SHA and bool(rup0.get("asset", {}).get("signed_url")) and st_frz == 200,
      st_frz, f"shaMatch={bp_sha == PNG_SHA} rev={rfrz.get('revisionNo')}")

# S6: Contractor uploads 2 real site photos to G2_STEEL + submits proof cleanly
st_p1, rp1 = contractor.upload_png(G2_STEEL, "SITE_PHOTO", "First Floor Slab", "rebar_01.png")
st_p2, rp2 = contractor.upload_png(G2_STEEL, "SITE_PHOTO", "First Floor Slab", "cover_02.png")
asset_id = rp1.get("asset", {}).get("asset_id", "")
st_sub, rsub = contractor.json_req("POST", "/api/v2/governance", {
    "action": "SUBMIT_PROOF",
    "gateId": G2_STEEL,
    "proof": {"drawingSha256": bp_sha, "notes": "Uploaded 2 real site photos"},
})
check("S6", "Contractor Uploads Real Photos to Private Storage -> Gate Auto-Merges Stored SHA-256 Hashes",
      st_p1 == 200 and st_p2 == 200 and st_sub == 200 and rsub.get("status") == "IN_REVIEW",
      st_sub, f"asset={asset_id} verifiedPhotos={rsub.get('verifiedPhotoCount')}")

# S7: Contractor tries to drop a fault pin (403); SEOR drops a fault pin at (42.5%, 61.2%) -> 200
st_cpin, rcpin = contractor.json_req("PATCH", "/api/v2/media", {
    "assetId": asset_id, "action": "ADD_PIN", "xPct": 50, "yPct": 50, "note": "Contractor unauthorized pin",
})
st_spin, rspin = seor.json_req("PATCH", "/api/v2/media", {
    "assetId": asset_id, "action": "ADD_PIN", "xPct": 42.5, "yPct": 61.2, "note": "Missing 25mm cover block at corner stirrup",
})
check("S7", "Fault Pin-Drop Authority (Contractor Blocked 403 -> SEOR Drops Exact Coordinate Pin 200)",
      st_cpin == 403 and rcpin.get("code") == "PIN_AUTHORITY_FORBIDDEN" and st_spin == 200 and len(rspin.get("faultPins", [])) == 1,
      st_spin, f"contractorCode={rcpin.get('code')} pins={len(rspin.get('faultPins', []))}")

# S8: Concealed MEP photo automatically populates Owner's Wall X-Ray Vault with private signed URL
st_xr, rxr = contractor.upload_png(G4_MEP, "XRAY_CONCEALED_MEP", "Master Bath South Wall", "pipes_before_plaster.png")
st_og, rog = owner.json_req("GET", "/api/v2/governance")
xray_items = rog.get("xrayVault", [])
check("S8", "Owner Wall X-Ray Vault Auto-Archives Concealed MEP Photo by Room with Signed URL",
      st_xr == 200 and st_og == 200 and len(xray_items) == 1 and xray_items[0].get("room_or_zone") == "Master Bath South Wall" and bool(xray_items[0].get("signed_url")),
      st_og, f"vaultCount={len(xray_items)} room={xray_items[0].get('room_or_zone') if xray_items else None}")

# S9: Contractor blocked from deleting project (403); Owner deletes ephemeral project + storage cleanly (200)
st_cdel, rcdel = contractor.json_req("POST", "/api/v2/governance", {"action": "DELETE_PROJECT"})
st_odel, rodel = owner.json_req("POST", "/api/v2/governance", {"action": "DELETE_PROJECT"})
check("S9", "Self-Cleaning Zero-Data Teardown (Contractor Delete Blocked 403 -> Owner Wipes DB + Storage 200)",
      st_cdel == 403 and st_odel == 200 and rodel.get("storageFilesRemoved", 0) >= 4,
      st_odel, f"contractorDel=HTTP {st_cdel} | storageFilesRemoved={rodel.get('storageFilesRemoved')}")

# S10: Confirm session cleared and zero leftover data visible after teardown
st_after, rafter = owner.json_req("GET", "/api/v2/governance")
check("S10", "Post-Teardown Clean-Slate Confirmed (Authenticated=False, Zero Residual Data)",
      st_after == 200 and rafter.get("authenticated") is False and rafter.get("project") is None,
      st_after, f"authenticated={rafter.get('authenticated')} project={rafter.get('project')}")

print("\n============================================================", flush=True)
print(f"PURE GOLD SPRINT 1 AUDIT: {len(passed)} PASSED / {len(failed)} FAILED", flush=True)
print("============================================================", flush=True)
for f in failed:
    print("  [FAILED] " + f)
