import { stripBom, parseCsvLine, parseIndianNumber } from "@/lib/v2/safeIngestion";
export type PredType = "FS" | "SS" | "FF" | "SF";

export interface SchedulePredecessor {
  predId: string;
  type: PredType;
  lagDays: number;
}

export interface RawScheduleTask {
  id: string;
  code: string;
  name: string;
  durationDays: number;
  predecessors: SchedulePredecessor[];
  budgetInr: number;
  actualCostInr: number;
  percentComplete: number; // 0 to 100
  plannedProgressPct?: number; // 0 to 100
}

export interface ComputedCpmTask extends RawScheduleTask {
  earlyStart: number;
  earlyFinish: number;
  lateStart: number;
  lateFinish: number;
  totalFloat: number;
  freeFloat: number;
  isCritical: boolean;
  plannedValueInr: number;
  earnedValueInr: number;
}

export interface DcmaAuditSummary {
  totalTasks: number;
  criticalTasks: number;
  projectDurationDays: number;
  missingPredecessorsCount: number;
  missingSuccessorsCount: number;
  missingLogicPct: number;
  highDurationCount: number; // > 44 working days
  highDurationPct: number;
  negativeFloatCount: number;
  highFloatCount: number; // > 44 working days
  cycleDetected: boolean;
  healthScore: number; // 0 to 100
  grade: "A" | "B" | "C" | "D";
}

export interface EvmMetrics {
  bacInr: number;
  pvInr: number;
  evInr: number;
  acInr: number;
  cvInr: number;
  svInr: number;
  cpi: number;
  spi: number;
  eacInr: number;
  etcInr: number;
  vacInr: number;
  tcpi: number;
  percentCompleteWeighted: number;
}

export interface EvmPeriodPoint {
  periodIndex: number;
  label: string;
  dayEnd: number;
  pvInr: number;
  evInr: number;
  acInr: number;
}

export interface CpmScheduleResult {
  engine: "QUADILLAR_DETERMINISTIC_CPM_V1";
  sourceFormat: "XER" | "CSV" | "LIVE_PROJECT_GATES" | "JSON";
  tasks: ComputedCpmTask[];
  criticalPathIds: string[];
  dcma: DcmaAuditSummary;
  evm: EvmMetrics;
  scurve: EvmPeriodPoint[];
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
}

