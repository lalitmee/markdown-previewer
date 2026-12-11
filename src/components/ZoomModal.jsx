/** biome-ignore-all lint/security/noDangerouslySetInnerHtml: The SVG is copied from Mermaid output already rendered in the preview. */
import { useEffect } from 'react';

export default function ZoomModal({ svgHtml, onClose }) {
  useEffect(() => {
    if (!svgHtml) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [svgHtml, onClose]);

  if (!svgHtml) return null;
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
      <div className="zoom-svg" dangerouslySetInnerHTML={{ __html: svgHtml }} />
    </div>
  );
}
