---
sidebar_position: 2
---

# Grounding, SPDs & Battery BMS Settings

Most catastrophic solar failures—from fried inverter MPPT boards after a thunderstorm to electrical fires—trace back to skipped **grounding**, missing **Surge Protection Devices (SPDs)**, or misconfigured **BMS** settings.

## TL;DR: Mandatory Protection & BMS Checklist

| Protection / Setting | Recommended PH Standard | Why It Matters |
| :--- | :--- | :--- |
| **Grounding System** | Dedicated **10 ft × 5/8" copper-coated ground rod** bonded to panel frames, rails, inverter chassis, and SPDs | Prevents lethal touch voltage on metal roofs & gives lightning surges a safe path to earth |
| **DC & AC SPDs** | **Type 2 DC SPD** (600V/1000V) per PV string + **Type 2 AC SPD** (275V/385V) on inverter AC side | Protects expensive inverter electronics from nearby lightning & utility grid switching surges |
| **Battery BMS Comms** | **CANbus / RS485** cable connected between LiFePO4 battery and inverter (Protocol matched) | Allows accurate SOC% reading, cell-level overcharge/overdischarge protection, and proper charge current limits |
| **Recommended SOC Limits** | **Grid-Tie Backup / Hybrid:** Stop discharge at **20% SOC** (10%–15% emergency reserve) | Maximizes 10+ year LiFePO4 cycle life while keeping brownout reserve |

## 1. Grounding: Never Let an Installer Skip This

Some budget installers claim *"you don't need a ground rod because we installed surge protectors."* **That is dangerously false.**
- An **SPD works by shunting high-voltage spikes to the ground**. Without a physical **grounding rod** and low-resistance earth path, an SPD has nowhere to dump surge energy—leaving your inverter unprotected.
- **What must be grounded:**
  1. Solar panel aluminum frames and mounting rails (using proper **grounding lugs** and **6 mm²–10 mm²** green/yellow copper ground wire)
  2. Inverter metal chassis (`PE` terminal)
  3. Combiner box metal enclosure and SPD ground terminals
  4. Dedicated **10 ft × 5/8" copper-coated ground rod** driven into moist soil (or bonded properly to the home's main grounding electrode per PEC).

## 2. Meralco Split-Phase (L1, L2, N) Wiring Notes

In many Meralco-served homes, the service drop is **230V Split-Phase (L1 = 115V to ground, L2 = 115V to ground, N = 0V)**.
- Standard single-phase hybrid inverters expect **L (230V), N (0V), and PE**.
- Always follow the **official manufacturer wiring guide** (e.g., Solis/Deye PH split-phase technical notes) for neutral-to-earth bonding and breaker pole selection (**2-pole AC breakers** are mandatory when both L1 and L2 are hot!). Never use a single-pole breaker on a split-phase hot leg.

## 3. Essential Battery BMS & Inverter Settings

When commissioning a **51.2V (16S) LiFePO4** battery (Dyness, Pylontech, LVTopsun, or DIY JK/Seplos BMS):

1. **Use Lithium / BMS Comms Mode (CAN or RS485):**
   - Avoid "Voltage Mode" if your battery supports BMS communication. Lithium voltage curves are very flat between 20% and 90% SOC, making voltage-only percentage estimates inaccurate.
2. **Safe Voltage Guardrails (16S 51.2V LiFePO4):**
   - **Bulk / Absorption Voltage:** `56.0V – 56.8V` (3.50V–3.55V per cell; avoids stressing cells at 3.65V)
   - **Float Voltage:** `54.0V – 54.4V` (3.375V–3.40V per cell)
   - **Shutdown / Low-Voltage Cutoff:** `48.0V – 49.6V` (3.00V–3.10V per cell)
3. **State of Charge (SOC) Targets:**
   - **Daily Grid-Switchover (On-Grid Hybrid):** `20% SOC` (uses 80% of battery daily for long life).
   - **Brownout Reserve:** Keep `15%–20% SOC` reserved if you live in an area with frequent night brownouts, or enable **"Grid Charge"** ahead of forecasted typhoons to hold the battery at 80%–100%.

## Common Beginner Mistakes to Avoid

- **Inserting bare stranded wire into breakers:** Always crimp **copper ferrules/lugs** and torque terminals to spec. Loose terminals cause arcing and fires.
- **Using AC breakers on DC PV strings:** DC arcs do not self-extinguish like AC arcs. Always use **polarized/non-polarized DC-rated MCBs/MCCBs and DC fuses** on PV and battery circuits.
- **Turning off BMS communication after an alarm:** If a battery alarms, read the BMS fault code (cell overvoltage, temperature, or imbalance) rather than switching the inverter to "Use Battery Voltage" to bypass the warning.
