from __future__ import annotations

import argparse
import asyncio
import hashlib
import inspect
import json
from datetime import datetime, timezone
from pathlib import Path

from pymodbus.client import AsyncModbusTcpClient
from pymodbus.datastore import ModbusSequentialDataBlock, ModbusServerContext
from pymodbus.server import StartAsyncTcpServer

try:
    from pymodbus.datastore import ModbusDeviceContext as DeviceContext
except ImportError:
    from pymodbus.datastore import ModbusSlaveContext as DeviceContext


# IS 456:2000 Table 5 limits (Severe exposure defaults for structural RCC)
IS456_GRADE_RULES = {
    20: {"grade": "M20", "max_wc": 0.55, "min_cement_kg_m3": 300.0, "rate_inr_m3": 5100.0},
    25: {"grade": "M25", "max_wc": 0.50, "min_cement_kg_m3": 300.0, "rate_inr_m3": 5600.0},
    30: {"grade": "M30", "max_wc": 0.45, "min_cement_kg_m3": 320.0, "rate_inr_m3": 6200.0},
    35: {"grade": "M35", "max_wc": 0.45, "min_cement_kg_m3": 340.0, "rate_inr_m3": 6800.0},
    40: {"grade": "M40", "max_wc": 0.40, "min_cement_kg_m3": 360.0, "rate_inr_m3": 7500.0},
    50: {"grade": "M50", "max_wc": 0.40, "min_cement_kg_m3": 380.0, "rate_inr_m3": 8600.0},
}

# Holding Register Map (Standard 16-bit PLC + Weighbridge Gateway)
# Reg 0: batch_id
# Reg 1: target_grade_mpa (e.g. 30 -> M30)
# Reg 2: cement_kg_per_m3
# Reg 3: water_liters_per_m3
# Reg 4: agg_20mm_kg_per_m3
# Reg 5: agg_10mm_kg_per_m3
# Reg 6: sand_kg_per_m3
# Reg 7: admixture_grams_per_m3
# Reg 8: challan_volume_x100_m3 (e.g. 600 -> 6.00 m3)
# Reg 9: weighbridge_gross_10kg (e.g. 2446 -> 24,460 kg)
# Reg 10: weighbridge_tare_10kg (e.g. 1000 -> 10,000 kg)


