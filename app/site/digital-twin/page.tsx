"use client";

import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";
import { MobileSafeSpatialGate } from "@/components/spatial/MobileSafeSpatialGate";

const HeavySpatialView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[65vh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
      <QuadillarLogo size={56} mode="loader" className="text-zinc-200" />
      <span>Loading 3D BIM Digital Twin…</span>
    </div>
  ),
});

export default function DigitalTwinPage() {
  return (
    <ProjectArtifactGate
      requires={["G1_bim"]}
      title="3D BIM Digital Twin"
      subtitle="Federated IFC / Revit spatial viewport with discipline layers and element inspection"
    >
      <MobileSafeSpatialGate title="3D BIM Digital Twin" subtitle="Federated IFC / Revit Viewport">
        <HeavySpatialView />
      </MobileSafeSpatialGate>
    </ProjectArtifactGate>
  );
}
