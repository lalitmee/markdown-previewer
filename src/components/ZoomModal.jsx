/** biome-ignore-all lint/security/noDangerouslySetInnerHtml: The SVG is copied from Mermaid output already rendered in the preview. */
/** biome-ignore-all lint/a11y/noStaticElementInteractions: The zoom stage handles pointer drag-to-pan and wheel-to-zoom gestures. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const MIN_SCALE = 0.1;
const MAX_SCALE = 10;

function clampScale(value) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(value * 100) / 100));
}

function stepScale(current, direction) {
  let delta = 0.25;
  if (current < 1 || (current === 1 && direction < 0)) {
    delta = 0.1;
  } else if (current >= 5 || (current === 5 && direction > 0)) {
    delta = 1;
  } else if (current >= 3 || (current === 3 && direction > 0)) {
    delta = 0.5;
  }
  return clampScale(current + direction * delta);
}

export default function ZoomModal({ svgHtml, onClose }) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef(null);
  const stageRef = useRef(null);
  const svgHostRef = useRef(null);
  const baseSizeRef = useRef(null);
  const viewRef = useRef({ scale: 1, offset: { x: 0, y: 0 } });
  viewRef.current = { scale, offset };

  const svgMarkup = useMemo(() => (svgHtml ? { __html: svgHtml } : null), [svgHtml]);

  const resetView = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!svgHtml) return;
    baseSizeRef.current = null;
    resetView();
  }, [svgHtml, resetView]);

  // Apply zoom directly to the SVG's vector width/height so browsers re-rasterize
  // crisp vector curves and text at any zoom level instead of stretching a 1x bitmap.
  useEffect(() => {
    if (!svgHtml) return;
    const svg = svgHostRef.current?.querySelector('svg');
    if (!svg) return;
    if (!baseSizeRef.current) {
      const vb = svg.viewBox?.baseVal;
      const rect = svg.getBoundingClientRect();
      const baseW = vb && vb.width > 0 ? vb.width : rect.width || 600;
      const baseH = vb && vb.height > 0 ? vb.height : rect.height || 400;
      // Fit comfortably within the 92vw x 86vh stage at 100% zoom, never upscaling past 1:1.
      const maxW = window.innerWidth * 0.84;
      const maxH = window.innerHeight * 0.76;
      const fit = Math.min(1, maxW / baseW, maxH / baseH);
      baseSizeRef.current = { width: baseW * fit, height: baseH * fit };
    }
    svg.style.width = `${Math.round(baseSizeRef.current.width * scale)}px`;
    svg.style.height = `${Math.round(baseSizeRef.current.height * scale)}px`;
    svg.style.maxWidth = 'none';
    svg.style.maxHeight = 'none';
  }, [svgHtml, scale]);

  useEffect(() => {
    if (!svgHtml) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') setScale((s) => stepScale(s, 1));
      else if (e.key === '-') setScale((s) => stepScale(s, -1));
      else if (e.key === '0') resetView();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [svgHtml, onClose, resetView]);

  if (!svgHtml || !svgMarkup) return null;

  function onWheel(e) {
    e.preventDefault();
    const { scale: prevScale, offset: prevOffset } = viewRef.current;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextScale = clampScale(prevScale * factor);
    if (nextScale === prevScale) return;

    const stage = stageRef.current;
    if (stage) {
      const rect = stage.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      const ratio = nextScale / prevScale;
      setOffset({
        x: dx - (dx - prevOffset.x) * ratio,
        y: dy - (dy - prevOffset.y) * ratio,
      });
    }
    setScale(nextScale);
  }

  function onStagePointerDown(e) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  }

  function onStagePointerMove(e) {
    const drag = dragRef.current;
    if (!drag) return;
    setOffset({
      x: drag.originX + (e.clientX - drag.startX),
      y: drag.originY + (e.clientY - drag.startY),
    });
  }

  function onStagePointerUp(e) {
    if (!dragRef.current) return;
    e.currentTarget.releasePointerCapture?.(dragRef.current.pointerId);
    dragRef.current = null;
    setDragging(false);
  }

  return (
    <div
      className="zoom-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Diagram preview"
    >
      <div
        ref={stageRef}
        className={`zoom-stage${dragging ? ' dragging' : ''}`}
        onWheel={onWheel}
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={onStagePointerUp}
        onPointerCancel={onStagePointerUp}
        onDoubleClick={resetView}
      >
        <div
          ref={svgHostRef}
          className="zoom-svg zoom-svg-interactive"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px)`,
          }}
          dangerouslySetInnerHTML={svgMarkup}
        />
      </div>

      <div className="zoom-controls" role="toolbar" aria-label="Diagram zoom controls">
        <button
          type="button"
          className="zoom-ctrl-btn"
          onClick={() => setScale((s) => stepScale(s, -1))}
          disabled={scale <= MIN_SCALE}
          title="Zoom out (-)"
          aria-label="Zoom out"
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            remove
          </span>
        </button>
        <button
          type="button"
          className="zoom-ctrl-pct"
          onClick={resetView}
          title="Reset zoom (0)"
          aria-label={`Zoom ${Math.round(scale * 100)}%, click to reset`}
        >
          {Math.round(scale * 100)}%
        </button>
        <button
          type="button"
          className="zoom-ctrl-btn"
          onClick={() => setScale((s) => stepScale(s, 1))}
          disabled={scale >= MAX_SCALE}
          title="Zoom in (+)"
          aria-label="Zoom in"
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            add
          </span>
        </button>
        <span className="zoom-ctrl-sep" aria-hidden="true" />
        <button
          type="button"
          className="zoom-ctrl-btn"
          onClick={resetView}
          title="Fit & center (0)"
          aria-label="Reset view"
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            center_focus_strong
          </span>
        </button>
        <button
          type="button"
          className="zoom-ctrl-btn"
          onClick={onClose}
          title="Close (Esc)"
          aria-label="Close diagram preview"
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            close
          </span>
        </button>
      </div>
    </div>
  );
}
