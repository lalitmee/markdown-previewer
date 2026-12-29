/** biome-ignore-all lint/a11y/useSemanticElements: The controls use labeled ARIA groups for related toolbar-style buttons. */
/** biome-ignore-all lint/a11y/noStaticElementInteractions: The preview wrapper delegates clicks from native toggle buttons. */
/** biome-ignore-all lint/a11y/useKeyWithClickEvents: Delegated clicks come from native button controls that already support keyboard activation. */
/** biome-ignore-all lint/security/noDangerouslySetInnerHtml: Front matter preview HTML is generated from a static sample and sanitized with DOMPurify. */
import DOMPurify from 'dompurify';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ACCENT_PRESETS } from '../lib/accent';
import { validateDraft } from '../lib/excludes';
import { DEFAULT_FOLDER_FILTER_MODE, FOLDER_FILTER_MODES } from '../lib/folderFilter';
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
import CustomSelect from './CustomSelect';

const PREVIEW_SAMPLE_PARSED = extractFrontMatter(FRONTMATTER_PREVIEW_SAMPLE);
const PLAN_SAMPLE_PARSED = parsePlan(PLAN_PREVIEW_SAMPLE);

const SETTINGS_NAV = [
  { key: 'appearance', label: 'Appearance', icon: 'palette' },
  { key: 'preview', label: 'Preview', icon: 'article' },
  { key: 'library', label: 'Library', icon: 'folder_open' },
  { key: 'history', label: 'History', icon: 'history' },
  { key: 'excludes', label: 'Excluded paths', icon: 'folder_off' },
];

