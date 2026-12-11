from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

import ifcopenshell
from ifctester import ids, reporter

IFC_VERSIONS = ["IFC2X3", "IFC4", "IFC4X3_ADD2"]


def build_quadillar_structural_ids(out_xml: Path) -> ids.Ids:
    """Author an official buildingSMART IDS 1.0 XML contract for Quadillar LiveView pre-construction intake."""
    spec_doc = ids.Ids(
        title="Quadillar LiveView — Pre-Construction Structural BIM Gate (IS 456 / ISO 19650)",
        copyright="Quadillar ConTech Pvt. Ltd.",
        version="1.0.0",
        description="Blocks incomplete Revit/IFC models before BOQ pricing, Scan-vs-BIM auditing, and escrow milestone linking.",
        author="akshat.rathore@quadillarcontech.me",
        purpose="Automated Pre-Construction BIM Governance Gate",
    )

    # Rule 1: Every structural element must carry a non-empty Name attribute (for BOQ & NCR traceability)
    s1 = ids.Specification(
        name="STR-01: Structural Element Naming",
        ifcVersion=IFC_VERSIONS,
        description="All structural elements must have a non-empty Name for BOQ line-item and NCR linkage.",
        identifier="STR-01",
    )
    s1.applicability.append(
        ids.Entity(
            name=ids.Restriction(
                options={"enumeration": ["IFCWALL", "IFCWALLSTANDARDCASE", "IFCCOLUMN", "IFCBEAM", "IFCSLAB", "IFCFOOTING"]}
            )
        )
    )
    s1.requirements.append(ids.Attribute(name="Name", cardinality="required"))
    spec_doc.specifications.append(s1)

    # Rule 2: Every structural element must declare a Material (enables automated Material Auditor & concrete grade checks)
    s2 = ids.Specification(
        name="STR-02: Material Assignment Required",
        ifcVersion=IFC_VERSIONS,
        description="Every structural element must have an assigned IFC Material (e.g., M30 RCC, Clay Brick, AAC).",
        identifier="STR-02",
    )
    s2.applicability.append(
        ids.Entity(
            name=ids.Restriction(
                options={"enumeration": ["IFCWALL", "IFCWALLSTANDARDCASE", "IFCCOLUMN", "IFCBEAM", "IFCSLAB", "IFCFOOTING"]}
            )
        )
    )
    s2.requirements.append(ids.Material(cardinality="required"))
    spec_doc.specifications.append(s2)

    # Rule 3: Walls must specify LoadBearing + IsExternal in Pset_WallCommon
    s3 = ids.Specification(
        name="STR-03: Wall Structural & Envelope Metadata",
        ifcVersion=IFC_VERSIONS,
        description="Walls must declare LoadBearing and IsExternal in Pset_WallCommon to separate shear walls from infill partitions.",
        identifier="STR-03",
    )
    s3.applicability.append(
        ids.Entity(name=ids.Restriction(options={"enumeration": ["IFCWALL", "IFCWALLSTANDARDCASE"]}))
    )
    s3.requirements.append(ids.Property(propertySet="Pset_WallCommon", baseName="LoadBearing", cardinality="required"))
    s3.requirements.append(ids.Property(propertySet="Pset_WallCommon", baseName="IsExternal", cardinality="required"))
    spec_doc.specifications.append(s3)

    # Rule 4: Spatial Storey Containment (maps pours directly to floor-wise escrow milestones)
    s4 = ids.Specification(
        name="STR-04: Spatial Building Storey Containment",
        ifcVersion=IFC_VERSIONS,
        description="Structural elements must be spatially contained in an IfcBuildingStorey for floor-gated escrow tracking.",
        identifier="STR-04",
    )
    s4.applicability.append(
        ids.Entity(
            name=ids.Restriction(
                options={"enumeration": ["IFCWALL", "IFCWALLSTANDARDCASE", "IFCCOLUMN", "IFCBEAM", "IFCSLAB"]}
            )
        )
    )
    s4.requirements.append(
        ids.PartOf(name="IFCBUILDINGSTOREY", relation="IFCRELCONTAINEDINSPATIALSTRUCTURE", cardinality="required")
    )
    spec_doc.specifications.append(s4)

    out_xml.parent.mkdir(parents=True, exist_ok=True)
    spec_doc.to_xml(str(out_xml))
    return spec_doc


