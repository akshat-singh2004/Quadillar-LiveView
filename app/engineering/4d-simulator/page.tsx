"use client";

import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";

const HeavyView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
      <QuadillarLogo size={56} mode="loader" className="text-zinc-200" />
      <span>Loading 4D Construction Sequence Simulator…</span>
    </div>
  ),
});

export default function GatedAnalyticalPage() {
  return (
    <ProjectArtifactGate
      requires={["G1_bim","G4_schedule"]}
      title="4D Construction Sequence Simulator"
      subtitle="Time-linked spatial playback binding uploaded BIM geometry to your baseline WBS schedule"
    >
      <HeavyView />
    </ProjectArtifactGate>
  );
}
