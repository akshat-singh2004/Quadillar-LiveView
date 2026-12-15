import type { ReactNode } from "react";
import { EngineeringAdvisoryBanner } from "@/components/EngineeringAdvisoryBanner";

export default function QuarantinedModuleLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <EngineeringAdvisoryBanner moduleName="NDT / UPV Assessment Module" maturityLevel="L0" />
      {children}
    </>
  );
}
