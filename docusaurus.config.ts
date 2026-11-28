import fs from 'node:fs';
import path from 'node:path';
import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

interface SiteBranding {
  title: string;
  tagline: string;
  navbarTitle: string;
  logoUrl: string;
  footerCopyright: string;
}

const defaultBranding: SiteBranding = {
  title: 'SolarPH Handbook',
  tagline: 'A practical, beginner-friendly guide to home solar in the Philippines',
  navbarTitle: 'SolarPH Handbook',
  logoUrl: 'img/logo.svg',
  footerCopyright: `Copyright © ${new Date().getFullYear()} SolarPH Handbook. Built with Docusaurus.`,
};

let branding: SiteBranding = defaultBranding;
try {
  const brandingPath = path.join(__dirname, 'site-branding.json');
  if (fs.existsSync(brandingPath)) {
    const parsed = JSON.parse(fs.readFileSync(brandingPath, 'utf-8')) as Partial<SiteBranding>;
    branding = {
      title: parsed.title?.trim() || defaultBranding.title,
      tagline: parsed.tagline?.trim() || defaultBranding.tagline,
      navbarTitle: parsed.navbarTitle?.trim() || parsed.title?.trim() || defaultBranding.navbarTitle,
      logoUrl: parsed.logoUrl?.trim() || defaultBranding.logoUrl,
      footerCopyright: parsed.footerCopyright?.trim() || defaultBranding.footerCopyright,
    };
  }
} catch {
  branding = defaultBranding;
}

const config: Config = {
  title: branding.title,
  tagline: branding.tagline,
  favicon: 'img/favicon.ico',

  future: {
    v4: false,
    faster: false,
  },

  url: 'https://solarph-handbook.example.com',
  baseUrl: '/',

  organizationName: 'solarph',
  projectName: 'solarph-handbook',

  onBrokenLinks: 'warn',

  markdown: {
    hooks: {
      onBrokenMarkdownImages: 'warn',
    },
  },

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: branding.navbarTitle,
      logo: {
        alt: `${branding.navbarTitle} Logo`,
        src: branding.logoUrl,
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'tutorialSidebar',
          position: 'left',
          label: 'Handbook',
        },
        {
          to: '/docs/start-here/sizing-your-system',
          label: 'Sizing Calculator',
          position: 'left',
        },
        {
          href: 'pathname:///admin/',
          label: 'CMS Admin',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Start Here',
          items: [
            {
              label: 'Introduction',
              to: '/docs/intro',
            },
            {
              label: 'Grid-Tie vs Hybrid vs Off-Grid',
              to: '/docs/start-here/grid-tie-vs-hybrid-vs-off-grid',
            },
            {
              label: 'Sizing Calculator',
              to: '/docs/start-here/sizing-your-system',
            },
          ],
        },
        {
          title: 'Guides',
          items: [
            {
              label: 'Hardware Pickers',
              to: '/docs/hardware-pickers/inverters-guide',
            },
            {
              label: '2026 PH Price Benchmarks',
              to: '/docs/costs-and-installers/ph-price-benchmarks-2026',
            },
            {
              label: 'Net Metering & Permits',
              to: '/docs/net-metering-and-permits/meralco-and-ec-net-metering',
            },
          ],
        },
        {
          title: 'Safety & Support',
          items: [
            {
              label: 'Common Errors & FAQs',
              to: '/docs/troubleshooting-and-faqs/common-errors-and-quirks',
            },
            {
              label: 'Grounding, SPDs & BMS',
              to: '/docs/troubleshooting-and-faqs/grounding-spd-and-bms',
            },
          ],
        },
      ],
      copyright: branding.footerCopyright,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
