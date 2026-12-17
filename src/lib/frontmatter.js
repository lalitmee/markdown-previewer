import { load as parseYaml } from 'js-yaml';
import { parse as parseToml } from 'smol-toml';
import { escapeHtml } from './search';

export const DEFAULT_FRONTMATTER_STYLE = 'properties';

export const FRONTMATTER_PREVIEW_SAMPLE = [
  '---',
  'date: 2026-12-17',
  'status: Draft',
  'jira: PROJ-42',
  'tags: [design, markdown]',
  '---',
].join('\n');

export const FRONTMATTER_STYLES = [
  {
    key: 'properties',
    label: 'Properties',
    icon: 'list_alt',
    title: 'Properties list (Notion / Obsidian style)',
  },
  {
    key: 'table',
    label: 'Table',
    icon: 'table_chart',
    title: 'Horizontal table (GitHub style)',
  },
  {
    key: 'card',
    label: 'Card',
    icon: 'grid_view',
    title: 'Adaptive multi-column card',
  },
  {
    key: 'banner',
    label: 'Banner',
    icon: 'view_agenda',
    title: 'Compact editorial strip',
  },
  {
    key: 'raw',
    label: 'Raw',
    icon: 'code',
    title: 'Collapsible raw source',
  },
  {
    key: 'hidden',
    label: 'Hidden',
    icon: 'visibility_off',
    title: 'Hide front matter',
  },
];

const VALID_STYLE_KEYS = new Set(FRONTMATTER_STYLES.map((s) => s.key));

export function normalizeFrontMatterStyle(style) {
  return VALID_STYLE_KEYS.has(style) ? style : DEFAULT_FRONTMATTER_STYLE;
}

const ISO_DATE_RE =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const DATE_KEY_RE = /(?:^|[_-])(date|updated|created|modified|published|reviewed)(?:$|[_-])/i;
const STATUS_KEY_RE = /^(status|state|stage|phase)$/i;
const CODE_KEY_RE = /^(jira|ticket|issue|id|slug|version|ref|commit|pr|branch)$/i;
const TICKET_VAL_RE = /^[A-Z][A-Z0-9]+-\d+$/;
const URL_RE = /^https?:\/\/\S+$/i;

const POSITIVE_STATUS_RE =
  /^(approved|done|complete|completed|published|active|shipped|ready|stable|accepted)$/i;
const WARNING_STATUS_RE =
  /^(draft|wip|pending|review|in[ _-]?review|in[ _-]?progress|beta|experimental|rfc|proposed)$/i;
const DANGER_STATUS_RE =
  /^(deprecated|rejected|archived|blocked|cancelled|canceled|closed|obsolete)$/i;

const YAML_FENCE_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
const TOML_FENCE_RE = /^\+\+\+[ \t]*\r?\n([\s\S]*?)\r?\n\+\+\+[ \t]*(?:\r?\n|$)/;
const JSON_FENCE_RE = /^;;;[ \t]*\r?\n([\s\S]*?)\r?\n;;;[ \t]*(?:\r?\n|$)/;
const YAML_KEY_HINT_RE = /^[ \t]*[A-Za-z0-9_"'./-][^:\r\n]*:[ \t]*(?:\S|$)/m;

function isPlainObject(value) {
  return (
    value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)
  );
}

function formatDateValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const iso = value.toISOString();
    return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.replace(/\.000Z$/, 'Z');
  }
  return String(value);
}

function normalizeValue(value) {
  if (value instanceof Date) return formatDateValue(value);
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (isPlainObject(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = normalizeValue(v);
    }
    return out;
  }
  return value;
}

function extractLeadingJsonBlock(src) {
  if (!src.startsWith('{')) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        const endIdx = i + 1;
        const rest = src.slice(endIdx);
        // Must end at a newline or EOF to be a JSON front matter block.
        if (rest && !/^[ \t]*\r?\n/.test(rest)) return null;
        const rawBlock = src.slice(0, endIdx);
        const body = rest.replace(/^[ \t]*\r?\n/, '');
        return { raw: rawBlock, content: rawBlock, body };
      }
    }
  }
  return null;
}

function buildEntries(data) {
  return Object.entries(data).map(([key, rawValue]) => {
    const value = normalizeValue(rawValue);
    return { key, value, type: inferType(key, value) };
  });
}

