from __future__ import annotations

import argparse
import base64
import hashlib
import json
import math
import struct
import time
import urllib.error
import urllib.request
import zlib
from datetime import datetime, timezone
from pathlib import Path

import ifcopenshell
import ifcopenshell.geom
import numpy as np
import open3d as o3d

SKIP_IFC_TYPES = {
    "IfcOpeningElement",
    "IfcSpace",
    "IfcSite",
    "IfcBuilding",
    "IfcBuildingStorey",
    "IfcAnnotation",
    "IfcGrid",
    "IfcVirtualElement",
}


def encode_png_rgb(rgb: np.ndarray) -> bytes:
    arr = np.ascontiguousarray(rgb, dtype=np.uint8)
    h, w, _ = arr.shape
    raw = b"".join(b"\x00" + arr[y].tobytes() for y in range(h))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack("!IIBBBBB", w, h, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")


def render_deviation_snapshot_png(pts: np.ndarray, colors: np.ndarray, width: int = 720, height: int = 440) -> bytes:
    """Render dual-view (isometric + plan) RGB deviation heatmap snapshot with zero extra dependencies."""
    img = np.full((height, width, 3), (12, 15, 22), dtype=np.uint8)
    if len(pts) == 0:
        return encode_png_rgb(img)

    # Isometric projection (left half) + Top-down XY plan (right half)
    centered = pts - pts.mean(axis=0)
    yaw, pitch = math.radians(38.0), math.radians(28.0)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    rx = cy * centered[:, 0] - sy * centered[:, 1]
    ry = sy * centered[:, 0] + cy * centered[:, 1]
    iso_x = rx
    iso_y = cp * centered[:, 2] - sp * ry

    def splat(u_vals: np.ndarray, v_vals: np.ndarray, x0: int, panel_w: int) -> None:
        pad = 24
        u_min, u_max = float(u_vals.min()), float(u_vals.max())
        v_min, v_max = float(v_vals.min()), float(v_vals.max())
        scale = min((panel_w - 2 * pad) / max(u_max - u_min, 1e-4), (height - 2 * pad) / max(v_max - v_min, 1e-4))
        px = np.clip((x0 + pad + (u_vals - u_min) * scale).astype(int), x0, x0 + panel_w - 2)
        py = np.clip((height - pad - (v_vals - v_min) * scale).astype(int), 1, height - 2)
        rgb = np.clip(colors * 255.0, 0, 255).astype(np.uint8)
        # Draw green/grey first, then amber/red on top so NCR breaches are always visible
        order = np.argsort(colors[:, 0] - colors[:, 1])
        px, py, rgb = px[order], py[order], rgb[order]
        img[py, px] = rgb
        img[py, px + 1] = rgb
        img[py - 1, px] = rgb

    half = width // 2
    splat(iso_x, iso_y, 0, half)
    splat(centered[:, 0], centered[:, 1], half, width - half)
    img[:, half - 1 : half + 1] = (45, 52, 66)
    return encode_png_rgb(img)


def load_ifc_elements(ifc_path: Path) -> list[dict]:
    model = ifcopenshell.open(str(ifc_path))
    settings = ifcopenshell.geom.settings()
    try:
        settings.set("use-world-coords", True)
    except Exception:
        settings.set(settings.USE_WORLD_COORDS, True)

    elements: list[dict] = []
    for elem in model.by_type("IfcProduct"):
        ifc_type = elem.is_a()
        if ifc_type in SKIP_IFC_TYPES or getattr(elem, "Representation", None) is None:
            continue
        try:
            shape = ifcopenshell.geom.create_shape(settings, elem)
            verts = np.asarray(shape.geometry.verts, dtype=np.float64).reshape(-1, 3)
            faces = np.asarray(shape.geometry.faces, dtype=np.int32).reshape(-1, 3)
            if len(verts) < 3 or len(faces) < 1:
                continue
        except Exception:
            continue

        mesh = o3d.geometry.TriangleMesh()
        mesh.vertices = o3d.utility.Vector3dVector(verts)
        mesh.triangles = o3d.utility.Vector3iVector(faces)
        mesh.remove_degenerate_triangles()
        mesh.remove_duplicated_triangles()
        mesh.compute_triangle_normals()
        mesh.compute_vertex_normals()

        area = float(mesh.get_surface_area())
        if area <= 1e-5 or len(mesh.triangles) == 0:
            continue

        elements.append(
            {
                "global_id": str(elem.GlobalId),
                "ifc_type": ifc_type,
                "name": str(elem.Name or elem.GlobalId),
                "surface_area_m2": round(area, 3),
                "mesh": mesh,
            }
        )
    return elements


def sample_bim_cloud(elements: list[dict], total_points: int = 45000):
    total_area = sum(el["surface_area_m2"] for el in elements)
    per_el = []
    all_pts, all_nrm = [], []
    for el in elements:
        n_pts = max(80, int(round(total_points * (el["surface_area_m2"] / max(total_area, 1e-6)))))
        pcd = el["mesh"].sample_points_uniformly(number_of_points=n_pts, use_triangle_normal=True)
        per_el.append((el, pcd))
        all_pts.append(np.asarray(pcd.points))
        all_nrm.append(np.asarray(pcd.normals))
    combined = o3d.geometry.PointCloud()
    combined.points = o3d.utility.Vector3dVector(np.vstack(all_pts))
    combined.normals = o3d.utility.Vector3dVector(np.vstack(all_nrm))
    return combined, per_el


def make_unaligned_test_scan(per_el, bulge_mm: float = 28.0, seed: int = 42):
    rng = np.random.default_rng(seed)
    preferred = [item for item in per_el if item[0]["ifc_type"] in ("IfcColumn", "IfcWall", "IfcWallStandardCase", "IfcSlab", "IfcBeam")]
    candidates = preferred if preferred else per_el
    candidates.sort(key=lambda x: x[0]["surface_area_m2"], reverse=True)
    target_el = candidates[min(1, len(candidates) - 1)][0]

    pts_list = []
    for el, pcd in per_el:
        pts = np.asarray(pcd.points).copy()
        nrm = np.asarray(pcd.normals).copy()
        pts += rng.normal(0.0, 0.0018, size=pts.shape)
        if el["global_id"] == target_el["global_id"]:
            z_cut = float(np.percentile(pts[:, 2], 70.0))
            mask = pts[:, 2] >= z_cut
            pts[mask] += nrm[mask] * (bulge_mm / 1000.0)
        pts_list.append(pts)

    scan = o3d.geometry.PointCloud()
    scan.points = o3d.utility.Vector3dVector(np.vstack(pts_list))
    R = scan.get_rotation_matrix_from_xyz((math.radians(3.5), math.radians(-4.0), math.radians(22.0)))
    T_misalign = np.eye(4)
    T_misalign[:3, :3] = R
    T_misalign[:3, 3] = np.array([0.45, -0.35, 0.20])
    scan.transform(T_misalign)

    return scan, {
        "global_id": target_el["global_id"],
        "ifc_type": target_el["ifc_type"],
        "name": target_el["name"],
        "planted_bulge_mm": bulge_mm,
    }


def align_markerless_to_bim(scan_pcd: o3d.geometry.PointCloud, bim_pcd: o3d.geometry.PointCloud):
    bbox = bim_pcd.get_axis_aligned_bounding_box()
    diag = float(np.linalg.norm(bbox.get_extent()))
    voxel = max(0.06, min(0.30, diag * 0.018))

    def prep(pcd, v):
        down = pcd.voxel_down_sample(v)
        down.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(radius=v * 2.5, max_nn=30))
        fpfh = o3d.pipelines.registration.compute_fpfh_feature(
            down, o3d.geometry.KDTreeSearchParamHybrid(radius=v * 5.0, max_nn=100)
        )
        return down, fpfh

    src_down, src_fpfh = prep(scan_pcd, voxel)
    tgt_down, tgt_fpfh = prep(bim_pcd, voxel)

    ransac = o3d.pipelines.registration.registration_ransac_based_on_feature_matching(
        src_down, tgt_down, src_fpfh, tgt_fpfh,
        mutual_filter=False,
        max_correspondence_distance=voxel * 1.8,
        estimation_method=o3d.pipelines.registration.TransformationEstimationPointToPoint(False),
        ransac_n=3,
        checkers=[
            o3d.pipelines.registration.CorrespondenceCheckerBasedOnEdgeLength(0.9),
            o3d.pipelines.registration.CorrespondenceCheckerBasedOnDistance(voxel * 1.8),
        ],
        criteria=o3d.pipelines.registration.RANSACConvergenceCriteria(100000, 0.999),
    )

    if not bim_pcd.has_normals():
        bim_pcd.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(radius=voxel * 2.0, max_nn=30))

    T = ransac.transformation
    stages = [
        (voxel * 2.5, 40, o3d.pipelines.registration.TransformationEstimationPointToPlane()),
        (0.10, 40, o3d.pipelines.registration.TransformationEstimationPointToPlane(o3d.pipelines.registration.HuberLoss(k=0.03))),
        (0.035, 45, o3d.pipelines.registration.TransformationEstimationPointToPlane(o3d.pipelines.registration.TukeyLoss(k=0.014))),
    ]
    for dist_thresh, max_iter, est in stages:
        reg = o3d.pipelines.registration.registration_icp(
            scan_pcd, bim_pcd, dist_thresh, T, est,
            o3d.pipelines.registration.ICPConvergenceCriteria(max_iteration=max_iter),
        )
        T = reg.transformation

    return T, float(reg.fitness), float(reg.inlier_rmse) * 1000.0


