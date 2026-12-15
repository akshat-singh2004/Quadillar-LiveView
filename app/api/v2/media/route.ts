import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { resolveMemberEffectiveCapabilities, type MemberAuthorityRow } from "@/lib/v2/rbacEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/csv",
  "text/plain",
  "application/xml",
  "text/xml",
  "application/json",
  "model/gltf-binary",
  "model/gltf+json",
  "application/octet-stream",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
]);
const ALLOWED_EXTS = new Set(["jpg", "jpeg", "png", "webp", "pdf", "ifc", "rvt", "nwd", "nwc", "glb", "gltf", "las", "laz", "e57", "ply", "csv", "xlsx", "xls", "xer", "mpp", "xml"]);
const MAX_BYTES = 8 * 1024 * 1024; // 8 MB
const BUCKET = "v2-evidence";

export async function POST(req: NextRequest) {
  try {
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active role session required to upload evidence." }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: "Supabase storage unavailable." }, { status: 503 });
    }

    const form = await req.formData();
    const file = form.get("file");
    const gateId = String(form.get("gateId") || "baseline").trim().toLowerCase();
    const roomOrZone = String(form.get("roomOrZone") || "General Site").trim().slice(0, 80) || "General Site";
    const requestedKind = String(form.get("assetKind") || "SITE_PHOTO").trim().toUpperCase();

    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "Attach a real image or PDF file under field 'file'." }, { status: 400 });
    }
    if (!gateId) {
      return NextResponse.json({ ok: false, error: "gateId is required." }, { status: 400 });
    }
    const rawExt = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const safeMime = file.type || "application/octet-stream";
    if (!ALLOWED_MIMES.has(safeMime) && !ALLOWED_EXTS.has(rawExt)) {
      return NextResponse.json(
        { ok: false, error: `Unsupported file type '${file.type || rawExt}'. Allowed: IFC/GLB/PDF/CSV/XLSX/XER/LAS/Images.` },
        { status: 400 }
      );
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ ok: false, error: "File size must be between 1 byte and 8 MB." }, { status: 400 });
    }

    const validKinds = new Set(["SITE_PHOTO", "GFC_BLUEPRINT", "REMEDIATION_PHOTO", "XRAY_CONCEALED_MEP", "BIM_MODEL", "LIDAR_SCAN", "TOUR_360", "BOQ_BASELINE", "SCHEDULE_BASELINE", "NABL_REPORT"]);
    const assetKind = validKinds.has(requestedKind) ? requestedKind : "SITE_PHOTO";

    // Role check for blueprint uploads vs field photo uploads
    const BASELINE_KINDS = new Set(["GFC_BLUEPRINT", "BIM_MODEL", "LIDAR_SCAN", "BOQ_BASELINE", "SCHEDULE_BASELINE"]);
    if (BASELINE_KINDS.has(assetKind) && !["ARCHITECT", "SEOR", "MEP_ENGINEER", "QS_FINANCE"].includes(session.role)) {
      const { data: memberRow } = await supabase
        .from("v2_project_members")
        .select("*")
        .eq("project_id", session.projectId)
        .eq("actor_id", session.actorId)
        .eq("active", true)
        .maybeSingle();
      const canUpload =
        Boolean(memberRow) &&
        resolveMemberEffectiveCapabilities(memberRow as MemberAuthorityRow).effectiveCapabilities.has(
          "UPLOAD_BIM_AND_DRAWINGS"
        );
      if (!canUpload) {
        return NextResponse.json(
          { ok: false, code: "BLUEPRINT_UPLOAD_FORBIDDEN", error: `Role '${session.role}' cannot upload official GFC blueprints.` },
          { status: 403 }
        );
      }
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const sha256Hex = crypto.createHash("sha256").update(buffer).digest("hex");
    const assetId = `ast_${Date.now().toString(36)}_${crypto.randomBytes(5).toString("hex")}`;
    const ext =
      ALLOWED_EXTS.has(rawExt)
        ? rawExt
        : file.type === "application/pdf"
        ? "pdf"
        : file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
        ? "webp"
        : "bin";
    const safeGate = gateId.replace(/[^a-z0-9_-]/gi, "_");
    const storagePath = `${session.projectId}/${safeGate}/${assetId}.${ext}`;

    const { error: upErr } = await supabase.storage.from(BUCKET).upload(storagePath, buffer, {
      contentType: safeMime,
      upsert: false,
    });
    if (upErr) {
      return NextResponse.json({ ok: false, error: `Storage upload failed: ${upErr.message}` }, { status: 500 });
    }

    const row = {
      asset_id: assetId,
      project_id: session.projectId,
      gate_id: gateId,
      uploaded_by_actor_id: session.actorId,
      uploaded_by_role: session.role,
      asset_kind: assetKind,
      storage_path: storagePath,
      file_name: file.name.slice(0, 140),
      mime_type: safeMime,
      file_size_bytes: file.size,
      sha256_hex: sha256Hex,
      room_or_zone: roomOrZone,
      fault_pins: [],
    };

    const { error: dbErr } = await supabase.from("v2_media_assets").insert(row);
    if (dbErr) {
      await supabase.storage.from(BUCKET).remove([storagePath]);
      return NextResponse.json({ ok: false, error: dbErr.message }, { status: 500 });
    }

    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, 3600);
    return NextResponse.json({
      ok: true,
      asset: { ...row, signed_url: signed?.signedUrl || null },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Media upload failed." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active role session required." }, { status: 401 });
    }

    // Only dedicated technical professionals can place or resolve fault pins on site photos
    if (!["SEOR", "ARCHITECT", "MEP_ENGINEER"].includes(session.role)) {
      return NextResponse.json(
        {
          ok: false,
          code: "PIN_AUTHORITY_FORBIDDEN",
          error: `Role '${session.role}' cannot place or resolve technical fault pins. Restricted to SEOR / Architect / MEP Engineer.`,
        },
        { status: 403 }
      );
    }

    const parsed = await parseJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const assetId = String(body.assetId || "").trim();
    const action = String(body.action || "ADD_PIN").trim().toUpperCase();

    const supabase = getSupabaseAdmin();
    if (!supabase) return NextResponse.json({ ok: false, error: "Supabase admin unavailable." }, { status: 503 });

    const { data: asset } = await supabase
      .from("v2_media_assets")
      .select("*")
      .eq("project_id", session.projectId)
      .eq("asset_id", assetId)
      .maybeSingle();

    if (!asset) {
      return NextResponse.json({ ok: false, error: "Media asset not found in your active project." }, { status: 404 });
    }

    const currentPins = Array.isArray(asset.fault_pins) ? asset.fault_pins : [];
    let updatedPins = [...currentPins];

    if (action === "ADD_PIN") {
      const xPct = Number(body.xPct);
      const yPct = Number(body.yPct);
      const note = String(body.note || "").trim().slice(0, 260);
      if (!Number.isFinite(xPct) || !Number.isFinite(yPct) || xPct < 0 || xPct > 100 || yPct < 0 || yPct > 100 || !note) {
        return NextResponse.json({ ok: false, error: "Provide valid xPct (0-100), yPct (0-100), and defect note." }, { status: 400 });
      }
      updatedPins.push({
        pinId: `pin_${crypto.randomBytes(4).toString("hex")}`,
        xPct: Number(xPct.toFixed(2)),
        yPct: Number(yPct.toFixed(2)),
        note,
        authorActorId: session.actorId,
        authorName: session.displayName,
        authorRole: session.role,
        createdAtUtc: new Date().toISOString(),
        resolved: false,
      });
    } else if (action === "RESOLVE_PIN") {
      const pinId = String(body.pinId || "").trim();
      updatedPins = updatedPins.map((p: any) =>
        p.pinId === pinId ? { ...p, resolved: true, resolvedBy: session.displayName, resolvedAtUtc: new Date().toISOString() } : p
      );
    } else {
      return NextResponse.json({ ok: false, error: "Unsupported pin action." }, { status: 400 });
    }

    const { error } = await supabase
      .from("v2_media_assets")
      .update({ fault_pins: updatedPins })
      .eq("asset_id", assetId);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true, assetId, faultPins: updatedPins });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Fault pin update failed." },
      { status: 500 }
    );
  }
}
