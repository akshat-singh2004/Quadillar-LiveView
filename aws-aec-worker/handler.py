import base64
import hashlib
import hmac
import io
import json
import os
import tempfile
import time
from typing import Any, Dict, List

import boto3
import ifcopenshell
import numpy as np
import trimesh
from scipy.spatial import cKDTree

AWS_REGION = os.environ.get("AWS_REGION", "ap-south-1")
S3_BUCKET = os.environ.get("S3_BUCKET", "")
SIDECAR_SECRET = os.environ.get("SIDECAR_SECRET", "")

s3 = boto3.client("s3", region_name=AWS_REGION)
textract = boto3.client("textract", region_name=AWS_REGION)


def _resp(status: int, body: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body),
    }


def _check_auth(event: Dict[str, Any]) -> bool:
    if not SIDECAR_SECRET:
        return False
    headers = {str(k).lower(): str(v) for k, v in (event.get("headers") or {}).items()}
    return hmac.compare_digest(headers.get("x-quadillar-secret", ""), SIDECAR_SECRET)


def _extract_ifc_summary(ifc_bytes: bytes) -> Dict[str, Any]:
    with tempfile.NamedTemporaryFile(suffix=".ifc", delete=True) as tmp:
        tmp.write(ifc_bytes)
        tmp.flush()
        model = ifcopenshell.open(tmp.name)

    categories = ["IfcWall", "IfcSlab", "IfcBeam", "IfcColumn", "IfcFooting", "IfcDoor", "IfcWindow", "IfcStair"]
    counts, guids = {}, {}
    for cls in categories:
        elems = model.by_type(cls)
        counts[cls] = len(elems)
        for el in elems:
            guids[el.GlobalId] = {"type": cls, "name": getattr(el, "Name", "") or ""}

    return {
        "schema": model.schema,
        "sha256": hashlib.sha256(ifc_bytes).hexdigest(),
        "elementCounts": counts,
        "totalTrackedElements": sum(counts.values()),
        "_guids": guids,
    }


def _handle_ifc_audit(payload: Dict[str, Any]) -> Dict[str, Any]:
    ifc_b64 = payload.get("ifc_b64", "")
    if not ifc_b64:
        return _resp(400, {"ok": False, "error": "ifc_b64 is required."})
    curr = _extract_ifc_summary(base64.b64decode(ifc_b64))
    curr_guids = curr.pop("_guids")

    diff = None
    if payload.get("prev_ifc_b64"):
        prev = _extract_ifc_summary(base64.b64decode(payload["prev_ifc_b64"]))
        prev_guids = prev.pop("_guids")
        added = [curr_guids[g] | {"globalId": g} for g in (set(curr_guids) - set(prev_guids))]
        removed = [prev_guids[g] | {"globalId": g} for g in (set(prev_guids) - set(curr_guids))]
        renamed = [
            {"globalId": g, "from": prev_guids[g]["name"], "to": curr_guids[g]["name"]}
            for g in (set(curr_guids) & set(prev_guids))
            if prev_guids[g]["name"] != curr_guids[g]["name"]
        ]
        diff = {
            "prevSha256": prev["sha256"],
            "addedCount": len(added),
            "removedCount": len(removed),
            "renamedCount": len(renamed),
            "addedSample": added[:25],
            "removedSample": removed[:25],
            "renamedSample": renamed[:25],
        }

    return _resp(200, {"ok": True, "engine": "AWS_LAMBDA_IFCOPENSHELL", "audit": curr, "revisionDiff": diff})


def _load_points(raw: bytes, ext: str) -> np.ndarray:
    loaded = trimesh.load(io.BytesIO(raw), file_type=ext, force="scene")
    pts: List[np.ndarray] = []
    if isinstance(loaded, trimesh.Scene):
        for geom in loaded.geometry.values():
            if hasattr(geom, "vertices") and len(geom.vertices) > 0:
                pts.append(np.asarray(geom.vertices, dtype=np.float64))
    elif hasattr(loaded, "vertices"):
        pts.append(np.asarray(loaded.vertices, dtype=np.float64))
    if not pts:
        raise ValueError("No 3D vertices found in geometry payload.")
    return np.vstack(pts)


def _handle_scan_deviation(payload: Dict[str, Any]) -> Dict[str, Any]:
    scan_b64, ref_b64 = payload.get("scan_ply_b64", ""), payload.get("reference_ply_b64", "")
    tolerance_mm = float(payload.get("tolerance_mm", 10.0))
    unit_scale_to_mm = float(payload.get("unit_scale_to_mm", 1000.0))
    if not scan_b64 or not ref_b64:
        return _resp(400, {"ok": False, "error": "scan_ply_b64 and reference_ply_b64 are required."})

    scan_pts = _load_points(base64.b64decode(scan_b64), payload.get("scan_ext", "ply"))
    ref_pts = _load_points(base64.b64decode(ref_b64), payload.get("reference_ext", "ply"))
    if len(scan_pts) > 150000:
        scan_pts = scan_pts[np.linspace(0, len(scan_pts) - 1, 150000, dtype=int)]

    dists_mm = cKDTree(ref_pts).query(scan_pts, k=1)[0] * unit_scale_to_mm
    within_pct = float(np.mean(dists_mm <= tolerance_mm) * 100.0)
    return _resp(
        200,
        {
            "ok": True,
            "engine": "AWS_LAMBDA_SCIPY_KDTREE",
            "pointsEvaluated": int(len(scan_pts)),
            "toleranceMm": tolerance_mm,
            "rmsDeviationMm": round(float(np.sqrt(np.mean(dists_mm ** 2))), 2),
            "p95DeviationMm": round(float(np.percentile(dists_mm, 95)), 2),
            "maxDeviationMm": round(float(np.max(dists_mm)), 2),
            "withinTolerancePct": round(within_pct, 2),
            "verdict": "PASS" if within_pct >= 95.0 else "DEVIATION_HOLD",
        },
    )


