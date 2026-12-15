import htmlToPdfmake from 'html-to-pdfmake';
import pdfMake from 'pdfmake/build/pdfmake.js';
import { inlineImages } from './fs-access';
import { renderMarkdown } from './markdown';

// One visual language, rendered as CSS pixels for HTML and scaled points for PDF.
const TABLE_STYLE = {
  fontSize: 15,
  lineHeight: 1.5,
  paddingX: 12,
  paddingY: 9,
  borderWidth: 1,
  headerBorderWidth: 2,
  text: '#24292f',
  header: '#f6f8fa',
  stripe: '#f8fafc',
  border: '#d0d7de',
  headerBorder: '#afb8c1',
};
const PDF_TABLE_SCALE = 2 / 3;

const DOCUMENT_STYLES = `
  :root { color-scheme: light; }
  body { margin: 0; padding: 2rem; background: #fff; color: #24292f; font: 16px/1.6 'GoogleSans', system-ui, sans-serif; font-synthesis: none; }
  .md-body { width: 100%; min-width: 0; max-width: var(--document-max-width, none); margin: 0 auto; overflow-wrap: anywhere; }
  h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.5em 0 .6em; }
  a { color: #0969da; }
  img, svg { max-width: 100%; height: auto; }
  .export-table { overflow-x: auto; margin: 1.25rem 0; }
  .export-table:focus-visible { outline: 2px solid #0969da; outline-offset: 3px; }
  table { border-collapse: collapse; width: 100%; min-width: var(--table-min-width, 0); color: ${TABLE_STYLE.text}; font-size: ${TABLE_STYLE.fontSize}px; line-height: ${TABLE_STYLE.lineHeight}; }
  th, td { border-bottom: ${TABLE_STYLE.borderWidth}px solid ${TABLE_STYLE.border}; padding: ${TABLE_STYLE.paddingY}px ${TABLE_STYLE.paddingX}px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  th { background: ${TABLE_STYLE.header}; font-weight: 700; border-bottom: ${TABLE_STYLE.headerBorderWidth}px solid ${TABLE_STYLE.headerBorder}; }
  th[align="right"], td[align="right"] { text-align: right; }
  th[align="center"], td[align="center"] { text-align: center; }
  [data-export-compact] { white-space: nowrap; overflow-wrap: normal; }
  tbody tr:nth-child(even) { background: ${TABLE_STYLE.stripe}; }
  td > :first-child { margin-top: 0; }
  td > :last-child { margin-bottom: 0; }
  pre { overflow-x: auto; padding: 1rem; background: #f6f8fa; border-radius: 6px; }
  code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
  :not(pre) > code { background: #f6f8fa; padding: .12em .3em; border-radius: 3px; }
  blockquote { margin-left: 0; padding-left: 1rem; border-left: 3px solid #d0d7de; color: #57606a; }
  @media (max-width: 600px) { body { padding: 1rem; } }
  @media print {
    @page { margin: 16mm; }
    body { padding: 0; }
    .md-body { max-width: none; }
    .export-table { overflow: visible; }
    table { min-width: 0; table-layout: fixed; }
    [data-export-compact] { white-space: normal; overflow-wrap: anywhere; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    pre { white-space: pre-wrap; overflow-wrap: anywhere; }
    img, svg { break-inside: avoid; }
  }
`;

const PDF_PAGE_MARGIN = 48;
const A4_SIZE = { width: 595.28, height: 841.89 };
const PDF_CONTENT_WIDTH = A4_SIZE.width - PDF_PAGE_MARGIN * 2;
const TABLE_FONT_SIZE = TABLE_STYLE.fontSize * PDF_TABLE_SCALE;

function pdfText(node) {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(pdfText).join('');
  return node && typeof node === 'object' ? pdfText(node.text ?? node.stack ?? '') : '';
}

function pdfTextWidth(node, measure, inherited = {}) {
  if (typeof node === 'string') {
    return Math.max(0, ...node.split(/\r?\n/).map((line) => measure(line, inherited)));
  }
  if (Array.isArray(node))
    return node.reduce((sum, part) => sum + pdfTextWidth(part, measure, inherited), 0);
  if (!node || typeof node !== 'object') return 0;
  const style = { ...inherited };
  for (const key of ['font', 'fontSize', 'bold', 'italics', 'characterSpacing', 'fontFeatures']) {
    if (node[key] !== undefined) style[key] = node[key];
  }
  if (Array.isArray(node.stack))
    return node.stack.reduce((max, part) => Math.max(max, pdfTextWidth(part, measure, style)), 0);
  return pdfTextWidth(node.text, measure, style);
}

