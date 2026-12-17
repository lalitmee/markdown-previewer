import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FRONTMATTER_STYLE,
  extractFrontMatter,
  FRONTMATTER_STYLES,
  frontMatterToHtml,
  normalizeFrontMatterStyle,
} from '../frontmatter';

const DESIGN_DOC = `---
date: 2026-12-16
updated: 2026-12-17
status: Draft
repos: [metric-mind, admin_panel]
jira: NYS-4430
tags: [metric-mind, analytics, design]
---

# Design for review
`;

describe('extractFrontMatter', () => {
  it('parses YAML front matter including dates, arrays, status, and ticket codes', () => {
    const parsed = extractFrontMatter(DESIGN_DOC);
    expect(parsed).not.toBeNull();
    expect(parsed.format).toBe('YAML');
    expect(parsed.error).toBe(false);
    expect(parsed.body.trim()).toBe('# Design for review');
    expect(parsed.entries.map((e) => [e.key, e.type])).toEqual([
      ['date', 'date'],
      ['updated', 'date'],
      ['status', 'status'],
      ['repos', 'array'],
      ['jira', 'code'],
      ['tags', 'array'],
    ]);
    expect(parsed.data.date).toBe('2026-12-16');
    expect(parsed.data.repos).toEqual(['metric-mind', 'admin_panel']);
  });

  it('handles UTF-8 BOM, CRLF line endings, and ... YAML closing delimiter', () => {
    const src = '\uFEFF---\r\ntitle: Hello\r\npublished: true\r\n...\r\n\r\nBody text';
    const parsed = extractFrontMatter(src);
    expect(parsed.format).toBe('YAML');
    expect(parsed.data).toEqual({ title: 'Hello', published: true });
    expect(parsed.body.trim()).toBe('Body text');
  });

  it('parses TOML (+++) front matter', () => {
    const src = '+++\ntitle = "RFC"\napproved = true\ntags = ["a", "b"]\n+++\n\n# Body';
    const parsed = extractFrontMatter(src);
    expect(parsed.format).toBe('TOML');
    expect(parsed.error).toBe(false);
    expect(parsed.data).toEqual({ title: 'RFC', approved: true, tags: ['a', 'b'] });
    expect(parsed.body.trim()).toBe('# Body');
  });

  it('parses JSON (;;; and leading object) front matter', () => {
    const fenced = extractFrontMatter(';;;\n{"title": "Spec", "version": 2}\n;;;\n\n# Spec');
    expect(fenced.format).toBe('JSON');
    expect(fenced.data).toEqual({ title: 'Spec', version: 2 });

    const bare = extractFrontMatter('{\n  "title": "Bare JSON",\n  "draft": false\n}\n\n# Heading');
    expect(bare.format).toBe('JSON');
    expect(bare.data).toEqual({ title: 'Bare JSON', draft: false });
    expect(bare.body.trim()).toBe('# Heading');
  });

  it('does not swallow normal Markdown starting with a horizontal rule', () => {
    const src = '---\n\n# Heading\n\n---\n\nParagraph';
    expect(extractFrontMatter(src)).toBeNull();
  });

  it('returns a safe raw fallback for malformed YAML front matter', () => {
    const src = '---\ntitle: [unterminated\n---\n\n# Safe Body';
    const parsed = extractFrontMatter(src);
    expect(parsed).not.toBeNull();
    expect(parsed.error).toBe(true);
    expect(parsed.body.trim()).toBe('# Safe Body');
    const html = frontMatterToHtml(parsed, 'properties');
    expect(html).toContain('mp-fm--raw');
    expect(html).toContain('raw fallback');
  });
});

describe('frontMatterToHtml', () => {
  it('normalizes unknown style names to default properties', () => {
    expect(normalizeFrontMatterStyle('unknown')).toBe(DEFAULT_FRONTMATTER_STYLE);
    for (const style of FRONTMATTER_STYLES) {
      expect(normalizeFrontMatterStyle(style.key)).toBe(style.key);
    }
  });

  it('renders all supported visual styles and escapes HTML safely', () => {
    const parsed = extractFrontMatter(
      '---\nstatus: Draft\nurl: https://example.com/spec\nauthor: <script>alert(1)</script>\nlinks:\n  repo: metric-mind\ntags: [a, b]\n---\n\n# Doc',
    );

    const propsHtml = frontMatterToHtml(parsed, 'properties');
    expect(propsHtml).toContain('mp-fm--properties');
    expect(propsHtml).toContain('<svg class="mp-fm-icon"');
    expect(propsHtml).toContain('mp-fm-status--warning');
    expect(propsHtml).toContain('href="https://example.com/spec"');
    expect(propsHtml).not.toContain('<script>');
    expect(propsHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    expect(frontMatterToHtml(parsed, 'table')).toContain('class="mp-fm-table"');
    expect(frontMatterToHtml(parsed, 'card')).toContain('mp-fm--card');
    expect(frontMatterToHtml(parsed, 'banner')).toContain('mp-fm--banner');
    expect(frontMatterToHtml(parsed, 'raw')).toContain('data-collapsed="true"');
    expect(frontMatterToHtml(parsed, 'hidden')).toBe('');
  });
});
