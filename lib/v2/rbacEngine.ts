import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { readV2SessionFromRequest, type V2SessionPayload } from "@/lib/v2/sessionAuth";
import type { CollaboratorRole, ScaleTier } from "@/lib/v2/authorityEngine";

export type AuthorityTier = "PRIMARY_OWNER" | "ENDORSED_ADMIN" | "MEMBER";

export type ProjectCapability =
  | "MANAGE_TEAM_AND_ROLES"
  | "VIEW_PRO_CONSOLE"
  | "VIEW_WAR_ROOM_AND_DOSSIER"
  | "LOG_FIELD_DPR_WHATSAPP"
  | "ISSUE_NCR_AND_LIEN"
  | "RESOLVE_NCR_LIEN"
  | "CERTIFY_EMB_AND_RABILL"
  | "UPLOAD_BIM_AND_DRAWINGS"
  | "AUTHORIZE_PAYOUT"
  | "MANAGE_STAGE_BUDGETS"
  | "DELETE_PROJECT";

export const ALL_PROJECT_CAPABILITIES: readonly ProjectCapability[] = [
  "MANAGE_TEAM_AND_ROLES",
  "VIEW_PRO_CONSOLE",
  "VIEW_WAR_ROOM_AND_DOSSIER",
  "LOG_FIELD_DPR_WHATSAPP",
  "ISSUE_NCR_AND_LIEN",
  "RESOLVE_NCR_LIEN",
  "CERTIFY_EMB_AND_RABILL",
  "UPLOAD_BIM_AND_DRAWINGS",
  "AUTHORIZE_PAYOUT",
  "MANAGE_STAGE_BUDGETS",
  "DELETE_PROJECT",
] as const;

export const CAPABILITY_SET = new Set<string>(ALL_PROJECT_CAPABILITIES);

// Capabilities that ONLY PRIMARY_OWNER can delegate (never ENDORSED_ADMIN)
export const OWNER_ONLY_DELEGATABLE = new Set<ProjectCapability>([
  "AUTHORIZE_PAYOUT",
  "DELETE_PROJECT",
]);

export interface MemberAuthorityRow {
  project_id: string;
  actor_id: string;
  user_id?: string | null;
  display_name: string;
  role: CollaboratorRole;
  designation_label?: string | null;
  license_ref?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  active: boolean;
  authority_tier?: AuthorityTier | null;
  custom_grants?: string[] | null;
  custom_revokes?: string[] | null;
  endorsed_by_actor_id?: string | null;
  endorsed_at?: string | null;
  delegation_reason?: string | null;
}

export interface ResolvedMemberAuthority {
  session: V2SessionPayload;
  member: MemberAuthorityRow;
  authorityTier: AuthorityTier;
  effectiveCapabilities: Set<ProjectCapability>;
  effectiveCapabilitiesList: ProjectCapability[];
  customGrants: ProjectCapability[];
  customRevokes: ProjectCapability[];
  hasConsoleAccess: boolean;
}

const READ_ONLY_OVERSIGHT_RX = /(RERA|Statutory|Compliance|Lender|Valuer|Auditor)/i;

export function getContextualRoleLabel(
  role: CollaboratorRole,
  scaleTier?: ScaleTier | string | null,
  designationLabel?: string | null
): string {
  if (role === "HOMEOWNER") {
    const tier = String(scaleTier || "HOME_VILLA").toUpperCase();
    if (tier === "MEGA_EPC") return "Employer / Authority";
    if (tier === "COMMERCIAL_MIDRISE") return "Developer / Project Sponsor";
    return designationLabel || "Homeowner / Client";
  }
  return designationLabel || role;
}