def decode_and_audit_registers(regs: list[int], project_id: str, plc_host: str, unit_id: int) -> dict:
    if not isinstance(regs, (list, tuple)) or len(regs) < 11:
        err_rec = {
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "project_id": project_id,
            "protocol": "MODBUS_TCP_PLC_WEIGHBRIDGE",
            "plc_endpoint": plc_host,
            "unit_id": unit_id,
            "batch_id": "BATCH-TRUNCATED",
            "target_grade": "INVALID",
            "plc_mix_per_m3": {},
            "weighbridge_triangulation": {},
            "financial_impact": {"rate_inr_per_m3": 0.0, "ghost_volume_theft_inr": 0.0, "recommended_escrow_hold_inr": 0.0},
            "gate_decision": "HOLD_ESCROW_NCR",
            "violations": [f"Truncated Modbus register frame: expected 11 registers, received {len(regs) if isinstance(regs, (list, tuple)) else 0}."],
        }
        err_rec["evidence_sha256"] = hashlib.sha256(json.dumps(err_rec, sort_keys=True).encode("utf-8")).hexdigest()
        return err_rec

    batch_id = int(regs[0])
    grade_mpa = int(regs[1])
    cement_kg = float(regs[2])
    water_l = float(regs[3])
    agg20_kg = float(regs[4])
    agg10_kg = float(regs[5])
    sand_kg = float(regs[6])
    admix_g = float(regs[7])
    challan_vol_m3 = round(regs[8] / 100.0, 2)
    gross_kg = float(regs[9] * 10)
    tare_kg = float(regs[10] * 10)
    net_concrete_kg = max(0.0, gross_kg - tare_kg)

    # Compute mix density from actual PLC batch weights (fallback 2400 kg/m3)
    wet_density_kg_m3 = cement_kg + water_l + agg20_kg + agg10_kg + sand_kg + (admix_g / 1000.0)
    if wet_density_kg_m3 < 1800.0 or wet_density_kg_m3 > 2700.0:
        wet_density_kg_m3 = 2400.0

    actual_vol_m3 = round(net_concrete_kg / wet_density_kg_m3, 2)
    vol_delta_m3 = round(actual_vol_m3 - challan_vol_m3, 2)
    ghost_shortfall_m3 = round(max(0.0, challan_vol_m3 - actual_vol_m3), 2)
    ghost_pct = round(100.0 * ghost_shortfall_m3 / max(challan_vol_m3, 0.01), 2)

    wc_ratio = round(water_l / max(cement_kg, 1.0), 3)
    known_grade = grade_mpa in IS456_GRADE_RULES
    rule = IS456_GRADE_RULES.get(grade_mpa, {"grade": f"M{grade_mpa}-UNSUPPORTED", "max_wc": 0.40, "min_cement_kg_m3": 360.0, "rate_inr_m3": 7500.0})
    admix_pct = round(100.0 * (admix_g / 1000.0) / max(cement_kg, 1.0), 2)

    violations: list[str] = []
    if not known_grade:
        violations.append(f"Unsupported/corrupt PLC concrete grade register value: M{grade_mpa} not in IS 456 Table 5 ruleset.")
    if challan_vol_m3 <= 0.0:
        violations.append(f"Invalid zero/negative challan volume ({challan_vol_m3} m3).")
    if gross_kg <= tare_kg or tare_kg <= 0.0:
        violations.append(f"Weighbridge scale fault: gross ({gross_kg} kg) must exceed positive tare ({tare_kg} kg).")
    if cement_kg <= 0.0:
        violations.append("Zero/negative cement weight reported by batching plant PLC.")
    if wc_ratio > rule["max_wc"]:
        violations.append(
            f"IS 456 W/C breach: {wc_ratio:.3f} > max {rule['max_wc']:.2f} for {rule['grade']} (water adulteration risk)."
        )
    if cement_kg < rule["min_cement_kg_m3"]:
        violations.append(
            f"IS 456 Cement under-dosing: {cement_kg:.1f} kg/m3 < min {rule['min_cement_kg_m3']:.1f} kg/m3 for {rule['grade']}."
        )
    if ghost_pct > 2.5:
        violations.append(
            f"Weighbridge Ghost Volume: Challan claims {challan_vol_m3:.2f} m3, actual net mass {net_concrete_kg:.0f} kg = {actual_vol_m3:.2f} m3 ({ghost_shortfall_m3:.2f} m3 / {ghost_pct:.1f}% short)."
        )
    if admix_pct > 2.0:
        violations.append(f"Excessive plasticizer dosing: {admix_pct:.2f}% > 2.0% IS 9103 ceiling.")

    ghost_theft_inr = round(ghost_shortfall_m3 * rule["rate_inr_m3"], 2)
    # Full batch rejection lien if structural mix fails IS 456
    batch_value_inr = round(challan_vol_m3 * rule["rate_inr_m3"], 2)
    escrow_hold_inr = batch_value_inr if (wc_ratio > rule["max_wc"] or cement_kg < rule["min_cement_kg_m3"]) else ghost_theft_inr

    gate_decision = "HOLD_ESCROW_NCR" if violations else "RELEASE_POUR_PERMIT"

    record = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "project_id": project_id,
        "protocol": "MODBUS_TCP_PLC_WEIGHBRIDGE",
        "plc_endpoint": plc_host,
        "unit_id": unit_id,
        "batch_id": f"BATCH-{batch_id:04d}",
        "target_grade": rule["grade"],
        "plc_mix_per_m3": {
            "cement_kg": cement_kg,
            "water_l": water_l,
            "agg_20mm_kg": agg20_kg,
            "agg_10mm_kg": agg10_kg,
            "sand_kg": sand_kg,
            "admixture_g": admix_g,
            "wc_ratio": wc_ratio,
            "wet_density_kg_m3": round(wet_density_kg_m3, 1),
        },
        "weighbridge_triangulation": {
            "gross_kg": gross_kg,
            "tare_kg": tare_kg,
            "net_concrete_kg": net_concrete_kg,
            "challan_volume_m3": challan_vol_m3,
            "actual_volume_m3": actual_vol_m3,
            "volume_delta_m3": vol_delta_m3,
            "ghost_shortfall_m3": ghost_shortfall_m3,
            "ghost_shortfall_pct": ghost_pct,
        },
        "financial_impact": {
            "rate_inr_per_m3": rule["rate_inr_m3"],
            "ghost_volume_theft_inr": ghost_theft_inr,
            "recommended_escrow_hold_inr": escrow_hold_inr,
        },
        "gate_decision": gate_decision,
        "violations": violations,
    }
    record["evidence_sha256"] = hashlib.sha256(
        json.dumps(record, sort_keys=True).encode("utf-8")
    ).hexdigest()
    return record


async def read_registers_compat(client: AsyncModbusTcpClient, address: int, count: int, unit_id: int) -> list[int]:
    """Handle pymodbus 3.x keyword differences (device_id vs slave) safely."""
    sig = inspect.signature(client.read_holding_registers)
    kwargs = {"count": count}
    if "device_id" in sig.parameters:
        kwargs["device_id"] = unit_id
    elif "slave" in sig.parameters:
        kwargs["slave"] = unit_id
    resp = await client.read_holding_registers(address, **kwargs)
    if resp.isError():
        raise RuntimeError(f"Modbus read error: {resp}")
    return list(resp.registers)


