"use client";

import * as THREE from "three";

export interface PbrTextureAtlas {
  curtainGlassMap: THREE.CanvasTexture;
  curtainGlassBump: THREE.CanvasTexture;
  curtainGlassRoughness: THREE.CanvasTexture;
  boardConcreteMap: THREE.CanvasTexture;
  boardConcreteBump: THREE.CanvasTexture;
  asphaltRoadMap: THREE.CanvasTexture;
  asphaltRoadBump: THREE.CanvasTexture;
  hoardingRibMap: THREE.CanvasTexture;
  hoardingRibBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

function toTex(
  c: HTMLCanvasElement,
  repX: number,
  repY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 8;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

/**
 * Generates 1024x1024 multi-channel architectural PBR maps (albedo, bump, roughness)
 * so towers, concrete, roads, and hoarding read as real materials instead of flat primitives.
 */
export function createPbrTextureAtlas(): PbrTextureAtlas {
  // 1. ARCHITECTURAL CURTAIN WALL GLASS (1024x1024) — Recessed Interior Floors, Ceiling Lights & Mullion Depth
  const [gColC, gCol] = makeCanvas(1024, 1024);
  const [gBmpC, gBmp] = makeCanvas(1024, 1024);
  const [gRghC, gRgh] = makeCanvas(1024, 1024);

  if (gCol && gBmp && gRgh) {
    const grad = gCol.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, "#1d3b58");
    grad.addColorStop(0.5, "#14293f");
    grad.addColorStop(1, "#0d1c2d");
    gCol.fillStyle = grad;
    gCol.fillRect(0, 0, 1024, 1024);

    gBmp.fillStyle = "#808080";
    gBmp.fillRect(0, 0, 1024, 1024);

    gRgh.fillStyle = "#181818"; // glossy glass panes
    gRgh.fillRect(0, 0, 1024, 1024);

    const cols = 8;
    const rows = 4;
    const pw = 1024 / cols;
    const ph = 1024 / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * pw;
        const y = r * ph;
        const hash = (r * 31 + c * 17) % 11;

        // Subtle interior room depth + warm office ceiling light strips behind glass
        const lit = hash % 3 !== 0;
        const paneGrad = gCol.createLinearGradient(x, y, x, y + ph);
        paneGrad.addColorStop(0, lit ? "rgba(219, 234, 254, 0.28)" : "rgba(15, 23, 42, 0.55)");
        paneGrad.addColorStop(0.22, lit ? "rgba(186, 230, 253, 0.14)" : "rgba(15, 23, 42, 0.45)");
        paneGrad.addColorStop(0.75, "rgba(15, 23, 42, 0.35)");
        paneGrad.addColorStop(1, "rgba(30, 41, 59, 0.72)");
        gCol.fillStyle = paneGrad;
        gCol.fillRect(x + 8, y + 10, pw - 16, ph - 20);

        // Recessed fluorescent ceiling strip visible inside office bay
        if (lit) {
          gCol.fillStyle = "rgba(241, 245, 249, 0.34)";
          gCol.fillRect(x + 22, y + 26, pw - 44, 10);
          // Optional partial venetian blind shadow
          if (hash % 4 === 1) {
            gCol.fillStyle = "rgba(15, 23, 42, 0.32)";
            gCol.fillRect(x + 10, y + 12, pw - 20, ph * 0.36);
          }
        }

        // Aluminum mullion frame & transom (raised in bump, rougher than glass)
        gCol.strokeStyle = "#1e293b";
        gCol.lineWidth = 10;
        gCol.strokeRect(x + 4, y + 4, pw - 8, ph - 8);

        gBmp.strokeStyle = "#f2f2f2";
        gBmp.lineWidth = 12;
        gBmp.strokeRect(x + 4, y + 4, pw - 8, ph - 8);

        gRgh.strokeStyle = "#a8a8a8";
        gRgh.lineWidth = 12;
        gRgh.strokeRect(x + 4, y + 4, pw - 8, ph - 8);
      }
      // Spandrel horizontal band per floor
      const sy = r * ph + ph - 30;
      gCol.fillStyle = "#111827";
      gCol.fillRect(0, sy, 1024, 28);
      gBmp.fillStyle = "#c8c8c8";
      gBmp.fillRect(0, sy, 1024, 28);
      gRgh.fillStyle = "#7a7a7a";
      gRgh.fillRect(0, sy, 1024, 28);
    }
  }

  // 2. BOARD-FORMED ARCHITECTURAL CONCRETE (1024x1024) — Panel Seams, Tie-Rod Cones & Micro-Grain
  const [cColC, cCol] = makeCanvas(1024, 1024);
  const [cBmpC, cBmp] = makeCanvas(1024, 1024);

  if (cCol && cBmp) {
    cCol.fillStyle = "#cfd6df";
    cCol.fillRect(0, 0, 1024, 1024);
    cBmp.fillStyle = "#808080";
    cBmp.fillRect(0, 0, 1024, 1024);

    // Subtle aggregate micro-speckle & weathering streaks
    for (let i = 0; i < 16000; i++) {
      const x = (i * 73) % 1024;
      const y = (i * 137 + Math.floor(i / 1024) * 29) % 1024;
      const delta = ((i * 19) % 28) - 14;
      const v = 204 + delta;
      cCol.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      cCol.fillRect(x, y, 2, 2);

      const bv = 128 + delta * 2;
      cBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
      cBmp.fillRect(x, y, 2, 2);
    }

    // Formwork panel joints + steel tie-rod holes
    const pw = 256;
    const ph = 128;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 4; c++) {
        const x = c * pw;
        const y = r * ph;
        cCol.strokeStyle = "rgba(71, 85, 105, 0.32)";
        cCol.lineWidth = 2;
        cCol.strokeRect(x, y, pw, ph);

        cBmp.strokeStyle = "#3c3c3c";
        cBmp.lineWidth = 3;
        cBmp.strokeRect(x, y, pw, ph);

        // 2 tie-rod cone indentations per formwork panel
        for (const tx of [x + 64, x + 192]) {
          const ty = y + 64;
          cCol.fillStyle = "rgba(51, 65, 85, 0.42)";
          cCol.beginPath();
          cCol.arc(tx, ty, 5, 0, Math.PI * 2);
          cCol.fill();

          cBmp.fillStyle = "#222222";
          cBmp.beginPath();
          cBmp.arc(tx, ty, 6, 0, Math.PI * 2);
          cBmp.fill();
        }
      }
    }
  }

  // 3. WEATHERED SITE ASPHALT ROAD (1024x1024) — Bitumen Grain, Tire Wear Tracks & Crisp Lane Lines
  const [aColC, aCol] = makeCanvas(1024, 1024);
  const [aBmpC, aBmp] = makeCanvas(1024, 1024);

  if (aCol && aBmp) {
    aCol.fillStyle = "#2b303a";
    aCol.fillRect(0, 0, 1024, 1024);
    aBmp.fillStyle = "#7a7a7a";
    aBmp.fillRect(0, 0, 1024, 1024);

    for (let i = 0; i < 22000; i++) {
      const x = (i * 89) % 1024;
      const y = (i * 151 + Math.floor(i / 1024) * 37) % 1024;
      const v = 34 + ((i * 23) % 34);
      aCol.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
      aCol.fillRect(x, y, 2, 2);

      const bv = 96 + ((i * 29) % 68);
      aBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
      aBmp.fillRect(x, y, 2, 2);
    }

    // Subtle worn dual-tire tracks + weathered site dust patches
    aCol.fillStyle = "rgba(148, 163, 184, 0.06)";
    aCol.fillRect(0, 210, 1024, 110);
    aCol.fillRect(0, 700, 1024, 110);
  }

  // 4. CORRUGATED GALVANIZED SITE HOARDING (512x512) — Ribbed Metal + Safety Caution Stripe
  const [hColC, hCol] = makeCanvas(512, 512);
  const [hBmpC, hBmp] = makeCanvas(512, 512);

  if (hCol && hBmp) {
    hCol.fillStyle = "#1e293b";
    hCol.fillRect(0, 0, 512, 512);
    hBmp.fillStyle = "#808080";
    hBmp.fillRect(0, 0, 512, 512);

    for (let x = 0; x < 512; x += 16) {
      hCol.fillStyle = "rgba(255,255,255,0.06)";
      hCol.fillRect(x, 0, 7, 512);
      hCol.fillStyle = "rgba(0,0,0,0.18)";
      hCol.fillRect(x + 8, 0, 7, 512);

      hBmp.fillStyle = "#d8d8d8";
      hBmp.fillRect(x, 0, 7, 512);
      hBmp.fillStyle = "#363636";
      hBmp.fillRect(x + 8, 0, 7, 512);
    }
    // High-visibility white/blue site branding stripe along top + hazard band near base
    hCol.fillStyle = "#0284c7";
    hCol.fillRect(0, 42, 512, 24);
    hCol.fillStyle = "#f59e0b";
    hCol.fillRect(0, 444, 512, 28);
  }

  const curtainGlassMap = toTex(gColC, 2, 2, true);
  const curtainGlassBump = toTex(gBmpC, 2, 2, false);
  const curtainGlassRoughness = toTex(gRghC, 2, 2, false);
  const boardConcreteMap = toTex(cColC, 3, 3, true);
  const boardConcreteBump = toTex(cBmpC, 3, 3, false);
  const asphaltRoadMap = toTex(aColC, 12, 12, true);
  const asphaltRoadBump = toTex(aBmpC, 12, 12, false);
  const hoardingRibMap = toTex(hColC, 14, 1, true);
  const hoardingRibBump = toTex(hBmpC, 14, 1, false);

  return {
    curtainGlassMap,
    curtainGlassBump,
    curtainGlassRoughness,
    boardConcreteMap,
    boardConcreteBump,
    asphaltRoadMap,
    asphaltRoadBump,
    hoardingRibMap,
    hoardingRibBump,
    dispose() {
      curtainGlassMap.dispose();
      curtainGlassBump.dispose();
      curtainGlassRoughness.dispose();
      boardConcreteMap.dispose();
      boardConcreteBump.dispose();
      asphaltRoadMap.dispose();
      asphaltRoadBump.dispose();
      hoardingRibMap.dispose();
      hoardingRibBump.dispose();
    },
  };
}
