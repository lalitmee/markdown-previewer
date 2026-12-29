/** biome-ignore-all lint/a11y/useSemanticElements: The view selector groups toolbar buttons and uses an accessible group label. */
/** biome-ignore-all lint/security/noDangerouslySetInnerHtml: The file names and search snippets are escaped before the highlighter inserts mark tags. */
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createExcerptCache } from '../lib/excerpt';
import { buildBreadcrumbs, buildFolderOptions, matchesFolder } from '../lib/folderFilter';
import { escapeHtml, findSnippet, highlightSnippet } from '../lib/search';
import CustomSelect from './CustomSelect';

function duplicateFolderPaths(files) {
  const groups = new Map();
  for (const file of files) {
    const group = groups.get(file.name) || [];
    group.push(file);
    groups.set(file.name, group);
  }

  const paths = new Map();
  for (const group of groups.values()) {
    if (group.length < 2) continue;

    const folders = group.map((file) => file.path.split('/').slice(0, -1));
    folders.forEach((parts, index) => {
      if (!parts.length) {
        paths.set(group[index].path, './');
        return;
      }

      for (let depth = 1; depth <= parts.length; depth++) {
        const suffix = parts.slice(-depth).join('/');
        const isUnique = folders.every(
          (other, otherIndex) => otherIndex === index || other.slice(-depth).join('/') !== suffix,
        );
        if (isUnique) {
          paths.set(group[index].path, suffix + '/');
          break;
        }
      }
    });
  }
  return paths;
}