export function parsePrimaveraXer(xerText: string): RawScheduleTask[] {
  const lines = xerText.replace(/\r\n/g, "\n").split("\n");
  let currentTable = "";
  let fields: string[] = [];

  const taskRows: Record<string, string>[] = [];
  const predRows: Record<string, string>[] = [];
  const rsrcRows: Record<string, string>[] = [];
  const projCostRows: Record<string, string>[] = [];

  const nonEmpty = (v?: string): string | undefined => {
    if (v === undefined || v === null) return undefined;
    const t = String(v).trim();
    return t.length > 0 ? t : undefined;
  };
  const numOr = (v: string | undefined, fallback: number): number => {
    const sVal = nonEmpty(v);
    if (sVal === undefined) return fallback;
    const n = Number(sVal);
    return Number.isFinite(n) ? n : fallback;
  };

  for (const rawLine of lines) {
    if (!rawLine) continue;
    const parts = rawLine.split("\t");
    const tag = parts[0];
    if (tag === "%T") {
      currentTable = (parts[1] || "").trim().toUpperCase();
      fields = [];
    } else if (tag === "%F") {
      fields = parts.slice(1).map((f) => f.trim());
    } else if (tag === "%R" && fields.length > 0) {
      if (
        currentTable !== "TASK" &&
        currentTable !== "TASKPRED" &&
        currentTable !== "TASKRSRC" &&
        currentTable !== "PROJCOST"
      ) {
        continue;
      }
      const row: Record<string, string> = {};
      for (let i = 0; i < fields.length; i++) {
        row[fields[i]] = (parts[i + 1] || "").trim();
      }
      if (currentTable === "TASK") taskRows.push(row);
      else if (currentTable === "TASKPRED") predRows.push(row);
      else if (currentTable === "TASKRSRC") rsrcRows.push(row);
      else if (currentTable === "PROJCOST") projCostRows.push(row);
    }
  }

  const predMap = new Map<string, SchedulePredecessor[]>();
  for (const pRow of predRows) {
    const succId = nonEmpty(pRow.task_id);
    const predId = nonEmpty(pRow.pred_task_id);
    if (!succId || !predId) continue;
    const rawType = (nonEmpty(pRow.pred_type) || "PR_FS").replace(/^PR_/i, "").toUpperCase();
    const type: PredType = (["FS", "SS", "FF", "SF"].includes(rawType) ? rawType : "FS") as PredType;
    const lagHr = numOr(pRow.lag_hr_cnt, 0);
    const lagDays = Math.round(lagHr / 8);
    const list = predMap.get(succId) || [];
    list.push({ predId, type, lagDays });
    predMap.set(succId, list);
  }

  const rsrcBudgetByTask = new Map<string, number>();
  const rsrcActualByTask = new Map<string, number>();
  for (const r of rsrcRows) {
    const tid = nonEmpty(r.task_id);
    if (!tid) continue;
    const tCost = numOr(r.target_cost, 0);
    const aCost = numOr(r.act_reg_cost, 0) + numOr(r.act_ot_cost, 0);
    rsrcBudgetByTask.set(tid, (rsrcBudgetByTask.get(tid) || 0) + tCost);
    rsrcActualByTask.set(tid, (rsrcActualByTask.get(tid) || 0) + aCost);
  }
  for (const c of projCostRows) {
    const tid = nonEmpty(c.task_id);
    if (!tid) continue;
    const tCost = numOr(c.target_cost, 0);
    const aCost = numOr(c.act_cost, 0);
    rsrcBudgetByTask.set(tid, (rsrcBudgetByTask.get(tid) || 0) + tCost);
    rsrcActualByTask.set(tid, (rsrcActualByTask.get(tid) || 0) + aCost);
  }

  const tasks: RawScheduleTask[] = [];
  for (const t of taskRows) {
    const id = nonEmpty(t.task_id) || nonEmpty(t.task_code);
    if (!id) continue;
    const targetDrtnHr = numOr(t.target_drtn_hr_cnt, numOr(t.remain_drtn_hr_cnt, 8));
    const remainDrtnHr = numOr(t.remain_drtn_hr_cnt, targetDrtnHr);
    const durationDays = Math.max(0, Math.round(targetDrtnHr / 8));
    const status = (nonEmpty(t.status_code) || "").toUpperCase();
    const pctType = (nonEmpty(t.complete_pct_type) || "").toUpperCase();

    let rawPct = 0;
    if (status === "TK_COMPLETE") {
      rawPct = 100;
    } else if (status === "TK_NOTSTART") {
      rawPct = 0;
    } else if (pctType === "CP_PHYS" && nonEmpty(t.phys_complete_pct)) {
      rawPct = numOr(t.phys_complete_pct, 0);
    } else if (nonEmpty(t.drtn_complete_pct)) {
      rawPct = numOr(t.drtn_complete_pct, 0);
    } else if (targetDrtnHr > 0 && nonEmpty(t.remain_drtn_hr_cnt)) {
      rawPct = ((targetDrtnHr - remainDrtnHr) / targetDrtnHr) * 100;
    } else if (nonEmpty(t.phys_complete_pct)) {
      rawPct = numOr(t.phys_complete_pct, 0);
    }
    const percentComplete = clamp(round2(rawPct), 0, 100);

    const taskBudget = numOr(t.target_cost, 0);
    const rolledBudget = rsrcBudgetByTask.get(id) || 0;
    const budget = taskBudget + rolledBudget > 0 ? taskBudget + rolledBudget : numOr(t.target_work_qty, 0);
    const actual =
      numOr(t.act_work_cost, 0) +
      numOr(t.act_equip_cost, 0) +
      numOr(t.act_mat_cost, 0) +
      numOr(t.act_expense_cost, 0) +
      (rsrcActualByTask.get(id) || 0);

    tasks.push({
      id,
      code: nonEmpty(t.task_code) || id,
      name: nonEmpty(t.task_name) || `Activity ${nonEmpty(t.task_code) || id}`,
      durationDays,
      predecessors: predMap.get(id) || [],
      budgetInr: budget >= 0 ? round2(budget) : 0,
      actualCostInr: actual >= 0 ? round2(actual) : 0,
      percentComplete,
    });
  }

  return tasks;
}

