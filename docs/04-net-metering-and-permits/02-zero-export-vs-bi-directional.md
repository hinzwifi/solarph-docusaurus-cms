---
sidebar_position: 2
---

# Zero-Export vs. Bi-Directional Meters ("Guerilla Solar" Rules)

If you have a solar system without an approved Net Metering agreement, how your inverter handles excess power matters—both for your **electric bill** and **utility compliance**.

## TL;DR: Zero-Export vs. Bi-Directional

| Mode | How It Works | Requires Net Metering? | Risk Without Net Metering |
| :--- | :--- | :--- | :--- |
| **Zero-Export (Anti-Export)** | Inverter uses a **CT clamp** to throttle solar output so 0 W flows back to the grid | **No** (though LGU electrical permits may still apply locally) | **Safe** from reverse-billing if CT clamp is installed and calibrated properly |
| **Bi-Directional (Export Enabled)** | Excess solar flows out to the grid and earns peso credits | **Yes** (mandatory) | **High Risk:** Standard digital meters can **bill your exported power as consumption**, inflating your bill! |

## Why Exporting Without a Bi-Directional Meter Backfires

Many first-time solar owners are shocked when their electric bill **stays the same or increases** after installing solar without Zero-Export enabled.
- **Standard digital utility meters** in the Philippines are **unidirectional**—they are programmed to count energy flowing in *either* direction as **energy consumed** (an anti-tampering feature).
- If your inverter exports 300 kWh of excess solar through a standard meter, the meter may **add 300 kWh to your bill** instead of subtracting it!
- **Fix:** Until your bi-directional meter is physically installed by Meralco or your EC, **Zero-Export (Anti-Export)** must be enabled in your inverter settings, with the **CT (Current Transformer) clamp** installed on the main incoming line before all house loads.

## Understanding "Guerilla Solar" & Utility Inspections

Utilities like Meralco have increasingly warned against unregistered **"guerilla solar"** installations—systems connected to the grid without proper anti-islanding protection, permits, or utility notification.

Key realities for Philippine homeowners:
1. **Why utilities care:** Uncertified inverters without anti-islanding can back-feed power into dead lines during brownouts, endangering linemen, or cause voltage/harmonic instability on neighborhood transformers.
2. **Sudden bill drops & meter upgrades:** Utilities monitor sudden 70%–90% drops in monthly kWh consumption and periodically replace older meters with smart/unidirectional meters that block reverse flow.
3. **Local LGU checks:** Even if you run a **Hybrid system with Zero-Export** (no Net Metering), some city engineering offices (e.g., in Metro Manila) require a standard **Electrical Permit** for rooftop solar installations. Always check your LGU's local ordinance.
4. **Why Hybrid inverters still draw ~0.2–1 kWh/day from the grid:** Even with Zero-Export enabled, most grid-interactive hybrid inverters draw a tiny trickle of grid power (typically 20W–50W, or ~0.5–1.2 kWh/day) to stay synchronized and prevent accidental reverse export during sudden cloud/load changes. This is normal—and if you go 3+ months with 0 kWh on your utility bill without net metering, some DUs may flag the meter as inactive or faulty.

## Common Beginner Mistakes to Avoid

- **Installing the CT clamp backwards or on the wrong wire:** A reversed CT clamp causes the inverter to read export as import (or vice versa), leading to erratic battery charging and unexpected grid draw.
- **Disabling Zero-Export before the bi-directional meter is installed:** Never turn on grid export until the utility has officially swapped your meter and issued your commissioning approval.
- **Using non-certified plug-in "grid-tie" microinverters:** Cheap uncertified plug-in inverters lack proper anti-islanding and CT limiting—never use them on a Philippine residential panel.
