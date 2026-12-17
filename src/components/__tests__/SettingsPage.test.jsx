import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ACCENT_PRESETS } from '../../lib/accent';
import SettingsPage from '../SettingsPage';

function render(props = {}) {
  return renderToStaticMarkup(
    createElement(SettingsPage, {
      rules: [],
      theme: 'light',
      accent: null,
      historyLimit: 20,
      onThemeSelect: () => {},
      onAccentSelect: () => {},
      onHistoryLimitSelect: () => {},
      onAdd: () => {},
      onRemove: () => {},
      onReset: () => {},
      ...props,
    }),
  );
}

function container(html) {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
}

describe('SettingsPage', () => {
  it('offers recent-item limits as an accessible segmented control', () => {
    const c = container(render({ historyLimit: 10 }));
    const group = c.querySelector('[aria-label="Recent items limit"]');
    expect(group.getAttribute('role')).toBe('group');
    expect(Array.from(group.querySelectorAll('button'), (button) => button.textContent)).toEqual([
      '5',
      '10',
      '20',
      '50',
    ]);
    expect(group.querySelector('[aria-pressed="true"]').textContent).toBe('10');
  });

  it('renders no in-card back button, plus input and type toggle (Enter adds, no Add button)', () => {
    const c = container(render());
    expect(c.querySelector('[aria-label="Back"]')).toBeNull();
    expect(c.querySelector('input')).not.toBeNull();
    expect(c.querySelector('[aria-label="Name pattern"]')).not.toBeNull();
    expect(c.querySelector('[aria-label="Regex pattern"]')).not.toBeNull();
    expect(c.querySelector('[aria-label="Add exclusion"]')).toBeNull();
  });

  it('shows a no-exclusions message when the list is empty', () => {
    expect(container(render()).querySelector('.settings-empty')).not.toBeNull();
  });

  it('renders one chip per rule', () => {
    const c = container(
      render({
        rules: [
          { type: 'name', value: 'node_modules' },
          { type: 'regex', value: '^docs/private/' },
        ],
      }),
    );
    expect(c.querySelectorAll('.settings-chip').length).toBe(2);
    expect(c.querySelector('.settings-chip').textContent).toContain('node_modules');
  });

  it('renders an appearance section with a theme toggle', () => {
    const c = container(render());
    expect(c.querySelector('.settings-section .settings-row')).not.toBeNull();
    expect(c.querySelector('[aria-label="Theme"]')).not.toBeNull();
  });

  it('renders system, light, and dark theme icons in one segmented toggle', () => {
    const c = container(render());
    const group = c.querySelector('[aria-label="Theme"]');
    expect(group).not.toBeNull();
    expect(group.querySelectorAll('button').length).toBe(3);
    expect(group.querySelector('[aria-label="System theme"]')).not.toBeNull();
    expect(group.querySelector('[aria-label="Light theme"]')).not.toBeNull();
    expect(group.querySelector('[aria-label="Dark theme"]')).not.toBeNull();
  });

  it('marks the selected theme with aria-pressed', () => {
    const c = container(render({ theme: 'system' }));
    expect(c.querySelector('[aria-label="System theme"]').getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(c.querySelector('[aria-label="Light theme"]').getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(c.querySelector('[aria-label="Dark theme"]').getAttribute('aria-pressed')).toBe('false');
  });

  it('keeps the reset button enabled even when the list is empty', () => {
    const c = container(render());
    const reset = c.querySelector('.settings-reset');
    expect(reset).not.toBeNull();
    expect(reset.getAttribute('disabled')).toBeNull();
    expect(c.textContent).toContain('Reset to defaults');
  });

  it('renders accent presets and a free color picker', () => {
    const c = container(render());
    expect(c.textContent).toContain('Accent color');
    const group = c.querySelector('[aria-label="Accent color presets"]');
    expect(group).not.toBeNull();
    const swatches = group.querySelectorAll('.accent-swatch');
    expect(swatches.length).toBe(ACCENT_PRESETS.length);
    for (const hex of ACCENT_PRESETS) {
      expect(group.querySelector(`[aria-label="Accent color ${hex}"]`)).not.toBeNull();
    }
    const picker = group.querySelector('input[type="color"]');
    expect(picker).not.toBeNull();
    expect(picker.getAttribute('aria-label')).toBe('Custom accent color');
  });

  it('marks the active accent preset with aria-pressed', () => {
    const c = container(render({ accent: '#188038' }));
    expect(
      c.querySelector('[aria-label="Accent color #188038"]').getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      c.querySelector('[aria-label="Accent color #1a73e8"]').getAttribute('aria-pressed'),
    ).toBe('false');
  });

  it('fires onAccentSelect when a preset is clicked', async () => {
    const onAccentSelect = vi.fn();
    const host = document.createElement('div');
    const root = createRoot(host);
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;

    await act(async () => {
      root.render(
        createElement(SettingsPage, {
          rules: [],
          theme: 'light',
          accent: null,
          onThemeSelect: () => {},
          onAccentSelect,
          onAdd: () => {},
          onRemove: () => {},
          onReset: () => {},
        }),
      );
    });

    const swatch = host.querySelector('[aria-label="Accent color #d93025"]');
    await act(async () => swatch.click());
    expect(onAccentSelect).toHaveBeenCalledWith('#d93025');

    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  it('renders front matter style options and calls onFrontMatterStyleSelect', async () => {
    const onFrontMatterStyleSelect = vi.fn();
    const host = document.createElement('div');
    const root = createRoot(host);
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;

    await act(async () => {
      root.render(
        createElement(SettingsPage, {
          rules: [],
          theme: 'light',
          accent: null,
          frontMatterStyle: 'properties',
          onThemeSelect: () => {},
          onAccentSelect: () => {},
          onFrontMatterStyleSelect,
          onAdd: () => {},
          onRemove: () => {},
          onReset: () => {},
        }),
      );
    });

    const group = host.querySelector('[aria-label="Front matter style"]');
    expect(group).not.toBeNull();
    expect(
      group
        .querySelector('[aria-label="Front matter style: Properties"]')
        .getAttribute('aria-pressed'),
    ).toBe('true');

    await act(async () => {
      group.querySelector('[aria-label="Front matter style: Card"]').click();
    });
    expect(onFrontMatterStyleSelect).toHaveBeenCalledWith('card');

    expect(
      host.querySelector('[aria-label="Front matter preview"] .mp-fm--properties'),
    ).not.toBeNull();

    await act(async () => {
      root.render(
        createElement(SettingsPage, {
          rules: [],
          theme: 'light',
          accent: null,
          frontMatterStyle: 'banner',
          onThemeSelect: () => {},
          onAccentSelect: () => {},
          onFrontMatterStyleSelect,
          onAdd: () => {},
          onRemove: () => {},
          onReset: () => {},
        }),
      );
    });
    expect(host.querySelector('[aria-label="Front matter preview"] .mp-fm--banner')).not.toBeNull();

    await act(async () => {
      root.render(
        createElement(SettingsPage, {
          rules: [],
          theme: 'light',
          accent: null,
          frontMatterStyle: 'hidden',
          onThemeSelect: () => {},
          onAccentSelect: () => {},
          onFrontMatterStyleSelect,
          onAdd: () => {},
          onRemove: () => {},
          onReset: () => {},
        }),
      );
    });
    expect(host.querySelector('[aria-label="Front matter preview"] .mp-fm')).toBeNull();
    expect(host.querySelector('.frontmatter-preview-empty')?.textContent).toContain('hidden');

    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  it('places Front matter and Plan tasks in a dedicated Preview section with live plan preview', async () => {
    const onPlanStyleSelect = vi.fn();
    const host = document.createElement('div');
    const root = createRoot(host);
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;

    await act(async () => {
      root.render(
        createElement(SettingsPage, {
          rules: [],
          theme: 'light',
          accent: null,
          frontMatterStyle: 'properties',
          planStyle: 'checklist',
          onThemeSelect: () => {},
          onAccentSelect: () => {},
          onFrontMatterStyleSelect: () => {},
          onPlanStyleSelect,
          onAdd: () => {},
          onRemove: () => {},
          onReset: () => {},
        }),
      );
    });

    const sections = Array.from(host.querySelectorAll('.settings-section'));
    const appearanceSection = sections.find(
      (s) => s.querySelector('h2')?.textContent === 'Appearance',
    );
    const previewSection = sections.find((s) => s.querySelector('h2')?.textContent === 'Preview');
    expect(appearanceSection?.querySelector('[aria-label="Front matter style"]')).toBeNull();
    expect(previewSection?.querySelector('[aria-label="Front matter style"]')).not.toBeNull();
    expect(previewSection?.querySelector('[aria-label="Plan tasks style"]')).not.toBeNull();
    expect(
      previewSection?.querySelector('[aria-label="Plan tasks preview"] .plan--checklist'),
    ).not.toBeNull();

    await act(async () => {
      previewSection.querySelector('[aria-label="Plan tasks style: Board"]').click();
    });
    expect(onPlanStyleSelect).toHaveBeenCalledWith('board');

    await act(async () => {
      root.render(
        createElement(SettingsPage, {
          rules: [],
          theme: 'light',
          accent: null,
          frontMatterStyle: 'properties',
          planStyle: 'board',
          onThemeSelect: () => {},
          onAccentSelect: () => {},
          onFrontMatterStyleSelect: () => {},
          onPlanStyleSelect,
          onAdd: () => {},
          onRemove: () => {},
          onReset: () => {},
        }),
      );
    });
    expect(host.querySelector('[aria-label="Plan tasks preview"] .plan--board')).not.toBeNull();

    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });
});
