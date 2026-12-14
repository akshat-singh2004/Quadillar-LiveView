import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { resolveLiveProjectMemberAuthority } from "@/lib/v2/rbacEngine";
import { readAccountSessionFromRequest } from "@/lib/v2/accountAuth";
import { verifyServerSecret } from "@/lib/server/security";

const WRITE_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);

export type V1GuardResult =
  | {
      ok: true;
      authMode: "v2_project_session" | "v2_account_session" | "server_secret";
      projectId: string | null;
      actorId: string;
      role: string;
    }
  | { ok: false; response: NextResponse };

export async function requireV1ApiSession(
  req: Request | NextRequest,
  opts?: { requireWriteRole?: boolean }
): Promise<V1GuardResult> {
  // 1) Allow server-to-server privileged Bearer secret (timing-safe)
  const secretCheck = verifyServerSecret(req, "ADMIN_API_SECRET");
  if (secretCheck.allowed && process.env.NODE_ENV === "production") {
    return {
      ok: true,
      authMode: "server_secret",
      projectId: null,
      actorId: "server_admin",
      role: "SYSTEM_ADMIN",
    };
  }

  const nextReq = req instanceof NextRequest ? req : new NextRequest(req.url, { headers: req.headers });

  // 2) Active project-scoped session cookie (live DB revocation & capability verified)
  const v2Session = readV2SessionFromRequest(nextReq);
  if (v2Session) {
    const live = await resolveLiveProjectMemberAuthority(nextReq);
    if (!live.ok) return live;
    if (opts?.requireWriteRole && !live.authority.effectiveCapabilities.has("LOG_FIELD_DPR_WHATSAPP")) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            ok: false,
            code: "V1_API_WRITE_FORBIDDEN",
            error: `Role '${live.authority.member.role}' lacks LOG_FIELD_DPR_WHATSAPP capability for this mutation.`,
          },
          { status: 403 }
        ),
      };
    }
    return {
      ok: true,
      authMode: "v2_project_session",
      projectId: v2Session.projectId,
      actorId: v2Session.actorId,
      role: live.authority.member.role,
    };
  }

  // 3) Signed account cookie (allowed for read-only/general endpoints when no write-role lock is required)
  const account = await readAccountSessionFromRequest(nextReq);
  if (account) {
    if (opts?.requireWriteRole && account.designationCode === "HOMEOWNER") {
      return {
        ok: false,
        response: NextResponse.json(
          {
            ok: false,
            code: "V1_API_WRITE_FORBIDDEN",
            error: "Project-scoped technical or commercial session required for this mutation.",
          },
          { status: 403 }
        ),
      };
    }
    return {
      ok: true,
      authMode: "v2_account_session",
      projectId: null,
      actorId: account.userId,
      role: account.designationCode,
    };
  }

  return {
    ok: false,
    response: NextResponse.json(
      {
        ok: false,
        code: "V1_API_AUTH_REQUIRED",
        error: "Authenticated Quadillar LiveView session required. Sign in at /login.",
      },
      { status: 401 }
    ),
  };
}
