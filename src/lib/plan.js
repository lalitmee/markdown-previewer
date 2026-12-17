import { load as parseYaml } from 'js-yaml';
import { escapeHtml } from './search';

export const DEFAULT_PLAN_STYLE = 'checklist';

export const PLAN_STYLES = [
  {
    key: 'checklist',
    label: 'Checklist',
    icon: 'checklist',
    title: 'Checklist with progress bar and status pills',
  },
  {
    key: 'board',
    label: 'Board',
    icon: 'view_kanban',
    title: 'Kanban board grouped by status columns',
  },
  {
    key: 'table',
    label: 'Table',
    icon: 'table_rows',
    title: 'Structured task table with status and ID',
  },
  {
    key: 'compact',
    label: 'Compact',
    icon: 'format_list_bulleted',
    title: 'Dense scannable checklist',
  },
  {
    key: 'grouped',
    label: 'Grouped',
    icon: 'category',
    title: 'Sections grouped by task status',
  },
];

const VALID_PLAN_STYLES = new Set(PLAN_STYLES.map((s) => s.key));

export function normalizePlanStyle(style) {
  return VALID_PLAN_STYLES.has(style) ? style : DEFAULT_PLAN_STYLE;
}

export const PLAN_PREVIEW_SAMPLE = [
  '---',
  'name: Release checklist',
  'overview: Track rollout milestones across API and web.',
  'todos:',
  '  - id: api-contract',
  '    content: Finalize signed assertion contract',
  '    status: completed',
  '  - id: preview-ui',
  '    content: Wire plan view switcher in Settings',
  '    status: in_progress',
  '  - id: export-verify',
  '    content: Verify HTML and PDF export parity',
  '    status: pending',
  'isProject: false',
  '---',
].join('\n');

const KEY_LINE = /^[ \t]*[-*+]*[ \t]*(\*\*)?([A-Za-z_][\w:]*?)(\*\*)?:[ \t]*(.*)$/;

function unquote(value) {
  const s = String(value ?? '').trim();
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    return s.slice(1, -1);
  }
  return s;
}

function parseYamlPlanMetadata(metadata) {
  try {
    const parsed = parseYaml(metadata);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (typeof parsed.name !== 'string' || !parsed.name.trim()) return null;
    const overview = typeof parsed.overview === 'string' ? parsed.overview.trim() : '';
    const todos = Array.isArray(parsed.todos)
      ? parsed.todos
          .filter((item) => item && typeof item === 'object')
          .map((item) => ({
            id: item.id !== undefined ? String(item.id) : '',
            content: item.content !== undefined ? String(item.content) : '',
            status: item.status !== undefined ? String(item.status) : 'pending',
          }))
      : [];
    if (!overview && !todos.length) return null;
    return {
      title: parsed.name.trim(),
      overview,
      todos,
      rest: '',
    };
  } catch (_) {
    return null;
  }
}

/**
 * Detect and parse the Cursor plan format:
 *   name: ...
 *   overview: ...
 *   todos:
 *   id: ...
 *   content: ...
 *   status: pending|in progress|in_progress|completed|cancelled
 *   isProject: false
 * Tolerates optional leading bullets/indentation and **bolded** keys, since
 * Cursor's markdown export may render the todo fields as list items.
 * Returns { title, overview, todos: [{ id, content, status }], rest } or null.
 */
