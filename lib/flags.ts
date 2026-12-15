function envFlag(name: string): boolean {
  return String(process.env[name] || "false").trim().toLowerCase() === "true";
}

export const FLAGS = {
  /** S-07 / MNY-03: Must stay false until regulated partner, dual control & step-up auth are verified. */
  MONEY_ACTIONS: envFlag("MONEY_ACTIONS"),
  /** §11.3: Must stay false until engineering rules are entered in registry & verified by a qualified reviewer. */
  ENGINEERING_ACTIVE_MODULES: envFlag("ENGINEERING_ACTIVE_MODULES"),
  /** §10.2 / AIX-04: Must stay false until agent draft-only write tools pass red-team evals. */
  AGENT_WRITE_TOOLS: envFlag("AGENT_WRITE_TOOLS"),
  /** S-05 / SEC-12: Permanently forbidden in production. */
  PUBLIC_DEMO: process.env.NODE_ENV === "production" ? false : envFlag("PUBLIC_DEMO"),
} as const;