def make_server_context(hr_values: list[int]) -> ModbusServerContext:
    # 1-based padding + 0-based safety: expose values starting at index 0
    block = ModbusSequentialDataBlock(1, hr_values)
    store = DeviceContext(hr=block)
    sig = inspect.signature(ModbusServerContext.__init__)
    if "devices" in sig.parameters:
        return ModbusServerContext(devices=store, single=True)
    return ModbusServerContext(slaves=store, single=True)


async def _serve_and_poll_once(host: str, port: int, registers: list[int], project_id: str) -> dict:
    context = make_server_context(registers)
    server_task = asyncio.create_task(StartAsyncTcpServer(context=context, address=(host, port)))
    await asyncio.sleep(0.35)
    client = AsyncModbusTcpClient(host=host, port=port)
    try:
        if not await client.connect():
            raise RuntimeError(f"Could not connect to Modbus TCP server at {host}:{port}")
        regs = await read_registers_compat(client, 0, len(registers), unit_id=1)
        assert regs[0] == registers[0], f"Register alignment mismatch: expected {registers[0]}, got {regs[0]}"
        return decode_and_audit_registers(regs, project_id, f"{host}:{port}", 1)
    finally:
        client.close()
        server_task.cancel()
        try:
            await server_task
        except asyncio.CancelledError:
            pass


async def run_live_simulation(host: str, port: int, project_id: str) -> list[dict]:
    # Batch 101: Compliant M30, 6.00 m3, W/C=0.421, Net=14,460 kg
    batch_101 = [101, 30, 385, 162, 680, 450, 720, 3850, 600, 2446, 1000]
    # Batch 102: Cement skimmed to 310 kg, Water 175 L (W/C=0.565), Net=11,520 kg = 4.80 m3 vs 6.00 m3 challan
    batch_102 = [102, 30, 310, 175, 700, 460, 750, 3100, 600, 2152, 1000]

    a1 = await _serve_and_poll_once(host, port, batch_101, project_id)
    a2 = await _serve_and_poll_once(host, port + 1, batch_102, project_id)
    return [a1, a2]


async def poll_real_plc(host: str, port: int, unit_id: int, project_id: str) -> dict:
    client = AsyncModbusTcpClient(host=host, port=port)
    try:
        if not await client.connect():
            raise RuntimeError(f"Failed to connect to PLC at {host}:{port}")
        regs = await read_registers_compat(client, 0, 11, unit_id=unit_id)
        return decode_and_audit_registers(regs, project_id, f"{host}:{port}", unit_id)
    finally:
        client.close()


def main() -> None:
    p = argparse.ArgumentParser(description="Quadillar Modbus TCP Batching Plant PLC & Weighbridge Auditor")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=5020)
    p.add_argument("--unit-id", type=int, default=1)
    p.add_argument("--project-id", default="vanguard-tower-a")
    p.add_argument("--poll-real", action="store_true", help="Poll an external site PLC instead of local simulator")
    args = p.parse_args()

    if args.poll_real:
        results = [asyncio.run(poll_real_plc(args.host, args.port, args.unit_id, args.project_id))]
    else:
        results = asyncio.run(run_live_simulation(args.host, args.port, args.project_id))

    out_bundle = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "project_id": args.project_id,
        "batches_audited": len(results),
        "held_batches": sum(1 for r in results if r["gate_decision"] == "HOLD_ESCROW_NCR"),
        "total_escrow_hold_inr": round(sum(r["financial_impact"]["recommended_escrow_hold_inr"] for r in results if r["gate_decision"] == "HOLD_ESCROW_NCR"), 2),
        "batches": results,
    }
    Path("outputs/plc_batch_audit.json").write_text(json.dumps(out_bundle, indent=2), encoding="utf-8")

    pub_models = Path("../public/models")
    if pub_models.exists():
        (pub_models / "latest_plc_batch_audit.json").write_text(json.dumps(out_bundle, indent=2), encoding="utf-8")

    print("\n=== QUADILLAR MODBUS TCP BATCHING PLANT + WEIGHBRIDGE AUDIT ===")
    for r in results:
        mix = r["plc_mix_per_m3"]
        wb = r["weighbridge_triangulation"]
        fin = r["financial_impact"]
        print(
            f"[{r['gate_decision']:19s}] {r['batch_id']} ({r['target_grade']}) | "
            f"Cement={mix['cement_kg']}kg W/C={mix['wc_ratio']} | "
            f"Challan={wb['challan_volume_m3']}m3 vs Actual={wb['actual_volume_m3']}m3 (Short={wb['ghost_shortfall_m3']}m3) | "
            f"Hold=INR {fin['recommended_escrow_hold_inr']}"
        )
        for v in r["violations"]:
            print(f"    -> {v}")
    print("Saved: outputs/plc_batch_audit.json + ../public/models/latest_plc_batch_audit.json")


if __name__ == "__main__":
    main()
