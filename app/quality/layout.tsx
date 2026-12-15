import type { ReactNode } from "react";
import { EngineeringAdvisoryBanner } from "@/components/EngineeringAdvisoryBanner";

export default function QuarantinedModuleLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <EngineeringAdvisoryBanner moduleName="Quality, Pour Card, NCR & Scan-vs-BIM Modules" maturityLevel="L1" />
      {children}
    </>
  );
}