def _handle_textract(payload: Dict[str, Any]) -> Dict[str, Any]:
    doc_b64 = payload.get("document_b64", "")
    if not doc_b64:
        return _resp(400, {"ok": False, "error": "document_b64 is required."})
    raw = base64.b64decode(doc_b64)
    blocks = textract.analyze_document(Document={"Bytes": raw}, FeatureTypes=["TABLES", "FORMS"]).get("Blocks", [])
    by_id = {b["Id"]: b for b in blocks}
    lines = [b.get("Text", "") for b in blocks if b.get("BlockType") == "LINE"]

    tables: List[List[List[str]]] = []
    for b in blocks:
        if b.get("BlockType") != "TABLE":
            continue
        grid: Dict[int, Dict[int, str]] = {}
        for rel in b.get("Relationships", []):
            if rel.get("Type") != "CHILD":
                continue
            for cid in rel.get("Ids", []):
                cell = by_id.get(cid, {})
                if cell.get("BlockType") != "CELL":
                    continue
                r, c = int(cell.get("RowIndex", 1)), int(cell.get("ColumnIndex", 1))
                words = [
                    by_id.get(wid, {}).get("Text", "")
                    for crel in cell.get("Relationships", [])
                    if crel.get("Type") == "CHILD"
                    for wid in crel.get("Ids", [])
                    if by_id.get(wid, {}).get("BlockType") == "WORD"
                ]
                grid.setdefault(r, {})[c] = " ".join(words).strip()
        tables.append(
            [[grid[r].get(c, "") for c in range(1, max(grid[r].keys(), default=0) + 1)] for r in sorted(grid.keys())]
        )

    return _resp(
        200,
        {
            "ok": True,
            "engine": "AWS_TEXTRACT_AP_SOUTH_1",
            "docSha256": hashlib.sha256(raw).hexdigest(),
            "lineCount": len(lines),
            "tableCount": len(tables),
            "lines": lines[:200],
            "tables": tables[:10],
        },
    )


def _handle_s3_presign(payload: Dict[str, Any]) -> Dict[str, Any]:
    if not S3_BUCKET:
        return _resp(500, {"ok": False, "error": "S3_BUCKET not configured on Lambda."})
    project_id = str(payload.get("project_id", "unassigned")).strip().lower().replace("/", "_")
    file_name = str(payload.get("file_name", "asset.bin")).strip().replace("/", "_")
    content_type = str(payload.get("content_type", "application/octet-stream"))
    key = f"projects/{project_id}/{int(time.time())}-{file_name}"
    return _resp(
        200,
        {
            "ok": True,
            "bucket": S3_BUCKET,
            "key": key,
            "putUrl": s3.generate_presigned_url(
                "put_object", Params={"Bucket": S3_BUCKET, "Key": key, "ContentType": content_type}, ExpiresIn=900
            ),
            "getUrl": s3.generate_presigned_url(
                "get_object", Params={"Bucket": S3_BUCKET, "Key": key}, ExpiresIn=3600
            ),
        },
    )


def lambda_handler(event: Dict[str, Any], _context: Any) -> Dict[str, Any]:
    if not _check_auth(event):
        return _resp(401, {"ok": False, "code": "SIDECAR_UNAUTHORIZED", "error": "Invalid x-quadillar-secret header."})
    try:
        raw_body = event.get("body") or "{}"
        if event.get("isBase64Encoded"):
            raw_body = base64.b64decode(raw_body).decode("utf-8")
        payload = json.loads(raw_body) if isinstance(raw_body, str) else raw_body
        task = str(payload.get("task", "HEALTH")).upper()
        if task == "HEALTH":
            return _resp(
                200,
                {
                    "ok": True,
                    "region": AWS_REGION,
                    "bucket": S3_BUCKET,
                    "ifcopenshellVersion": getattr(ifcopenshell, "version", "installed"),
                    "tasks": ["HEALTH", "IFC_AUDIT", "SCAN_DEVIATION", "TEXTRACT_PARSE", "S3_PRESIGN_UPLOAD"],
                },
            )
        if task == "IFC_AUDIT":
            return _handle_ifc_audit(payload)
        if task == "SCAN_DEVIATION":
            return _handle_scan_deviation(payload)
        if task == "TEXTRACT_PARSE":
            return _handle_textract(payload)
        if task == "S3_PRESIGN_UPLOAD":
            return _handle_s3_presign(payload)
        return _resp(400, {"ok": False, "error": f"Unknown task '{task}'."})
    except Exception as exc:
        return _resp(500, {"ok": False, "error": str(exc)})