async function measureAndLayoutPdfTables(content, font, contentWidth) {
  // Use the renderer's own font engine so bold/italic/custom fonts have exactly
  // the same advances during allocation and rendering. This small metrics-only
  // document is finalized and discarded; it is never downloaded.
  const metricsPdf = pdfMake.createPdf({ content: [], defaultStyle: { font } });
  const document = await metricsPdf.getStream();
  const cache = new Map();
  try {
    // provideFont is pdfmake's PDFKit adapter (verified against 0.3). Keep this
    // integration isolated and covered by real-font tests when upgrading pdfmake.
    if (typeof document.provideFont !== 'function')
      throw new Error('PDF font measurement is not supported by this pdfmake version');
    layoutPdfTables(
      content,
      (text, style) => {
        const key = JSON.stringify([text, style]);
        if (!cache.has(key)) {
          const face = document.provideFont(style.font || font, !!style.bold, !!style.italics);
          const width = face.widthOfString(
            text,
            style.fontSize || TABLE_FONT_SIZE,
            style.fontFeatures,
          );
          cache.set(
            key,
            width + (style.characterSpacing || 0) * Math.max(0, Array.from(text).length - 1),
          );
        }
        return cache.get(key);
      },
      contentWidth,
    );
  } finally {
    await metricsPdf.getBuffer();
  }
}

// Numeric widths bound even unbroken URLs. pdfmake's native hard wrapping then
// preserves the actual text (and link targets), without inserting hidden characters.
function layoutPdfTables(nodes, measure, availableWidth) {
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    if (node.table?.body?.length) {
      const rows = node.table.body;
      const count = rows.reduce((max, row) => Math.max(max, row.length), 0);
      if (!count) continue;
      const padding = Math.min(
        TABLE_STYLE.paddingX * PDF_TABLE_SCALE,
        availableWidth / (count * 8),
      );
      const budget = availableWidth - count * padding * 2;
      const headerRows = node.table.headerRows || 0;
      const preferred = [];
      const minimums = [];
      for (let col = 0; col < count; col++) {
        const cells = rows.map((row) => row[col]);
        const widths = cells.map(
          (cell) =>
            pdfTextWidth(cell, measure, { fontSize: TABLE_FONT_SIZE }) / (cell?.colSpan || 1),
        );
        const maxWidth = widths.reduce((max, width) => Math.max(max, width), 0);
        const compact =
          cells.every(
            (cell) =>
              !cell?.colSpan &&
              !/[\r\n]/.test(pdfText(cell)) &&
              Array.from(pdfText(cell)).length <= 20,
          ) && maxWidth <= 100;
        const headerWordWidth = cells.slice(0, headerRows).reduce((max, cell) => {
          if (!cell || cell.colSpan > 1) return max;
          return pdfText(cell)
            .split(/\s+/)
            .reduce(
              (width, word) =>
                Math.max(
                  width,
                  pdfTextWidth({ ...cell, text: word }, measure, {
                    fontSize: TABLE_FONT_SIZE,
                  }),
                ),
              max,
            );
        }, 0);
        const minimum = Math.max(
          24,
          Math.min(100, headerWordWidth) + 2,
          compact ? maxWidth + 2 : 0,
        );
        minimums.push(minimum);
        preferred.push(Math.max(minimum, Math.min(220, maxWidth + 2)));
      }
      const total = preferred.reduce((sum, width) => sum + width, 0);
      const minimumTotal = minimums.reduce((sum, width) => sum + width, 0);
      const flexible = total - minimumTotal;
      const widths = preferred.map((width, col) => {
        // Only break short labels when the entire schema genuinely cannot fit.
        if (minimumTotal > budget) return (minimums[col] * budget) / minimumTotal;
        if (total > budget)
          return minimums[col] + ((width - minimums[col]) / flexible) * (budget - minimumTotal);
        return width;
      });
      // Keep short data tables compact; give prose the unused page width.
      if (total < budget && Math.max(...preferred) >= 120) {
        const largest = preferred.indexOf(Math.max(...preferred));
        widths[largest] += budget - total;
      }
      node.table.widths = widths;
      node.table.dontBreakRows = false;
      node.fontSize = TABLE_FONT_SIZE;
      node.lineHeight = TABLE_STYLE.lineHeight;
      node.color = TABLE_STYLE.text;
      node.margin = [0, 10, 0, 12];
      node.layout = {
        hLineWidth: (i, table) =>
          i === 0
            ? 0
            : (i === table.table.headerRows
                ? TABLE_STYLE.headerBorderWidth
                : TABLE_STYLE.borderWidth) * PDF_TABLE_SCALE,
        vLineWidth: () => 0,
        hLineColor: (i, table) =>
          i === table.table.headerRows ? TABLE_STYLE.headerBorder : TABLE_STYLE.border,
        paddingLeft: () => padding,
        paddingRight: () => padding,
        paddingTop: () => TABLE_STYLE.paddingY * PDF_TABLE_SCALE,
        paddingBottom: () => TABLE_STYLE.paddingY * PDF_TABLE_SCALE,
        fillColor: (row, table) => {
          const headers = table.table.headerRows || 0;
          if (row < headers) return TABLE_STYLE.header;
          return (row - headers) % 2 === 1 ? TABLE_STYLE.stripe : null;
        },
      };
      const firstBody = rows[node.table.headerRows || 0];
      // Only keep a short first row with its header. Unbreakable tall rows can
      // otherwise disappear when they are taller than a page.
      if (node.table.headerRows && firstBody) {
        const estimatedHeight = Math.max(
          ...firstBody.map(
            (cell, col) => Math.ceil((Array.from(pdfText(cell)).length * 6) / widths[col]) * 14,
          ),
        );
        node.table.keepWithHeaderRows = estimatedHeight < 250 ? 1 : 0;
      }
      for (const [rowIndex, row] of rows.entries()) {
        row.forEach((cell, col) => {
          // Converter TH defaults otherwise override the shared header color.
          if (rowIndex < (node.table.headerRows || 0)) cell.fillColor = TABLE_STYLE.header;
          const span = cell.colSpan || 1;
          const width = widths.slice(col, col + span).reduce((sum, value) => sum + value, 0);
          layoutPdfTables([cell], measure, width);
        });
      }
    }
    for (const key of ['stack', 'ul', 'ol', 'columns']) {
      if (Array.isArray(node[key])) layoutPdfTables(node[key], measure, availableWidth);
    }
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[char];
  });
}

