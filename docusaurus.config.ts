import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

const config: Config = {
  title: 'SolarPH Handbook',
  tagline: 'A practical, beginner-friendly guide to home solar in the Philippines',
  favicon: 'img/favicon.ico',

  future: {
    v4: false,
    faster: false,
  },

  url: 'https://solarph-handbook.example.com',
  baseUrl: '/',

  organizationName: 'solarph',
  projectName: 'solarph-handbook',

  onBrokenLinks: 'throw',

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
      title: 'SolarPH Handbook',
      logo: {
        alt: 'SolarPH Handbook Logo',
        src: 'img/logo.svg',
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
              to: '/docs/category/2-hardware-pickers',
            },
            {
              label: '2026 PH Price Benchmarks',
              to: '/docs/costs-and-installers/ph-price-benchmarks-2026',
            },
            {
              label: 'Net Metering & Permits',
              to: '/docs/category/4-net-metering--permits',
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
      copyright: `Copyright © ${new Date().getFullYear()} SolarPH Handbook. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