def run_ids_gate(ifc_path: Path, ids_xml: Path, out_json: Path, out_html: Path) -> dict:
    if not ids_xml.exists():
        spec_doc = build_quadillar_structural_ids(ids_xml)
    else:
        spec_doc = ids.open(str(ids_xml))

    try:
        ifc_model = ifcopenshell.open(str(ifc_path))
    except Exception as exc:
        err_payload = {
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "ifc_file": ifc_path.name,
            "ifc_schema": "CORRUPT_OR_UNREADABLE",
            "ids_contract": ids_xml.name,
            "gate_decision": "REJECT_INCOMPLETE_BIM",
            "specifications_passed": 0,
            "specifications_total": 4,
            "compliance_score_pct": 0.0,
            "unique_failing_global_ids_count": 0,
            "failing_global_ids": [],
            "specifications": [],
            "error": f"Corrupt or unreadable IFC file: {exc}",
        }
        err_payload["evidence_sha256"] = hashlib.sha256(json.dumps(err_payload, sort_keys=True).encode("utf-8")).hexdigest()
        out_json.parent.mkdir(parents=True, exist_ok=True)
        out_json.write_text(json.dumps(err_payload, indent=2), encoding="utf-8")
        return err_payload
    spec_doc.validate(ifc_model)

    # Generate official buildingSMART HTML report for architect download/remediation
    try:
        html_rep = reporter.Html(spec_doc)
        html_rep.report()
        html_rep.to_file(str(out_html))
    except Exception:
        pass

    # Extract canonical JSON via ifctester reporter.Json (guarantees real GlobalIds & IFC classes)
    json_rep = reporter.Json(spec_doc)
    raw_report = json_rep.report()

    spec_results = []
    failing_guids: set[str] = set()
    passed_specs = 0

    for sp in raw_report.get("specifications", []):
        spec_passed = bool(sp.get("status", False))
        if spec_passed:
            passed_specs += 1

        req_rows = []
        for rq in sp.get("requirements", []):
            failed_items = []
            for fe in rq.get("failed_entities", []) or []:
                guid = str(fe.get("global_id") or "UNKNOWN")
                if guid != "UNKNOWN":
                    failing_guids.add(guid)
                failed_items.append(
                    {
                        "global_id": guid,
                        "ifc_type": str(fe.get("class") or "Unknown"),
                        "name": str(fe.get("name") or "Unnamed"),
                        "reason": str(fe.get("reason") or rq.get("description") or "Requirement failed"),
                    }
                )
            req_rows.append(
                {
                    "requirement": str(rq.get("description") or rq.get("label") or ""),
                    "passed": bool(rq.get("status", len(failed_items) == 0)),
                    "failed_count": len(failed_items),
                    "failed_elements": failed_items[:25],
                }
            )

        spec_results.append(
            {
                "id": sp.get("identifier") or sp.get("name"),
                "name": sp.get("name"),
                "applicable_count": int(sp.get("total_applicable", 0)),
                "passed": spec_passed,
                "requirements": req_rows,
            }
        )

    total_specs = len(spec_results)
    total_applicable_entities = sum(int(sp.get("applicable_count", 0)) for sp in spec_results)
    all_passed = total_specs > 0 and total_applicable_entities > 0 and passed_specs == total_specs
    gate_decision = "APPROVE_BIM_FOR_CONSTRUCTION" if all_passed else "REJECT_INCOMPLETE_BIM"

    payload = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "ifc_file": ifc_path.name,
        "ifc_schema": str(ifc_model.schema),
        "ids_contract": ids_xml.name,
        "gate_decision": gate_decision,
        "specifications_passed": passed_specs,
        "specifications_total": total_specs,
        "compliance_score_pct": round(100.0 * passed_specs / max(total_specs, 1), 1),
        "unique_failing_global_ids_count": len(failing_guids),
        "failing_global_ids": sorted(failing_guids),
        "specifications": spec_results,
    }
    payload["evidence_sha256"] = hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()

    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    # Sync directly to Quadillar-LiveView public/models/
    pub_models = Path("../public/models")
    if pub_models.exists():
        (pub_models / "latest_ids_compliance.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
        if out_html.exists():
            (pub_models / "latest_ids_compliance.html").write_text(out_html.read_text(encoding="utf-8"), encoding="utf-8")

    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Quadillar buildingSMART IDS Pre-Upload BIM Compliance Gate")
    parser.add_argument("--ifc", default="../public/ifc/Building-Structural.ifc")
    parser.add_argument("--ids", default="specs/quadillar_structural_gate.ids")
    parser.add_argument("--rebuild-ids", action="store_true")
    args = parser.parse_args()

    ids_xml = Path(args.ids)
    if args.rebuild_ids or not ids_xml.exists():
        build_quadillar_structural_ids(ids_xml)

    ifc_path = Path(args.ifc).resolve()
    res = run_ids_gate(
        ifc_path,
        ids_xml,
        Path("outputs/ids_compliance_report.json"),
        Path("outputs/ids_compliance_report.html"),
    )

    print(f"\n=== QUADILLAR buildingSMART IDS GATE: {res['ifc_file']} ({res['ifc_schema']}) ===")
    print(f"Gate Decision : {res['gate_decision']} ({res['specifications_passed']}/{res['specifications_total']} specs | {res['compliance_score_pct']}%)")
    for sp in res["specifications"]:
        badge = "PASS" if sp["passed"] else "FAIL"
        print(f"  [{badge}] {sp['name']} (applicable: {sp['applicable_count']})")
        for rq in sp["requirements"]:
            if not rq["passed"]:
                sample = ", ".join(f"{e['ifc_type']}:{e['global_id']}" for e in rq["failed_elements"][:3])
                print(f"         -> {rq['failed_count']} failed: {rq['requirement']} | e.g. {sample}")
    print(f"Evidence Hash : {res['evidence_sha256']}")
    print("Saved         : specs/quadillar_structural_gate.ids + outputs/ids_compliance_report.{json,html} + ../public/models/latest_ids_compliance.json")
    if res.get("error"):
        print(f"Error         : {res['error']}")
        raise SystemExit(2)


if __name__ == "__main__":
    main()
