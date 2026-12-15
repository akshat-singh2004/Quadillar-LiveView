import type { ReactNode } from "react";
import { EngineeringAdvisoryBanner } from "@/components/EngineeringAdvisoryBanner";

export default function QuarantinedModuleLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <EngineeringAdvisoryBanner moduleName="Hindrance & EOT Scenario Analysis" maturityLevel="L0" />
      {children}
    </>
  );
}