export async function buildStandaloneHtml({
  text,
  theme = 'light',
  folderHandle,
  activePath = '',
  title = '',
  mermaidHtmlLabels,
  maxWidth,
}) {
  const rendered = await renderMarkdown(
    text,
    theme,
    mermaidHtmlLabels === undefined ? {} : { htmlLabels: mermaidHtmlLabels },
  );
  const inlined = await inlineImages(rendered, folderHandle, activePath);
  const content = document.createElement('div');
  content.innerHTML = inlined;
  const heading = content.querySelector('h1')?.textContent.trim();
  const pageTitle = heading || title || 'Untitled document';

  content.querySelectorAll('button, [data-export-ignore]').forEach((node) => {
    node.remove();
  });
  content.querySelectorAll('[data-original-src]').forEach((image) => {
    image.removeAttribute('data-original-src');
  });

  content.querySelectorAll('table').forEach((table, index) => {
    const region = document.createElement('div');
    region.className = 'export-table';
    region.setAttribute('role', 'region');
    region.setAttribute('aria-label', table.caption?.textContent.trim() || `Table ${index + 1}`);
    region.tabIndex = 0;
    const columns = Array.from(table.rows).reduce(
      (max, row) =>
        Math.max(
          max,
          Array.from(row.cells).reduce((sum, cell) => sum + cell.colSpan, 0),
        ),
      1,
    );
    region.style.setProperty('--table-min-width', `${columns * 7}rem`);
    // A long description must not squeeze short headers/statuses into letters.
    // Skip spanning tables: physical cell indices are not logical column indices.
    const rows = Array.from(table.rows);
    if (
      rows.every((row) =>
        Array.from(row.cells).every((cell) => cell.colSpan === 1 && cell.rowSpan === 1),
      )
    ) {
      for (let col = 0; col < columns; col++) {
        const cells = rows.map((row) => row.cells[col]).filter(Boolean);
        if (
          cells.every(
            (cell) =>
              Array.from(cell.textContent.trim()).length <= 20 &&
              !cell.querySelector('br, pre, table, img'),
          )
        ) {
          cells.forEach((cell) => {
            cell.setAttribute('data-export-compact', '');
          });
        }
      }
    }
    table.querySelectorAll('thead th').forEach((cell) => {
      if (!cell.hasAttribute('scope')) cell.setAttribute('scope', 'col');
    });
    table.before(region);
    region.append(table);
  });

  const { fontCss } = await import('./exportFonts');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(pageTitle)}</title>
