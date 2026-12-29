import { MotionConfig } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import HistorySection from './components/HistorySection';
import Library from './components/Library';
import PasteEditor from './components/PasteEditor';
import Picker from './components/Picker';
import Preview from './components/Preview';
import ProcessingStatus from './components/ProcessingStatus';
import SettingsPage from './components/SettingsPage';
import TopBar from './components/TopBar';
import { contrastForeground } from './lib/accent';
import { buildStandaloneHtml, downloadPdf } from './lib/documentExport';
import { resolveDocumentLink } from './lib/documentLinks';
import { DEFAULT_EXCLUDES, parseRules } from './lib/excludes';
import { DEFAULT_FOLDER_FILTER_MODE, normalizeFolderFilterMode } from './lib/folderFilter';
import { DEFAULT_FRONTMATTER_STYLE, normalizeFrontMatterStyle } from './lib/frontmatter';
import {
  listMdFiles,
  pickFolder,
  pickSingleFile,
  readFileText,
  requestPermission,
  saveFileText,
} from './lib/fs-access';
import { createHistory } from './lib/history';
import { DEFAULT_PLAN_STYLE, normalizePlanStyle } from './lib/plan';
import {
  canRefreshEntry,
  canRefreshFolder,
  diffFolderFiles,
  isEditableTarget,
} from './lib/refresh';
import { getPasteTitle, isMarkdownName } from './lib/search';

const history = createHistory();
const THEME_KEY = 'mdpv-theme';
const ACCENT_KEY = 'mdpv-accent';
const MONO_STACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
const FONT_KEY = 'mdpv-editor-font';
const WIDTH_KEY = 'mdpv-width';
const VIEWMODE_KEY = 'mdpv-viewmode';
const SCOPE_KEY = 'mdpv-searchscope';
const EXCLUDES_KEY = 'mdpv-excludes';
const FRONTMATTER_STYLE_KEY = 'mdpv-frontmatter-style';
const PLAN_STYLE_KEY = 'mdpv-plan-style';
const FOLDER_FILTER_MODE_KEY = 'mdpv-folder-filter-mode';
const LIBRARY_LAYOUT_KEY = 'mdpv-library-layout';
const AUTO_REFRESH_KEY = 'mdpv-auto-refresh-on-focus';
const FOCUS_REFRESH_COOLDOWN_MS = 1500;
const DEFAULT_LIBRARY_LAYOUT = { columns: 'auto', density: 'comfortable', excerpts: true };

function loadLibraryLayout() {
  try {
    const stored = JSON.parse(localStorage.getItem(LIBRARY_LAYOUT_KEY) || '{}');
    return {
      columns: ['auto', '2', '3', '4', '5', '6'].includes(stored.columns) ? stored.columns : 'auto',
      density: stored.density === 'compact' ? 'compact' : 'comfortable',
      excerpts: stored.excerpts !== false,
    };
  } catch (_) {
    return DEFAULT_LIBRARY_LAYOUT;
  }
}
const HISTORY_LIMIT_KEY = 'mdpv-history-limit';
const HISTORY_LIMIT_OPTIONS = [5, 10, 20, 50];
const FONT_OPTIONS = [
  { label: 'Monospace (default)', value: MONO_STACK },
  { label: 'Menlo', value: 'Menlo, monospace' },
  { label: 'SF Mono', value: '"SF Mono", Menlo, monospace' },
  { label: 'Consolas', value: 'Consolas, monospace' },
  { label: 'Fira Code', value: '"Fira Code", Menlo, monospace' },
  { label: 'JetBrains Mono', value: '"JetBrains Mono", Menlo, monospace' },
  { label: 'Iosevka', value: 'Iosevka, monospace' },
  { label: 'Courier New', value: '"Courier New", monospace' },
  {
    label: 'Google Sans Flex',
    value: "'Google Sans Flex', 'Google Sans', Roboto, sans-serif",
  },
  { label: 'Georgia', value: 'Georgia, serif' },
];
const NORMAL_WIDTH = 860;
const WIDER_WIDTH = 1500;
const AUTO_WIDTH_PERCENT = 75;
const WIDTH_OPTIONS = [
  {
    key: 'auto',
    label: 'Auto',
    icon: 'fit_screen',
    maxWidth: `clamp(${NORMAL_WIDTH}px, ${AUTO_WIDTH_PERCENT}vw, ${WIDER_WIDTH}px)`,
  },
  { key: 'normal', label: 'Normal', icon: 'width', pixels: NORMAL_WIDTH },
  { key: 'wide', label: 'Wide', icon: 'width_wide', pixels: 1140 },
  { key: 'wider', label: 'Wider', icon: 'width_full', pixels: WIDER_WIDTH },
].map((option) => ({ ...option, maxWidth: option.maxWidth ?? `${option.pixels}px` }));

function loadStored(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch (_) {
    return fallback;
  }
}

function loadExcludes() {
  const raw = loadStored(EXCLUDES_KEY, '');
  if (!raw) return DEFAULT_EXCLUDES;
  return parseRules(raw);
}

function loadHistoryLimit() {
  const limit = Number(loadStored(HISTORY_LIMIT_KEY, '20'));
  return HISTORY_LIMIT_OPTIONS.includes(limit) ? limit : 20;
}

