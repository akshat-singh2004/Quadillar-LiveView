import { ImageResponse } from "next/og";

export const alt = "Quadillar LiveView — Universal Construction Governance OS";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

function WireframeMark({ width, height, stroke, strokeWidth }: {
  width: number;
  height: number;
  stroke: string;
  strokeWidth: number;
}) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="24 56 192 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M 120 85 L 206 128 L 120 171 L 34 128 Z" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 120 68 L 137 76.5 L 120 85 L 103 76.5 Z" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <line x1="103" y1="76.5" x2="103" y2="118.5" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />
      <line x1="120" y1="85" x2="120" y2="110" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />
      <line x1="137" y1="76.5" x2="137" y2="118.5" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />
      <path d="M 76 90 L 93 98.5 L 76 107 L 59 98.5 Z" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 59 98.5 L 59 136.5 L 76 145 L 76 107" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <line x1="93" y1="98.5" x2="93" y2="136.5" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />
      <path d="M 164 90 L 181 98.5 L 164 107 L 147 98.5 Z" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 147 98.5 L 147 136.5 L 164 145 L 164 107" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <line x1="181" y1="98.5" x2="181" y2="136.5" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />
      <path d="M 120 110 L 137 118.5 L 120 127 L 103 118.5 Z" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 103 118.5 L 103 156.5 L 120 165 L 120 127" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <line x1="137" y1="118.5" x2="137" y2="156.5" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  );
}

export default function OpenGraphImage() {
  const pillars = ["BIM BASELINE", "VERNACULAR AI", "IS 875 SAFETY", "SHA-256 ESCROW"];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#09090B",
          backgroundImage:
            "radial-gradient(circle at 84% 24%, rgba(52, 211, 153, 0.14) 0%, rgba(9, 9, 11, 0) 48%), linear-gradient(135deg, #0D0E12 0%, #09090B 60%, #07080A 100%)",
          color: "#FFFFFF",
          padding: "56px 68px",
          fontFamily: "sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Subtle Architectural Blueprint Grid */}
        <svg
          width="1200"
          height="630"
          viewBox="0 0 1200 630"
          style={{ position: "absolute", top: 0, left: 0 }}
        >
          <g stroke="rgba(255,255,255,0.045)" strokeWidth="1">
            <line x1="68" y1="0" x2="68" y2="630" />
            <line x1="1132" y1="0" x2="1132" y2="630" />
            <line x1="0" y1="136" x2="1200" y2="136" />
            <line x1="0" y1="538" x2="1200" y2="538" />
            <line x1="810" y1="0" x2="810" y2="630" strokeDasharray="4 8" />
          </g>
          {/* Corner Crop Marks */}
          <g stroke="rgba(52,211,153,0.45)" strokeWidth="1.5" fill="none">
            <path d="M 32 54 L 32 32 L 54 32" />
            <path d="M 1168 54 L 1168 32 L 1146 32" />
            <path d="M 32 576 L 32 598 L 54 598" />
            <path d="M 1168 576 L 1168 598 L 1146 598" />
          </g>
        </svg>

        {/* Right-Side Architectural Wireframe Sculpture (Exact 3:2 Aspect Ratio) */}
        <div
          style={{
            position: "absolute",
            right: "-36px",
            top: "145px",
            display: "flex",
            opacity: 0.14,
          }}
        >
          <WireframeMark width={510} height={340} stroke="#FFFFFF" strokeWidth={2.4} />
        </div>

        {/* Top Brand Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "68px",
                height: "56px",
                borderRadius: "14px",
                border: "1px solid rgba(255,255,255,0.18)",
                backgroundColor: "#111216",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {/* Exact 3:2 proportions matching viewBox 192x128 */}
              <WireframeMark width={48} height={32} stroke="#FFFFFF" strokeWidth={4.2} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <span style={{ fontSize: "24px", fontWeight: 700, letterSpacing: "-0.02em" }}>
                Quadillar
              </span>
              <span
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.28em",
                  color: "#A1A1AA",
                  fontFamily: "monospace",
                }}
              >
                LIVEVIEW OS
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              borderRadius: "999px",
              border: "1px solid rgba(52, 211, 153, 0.35)",
              backgroundColor: "rgba(52, 211, 153, 0.1)",
              padding: "8px 18px",
              fontSize: "13px",
              fontFamily: "monospace",
              color: "#6EE7B7",
              letterSpacing: "0.1em",
            }}
          >
            <div
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "999px",
                backgroundColor: "#34D399",
              }}
            />
            DPIIT RECOGNIZED CONTECH
          </div>
        </div>

        {/* Center Editorial Hero */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "22px",
            maxWidth: "790px",
            position: "relative",
          }}
        >
          <div
            style={{
              fontSize: "13px",
              fontFamily: "monospace",
              letterSpacing: "0.24em",
              color: "#34D399",
            }}
          >
            PRE-CONSTRUCTION TO HANDOVER
          </div>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 700,
              lineHeight: 1.04,
              letterSpacing: "-0.035em",
              color: "#FAFAFA",
            }}
          >
            The Operating System for Governed Construction.
          </div>
          <div
            style={{
              fontSize: "21px",
              lineHeight: 1.45,
              color: "#A1A1AA",
              maxWidth: "700px",
            }}
          >
            Unifying deterministic BIM baselines, field voice intelligence, physics-locked site
            safety, and tamper-evident escrow control.
          </div>

          {/* Monospace Architectural Pillar Strip */}
          <div style={{ display: "flex", gap: "10px", paddingTop: "4px" }}>
            {pillars.map((tag) => (
              <div
                key={tag}
                style={{
                  display: "flex",
                  borderRadius: "8px",
                  border: "1px solid rgba(255,255,255,0.14)",
                  backgroundColor: "rgba(255,255,255,0.04)",
                  padding: "7px 13px",
                  fontSize: "12px",
                  fontFamily: "monospace",
                  letterSpacing: "0.08em",
                  color: "#E4E4E7",
                }}
              >
                {tag}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Architectural Footer Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: "18px",
            fontSize: "14px",
            fontFamily: "monospace",
            color: "#71717A",
            position: "relative",
          }}
        >
          <span>QUADILLAR CONTECH PVT. LTD. • LUCKNOW, INDIA</span>
          <span style={{ color: "#E4E4E7", letterSpacing: "0.04em" }}>quadillarcontech.me</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
