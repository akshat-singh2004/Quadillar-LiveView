# Quadillar LiveView — End-to-End Master Construction Benchmark Dossier
**Benchmark Project:** Surat Diamond Bourse (SDB), DREAM City, Khajod, Surat, Gujarat
**Project Slug:** `sdb-dream-city-surat`
**Purpose:** Clean-slate, molecular-level validation of every calculation, compliance gate, spatial disambiguation rule, legal timestamp, escrow hold, and audit hash chain before running physical scale-model captures.

---

## 1. Master Project Envelope `[DOCUMENTED]`
- **Geofence Centroid:** `21.10965° N, 72.79545° E` (`35.54 acres` / `14.38 ha`)
- **Built-Up Area & Height:** `660,000 m²` (`~6.6–7.1M sq ft`), Height `81.9 m`
- **Structural Topology:** `9` interconnected towers (`T1–T9`), `2 Basements + G + 15 Floors`, central spine + `9` *Panchtattva* courts
- **Identical-Unit Profile:** `4,200–4,500` offices (`2,700` @ `300 sq ft` across 5 towers, `900` @ `500 sq ft`), `27` jewellery showrooms, `4,500` car + `10,000` 2W parking
- **Commercial Baseline:** Main EPC (PSP Projects Ltd., FIDIC lump-sum): `₹1,858.50 Cr`; Total complex cost: `~₹3,200 Cr` (MEP `~₹500 Cr`, Façade `~₹300 Cr`)
- **Key Stakeholders:** Client: Surat Diamond Bourse | EPC: PSP Projects Ltd. | Architect: Morphogenesis | Structural: JW Consultants LLP | Geotech: Geocon International | MEP: AECOM India | PMC: Masters Management Consultants | Cost: Gleeds Hooloomann | Lifts: TAK Consulting (`131` lifts @ `3 m/s`)
- **Baseline Timeline:** Foundation Stone `15 Feb 2015` | EPC Start `5 Dec 2017` (30-month baseline -> `12 Jun 2020`) | Completion `Jul 2023` | Commercial Inauguration `17 Dec 2023`

---

## 2. Molecular Verification Matrix (Hand-Worked Ground Truth)

### Phase 0 — Geotechnical & Statutory `[MOLECULAR SYNTHESIS grounded in Surat coastal alluvium]`
- 18 boreholes (`BH-01..BH-18`) to `-30 m`; water table `-2.8 m` EGL; 2-basement excavation `-9.2 m`; SBC `240 kN/m²` at `-9.5 m`; `1,000 mm` Ø piles to `-24 m` + `1,800 mm` M40/M50 raft.
- Real dewatering surge `[DOCUMENTED]`: `60` submersible pumps initially -> `6` pumps post basement closure.

### Phase 1 — BIM IDS 1.0 Intake Gate & Client Drawing Delay `[DOCUMENTED trigger + MOLECULAR SYNTHESIS]`
- `SDB_T5_STRUCT_R03.ifc` (Towers 5–9 on-time release): 100% IDS compliant -> `APPROVE_BIM_FOR_CONSTRUCTION`.
- `SDB_T2_STRUCT_R01.ifc` (Towers 1–4 late client release): Missing `FireRating` on 6 shear walls + missing `ConcreteGrade` on 3 transfer beams -> `REJECT_INCOMPLETE_BIM` + `+45d` EOT hindrance claim.

### Phase 2 — Substructure LoRaWAN ASTM C1074 Maturity & Thermal Gate (Bit 10) `[MOLECULAR SYNTHESIS]`
- **Pour A (`POUR-SDB-T5-RAFT`, M50, `1,800 mm` mass raft):**
  - Samples `(hr, coreC, surfC)`: `(0, 32.0, 29.0)`, `(18, 76.2, 47.5)`, `(36, 68.0, 43.0)`.
  - Hand math: `peakCore = 76.2°C (> 70°C DEF risk)`, `maxDeltaT = 28.7°C (> 20°C thermal crack limit)`.
  - Expected: `HTTP 409`, `THERMAL_CRACK_INTERVENTION`, Supabase `ncr_escrow_gates = LOCKED` (`₹5,25,000` lien).
- **Pour B (`POUR-SDB-T5-L07`, M35, `200 mm` typical slab):**
  - Samples: `(0, 30.0, 28.0)`, `(24, 52.0, 40.0)`, `(72, 39.0, 32.0)`, `(120, 33.0, 29.0)`.
  - Hand math (datum `T0 = -10°C`): `M = 1224 + 2664 + 2208 = 6096 °C·hr`, `peakCore = 52.0°C`, `maxDeltaT = 12.0°C`.
  - Expected: `HTTP 200`, `APPROVE_DESHUTTERING`, `persistedLedger = true`, `persistedEscrowGate = false`.

