"use client";
import { isSandboxMode } from "@/lib/sandbox/mode";

import Link from "next/link";
import React, { useEffect, useState } from "react";
import type { NablCubeAuditVerdict } from "@/lib/governance/nablUlrVerifier";
import type { GroundedBimVoiceLog } from "@/lib/governance/sarvamVoiceToBim";
import type { Rfc3161TimestampReceipt } from "@/lib/governance/rfc3161Timestamp";
import type { EscrowDisbursementReceipt } from "@/lib/governance/razorpayxEscrow";
import type { UlipEwayAuditVerdict } from "@/lib/governance/ulipEwayVerifier";
import type { MaturityGateVerdict } from "@/lib/governance/concreteMaturityGate";
import type { GovernancePersistenceResult } from "@/lib/governance/supabaseGovernanceSink";
import { parseMediaToVisualPacket, type ParsedVisualPacket } from "@/lib/vision/clientVisualParser";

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
  weighbridge_triangulation: {
    challan_volume_m3: number;
    actual_volume_m3: number;
    ghost_shortfall_m3: number;
    ghost_shortfall_pct: number;
  };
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
  persistence?: GovernancePersistenceResult | null;
}

function PersistencePill({ p }: { p?: GovernancePersistenceResult | null }) {
  if (!p) return null;
  if (p.persistedEscrowGate) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        SUPABASE ESCROW LOCKED{p.ncrId ? ` • ${p.ncrId}` : ""}
      </div>
    );
  }
  if (p.persistedLedger) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        SUPABASE BSA-63 LEDGER SEALED
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-semibold">
      LOCAL EVALUATION ({p.error || "Supabase env not set"})
    </div>
  );
}