export function getDefaultCapabilitiesForMember(
  role: CollaboratorRole,
  designationLabel?: string | null
): ProjectCapability[] {
  // Security Fix: RERA & Lender Valuers are strictly read-only oversight unless explicitly elevated
  if (designationLabel && READ_ONLY_OVERSIGHT_RX.test(designationLabel)) {
    return ["VIEW_PRO_CONSOLE", "VIEW_WAR_ROOM_AND_DOSSIER"];
  }

  switch (role) {
    case "HOMEOWNER":
      return [
        "MANAGE_TEAM_AND_ROLES",
        "VIEW_WAR_ROOM_AND_DOSSIER",
        "AUTHORIZE_PAYOUT",
        "MANAGE_STAGE_BUDGETS",
      ];
    case "QS_FINANCE":
      return [
        "MANAGE_TEAM_AND_ROLES",
        "VIEW_PRO_CONSOLE",
        "VIEW_WAR_ROOM_AND_DOSSIER",
        "LOG_FIELD_DPR_WHATSAPP",
        "ISSUE_NCR_AND_LIEN",
        "CERTIFY_EMB_AND_RABILL",
        "AUTHORIZE_PAYOUT",
        "MANAGE_STAGE_BUDGETS",
      ];
    case "ARCHITECT":
      return [
        "MANAGE_TEAM_AND_ROLES",
        "VIEW_PRO_CONSOLE",
        "VIEW_WAR_ROOM_AND_DOSSIER",
        "LOG_FIELD_DPR_WHATSAPP",
        "ISSUE_NCR_AND_LIEN",
        "RESOLVE_NCR_LIEN",
        "CERTIFY_EMB_AND_RABILL",
        "UPLOAD_BIM_AND_DRAWINGS",
        "MANAGE_STAGE_BUDGETS",
      ];
    case "SEOR":
      return [
        "VIEW_PRO_CONSOLE",
        "VIEW_WAR_ROOM_AND_DOSSIER",
        "LOG_FIELD_DPR_WHATSAPP",
        "ISSUE_NCR_AND_LIEN",
        "RESOLVE_NCR_LIEN",
        "CERTIFY_EMB_AND_RABILL",
        "UPLOAD_BIM_AND_DRAWINGS",
        "MANAGE_STAGE_BUDGETS",
      ];
    case "MEP_ENGINEER":
      return [
        "VIEW_PRO_CONSOLE",
        "VIEW_WAR_ROOM_AND_DOSSIER",
        "LOG_FIELD_DPR_WHATSAPP",
        "ISSUE_NCR_AND_LIEN",
        "RESOLVE_NCR_LIEN",
        "CERTIFY_EMB_AND_RABILL",
        "UPLOAD_BIM_AND_DRAWINGS",
      ];
    case "CONTRACTOR":
      return ["VIEW_PRO_CONSOLE", "LOG_FIELD_DPR_WHATSAPP", "CERTIFY_EMB_AND_RABILL"];
    case "SUPERVISOR":
      return ["LOG_FIELD_DPR_WHATSAPP"];
    default:
      return [];
  }
}

export function normalizeCapabilitiesList(input: unknown): ProjectCapability[] {
  if (!Array.isArray(input)) return [];
  const out: ProjectCapability[] = [];
  for (const item of input) {
    const key = String(item || "").trim().toUpperCase();
    if (CAPABILITY_SET.has(key) && !out.includes(key as ProjectCapability)) {
      out.push(key as ProjectCapability);
    }
  }
  return out;
}

export function resolveMemberEffectiveCapabilities(member: MemberAuthorityRow): {
  authorityTier: AuthorityTier;
  effectiveCapabilities: Set<ProjectCapability>;
  effectiveCapabilitiesList: ProjectCapability[];
  customGrants: ProjectCapability[];
  customRevokes: ProjectCapability[];
} {
  const rawTier = String(member.authority_tier || "MEMBER").toUpperCase();
  const authorityTier: AuthorityTier =
    rawTier === "PRIMARY_OWNER" || rawTier === "ENDORSED_ADMIN" ? rawTier : "MEMBER";

  const caps = new Set<ProjectCapability>(
    getDefaultCapabilitiesForMember(member.role, member.designation_label)
  );

  if (authorityTier === "PRIMARY_OWNER") {
    caps.add("MANAGE_TEAM_AND_ROLES");
    caps.add("VIEW_WAR_ROOM_AND_DOSSIER");
    caps.add("MANAGE_STAGE_BUDGETS");
    caps.add("DELETE_PROJECT");
  } else if (authorityTier === "ENDORSED_ADMIN") {
    caps.add("MANAGE_TEAM_AND_ROLES");
    caps.add("VIEW_PRO_CONSOLE");
    caps.add("VIEW_WAR_ROOM_AND_DOSSIER");
  }

  const customGrants = normalizeCapabilitiesList(member.custom_grants);
  const customRevokes = normalizeCapabilitiesList(member.custom_revokes);

  for (const g of customGrants) caps.add(g);
  for (const r of customRevokes) {
    // PRIMARY_OWNER can never lose MANAGE_TEAM_AND_ROLES or DELETE_PROJECT (anti-lockout)
    if (authorityTier === "PRIMARY_OWNER" && (r === "MANAGE_TEAM_AND_ROLES" || r === "DELETE_PROJECT")) {
      continue;
    }
    caps.delete(r);
  }

  const effectiveCapabilitiesList = Array.from(caps).sort();
  return {
    authorityTier,
    effectiveCapabilities: caps,
    effectiveCapabilitiesList,
    customGrants,
    customRevokes,
  };
}

