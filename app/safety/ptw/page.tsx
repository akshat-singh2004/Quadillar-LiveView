"use client";

import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";

const HeavyView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
      <QuadillarLogo size={56} mode="loader" className="text-zinc-200" />
      <span>Loading Permit to Work (PTW) & High-Risk Safety…</span>
    </div>
  ),
});

export default function GatedModulePage() {
  return (
    <ProjectArtifactGate
      requires={["G5_field"]}
      title="Permit to Work (PTW) & High-Risk Safety"
      subtitle="Hot-work, height, and lifting permits tied to active site operations"
    >
      <HeavyView />
    </ProjectArtifactGate>
  );
}
