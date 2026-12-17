/**
 * Folder tree & filtering utilities for the Library view.
 *
 * Selected folder conventions:
 *  - ''    : all folders (no filter)
 *  - '.'   : root-level files only (paths without '/')
 *  - 'a/b' : files inside folder 'a/b' (recursively, i.e. path.startsWith('a/b/'))
 */

export function matchesFolder(filePath, selectedFolder) {
  if (!selectedFolder) return true;
  if (selectedFolder === '.') return !filePath.includes('/');
  return filePath.startsWith(`${selectedFolder}/`);
}

export function buildFolderOptions(files) {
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
      counts.set(dirPath, (counts.get(dirPath) || 0) + 1);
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
