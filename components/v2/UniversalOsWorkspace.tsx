"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STAKEHOLDER_DESIGNATIONS, STAKEHOLDER_GROUPS } from "@/lib/v2/stakeholderRegistry";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Eye,
  FileCheck2,
  FolderPlus,
  HardHat,
  Home,
  IndianRupee,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  Building2,
  FileBadge2,
  WifiOff,
  MessageCircle,
  Mic,
  Square,
  Wrench,
} from "lucide-react";
import VisualProofLightbox, { FaultPin, MediaAssetItem } from "@/components/v2/VisualProofLightbox";
import InspectionCertificateModal from "@/components/v2/InspectionCertificateModal";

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
    helper: "Freeze structural GFC drawings, inspect site steel/concrete photos with fault pin-drop, and control escrow locks.",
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
    helper: "Upload real site photos against active frozen blueprints, inspect pinned defect locations, and release verified escrow.",
    deepLink: { label: "Scan-vs-BIM", href: "/quality/scan-vs-bim" },
  },
  SUPERVISOR: {
    label: "Site Supervisor",
    outlook: "Field Capture Mode",
    helper: "Zero-distraction field camera mode: tag the room/zone and upload timestamped site photos.",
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
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"GATES" | "XRAY_VAULT">("GATES");

  const [showTeamPanel, setShowTeamPanel] = useState<boolean>(false);
  const [showLegalSeal, setShowLegalSeal] = useState<boolean>(false);
  const [showRailsPanel, setShowRailsPanel] = useState<boolean>(false);
  const [railsStatus, setRailsStatus] = useState<
    Array<{ id: string; label: string; status: string; detail: string }>
  >([]);
  const [lightboxAsset, setLightboxAsset] = useState<MediaAssetItem | null>(null);
  const [certGate, setCertGate] = useState<DualLensGate | null>(null);
  const [showFloorModal, setShowFloorModal] = useState<boolean>(false);
  const [newFloorLabel, setNewFloorLabel] = useState<string>("");
  const [newFloorBudget, setNewFloorBudget] = useState<string>("");
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [offlineQueue, setOfflineQueue] = useState<
    Array<{ id: string; gateId: string; assetKind: string; roomOrZone: string; fileName: string; mimeType: string; dataUrl: string }>
  >([]);
  const [inviteLinksByActor, setInviteLinksByActor] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ kind: "ok" | "blocked" | "error"; title: string; detail: string } | null>(null);

  // Unauthenticated Entry Forms (Zero Fake Defaults)
  const [inviteInput, setInviteInput] = useState<string>("");
  const [newProjName, setNewProjName] = useState<string>("");
  const [newProjTier, setNewProjTier] = useState<ScaleTier>("HOME_VILLA");
  const [newProjBudget, setNewProjBudget] = useState<string>("");
  const [founderName, setFounderName] = useState<string>("");
  const [founderRole, setFounderRole] = useState<Role>("HOMEOWNER");
  const [founderLicense, setFounderLicense] = useState<string>("");

  // Team Registration Form
  const [memberName, setMemberName] = useState<string>("");
  const [memberRole, setMemberRole] = useState<string>("SEOR");
  const [memberLicense, setMemberLicense] = useState<string>("");

  // Real File Upload & Review State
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
  }, []);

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
          setInviteInput("");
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

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newProjName.trim();
    const cleanFounder = founderName.trim();
    if (!cleanName || !cleanFounder) return;

    const pid = `${slugify(cleanName) || "project"}-${Date.now().toString(36).slice(-4)}`;
    const actorId = `usr_${slugify(cleanFounder).replace(/-/g, "_") || "member"}`;
    const budgetNum = Number(newProjBudget.replace(/,/g, "").trim() || "0");

    setBusyAction("CREATE_PROJECT");
    setToast(null);
    try {
      const res = await fetch("/api/v2/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BOOTSTRAP_PROJECT",
          projectId: pid,
          projectName: cleanName,
          scaleTier: newProjTier,
          contractValueInr: Number.isFinite(budgetNum) && budgetNum >= 0 ? budgetNum : 0,
          members: [
            {
              actorId,
              displayName: cleanFounder,
              role: founderRole,
              licenseRef: founderLicense.trim() || undefined,
            },
          ],
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setNewProjName("");
        setNewProjBudget("");
        setFounderName("");
        setFounderLicense("");
        setShowTeamPanel(true);
        setToast({
          kind: "ok",
          title: `Workspace '${cleanName}' Created`,
          detail: "Signed role session active. Register your Architect, SEOR, MEP Engineer & Contractor to generate their 1-tap invite links.",
        });
        await loadWorkspace();
      } else {
        setToast({ kind: "error", title: "Creation Failed", detail: json.error || "Could not create project." });
      }
    } finally {
      setBusyAction(null);
    }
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
          designationCode: memberRole,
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
          detail: `Role-locked invite link minted for ${ROLE_META[json.addedMember.role as Role].label}. Share it on WhatsApp so they sign in on their own device.`,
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
          detail: "Copied to clipboard. Opening this link signs them into their role-locked outlook only.",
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
      // Basement / zero-signal fallback: cache photo locally for automatic sync once online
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
          detail: `No signal detected — '${file.name}' is safely cached on your device and will auto-sync when online.`,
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
      setToast({ kind: "error", title: "Microphone Unavailable", detail: "Allow microphone access or type your site notes directly." });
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
      setToast({ kind: "error", title: "Mic Permission Denied", detail: "Enable microphone permission in browser settings to record site notes." });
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
              : json.deletedProjectId
              ? "Project and all private evidence removed cleanly."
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
  const isTeamAdmin = ["HOMEOWNER", "ARCHITECT", "QS_FINANCE"].includes(viewerRole);
  const isBudgetAdmin = ["HOMEOWNER", "QS_FINANCE"].includes(viewerRole);
  const canAnnotatePins = ["SEOR", "ARCHITECT", "MEP_ENGINEER"].includes(viewerRole);
  const activeStructDrawing = workspace?.activeDrawings?.find((d) => d.drawing_code === "STR-S1");

  const visibleGates = useMemo(() => {
    const gates = workspace?.gates || [];
    if (isSupervisorFieldMode) {
      return gates.filter((g) => g.proView.gateType !== "GFC_DRAWING_FREEZE");
    }
    return gates;
  }, [workspace?.gates, isSupervisorFieldMode]);

  const handlePinsUpdated = (assetId: string, pins: FaultPin[]) => {
    setLightboxAsset((prev) => (prev && prev.asset_id === assetId ? { ...prev, fault_pins: pins } : prev));
    void loadWorkspace();
  };

  const trafficBadge = (light: "GREEN" | "AMBER" | "RED") => {
    if (light === "GREEN") return "bg-emerald-500/12 text-emerald-700 border-emerald-500/30";
    if (light === "RED") return "bg-rose-500/12 text-rose-700 border-rose-500/30";
    return "bg-amber-500/12 text-amber-700 border-amber-500/30";
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-slate-900 selection:text-white">
      {/* Top Frosted Glass Bar */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-white/85 border-b border-black/[0.06]">
        <div className="max-w-6xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#1D1D1F] text-white flex items-center justify-center font-semibold text-sm tracking-tight shadow-sm">
              Q
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[15px] tracking-tight">Quadillar LiveView</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-black/[0.05] text-black/65">
                  Universal OS
                </span>
              </div>
              <p className="text-[11px] text-black/50">
                Cryptographically role-locked • Private visual proof • Zero bypasses
              </p>
            </div>
          </div>

          {workspace?.authenticated && viewer && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={async () => {
                  await fetch("/api/v2/account", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "LEAVE_PROJECT" }),
                  });
                  router.push("/projects");
                }}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-black/[0.04] hover:bg-black/[0.08] text-black/75 flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Projects
              </button>
              <div className="px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-900 text-xs font-medium flex items-center gap-1.5">
                {roleIcon(viewerRole)}
                <span>{viewer.displayName}</span>
                <span className="opacity-65">({ROLE_META[viewerRole].label})</span>
              </div>

              {isTeamAdmin && (
                <button
                  onClick={() => setShowTeamPanel((v) => !v)}
                  className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-black/10 hover:bg-black/[0.03] text-black/80 flex items-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" /> Team & Invites ({workspace.members?.length || 0})
                </button>
              )}

              <Link
                href={ROLE_META[viewerRole].deepLink.href}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-black/10 hover:bg-black/[0.03] text-black/75 flex items-center gap-1.5"
              >
                {ROLE_META[viewerRole].deepLink.label} <ArrowRight className="w-3.5 h-3.5" />
              </Link>

              {!isLaymanMode && !isSupervisorFieldMode && (
                <>
                  <button
                    onClick={() => setShowRailsPanel((v) => !v)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium bg-black/[0.04] hover:bg-black/[0.08] text-black/75 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5 text-emerald-600" />
                    Rails ({railsStatus.filter((r) => r.status === "LIVE").length}/{railsStatus.length || 5})
                  </button>
                  <Link
                    href="/console"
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
                title="Sign out of this role session"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-7 space-y-6">
        {/* External Production Rails Status Panel */}
        {showRailsPanel && railsStatus.length > 0 && (
          <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" /> External Production Rails Status
              </div>
              <button
                onClick={() => setShowRailsPanel(false)}
                className="text-xs text-black/50 hover:text-black cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {railsStatus.map((r) => (
                <div key={r.id} className="rounded-2xl bg-[#F5F5F7] p-3 border border-black/[0.05]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{r.label}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        r.status === "LIVE"
                          ? "bg-emerald-500/15 text-emerald-800"
                          : "bg-amber-500/15 text-amber-800"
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
            <div className="text-xs leading-relaxed">
              <div className="font-semibold text-[13px]">{toast.title}</div>
              <div className="opacity-85 mt-0.5">{toast.detail}</div>
            </div>
          </div>
        )}

        {/* UNAUTHENTICATED CLEAN-SLATE ENTRY (Zero Cross-Tenant Leakage, Zero Demo Data) */}
        {!loading && !workspace?.authenticated && (
          <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-6 items-start max-w-5xl mx-auto">
            {/* Left: Initialize a New Real Project */}
            <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-6 sm:p-8 shadow-sm">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-2xl bg-[#1D1D1F] text-white flex items-center justify-center">
                  <FolderPlus className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-lg font-semibold tracking-tight">Initialize a Governed Project</h1>
                  <p className="text-xs text-black/55">
                    Clean zero-state workspace. Adaptive controls scale from a family home to Mega-EPC.
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateProject} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Project Name
                    </label>
                    <input
                      required
                      type="text"
                      value={newProjName}
                      onChange={(e) => setNewProjName(e.target.value)}
                      placeholder="Enter real project or site name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Project Scale Tier
                    </label>
                    <select
                      value={newProjTier}
                      onChange={(e) => setNewProjTier(e.target.value as ScaleTier)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                    >
                      <option value="HOME_VILLA">Home / Villa (Guided Photos, Zero PLC)</option>
                      <option value="COMMERCIAL_MIDRISE">Commercial / Mid-Rise (GFC + NABL + 3D)</option>
                      <option value="MEGA_EPC">Mega-EPC / Infra (Full PLC, ULIP, EVM)</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Contract Budget (INR)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={newProjBudget}
                      onChange={(e) => setNewProjBudget(e.target.value)}
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm tabular-nums focus:outline-none focus:border-black/35"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Your Name
                    </label>
                    <input
                      required
                      type="text"
                      value={founderName}
                      onChange={(e) => setFounderName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Your Role
                    </label>
                    <select
                      value={founderRole}
                      onChange={(e) => setFounderRole(e.target.value as Role)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                    >
                      {(Object.keys(ROLE_META) as Role[]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_META[r].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {["ARCHITECT", "SEOR", "MEP_ENGINEER"].includes(founderRole) && (
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Professional License / Registration ID
                    </label>
                    <input
                      type="text"
                      value={founderLicense}
                      onChange={(e) => setFounderLicense(e.target.value)}
                      placeholder="COA / Structural / MEP Registration Number"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="w-full py-2.5 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold cursor-pointer shadow-sm"
                >
                  {busyAction === "CREATE_PROJECT" ? "Creating Clean Workspace…" : "Initialize Clean Workspace"}
                </button>
              </form>
            </section>

            {/* Right: Claim Role-Locked Invite Link */}
            <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-6 sm:p-8 shadow-sm space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600/12 text-emerald-800 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold tracking-tight">Join via Role Invite</h2>
                  <p className="text-xs text-black/55">
                    Architects, Engineers, Contractors & Supervisors sign in strictly to their assigned authority.
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void claimInviteToken(inviteInput);
                }}
                className="space-y-3"
              >
                <input
                  required
                  type="text"
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  placeholder="Paste invite link or token from project owner"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs font-mono focus:outline-none focus:border-black/35"
                />
                <button
                  type="submit"
                  disabled={busyAction !== null || !inviteInput.trim()}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
                >
                  {busyAction === "CLAIM_INVITE" ? "Verifying Invite…" : "Unlock My Role Session"}
                </button>
              </form>
            </section>
          </div>
        )}

        {/* TEAM & 1-TAP ROLE INVITE ROSTER (Owner / Architect / QS Only) */}
        {workspace?.authenticated && isTeamAdmin && showTeamPanel && (
          <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-4 h-4 text-black/75" />
                <h2 className="text-sm font-semibold">Team Authority Roster & 1-Tap Role Invites</h2>
              </div>
              <button onClick={() => setShowTeamPanel(false)} className="text-xs text-black/50 hover:text-black cursor-pointer">
                Close
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {(workspace.members || []).map((m) => (
                <div key={m.actor_id} className="rounded-2xl bg-[#F5F5F7] p-3.5 border border-black/[0.05] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        {roleIcon(m.role)} {m.display_name}
                      </div>
                      <div className="text-[11px] text-black/55 mt-0.5">
                        {ROLE_META[m.role].label}
                        {m.license_ref ? ` • ${m.license_ref}` : ""}
                      </div>
                    </div>
                    <button
                      onClick={() => void mintInviteForExisting(m.actor_id)}
                      disabled={busyAction !== null}
                      className="px-2.5 py-1.5 rounded-xl bg-white border border-black/10 hover:bg-black/[0.04] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Mint Invite Link
                    </button>
                  </div>
                  {inviteLinksByActor[m.actor_id] && (
                    <div className="space-y-1.5">
                      <div className="rounded-xl bg-white border border-emerald-500/30 px-2.5 py-1.5 text-[10px] font-mono text-emerald-900 break-all">
                        {inviteLinksByActor[m.actor_id]}
                      </div>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          `Quadillar LiveView Invite — ${workspace.project?.project_name || "Project"}\nRole: ${ROLE_META[m.role].label}\nTap to open your verified workspace: ${inviteLinksByActor[m.actor_id]}`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                      >
                        <MessageCircle className="w-3 h-3" /> Share on WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddMember} className="pt-3 border-t border-black/[0.06] grid sm:grid-cols-4 gap-2.5">
              <input
                required
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Collaborator name"
                className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs focus:outline-none"
              />
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as Role)}
                className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs focus:outline-none"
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
                className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={busyAction !== null}
                className="px-4 py-2 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold cursor-pointer"
              >
                Add & Mint Invite
              </button>
            </form>

            <div className="pt-3 border-t border-black/[0.06] flex justify-end">
              <button
                disabled={busyAction !== null}
                onClick={() => {
                  if (window.confirm("Delete this project and all its private evidence permanently?")) {
                    void runAction("Delete Project", { action: "DELETE_PROJECT" });
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Wipe Project & Storage
              </button>
            </div>
          </section>
        )}

        {/* AUTHENTICATED ROLE-LOCKED WORKSPACE */}
        {workspace?.authenticated && workspace.project && workspace.laymanSummary && viewer && (
          <>
            <section className="rounded-3xl bg-white/90 backdrop-blur-xl border border-black/[0.07] p-6 shadow-[0_2px_20px_rgba(0,0,0,0.03)]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${trafficBadge(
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
                        ? "Safety Hold Active — Escrow Protected"
                        : "Verification In Progress"}
                    </span>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-black/[0.04] text-black/65 font-medium">
                      {workspace.project.scale_tier.replace("_", " ")}
                    </span>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-black/[0.04] text-black/65 font-medium">
                      {ROLE_META[viewerRole].outlook}
                    </span>
                  </div>

                  <h1 className="text-2xl font-semibold tracking-tight mt-3">{workspace.project.project_name}</h1>
                  <p className="text-sm text-black/60 mt-1">{ROLE_META[viewerRole].helper}</p>
                </div>

                {!isSupervisorFieldMode && (
                  <div className="flex flex-wrap items-stretch gap-3">
                    <div className="rounded-2xl bg-[#F5F5F7] px-4 py-3 border border-black/[0.05] min-w-[170px]">
                      <div className="text-[11px] text-black/50 font-medium flex items-center gap-1">
                        <IndianRupee className="w-3 h-3" /> Protected in Escrow
                      </div>
                      <div className="text-xl font-semibold tracking-tight tabular-nums mt-0.5">
                        {formatInr(workspace.laymanSummary.moneySafeInEscrowInr)}
                      </div>
                      <div className="text-[11px] text-black/50 mt-0.5">{workspace.laymanSummary.stagesCleared}</div>
                    </div>

                    <div className="rounded-2xl bg-[#F5F5F7] px-4 py-3 border border-black/[0.05] min-w-[165px]">
                      <div className="text-[11px] text-black/50 font-medium flex items-center gap-1">
                        <FileCheck2 className="w-3 h-3" /> Active GFC Drawing
                      </div>
                      <div className="text-sm font-semibold mt-1">
                        {activeStructDrawing
                          ? `${activeStructDrawing.drawing_code} • Rev ${activeStructDrawing.revision_no}`
                          : "Awaiting Freeze"}
                      </div>
                      <div className="text-[11px] text-black/50 font-mono mt-0.5">
                        {activeStructDrawing ? `${activeStructDrawing.file_sha256.slice(0, 12)}…` : "No active GFC"}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Navigation Pills: Stage Gates vs Owner Wall X-Ray Vault */}
              <div className="mt-5 pt-4 border-t border-black/[0.05] flex flex-wrap items-center justify-between gap-3">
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
                  {["HOMEOWNER", "ARCHITECT", "SEOR"].includes(viewerRole) && (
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
                    className="p-1.5 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] text-black/70 cursor-pointer"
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
                  <WifiOff className="w-4 h-4 text-amber-700" />
                  <span>
                    {isOffline
                      ? `Offline Mode Active — ${offlineQueue.length} photo(s) queued safely on this device.`
                      : `${offlineQueue.length} offline field photo(s) ready to sync to private storage.`}
                  </span>
                </div>
                {!isOffline && offlineQueue.length > 0 && (
                  <button
                    onClick={() => void syncOfflineQueue()}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                  >
                    Sync Now
                  </button>
                )}
              </div>
            )}

            {/* DYNAMIC PER-FLOOR / WING COMPOSER */}
            {showFloorModal && ["HOMEOWNER", "ARCHITECT", "SEOR"].includes(viewerRole) && (
              <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-5 shadow-sm flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/50 mb-1">
                    Floor / Wing / Zone Name
                  </label>
                  <input
                    type="text"
                    value={newFloorLabel}
                    onChange={(e) => setNewFloorLabel(e.target.value)}
                    placeholder="e.g. Second Floor, Terrace Slab, Wing B"
                    className="w-full px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs focus:outline-none"
                  />
                </div>
                <div className="w-44">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/50 mb-1">
                    Floor Escrow (INR, opt.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newFloorBudget}
                    onChange={(e) => setNewFloorBudget(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs tabular-nums focus:outline-none"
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
                  className="px-4 py-2 rounded-xl bg-[#1D1D1F] disabled:opacity-40 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                >
                  Add Structural + MEP Gates
                </button>
              </section>
            )}

            {/* OWNER WALL X-RAY VAULT TAB */}
            {activeTab === "XRAY_VAULT" && (
              <section className="rounded-3xl bg-white/95 border border-black/[0.07] p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold tracking-tight flex items-center gap-2">
                    <ScanLine className="w-4 h-4 text-sky-600" /> Permanent Wall & Slab X-Ray Vault
                  </h2>
                  <p className="text-xs text-black/60 mt-1">
                    Every concealed plumbing, electrical conduit, and waterproofing proof uploaded in Stage 4 is preserved privately by room/zone so you always know what sits behind finished walls.
                  </p>
                </div>

                {!workspace.xrayVault || workspace.xrayVault.length === 0 ? (
                  <div className="rounded-2xl bg-[#F5F5F7] p-8 text-center text-xs text-black/50">
                    No concealed service photos archived yet. Once Stage 4 photos are uploaded, they appear here automatically.
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {workspace.xrayVault.map((item) => (
                      <button
                        key={item.asset_id}
                        onClick={() => setLightboxAsset(item)}
                        className="text-left rounded-2xl overflow-hidden bg-[#F5F5F7] border border-black/[0.07] hover:border-black/25 transition cursor-pointer"
                      >
                        {item.signed_url && item.mime_type.startsWith("image/") ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={item.signed_url} alt={item.file_name} className="w-full h-40 object-cover" />
                        ) : (
                          <div className="h-40 flex items-center justify-center text-xs text-black/45">Document</div>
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
                      className="rounded-3xl bg-white/90 backdrop-blur-xl border border-black/[0.07] p-5 shadow-[0_1px_12px_rgba(0,0,0,0.025)] space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1.5 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-black/45">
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
                                ? "Paused — Fix Required"
                                : pv.status === "IN_REVIEW"
                                ? "Pending Sign-Off"
                                : "Awaiting Site Proof"}
                            </span>
                            {openPinCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/12 text-rose-700">
                                <MapPin className="w-3 h-3" /> {openPinCount} Fault Pin(s)
                              </span>
                            )}
                          </div>

                          <h2 className="text-[17px] font-semibold tracking-tight">{lv.headline}</h2>
                          <p className="text-sm text-black/65 leading-relaxed">{lv.plainExplanation}</p>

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
                          <div className="flex flex-col items-end gap-2 min-w-[190px]">
                            {!isDrawingGate && (
                              <div className="text-right">
                                <div className="text-[11px] text-black/45 font-medium">Stage Escrow</div>
                                <div className="text-lg font-semibold tabular-nums">{formatInr(lv.moneyProtectedInr)}</div>
                                {isBudgetAdmin && pv.status !== "APPROVED" && (
                                  <div className="mt-1.5 flex items-center justify-end gap-1">
                                    <input
                                      type="number"
                                      min="0"
                                      value={budgetDraftByGate[gate.gateId] ?? ""}
                                      onChange={(e) =>
                                        setBudgetDraftByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                      }
                                      placeholder="Set INR"
                                      className="w-24 px-2 py-1 rounded-lg bg-[#F5F5F7] border border-black/10 text-[11px] tabular-nums focus:outline-none"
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
                                      className="px-2 py-1 rounded-lg bg-black/[0.07] hover:bg-black/[0.12] text-[11px] font-medium cursor-pointer"
                                    >
                                      Save
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                            <div className="text-right text-[11px] text-black/50">
                              Sign-off authority:{" "}
                              <span className="font-semibold text-black/80">{pv.requiredApproverRoles.join(" + ")}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Real Visual Evidence Gallery (Click Any Photo for Zoomable Fault Pin-Drop Lightbox) */}
                      {gate.media && gate.media.length > 0 && (
                        <div className="pt-2">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-black/45 mb-2">
                            Verified Visual Proof ({gate.media.length}) —{" "}
                            {canAnnotatePins ? "Click any photo to inspect or drop red fault pins" : "Click any photo to inspect"}
                          </div>
                          <div className="flex items-center gap-3 overflow-x-auto pb-1">
                            {gate.media.map((m) => {
                              const unresolved = (m.fault_pins || []).filter((p) => !p.resolved).length;
                              return (
                                <button
                                  key={m.asset_id}
                                  onClick={() => setLightboxAsset(m)}
                                  className="shrink-0 w-36 rounded-2xl overflow-hidden border border-black/10 hover:border-black/35 bg-[#F5F5F7] text-left transition cursor-pointer relative"
                                >
                                  {m.signed_url && m.mime_type.startsWith("image/") ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img src={m.signed_url} alt={m.file_name} className="w-36 h-24 object-cover" />
                                  ) : (
                                    <div className="w-36 h-24 flex items-center justify-center text-[11px] text-black/50 font-mono">
                                      PDF Blueprint
                                    </div>
                                  )}
                                  {unresolved > 0 && (
                                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow">
                                      {unresolved} pin
                                    </span>
                                  )}
                                  <div className="p-2">
                                    <div className="text-[11px] font-medium truncate">{m.room_or_zone}</div>
                                    <div className="text-[10px] text-black/45 truncate">{m.file_name}</div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Role-Specific Controls */}
                      <div className="pt-3 border-t border-black/[0.06]">
                        {isDrawingGate ? (
                          canFreezeDrawing ? (
                            <div className="flex flex-wrap items-center gap-2.5">
                              <input
                                type="text"
                                value={drawingCode}
                                onChange={(e) => setDrawingCode(e.target.value.toUpperCase())}
                                placeholder="STR-S1"
                                className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs w-32 font-mono"
                              />
                              <select
                                value={drawingDiscipline}
                                onChange={(e) => setDrawingDiscipline(e.target.value as any)}
                                className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs"
                              >
                                <option value="STRUCTURAL">Structural (SEOR)</option>
                                <option value="ARCHITECTURAL">Architectural</option>
                                <option value="MEP">MEP</option>
                              </select>
                              <label className="px-3 py-2 rounded-xl bg-[#F5F5F7] hover:bg-black/[0.07] border border-black/10 text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                {uploadedBlueprintName || "Upload Blueprint (.pdf / .png / .jpg)"}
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
                                className="px-4 py-2 rounded-xl bg-[#1D1D1F] disabled:opacity-40 hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" /> Freeze Active GFC
                              </button>
                            </div>
                          ) : (
                            <div className="text-xs text-black/55 flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-black/45" />
                              Blueprint freeze authority is locked to licensed consultants.
                            </div>
                          )
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2.5">
                              {canSubmit && pv.status !== "APPROVED" && (
                                <>
                                  <input
                                    type="text"
                                    value={roomByGate[gate.gateId] || ""}
                                    onChange={(e) => setRoomByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))}
                                    placeholder="Room / Zone (e.g. Master Bath / Slab 1)"
                                    className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs w-52 focus:outline-none"
                                  />
                                  <label className="px-3.5 py-2 rounded-xl bg-[#F5F5F7] hover:bg-black/[0.07] border border-black/10 text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                                    <Camera className="w-3.5 h-3.5" />
                                    Upload Site Photo
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp,application/pdf"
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
                                  <input
                                    type="text"
                                    value={proofNotesByGate[gate.gateId] || ""}
                                    onChange={(e) =>
                                      setProofNotesByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                    }
                                    placeholder="Work / fix notes…"
                                    className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs w-44 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={transcribingGateId === gate.gateId}
                                    onClick={() => void toggleVoiceNote(gate.gateId, lv.headline)}
                                    title="Record Hindi / Hinglish / English voice note"
                                    className={`px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer border transition ${
                                      recordingGateId === gate.gateId
                                        ? "bg-rose-600 border-rose-600 text-white animate-pulse"
                                        : "bg-[#F5F5F7] hover:bg-black/[0.08] border-black/10 text-black/75"
                                    }`}
                                  >
                                    {recordingGateId === gate.gateId ? (
                                      <>
                                        <Square className="w-3 h-3" /> Stop
                                      </>
                                    ) : (
                                      <>
                                        <Mic className="w-3.5 h-3.5" />
                                        {transcribingGateId === gate.gateId ? "…" : "Voice"}
                                      </>
                                    )}
                                  </button>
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
                                    className="px-4 py-2 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold cursor-pointer"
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
                                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Sign Off & Approve
                                  </button>
                                  <input
                                    type="text"
                                    value={rejectRemarksByGate[gate.gateId] || ""}
                                    onChange={(e) =>
                                      setRejectRemarksByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                    }
                                    placeholder="Required rectification instruction…"
                                    className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs w-60 focus:outline-none"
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
                                    className="px-4 py-2 rounded-xl bg-rose-600 disabled:opacity-40 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" /> Hold & Lock Escrow
                                  </button>
                                </>
                              )}

                              {pv.status === "IN_REVIEW" && !isAuthorizedApprover && (
                                <div className="text-xs text-black/55 flex items-center gap-1.5">
                                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                                  Sign-off is locked exclusively to{" "}
                                  <strong className="text-black/80">{pv.requiredApproverRoles.join(" + ")}</strong>.
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {pv.status === "APPROVED" && !isSupervisorFieldMode && (
                                <button
                                  onClick={() => setCertGate(gate)}
                                  className="px-3.5 py-2 rounded-xl bg-black/[0.05] hover:bg-black/[0.10] text-black/80 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <FileBadge2 className="w-3.5 h-3.5" /> Signed Cert (PDF)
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
                                className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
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
                        <div className="pt-3 border-t border-dashed border-black/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono text-black/55">
                          <div>
                            <span className="text-black/35">GATE:</span> {pv.gateType}
                          </div>
                          <div>
                            <span className="text-black/35">SIGN-OFFS:</span> {pv.approvedByRoles.length}/
                            {pv.requiredApproverRoles.length}
                          </div>
                          <div>
                            <span className="text-black/35">GFC SHA:</span>{" "}
                            {pv.activeDrawingSha256 ? `${pv.activeDrawingSha256.slice(0, 12)}…` : "N/A"}
                          </div>
                          <div>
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

      {/* Zoomable Visual Proof Lightbox with Fault Pin-Drop */}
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
