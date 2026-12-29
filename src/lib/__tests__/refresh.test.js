import { describe, expect, it } from 'vitest';
import { canRefreshEntry, canRefreshFolder, diffFolderFiles, isEditableTarget } from '../refresh';

describe('refresh helpers', () => {
  it('detects refreshable file entries and folders', () => {
    expect(canRefreshEntry({ handle: { getFile: () => {} } })).toBe(true);
    expect(canRefreshEntry({ handle: null, source: 'paste' })).toBe(false);
    expect(canRefreshEntry(null)).toBe(false);

    expect(canRefreshFolder({ handle: { values: () => {} } })).toBe(true);
    expect(canRefreshFolder({ handle: null })).toBe(false);
    expect(canRefreshFolder(null)).toBe(false);
  });

  it('identifies editable keyboard targets', () => {
    expect(isEditableTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'textarea' })).toBe(true);
    expect(isEditableTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', closest: () => ({}) })).toBe(true);
    expect(isEditableTarget({ tagName: 'BODY', isContentEditable: false })).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  it('diffs added, modified, removed, and unchanged folder files', () => {
    const prev = [
      { path: 'a.md', lastModified: 100, size: 10 },
      { path: 'b.md', lastModified: 200, size: 20 },
      { path: 'removed.md', lastModified: 300, size: 30 },
    ];
    const next = [
      { path: 'a.md', lastModified: 100, size: 10 },
      { path: 'b.md', lastModified: 250, size: 22 },
      { path: 'added.md', lastModified: 400, size: 40 },
    ];
    const cache = new Map([
      ['a.md', '# A'],
      ['b.md', '# B'],
      ['removed.md', '# Gone'],
    ]);

    const diff = diffFolderFiles(prev, next, cache);
    expect(diff.addedCount).toBe(1);
    expect(diff.modifiedCount).toBe(1);
    expect(diff.removedCount).toBe(1);
    expect(diff.hasChanges).toBe(true);
    expect(diff.changedFiles.map((f) => f.path)).toEqual(['b.md', 'added.md']);
  });

  it('reports no changes when metadata and cache match', () => {
    const files = [{ path: 'a.md', lastModified: 100, size: 10 }];
    const cache = new Map([['a.md', '# A']]);

    const diff = diffFolderFiles(files, files, cache);
    expect(diff.hasChanges).toBe(false);
    expect(diff.changedFiles).toEqual([]);
  });

  it('re-reads files with unknown lastModified when forceAll is true', () => {
    const files = [{ path: 'a.md', lastModified: null, size: null }];
    const cache = new Map([['a.md', '# A']]);

    expect(diffFolderFiles(files, files, cache).changedFiles).toEqual([]);
    expect(diffFolderFiles(files, files, cache, { forceAll: true }).changedFiles).toEqual(files);
  });
});
