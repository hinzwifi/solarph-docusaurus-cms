export interface MdxValidationIssue {
  line: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface MdxValidationResult {
  valid: boolean;
  issues: MdxValidationIssue[];
}

const KNOWN_SELF_CLOSING_WIDGETS = [
  'LiveCounter',
  'LiveCounterGrid',
  'LiveTicker',
  'LiveCounterTable',
];

/**
 * Lightweight pre-build MDX syntax & safety validator.
 * Catches common MDX compilation killers before triggering a Docusaurus build.
 */
export function validateMdxContent(mdx: string): MdxValidationResult {
  const issues: MdxValidationIssue[] = [];
  const lines = mdx.split(/\r?\n/);

  let inCodeFence = false;
  let fenceStartLine = 0;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i];

    if (/^\s*```/.test(line)) {
      if (!inCodeFence) {
        inCodeFence = true;
        fenceStartLine = lineNum;
      } else {
        inCodeFence = false;
      }
      continue;
    }

    if (inCodeFence) continue;

    // Raw HTML <script> or <iframe> with javascript:
    if (/<script\b/i.test(line)) {
      issues.push({
        line: lineNum,
        severity: 'error',
        message: 'Raw <script> tags are not allowed in MDX content.',
      });
    }

    // HTML comments <!-- ... --> break MDX v3 (must use {/* ... */})
    if (/<!--/.test(line)) {
      issues.push({
        line: lineNum,
        severity: 'error',
        message: 'HTML comments (<!-- -->) fail MDX v3 compilation. Use {/* comment */} instead.',
      });
    }

    // Escaped widget tags that won't render as components
    if (/&lt;\s*(LiveCounter|LiveCounterGrid|LiveTicker|LiveCounterTable)\b/i.test(line)) {
      issues.push({
        line: lineNum,
        severity: 'warning',
        message: 'Live widget tag appears HTML-escaped (&lt;...&gt;); it will render as text instead of a widget.',
      });
    }

    // Unclosed self-closing widget tag like <LiveCounter id="x"> without /> or </LiveCounter>
    for (const widget of KNOWN_SELF_CLOSING_WIDGETS) {
      const openRe = new RegExp(`<${widget}\\b([^>]*)>`, 'g');
      let m: RegExpExecArray | null;
      while ((m = openRe.exec(line)) !== null) {
        const attrs = m[1] || '';
        const isSelfClosing = attrs.trim().endsWith('/');
        const hasClosingTag = new RegExp(`</${widget}>`).test(line.slice(m.index));
        if (!isSelfClosing && !hasClosingTag) {
          issues.push({
            line: lineNum,
            severity: 'error',
            message: `<${widget}> must be self-closed with "/>" in MDX (e.g. <${widget} ... />).`,
          });
        }
      }
    }

    // Unclosed curly brace on a line outside code fences (common JSX expression crash)
    const strippedInlineCode = line.replace(/`[^`]*`/g, '');
    const openBraces = (strippedInlineCode.match(/\{/g) || []).length;
    const closeBraces = (strippedInlineCode.match(/\}/g) || []).length;
    if (openBraces !== closeBraces && !/^\s*import\s+/.test(strippedInlineCode)) {
      issues.push({
        line: lineNum,
        severity: 'warning',
        message: 'Unbalanced curly braces "{" / "}" can cause MDX v3 JSX parse errors. Escape literal braces as \\{ or wrap in backticks.',
      });
    }
  }

  if (inCodeFence) {
    issues.push({
      line: fenceStartLine,
      severity: 'error',
      message: `Unclosed code fence (\`\`\`) opened at line ${fenceStartLine}.`,
    });
  }

  return {
    valid: !issues.some((x) => x.severity === 'error'),
    issues,
  };
}
