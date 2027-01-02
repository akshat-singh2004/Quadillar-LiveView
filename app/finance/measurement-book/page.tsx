"use client";

import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";

const HeavyView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
      <QuadillarLogo size={56} mode="loader" className="text-zinc-200" />
      <span>Loading IS 1200 Electronic Measurement Book (e-MB)…</span>
    </div>
  ),
});

export default function GatedModulePage() {
  return (
    <ProjectArtifactGate
      requires={["G3_boq"]}
      title="IS 1200 Electronic Measurement Book (e-MB)"
      subtitle="Certified item-level measurements bound to your uploaded BOQ baseline"
    >
      <HeavyView />
    </ProjectArtifactGate>
  );
}
