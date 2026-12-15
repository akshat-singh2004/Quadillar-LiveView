"use client";

import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";

const HeavyView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
      <QuadillarLogo size={56} mode="loader" className="text-zinc-200" />
      <span>Loading Critical Path Gantt & Float Schedule…</span>
    </div>
  ),
});

export default function GatedAnalyticalPage() {
  return (
    <ProjectArtifactGate
      requires={["G4_schedule"]}
      title="Critical Path Gantt & Float Schedule"
      subtitle="WBS task dependencies and float calculations derived from your uploaded baseline schedule"
    >
      <HeavyView />
    </ProjectArtifactGate>
  );
}