export function parsePlan(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  const frontMatter = src.match(/^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m);
  if (frontMatter?.index === 0) {
    const metadata = frontMatter[1];
    if (!/^isProject:[ \t]*(?:true|false)[ \t]*\r?$/m.test(metadata)) return null;
    const plan = parseYamlPlanMetadata(metadata) || parsePlan(metadata);
    if (!plan) return null;
    const body = src.slice(frontMatter[0].length).trim();
    return { ...plan, rest: [plan.rest, body].filter(Boolean).join('\n\n') };
  }
  const nameM = src.match(/^(?:[ \t]*\r?\n)*[ \t]*name:[ \t]*([^\r\n]+)/);
  if (!nameM) return null;
  const title = unquote(nameM[1]);

  const lines = src.split(/\r\n|\r|\n/);
  let overview = '';
  let inOverview = false;
  let inTodos = false;
  let cur = null;
  const todos = [];
  const rest = [];

  const pushCur = () => {
    if (cur) {
      todos.push(cur);
      cur = null;
    }
  };

  for (const raw of lines) {
    const m = KEY_LINE.exec(raw);
    if (m) {
      const key = m[2].toLowerCase().replace(/:$/, '');
      const value = unquote(m[4]);
      if (key === 'name') {
        inOverview = false;
        continue;
      }
      if (key === 'overview') {
        pushCur();
        inTodos = false;
        inOverview = true;
        overview = value;
        continue;
      }
      if (key === 'todos') {
        pushCur();
        inOverview = false;
        inTodos = true;
        continue;
      }
      if (inTodos && key === 'id') {
        pushCur();
        cur = { id: value };
        continue;
      }
      if (inTodos && key === 'content') {
        if (cur) cur.content = value;
        continue;
      }
      if (inTodos && key === 'status') {
        if (cur) cur.status = value;
        continue;
      }
      pushCur();
      inTodos = false;
      inOverview = false;
      if (key !== 'isproject') rest.push(raw);
      continue;
    }
    if (inTodos) {
      if (cur && raw.trim()) cur.content = (cur.content ? `${cur.content} ` : '') + raw.trim();
      continue;
    }
    if (inOverview && raw.trim()) overview += ` ${raw.trim()}`;
    else rest.push(raw);
  }
  pushCur();

  if (!overview && !todos.length) return null;
  return {
    title,
    overview: overview.trim(),
    todos,
    rest: rest.join('\n').trim(),
  };
}

function statusMeta(status) {
  const s = String(status || 'pending')
    .toLowerCase()
    .trim();
  if (s === 'completed' || s === 'complete' || s === 'done') {
    return {
      cls: 'done',
      group: 'done',
      groupLabel: 'Completed',
      icon: 'check_box',
      label: status || 'completed',
    };
  }
  if (
    s === 'in progress' ||
    s === 'in_progress' ||
    s === 'in-progress' ||
    s === 'inprogress' ||
    s === 'doing'
  ) {
    return {
      cls: 'doing',
      group: 'doing',
      groupLabel: 'In Progress',
      icon: 'indeterminate_check_box',
      label: s === 'in_progress' ? 'in progress' : status || 'in progress',
    };
  }
  if (s === 'cancelled' || s === 'canceled' || s === 'skipped') {
    return {
      cls: 'cancelled',
      group: 'cancelled',
      groupLabel: 'Cancelled',
      icon: 'cancel',
      label: status || 'cancelled',
    };
  }
  return {
    cls: 'todo',
    group: 'todo',
    groupLabel: 'Pending',
    icon: 'check_box_outline_blank',
    label: status || 'pending',
  };
}

function renderProgressBar(todos) {
  if (!todos.length) return '';
  let done = 0;
  let doing = 0;
  for (const t of todos) {
    const { group } = statusMeta(t.status);
    if (group === 'done') done++;
    else if (group === 'doing') doing++;
  }
  const pct = Math.round((done / todos.length) * 100);
  const summaryParts = [`${done}/${todos.length} completed`];
  if (doing > 0) summaryParts.push(`${doing} in progress`);
  return (
    `<div class="plan-progress" aria-label="${escapeHtml(summaryParts.join(', '))}">` +
    `<div class="plan-progress-head">` +
    `<span class="plan-progress-label">${escapeHtml(summaryParts.join(' · '))}</span>` +
    `<span class="plan-progress-pct">${pct}%</span>` +
    `</div>` +
    `<div class="plan-progress-track"><div class="plan-progress-fill" style="width:${pct}%"></div></div>` +
    `</div>`
  );
}

function renderChecklist(todos) {
  const items = todos
    .map((t) => {
      const meta = statusMeta(t.status);
      return `<li class="plan-todo ${meta.cls}">
      <span class="material-symbols-outlined plan-check" data-plan-icon="${meta.cls}" aria-hidden="true">${meta.icon}</span>
      <span class="plan-content">${escapeHtml(t.content || '')}</span>
      <span class="plan-status">${escapeHtml(meta.label)}</span>
    </li>`;
    })
    .join('');
  return `<ul class="plan-todos">${items}</ul>`;
}

function renderCompact(todos) {
  const items = todos
    .map((t) => {
      const meta = statusMeta(t.status);
      return `<li class="plan-todo ${meta.cls}">
      <span class="material-symbols-outlined plan-check" data-plan-icon="${meta.cls}" aria-hidden="true">${meta.icon}</span>
      <span class="plan-content">${escapeHtml(t.content || '')}</span>
      ${t.id ? `<code class="plan-id">${escapeHtml(t.id)}</code>` : ''}
      <span class="plan-status">${escapeHtml(meta.label)}</span>
    </li>`;
    })
    .join('');
  return `<ul class="plan-todos plan-todos--compact">${items}</ul>`;
}

