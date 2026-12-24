import crypto from "node:crypto";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  evaluateCommercialDefenseGate,
  type CommercialDefenseGateResult,
} from "@/lib/v2/dossierBundleEngine";
import {
  loadProjectLedgerSnapshot,
  type ProjectLedgerSnapshot,
} from "@/lib/v2/projectLedger";

export interface PortfolioMemberRef {
  actorId: string;
  displayName: string;
  role: string;
  contactEmail?: string | null;
  licenseRef?: string | null;
}

export interface PortfolioProjectInput {
  projectId: string;
  projectName: string;
  scaleTier: string;
  contractValueInr: number;
  snapshot: ProjectLedgerSnapshot;
  members?: PortfolioMemberRef[];
}

export type CrossProjectRippleCode =
  | "CROSS_SITE_TAMPER_CONTAGION"
  | "SHARED_CONTRACTOR_LIEN_CONTAGION"
  | "SHARED_CONTRACTOR_BOQ_DRIFT"
  | "PORTFOLIO_BUDGET_BURN_ALERT";

export interface CrossProjectRippleEvent {
  rippleId: string;
  code: CrossProjectRippleCode;
  severity: "CRITICAL" | "HIGH" | "ADVISORY";
  sourceProjectId: string;
  sourceProjectName: string;
  targetProjectId: string;
  targetProjectName: string;
  sharedActorName: string;
  sharedActorRole: string;
  exposureInr: number;
  summary: string;
  hopDepth: 1;
  dampedNoRepropagation: true;
}

export interface PortfolioProjectSummary {
  projectId: string;
  projectName: string;
  scaleTier: string;
  contractValueInr: number;
  latestRaBillNumber: string | null;
  cumulativeCertifiedWorkInr: number;
  latestCertifiedNetInr: number;
  budgetUtilizationPct: number;
  totalActiveLienInr: number;
  activeLienCount: number;
  boqOverrunCount: number;
  excludedExtraItemsInr: number;
  defenseScore: number;
  releaseDecision: CommercialDefenseGateResult["releaseDecision"];
  chainValid: boolean;
  entryCount: number;
  raBillCount: number;
  headSha256: string;
  incomingRippleCount: number;
}

