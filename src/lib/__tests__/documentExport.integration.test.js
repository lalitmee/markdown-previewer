import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pdfMake from 'pdfmake/build/pdfmake.js';
import { describe, expect, it } from 'vitest';
import { buildPdfDefinition, buildStandaloneHtml } from '../documentExport';

function table(headers, rows) {
  return `<table><thead><tr>${headers.map((value) => `<th>${value}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((value) => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function findTable(nodes) {
  for (const node of nodes) {
    if (node.table) return node;
    const nested = findTable(node.stack || []);
    if (nested) return nested;
  }
}

async function render(html, widthScale) {
  const definition = await buildPdfDefinition({
    html,
    title: 'Table regression',
    widthScale,
  });
  const buffer = await pdfMake.createPdf(definition).getBuffer();
  expect(buffer.toString('ascii', 0, 5)).toBe('%PDF-');
  const pages = buffer.toString('latin1').match(/\/Type \/Page\b/g)?.length || 0;
  return { definition, pages };
}

it('reflows prose and expands the table budget on wider PDF pages', async () => {
  const prose = Array(20).fill('This sentence can flow across the page.').join('\n');
  const html = await buildStandaloneHtml({
    text: `${prose}\n\n| Summary |\n| --- |\n| ${prose.replaceAll('\n', ' ')} |`,
  });
  const normal = (await render(html)).definition;
  const wider = (await render(html, 1500 / 860)).definition;
  const paragraph = (definition) =>
    definition.content.flatMap((node) => node.stack || node).find((node) => node.nodeName === 'P');

  expect(normal.pageSize).toBe('A4');
  expect(wider.pageSize.width).toBeGreaterThan(595.28);
  expect(paragraph(wider).positions.length).toBeLessThan(paragraph(normal).positions.length);
  expect(findTable(wider.content).table.widths[0]._calcWidth).toBeGreaterThan(
    findTable(normal.content).table.widths[0]._calcWidth,
  );
});

const samplesDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../docs/export-samples',
);
const sampleNames = readdirSync(samplesDirectory)
  .filter((name) => /^\d.*\.md$/.test(name))
  .sort();

describe('repository visual-testing samples', () => {
  it.each(sampleNames)(
    'renders %s as standalone HTML and a real PDF',
    async (name) => {
      const text = readFileSync(join(samplesDirectory, name), 'utf8');
      const html = await buildStandaloneHtml({ text });
      const { definition, pages } = await render(html);
      expect(findTable(definition.content)).toBeDefined();
      expect(pages).toBeGreaterThan(0);
      if (name.startsWith('04-') || name.startsWith('05-')) expect(pages).toBeGreaterThan(1);
    },
    20000,
  );
});

describe('production export fonts', () => {
  it('embeds all four Google Sans faces in the default PDF without Roboto', async () => {
    const html = await buildStandaloneHtml({
      text: '# Font defaults\n\nRegular **bold** *italic* ***bold italic***. Café Ελληνικά Привет Tiếng Việt.',
    });
    const definition = await buildPdfDefinition({
      html,
      title: 'Font defaults',
    });
    expect(definition.defaultStyle.font).toBe('GoogleSans');
    const buffer = await pdfMake.createPdf(definition).getBuffer();
    const pdf = buffer.toString('latin1');
    for (const face of ['Regular', 'Bold', 'Italic', 'BoldItalic']) {
      expect(pdf).toContain(`+GoogleSans-${face}`);
    }
    expect(pdf).not.toContain('+Roboto');
    expect(pdf.match(/\/FontFile2\b/g)).toHaveLength(4);
  }, 15000);
});

describe('font-aware PDF table sizing', () => {
  it.each(['GoogleSans', 'Roboto'])(
    'keeps short headers and values on one line in %s',
    async (font) => {
      const virtualFiles = {};
      const family = {};
      for (const [style, face] of Object.entries({
        normal: 'Regular',
        bold: 'Bold',
        italics: 'Italic',
        bolditalics: 'BoldItalic',
      })) {
        const filename = `Regression-${font}-${face}.ttf`;
        virtualFiles[filename] = readFileSync(
          join(samplesDirectory, `font-comparison/fonts/${font}-${face}.ttf`),
        ).toString('base64');
        family[style] = filename;
      }
      pdfMake.addVirtualFileSystem(virtualFiles);
      pdfMake.addFonts({ [font]: family });
      const text = readFileSync(join(samplesDirectory, 'font-comparison/source.md'), 'utf8');
      const html = await buildStandaloneHtml({ text });
      const definition = await buildPdfDefinition({
        html,
        title: 'Typography regression',
        font,
      });
      expect(definition.defaultStyle.font).toBe(font);
      await pdfMake.createPdf(definition).getBuffer();
      const node = findTable(definition.content);
      expect(node.table.body[0][3].text).toBe('Owner');
      for (const col of [0, 2, 3]) {
        const cell = node.table.body[0][col];
        expect(cell.positions).toHaveLength(1);
        expect(node.table.widths[col]._calcWidth).toBeGreaterThanOrEqual(cell._maxWidth);
      }
      expect(node.table.body[2][1].positions.length).toBeGreaterThan(1);
      const owner = node.table.body[0][3];
      const state = node.table.body[0][2];
      expect(owner.positions[0].top).toBe(state.positions[0].top);
      // Exercise shrink-to-fit too: compact columns must not be squeezed just
      // because several prose columns want more space.
      const pressured = await buildPdfDefinition({
        html: table(
          ['Owner', 'Summary', 'Details', 'Notes'],
          [
            [
              'WWW',
              'A long description with several words. '.repeat(8),
              'Additional detailed content. '.repeat(8),
              'Other explanatory notes. '.repeat(8),
            ],
          ],
        ),
        title: 'Constrained table',
        font,
      });
      await pdfMake.createPdf(pressured).getBuffer();
      const constrained = findTable(pressured.content);
      expect(constrained.table.body[0][0].positions).toHaveLength(1);
      expect(constrained.table.body[1][0].positions).toHaveLength(1);
      const width =
        constrained.table.widths.reduce((sum, col) => sum + col._calcWidth, 0) +
        constrained.table.widths.length * constrained.layout.paddingLeft() * 2;
      expect(width).toBeLessThanOrEqual(499.28 + 0.001);
    },
    20000,
  );
});

describe('real PDF table rendering', () => {
  it('wraps long tokens inside bounded columns without modifying text or URLs', async () => {
    const token = 'W'.repeat(180);
    const url = `https://example.com/${'reference'.repeat(20)}`;
    const { definition } = await render(
      table(['ID', 'Reference', 'State'], [['1', `<a href="${url}">${token}</a>`, 'Ready']]),
    );
    const node = definition.content.find((item) => item.table);
    const cell = node.table.body[1][1];
    expect(cell.text[0].text).toBe(token);
    expect(cell.text[0].link).toBe(url);
    expect(cell.positions.length).toBeGreaterThan(1);
    for (const row of node.table.body) {
      for (const value of row) {
        for (const position of value.positions || []) {
          expect(position.left).toBeGreaterThanOrEqual(48);
          expect(position.left).toBeLessThan(547.28);
        }
      }
    }
  }, 15000);

  it('renders every row of a multipage table and configures repeated headers', async () => {
    const { definition, pages } = await render(
      table(
        ['ID', 'Description', 'State'],
        Array.from({ length: 100 }, (_, i) => [
          String(i + 1),
          'A detailed row that should remain readable across page breaks and preserve context.',
          'Ready',
        ]),
      ),
    );
    const node = definition.content.find((item) => item.table);
    expect(pages).toBeGreaterThan(1);
    expect(node.table.headerRows).toBe(1);
    expect(node.table.body).toHaveLength(101);
    for (const row of node.table.body.slice(1)) {
      expect(row[0].positions.length).toBeGreaterThan(0);
    }
    expect(node.table.body.at(-1)[0].positions[0].pageNumber).toBe(pages);
  }, 15000);

  it('allows a first body row taller than a page to split rather than disappear', async () => {
    const text = 'Long cell content that must not be lost. '.repeat(400);
    const { definition, pages } = await render(
      table(
        ['ID', 'Details'],
        [
          ['1', text],
          ['2', 'Final row'],
        ],
      ),
    );
    const node = definition.content.find((item) => item.table);
    expect(node.table.keepWithHeaderRows).toBe(0);
    expect(pages).toBeGreaterThan(2);
    const cell = node.table.body[1][1];
    expect(cell.text).toBe(text);
    expect(new Set(cell.positions.map((position) => position.pageNumber)).size).toBeGreaterThan(1);
    expect(node.table.body[2][0].positions.length).toBeGreaterThan(0);
  }, 15000);

  it('exports a 12-column Markdown table through the full HTML preparation path', async () => {
    const text = [
      `| ${Array.from({ length: 12 }, (_, i) => `Column ${i + 1}`).join(' | ')} |`,
      `| ${Array(12).fill('---').join(' | ')} |`,
      `| ${Array.from({ length: 12 }, (_, i) => `Value ${i + 1}`).join(' | ')} |`,
    ].join('\n');
    const html = await buildStandaloneHtml({ text });
    const { definition, pages } = await render(html);
    const node = findTable(definition.content);
    expect(pages).toBe(1);
    expect(node.table.widths).toHaveLength(12);
    expect(node.table.body[1][11].text).toBe('Value 12');
    expect(node.table.body[1][11].positions.length).toBeGreaterThan(0);
  }, 15000);
});