def audit_scan_against_bim(aligned_scan: o3d.geometry.PointCloud, elements: list[dict], tol_mm: float = 12.0, max_assoc_mm: float = 150.0):
    scene = o3d.t.geometry.RaycastingScene()
    gid_to_idx: dict[int, int] = {}
    for idx, el in enumerate(elements):
        geom_id = int(scene.add_triangles(o3d.t.geometry.TriangleMesh.from_legacy(el["mesh"])))
        gid_to_idx[geom_id] = idx

    pts = np.asarray(aligned_scan.points, dtype=np.float32)
    ans = scene.compute_closest_points(o3d.core.Tensor(pts, dtype=o3d.core.Dtype.Float32))
    q_pts = ans["points"].numpy()
    normals = ans["primitive_normals"].numpy()
    geom_ids = ans["geometry_ids"].numpy()

    diff = pts - q_pts
    abs_mm = np.linalg.norm(diff, axis=1) * 1000.0
    signed_mm = np.where(np.sum(diff * normals, axis=1) >= 0.0, abs_mm, -abs_mm)

    colors = np.zeros((len(pts), 3), dtype=np.float64)
    clutter = abs_mm > max_assoc_mm
    colors[(~clutter) & (abs_mm <= tol_mm)] = [0.15, 0.85, 0.42]
    colors[(~clutter) & (abs_mm > tol_mm) & (abs_mm <= tol_mm * 1.5)] = [0.98, 0.72, 0.12]
    colors[(~clutter) & (abs_mm > tol_mm * 1.5)] = [0.95, 0.18, 0.22]
    colors[clutter] = [0.45, 0.48, 0.52]

    element_reports: list[dict] = []
    bcf_viewpoints: list[dict] = []

    for geom_id, el_idx in gid_to_idx.items():
        mask = (geom_ids == geom_id) & (~clutter)
        n_matched = int(np.sum(mask))
        if n_matched < 25:
            continue

        el = elements[el_idx]
        el_abs = abs_mm[mask]
        el_signed = signed_mm[mask]
        el_pts = pts[mask]
        el_q = q_pts[mask]
        el_nrm = normals[mask]

        p95_mm = float(np.percentile(el_abs, 95.0))
        max_mm = float(np.max(el_abs))
        mean_signed = float(np.mean(el_signed))
        breach_pct = 100.0 * float(np.mean(el_abs > tol_mm))
        worst_i = int(np.argmax(el_abs))
        worst_signed = float(el_signed[worst_i])
        anchor_3d = [round(float(v), 4) for v in el_q[worst_i]]
        actual_3d = [round(float(v), 4) for v in el_pts[worst_i]]

        is_fail = (p95_mm > tol_mm) and (breach_pct >= 5.0)
        status = "NCR_FAIL" if is_fail else "PASS"

        element_reports.append(
            {
                "global_id": el["global_id"],
                "ifc_type": el["ifc_type"],
                "name": el["name"],
                "points_audited": n_matched,
                "p95_abs_deviation_mm": round(p95_mm, 2),
                "max_abs_deviation_mm": round(max_mm, 2),
                "signed_p95_mm": round(math.copysign(p95_mm, worst_signed), 2),
                "mean_signed_mm": round(mean_signed, 2),
                "out_of_tolerance_pct": round(breach_pct, 1),
                "tolerance_mm": tol_mm,
                "anchor_3d_m": anchor_3d,
                "actual_3d_m": actual_3d,
                "status": status,
            }
        )

        if is_fail:
            target_pt = el_pts[worst_i].astype(float)
            out_n = el_nrm[worst_i].astype(float)
            n_norm = float(np.linalg.norm(out_n))
            out_n = out_n / n_norm if n_norm > 1e-6 else np.array([1.0, 0.0, 0.0])
            cam_pos = target_pt + out_n * 2.5 + np.array([0.0, 0.0, 0.6])
            cam_dir = target_pt - cam_pos
            cam_dir /= max(float(np.linalg.norm(cam_dir)), 1e-6)

            bcf_viewpoints.append(
                {
                    "bcf_version": "3.0-compatible",
                    "component_ifc_guid": el["global_id"],
                    "title": f"NCR Tolerance Breach: {el['ifc_type']} ({el['name']})",
                    "description": f"P95 deviation {p95_mm:.1f}mm / Max {max_mm:.1f}mm exceeds +/-{tol_mm:.1f}mm IS 456 limit.",
                    "defect_point_world_m": actual_3d,
                    "design_point_world_m": anchor_3d,
                    "perspective_camera": {
                        "camera_view_point": [round(float(v), 4) for v in cam_pos],
                        "camera_direction": [round(float(v), 4) for v in cam_dir],
                        "camera_up_vector": [0.0, 0.0, 1.0],
                        "field_of_view": 60.0,
                    },
                }
            )

    element_reports.sort(key=lambda r: r["p95_abs_deviation_mm"], reverse=True)
    return element_reports, bcf_viewpoints, colors


