"use client";

import React, { useEffect, useState } from "react";
import type { NablCubeAuditVerdict } from "@/lib/governance/nablUlrVerifier";
import type { GroundedBimVoiceLog } from "@/lib/governance/sarvamVoiceToBim";
import type { Rfc3161TimestampReceipt } from "@/lib/governance/rfc3161Timestamp";
import type { EscrowDisbursementReceipt } from "@/lib/governance/razorpayxEscrow";
import type { UlipEwayAuditVerdict } from "@/lib/governance/ulipEwayVerifier";
import type { MaturityGateVerdict } from "@/lib/governance/concreteMaturityGate";

interface IdsFailedEntity {
  global_id: string;
  ifc_type: string;
  name: string;
  reason: string;
}

interface IdsRequirementRow {
  requirement: string;
  passed: boolean;
  failed_count: number;
  failed_elements: IdsFailedEntity[];
}

interface IdsSpecRow {
  id: string;
  name: string;
  applicable_count: number;
  passed: boolean;
  requirements: IdsRequirementRow[];
}

interface IdsComplianceReport {
  timestamp_utc: string;
  ifc_file: string;
  ifc_schema: string;
  ids_contract: string;
  gate_decision: "APPROVE_BIM_FOR_CONSTRUCTION" | "REJECT_INCOMPLETE_BIM";
  specifications_passed: number;
  specifications_total: number;
  compliance_score_pct: number;
  unique_failing_global_ids_count: number;
  failing_global_ids: string[];
  specifications: IdsSpecRow[];
  evidence_sha256: string;
}

interface PlcBatchAuditItem {
  batch_id: string;
  target_grade: string;
  plc_mix_per_m3: { cement_kg: number; water_l: number; wc_ratio: number };
  weighbridge_triangulation: { challan_volume_m3: number; actual_volume_m3: number; ghost_shortfall_m3: number; ghost_shortfall_pct: number };
  financial_impact: { ghost_volume_theft_inr: number; recommended_escrow_hold_inr: number };
  gate_decision: "HOLD_ESCROW_NCR" | "RELEASE_POUR_PERMIT";
  violations: string[];
  evidence_sha256: string;
}

interface PlcAuditBundle {
  timestamp_utc: string;
  project_id: string;
  batches_audited: number;
  held_batches: number;
  total_escrow_hold_inr: number;
  batches: PlcBatchAuditItem[];
}

interface VisionBurstResponse {
  ok: boolean;
  code?: string;
  error?: string;
  model?: string;
  frames_processed?: number;
  point_count?: number;
  tiles_processed?: number;
  detections_count?: number;
  detections?: Array<{ label: string; score: number; bbox_px: number[] }>;
  runtime_sec?: number;
  evidence_sha256?: string;
  ply_b64?: string;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function GovernanceHubClient() {
  // Pillar 1: buildingSMART IDS State
  const [idsReport, setIdsReport] = useState<IdsComplianceReport | null>(null);
  const [idsLoading, setIdsLoading] = useState(true);

  // Pillar 2: NABL ULR Anti-Fraud State
  const [ulrText, setUlrText] = useState("TC1048224000000000P");
  const [reportDate, setReportDate] = useState("2026-12-08");
  const [concreteGrade, setConcreteGrade] = useState("M30");
  const [testAgeDays, setTestAgeDays] = useState(28);
  const [cubeValues, setCubeValues] = useState("25.4, 29.0, 31.2");
  const [elementTag, setElementTag] = useState("WALL-CORE-01");
  const [nablLoading, setNablLoading] = useState(false);
  const [nablVerdict, setNablVerdict] = useState<NablCubeAuditVerdict | null>(null);
  const [nablError, setNablError] = useState<string | null>(null);

  // Pillar 3: Sarvam Voice-to-BIM State
  const [transcript, setTranscript] = useState(
    "Sir, core wall shuttering kholne par 28 mm bulge aur M30 concrete mein honeycombing dikh rahi hai."
  );
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceResult, setVoiceResult] = useState<GroundedBimVoiceLog | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Pillar 4: Modal GPU Burst State
  const [gpuTask, setGpuTask] = useState<"RECONSTRUCT_3D" | "AUDIT_4K_DEFECTS">("RECONSTRUCT_3D");
  const [gpuFiles, setGpuFiles] = useState<File[]>([]);
  const [gpuLoading, setGpuLoading] = useState(false);
  const [gpuResult, setGpuResult] = useState<VisionBurstResponse | null>(null);

  // Phase 2 State: Bit 6 (PLC Modbus), Bit 7 (RFC 3161 TSA), Bit 8 (RazorpayX Escrow)
  const [plcBundle, setPlcBundle] = useState<PlcAuditBundle | null>(null);
  const [tsaReceipt, setTsaReceipt] = useState<Rfc3161TimestampReceipt | null>(null);
  const [tsaLoading, setTsaLoading] = useState(false);
  const [escrowReceipt, setEscrowReceipt] = useState<EscrowDisbursementReceipt | null>(null);
  const [escrowLoading, setEscrowLoading] = useState(false);

  // Phase 3 State: Bit 9 (E-Way + ULIP), Bit 10 (LoRaWAN Maturity), Bit 11 (BCF 3.0)
  const [phase3Bundle, setPhase3Bundle] = useState<{
    ewayAudits: UlipEwayAuditVerdict[];
    maturityAudits: MaturityGateVerdict[];
  } | null>(null);
  const [ulipBusy, setUlipBusy] = useState(false);
  const [ulipSyncNote, setUlipSyncNote] = useState<string | null>(null);
  const [loraBusy, setLoraBusy] = useState(false);
  const [loraSyncNote, setLoraSyncNote] = useState<string | null>(null);

