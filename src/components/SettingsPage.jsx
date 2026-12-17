/** biome-ignore-all lint/a11y/useSemanticElements: The controls use labeled ARIA groups for related toolbar-style buttons. */
/** biome-ignore-all lint/a11y/noStaticElementInteractions: The preview wrapper delegates clicks from native toggle buttons. */
/** biome-ignore-all lint/a11y/useKeyWithClickEvents: Delegated clicks come from native button controls that already support keyboard activation. */
/** biome-ignore-all lint/security/noDangerouslySetInnerHtml: Front matter preview HTML is generated from a static sample and sanitized with DOMPurify. */
import DOMPurify from 'dompurify';
import { useMemo, useState } from 'react';
import { ACCENT_PRESETS } from '../lib/accent';
import { validateDraft } from '../lib/excludes';
import {
  DEFAULT_FRONTMATTER_STYLE,
  extractFrontMatter,
  FRONTMATTER_PREVIEW_SAMPLE,
  FRONTMATTER_STYLES,
  frontMatterToHtml,
} from '../lib/frontmatter';
import {
  DEFAULT_PLAN_STYLE,
  PLAN_PREVIEW_SAMPLE,
  PLAN_STYLES,
  parsePlan,
  planToHtml,
} from '../lib/plan';

const PREVIEW_SAMPLE_PARSED = extractFrontMatter(FRONTMATTER_PREVIEW_SAMPLE);
const PLAN_SAMPLE_PARSED = parsePlan(PLAN_PREVIEW_SAMPLE);

