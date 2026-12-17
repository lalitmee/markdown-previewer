import { act, createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Preview from '../Preview';

vi.mock('../../lib/fs-access', () => ({
  inlineImages: async (html) => html,
}));

const markdown = '| Name | Status |\n| --- | --- |\n| Alpha | Open |\n| Beta | Closed |';
let host;
let root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

function PreviewHarness({ entry }) {
  const [tableState, setTableState] = useState({});
  return createElement(Preview, {
    entry,
    text: markdown,
    setText: vi.fn(),
    tableState,
    setTableState,
    theme: 'light',
    folderHandle: null,
    mode: 'preview',
    editorFont: 'monospace',
    widthVar: '860px',
  });
}

function preview(entry) {
  return createElement(PreviewHarness, { entry, key: entry.path });
}

function setSearchValue(input, value) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

it('resizes and hides columns inline, shares the result with the dialog, and resets inline', async () => {
  await act(async () => root.render(preview({ path: 'one.md' })));
  const documentBody = host.querySelector('.preview-document');
  documentBody.querySelectorAll('thead th').forEach((header) => {
    header.getBoundingClientRect = () => ({ width: 100 });
  });
  const handle = documentBody.querySelector('.mp-resize');
  await act(async () => {
    handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 155 }));
    window.dispatchEvent(new MouseEvent('pointerup'));
  });
  expect(documentBody.querySelector('col').style.width).toBe('155px');
  await act(async () => documentBody.querySelector('[aria-label="Hide column Status"]').click());
  expect(documentBody.querySelector('.mp-chip').textContent).toBe('Status');

  await act(async () => documentBody.querySelector('.mp-expand').click());
  expect(host.querySelector('.table-dialog col').style.width).toBe('155px');
  expect(host.querySelector('.table-dialog .mp-col-hidden')).not.toBeNull();
  await act(async () => host.querySelector('.table-dialog-close').click());

  const reset = documentBody.querySelector('.mp-table-reset');
  await act(async () => reset.click());
  expect(reset.hidden).toBe(true);
  expect(documentBody.querySelector('col').style.width).toBe('');
  expect(documentBody.querySelector('.mp-col-hidden')).toBeNull();
});