export function parseScheduleCsv(csvText: string): RawScheduleTask[] {
  const lines = stripBom(csvText)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const iId = idx(["id", "code", "task_id", "task_code", "wbs"]);
  const iName = idx(["name", "task_name", "activity", "title"]);
  const iDur = idx(["duration", "duration_days", "durationdays", "days"]);
  const iPred = idx(["predecessors", "preds", "dependencies", "pred"]);
  const iBudget = idx(["budget", "budget_inr", "budgetinr", "bac", "cost"]);
  const iActual = idx(["actual", "actual_cost", "actual_cost_inr", "actualcostinr", "ac"]);
  const iPct = idx(["percent_complete", "percentcomplete", "progress", "pct", "complete"]);

  const tasks: RawScheduleTask[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = parseCsvLine(lines[r]);
    const id = (iId >= 0 ? cols[iId] : `T-${r}`) || `T-${r}`;
    const name = (iName >= 0 ? cols[iName] : `Task ${id}`) || `Task ${id}`;
    const durationDays = Math.max(0, parseIndianNumber(iDur >= 0 ? cols[iDur] : "5", 0));
    const rawPred = iPred >= 0 ? cols[iPred] || "" : "";
    const predecessors: SchedulePredecessor[] = rawPred
      .split(/[;|,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((token) => {
        // Right-anchored match preserves hyphenated WBS IDs (e.g. UGC03-01FS+5, T-02SS-3, UGC03-01)
        const relMatch = token.match(/^(.+?):?(FS|SS|FF|SF)(?:([+-]\d+))?$/i);
        if (relMatch) {
          return {
            predId: relMatch[1].trim(),
            type: relMatch[2].toUpperCase() as PredType,
            lagDays: relMatch[3] ? Number(relMatch[3]) : 0,
          };
        }
        const plusLag = token.match(/^(.+?)\+(\d+)$/);
        if (plusLag) {
          return {
            predId: plusLag[1].trim(),
            type: "FS" as PredType,
            lagDays: Number(plusLag[2]),
          };
        }
        return {
          predId: token.trim(),
          type: "FS" as PredType,
          lagDays: 0,
        };
      });

    tasks.push({
      id,
      code: id,
      name,
      durationDays,
      predecessors,
      budgetInr: Math.max(0, parseIndianNumber(iBudget >= 0 ? cols[iBudget] : "0", 0)),
      actualCostInr: Math.max(0, parseIndianNumber(iActual >= 0 ? cols[iActual] : "0", 0)),
      percentComplete: clamp(parseIndianNumber(iPct >= 0 ? cols[iPct] : "0", 0), 0, 100),
    });
  }
  return tasks;
}

export function computeDeterministicCpmAndEvm(
  rawTasks: RawScheduleTask[],
  sourceFormat: CpmScheduleResult["sourceFormat"],
  dataDateDay?: number
): CpmScheduleResult {
  const byId = new Map<string, RawScheduleTask>();
  for (const t of rawTasks) {
    byId.set(t.id, {
      ...t,
      durationDays: Math.max(0, Math.round(Number(t.durationDays) || 0)),
      budgetInr: Math.max(0, Number(t.budgetInr) || 0),
      actualCostInr: Math.max(0, Number(t.actualCostInr) || 0),
      percentComplete: clamp(Number(t.percentComplete) || 0, 0, 100),
      predecessors: (t.predecessors || []).filter((p) => p.predId && p.predId !== t.id),
    });
  }

  const ids = Array.from(byId.keys());
  const succs = new Map<string, Array<{ succId: string; type: PredType; lagDays: number }>>();
  const inDegree = new Map<string, number>();

  for (const id of ids) {
    succs.set(id, []);
    inDegree.set(id, 0);
  }

  for (const id of ids) {
    const task = byId.get(id)!;
    const validPreds: SchedulePredecessor[] = [];
    for (const p of task.predecessors) {
      if (!byId.has(p.predId)) continue;
      validPreds.push(p);
      succs.get(p.predId)!.push({ succId: id, type: p.type, lagDays: p.lagDays });
      inDegree.set(id, (inDegree.get(id) || 0) + 1);
    }
    task.predecessors = validPreds;
  }

  // Kahn's topological sort
  const queue: string[] = ids.filter((id) => (inDegree.get(id) || 0) === 0);
  const topo: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    topo.push(curr);
    for (const edge of succs.get(curr) || []) {
      const nextDeg = (inDegree.get(edge.succId) || 0) - 1;
      inDegree.set(edge.succId, nextDeg);
      if (nextDeg === 0) queue.push(edge.succId);
    }
  }

  const cycleDetected = topo.length < ids.length;
  const order = cycleDetected ? ids : topo;

  // Forward Pass (ES, EF)
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const id of order) {
    const t = byId.get(id)!;
    let start = 0;
    for (const p of t.predecessors) {
      const pEs = es.get(p.predId) ?? 0;
      const pEf = ef.get(p.predId) ?? 0;
      let candidate = 0;
      if (p.type === "FS") candidate = pEf + p.lagDays;
      else if (p.type === "SS") candidate = pEs + p.lagDays;
      else if (p.type === "FF") candidate = pEf + p.lagDays - t.durationDays;
      else if (p.type === "SF") candidate = pEs + p.lagDays - t.durationDays;
      if (candidate > start) start = candidate;
    }
    es.set(id, Math.max(0, start));
    ef.set(id, Math.max(0, start) + t.durationDays);
  }

  const projectDurationDays = order.reduce((mx, id) => Math.max(mx, ef.get(id) ?? 0), 0);

  // Backward Pass (LS, LF)
  const ls = new Map<string, number>();
  const lf = new Map<string, number>();
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    const t = byId.get(id)!;
    const outEdges = succs.get(id) || [];
    // Cap LF at projectDurationDays so SS/SF outgoing links never push finish beyond project completion
    let finish = projectDurationDays;
    if (outEdges.length > 0) {
      for (const edge of outEdges) {
        const sLs = ls.get(edge.succId) ?? projectDurationDays;
        const sLf = lf.get(edge.succId) ?? projectDurationDays;
        let candidate = projectDurationDays;
        if (edge.type === "FS") candidate = sLs - edge.lagDays;
        else if (edge.type === "SS") candidate = sLs - edge.lagDays + t.durationDays;
        else if (edge.type === "FF") candidate = sLf - edge.lagDays;
        else if (edge.type === "SF") candidate = sLf - edge.lagDays + t.durationDays;
        if (candidate < finish) finish = candidate;
      }
    }
    lf.set(id, finish);
    ls.set(id, finish - t.durationDays);
  }

  // Reference Data Date for deterministic Planned Value (PV)
  const inferredDataDate =
    dataDateDay ??
    (() => {
      let latestActive = 0;
      for (const id of order) {
        const t = byId.get(id)!;
        if (t.percentComplete > 0) {
          latestActive = Math.max(latestActive, (es.get(id) ?? 0) + (t.durationDays * t.percentComplete) / 100);
        }
      }
      return latestActive;
    })();

  const computedTasks: ComputedCpmTask[] = order.map((id) => {
    const t = byId.get(id)!;
    const earlyStart = es.get(id) ?? 0;
    const earlyFinish = ef.get(id) ?? 0;
    const lateStart = ls.get(id) ?? 0;
    const lateFinish = lf.get(id) ?? 0;
    const totalFloat = lateStart - earlyStart;

    const outEdges = succs.get(id) || [];
    let freeFloat = totalFloat;
    if (outEdges.length > 0) {
      freeFloat = outEdges.reduce((mn, edge) => {
        const sEs = es.get(edge.succId) ?? projectDurationDays;
        const sEf = ef.get(edge.succId) ?? projectDurationDays;
        const gap =
          edge.type === "SS"
            ? sEs - earlyStart - edge.lagDays
            : edge.type === "FF"
            ? sEf - earlyFinish - edge.lagDays
            : edge.type === "SF"
            ? sEf - earlyStart - edge.lagDays
            : sEs - earlyFinish - edge.lagDays;
        return Math.min(mn, gap);
      }, Number.POSITIVE_INFINITY);
      if (!Number.isFinite(freeFloat)) freeFloat = 0;
      freeFloat = Math.min(freeFloat, totalFloat);
    }

    const plannedPct =
      typeof t.plannedProgressPct === "number"
        ? clamp(t.plannedProgressPct, 0, 100)
        : t.durationDays === 0
        ? inferredDataDate >= earlyFinish
          ? 100
          : 0
        : clamp(((inferredDataDate - earlyStart) / t.durationDays) * 100, 0, 100);

    const plannedValueInr = round2((t.budgetInr * plannedPct) / 100);
    const earnedValueInr = round2((t.budgetInr * t.percentComplete) / 100);

    return {
      ...t,
      earlyStart,
      earlyFinish,
      lateStart,
      lateFinish,
      totalFloat,
      freeFloat: Math.max(0, freeFloat),
      isCritical: totalFloat <= 0,
      plannedValueInr,
      earnedValueInr,
    };
  });

  // DCMA-14 Schedule Quality Diagnostics
  const totalTasks = computedTasks.length;
  const criticalPathIds = computedTasks.filter((t) => t.isCritical).map((t) => t.id);
  const missingPredecessorsCount = Math.max(0, computedTasks.filter((t) => t.predecessors.length === 0).length - 1);
  const missingSuccessorsCount = Math.max(
    0,
    computedTasks.filter((t) => (succs.get(t.id) || []).length === 0).length - 1
  );
  const missingLogicTasks = computedTasks.filter(
    (t, i) => (i > 0 && t.predecessors.length === 0) || (i < totalTasks - 1 && (succs.get(t.id) || []).length === 0)
  ).length;
  const missingLogicPct = totalTasks > 0 ? round2((missingLogicTasks / totalTasks) * 100) : 0;
  const highDurationCount = computedTasks.filter((t) => t.durationDays > 44).length;
  const highDurationPct = totalTasks > 0 ? round2((highDurationCount / totalTasks) * 100) : 0;
  const negativeFloatCount = computedTasks.filter((t) => t.totalFloat < 0).length;
  const highFloatCount = computedTasks.filter((t) => t.totalFloat > 44).length;

  let penalty = 0;
  if (missingLogicPct > 5) penalty += Math.min(30, (missingLogicPct - 5) * 1.2);
  if (highDurationPct > 5) penalty += Math.min(20, (highDurationPct - 5) * 1.0);
  if (negativeFloatCount > 0) penalty += Math.min(25, negativeFloatCount * 5);
  if (cycleDetected) penalty += 35;
  const healthScore = totalTasks === 0 ? 100 : Math.max(0, Math.round(100 - penalty));
  const grade: DcmaAuditSummary["grade"] =
    healthScore >= 85 ? "A" : healthScore >= 70 ? "B" : healthScore >= 50 ? "C" : "D";

  // ISO 21508 Earned Value Management (EVM)
  const bacInr = round2(computedTasks.reduce((s, t) => s + t.budgetInr, 0));
  const pvInr = round2(computedTasks.reduce((s, t) => s + t.plannedValueInr, 0));
  const evInr = round2(computedTasks.reduce((s, t) => s + t.earnedValueInr, 0));
  const acInr = round2(computedTasks.reduce((s, t) => s + t.actualCostInr, 0));
  const cvInr = round2(evInr - acInr);
  const svInr = round2(evInr - pvInr);
  const cpi = acInr > 0 ? round3(evInr / acInr) : evInr > 0 ? 1 : 1;
  const spi = pvInr > 0 ? round3(evInr / pvInr) : 1;
  const eacInr = cpi > 0 && bacInr > 0 ? round2(bacInr / cpi) : bacInr;
  const etcInr = round2(Math.max(0, eacInr - acInr));
  const vacInr = round2(bacInr - eacInr);
  const tcpiDenom = bacInr - acInr;
  const tcpi = tcpiDenom > 0 ? round3((bacInr - evInr) / tcpiDenom) : 1;
  const percentCompleteWeighted = bacInr > 0 ? round2((evInr / bacInr) * 100) : 0;

  // Deterministic Cumulative Time-Phased S-Curve (6–12 periods across project duration)
  const scurve: EvmPeriodPoint[] = [];
  if (totalTasks > 0 && projectDurationDays > 0) {
    const periodDays = projectDurationDays <= 60 ? 10 : 30;
    const periodCount = Math.min(18, Math.max(2, Math.ceil(projectDurationDays / periodDays)));
    scurve.push({ periodIndex: 0, label: "Day 0", dayEnd: 0, pvInr: 0, evInr: 0, acInr: 0 });
    for (let p = 1; p <= periodCount; p++) {
      const dayEnd = Math.min(projectDurationDays, p * periodDays);
      let cumPv = 0;
      let cumEv = 0;
      let cumAc = 0;
      for (const t of computedTasks) {
        const spanFrac =
          t.durationDays === 0
            ? dayEnd >= t.earlyFinish
              ? 1
              : 0
            : clamp((dayEnd - t.earlyStart) / t.durationDays, 0, 1);
        cumPv += t.budgetInr * spanFrac;
        const progressFrac = Math.min(spanFrac, t.percentComplete / 100);
        cumEv += t.budgetInr * progressFrac;
        const acRatio = t.percentComplete > 0 ? progressFrac / (t.percentComplete / 100) : 0;
        cumAc += t.actualCostInr * acRatio;
      }
      scurve.push({
        periodIndex: p,
        label: periodDays === 30 ? `M${String(p).padStart(2, "0")}` : `D${dayEnd}`,
        dayEnd,
        pvInr: round2(cumPv),
        evInr: round2(cumEv),
        acInr: round2(cumAc),
      });
    }
  }

  return {
    engine: "QUADILLAR_DETERMINISTIC_CPM_V1",
    sourceFormat,
    tasks: computedTasks,
    criticalPathIds,
    dcma: {
      totalTasks,
      criticalTasks: criticalPathIds.length,
      projectDurationDays,
      missingPredecessorsCount,
      missingSuccessorsCount,
      missingLogicPct,
      highDurationCount,
      highDurationPct,
      negativeFloatCount,
      highFloatCount,
      cycleDetected,
      healthScore,
      grade,
    },
    evm: {
      bacInr,
      pvInr,
      evInr,
      acInr,
      cvInr,
      svInr,
      cpi,
      spi,
      eacInr,
      etcInr,
      vacInr,
      tcpi,
      percentCompleteWeighted,
    },
    scurve,
  };
}