export interface PortfolioRippleResult {
  engine: "QUADILLAR_MULTI_PROJECT_RIPPLE_V1";
  evaluatedAtIso: string;
  totals: {
    projectCount: number;
    totalContractValueInr: number;
    totalCertifiedSpendInr: number;
    totalLatestNetPayableInr: number;
    totalActiveLiensInr: number;
    totalExcludedExtraItemsInr: number;
    totalBoqOverruns: number;
    averageDefenseScore: number;
    projectsClearedCount: number;
    projectsConditionalCount: number;
    projectsFrozenCount: number;
    rippleAlertCount: number;
    criticalRippleCount: number;
  };
  projects: PortfolioProjectSummary[];
  crossProjectRipples: CrossProjectRippleEvent[];
  portfolioDigestSha256: string;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

const CONTAGION_ROLES = new Set(["CONTRACTOR", "SEOR", "ARCHITECT", "QS_FINANCE"]);

function actorFingerprint(m: PortfolioMemberRef): string | null {
  const role = String(m.role || "").toUpperCase();
  if (!CONTAGION_ROLES.has(role)) return null;
  const email = String(m.contactEmail || "").trim().toLowerCase();
  if (email) return `${role}:email:${email}`;
  const lic = String(m.licenseRef || "").trim().toUpperCase();
  if (lic) return `${role}:lic:${lic}`;
  const name = String(m.displayName || "").trim().toLowerCase();
  if (name.length >= 3) return `${role}:name:${name}`;
  return null;
}

export function computePortfolioRippleMatrix(inputs: PortfolioProjectInput[]): PortfolioRippleResult {
  const evaluatedAtIso = new Date().toISOString();
  const projectMap = new Map<string, PortfolioProjectSummary>();
  const actorSites = new Map<
    string,
    Array<{ projectId: string; displayName: string; role: string }>
  >();

  // Deduplicate duplicate projectId inputs (keep snapshot with highest entryCount)
  const dedupedByProjectId = new Map<string, PortfolioProjectInput>();
  for (const rawItem of inputs || []) {
    if (!rawItem || !rawItem.projectId) continue;
    const prev = dedupedByProjectId.get(rawItem.projectId);
    const incomingCount = Number(rawItem.snapshot?.entryCount ?? rawItem.snapshot?.entries?.length ?? 0);
    const prevCount = prev ? Number(prev.snapshot?.entryCount ?? prev.snapshot?.entries?.length ?? 0) : -1;
    if (!prev || incomingCount > prevCount) {
      dedupedByProjectId.set(rawItem.projectId, rawItem);
    }
  }
  const uniqueInputs = Array.from(dedupedByProjectId.values());

  for (const item of uniqueInputs) {
    const def = evaluateCommercialDefenseGate(item.snapshot);
    const contractVal = round2(Math.max(0, Number(item.contractValueInr) || 0));
    const utilizationPct =
      contractVal > 0 ? round2((def.cumulativeCertifiedWorkInr / contractVal) * 100) : 0;

    projectMap.set(item.projectId, {
      projectId: item.projectId,
      projectName: item.projectName || item.projectId,
      scaleTier: item.scaleTier || "COMMERCIAL_MIDRISE",
      contractValueInr: contractVal,
      latestRaBillNumber: item.snapshot.latestRaBillNumber,
      cumulativeCertifiedWorkInr: def.cumulativeCertifiedWorkInr,
      latestCertifiedNetInr: def.latestCertifiedNetInr,
      budgetUtilizationPct: utilizationPct,
      totalActiveLienInr: def.totalActiveLienInr,
      activeLienCount: def.activeLienCount,
      boqOverrunCount: def.boqOverrunCount,
      excludedExtraItemsInr: def.excludedExtraItemsInr,
      defenseScore: def.defenseScore,
      releaseDecision: def.releaseDecision,
      chainValid: def.chainValid,
      entryCount: def.entryCount,
      raBillCount: def.raBillCount,
      headSha256: def.headSha256,
      incomingRippleCount: 0,
    });

    const seenForProject = new Set<string>();
    for (const m of item.members || []) {
      const fp = actorFingerprint(m);
      if (!fp || seenForProject.has(fp)) continue;
      seenForProject.add(fp);
      const list = actorSites.get(fp) || [];
      list.push({
        projectId: item.projectId,
        displayName: m.displayName || m.actorId,
        role: String(m.role || "").toUpperCase(),
      });
      actorSites.set(fp, list);
    }
  }

  const crossProjectRipples: CrossProjectRippleEvent[] = [];
  const rippleDedupe = new Set<string>();

  const pushRipple = (ev: Omit<CrossProjectRippleEvent, "rippleId" | "hopDepth" | "dampedNoRepropagation">) => {
    const key = `${ev.code}|${ev.sourceProjectId}|${ev.targetProjectId}|${ev.sharedActorName}`;
    if (rippleDedupe.has(key)) return;
    rippleDedupe.add(key);
    const rippleId = `RPL-${crypto.createHash("sha256").update(key).digest("hex").slice(0, 10).toUpperCase()}`;
    crossProjectRipples.push({ rippleId, ...ev, hopDepth: 1, dampedNoRepropagation: true });
    const target = projectMap.get(ev.targetProjectId);
    if (target) target.incomingRippleCount += 1;
  };

  // Propagate risk across projects sharing contractors, SEORs, Architects, or QS leads
  for (const sites of actorSites.values()) {
    if (sites.length < 2) continue;
    for (const srcRef of sites) {
      const src = projectMap.get(srcRef.projectId);
      if (!src) continue;

      for (const dstRef of sites) {
        if (dstRef.projectId === srcRef.projectId) continue;
        const dst = projectMap.get(dstRef.projectId);
        if (!dst) continue;

        if (!src.chainValid) {
          pushRipple({
            code: "CROSS_SITE_TAMPER_CONTAGION",
            severity: "CRITICAL",
            sourceProjectId: src.projectId,
            sourceProjectName: src.projectName,
            targetProjectId: dst.projectId,
            targetProjectName: dst.projectName,
            sharedActorName: srcRef.displayName,
            sharedActorRole: srcRef.role,
            exposureInr: src.cumulativeCertifiedWorkInr,
            summary: `SHA-256 ledger integrity break on ${src.projectName} involving shared ${srcRef.role} (${srcRef.displayName}) — audit disbursements on ${dst.projectName}.`,
          });
        }

        if (src.totalActiveLienInr > 0) {
          pushRipple({
            code: "SHARED_CONTRACTOR_LIEN_CONTAGION",
            severity: "HIGH",
            sourceProjectId: src.projectId,
            sourceProjectName: src.projectName,
            targetProjectId: dst.projectId,
            targetProjectName: dst.projectName,
            sharedActorName: srcRef.displayName,
            sharedActorRole: srcRef.role,
            exposureInr: src.totalActiveLienInr,
            summary: `Shared ${srcRef.role} (${srcRef.displayName}) holds INR ${src.totalActiveLienInr.toLocaleString("en-IN")} active escrow/Clause-42 lien on ${src.projectName} (${src.activeLienCount} hold(s)).`,
          });
        }

        if (src.boqOverrunCount > 0 || src.excludedExtraItemsInr > 0) {
          pushRipple({
            code: "SHARED_CONTRACTOR_BOQ_DRIFT",
            severity: "ADVISORY",
            sourceProjectId: src.projectId,
            sourceProjectName: src.projectName,
            targetProjectId: dst.projectId,
            targetProjectName: dst.projectName,
            sharedActorName: srcRef.displayName,
            sharedActorRole: srcRef.role,
            exposureInr: src.excludedExtraItemsInr,
            summary: `Shared ${srcRef.role} (${srcRef.displayName}) triggered ${src.boqOverrunCount} BOQ overrun(s) and INR ${src.excludedExtraItemsInr.toLocaleString("en-IN")} unsanctioned extra items on ${src.projectName}.`,
          });
        }
      }
    }
  }

  // Flag high contract burn (>95%) as an intra-portfolio budget alert
  for (const p of projectMap.values()) {
    if (p.contractValueInr > 0 && p.budgetUtilizationPct >= 95) {
      pushRipple({
        code: "PORTFOLIO_BUDGET_BURN_ALERT",
        severity: p.budgetUtilizationPct > 100 ? "HIGH" : "ADVISORY",
        sourceProjectId: p.projectId,
        sourceProjectName: p.projectName,
        targetProjectId: p.projectId,
        targetProjectName: p.projectName,
        sharedActorName: "CONTRACT_ENVELOPE",
        sharedActorRole: "QS_FINANCE",
        exposureInr: round2(Math.max(0, p.cumulativeCertifiedWorkInr - p.contractValueInr)),
        summary: `${p.projectName} has certified ${p.budgetUtilizationPct}% of contract value (INR ${p.cumulativeCertifiedWorkInr.toLocaleString("en-IN")} / INR ${p.contractValueInr.toLocaleString("en-IN")}).`,
      });
    }
  }

  const SEVERITY_RANK: Record<CrossProjectRippleEvent["severity"], number> = {
    CRITICAL: 0,
    HIGH: 1,
    ADVISORY: 2,
  };
  crossProjectRipples.sort((a, b) => {
    const sr = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sr !== 0) return sr;
    return a.rippleId.localeCompare(b.rippleId);
  });

