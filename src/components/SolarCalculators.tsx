import React, {useEffect, useMemo, useState} from 'react';

interface PublicWatcher {
  slug: string;
  name: string;
  prefix: string;
  suffix: string;
  decimals: number;
  current_value: number | null;
  current_period: string;
}

let watchersPromise: Promise<PublicWatcher[]> | null = null;
function usePublicWatchers(): PublicWatcher[] {
  const [items, setItems] = useState<PublicWatcher[]>([]);
  useEffect(() => {
    if (!watchersPromise) {
      watchersPromise = fetch('/api/public/watchers')
        .then((r) => (r.ok ? r.json() : {watchers: []}))
        .then((d: {watchers?: PublicWatcher[]}) =>
          (d.watchers || []).filter((w) => w.current_value !== null),
        )
        .catch(() => []);
    }
    let alive = true;
    void watchersPromise.then((list) => {
      if (alive) setItems(list);
    });
    return () => {
      alive = false;
    };
  }, []);
  return items;
}

const cardStyle: React.CSSProperties = {
  border: '1px solid var(--ifm-color-emphasis-300)',
  borderRadius: 14,
  padding: '1.1rem 1.2rem',
  margin: '1.1rem 0',
  background: 'var(--ifm-card-background-color, var(--ifm-background-surface-color))',
  boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
};

const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
  gap: '0.75rem',
  marginTop: '0.75rem',
};

const statBoxStyle: React.CSSProperties = {
  padding: '0.7rem 0.85rem',
  borderRadius: 10,
  background: 'var(--ifm-color-emphasis-100)',
  border: '1px solid var(--ifm-color-emphasis-200)',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.45rem 0.6rem',
  borderRadius: 8,
  border: '1px solid var(--ifm-color-emphasis-300)',
  background: 'var(--ifm-background-color)',
  color: 'var(--ifm-font-color-base)',
  fontSize: '0.9rem',
};

