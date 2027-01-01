"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useActiveProject } from "@/context/ProjectContext";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import {
  loadFieldRegister,
  subscribeFieldRegister,
  syncDeleteFieldRecord,
  syncUpsertFieldRecord,
} from "@/lib/v2/fieldLogClient";
import { SANDBOX_NCR_RECORDS } from "@/lib/sandbox/referenceProject";
import {
  DetailRow,
  PageShell,
  SlideOverForm,
  SplitRegister,
  StatStrip,
  StatusDot,
  ToastNotice,
  inputClass,
  labelClass,
  type Tone,
} from "@/components/ui/primitives";
import { Download, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { downloadBcf3Package, extractIfcGlobalIds } from "@/lib/v2/bcfExportClient";
import type { BcfTopicInput } from "@/lib/v2/bcf3Engine";
import { VoiceToNcrCaptureBar } from "@/components/quality/VoiceToNcrCaptureBar";

type NcrSeverity = "MINOR" | "MAJOR" | "CRITICAL";
type NcrStatus = "OPEN" | "REMEDIATED" | "VERIFIED_CLOSED";

interface SiteNcrRecord {
  id: string;
  ncrNo: string;
  zoneOrElement: string;
  severity: NcrSeverity;
  status: NcrStatus;
  summary: string;
  contractorRep: string;
  withholdingInr: number;
  upvKmPerSec: number | null;
  createdAt: string;
  sha256: string | null;
}

const fmtInr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

async function sha256Hex(payload: string): Promise<string> {
  const buf = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function gradeUpv(v: number | null): { label: string; tone: Tone } | null {
  if (v === null || !Number.isFinite(v) || v <= 0) return null;
  if (v >= 4.5) return { label: "Excellent (IS 13311)", tone: "good" };
  if (v >= 3.5) return { label: "Good (IS 13311)", tone: "good" };
  if (v >= 3.0) return { label: "Medium (IS 13311)", tone: "warn" };
  return { label: "Doubtful — Core Test Required", tone: "danger" };
}

function statusTone(s: NcrStatus): Tone {
  if (s === "VERIFIED_CLOSED") return "good";
  if (s === "REMEDIATED") return "warn";
  return "danger";
}

function statusLabel(s: NcrStatus): string {
  if (s === "VERIFIED_CLOSED") return "Verified Closed";
  if (s === "REMEDIATED") return "Remediated";
  return "Open Hold";
}

export default function NcrRegisterClientView() {
  const { activeProject } = useActiveProject();
  const projectId = activeProject?.projectId || "";
  const projectName = activeProject?.name || "Active Project";

  const [records, setRecords] = useState<SiteNcrRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | NcrStatus>("ALL");
  const [showForm, setShowForm] = useState(false);
  const [deepLinkBanner, setDeepLinkBanner] = useState<string | null>(null);
  const [sealing, setSealing] = useState(false);
  const [exportingBcf, setExportingBcf] = useState(false);
  const { publishScreenContext } = useQuadmaxDrawer();

  useEffect(() => {
    const openRecords = records.filter((r) => r.status === "OPEN");
    const totalLien = openRecords.reduce((acc, r) => acc + (Number(r.withholdingInr) || 0), 0);
    const selected = records.find((r) => r.id === selectedId) || null;
    publishScreenContext({
      moduleLabel: "NCR Quality Liens",
      entityId: selected ? selected.ncrNo : projectId || undefined,
      summary: selected
        ? `Inspecting ${selected.ncrNo} (${selected.severity}, ${selected.status}) on ${selected.zoneOrElement} — Withholding ${fmtInr(selected.withholdingInr)}.`
        : `${openRecords.length} open NCR holds out of ${records.length} total (${fmtInr(totalLien)} withheld).`,
      signals: [
        `Open NCRs: ${openRecords.length}`,
        `Withheld: ${fmtInr(totalLien)}`,
        ...(selected ? [`Selected: ${selected.ncrNo}`] : []),
      ],
    });
    return () => publishScreenContext(null);
  }, [records, selectedId, projectId, publishScreenContext]);
  const [liveSynced, setLiveSynced] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: Tone } | null>(null);

  const [zoneOrElement, setZoneOrElement] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const gid = params.get("globalId")?.trim();
    const elem = params.get("element")?.trim();
    if (gid || elem) {
      const label = [elem, gid ? `[IFC:${gid}]` : ""].filter(Boolean).join(" ");
      setZoneOrElement(label);
      setShowForm(true);
      setDeepLinkBanner(`Linked from 3D BIM / QOS: ${label}`);
    }
  }, []);
  const [severity, setSeverity] = useState<NcrSeverity>("MAJOR");
  const [summary, setSummary] = useState("");
  const [contractorRep, setContractorRep] = useState("");
  const [withholdingInr, setWithholdingInr] = useState("0");
  const [upvInput, setUpvInput] = useState("");

  useEffect(() => {
    let active = true;
    void loadFieldRegister<SiteNcrRecord>("NCR", projectId, SANDBOX_NCR_RECORDS).then((res) => {
      if (!active) return;
      setRecords(res.records);
      setSelectedId(res.records[0]?.id ?? null);
      setLiveSynced(res.source === "SUPABASE_CLOUD");
    });
    const unsubscribe = subscribeFieldRegister<SiteNcrRecord>("NCR", projectId, (nextRecords) => {
      if (!active) return;
      setRecords(nextRecords);
      setSelectedId((prev) => (prev && nextRecords.some((r) => r.id === prev) ? prev : nextRecords[0]?.id ?? null));
      setLiveSynced(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: SiteNcrRecord, next: SiteNcrRecord[]) => {
    setRecords(next);
    const res = await syncUpsertFieldRecord("NCR", projectId, item, next);
    if (!res.ok && res.error) {
      setToast({ msg: res.error, tone: "danger" });
    } else if (res.escrowSynced) {
      setToast({
        msg:
          res.escrowGateStatus === "LOCKED"
            ? `${item.ncrNo} saved — escrow hold locked`
            : `${item.ncrNo} updated — escrow hold released`,
        tone: res.escrowGateStatus === "LOCKED" ? "warn" : "good",
      });
    } else if (!isSandboxMode()) {
      setToast({ msg: `${item.ncrNo} synced to Supabase`, tone: "good" });
    } else {
      setToast({ msg: `${item.ncrNo} saved in sandbox`, tone: "neutral" });
    }
  };

  const persistDelete = async (id: string, next: SiteNcrRecord[]) => {
    setRecords(next);
    const res = await syncDeleteFieldRecord("NCR", projectId, id, next);
    if (!res.ok && res.error) {
      setToast({ msg: res.error, tone: "danger" });
    } else {
      setToast({ msg: "NCR removed and any escrow lien cleared", tone: "neutral" });
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.ncrNo.toLowerCase().includes(q) ||
        r.zoneOrElement.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.contractorRep.toLowerCase().includes(q)
      );
    });
  }, [records, search, statusFilter]);

  const selected = useMemo(
    () => filtered.find((r) => r.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const openCount = records.filter((r) => r.status === "OPEN").length;
  const activeWithholding = records
    .filter((r) => r.status === "OPEN")
    .reduce((sum, r) => sum + (Number(r.withholdingInr) || 0), 0);
  const sealedCount = records.filter((r) => Boolean(r.sha256)).length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneOrElement.trim() || !summary.trim()) return;
    const nextNum = records.length + 1;
    const ncrNo = `NCR-${new Date().getFullYear()}-${String(nextNum).padStart(3, "0")}`;
    const upvParsed = upvInput.trim() ? Number(upvInput) : null;
    const item: SiteNcrRecord = {
      id: `ncr_${Date.now().toString(36)}`,
      ncrNo,
      zoneOrElement: zoneOrElement.trim(),
      severity,
      status: "OPEN",
      summary: summary.trim(),
      contractorRep: contractorRep.trim() || "Assigned Contractor",
      withholdingInr: Math.max(0, Number(withholdingInr) || 0),
      upvKmPerSec: upvParsed && Number.isFinite(upvParsed) ? upvParsed : null,
      createdAt: new Date().toISOString(),
      sha256: null,
    };
    const next = [item, ...records];
    setSelectedId(item.id);
    setZoneOrElement("");
    setSummary("");
    setContractorRep("");
    setWithholdingInr("0");
    setUpvInput("");
    setShowForm(false);
    void persistUpsert(item, next);
  };

  const updateStatus = (id: string, status: NcrStatus) => {
    const target = records.find((r) => r.id === id);
    if (!target) return;
    const updated: SiteNcrRecord = { ...target, status };
    void persistUpsert(
      updated,
      records.map((r) => (r.id === id ? updated : r))
    );
  };

  const removeRecord = (id: string) => {
    const next = records.filter((r) => r.id !== id);
    setSelectedId(next[0]?.id ?? null);
    void persistDelete(id, next);
  };

  const handleSeal = async () => {
    if (!selected || sealing) return;
    setSealing(true);
    try {
      const hash = await sha256Hex(
        JSON.stringify({
          projectId,
          ncrNo: selected.ncrNo,
          zoneOrElement: selected.zoneOrElement,
          status: selected.status,
          withholdingInr: selected.withholdingInr,
          summary: selected.summary,
          createdAt: selected.createdAt,
        })
      );
      const sealed: SiteNcrRecord = { ...selected, sha256: hash };
      await persistUpsert(
        sealed,
        records.map((r) => (r.id === selected.id ? sealed : r))
      );
    } finally {
      setSealing(false);
    }
  };

  const handleExportBcf = async () => {
    const sourceList = filtered.filter((r) => r.status === "OPEN");
    const targetRecords = (sourceList.length > 0 ? sourceList : filtered).slice(0, 100);
    if (targetRecords.length === 0 || exportingBcf) return;
    setExportingBcf(true);
    try {
      const topics: BcfTopicInput[] = targetRecords.map((r) => ({
        title: `${r.ncrNo}: ${r.zoneOrElement}`,
        description: `${r.summary} | Contractor: ${r.contractorRep} | Withholding: ${fmtInr(r.withholdingInr)}${r.sha256 ? ` | SHA-256: ${r.sha256}` : ""}`,
        topicType: "Error",
        topicStatus:
          r.status === "VERIFIED_CLOSED"
            ? "Closed"
            : r.status === "REMEDIATED"
              ? "Resolved"
              : "Open",
        priority:
          r.severity === "CRITICAL"
            ? "Critical"
            : r.severity === "MAJOR"
              ? "High"
              : "Normal",
        assignedTo: r.contractorRep,
        labels: ["NCR", r.severity, r.status],
        ifcGlobalIds: extractIfcGlobalIds(`${r.zoneOrElement} ${r.summary}`),
        highlightHex: r.severity === "CRITICAL" ? "EF4444" : "F59E0B",
      }));
      const res = await downloadBcf3Package(topics);
      if (res.ok) {
        setToast({
          msg: `Exported ${res.topicCount} NCR${res.topicCount === 1 ? "" : "s"} to ${res.fileName} (BCF ${res.bcfVersion}${res.sha256 ? ` · SHA ${res.sha256.slice(0, 10)}` : ""})`,
          tone: "good",
        });
      } else {
        setToast({ msg: res.error, tone: "danger" });
      }
    } finally {
      setExportingBcf(false);
    }
  };

    const upvGrade = selected ? gradeUpv(selected.upvKmPerSec) : null;

  return (
    <PageShell
      showFieldTabs
      title="NCR Quality Holds"
      subtitle={`${projectName}${projectId ? ` · ${projectId}` : ""}`}
      status={
        liveSynced ? (
          <StatusDot label="Live sync · Escrow wired" tone="good" />
        ) : isSandboxMode() ? (
          <StatusDot label="Sandbox local" tone="warn" />
        ) : undefined
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingBcf || filtered.length === 0}
            onClick={() => void handleExportBcf()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-45 px-3 py-2 text-xs font-medium text-zinc-100 transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {exportingBcf ? "Exporting…" : "Export .BCFZIP"}
          </button>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New NCR
          </button>
        </div>
      }
    >
      <StatStrip
        items={[
          { label: "Total NCRs", value: String(records.length), hint: "Logged in register" },
          {
            label: "Open holds",
            value: String(openCount),
            tone: openCount > 0 ? "danger" : "good",
            hint: openCount > 0 ? "Blocking RA certification" : "All clear",
          },
          {
            label: "Active withholding",
            value: fmtInr(activeWithholding),
            tone: activeWithholding > 0 ? "warn" : "neutral",
            hint: "Auto-synced to ledger",
          },
          { label: "SHA-256 sealed", value: `${sealedCount}/${records.length}`, hint: "BSA Sec. 63 ready" },
        ]}
      />

      <div className="mb-4">
        <VoiceToNcrCaptureBar
          onApplyDraft={(draft) => {
            setZoneOrElement(draft.zoneOrElement);
            setSeverity(draft.severity);
            setSummary(draft.summary);
            setWithholdingInr(String(draft.recommendedWithholdingInr));
            setShowForm(true);
            setToast({
              msg: `Voice note grounded (${draft.severity}) — review & save NCR`,
              tone: draft.severity === "CRITICAL" ? "warn" : "good",
            });
          }}
        />
      </div>

      <SplitRegister
        count={filtered.length}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search NCR no., zone, contractor…"
        filterBar={
          <div className="flex items-center gap-1 flex-wrap">
            {(["ALL", "OPEN", "REMEDIATED", "VERIFIED_CLOSED"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2 py-1 text-[11px] transition cursor-pointer ${
                  statusFilter === st
                    ? "bg-zinc-800 text-zinc-100 font-medium"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                {st === "ALL" ? "All" : statusLabel(st)}
              </button>
            ))}
          </div>
        }
        emptyState={
          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-300">No NCR records</p>
            <p className="text-xs text-zinc-500">Issue a non-conformance report to log defects and enforce commercial withholding.</p>
          </div>
        }
        list={filtered.map((rec) => {
          const active = selected?.id === rec.id;
          return (
            <button
              key={rec.id}
              type="button"
              onClick={() => setSelectedId(rec.id)}
              className={`w-full text-left px-4 py-3.5 transition cursor-pointer ${
                active ? "bg-zinc-900/90" : "hover:bg-zinc-900/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-zinc-100">{rec.ncrNo}</span>
                <StatusDot label={statusLabel(rec.status)} tone={statusTone(rec.status)} />
              </div>
              <div className="mt-1 text-xs font-medium text-zinc-200 truncate">{rec.zoneOrElement}</div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="truncate">{rec.summary}</span>
                {rec.withholdingInr > 0 && (
                  <span className="font-mono text-amber-300 shrink-0">{fmtInr(rec.withholdingInr)}</span>
                )}
              </div>
            </button>
          );
        })}
        detail={
          selected ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-800/80">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold text-zinc-100">{selected.ncrNo}</span>
                    <StatusDot label={statusLabel(selected.status)} tone={statusTone(selected.status)} />
                  </div>
                  <h2 className="text-base font-semibold text-zinc-100">{selected.zoneOrElement}</h2>
                  <p className="text-xs text-zinc-400 leading-relaxed">{selected.summary}</p>
                </div>

                <button
                  type="button"
                  onClick={() => removeRecord(selected.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-red-500/40 hover:text-red-300 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>

              <div>
                <DetailRow label="Severity" value={selected.severity} mono />
                <DetailRow label="Contractor Representative" value={selected.contractorRep} />
                <DetailRow label="Commercial Withholding" value={fmtInr(selected.withholdingInr)} mono />
                <DetailRow
                  label="UPV Reading"
                  value={
                    selected.upvKmPerSec !== null && upvGrade ? (
                      <span className="inline-flex items-center gap-2">
                        <span>{selected.upvKmPerSec.toFixed(2)} km/s</span>
                        <StatusDot label={upvGrade.label} tone={upvGrade.tone} />
                      </span>
                    ) : (
                      "Not recorded"
                    )
                  }
                  mono
                />
                <DetailRow
                  label="Logged"
                  value={new Date(selected.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                />
                <DetailRow
                  label="SHA-256 Evidence Hash"
                  value={selected.sha256 ? `${selected.sha256.slice(0, 24)}…` : "Unsealed"}
                  mono
                />
              </div>

              <div className="pt-4 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(["OPEN", "REMEDIATED", "VERIFIED_CLOSED"] as NcrStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateStatus(selected.id, st)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        selected.status === st
                          ? "bg-zinc-100 text-zinc-950"
                          : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                      }`}
                    >
                      {statusLabel(st)}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={sealing}
                  onClick={() => void handleSeal()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 transition cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  {selected.sha256 ? "Re-seal SHA-256" : "Seal SHA-256"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
              Select an NCR from the register to inspect or update its hold status.
            </div>
          )
        }
      />

      <SlideOverForm
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Issue Non-Conformance Report"
        subtitle="Open NCRs with withholding automatically lock RA Bill escrow."
        onSubmit={handleCreate}
        submitLabel="Issue NCR"
      >
        <div>
          <label className={labelClass}>Zone or Structural Element</label>
          <input
            required
            className={inputClass}
            placeholder="e.g. Tower A · Grid B-4 Shear Wall"
            value={zoneOrElement}
            onChange={(e) => setZoneOrElement(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Severity</label>
            <select
              className={inputClass}
              value={severity}
              onChange={(e) => setSeverity(e.target.value as NcrSeverity)}
            >
              <option value="MINOR">Minor</option>
              <option value="MAJOR">Major</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Withholding (INR)</label>
            <input
              type="number"
              min="0"
              className={inputClass}
              value={withholdingInr}
              onChange={(e) => setWithholdingInr(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>Defect Summary</label>
          <textarea
            required
            rows={3}
            className={inputClass}
            placeholder="Describe honeycombing, cover deficiency, or cube failure…"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Contractor Rep</label>
            <input
              className={inputClass}
              placeholder="Site engineer name"
              value={contractorRep}
              onChange={(e) => setContractorRep(e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>UPV Velocity (km/s)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className={inputClass}
              placeholder="Optional, e.g. 3.45"
              value={upvInput}
              onChange={(e) => setUpvInput(e.target.value)}
            />
          </div>
        </div>
      </SlideOverForm>

      <ToastNotice
        message={toast?.msg || null}
        tone={toast?.tone || "neutral"}
        onDismiss={() => setToast(null)}
      />
    </PageShell>
  );
}
