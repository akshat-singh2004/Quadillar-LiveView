"use client";

import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import dynamic from "next/dynamic";
import { ProjectArtifactGate } from "@/components/spatial/ProjectArtifactGate";
import { MobileSafeSpatialGate } from "@/components/spatial/MobileSafeSpatialGate";
import { QosDualModeAuditPanel } from "@/components/quality/QosDualModeAuditPanel";

const HeavySpatialView = dynamic(() => import("./_ClientView"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[210px] md:min-h-[100dvh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
      <QuadillarLogo size={56} mode="loader" className="text-zinc-200" />
      <span>Loading LiDAR Scan vs BIM Deviation…</span>
    </div>
  ),
});

export default function ScanVsBimPage() {
  return (
    <div className="space-y-6">
      <ProjectArtifactGate
        requires={["G1_bim", "G1_lidar"]}
        title="LiDAR Scan vs BIM Deviation"
        subtitle="Millimeter tolerance heatmap comparing as-built site point clouds against the project BIM"
      >
        <MobileSafeSpatialGate
          title="LiDAR Scan vs BIM Deviation"
          subtitle="IS 456 Millimeter Tolerance Heatmap"
        >
          <HeavySpatialView />
        </MobileSafeSpatialGate>
      </ProjectArtifactGate>

      <div className="mx-auto max-w-7xl px-4 pb-10 sm:px-6">
        <QosDualModeAuditPanel />
      </div>
    </div>
  );
}