function renderTable(todos) {
  const rows = todos
    .map((t) => {
      const meta = statusMeta(t.status);
      return `<tr class="plan-table-row ${meta.cls}">
      <td class="plan-table-status"><span class="plan-status">${escapeHtml(meta.label)}</span></td>
      <td class="plan-table-content">${escapeHtml(t.content || '')}</td>
      <td class="plan-table-id">${t.id ? `<code class="plan-id">${escapeHtml(t.id)}</code>` : '—'}</td>
    </tr>`;
    })
    .join('');
  return `<div class="plan-table-wrap"><table class="plan-table"><thead><tr><th scope="col">Status</th><th scope="col">Task</th><th scope="col">ID</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderBoard(todos) {
  const buckets = { todo: [], doing: [], done: [], cancelled: [] };
  for (const t of todos) {
    buckets[statusMeta(t.status).group].push(t);
  }
  const columns = [
    { key: 'todo', label: 'Pending' },
    { key: 'doing', label: 'In Progress' },
    { key: 'done', label: 'Completed' },
    ...(buckets.cancelled.length ? [{ key: 'cancelled', label: 'Cancelled' }] : []),
  ];
  const colsHtml = columns
    .map((col) => {
      const cards = buckets[col.key]
        .map(
          (t) => `<li class="plan-card ${col.key}">
          <div class="plan-card-content">${escapeHtml(t.content || '')}</div>
          ${t.id ? `<code class="plan-id">${escapeHtml(t.id)}</code>` : ''}
        </li>`,
        )
        .join('');
      return `<div class="plan-col plan-col--${col.key}">
        <div class="plan-col-head">
          <span class="plan-col-title">${col.label}</span>
          <span class="plan-col-count">${buckets[col.key].length}</span>
        </div>
        ${cards ? `<ul class="plan-col-list">${cards}</ul>` : '<p class="plan-col-empty">No tasks</p>'}
      </div>`;
    })
    .join('');
  return `<div class="plan-board">${colsHtml}</div>`;
}

function renderGrouped(todos) {
  const order = ['doing', 'todo', 'done', 'cancelled'];
  const labels = {
    doing: 'In Progress',
    todo: 'Pending',
    done: 'Completed',
    cancelled: 'Cancelled',
  };
  const buckets = { doing: [], todo: [], done: [], cancelled: [] };
  for (const t of todos) {
    buckets[statusMeta(t.status).group].push(t);
  }
  const sections = order
    .filter((key) => buckets[key].length > 0)
    .map((key) => {
      const items = buckets[key]
        .map((t) => {
          const meta = statusMeta(t.status);
          return `<li class="plan-todo ${meta.cls}">
          <span class="material-symbols-outlined plan-check" data-plan-icon="${meta.cls}" aria-hidden="true">${meta.icon}</span>
          <span class="plan-content">${escapeHtml(t.content || '')}</span>
          ${t.id ? `<code class="plan-id">${escapeHtml(t.id)}</code>` : ''}
        </li>`;
        })
        .join('');
      return `<div class="plan-group plan-group--${key}">
        <div class="plan-group-head">
          <span class="plan-group-title">${labels[key]}</span>
          <span class="plan-col-count">${buckets[key].length}</span>
        </div>
        <ul class="plan-todos">${items}</ul>
      </div>`;
    })
    .join('');
  return `<div class="plan-groups">${sections}</div>`;
}

export function planToHtml(plan, style = DEFAULT_PLAN_STYLE) {
  const resolved = normalizePlanStyle(style);
  const todos = plan.todos || [];
  let todosHtml = '';
  if (todos.length) {
    if (resolved === 'board') todosHtml = renderBoard(todos);
    else if (resolved === 'table') todosHtml = renderTable(todos);
    else if (resolved === 'compact') todosHtml = renderCompact(todos);
    else if (resolved === 'grouped') todosHtml = renderGrouped(todos);
    else todosHtml = renderChecklist(todos);
  }

  return `<div class="plan plan--${resolved}" data-plan-style="${resolved}">
    <h1 class="plan-title">${escapeHtml(plan.title)}</h1>
    ${plan.overview ? `<p class="plan-overview">${escapeHtml(plan.overview)}</p>` : ''}
    ${renderProgressBar(todos)}
    ${todosHtml}
  </div>`;
}