function RateSelector({
  watchers,
  rate,
  onRateChange,
}: {
  watchers: PublicWatcher[];
  rate: number;
  onRateChange: (v: number) => void;
}) {
  return (
    <div style={{display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center'}}>
      {watchers.length > 0 && (
        <select
          style={{...inputStyle, width: 'auto', minWidth: 190}}
          aria-label="Select Utility Provider"
          defaultValue=""
          onChange={(e) => {
            const w = watchers.find((x) => x.slug === e.target.value);
            if (w && w.current_value !== null) onRateChange(w.current_value);
          }}
        >
          <option value="">Pick Live Utility Rate...</option>
          {watchers.map((w) => (
            <option key={w.slug} value={w.slug}>
              {w.name}: {w.prefix}
              {w.current_value?.toFixed(w.decimals)}
              {w.suffix}
            </option>
          ))}
        </select>
      )}
      <label style={{display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem'}}>
        <span>Rate (₱/kWh):</span>
        <input
          type="number"
          step="0.05"
          min="1"
          max="50"
          value={rate}
          onChange={(e) => onRateChange(Math.max(1, Number(e.target.value) || 12))}
          style={{...inputStyle, width: 92}}
        />
      </label>
    </div>
  );
}

/**
 * #6 <SolarSizer /> — Recommends solar kWp, panel count, and LiFePO4 battery size from monthly bill.
 */
export function SolarSizer({watcherId}: {watcherId?: string}): React.ReactElement {
  const watchers = usePublicWatchers();
  const [monthlyBill, setMonthlyBill] = useState(8000);
  const [rate, setRate] = useState(13.5);
  const [offsetPct, setOffsetPct] = useState(80);
  const [sunHours, setSunHours] = useState(4.2);

  useEffect(() => {
    const match = (watcherId && watchers.find((w) => w.slug === watcherId)) || watchers[0];
    if (match && match.current_value !== null) {
      setRate(Number(match.current_value.toFixed(2)));
    }
  }, [watchers, watcherId]);

  const calc = useMemo(() => {
    const monthlyKwh = monthlyBill / Math.max(1, rate);
    const dailyKwh = monthlyKwh / 30;
    const targetDailyKwh = dailyKwh * (offsetPct / 100);
    const systemKwp = targetDailyKwh / Math.max(1, sunHours * 0.8);
    const panels550w = Math.max(2, Math.ceil((systemKwp * 1000) / 550));
    const batteryKwh = Math.max(5, Math.ceil((targetDailyKwh * 0.6) / 0.8 / 5) * 5);
    const monthlySavings = Math.round(monthlyBill * (offsetPct / 100));
    return {
      monthlyKwh: Math.round(monthlyKwh),
      systemKwp: systemKwp.toFixed(2),
      panels550w,
      batteryKwh,
      monthlySavings,
    };
  }, [monthlyBill, rate, offsetPct, sunHours]);

  return (
    <div style={cardStyle}>
      <div style={{display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center'}}>
        <strong style={{fontSize: '1.05rem'}}>Solar System Sizer (PH)</strong>
        <RateSelector watchers={watchers} rate={rate} onRateChange={setRate} />
      </div>
      <div style={gridStyle}>
        <label style={{fontSize: '0.84rem'}}>
          Monthly Electric Bill (₱): <strong>₱{monthlyBill.toLocaleString()}</strong>
          <input
            type="range"
            min={2000}
            max={40000}
            step={500}
            value={monthlyBill}
            onChange={(e) => setMonthlyBill(Number(e.target.value))}
            style={{width: '100%'}}
          />
        </label>
        <label style={{fontSize: '0.84rem'}}>
          Target Bill Offset: <strong>{offsetPct}%</strong>
          <input
            type="range"
            min={30}
            max={100}
            step={5}
            value={offsetPct}
            onChange={(e) => setOffsetPct(Number(e.target.value))}
            style={{width: '100%'}}
          />
        </label>
        <label style={{fontSize: '0.84rem'}}>
          Peak Sun Hours / Day
          <input
            type="number"
            step="0.1"
            min="2.5"
            max="6"
            value={sunHours}
            onChange={(e) => setSunHours(Math.max(2, Number(e.target.value) || 4.2))}
            style={inputStyle}
          />
        </label>
      </div>
      <div style={gridStyle}>
        <div style={statBoxStyle}>
          <div style={{fontSize: '0.74rem', opacity: 0.72}}>Recommended Solar Array</div>
          <div style={{fontSize: '1.25rem', fontWeight: 800}}>{calc.systemKwp} kWp</div>
          <div style={{fontSize: '0.76rem', opacity: 0.75}}>~{calc.panels550w} × 550W panels</div>
        </div>
        <div style={statBoxStyle}>
          <div style={{fontSize: '0.74rem', opacity: 0.72}}>Suggested Hybrid Battery</div>
          <div style={{fontSize: '1.25rem', fontWeight: 800}}>{calc.batteryKwh} kWh</div>
          <div style={{fontSize: '0.76rem', opacity: 0.75}}>LiFePO4 51.2V (80% DoD)</div>
        </div>
        <div style={statBoxStyle}>
          <div style={{fontSize: '0.74rem', opacity: 0.72}}>Est. Monthly Savings</div>
          <div style={{fontSize: '1.25rem', fontWeight: 800, color: 'var(--ifm-color-primary)'}}>
            ₱{calc.monthlySavings.toLocaleString()}/mo
          </div>
          <div style={{fontSize: '0.76rem', opacity: 0.75}}>Est. usage: {calc.monthlyKwh} kWh/mo</div>
        </div>
      </div>
    </div>
  );
}

/**
 * #6 <PaybackCalculator /> — Real-time Solar ROI & payback calculator using live kWh rates.
 */
export function PaybackCalculator({watcherId}: {watcherId?: string}): React.ReactElement {
  const watchers = usePublicWatchers();
  const [systemCost, setSystemCost] = useState(250000);
  const [systemKw, setSystemKw] = useState(5);
  const [rate, setRate] = useState(13.5);
  const [sunHours, setSunHours] = useState(4.2);

  useEffect(() => {
    const match = (watcherId && watchers.find((w) => w.slug === watcherId)) || watchers[0];
    if (match && match.current_value !== null) {
      setRate(Number(match.current_value.toFixed(2)));
    }
  }, [watchers, watcherId]);

  const roi = useMemo(() => {
    const monthlyKwh = systemKw * sunHours * 30 * 0.8;
    const monthlySavings = monthlyKwh * rate;
    const annualSavings = monthlySavings * 12;
    const paybackYears = annualSavings > 0 ? systemCost / annualSavings : 0;
    const tenYearProfit = annualSavings * 10 - systemCost;
    return {
      monthlyKwh: Math.round(monthlyKwh),
      monthlySavings: Math.round(monthlySavings),
      annualSavings: Math.round(annualSavings),
      paybackYears: paybackYears.toFixed(1),
      tenYearProfit: Math.round(tenYearProfit),
    };
  }, [systemCost, systemKw, rate, sunHours]);

  return (
    <div style={cardStyle}>
      <div style={{display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center'}}>
        <strong style={{fontSize: '1.05rem'}}>Solar ROI &amp; Payback Calculator</strong>
        <RateSelector watchers={watchers} rate={rate} onRateChange={setRate} />
      </div>
      <div style={gridStyle}>
        <label style={{fontSize: '0.84rem'}}>
          Installed System Cost (₱)
          <input
            type="number"
            step="10000"
            min="20000"
            value={systemCost}
            onChange={(e) => setSystemCost(Math.max(10000, Number(e.target.value) || 0))}
            style={inputStyle}
          />
        </label>
        <label style={{fontSize: '0.84rem'}}>
          System Size (kWp)
          <input
            type="number"
            step="0.5"
            min="1"
            max="50"
            value={systemKw}
            onChange={(e) => setSystemKw(Math.max(0.5, Number(e.target.value) || 1))}
            style={inputStyle}
          />
        </label>
        <label style={{fontSize: '0.84rem'}}>
          Peak Sun Hours / Day
          <input
            type="number"
            step="0.1"
            min="2.5"
            max="6"
            value={sunHours}
            onChange={(e) => setSunHours(Math.max(2, Number(e.target.value) || 4.2))}
            style={inputStyle}
          />
        </label>
      </div>
      <div style={gridStyle}>
        <div style={statBoxStyle}>
          <div style={{fontSize: '0.74rem', opacity: 0.72}}>Payback Period (ROI)</div>
          <div style={{fontSize: '1.25rem', fontWeight: 800, color: 'var(--ifm-color-primary)'}}>
            {roi.paybackYears} years
          </div>
          <div style={{fontSize: '0.76rem', opacity: 0.75}}>~{roi.monthlyKwh} kWh/mo harvest</div>
        </div>
        <div style={statBoxStyle}>
          <div style={{fontSize: '0.74rem', opacity: 0.72}}>Est. Annual Savings</div>
          <div style={{fontSize: '1.25rem', fontWeight: 800}}>
            ₱{roi.annualSavings.toLocaleString()}/yr
          </div>
          <div style={{fontSize: '0.76rem', opacity: 0.75}}>
            ₱{roi.monthlySavings.toLocaleString()}/mo
          </div>
        </div>
        <div style={statBoxStyle}>
          <div style={{fontSize: '0.74rem', opacity: 0.72}}>10-Year Net Savings</div>
          <div style={{fontSize: '1.25rem', fontWeight: 800}}>
            ₱{roi.tenYearProfit.toLocaleString()}
          </div>
          <div style={{fontSize: '0.76rem', opacity: 0.75}}>After recovering install cost</div>
        </div>
      </div>
    </div>
  );
}

interface ApplianceRow {
  name: string;
  watts: number;
  qty: number;
  hours: number;
}

const DEFAULT_APPLIANCES: ApplianceRow[] = [
  {name: '1.0HP Inverter Aircon', watts: 650, qty: 1, hours: 8},
  {name: 'Inverter Refrigerator', watts: 120, qty: 1, hours: 24},
  {name: 'Electric Fan (Stand)', watts: 60, qty: 2, hours: 10},
  {name: 'LED Lights (10W)', watts: 10, qty: 6, hours: 6},
  {name: 'Laptop / Wi-Fi Router', watts: 65, qty: 1, hours: 10},
  {name: 'Smart TV (55")', watts: 110, qty: 1, hours: 4},
];

/**
 * #6 <ApplianceLoadCalc /> — Interactive PH home appliance load & inverter sizing calculator.
 */
export function ApplianceLoadCalc({watcherId}: {watcherId?: string}): React.ReactElement {
  const watchers = usePublicWatchers();
  const [rate, setRate] = useState(13.5);
  const [rows, setRows] = useState<ApplianceRow[]>(DEFAULT_APPLIANCES);

  useEffect(() => {
    const match = (watcherId && watchers.find((w) => w.slug === watcherId)) || watchers[0];
    if (match && match.current_value !== null) {
      setRate(Number(match.current_value.toFixed(2)));
    }
  }, [watchers, watcherId]);

  const totals = useMemo(() => {
    let peakWatts = 0;
    let dailyWh = 0;
    for (const r of rows) {
      peakWatts += r.watts * r.qty;
      dailyWh += r.watts * r.qty * r.hours;
    }
    const dailyKwh = dailyWh / 1000;
    const monthlyBill = Math.round(dailyKwh * 30 * rate);
    const recommendedInverterKw = Math.max(1, Math.ceil((peakWatts * 1.3) / 1000));
    return {
      peakWatts,
      dailyKwh: dailyKwh.toFixed(1),
      monthlyBill,
      recommendedInverterKw,
    };
  }, [rows, rate]);

  return (
    <div style={cardStyle}>
      <div style={{display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', marginBottom: '0.65rem'}}>
        <strong style={{fontSize: '1.05rem'}}>Home Appliance Load &amp; Inverter Sizer</strong>
        <RateSelector watchers={watchers} rate={rate} onRateChange={setRate} />
      </div>
      <div style={{overflowX: 'auto'}}>
        <table style={{width: '100%', fontSize: '0.85rem', marginBottom: '0.75rem'}}>
          <thead>
            <tr>
              <th>Appliance</th>
              <th>Watts</th>
              <th>Qty</th>
              <th>Hours/Day</th>
              <th>kWh/Day</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>
                  <input
                    type="number"
                    min={0}
                    value={r.watts}
                    style={{...inputStyle, width: 76}}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((x, i) => (i === idx ? {...x, watts: Number(e.target.value) || 0} : x)),
                      )
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={r.qty}
                    style={{...inputStyle, width: 58}}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value) || 0} : x)),
                      )
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    step="0.5"
                    value={r.hours}
                    style={{...inputStyle, width: 64}}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((x, i) => (i === idx ? {...x, hours: Number(e.target.value) || 0} : x)),
                      )
                    }
                  />
                </td>
                <td>{((r.watts * r.qty * r.hours) / 1000).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={gridStyle}>
        <div style={statBoxStyle}>
          <div style={{fontSize: '0.74rem', opacity: 0.72}}>Simultaneous Peak Load</div>
          <div style={{fontSize: '1.2rem', fontWeight: 800}}>{totals.peakWatts.toLocaleString()} W</div>
          <div style={{fontSize: '0.75rem', opacity: 0.75}}>
            Min. Inverter: <strong>{totals.recommendedInverterKw} kW</strong>
          </div>
        </div>
        <div style={statBoxStyle}>
          <div style={{fontSize: '0.74rem', opacity: 0.72}}>Daily Energy Usage</div>
          <div style={{fontSize: '1.2rem', fontWeight: 800}}>{totals.dailyKwh} kWh/day</div>
        </div>
        <div style={statBoxStyle}>
          <div style={{fontSize: '0.74rem', opacity: 0.72}}>Est. Monthly Utility Cost</div>
          <div style={{fontSize: '1.2rem', fontWeight: 800, color: 'var(--ifm-color-primary)'}}>
            ₱{totals.monthlyBill.toLocaleString()}/mo
          </div>
        </div>
      </div>
    </div>
  );
}
