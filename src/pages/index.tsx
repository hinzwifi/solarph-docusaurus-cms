import type {ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';

import styles from './index.module.css';

function HomepageHeader() {
  const {siteConfig} = useDocusaurusContext();
  return (
    <header className={clsx('hero hero--primary', styles.heroBanner)}>
      <div className="container">
        <Heading as="h1" className="hero__title">
          {siteConfig.title}
        </Heading>
        <p className="hero__subtitle">{siteConfig.tagline}</p>
        <div className={styles.buttons} style={{gap: '1rem'}}>
          <Link
            className="button button--secondary button--lg"
            to="/docs/intro">
            Read the Handbook
          </Link>
          <Link
            className="button button--outline button--secondary button--lg"
            to="/docs/start-here/sizing-your-system">
            Try Sizing Calculator
          </Link>
        </div>
      </div>
    </header>
  );
}

export default function Home(): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  return (
    <Layout
      title={siteConfig.title}
      description="Beginner-friendly Philippine solar handbook: sizing, hardware, 2026 prices, net metering, and PEC safety.">
      <HomepageHeader />
      <main className="container margin-vert--xl">
        <div className="row">
          <div className="col col--4">
            <Heading as="h3">1. Start &amp; Size Right</Heading>
            <p>
              Compare Grid-Tie, Hybrid, and Off-Grid setups, understand Meralco vs. Provincial ECs, and size your kWp and battery with our interactive calculator.
            </p>
          </div>
          <div className="col col--4">
            <Heading as="h3">2. Pick Reliable Hardware</Heading>
            <p>
              Vendor-neutral guides on Solis, Deye, Growatt, Luxpower inverters, LiFePO4 batteries (Dyness, Pylontech, LVTopsun), and Tier-1 N-type panels.
            </p>
          </div>
          <div className="col col--4">
            <Heading as="h3">3. Permits, Costs &amp; Safety</Heading>
            <p>
              2026 Philippine peso benchmarks, contractor vetting, PEC safety checklists, net-metering timelines, grounding, SPDs, and BMS configuration.
            </p>
          </div>
        </div>
      </main>
    </Layout>
  );
}