def build_liveview_ingest_payload(report: dict, project_id: str, snapshot_png: bytes) -> dict:
    wall_inspections = {}
    failed_elements = []
    for row in report["all_elements"]:
        key = f"{row['ifc_type']}:{row['global_id']}"
        wall_inspections[key] = {
            "delta_mm": float(row["signed_p95_mm"]),
            "abs_delta_mm": float(row["p95_abs_deviation_mm"]),
            "site_delta_m": round(float(row["p95_abs_deviation_mm"]) / 1000.0, 4),
            "status": row["status"],
            "tolerance_mm": float(row["tolerance_mm"]),
            "anchor_3d": row["anchor_3d_m"],
            "actual_3d": row["actual_3d_m"],
        }
        if row["status"] == "NCR_FAIL":
            failed_elements.append(key)

    b64_png = base64.b64encode(snapshot_png).decode("ascii")
    return {
        "project_id": project_id,
        "timestamp_utc": report["timestamp_utc"],
        "source_mode": "IMAGE_AUDIT",
        "scale": "1:1",
        "tolerance_mm": float(report["tolerance_mm"]),
        "markers_locked": 0,
        "gate_decision": report["gate_decision"],
        "failed_elements": failed_elements,
        "wall_inspections": wall_inspections,
        "snapshot_data_url": f"data:image/png;base64,{b64_png}",
    }


