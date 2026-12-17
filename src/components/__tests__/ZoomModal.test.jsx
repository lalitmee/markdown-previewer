import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ZoomModal from '../ZoomModal.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_SVG = '<svg viewBox="0 0 400 200"><rect width="400" height="200" /></svg>';

describe('ZoomModal', () => {
  let host;
  let root;

  function renderModal(props) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
      root.render(<ZoomModal {...props} />);
    });
  }

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    host?.remove();
    host = null;
    root = null;
  });

  it('renders at 100% fit and scales vector SVG down to 10% and up to 1000%', () => {
    renderModal({ svgHtml: SAMPLE_SVG, onClose: vi.fn() });

    const pct = host.querySelector('.zoom-ctrl-pct');
    expect(pct.textContent).toBe('100%');

    const svg = host.querySelector('svg');
    expect(svg).toBeTruthy();
    const initialWidth = Number.parseFloat(svg.style.width);
    expect(initialWidth).toBeGreaterThan(0);

    // Zoom out repeatedly to the 10% floor
    const zoomOut = host.querySelector('button[aria-label="Zoom out"]');
    for (let i = 0; i < 12; i += 1) {
      act(() => {
        zoomOut.click();
      });
    }
    expect(pct.textContent).toBe('10%');
    expect(zoomOut.disabled).toBe(true);
    expect(Number.parseFloat(svg.style.width)).toBeLessThan(initialWidth);

    // Reset to 100%
    act(() => {
      host.querySelector('button[aria-label="Reset view"]').click();
    });
    expect(pct.textContent).toBe('100%');

    // Zoom in repeatedly up to 1000%
    const zoomIn = host.querySelector('button[aria-label="Zoom in"]');
    for (let i = 0; i < 20; i += 1) {
      act(() => {
        zoomIn.click();
      });
    }
    expect(pct.textContent).toBe('1000%');
    expect(zoomIn.disabled).toBe(true);
    expect(Number.parseFloat(svg.style.width)).toBeGreaterThanOrEqual(initialWidth * 9.5);
  });

  it('supports keyboard shortcuts for zoom, reset, and close', () => {
    const onClose = vi.fn();
    renderModal({ svgHtml: SAMPLE_SVG, onClose });

    const pct = host.querySelector('.zoom-ctrl-pct');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }));
    });
    expect(pct.textContent).toBe('125%');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }));
    });
    expect(pct.textContent).toBe('100%');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
