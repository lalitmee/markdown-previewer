import { describe, expect, it } from 'vitest';
import { buildBreadcrumbs, buildFolderOptions, matchesFolder } from '../folderFilter';

const SAMPLE_FILES = [
  { name: 'README.md', path: 'README.md' },
  { name: '01.md', path: 'samples/01.md' },
  { name: '02.md', path: 'samples/02.md' },
  { name: 'a.md', path: 'docs/export-samples/a.md' },
  { name: 'b.md', path: 'docs/export-samples/font-comparison/b.md' },
  { name: 'c.md', path: 'docs/plans/c.md' },
];

describe('folderFilter', () => {
  it('builds hierarchical folder options with recursive counts and root entry', () => {
    const options = buildFolderOptions(SAMPLE_FILES);
    expect(options.map((o) => [o.path, o.label, o.depth, o.count])).toEqual([
      ['', 'All folders', 0, 6],
      ['.', './ (root)', 0, 1],
      ['docs', 'docs/', 0, 3],
      ['docs/export-samples', 'export-samples/', 1, 2],
      ['docs/export-samples/font-comparison', 'font-comparison/', 2, 1],
      ['docs/plans', 'plans/', 1, 1],
      ['samples', 'samples/', 0, 2],
    ]);
  });

  it('matches all, root-only, and recursive subfolder paths without prefix collisions', () => {
    expect(matchesFolder('README.md', '')).toBe(true);
    expect(matchesFolder('README.md', '.')).toBe(true);
    expect(matchesFolder('samples/01.md', '.')).toBe(false);
    expect(matchesFolder('docs/plans/c.md', 'docs')).toBe(true);
    expect(matchesFolder('docs/export-samples/a.md', 'docs/export-samples')).toBe(true);
    expect(matchesFolder('docs-extra/a.md', 'docs')).toBe(false);
  });

  it('builds clickable breadcrumbs for root and nested folders', () => {
    expect(buildBreadcrumbs('repo', '')).toEqual([{ label: 'repo', path: '' }]);
    expect(buildBreadcrumbs('repo', '.')).toEqual([
      { label: 'repo', path: '' },
      { label: './ (root)', path: '.' },
    ]);
    expect(buildBreadcrumbs('repo', 'docs/export-samples')).toEqual([
      { label: 'repo', path: '' },
      { label: 'docs', path: 'docs' },
      { label: 'export-samples', path: 'docs/export-samples' },
    ]);
  });
});
