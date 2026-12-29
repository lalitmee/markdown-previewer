export function canRefreshEntry(entry) {
  return Boolean(entry?.handle && typeof entry.handle.getFile === 'function');
}

export function canRefreshFolder(folder) {
  return Boolean(folder?.handle && typeof folder.handle.values === 'function');
}

export function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = String(target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  if (typeof target.closest === 'function' && target.closest('[contenteditable="true"]')) {
    return true;
  }
  return false;
}

export function diffFolderFiles(prevFiles, nextFiles, prevCache, { forceAll = false } = {}) {
  const prevByPath = new Map((prevFiles || []).map((file) => [file.path, file]));
  const nextPaths = new Set((nextFiles || []).map((file) => file.path));

  const changedFiles = [];
  let addedCount = 0;
  let modifiedCount = 0;
  let removedCount = 0;

  for (const prev of prevFiles || []) {
    if (!nextPaths.has(prev.path)) removedCount += 1;
  }

  for (const next of nextFiles || []) {
    const prev = prevByPath.get(next.path);
    const inCache = Boolean(prevCache?.has(next.path));
    if (!prev) {
      addedCount += 1;
      changedFiles.push(next);
      continue;
    }

    const metaChanged = prev.lastModified !== next.lastModified || prev.size !== next.size;
    const unknownMetaForce = forceAll && (next.lastModified == null || prev.lastModified == null);
    if (!inCache || metaChanged || unknownMetaForce) {
      if (metaChanged) modifiedCount += 1;
      changedFiles.push(next);
    }
  }

  const hasChanges = addedCount > 0 || removedCount > 0 || modifiedCount > 0;
  return {
    changedFiles,
    addedCount,
    removedCount,
    modifiedCount,
    hasChanges,
  };
}
