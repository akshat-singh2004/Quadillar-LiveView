"use client";

import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";

const HeavyView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[60vh] items-center justify-center bg-zinc-950 text-xs font-mono text-zinc-400">
      Loading VR Model Walkthrough…
    </div>
  ),
});

export default function GatedRoutePage() {
  return (
    <ProjectArtifactGate requires={["G1_bim"]} title="VR Model Walkthrough" subtitle="Headset-ready immersive walkthrough generated from the project's uploaded BIM">
      <HeavyView />
    </ProjectArtifactGate>
  );
}
