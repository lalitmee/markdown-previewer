import mermaid from 'mermaid';
import { describe, expect, it } from 'vitest';
import { extractMermaidFences, renderMarkdown } from '../markdown';

describe('extractMermaidFences', () => {
  it('replaces mermaid fences with placeholders and collects diagrams', () => {
    const src = '# Hi\n\n```mermaid\ngraph LR\nA-->B\n```\n\ntext';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toEqual(['graph LR\nA-->B']);
    expect(text).not.toMatch(/```mermaid/);
    expect(text).toContain('@@MERMAID_0@@');
  });

  it('handles multiple diagrams with distinct indices', () => {
    const src = '```mermaid\nflowchart A\n```\n\n```mermaid\nflowchart B\n```';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toHaveLength(2);
    expect(text).toContain('@@MERMAID_0@@');
    expect(text).toContain('@@MERMAID_1@@');
  });

  it('leaves text unchanged when no mermaid fences', () => {
    const src = '# plain\n\n```js\nconsole.log(1)\n```';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toEqual([]);
    expect(text).toBe(src);
  });

  it('detects bare unfenced flowchart diagrams', () => {
    const src = 'flowchart TD\n  A["React 18"] --> B["No events"]\n  B --> C["pain"]';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toHaveLength(1);
    expect(diagrams[0]).toContain('flowchart TD');
    expect(diagrams[0]).toContain('A["React 18"] --> B');
    expect(text).toContain('@@MERMAID_0@@');
  });

  it('detects diagram with a blank line after the type keyword', () => {
    const src = 'flowchart TD\n\n  A["start"] --> B["end"]';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toHaveLength(1);
    expect(diagrams[0]).toContain('A["start"] --> B["end"]');
    expect(text).toContain('@@MERMAID_0@@');
  });

  it('detects node-only flags without edges and keeps trailing prose', () => {
    const src = 'flowchart TD\n  A["one"]\n  B["two"]\n\nplain prose after';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toHaveLength(1);
    expect(text).toContain('@@MERMAID_0@@');
    expect(text).toContain('plain prose after');
  });

  it('stops the diagram before non-diagram prose', () => {
    const src = 'flowchart TD\n  A --> B\n\nThese are some notes about the flow.';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toHaveLength(1);
    expect(diagrams[0]).not.toContain('These are');
    expect(text).toContain('These are some notes');
  });

  it('keeps a heading immediately after a bare Mermaid diagram', async () => {
    const html = await renderMarkdown('graph LR\nA --> B\n# Introduction\n\n**Important**');
    expect(html).toContain('<h1 id="introduction">Introduction</h1>');
    expect(html).toContain('<strong>Important</strong>');
  });

  it('does not treat prose starting with a diagram word as a diagram', () => {
    const { text, diagrams } = extractMermaidFences('graph theory is fun to study');
    expect(diagrams).toEqual([]);
    expect(text).toBe('graph theory is fun to study');
  });

  it('detects a bare diagram wrapped in an unlabeled code fence', () => {
    const src =
      'intro paragraph\n\n```\nflowchart TD\n  expA["getEligible(VARIANT, A)"] --> props\n  props --> checked{"variant?"}\n  checked -->|yes| icon["WISHLIST_ICON heart SVG"]\n```\n\noutro paragraph';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toHaveLength(1);
    expect(diagrams[0]).toContain('flowchart TD');
    expect(diagrams[0]).toContain('checked{"variant?"}');
    expect(text).toContain('@@MERMAID_0@@');
    expect(text).toContain('intro paragraph');
    expect(text).toContain('outro paragraph');
  });

  it('leaves real code blocks (non-diagram first line) inside unlabeled fences untouched', () => {
    const src = '```\nconst graph = buildGraph();\ngraph.nodes.load();\n```';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toEqual([]);
    expect(text).toContain('const graph = buildGraph();');
  });

  it('still skips content inside labeled code fences', () => {
    const src = '```js\nflowchart TD\n  A --> B\n```';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toEqual([]);
    expect(text).toContain('flowchart TD');
  });

  it('does not detect inside code fences', () => {
    const src = '```js\nconst graph = 1; // -->\n```';
    const { text, diagrams } = extractMermaidFences(src);
    expect(diagrams).toEqual([]);
    expect(text).toBe(src);
  });
});

describe('renderMarkdown', () => {
  it.each(['', '---\nname: Plan\noverview: Example\nisProject: false\n---\n\n'])(
    'allows prose to reflow while preserving explicit line breaks',
    async (frontMatter) => {
      const html = await renderMarkdown(
        `${frontMatter}First line\ncontinues here.  \nExplicit break.\n\n> Quoted line\n> continues here.`,
      );
      const document = new DOMParser().parseFromString(html, 'text/html');
      expect(document.querySelectorAll('br')).toHaveLength(1);
      expect(document.querySelector('br').previousSibling.textContent).toBe(
        'First line\ncontinues here.',
      );
      expect(document.querySelector('blockquote p').textContent).toBe(
        'Quoted line\ncontinues here.',
      );
    },
  );

  it('gives TOC headings stable unique targets', async () => {
    const html = await renderMarkdown(
      '# Guide\n\n- [First](#quick-start)\n- [Again](#quick-start-1)\n\n## Quick Start\n\n## Quick Start',
    );
    const document = new DOMParser().parseFromString(html, 'text/html');
    expect([...document.querySelectorAll('h2')].map((h) => h.id)).toEqual([
      'quick-start',
      'quick-start-1',
    ]);
  });
  it('renders GFM table and task lists', async () => {
    const html = await renderMarkdown('| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] done');
    expect(html).toContain('<table>');
    expect(html).toContain('type="checkbox"');
  });

  it('sanitizes script tags', async () => {
    const html = await renderMarkdown('<script>alert(1)</script># hi');
    expect(html).not.toMatch(/<script/i);
    expect(html).toContain('hi');
  });

  it('renders mermaid diagrams into svg placeholders', async () => {
    const html = await renderMarkdown('```mermaid\ngraph LR\nA-->B\n```');
    expect(html).toContain('<svg');
    expect(html).not.toMatch(/@@MERMAID/);
  });

  it('keeps the document readable when Mermaid initialization fails', async () => {
    mermaid.initialize.mockImplementationOnce(() => {
      throw new Error('Mermaid initialization failed');
    });
    const html = await renderMarkdown('# Guide\n\n```mermaid\ngraph LR\nA-->B\n```', 'dark');
    expect(html).toContain('<h1 id="guide">Guide</h1>');
    expect(html).toContain('Diagram failed to render');
  });

  it('highlights code blocks', async () => {
    const html = await renderMarkdown('```js\nconst a = 1;\n```');
    expect(html).toContain('hljs');
  });

  it('renders YAML front matter cleanly instead of as an hr and setext heading', async () => {
    const src = [
      '---',
      'date: 2026-12-16',
      'updated: 2026-12-17',
      'status: Draft',
      'repos: [metric-mind, admin_panel]',
      'jira: NYS-4430',
      'tags: [metric-mind, analytics, design]',
      '---',
      '',
      '# Design for review',
    ].join('\n');
    const html = await renderMarkdown(src, 'dark', { frontMatterStyle: 'properties' });
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.querySelector('hr')).toBeNull();
    expect(doc.querySelector('h2')).toBeNull();
    expect(doc.querySelector('h1')?.textContent).toBe('Design for review');
    expect(doc.querySelector('.mp-fm--properties')).not.toBeNull();
    expect(doc.querySelectorAll('.mp-fm-row')).toHaveLength(6);
    expect(doc.querySelectorAll('.mp-fm-icon').length).toBeGreaterThan(0);

    const hiddenHtml = await renderMarkdown(src, 'light', { frontMatterStyle: 'hidden' });
    const hiddenDoc = new DOMParser().parseFromString(hiddenHtml, 'text/html');
    expect(hiddenDoc.querySelector('.mp-fm')).toBeNull();
    expect(hiddenDoc.querySelector('h1')?.textContent).toBe('Design for review');
  });

  it('renders inline and display LaTeX math with KaTeX while preserving code spans', async () => {
    const html = await renderMarkdown(
      'Inline $E = mc^2$ and code `$HOME`.\n\n$$\n\\sum_{k=1}^{n} k\n$$',
    );
    expect(html).toContain('katex');
    expect(html).toContain('md-math-block');
    expect(html).toContain('<code>$HOME</code>');
  });
});