export function validateDelegationRequest(params: {
  actor: ResolvedMemberAuthority;
  target: MemberAuthorityRow;
  requestedGrants: ProjectCapability[];
  requestedRevokes: ProjectCapability[];
}): { ok: true } | { ok: false; code: string; error: string } {
  const { actor, target } = params;
  const requestedGrants = Array.isArray(params.requestedGrants) ? params.requestedGrants : [];
  const requestedRevokes = Array.isArray(params.requestedRevokes) ? params.requestedRevokes : [];
  const targetResolved = resolveMemberEffectiveCapabilities(target);
  const isSelf = actor.member.actor_id === target.actor_id;

  if (actor.authorityTier === "PRIMARY_OWNER") {
    return { ok: true };
  }

  if (actor.authorityTier !== "ENDORSED_ADMIN") {
    return {
      ok: false,
      code: "DELEGATION_FORBIDDEN",
      error: "Only the Primary Project Owner or an Endorsed Admin can modify team permissions.",
    };
  }

  if (isSelf) {
    return {
      ok: false,
      code: "SELF_ESCALATION_BLOCKED",
      error: "Endorsed Admins cannot modify their own capability grants.",
    };
  }

  if (targetResolved.authorityTier === "PRIMARY_OWNER" || targetResolved.authorityTier === "ENDORSED_ADMIN") {
    return {
      ok: false,
      code: "AUTHORITY_HIERARCHY_VIOLATION",
      error: "Endorsed Admins cannot modify the Primary Owner or peer Endorsed Admins.",
    };
  }

  for (const cap of [...requestedGrants, ...requestedRevokes]) {
    if (OWNER_ONLY_DELEGATABLE.has(cap)) {
      return {
        ok: false,
        code: "OWNER_ONLY_CAPABILITY",
        error: `Capability '${cap}' can only be granted or revoked by the Primary Project Owner.`,
      };
    }
  }

  for (const cap of requestedGrants) {
    if (!actor.effectiveCapabilities.has(cap)) {
      return {
        ok: false,
        code: "PRIVILEGE_ESCALATION_BLOCKED",
        error: `Cannot delegate '${cap}': Endorsed Admins can only grant capabilities they personally hold.`,
      };
    }
  }

  return { ok: true };
}

export async function resolveLiveProjectMemberAuthority(
  req: NextRequest
): Promise<
  | { ok: true; authority: ResolvedMemberAuthority }
  | { ok: false; response: NextResponse }
> {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
        { status: 401 }
      ),
    };
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Supabase authority service unavailable." },
        { status: 503 }
      ),
    };
  }

  const { data: member, error } = await supabase
    .from("v2_project_members")
    .select("*")
    .eq("project_id", session.projectId)
    .eq("actor_id", session.actorId)
    .eq("active", true)
    .maybeSingle();

  if (error || !member) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          code: "MEMBER_REVOKED_OR_INACTIVE",
          error: "Your access to this project has been revoked or deactivated.",
        },
        { status: 403 }
      ),
    };
  }

  const row = member as MemberAuthorityRow;
  const resolved = resolveMemberEffectiveCapabilities(row);

  return {
    ok: true,
    authority: {
      session,
      member: row,
      authorityTier: resolved.authorityTier,
      effectiveCapabilities: resolved.effectiveCapabilities,
      effectiveCapabilitiesList: resolved.effectiveCapabilitiesList,
      customGrants: resolved.customGrants,
      customRevokes: resolved.customRevokes,
      hasConsoleAccess: resolved.effectiveCapabilities.has("VIEW_PRO_CONSOLE"),
    },
  };
}

export async function authorizeProjectMemberCapability(
  req: NextRequest,
  requiredCapabilities: ProjectCapability | ProjectCapability[],
  customErrorCode?: string
): Promise<
  | { ok: true; authority: ResolvedMemberAuthority }
  | { ok: false; response: NextResponse }
> {
  const live = await resolveLiveProjectMemberAuthority(req);
  if (!live.ok) return live;

  const list = Array.isArray(requiredCapabilities) ? requiredCapabilities : [requiredCapabilities];
  const missing = list.filter((cap) => !live.authority.effectiveCapabilities.has(cap));
  if (missing.length > 0) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          code: customErrorCode || "CAPABILITY_FORBIDDEN",
          missingCapabilities: missing,
          authorityTier: live.authority.authorityTier,
          role: live.authority.member.role,
          error: `Missing required capability [${missing.join(", ")}] for role '${live.authority.member.role}'. Ask the Primary Owner or an Endorsed Admin to grant access.`,
        },
        { status: 403 }
      ),
    };
  }

  return live;
}
