import { sha256Canonical } from "@/lib/v2/safeIngestion";
import crypto from "node:crypto";

export interface IfcElementRecord {
  stepId: number;
  entityType: string;
  globalId: string;
  name: string;
  objectType: string;
  tag: string;
  properties: Record<string, string>;
}

export interface IdsRuleViolation {
  ruleId: string;
  severity: "CRITICAL" | "ADVISORY";
  entityType: string;
  globalId: string;
  elementName: string;
  requirement: string;
}

export interface IdsRuleSummary {
  ruleId: string;
  title: string;
  severity: "CRITICAL" | "ADVISORY";
  applicableCount: number;
  passedCount: number;
  failedCount: number;
  status: "PASS" | "FAIL" | "NOT_APPLICABLE";
}

export interface IfcRevisionDiff {
  prevSha256: string;
  addedCount: number;
  removedCount: number;
  renamedCount: number;
  addedSample: Array<{ globalId: string; entityType: string; name: string }>;
  removedSample: Array<{ globalId: string; entityType: string; name: string }>;
  renamedSample: Array<{ globalId: string; entityType: string; from: string; to: string }>;
}

export interface IfcIdsAuditResult {
  engine: "QUADILLAR_IFC_IDS_V1";
  schema: string;
  sha256: string;
  elementCounts: Record<string, number>;
  totalTrackedElements: number;
  idsAudit: {
    standard: "buildingSMART IDS 1.0 (Quadillar RCC / ISO 19650 Profile)";
    compliancePct: number;
    criticalFailures: number;
    advisoryFailures: number;
    gateVerdict: "GFC_READY" | "IDS_HOLD";
    rules: IdsRuleSummary[];
    violationsSample: IdsRuleViolation[];
  };
  revisionDiff: IfcRevisionDiff | null;
  reportSha256: string;
}

const TRACKED_TYPES = new Set([
  "IFCWALL",
  "IFCWALLSTANDARDCASE",
  "IFCSLAB",
  "IFCBEAM",
  "IFCCOLUMN",
  "IFCFOOTING",
  "IFCDOOR",
  "IFCWINDOW",
  "IFCSTAIR",
  "IFCBUILDINGSTOREY",
]);

const RCC_STRUCTURAL_TYPES = new Set(["IFCCOLUMN", "IFCBEAM", "IFCSLAB", "IFCFOOTING"]);
const WALL_TYPES = new Set(["IFCWALL", "IFCWALLSTANDARDCASE"]);

function splitStepArgs(raw: string): string[] {
  const args: string[] = [];
  let current = "";
  let depth = 0;
  let inQuote = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "'") {
      if (inQuote && raw[i + 1] === "'") {
        current += "''";
        i++;
        continue;
      }
      inQuote = !inQuote;
      current += ch;
    } else if (!inQuote && ch === "(") {
      depth++;
      current += ch;
    } else if (!inQuote && ch === ")") {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if (!inQuote && depth === 0 && ch === ",") {
      args.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0 || raw.endsWith(",")) {
    args.push(current.trim());
  }
  return args;
}

function unquoteStep(token?: string): string {
  if (!token) return "";
  const t = token.trim();
  if (t === "$" || t === "*") return "";
  const typed = t.match(/^[A-Z0-9_]+\(([\s\S]*)\)$/);
  const inner = typed ? typed[1].trim() : t;
  if (inner.startsWith("'") && inner.endsWith("'") && inner.length >= 2) {
    return inner.slice(1, -1).replace(/''/g, "'").trim();
  }
  return inner.replace(/^\.(.+)\.$/, "$1").trim();
}