function transitionPage(update, direction) {
  if (
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();
    return;
  }

  document.documentElement.dataset.navigation = direction;
  const transition = document.startViewTransition(() => flushSync(update));
  transition.ready?.catch(() => {});
  transition.finished.then(
    () => {
      delete document.documentElement.dataset.navigation;
    },
    () => {
      delete document.documentElement.dataset.navigation;
    },
  );
}

export default function App() {
  const headerRef = useRef(null);
  useEffect(() => {
    const header = headerRef.current;
    const updateHeight = () => {
      header.parentElement.style.setProperty(
        '--app-header-height',
        `${header.getBoundingClientRect().height}px`,
      );
    };
    updateHeight();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateHeight);
      return () => window.removeEventListener('resize', updateHeight);
    }
    const observer = new ResizeObserver(updateHeight);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const [theme, setTheme] = useState(() => loadStored(THEME_KEY, 'system'));
  const [systemDark, setSystemDark] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  const effectiveTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
  const [accent, setAccent] = useState(() => loadStored(ACCENT_KEY, '') || null);
  const [frontMatterStyle, setFrontMatterStyle] = useState(() =>
    normalizeFrontMatterStyle(loadStored(FRONTMATTER_STYLE_KEY, DEFAULT_FRONTMATTER_STYLE)),
  );
  function pickFrontMatterStyle(nextStyle) {
    const normalized = normalizeFrontMatterStyle(nextStyle);
    setFrontMatterStyle(normalized);
    try {
      localStorage.setItem(FRONTMATTER_STYLE_KEY, normalized);
    } catch (_) {
      /* ignore */
    }
  }
  const [planStyle, setPlanStyle] = useState(() =>
    normalizePlanStyle(loadStored(PLAN_STYLE_KEY, DEFAULT_PLAN_STYLE)),
  );
  function pickPlanStyle(nextStyle) {
    const normalized = normalizePlanStyle(nextStyle);
    setPlanStyle(normalized);
    try {
      localStorage.setItem(PLAN_STYLE_KEY, normalized);
    } catch (_) {
      /* ignore */
    }
  }
  const [folderFilterMode, setFolderFilterMode] = useState(() =>
    normalizeFolderFilterMode(loadStored(FOLDER_FILTER_MODE_KEY, DEFAULT_FOLDER_FILTER_MODE)),
  );
  function pickFolderFilterMode(nextMode) {
    const normalized = normalizeFolderFilterMode(nextMode);
    setFolderFilterMode(normalized);
    if (normalized === 'hidden') setSelectedFolder('');
    try {
      localStorage.setItem(FOLDER_FILTER_MODE_KEY, normalized);
    } catch (_) {
      /* ignore */
    }
  }
  const [libraryLayout, setLibraryLayout] = useState(loadLibraryLayout);
  const [autoRefreshOnFocus, setAutoRefreshOnFocus] = useState(
    () => loadStored(AUTO_REFRESH_KEY, 'true') !== 'false',
  );
  function pickAutoRefreshOnFocus(enabled) {
    const next = Boolean(enabled);
    setAutoRefreshOnFocus(next);
    try {
      localStorage.setItem(AUTO_REFRESH_KEY, String(next));
    } catch (_) {
      /* optional persistence */
    }
  }
  function updateLibraryLayout(key, value) {
    setLibraryLayout((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(LIBRARY_LAYOUT_KEY, JSON.stringify(next));
      } catch (_) {
        /* optional persistence */
      }
      return next;
    });
  }
  function resetLibraryLayout() {
    setLibraryLayout(DEFAULT_LIBRARY_LAYOUT);
    try {
      localStorage.setItem(LIBRARY_LAYOUT_KEY, JSON.stringify(DEFAULT_LIBRARY_LAYOUT));
    } catch (_) {
      /* optional persistence */
    }
  }
  function pickSortOrder(value) {
    setSortOrder(value);
    try {
      localStorage.setItem('mdpv-sort', value);
    } catch (_) {
      /* optional persistence */
    }
  }
  function resetAllSettings() {
    setTheme('system');
    setAccent(null);
    pickFrontMatterStyle(DEFAULT_FRONTMATTER_STYLE);
    pickPlanStyle(DEFAULT_PLAN_STYLE);
    pickFolderFilterMode(DEFAULT_FOLDER_FILTER_MODE);
    pickViewMode('grid');
    pickSortOrder('name-asc');
    resetLibraryLayout();
    pickAutoRefreshOnFocus(true);
    pickHistoryLimit(20);
    applyExcludes(DEFAULT_EXCLUDES);
    setNotice('Settings reset to defaults');
  }
  const [view, setView] = useState(() =>
    window.location.pathname === '/settings' ? 'settings' : 'picker',
  ); // picker | paste | library | preview | settings
  const [folder, setFolder] = useState(null); // { name, handle }
  const [selectedFolder, setSelectedFolder] = useState('');
  const [files, setFiles] = useState([]);
  const [sortOrder, setSortOrder] = useState(() => {
    const saved = loadStored('mdpv-sort', 'name-asc');
    return ['name-asc', 'name-desc', 'newest', 'oldest'].includes(saved) ? saved : 'name-asc';
  });
  const documentBackRef = useRef([]);
  const folderScrollRef = useRef(0);
  const [previewScroll, setPreviewScroll] = useState({ window: 0, pane: 0 });
  useLayoutEffect(() => {
    if (view === 'library')
      window.scrollTo({
        top: folderScrollRef.current,
        left: 0,
        behavior: 'instant',
      });
  }, [view]);

  function captureDocumentScroll() {
    return {
      window: window.scrollY,
      pane: document.querySelector('.preview-page .split-right')?.scrollTop || 0,
    };
  }
  const savedTextRef = useRef('');
  const [targetHeading, setTargetHeading] = useState('');
  const [historyList, setHistoryList] = useState([]);
  const [historyLimit, setHistoryLimit] = useState(loadHistoryLimit);
  const historyLimitRef = useRef(historyLimit);
  const [active, setActive] = useState(null); // { name, path, handle }
  const [activeRevision, setActiveRevision] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const lastFocusRefreshRef = useRef(0);
  const [tableState, setTableState] = useState({});
  const [text, setText] = useState('');
  const [pastedDraft, setPastedDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [activity, setActivity] = useState(null);
  const [libraryStatusHost, setLibraryStatusHost] = useState(null);
  const [indexed, setIndexed] = useState(0);
  const [mode, setMode] = useState('preview'); // preview | edit
  const [editorFont, setEditorFont] = useState(() => loadStored(FONT_KEY, MONO_STACK));
  const [widthMode, setWidthMode] = useState(() => loadStored(WIDTH_KEY, 'auto'));
  const previewWidth = WIDTH_OPTIONS.find((option) => option.key === widthMode) || WIDTH_OPTIONS[0];
  const [viewMode, setViewMode] = useState(() => loadStored(VIEWMODE_KEY, 'grid')); // grid | list
  const [scope, setScope] = useState(() => loadStored(SCOPE_KEY, 'name')); // name | content
  const [excludes, setExcludes] = useState(loadExcludes);
  const [query, setQuery] = useState('');
  const [showRecents, setShowRecents] = useState(false);
  const cacheRef = useRef(new Map());
  const settingsReturnRef = useRef('picker');
  const settingsEntryRef = useRef(false);
  const initialHistoryLimitRef = useRef(historyLimit);
  const viewRef = useRef(view);
  const historyLimitRequestRef = useRef(0);
  const operationIdRef = useRef(0);
  const foregroundOperationRef = useRef(null);
  const previewActivityIdRef = useRef(null);
  viewRef.current = view;

  const onPreviewProcessingChange = useCallback((next) => {
    if (foregroundOperationRef.current !== null) return;
    if (next) {
      previewActivityIdRef.current = next.id;
      setActivity(next);
      return;
    }
    const id = previewActivityIdRef.current;
    setActivity((current) => (current?.id === id ? null : current));
    previewActivityIdRef.current = null;
  }, []);

  function startOperation(message) {
    const id = ++operationIdRef.current;
    foregroundOperationRef.current = id;
    setNotice('');
    setActivity({ id, message });
    return id;
  }

  function isCurrentOperation(id) {
    return operationIdRef.current === id;
  }

  function updateOperation(id, next) {
    if (!isCurrentOperation(id)) return false;
    setActivity({ id, ...next });
    return true;
  }

  function finishOperation(id) {
    if (isCurrentOperation(id)) {
      foregroundOperationRef.current = null;
      setActivity(null);
    }
  }

  const cancelOperation = useCallback(() => {
    operationIdRef.current += 1;
    foregroundOperationRef.current = null;
    setActivity(null);
  }, []);

  useEffect(() => {
    function onPopState() {
      cancelOperation();
      const isSettings = window.location.pathname === '/settings';
      if (isSettings) {
        if (viewRef.current !== 'settings') settingsReturnRef.current = viewRef.current;
        settingsEntryRef.current = Boolean(window.history.state?.mdpvSettings);
        transitionPage(() => setView('settings'), 'forward');
      } else {
        settingsEntryRef.current = false;
        transitionPage(() => setView(settingsReturnRef.current), 'back');
      }
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [cancelOperation]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
    };
    apply();
    localStorage.setItem(THEME_KEY, theme);
    if (theme === 'system') mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (accent) {
      root.style.setProperty('--accent', accent);
      root.style.setProperty('--accent-fg', contrastForeground(accent));
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-fg');
    }
    try {
      localStorage.setItem(ACCENT_KEY, accent || '');
    } catch (_) {
      /* ignore */
    }
  }, [accent]);

  useEffect(() => {
    history
      .trim(initialHistoryLimitRef.current)
      .then(setHistoryList)
      .catch(() =>
        history
          .list(initialHistoryLimitRef.current)
          .then(setHistoryList)
          .catch(() => {}),
      );
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 2600);
    return () => clearTimeout(t);
  }, [notice]);

  function goHome() {
    const wasSettings = viewRef.current === 'settings';
    cancelOperation();
    if (active?.source === 'paste') setPastedDraft(text);
    if (window.location.pathname === '/settings') {
      window.history.replaceState({}, '', '/');
      settingsEntryRef.current = false;
    }
    settingsReturnRef.current = 'picker';
    const update = () => {
      setView('picker');
      setFolder(null);
      setFiles([]);
      cacheRef.current = new Map();
      setActive(null);
      setQuery('');
    };
    if (wasSettings || viewRef.current === 'paste')
      transitionPage(update, wasSettings ? 'back' : 'paste-back');
    else update();
  }

  function pickViewMode(v) {
    setViewMode(v);
    try {
      localStorage.setItem(VIEWMODE_KEY, v);
    } catch (_) {
      /* ignore */
    }
  }

  function pickScope(s) {
    setScope(s);
    try {
      localStorage.setItem(SCOPE_KEY, s);
    } catch (_) {
      /* ignore */
    }
  }

  function openSettings() {
    cancelOperation();
    if (view !== 'settings') {
      settingsReturnRef.current = view;
      if (window.location.pathname !== '/settings') {
        window.history.pushState({ mdpvSettings: true }, '', '/settings');
        settingsEntryRef.current = true;
      }
    }
    transitionPage(() => setView('settings'), 'forward');
  }

  function closeSettings() {
    cancelOperation();
    if (settingsEntryRef.current && window.location.pathname === '/settings') {
      settingsEntryRef.current = false;
      window.history.back();
    } else {
      if (window.location.pathname === '/settings') window.history.replaceState({}, '', '/');
      transitionPage(() => setView(settingsReturnRef.current), 'back');
    }
  }

  async function applyExcludes(next) {
    setExcludes(next);
    try {
      localStorage.setItem(EXCLUDES_KEY, JSON.stringify(next));
    } catch (_) {
      /* ignore */
    }
    if (folder && folder.handle) {
      try {
        setFiles(await listMdFiles(folder.handle, next));
      } catch (_) {
        /* keep current list if the rescan fails */
      }
    }
  }

  async function loadFolder(handle, name, id) {
    updateOperation(id, { message: `Scanning folder: ${name}` });
    const md = await listMdFiles(handle, excludes);
    if (!isCurrentOperation(id)) return;

    cacheRef.current = new Map();
    const cache = cacheRef.current;
    documentBackRef.current = [];
    folderScrollRef.current = 0;
    setFolder({ name, handle });
    setSelectedFolder('');
    setFiles(md);
    setActive(null);
    transitionView('library');
    setIndexed(0);
    if (md.length) {
      updateOperation(id, {
        message: 'Loading Markdown',
        current: 0,
        total: md.length,
      });
    }
    for (let i = 0; i < md.length; i++) {
      const f = md[i];
      try {
        const markdown = await readFileText(f.handle);
        if (cacheRef.current !== cache) return;
        cache.set(f.path, markdown);
      } catch (_) {
        if (cacheRef.current !== cache) return;
        /* skip unreadable */
      }
      setIndexed(i + 1);
      updateOperation(id, {
        message: 'Loading Markdown',
        current: i + 1,
        total: md.length,
      });
    }
  }

  async function openEntry(entry, scroll = { window: 0, pane: 0 }) {
    cancelOperation();
    let t = cacheRef.current.get(entry.path);
    if (!cacheRef.current.has(entry.path)) {
      const id = startOperation(`Reading file: ${entry.name}`);
      try {
        t = await readFileText(entry.handle);
      } catch (_) {
        if (isCurrentOperation(id)) setNotice('Could not open the selected file.');
        finishOperation(id);
        return;
      }
      if (!isCurrentOperation(id)) return;
      cacheRef.current.set(entry.path, t);
      finishOperation(id);
    }
    if (folder) {
      const location = folder.name + (entry.path ? '/' + entry.path : '');
      persistHistory(entry.handle, location);
    } else {
      persistHistory(entry.handle);
    }
    if (viewRef.current === 'library') folderScrollRef.current = window.scrollY;
    setPreviewScroll(scroll);
    savedTextRef.current = t;
    setTargetHeading('');
    setActive(entry);
    setActiveRevision((revision) => revision + 1);
    setTableState({});
    setText(t);
    setView('preview');
    return true;
  }

  function confirmLeaveDocument() {
    return (
      text === savedTextRef.current ||
      window.confirm('Discard unsaved changes and leave this document?')
    );
  }

  async function followDocumentLink(href) {
    const target = resolveDocumentLink(href, active?.path || '');
    if (!target) return;
    if (target.error) return setNotice(target.error);
    if (!folder) return setNotice('Open the containing folder to follow local document links.');
    const entry = files.find((file) => file.path === target.path);
    if (!entry) return setNotice(`Document not found in the opened folder: ${target.path}`);
    if (!confirmLeaveDocument()) return;
    const previous = { entry: active, scroll: captureDocumentScroll() };
    const opened = await openEntry(entry);
    if (opened) {
      documentBackRef.current.push(previous);
      setTargetHeading(target.hash);
    }
  }

  async function onPickFolder() {
    let id;
    flushSync(() => {
      id = startOperation('Select a folder and allow browser access…');
      setActivity({
        id,
        message: 'Select a folder and allow browser access…',
        immediate: true,
      });
    });
    try {
      const handle = await pickFolder();
      if (!handle) return;
      updateOperation(id, { message: `Scanning folder: ${handle.name}` });
      persistHistory(handle);
      await loadFolder(handle, handle.name, id);
    } catch (_) {
      if (isCurrentOperation(id)) setNotice('Could not open the selected folder.');
    } finally {
      finishOperation(id);
    }
  }

  async function onPickSingleFile() {
    const handle = await pickSingleFile();
    if (!handle) return;
    const id = startOperation(`Reading file: ${handle.name}`);
    try {
      const t = await readFileText(handle);
      if (!isCurrentOperation(id)) return;
      persistHistory(handle);
      setFolder(null);
      setFiles([]);
      cacheRef.current = new Map([[handle.name, t]]);
      setActive({ name: handle.name, path: handle.name, handle });
      setActiveRevision((revision) => revision + 1);
      setTableState({});
      savedTextRef.current = t;
      setText(t);
      setView('preview');
    } catch (_) {
      if (isCurrentOperation(id)) setNotice('Could not open the selected file.');
    } finally {
      finishOperation(id);
    }
  }

  async function onDropEntry(handlePromise, fallbackFile) {
    const id = startOperation('Opening dropped item');
    try {
      const handle = await handlePromise;
      if (!isCurrentOperation(id)) return;
      if (handle?.kind === 'directory') {
        persistHistory(handle);
        await loadFolder(handle, handle.name, id);
        return;
      }
      const file = handle?.kind === 'file' ? await handle.getFile() : fallbackFile;
      if (!isCurrentOperation(id)) return;
      if (!file) {
        setNotice('This browser cannot open the dropped folder.');
        return;
      }
      if (!isMarkdownName(file.name)) {
        setNotice('Drop a Markdown file or a folder.');
        return;
      }
      updateOperation(id, { message: `Reading file: ${file.name}` });
      const markdown = await file.text();
      if (!isCurrentOperation(id)) return;
      if (handle) persistHistory(handle);
      setFolder(null);
      setFiles([]);
      cacheRef.current = new Map();
      setActive({
        name: file.name,
        path: file.name,
        handle: handle || null,
        source: 'drop',
      });
      setActiveRevision((revision) => revision + 1);
      setTableState({});
      savedTextRef.current = markdown;
      setText(markdown);
      setMode('preview');
      setView('preview');
    } catch (_) {
      if (isCurrentOperation(id)) setNotice('Could not open the dropped item.');
    } finally {
      finishOperation(id);
    }
  }

  function onPreviewPastedMarkdown() {
    if (!pastedDraft.trim()) return;
    const historyName = getPasteTitle(pastedDraft);
    persistHistory({
      name: historyName,
      kind: 'paste',
      text: pastedDraft,
    });
    setFolder(null);
    setFiles([]);
    cacheRef.current = new Map();
    setActive({
      name: 'Pasted Markdown',
      path: '',
      handle: null,
      source: 'paste',
      historyName,
    });
    setActiveRevision((revision) => revision + 1);
    setTableState({});
    setText(pastedDraft);
    setMode('preview');
    setView('preview');
  }

  async function persistHistory(handle, location) {
    const request = historyLimitRequestRef.current;
    try {
      await history.add(handle, location, historyLimitRef.current);
    } catch (_) {
      /* persistence is best-effort */
    }
    if (request !== historyLimitRequestRef.current) return;
    try {
      const rows = await history.list(historyLimitRef.current);
      if (request === historyLimitRequestRef.current) setHistoryList(rows);
    } catch (_) {
      /* ignore */
    }
  }

  async function pickHistoryLimit(limit) {
    if (!HISTORY_LIMIT_OPTIONS.includes(limit)) return;
    const request = ++historyLimitRequestRef.current;
    historyLimitRef.current = limit;
    setHistoryLimit(limit);
    try {
      localStorage.setItem(HISTORY_LIMIT_KEY, String(limit));
    } catch (_) {
      /* ignore */
    }
    try {
      const rows = await history.trim(limit);
      if (request === historyLimitRequestRef.current) setHistoryList(rows);
    } catch (_) {
      try {
        const rows = await history.list(limit);
        if (request === historyLimitRequestRef.current) setHistoryList(rows);
      } catch (_) {
        /* ignore */
      }
    }
  }

  function transitionView(nextView) {
    if (viewRef.current === 'settings') {
      settingsReturnRef.current = nextView;
      if (settingsEntryRef.current && window.location.pathname === '/settings') {
        settingsEntryRef.current = false;
        window.history.back();
        return;
      }
      if (window.location.pathname === '/settings') window.history.replaceState({}, '', '/');
      transitionPage(() => setView(nextView), 'back');
      return;
    }
    setView(nextView);
  }

  async function onRemoveHistory(entry) {
    try {
      await history.remove(entry.name);
      setHistoryList((rows) => rows.filter((row) => row.name !== entry.name));
    } catch (_) {
      setNotice('Could not remove recent item.');
    }
  }

  async function onOpenHistory(h) {
    const id = startOperation(`Opening recent item: ${h.name}`);
    try {
      if (h.kind === 'paste') {
        const markdown = h.text || '';
        setFolder(null);
        setFiles([]);
        cacheRef.current = new Map();
        setPastedDraft(markdown);
        setActive({
          name: 'Pasted Markdown',
          path: '',
          handle: null,
          source: 'paste',
          historyName: h.name,
        });
        setActiveRevision((revision) => revision + 1);
        setTableState({});
        setText(markdown);
        setMode('preview');
        persistHistory({ name: h.name, kind: 'paste', text: markdown }, h.location);
        transitionView('preview');
        return;
      }
      const granted = await requestPermission(h.handle);
      if (!isCurrentOperation(id)) return;
      if (!granted) {
        setActivity(null);
        setNotice('Permission denied. Re-pick the folder or file.');
        transitionView('picker');
        return;
      }
      if (h.kind === 'directory') {
        await loadFolder(h.handle, h.name, id);
      } else {
        updateOperation(id, { message: `Reading file: ${h.name}` });
        const markdown = await readFileText(h.handle);
        if (!isCurrentOperation(id)) return;
        setFolder(null);
        setFiles([]);
        cacheRef.current = new Map();
        setActive({ name: h.name, path: h.name, handle: h.handle });
        setActiveRevision((revision) => revision + 1);
        setTableState({});
        savedTextRef.current = markdown;
        setText(markdown);
        persistHistory(h.handle, h.location);
        transitionView('preview');
      }
    } catch (_) {
      if (isCurrentOperation(id)) setNotice('Could not open the recent item.');
    } finally {
      finishOperation(id);
    }
  }

  async function onSave(markdown) {
    if (!active || !active.handle || typeof active.handle.createWritable !== 'function') return;
    try {
      await saveFileText(active.handle, markdown);
      savedTextRef.current = markdown;
      cacheRef.current.set(active.path, markdown);
      setFiles((current) =>
        current.map((file) =>
          file.path === active.path ? { ...file, lastModified: Date.now() } : file,
        ),
      );
      setNotice('Saved ✓');
    } catch (err) {
      setNotice('Save failed: ' + (err && err.message));
    }
  }

  function onPreviewTextChange(nextText) {
    setText(nextText);
    if (active?.source === 'paste' && nextText.trim()) {
      const historyName = active.historyName || getPasteTitle(nextText);
      setPastedDraft(nextText);
      persistHistory({
        name: historyName,
        kind: 'paste',
        text: nextText,
      });
    }
  }

  function onBack() {
    if (folder && !confirmLeaveDocument()) return;
    const previous = documentBackRef.current.pop();
    if (folder && previous) {
      void openEntry(previous.entry, previous.scroll);
      return;
    }
    cancelOperation();
    const wasPasted = active?.source === 'paste';
    if (wasPasted) setPastedDraft(text);
    setActive(null);
    transitionView(wasPasted ? 'paste' : folder ? 'library' : 'picker');
  }

  const canSave = () =>
    active && active.handle && typeof active.handle.createWritable === 'function';

  async function ensureReadPermission(handle, { prompt }) {
    if (!handle || typeof handle.queryPermission !== 'function') return true;
    const status = await handle.queryPermission({ mode: 'read' });
    if (status === 'granted') return true;
    if (!prompt) return false;
    return requestPermission(handle, false);
  }

  async function refreshFolder({ source = 'manual' } = {}) {
    if (!canRefreshFolder(folder) || refreshingRef.current) return;
    if (source === 'focus' && foregroundOperationRef.current !== null) return;
    refreshingRef.current = true;
    if (source === 'manual') setIsRefreshing(true);
    try {
      const granted = await ensureReadPermission(folder.handle, { prompt: source === 'manual' });
      if (!granted) {
        if (source === 'manual') setNotice('Permission denied. Re-pick the folder.');
        return;
      }
      const nextFiles = await listMdFiles(folder.handle, excludes);
      const diff = diffFolderFiles(files, nextFiles, cacheRef.current, {
        forceAll: source === 'manual',
      });

      if (diff.hasChanges || diff.changedFiles.length > 0) {
        const nextCache = new Map(cacheRef.current);
        const nextPaths = new Set(nextFiles.map((file) => file.path));
        for (const cachedPath of nextCache.keys()) {
          if (!nextPaths.has(cachedPath)) nextCache.delete(cachedPath);
        }
        for (const file of diff.changedFiles) {
          try {
            const markdown = await readFileText(file.handle);
            nextCache.set(file.path, markdown);
          } catch (_) {
            /* skip unreadable */
          }
        }
        cacheRef.current = nextCache;
        setFiles(nextFiles);
        setIndexed(nextFiles.length);
        if (
          selectedFolder &&
          !nextFiles.some(
            (file) =>
              file.path.startsWith(`${selectedFolder}/`) ||
              file.path.slice(0, file.path.lastIndexOf('/')) === selectedFolder,
          )
        ) {
          setSelectedFolder('');
        }
      }

      if (source === 'manual') {
        setNotice(diff.hasChanges ? 'Folder refreshed' : 'Folder is up to date');
      } else if (diff.hasChanges) {
        setNotice('Updated from disk');
      }
    } catch (_) {
      if (source === 'manual') {
        setNotice('Could not refresh folder.');
      }
    } finally {
      refreshingRef.current = false;
      if (source === 'manual') setIsRefreshing(false);
    }
  }

  async function refreshActiveFile({ source = 'manual' } = {}) {
    if (!canRefreshEntry(active) || refreshingRef.current) return;
    if (source === 'focus' && foregroundOperationRef.current !== null) return;
    refreshingRef.current = true;
    if (source === 'manual') setIsRefreshing(true);
    try {
      const granted = await ensureReadPermission(active.handle, { prompt: source === 'manual' });
      if (!granted) {
        if (source === 'manual') setNotice('Permission denied. Re-pick the file.');
        return;
      }
      const nextText = await readFileText(active.handle);
      let nextLastModified = null;
      let nextSize = null;
      try {
        const file = await active.handle.getFile();
        nextLastModified = file.lastModified;
        nextSize = file.size;
      } catch (_) {
        /* metadata is optional */
      }

      const hasUnsavedEdits = text !== savedTextRef.current;
      if (hasUnsavedEdits) {
        if (source === 'focus') {
          if (nextText !== savedTextRef.current) {
            setNotice('File changed on disk — click Refresh to reload.');
          }
          return;
        }
        if (!window.confirm('Discard unsaved changes and reload from disk?')) {
          return;
        }
      }

      const changed = nextText !== savedTextRef.current || nextText !== text;
      if (changed || source === 'manual') {
        savedTextRef.current = nextText;
        setText(nextText);
        if (active.path) {
          cacheRef.current.set(active.path, nextText);
        }
        if (folder && active.path) {
          setFiles((current) =>
            current.map((file) =>
              file.path === active.path
                ? {
                    ...file,
                    lastModified: nextLastModified ?? file.lastModified,
                    size: nextSize ?? file.size,
                  }
                : file,
            ),
          );
        }
        if (source === 'manual') {
          setRefreshToken((token) => token + 1);
        }
      }

      if (source === 'manual') {
        setNotice(changed ? 'File refreshed' : 'File is up to date');
      } else if (changed) {
        setNotice('Updated from disk');
      }
    } catch (_) {
      if (source === 'manual') {
        setNotice('File could not be refreshed (it may have been moved or deleted).');
      }
    } finally {
      refreshingRef.current = false;
      if (source === 'manual') setIsRefreshing(false);
    }
  }

  const refreshOnFocusRef = useRef(null);
  refreshOnFocusRef.current = () => {
    if (!autoRefreshOnFocus) return;
    const now = Date.now();
    if (now - lastFocusRefreshRef.current < FOCUS_REFRESH_COOLDOWN_MS) return;
    lastFocusRefreshRef.current = now;
    if (view === 'library' && canRefreshFolder(folder)) {
      void refreshFolder({ source: 'focus' });
    } else if (view === 'preview' && canRefreshEntry(active)) {
      void refreshActiveFile({ source: 'focus' });
    }
  };

  useEffect(() => {
    if (!autoRefreshOnFocus) return;
    const onFocus = () => refreshOnFocusRef.current?.();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshOnFocusRef.current?.();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [autoRefreshOnFocus]);

  const manualRefreshRef = useRef(null);
  manualRefreshRef.current = () => {
    if (view === 'library' && canRefreshFolder(folder)) {
      void refreshFolder({ source: 'manual' });
    } else if (view === 'preview' && canRefreshEntry(active)) {
      void refreshActiveFile({ source: 'manual' });
    }
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if (
        !event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== 'r'
      ) {
        return;
      }
      if (isEditableTarget(event.target)) return;
      if (
        (viewRef.current === 'library' && canRefreshFolder(folder)) ||
        (viewRef.current === 'preview' && canRefreshEntry(active))
      ) {
        event.preventDefault();
        manualRefreshRef.current?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [folder, active]);

  function pickFont(v) {
    setEditorFont(v);
    try {
      localStorage.setItem(FONT_KEY, v);
    } catch (_) {
      /* ignore */
    }
  }

  function cycleWidth() {
    setWidthMode((w) => {
      const next =
        WIDTH_OPTIONS[(WIDTH_OPTIONS.findIndex((o) => o.key === w) + 1) % WIDTH_OPTIONS.length];
      try {
        localStorage.setItem(WIDTH_KEY, next.key);
      } catch (_) {
        /* ignore */
      }
      return next.key;
    });
  }

  async function exportHtml() {
    try {
      const html = await buildStandaloneHtml({
        text,
        theme,
        frontMatterStyle,
        planStyle,
        folderHandle: folder?.handle || null,
        activePath: active?.path || '',
        title: active?.name || '',
        maxWidth: previewWidth.maxWidth,
      });
      const title = new DOMParser()
        .parseFromString(html, 'text/html')
        .querySelector('title')?.textContent;
      const filename = (title || active?.name || 'Untitled document')
        .replace(/[\\/:*?"<>|]/g, '-')
        .trim();
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${filename || 'Untitled document'}.html`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setNotice(`Export failed: ${error.message || error}`);
    }
  }

  async function exportPdf() {
    try {
      const pixels =
        previewWidth.pixels ??
        Math.min(
          WIDER_WIDTH,
          Math.max(NORMAL_WIDTH, window.innerWidth * (AUTO_WIDTH_PERCENT / 100)),
        );
      const html = await buildStandaloneHtml({
        text,
        theme,
        frontMatterStyle,
        planStyle,
        folderHandle: folder?.handle || null,
        activePath: active?.path || '',
        title: active?.name || '',
        mermaidHtmlLabels: false,
      });
      const title =
        new DOMParser().parseFromString(html, 'text/html').querySelector('title')?.textContent ||
        active?.name ||
        'Untitled document';
      await downloadPdf({ html, title, widthScale: pixels / NORMAL_WIDTH });
    } catch (error) {
      setNotice(`PDF export failed: ${error.message || error}`);
    }
  }

  const doc =
    view === 'preview' && active
      ? {
          title: active.name,
          onBack,
          mode,
          onMode: setMode,
          font: editorFont,
          onFont: pickFont,
          fontOptions: FONT_OPTIONS,
          widthLabel: previewWidth.label,
          widthIcon: previewWidth.icon,
          onWidth: cycleWidth,
          canSave: canSave(),
          onSave: () => onSave(text),
          canRefresh: canRefreshEntry(active),
          isRefreshing,
          onRefresh: () => void refreshActiveFile({ source: 'manual' }),
          onExportHtml: exportHtml,
          onExportPdf: exportPdf,
        }
      : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        <div className="app-sticky-header" ref={headerRef}>
          <TopBar
            doc={doc}
            onHome={goHome}
            hasRecents={historyList.length > 0}
            onRecents={() => setShowRecents(true)}
            onSettings={view === 'settings' ? closeSettings : openSettings}
            settingsActive={view === 'settings'}
            library={
              view === 'library'
                ? {
                    query,
                    onQuery: setQuery,
                    scope,
                    onScope: pickScope,
                  }
                : null
            }
          />
          <ProcessingStatus
            activity={activity}
            inline={view === 'library'}
            container={view === 'library' ? libraryStatusHost : null}
          />
        </div>

        <div className="app-content" aria-busy={view !== 'library' && Boolean(activity)}>
          {view === 'picker' && (
            <Picker
              onPickFile={onPickSingleFile}
              onPickFolder={onPickFolder}
              onPaste={() => {
                cancelOperation();
                transitionPage(() => setView('paste'), 'paste-forward');
              }}
              onDropEntry={onDropEntry}
              onDropError={(message) => {
                cancelOperation();
                setNotice(message);
              }}
            />
          )}

          {view === 'paste' && (
            <PasteEditor
              draft={pastedDraft}
              onDraftChange={setPastedDraft}
              onPreview={onPreviewPastedMarkdown}
            />
          )}

          {view === 'library' && (
            <Library
              key={folder ? folder.name : 'lib'}
              files={files}
              folderName={folder ? folder.name : ''}
              selectedFolder={selectedFolder}
              folderFilterMode={folderFilterMode}
              onSelectFolder={setSelectedFolder}
              cache={cacheRef.current}
              indexed={indexed}
              activity={activity}
              onStatusMount={setLibraryStatusHost}
              query={query}
              scope={scope}
              viewMode={viewMode}
              sortOrder={sortOrder}
              layout={libraryLayout}
              onLayoutChange={updateLibraryLayout}
              onLayoutReset={resetLibraryLayout}
              onViewMode={pickViewMode}
              onSortOrder={pickSortOrder}
              onRefresh={
                canRefreshFolder(folder) ? () => void refreshFolder({ source: 'manual' }) : null
              }
              isRefreshing={isRefreshing}
              onOpen={(entry) => {
                documentBackRef.current = [];
                void openEntry(entry);
              }}
            />
          )}

          {view === 'settings' && (
            <SettingsPage
              rules={excludes}
              theme={theme}
              accent={accent}
              frontMatterStyle={frontMatterStyle}
              planStyle={planStyle}
              folderFilterMode={folderFilterMode}
              viewMode={viewMode}
              sortOrder={sortOrder}
              libraryLayout={libraryLayout}
              autoRefreshOnFocus={autoRefreshOnFocus}
              historyLimit={historyLimit}
              onThemeSelect={setTheme}
              onAccentSelect={setAccent}
              onFrontMatterStyleSelect={pickFrontMatterStyle}
              onPlanStyleSelect={pickPlanStyle}
              onFolderFilterModeSelect={pickFolderFilterMode}
              onViewModeSelect={pickViewMode}
              onSortOrderSelect={pickSortOrder}
              onLibraryLayoutChange={updateLibraryLayout}
              onAutoRefreshOnFocusChange={pickAutoRefreshOnFocus}
              onHistoryLimitSelect={pickHistoryLimit}
              onAdd={(rule) => applyExcludes([...excludes, rule])}
              onRemove={(i) => applyExcludes(excludes.filter((_, j) => j !== i))}
              onReset={() => applyExcludes(DEFAULT_EXCLUDES)}
              onResetAll={resetAllSettings}
            />
          )}

          {view === 'preview' && (
            <Preview
              key={activeRevision}
              entry={active}
              targetHeading={targetHeading}
              initialScroll={previewScroll}
              onDocumentLink={followDocumentLink}
              text={text}
              onNotice={setNotice}
              onProcessingChange={onPreviewProcessingChange}
              setText={onPreviewTextChange}
              tableState={tableState}
              setTableState={setTableState}
              theme={effectiveTheme}
              frontMatterStyle={frontMatterStyle}
              planStyle={planStyle}
              folderHandle={folder ? folder.handle : null}
              mode={mode}
              editorFont={editorFont}
              widthVar={previewWidth.maxWidth}
              refreshToken={refreshToken}
            />
          )}
        </div>

        {showRecents && (
          <div
            className="drawer-backdrop"
            onClick={() => setShowRecents(false)}
            aria-hidden="true"
          />
        )}
        <aside
          className={`recents-drawer ${showRecents ? 'open' : ''}`}
          aria-label="Recent files and folders"
        >
          <div className="drawer-header">
            <h2 className="drawer-title">Recent</h2>
            <button
              type="button"
              className="drawer-close"
              onClick={() => setShowRecents(false)}
              aria-label="Close recent list"
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                close
              </span>
            </button>
          </div>
          <div className="drawer-content">
            <HistorySection
              history={historyList}
              onOpen={(h) => {
                setShowRecents(false);
                onOpenHistory(h);
              }}
              onRemove={onRemoveHistory}
            />
          </div>
        </aside>

        {notice && (
          <button type="button" className="toast" onClick={() => setNotice('')}>
            {notice}
          </button>
        )}
      </div>
    </MotionConfig>
  );
}
