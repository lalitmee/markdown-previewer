import { escapeHtml } from './search';

// A card preview must never parse an entire document on the UI thread.
const EXCERPT_INPUT_LIMIT = 8192;
const EXCERPT_LENGTH = 240;

export function excerpt(text) {
  let prefix = text.slice(0, EXCERPT_INPUT_LIMIT).replace(/^\uFEFF/, '');
  const fmFence = /^(---|\+\+\+|;;;)[ \t]*\r?\n/.exec(prefix);
  if (fmFence) {
    const marker = fmFence[1];
    const closeRe =
      marker === '---'
        ? /\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/
        : new RegExp(`\\r?\\n${marker.replace(/[+]/g, '\\+')}[ \\t]*(?:\\r?\\n|$)`);
    const end = closeRe.exec(prefix.slice(fmFence[0].length - 1));
    if (!end) return '';
    prefix = prefix.slice(fmFence[0].length - 1 + end.index + end[0].length);
  }
  // Splitting also hides a fence that runs beyond the bounded prefix.
  const prose = prefix
    .split('```')
    .filter((_, index) => index % 2 === 0)
    .join(' ');
  return escapeHtml(
    prose
      // Exclude opening delimiters too, so unmatched runs cannot cause
      // quadratic backtracking by retrying the same suffix at every opener.
      .replace(/!?\[([^\][]*)\]\([^()]*\)/g, '$1')
      .replace(/<[^<>]*>/g, '')
      .replace(/[#*`>_~|]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, EXCERPT_LENGTH),
  );
}

export function createExcerptCache() {
  const entries = new Map();
  return (path, text) => {
    const previous = entries.get(path);
    if (previous?.text === text) return previous.html;
    const html = excerpt(text);
    entries.set(path, { text, html });
    return html;
  };
}
