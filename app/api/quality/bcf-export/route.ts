import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  BcfViewpointInput,
  buildBcf3ZipPackage,
} from "@/lib/governance/bcfZipExporter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function loadDefaultAuditForBcf(): {
  projectName: string;
  ifcFileName: string;
  viewpoints: BcfViewpointInput[];
  snapshotPng: Buffer | null;
} {
  const modelsDir = path.join(process.cwd(), "public", "models");
  const auditPath = path.join(modelsDir, "latest_bim_scan_audit.json");
  const snapPath = path.join(modelsDir, "latest_bim_scan_heatmap.png");

  let projectName = "Quadillar LiveView — LiveView Tower A";
  let ifcFileName = "Building-Structural.ifc";
  let viewpoints: BcfViewpointInput[] = [];

  if (fs.existsSync(auditPath)) {
    const parsed = JSON.parse(fs.readFileSync(auditPath, "utf8")) as {
      project_id?: string;
      ifc_file?: string;
      bcf_viewpoints?: BcfViewpointInput[];
    };
    if (parsed.project_id) projectName = `Quadillar LiveView — ${parsed.project_id}`;
    if (parsed.ifc_file) ifcFileName = parsed.ifc_file;
    if (Array.isArray(parsed.bcf_viewpoints)) viewpoints = parsed.bcf_viewpoints;
  }

  const snapshotPng = fs.existsSync(snapPath) ? fs.readFileSync(snapPath) : null;
  return { projectName, ifcFileName, viewpoints, snapshotPng };
}

export async function GET(req: Request) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  try {
    const data = loadDefaultAuditForBcf();
    if (data.viewpoints.length === 0) {
      return NextResponse.json(
        { ok: false, error: "No active BCF defect viewpoints found in latest_bim_scan_audit.json." },
        { status: 404 }
      );
    }

    const pkg = buildBcf3ZipPackage(data);
    const filename = `quadillar_ncr_${data.ifcFileName.replace(/\.ifc$/i, "")}.bcfzip`;

    return new NextResponse(new Uint8Array(pkg.zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-BCF-Topics": String(pkg.topicCount),
        "X-BCF-SHA256": pkg.sha256,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to generate .bcfzip package." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  try {
    const body = (await req.json()) as {
      projectName?: string;
      ifcFileName?: string;
      viewpoints?: BcfViewpointInput[];
    };
    const fallback = loadDefaultAuditForBcf();
    const viewpoints = Array.isArray(body?.viewpoints) && body.viewpoints.length > 0
      ? body.viewpoints
      : fallback.viewpoints;

    const pkg = buildBcf3ZipPackage({
      projectName: body?.projectName || fallback.projectName,
      ifcFileName: body?.ifcFileName || fallback.ifcFileName,
      viewpoints,
      snapshotPng: fallback.snapshotPng,
    });

    return new NextResponse(new Uint8Array(pkg.zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="quadillar_ncr_issues.bcfzip"',
        "X-BCF-Topics": String(pkg.topicCount),
        "X-BCF-SHA256": pkg.sha256,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to export custom .bcfzip." },
      { status: 500 }
    );
  }
}
