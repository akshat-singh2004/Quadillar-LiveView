"use client";

import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";

const HeavyView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[65vh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
      <QuadillarLogo size={56} mode="loader" className="text-zinc-200" />
      <span>Loading VR Model Walkthrough…</span>
    </div>
  ),
});

export default function GatedRoutePage() {
  return (
    <ProjectArtifactGate requires={["G1_bim"]} title="3D Spatial Walkthrough (WebXR Preview)" subtitle="Browser-based 3D BIM inspection viewport with optional WebXR headset preview">
      <HeavyView />
    </ProjectArtifactGate>
  );
}
