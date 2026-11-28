import React, {useMemo, useState} from 'react';
import styles from './SolarSizingCalculator.module.css';

type BrownoutLevel = 'rare' | 'occasional' | 'frequent';

const PV_TIERS = [3, 5, 6, 8, 10, 12, 16, 20, 25];
const BATTERY_TIERS = [5, 10, 16, 20, 32, 48];

function snapToTier(value: number, tiers: number[]): number {
  for (const tier of tiers) {
    if (value <= tier) {
      return tier;
    }
  }
  return tiers[tiers.length - 1];
}

function formatPeso(amount: number): string {
  return `₱${Math.round(amount).toLocaleString('en-PH')}`;
}

export default function SolarSizingCalculator(): React.ReactElement {
  const [monthlyBill, setMonthlyBill] = useState<number>(10000);
  const [ratePerKwh, setRatePerKwh] = useState<number>(14.5);
  const [daytimeShare, setDaytimeShare] = useState<number>(45);
  const [brownoutFreq, setBrownoutFreq] = useState<BrownoutLevel>('occasional');

  const result = useMemo(() => {
    const safeBill = Math.max(1000, Math.min(100000, monthlyBill || 1000));
    const safeRate = Math.max(8, Math.min(25, ratePerKwh || 14.5));

    const monthlyKwh = safeBill / safeRate;
    const dailyKwh = monthlyKwh / 30;
    const daytimePct = daytimeShare / 100;
    const nighttimeKwh = dailyKwh * (1 - daytimePct);

    // Average PH yield ~3.8 kWh/kWp/day after thermal, shading & inverter losses
    const rawKwp = dailyKwh / 3.8;
    const recommendedKwp = snapToTier(rawKwp, PV_TIERS);

    const needsBattery =
      brownoutFreq !== 'rare' || daytimeShare < 60;

    let setupType = 'Hybrid System (with LiFePO4 Battery)';
    if (!needsBattery) {
      setupType = 'Grid-Tie System (Net Metering Ready)';
    } else if (brownoutFreq === 'frequent') {
      setupType = 'Hybrid System (High-Reserve Battery)';
    }

    let recommendedBatteryKwh = 0;
    if (needsBattery) {
      const reserveMultiplier = brownoutFreq === 'frequent' ? 1.25 : 1.0;
      const rawBattery = (nighttimeKwh * reserveMultiplier) / 0.8; // 80% DoD
      recommendedBatteryKwh = snapToTier(Math.max(4, rawBattery), BATTERY_TIERS);
    }

    // 2026 PH Turnkey Cost Benchmarks
    const pvLowPerKwp = needsBattery ? 34000 : 38000;
    const pvHighPerKwp = needsBattery ? 44000 : 48000;
    const battLowPerKwh = 8000;
    const battHighPerKwh = 10500;

    const costLow =
      recommendedKwp * pvLowPerKwp + recommendedBatteryKwh * battLowPerKwh;
    const costHigh =
      recommendedKwp * pvHighPerKwp + recommendedBatteryKwh * battHighPerKwh;

    // Realistic bill offset (Grid-tie without battery offsets daytime + ~55% net metering; Hybrid offsets 75-90%)
    const offsetRatio = needsBattery ? 0.82 : daytimePct + (1 - daytimePct) * 0.55;
    const estMonthlySavings = Math.min(safeBill * 0.92, safeBill * offsetRatio);
    const avgCost = (costLow + costHigh) / 2;
    const paybackYears = estMonthlySavings > 0 ? avgCost / (estMonthlySavings * 12) : 0;

    return {
      monthlyKwh: Math.round(monthlyKwh),
      dailyKwh: dailyKwh.toFixed(1),
      nighttimeKwh: nighttimeKwh.toFixed(1),
      recommendedKwp,
      recommendedBatteryKwh,
      setupType,
      costLow,
      costHigh,
      estMonthlySavings,
      paybackYears: paybackYears.toFixed(1),
      isLowBill: safeBill < 4000,
    };
  }, [monthlyBill, ratePerKwh, daytimeShare, brownoutFreq]);

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <h3 className={styles.title}>PH Solar Sizing & Cost Estimator</h3>
        <p className={styles.subtitle}>
          Estimate your ideal solar array (kWp), LiFePO4 battery (kWh), and 2026 Philippine turnkey budget.
        </p>
      </div>

      <div className={styles.grid}>
        <div className={styles.controls}>
          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label htmlFor="monthly-bill">Monthly Electric Bill (₱)</label>
              <span className={styles.valueBadge}>{formatPeso(monthlyBill)}</span>
            </div>
            <input
              id="monthly-bill"
              type="range"
              min={1500}
              max={40000}
              step={500}
              value={monthlyBill}
              onChange={(e) => setMonthlyBill(Number(e.target.value))}
              className={styles.range}
            />
            <input
              type="number"
              min={1000}
              max={100000}
              step={500}
              value={monthlyBill}
              onChange={(e) => setMonthlyBill(Number(e.target.value))}
              className={styles.numberInput}
              aria-label="Monthly Electric Bill in Pesos"
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label htmlFor="rate-kwh">Utility Rate (₱/kWh)</label>
              <span className={styles.valueBadge}>₱{ratePerKwh.toFixed(2)}/kWh</span>
            </div>
            <input
              id="rate-kwh"
              type="range"
              min={10}
              max={20}
              step={0.5}
              value={ratePerKwh}
              onChange={(e) => setRatePerKwh(Number(e.target.value))}
              className={styles.range}
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label htmlFor="daytime-share">Daytime vs. Nighttime Usage</label>
              <span className={styles.valueBadge}>
                {daytimeShare}% Day / {100 - daytimeShare}% Night
              </span>
            </div>
            <input
              id="daytime-share"
              type="range"
              min={20}
              max={80}
              step={5}
              value={daytimeShare}
              onChange={(e) => setDaytimeShare(Number(e.target.value))}
              className={styles.range}
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <span>Brownout Frequency</span>
            </div>
            <div className={styles.buttonGroup}>
              <button
                type="button"
                onClick={() => setBrownoutFreq('rare')}
                className={`${styles.optionBtn} ${
                  brownoutFreq === 'rare' ? styles.optionBtnActive : ''
                }`}
              >
                Rare (Urban)
              </button>
              <button
                type="button"
                onClick={() => setBrownoutFreq('occasional')}
                className={`${styles.optionBtn} ${
                  brownoutFreq === 'occasional' ? styles.optionBtnActive : ''
                }`}
              >
                Occasional
              </button>
              <button
                type="button"
                onClick={() => setBrownoutFreq('frequent')}
                className={`${styles.optionBtn} ${
                  brownoutFreq === 'frequent' ? styles.optionBtnActive : ''
                }`}
              >
                Frequent (EC)
              </button>
            </div>
          </div>
        </div>

        <div className={styles.results}>
          <div className={styles.recTypeBox}>
            <div className={styles.recLabel}>Recommended Architecture</div>
            <div className={styles.recValue}>{result.setupType}</div>
          </div>

          <div className={styles.metricsGrid}>
            <div className={styles.metricCard}>
              <div className={styles.metricTitle}>Solar Panel Array</div>
              <div className={styles.metricNumber}>{result.recommendedKwp} kWp</div>
              <div className={styles.metricSub}>
                ~{Math.round((result.recommendedKwp * 1000) / 620)} × 620W panels
              </div>
            </div>

            <div className={styles.metricCard}>
              <div className={styles.metricTitle}>LiFePO4 Battery</div>
              <div className={styles.metricNumber}>
                {result.recommendedBatteryKwh > 0
                  ? `${result.recommendedBatteryKwh} kWh`
                  : 'None (0 kWh)'}
              </div>
              <div className={styles.metricSub}>
                Night load: ~{result.nighttimeKwh} kWh/night
              </div>
            </div>
          </div>

          <div className={styles.costCard}>
            <div className={styles.metricTitle}>Estimated 2026 PH Turnkey Cost</div>
            <div className={styles.metricNumber}>
              {formatPeso(result.costLow)} – {formatPeso(result.costHigh)}
            </div>
            <div className={styles.metricSub}>
              Est. monthly savings: ~{formatPeso(result.estMonthlySavings)}/mo • Simple payback: ~{result.paybackYears} yrs
            </div>
          </div>

          {result.isLowBill && (
            <div className={styles.notice}>
              <strong>Note for bills under ₱4,000/mo:</strong> Payback takes longer unless your usage grows (e.g., adding aircons) or brownout protection is your primary goal.
            </div>
          )}

          <p className={styles.footnote}>
            Based on ~{result.monthlyKwh} kWh/month ({result.dailyKwh} kWh/day) and 3.8 peak sun hours/day after real-world losses. Excludes LGU/Net Metering processing fees.
          </p>
        </div>
      </div>
    </div>
  );
}
