import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type VisionTaskType = "RECONSTRUCT_3D" | "AUDIT_4K_DEFECTS";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      task?: VisionTaskType;
      project_id?: string;
      images_b64?: string[];
      image_b64?: string;
      prompts?: string[];
      threshold?: number;
      max_points?: number;
    };

    const task = body?.task;
    if (task !== "RECONSTRUCT_3D" && task !== "AUDIT_4K_DEFECTS") {
      return NextResponse.json(
        { ok: false, error: "task must be 'RECONSTRUCT_3D' or 'AUDIT_4K_DEFECTS'." },
        { status: 400 }
      );
    }

    const endpoint =
      task === "RECONSTRUCT_3D"
        ? process.env.MODAL_RECONSTRUCT_3D_URL?.trim()
        : process.env.MODAL_AUDIT_4K_URL?.trim();

    if (!endpoint) {
      return NextResponse.json(
        {
          ok: false,
          code: "MODAL_ENDPOINT_NOT_CONFIGURED",
          error:
            task === "RECONSTRUCT_3D"
              ? "Set MODAL_RECONSTRUCT_3D_URL in .env.local after running: modal deploy gpu-vision-worker/modal_vision_worker.py"
              : "Set MODAL_AUDIT_4K_URL in .env.local after running: modal deploy gpu-vision-worker/modal_vision_worker.py",
        },
        { status: 503 }
      );
    }

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "GPU burst dispatch failed." },
      { status: 500 }
    );
  }
}
