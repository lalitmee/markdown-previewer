import mermaid from 'mermaid';
import pdfMake from 'pdfmake/build/pdfmake.js';
import { describe, expect, it, vi } from 'vitest';
import * as documentExport from '../documentExport';
import { buildStandaloneHtml } from '../documentExport';

vi.mock('pdfmake/build/pdfmake.js', () => ({
  default: {
    addVirtualFileSystem: vi.fn(),
    addFonts: vi.fn(),
    createPdf: vi.fn(() => ({
      download: vi.fn(),
      getStream: vi.fn(async () => ({
        provideFont: () => ({ widthOfString: (text) => text.length * 5 }),
      })),
      getBuffer: vi.fn(async () => new Uint8Array()),
    })),
  },
}));

function directory(files = {}) {
  return {
    getDirectoryHandle: vi.fn(async () => {
      throw new Error('No subdirectories');
    }),
    getFileHandle: vi.fn(async (name) => {
      if (!files[name]) throw new Error(`Missing file: ${name}`);
      return files[name];
    }),
  };
}

function imageFileHandle() {
  return {
    getFile: vi.fn(async () => new Blob(['image bytes'], { type: 'image/png' })),
  };
}

describe('buildStandaloneHtml', () => {
  it('uses the first H1 as page title and embeds document styles', async () => {
    const html = await buildStandaloneHtml({
      text: '# Main title\n\n## Section',
      title: 'filename.md',
    });

    expect(html).toContain('<title>Main title</title>');
    expect(html).toContain('<h1 id="main-title">Main title</h1>');
    expect(html).toContain('<style>');
    expect(html).toContain('.md-body');
  });

  it('embeds all four Google Sans faces and their license without remote font requests', async () => {
    const html = await buildStandaloneHtml({
      text: '# Guide\n\nRegular **bold** *italic* ***both***',
    });
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const css = parsed.querySelector('style').textContent;
    expect(css.match(/@font-face/g)).toHaveLength(4);
    expect(css.match(/src: url\('data:font\/ttf;base64,/g)).toHaveLength(4);
    for (const weight of [400, 700]) {
      for (const style of ['normal', 'italic']) {
        expect(css).toContain(`font-weight: ${weight}; font-style: ${style};`);
      }
    }
    expect(css).toContain("font: 16px/1.6 'GoogleSans', system-ui, sans-serif");
    expect(css).toContain('font-synthesis: none');
    expect(css).toContain('SIL OPEN FONT LICENSE');
    expect(css).not.toMatch(/url\(['"]?https?:/);
    expect(css).toContain('code { font-family: ui-monospace');
  });

  it('falls back from source filename to Untitled document', async () => {
    const withFilename = await buildStandaloneHtml({
      text: 'Plain text',
      title: 'filename.md',
    });
    const untitled = await buildStandaloneHtml({
      text: 'Plain text',
      title: '',
    });

    expect(withFilename).toContain('<title>filename.md</title>');
    expect(untitled).toContain('<title>Untitled document</title>');
  });

  it('preserves markdown content and static Mermaid SVG without app controls', async () => {
    const html = await buildStandaloneHtml({
      text: [
        '# Guide',
        '',
        '[Jump](#details)',
        '',
        '| A | B |',
        '| --- | --- |',
        '| x | y |',
        '',
        '```js',
        'const answer = 42;',
        '```',
        '',
        '## Details',
        '',
        '```mermaid',
        'graph LR\nA --> B',
        '```',
      ].join('\n'),
    });

    expect(html).toContain('href="#details"');
    expect(html).toContain('<table>');
    expect(html).toContain('answer');
    expect(html).toContain('42');
    expect(html).toContain('<svg');
    expect(html).not.toMatch(/class="(?:mp-expand|mp-filter|table-dialog)/);
    expect(html).not.toContain('data-original-src=');
  });

  it('inlines local images and preserves remote image URLs', async () => {
    const imageHandle = imageFileHandle();
    const folderHandle = directory({ 'local.png': imageHandle });
    const html = await buildStandaloneHtml({
      text: '![Local](local.png)\n\n![Remote](https://example.com/image.png)',
      folderHandle,
      activePath: 'README.md',
    });

    expect(html).toMatch(/src="data:image\/png;base64,/);
    expect(html).toContain('src="https://example.com/image.png"');
    expect(imageHandle.getFile).toHaveBeenCalledOnce();
  });

  it('escapes the title in the HTML document metadata', async () => {
    const html = await buildStandaloneHtml({
      text: 'Plain text',
      title: 'A & B <guide>.md',
    });

    expect(html).toContain('<title>A &amp; B &lt;guide&gt;.md</title>');
  });
});

describe('export table layout', () => {
  it('uses all available HTML document width without a fixed content cap', async () => {
    const html = await buildStandaloneHtml({ text: '# Full width\n\nContent' });
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const style = parsed.querySelector('style').textContent;
    expect(style).toContain('.md-body { width: 100%; min-width: 0;');
    expect(style).not.toContain('max-width: 860px');
    expect(style).toContain('padding: 2rem');
  });

  it.each(['1140px', 'clamp(860px, 75vw, 1500px)'])(
    'exports responsive prose with the selected maximum width %s',
    async (maxWidth) => {
      const html = await buildStandaloneHtml({
        text: 'A paragraph\nwith a source wrap.  \nAn explicit break.',
        maxWidth,
      });
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      const main = parsed.querySelector('main');
      expect(main.style.getPropertyValue('--document-max-width')).toBe(maxWidth);
      expect(parsed.querySelector('style').textContent).toContain(
        'max-width: var(--document-max-width, none)',
      );
      expect(main.querySelectorAll('br')).toHaveLength(1);
      expect(main.querySelector('br').previousSibling.textContent).toBe(
        'A paragraph\nwith a source wrap.',
      );
    },
  );

  it('shares table colors, border hierarchy and proportional spacing across exports', async () => {
    const html = await buildStandaloneHtml({
      text: '| ID | State |\n| --- | --- |\n| 1 | Ready |\n| 2 | Pending |',
    });
    const definition = await documentExport.buildPdfDefinition({
      html,
      title: 'Shared style',
    });
    const findTable = (nodes) => {
      for (const node of nodes) {
        if (node.table) return node;
        const nested = findTable(node.stack || []);
        if (nested) return nested;
      }
    };
    const node = findTable(definition.content);
    const layout = node.layout;
    expect(node.table.body[0][0].fillColor).toBe('#f6f8fa');
    expect(layout.fillColor(0, node)).toBe('#f6f8fa');
    expect(layout.fillColor(1, node)).toBeNull();
    expect(layout.fillColor(2, node)).toBe('#f8fafc');
    expect(layout.hLineWidth(0, node)).toBe(0);
    expect(layout.hLineWidth(1, node)).toBe(layout.hLineWidth(2, node) * 2);
    expect(layout.hLineColor(1, node)).toBe('#afb8c1');
    expect(layout.hLineColor(2, node)).toBe('#d0d7de');
    expect(layout.paddingLeft() / node.fontSize).toBeCloseTo(12 / 15);
    expect(layout.paddingTop() / node.fontSize).toBeCloseTo(9 / 15);
    expect(node.lineHeight).toBe(1.5);
    expect(html).toContain('padding: 9px 12px');
    expect(html).toContain('font-weight: 700');
    for (const color of ['#f6f8fa', '#f8fafc', '#d0d7de', '#afb8c1']) expect(html).toContain(color);
    // Striping is relative to the body, not the absolute row index.
    expect(layout.fillColor(0, { table: { headerRows: 0 } })).toBeNull();
    expect(layout.fillColor(1, { table: { headerRows: 0 } })).toBe('#f8fafc');
    expect(layout.fillColor(2, { table: { headerRows: 2 } })).toBeNull();
    expect(layout.fillColor(3, { table: { headerRows: 2 } })).toBe('#f8fafc');
  });
  it('contains HTML overflow in a labelled keyboard-accessible region', async () => {
    const text = '| ID | Details | Amount |\n| --- | --- | ---: |\n| 1 | Long description | 42 |';
    const html = await buildStandaloneHtml({ text });
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const region = parsed.querySelector('[role="region"]');
    expect(region?.getAttribute('tabindex')).toBe('0');
    expect(region?.getAttribute('aria-label')).toBe('Table 1');
    expect(region?.querySelector('table')).not.toBeNull();
    expect(region?.querySelector('th')?.getAttribute('scope')).toBe('col');
    expect(region?.querySelector('th')?.hasAttribute('data-export-compact')).toBe(true);
    expect(region?.querySelector('th:last-child')?.getAttribute('align')).toBe('right');
    expect(region?.querySelector('tbody tr')?.textContent).toContain('42');
    expect(html).toContain('vertical-align: top');
    expect(html).toContain('overflow-x: auto');
    expect(html).toContain('display: table-header-group');
    expect(html).not.toContain('pre, table, img, svg { break-inside: avoid; }');
  });

  it('preserves GFM numeric and centered alignment in both exports', async () => {
    const html = await buildStandaloneHtml({
      text: '| Label | Amount | State |\n| :--- | ---: | :---: |\n| Notebook | 42.50 | Ready |',
    });
    expect(html).toContain('td[align="right"] { text-align: right; }');
    expect(html).toContain('td[align="center"] { text-align: center; }');
    const definition = await documentExport.buildPdfDefinition({
      html,
      title: 'Alignment',
    });
    const findTable = (nodes) => {
      for (const node of nodes) {
        if (node.table) return node;
        const nested = findTable(node.stack || []);
        if (nested) return nested;
      }
    };
    const node = findTable(definition.content);
    expect(node.table.body[0][1].alignment).toBe('right');
    expect(node.table.body[1][1].alignment).toBe('right');
    expect(node.table.body[1][2].alignment).toBe('center');
  });

  it('keeps short HTML fields compact without preventing prose from wrapping', async () => {
    const html = await buildStandaloneHtml({
      text: `| ID | Description | State |\n| --- | --- | --- |\n| 1 | ${'Long content '.repeat(20)} | Ready |`,
    });
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const cells = parsed.querySelectorAll('tbody td');
    expect(cells[0].hasAttribute('data-export-compact')).toBe(true);
    expect(cells[1].hasAttribute('data-export-compact')).toBe(false);
    expect(cells[2].hasAttribute('data-export-compact')).toBe(true);
  });

  it('allocates more PDF width to prose than compact fields and repeats headers', async () => {
    await documentExport.downloadPdf({
      html: '<table><thead><tr><th>ID</th><th>Description</th><th>State</th></tr></thead><tbody><tr><td>1</td><td>A detailed explanation of the export layout with enough prose to need several lines of space.</td><td>Ready</td></tr></tbody></table>',
      title: 'Tables',
    });
    const definition = pdfMake.createPdf.mock.calls.at(-1)[0];
    const table = definition.content.find((node) => node.table);
    expect(table.table.headerRows).toBe(1);
    expect(table.table.widths[1]).toBeGreaterThan(table.table.widths[0] * 2);
    expect(table.table.widths[1]).toBeGreaterThan(table.table.widths[2] * 2);
    expect(table.table.dontBreakRows).not.toBe(true);
    expect(table.layout.paddingLeft()).toBeGreaterThan(4);
  });

  it('bounds wide PDF tables including padding, without changing source content', async () => {
    const token = 'W'.repeat(180);
    const cells = Array.from(
      { length: 12 },
      (_, i) => `<td>${i === 4 ? token : `Value ${i}`}</td>`,
    ).join('');
    await documentExport.downloadPdf({
      html: `<table><tr>${cells}</tr></table>`,
      title: 'Wide',
    });
    const definition = pdfMake.createPdf.mock.calls.at(-1)[0];
    const node = definition.content.find((item) => item.table);
    expect(node.table.widths).toHaveLength(12);
    expect(node.table.widths.every((width) => typeof width === 'number' && width > 0)).toBe(true);
    const total =
      node.table.widths.reduce((sum, width) => sum + width, 0) +
      12 * (node.layout.paddingLeft() + node.layout.paddingRight());
    expect(total).toBeLessThanOrEqual(499.28);
    expect(JSON.stringify(node.table.body)).toContain(token);
    expect(node.table.headerRows || 0).toBe(0);
  });
});

describe('PDF table edge cases', () => {
  it('preserves aligned numeric cells, Unicode, inline formatting and empty cells', async () => {
    await documentExport.downloadPdf({
      html: '<table><thead><tr><th>Label</th><th style="text-align:right">Amount</th></tr></thead><tbody><tr><td><strong>Café 日本語</strong></td><td style="text-align:right">42.50</td></tr><tr><td></td><td>0</td></tr></tbody></table>',
      title: 'Mixed',
    });
    const node = pdfMake.createPdf.mock.calls.at(-1)[0].content.find((item) => item.table);
    expect(node.table.body[1][1].alignment).toBe('right');
    expect(JSON.stringify(node.table.body)).toContain('Café 日本語');
    expect(node.table.body[2][0].text).toBe('');
    expect(node.table.widths.every(Number.isFinite)).toBe(true);
  });

  it('bounds nested tables to the containing cell and preserves column spans', async () => {
    await documentExport.downloadPdf({
      html: '<table><thead><tr><th colspan="2">Group</th></tr></thead><tbody><tr><td><table><tr><td>Nested content</td></tr></table></td><td>Other content</td></tr></tbody></table>',
      title: 'Nested',
    });
    const node = pdfMake.createPdf.mock.calls.at(-1)[0].content.find((item) => item.table);
    expect(node.table.body[0][0].colSpan).toBe(2);
    expect(node.table.widths).toHaveLength(2);
    const findTable = (value) => {
      if (value.table) return value;
      return (value.stack || []).map(findTable).find(Boolean);
    };
    const nested = findTable(node.table.body[1][0]);
    expect(nested.table.widths[0] + nested.layout.paddingLeft() * 2).toBeLessThanOrEqual(
      node.table.widths[0],
    );
  });
});

describe('downloadPdf', () => {
  it('uses Google Sans by default and registers every embedded face', async () => {
    await documentExport.downloadPdf({
      html: '<h1>Guide</h1><p>Body <strong>bold</strong> <em>italic</em></p>',
      title: 'Guide',
    });
    const definition = pdfMake.createPdf.mock.calls.at(-1)[0];
    expect(definition.defaultStyle.font).toBe('GoogleSans');
    const family = pdfMake.addFonts.mock.calls.at(-1)[0].GoogleSans;
    expect(Object.keys(family).sort()).toEqual(['bold', 'bolditalics', 'italics', 'normal']);
    const vfs = pdfMake.addVirtualFileSystem.mock.calls.at(-1)[0];
    for (const filename of Object.values(family)) {
      expect(filename).toMatch(/^Export-GoogleSans-.*\.ttf$/);
      expect(vfs[filename]).toMatch(/^AAEAAA/);
    }
  });

  it('adds the title and page numbering and omits TOC for one heading', async () => {
    await documentExport.downloadPdf({ html: '<p>Body</p>', title: 'Guide' });
    expect(pdfMake.createPdf.mock.calls.at(-1)[0].content.some((node) => node.toc)).toBe(false);

    await documentExport.downloadPdf({
      html: '<h1>Guide</h1><p>Body</p>',
      title: 'Guide',
    });

    const definition = pdfMake.createPdf.mock.calls.at(-1)[0];
    const pdf = pdfMake.createPdf.mock.results.at(-1).value;
    expect(definition.content[0]).toMatchObject({
      text: 'Guide',
      style: 'title',
    });
    expect(definition.content.some((node) => node.toc)).toBe(false);
    expect(definition.footer).toBeTypeOf('function');
    expect(pdf.download).toHaveBeenCalledWith('Guide.pdf');
  });

  it('adds a compact table of contents for multiple headings', async () => {
    await documentExport.downloadPdf({
      html: '<h1>Guide</h1><h2>Details</h2>',
      title: 'Guide',
    });

    const definition = pdfMake.createPdf.mock.calls.at(-1)[0];
    expect(definition.content.some((node) => node.toc)).toBe(true);
    expect(JSON.stringify(definition.content)).toContain('Details');
  });

  it('converts tables, code, links, images, and Mermaid SVG', async () => {
    await documentExport.downloadPdf({
      html: [
        '<h1>Guide</h1>',
        '<table><tr><th>A</th></tr><tr><td>Cell</td></tr></table>',
        '<pre><code>const answer = 42;</code></pre>',
        '<a href="https://example.com">Link</a>',
        '<img src="data:image/png;base64,aW1hZ2U=">',
        '<svg width="10" height="10" xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>',
      ].join(''),
      title: 'Guide',
    });

    const definition = pdfMake.createPdf.mock.calls.at(-1)[0];
    const content = JSON.stringify(definition.content);
    expect(content).toContain('Cell');
    expect(content).toContain('const answer = 42;');
    expect(content).toContain('https://example.com');
    expect(content).toContain('data:image/png;base64');
    expect(content).toContain('<svg');
  });

  it('inlines folder images into the PDF conversion input', async () => {
    const folderHandle = directory({ 'local.png': imageFileHandle() });
    const html = await buildStandaloneHtml({
      text: '![Local](local.png)',
      folderHandle,
      activePath: 'README.md',
    });
    await documentExport.downloadPdf({ html, title: 'Guide' });

    expect(JSON.stringify(pdfMake.createPdf.mock.calls.at(-1)[0].content)).toContain(
      'data:image/png;base64,',
    );
  });

  it('rasterizes Mermaid diagrams before converting them to PDF', async () => {
    const initialize = vi.spyOn(mermaid, 'initialize');
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 260;
        naturalHeight = 70;
        decode = vi.fn(async () => {});
        set src(value) {
          this.source = value;
        }
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,cmFzdGVy',
    );
    const html = await buildStandaloneHtml({
      text: '```mermaid\ngraph LR\nA[Alpha] --> B[Beta]\n```',
      theme: 'dark',
      mermaidHtmlLabels: false,
    });
    await documentExport.downloadPdf({ html, title: 'Guide' });

    const content = JSON.stringify(pdfMake.createPdf.mock.calls.at(-1)[0]);
    expect(initialize).toHaveBeenCalledWith(expect.objectContaining({ htmlLabels: false }));
    expect(content).toContain('data:image/png;base64,cmFzdGVy');
    expect(content).not.toContain('<svg');
    expect(content).not.toContain('foreignObject');
    initialize.mockRestore();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('degrades remote images to their alt text', async () => {
    await documentExport.downloadPdf({
      html: '<img src="https://example.com/blocked.png" alt="Remote image">',
      title: 'Guide',
    });

    const content = JSON.stringify(pdfMake.createPdf.mock.calls.at(-1)[0]);
    expect(content).toContain('Remote image');
    expect(content).not.toContain('https://example.com/blocked.png');
  });

  it('rejects when the PDF download fails', async () => {
    pdfMake.createPdf.mockReturnValueOnce({
      download: vi.fn().mockRejectedValue(new Error('PDF failed')),
    });

    await expect(
      documentExport.downloadPdf({ html: '<p>Body</p>', title: 'Guide' }),
    ).rejects.toThrow('PDF failed');
  });

  it('exports front matter in HTML and PDF using the configured frontMatterStyle', async () => {
    const src = '---\nstatus: Draft\njira: NYS-4430\ntags: [analytics, design]\n---\n\n# Design';

    for (const style of ['properties', 'table', 'card', 'banner', 'raw']) {
      const html = await buildStandaloneHtml({ text: src, frontMatterStyle: style });
      expect(html).toContain(`data-fm-style="${style}"`);
      expect(html).not.toContain('<button');
      expect(html).not.toContain('data-collapsed="true"');

      const pdfDef = await documentExport.buildPdfDefinition({ html, title: 'Design' });
      const serialized = JSON.stringify(pdfDef);
      expect(serialized).toContain('Draft');
      expect(serialized).toContain('NYS-4430');
      expect(serialized).not.toContain('<svg');
    }

    const hiddenHtml = await buildStandaloneHtml({ text: src, frontMatterStyle: 'hidden' });
    const hiddenDoc = new DOMParser().parseFromString(hiddenHtml, 'text/html');
    expect(hiddenDoc.querySelector('.mp-fm')).toBeNull();
    expect(hiddenDoc.querySelector('h1')?.textContent).toBe('Design');
  });

  it('exports Cursor plan tasks in HTML and PDF using the configured planStyle', async () => {
    const planSrc = [
      '---',
      'name: Rollout Plan',
      'overview: Ship cleanly',
      'todos:',
      '  - id: step-1',
      '    content: Verify contract',
      '    status: completed',
      '  - id: step-2',
      '    content: Run smoke tests',
      '    status: pending',
      'isProject: false',
      '---',
    ].join('\n');

    for (const style of ['checklist', 'board', 'table', 'compact', 'grouped']) {
      const html = await buildStandaloneHtml({ text: planSrc, planStyle: style });
      expect(html).toContain(`data-plan-style="${style}"`);
      expect(html).not.toContain('check_box_outline_blank');

      const pdfDef = await documentExport.buildPdfDefinition({ html, title: 'Rollout Plan' });
      const serialized = JSON.stringify(pdfDef);
      expect(serialized).toContain('Verify contract');
      expect(serialized).toContain('Run smoke tests');
      expect(serialized).not.toContain('<svg');
    }
  });
});
