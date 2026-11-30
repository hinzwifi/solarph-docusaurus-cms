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
  primaryColor?: string;
  defaultColorMode?: 'light' | 'dark';
  announcementEnabled?: boolean;
  announcementText?: string;
  announcementBg?: string;
  announcementTextColor?: string;
  analyticsScriptUrl?: string;
  analyticsDomain?: string;
}

const defaultBranding: SiteBranding = {
  title: 'SolarPH Handbook',
  tagline: 'A practical, beginner-friendly guide to home solar in the Philippines',
  navbarTitle: 'SolarPH Handbook',
  logoUrl: 'img/logo.svg',
  footerCopyright: `Copyright © ${new Date().getFullYear()} SolarPH Handbook. Built with Docusaurus.`,
  defaultColorMode: 'light',
  announcementEnabled: false,
  announcementText: '',
  announcementBg: '#2e8555',
  announcementTextColor: '#ffffff',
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
      primaryColor: parsed.primaryColor?.trim(),
      defaultColorMode: parsed.defaultColorMode === 'dark' ? 'dark' : 'light',
      announcementEnabled: Boolean(parsed.announcementEnabled),
      announcementText: parsed.announcementText?.trim() || '',
      announcementBg: parsed.announcementBg?.trim() || '#2e8555',
      announcementTextColor: parsed.announcementTextColor?.trim() || '#ffffff',
      analyticsScriptUrl: parsed.analyticsScriptUrl?.trim() || '',
      analyticsDomain: parsed.analyticsDomain?.trim() || '',
    };
  }
} catch {
  branding = defaultBranding;
}

function buildAnalyticsScripts(
  rawScript?: string,
  rawDomainOrId?: string,
): Array<string | Record<string, string | boolean>> {
  const input = (rawScript || '').trim();
  if (!input) return [];

  if (input.startsWith('<script')) {
    const srcMatch = input.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (!srcMatch?.[1]) return [];
    const attrs: Record<string, string | boolean> = {
      src: srcMatch[1].trim(),
      defer: /\bdefer\b/i.test(input) || !/\basync\b/i.test(input),
    };
    if (/\basync\b/i.test(input)) attrs.async = true;
    const dataRe = /\b(data-[a-z0-9-]+)\s*=\s*["']([^"']+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = dataRe.exec(input)) !== null) {
      attrs[m[1].toLowerCase()] = m[2];
    }
    return [attrs];
  }

  const attrs: Record<string, string | boolean> = {
    src: input,
    defer: true,
  };
  const extra = (rawDomainOrId || '').trim();
  if (extra) {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(extra);
    if (isUuid) {
      attrs['data-website-id'] = extra;
    } else {
      attrs['data-domain'] = extra;
    }
  }
  return [attrs];
}

const analyticsScripts = buildAnalyticsScripts(
  branding.analyticsScriptUrl,
  branding.analyticsDomain,
);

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
    mermaid: true,
    hooks: {
      onBrokenMarkdownImages: 'warn',
    },
  },

  themes: ['@docusaurus/theme-mermaid'],

  ...(analyticsScripts.length > 0 ? {scripts: analyticsScripts} : {}),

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
    ...(branding.announcementEnabled && branding.announcementText
      ? {
          announcementBar: {
            id: 'cms_announcement',
            content: branding.announcementText,
            backgroundColor: branding.announcementBg || '#2e8555',
            textColor: branding.announcementTextColor || '#ffffff',
            isCloseable: true,
          },
        }
      : {}),
    colorMode: {
      defaultMode: branding.defaultColorMode || 'light',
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
            {
              label: 'RSS Feed',
              href: 'pathname:///rss.xml',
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
