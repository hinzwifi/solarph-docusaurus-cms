---
sidebar_position: 1
---

# Common Errors, Quirks & Maintenance FAQs

Even a brand-new solar installation can exhibit confusing behavior if a homeowner doesn't know what is normal versus what indicates a wiring or sizing fault.

## TL;DR: Quick Symptom-to-Fix Lookup

| Symptom | Most Likely Cause | Quick Fix / Action |
| :--- | :--- | :--- |
| **LED lights stay dimly lit when switched off** | Phantom/ghost voltage from unswitched neutral or Meralco L1/L2 split-phase floating voltage | Check Neutral-Ground bonding, install a **2-pole switch** or small **load resistor/snubber** across the LED driver |
| **Whole house blinks or trips for 1 sec on brownout** | Slow external ATS, or inverter **UPS/EPS transfer** overloaded by heavy appliances | Move heavy loads (shower heater, big non-inverter AC) to the **Grid** side; enable inverter **UPS mode** (&lt;10ms) |
| **Production drops 25–40% below rated kWp** | Construction/road dust, bird droppings, or partial **shading** from neighbor's firewall | Clean panels with soft water/brush early morning; check string shading at 10 AM–2 PM |
| **Utility bill stays high despite good solar output** | **Zero-Export** disabled without bi-directional meter, or reversed **CT clamp** | Verify CT clamp arrow points toward the grid/inverter per manual & enable **Zero-Export** |
| **Inverter trips when shower heater turns on** | Instantaneous water heater (3.5–5.5 kW) + existing loads exceed 5–6 kW inverter capacity | Wire water heaters to the **Grid-only** panel (outside the inverter's Backup/EPS port) |

## Detailed Troubleshooting Guide

### 1. LED Lights Partially ON When Switched Off ("Ghost Voltage")
In Philippine homes—especially on Meralco's **L1–L2 split-phase** supply—single-pole wall switches only cut one hot leg while the other leg remains live at ~110V–120V to ground. Low-wattage LED strips, dome lights, and chandeliers can glow faintly from tiny capacitive coupling.
- **Is it dangerous?** Usually no, but it is annoying and can shorten cheap LED driver lifespans.
- **How to fix:** Have a licensed electrician check inverter Neutral-to-Ground (N-PE) bonding settings, replace single-pole switches on affected fixtures with **double-pole switches**, or add an RC snubber/bleeder resistor.

### 2. Brownout Switchover Trips & ATS Chattering
If your system uses an external Automatic Transfer Switch (ATS) that chatters or switches back to the grid even when your battery is at 35%+:
- Check the inverter's **Grid Charge / Low-Battery Cutoff** voltage vs. SOC settings.
- If the inverter is set to **Lead-Acid / Voltage mode** instead of **BMS Lithium mode**, voltage sag under a heavy AC compressor start can falsely trigger a low-battery transfer.

### 3. Shading & Dust Losses (Why Cleaning Matters)
- **Shading:** Even shading **10%–15% of a single panel** (e.g., from a neighbor's new firewall or water tank) can drop an entire series string's output by **40%–60%** unless bypass diodes or optimizers mitigate it.
- **Soiling:** Nearby construction dust, pollen, or bird droppings can cut daily harvest by **20%–30%**. Clean panels **every 3–6 months** (or monthly during dry/dusty summer) using plain water and a soft microfiber mop **early in the morning or late afternoon**—never spray cold water onto blazing hot panels at noon, as thermal shock can crack glass!

### 4. Rainy Day & Typhoon Expectations
- **Overcast / Rainy Days:** Expect **15% to 40%** of your sunny-day harvest (e.g., a 6 kWp array dropping from 24 kWh/day to 5–10 kWh/day). Use the grid to top up batteries to 80–100% before an incoming typhoon so you have full backup power if lines go down.
- **Should you take panels down before a typhoon?** **No.** Properly engineered rails anchored to structural purlins are rated for typhoon wind loads. Repeatedly unmounting panels risks damaging roof waterproofing, MC4 connectors, and panel frames. Instead, inspect clamp torque and roof flashings annually before typhoon season.
