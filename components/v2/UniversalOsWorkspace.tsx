"use client";

import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { WorkspaceControls } from "@/components/brand/WorkspaceControls";
import { QuadmaxQuickLauncher } from "@/components/quadmax/QuadmaxQuickLauncher";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Eye,
  FileBadge2,
  FileCheck2,
  HardHat,
  Home,
  IndianRupee,
  Layers,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Mic,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  WifiOff,
  Wrench,
  X,
} from "lucide-react";
import VisualProofLightbox, { FaultPin, MediaAssetItem } from "@/components/v2/VisualProofLightbox";
import InspectionCertificateModal from "@/components/v2/InspectionCertificateModal";
import { STAKEHOLDER_DESIGNATIONS, STAKEHOLDER_GROUPS } from "@/lib/v2/stakeholderRegistry";
import { useAdaptiveViewport } from "@/lib/v2/useAdaptiveViewport";
import { PLATFORM_METRICS, PLATFORM_VERSION, RECENT_CORE_RAILS } from "@/lib/v2/platformManifest";

type ScaleTier = "HOME_VILLA" | "COMMERCIAL_MIDRISE" | "MEGA_EPC";
type Role =
  | "HOMEOWNER"
  | "ARCHITECT"
  | "SEOR"
  | "MEP_ENGINEER"
  | "QS_FINANCE"
  | "CONTRACTOR"
  | "SUPERVISOR";

interface MemberRow {
  actor_id: string;
  display_name: string;
  role: Role;
  designation_label?: string | null;
  license_ref: string | null;
}

interface DrawingRevision {
  id: number;
  drawing_code: string;
  discipline: "ARCHITECTURAL" | "STRUCTURAL" | "MEP";
  revision_no: number;
  file_sha256: string;
  status: "ACTIVE_GFC" | "SUPERSEDED";
}

interface DualLensGate {
  gateId: string;
  stageOrder: number;
  stageName: string;
  media: MediaAssetItem[];
  laymanView: {
    trafficLight: "GREEN" | "AMBER" | "RED";
    headline: string;
    plainExplanation: string;
    moneyProtectedInr: number;
    moneySafeInEscrow: boolean;
    statusMessage: string;
    whatYouNeedToDo: string;
  };
  proView: {
    gateType: string;
    status: "PENDING_SUBMISSION" | "IN_REVIEW" | "REJECTED_REMEDIATION" | "APPROVED";
    requiredApproverRoles: string[];
    approvedByRoles: string[];
    approvedByActors?: Array<{ actorId: string; role: string; signedAtUtc: string }>;
    missingRoles: string[];
    lifeSafetyLocked: boolean;
    requiresDrawingCode: string | null;
    activeDrawingSha256: string | null;
    submissionActorId: string | null;
    submissionSha256: string | null;
    remediationCount: number;
    rejectionReason: string | null;
  };
}

interface WorkspaceState {
  authenticated: boolean;
  project: {
    project_id: string;
    project_name: string;
    scale_tier: ScaleTier;
    contract_value_inr: number;
  } | null;
  viewer?: {
    actorId: string;
    displayName: string;
    role: Role;
    licenseRef: string | null;
    lens: "LAYMAN_TRAFFIC_LIGHT" | "PRO_TECHNICAL" | "MOBILE_ACTION_QUEUE";
  };
  laymanSummary?: {
    overallTrafficLight: "GREEN" | "AMBER" | "RED";
    moneySafeInEscrowInr: number;
    stagesCleared: string;
    plcOrHardwareRequired: boolean;
  };
  members?: MemberRow[];
  activeDrawings?: DrawingRevision[];
  xrayVault?: MediaAssetItem[];
  gates?: DualLensGate[];
}

const ROLE_META: Record<
  Role,
  { label: string; outlook: string; helper: string; deepLink: { label: string; href: string } }
> = {
  HOMEOWNER: {
    label: "Owner / Client",
    outlook: "Calm Safety Shield",
    helper: "Plain-English safety status, escrow protection & permanent Wall X-Ray Vault. Life-safety sign-offs stay locked to engineers.",
    deepLink: { label: "Evidence Vault", href: "/closeout/audit-vault" },
  },
  ARCHITECT: {
    label: "Principal Architect",
    outlook: "Design & GFC Control",
    helper: "Freeze official blueprints, drop visual fault pins, verify finishes, and audit scope variations.",
    deepLink: { label: "3D Spatial Twin", href: "/site/digital-twin" },
  },
  SEOR: {
    label: "Structural Engineer (SEOR)",
    outlook: "Structural Sign-Off Queue",
    helper: "Freeze structural GFC drawings, run 4K AI pre-checks with fault pin-drop, and control escrow locks.",
    deepLink: { label: "Maturity & NDT", href: "/engineering/concrete-maturity" },
  },
  MEP_ENGINEER: {
    label: "MEP Engineer",
    outlook: "Concealed Systems Lock",
    helper: "Verify hydro-pressure & waterproofing photos before plaster/tile closes—auto-archiving into the Owner's Wall X-Ray Vault.",
    deepLink: { label: "Governance Hub", href: "/quality/governance-hub" },
  },
  QS_FINANCE: {
    label: "QS / Finance",
    outlook: "Commercial & Escrow Ledger",
    helper: "Allocate stage escrow budgets, verify change-order rates, and track verified payouts.",
    deepLink: { label: "RA Bills & EVM", href: "/finance/ra-bills" },
  },
  CONTRACTOR: {
    label: "Contractor",
    outlook: "Escrow Unlock Queue",
    helper: "Upload real site photos against active frozen blueprints, inspect pinned defects, and unlock verified escrow.",
    deepLink: { label: "Scan-vs-BIM", href: "/quality/scan-vs-bim" },
  },
  SUPERVISOR: {
    label: "Site Supervisor",
    outlook: "Field Capture Mode",
    helper: "Zero-distraction field camera mode: tag the room/zone, record voice notes, and upload timestamped site photos.",
    deepLink: { label: "Voice-to-BIM", href: "/voice" },
  },
};

function formatInr(val: number): string {
  return `₹${Math.round(val || 0).toLocaleString("en-IN")}`;
}

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 44);
}

function roleIcon(role: Role) {
  switch (role) {
    case "HOMEOWNER":
      return <Home className="w-3.5 h-3.5" />;
    case "ARCHITECT":
      return <Compass className="w-3.5 h-3.5" />;
    case "SEOR":
      return <ShieldCheck className="w-3.5 h-3.5" />;
    case "MEP_ENGINEER":
      return <Wrench className="w-3.5 h-3.5" />;
    case "QS_FINANCE":
      return <IndianRupee className="w-3.5 h-3.5" />;
    case "CONTRACTOR":
      return <HardHat className="w-3.5 h-3.5" />;
    case "SUPERVISOR":
      return <Camera className="w-3.5 h-3.5" />;
  }
}

