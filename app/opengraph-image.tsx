import { ImageResponse } from "next/og";

export const alt = "Quadillar LiveView — Universal Construction Governance OS";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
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
          color: "#FFFFFF",
          padding: "64px 72px",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Top Brand Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "16px",
                border: "1px solid rgba(255,255,255,0.16)",
                backgroundColor: "#111216",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="44"
                height="44"
                viewBox="24 56 192 128"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M 120 85 L 206 128 L 120 171 L 34 128 Z"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M 120 68 L 137 76.5 L 120 85 L 103 76.5 Z"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <line x1="103" y1="76.5" x2="103" y2="118.5" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
                <line x1="120" y1="85" x2="120" y2="110" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
                <line x1="137" y1="76.5" x2="137" y2="118.5" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
                <path
                  d="M 76 90 L 93 98.5 L 76 107 L 59 98.5 Z"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M 59 98.5 L 59 136.5 L 76 145 L 76 107"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <line x1="93" y1="98.5" x2="93" y2="136.5" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
                <path
                  d="M 164 90 L 181 98.5 L 164 107 L 147 98.5 Z"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M 147 98.5 L 147 136.5 L 164 145 L 164 107"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <line x1="181" y1="98.5" x2="181" y2="136.5" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
                <path
                  d="M 120 110 L 137 118.5 L 120 127 L 103 118.5 Z"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M 103 118.5 L 103 156.5 L 120 165 L 120 127"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <line x1="137" y1="118.5" x2="137" y2="156.5" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
              </svg>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "24px", fontWeight: 600, letterSpacing: "-0.02em" }}>
                Quadillar
              </span>
              <span
                style={{
                  fontSize: "12px",
                  letterSpacing: "0.24em",
                  color: "#A1A1AA",
                  textTransform: "uppercase",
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
              gap: "8px",
              borderRadius: "999px",
              border: "1px solid rgba(52, 211, 153, 0.35)",
              backgroundColor: "rgba(52, 211, 153, 0.1)",
              padding: "8px 18px",
              fontSize: "14px",
              color: "#6EE7B7",
              letterSpacing: "0.08em",
            }}
          >
            DPIIT RECOGNIZED CONTECH
          </div>
        </div>

        {/* Center Headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 600,
              lineHeight: 1.06,
              letterSpacing: "-0.03em",
            }}
          >
            Universal Construction Governance OS.
          </div>
          <div
            style={{
              fontSize: "24px",
              lineHeight: 1.4,
              color: "#A1A1AA",
            }}
          >
            Deterministic BIM baselines, vernacular site intake, physics-locked safety, and
            cryptographically verified escrow control.
          </div>
        </div>

        {/* Bottom Architectural Meta Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.12)",
            paddingTop: "24px",
            fontSize: "16px",
            color: "#71717A",
          }}
        >
          <span>Quadillar ConTech Pvt. Ltd. • Lucknow, India</span>
          <span style={{ color: "#E4E4E7" }}>quadillarcontech.me</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