function inferType(key, value) {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (isPlainObject(value)) return 'object';
  const str = String(value).trim();
  if (STATUS_KEY_RE.test(key) && str) return 'status';
  if (URL_RE.test(str)) return 'url';
  if (ISO_DATE_RE.test(str) || (DATE_KEY_RE.test(key) && str)) return 'date';
  if (CODE_KEY_RE.test(key) || TICKET_VAL_RE.test(str)) return 'code';
  return 'text';
}

/**
 * Extract and parse YAML (---), TOML (+++), or JSON (;;; or leading {...})
 * front matter from a markdown string.
 * Returns { format, raw, data, entries, error, body } or null.
 */
export function extractFrontMatter(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');

  const yamlMatch = YAML_FENCE_RE.exec(src);
  if (yamlMatch) {
    const raw = yamlMatch[0].trimEnd();
    const content = yamlMatch[1];
    const body = src.slice(yamlMatch[0].length);
    try {
      const parsed = parseYaml(content);
      if (isPlainObject(parsed) && Object.keys(parsed).length > 0) {
        return {
          format: 'YAML',
          raw,
          data: normalizeValue(parsed),
          entries: buildEntries(parsed),
          error: false,
          body,
        };
      }
      // Avoid swallowing a normal document starting with a thematic break `---`.
      return null;
    } catch (_) {
      if (!YAML_KEY_HINT_RE.test(content)) return null;
      return {
        format: 'YAML',
        raw,
        data: null,
        entries: [],
        error: true,
        body,
      };
    }
  }

  const tomlMatch = TOML_FENCE_RE.exec(src);
  if (tomlMatch) {
    const raw = tomlMatch[0].trimEnd();
    const content = tomlMatch[1];
    const body = src.slice(tomlMatch[0].length);
    try {
      const parsed = parseToml(content);
      if (isPlainObject(parsed) && Object.keys(parsed).length > 0) {
        return {
          format: 'TOML',
          raw,
          data: normalizeValue(parsed),
          entries: buildEntries(parsed),
          error: false,
          body,
        };
      }
      return null;
    } catch (_) {
      return {
        format: 'TOML',
        raw,
        data: null,
        entries: [],
        error: true,
        body,
      };
    }
  }

  const jsonMatch = JSON_FENCE_RE.exec(src);
  if (jsonMatch) {
    const raw = jsonMatch[0].trimEnd();
    const content = jsonMatch[1];
    const body = src.slice(jsonMatch[0].length);
    try {
      const parsed = JSON.parse(content);
      if (isPlainObject(parsed) && Object.keys(parsed).length > 0) {
        return {
          format: 'JSON',
          raw,
          data: normalizeValue(parsed),
          entries: buildEntries(parsed),
          error: false,
          body,
        };
      }
      return null;
    } catch (_) {
      return {
        format: 'JSON',
        raw,
        data: null,
        entries: [],
        error: true,
        body,
      };
    }
  }

  const jsonBlock = extractLeadingJsonBlock(src);
  if (jsonBlock) {
    try {
      const parsed = JSON.parse(jsonBlock.content);
      if (isPlainObject(parsed) && Object.keys(parsed).length > 0) {
        return {
          format: 'JSON',
          raw: jsonBlock.raw,
          data: normalizeValue(parsed),
          entries: buildEntries(parsed),
          error: false,
          body: jsonBlock.body,
        };
      }
    } catch (_) {
      // Not valid JSON front matter — leave as plain markdown.
    }
  }

  return null;
}

