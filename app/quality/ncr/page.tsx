"use client";

import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";

const HeavyView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
      <QuadillarLogo size={56} mode="loader" className="text-zinc-200" />
      <span>Loading Non-Conformance Reports (NCR) & Quality Liens…</span>
    </div>
  ),
});

export default function GatedModulePage() {
  return (
    <ProjectArtifactGate
      requires={["G5_field"]}
      title="Non-Conformance Reports (NCR) & Quality Liens"
      subtitle="Defect logs and withholding holds raised from verified field inspections"
    >
      <HeavyView />
    </ProjectArtifactGate>
  );
}
