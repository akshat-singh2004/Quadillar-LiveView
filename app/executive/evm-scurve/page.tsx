"use client";

import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";

const HeavyView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
      <QuadillarLogo size={56} mode="loader" className="text-zinc-200" />
      <span>Loading Earned Value Management (EVM) S-Curve…</span>
    </div>
  ),
});

export default function GatedAnalyticalPage() {
  return (
    <ProjectArtifactGate
      requires={["G3_boq","G4_schedule","G6_billing"]}
      title="Earned Value Management (EVM) S-Curve"
      subtitle="Planned Value (PV), Earned Value (EV), and Actual Cost (AC) computed from verified BOQ, Schedule & RA Bills"
    >
      <HeavyView />
    </ProjectArtifactGate>
  );
}