export default function SettingsPage({
  rules,
  theme,
  accent,
  frontMatterStyle = DEFAULT_FRONTMATTER_STYLE,
  planStyle = DEFAULT_PLAN_STYLE,
  historyLimit = 20,
  onThemeSelect,
  onAccentSelect,
  onFrontMatterStyleSelect,
  onPlanStyleSelect,
  onHistoryLimitSelect,
  onAdd,
  onRemove,
  onReset,
}) {
  const [draft, setDraft] = useState('');
  const [type, setType] = useState('name'); // name | regex
  const [error, setError] = useState('');

  const frontMatterPreviewHtml = useMemo(() => {
    if (frontMatterStyle === 'hidden') return '';
    const rawHtml = frontMatterToHtml(PREVIEW_SAMPLE_PARSED, frontMatterStyle);
    const sanitized = DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true, svg: true, svgFilters: false },
      ADD_ATTR: ['target', 'rel', 'hidden', 'aria-expanded', 'aria-pressed', 'aria-label'],
    });
    // Show raw style expanded in Settings preview so users can see the formatting immediately.
    if (frontMatterStyle === 'raw') {
      return sanitized
        .replace(' data-collapsed="true"', '')
        .replace(' aria-expanded="false"', ' aria-expanded="true"');
    }
    return sanitized;
  }, [frontMatterStyle]);

  const planPreviewHtml = useMemo(() => {
    const rawHtml = planToHtml(PLAN_SAMPLE_PARSED, planStyle);
    return DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true, svg: true, svgFilters: false },
      ADD_ATTR: ['style', 'aria-label', 'aria-hidden'],
    });
  }, [planStyle]);

  function onPreviewClick(e) {
    const rawBtn = e.target.closest('[data-fm-toggle="raw"]');
    if (rawBtn) {
      const section = rawBtn.closest('.mp-fm');
      if (!section) return;
      const nextRaw = section.dataset.raw !== 'true';
      if (nextRaw) {
        section.dataset.raw = 'true';
        delete section.dataset.collapsed;
        const collapseBtn = section.querySelector('[data-fm-toggle="collapse"]');
        if (collapseBtn) collapseBtn.setAttribute('aria-expanded', 'true');
      } else {
        delete section.dataset.raw;
      }
      rawBtn.setAttribute('aria-pressed', String(nextRaw));
      const format = section.dataset.fmFormat || 'YAML';
      const isCard = section.dataset.fmStyle === 'card';
      const labelEl = rawBtn.querySelector('.mp-fm-raw-label') || rawBtn;
      labelEl.textContent = nextRaw
        ? isCard
          ? 'Card view'
          : 'Formatted'
        : isCard
          ? 'View raw'
          : `Raw ${format}`;
      const formattedEl = section.querySelector('.mp-fm-formatted');
      const rawEl = section.querySelector('.mp-fm-raw');
      if (formattedEl) formattedEl.hidden = nextRaw;
      if (rawEl) rawEl.hidden = !nextRaw;
      return;
    }
    const fmBar = e.target.closest('.mp-fm-bar');
    if (!fmBar) return;
    const section = fmBar.closest('.mp-fm');
    if (!section) return;
    const nextCollapsed = section.dataset.collapsed !== 'true';
    if (nextCollapsed) section.dataset.collapsed = 'true';
    else delete section.dataset.collapsed;
    const collapseBtn = section.querySelector('[data-fm-toggle="collapse"]');
    if (collapseBtn) collapseBtn.setAttribute('aria-expanded', String(!nextCollapsed));
  }

  function submit(e) {
    e.preventDefault();
    const value = draft.trim();
    const err = validateDraft(value, type, rules);
    if (err) {
      setError(err);
      return;
    }
    onAdd({ type, value });
    setDraft('');
    setError('');
  }

  return (
    <main className="settings">
      <div className="settings-card">
        <div className="settings-header">
          <h1>Settings</h1>
        </div>

        <section className="settings-section">
          <h2>History</h2>
          <div className="settings-row">
            <label className="settings-row-label" htmlFor="history-limit">
              Recent items
            </label>
            <div className="limit-toggle" role="group" aria-label="Recent items limit">
              {[5, 10, 20, 50].map((limit) => (
                <button
                  key={limit}
                  type="button"
                  className={historyLimit === limit ? 'active' : ''}
                  onClick={() => onHistoryLimitSelect(limit)}
                  aria-label={`Keep ${limit} recent items`}
                  aria-pressed={historyLimit === limit}
                >
                  {limit}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="settings-section">
          <h2>Excluded paths</h2>
          <p className="settings-sub">
            Files and folders matching these rules are hidden from every folder you open.
          </p>

          <form className="exclude-form" onSubmit={submit} noValidate>
            <input
              className="exclude-input"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (error) setError('');
              }}
              placeholder="Type a name or pattern"
              aria-label="Exclusion pattern"
              aria-invalid={!!error}
            />
            <div className="exclude-type" role="group" aria-label="Pattern type">
              <button
                type="button"
                className={type === 'name' ? 'active' : ''}
                onClick={() => setType('name')}
                aria-pressed={type === 'name'}
                aria-label="Name pattern"
              >
                Name
              </button>
              <button
                type="button"
                className={type === 'regex' ? 'active' : ''}
                onClick={() => setType('regex')}
                aria-pressed={type === 'regex'}
                aria-label="Regex pattern"
              >
                Regex
              </button>
            </div>
          </form>
          {error && (
            <p className="settings-error" role="alert">
              {error}
            </p>
          )}

          {rules.length === 0 ? (
            <p className="settings-empty">No exclusions yet.</p>
          ) : (
            <ul className="settings-chips">
              {rules.map((r, i) => (
                <li key={r.type + ':' + r.value} className="settings-chip">
                  <span className="settings-chip-label" title={r.value}>
                    {r.value}
                  </span>
                  <button
                    type="button"
                    className="settings-chip-x"
                    onClick={() => onRemove(i)}
                    title={'Remove ' + r.value}
                    aria-label={'Remove ' + r.value}
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">
                      close
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button type="button" className="btn secondary settings-reset" onClick={onReset}>
            Reset to defaults
          </button>
        </section>

        <section className="settings-section">
          <h2>Appearance</h2>
          <div className="settings-row">
            <span className="settings-row-label">Theme</span>
            <div className="view-toggle" role="group" aria-label="Theme">
              <button
                type="button"
                className={theme === 'system' ? 'active' : ''}
                onClick={() => onThemeSelect('system')}
                title="System theme"
                aria-label="System theme"
                aria-pressed={theme === 'system'}
              >
                <span className="material-symbols-outlined">laptop</span>
              </button>
              <button
                type="button"
                className={theme === 'light' ? 'active' : ''}
                onClick={() => onThemeSelect('light')}
                title="Light theme"
                aria-label="Light theme"
                aria-pressed={theme === 'light'}
              >
                <span className="material-symbols-outlined">light_mode</span>
              </button>
              <button
                type="button"
                className={theme === 'dark' ? 'active' : ''}
                onClick={() => onThemeSelect('dark')}
                title="Dark theme"
                aria-label="Dark theme"
                aria-pressed={theme === 'dark'}
              >
                <span className="material-symbols-outlined">dark_mode</span>
              </button>
            </div>
          </div>
          <div className="settings-row">
            <span className="settings-row-label">Accent color</span>
            <div className="accent-picker" role="group" aria-label="Accent color presets">
              {ACCENT_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`accent-swatch${accent === hex ? ' active' : ''}`}
                  onClick={() => onAccentSelect(hex)}
                  title={hex}
                  aria-label={'Accent color ' + hex}
                  aria-pressed={accent === hex}
                  style={{ background: hex }}
                />
              ))}
              <span
                className="accent-custom-wrap"
                style={{ '--cur': accent ?? '#1a73e8' }}
                title="Custom color"
              >
                <input
                  type="color"
                  className="accent-custom"
                  value={accent ?? '#1a73e8'}
                  onChange={(e) => onAccentSelect(e.target.value)}
                  aria-label="Custom accent color"
                />
              </span>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <h2>Preview</h2>
          <div className="settings-row settings-row--stack">
            <span className="settings-row-label">Front matter</span>
            <div className="frontmatter-toggle" role="group" aria-label="Front matter style">
              {FRONTMATTER_STYLES.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  className={frontMatterStyle === option.key ? 'active' : ''}
                  onClick={() => onFrontMatterStyleSelect?.(option.key)}
                  title={option.title}
                  aria-label={`Front matter style: ${option.label}`}
                  aria-pressed={frontMatterStyle === option.key}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <section
              className="frontmatter-preview"
              aria-label="Front matter preview"
              onClick={onPreviewClick}
            >
              {frontMatterStyle === 'hidden' ? (
                <p className="frontmatter-preview-empty">
                  Front matter is hidden in preview and exports.
                </p>
              ) : (
                <div
                  className="md-body frontmatter-preview-body"
                  dangerouslySetInnerHTML={{ __html: frontMatterPreviewHtml }}
                />
              )}
            </section>
          </div>

          <div className="settings-row settings-row--stack">
            <span className="settings-row-label">Plan tasks</span>
            <div className="frontmatter-toggle" role="group" aria-label="Plan tasks style">
              {PLAN_STYLES.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  className={planStyle === option.key ? 'active' : ''}
                  onClick={() => onPlanStyleSelect?.(option.key)}
                  title={option.title}
                  aria-label={`Plan tasks style: ${option.label}`}
                  aria-pressed={planStyle === option.key}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <section className="frontmatter-preview plan-preview" aria-label="Plan tasks preview">
              <div
                className="md-body frontmatter-preview-body plan-preview-body"
                dangerouslySetInnerHTML={{ __html: planPreviewHtml }}
              />
            </section>
          </div>
        </section>
      </div>
    </main>
  );
}