export default function LiveViewV2OperatingSystemPage() {
  const router = useRouter();
  const vp = useAdaptiveViewport();

  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"GATES" | "XRAY_VAULT">("GATES");

  // Adaptive UI Drawers & Glance Mode
  const [expandMicroMode, setExpandMicroMode] = useState<boolean>(false);
  const [showMobileMenu, setShowMobileMenu] = useState<boolean>(false);
  const [showTeamPanel, setShowTeamPanel] = useState<boolean>(false);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [showLegalSeal, setShowLegalSeal] = useState<boolean>(false);
  const [showRailsPanel, setShowRailsPanel] = useState<boolean>(false);
  const [railsStatus, setRailsStatus] = useState<Array<{ id: string; label: string; status: string; detail: string }>>([]);
  const [lightboxAsset, setLightboxAsset] = useState<MediaAssetItem | null>(null);
  const [certGate, setCertGate] = useState<DualLensGate | null>(null);
  const [showFloorModal, setShowFloorModal] = useState<boolean>(false);
  const [newFloorLabel, setNewFloorLabel] = useState<string>("");
  const [newFloorBudget, setNewFloorBudget] = useState<string>("");

  // Offline Basement Photo Queue
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [offlineQueue, setOfflineQueue] = useState<
    Array<{ id: string; gateId: string; assetKind: string; roomOrZone: string; fileName: string; mimeType: string; dataUrl: string }>
  >([]);

  const [inviteLinksByActor, setInviteLinksByActor] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ kind: "ok" | "blocked" | "error"; title: string; detail: string } | null>(null);

  // Team Registration Form (29-Designation Registry)
  const [memberName, setMemberName] = useState<string>("");
  const [memberDesignation, setMemberDesignation] = useState<string>("SEOR");
  const [memberLicense, setMemberLicense] = useState<string>("");

  // Real File Upload, Voice & Review State
  const [drawingCode, setDrawingCode] = useState<string>("STR-S1");
  const [drawingDiscipline, setDrawingDiscipline] = useState<"STRUCTURAL" | "ARCHITECTURAL" | "MEP">("STRUCTURAL");
  const [uploadedBlueprintSha, setUploadedBlueprintSha] = useState<string>("");
  const [uploadedBlueprintName, setUploadedBlueprintName] = useState<string>("");

  const [roomByGate, setRoomByGate] = useState<Record<string, string>>({});
  const [proofNotesByGate, setProofNotesByGate] = useState<Record<string, string>>({});
  const [recordingGateId, setRecordingGateId] = useState<string | null>(null);
  const [transcribingGateId, setTranscribingGateId] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [rejectRemarksByGate, setRejectRemarksByGate] = useState<Record<string, string>>({});
  const [budgetDraftByGate, setBudgetDraftByGate] = useState<Record<string, string>>({});

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v2/governance", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as WorkspaceState;
        if (!data.authenticated && !new URLSearchParams(window.location.search).get("invite")) {
          router.replace("/projects");
          return;
        }
        setWorkspace(data);
      } else {
        router.replace("/projects");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  const claimInviteToken = useCallback(
    async (rawToken: string) => {
      const cleaned = rawToken.includes("invite=")
        ? new URL(rawToken, window.location.origin).searchParams.get("invite") || rawToken
        : rawToken.trim();
      if (!cleaned) return;
      setBusyAction("CLAIM_INVITE");
      setToast(null);
      try {
        const res = await fetch("/api/v2/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "CLAIM_INVITE", token: cleaned }),
        });
        const json = await res.json();
        if (res.ok) {
          window.history.replaceState({}, "", "/");
          setToast({
            kind: "ok",
            title: `Signed In as ${json.session.displayName}`,
            detail: `Role-locked session active (${ROLE_META[json.session.role as Role]?.label || json.session.role}).`,
          });
          await loadWorkspace();
        } else {
          setToast({ kind: "blocked", title: "Invite Not Accepted", detail: json.error || "Invalid or expired invite link." });
          await loadWorkspace();
        }
      } finally {
        setBusyAction(null);
      }
    },
    [loadWorkspace]
  );

  const syncOfflineQueue = useCallback(async () => {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem("qdl_v2_offline_queue") : null;
    if (!raw) return;
    let items: Array<{ id: string; gateId: string; assetKind: string; roomOrZone: string; fileName: string; mimeType: string; dataUrl: string }> = [];
    try {
      items = JSON.parse(raw);
    } catch {
      return;
    }
    if (!Array.isArray(items) || items.length === 0) return;

    const remaining = [];
    let synced = 0;
    for (const item of items) {
      try {
        const blob = await (await fetch(item.dataUrl)).blob();
        const file = new File([blob], item.fileName, { type: item.mimeType });
        const form = new FormData();
        form.append("file", file);
        form.append("gateId", item.gateId);
        form.append("assetKind", item.assetKind);
        form.append("roomOrZone", item.roomOrZone);
        const res = await fetch("/api/v2/media", { method: "POST", body: form });
        if (res.ok) synced += 1;
        else remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    window.localStorage.setItem("qdl_v2_offline_queue", JSON.stringify(remaining));
    setOfflineQueue(remaining);
    if (synced > 0) {
      setToast({
        kind: "ok",
        title: `Synced ${synced} Offline Site Photo(s)`,
        detail: "Queued field photos have been hashed and stored privately in Supabase.",
      });
      await loadWorkspace();
    }
  }, [loadWorkspace]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!navigator.onLine);
    try {
      const saved = JSON.parse(window.localStorage.getItem("qdl_v2_offline_queue") || "[]");
      if (Array.isArray(saved)) setOfflineQueue(saved);
    } catch {}
    const onOnline = () => {
      setIsOffline(false);
      void syncOfflineQueue();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [syncOfflineQueue]);

  useEffect(() => {
    fetch("/api/v2/readiness", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.rails)) setRailsStatus(d.rails);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get("invite");
    if (invite) {
      void claimInviteToken(invite);
    } else {
      void loadWorkspace();
    }
  }, [claimInviteToken, loadWorkspace]);

  const handleLeaveProject = async () => {
    setBusyAction("LEAVE");
    await fetch("/api/v2/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "LEAVE_PROJECT" }),
    });
    router.push("/projects");
  };

  const handleLogout = async () => {
    setBusyAction("LOGOUT");
    try {
      await fetch("/api/v2/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "LOGOUT" }),
      });
      router.replace("/login");
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    const newActorId = `usr_${slugify(memberName).replace(/-/g, "_")}_${Date.now().toString(36).slice(-3)}`;
    setBusyAction("ADD_MEMBER");
    setToast(null);
    try {
      const res = await fetch("/api/v2/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADD_MEMBER",
          newActorId,
          displayName: memberName.trim(),
          designationCode: memberDesignation,
          licenseRef: memberLicense.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        const fullUrl = `${window.location.origin}${json.invitePath}`;
        setInviteLinksByActor((prev) => ({ ...prev, [json.addedMember.actorId]: fullUrl }));
        setMemberName("");
        setMemberLicense("");
        setToast({
          kind: "ok",
          title: `${json.addedMember.displayName} Added`,
          detail: "1-tap role invite link minted. Share it directly on WhatsApp.",
        });
        await loadWorkspace();
      } else {
        setToast({ kind: "blocked", title: "Authority Required", detail: json.error || "Could not add collaborator." });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const mintInviteForExisting = async (targetActorId: string) => {
    setBusyAction(`INVITE_${targetActorId}`);
    try {
      const res = await fetch("/api/v2/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CREATE_INVITE", targetActorId }),
      });
      const json = await res.json();
      if (res.ok) {
        const fullUrl = `${window.location.origin}${json.invitePath}`;
        setInviteLinksByActor((prev) => ({ ...prev, [targetActorId]: fullUrl }));
        await navigator.clipboard?.writeText(fullUrl).catch(() => {});
        setToast({
          kind: "ok",
          title: `Invite Link Ready for ${json.displayName}`,
          detail: "Copied to clipboard — or tap Share on WhatsApp below.",
        });
      } else {
        setToast({ kind: "blocked", title: "Invite Blocked", detail: json.error || "Cannot mint invite." });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const uploadMediaFile = async (
    gateId: string,
    file: File,
    assetKind: "SITE_PHOTO" | "GFC_BLUEPRINT" | "REMEDIATION_PHOTO" | "XRAY_CONCEALED_MEP",
    roomOrZone: string
  ) => {
    setBusyAction(`UPLOAD_${gateId}`);
    setToast(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("gateId", gateId);
      form.append("assetKind", assetKind);
      form.append("roomOrZone", roomOrZone || "General Site");

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        throw new Error("OFFLINE_DEVICE");
      }
      const res = await fetch("/api/v2/media", { method: "POST", body: form });
      const json = await res.json();
      if (res.ok) {
        if (assetKind === "GFC_BLUEPRINT") {
          setUploadedBlueprintSha(json.asset.sha256_hex);
          setUploadedBlueprintName(json.asset.file_name);
        }
        setToast({
          kind: "ok",
          title: "Evidence Stored & Hashed",
          detail: `${json.asset.file_name} saved privately • Server SHA-256 ${json.asset.sha256_hex.slice(0, 14)}…`,
        });
        await loadWorkspace();
      } else {
        setToast({ kind: "blocked", title: "Upload Rejected", detail: json.error || "Failed to store file." });
      }
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        const entry = {
          id: `off_${Date.now()}`,
          gateId,
          assetKind,
          roomOrZone: roomOrZone || "General Site",
          fileName: file.name,
          mimeType: file.type,
          dataUrl: String(reader.result || ""),
        };
        const next = [...offlineQueue, entry];
        setOfflineQueue(next);
        try {
          window.localStorage.setItem("qdl_v2_offline_queue", JSON.stringify(next));
        } catch {}
        setToast({
          kind: "ok",
          title: "Saved to Offline Field Queue",
          detail: `No signal — '${file.name}' is safely cached and will auto-sync when online.`,
        });
      };
      reader.readAsDataURL(file);
    } finally {
      setBusyAction(null);
    }
  };

  const toggleVoiceNote = async (gateId: string, gateTitle: string) => {
    if (recordingGateId === gateId && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingGateId(null);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setToast({ kind: "error", title: "Microphone Unavailable", detail: "Allow microphone access or type notes directly." });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 100) return;
        setTranscribingGateId(gateId);
        try {
          const form = new FormData();
          form.append("audio", blob, "field-note.webm");
          form.append("gateTitle", gateTitle);
          const res = await fetch("/api/v2/voice", { method: "POST", body: form });
          const json = await res.json();
          if (res.ok && json.transcript) {
            setProofNotesByGate((prev) => ({
              ...prev,
              [gateId]: prev[gateId] ? `${prev[gateId]} ${json.transcript}` : json.transcript,
            }));
            setToast({
              kind: "ok",
              title: `Voice Note Transcribed (${json.engine})`,
              detail: json.transcript,
            });
          } else {
            setToast({ kind: "blocked", title: "Voice Rail Standby", detail: json.error || "Could not transcribe audio." });
          }
        } finally {
          setTranscribingGateId(null);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingGateId(gateId);
    } catch {
      setToast({ kind: "error", title: "Mic Permission Denied", detail: "Enable microphone permission in browser settings." });
    }
  };

  const runAction = async (label: string, payload: Record<string, unknown>) => {
    setBusyAction(label);
    setToast(null);
    try {
      const res = await fetch("/api/v2/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok) {
        if (json.deletedProjectId) {
          router.replace("/projects");
          return;
        }
        setToast({
          kind: "ok",
          title: label,
          detail:
            json.payoutRef
              ? `Escrow released ${formatInr(json.amountInr)} • Ref ${json.payoutRef}`
              : json.lienCleared
              ? "Gate approved & Supabase escrow lien cleared automatically."
              : json.ncrId
              ? `Hold active • Escrow locked (${formatInr(json.escrowLockedInr)}) • ${json.ncrId}`
              : json.revisionNo
              ? `${json.drawingCode} Rev ${json.revisionNo} frozen as Active GFC.`
              : `Recorded cleanly (Status: ${json.status || "OK"}).`,
        });
      } else {
        setToast({
          kind: res.status === 403 || res.status === 409 ? "blocked" : "error",
          title: `${res.status === 403 ? "Authority Lock" : "Gate Requirement"} (${json.code || `HTTP ${res.status}`})`,
          detail: json.error || "Action blocked by governance rules.",
        });
      }
      await loadWorkspace();
    } finally {
      setBusyAction(null);
    }
  };

  const viewer = workspace?.viewer;
  const viewerRole: Role = viewer?.role || "HOMEOWNER";
  const isSupervisorFieldMode = viewerRole === "SUPERVISOR";
  const isLaymanMode = viewerRole === "HOMEOWNER";
  const hasProConsole = Boolean((viewer as { consoleAccess?: boolean } | undefined)?.consoleAccess) || (!isLaymanMode && !isSupervisorFieldMode);
  const isTeamAdmin = ["HOMEOWNER", "ARCHITECT", "QS_FINANCE"].includes(viewerRole);
  const isBudgetAdmin = ["HOMEOWNER", "QS_FINANCE"].includes(viewerRole);
  const canAnnotatePins = ["SEOR", "ARCHITECT", "MEP_ENGINEER"].includes(viewerRole);
  const canManageFloors = ["HOMEOWNER", "ARCHITECT", "SEOR"].includes(viewerRole);
  const activeStructDrawing = workspace?.activeDrawings?.find((d) => d.drawing_code === "STR-S1");

  const visibleGates = useMemo(() => {
    const gates = workspace?.gates || [];
    if (isSupervisorFieldMode) {
      return gates.filter((g) => g.proView.gateType !== "GFC_DRAWING_FREEZE");
    }
    return gates;
  }, [workspace?.gates, isSupervisorFieldMode]);

  const priorityGate = useMemo(() => {
    return (
      visibleGates.find((g) => g.laymanView.trafficLight === "RED") ||
      visibleGates.find((g) => g.proView.status === "IN_REVIEW") ||
      visibleGates.find((g) => g.proView.status !== "APPROVED") ||
      visibleGates[0] ||
      null
    );
  }, [visibleGates]);

  const handlePinsUpdated = (assetId: string, pins: FaultPin[]) => {
    setLightboxAsset((prev) => (prev && prev.asset_id === assetId ? { ...prev, fault_pins: pins } : prev));
    void loadWorkspace();
  };

  const trafficBadge = (light: "GREEN" | "AMBER" | "RED") => {
    if (light === "GREEN") return "bg-emerald-500/12 text-emerald-700 border-emerald-500/30";
    if (light === "RED") return "bg-rose-500/12 text-rose-700 border-rose-500/30";
    return "bg-amber-500/12 text-amber-700 border-amber-500/30";
  };

  // =========================================================================
  // MICRO / FLIP COVER / WATCH-SCALE GLANCE VIEW (< 340px width)
  // =========================================================================
  if (vp.hydrated && vp.tier === "MICRO" && !expandMicroMode && workspace?.authenticated && workspace.project && workspace.laymanSummary && viewer) {
    const light = workspace.laymanSummary.overallTrafficLight;
    return (
      <div className="min-h-[100dvh] bg-[#0B0C0E] text-white p-3 pt-safe pb-safe flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-tight truncate">{workspace.project.project_name}</span>
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              light === "GREEN" ? "bg-emerald-400" : light === "RED" ? "bg-rose-500 animate-pulse" : "bg-amber-400"
            }`}
          />
        </div>

        <div className="rounded-2xl bg-white/[0.08] border border-white/10 p-3 text-center space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-white/55">
            {light === "GREEN" ? "All Verified" : light === "RED" ? "Hold Active" : "In Progress"}
          </div>
          {!isSupervisorFieldMode && (
            <div className="text-xl font-semibold tabular-nums tracking-tight">
              {formatInr(workspace.laymanSummary.moneySafeInEscrowInr)}
            </div>
          )}
          <div className="text-[11px] text-white/65">{workspace.laymanSummary.stagesCleared}</div>
        </div>

        {priorityGate && (
          <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-2.5 space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-white/50 truncate">{priorityGate.stageName}</div>
            <div className="text-xs font-semibold leading-snug line-clamp-2">{priorityGate.laymanView.headline}</div>
            <div className="text-[10px] text-white/70 line-clamp-2">{priorityGate.laymanView.whatYouNeedToDo}</div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => void loadWorkspace()}
            className="min-h-[42px] rounded-xl bg-white/10 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Sync
          </button>
          <button
            onClick={() => setExpandMicroMode(true)}
            className="min-h-[42px] rounded-xl bg-white text-black text-[11px] font-semibold cursor-pointer"
          >
            Full OS
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ql-os-surface relative z-10 min-h-[100dvh] bg-transparent text-[#1D1D1F] antialiased selection:bg-slate-900 selection:text-white pb-24 lg:pb-10">
      {/* ADAPTIVE FROSTED HEADER — Single Clean Row on Mobile/Flip/Tablet, Full Cockpit on Desktop */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-white/85 border-b border-black/[0.06] pt-safe">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-5 py-2.5 sm:py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => void handleLeaveProject()}
              title="Back to Projects Hub"
              className="w-9 h-9 shrink-0 rounded-xl bg-[#1D1D1F] text-white flex items-center justify-center font-semibold text-sm shadow-sm cursor-pointer group"
            >
              <QuadillarLogo size={24} mode="mark" className="text-white" strokeWidth={2.5} />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-[14px] sm:text-[15px] tracking-tight truncate">
                  {workspace?.project?.project_name || "Quadillar LiveView"}
                </span>
                <span className="hidden sm:inline text-[11px] font-medium px-2 py-0.5 rounded-full bg-black/[0.05] text-black/65 shrink-0">
                  Universal OS
                </span>
              </div>
              <p className="text-[11px] text-black/50 truncate">
                {viewer ? `${viewer.displayName} • ${ROLE_META[viewerRole].label}` : "Loading workspace…"}
              </p>
            </div>
          </div>

          {/* Desktop Controls (>= lg) */}
          {workspace?.authenticated && viewer && (
            <div className="hidden lg:flex items-center gap-2 shrink-0">
              <QuadmaxQuickLauncher />
              <WorkspaceControls />
              <button
                onClick={() => void handleLeaveProject()}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-black/[0.04] hover:bg-black/[0.08] text-black/75 flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Projects
              </button>

              {isTeamAdmin && (
                <button
                  onClick={() => setShowTeamPanel((v) => !v)}
                  className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-black/10 hover:bg-black/[0.03] text-black/80 flex items-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" /> Team ({workspace.members?.length || 0})
                </button>
              )}

              {hasProConsole && (
                <Link
                  href={ROLE_META[viewerRole].deepLink.href}
                  prefetch={false}
                  className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-black/10 hover:bg-black/[0.03] text-black/75 flex items-center gap-1.5"
                >
                  {ROLE_META[viewerRole].deepLink.label} <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}

              {hasProConsole && (
                <>
                  <button
                    onClick={() => setShowRailsPanel((v) => !v)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium bg-black/[0.04] hover:bg-black/[0.08] text-black/75 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5 text-emerald-600" />
                    Rails ({railsStatus.filter((r) => r.status === "LIVE").length}/{railsStatus.length || RECENT_CORE_RAILS.length})
                  </button>
                  <Link
                    href="/console"
                    prefetch={false}
                    className="px-3 py-1.5 rounded-full text-xs font-medium bg-black/[0.04] hover:bg-black/[0.08] text-black/75 flex items-center gap-1.5"
                  >
                    Pro Console
                  </Link>
                </>
              )}

              <button
                onClick={() => void handleLogout()}
                disabled={busyAction !== null}
                className="p-2 rounded-full bg-black/[0.04] hover:bg-black/[0.09] text-black/65 cursor-pointer"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Mobile / Tablet Compact Action Pair (< lg) */}
          {workspace?.authenticated && viewer && (
            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              {vp.tier === "MICRO" && (
                <button
                  onClick={() => setExpandMicroMode(false)}
                  className="px-2.5 py-1.5 rounded-full bg-black/[0.06] text-[11px] font-semibold cursor-pointer"
                >
                  Glance
                </button>
              )}
              <button
                onClick={() => void loadWorkspace()}
                className="w-10 h-10 rounded-full bg-black/[0.04] flex items-center justify-center text-black/70 cursor-pointer"
                aria-label="Refresh workspace"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                onClick={() => setShowMobileMenu((v) => !v)}
                className="w-10 h-10 rounded-full bg-[#1D1D1F] text-white flex items-center justify-center cursor-pointer"
                aria-label="Open workspace menu"
              >
                {showMobileMenu ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* MOBILE / TABLET SLIDE-DOWN UTILITY SHEET */}
      {showMobileMenu && workspace?.authenticated && viewer && (
        <div className="lg:hidden fixed inset-x-0 top-[62px] z-40 px-3.5">
          <div className="rounded-3xl bg-white/95 backdrop-blur-2xl border border-black/10 shadow-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-black/[0.06] text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                {roleIcon(viewerRole)} {viewer.displayName}
              </span>
              <span className="text-[11px] text-black/55">{ROLE_META[viewerRole].label}</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setShowMobileMenu(false);
                  void handleLeaveProject();
                }}
                className="min-h-[44px] px-3 rounded-2xl bg-[#F5F5F7] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> All Projects
              </button>

              {canManageFloors && (
                <button
                  onClick={() => {
                    setShowMobileMenu(false);
                    setShowFloorModal((v) => !v);
                  }}
                  className="min-h-[44px] px-3 rounded-2xl bg-[#F5F5F7] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" /> + Add Floor
                </button>
              )}

              {hasProConsole && (
                <>
                  <button
                    onClick={() => {
                      setShowMobileMenu(false);
                      setShowRailsPanel((v) => !v);
                    }}
                    className="min-h-[44px] px-3 rounded-2xl bg-[#F5F5F7] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5 text-emerald-600" />
                    Rails ({railsStatus.filter((r) => r.status === "LIVE").length}/{railsStatus.length || RECENT_CORE_RAILS.length})
                  </button>
                  <Link
                    href="/console"
                    prefetch={false}
                    onClick={() => setShowMobileMenu(false)}
                    className="min-h-[44px] px-3 rounded-2xl bg-[#F5F5F7] text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    Pro Console <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </>
              )}

              {isLaymanMode && (
                <button
                  onClick={() => {
                    setShowMobileMenu(false);
                    setShowLegalSeal((v) => !v);
                  }}
                  className="min-h-[44px] px-3 rounded-2xl bg-[#F5F5F7] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> {showLegalSeal ? "Hide Seals" : "Legal Seals"}
                </button>
              )}

              <button
                onClick={() => {
                  setShowMobileMenu(false);
                  void handleLogout();
                }}
                className="min-h-[44px] px-3 rounded-2xl bg-rose-50 text-rose-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-3.5 sm:px-5 py-4 sm:py-7 space-y-4 sm:space-y-6">
        {/* External Production Rails Status Panel */}
        {showRailsPanel && railsStatus.length > 0 && (
          <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" /> External Production Rails <span className="ml-1.5 text-[10px] font-mono text-black/50">v{PLATFORM_VERSION} • {PLATFORM_METRICS.ciGateCount} CI gates • {PLATFORM_METRICS.phaseChecksCount} checks</span>
              </div>
              <button onClick={() => setShowRailsPanel(false)} className="text-xs text-black/50 hover:text-black cursor-pointer">
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {railsStatus.map((r) => (
                <div key={r.id} className="rounded-2xl bg-[#F5F5F7] p-3 border border-black/[0.05]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{r.label}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        r.status === "LIVE" ? "bg-emerald-500/15 text-emerald-800" : "bg-amber-500/15 text-amber-800"
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-black/55 mt-1">{r.detail}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Live Feedback Banner */}
        {toast && (
          <div
            className={`rounded-2xl px-4 py-3.5 border backdrop-blur-md flex items-start gap-3 ${
              toast.kind === "ok"
                ? "bg-emerald-50/90 border-emerald-500/25 text-emerald-950"
                : toast.kind === "blocked"
                ? "bg-amber-50/95 border-amber-500/35 text-amber-950"
                : "bg-rose-50/95 border-rose-500/30 text-rose-950"
            }`}
          >
            {toast.kind === "ok" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="text-xs leading-relaxed flex-1 min-w-0">
              <div className="font-semibold text-[13px]">{toast.title}</div>
              <div className="opacity-85 mt-0.5 break-words">{toast.detail}</div>
            </div>
            <button onClick={() => setToast(null)} className="text-black/40 hover:text-black cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Loading Placeholder */}
        {loading && !workspace?.project && (
          <div className="rounded-3xl bg-white/80 border border-black/[0.06] p-12 text-center text-xs text-black/45">
            Loading governed workspace…
          </div>
        )}

        {/* TEAM & 1-TAP WHATSAPP INVITE ROSTER */}
        {workspace?.authenticated && isTeamAdmin && showTeamPanel && (
          <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-black/75" />
                <h2 className="text-sm font-semibold">Team Roster & 1-Tap Invites</h2>
              </div>
              <button onClick={() => setShowTeamPanel(false)} className="text-xs text-black/50 hover:text-black cursor-pointer">
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(workspace.members || []).map((m) => (
                <div key={m.actor_id} className="rounded-2xl bg-[#F5F5F7] p-3.5 border border-black/[0.05] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold flex items-center gap-1.5 truncate">
                        {roleIcon(m.role)} <span className="truncate">{m.display_name}</span>
                      </div>
                      <div className="text-[11px] text-black/55 mt-0.5 truncate">
                        {m.designation_label || ROLE_META[m.role].label}
                        {m.license_ref ? ` • ${m.license_ref}` : ""}
                      </div>
                    </div>
                    <button
                      onClick={() => void mintInviteForExisting(m.actor_id)}
                      disabled={busyAction !== null}
                      className="shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-black/10 hover:bg-black/[0.04] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Invite
                    </button>
                  </div>
                  {inviteLinksByActor[m.actor_id] && (
                    <div className="space-y-2">
                      <div className="rounded-xl bg-white border border-emerald-500/30 px-2.5 py-1.5 text-[10px] font-mono text-emerald-900 break-all">
                        {inviteLinksByActor[m.actor_id]}
                      </div>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          `Quadillar LiveView Invite — ${workspace.project?.project_name || "Project"}\nRole: ${m.designation_label || ROLE_META[m.role].label}\nTap to open your verified workspace: ${inviteLinksByActor[m.actor_id]}`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold w-full sm:w-auto"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Share on WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddMember} className="pt-3 border-t border-black/[0.06] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                required
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Collaborator full name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs focus:outline-none"
              />
              <select
                value={memberDesignation}
                onChange={(e) => setMemberDesignation(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs focus:outline-none"
              >
                {STAKEHOLDER_GROUPS.map((grp) => (
                  <optgroup key={grp} label={grp}>
                    {STAKEHOLDER_DESIGNATIONS.filter((d) => d.group === grp).map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <input
                type="text"
                value={memberLicense}
                onChange={(e) => setMemberLicense(e.target.value)}
                placeholder="License / Reg. ID (optional)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold cursor-pointer"
              >
                Add & Mint Invite
              </button>
            </form>

            <div className="pt-3 border-t border-black/[0.06] flex flex-wrap items-center justify-end gap-2">
              {confirmDeleteProject ? (
                <>
                  <span className="text-xs font-medium text-rose-700 mr-auto">
                    Permanently delete this project and all private evidence?
                  </span>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setConfirmDeleteProject(false)}
                    className="px-3 py-2 rounded-xl border border-black/10 bg-white hover:bg-black/5 text-[#1D1D1F] text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => {
                      setConfirmDeleteProject(false);
                      void runAction("Delete Project", { action: "DELETE_PROJECT" });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Confirm Permanent Delete
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmDeleteProject(true)}
                  className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Wipe Project & Storage
                </button>
              )}
            </div>
          </section>
        )}

        {/* AUTHENTICATED ROLE-LOCKED WORKSPACE */}
        {workspace?.authenticated && workspace.project && workspace.laymanSummary && viewer && (
          <>
            {/* Adaptive Hero Card */}
            <section className="rounded-3xl bg-white/90 backdrop-blur-xl border border-black/[0.07] p-4 sm:p-6 shadow-[0_2px_20px_rgba(0,0,0,0.03)]">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold px-2.5 py-1 rounded-full border ${trafficBadge(
                        workspace.laymanSummary.overallTrafficLight
                      )}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          workspace.laymanSummary.overallTrafficLight === "GREEN"
                            ? "bg-emerald-500"
                            : workspace.laymanSummary.overallTrafficLight === "RED"
                            ? "bg-rose-500"
                            : "bg-amber-500"
                        }`}
                      />
                      {workspace.laymanSummary.overallTrafficLight === "GREEN"
                        ? "All Active Gates Verified"
                        : workspace.laymanSummary.overallTrafficLight === "RED"
                        ? "Hold Active — Escrow Safe"
                        : "Verification In Progress"}
                    </span>
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-black/[0.04] text-black/65 font-medium">
                      {workspace.project.scale_tier.replace("_", " ")}
                    </span>
                    <span className="hidden sm:inline text-[11px] px-2.5 py-1 rounded-full bg-black/[0.04] text-black/65 font-medium">
                      {ROLE_META[viewerRole].outlook}
                    </span>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-semibold tracking-tight mt-2.5">
                    {workspace.project.project_name}
                  </h1>
                  <p className="text-xs sm:text-sm text-black/60 mt-1 leading-relaxed">
                    {ROLE_META[viewerRole].helper}
                  </p>
                </div>

                {!isSupervisorFieldMode && (
                  <div className="grid grid-cols-2 lg:flex items-stretch gap-2.5 sm:gap-3">
                    <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-3 border border-black/[0.05] lg:min-w-[175px]">
                      <div className="text-[11px] text-black/50 font-medium flex items-center gap-1">
                        <IndianRupee className="w-3 h-3" /> In Escrow
                      </div>
                      <div className="text-lg sm:text-xl font-semibold tracking-tight tabular-nums mt-0.5 truncate">
                        {formatInr(workspace.laymanSummary.moneySafeInEscrowInr)}
                      </div>
                      <div className="text-[11px] text-black/50 mt-0.5 truncate">
                        {workspace.laymanSummary.stagesCleared}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-3 border border-black/[0.05] lg:min-w-[170px]">
                      <div className="text-[11px] text-black/50 font-medium flex items-center gap-1">
                        <FileCheck2 className="w-3 h-3" /> Active GFC
                      </div>
                      <div className="text-xs sm:text-sm font-semibold mt-1 truncate">
                        {activeStructDrawing
                          ? `${activeStructDrawing.drawing_code} • Rev ${activeStructDrawing.revision_no}`
                          : "Awaiting Freeze"}
                      </div>
                      <div className="text-[10px] sm:text-[11px] text-black/50 font-mono mt-0.5 truncate">
                        {activeStructDrawing ? `${activeStructDrawing.file_sha256.slice(0, 12)}…` : "No active GFC"}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop Inline Sub-Nav (>= lg) — Mobile uses Bottom Thumb Dock */}
              <div className="hidden lg:flex mt-5 pt-4 border-t border-black/[0.05] items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab("GATES")}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      activeTab === "GATES" ? "bg-[#1D1D1F] text-white" : "bg-black/[0.04] text-black/70 hover:bg-black/[0.08]"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" /> Governed Stages ({visibleGates.length})
                  </button>
                  {!isSupervisorFieldMode && (
                    <button
                      onClick={() => setActiveTab("XRAY_VAULT")}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                        activeTab === "XRAY_VAULT"
                          ? "bg-[#1D1D1F] text-white"
                          : "bg-black/[0.04] text-black/70 hover:bg-black/[0.08]"
                      }`}
                    >
                      <ScanLine className="w-3.5 h-3.5" /> Wall X-Ray Vault ({workspace.xrayVault?.length || 0})
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {canManageFloors && (
                    <button
                      onClick={() => setShowFloorModal((v) => !v)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-black/[0.05] hover:bg-black/[0.10] text-black/80 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Building2 className="w-3.5 h-3.5" /> + Add Floor / Wing
                    </button>
                  )}
                  {isLaymanMode && (
                    <button
                      onClick={() => setShowLegalSeal((v) => !v)}
                      className="px-3 py-1.5 rounded-xl text-xs font-medium bg-black/[0.04] hover:bg-black/[0.08] text-black/75 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {showLegalSeal ? "Hide Legal Seals" : "View Legal Seals"}
                    </button>
                  )}
                  <button
                    onClick={() => void loadWorkspace()}
                    className="p-2 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] text-black/70 cursor-pointer"
                    title="Refresh live state"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>
            </section>

            {/* OFFLINE BASEMENT QUEUE BANNER */}
            {(isOffline || offlineQueue.length > 0) && (
              <div className="rounded-2xl bg-amber-50 border border-amber-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
                <div className="flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    {isOffline
                      ? `Offline Mode — ${offlineQueue.length} photo(s) safely cached on device.`
                      : `${offlineQueue.length} offline field photo(s) ready to sync.`}
                  </span>
                </div>
                {!isOffline && offlineQueue.length > 0 && (
                  <button
                    onClick={() => void syncOfflineQueue()}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                  >
                    Sync Now
                  </button>
                )}
              </div>
            )}

            {/* DYNAMIC PER-FLOOR / WING COMPOSER */}
            {showFloorModal && canManageFloors && (
              <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-4 sm:p-5 shadow-sm grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/50 mb-1">
                    Floor / Wing / Zone Name
                  </label>
                  <input
                    type="text"
                    value={newFloorLabel}
                    onChange={(e) => setNewFloorLabel(e.target.value)}
                    placeholder="e.g. Second Floor, Terrace Slab, Wing B"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/50 mb-1">
                    Floor Escrow (INR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newFloorBudget}
                    onChange={(e) => setNewFloorBudget(e.target.value)}
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs tabular-nums focus:outline-none"
                  />
                </div>
                <button
                  disabled={busyAction !== null || !newFloorLabel.trim()}
                  onClick={async () => {
                    await runAction(`Add Floor Gates (${newFloorLabel.trim()})`, {
                      action: "ADD_FLOOR_GATES",
                      floorLabel: newFloorLabel.trim(),
                      stagePayoutInr: Number(newFloorBudget || "0"),
                    });
                    setNewFloorLabel("");
                    setNewFloorBudget("");
                    setShowFloorModal(false);
                  }}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1D1D1F] disabled:opacity-40 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                >
                  Add Structural + MEP Gates
                </button>
              </section>
            )}

            {/* OWNER WALL X-RAY VAULT TAB */}
            {activeTab === "XRAY_VAULT" && (
              <section className="rounded-3xl bg-white/95 border border-black/[0.07] p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold tracking-tight flex items-center gap-2">
                    <ScanLine className="w-4 h-4 text-sky-600" /> Permanent Wall & Slab X-Ray Vault
                  </h2>
                  <p className="text-xs text-black/60 mt-1">
                    Concealed plumbing, wiring, and waterproofing photos uploaded in Stage 4 are preserved privately by room/zone.
                  </p>
                </div>

                {!workspace.xrayVault || workspace.xrayVault.length === 0 ? (
                  <div className="rounded-2xl bg-[#F5F5F7] p-8 text-center text-xs text-black/50">
                    No concealed service photos archived yet. Stage 4 uploads appear here automatically.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {workspace.xrayVault.map((item) => (
                      <button
                        key={item.asset_id}
                        onClick={() => setLightboxAsset(item)}
                        className="text-left rounded-2xl overflow-hidden bg-[#F5F5F7] border border-black/[0.07] hover:border-black/25 transition cursor-pointer"
                      >
                        {item.signed_url && item.mime_type.startsWith("image/") ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={item.signed_url} alt={item.file_name} className="w-full h-44 object-cover" />
                        ) : (
                          <div className="h-44 flex items-center justify-center text-xs text-black/45">Document</div>
                        )}
                        <div className="p-3">
                          <div className="text-xs font-semibold">{item.room_or_zone}</div>
                          <div className="text-[11px] text-black/55 truncate mt-0.5">{item.file_name}</div>
                          <div className="text-[10px] font-mono text-black/40 mt-1">
                            SHA-256: {item.sha256_hex.slice(0, 12)}…
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* GOVERNED STAGE GATES TAB */}
            {activeTab === "GATES" && (
              <section className="space-y-4">
                {visibleGates.map((gate) => {
                  const { laymanView: lv, proView: pv } = gate;
                  const isAuthorizedApprover = pv.requiredApproverRoles.includes(viewerRole);
                  const canSubmit = viewerRole === "CONTRACTOR" || viewerRole === "SUPERVISOR";
                  const isDrawingGate = pv.gateType === "GFC_DRAWING_FREEZE";
                  const canFreezeDrawing = ["SEOR", "ARCHITECT", "MEP_ENGINEER"].includes(viewerRole);
                  const openPinCount = (gate.media || []).reduce(
                    (sum, m) => sum + (m.fault_pins || []).filter((p) => !p.resolved).length,
                    0
                  );

                  return (
                    <div
                      key={gate.gateId}
                      className="rounded-3xl bg-white/90 backdrop-blur-xl border border-black/[0.07] p-4 sm:p-5 shadow-[0_1px_12px_rgba(0,0,0,0.025)] space-y-4"
                    >
                      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3.5">
                        <div className="space-y-1.5 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-black/45">
                              {gate.stageName}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${trafficBadge(
                                lv.trafficLight
                              )}`}
                            >
                              {lv.trafficLight === "GREEN"
                                ? "Verified Safe"
                                : lv.trafficLight === "RED"
                                ? "Fix Required"
                                : pv.status === "IN_REVIEW"
                                ? "Pending Sign-Off"
                                : "Awaiting Proof"}
                            </span>
                            {openPinCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/12 text-rose-700">
                                <MapPin className="w-3 h-3" /> {openPinCount} Pin(s)
                              </span>
                            )}
                          </div>

                          <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-tight leading-snug">
                            {lv.headline}
                          </h2>
                          <p className="text-xs sm:text-sm text-black/65 leading-relaxed">{lv.plainExplanation}</p>

                          <div
                            className={`mt-2 rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                              lv.trafficLight === "RED"
                                ? "bg-rose-50/80 border-rose-500/20 text-rose-950"
                                : lv.trafficLight === "GREEN"
                                ? "bg-emerald-50/70 border-emerald-500/20 text-emerald-950"
                                : "bg-[#F5F5F7] border-black/[0.05] text-black/75"
                            }`}
                          >
                            <div className="font-medium">{lv.statusMessage}</div>
                            <div className="mt-0.5 opacity-80">{lv.whatYouNeedToDo}</div>
                          </div>
                        </div>

                        {!isSupervisorFieldMode && (
                          <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-black/[0.05] md:min-w-[190px]">
                            {!isDrawingGate && (
                              <div className="md:text-right">
                                <div className="text-[11px] text-black/45 font-medium">Stage Escrow</div>
                                <div className="text-base sm:text-lg font-semibold tabular-nums">
                                  {formatInr(lv.moneyProtectedInr)}
                                </div>
                                {isBudgetAdmin && pv.status !== "APPROVED" && (
                                  <div className="mt-1.5 flex items-center md:justify-end gap-1.5">
                                    <input
                                      type="number"
                                      min="0"
                                      value={budgetDraftByGate[gate.gateId] ?? ""}
                                      onChange={(e) =>
                                        setBudgetDraftByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                      }
                                      placeholder="Set INR"
                                      className="w-28 px-2.5 py-1.5 rounded-lg bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-[11px] tabular-nums focus:outline-none"
                                    />
                                    <button
                                      disabled={busyAction !== null || !budgetDraftByGate[gate.gateId]}
                                      onClick={() =>
                                        void runAction("Update Stage Escrow", {
                                          action: "UPDATE_STAGE_BUDGET",
                                          gateId: gate.gateId,
                                          stagePayoutInr: Number(budgetDraftByGate[gate.gateId]),
                                        })
                                      }
                                      className="px-3 py-1.5 rounded-lg bg-black/[0.07] hover:bg-black/[0.12] text-xs font-semibold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                            <div className="text-right text-[11px] text-black/50">
                              Sign-off:{" "}
                              <span className="font-semibold text-black/80">{pv.requiredApproverRoles.join(" + ")}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Horizontal Scroll-Snap Visual Evidence Gallery */}
                      {gate.media && gate.media.length > 0 && (
                        <div className="pt-1">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-black/45 mb-2">
                            Verified Proof ({gate.media.length}) —{" "}
                            {canAnnotatePins ? "Tap to inspect, run 4K AI or pin" : "Tap to inspect"}
                          </div>
                          <div className="flex items-center gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
                            {gate.media.map((m) => {
                              const unresolved = (m.fault_pins || []).filter((p) => !p.resolved).length;
                              return (
                                <button
                                  key={m.asset_id}
                                  onClick={() => setLightboxAsset(m)}
                                  className="snap-start shrink-0 w-36 sm:w-40 rounded-2xl overflow-hidden border border-black/10 hover:border-black/35 bg-[#F5F5F7] text-left transition cursor-pointer relative"
                                >
                                  {m.signed_url && m.mime_type.startsWith("image/") ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img src={m.signed_url} alt={m.file_name} className="w-full h-24 sm:h-28 object-cover" />
                                  ) : (
                                    <div className="w-full h-24 sm:h-28 flex items-center justify-center text-[11px] text-black/50 font-mono">
                                      PDF Blueprint
                                    </div>
                                  )}
                                  {unresolved > 0 && (
                                    <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow">
                                      {unresolved} pin
                                    </span>
                                  )}
                                  <div className="p-2">
                                    <div className="text-[11px] font-semibold truncate">{m.room_or_zone}</div>
                                    <div className="text-[10px] text-black/45 truncate">{m.file_name}</div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Adaptive Role-Specific Controls (Full-Width Touch Stack on Mobile/Flip, Inline Toolbar on Desktop) */}
                      <div className="pt-3 border-t border-black/[0.06]">
                        {isDrawingGate ? (
                          canFreezeDrawing ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2.5">
                              <input
                                type="text"
                                value={drawingCode}
                                onChange={(e) => setDrawingCode(e.target.value.toUpperCase())}
                                placeholder="STR-S1"
                                className="w-full lg:w-32 px-3 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs font-mono"
                              />
                              <select
                                value={drawingDiscipline}
                                onChange={(e) => setDrawingDiscipline(e.target.value as any)}
                                className="w-full lg:w-auto px-3 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs"
                              >
                                <option value="STRUCTURAL">Structural (SEOR)</option>
                                <option value="ARCHITECTURAL">Architectural</option>
                                <option value="MEP">MEP</option>
                              </select>
                              <label className="w-full lg:w-auto min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] hover:bg-black/[0.07] border border-black/10 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                                <Upload className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{uploadedBlueprintName || "Upload Blueprint (.pdf / .png)"}</span>
                                <input
                                  type="file"
                                  accept=".pdf,image/png,image/jpeg,image/webp"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) void uploadMediaFile(gate.gateId, f, "GFC_BLUEPRINT", drawingCode);
                                  }}
                                  className="hidden"
                                />
                              </label>
                              <button
                                disabled={busyAction !== null || !uploadedBlueprintSha}
                                onClick={() =>
                                  void runAction(`Freeze ${drawingCode} as Active GFC`, {
                                    action: "FREEZE_DRAWING",
                                    drawingCode,
                                    discipline: drawingDiscipline,
                                    fileSha256: uploadedBlueprintSha,
                                  })
                                }
                                className="w-full lg:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1D1D1F] disabled:opacity-40 hover:bg-black text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" /> Freeze Active GFC
                              </button>
                            </div>
                          ) : (
                            <div className="text-xs text-black/55 flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-black/45 shrink-0" />
                              Blueprint freeze authority is locked to licensed consultants.
                            </div>
                          )
                        ) : (
                          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 flex-1">
                              {canSubmit && pv.status !== "APPROVED" && (
                                <>
                                  <input
                                    type="text"
                                    value={roomByGate[gate.gateId] || ""}
                                    onChange={(e) => setRoomByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))}
                                    placeholder="Room / Zone (e.g. Slab 1)"
                                    className="w-full sm:w-48 px-3 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs focus:outline-none"
                                  />
                                  <label className="w-full sm:w-auto min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] hover:bg-black/[0.07] border border-black/10 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                                    <Camera className="w-4 h-4" />
                                    Upload Site Photo
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp,application/pdf"
                                      capture="environment"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (!f) return;
                                        const kind =
                                          pv.gateType === "CONCEALED_MEP_WATERPROOF"
                                            ? "XRAY_CONCEALED_MEP"
                                            : pv.status === "REJECTED_REMEDIATION"
                                            ? "REMEDIATION_PHOTO"
                                            : "SITE_PHOTO";
                                        void uploadMediaFile(gate.gateId, f, kind, roomByGate[gate.gateId] || "General Site");
                                      }}
                                      className="hidden"
                                    />
                                  </label>

                                  <div className="flex items-center gap-2 w-full sm:w-auto">
                                    <input
                                      type="text"
                                      value={proofNotesByGate[gate.gateId] || ""}
                                      onChange={(e) =>
                                        setProofNotesByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                      }
                                      placeholder="Site notes…"
                                      className="flex-1 sm:w-44 px-3 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      disabled={transcribingGateId === gate.gateId}
                                      onClick={() => void toggleVoiceNote(gate.gateId, lv.headline)}
                                      title="Record Hindi / Hinglish / English voice note"
                                      className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border transition ${
                                        recordingGateId === gate.gateId
                                          ? "bg-rose-600 border-rose-600 text-white animate-pulse"
                                          : "bg-[#F5F5F7] hover:bg-black/[0.08] border-black/10 text-black/75"
                                      }`}
                                    >
                                      {recordingGateId === gate.gateId ? (
                                        <>
                                          <Square className="w-3.5 h-3.5" /> Stop
                                        </>
                                      ) : (
                                        <>
                                          <Mic className="w-4 h-4" />
                                          {transcribingGateId === gate.gateId ? "…" : "Voice"}
                                        </>
                                      )}
                                    </button>
                                  </div>

                                  <button
                                    disabled={busyAction !== null}
                                    onClick={() =>
                                      void runAction(`Submit Proof (${lv.headline})`, {
                                        action: "SUBMIT_PROOF",
                                        gateId: gate.gateId,
                                        proof: {
                                          drawingSha256: pv.requiresDrawingCode
                                            ? activeStructDrawing?.file_sha256 || undefined
                                            : undefined,
                                          notes: proofNotesByGate[gate.gateId] || "",
                                        },
                                      })
                                    }
                                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold cursor-pointer"
                                  >
                                    {pv.status === "REJECTED_REMEDIATION" ? "Re-Submit Fix" : "Submit for Sign-Off"}
                                  </button>
                                </>
                              )}

                              {pv.status === "IN_REVIEW" && isAuthorizedApprover && (
                                <>
                                  <button
                                    disabled={busyAction !== null}
                                    onClick={() =>
                                      void runAction(`Sign Off (${viewerRole})`, {
                                        action: "REVIEW_GATE",
                                        gateId: gate.gateId,
                                        decision: "APPROVE",
                                        remarks: `Verified & signed off by ${viewer.displayName} (${viewerRole}).`,
                                      })
                                    }
                                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-4 h-4" /> Sign Off & Approve
                                  </button>
                                  <input
                                    type="text"
                                    value={rejectRemarksByGate[gate.gateId] || ""}
                                    onChange={(e) =>
                                      setRejectRemarksByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                    }
                                    placeholder="Required rectification instruction…"
                                    className="w-full sm:w-60 px-3 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs focus:outline-none"
                                  />
                                  <button
                                    disabled={busyAction !== null || !(rejectRemarksByGate[gate.gateId] || "").trim()}
                                    onClick={() =>
                                      void runAction(`Hold & Lock Escrow (${viewerRole})`, {
                                        action: "REVIEW_GATE",
                                        gateId: gate.gateId,
                                        decision: "REJECT",
                                        remarks: (rejectRemarksByGate[gate.gateId] || "").trim(),
                                      })
                                    }
                                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600 disabled:opacity-40 hover:bg-rose-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                                  >
                                    <AlertTriangle className="w-4 h-4" /> Hold & Lock Escrow
                                  </button>
                                </>
                              )}

                              {pv.status === "IN_REVIEW" && !isAuthorizedApprover && (
                                <div className="text-xs text-black/55 flex items-center gap-1.5">
                                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                                  Sign-off is locked exclusively to{" "}
                                  <strong className="text-black/80">{pv.requiredApproverRoles.join(" + ")}</strong>.
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                              {pv.status === "APPROVED" && !isSupervisorFieldMode && (
                                <button
                                  onClick={() => setCertGate(gate)}
                                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-black/[0.05] hover:bg-black/[0.10] text-black/80 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <FileBadge2 className="w-4 h-4" /> Signed Cert (PDF)
                                </button>
                              )}
                              {!isSupervisorFieldMode && lv.moneyProtectedInr > 0 && (
                                <button
                                  disabled={busyAction !== null || pv.status !== "APPROVED"}
                                  onClick={() =>
                                    void runAction(`Release Escrow (${formatInr(lv.moneyProtectedInr)})`, {
                                      action: "RELEASE_STAGE_PAYMENT",
                                      gateId: gate.gateId,
                                    })
                                  }
                                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                                    pv.status === "APPROVED"
                                      ? "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-sm"
                                      : "bg-black/[0.04] text-black/45 cursor-not-allowed"
                                  }`}
                                >
                                  {pv.status === "APPROVED" ? (
                                    <>
                                      <Unlock className="w-3.5 h-3.5" /> Release {formatInr(lv.moneyProtectedInr)}
                                    </>
                                  ) : (
                                    <>
                                      <Clock className="w-3.5 h-3.5" /> Escrow Locked
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {(showLegalSeal || (!isLaymanMode && !isSupervisorFieldMode)) && (
                        <div className="pt-3 border-t border-dashed border-black/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 text-[11px] font-mono text-black/55">
                          <div className="truncate">
                            <span className="text-black/35">GATE:</span> {pv.gateType}
                          </div>
                          <div className="truncate">
                            <span className="text-black/35">SIGN-OFFS:</span> {pv.approvedByRoles.length}/
                            {pv.requiredApproverRoles.length}
                          </div>
                          <div className="truncate">
                            <span className="text-black/35">GFC SHA:</span>{" "}
                            {pv.activeDrawingSha256 ? `${pv.activeDrawingSha256.slice(0, 12)}…` : "N/A"}
                          </div>
                          <div className="truncate">
                            <span className="text-black/35">PROOF SHA:</span>{" "}
                            {pv.submissionSha256 ? `${pv.submissionSha256.slice(0, 12)}…` : "pending"}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}
          </>
        )}
      </main>

      {/* APPLE-HIG FROSTED BOTTOM THUMB DOCK (Phones, Flips & Tablets < lg) */}
      {workspace?.authenticated && viewer && (
        <nav
          aria-label="Workspace quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 backdrop-blur-2xl bg-white/90 border-t border-black/[0.08] pb-safe"
        >
          <div className="max-w-lg mx-auto px-2 pt-1.5 grid grid-cols-4 gap-1">
            <button
              onClick={() => {
                setActiveTab("GATES");
                setShowTeamPanel(false);
                setShowMobileMenu(false);
              }}
              className={`min-h-[50px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                activeTab === "GATES" && !showTeamPanel ? "bg-[#1D1D1F] text-white" : "text-black/60"
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Stages ({visibleGates.length})</span>
            </button>

            {!isSupervisorFieldMode ? (
              <button
                onClick={() => {
                  setActiveTab("XRAY_VAULT");
                  setShowTeamPanel(false);
                  setShowMobileMenu(false);
                }}
                className={`min-h-[50px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                  activeTab === "XRAY_VAULT" && !showTeamPanel ? "bg-[#1D1D1F] text-white" : "text-black/60"
                }`}
              >
                <ScanLine className="w-4 h-4" />
                <span>X-Ray ({workspace.xrayVault?.length || 0})</span>
              </button>
            ) : (
              <button
                onClick={() => void loadWorkspace()}
                className="min-h-[50px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-black/60 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Field Sync</span>
              </button>
            )}

            {isTeamAdmin ? (
              <button
                onClick={() => {
                  setShowTeamPanel((v) => !v);
                  setShowMobileMenu(false);
                }}
                className={`min-h-[50px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                  showTeamPanel ? "bg-[#1D1D1F] text-white" : "text-black/60"
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Team ({workspace.members?.length || 0})</span>
              </button>
            ) : (
              <button
                onClick={() => void handleLeaveProject()}
                className="min-h-[50px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-black/60 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Projects</span>
              </button>
            )}

            <button
              onClick={() => setShowMobileMenu((v) => !v)}
              className={`min-h-[50px] rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                showMobileMenu ? "bg-[#1D1D1F] text-white" : "text-black/60"
              }`}
            >
              <Menu className="w-4 h-4" />
              <span>More</span>
            </button>
          </div>
        </nav>
      )}

      {/* Printable BSA-63 Signed Stage Certificate Modal */}
      {certGate && workspace?.project && (
        <InspectionCertificateModal
          projectName={workspace.project.project_name}
          projectId={workspace.project.project_id}
          scaleTier={workspace.project.scale_tier}
          gate={certGate}
          onClose={() => setCertGate(null)}
        />
      )}

      {/* Zoomable Visual Proof Lightbox with 4K AI Pre-Check & Fault Pin-Drop */}
      {lightboxAsset && (
        <VisualProofLightbox
          asset={lightboxAsset}
          canAnnotate={canAnnotatePins}
          onClose={() => setLightboxAsset(null)}
          onPinsUpdated={handlePinsUpdated}
        />
      )}
    </div>
  );
}
