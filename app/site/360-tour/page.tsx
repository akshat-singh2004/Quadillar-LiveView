"use client";

import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";
import { MobileSafeSpatialGate } from "@/components/spatial/MobileSafeSpatialGate";

const HeavySpatialView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[65vh] items-center justify-center bg-zinc-950 text-xs font-mono text-zinc-400">
      Loading 360° Reality Tour…
    </div>
  ),
});

export default function Tour360Page() {
  return (
    <ProjectArtifactGate
      requires={["G1_tour360"]}
      title="360° Reality Tour"
      subtitle="Equirectangular site walkthrough linked to room and zone snag pins"
    >
      <MobileSafeSpatialGate title="360° Reality Tour" subtitle="Equirectangular Walkthrough">
        <HeavySpatialView />
      </MobileSafeSpatialGate>
    </ProjectArtifactGate>
  );
}