describe('expanded table', () => {
  it('groups the row count before search and close controls on the right', async () => {
    await act(async () => root.render(preview({ path: 'one.md', handle: {} })));
    await act(async () => host.querySelector('.mp-expand').click());

    const actions = host.querySelector('.table-dialog-actions');
    expect(actions).not.toBeNull();
    expect(Array.from(actions.children).map((node) => node.className)).toEqual([
      'table-dialog-count',
      'table-dialog-align',
      'mp-filter-search table-dialog-search',
      'table-dialog-close',
    ]);
  });

  it('toggles all filter values with one button', async () => {
    await act(async () => root.render(preview({ path: 'one.md', handle: {} })));
    await act(async () => host.querySelector('.mp-expand').click());
    await act(async () => host.querySelector('[aria-label="Filter column Name"]').click());

    const toggle = host.querySelector('.mp-filter-menu-actions button');
    expect(host.querySelectorAll('.mp-filter-menu-actions button')).toHaveLength(1);
    expect(toggle.textContent).toContain('Select none');
    await act(async () => toggle.click());
    expect(toggle.textContent).toContain('Select all');
    expect(host.querySelectorAll('.mp-filter-values input:checked')).toHaveLength(0);
    await act(async () => toggle.click());
    expect(toggle.textContent).toContain('Select none');
    expect(host.querySelectorAll('.mp-filter-values input:checked')).toHaveLength(2);
  });

  it('plays the closing state before removing the dialog when motion is allowed', async () => {
    const previousMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn(() => ({ matches: false }));
    vi.useFakeTimers();
    try {
      await act(async () => root.render(preview({ path: 'one.md', handle: {} })));
      await act(async () => host.querySelector('.mp-expand').click());
      await act(async () => host.querySelector('.table-dialog-close').click());
      expect(host.querySelector('.table-overlay.is-closing')).not.toBeNull();
      await act(async () => vi.advanceTimersByTime(180));
      expect(host.querySelector('[role="dialog"]')).toBeNull();
    } finally {
      vi.useRealTimers();
      window.matchMedia = previousMatchMedia;
    }
  });

  it('resets filters and hidden columns while keeping the dialog open', async () => {
    await act(async () => root.render(preview({ path: 'one.md', handle: {} })));
    await act(async () => host.querySelector('.mp-expand').click());
    expect(host.querySelector('.table-dialog-reset')).toBeNull();
    await act(async () => host.querySelector('[aria-label="Filter column Name"]').click());
    const beta = Array.from(host.querySelectorAll('.mp-filter-values label')).find(
      (label) => label.textContent === 'Beta',
    );
    await act(async () => beta.querySelector('input').click());
    await act(async () => host.querySelector('.mp-filter-menu-footer button:last-child').click());
    expect(host.querySelector('.table-dialog-reset')).not.toBeNull();
    await act(async () =>
      host.querySelector('.table-dialog [aria-label="Hide column Status"]').click(),
    );
    const search = host.querySelector('[aria-label="Search all table cells"]');
    await act(async () => setSearchValue(search, 'closed'));
    expect(host.querySelector('.table-dialog-count').textContent).toBe(
      '0 of 2 rows · 1 column hidden',
    );

    await act(async () => host.querySelector('.table-dialog-reset').click());
    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="Search all table cells"]').value).toBe('');
    expect(host.querySelector('.table-dialog-count').textContent).toBe('2 of 2 rows');
    expect(host.querySelector('.mp-row-filtered')).toBeNull();
    expect(host.querySelector('.mp-col-hidden')).toBeNull();
    expect(host.querySelector('.mp-table-summary').textContent).toBe('');
    expect(host.querySelector('.table-dialog-reset')).toBeNull();
  });

  it('searches all cells case-insensitively and updates the visible count', async () => {
    await act(async () => root.render(preview({ path: 'one.md', handle: {} })));
    await act(async () => host.querySelector('.mp-expand').click());

    const input = host.querySelector('[aria-label="Search all table cells"]');
    expect(input).not.toBeNull();
    await act(async () => setSearchValue(input, 'aLpH'));

    expect(host.querySelector('.table-dialog-count').textContent).toBe('1 of 2 rows');
    expect(host.querySelectorAll('.table-dialog tbody tr:not(.mp-row-filtered)')).toHaveLength(1);
    expect(
      host.querySelector('.table-dialog tbody tr:not(.mp-row-filtered)').textContent,
    ).toContain('Alpha');
  });

  it('matches cells in hidden columns', async () => {
    await act(async () => root.render(preview({ path: 'one.md', handle: {} })));
    await act(async () => host.querySelector('.mp-expand').click());
    await act(async () =>
      host.querySelector('.table-dialog [aria-label="Hide column Status"]').click(),
    );

    const input = host.querySelector('[aria-label="Search all table cells"]');
    await act(async () => setSearchValue(input, 'closed'));

    expect(host.querySelector('.table-dialog-count').textContent).toBe(
      '1 of 2 rows · 1 column hidden',
    );
    expect(
      host.querySelector('.table-dialog tbody tr:not(.mp-row-filtered)').textContent,
    ).toContain('Beta');
  });

  it('composes search with column filters', async () => {
    await act(async () => root.render(preview({ path: 'one.md', handle: {} })));
    await act(async () => host.querySelector('.mp-expand').click());
    await act(async () => host.querySelector('[aria-label="Filter column Name"]').click());
    const beta = Array.from(host.querySelectorAll('.mp-filter-values label')).find(
      (label) => label.textContent === 'Beta',
    );
    await act(async () => beta.querySelector('input').click());
    await act(async () => host.querySelector('.mp-filter-menu-footer button:last-child').click());

    const input = host.querySelector('[aria-label="Search all table cells"]');
    await act(async () => setSearchValue(input, 'closed'));

    expect(host.querySelector('.table-dialog-count').textContent).toBe('0 of 2 rows');
    expect(host.querySelectorAll('.table-dialog tbody tr:not(.mp-row-filtered)')).toHaveLength(0);
  });

  it('filters in the dialog, reflects the result in the document, and clears on file change', async () => {
    await act(async () => root.render(preview({ path: 'one.md', handle: {} })));
    expect(host.querySelector('.preview-document .mp-filter')).toBeNull();

    await act(async () => host.querySelector('.mp-expand').click());
    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => host.querySelector('[aria-label="Filter column Name"]').click());
    const beta = Array.from(host.querySelectorAll('.mp-filter-values label')).find(
      (label) => label.textContent === 'Beta',
    );
    await act(async () => beta.querySelector('input').click());
    await act(async () => host.querySelector('.mp-filter-menu-footer button:last-child').click());

    const documentRows = host.querySelectorAll('.preview-document tbody tr');
    expect(documentRows[0].classList.contains('mp-row-filtered')).toBe(false);
    expect(documentRows[1].classList.contains('mp-row-filtered')).toBe(true);
    expect(host.querySelector('.table-dialog-count').textContent).toBe('1 of 2 rows');
    await act(async () =>
      setSearchValue(host.querySelector('[aria-label="Search all table cells"]'), 'alpha'),
    );
    await act(async () => host.querySelector('.table-dialog-close').click());
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(host.querySelector('.mp-table-summary').textContent).toBe('1 of 2 rows');

    await act(async () => host.querySelector('.mp-expand').click());
    expect(host.querySelector('.table-dialog-count').textContent).toBe('1 of 2 rows');
    expect(host.querySelector('[aria-label="Search all table cells"]').value).toBe('');
    await act(async () =>
      host.querySelector('.table-dialog [aria-label="Hide column Status"]').click(),
    );
    expect(
      host.querySelectorAll('.preview-document thead th')[1].classList.contains('mp-col-hidden'),
    ).toBe(true);
    await act(async () => host.querySelector('.table-dialog-close').click());
    expect(host.querySelector('.mp-table-summary').textContent).toBe(
      '1 of 2 rows · 1 column hidden',
    );

    await act(async () => root.render(preview({ path: 'two.md', handle: {} })));
    expect(host.querySelector('.mp-row-filtered')).toBeNull();
    expect(host.querySelector('.mp-col-hidden')).toBeNull();
    expect(host.querySelector('.mp-table-summary').textContent).toBe('');
  });
});