  const runLiveUlipTest = async (fraudMode: boolean) => {
    setUlipBusy(true);
    setUlipSyncNote(null);
    try {
      const body = fraudMode
        ? {
            projectId: "vanguard-tower-a",
            grnRef: "GRN-LIVE-FRAUD",
            materialCategory: "TMT_STEEL",
            hsnCode: "72142090",
            supplierGstin: "09AAACQ4123D1Z5",
            ewayBillNo: "421890441299",
            ewayValidUntilUtc: "2026-12-09T23:59:00Z",
            ewayDeclaredQtyKg: 18500,
            ewayInvoiceValueInr: 1147000,
            vehiclePlateNo: "UP32DN9014",
            gateEntryUtc: "2026-12-10T06:00:00Z",
            weighbridgeGrossKg: 21500,
            weighbridgeTareKg: 6200,
            vahanProfile: {
              registrationNo: "UP32DN9014",
              vehicleClass: "MGV 6-Wheeler",
              gvwKg: 16200,
              unladenKg: 6000,
              fitnessValidUntilIso: "2027-04-15",
              rcStatus: "ACTIVE",
            },
            fastagCrossings: [
              { tollPlazaName: "Agra-Lucknow Expwy Fatehabad Toll", crossedAtUtc: "2026-12-10T05:15:00Z", distanceToSiteKm: 285 },
            ],
          }
        : {
            projectId: "vanguard-tower-a",
            grnRef: "GRN-LIVE-VALID",
            materialCategory: "TMT_STEEL",
            hsnCode: "72142090",
            supplierGstin: "09AAACQ4123D1Z5",
            ewayBillNo: "421890441209",
            ewayValidUntilUtc: "2026-12-15T18:00:00Z",
            ewayDeclaredQtyKg: 14800,
            ewayInvoiceValueInr: 917600,
            vehiclePlateNo: "UP32KT4821",
            gateEntryUtc: "2026-12-10T06:00:00Z",
            weighbridgeGrossKg: 24720,
            weighbridgeTareKg: 10000,
            vahanProfile: {
              registrationNo: "UP32KT4821",
              vehicleClass: "HGV 10-Wheeler",
              gvwKg: 25000,
              unladenKg: 9800,
              fitnessValidUntilIso: "2027-08-30",
              rcStatus: "ACTIVE",
            },
            fastagCrossings: [
              { tollPlazaName: "Nawabganj Toll Plaza NH-27", crossedAtUtc: "2026-12-10T04:40:00Z", distanceToSiteKm: 48 },
            ],
          };

      const res = await fetch("/api/supply-chain/eway-ulip-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        verdict?: UlipEwayAuditVerdict;
        persistence?: { persistedLedger?: boolean; persistedEscrowGate?: boolean; ncrId?: string | null };
      };
      if (json.verdict) {
        setPhase3Bundle((prev) => ({
          ewayAudits: [json.verdict!, ...(prev?.ewayAudits || []).filter((x) => x.grnRef !== json.verdict!.grnRef)].slice(0, 3),
          maturityAudits: prev?.maturityAudits || [],
        }));
      }
      if (json.persistence) {
        setUlipSyncNote(
          json.persistence.persistedEscrowGate
            ? `SUPABASE LOCKED: ${json.persistence.ncrId}`
            : json.persistence.persistedLedger
            ? "SUPABASE LEDGER SEALED (RELEASED)"
            : "Evaluated locally (check Supabase env)"
        );
      }
    } finally {
      setUlipBusy(false);
    }
  };