### Phase 3A — Batching Plant PLC + Weighbridge Triangulation (Bit 6) `[MOLECULAR SYNTHESIS]`
- Density `2,400 kg/m³`, M40 rate `₹6,800/m³`, Challan `7.00 m³`.
- **Batch `SDB-B501` (Compliant):** Gross `28,840 kg`, Tare `12,100 kg` -> Net `16,740 kg` (`6.975 m³`, `-0.36%`), Cement `410 kg/m³`, Water `156 L/m³` (`W/C = 0.380`) -> `RELEASE_POUR_PERMIT`.
- **Batch `SDB-B502` (Diluted Ghost Pour):** Gross `26,420 kg`, Tare `12,100 kg` -> Net `14,320 kg` (`5.967 m³`, `-14.76%` / `1.033 m³` ghost theft `₹7,027`), Cement `315 kg/m³`, Water `175 L/m³` (`W/C = 0.556 > 0.45`) -> `HOLD_ESCROW_NCR`.

### Phase 3B — GSTN E-Way + ULIP VAHAN & FASTag 4-Way Gate (Bit 9) `[MOLECULAR SYNTHESIS]`
- **GRN-SDB-0412 (Valid TMT):** Declared `24,500 kg` (`₹14,21,000`), `GJ05BT8821` (GVW `35,000 kg`), Gross `34,620` / Tare `10,200` -> Net `24,420 kg` (`-0.33%`), FASTag `42 km / 60 min = 42.0 km/h` -> `RELEASE_GRN_GATE`.
- **GRN-SDB-0413 (Ghost/Cloned TMT):** Declared `22,000 kg` (`₹12,76,000`), `GJ05CU4190` (GVW `16,200 kg`), Gross `24,900` / Tare `6,100` -> Net `18,800 kg` (`-14.5%` shortfall + `+8,700 kg` GVW overload), FASTag `112 km / 20 min = 336.0 km/h` -> `HOLD_FRAUD_NCR` + Supabase `LOCKED`.

### Phase 3C — NABL ULR Anti-Fraud & IS 456:2000 Table 11 Cubes (Bit 4A) `[MOLECULAR SYNTHESIS]`
- **Valid (`SDB-T5-C14`, M40, 28d):** ULR `TC1089123000004812F`, Date `2023-03-14`, Cubes `[44.8, 45.6, 44.2]` -> Mean `44.87 MPa`, Min `44.2 MPa` -> `RELEASE_MILESTONE`.
- **Forged (`SDB-T2-W08`, M40, 28d):** ULR `TC1089121000000000P` (year mismatch, zeroed serial, partial `P`), Date `2023-03-14`, Cubes `[35.2, 39.8, 42.1]` -> Mean `39.03 MPa`, Min `35.2 MPa` -> `HOLD_ESCROW_NCR` + Supabase `LOCKED`.

### Phase 4 — Vernacular Voice-to-BIM (Bit 4B) & 9-Tower Spatial Disambiguation (Bit 5) `[MOLECULAR SYNTHESIS]`
- Hinglish log: `"Sir, Tower 7 core wall shuttering kholne par 26 mm bulge aur M40 concrete mein honeycombing dikh rahi hai, rebar cover kam lag raha hai."` -> `IfcWall`, `M40`, `26 mm`, matched IFC `GlobalId`, Supabase `LOCKED`.
- Identical office disambiguation: `SDB-T3-L08-O304` (`21.10910, 72.79480`) vs `SDB-T7-L08-O304` (`21.11020, 72.79610`) bound via `unit_id` + plot GPS + SHA-256 ledger.

### Phase 5 — Commercial EVM, RFC 3161 Legal Notary & Fail-Closed Escrow (Bits 7–8) `[DOCUMENTED baseline + MOLECULAR SYNTHESIS]`
- Month 18 EVM checkpoint: `BAC = ₹1,858.50 Cr`, `PV = ₹929.25 Cr`, `EV = ₹836.33 Cr`, `AC = ₹871.18 Cr` -> `SPI = 0.900`, `CPI = 0.960`, `CV = -₹34.85 Cr`, `SV = -₹92.92 Cr`, `EAC = ₹1,935.94 Cr`.
- RFC 3161 TSA seal on `SDB-T2-W08` defect hash -> `digestBoundInToken = true`, `nonceBoundInToken = true`.
- RazorpayX `₹45,00,000` RA Bill test: `LOCKED` -> `HTTP 409 BLOCKED_BY_ESCROW_GATE`; `CLEARED` -> `HTTP 200` with idempotent UTR + audit receipt SHA-256.

### Phase 6 & 7 — Commissioning, BCF 3.0 & BSA-63 Chain Verification `[DOCUMENTED + SYSTEM AUDIT]`
- `131` lifts (`3 m/s`), radiant cooling, rooftop solar (`545 t` RMC + `40 t` HDG steel), IGBC Platinum.
- Verify `/api/quality/bcf-export` `.bcfzip` XML + `/api/audit/verify-chain` zero-break SHA-256 continuity.
