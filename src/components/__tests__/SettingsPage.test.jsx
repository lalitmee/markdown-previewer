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
  it('renders sidebar navigation in order: Appearance, Preview, History, Excluded paths', () => {
    const c = container(render());
    const navButtons = Array.from(c.querySelectorAll('.settings-nav-item'));
    expect(navButtons.map((b) => b.querySelector('span:last-child').textContent)).toEqual([
      'Appearance',
      'Preview',
      'Library',
      'History',
      'Excluded paths',
    ]);
    expect(navButtons[0].getAttribute('aria-current')).toBe('page');
  });

  it('offers recent-item limits as an accessible segmented control in the History section', () => {
    const c = container(render({ historyLimit: 10, initialSection: 'history' }));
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

  it('renders no in-card back button, plus input and type toggle in Excluded paths', () => {
    const c = container(render({ initialSection: 'excludes' }));
    expect(c.querySelector('[aria-label="Back"]')).toBeNull();
    expect(c.querySelector('input')).not.toBeNull();
    expect(c.querySelector('[aria-label="Name pattern"]')).not.toBeNull();
    expect(c.querySelector('[aria-label="Regex pattern"]')).not.toBeNull();
    expect(c.querySelector('[aria-label="Add exclusion"]')).toBeNull();
  });

  it('shows a no-exclusions message when the list is empty', () => {
    expect(
      container(render({ initialSection: 'excludes' })).querySelector('.settings-empty'),
    ).not.toBeNull();
  });

  it('renders one chip per rule', () => {
    const c = container(
      render({
        initialSection: 'excludes',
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

  it('keeps the reset exclusions button enabled even when the list is empty', () => {
    const c = container(render({ initialSection: 'excludes' }));
    const reset = c.querySelector('.settings-reset');
    expect(reset).not.toBeNull();
    expect(reset.getAttribute('disabled')).toBeNull();
    expect(c.textContent).toContain('Reset exclusions');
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
          initialSection: 'preview',
          onThemeSelect: () => {},
          onAccentSelect: () => {},
          onFrontMatterStyleSelect,
          onAdd: () => {},
          onRemove: () => {},
          onReset: () => {},
        }),
      );
    });

    const trigger = host.querySelector('button[aria-label="Front matter style"]');
    expect(trigger).not.toBeNull();
    expect(trigger.textContent).toContain('Properties');

    await act(async () => trigger.click());
    const cardOption = Array.from(host.querySelectorAll('[role="option"]')).find((opt) =>
      opt.textContent.includes('Card'),
    );
    await act(async () => cardOption.click());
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

  it('switches to Preview tab and supports live plan preview and global reset confirmation', async () => {
    const onPlanStyleSelect = vi.fn();
    const onResetAll = vi.fn();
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
          onResetAll,
        }),
      );
    });

    expect(host.querySelector('[aria-label="Front matter style"]')).toBeNull();

    const previewNav = Array.from(host.querySelectorAll('.settings-nav-item')).find((b) =>
      b.textContent.includes('Preview'),
    );
    await act(async () => previewNav.click());

    const previewSection = host.querySelector('.settings-panel .settings-section');
    expect(previewSection?.querySelector('[aria-label="Front matter style"]')).not.toBeNull();
    expect(
      previewSection?.querySelector('[aria-label="Plan tasks preview"] .plan--checklist'),
    ).not.toBeNull();

    const planTrigger = previewSection.querySelector('button[aria-label="Plan tasks style"]');
    expect(planTrigger).not.toBeNull();
    expect(planTrigger.textContent).toContain('Checklist');

    await act(async () => planTrigger.click());
    const boardOption = Array.from(previewSection.querySelectorAll('[role="option"]')).find((opt) =>
      opt.textContent.includes('Board'),
    );
    await act(async () => boardOption.click());
    expect(onPlanStyleSelect).toHaveBeenCalledWith('board');

    await act(async () => host.querySelector('.settings-reset-all-btn').click());
    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    expect(onResetAll).not.toHaveBeenCalled();
    await act(async () => host.querySelector('.settings-modal-cancel').click());
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(onResetAll).not.toHaveBeenCalled();

    await act(async () => host.querySelector('.settings-reset-all-btn').click());
    await act(async () => host.querySelector('.settings-modal-confirm').click());
    expect(onResetAll).toHaveBeenCalledOnce();
    expect(host.querySelector('[role="dialog"]')).toBeNull();

    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  it('exposes all Library controls in the Library settings tab', async () => {
    const onViewModeSelect = vi.fn();
    const onLibraryLayoutChange = vi.fn();
    const host = document.createElement('div');
    const root = createRoot(host);
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;

    await act(async () => {
      root.render(
        createElement(SettingsPage, {
          rules: [],
          theme: 'light',
          accent: null,
          initialSection: 'library',
          onThemeSelect: () => {},
          onAccentSelect: () => {},
          onViewModeSelect,
          onLibraryLayoutChange,
          onAdd: () => {},
          onRemove: () => {},
          onReset: () => {},
        }),
      );
    });

    expect(host.querySelector('[aria-label="Folder filter mode"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="Default sort order"]')).not.toBeNull();
    await act(async () => host.querySelector('[aria-label="List view"]').click());
    expect(onViewModeSelect).toHaveBeenCalledWith('list');

    await act(async () => host.querySelector('input[aria-label="Document excerpts"]').click());
    expect(onLibraryLayoutChange).toHaveBeenCalledWith('excerpts', false);

    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  it('renders auto-refresh on focus toggle and calls onAutoRefreshOnFocusChange', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement('div');
    const root = createRoot(host);
    const onAutoRefreshOnFocusChange = vi.fn();

    await act(async () => {
      root.render(
        createElement(SettingsPage, {
          rules: [],
          theme: 'system',
          accent: null,
          initialSection: 'library',
          autoRefreshOnFocus: true,
          onAutoRefreshOnFocusChange,
          onThemeSelect: () => {},
          onAccentSelect: () => {},
          onAdd: () => {},
          onRemove: () => {},
          onReset: () => {},
        }),
      );
    });

    const toggle = host.querySelector('input[aria-label="Auto-refresh on focus"]');
    expect(toggle).not.toBeNull();
    expect(toggle.checked).toBe(true);
    await act(async () => toggle.click());
    expect(onAutoRefreshOnFocusChange).toHaveBeenCalledWith(false);

    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });
});