function extractStepRefs(token?: string): number[] {
  if (!token) return [];
  const matches = token.match(/#(\d+)/g) || [];
  return matches.map((m) => Number(m.slice(1))).filter((n) => Number.isFinite(n));
}

function parseIfcEntities(ifcText: string): {
  schema: string;
  sha256: string;
  elements: IfcElementRecord[];
  elementCounts: Record<string, number>;
} {
  const clean = ifcText.replace(/\/\*[\s\S]*?\*\//g, "");
  const schemaMatch = clean.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i);
  const schema = schemaMatch ? schemaMatch[1].trim() : "IFC4";
  const sha256 = crypto.createHash("sha256").update(ifcText, "utf8").digest("hex");

  const propValues = new Map<number, { key: string; value: string }>();
  const propSets = new Map<number, { psetName: string; propIds: number[] }>();
  const relProps: Array<{ relatedIds: number[]; psetIds: number[] }> = [];
  const relTypes: Array<{ relatedIds: number[]; typeId: number }> = [];
  const relMaterials: Array<{ relatedIds: number[]; materialRefId: number }> = [];
  const typePsetRefs = new Map<number, number[]>();

  // Real-world IFC2x3 / IFC4 / IFC4X3 material graph tables
  const materials = new Map<number, string>();
  const materialItemRef = new Map<number, number>();
  const materialSetRefs = new Map<number, number[]>();

  const elementsById = new Map<number, IfcElementRecord>();
  const elementCounts: Record<string, number> = {};

  const entityRegex = /#(\d+)\s*=\s*([A-Z0-9_]+)\s*\(([\s\S]*?)\)\s*;/g;
  let m: RegExpExecArray | null;
  while ((m = entityRegex.exec(clean)) !== null) {
    const stepId = Number(m[1]);
    const entityType = m[2].toUpperCase();
    const args = splitStepArgs(m[3]);

    if (entityType === "IFCPROPERTYSINGLEVALUE") {
      const key = unquoteStep(args[0]);
      const value = unquoteStep(args[2]);
      if (key) propValues.set(stepId, { key, value });
    } else if (entityType === "IFCPROPERTYSET") {
      const psetName = unquoteStep(args[2]) || "Pset_Custom";
      const propIds = extractStepRefs(args[4]);
      propSets.set(stepId, { psetName, propIds });
    } else if (entityType === "IFCRELDEFINESBYPROPERTIES") {
      const relatedIds = extractStepRefs(args[4]);
      const psetIds = extractStepRefs(args[5]);
      if (relatedIds.length > 0 && psetIds.length > 0) {
        relProps.push({ relatedIds, psetIds });
      }
    } else if (entityType === "IFCRELDEFINESBYTYPE") {
      const relatedIds = extractStepRefs(args[4]);
      const typeIds = extractStepRefs(args[5]);
      if (relatedIds.length > 0 && typeIds.length > 0) {
        relTypes.push({ relatedIds, typeId: typeIds[0] });
      }
    } else if (entityType === "IFCRELASSOCIATESMATERIAL") {
      const relatedIds = extractStepRefs(args[4]);
      const matIds = extractStepRefs(args[5]);
      if (relatedIds.length > 0 && matIds.length > 0) {
        relMaterials.push({ relatedIds, materialRefId: matIds[0] });
      }
    } else if (entityType === "IFCMATERIAL") {
      const matName = unquoteStep(args[0]);
      if (matName) materials.set(stepId, matName);
    } else if (entityType === "IFCMATERIALLAYER") {
      const refs = extractStepRefs(args[0]);
      if (refs.length > 0) materialItemRef.set(stepId, refs[0]);
    } else if (entityType === "IFCMATERIALCONSTITUENT" || entityType === "IFCMATERIALPROFILE") {
      const refs = extractStepRefs(args[2]);
      if (refs.length > 0) materialItemRef.set(stepId, refs[0]);
    } else if (entityType === "IFCMATERIALLAYERSETUSAGE" || entityType === "IFCMATERIALPROFILESETUSAGE") {
      const refs = extractStepRefs(args[0]);
      if (refs.length > 0) materialItemRef.set(stepId, refs[0]);
    } else if (entityType === "IFCMATERIALLAYERSET" || entityType === "IFCMATERIALLIST") {
      const refs = extractStepRefs(args[0]);
      if (refs.length > 0) materialSetRefs.set(stepId, refs);
    } else if (entityType === "IFCMATERIALCONSTITUENTSET" || entityType === "IFCMATERIALPROFILESET") {
      const refs = extractStepRefs(args[2]);
      if (refs.length > 0) materialSetRefs.set(stepId, refs);
    } else if (entityType.endsWith("TYPE") && entityType.startsWith("IFC")) {
      const psetIds = extractStepRefs(args[5]);
      if (psetIds.length > 0) typePsetRefs.set(stepId, psetIds);
    } else if (TRACKED_TYPES.has(entityType)) {
      elementCounts[entityType] = (elementCounts[entityType] || 0) + 1;
      elementsById.set(stepId, {
        stepId,
        entityType,
        globalId: unquoteStep(args[0]),
        name: unquoteStep(args[2]),
        objectType: unquoteStep(args[4]),
        tag: unquoteStep(args[7]),
        properties: {},
      });
    }
  }

  const resolveMaterialNames = (refId: number, depth = 0): string[] => {
    if (depth > 5) return [];
    const direct = materials.get(refId);
    if (direct) return [direct];
    const single = materialItemRef.get(refId);
    if (single !== undefined) return resolveMaterialNames(single, depth + 1);
    const group = materialSetRefs.get(refId);
    if (group) {
      const out: string[] = [];
      for (const id of group) out.push(...resolveMaterialNames(id, depth + 1));
      return out;
    }
    return [];
  };

  const applyPsetsToBag = (bag: Record<string, string>, psetIds: number[], preserveExisting = false) => {
    for (const psetId of psetIds) {
      const pset = propSets.get(psetId);
      if (!pset) continue;
      for (const pid of pset.propIds) {
        const kv = propValues.get(pid);
        if (!kv) continue;
        if (!preserveExisting || !(kv.key in bag)) bag[kv.key] = kv.value;
        const qual = `${pset.psetName}.${kv.key}`;
        if (!preserveExisting || !(qual in bag)) bag[qual] = kv.value;
      }
    }
  };

  const typeProps = new Map<number, Record<string, string>>();
  for (const [typeId, psetIds] of Array.from(typePsetRefs.entries())) {
    const bag: Record<string, string> = {};
    applyPsetsToBag(bag, psetIds);
    typeProps.set(typeId, bag);
  }

  for (const rel of relProps) {
    for (const targetId of rel.relatedIds) {
      const el = elementsById.get(targetId);
      if (el) {
        applyPsetsToBag(el.properties, rel.psetIds);
      } else {
        const bag = typeProps.get(targetId) || {};
        applyPsetsToBag(bag, rel.psetIds);
        typeProps.set(targetId, bag);
      }
    }
  }

  const PLACEHOLDER_MAT_RE = /^(default|none|null|undefined|unknown|n\/a|-)$/i;
  const applyMaterialToBag = (bag: Record<string, string>, matRefId: number, preserveExisting = false) => {
    const names = Array.from(
      new Set(
        resolveMaterialNames(matRefId)
          .map((n) => n.trim())
          .filter((n) => n.length > 0 && !PLACEHOLDER_MAT_RE.test(n))
      )
    );
    if (names.length === 0) return;
    const joined = names.join(", ");
    if (!preserveExisting || !bag["Material"]) bag["Material"] = joined;
    if (!preserveExisting || !bag["IfcMaterial.Name"]) bag["IfcMaterial.Name"] = joined;
  };

  for (const rel of relMaterials) {
    for (const targetId of rel.relatedIds) {
      const el = elementsById.get(targetId);
      if (el) {
        applyMaterialToBag(el.properties, rel.materialRefId);
      } else {
        const bag = typeProps.get(targetId) || {};
        applyMaterialToBag(bag, rel.materialRefId);
        typeProps.set(targetId, bag);
      }
    }
  }

  // Inherit type-level PropertySets & Materials onto element instances without overriding instance values
  for (const rel of relTypes) {
    const bag = typeProps.get(rel.typeId);
    if (!bag) continue;
    for (const targetId of rel.relatedIds) {
      const el = elementsById.get(targetId);
      if (!el) continue;
      for (const [k, v] of Object.entries(bag)) {
        if (!(k in el.properties) || !el.properties[k]) {
          el.properties[k] = v;
        }
      }
    }
  }

  return {
    schema,
    sha256,
    elements: Array.from(elementsById.values()),
    elementCounts,
  };
}

function hasAnyProp(el: IfcElementRecord, patterns: RegExp[]): boolean {
  const keys = Object.keys(el.properties);
  for (const k of keys) {
    const val = (el.properties[k] || "").trim();
    if (!val) continue;
    if (patterns.some((rx) => rx.test(k))) return true;
  }
  return false;
}

export function runIfcIdsAudit(ifcText: string, prevIfcText?: string): IfcIdsAuditResult {
  const curr = parseIfcEntities(ifcText);
  const violations: IdsRuleViolation[] = [];
  const rules: IdsRuleSummary[] = [];

  const evalRule = (
    ruleId: string,
    title: string,
    severity: "CRITICAL" | "ADVISORY",
    applicable: IfcElementRecord[],
    predicate: (el: IfcElementRecord) => boolean,
    requirement: string
  ) => {
    let passed = 0;
    let failed = 0;
    for (const el of applicable) {
      if (predicate(el)) {
        passed++;
      } else {
        failed++;
        violations.push({
          ruleId,
          severity,
          entityType: el.entityType,
          globalId: el.globalId || `STEP#${el.stepId}`,
          elementName: el.name || "(unnamed)",
          requirement,
        });
      }
    }
    rules.push({
      ruleId,
      title,
      severity,
      applicableCount: applicable.length,
      passedCount: passed,
      failedCount: failed,
      status: applicable.length === 0 ? "NOT_APPLICABLE" : failed === 0 ? "PASS" : "FAIL",
    });
  };

  // IDS-01: GlobalId Presence & Uniqueness
  const gidCounts = new Map<string, number>();
  for (const el of curr.elements) {
    if (el.globalId) gidCounts.set(el.globalId, (gidCounts.get(el.globalId) || 0) + 1);
  }
  evalRule(
    "IDS-01-GLOBALID",
    "Unique IFC GlobalId (ISO 16739)",
    "CRITICAL",
    curr.elements,
    (el) => el.globalId.length >= 10 && (gidCounts.get(el.globalId) || 0) === 1,
    "Every tracked IFC element must carry a non-empty, unique GlobalId."
  );

  // IDS-02: Structural & Architectural Naming Mandate
  const physicalElements = curr.elements.filter((el) => el.entityType !== "IFCBUILDINGSTOREY");
  evalRule(
    "IDS-02-NAMING",
    "Mandatory Element Name (ISO 19650)",
    "CRITICAL",
    physicalElements,
    (el) => el.name.trim().length > 0,
    "Every physical BIM element must carry a non-empty Name attribute."
  );

  // IDS-03: RCC Structural Elements Require Concrete Grade (IS 456)
  const rccElements = curr.elements.filter((el) => RCC_STRUCTURAL_TYPES.has(el.entityType));
  evalRule(
    "IDS-03-CONCRETE-GRADE",
    "RCC Concrete Grade / Material Property (IS 456:2000)",
    "CRITICAL",
    rccElements,
    (el) => hasAnyProp(el, [/concrete.*grade/i, /^grade$/i, /fck/i, /structural.*material/i, /^material$/i]),
    "Columns, beams, slabs, and footings must specify a ConcreteGrade or Material property in an IFC PropertySet."
  );

  // IDS-04: Wall LoadBearing or FireRating Declaration
  const wallElements = curr.elements.filter((el) => WALL_TYPES.has(el.entityType));
  evalRule(
    "IDS-04-WALL-COMMON",
    "Wall LoadBearing / FireRating Declaration (Pset_WallCommon)",
    "CRITICAL",
    wallElements,
    (el) => hasAnyProp(el, [/loadbearing/i, /firerating/i]),
    "IfcWall elements must declare LoadBearing or FireRating in Pset_WallCommon."
  );

  // IDS-05: BOQ / Schedule Tag Mapping (Advisory)
  evalRule(
    "IDS-05-BOQ-TAG",
    "BOQ / Schedule Tag Mapping",
    "ADVISORY",
    physicalElements,
    (el) => el.tag.trim().length > 0 || el.objectType.trim().length > 0,
    "Assign Tag or ObjectType so elements link cleanly to BOQ & Primavera schedules."
  );

  const totalChecks = rules.reduce((s, r) => s + r.applicableCount, 0);
  const totalPassed = rules.reduce((s, r) => s + r.passedCount, 0);
  const compliancePct = totalChecks > 0 ? Math.round((totalPassed / totalChecks) * 10000) / 100 : 100;
  const criticalFailures = violations.filter((v) => v.severity === "CRITICAL").length;
  const advisoryFailures = violations.filter((v) => v.severity === "ADVISORY").length;
  const gateVerdict: "GFC_READY" | "IDS_HOLD" =
    curr.elements.length > 0 && criticalFailures === 0 ? "GFC_READY" : "IDS_HOLD";

  // Optional GFC Revision Diff
  let revisionDiff: IfcRevisionDiff | null = null;
  if (prevIfcText && prevIfcText.trim().length > 0) {
    const prev = parseIfcEntities(prevIfcText);
    const currMap = new Map(curr.elements.filter((e) => e.globalId).map((e) => [e.globalId, e]));
    const prevMap = new Map(prev.elements.filter((e) => e.globalId).map((e) => [e.globalId, e]));

    const added: Array<{ globalId: string; entityType: string; name: string }> = [];
    const removed: Array<{ globalId: string; entityType: string; name: string }> = [];
    const renamed: Array<{ globalId: string; entityType: string; from: string; to: string }> = [];

    for (const [gid, el] of Array.from(currMap.entries())) {
      const old = prevMap.get(gid);
      if (!old) {
        added.push({ globalId: gid, entityType: el.entityType, name: el.name });
      } else if (old.name !== el.name) {
        renamed.push({ globalId: gid, entityType: el.entityType, from: old.name, to: el.name });
      }
    }
    for (const [gid, old] of Array.from(prevMap.entries())) {
      if (!currMap.has(gid)) {
        removed.push({ globalId: gid, entityType: old.entityType, name: old.name });
      }
    }

    revisionDiff = {
      prevSha256: prev.sha256,
      addedCount: added.length,
      removedCount: removed.length,
      renamedCount: renamed.length,
      addedSample: added.slice(0, 25),
      removedSample: removed.slice(0, 25),
      renamedSample: renamed.slice(0, 25),
    };
  }

  const reportPayload = {
    engine: "QUADILLAR_IFC_IDS_V1" as const,
    schema: curr.schema,
    sha256: curr.sha256,
    elementCounts: curr.elementCounts,
    totalTrackedElements: curr.elements.length,
    idsAudit: {
      standard: "buildingSMART IDS 1.0 (Quadillar RCC / ISO 19650 Profile)" as const,
      compliancePct,
      criticalFailures,
      advisoryFailures,
      gateVerdict,
      rules,
      violationsSample: violations.slice(0, 50),
    },
    revisionDiff,
  };

  const reportSha256 = sha256Canonical(reportPayload);

  return { ...reportPayload, reportSha256 };
}
