export type WcagGrade = 'AAA' | 'AA' | 'AA Large' | 'Low Contrast';

function parseHex(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#2e8555';
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(parseHex(hexA));
  const l2 = relativeLuminance(parseHex(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export function gradeContrast(ratio: number): WcagGrade {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Low Contrast';
}

export function shiftHex(hex: string, delta: number): string {
  const [r, g, b] = parseHex(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r + delta).toString(16).padStart(2, '0')}${clamp(g + delta)
    .toString(16)
    .padStart(2, '0')}${clamp(b + delta).toString(16).padStart(2, '0')}`;
}

export function evaluateBrandContrast(primaryHex: string) {
  const whiteRatio = contrastRatio(primaryHex, '#ffffff');
  const darkRatio = contrastRatio(primaryHex, '#0f172a');
  const bestHeroInk = whiteRatio >= darkRatio ? '#ffffff' : '#0f172a';
  const heroRatio = Math.max(whiteRatio, darkRatio);

  const darkModeAccent = shiftHex(primaryHex, 26);
  const darkSurfaceRatio = contrastRatio(darkModeAccent, '#0f172a');

  return {
    bestHeroInk,
    bestHeroBtnBg: bestHeroInk,
    bestHeroBtnText: bestHeroInk === '#ffffff' ? '#0f172a' : '#ffffff',
    heroRatio,
    heroGrade: gradeContrast(heroRatio),
    lightSurfaceRatio: whiteRatio,
    lightSurfaceGrade: gradeContrast(whiteRatio),
    darkModeAccent,
    darkSurfaceRatio,
    darkSurfaceGrade: gradeContrast(darkSurfaceRatio),
  };
}
