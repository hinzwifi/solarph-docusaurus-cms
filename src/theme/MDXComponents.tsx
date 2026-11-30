import MDXComponents from '@theme-original/MDXComponents';
import {
  LiveCounter,
  LiveCounterGrid,
  LiveCounterTable,
  LiveTicker,
} from '@site/src/components/LiveCounter';
import {
  ApplianceLoadCalc,
  PaybackCalculator,
  SolarSizer,
} from '@site/src/components/SolarCalculators';
import {GlossaryTerm} from '@site/src/components/GlossaryTerm';

export default {
  ...MDXComponents,
  LiveCounter,
  LiveCounterGrid,
  LiveCounterTable,
  LiveTicker,
  SolarSizer,
  PaybackCalculator,
  ApplianceLoadCalc,
  GlossaryTerm,
};