  const projects = Array.from(projectMap.values()).sort(
    (a, b) => a.defenseScore - b.defenseScore || a.projectId.localeCompare(b.projectId)
  );
  const projectCount = projects.length;
  const totalContractValueInr = round2(projects.reduce((s, p) => s + p.contractValueInr, 0));
  const totalCertifiedSpendInr = round2(projects.reduce((s, p) => s + p.cumulativeCertifiedWorkInr, 0));
  const totalLatestNetPayableInr = round2(projects.reduce((s, p) => s + p.latestCertifiedNetInr, 0));
  const totalActiveLiensInr = round2(projects.reduce((s, p) => s + p.totalActiveLienInr, 0));
  const totalExcludedExtraItemsInr = round2(projects.reduce((s, p) => s + p.excludedExtraItemsInr, 0));
  const totalBoqOverruns = projects.reduce((s, p) => s + p.boqOverrunCount, 0);
  const averageDefenseScore =
    projectCount > 0 ? round2(projects.reduce((s, p) => s + p.defenseScore, 0) / projectCount) : 100;

  const projectsClearedCount = projects.filter((p) => p.releaseDecision === "CLEAR_FOR_RTGS_RELEASE").length;
  const projectsConditionalCount = projects.filter(
    (p) => p.releaseDecision === "CONDITIONAL_RELEASE_WITH_LIEN_DEDUCTION"
  ).length;
  const projectsFrozenCount = projects.filter((p) => p.releaseDecision === "HARD_FREEZE_TAMPER_OR_HOLD").length;
  const criticalRippleCount = crossProjectRipples.filter((r) => r.severity === "CRITICAL").length;

  const digestSeed = projects
    .map((p) => `${p.projectId}:${p.headSha256}:${p.defenseScore}:${p.totalActiveLienInr}`)
    .sort()
    .join("|");
  const portfolioDigestSha256 = crypto.createHash("sha256").update(digestSeed, "utf8").digest("hex");

