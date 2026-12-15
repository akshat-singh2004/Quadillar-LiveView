import { QuadillarLoader } from "@/components/brand/QuadillarLoader";

export default function GlobalLoading() {
  return (
    <QuadillarLoader
      fullscreen
      size={74}
      label="Quadillar LiveView"
      sublabel="Synchronizing workspace…"
      theme="dark"
    />
  );
}