<style>${fontCss}\n${DOCUMENT_STYLES}</style>
</head>
<body>
<main class="md-body"${maxWidth ? ` style="--document-max-width: ${escapeHtml(maxWidth)}"` : ''}>${content.innerHTML}</main>
</body>
</html>`;
}

export async function buildPdfDefinition({ html, title, font = 'GoogleSans', widthScale = 1 }) {
  const contentWidth = PDF_CONTENT_WIDTH * widthScale;
  const { fontVfs, fontFamily } = await import('./exportFonts');
  pdfMake.addVirtualFileSystem(fontVfs);
  pdfMake.addFonts({ GoogleSans: fontFamily });
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  for (const diagram of parsed.querySelectorAll('.mdiagram svg')) {
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(diagram))}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
    diagram.replaceWith(
      Object.assign(document.createElement('img'), {
        src: canvas.toDataURL('image/png'),
        alt: 'Mermaid diagram',
      }),
    );
  }
  parsed.querySelectorAll('img').forEach((image) => {
    if (!image.src.startsWith('data:')) {
      image.replaceWith(document.createTextNode(image.alt || ''));
    }
  });

  // Scroll regions are an HTML affordance, not PDF content containers.
  parsed.querySelectorAll('.export-table').forEach((region) => {
    region.replaceWith(...region.childNodes);
  });
  parsed.querySelectorAll('table').forEach((table) => {
    let headerRows = table.tHead?.rows.length || 0;
    if (!headerRows) {
      for (const row of table.rows) {
        if (!row.cells.length || !Array.from(row.cells).every((cell) => cell.tagName === 'TH'))
          break;
        headerRows++;
      }
    }
    table.dataset.pdfmake = JSON.stringify({ headerRows });
    // GFM emits align attributes; the PDF converter reads CSS text-align only.
    table.querySelectorAll('th[align], td[align]').forEach((cell) => {
      const alignment = cell.getAttribute('align');
      if (['left', 'center', 'right'].includes(alignment) && !cell.style.textAlign) {
        cell.style.textAlign = alignment;
      }
    });
  });
  const headings = parsed.querySelectorAll('h1, h2, h3, h4, h5, h6');
  const converted = htmlToPdfmake(parsed.body.innerHTML, { window });
  const content = Array.isArray(converted) ? converted : [converted];
  if (parsed.querySelector('table')) await measureAndLayoutPdfTables(content, font, contentWidth);
  content.forEach((node) => {
    if (/^H[1-6]$/.test(node.nodeName)) node.tocItem = true;
  });
  const pdfContent = [
    { text: title, style: 'title' },
    ...(headings.length > 1 ? [{ toc: { title: { text: 'Contents', style: 'tocTitle' } } }] : []),
    ...content,
  ];
  return {
    info: { title },
    pageSize: widthScale === 1 ? 'A4' : { ...A4_SIZE, width: contentWidth + PDF_PAGE_MARGIN * 2 },
    pageMargins: PDF_PAGE_MARGIN,
    content: pdfContent,
    defaultStyle: { font },
    styles: {
      title: {
        fontSize: 22,
        bold: true,
        color: '#24292f',
        margin: [0, 0, 0, 14],
      },
      tocTitle: { fontSize: 15, bold: true, margin: [0, 0, 0, 8] },
      'html-h1': { fontSize: 18, bold: true },
      'html-h2': { fontSize: 15, bold: true },
    },
    footer: (currentPage, pageCount) => ({
      text: `${currentPage} / ${pageCount}`,
      alignment: 'center',
      fontSize: 9,
      margin: [0, 12, 0, 0],
    }),
  };
}

export async function downloadPdf({ html, title, widthScale }) {
  const definition = await buildPdfDefinition({ html, title, widthScale });
  const filename = `${
    String(title || 'Untitled document')
      .replace(/[\\/:*?"<>|]/g, '-')
      .trim() || 'Untitled document'
  }.pdf`;

  return pdfMake.createPdf(definition).download(filename);
}