export default function Library({
  files,
  folderName,
  selectedFolder = '',
  folderFilterMode = 'recursive',
  onSelectFolder,
  cache,
  query,
  scope,
  viewMode,
  layout: controlledLayout,
  onLayoutChange,
  onLayoutReset,
  onOpen,
  sortOrder,
  onSortOrder,
  onViewMode,
  onRefresh,
  isRefreshing = false,
  activity,
  onStatusMount,
}) {
  // Folder loads replace the source Map; release excerpts from the old folder.
  const excerptCache = useMemo(() => ({ source: cache, get: createExcerptCache() }), [cache]);
  const layoutRef = useRef(null);
  const folderMenuRef = useRef(null);
  const folderSearchRef = useRef(null);
  const folderListRef = useRef(null);
  const [folderQuery, setFolderQuery] = useState('');
  const [folderHighlight, setFolderHighlight] = useState(-1);
  const [internalFolder, setInternalFolder] = useState(selectedFolder);
  const activeFolder = onSelectFolder ? selectedFolder : internalFolder;
  const selectFolder = (next) => {
    if (onSelectFolder) onSelectFolder(next);
    else setInternalFolder(next);
  };
  useEffect(() => {
    function closeOutside(event) {
      if (layoutRef.current && !layoutRef.current.contains(event.target))
        layoutRef.current.open = false;
      if (folderMenuRef.current && !folderMenuRef.current.contains(event.target))
        folderMenuRef.current.open = false;
    }
    document.addEventListener('pointerdown', closeOutside);
    // Close on actual focus entering another control, not on transient blur
    // while a label forwards a pointer click to its radio or checkbox.
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, []);
  const [internalLayout, setInternalLayout] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('mdpv-library-layout') || '{}');
      return {
        columns: ['auto', '2', '3', '4', '5', '6'].includes(stored.columns)
          ? stored.columns
          : 'auto',
        density: stored.density === 'compact' ? 'compact' : 'comfortable',
        excerpts: stored.excerpts !== false,
      };
    } catch (_) {
      return { columns: 'auto', density: 'comfortable', excerpts: true };
    }
  });
  const layout = controlledLayout || internalLayout;
  function updateLayout(key, value) {
    if (onLayoutChange) {
      onLayoutChange(key, value);
      return;
    }
    const next = { ...layout, [key]: value };
    setInternalLayout(next);
    try {
      localStorage.setItem('mdpv-library-layout', JSON.stringify(next));
    } catch (_) {
      /* optional persistence */
    }
  }
  function resetLayout() {
    if (onLayoutReset) {
      onLayoutReset();
      return;
    }
    const defaults = { columns: 'auto', density: 'comfortable', excerpts: true };
    setInternalLayout(defaults);
    try {
      localStorage.setItem('mdpv-library-layout', JSON.stringify(defaults));
    } catch (_) {
      /* optional persistence */
    }
  }
  const isCustomLayout =
    layout.columns !== 'auto' || layout.density !== 'comfortable' || !layout.excerpts;
  const folderPaths = duplicateFolderPaths(files);
  const recursiveFolders = folderFilterMode !== 'direct';
  const folderOptions = useMemo(
    () => buildFolderOptions(files, { recursive: recursiveFolders }),
    [files, recursiveFolders],
  );
  const fq = folderQuery.trim().toLowerCase();
  const visibleFolderOptions = useMemo(
    () =>
      fq
        ? folderOptions.filter(
            (option) =>
              option.label.toLowerCase().includes(fq) || option.path.toLowerCase().includes(fq),
          )
        : folderOptions,
    [folderOptions, fq],
  );
  const showFolderFilter = folderFilterMode !== 'hidden' && folderOptions.length > 2;
  const effectiveFolder = folderFilterMode === 'hidden' ? '' : activeFolder;
  const activeFolderOption =
    folderOptions.find((option) => option.path === effectiveFolder) || folderOptions[0];
  const breadcrumbs = useMemo(
    () => buildBreadcrumbs(folderName, effectiveFolder),
    [folderName, effectiveFolder],
  );
  const folderFiles = effectiveFolder
    ? files.filter((f) => matchesFolder(f.path, effectiveFolder, { recursive: recursiveFolders }))
    : files;
  const q = (query || '').trim().toLowerCase();
  const byName = scope !== 'content';
  const filtered = q
    ? folderFiles.filter((f) =>
        (byName ? f.name : cache.get(f.path) || '').toLowerCase().includes(q),
      )
    : folderFiles;
  const shown = [...filtered].sort((a, b) => {
    if (!sortOrder) return 0;
    const name = a.name.localeCompare(b.name) || a.path.localeCompare(b.path);
    if (sortOrder === 'name-desc') return -name;
    if (sortOrder === 'newest' || sortOrder === 'oldest') {
      if (a.lastModified == null) return b.lastModified == null ? name : 1;
      if (b.lastModified == null) return -1;
      return (
        (sortOrder === 'newest'
          ? b.lastModified - a.lastModified
          : a.lastModified - b.lastModified) || name
      );
    }
    return name;
  });

  const body = (f, name, snip) => (
    <motion.button
      layout="position"
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      type="button"
      key={f.path}
      className={viewMode === 'list' ? 'list-row' : 'card'}
      onClick={() => onOpen(f)}
      title={f.path}
      aria-label={`Open ${f.path}`}
    >
      <span className="file-label">
        <span className="fname" dangerouslySetInnerHTML={{ __html: name }} />
        <span className="folder-path">
          {folderPaths.get(f.path) ||
            (f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : './')}
        </span>
      </span>
      {snip && <span className="snippet" dangerouslySetInnerHTML={{ __html: snip }} />}
      {(viewMode === 'list' || f.lastModified != null || f.size != null) && (
        <span className="file-meta">
          {f.lastModified != null ? (
            <time dateTime={new Date(f.lastModified).toISOString()} title="Last modified">
              {new Date(f.lastModified).toLocaleDateString(undefined, {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </time>
          ) : viewMode === 'list' ? (
            <span className="file-date" title="Modification date unavailable">
              —
            </span>
          ) : null}
          {viewMode !== 'list' && f.lastModified != null && f.size != null && (
            <span aria-hidden="true">·</span>
          )}
          {f.size != null ? (
            <span className="file-size">
              {f.size < 1024 ? `${f.size} B` : `${(f.size / 1024).toFixed(1)} KB`}
            </span>
          ) : viewMode === 'list' ? (
            <span className="file-size" title="File size unavailable">
              —
            </span>
          ) : null}
        </span>
      )}
      <span className="file-tooltip" aria-hidden="true">
        {f.path}
      </span>
    </motion.button>
  );

  return (
    <main className={`library density-${layout.density}`}>
      <div className="library-toolbar">
        <div className="library-metadata">
          <div className="result-count">
            {(folderName || activeFolder) && (
              <nav className="crumb crumb-nav" aria-label="Folder breadcrumb">
                <span className="material-symbols-outlined crumb-ico" aria-hidden="true">
                  {activeFolder ? 'folder_open' : 'folder'}
                </span>
                {breadcrumbs.map((crumb, index) => {
                  const isCurrent = index === breadcrumbs.length - 1;
                  return (
                    <span className="crumb-segment" key={crumb.path || '__root__'}>
                      {index > 0 && (
                        <span className="crumb-sep" aria-hidden="true">
                          /
                        </span>
                      )}
                      {isCurrent ? (
                        <span className="crumb-current" aria-current="location">
                          {crumb.label}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="crumb-btn"
                          onClick={() => selectFolder(crumb.path)}
                          title={`Show ${crumb.label}`}
                        >
                          {crumb.label}
                        </button>
                      )}
                    </span>
                  );
                })}
                {activeFolder && (
                  <button
                    type="button"
                    className="crumb-clear"
                    onClick={() => selectFolder('')}
                    aria-label="Clear folder filter"
                    title="Show all folders"
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">
                      close
                    </span>
                  </button>
                )}
              </nav>
            )}
            {(folderName || activeFolder) && <span aria-hidden="true"> · </span>}
            <span>
              {activeFolder
                ? `${folderFiles.length} of ${files.length} files`
                : `${files.length} files`}
              {q ? ` · ${shown.length} matches` : ''}
            </span>
          </div>
          <div className="library-status-slot" ref={onStatusMount} />
        </div>
        <div className="library-controls">
          {onRefresh && (
            <button
              type="button"
              className={`library-control library-refresh-btn${isRefreshing ? ' spinning' : ''}`}
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Refresh folder (Alt+R)"
              aria-label="Refresh folder"
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                refresh
              </span>
            </button>
          )}
          {showFolderFilter && (
            <details
              ref={folderMenuRef}
              className={`folder-filter${activeFolder ? ' active' : ''}`}
              onToggle={(event) => {
                if (event.currentTarget.open) {
                  setFolderHighlight(-1);
                  folderSearchRef.current?.focus();
                } else {
                  setFolderQuery('');
                  setFolderHighlight(-1);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector('summary').focus();
                } else if (event.key === 'ArrowDown') {
                  if (!visibleFolderOptions.length) return;
                  event.preventDefault();
                  const next = (folderHighlight + 1) % visibleFolderOptions.length;
                  setFolderHighlight(next);
                  folderListRef.current?.children[next]?.scrollIntoView?.({ block: 'nearest' });
                } else if (event.key === 'ArrowUp') {
                  if (!visibleFolderOptions.length) return;
                  event.preventDefault();
                  const next =
                    folderHighlight <= 0 ? visibleFolderOptions.length - 1 : folderHighlight - 1;
                  setFolderHighlight(next);
                  folderListRef.current?.children[next]?.scrollIntoView?.({ block: 'nearest' });
                } else if (event.key === 'Enter' && folderHighlight >= 0) {
                  const chosen = visibleFolderOptions[folderHighlight];
                  if (chosen) {
                    event.preventDefault();
                    selectFolder(chosen.path);
                    event.currentTarget.open = false;
                  }
                }
              }}
            >
              <summary className="library-control" aria-label="Filter by folder">
                <span className="material-symbols-outlined" aria-hidden="true">
                  {activeFolder ? 'folder_open' : 'folder'}
                </span>
                <span className="folder-filter-label">
                  {activeFolderOption?.shortLabel || 'All folders'}
                </span>
                <span className="material-symbols-outlined" aria-hidden="true">
                  expand_more
                </span>
              </summary>
              <div className="folder-panel">
                <div className="folder-panel-search">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    search
                  </span>
                  <input
                    ref={folderSearchRef}
                    type="text"
                    placeholder="Search folders…"
                    aria-label="Search folders"
                    value={folderQuery}
                    onChange={(event) => {
                      const val = event.target.value;
                      setFolderQuery(val);
                      setFolderHighlight(val.trim() ? 0 : -1);
                    }}
                  />
                  {folderQuery && (
                    <button
                      type="button"
                      className="folder-panel-clear"
                      aria-label="Clear folder search"
                      onClick={() => {
                        setFolderQuery('');
                        setFolderHighlight(-1);
                        folderSearchRef.current?.focus();
                      }}
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 14 14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5" />
                      </svg>
                    </button>
                  )}
                </div>
                <div
                  ref={folderListRef}
                  className="folder-panel-list"
                  role="listbox"
                  aria-label="Folders"
                >
                  {visibleFolderOptions.length === 0 ? (
                    <div className="folder-panel-empty">No matching folders</div>
                  ) : (
                    visibleFolderOptions.map((option, index) => {
                      const selected = option.path === activeFolder;
                      const highlighted = index === folderHighlight;
                      return (
                        <button
                          type="button"
                          key={option.path || '__all__'}
                          role="option"
                          aria-selected={selected}
                          className={`folder-option${selected ? ' selected' : ''}${
                            highlighted ? ' highlighted' : ''
                          }`}
                          style={{ '--depth': fq ? 0 : option.depth }}
                          onMouseEnter={() => setFolderHighlight(index)}
                          onClick={() => {
                            selectFolder(option.path);
                            if (folderMenuRef.current) folderMenuRef.current.open = false;
                          }}
                        >
                          <span className="folder-option-main">
                            <span
                              className="material-symbols-outlined folder-option-ico"
                              aria-hidden="true"
                            >
                              {option.path === ''
                                ? 'folder_copy'
                                : selected
                                  ? 'folder_open'
                                  : 'folder'}
                            </span>
                            <span className="folder-option-name">
                              {fq && option.path ? option.path : option.label}
                            </span>
                          </span>
                          <span className="folder-option-count">{option.count}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </details>
          )}
          <CustomSelect
            label="Sort files"
            icon="sort"
            value={sortOrder || 'name-asc'}
            onChange={onSortOrder || (() => {})}
            options={[
              { value: 'name-asc', label: 'Name: A–Z' },
              { value: 'name-desc', label: 'Name: Z–A' },
              { value: 'newest', label: 'Modified: newest' },
              { value: 'oldest', label: 'Modified: oldest' },
            ]}
          />
          <details
            ref={layoutRef}
            className="layout-menu"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary').focus();
              }
            }}
          >
            <summary className="library-control">
              <span className="material-symbols-outlined" aria-hidden="true">
                tune
              </span>
              Layout
            </summary>
            <div className="layout-panel">
              <div className="layout-panel-head">
                <span className="layout-heading">Display options</span>
                {isCustomLayout && (
                  <button type="button" className="layout-reset-btn" onClick={resetLayout}>
                    Reset
                  </button>
                )}
              </div>
              <div className="layout-panel-body">
                <fieldset className="layout-setting">
                  <legend>Columns</legend>
                  <div className="layout-segments">
                    {['auto', '2', '3', '4', '5', '6'].map((value) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="library-columns"
                          value={value}
                          checked={layout.columns === value}
                          onChange={() => updateLayout('columns', value)}
                        />
                        <span>{value === 'auto' ? 'Auto' : value}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="layout-setting">
                  <legend>Density</legend>
                  <div className="layout-density-cards">
                    {[
                      { value: 'comfortable', label: 'Comfortable' },
                      { value: 'compact', label: 'Compact' },
                    ].map(({ value, label }) => (
                      <label
                        key={value}
                        className={`layout-density-card${layout.density === value ? ' active' : ''}`}
                      >
                        <input
                          type="radio"
                          name="library-density"
                          value={value}
                          checked={layout.density === value}
                          onChange={() => updateLayout('density', value)}
                        />
                        <span
                          className={`layout-density-preview layout-density-preview--${value}`}
                          aria-hidden="true"
                        >
                          <span />
                          <span />
                          {value === 'compact' && <span />}
                        </span>
                        <span className="layout-density-label">{label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="excerpt-switch-row">
                  <span className="excerpt-switch-text">
                    <span className="excerpt-switch-title">Document excerpts</span>
                    <span className="excerpt-switch-sub">Preview opening text on cards</span>
                  </span>
                  <span className={`excerpt-switch${layout.excerpts ? ' checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={layout.excerpts}
                      onChange={(event) => updateLayout('excerpts', event.target.checked)}
                    />
                    <span className="excerpt-switch-thumb" aria-hidden="true" />
                  </span>
                </label>
              </div>
            </div>
          </details>
          <div className="view-toggle" role="group" aria-label="File list view">
            {['grid', 'list'].map((value) => (
              <button
                type="button"
                key={value}
                className={viewMode === value ? 'active' : ''}
                aria-label={value === 'grid' ? 'Grid view' : 'List view'}
                aria-pressed={viewMode === value}
                onClick={() => onViewMode?.(value)}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  {value === 'grid' ? 'grid_view' : 'view_list'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div
        aria-busy={Boolean(activity)}
        data-columns={layout.columns}
        style={{
          '--library-columns': layout.columns === 'auto' ? undefined : layout.columns,
        }}
        className={viewMode === 'list' ? 'list-view' : 'file-grid'}
      >
        {viewMode === 'list' && (
          <div className="list-heading" aria-hidden="true">
            <span>Document</span>
            <span>Modified</span>
            <span>Size</span>
          </div>
        )}
        {shown.map((f) => {
          const t = cache.get(f.path) || '';
          const snip =
            q && !byName
              ? highlightSnippet(findSnippet(t, q), q)
              : viewMode !== 'list' && !q && layout.excerpts && layout.density !== 'compact'
                ? excerptCache.get(f.path, t)
                : '';
          const name =
            q && f.name.toLowerCase().includes(q)
              ? highlightSnippet(f.name, q)
              : escapeHtml(f.name);
          return body(f, name, snip);
        })}
      </div>
      {!shown.length && (
        <div className="empty-state">
          <p>No markdown files found.</p>
          {activeFolder && (
            <button
              type="button"
              className="btn secondary empty-state-action"
              onClick={() => selectFolder('')}
            >
              Show all folders
            </button>
          )}
        </div>
      )}
    </main>
  );
}