  const runLiveLoraTest = async (thermalShock: boolean) => {
    setLoraBusy(true);
    setLoraSyncNote(null);
    try {
      const body = thermalShock
        ? {
            projectId: "vanguard-tower-a",
            pourId: "POUR-TG03-LIVE-SHOCK",
            elementGlobalId: "0rh7bRO0L9fg1NzgGKU$Ut",
            elementClass: "SLAB_BEAM_SOFFIT",
            concreteGrade: "M50",
            devEui: "a84041000181c209",
            samples: [
              { elapsedHours: 0, coreTempC: 31, surfaceTempC: 28 },
              { elapsedHours: 18, coreTempC: 74.5, surfaceTempC: 48.0 },
              { elapsedHours: 36, coreTempC: 66.0, surfaceTempC: 42.0 },
            ],
          }
        : {
            projectId: "vanguard-tower-a",
            pourId: "POUR-L3-SLAB-LIVE",
            elementGlobalId: "37GxndZsXCwBzM0QrdRDLo",
            elementClass: "SLAB_BEAM_SOFFIT",
            concreteGrade: "M30",
            devEui: "a84041000181c201",
            samples: [
              { elapsedHours: 0, coreTempC: 29, surfaceTempC: 27 },
              { elapsedHours: 24, coreTempC: 54, surfaceTempC: 41 },
              { elapsedHours: 72, coreTempC: 38, surfaceTempC: 31 },
              { elapsedHours: 120, coreTempC: 32, surfaceTempC: 28 },
            ],
          };

      const res = await fetch("/api/telemetry/lorawan-maturity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        verdict?: MaturityGateVerdict;
        persistence?: { persistedLedger?: boolean; persistedEscrowGate?: boolean; ncrId?: string | null };
      };
      if (json.verdict) {
        setPhase3Bundle((prev) => ({
          ewayAudits: prev?.ewayAudits || [],
          maturityAudits: [json.verdict!, ...(prev?.maturityAudits || []).filter((x) => x.pourId !== json.verdict!.pourId)].slice(0, 3),
        }));
      }
      if (json.persistence) {
        setLoraSyncNote(
          json.persistence.persistedEscrowGate
            ? `SUPABASE THERMAL LOCK: ${json.persistence.ncrId}`
            : json.persistence.persistedLedger
            ? "SUPABASE LEDGER SEALED (PERMIT APPROVED)"
            : "Evaluated locally (check Supabase env)"
        );
      }
    } finally {
      setLoraBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/models/latest_phase3_audit.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ewayAudits: UlipEwayAuditVerdict[]; maturityAudits: MaturityGateVerdict[] } | null) => {
        if (active && d) setPhase3Bundle(d);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/models/latest_plc_batch_audit.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PlcAuditBundle | null) => { if (active && d) setPlcBundle(d); })
      .catch(() => {});
    fetch("/models/latest_rfc3161_receipt.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Rfc3161TimestampReceipt | null) => { if (active && d) setTsaReceipt(d); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const runLiveRfc3161Stamp = async () => {
    setTsaLoading(true);
    try {
      const targetHash =
        plcBundle?.batches?.[1]?.evidence_sha256 ||
        idsReport?.evidence_sha256 ||
        undefined;
      const res = await fetch("/api/evidence/timestamp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          targetHash ? { sha256Hex: targetHash } : { rawPayload: `QUADILLAR-EVIDENCE-${Date.now()}` }
        ),
      });
      const json = (await res.json()) as Rfc3161TimestampReceipt;
      setTsaReceipt(json);
    } finally {
      setTsaLoading(false);
    }
  };

  const downloadTsrToken = (tsrB64: string) => {
    const raw = atob(tsrB64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const blob = new Blob([bytes], { type: "application/timestamp-reply" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quadillar_bsa63_proof_${Date.now()}.tsr`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const testRazorpayXGate = async (simulateCleared: boolean) => {
    setEscrowLoading(true);
    try {
      const digest =
        tsaReceipt?.artifactSha256Hex ||
        plcBundle?.batches?.[0]?.evidence_sha256 ||
        "0".repeat(64);
      const res = await fetch("/api/escrow-gate/razorpayx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: "vanguard-tower-a",
          milestoneId: simulateCleared ? "MS-03-PLINTH" : "MS-04-CORE",
          milestoneLabel: simulateCleared ? "Batch #101 Verified Release" : "Batch #102 + Core Wall Hold",
          contractorName: "Anandeshwar Enterprises",
          fundAccountId: "fa_quadillar_demo_001",
          amountInr: 450000,
          gateStatus: simulateCleared ? "CLEARED" : "LOCKED",
          withholdingLienInr: simulateCleared ? 0 : (plcBundle?.total_escrow_hold_inr || 37200),
          openNcrIds: simulateCleared ? [] : ["NCR-PLC-BATCH-0102", "NCR-IFC-37GxndZs"],
          evidenceSha256: digest,
          rfc3161TokenSha256: tsaReceipt?.tsrTokenSha256 || null,
        }),
      });
      const json = (await res.json()) as EscrowDisbursementReceipt;
      setEscrowReceipt(json);
    } finally {
      setEscrowLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/models/latest_ids_compliance.json", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: IdsComplianceReport | null) => {
        if (active && data) setIdsReport(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIdsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const runNablCheck = async (overrides?: {
    ulr?: string;
    date?: string;
    grade?: string;
    cubes?: string;
    tag?: string;
  }) => {
    const curUlr = overrides?.ulr ?? ulrText;
    const curDate = overrides?.date ?? reportDate;
    const curGrade = overrides?.grade ?? concreteGrade;
    const curCubes = overrides?.cubes ?? cubeValues;
    const curTag = overrides?.tag ?? elementTag;

    if (overrides?.ulr !== undefined) setUlrText(overrides.ulr);
    if (overrides?.date !== undefined) setReportDate(overrides.date);
    if (overrides?.grade !== undefined) setConcreteGrade(overrides.grade);
    if (overrides?.cubes !== undefined) setCubeValues(overrides.cubes);
    if (overrides?.tag !== undefined) setElementTag(overrides.tag);

    setNablLoading(true);
    setNablError(null);
    try {
      const parsedCubes = curCubes
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n));

      const res = await fetch("/api/quality/nabl-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: "vanguard-tower-a",
          elementTag: curTag,
          ulrRawOrQrText: curUlr,
          reportDateIso: curDate,
          concreteGrade: curGrade,
          testAgeDays,
          cubeStrengthsMpa: parsedCubes,
        }),
      });
      const json = (await res.json()) as { ok: boolean; verdict?: NablCubeAuditVerdict; error?: string };
      if (!res.ok || !json.ok || !json.verdict) {
        setNablError(json.error || `HTTP ${res.status}`);
        setNablVerdict(null);
      } else {
        setNablVerdict(json.verdict);
      }
    } catch (err) {
      setNablError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setNablLoading(false);
    }
  };

  const runSarvamVoiceLog = async () => {
    setVoiceLoading(true);
    setVoiceError(null);
    try {
      let res: Response;
      if (audioFile) {
        const form = new FormData();
        form.append("project_id", "vanguard-tower-a");
        form.append("mode", "translate");
        form.append("file", audioFile);
        res = await fetch("/api/vernacular/sarvam-log", { method: "POST", body: form });
      } else {
        res = await fetch("/api/vernacular/sarvam-log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            project_id: "vanguard-tower-a",
            transcript,
            language_code: "hi-IN",
          }),
        });
      }
      const json = (await res.json()) as { ok: boolean; grounded?: GroundedBimVoiceLog; error?: string };
      if (!res.ok || !json.ok || !json.grounded) {
        setVoiceError(json.error || `HTTP ${res.status}`);
        setVoiceResult(null);
      } else {
        setVoiceResult(json.grounded);
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Voice grounding failed");
    } finally {
      setVoiceLoading(false);
    }
  };

  const runGpuBurst = async () => {
    if (gpuFiles.length === 0) return;
    setGpuLoading(true);
    setGpuResult(null);
    try {
      const encoded = await Promise.all(gpuFiles.slice(0, 12).map(fileToDataUrl));
      const payload =
        gpuTask === "RECONSTRUCT_3D"
          ? { task: "RECONSTRUCT_3D", project_id: "vanguard-tower-a", images_b64: encoded, max_points: 60000 }
          : { task: "AUDIT_4K_DEFECTS", project_id: "vanguard-tower-a", image_b64: encoded[0] };

      const res = await fetch("/api/vision/burst-dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as VisionBurstResponse;
      setGpuResult(json);
    } catch (err) {
      setGpuResult({ ok: false, error: err instanceof Error ? err.message : "GPU dispatch error" });
    } finally {
      setGpuLoading(false);
    }
  };

  const downloadPly = (plyB64: string) => {
    const raw = atob(plyB64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const blob = new Blob([bytes], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quadillar_mapanything_${Date.now()}.ply`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6 flex flex-col gap-5 font-mono">
      {/* Header */}
      <div className="border-b border-slate-800 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 text-[11px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded">
              QUADILLAR PHASE 1 GOVERNANCE OS
            </span>
            <span className="px-2 py-0.5 text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded">
              IDS 1.0 • NABL ULR • SARVAM SAARAS V4 • MODAL GPU
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white mt-1.5">
            PRE-CONSTRUCTION & FIELD VERIFICATION CONSOLE
          </h1>
          <p className="text-xs text-slate-400">
            Deterministic BIM compliance, lab certificate anti-fraud, vernacular Hinglish defect grounding, and markerless 3D burst compute.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a href="/" className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-lg transition">
            ← COMMAND CENTER
          </a>
          <a href="/quality/scan-vs-bim" className="px-3 py-1.5 bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/50 text-cyan-300 rounded-lg transition">
            SCAN-VS-BIM AUDIT
          </a>
          <a href="/quality/ncr" className="px-3 py-1.5 bg-purple-950/80 hover:bg-purple-900 border border-purple-500/50 text-purple-300 rounded-lg transition">
            NCR LIENS
          </a>
        </div>
      </div>

      {/* Main 2x2 Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 text-xs">
        {/* PILLAR 1: buildingSMART IDS 1.0 */}
        <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-cyan-400">Bit 3 • buildingSMART IDS 1.0</div>
              <h2 className="text-sm font-bold text-white mt-0.5">Pre-Upload BIM Compliance Gate</h2>
            </div>
            {idsReport && (
              <span
                className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                  idsReport.gate_decision === "APPROVE_BIM_FOR_CONSTRUCTION"
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : "bg-red-500/20 text-red-300 border-red-500/40"
                }`}
              >
                {idsReport.gate_decision}
              </span>
            )}
          </div>

          {idsLoading ? (
            <div className="text-slate-400 py-6">Loading latest IDS report...</div>
          ) : !idsReport ? (
            <div className="text-amber-300 py-4">
              No IDS report found at <code>/models/latest_ids_compliance.json</code>. Run <code>ids_compliance_gate.py</code> first.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[10px] text-slate-400">IFC MODEL</div>
                  <div className="font-bold text-white truncate mt-0.5">{idsReport.ifc_file}</div>
                  <div className="text-[10px] text-slate-500">{idsReport.ifc_schema}</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[10px] text-slate-400">COMPLIANCE</div>
                  <div className="font-bold text-amber-300 mt-0.5">
                    {idsReport.compliance_score_pct}% ({idsReport.specifications_passed}/{idsReport.specifications_total})
                  </div>
                  <div className="text-[10px] text-slate-500">{idsReport.ids_contract}</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[10px] text-slate-400">FAILING GUIDS</div>
                  <div className="font-bold text-red-400 mt-0.5">{idsReport.unique_failing_global_ids_count} Elements</div>
                  <a
                    href="/models/latest_ids_compliance.html"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] text-cyan-400 hover:underline"
                  >
                    Open Full HTML Report ↗
                  </a>
                </div>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {idsReport.specifications.map((sp) => (
                  <div
                    key={sp.id}
                    className={`rounded-lg p-2.5 border ${
                      sp.passed ? "bg-emerald-950/20 border-emerald-500/30" : "bg-red-950/20 border-red-500/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-100">{sp.name}</span>
                      <span className={sp.passed ? "text-emerald-400 font-bold" : "text-red-400 font-bold"}>
                        {sp.passed ? "PASS" : "FAIL"} ({sp.applicable_count})
                      </span>
                    </div>
                    {!sp.passed && (
                      <div className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                        {sp.requirements
                          .filter((r) => !r.passed)
                          .map((r, i) => (
                            <div key={i} className="border-t border-slate-800/70 pt-1">
                              <div className="text-red-300">{r.failed_count} failed: {r.requirement}</div>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {r.failed_elements.slice(0, 6).map((fe, j) => (
                                  <span key={j} className="px-1.5 py-0.5 bg-slate-950 border border-slate-800 rounded text-[10px] text-cyan-300">
                                    {fe.ifc_type}:{fe.global_id}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="text-[10px] text-slate-500 truncate">
                SHA-256: <span className="text-slate-400">{idsReport.evidence_sha256}</span>
              </div>
            </>
          )}
        </section>

        {/* PILLAR 2: NABL ULR Anti-Fraud & IS 456 Cube Gate */}
        <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-cyan-400">Bit 4A • NABL ULR + IS 456 Table 11</div>
              <h2 className="text-sm font-bold text-white mt-0.5">Concrete Cube Lab Certificate Anti-Fraud Gate</h2>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() =>
                  runNablCheck({
                    ulr: "https://nabl-india.org/verify?ulr=TC1048226000001425F",
                    date: "2026-12-08",
                    grade: "M30",
                    cubes: "34.2, 35.1, 33.8",
                    tag: "COL-A1",
                  })
                }
                className="px-2 py-1 rounded bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-300 text-[10px] cursor-pointer"
              >
                Preset: Valid
              </button>
              <button
                type="button"
                onClick={() =>
                  runNablCheck({
                    ulr: "TC1048224000000000P",
                    date: "2026-12-08",
                    grade: "M30",
                    cubes: "25.4, 29.0, 31.2",
                    tag: "WALL-CORE-01",
                  })
                }
                className="px-2 py-1 rounded bg-red-950/70 hover:bg-red-900 border border-red-500/40 text-red-300 text-[10px] cursor-pointer"
              >
                Preset: Forged
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <label className="md:col-span-2 flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">NABL ULR NUMBER OR SCANNED QR URL</span>
              <input
                value={ulrText}
                onChange={(e) => setUlrText(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">ELEMENT TAG</span>
              <input
                value={elementTag}
                onChange={(e) => setElementTag(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">REPORT DATE (ISO)</span>
              <input
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">CONCRETE GRADE / AGE (DAYS)</span>
              <div className="flex gap-2">
                <input
                  value={concreteGrade}
                  onChange={(e) => setConcreteGrade(e.target.value)}
                  className="w-1/2 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
                />
                <input
                  type="number"
                  value={testAgeDays}
                  onChange={(e) => setTestAgeDays(Number(e.target.value))}
                  className="w-1/2 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
                />
              </div>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">3-CUBE STRENGTHS (MPa, comma-separated)</span>
              <input
                value={cubeValues}
                onChange={(e) => setCubeValues(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => runNablCheck()}
            disabled={nablLoading}
            className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold cursor-pointer"
          >
            {nablLoading ? "AUDITING ULR & IS 456..." : "RUN NABL ANTI-FRAUD + IS 456 AUDIT"}
          </button>

          {nablError && <div className="text-red-400">{nablError}</div>}

          {nablVerdict && (
            <div
              className={`rounded-lg p-3 border space-y-1.5 ${
                nablVerdict.gateDecision === "RELEASE_MILESTONE"
                  ? "bg-emerald-950/30 border-emerald-500/40"
                  : "bg-red-950/30 border-red-500/40"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">
                  DECISION: {nablVerdict.gateDecision}
                </span>
                <span className="text-[11px] text-slate-300">
                  Cert: {nablVerdict.ulr.certificateNo || "INVALID"} • Mean: {nablVerdict.is456Check.meanMpa} MPa (req ≥ {nablVerdict.is456Check.requiredMeanMpa})
                </span>
              </div>
              {nablVerdict.fraudFlags.length > 0 && (
                <ul className="list-disc pl-4 text-red-300 space-y-0.5 text-[11px]">
                  {nablVerdict.fraudFlags.map((f, idx) => <li key={idx}>{f}</li>)}
                </ul>
              )}
              {nablVerdict.is456Check.failures.length > 0 && (
                <ul className="list-disc pl-4 text-amber-300 space-y-0.5 text-[11px]">
                  {nablVerdict.is456Check.failures.map((f, idx) => <li key={idx}>{f}</li>)}
                </ul>
              )}
              <div className="text-[10px] text-slate-400 truncate">SHA-256: {nablVerdict.evidenceSha256}</div>
            </div>
          )}
        </section>

        {/* PILLAR 3: Sarvam AI saaras:v4 Voice-to-BIM */}
        <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-cyan-400">Bit 4B • Sarvam AI saaras:v4</div>
              <h2 className="text-sm font-bold text-white mt-0.5">Vernacular Hindi / Hinglish Voice-to-BIM Grounding</h2>
            </div>
            <span className="px-2 py-0.5 text-[10px] bg-slate-800 text-slate-300 rounded">
              36 AEC Keyterms
            </span>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">SITE VOICE NOTE TRANSCRIPT (HINGLISH / HINDI / ENGLISH)</span>
            <textarea
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100 focus:outline-none focus:border-cyan-400"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">
              OR UPLOAD WHATSAPP / FIELD AUDIO (.wav, .mp3, .ogg — uses SARVAM_API_KEY)
            </span>
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
              className="text-[11px] text-slate-300 file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-slate-800 file:text-cyan-300 hover:file:bg-slate-700"
            />
          </label>

          <button
            type="button"
            onClick={runSarvamVoiceLog}
            disabled={voiceLoading}
            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold cursor-pointer"
          >
            {voiceLoading
              ? "GROUNDING TO BIM GLOBALID..."
              : audioFile
              ? `TRANSCRIBE (${audioFile.name}) VIA SARVAM SAARAS V4 & GROUND`
              : "GROUND HINGLISH SITE NOTE TO LIVE IFC GLOBALID"}
          </button>

          {voiceError && <div className="text-red-400">{voiceError}</div>}

          {voiceResult && (
            <div className="bg-slate-950 border border-indigo-500/40 rounded-lg p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-indigo-300">{voiceResult.extracted.defectCategory}</span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                    voiceResult.extracted.actionRequired === "HOLD_ESCROW_NCR"
                      ? "bg-red-500/20 text-red-300"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  {voiceResult.extracted.actionRequired}
                </span>
              </div>
              <div className="text-[11px] text-slate-300">
                IFC Class: <strong className="text-white">{voiceResult.extracted.ifcType}</strong> • Grade:{" "}
                <strong className="text-white">{voiceResult.extracted.concreteGrade || "N/A"}</strong> • Delta:{" "}
                <strong className="text-white">
                  {voiceResult.extracted.measuredDeviationMm !== null ? `${voiceResult.extracted.measuredDeviationMm} mm` : "N/A"}
                </strong>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-400">Matched GUIDs:</span>
                {voiceResult.bimGrounding.matchedGlobalIds.map((gid) => (
                  <span key={gid} className="px-1.5 py-0.5 bg-red-950/60 border border-red-500/40 text-red-200 rounded text-[10px]">
                    {gid}
                  </span>
                ))}
              </div>
              <div className="text-[10px] text-slate-400">{voiceResult.bimGrounding.matchReason}</div>
              <div className="text-[10px] text-slate-500 truncate">SHA-256: {voiceResult.evidenceSha256}</div>
            </div>
          )}
        </section>

        {/* PILLAR 4: Modal Scale-to-Zero GPU Burst */}
        <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-cyan-400">Bit 5 • Modal Serverless L4 / T4 GPU</div>
              <h2 className="text-sm font-bold text-white mt-0.5">Markerless 3D (MapAnything) & 4K Surface Defect Burst</h2>
            </div>
            <span className="px-2 py-0.5 text-[10px] bg-emerald-950/70 text-emerald-300 border border-emerald-500/30 rounded">
              ₹0 Idle Cost
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setGpuTask("RECONSTRUCT_3D")}
              className={`flex-1 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                gpuTask === "RECONSTRUCT_3D"
                  ? "bg-cyan-950/80 border-cyan-400 text-cyan-200"
                  : "bg-slate-950 border-slate-800 text-slate-400"
              }`}
            >
              Markerless 3D (.ply)
            </button>
            <button
              type="button"
              onClick={() => setGpuTask("AUDIT_4K_DEFECTS")}
              className={`flex-1 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                gpuTask === "AUDIT_4K_DEFECTS"
                  ? "bg-cyan-950/80 border-cyan-400 text-cyan-200"
                  : "bg-slate-950 border-slate-800 text-slate-400"
              }`}
            >
              4K Tiled Defect & Material Audit
            </button>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">
              {gpuTask === "RECONSTRUCT_3D"
                ? "SELECT 2–12 NORMAL PHONE PHOTOS OF ANY STRUCTURE (NO ARUCO MAT REQUIRED)"
                : "SELECT HIGH-RES WALL / SLAB PHOTO FOR TILED CHIP, CRACK & AAC/BRICK AUDIT"}
            </span>
            <input
              type="file"
              accept="image/*"
              multiple={gpuTask === "RECONSTRUCT_3D"}
              onChange={(e) => setGpuFiles(Array.from(e.target.files || []))}
              className="text-[11px] text-slate-300 file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-slate-800 file:text-cyan-300 hover:file:bg-slate-700"
            />
          </label>

          <button
            type="button"
            onClick={runGpuBurst}
            disabled={gpuLoading || gpuFiles.length === 0}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold cursor-pointer"
          >
            {gpuLoading
              ? "DISPATCHING TO MODAL GPU..."
              : `DISPATCH ${gpuFiles.length} IMAGE(S) → ${gpuTask === "RECONSTRUCT_3D" ? "MAPANYTHING L4 GPU" : "4K DEFECT T4 GPU"}`}
          </button>

          {gpuResult && (
            <div
              className={`rounded-lg p-3 border space-y-1.5 ${
                gpuResult.ok ? "bg-emerald-950/20 border-emerald-500/40" : "bg-amber-950/20 border-amber-500/40"
              }`}
            >
              {!gpuResult.ok ? (
                <div className="text-amber-300 text-[11px] space-y-1">
                  <div className="font-bold">{gpuResult.code || "DISPATCH NOTICE"}</div>
                  <div>{gpuResult.error}</div>
                </div>
              ) : (
                <div className="space-y-1.5 text-[11px]">
                  <div className="font-bold text-emerald-300">
                    SUCCESS • {gpuResult.model} ({gpuResult.runtime_sec}s)
                  </div>
                  {gpuResult.point_count && (
                    <div className="text-slate-200">
                      Reconstructed <strong>{gpuResult.point_count.toLocaleString()}</strong> metric 3D points from{" "}
                      {gpuResult.frames_processed} frames.
                    </div>
                  )}
                  {gpuResult.ply_b64 && (
                    <button
                      type="button"
                      onClick={() => downloadPly(gpuResult.ply_b64!)}
                      className="px-3 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] cursor-pointer"
                    >
                      Download Markerless .PLY Point Cloud
                    </button>
                  )}
                  {Array.isArray(gpuResult.detections) && (
                    <div className="space-y-1">
                      <div className="text-slate-300">
                        Tiles: {gpuResult.tiles_processed} • Detections: {gpuResult.detections_count}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {gpuResult.detections.slice(0, 8).map((d, i) => (
                          <span key={i} className="px-1.5 py-0.5 bg-slate-950 border border-slate-700 rounded text-[10px] text-amber-300">
                            {d.label} ({(d.score * 100).toFixed(0)}%)
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {gpuResult.evidence_sha256 && (
                    <div className="text-[10px] text-slate-400 truncate">SHA-256: {gpuResult.evidence_sha256}</div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* PHASE 2: SITE TELEMETRY (MODBUS PLC), LEGAL TIMESTAMPING (RFC 3161) & RAZORPAYX ESCROW */}
      <div className="border-t border-slate-800 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded">
              PHASE 2 • TELEMETRY, LEGAL PROOF & FINANCIAL ENFORCEMENT
            </span>
            <h2 className="text-base font-bold text-white mt-1">
              Batching Plant PLC (Modbus TCP) • RFC 3161 TSA (BSA Sec. 63) • RazorpayX Escrow
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 text-xs">
          {/* BIT 6: Modbus TCP Batching Plant + Weighbridge */}
          <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between border-b border-slate-800 pb-2.5">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-amber-400">Bit 6 • pymodbus TCP</div>
                <h3 className="text-sm font-bold text-white mt-0.5">Batching Plant PLC & Weighbridge</h3>
              </div>
              {plcBundle && (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-300 border border-red-500/40">
                  HOLD ₹{plcBundle.total_escrow_hold_inr.toLocaleString("en-IN")}
                </span>
              )}
            </div>
            {!plcBundle ? (
              <div className="text-slate-400">Run <code>batching_plc_bridge.py</code> to load live Modbus TCP batches.</div>
            ) : (
              <div className="space-y-2.5">
                {plcBundle.batches.map((b) => (
                  <div
                    key={b.batch_id}
                    className={`rounded-lg p-2.5 border space-y-1 ${
                      b.gate_decision === "RELEASE_POUR_PERMIT"
                        ? "bg-emerald-950/20 border-emerald-500/30"
                        : "bg-red-950/25 border-red-500/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{b.batch_id} ({b.target_grade})</span>
                      <span className={b.gate_decision === "RELEASE_POUR_PERMIT" ? "text-emerald-400 font-bold" : "text-red-400 font-bold"}>
                        {b.gate_decision}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Cement: <strong>{b.plc_mix_per_m3.cement_kg} kg/m³</strong> • W/C: <strong>{b.plc_mix_per_m3.wc_ratio}</strong>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Challan {b.weighbridge_triangulation.challan_volume_m3} m³ vs Actual{" "}
                      <strong>{b.weighbridge_triangulation.actual_volume_m3} m³</strong>
                      {b.weighbridge_triangulation.ghost_shortfall_m3 > 0 && (
                        <span className="text-red-300"> (-{b.weighbridge_triangulation.ghost_shortfall_m3} m³ ghost)</span>
                      )}
                    </div>
                    {b.violations.length > 0 && (
                      <ul className="list-disc pl-4 text-[10px] text-red-300 space-y-0.5 pt-1">
                        {b.violations.map((v, i) => <li key={i}>{v}</li>)}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* BIT 7: RFC 3161 Legal Timestamping */}
          <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between border-b border-slate-800 pb-2.5">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-amber-400">Bit 7 • BSA 2023 Sec. 63</div>
                <h3 className="text-sm font-bold text-white mt-0.5">RFC 3161 Trusted Timestamping</h3>
              </div>
              <span className="px-2 py-0.5 text-[10px] bg-slate-800 text-cyan-300 rounded">eMudhra-Ready</span>
            </div>

            <button
              type="button"
              onClick={runLiveRfc3161Stamp}
              disabled={tsaLoading}
              className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold cursor-pointer"
            >
              {tsaLoading ? "SIGNING WITH RFC 3161 TSA..." : "SEAL ACTIVE AUDIT HASH WITH LIVE RFC 3161 TSA"}
            </button>

            {tsaReceipt && (
              <div className={`rounded-lg p-3 border space-y-1.5 text-[11px] ${
                tsaReceipt.ok ? "bg-emerald-950/20 border-emerald-500/40" : "bg-red-950/20 border-red-500/40"
              }`}>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{tsaReceipt.pkiStatusLabel}</span>
                  <span className="text-cyan-300">{tsaReceipt.tsaProvider}</span>
                </div>
                <div className="text-slate-300">
                  Digest Bound: <strong>{tsaReceipt.digestBoundInToken ? "YES" : "NO"}</strong> • Nonce Bound:{" "}
                  <strong>{tsaReceipt.nonceBoundInToken ? "YES" : "NO"}</strong> • {tsaReceipt.tsrTokenBytes} bytes
                </div>
                <div className="text-[10px] text-slate-400 truncate">Artifact: {tsaReceipt.artifactSha256Hex}</div>
                <div className="text-[10px] text-slate-400 truncate">Token SHA: {tsaReceipt.tsrTokenSha256}</div>
                {tsaReceipt.ok && tsaReceipt.tsrBase64 && (
                  <button
                    type="button"
                    onClick={() => downloadTsrToken(tsaReceipt.tsrBase64)}
                    className="mt-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 text-[10px] font-bold cursor-pointer"
                  >
                    Download Cryptographic .TSR Proof
                  </button>
                )}
              </div>
            )}
          </section>

          {/* BIT 8: RazorpayX Fail-Closed Escrow Enforcement */}
          <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between border-b border-slate-800 pb-2.5">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-amber-400">Bit 8 • RazorpayX Escrow API</div>
                <h3 className="text-sm font-bold text-white mt-0.5">Fail-Closed Milestone Disbursement</h3>
              </div>
              <span className="px-2 py-0.5 text-[10px] bg-slate-800 text-emerald-300 rounded">Idempotent</span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => testRazorpayXGate(false)}
                disabled={escrowLoading}
                className="flex-1 px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer"
              >
                Test Payout (NCR Locked)
              </button>
              <button
                type="button"
                onClick={() => testRazorpayXGate(true)}
                disabled={escrowLoading}
                className="flex-1 px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer"
              >
                Test Payout (Cleared)
              </button>
            </div>

            {escrowReceipt && (
              <div className={`rounded-lg p-3 border space-y-1.5 text-[11px] ${
                escrowReceipt.ok ? "bg-emerald-950/25 border-emerald-500/40" : "bg-red-950/25 border-red-500/40"
              }`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{escrowReceipt.decision}</span>
                  <span className="text-[10px] text-slate-300">{escrowReceipt.executionMode}</span>
                </div>
                <div className="text-slate-300">
                  Milestone: <strong>{escrowReceipt.milestoneLabel}</strong> • ₹{escrowReceipt.amountInr.toLocaleString("en-IN")}
                </div>
                {escrowReceipt.payoutId && (
                  <div className="text-emerald-300 text-[10px]">
                    Payout ID: {escrowReceipt.payoutId} • UTR: {escrowReceipt.utr}
                  </div>
                )}
                {escrowReceipt.blockingReasons.length > 0 && (
                  <ul className="list-disc pl-4 text-red-300 text-[10px] space-y-0.5">
                    {escrowReceipt.blockingReasons.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                )}
                <div className="text-[10px] text-slate-500 truncate">Receipt SHA: {escrowReceipt.auditReceiptSha256}</div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* PHASE 3: INDIA SUPPLY-CHAIN ANTI-FRAUD (ULIP/E-WAY), LORAWAN MATURITY & REVIT BCF 3.0 */}
      <div className="border-t border-slate-800 pt-5">
        <div className="mb-3">
          <span className="px-2 py-0.5 text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded">
            PHASE 3 • ENTERPRISE SUPPLY CHAIN, CURING TELEMETRY & REVIT INTEROP
          </span>
          <h2 className="text-base font-bold text-white mt-1">
            GSTN E-Way + ULIP (VAHAN / FASTag) • LoRaWAN ASTM C1074 Maturity • buildingSMART BCF 3.0
          </h2>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 text-xs">
          {/* BIT 9: E-Way Bill + ULIP Triangulation */}
          <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between border-b border-slate-800 pb-2.5">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-purple-400">Bit 9 • GSTN + ULIP</div>
                <h3 className="text-sm font-bold text-white mt-0.5">E-Way Bill, VAHAN & FASTag Audit</h3>
              </div>
              <span className="px-2 py-0.5 text-[10px] bg-slate-800 text-purple-300 rounded">4-Way Gate</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => runLiveUlipTest(false)}
                disabled={ulipBusy}
                className="flex-1 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer"
              >
                Live Test: Valid TMT
              </button>
              <button
                type="button"
                onClick={() => runLiveUlipTest(true)}
                disabled={ulipBusy}
                className="flex-1 py-1.5 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer"
              >
                Live Test: 380 km/h Fraud
              </button>
            </div>
            {ulipSyncNote && <div className="text-[10px] font-bold text-cyan-300">{ulipSyncNote}</div>}
            {!phase3Bundle?.ewayAudits?.length ? (
              <div className="text-slate-400">No E-Way/ULIP audits cached yet.</div>
            ) : (
              <div className="space-y-2.5">
                {phase3Bundle.ewayAudits.map((a) => (
                  <div
                    key={a.grnRef}
                    className={`rounded-lg p-2.5 border space-y-1 ${
                      a.gateDecision === "RELEASE_GRN_GATE"
                        ? "bg-emerald-950/20 border-emerald-500/30"
                        : "bg-red-950/25 border-red-500/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{a.grnRef} • {a.vehiclePlateNo}</span>
                      <span className={a.gateDecision === "RELEASE_GRN_GATE" ? "text-emerald-400 font-bold" : "text-red-400 font-bold"}>
                        {a.gateDecision === "RELEASE_GRN_GATE" ? "RELEASE" : "FRAUD HOLD"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Net: <strong>{a.triangulation.netWeighbridgeKg.toLocaleString("en-IN")} kg</strong> / Declared{" "}
                      {a.triangulation.declaredQtyKg.toLocaleString("en-IN")} kg • FASTag:{" "}
                      <strong>{a.triangulation.impliedTransitSpeedKmph ?? "N/A"} km/h</strong>
                    </div>
                    {a.financialImpact.recommendedPaymentHoldInr > 0 && (
                      <div className="text-[11px] text-red-300 font-bold">
                        Hold Payment: ₹{a.financialImpact.recommendedPaymentHoldInr.toLocaleString("en-IN")}
                      </div>
                    )}
                    {a.fraudFlags.length > 0 && (
                      <ul className="list-disc pl-4 text-[10px] text-red-300 space-y-0.5 pt-1">
                        {a.fraudFlags.slice(0, 3).map((f, i) => <li key={i}>{f}</li>)}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* BIT 10: LoRaWAN Concrete Maturity */}
          <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between border-b border-slate-800 pb-2.5">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-purple-400">Bit 10 • ChirpStack LoRaWAN</div>
                <h3 className="text-sm font-bold text-white mt-0.5">ASTM C1074 Maturity & Deshuttering</h3>
              </div>
              <span className="px-2 py-0.5 text-[10px] bg-slate-800 text-cyan-300 rounded">IS 456 Cl. 11</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => runLiveLoraTest(false)}
                disabled={loraBusy}
                className="flex-1 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer"
              >
                Live Test: M30 Ready
              </button>
              <button
                type="button"
                onClick={() => runLiveLoraTest(true)}
                disabled={loraBusy}
                className="flex-1 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer"
              >
                Live Test: 74.5°C Shock
              </button>
            </div>
            {loraSyncNote && <div className="text-[10px] font-bold text-cyan-300">{loraSyncNote}</div>}
            {!phase3Bundle?.maturityAudits?.length ? (
              <div className="text-slate-400">No LoRaWAN maturity streams cached yet.</div>
            ) : (
              <div className="space-y-2.5">
                {phase3Bundle.maturityAudits.map((m) => (
                  <div
                    key={m.pourId}
                    className={`rounded-lg p-2.5 border space-y-1 ${
                      m.deshutteringDecision === "APPROVE_DESHUTTERING"
                        ? "bg-emerald-950/20 border-emerald-500/30"
                        : "bg-red-950/25 border-red-500/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{m.pourId} ({m.concreteGrade})</span>
                      <span className={m.deshutteringDecision === "APPROVE_DESHUTTERING" ? "text-emerald-400 font-bold" : "text-red-400 font-bold"}>
                        {m.deshutteringDecision}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Est. Strength: <strong>{m.metrics.estimatedStrengthMpa} MPa</strong> (req ≥ {m.metrics.requiredStrippingMpa} MPa) • M:{" "}
                      {m.metrics.nurseSaulMaturityDegCHr} °C·hr
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Peak Core: <strong>{m.metrics.peakCoreTempC}°C</strong> • Max ΔT:{" "}
                      <strong>{m.metrics.maxThermalDifferentialC}°C</strong>
                    </div>
                    {m.thermalAlerts.length > 0 && (
                      <ul className="list-disc pl-4 text-[10px] text-amber-300 space-y-0.5 pt-1">
                        {m.thermalAlerts.map((t, i) => <li key={i}>{t}</li>)}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* BIT 11: Native Revit BCF 3.0 Export */}
          <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-start justify-between border-b border-slate-800 pb-2.5">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-purple-400">Bit 11 • buildingSMART BCF 3.0</div>
                  <h3 className="text-sm font-bold text-white mt-0.5">Autodesk Revit / Navisworks Issue Pack</h3>
                </div>
                <span className="px-2 py-0.5 text-[10px] bg-slate-800 text-emerald-300 rounded">.bcfzip</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Packages active markerless Scan-vs-BIM NCR breaches into an official buildingSMART <code>.bcfzip</code> archive containing failing IFC <code>GlobalId</code> red highlighting, 3D perspective camera coordinates, and the embedded deviation heatmap snapshot.
              </p>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-[11px] text-slate-400 space-y-1">
                <div>• Imports directly into <strong>Autodesk Revit</strong> (BIMcollab / BCFier), <strong>Navisworks</strong>, and <strong>BlenderBIM</strong>.</div>
                <div>• Eliminates screenshot-over-WhatsApp punch lists for architects & structural consultants.</div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <a
                href="/api/quality/bcf-export"
                download
                className="w-full text-center px-3.5 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition"
              >
                DOWNLOAD REVIT-READY .BCFZIP ISSUE PACKAGE
              </a>
              <a
                href="/quality/scan-vs-bim"
                className="w-full text-center px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-900 border border-slate-700 text-cyan-300 text-[11px] transition"
              >
                Inspect 3D Deviation Heatmap & Viewpoints →
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
