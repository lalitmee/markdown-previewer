import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { DEFAULT_FRONTMATTER_STYLE, extractFrontMatter, frontMatterToHtml } from './frontmatter';
import { DEFAULT_PLAN_STYLE, parsePlan, planToHtml } from './plan';
import { escapeHtml } from './search';

let initializedMermaidConfig = null;

function addHeadingIds(html) {
  const container = document.createElement('div');
  container.innerHTML = html;
  const used = new Set();
  container.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((heading) => {
    const base = (heading.textContent || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_\- ]/gu, '')
      .replace(/ /g, '-');
    let id = heading.id || base;
    if (!id) return;
    let suffix = 0;
    while (used.has(id)) id = `${base}-${++suffix}`;
    heading.id = id;
    used.add(id);
  });
  return container.innerHTML;
}

const DIAGRAM_TYPES = [
  'flowchart',
  'graph',
  'sequenceDiagram',
  'classDiagram',
  'classDiagram-v2',
  'stateDiagram-v2',
  'stateDiagram',
  'erDiagram',
  'gantt',
  'journey',
  'pie',
  'requirementDiagram',
  'gitGraph',
  'mindmap',
  'timeline',
  'quadrantChart',
  'C4Context',
  'C4Container',
  'C4Component',
  'C4Deployment',
  'C4Dynamic',
  'sankey-beta',
  'xychart-beta',
  'block-beta',
  'architecture-beta',
  'packet-beta',
  'kanban',
];
const DIAGRAM_TYPE_RE = new RegExp(`^(${DIAGRAM_TYPES.join('|')})\\s`, 'i');
const DIAGRAM_LINE_RE = /-->|==>|\.->|--x|--o|o--|~~~|->>|:::|\["|\[\{|\[\(|^\s*\w+\s*[[({]/;

const MARKDOWN_BLOCK_RE =
  /^(?:#{1,6}(?:\s|$)|```|~~~|>|[-*+]\s|\d+[.)]\s|\||(?:-{3,}|\*{3,}|_{3,})$)/;

export function extractMermaidFences(src) {
  const diagrams = [];
  let text = String(src).replace(/```mermaid[ \t]*\r?\n([\s\S]*?)```/g, (m, code) => {
    diagrams.push(code.trim());
    return '\n\n@@MERMAID_' + (diagrams.length - 1) + '@@\n\n';
  });

  // Bare, unfenced diagrams: a line starting with a diagram type, followed by
  // node/edge syntax. Expands across blank lines while the next content still
  // looks like diagram syntax; stops before plain prose.
  const lines = text.split('\n');
  const out = [];
  let inFence = false;
  for (let i = 0; i < lines.length; ) {
    const trimmed = lines[i].trim();
    const isFence = /^(```+|~~~+)/.test(trimmed);
    if (isFence) {
      if (!inFence && /^(```+|~~~+)\s*$/.test(trimmed)) {
        // Unlabeled code fence — may hold a bare diagram that was copied out
        // of another tool. If its first line is a diagram type, treat the
        // whole fence as one diagram.
        let j = i + 1;
        const inner = [];
        let first = null;
        while (j < lines.length && !/^(```+|~~~+)/.test(lines[j].trim())) {
          const t = lines[j].trim();
          if (t && first === null) first = t;
          inner.push(lines[j]);
          j++;
        }
        if (
          j < lines.length &&
          first &&
          DIAGRAM_TYPE_RE.test(first) &&
          first.split(/\s+/).length >= 2
        ) {
          diagrams.push(inner.join('\n').trim());
          out.push('\n\n@@MERMAID_' + (diagrams.length - 1) + '@@\n\n');
          i = j + 1;
          continue;
        }
      }
      inFence = !inFence;
      out.push(lines[i]);
      i++;
      continue;
    }
    if (!inFence && DIAGRAM_TYPE_RE.test(trimmed) && trimmed.split(/\s+/).length >= 2) {
      const blockLines = [lines[i]];
      let j = i + 1;
      let diagramLine = false;
      while (j < lines.length) {
        const t = lines[j].trim();
        if (!t) {
          let k = j;
          while (k < lines.length && !lines[k].trim()) k++;
          if (k >= lines.length) break;
          if (!DIAGRAM_LINE_RE.test(lines[k].trim())) break;
          diagramLine = true;
          while (j <= k) {
            blockLines.push(lines[j]);
            j++;
          }
          continue;
        }
        if (MARKDOWN_BLOCK_RE.test(t)) break;
        if (DIAGRAM_LINE_RE.test(t)) diagramLine = true;
        blockLines.push(lines[j]);
        j++;
      }
      if (blockLines.length > 1 && diagramLine) {
        diagrams.push(blockLines.join('\n').trim());
        out.push('\n\n@@MERMAID_' + (diagrams.length - 1) + '@@\n\n');
        i = j;
        continue;
      }
    }
    out.push(lines[i]);
    i++;
  }
  text = out.join('\n');

  return { text, diagrams };
}

export function extractMath(src) {
  const expressions = [];
  // Split around fenced code blocks and inline code spans so `$` inside code is untouched.
  const segments = String(src).split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)/g);
  const processed = segments.map((seg, idx) => {
    if (idx % 2 === 1) return seg;
    // Display math: $$ ... $$
    let out = seg.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr) => {
      const trimmed = expr.trim();
      if (!trimmed) return _m;
      const i = expressions.length;
      expressions.push({ expr: trimmed, displayMode: true });
      return `\n\n@@MATH_${i}@@\n\n`;
    });
    // Inline math: $...$ (no leading/trailing whitespace, no newline, not escaped)
    out = out.replace(/(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (_m, expr) => {
      const i = expressions.length;
      expressions.push({ expr: expr.trim(), displayMode: false });
      return `@@MATH_${i}@@`;
    });
    return out;
  });
  return { text: processed.join(''), expressions };
}

async function renderMathExpressions(html, expressions) {
  if (!expressions.length) return html;
  const katexMod = await import('katex');
  const katex = katexMod.default || katexMod;
  let out = html;
  for (let i = 0; i < expressions.length; i++) {
    const { expr, displayMode } = expressions[i];
    const key = `@@MATH_${i}@@`;
    let rendered;
    try {
      const katexHtml = katex.renderToString(expr, { displayMode, throwOnError: false });
      rendered = displayMode ? `<div class="md-math-block">${katexHtml}</div>` : katexHtml;
    } catch (_) {
      rendered = `<code>${escapeHtml(expr)}</code>`;
    }
    out = out.split(key).join(rendered);
  }
  return out;
}

/**
 * Render markdown with GFM, sanitize against XSS, render mermaid diagrams
 * (lazy-loaded) and highlight code blocks. Returns an HTML string.
 */
export async function renderMarkdown(text, theme = 'light', options = {}) {
  const plan = parsePlan(text);
  if (plan) {
    let html = DOMPurify.sanitize(planToHtml(plan, options.planStyle ?? DEFAULT_PLAN_STYLE), {
      USE_PROFILES: { html: true, svg: true, svgFilters: false },
      ADD_ATTR: ['style', 'aria-label', 'aria-hidden'],
    });
    if (plan.rest) {
      const { text: restNoMermaid, diagrams } = extractMermaidFences(plan.rest);
      const { text: restBody, expressions } = extractMath(restNoMermaid);
      let restHtml = DOMPurify.sanitize(marked.parse(restBody, { gfm: true }));
      restHtml = await renderMermaidDiagrams(restHtml, diagrams, theme, options);
      restHtml = await renderMathExpressions(restHtml, expressions);
      restHtml = await highlightCode(restHtml);
      html += restHtml;
    }
    return addHeadingIds(html);
  }
  const frontMatter = extractFrontMatter(text);
  const frontMatterHtml = frontMatter
    ? DOMPurify.sanitize(
        frontMatterToHtml(frontMatter, options.frontMatterStyle ?? DEFAULT_FRONTMATTER_STYLE),
        {
          USE_PROFILES: { html: true, svg: true, svgFilters: false },
          ADD_ATTR: ['target', 'rel', 'hidden', 'aria-expanded', 'aria-pressed', 'aria-label'],
        },
      )
    : '';
  const sourceBody = frontMatter ? frontMatter.body : text;
  const { text: noMermaid, diagrams } = extractMermaidFences(sourceBody);
  const { text: body, expressions } = extractMath(noMermaid);
  const raw = marked.parse(body, { gfm: true });
  let html = frontMatterHtml + DOMPurify.sanitize(raw);

  html = await renderMermaidDiagrams(html, diagrams, theme, options);
  html = await renderMathExpressions(html, expressions);
  html = await highlightCode(html);
  return addHeadingIds(html);
}

async function renderMermaidDiagrams(html, diagrams, theme, options) {
  if (!diagrams.length) return html;
  const mermaid = loadMermaid(theme, options);
  const replacements = {};
  for (let i = 0; i < diagrams.length; i++) {
    const key = '@@MERMAID_' + i + '@@';
    try {
      const mermaidLib = await mermaid;
      const r = await mermaidLib.render('mdpv-m-' + i + '-' + theme, diagrams[i]);
      const svg = r?.svg;
      if (svg) {
        replacements[key] = '<div class="mdiagram">' + svg + '</div>';
        continue;
      }
    } catch (_) {
      // Keep the document readable if loading or rendering the diagram fails.
    }
    replacements[key] =
      `<pre class="mermaid-error">Diagram failed to render:\n${escapeHtml(diagrams[i])}</pre>`;
  }
  let out = html;
  for (const [k, v] of Object.entries(replacements)) {
    out = out.split(k).join(v);
  }
  return out;
}

async function loadMermaid(theme, options) {
  const mermaidLib = (await import('mermaid')).default;
  const isDark = theme === 'dark';
  const config = {
    startOnLoad: false,
    theme: isDark ? 'dark' : 'default',
    flowchart: {
      nodeSpacing: 70,
      rankSpacing: 65,
      padding: 14,
    },
    state: {
      nodeSpacing: 75,
      rankSpacing: 65,
      padding: 14,
    },
  };
  const sharedCss = [
    '.edgeLabel foreignObject { overflow: visible; }',
    '.edgeLabel .labelBkg, .edgeLabel span.edgeLabel { padding: 2px 8px !important; border-radius: 4px; }',
  ];
  if (isDark) {
    config.themeVariables = {
      darkMode: true,
      background: '#202124',
      primaryColor: '#2d333b',
      primaryTextColor: '#e8eaed',
      primaryBorderColor: '#8ab4f8',
      lineColor: '#9aa0a6',
      secondaryColor: '#303134',
      tertiaryColor: '#292a2d',
      textColor: '#e8eaed',
      mainBkg: '#2d333b',
      nodeBorder: '#8ab4f8',
      actorBkg: '#2d333b',
      actorBorder: '#8ab4f8',
      actorTextColor: '#e8eaed',
      actorLineColor: '#9aa0a6',
      signalColor: '#e8eaed',
      signalTextColor: '#e8eaed',
      labelBoxBkgColor: '#292a2d',
      labelBoxBorderColor: '#5f6368',
      labelTextColor: '#e8eaed',
      edgeLabelBackground: '#292a2d',
      attributeBackgroundColorOdd: '#292a2d',
      attributeBackgroundColorEven: '#303134',
      // Mindmap, timeline, and categorical diagram palette (high-contrast dark mode)
      cScale0: '#2d4a6e',
      cScale1: '#2f5a4f',
      cScale2: '#5c3b6b',
      cScale3: '#6e4b2a',
      cScale4: '#6b3348',
      cScale5: '#2d5866',
      cScale6: '#4f542d',
      cScale7: '#3c486b',
      cScaleLabel0: '#f1f3f4',
      cScaleLabel1: '#f1f3f4',
      cScaleLabel2: '#f1f3f4',
      cScaleLabel3: '#f1f3f4',
      cScaleLabel4: '#f1f3f4',
      cScaleLabel5: '#f1f3f4',
      cScaleLabel6: '#f1f3f4',
      cScaleLabel7: '#f1f3f4',
      cScalePeer0: '#8ab4f8',
      cScalePeer1: '#81c995',
      cScalePeer2: '#c58af9',
      cScalePeer3: '#fdd663',
      cScalePeer4: '#f28b82',
      cScalePeer5: '#78d9ec',
      cScalePeer6: '#d7e36f',
      cScalePeer7: '#a8c7fa',
    };
    config.themeCSS = [
      ...sharedCss,
      '.lineWrapper line, .timeline-node line { stroke: #9aa0a6 !important; }',
      '.section-root text, .mindmap-node text, .timeline-node text { fill: #f1f3f4 !important; }',
    ].join('\n');
  } else {
    config.themeCSS = sharedCss.join('\n');
  }
  if (options.htmlLabels !== undefined) config.htmlLabels = options.htmlLabels;
  const configKey = JSON.stringify(config);
  if (initializedMermaidConfig !== configKey) {
    mermaidLib.initialize(config);
    initializedMermaidConfig = configKey;
  }
  return mermaidLib;
}

async function highlightCode(html) {
  const container = document.createElement('div');
  container.innerHTML = html;
  const codes = container.querySelectorAll('pre code');
  if (!codes.length) return html;
  const hljsMod = await import('highlight.js');
  const hljs = hljsMod.default || hljsMod;
  codes.forEach((el) => {
    const langMatch = (el.className || '').match(/(?:^|\s)language-([^\s]+)/);
    const langGuess = langMatch ? langMatch[1].toLowerCase() : '';
    try {
      const lang = langGuess && hljs.getLanguage(langGuess);
      if (lang) {
        el.innerHTML = hljs.highlight(el.textContent, {
          language: langGuess,
        }).value;
        el.parentElement?.setAttribute('data-lang', langGuess);
      } else {
        const auto = hljs.highlightAuto(el.textContent);
        el.innerHTML = auto.value;
        if (auto.language) el.parentElement?.setAttribute('data-lang', auto.language);
      }
      el.classList.add('hljs');
    } catch (_) {
      // leave block as-is
    }
  });
  return container.innerHTML;
}
