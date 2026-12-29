/** biome-ignore-all lint/a11y/useKeyWithClickEvents: The wrapper delegates clicks from native links and buttons that already support keyboard activation. */
/** biome-ignore-all lint/correctness/useExhaustiveDependencies: These effects must rerun after React replaces the rendered HTML or switches the preview DOM. */
/** biome-ignore-all lint/security/noDangerouslySetInnerHtml: Markdown is sanitized by DOMPurify before trusted highlighting and Mermaid rendering. */
import { markdown } from '@codemirror/lang-markdown';
import { EditorView } from '@codemirror/view';
import CodeMirror from '@uiw/react-codemirror';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { inlineImages } from '../lib/fs-access';
import { renderMarkdown } from '../lib/markdown';
import {
  applyTableState,
  autoFitColumn,
  cycleTableAlign,
  decorateTables,
  resetTableView,
  startColumnResize,
  toggleColumnHidden,
} from '../lib/tableColumns';
import TableModal from './TableModal';
import ZoomModal from './ZoomModal';

export default function Preview({
  entry,
  text,
  setText,
  tableState,
  setTableState,
  theme,
  frontMatterStyle = 'properties',
  planStyle = 'checklist',
  folderHandle,
  mode,
  editorFont,
  widthVar,
  onProcessingChange,
  onNotice,
  onDocumentLink,
  targetHeading,
  initialScroll,
  refreshToken = 0,
}) {
  const [html, setHtml] = useState(null);
  const scrollRestoredRef = useRef(false);
  const [zoomSvg, setZoomSvg] = useState(null);
  const [expandedTable, setExpandedTable] = useState(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const previewRef = useRef(null);
  const previewId = useId();
  const renderIdRef = useRef(0);
  const dragCleanupRef = useRef(null);

  const expandedHtml = useMemo(() => {
    if (expandedTable === null) return '';
    const source = document.createElement('div');
    source.innerHTML = html;
    return (
      source.querySelectorAll('table:not(.mp-fm-table):not(.plan-table)')[expandedTable.index]
        ?.outerHTML || ''
    );
  }, [html, expandedTable]);

  const fontTheme = EditorView.theme({
    '.cm-content': { fontFamily: editorFont },
  });
  const extensions = [markdown(), fontTheme];

  useEffect(() => {
    let cancelled = false;
    const id = `${previewId}-${++renderIdRef.current}`;
    onProcessingChange?.({ id, message: 'Rendering preview' });
    (async () => {
      try {
        const rendered = await renderMarkdown(text, theme, { frontMatterStyle, planStyle });
        const inlined = await inlineImages(rendered, folderHandle, entry ? entry.path : '');
        if (!cancelled) setHtml(inlined);
      } catch (_) {
        if (!cancelled) {
          setHtml('');
          onNotice?.('Could not render this preview.');
        }
      } finally {
        if (!cancelled) onProcessingChange?.(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    text,
    theme,
    frontMatterStyle,
    planStyle,
    entry,
    folderHandle,
    onNotice,
    onProcessingChange,
    previewId,
    refreshToken,
  ]);

  useLayoutEffect(() => {
    if (html === null || !initialScroll || scrollRestoredRef.current) return;
    scrollRestoredRef.current = true;
    // Heading links take precedence over a saved reading position.
    if (targetHeading) return;
    window.scrollTo({
      top: initialScroll.window,
      left: 0,
      behavior: 'instant',
    });
    const pane = previewRef.current?.querySelector('.split-right');
    if (pane) pane.scrollTop = initialScroll.pane;
  }, [html, initialScroll, targetHeading]);

  // Structural pass: rebuild handles/colgroup/rail on the fresh DOM. Keyed on
  // html + mode only, so a column drag never rebuilds the handles it holds.
  useEffect(() => {
    if (!previewRef.current) return;
    previewRef.current.querySelectorAll('.preview-document .md-body').forEach((body) => {
      decorateTables(body, { interactive: false });
    });
    return () => dragCleanupRef.current?.();
  }, [html, mode]);

  // Apply pass: cheap, runs after the structural pass and on every state change.
  useEffect(() => {
    if (!previewRef.current) return;
    previewRef.current.querySelectorAll('.preview-document .md-body').forEach((b) => {
      applyTableState(b, tableState);
    });
  }, [tableState, html, mode]);

  useEffect(() => {
    const root = previewRef.current;
    if (!root) return;
    let imageNumber = 0;
    let diagramNumber = 0;

    root.querySelectorAll('.preview-document .md-body img').forEach((img) => {
      imageNumber += 1;
      if (img.parentElement.classList.contains('md-image-download')) return;
      const source = img.dataset.originalSrc || img.getAttribute('src') || '';
      const filename = source.startsWith('data:')
        ? ''
        : source.split(/[?#]/, 1)[0].split('/').pop();
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'md-asset-download';
      button.dataset.assetDownload = 'image';
      button.dataset.source = source;
      button.dataset.filename = filename || `image-${imageNumber}`;
      button.setAttribute('aria-label', `Download image: ${filename || `image-${imageNumber}`}`);
      button.title = button.getAttribute('aria-label');
      button.innerHTML =
        '<span class="material-symbols-outlined" aria-hidden="true">download</span>';
      const wrapper = document.createElement('span');
      wrapper.className = 'md-image-download';
      img.before(wrapper);
      wrapper.append(img, button);
    });

    root.querySelectorAll('.preview-document .md-body .mdiagram').forEach((diagram) => {
      diagramNumber += 1;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'md-asset-download';
      button.dataset.assetDownload = 'diagram';
      button.setAttribute('aria-label', `Download diagram ${diagramNumber} as SVG`);
      button.title = button.getAttribute('aria-label');
      button.innerHTML =
        '<span class="material-symbols-outlined" aria-hidden="true">download</span>';
      diagram.append(button);
    });
  }, [html, mode]);

  useEffect(() => {
    const scroller = mode === 'edit' ? previewRef.current?.querySelector('.split-right') : window;
    if (!scroller) return;
    const update = () =>
      setShowBackToTop((scroller === window ? window.scrollY : scroller.scrollTop) > 400);
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    return () => scroller.removeEventListener('scroll', update);
  }, [mode, entry]);

  useEffect(() => {
    if (!html || !targetHeading) return;
    const target = [...(previewRef.current?.querySelectorAll('.md-body [id]') || [])].find(
      (node) => node.id === targetHeading,
    );
    if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
    else onNotice?.(`Heading not found: ${targetHeading}`);
  }, [html, targetHeading, onNotice]);

  function goToTop() {
    const scroller = mode === 'edit' ? previewRef.current?.querySelector('.split-right') : window;
    scroller?.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }

  function onPointerDown(event) {
    if (!event.target.closest('.preview-document .mp-resize')) return;
    dragCleanupRef.current?.();
    dragCleanupRef.current = startColumnResize(event, setTableState);
  }

  function onDoubleClick(event) {
    if (!event.target.closest('.preview-document .mp-resize')) return;
    dragCleanupRef.current?.();
    autoFitColumn(event, setTableState);
  }

  function onClick(e) {
    const rawBtn = e.target.closest('.preview-document [data-fm-toggle="raw"]');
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
    const fmBar = e.target.closest('.preview-document .mp-fm-bar');
    if (fmBar) {
      const section = fmBar.closest('.mp-fm');
      if (!section) return;
      const nextCollapsed = section.dataset.collapsed !== 'true';
      if (nextCollapsed) section.dataset.collapsed = 'true';
      else delete section.dataset.collapsed;
      const collapseBtn = section.querySelector('[data-fm-toggle="collapse"]');
      if (collapseBtn) collapseBtn.setAttribute('aria-expanded', String(!nextCollapsed));
      return;
    }
    const toggle = e.target.closest('.preview-document :is(.mp-hide, .mp-chip)');
    if (toggle) {
      const { t, c } = toggle.dataset;
      setTableState((state) => toggleColumnHidden(state, Number(t), Number(c)));
      return;
    }
    const alignBtn = e.target.closest('.preview-document .mp-table-align');
    if (alignBtn) {
      setTableState((state) => cycleTableAlign(state, Number(alignBtn.dataset.t)));
      return;
    }
    const reset = e.target.closest('.preview-document .mp-table-reset');
    if (reset) {
      dragCleanupRef.current?.();
      const scroller = reset.closest('.mp-table-wrap').querySelector('.mp-table-scroll');
      scroller.scrollLeft = 0;
      setTableState((state) => resetTableView(state, Number(reset.dataset.t)));
      return;
    }
    const download = e.target.closest('button[data-asset-download]');
    if (download) {
      e.preventDefault();
      e.stopPropagation();
      void downloadAsset(download);
      return;
    }
    const link = e.target.closest('a[href]');
    if (link && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      const href = link.getAttribute('href');
      const currentPath = entry?.path || '';
      const currentUrl = new URL(currentPath || 'pasted.md', 'https://preview.local/');
      let targetUrl;
      try {
        targetUrl = new URL(href, currentUrl);
      } catch (_) {
        e.preventDefault();
        onNotice?.('This document link has an invalid URL.');
        return;
      }
      if (
        targetUrl.origin === currentUrl.origin &&
        targetUrl.pathname === currentUrl.pathname &&
        targetUrl.hash
      ) {
        e.preventDefault();
        let id;
        try {
          id = decodeURIComponent(targetUrl.hash.slice(1));
        } catch (_) {
          return;
        }
        const body = link.closest('.md-body');
        const target = [...body.querySelectorAll('[id]')].find((node) => node.id === id);
        if (target) {
          target.scrollIntoView({
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
              ? 'instant'
              : 'smooth',
            block: 'start',
          });
          return;
        }
      }
      if (onDocumentLink && !/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) {
        e.preventDefault();
        void onDocumentLink(href);
        return;
      }
    }
    const diagram = e.target.closest('.mdiagram');
    if (diagram) {
      const svgChild = diagram.querySelector('svg');
      if (svgChild) {
        const clone = svgChild.cloneNode(true);
        clone.removeAttribute('style');
        setZoomSvg(clone.outerHTML);
      }
      return;
    }
    const expand = e.target.closest('.mp-expand');
    if (expand) {
      setExpandedTable({ index: Number(expand.dataset.t), opener: expand });
    }
  }

  async function downloadAsset(button) {
    try {
      let blob;
      let filename;
      if (button.dataset.assetDownload === 'diagram') {
        const svg = button.parentElement.querySelector('svg').outerHTML;
        const diagrams = [...previewRef.current.querySelectorAll('.mdiagram')];
        const number = diagrams.indexOf(button.parentElement) + 1;
        blob = new Blob([svg], { type: 'image/svg+xml' });
        filename = `diagram-${number}.svg`;
      } else {
        const image = button.parentElement.querySelector('img');
        const source = image.getAttribute('src').startsWith('data:')
          ? image.getAttribute('src')
          : button.dataset.source;
        const response = await fetch(source);
        if (!response.ok) throw new Error('Image request failed');
        blob = await response.blob();
        filename = button.dataset.filename;
        if (filename.startsWith('image-')) {
          const extension = blob.type.split('/')[1]?.split('+')[0] || 'bin';
          filename = `${filename}.${extension}`;
        }
        filename = filename.replace(/[\\/:*?"<>|]/g, '_');
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (_) {
      onNotice?.("Can't download this image from its source");
    }
  }

  return (
    <main
      className="preview-page"
      style={{ ['--md-maxw']: widthVar }}
      ref={previewRef}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onPointerDown={onPointerDown}
    >
      <div className="preview-document">
        {mode === 'edit' ? (
          <div className="split">
            <div className="split-left">
              <CodeMirror
                value={text}
                onChange={(v) => setText(v)}
                extensions={extensions}
                theme={theme === 'dark' ? 'dark' : 'light'}
                height="100%"
              />
            </div>
            <div className="split-right">
              <div className="md-body" dangerouslySetInnerHTML={{ __html: html }} />
            </div>
          </div>
        ) : (
          <div className="md-body" dangerouslySetInnerHTML={{ __html: html }} />
        )}
      </div>

      {showBackToTop && (
        <button
          className="btn secondary icon-btn preview-back-to-top"
          type="button"
          aria-label="Back to top"
          title="Back to top"
          onClick={goToTop}
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            arrow_upward
          </span>
        </button>
      )}

      {expandedTable !== null && expandedHtml && (
        <TableModal
          tableHtml={expandedHtml}
          tableIndex={expandedTable.index}
          tableState={tableState}
          setTableState={setTableState}
          opener={expandedTable.opener}
          onClose={() => setExpandedTable(null)}
        />
      )}

      <ZoomModal svgHtml={zoomSvg} onClose={() => setZoomSvg(null)} />
    </main>
  );
}