  return {
    engine: "QUADILLAR_MULTI_PROJECT_RIPPLE_V1",
    evaluatedAtIso,
    totals: {
      projectCount,
      totalContractValueInr,
      totalCertifiedSpendInr,
      totalLatestNetPayableInr,
      totalActiveLiensInr,
      totalExcludedExtraItemsInr,
      totalBoqOverruns,
      averageDefenseScore,
      projectsClearedCount,
      projectsConditionalCount,
      projectsFrozenCount,
      rippleAlertCount: crossProjectRipples.length,
      criticalRippleCount,
    },
    projects,
    crossProjectRipples,
    portfolioDigestSha256,
  };
}

const SNAPSHOT_BATCH_SIZE = 8;

export async function loadLivePortfolioRipple(params: {
  userId?: string | null;
  email?: string | null;
  fallbackProjectId?: string | null;
}): Promise<PortfolioRippleResult & { dbQueryLatencyMs: number }> {
  const t0 = Date.now();
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { ...computePortfolioRippleMatrix([]), dbQueryLatencyMs: Date.now() - t0 };
  }

  const projectIdSet = new Set<string>();
  if (params.fallbackProjectId) projectIdSet.add(params.fallbackProjectId);

  if (params.userId) {
    const { data: byUser } = await supabase
      .from("v2_project_members")
      .select("project_id")
      .eq("user_id", params.userId)
      .eq("active", true);
    for (const r of (byUser || []) as Array<{ project_id?: string }>) {
      if (r.project_id) projectIdSet.add(r.project_id);
    }
  }

  if (params.email) {
    const { data: byEmail } = await supabase
      .from("v2_project_members")
      .select("project_id")
      .ilike("contact_email", params.email.trim())
      .eq("active", true);
    for (const r of (byEmail || []) as Array<{ project_id?: string }>) {
      if (r.project_id) projectIdSet.add(r.project_id);
    }
  }

  const projectIds = Array.from(projectIdSet).slice(0, 50);
  if (projectIds.length === 0) {
    return { ...computePortfolioRippleMatrix([]), dbQueryLatencyMs: Date.now() - t0 };
  }

  const [{ data: projectRows }, { data: memberRows }] = await Promise.all([
    supabase
      .from("v2_projects")
      .select("project_id, project_name, scale_tier, contract_value_inr")
      .in("project_id", projectIds),
    supabase
      .from("v2_project_members")
      .select("project_id, actor_id, display_name, role, contact_email, license_ref")
      .in("project_id", projectIds)
      .eq("active", true),
  ]);

  const membersByProject = new Map<string, PortfolioMemberRef[]>();
  for (const m of (memberRows || []) as Array<{
    project_id: string;
    actor_id: string;
    display_name: string;
    role: string;
    contact_email?: string | null;
    license_ref?: string | null;
  }>) {
    const list = membersByProject.get(m.project_id) || [];
    list.push({
      actorId: m.actor_id,
      displayName: m.display_name,
      role: m.role,
      contactEmail: m.contact_email,
      licenseRef: m.license_ref,
    });
    membersByProject.set(m.project_id, list);
  }

  const metaByProject = new Map<
    string,
    { project_name: string; scale_tier: string; contract_value_inr: number }
  >();
  for (const p of (projectRows || []) as Array<{
    project_id: string;
    project_name?: string;
    scale_tier?: string;
    contract_value_inr?: number;
  }>) {
    metaByProject.set(p.project_id, {
      project_name: p.project_name || p.project_id,
      scale_tier: p.scale_tier || "COMMERCIAL_MIDRISE",
      contract_value_inr: Number(p.contract_value_inr) || 0,
    });
  }

  // Load paginated ledger snapshots in bounded batches of 8 to protect Supabase connection pools
  const inputs: PortfolioProjectInput[] = [];
  for (let i = 0; i < projectIds.length; i += SNAPSHOT_BATCH_SIZE) {
    const slice = projectIds.slice(i, i + SNAPSHOT_BATCH_SIZE);
    const loaded = await Promise.all(
      slice.map(async (pid) => {
        const { snapshot } = await loadProjectLedgerSnapshot(pid);
        const meta = metaByProject.get(pid);
        return {
          projectId: pid,
          projectName: meta?.project_name || pid,
          scaleTier: meta?.scale_tier || "COMMERCIAL_MIDRISE",
          contractValueInr: meta?.contract_value_inr || 0,
          snapshot,
          members: membersByProject.get(pid) || [],
        };
      })
    );
    inputs.push(...loaded);
  }

  const result = computePortfolioRippleMatrix(inputs);
  return { ...result, dbQueryLatencyMs: Date.now() - t0 };
}