export default function SettingsPage({
  rules,
  theme,
  accent,
  frontMatterStyle = DEFAULT_FRONTMATTER_STYLE,
  planStyle = DEFAULT_PLAN_STYLE,
  folderFilterMode = DEFAULT_FOLDER_FILTER_MODE,
  viewMode = 'grid',
  sortOrder = 'name-asc',
  libraryLayout = { columns: 'auto', density: 'comfortable', excerpts: true },
  autoRefreshOnFocus = true,
  historyLimit = 20,
  initialSection = 'appearance',
  onThemeSelect,
  onAccentSelect,
  onFrontMatterStyleSelect,
  onPlanStyleSelect,
  onFolderFilterModeSelect,
  onViewModeSelect,
  onSortOrderSelect,
  onLibraryLayoutChange,
  onAutoRefreshOnFocusChange,
  onHistoryLimitSelect,
  onAdd,
  onRemove,
  onReset,
  onResetAll,
}) {
  const [activeSection, setActiveSection] = useState(initialSection);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [draft, setDraft] = useState('');
  const [type, setType] = useState('name'); // name | regex
  const [error, setError] = useState('');
  const panelInnerRef = useRef(null);
  const [panelHeight, setPanelHeight] = useState('auto');

  useEffect(() => {
    const el = panelInnerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) setPanelHeight(Math.max(460, Math.ceil(h)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!confirmResetAll) return;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setConfirmResetAll(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmResetAll]);

  const frontMatterPreviewHtml = useMemo(() => {
    if (frontMatterStyle === 'hidden') return '';
    const rawHtml = frontMatterToHtml(PREVIEW_SAMPLE_PARSED, frontMatterStyle);
    const sanitized = DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true, svg: true, svgFilters: false },
      ADD_ATTR: ['target', 'rel', 'hidden', 'aria-expanded', 'aria-pressed', 'aria-label'],
    });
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
      <div className="settings-card settings-shell">
        <aside className="settings-sidebar">
          <div className="settings-sidebar-top">
            <div className="settings-header">
              <h1>Settings</h1>
            </div>
            <nav className="settings-nav" aria-label="Settings sections">
              {SETTINGS_NAV.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`settings-nav-item${activeSection === item.key ? ' active' : ''}`}
                  aria-current={activeSection === item.key ? 'page' : undefined}
                  onClick={() => setActiveSection(item.key)}
                >
                  {activeSection === item.key && (
                    <motion.span
                      layoutId="settings-nav-active"
                      className="settings-nav-bg"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="material-symbols-outlined settings-nav-ico" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="settings-nav-label">{item.label}</span>
                </button>
              ))}
            </nav>
          </div>

          <div className="settings-sidebar-footer">
            <button
              type="button"
              className="settings-danger-btn settings-reset-all-btn"
              onClick={() => setConfirmResetAll(true)}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                restart_alt
              </span>
              <span>Reset all settings</span>
            </button>
          </div>
        </aside>

        <motion.div
          className="settings-panel"
          animate={{ height: panelHeight }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        >
          <div ref={panelInnerRef} className="settings-panel-inner">
            <motion.div
              key={activeSection}
              className="settings-panel-content"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
            >
              {activeSection === 'appearance' && (
                <section className="settings-section">
                  <h2>Appearance</h2>
                  <p className="settings-sub">Customize the app theme and accent color.</p>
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
                          aria-label={`Accent color ${hex}`}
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
              )}

              {activeSection === 'preview' && (
                <section className="settings-section">
                  <h2>Preview</h2>
                  <p className="settings-sub">
                    Choose how front matter and Cursor plan tasks render in preview and exports.
                  </p>
                  <div className="settings-preview-group">
                    <div className="settings-row">
                      <span className="settings-row-label">Front matter</span>
                      <CustomSelect
                        label="Front matter style"
                        value={frontMatterStyle}
                        onChange={(value) => onFrontMatterStyleSelect?.(value)}
                        options={FRONTMATTER_STYLES.map((option) => ({
                          value: option.key,
                          label: option.label,
                          icon: option.icon,
                        }))}
                      />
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

                  <div className="settings-preview-group">
                    <div className="settings-row">
                      <span className="settings-row-label">Plan tasks</span>
                      <CustomSelect
                        label="Plan tasks style"
                        value={planStyle}
                        onChange={(value) => onPlanStyleSelect?.(value)}
                        options={PLAN_STYLES.map((option) => ({
                          value: option.key,
                          label: option.label,
                          icon: option.icon,
                        }))}
                      />
                    </div>
                    <section
                      className="frontmatter-preview plan-preview"
                      aria-label="Plan tasks preview"
                    >
                      <div
                        className="md-body frontmatter-preview-body plan-preview-body"
                        dangerouslySetInnerHTML={{ __html: planPreviewHtml }}
                      />
                    </section>
                  </div>
                </section>
              )}

              {activeSection === 'library' && (
                <section className="settings-section">
                  <h2>Library</h2>
                  <p className="settings-sub">
                    Configure folder filtering, default view, sorting, and card layout for the
                    library.
                  </p>
                  <div className="settings-row">
                    <span className="settings-row-label">Folder filter</span>
                    <CustomSelect
                      label="Folder filter mode"
                      value={folderFilterMode}
                      onChange={(value) => onFolderFilterModeSelect?.(value)}
                      options={FOLDER_FILTER_MODES.map((option) => ({
                        value: option.key,
                        label: option.label,
                        icon: option.icon,
                      }))}
                    />
                  </div>
                  <div className="settings-row">
                    <span className="settings-row-label">View</span>
                    <div className="view-toggle" role="group" aria-label="Library view mode">
                      <button
                        type="button"
                        className={viewMode === 'grid' ? 'active' : ''}
                        onClick={() => onViewModeSelect?.('grid')}
                        title="Grid view"
                        aria-label="Grid view"
                        aria-pressed={viewMode === 'grid'}
                      >
                        <span className="material-symbols-outlined">grid_view</span>
                      </button>
                      <button
                        type="button"
                        className={viewMode === 'list' ? 'active' : ''}
                        onClick={() => onViewModeSelect?.('list')}
                        title="List view"
                        aria-label="List view"
                        aria-pressed={viewMode === 'list'}
                      >
                        <span className="material-symbols-outlined">view_list</span>
                      </button>
                    </div>
                  </div>
                  <div className="settings-row">
                    <span className="settings-row-label">Sort order</span>
                    <CustomSelect
                      label="Default sort order"
                      icon="sort"
                      value={sortOrder}
                      onChange={(value) => onSortOrderSelect?.(value)}
                      options={[
                        { value: 'name-asc', label: 'Name: A–Z' },
                        { value: 'name-desc', label: 'Name: Z–A' },
                        { value: 'newest', label: 'Modified: newest' },
                        { value: 'oldest', label: 'Modified: oldest' },
                      ]}
                    />
                  </div>
                  <div className="settings-row">
                    <span className="settings-row-label">Grid columns</span>
                    <div className="layout-segments settings-columns-toggle">
                      {['auto', '2', '3', '4', '5', '6'].map((value) => (
                        <label key={value}>
                          <input
                            type="radio"
                            name="settings-library-columns"
                            value={value}
                            checked={libraryLayout.columns === value}
                            onChange={() => onLibraryLayoutChange?.('columns', value)}
                          />
                          <span>{value === 'auto' ? 'Auto' : value}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="settings-row">
                    <span className="settings-row-label">Card density</span>
                    <div className="layout-segments settings-density-toggle">
                      {[
                        { value: 'comfortable', label: 'Comfortable' },
                        { value: 'compact', label: 'Compact' },
                      ].map(({ value, label }) => (
                        <label key={value}>
                          <input
                            type="radio"
                            name="settings-library-density"
                            value={value}
                            checked={libraryLayout.density === value}
                            onChange={() => onLibraryLayoutChange?.('density', value)}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="settings-row">
                    <span className="excerpt-switch-text">
                      <span className="settings-row-label">Document excerpts</span>
                      <span className="excerpt-switch-sub">Preview opening text on cards</span>
                    </span>
                    <label className={`excerpt-switch${libraryLayout.excerpts ? ' checked' : ''}`}>
                      <input
                        type="checkbox"
                        aria-label="Document excerpts"
                        checked={libraryLayout.excerpts}
                        onChange={(e) => onLibraryLayoutChange?.('excerpts', e.target.checked)}
                      />
                      <span className="excerpt-switch-thumb" aria-hidden="true" />
                    </label>
                  </div>
                  <div className="settings-row">
                    <span className="excerpt-switch-text">
                      <span className="settings-row-label">Auto-refresh on focus</span>
                      <span className="excerpt-switch-sub">
                        Reload changed files and folders when returning to this tab
                      </span>
                    </span>
                    <label className={`excerpt-switch${autoRefreshOnFocus ? ' checked' : ''}`}>
                      <input
                        type="checkbox"
                        aria-label="Auto-refresh on focus"
                        checked={autoRefreshOnFocus}
                        onChange={(e) => onAutoRefreshOnFocusChange?.(e.target.checked)}
                      />
                      <span className="excerpt-switch-thumb" aria-hidden="true" />
                    </label>
                  </div>
                </section>
              )}

              {activeSection === 'history' && (
                <section className="settings-section">
                  <h2>History</h2>
                  <p className="settings-sub">
                    How many recently opened files and folders to keep.
                  </p>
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
              )}

              {activeSection === 'excludes' && (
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
                        <li key={`${r.type}:${r.value}`} className="settings-chip">
                          <span className="settings-chip-label" title={r.value}>
                            {r.value}
                          </span>
                          <button
                            type="button"
                            className="settings-chip-x"
                            onClick={() => onRemove(i)}
                            title={`Remove ${r.value}`}
                            aria-label={`Remove ${r.value}`}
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
                    Reset exclusions
                  </button>
                </section>
              )}
            </motion.div>
          </div>
        </motion.div>
      </div>

      {confirmResetAll && (
        <motion.div
          className="settings-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.14 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmResetAll(false);
          }}
        >
          <motion.div
            className="settings-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-settings-title"
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          >
            <h2 id="reset-settings-title" className="settings-modal-title">
              Reset all settings?
            </h2>
            <p className="settings-modal-desc">
              This will restore Appearance, Preview styles, Library display options, History limit,
              and Excluded paths to their default values.
            </p>
            <div className="settings-modal-actions">
              <button
                type="button"
                className="settings-modal-cancel"
                onClick={() => setConfirmResetAll(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="settings-danger-btn settings-modal-confirm"
                onClick={() => {
                  onResetAll?.();
                  setConfirmResetAll(false);
                }}
              >
                Reset all settings
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </main>
  );
}