export default function GovernanceHubClient() {
  // Phase 1 State
  const [idsReport, setIdsReport] = useState<IdsComplianceReport | null>(null);
  const [idsLoading, setIdsLoading] = useState(true);

  const [ulrText, setUlrText] = useState("TC1048224000000000P");
  const [reportDate, setReportDate] = useState("2026-12-08");
  const [concreteGrade, setConcreteGrade] = useState("M30");
  const [testAgeDays, setTestAgeDays] = useState(28);
  const [cubeValues, setCubeValues] = useState("25.4, 29.0, 31.2");
  const [elementTag, setElementTag] = useState("WALL-CORE-01");
  const [nablLoading, setNablLoading] = useState(false);
  const [nablVerdict, setNablVerdict] = useState<NablCubeAuditVerdict | null>(null);
  const [nablPersist, setNablPersist] = useState<GovernancePersistenceResult | null>(null);
  const [nablError, setNablError] = useState<string | null>(null);

  const [transcript, setTranscript] = useState(
    "Sir, core wall shuttering kholne par 28 mm bulge aur M30 concrete mein honeycombing dikh rahi hai."
  );
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceResult, setVoiceResult] = useState<GroundedBimVoiceLog | null>(null);
  const [voicePersist, setVoicePersist] = useState<GovernancePersistenceResult | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [gpuTask, setGpuTask] = useState<"RECONSTRUCT_3D" | "AUDIT_4K_DEFECTS">("RECONSTRUCT_3D");
  const [gpuFiles, setGpuFiles] = useState<File[]>([]);
  const [gpuLoading, setGpuLoading] = useState(false);
  const [gpuResult, setGpuResult] = useState<VisionBurstResponse | null>(null);
  const [unitIdTag, setUnitIdTag] = useState("UNIT-A1-FACADE");
  const [gpsTag, setGpsTag] = useState<string | null>(null);
  const [parsedPacket, setParsedPacket] = useState<ParsedVisualPacket | null>(null);
  const [parseBusy, setParseBusy] = useState(false);

  // Phase 2 State
  const [plcBundle, setPlcBundle] = useState<PlcAuditBundle | null>(null);
  const [tsaReceipt, setTsaReceipt] = useState<Rfc3161TimestampReceipt | null>(null);
  const [tsaPersist, setTsaPersist] = useState<GovernancePersistenceResult | null>(null);
  const [tsaLoading, setTsaLoading] = useState(false);
  const [escrowReceipt, setEscrowReceipt] = useState<EscrowDisbursementReceipt | null>(null);
  const [escrowLoading, setEscrowLoading] = useState(false);

  // Phase 3 State
  const [phase3Bundle, setPhase3Bundle] = useState<{
    ewayAudits: UlipEwayAuditVerdict[];
    maturityAudits: MaturityGateVerdict[];
  } | null>(null);
  const [ulipBusy, setUlipBusy] = useState(false);
  const [ulipPersist, setUlipPersist] = useState<GovernancePersistenceResult | null>(null);
  const [loraBusy, setLoraBusy] = useState(false);
  const [loraPersist, setLoraPersist] = useState<GovernancePersistenceResult | null>(null);

  useEffect(() => {
    if (isSandboxMode()) {
      setIdsLoading(false);
      return;
    }
    let active = true;
    fetch("/models/latest_ids_compliance.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: IdsComplianceReport | null) => {
        if (active && d) setIdsReport(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIdsLoading(false);
      });

    fetch("/models/latest_plc_batch_audit.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PlcAuditBundle | null) => {
        if (active && d) setPlcBundle(d);
      })
      .catch(() => {});

    fetch("/models/latest_rfc3161_receipt.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Rfc3161TimestampReceipt | null) => {
        if (active && d) setTsaReceipt(d);
      })
      .catch(() => {});

    fetch("/models/latest_phase3_audit.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ewayAudits: UlipEwayAuditVerdict[]; maturityAudits: MaturityGateVerdict[] } | null) => {
        if (active && d) setPhase3Bundle(d);
      })
      .catch(() => {});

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
    setNablPersist(null);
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
      const json = (await res.json()) as {
        ok: boolean;
        verdict?: NablCubeAuditVerdict;
        persistence?: GovernancePersistenceResult;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.verdict) {
        setNablError(json.error || `HTTP ${res.status}`);
        setNablVerdict(null);
      } else {
        setNablVerdict(json.verdict);
        setNablPersist(json.persistence ?? null);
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
    setVoicePersist(null);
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
      const json = (await res.json()) as {
        ok: boolean;
        grounded?: GroundedBimVoiceLog;
        persistence?: GovernancePersistenceResult;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.grounded) {
        setVoiceError(json.error || `HTTP ${res.status}`);
        setVoiceResult(null);
      } else {
        setVoiceResult(json.grounded);
        setVoicePersist(json.persistence ?? null);
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Voice grounding failed");
    } finally {
      setVoiceLoading(false);
    }
  };

  const handleMediaSelection = async (files: File[]) => {
    setGpuFiles(files);
    setParsedPacket(null);
    setGpuResult(null);
    if (files.length === 0) return;
    setParseBusy(true);
    try {
      const packet = await parseMediaToVisualPacket(files, {
        maxFrames: gpuTask === "RECONSTRUCT_3D" ? 5 : 1,
        maxSide: gpuTask === "RECONSTRUCT_3D" ? 768 : 1024,
        jpegQuality: 0.82,
      });
      setParsedPacket(packet);
    } catch (err) {
      setGpuResult({ ok: false, error: err instanceof Error ? err.message : "Visual parser failed" });
    } finally {
      setParseBusy(false);
    }
  };

  const lockGpsCoordinate = () => {
    if (!navigator.geolocation) {
      setGpsTag("GPS unavailable in browser");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setGpsTag(`${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)} (±${Math.round(pos.coords.accuracy)}m)`),
      () => setGpsTag("GPS permission denied"),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const runGpuBurst = async () => {
    if (gpuFiles.length === 0) return;
    setGpuLoading(true);
    setGpuResult(null);
    try {
      const packet =
        parsedPacket ??
        (await parseMediaToVisualPacket(gpuFiles, {
          maxFrames: gpuTask === "RECONSTRUCT_3D" ? 5 : 1,
          maxSide: gpuTask === "RECONSTRUCT_3D" ? 768 : 1024,
          jpegQuality: 0.82,
        }));
      setParsedPacket(packet);

      const frames = packet.keyframes.map((k) => k.dataUrl);
      const payload =
        gpuTask === "RECONSTRUCT_3D"
          ? {
              task: "RECONSTRUCT_3D",
              project_id: "vanguard-tower-a",
              unit_id: unitIdTag,
              gps_lock: gpsTag,
              images_b64: frames,
              max_points: 45000,
            }
          : {
              task: "AUDIT_4K_DEFECTS",
              project_id: "vanguard-tower-a",
              unit_id: unitIdTag,
              gps_lock: gpsTag,
              image_b64: frames[0],
            };

      const res = await fetch("/api/vision/burst-dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as VisionBurstResponse;
      setGpuResult(json);
    } catch (err) {
      setGpuResult({ ok: false, error: err instanceof Error ? err.message : "Vision dispatch error" });
    } finally {
      setGpuLoading(false);
    }
  };

  const downloadBinary = (b64: string, filename: string, mime: string) => {
    const raw = atob(b64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runLiveRfc3161Stamp = async () => {
    setTsaLoading(true);
    setTsaPersist(null);
    try {
      const targetHash = plcBundle?.batches?.[1]?.evidence_sha256 || idsReport?.evidence_sha256 || undefined;
      const res = await fetch("/api/evidence/timestamp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          targetHash
            ? { projectId: "vanguard-tower-a", sha256Hex: targetHash }
            : { projectId: "vanguard-tower-a", rawPayload: `QUADILLAR-EVIDENCE-${Date.now()}` }
        ),
      });
      const json = (await res.json()) as Rfc3161TimestampReceipt & { persistence?: GovernancePersistenceResult | null };
      setTsaReceipt(json);
      setTsaPersist(json.persistence ?? null);
    } finally {
      setTsaLoading(false);
    }
  };

  const testRazorpayXGate = async (simulateCleared: boolean) => {
    setEscrowLoading(true);
    try {
      const digest =
        tsaReceipt?.artifactSha256Hex || plcBundle?.batches?.[0]?.evidence_sha256 || "0".repeat(64);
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
          withholdingLienInr: simulateCleared ? 0 : plcBundle?.total_escrow_hold_inr || 37200,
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

  const runLiveUlipTest = async (fraudMode: boolean) => {
    setUlipBusy(true);
    setUlipPersist(null);
    try {
      const body = fraudMode
        ? {
            projectId: "vanguard-tower-a",
            grnRef: "GRN-LIVE-FRAUD",
            materialCategory: "TMT_STEEL",
            hsnCode: "72142090",
            supplierGstin: "09AAACQ4123D1ZU",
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
              {
                tollPlazaName: "Agra-Lucknow Expwy Fatehabad Toll",
                crossedAtUtc: "2026-12-10T05:15:00Z",
                distanceToSiteKm: 285,
              },
            ],
          }
        : {
            projectId: "vanguard-tower-a",
            grnRef: "GRN-LIVE-VALID",
            materialCategory: "TMT_STEEL",
            hsnCode: "72142090",
            supplierGstin: "09AAACQ4123D1ZU",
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
              {
                tollPlazaName: "Nawabganj Toll Plaza NH-27",
                crossedAtUtc: "2026-12-10T04:40:00Z",
                distanceToSiteKm: 48,
              },
            ],
          };

      const res = await fetch("/api/supply-chain/eway-ulip-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        verdict?: UlipEwayAuditVerdict;
        persistence?: GovernancePersistenceResult;
      };
      if (json.verdict) {
        setPhase3Bundle((prev) => ({
          ewayAudits: [json.verdict!, ...(prev?.ewayAudits || []).filter((x) => x.grnRef !== json.verdict!.grnRef)].slice(0, 3),
          maturityAudits: prev?.maturityAudits || [],
        }));
      }
      setUlipPersist(json.persistence ?? null);
    } finally {
      setUlipBusy(false);
    }
  };

  const runLiveLoraTest = async (thermalShock: boolean) => {
    setLoraBusy(true);
    setLoraPersist(null);
    try {
      const body = thermalShock
        ? {
            projectId: "vanguard-tower-a",
            pourId: "POUR-TG03-LIVE-SHOCK",
            elementGlobalId: "0rh7bRO0L9fg1NzgGKU$Ut",
            elementClass: "BEAM_SOFFIT",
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
            elementClass: "SLAB_SOFFIT",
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
        persistence?: GovernancePersistenceResult;
      };
      if (json.verdict) {
        setPhase3Bundle((prev) => ({
          ewayAudits: prev?.ewayAudits || [],
          maturityAudits: [json.verdict!, ...(prev?.maturityAudits || []).filter((x) => x.pourId !== json.verdict!.pourId)].slice(0, 3),
        }));
      }
      setLoraPersist(json.persistence ?? null);
    } finally {
      setLoraBusy(false);
    }
  };

  return (
    <div className="ql-gov-hub min-h-screen bg-[#F6F7F9] text-slate-900">
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-6 flex flex-col gap-6">
        {/* Top Executive Bar */}
        <header className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                LIVEVIEW OS • PHASE 1–3 GOVERNANCE ENGINE
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                vanguard-tower-a • IS 456:2000 • ISO 19650 • BSA Sec. 63
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-slate-900 mt-1.5">
              AEC Governance Hub
            </h1>
            <p className="text-xs md:text-sm text-slate-500 mt-0.5">
              Pre-construction BIM compliance, lab certificate anti-fraud, vernacular Hinglish BIM grounding, PLC telemetry, legal timestamping, and fail-closed escrow.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200 transition"
            >
              ← Command Center
            </Link>
            <Link
              href="/quality/scan-vs-bim"
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 shadow-2xs transition"
            >
              Scan-vs-BIM Heatmap
            </Link>
            <Link
              href="/quality/ncr"
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 shadow-2xs transition"
            >
              NCR Liens
            </Link>
            <a
              href="/api/quality/bcf-export"
              download
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-2xs transition"
            >
              Export Revit .bcfzip
            </a>
          </div>
        </header>

        {/* Executive KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-600">
              BIM IDS 1.0 Gate
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold font-mono text-slate-900">
                {idsReport ? `${idsReport.compliance_score_pct}%` : "—"}
              </span>
              <span className="text-xs font-medium text-rose-600">
                {idsReport ? `${idsReport.unique_failing_global_ids_count} GUIDs blocked` : "Loading"}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate font-mono">
              {idsReport?.ifc_file || "No IFC uploaded yet"}
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-600">
              PLC + Weighbridge Hold
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold font-mono text-rose-600">
                ₹{plcBundle ? plcBundle.total_escrow_hold_inr.toLocaleString("en-IN") : "0"}
              </span>
              <span className="text-xs font-medium text-slate-500">
                {plcBundle ? `${plcBundle.held_batches}/${plcBundle.batches_audited} held` : "—"}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Modbus TCP IS 456 & ghost-volume check</div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-600">
              RFC 3161 Legal Notary
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold font-mono text-emerald-700">
                {tsaReceipt?.ok ? "GRANTED" : "READY"}
              </span>
              <span className="text-xs font-mono text-slate-500">
                {tsaReceipt ? `${tsaReceipt.tsrTokenBytes} B` : ""}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              {tsaReceipt?.tsaProvider || "eMudhra / DigiCert RFC 3161"}
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-600">
              Supabase Evidence Sink
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-slate-900">Active</span>
              <span className="text-xs font-medium text-emerald-700">Fail-Closed</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              section_65b_audit_ledger + ncr_escrow_gates
            </div>
          </div>
        </section>

        {/* PHASE 1: PRE-CONSTRUCTION & FIELD VERIFICATION */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Phase 1 • BIM Intake, Lab Anti-Fraud, Vernacular Voice & Markerless GPU Burst
            </h2>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 text-xs">
            {/* PILLAR 1: buildingSMART IDS 1.0 */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3.5">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Bit 3 • buildingSMART IDS 1.0</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                    Pre-Upload BIM Compliance Gate
                  </h3>
                </div>
                {idsReport && (
                  <span
                    className={`px-2.5 py-0.5 text-[10px] font-semibold rounded-full border ${
                      idsReport.gate_decision === "APPROVE_BIM_FOR_CONSTRUCTION"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-rose-50 text-rose-700 border-rose-200"
                    }`}
                  >
                    {idsReport.gate_decision}
                  </span>
                )}
              </div>

              {idsLoading ? (
                <div className="text-slate-600 py-6">Loading latest IDS report...</div>
              ) : !idsReport ? (
                <div className="text-amber-700 py-4">
                  No IDS report found at <code className="font-mono">/models/latest_ids_compliance.json</code>.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-2.5">
                      <div className="text-[10px] text-slate-600 uppercase">IFC Model</div>
                      <div className="font-semibold text-slate-900 truncate mt-0.5 font-mono">
                        {idsReport.ifc_file}
                      </div>
                      <div className="text-[10px] text-slate-500">{idsReport.ifc_schema}</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-2.5">
                      <div className="text-[10px] text-slate-600 uppercase">Compliance</div>
                      <div className="font-semibold text-amber-700 mt-0.5 font-mono">
                        {idsReport.compliance_score_pct}% ({idsReport.specifications_passed}/{idsReport.specifications_total})
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">{idsReport.ids_contract}</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-2.5">
                      <div className="text-[10px] text-slate-600 uppercase">Failing GUIDs</div>
                      <div className="font-semibold text-rose-600 mt-0.5 font-mono">
                        {idsReport.unique_failing_global_ids_count} Elements
                      </div>
                      <a
                        href="/models/latest_ids_compliance.html"
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] font-medium text-slate-700 hover:text-slate-950 underline"
                      >
                        Full HTML Report ↗
                      </a>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {idsReport.specifications.map((sp) => (
                      <div
                        key={sp.id}
                        className={`rounded-xl p-3 border ${
                          sp.passed
                            ? "bg-emerald-50/50 border-emerald-200/80"
                            : "bg-rose-50/40 border-rose-200/80"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{sp.name}</span>
                          <span
                            className={`font-mono text-[11px] font-semibold ${
                              sp.passed ? "text-emerald-700" : "text-rose-700"
                            }`}
                          >
                            {sp.passed ? "PASS" : "FAIL"} ({sp.applicable_count})
                          </span>
                        </div>
                        {!sp.passed && (
                          <div className="mt-1.5 space-y-1.5 text-[11px] text-slate-600">
                            {sp.requirements
                              .filter((r) => !r.passed)
                              .map((r, i) => (
                                <div key={i} className="border-t border-rose-200/60 pt-1.5">
                                  <div className="text-rose-700 font-medium">
                                    {r.failed_count} failed: {r.requirement}
                                  </div>
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {r.failed_elements.slice(0, 6).map((fe, j) => (
                                      <span
                                        key={j}
                                        className="px-1.5 py-0.5 bg-white border border-slate-200 rounded-md font-mono text-[10px] text-slate-700"
                                      >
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

                  <div className="text-[10px] font-mono text-slate-600 truncate">
                    SHA-256: {idsReport.evidence_sha256}
                  </div>
                </>
              )}
            </section>

            {/* PILLAR 2: NABL ULR Anti-Fraud & IS 456 Cube Gate */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3.5">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Bit 4A • NABL ULR + IS 456 Table 11</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                    Concrete Cube Lab Anti-Fraud Gate
                  </h3>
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
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-medium cursor-pointer"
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
                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-medium cursor-pointer"
                  >
                    Preset: Forged
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="text-[10px] font-medium uppercase text-slate-500">NABL ULR or Scanned QR URL</span>
                  <input
                    value={ulrText}
                    onChange={(e) => setUlrText(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-900 focus:outline-none focus:border-slate-400 focus:bg-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium uppercase text-slate-500">Element Tag</span>
                  <input
                    value={elementTag}
                    onChange={(e) => setElementTag(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-900"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium uppercase text-slate-500">Report Date (ISO)</span>
                  <input
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-900"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium uppercase text-slate-500">Grade / Age (Days)</span>
                  <div className="flex gap-2">
                    <input
                      value={concreteGrade}
                      onChange={(e) => setConcreteGrade(e.target.value)}
                      className="w-1/2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-900"
                    />
                    <input
                      type="number"
                      value={testAgeDays}
                      onChange={(e) => setTestAgeDays(Number(e.target.value))}
                      className="w-1/2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-900"
                    />
                  </div>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium uppercase text-slate-500">3-Cube Strengths (MPa)</span>
                  <input
                    value={cubeValues}
                    onChange={(e) => setCubeValues(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-900"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => runNablCheck()}
                disabled={nablLoading}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold cursor-pointer transition"
              >
                {nablLoading ? "Auditing ULR & IS 456..." : "Run NABL Anti-Fraud + IS 456 Audit"}
              </button>

              {nablError && <div className="text-rose-600 font-medium">{nablError}</div>}

              {nablVerdict && (
                <div
                  className={`rounded-xl p-3.5 border space-y-2 ${
                    nablVerdict.gateDecision === "RELEASE_MILESTONE"
                      ? "bg-emerald-50/60 border-emerald-200"
                      : "bg-rose-50/60 border-rose-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 font-mono">{nablVerdict.gateDecision}</span>
                    <PersistencePill p={nablPersist} />
                  </div>
                  <div className="text-[11px] font-mono text-slate-600">
                    Cert: {nablVerdict.ulr.certificateNo || "INVALID"} • Mean: {nablVerdict.is456Check.meanMpa} MPa (req ≥{" "}
                    {nablVerdict.is456Check.requiredMeanMpa} MPa)
                  </div>
                  {nablVerdict.fraudFlags.length > 0 && (
                    <ul className="list-disc pl-4 text-rose-700 space-y-0.5 text-[11px]">
                      {nablVerdict.fraudFlags.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  )}
                  {nablVerdict.is456Check.failures.length > 0 && (
                    <ul className="list-disc pl-4 text-amber-800 space-y-0.5 text-[11px]">
                      {nablVerdict.is456Check.failures.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  )}
                  <div className="text-[10px] font-mono text-slate-600 truncate">
                    SHA-256: {nablVerdict.evidenceSha256}
                  </div>
                </div>
              )}
            </section>

            {/* PILLAR 3: Sarvam AI saaras:v4 Voice-to-BIM */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3.5">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Bit 4B • Sarvam AI saaras:v4</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                    Vernacular Hindi / Hinglish Voice-to-BIM Grounding
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-600 rounded-full border border-slate-200">
                  36 AEC Keyterms
                </span>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-medium uppercase text-slate-500">
                  Site Voice Note Transcript (Hinglish / Hindi / English)
                </span>
                <textarea
                  rows={3}
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-slate-400 focus:bg-white"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-medium uppercase text-slate-500">
                  Or Upload Field / WhatsApp Audio (.wav, .mp3, .ogg)
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                  className="text-[11px] text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                />
              </label>

              <button
                type="button"
                onClick={runSarvamVoiceLog}
                disabled={voiceLoading}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold cursor-pointer transition"
              >
                {voiceLoading
                  ? "Grounding to Live IFC GlobalId..."
                  : audioFile
                  ? `Transcribe (${audioFile.name}) via Sarvam Saaras V4 & Ground`
                  : "Ground Hinglish Note to Live IFC GlobalId"}
              </button>

              {voiceError && <div className="text-rose-600 font-medium">{voiceError}</div>}

              {voiceResult && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 font-mono">
                      {voiceResult.extracted.defectCategory}
                    </span>
                    <PersistencePill p={voicePersist} />
                  </div>
                  <div className="text-[11px] text-slate-600 font-mono">
                    IFC: <strong className="text-slate-900">{voiceResult.extracted.ifcType}</strong> • Grade:{" "}
                    <strong className="text-slate-900">{voiceResult.extracted.concreteGrade || "N/A"}</strong> • Delta:{" "}
                    <strong className="text-slate-900">
                      {voiceResult.extracted.measuredDeviationMm !== null
                        ? `${voiceResult.extracted.measuredDeviationMm} mm`
                        : "N/A"}
                    </strong>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500">Matched GUIDs:</span>
                    {voiceResult.bimGrounding.matchedGlobalIds.map((gid) => (
                      <span
                        key={gid}
                        className="px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-md font-mono text-[10px] font-semibold"
                      >
                        {gid}
                      </span>
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-500">{voiceResult.bimGrounding.matchReason}</div>
                  <div className="text-[10px] font-mono text-slate-600 truncate">
                    SHA-256: {voiceResult.evidenceSha256}
                  </div>
                </div>
              )}
            </section>

            {/* PILLAR 4: Modal Scale-to-Zero GPU Burst */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3.5">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Bit 5 • Modal Serverless L4 / T4 GPU</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                    Markerless 3D (MapAnything) & 4K Surface Defect Burst
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full">
                  ₹0 Idle Cost
                </span>
              </div>

              <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setGpuTask("RECONSTRUCT_3D")}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    gpuTask === "RECONSTRUCT_3D"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Markerless 3D (.ply)
                </button>
                <button
                  type="button"
                  onClick={() => setGpuTask("AUDIT_4K_DEFECTS")}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    gpuTask === "AUDIT_4K_DEFECTS"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  4K Tiled Defect & Material Audit
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium uppercase text-slate-500">
                    Unit / Anchor ID (Disambiguates Identical Villas)
                  </span>
                  <input
                    value={unitIdTag}
                    onChange={(e) => setUnitIdTag(e.target.value)}
                    placeholder="UNIT-A1-FACADE"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-mono text-slate-900 text-[11px]"
                  />
                </label>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium uppercase text-slate-500">Plot Geofence Lock</span>
                  <button
                    type="button"
                    onClick={lockGpsCoordinate}
                    className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-mono text-[11px] text-left truncate cursor-pointer"
                  >
                    {gpsTag ? `GPS: ${gpsTag}` : "Stamp Plot GPS Coordinates"}
                  </button>
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-medium uppercase text-slate-500">
                  {gpuTask === "RECONSTRUCT_3D"
                    ? "Drop Walkaround Video (.mp4/.mov) or 2–20 Photos (Auto-Parsed Locally)"
                    : "Drop Site Video or High-Res Photo (Sharpest Frame Auto-Selected)"}
                </span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={(e) => handleMediaSelection(Array.from(e.target.files || []))}
                  className="text-[11px] text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                />
              </label>

              {parseBusy && (
                <div className="text-[11px] font-mono text-slate-500">
                  Running local Laplacian sharpness + parallax visual filter...
                </div>
              )}

              {parsedPacket && (
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-slate-600">
                    <span>
                      Parsed <strong>{(parsedPacket.rawBytesTotal / (1024 * 1024)).toFixed(2)} MB</strong> →{" "}
                      <strong className="text-emerald-700">
                        {(parsedPacket.parsedBytesTotal / 1024).toFixed(0)} KB
                      </strong>{" "}
                      ({parsedPacket.compressionRatio}x smaller)
                    </span>
                    <span>
                      {parsedPacket.keyframes.length}/{parsedPacket.candidateFramesScanned} sharpest keyframes •{" "}
                      {parsedPacket.parseTimeMs}ms
                    </span>
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                    {parsedPacket.keyframes.map((kf, idx) => (
                      <div key={idx} className="shrink-0 w-16 space-y-0.5">
                        <img
                          src={kf.dataUrl}
                          alt={`Keyframe ${idx + 1}`}
                          className="w-16 h-12 object-cover rounded-md border border-slate-200"
                        />
                        <div className="text-[10px] font-mono text-slate-500 truncate">
                          {kf.timestampSec !== null ? `${kf.timestampSec}s` : `#${idx + 1}`} • Δ{kf.parallaxDelta}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={runGpuBurst}
                disabled={gpuLoading || parseBusy || gpuFiles.length === 0}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-semibold cursor-pointer transition"
              >
                {gpuLoading
                  ? "Running Modal Inference..."
                  : `Dispatch ${parsedPacket ? parsedPacket.keyframes.length : gpuFiles.length} Parsed Keyframe(s) → ${
                      gpuTask === "RECONSTRUCT_3D" ? "MapAnything 3D" : "4K Defect Audit"
                    }`}
              </button>

              {gpuResult && (
                <div
                  className={`rounded-xl p-3.5 border space-y-1.5 ${
                    gpuResult.ok ? "bg-emerald-50/60 border-emerald-200" : "bg-amber-50/70 border-amber-200"
                  }`}
                >
                  {!gpuResult.ok ? (
                    <div className="text-amber-900 text-[11px] space-y-1">
                      <div className="font-semibold font-mono">{gpuResult.code || "DISPATCH NOTICE"}</div>
                      <div>{gpuResult.error}</div>
                    </div>
                  ) : (
                    <div className="space-y-2 text-[11px]">
                      <div className="font-semibold text-emerald-800 font-mono">
                        SUCCESS • {gpuResult.model} ({gpuResult.runtime_sec}s)
                      </div>
                      <PersistencePill p={gpuResult.persistence} />
                      {gpuResult.point_count && (
                        <div className="text-slate-700">
                          Reconstructed <strong>{gpuResult.point_count.toLocaleString()}</strong> metric 3D points from{" "}
                          {gpuResult.frames_processed} frames.
                        </div>
                      )}
                      {gpuResult.ply_b64 && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadBinary(
                              gpuResult.ply_b64!,
                              `quadillar_mapanything_${Date.now()}.ply`,
                              "application/octet-stream"
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] cursor-pointer"
                        >
                          Download Markerless .PLY Point Cloud
                        </button>
                      )}
                      {Array.isArray(gpuResult.detections) && (
                        <div className="space-y-1">
                          <div className="text-slate-600 font-mono">
                            Tiles: {gpuResult.tiles_processed} • Detections: {gpuResult.detections_count}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {gpuResult.detections.slice(0, 8).map((d, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 bg-white border border-amber-200 rounded-md text-[10px] font-medium text-amber-800"
                              >
                                {d.label} ({(d.score * 100).toFixed(0)}%)
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {gpuResult.evidence_sha256 && (
                        <div className="text-[10px] font-mono text-slate-600 truncate">
                          SHA-256: {gpuResult.evidence_sha256}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* PHASE 2: TELEMETRY, LEGAL PROOF & FINANCIAL ESCROW */}
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            Phase 2 • Batching Plant PLC (Modbus TCP), RFC 3161 Legal Timestamping & RazorpayX Escrow
          </h2>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 text-xs">
            {/* BIT 6: Modbus TCP PLC */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Bit 6 • pymodbus TCP</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">Batching Plant PLC & Weighbridge</h3>
                </div>
                {plcBundle && (
                  <span className="px-2.5 py-0.5 text-[10px] font-semibold font-mono rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                    HOLD ₹{plcBundle.total_escrow_hold_inr.toLocaleString("en-IN")}
                  </span>
                )}
              </div>
              {!plcBundle ? (
                <div className="text-slate-600">Run <code className="font-mono">batching_plc_bridge.py</code> to load live Modbus batches.</div>
              ) : (
                <div className="space-y-2.5">
                  {plcBundle.batches.map((b) => (
                    <div
                      key={b.batch_id}
                      className={`rounded-xl p-3 border space-y-1 ${
                        b.gate_decision === "RELEASE_POUR_PERMIT"
                          ? "bg-emerald-50/50 border-emerald-200/80"
                          : "bg-rose-50/50 border-rose-200/80"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold font-mono text-slate-900">
                          {b.batch_id} ({b.target_grade})
                        </span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            b.gate_decision === "RELEASE_POUR_PERMIT" ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {b.gate_decision}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono">
                        Cement: <strong className="text-slate-900">{b.plc_mix_per_m3.cement_kg} kg/m³</strong> • W/C:{" "}
                        <strong className="text-slate-900">{b.plc_mix_per_m3.wc_ratio}</strong>
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono">
                        Challan {b.weighbridge_triangulation.challan_volume_m3} m³ vs Actual{" "}
                        <strong className="text-slate-900">{b.weighbridge_triangulation.actual_volume_m3} m³</strong>
                        {b.weighbridge_triangulation.ghost_shortfall_m3 > 0 && (
                          <span className="text-rose-700 font-semibold">
                            {" "}
                            (-{b.weighbridge_triangulation.ghost_shortfall_m3} m³ ghost)
                          </span>
                        )}
                      </div>
                      {b.violations.length > 0 && (
                        <ul className="list-disc pl-4 text-[10px] text-rose-700 space-y-0.5 pt-1">
                          {b.violations.map((v, i) => (
                            <li key={i}>{v}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* BIT 7: RFC 3161 TSA */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Bit 7 • BSA 2023 Sec. 63</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">RFC 3161 Trusted Timestamping</h3>
                </div>
                <span className="px-2.5 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                  eMudhra-Ready
                </span>
              </div>

              <button
                type="button"
                onClick={runLiveRfc3161Stamp}
                disabled={tsaLoading}
                className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold cursor-pointer transition"
              >
                {tsaLoading ? "Signing with RFC 3161 TSA..." : "Seal Active Hash with Live RFC 3161 TSA"}
              </button>

              {tsaReceipt && (
                <div
                  className={`rounded-xl p-3.5 border space-y-2 text-[11px] ${
                    tsaReceipt.ok ? "bg-emerald-50/50 border-emerald-200" : "bg-rose-50/50 border-rose-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold font-mono text-slate-900">{tsaReceipt.pkiStatusLabel}</span>
                    <span className="text-slate-600 font-medium">{tsaReceipt.tsaProvider}</span>
                  </div>
                  <PersistencePill p={tsaPersist} />
                  <div className="text-slate-600 font-mono">
                    Digest Bound: <strong>{tsaReceipt.digestBoundInToken ? "YES" : "NO"}</strong> • Nonce:{" "}
                    <strong>{tsaReceipt.nonceBoundInToken ? "YES" : "NO"}</strong> • {tsaReceipt.tsrTokenBytes} B
                  </div>
                  <div className="text-[10px] font-mono text-slate-600 truncate">
                    Artifact: {tsaReceipt.artifactSha256Hex}
                  </div>
                  <div className="text-[10px] font-mono text-slate-600 truncate">
                    Token SHA: {tsaReceipt.tsrTokenSha256}
                  </div>
                  {tsaReceipt.ok && tsaReceipt.tsrBase64 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadBinary(
                          tsaReceipt.tsrBase64,
                          `quadillar_bsa63_proof_${Date.now()}.tsr`,
                          "application/timestamp-reply"
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-semibold cursor-pointer"
                    >
                      Download Cryptographic .TSR Proof
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* BIT 8: RazorpayX Fail-Closed Escrow */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Bit 8 • RazorpayX Escrow API</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">Fail-Closed Milestone Disbursement</h3>
                </div>
                <span className="px-2.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200">
                  Idempotent
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => testRazorpayXGate(false)}
                  disabled={escrowLoading}
                  className="flex-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-[11px] cursor-pointer transition"
                >
                  Test Payout (Locked)
                </button>
                <button
                  type="button"
                  onClick={() => testRazorpayXGate(true)}
                  disabled={escrowLoading}
                  className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-[11px] cursor-pointer transition"
                >
                  Test Payout (Cleared)
                </button>
              </div>

              {escrowReceipt && (
                <div
                  className={`rounded-xl p-3.5 border space-y-1.5 text-[11px] ${
                    escrowReceipt.ok ? "bg-emerald-50/50 border-emerald-200" : "bg-rose-50/50 border-rose-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold font-mono text-slate-900">{escrowReceipt.decision}</span>
                    <span className="text-[10px] font-mono text-slate-500">{escrowReceipt.executionMode}</span>
                  </div>
                  <div className="text-slate-700">
                    <strong>{escrowReceipt.milestoneLabel}</strong> •{" "}
                    <span className="font-mono">₹{escrowReceipt.amountInr.toLocaleString("en-IN")}</span>
                  </div>
                  {escrowReceipt.payoutId && (
                    <div className="text-emerald-800 font-mono text-[10px]">
                      Payout: {escrowReceipt.payoutId} • UTR: {escrowReceipt.utr}
                    </div>
                  )}
                  {escrowReceipt.blockingReasons.length > 0 && (
                    <ul className="list-disc pl-4 text-rose-700 text-[10px] space-y-0.5">
                      {escrowReceipt.blockingReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                  <div className="text-[10px] font-mono text-slate-600 truncate">
                    Receipt SHA: {escrowReceipt.auditReceiptSha256}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* PHASE 3: INDIA SUPPLY CHAIN, CURING TELEMETRY & REVIT INTEROP */}
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            Phase 3 • GSTN E-Way + ULIP (VAHAN / FASTag), LoRaWAN ASTM C1074 Maturity & buildingSMART BCF 3.0
          </h2>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 text-xs">
            {/* BIT 9: E-Way + ULIP */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Bit 9 • GSTN + ULIP</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">E-Way Bill, VAHAN & FASTag Audit</h3>
                </div>
                <span className="px-2.5 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                  4-Way Gate
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => runLiveUlipTest(false)}
                  disabled={ulipBusy}
                  className="flex-1 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-50 text-emerald-800 font-semibold text-[11px] cursor-pointer"
                >
                  Live: Valid TMT
                </button>
                <button
                  type="button"
                  onClick={() => runLiveUlipTest(true)}
                  disabled={ulipBusy}
                  className="flex-1 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 text-rose-800 font-semibold text-[11px] cursor-pointer"
                >
                  Live: 380 km/h Fraud
                </button>
              </div>
              <PersistencePill p={ulipPersist} />

              {!phase3Bundle?.ewayAudits?.length ? (
                <div className="text-slate-600">No E-Way/ULIP audits cached yet.</div>
              ) : (
                <div className="space-y-2.5">
                  {phase3Bundle.ewayAudits.map((a) => (
                    <div
                      key={a.grnRef}
                      className={`rounded-xl p-3 border space-y-1 ${
                        a.gateDecision === "RELEASE_GRN_GATE"
                          ? "bg-emerald-50/50 border-emerald-200/80"
                          : "bg-rose-50/50 border-rose-200/80"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold font-mono text-slate-900">
                          {a.grnRef} • {a.vehiclePlateNo}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            a.gateDecision === "RELEASE_GRN_GATE" ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {a.gateDecision === "RELEASE_GRN_GATE" ? "RELEASE" : "FRAUD HOLD"}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono">
                        Net: <strong className="text-slate-900">{a.triangulation.netWeighbridgeKg.toLocaleString("en-IN")} kg</strong> /{" "}
                        {a.triangulation.declaredQtyKg.toLocaleString("en-IN")} kg • FASTag:{" "}
                        <strong className="text-slate-900">{a.triangulation.impliedTransitSpeedKmph ?? "N/A"} km/h</strong>
                      </div>
                      {a.financialImpact.recommendedPaymentHoldInr > 0 && (
                        <div className="text-[11px] text-rose-700 font-semibold font-mono">
                          Hold Payment: ₹{a.financialImpact.recommendedPaymentHoldInr.toLocaleString("en-IN")}
                        </div>
                      )}
                      {a.fraudFlags.length > 0 && (
                        <ul className="list-disc pl-4 text-[10px] text-rose-700 space-y-0.5 pt-1">
                          {a.fraudFlags.slice(0, 3).map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* BIT 10: LoRaWAN Concrete Maturity */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Bit 10 • ChirpStack LoRaWAN</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">ASTM C1074 Maturity & Deshuttering</h3>
                </div>
                <span className="px-2.5 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                  IS 456 Cl. 11
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => runLiveLoraTest(false)}
                  disabled={loraBusy}
                  className="flex-1 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-50 text-emerald-800 font-semibold text-[11px] cursor-pointer"
                >
                  Live: M30 Ready
                </button>
                <button
                  type="button"
                  onClick={() => runLiveLoraTest(true)}
                  disabled={loraBusy}
                  className="flex-1 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 disabled:opacity-50 text-amber-900 font-semibold text-[11px] cursor-pointer"
                >
                  Live: 74.5°C Shock
                </button>
              </div>
              <PersistencePill p={loraPersist} />

              {!phase3Bundle?.maturityAudits?.length ? (
                <div className="text-slate-600">No LoRaWAN maturity streams cached yet.</div>
              ) : (
                <div className="space-y-2.5">
                  {phase3Bundle.maturityAudits.map((m) => (
                    <div
                      key={m.pourId}
                      className={`rounded-xl p-3 border space-y-1 ${
                        m.deshutteringDecision === "APPROVE_DESHUTTERING"
                          ? "bg-emerald-50/50 border-emerald-200/80"
                          : "bg-rose-50/50 border-rose-200/80"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold font-mono text-slate-900">
                          {m.pourId} ({m.concreteGrade})
                        </span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            m.deshutteringDecision === "APPROVE_DESHUTTERING" ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {m.deshutteringDecision}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono">
                        Est: <strong className="text-slate-900">{m.metrics.estimatedStrengthMpa} MPa</strong> (req ≥{" "}
                        {m.metrics.requiredStrippingMpa} MPa) • M: {m.metrics.nurseSaulMaturityDegCHr} °C·hr
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono">
                        Peak Core: <strong className="text-slate-900">{m.metrics.peakCoreTempC}°C</strong> • Max ΔT:{" "}
                        <strong className="text-slate-900">{m.metrics.maxThermalDifferentialC}°C</strong>
                      </div>
                      {m.thermalAlerts.length > 0 && (
                        <ul className="list-disc pl-4 text-[10px] text-amber-800 space-y-0.5 pt-1">
                          {m.thermalAlerts.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* BIT 11: Native Revit BCF 3.0 Export */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-[11px] font-medium text-slate-600">Bit 11 • buildingSMART BCF 3.0</div>
                    <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                      Autodesk Revit / Navisworks Issue Pack
                    </h3>
                  </div>
                  <span className="px-2.5 py-0.5 text-[10px] font-mono font-medium bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                    .bcfzip
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Packages active markerless Scan-vs-BIM NCR breaches into an official buildingSMART{" "}
                  <code className="font-mono text-slate-800">.bcfzip</code> archive containing failing IFC{" "}
                  <code className="font-mono text-slate-800">GlobalId</code> red highlighting, 3D perspective camera coordinates, and the embedded deviation heatmap snapshot.
                </p>
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-[11px] text-slate-600 space-y-1.5">
                  <div>• Imports directly into <strong>Autodesk Revit</strong> (BIMcollab / BCFier), <strong>Navisworks</strong>, and <strong>BlenderBIM</strong>.</div>
                  <div>• Replaces WhatsApp screenshots with camera-locked structural punch lists.</div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <a
                  href="/api/quality/bcf-export"
                  download
                  className="w-full text-center px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition"
                >
                  Download Revit-Ready .bcfzip Package
                </a>
                <Link
                  href="/quality/scan-vs-bim"
                  className="w-full text-center px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/70 border border-slate-200 text-slate-700 font-medium text-xs transition"
                >
                  Inspect 3D Deviation Heatmap & Viewpoints →
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