const ICONS = {
  chevron:
    '<svg class="mp-fm-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 6.25L8 9.75l3.5-3.5"/></svg>',
  date: '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="2"/><path d="M5 1.5v3M11 1.5v3M2 6.5h12"/></svg>',
  status:
    '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>',
  array:
    '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2.5 5.5L8 2l5.5 3.5L8 9 2.5 5.5z"/><path d="M2.5 9.5L8 13l5.5-3.5"/></svg>',
  boolean:
    '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2" y="4.5" width="12" height="7" rx="3.5"/><circle cx="10.5" cy="8" r="2" fill="currentColor"/></svg>',
  number:
    '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6 2.5l-1.5 11M11.5 2.5L10 13.5M2.5 6h11M2 10h11"/></svg>',
  url: '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6.5 9.5l3-3M5 7L3.5 8.5a2.12 2.12 0 003 3L8 10M11 9l1.5-1.5a2.12 2.12 0 00-3-3L8 6"/></svg>',
  object:
    '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5.5 3C4 3 4 4.5 4 5.5S3 8 2 8c1 0 2 1 2 2.5S4 13 5.5 13M10.5 3C12 3 12 4.5 12 5.5S13 8 14 8c-1 0-2 1-2 2.5S12 13 10.5 13"/></svg>',
  code: '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5"/></svg>',
  null: '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 8h10"/></svg>',
  text: '<svg class="mp-fm-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 4h10M3 8h10M3 12h6"/></svg>',
};

function statusTone(value) {
  const str = String(value).trim();
  if (POSITIVE_STATUS_RE.test(str)) return 'positive';
  if (WARNING_STATUS_RE.test(str)) return 'warning';
  if (DANGER_STATUS_RE.test(str)) return 'danger';
  return 'neutral';
}

function renderScalarValue(value, type) {
  if (value === null || value === undefined || value === '') {
    return '<span class="mp-fm-empty">—</span>';
  }
  if (type === 'status') {
    const tone = statusTone(value);
    return `<span class="mp-fm-pill mp-fm-status mp-fm-status--${tone}"><span class="mp-fm-dot" aria-hidden="true"></span>${escapeHtml(String(value))}</span>`;
  }
  if (type === 'boolean') {
    const tone = value ? 'positive' : 'neutral';
    return `<span class="mp-fm-pill mp-fm-mono mp-fm-status--${tone}">${value ? 'true' : 'false'}</span>`;
  }
  if (type === 'url') {
    const safeUrl = escapeHtml(String(value).trim());
    return `<a class="mp-fm-link" href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeUrl}</a>`;
  }
  if (type === 'code') {
    return `<code class="mp-fm-code">${escapeHtml(String(value))}</code>`;
  }
  if (type === 'date' || type === 'number') {
    return `<span class="mp-fm-mono">${escapeHtml(String(value))}</span>`;
  }
  return `<span class="mp-fm-text">${escapeHtml(String(value))}</span>`;
}

function renderValue(entry, depth = 0) {
  const { value, type } = entry;
  if (type === 'array') {
    if (value.length === 0) return '<span class="mp-fm-empty">[]</span>';
    const hasNested = value.some((item) => isPlainObject(item) || Array.isArray(item));
    if (hasNested) {
      const items = value
        .map((item) => {
          if (isPlainObject(item)) {
            return `<li class="mp-fm-nested-item">${renderObject(item, depth + 1)}</li>`;
          }
          return `<li class="mp-fm-nested-item">${renderValue({ key: '', value: item, type: inferType('', item) }, depth + 1)}</li>`;
        })
        .join('');
      return `<ul class="mp-fm-nested-list">${items}</ul>`;
    }
    const chips = value
      .map((item) => {
        const itemType = inferType('', item);
        if (itemType === 'url') {
          const safeUrl = escapeHtml(String(item).trim());
          return `<a class="mp-fm-pill mp-fm-link" href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeUrl}</a>`;
        }
        return `<span class="mp-fm-pill">${escapeHtml(String(item))}</span>`;
      })
      .join('');
    return `<div class="mp-fm-pills">${chips}</div>`;
  }
  if (type === 'object') {
    return renderObject(value, depth + 1);
  }
  return renderScalarValue(value, type);
}

function renderObject(obj, depth = 1) {
  const pairs = Object.entries(obj);
  if (pairs.length === 0) return '<span class="mp-fm-empty">{}</span>';
  if (depth > 4) {
    return `<code class="mp-fm-code">${escapeHtml(JSON.stringify(obj))}</code>`;
  }
  const rows = pairs
    .map(([k, v]) => {
      const childEntry = { key: k, value: v, type: inferType(k, v) };
      return `<div class="mp-fm-subrow"><span class="mp-fm-subkey">${escapeHtml(k)}:</span><span class="mp-fm-subval">${renderValue(childEntry, depth)}</span></div>`;
    })
    .join('');
  return `<div class="mp-fm-subobj">${rows}</div>`;
}

