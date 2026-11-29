import React, {useEffect, useState, type ReactNode} from 'react';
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

interface QuickLink {
  label: string;
  to: string;
}

interface HomepageSection {
  id: 'hero' | 'features' | 'latestDocs' | 'quickLinks';
  enabled: boolean;
}

interface FeedItem {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content_type_name: string;
}

const brandingData = siteBranding as {
  heroTitle?: string;
  heroSubtitle?: string;
  heroPrimaryBtnLabel?: string;
  heroPrimaryBtnTo?: string;
  heroSecondaryBtnLabel?: string;
  heroSecondaryBtnTo?: string;
  featureCards?: FeatureCard[];
  quickLinks?: QuickLink[];
  homepageSections?: HomepageSection[];
};

const DEFAULT_CARDS: FeatureCard[] = [
  {
    title: '1. Visual Tiptap Editor',
    description:
      'Write guides with slash commands, tables, callouts, Mermaid diagrams, drag-and-drop WebP image uploads, and revision history.',
  },
  {
    title: '2. Role-Based Governance',
    description:
      'Argon2id auth with optional 2FA, Admin/Moderator/Contributor approval workflows, scheduled publishing, and full audit logging.',
  },
  {
    title: '3. Self-Hosted & Docker-Ready',
    description:
      'Single SQLite database with FTS5 instant search, threaded reader comments, Apprise alerts, S3/R2/local storage, and one-click backups.',
  },
];

const DEFAULT_SECTIONS: HomepageSection[] = [
  {id: 'hero', enabled: true},
  {id: 'features', enabled: true},
  {id: 'latestDocs', enabled: false},
  {id: 'quickLinks', enabled: false},
];

function HomepageHeader() {
  const {siteConfig} = useDocusaurusContext();
  const title = brandingData.heroTitle?.trim() || siteConfig.title;
  const subtitle = brandingData.heroSubtitle?.trim() || siteConfig.tagline;
  const primaryLabel = brandingData.heroPrimaryBtnLabel || 'Read the Docs';
  const primaryTo = brandingData.heroPrimaryBtnTo || '/docs/intro';
  const secondaryLabel = brandingData.heroSecondaryBtnLabel || 'Open CMS Admin';
  const secondaryTo = brandingData.heroSecondaryBtnTo || 'pathname:///admin/';

  return (
    <header className={clsx('hero hero--primary', styles.heroBanner)}>
      <div className="container">
        <Heading as="h1" className={clsx('hero__title', styles.heroTitle)}>
          {title}
        </Heading>
        <p className={clsx('hero__subtitle', styles.heroSubtitle)}>{subtitle}</p>
        <div className={styles.buttons}>
          <Link className={clsx('button button--lg', styles.heroPrimaryBtn)} to={primaryTo}>
            {primaryLabel}
          </Link>
          {secondaryLabel && (
            <Link
              className={clsx('button button--lg', styles.heroSecondaryBtn)}
              to={secondaryTo}>
              {secondaryLabel}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function LatestDocsSection() {
  const [items, setItems] = useState<FeedItem[]>([]);
  useEffect(() => {
    fetch('/api/public/feed.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {items?: FeedItem[]} | null) => {
        if (d?.items) setItems(d.items.slice(0, 6));
      })
      .catch(() => {});
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="container margin-vert--lg">
      <Heading as="h2" className={styles.sectionHeading}>
        Latest Published Docs
      </Heading>
      <div className={styles.latestGrid}>
        {items.map((item) => {
          const cleanPath = item.slug
            .split('/')
            .map((s) => s.replace(/^\d+-/, ''))
            .join('/');
          return (
            <Link key={item.id} to={`/docs/${cleanPath}`} className={styles.latestCard}>
              <span className={styles.latestCategory}>{item.content_type_name}</span>
              <strong className={styles.latestTitle}>{item.title}</strong>
              {item.excerpt && <p className={styles.latestExcerpt}>{item.excerpt}</p>}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default function Home(): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  const cards =
    Array.isArray(brandingData.featureCards) && brandingData.featureCards.length > 0
      ? brandingData.featureCards
      : DEFAULT_CARDS;
  const quickLinks = Array.isArray(brandingData.quickLinks)
    ? brandingData.quickLinks.filter((q) => q.label && q.to)
    : [];
  const sections =
    Array.isArray(brandingData.homepageSections) && brandingData.homepageSections.length > 0
      ? brandingData.homepageSections
      : DEFAULT_SECTIONS;

  return (
    <Layout title={siteConfig.title} description={siteConfig.tagline}>
      {sections
        .filter((s) => s.enabled)
        .map((section) => {
          if (section.id === 'hero') {
            return <HomepageHeader key="hero" />;
          }
          if (section.id === 'features') {
            return (
              <section key="features" className="container margin-vert--xl">
                <div className="row">
                  {cards.map((card, idx) => (
                    <div key={idx} className="col col--4 margin-bottom--lg">
                      <Heading as="h3">{card.title}</Heading>
                      <p>{card.description}</p>
                    </div>
                  ))}
                </div>
              </section>
            );
          }
          if (section.id === 'latestDocs') {
            return <LatestDocsSection key="latestDocs" />;
          }
          if (section.id === 'quickLinks' && quickLinks.length > 0) {
            return (
              <section key="quickLinks" className="container margin-vert--lg">
                <Heading as="h2" className={styles.sectionHeading}>
                  Quick Links
                </Heading>
                <div className={styles.quickLinksRow}>
                  {quickLinks.map((q, idx) => (
                    <Link
                      key={idx}
                      to={q.to}
                      className="button button--outline button--primary">
                      {q.label}
                    </Link>
                  ))}
                </div>
              </section>
            );
          }
          return null;
        })}
    </Layout>
  );
}
