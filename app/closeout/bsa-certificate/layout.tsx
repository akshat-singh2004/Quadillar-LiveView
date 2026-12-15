import type { ReactNode } from "react";
import { EngineeringAdvisoryBanner } from "@/components/EngineeringAdvisoryBanner";

export default function QuarantinedModuleLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <EngineeringAdvisoryBanner moduleName="Evidence & Audit Layer (BSA 2023 Certificate Draft)" maturityLevel="L1" />
      {children}
    </>
  );
}