function renderRawBlock(parsed, { hidden = false, exportIgnore = false } = {}) {
  const attrs = [
    'class="mp-fm-raw"',
    hidden ? 'hidden' : '',
    exportIgnore ? 'data-export-ignore="true"' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const lang = parsed.format ? `language-${parsed.format.toLowerCase()}` : '';
  return `<pre ${attrs}><code${lang ? ` class="${lang}"` : ''}>${escapeHtml(parsed.raw)}</code></pre>`;
}

function renderPropertiesStyle(parsed) {
  const rows = parsed.entries
    .map(
      (entry) =>
        `<div class="mp-fm-row">` +
        `<div class="mp-fm-key">${ICONS[entry.type] || ICONS.text}<span class="mp-fm-key-label">${escapeHtml(entry.key)}</span></div>` +
        `<div class="mp-fm-val">${renderValue(entry)}</div>` +
        `</div>`,
    )
    .join('');

  return (
    `<section class="mp-fm mp-fm--properties" data-fm-style="properties" data-fm-format="${escapeHtml(parsed.format)}" aria-label="Document properties">` +
    `<div class="mp-fm-bar" data-fm-bar="true">` +
    `<div class="mp-fm-bar-left">` +
    `<button type="button" class="mp-fm-collapse" data-fm-toggle="collapse" aria-expanded="true">` +
    ICONS.chevron +
    `<span class="mp-fm-bar-title">Properties</span>` +
    `<span class="mp-fm-count">${parsed.entries.length}</span>` +
    `</button>` +
    `<span class="mp-fm-static-title" hidden>Properties</span>` +
    `</div>` +
    `<div class="mp-fm-bar-right">` +
    `<span class="mp-fm-format">${escapeHtml(parsed.format)}</span>` +
    `<button type="button" class="mp-fm-raw-btn" data-fm-toggle="raw" aria-pressed="false">${ICONS.code}<span class="mp-fm-raw-label">Raw ${escapeHtml(parsed.format)}</span></button>` +
    `</div>` +
    `</div>` +
    `<div class="mp-fm-body">` +
    `<div class="mp-fm-formatted"><div class="mp-fm-rows">${rows}</div></div>` +
    renderRawBlock(parsed, { hidden: true, exportIgnore: true }) +
    `</div>` +
    `</section>`
  );
}

function renderTableStyle(parsed) {
  const headers = parsed.entries
    .map((entry) => `<th scope="col">${escapeHtml(entry.key)}</th>`)
    .join('');
  const cells = parsed.entries.map((entry) => `<td>${renderValue(entry)}</td>`).join('');
  return (
    `<section class="mp-fm mp-fm--table" data-fm-style="table" data-fm-format="${escapeHtml(parsed.format)}" aria-label="Document metadata">` +
    `<div class="mp-fm-table-wrap">` +
    `<table class="mp-fm-table"><thead><tr>${headers}</tr></thead><tbody><tr>${cells}</tr></tbody></table>` +
    `</div>` +
    `</section>`
  );
}

function renderCardStyle(parsed) {
  const fields = parsed.entries
    .map(
      (entry) =>
        `<div class="mp-fm-field">` +
        `<div class="mp-fm-field-key">${ICONS[entry.type] || ICONS.text}<span>${escapeHtml(entry.key)}</span></div>` +
        `<div class="mp-fm-field-val">${renderValue(entry)}</div>` +
        `</div>`,
    )
    .join('');

  return (
    `<section class="mp-fm mp-fm--card" data-fm-style="card" data-fm-format="${escapeHtml(parsed.format)}" aria-label="Document metadata">` +
    `<div class="mp-fm-bar" data-fm-bar="true">` +
    `<div class="mp-fm-bar-left">` +
    `<button type="button" class="mp-fm-collapse" data-fm-toggle="collapse" aria-expanded="true">` +
    ICONS.chevron +
    `<span class="mp-fm-bar-title">Document Metadata</span>` +
    `</button>` +
    `<span class="mp-fm-format">${escapeHtml(parsed.format)}</span>` +
    `</div>` +
    `<div class="mp-fm-bar-right">` +
    `<button type="button" class="mp-fm-raw-btn" data-fm-toggle="raw" aria-pressed="false">${ICONS.code}<span class="mp-fm-raw-label">View raw</span></button>` +
    `</div>` +
    `</div>` +
    `<div class="mp-fm-body">` +
    `<div class="mp-fm-formatted"><div class="mp-fm-grid">${fields}</div></div>` +
    renderRawBlock(parsed, { hidden: true, exportIgnore: true }) +
    `</div>` +
    `</section>`
  );
}

function renderBannerStyle(parsed) {
  const status = parsed.entries.find((e) => e.type === 'status');
  const dates = parsed.entries.filter((e) => e.type === 'date');
  const tags = parsed.entries.find((e) => /^tags?$/i.test(e.key));
  const rest = parsed.entries.filter((e) => e !== status && !dates.includes(e) && e !== tags);

  const topItems = [];
  if (status) topItems.push(`<span class="mp-fm-banner-item">${renderValue(status)}</span>`);
  if (dates.length) {
    const dateText = dates
      .map((d) => `${escapeHtml(d.key)} ${escapeHtml(String(d.value))}`)
      .join(' · ');
    topItems.push(`<span class="mp-fm-banner-item mp-fm-mono mp-fm-muted">${dateText}</span>`);
  }
  for (const entry of rest) {
    if (entry.type !== 'array' && entry.type !== 'object') {
      topItems.push(
        `<span class="mp-fm-banner-item"><span class="mp-fm-muted">${escapeHtml(entry.key)}:</span> ${renderValue(entry)}</span>`,
      );
    }
  }

  const bottomItems = [];
  for (const entry of rest) {
    if (entry.type === 'array' || entry.type === 'object') {
      bottomItems.push(
        `<div class="mp-fm-banner-group"><span class="mp-fm-muted">${escapeHtml(entry.key)}:</span>${renderValue(entry)}</div>`,
      );
    }
  }
  if (tags) {
    bottomItems.push(
      `<div class="mp-fm-banner-group"><span class="mp-fm-muted">${escapeHtml(tags.key)}:</span>${renderValue(tags)}</div>`,
    );
  }

  return (
    `<section class="mp-fm mp-fm--banner" data-fm-style="banner" data-fm-format="${escapeHtml(parsed.format)}" aria-label="Document metadata">` +
    (topItems.length
      ? `<div class="mp-fm-banner-top">${topItems.join('<span class="mp-fm-sep" aria-hidden="true">•</span>')}</div>`
      : '') +
    (bottomItems.length ? `<div class="mp-fm-banner-bottom">${bottomItems.join('')}</div>` : '') +
    `</section>`
  );
}

function renderRawStyle(parsed) {
  const label = parsed.error
    ? `Front matter (${parsed.format} · raw fallback)`
    : `Front matter (${parsed.format} · ${parsed.entries.length} ${parsed.entries.length === 1 ? 'field' : 'fields'})`;
  return (
    `<section class="mp-fm mp-fm--raw" data-fm-style="raw" data-fm-format="${escapeHtml(parsed.format)}" data-collapsed="true" aria-label="Front matter">` +
    `<div class="mp-fm-bar" data-fm-bar="true">` +
    `<button type="button" class="mp-fm-collapse" data-fm-toggle="collapse" aria-expanded="false">` +
    ICONS.chevron +
    `<span class="mp-fm-bar-title">${escapeHtml(label)}</span>` +
    `</button>` +
    `</div>` +
    `<div class="mp-fm-body">` +
    renderRawBlock(parsed, { hidden: false, exportIgnore: false }) +
    `</div>` +
    `</section>`
  );
}

/**
 * Render parsed front matter to HTML according to the selected style.
 */
export function frontMatterToHtml(parsed, style = DEFAULT_FRONTMATTER_STYLE) {
  if (!parsed) return '';
  const resolved = normalizeFrontMatterStyle(style);
  if (resolved === 'hidden') return '';
  if (parsed.error || resolved === 'raw') return renderRawStyle(parsed);
  if (resolved === 'table') return renderTableStyle(parsed);
  if (resolved === 'card') return renderCardStyle(parsed);
  if (resolved === 'banner') return renderBannerStyle(parsed);
  return renderPropertiesStyle(parsed);
}
