/**
 * Folder tree & filtering utilities for the Library view.
 *
 * Selected folder conventions:
 *  - ''    : all folders (no filter)
 *  - '.'   : root-level files only (paths without '/')
 *  - 'a/b' : files inside folder 'a/b' (recursively, i.e. path.startsWith('a/b/'))
 */

export const DEFAULT_FOLDER_FILTER_MODE = 'recursive';

export const FOLDER_FILTER_MODES = [
  {
    key: 'recursive',
    label: 'Include subfolders',
    icon: 'account_tree',
    title: 'Show files from the selected folder and all nested subfolders',
  },
  {
    key: 'direct',
    label: 'Direct files only',
    icon: 'folder',
    title: 'Show only files directly inside the selected folder',
  },
  {
    key: 'hidden',
    label: 'Hidden',
    icon: 'visibility_off',
    title: 'Hide the folder filter from the library toolbar',
  },
];

const VALID_FOLDER_FILTER_MODES = new Set(FOLDER_FILTER_MODES.map((m) => m.key));

export function normalizeFolderFilterMode(mode) {
  return VALID_FOLDER_FILTER_MODES.has(mode) ? mode : DEFAULT_FOLDER_FILTER_MODE;
}

export function matchesFolder(filePath, selectedFolder, { recursive = true } = {}) {
  if (!selectedFolder) return true;
  if (selectedFolder === '.') return !filePath.includes('/');
  if (!filePath.startsWith(`${selectedFolder}/`)) return false;
  if (recursive) return true;
  const remainder = filePath.slice(selectedFolder.length + 1);
  return !remainder.includes('/');
}

export function buildFolderOptions(files, { recursive = true } = {}) {
  let rootCount = 0;
  const counts = new Map();

  for (const file of files) {
    const parts = String(file.path || '').split('/');
    if (parts.length <= 1) {
      rootCount += 1;
      continue;
    }
    const dirParts = parts.slice(0, -1);
    for (let i = 0; i < dirParts.length; i++) {
      const dirPath = dirParts.slice(0, i + 1).join('/');
      if (!counts.has(dirPath)) counts.set(dirPath, 0);
      if (recursive || i === dirParts.length - 1) {
        counts.set(dirPath, counts.get(dirPath) + 1);
      }
    }
  }

  // Sort hierarchically so child folders always appear directly under their parent.
  const sortedDirs = [...counts.keys()].sort((a, b) => {
    const aParts = a.split('/');
    const bParts = b.split('/');
    const len = Math.min(aParts.length, bParts.length);
    for (let i = 0; i < len; i++) {
      const cmp = aParts[i].localeCompare(bParts[i]);
      if (cmp !== 0) return cmp;
    }
    return aParts.length - bParts.length;
  });

  const options = [
    {
      path: '',
      label: 'All folders',
      shortLabel: 'All folders',
      depth: 0,
      count: files.length,
    },
  ];

  if (rootCount > 0) {
    options.push({
      path: '.',
      label: './ (root)',
      shortLabel: './ (root)',
      depth: 0,
      count: rootCount,
    });
  }

  for (const dirPath of sortedDirs) {
    const parts = dirPath.split('/');
    options.push({
      path: dirPath,
      label: `${parts[parts.length - 1]}/`,
      shortLabel: `${dirPath}/`,
      depth: parts.length - 1,
      count: counts.get(dirPath),
    });
  }

  return options;
}

export function buildBreadcrumbs(folderName, selectedFolder) {
  const rootLabel = folderName || 'All files';
  const crumbs = [{ label: rootLabel, path: '' }];
  if (!selectedFolder) return crumbs;
  if (selectedFolder === '.') {
    crumbs.push({ label: './ (root)', path: '.' });
    return crumbs;
  }
  const parts = selectedFolder.split('/').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    crumbs.push({
      label: parts[i],
      path: parts.slice(0, i + 1).join('/'),
    });
  }
  return crumbs;
}
