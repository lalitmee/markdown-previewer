import htmlToPdfmake from 'html-to-pdfmake';
import pdfMake from 'pdfmake/build/pdfmake.js';
import { DEFAULT_FRONTMATTER_STYLE } from './frontmatter';
import { inlineImages } from './fs-access';
import { renderMarkdown } from './markdown';
import { DEFAULT_PLAN_STYLE } from './plan';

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
  .mp-fm { margin: 0 0 1.5rem; font-size: 13px; line-height: 1.5; color: #24292f; }
  .mp-fm--properties, .mp-fm--card, .mp-fm--raw { border: 1px solid #d0d7de; border-radius: 8px; background: #fff; overflow: hidden; }
  .mp-fm-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: #f6f8fa; border-bottom: 1px solid #d0d7de; font-size: 12px; font-weight: 600; color: #57606a; }
  .mp-fm-bar-left, .mp-fm-bar-right { display: flex; align-items: center; gap: 8px; }
  .mp-fm-count, .mp-fm-format { font-size: 11px; font-weight: 500; padding: 1px 7px; border-radius: 999px; border: 1px solid #d0d7de; background: #fff; color: #57606a; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
  .mp-fm-row { display: grid; grid-template-columns: minmax(110px, 160px) 1fr; gap: 12px; align-items: start; padding: 7px 12px; border-bottom: 1px solid #eaeef2; }
  .mp-fm-row:last-child { border-bottom: none; }
  .mp-fm-key, .mp-fm-field-key { display: inline-flex; align-items: center; gap: 6px; color: #57606a; font-weight: 500; }
  .mp-fm-icon { width: 14px; height: 14px; flex-shrink: 0; opacity: 0.75; }
  .mp-fm-pills { display: flex; flex-wrap: wrap; gap: 5px; }
  .mp-fm-pill { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 999px; font-size: 12px; border: 1px solid #d0d7de; background: #f6f8fa; color: #24292f; }
  .mp-fm-dot { width: 6px; height: 6px; border-radius: 999px; background: currentColor; }
  .mp-fm-status--positive { border-color: #1a7f3744; background: #dafbe1; color: #1a7f37; }
  .mp-fm-status--warning { border-color: #9a670044; background: #fff8c5; color: #9a6700; }
  .mp-fm-status--danger { border-color: #cf222e44; background: #ffebe9; color: #cf222e; }
  .mp-fm-mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 12px; }
  .mp-fm-code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 12px; padding: 1px 6px; border-radius: 4px; border: 1px solid #d0d7de; background: #f6f8fa; }
  .mp-fm-empty, .mp-fm-muted { color: #57606a; }
  .mp-fm-subobj { display: flex; flex-direction: column; gap: 3px; }
  .mp-fm-subrow { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; }
  .mp-fm-subkey { color: #57606a; font-weight: 500; }
  .mp-fm-nested-list { margin: 0; padding-left: 1.1rem; }
  .mp-fm--card .mp-fm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px 16px; padding: 12px; }
  .mp-fm-field { display: flex; flex-direction: column; gap: 4px; }
  .mp-fm--banner { border: 1px solid #d0d7de; border-radius: 8px; background: #f6f8fa; padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; }
  .mp-fm-banner-top, .mp-fm-banner-bottom { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
  .mp-fm-banner-bottom { padding-top: 8px; border-top: 1px solid #d0d7de; }
  .mp-fm-banner-item, .mp-fm-banner-group { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .mp-fm-sep { color: #afb8c1; }
  .mp-fm-raw { margin: 0; border-radius: 0; font-size: 12px; }
  .mp-fm--table .mp-fm-table-wrap { border: 1px solid #d0d7de; border-radius: 8px; overflow-x: auto; }
  .mp-fm-table { margin: 0; font-size: 13px; }
  .mp-fm-table th, .mp-fm-table td { border-right: 1px solid #d0d7de; }
  .mp-fm-table th:last-child, .mp-fm-table td:last-child { border-right: none; }
  .plan { margin: 0 0 1.5rem; }
  .plan-overview { color: #57606a; margin-top: -4px; }
  .plan-progress { margin: 12px 0 16px; }
  .plan-progress-head { display: flex; justify-content: space-between; font-size: 12px; color: #57606a; margin-bottom: 5px; }
  .plan-progress-track { height: 6px; border-radius: 999px; background: #eaeef2; overflow: hidden; }
  .plan-progress-fill { height: 100%; border-radius: 999px; background: #1a7f37; }
  .plan-todos { list-style: none; padding: 0; margin: 12px 0; display: flex; flex-direction: column; gap: 8px; }
  .plan-todo { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border: 1px solid #d0d7de; border-radius: 8px; background: #f6f8fa; }
  .plan-todos--compact { gap: 4px; }
  .plan-todos--compact .plan-todo { padding: 5px 10px; border-radius: 6px; font-size: 13px; }
  .plan-check-svg { width: 16px; height: 16px; flex-shrink: 0; }
  .plan-content { flex: 1; min-width: 0; }
  .plan-id { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11px; padding: 1px 6px; border-radius: 4px; background: #fff; border: 1px solid #d0d7de; color: #57606a; }
  .plan-status { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; padding: 2px 8px; border-radius: 999px; border: 1px solid #d0d7de; color: #57606a; white-space: nowrap; }
  .plan-todo.done .plan-content, .plan-table-row.done .plan-table-content { color: #57606a; text-decoration: line-through; }
  .plan-todo.done .plan-status, .plan-table-row.done .plan-status { color: #1a7f37; border-color: #1a7f3766; background: #dafbe1; }
  .plan-todo.doing .plan-status, .plan-table-row.doing .plan-status { color: #0969da; border-color: #0969da66; background: #ddf4ff; }
  .plan-todo.cancelled .plan-content, .plan-table-row.cancelled .plan-table-content { color: #57606a; text-decoration: line-through; opacity: 0.75; }
  .plan-todo.cancelled .plan-status, .plan-table-row.cancelled .plan-status { color: #cf222e; border-color: #cf222e66; background: #ffebe9; }
  .plan-board { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin: 12px 0; }
  .plan-col { border: 1px solid #d0d7de; border-radius: 8px; background: #f6f8fa; padding: 10px; }
  .plan-col-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; color: #57606a; padding-bottom: 8px; margin-bottom: 8px; border-bottom: 1px solid #d0d7de; }
  .plan-col-count { font-size: 11px; padding: 0 6px; border-radius: 999px; border: 1px solid #d0d7de; background: #fff; }
  .plan-col-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; }
  .plan-card { padding: 8px 10px; border-radius: 6px; border: 1px solid #d0d7de; background: #fff; display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
  .plan-card.done .plan-card-content { color: #57606a; text-decoration: line-through; }
  .plan-col-empty { margin: 4px 0; font-size: 12px; color: #57606a; }
  .plan-groups { display: flex; flex-direction: column; gap: 12px; margin: 12px 0; }
  .plan-group-head { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 600; color: #57606a; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 6px; }
  .plan-table-wrap { border: 1px solid #d0d7de; border-radius: 8px; overflow-x: auto; }
  .plan-table { margin: 0; font-size: 13px; }
  @media (max-width: 600px) { body { padding: 1rem; } .mp-fm-row { grid-template-columns: 1fr; gap: 4px; } }
  @media print {
    @page { margin: 16mm; }
    body { padding: 0; }
    .md-body { max-width: none; }
    .export-table { overflow: visible; }
    .mp-fm { break-inside: avoid; }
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
  frontMatterStyle = DEFAULT_FRONTMATTER_STYLE,
  planStyle = DEFAULT_PLAN_STYLE,
  folderHandle,
  activePath = '',
  title = '',
  mermaidHtmlLabels,
  maxWidth,
}) {
  const renderOptions = { frontMatterStyle, planStyle };
  if (mermaidHtmlLabels !== undefined) renderOptions.htmlLabels = mermaidHtmlLabels;
  const rendered = await renderMarkdown(text, theme, renderOptions);
  const inlined = await inlineImages(rendered, folderHandle, activePath);
  const content = document.createElement('div');
  content.innerHTML = inlined;
  const heading = content.querySelector('h1')?.textContent.trim();
  const pageTitle = heading || title || 'Untitled document';

  // Replace Material Symbols ligature spans with inline SVGs for offline HTML exports.
  const planCheckSvgs = {
    done: '<svg class="plan-check-svg" viewBox="0 0 16 16" fill="none" stroke="#1a7f37" stroke-width="1.6" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="2.5"/><path d="M5 8.2l2 2 4-4.2"/></svg>',
    doing:
      '<svg class="plan-check-svg" viewBox="0 0 16 16" fill="none" stroke="#0969da" stroke-width="1.6" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="2.5"/><path d="M5 8h6"/></svg>',
    cancelled:
      '<svg class="plan-check-svg" viewBox="0 0 16 16" fill="none" stroke="#cf222e" stroke-width="1.6" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5"/></svg>',
    todo: '<svg class="plan-check-svg" viewBox="0 0 16 16" fill="none" stroke="#57606a" stroke-width="1.5" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="2.5"/></svg>',
  };
  content.querySelectorAll('.plan-check[data-plan-icon]').forEach((iconEl) => {
    const svgWrap = document.createElement('span');
    svgWrap.innerHTML = planCheckSvgs[iconEl.dataset.planIcon] || planCheckSvgs.todo;
    const svg = svgWrap.firstElementChild;
    if (svg) iconEl.replaceWith(svg);
  });

  // Convert interactive front matter header toggles into clean static headings for export.
  content.querySelectorAll('.mp-fm').forEach((section) => {
    section.removeAttribute('data-collapsed');
    section.removeAttribute('data-raw');
    const collapseBtn = section.querySelector('.mp-fm-collapse');
    if (collapseBtn) {
      const staticHeading = document.createElement('span');
      staticHeading.className = 'mp-fm-bar-left';
      collapseBtn.querySelectorAll('.mp-fm-bar-title, .mp-fm-count').forEach((node) => {
        staticHeading.append(node.cloneNode(true));
      });
      collapseBtn.replaceWith(staticHeading);
    }
    section.querySelectorAll('.mp-fm-static-title').forEach((node) => {
      node.remove();
    });
  });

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

function flattenFrontMatterValue(el, doc) {
  const clone = el.cloneNode(true);
  clone.querySelectorAll('svg, .mp-fm-dot').forEach((node) => {
    node.remove();
  });
  clone.querySelectorAll('.mp-fm-pills').forEach((pills) => {
    const span = doc.createElement('span');
    const items = Array.from(pills.children);
    items.forEach((child, idx) => {
      if (idx > 0) span.append(doc.createTextNode(', '));
      if (child.tagName === 'A') {
        span.append(child.cloneNode(true));
      } else {
        const code = doc.createElement('code');
        code.textContent = child.textContent.trim();
        span.append(code);
      }
    });
    pills.replaceWith(span);
  });
  return clone.innerHTML;
}

function prepareFrontMatterForPdf(doc) {
  doc.querySelectorAll('.mp-fm').forEach((section) => {
    const style = section.dataset.fmStyle || 'properties';
    const format = section.dataset.fmFormat || 'YAML';
    section.querySelectorAll('svg, .mp-fm-dot').forEach((node) => {
      node.remove();
    });

    if (style === 'table') {
      section.querySelectorAll('td').forEach((td) => {
        td.innerHTML = flattenFrontMatterValue(td, doc);
      });
      const table = section.querySelector('table');
      if (table) section.replaceWith(table);
      return;
    }

    if (style === 'properties') {
      const table = doc.createElement('table');
      const tbody = doc.createElement('tbody');
      section.querySelectorAll('.mp-fm-row').forEach((row) => {
        const tr = doc.createElement('tr');
        const th = doc.createElement('td');
        th.style.fontWeight = 'bold';
        th.style.color = '#57606a';
        th.textContent = row.querySelector('.mp-fm-key-label')?.textContent.trim() || '';
        const td = doc.createElement('td');
        const val = row.querySelector('.mp-fm-val');
        td.innerHTML = val ? flattenFrontMatterValue(val, doc) : '';
        tr.append(th, td);
        tbody.append(tr);
      });
      table.append(tbody);
      section.replaceWith(table);
      return;
    }

    if (style === 'card') {
      const wrap = doc.createElement('div');
      const heading = doc.createElement('p');
      heading.style.fontWeight = 'bold';
      heading.style.color = '#57606a';
      heading.textContent = `Document Metadata (${format})`;
      wrap.append(heading);
      const table = doc.createElement('table');
      const tbody = doc.createElement('tbody');
      const fields = Array.from(section.querySelectorAll('.mp-fm-field'));
      for (let i = 0; i < fields.length; i += 2) {
        const tr = doc.createElement('tr');
        for (const field of [fields[i], fields[i + 1]]) {
          const td = doc.createElement('td');
          if (field) {
            const k = field.querySelector('.mp-fm-field-key')?.textContent.trim() || '';
            const val = field.querySelector('.mp-fm-field-val');
            td.innerHTML = `<strong style="color:#57606a">${escapeHtml(k)}:</strong> ${val ? flattenFrontMatterValue(val, doc) : ''}`;
          }
          tr.append(td);
        }
        tbody.append(tr);
      }
      table.append(tbody);
      wrap.append(table);
      section.replaceWith(wrap);
      return;
    }

    if (style === 'banner') {
      const lines = [];
      const top = section.querySelector('.mp-fm-banner-top');
      if (top) {
        lines.push(
          Array.from(top.querySelectorAll('.mp-fm-banner-item'))
            .map((item) => item.textContent.trim())
            .filter(Boolean)
            .join('  •  '),
        );
      }
      const bottom = section.querySelector('.mp-fm-banner-bottom');
      if (bottom) {
        lines.push(
          Array.from(bottom.querySelectorAll('.mp-fm-banner-group'))
            .map((group) => {
              const label = group.querySelector('.mp-fm-muted')?.textContent.trim() || '';
              const values = Array.from(group.querySelectorAll('.mp-fm-pill'))
                .map((p) => p.textContent.trim())
                .join(', ');
              return values ? `${label} ${values}` : group.textContent.trim();
            })
            .filter(Boolean)
            .join('  |  '),
        );
      }
      const box = doc.createElement('blockquote');
      box.innerHTML = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
      section.replaceWith(box);
      return;
    }

    // raw style: keep the <pre> cleanly
    const pre = section.querySelector('pre');
    if (pre) section.replaceWith(pre);
  });
}

function preparePlanForPdf(doc) {
  doc.querySelectorAll('.plan').forEach((planEl) => {
    const style = planEl.dataset.planStyle || 'checklist';
    planEl.querySelectorAll('svg').forEach((node) => {
      node.remove();
    });
    const progress = planEl.querySelector('.plan-progress');
    if (progress) {
      const label = progress.querySelector('.plan-progress-label')?.textContent.trim() || '';
      const pct = progress.querySelector('.plan-progress-pct')?.textContent.trim() || '';
      const p = doc.createElement('p');
      p.style.color = '#57606a';
      p.style.fontSize = '11px';
      p.textContent = pct ? `${label} (${pct})` : label;
      progress.replaceWith(p);
    }

    if (style === 'table') {
      const wrap = planEl.querySelector('.plan-table-wrap');
      if (wrap) wrap.replaceWith(...wrap.childNodes);
      return;
    }

    if (style === 'board') {
      const board = planEl.querySelector('.plan-board');
      if (!board) return;
      const table = doc.createElement('table');
      const thead = doc.createElement('thead');
      const headRow = doc.createElement('tr');
      const tbody = doc.createElement('tbody');
      const bodyRow = doc.createElement('tr');
      board.querySelectorAll('.plan-col').forEach((col) => {
        const th = doc.createElement('th');
        th.textContent = `${col.querySelector('.plan-col-title')?.textContent.trim() || ''} (${col.querySelector('.plan-col-count')?.textContent.trim() || '0'})`;
        headRow.append(th);
        const td = doc.createElement('td');
        const cards = Array.from(col.querySelectorAll('.plan-card'));
        if (cards.length) {
          const ul = doc.createElement('ul');
          cards.forEach((card) => {
            const li = doc.createElement('li');
            li.textContent = card.querySelector('.plan-card-content')?.textContent.trim() || '';
            ul.append(li);
          });
          td.append(ul);
        } else {
          td.textContent = '—';
        }
        bodyRow.append(td);
      });
      thead.append(headRow);
      tbody.append(bodyRow);
      table.append(thead, tbody);
      board.replaceWith(table);
      return;
    }

    // checklist, compact, grouped: convert task items into clean readable list items with status prefix.
    planEl.querySelectorAll('.plan-todo').forEach((li) => {
      const status = li.querySelector('.plan-status')?.textContent.trim() || '';
      const content = li.querySelector('.plan-content')?.textContent.trim() || '';
      const id = li.querySelector('.plan-id')?.textContent.trim() || '';
      const marker = li.classList.contains('done')
        ? '[x]'
        : li.classList.contains('doing')
          ? '[-]'
          : li.classList.contains('cancelled')
            ? '[~]'
            : '[ ]';
      li.innerHTML = `<code>${marker}</code> ${escapeHtml(content)}${id ? ` <code>${escapeHtml(id)}</code>` : ''}${status ? ` <em>(${escapeHtml(status)})</em>` : ''}`;
    });
  });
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
  prepareFrontMatterForPdf(parsed);
  preparePlanForPdf(parsed);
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
