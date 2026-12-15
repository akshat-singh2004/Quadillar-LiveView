"use client";

import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";

const HeavyView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[60vh] items-center justify-center bg-zinc-950 text-xs font-mono text-zinc-400">
      Loading Site QR Drawing Anchors…
    </div>
  ),
});

export default function GatedRoutePage() {
  return (
    <ProjectArtifactGate requires={["G2_gfc"]} title="Site QR Drawing Anchors" subtitle="Zone-level QR tags linked to frozen GFC drawing revisions">
      <HeavyView />
    </ProjectArtifactGate>
  );
}