def push_to_liveview(url: str, payload: dict) -> None:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            print(f"[LIVEVIEW INGEST HTTP {resp.status}] {resp.read().decode('utf-8')}")
    except urllib.error.HTTPError as e:
        print(f"[LIVEVIEW INGEST HTTP {e.code}] {e.read().decode('utf-8', errors='replace')}")
    except urllib.error.URLError as e:
        print(f"[LIVEVIEW OFFLINE] {url} not reachable ({e.reason}). Start `npm run dev` and re-run with --push.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Quadillar Markerless IfcOpenShell + Open3D BIM-to-Scan Auditor")
    parser.add_argument("--ifc", default="../public/ifc/Building-Structural.ifc")
    parser.add_argument("--scan", default=None)
    parser.add_argument("--tol-mm", type=float, default=12.0)
    parser.add_argument("--out", default="outputs/bim_deviation_report.json")
    parser.add_argument("--push", action="store_true", help="POST audit + heatmap PNG to Quadillar-LiveView /api/physical-twin/ingest")
    parser.add_argument("--url", default="http://localhost:3000/api/physical-twin/ingest")
    parser.add_argument("--project-id", default="vanguard-tower-a")
    args = parser.parse_args()

    t0 = time.time()
    ifc_path = Path(args.ifc).resolve()
    elements = load_ifc_elements(ifc_path)
    bim_pcd, per_el = sample_bim_cloud(elements)

    planted = None
    if args.scan:
        raw_scan = o3d.io.read_point_cloud(str(Path(args.scan).resolve()))
    else:
        raw_scan, planted = make_unaligned_test_scan(per_el, bulge_mm=28.0)

    T, fitness, icp_rmse_mm = align_markerless_to_bim(raw_scan, bim_pcd)
    aligned_scan = o3d.geometry.PointCloud(raw_scan)
    aligned_scan.transform(T)

    el_reports, bcf_views, colors = audit_scan_against_bim(aligned_scan, elements, tol_mm=args.tol_mm)
    aligned_scan.colors = o3d.utility.Vector3dVector(colors)

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    heatmap_path = out_path.parent / "deviation_heatmap.ply"
    o3d.io.write_point_cloud(str(heatmap_path), aligned_scan)

    snap_png = render_deviation_snapshot_png(np.asarray(aligned_scan.points), colors)
    snap_path = out_path.parent / "deviation_snapshot.png"
    snap_path.write_bytes(snap_png)

    failed = [r for r in el_reports if r["status"] == "NCR_FAIL"]
    gate = "HOLD_ESCROW_NCR" if failed else "RELEASE_MILESTONE"

    report = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "project_id": args.project_id,
        "ifc_file": ifc_path.name,
        "scan_source": str(args.scan) if args.scan else "SELF_TEST_UNALIGNED_SCAN",
        "markerless_registration": {
            "method": "FPFH_RANSAC + GRADUATED_TUKEY_ICP",
            "fitness": round(fitness, 4),
            "inlier_rmse_mm": round(icp_rmse_mm, 2),
        },
        "tolerance_mm": args.tol_mm,
        "elements_audited": len(el_reports),
        "failed_elements_count": len(failed),
        "gate_decision": gate,
        "failed_global_ids": [r["global_id"] for r in failed],
        "planted_self_test_check": planted,
        "bcf_viewpoints": bcf_views,
        "all_elements": el_reports,
        "heatmap_ply": str(heatmap_path),
        "snapshot_png": str(snap_path),
        "runtime_sec": round(time.time() - t0, 2),
    }
    report["evidence_sha256"] = hashlib.sha256(json.dumps(report, sort_keys=True).encode("utf-8")).hexdigest()
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    # Sync latest audit JSON + snapshot directly into Next.js public/models/ for Scan-vs-BIM viewport
    pub_models = Path("../public/models")
    if pub_models.exists():
        (pub_models / "latest_bim_scan_audit.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        (pub_models / "latest_bim_scan_heatmap.png").write_bytes(snap_png)

    payload = build_liveview_ingest_payload(report, args.project_id, snap_png)
    (out_path.parent / "liveview_ingest_payload.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")

    print(f"[DONE] {gate} | {len(el_reports)} audited, {len(failed)} failed | PNG={len(snap_png)//1024}KB | SHA={report['evidence_sha256'][:16]}...")
    if args.push:
        push_to_liveview(args.url, payload)


if __name__ == "__main__":
    main()
