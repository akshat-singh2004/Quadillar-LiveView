import { FLAGS } from "@/lib/flags";

interface EngineeringAdvisoryBannerProps {
  moduleName: string;
  maturityLevel?: "L0" | "L1" | "L2";
}

export function EngineeringAdvisoryBanner({
  moduleName,
  maturityLevel = "L1",
}: EngineeringAdvisoryBannerProps) {
  if (FLAGS.ENGINEERING_ACTIVE_MODULES) return null;

  return (
    <div
      role="status"
      className="w-full border-b border-amber-500/40 bg-amber-950/80 [.ql-theme-light_&]:bg-amber-50 [.ql-theme-light_&]:border-amber-400 px-4 py-2.5 text-xs text-amber-100 [.ql-theme-light_&]:text-amber-950 backdrop-blur"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded border border-amber-400/50 bg-amber-500/20 [.ql-theme-light_&]:bg-amber-100 [.ql-theme-light_&]:border-amber-500/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-200 [.ql-theme-light_&]:text-amber-900">
            ADVISORY · {maturityLevel} PROTOTYPE
          </span>
          <span>
            <strong>{moduleName}</strong> is in advisory mode under validation. Outputs are not
            structural, quality, safety, or legal acceptance and require review and sign-off by a
            qualified, authorised professional.
          </span>
        </div>
      </div>
    </div>
  );
}
