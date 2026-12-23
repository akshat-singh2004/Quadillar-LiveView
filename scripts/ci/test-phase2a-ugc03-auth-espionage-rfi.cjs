/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const ROOT = process.cwd();
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  let mapped = request.startsWith("@/") ? path.join(ROOT, request.slice(2)) : request;
  if (mapped.startsWith(".") || path.isAbsolute(mapped)) {
    const base = mapped.startsWith(".") && parent ? path.resolve(path.dirname(parent.filename), mapped) : mapped;
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    }
  }
  return origResolve.call(this, mapped, parent, isMain, options);
};
require.extensions[".ts"] = function (mod, filename) {
  const src = fs.readFileSync(filename, "utf8");
  const out = ts.transpileModule(src, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  mod._compile(out.outputText, filename);
};

process.env.V2_SESSION_SECRET = "ugc03-phase2-ephemeral-test-secret-9f8e7d6c5b4a";

const { signAccountToken, verifyAccountToken } = require("@/lib/v2/accountAuth");
const { signV2Session, verifyV2SessionToken } = require("@/lib/v2/sessionAuth");
const { getDefaultCapabilitiesForMember, getContextualRoleLabel } = require("@/lib/v2/rbacEngine");
const {
  buildDefaultStageGates,
  validateScaleProof,
  authorizeGateReview,
  sha256Canonical: authSha256,
} = require("@/lib/v2/authorityEngine");
const { buildBcf3Package } = require("@/lib/v2/bcf3Engine");
const { analyzeFieldIngressSemantic } = require("@/lib/v2/semanticFieldIntake");

const results = [];
async function runCheck(id, title, fn) {
  try {
    const { pass, detail } = await fn();
    results.push({ id, title, pass, detail });
    console.log(`  [${pass ? "PASS" : "FAIL"}] ${id} :: ${title}\n         -> ${detail}`);
  } catch (err) {
    results.push({ id, title, pass: false, detail: `THREW: ${err.message}` });
    console.log(`  [FAIL] ${id} :: ${title}\n         -> THREW: ${err.message}`);
  }
}

(async () => {
  console.log("=== PHASE 2A (HARDENED): UGC-03 LOGINS, VERIFICATION MATRIX, ESPIONAGE DEFENSE & WHOLE-LANGUAGE INGRESS ===\n");

  const PROJECT_ID = "mm3-cbs-ugc-03";

  const rajeshToken = await signAccountToken({
    userId: "usr-rajesh-mmrcl",
    email: "rajesh.kulkarni@mmrcl.gov.in",
    fullName: "Rajesh Kulkarni",
    phone: "+919820011111",
    designationCode: "EMPLOYER_PD",
    designationLabel: "Project Director (MMRCL)",
    mappedRole: "HOMEOWNER",
    consoleAccess: true,
    organizationName: "Mumbai Metro Rail Corporation Ltd",
    credentialNumber: "MMRCL-PD-03",
    verificationStatus: "VERIFIED_PRO",
  });
  const rameshSession = signV2Session({
    projectId: PROJECT_ID,
    actorId: "act-ramesh-sup",
    role: "SUPERVISOR",
    displayName: "Ramesh Yadav (Worli Shaft)",
    authorityTier: "MEMBER",
    consoleAccess: false,
  });
  const rivalSession = signV2Session({
    projectId: "rival-apex-line4",
    actorId: "act-mole-apex",
    role: "HOMEOWNER",
    displayName: "Apex Infra Mole",
    authorityTier: "PRIMARY_OWNER",
    consoleAccess: true,
  });

  await runCheck("P2A.1", "Real Stakeholder Login & MEGA_EPC Role Contextualization (Rajesh Kulkarni)", async () => {
    const acc = await verifyAccountToken(rajeshToken);
    const label = getContextualRoleLabel("HOMEOWNER", "MEGA_EPC");
    return {
      pass: acc?.email === "rajesh.kulkarni@mmrcl.gov.in" && label === "Employer / Authority",
      detail: `verifiedUser=${acc?.fullName} (${acc?.verificationStatus}) | contextualRole=${label}`,
    };
  });

  await runCheck("P2A.2", "Stakeholder Verification Matrix (Field Supervisor vs JICA Lender Auditor vs EPC Contractor)", async () => {
    const supCaps = getDefaultCapabilitiesForMember("SUPERVISOR", "Site Supervisor");
    const lenderCaps = getDefaultCapabilitiesForMember("QS_FINANCE", "JICA Lender Technical Auditor");
    const contractorCaps = getDefaultCapabilitiesForMember("CONTRACTOR", "EPC JV Billing Manager");
    const ramesh = verifyV2SessionToken(rameshSession);

    const pass =
      supCaps.length === 1 &&
      supCaps[0] === "LOG_FIELD_DPR_WHATSAPP" &&
      ramesh?.consoleAccess === false &&
      !lenderCaps.includes("AUTHORIZE_PAYOUT") &&
      !lenderCaps.includes("CERTIFY_EMB_AND_RABILL") &&
      lenderCaps.includes("VIEW_WAR_ROOM_AND_DOSSIER") &&
      !contractorCaps.includes("RESOLVE_NCR_LIEN") &&
      !contractorCaps.includes("AUTHORIZE_PAYOUT");
    return {
      pass,
      detail: `SUP=${JSON.stringify(supCaps)} | LENDER=${JSON.stringify(lenderCaps)} | CONTRACTOR=${JSON.stringify(contractorCaps)}`,
    };
  });

  await runCheck("P2A.3", "MEGA_EPC Proof Verification (Blocks Duplicate Photos & Unverified Concrete Pour)", async () => {
    const dupPhotoRes = validateScaleProof("MEGA_EPC", "PRE_POUR_STEEL", {
      photoHashes: ["sha256-same-photo-hash-1", "sha256-same-photo-hash-1"],
    });
    const noNablRes = validateScaleProof("MEGA_EPC", "CONCRETE_QUALITY", {
      photoHashes: ["sha256-photo-a", "sha256-photo-b"],
    });
    const validNablRes = validateScaleProof("MEGA_EPC", "CONCRETE_QUALITY", {
      photoHashes: ["sha256-photo-a", "sha256-photo-b"],
      nablUlr: "TC-6842-2600004918F",
    });
    return {
      pass: !dupPhotoRes.ok && !noNablRes.ok && validNablRes.ok,
      detail: `dupPhotosBlocked=${!dupPhotoRes.ok} | missingNablBlocked=${!noNablRes.ok} | validNablPassed=${validNablRes.ok}`,
    };
  });

  await runCheck("P2A.4", "Life-Safety Lock & Separation of Duties (Employer Blocked from Overriding SEOR)", async () => {
    const gates = buildDefaultStageGates(PROJECT_ID, "MEGA_EPC", 25578400000);
    const steelGate = {
      ...gates.find((g) => g.gate_type === "PRE_POUR_STEEL"),
      status: "IN_REVIEW",
      submission_actor_id: "act-vikram-contractor",
    };

    const selfApprove = authorizeGateReview({
      gate: steelGate,
      actorId: "act-vikram-contractor",
      actorRole: "CONTRACTOR",
      decision: "APPROVE",
    });
    const employerOverride = authorizeGateReview({
      gate: steelGate,
      actorId: "usr-rajesh-mmrcl",
      actorRole: "HOMEOWNER",
      decision: "APPROVE",
    });
    const seorApprove = authorizeGateReview({
      gate: steelGate,
      actorId: "act-meera-seor",
      actorRole: "SEOR",
      decision: "APPROVE",
    });

    return {
      pass: !selfApprove.ok && !employerOverride.ok && employerOverride.code === "LIFE_SAFETY_LOCK" && seorApprove.ok,
      detail: `selfApprove=${selfApprove.code} | employerOverride=${employerOverride.code} | seorApprove=${seorApprove.ok}`,
    };
  });

  await runCheck("P2A.5", "Out-of-Scope Temp Gangplank & Water Main RFI (BCF 3.0 + Dual-Sign Variation Lock)", async () => {
    const { meta: bcf } = buildBcf3Package(PROJECT_ID, [
      {
        title: "TEMP-WORKS: Worli Naka Gate-3 Overhead Pedestrian Gangplank & Acoustic Shroud",
        description: "Out-of-scope BMC & Resident Association emergency access request during monsoon cut-and-cover excavation. Tied to IS 875 Wind PTW and VO-04 rate analysis.",
        topicType: "Request",
        topicStatus: "Open",
        priority: "High",
        author: "Ramesh Yadav (Worli Shaft)",
        assignedTo: "Dr. Meera Deshmukh (PMC / SEOR)",
        stage: "Temporary Works / Non-Permanent BIM",
        labels: ["TEMP_GANGPLANK", "OUT_OF_SCOPE_VO", "IS875_WIND_LINKED"],
        ifcGlobalIds: ["3vB2YO$r54$x1"],
      },
      {
        title: "RFI-UGC03-042: Uncharted 1930s Cast-Iron Municipal Water Main at D-WALL-14",
        description: "Struck during grab excavation at Ch. 11+420. Excavation paused pending BMC diversion instruction & Employer-Compensable hindrance entry.",
        topicType: "Request",
        topicStatus: "Open",
        priority: "Critical",
        author: "Ramesh Yadav (Worli Shaft)",
        assignedTo: "Rajesh Kulkarni (MMRCL)",
        stage: "Utility Shifting RFI",
        labels: ["RFI", "EMPLOYER_HINDRANCE", "D-WALL-14"],
        ifcGlobalIds: ["3vB2YO$r54$x1"],
      },
    ]);

    const gates = buildDefaultStageGates(PROJECT_ID, "MEGA_EPC", 25578400000);
    const voGate = {
      ...gates.find((g) => g.gate_type === "VARIATION_EXTRA_WORK"),
      status: "IN_REVIEW",
      submission_actor_id: "act-vikram-contractor",
    };
    const contractorSelfVo = authorizeGateReview({
      gate: voGate,
      actorId: "act-vikram-contractor",
      actorRole: "CONTRACTOR",
      decision: "APPROVE",
    });
    const archBlockedOnMega = authorizeGateReview({
      gate: voGate,
      actorId: "act-meera-arch",
      actorRole: "ARCHITECT",
      decision: "APPROVE",
    });
    const pmcVoCheck = authorizeGateReview({
      gate: voGate,
      actorId: "act-meera-qs",
      actorRole: "QS_FINANCE",
      decision: "APPROVE",
    });
    const employerVoCheck = authorizeGateReview({
      gate: voGate,
      actorId: "usr-rajesh-mmrcl",
      actorRole: "HOMEOWNER",
      decision: "APPROVE",
    });

    return {
      pass: bcf.topicCount === 2 && bcf.byteLength > 200 && !contractorSelfVo.ok && !archBlockedOnMega.ok && pmcVoCheck.ok && employerVoCheck.ok,
      detail: `bcfTopics=${bcf.topicCount} (${bcf.byteLength}B) | contractorSelfVO=${contractorSelfVo.code} | archBlockedOnMega=${archBlockedOnMega.code} | dualApproval(QS+Employer)=${pmcVoCheck.ok && employerVoCheck.ok}`,
    };
  });

  await runCheck("P2A.6", "ATTACK 1 (Apex Infra): Cookie Tampering (Role Escalation + Project Pivot)", async () => {
    const [body, sig] = rameshSession.split(".");
    const decoded = JSON.parse(Buffer.from(body.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    decoded.role = "HOMEOWNER";
    decoded.consoleAccess = true;
    const tamperedBody = Buffer.from(JSON.stringify(decoded))
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const forgedSession = verifyV2SessionToken(`${tamperedBody}.${sig}`);
    const rivalParsed = verifyV2SessionToken(rivalSession);
    const b64u = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const lastIdx = b64u.indexOf(rajeshToken.slice(-1));
    const malleableAccToken = rajeshToken.slice(0, -1) + b64u[(lastIdx + 1) % 64];
    const forgedAccount = await verifyAccountToken(malleableAccToken);
    return {
      pass: forgedSession === null && forgedAccount === null && rivalParsed?.projectId === "rival-apex-line4",
      detail: `tamperedSessionRejected=${forgedSession === null} | bitFlippedAccountRejected=${forgedAccount === null} | rivalTenantPinnedTo=${rivalParsed?.projectId}`,
    };
  });

  await runCheck("P2A.7", "ATTACK 2 (Apex Infra): Public /api/verify-artifact Hardened (No select('*'), No Fallback, Rate-Limited)", async () => {
    const src = fs.readFileSync("app/api/verify-artifact/route.ts", "utf8");
    const hasSelectStar = /\.select\(\s*["']\*["']\s*\)/.test(src);
    const hasFallback = /fallbackGate/i.test(src);
    const hasRateLimit = /checkRateLimit/.test(src);
    const hasStrictHex = /\[a-f0-9\]\{12,64\}/.test(src);
    return {
      pass: !hasSelectStar && !hasFallback && hasRateLimit && hasStrictHex,
      detail: `noSelectStar=${!hasSelectStar} | noProjectFallback=${!hasFallback} | rateLimited=${hasRateLimit} | min12CharHex=${hasStrictHex}`,
    };
  });

  await runCheck("P2A.8", "ATTACK 3 (Apex Infra): Auth Secret Never Falls Back to Browser-Exposed Anon Key", async () => {
    const accSrc = fs.readFileSync("lib/v2/accountAuth.ts", "utf8");
    const sesSrc = fs.readFileSync("lib/v2/sessionAuth.ts", "utf8");
    const usesPublicKey =
      /NEXT_PUBLIC_SUPABASE_(?:ANON|PUBLISHABLE)_KEY/.test(accSrc) ||
      /NEXT_PUBLIC_SUPABASE_(?:ANON|PUBLISHABLE)_KEY/.test(sesSrc);
    const failsClosedInProd = /SECURITY_MISCONFIG/.test(accSrc) && /SECURITY_MISCONFIG/.test(sesSrc);
    return {
      pass: !usesPublicKey && failsClosedInProd,
      detail: `zeroPublicKeyFallback=${!usesPublicKey} | prodFailClosed=${failsClosedInProd}`,
    };
  });

  await runCheck("P2A.9", "Stage Gate Proof Hashing (authorityEngine.sha256Canonical JSONB Key-Order Stability)", async () => {
    const h1 = authSha256({ gateId: "g3", nablUlr: "TC-6842", photoHashes: ["a", "b"] });
    const h2 = authSha256({ photoHashes: ["a", "b"], gateId: "g3", nablUlr: "TC-6842" });
    return {
      pass: h1 === h2,
      detail: `hash1=${h1.slice(0, 14)} === hash2=${h2.slice(0, 14)}`,
    };
  });

  // Whole-language colloquial Hinglish & implicit intent tests (tested offline-safe without needing network)
  await runCheck("P2A.10", "Whole-Language Ingress: Mumbai Slang ('teen peti rok lo') + Implicit Seepage/Corrosion", async () => {
    const res = await analyzeFieldIngressSemantic({
      text: "Bhaiya Worli D-WALL-14 slab ke neeche se paani aa raha hai aur sariya ka jang dikh raha hai, teen peti rok lo contractor ka",
      allowAi: false,
    });
    return {
      pass:
        res.captureType === "NCR_DEFECT" &&
        res.withholdingLienInr === 300000 &&
        res.rippleTargets?.includes("QUALITY_NCR_LIEN"),
      detail: `type=${res.captureType} | lien=₹${res.withholdingLienInr} | tags=${JSON.stringify(res.defectTags)} | ripples=${JSON.stringify(res.rippleTargets)}`,
    };
  });

  await runCheck("P2A.11", "Whole-Language Ingress: Natural BMC Pedestrian Gangplank Request (Zero Static 'RFI'/'Gangplank' Words)", async () => {
    const res = await analyzeFieldIngressSemantic({
      text: "BMC wale aaye hain, bole Worli gate 3 ke upar logon ke chalne ka rasta banao, barish mein kichad bahut hai",
      allowAi: false,
    });
    return {
      pass:
        res.captureType === "SAFETY_OBSERVATION" &&
        res.scopeClassification === "TEMPORARY_WORKS" &&
        res.rippleTargets?.includes("BIM_BCF_RFI") &&
        res.rippleTargets?.includes("COMMERCIAL_VO"),
      detail: `scope=${res.scopeClassification} | ripples=${JSON.stringify(res.rippleTargets)} | strategy=${res.overcomeStrategy?.slice(0, 72)}...`,
    };
  });

  await runCheck("P2A.12", "Whole-Language Ingress: Implicit High-Wind Crane Swing (Zero 'Cyclone'/'Stop-Work' Words)", async () => {
    const res = await analyzeFieldIngressSemantic({
      text: "Subah se hawa bahut tez chal rahi hai, upar hook hil raha hai, operator load nahi utha sakta",
      allowAi: false,
    });
    return {
      pass:
        res.captureType === "SAFETY_OBSERVATION" &&
        res.withholdingLienInr === 0 &&
        res.rippleTargets?.includes("SAFETY_PTW") &&
        res.rippleTargets?.includes("SCHEDULE_HINDRANCE"),
      detail: `type=${res.captureType} | lien=₹${res.withholdingLienInr} | ripples=${JSON.stringify(res.rippleTargets)}`,
    };
  });

  const passed = results.filter((r) => r.pass).length;
  console.log(`\n=== PHASE 2A HARDENED SCORE: ${passed}/${results.length} PASSED ===`);
  if (passed !== results.length) process.exit(1);
})();
