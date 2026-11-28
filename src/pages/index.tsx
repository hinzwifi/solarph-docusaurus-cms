import type {ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';
import siteBranding from '@site/site-branding.json';

import styles from './index.module.css';

interface FeatureCard {
  title: string;
  description: string;
}

const brandingData = siteBranding as {
  heroPrimaryBtnLabel?: string;
  heroPrimaryBtnTo?: string;
  heroSecondaryBtnLabel?: string;
  heroSecondaryBtnTo?: string;
  featureCards?: FeatureCard[];
};

const DEFAULT_CARDS: FeatureCard[] = [
  {
    title: '1. Start & Size Right',
    description:
      'Compare Grid-Tie, Hybrid, and Off-Grid setups, understand Meralco vs. Provincial ECs, and size your kWp and battery with our interactive calculator.',
  },
  {
    title: '2. Pick Reliable Hardware',
    description:
      'Vendor-neutral guides on Solis, Deye, Growatt, Luxpower inverters, LiFePO4 batteries (Dyness, Pylontech, LVTopsun), and Tier-1 N-type panels.',
  },
  {
    title: '3. Permits, Costs & Safety',
    description:
      '2026 Philippine peso benchmarks, contractor vetting, PEC safety checklists, net-metering timelines, grounding, SPDs, and BMS configuration.',
  },
];

function HomepageHeader() {
  const {siteConfig} = useDocusaurusContext();
  const primaryLabel = brandingData.heroPrimaryBtnLabel || 'Read the Handbook';
  const primaryTo = brandingData.heroPrimaryBtnTo || '/docs/intro';
  const secondaryLabel =
    brandingData.heroSecondaryBtnLabel || 'Try Sizing Calculator';
  const secondaryTo =
    brandingData.heroSecondaryBtnTo || '/docs/start-here/sizing-your-system';

  return (
    <header className={clsx('hero hero--primary', styles.heroBanner)}>
      <div className="container">
        <Heading as="h1" className="hero__title">
          {siteConfig.title}
        </Heading>
        <p className="hero__subtitle">{siteConfig.tagline}</p>
        <div className={styles.buttons} style={{gap: '1rem'}}>
          <Link className="button button--secondary button--lg" to={primaryTo}>
            {primaryLabel}
          </Link>
          <Link
            className="button button--outline button--secondary button--lg"
            to={secondaryTo}>
            {secondaryLabel}
          </Link>
        </div>
      </div>
    </header>
  );
}

export default function Home(): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  const cards =
    Array.isArray(brandingData.featureCards) && brandingData.featureCards.length > 0
      ? brandingData.featureCards
      : DEFAULT_CARDS;

  return (
    <Layout
      title={siteConfig.title}
      description="Beginner-friendly Philippine solar handbook: sizing, hardware, 2026 prices, net metering, and PEC safety.">
      <HomepageHeader />
      <main className="container margin-vert--xl">
        <div className="row">
          {cards.map((card, idx) => (
            <div key={idx} className="col col--4">
              <Heading as="h3">{card.title}</Heading>
              <p>{card.description}</p>
            </div>
          ))}
        </div>
      </main>
    </Layout>
  );
}
