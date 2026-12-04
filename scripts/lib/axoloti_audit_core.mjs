import fs from 'node:fs';
import { INDEX_FILE, buildAxoCatalog, buildIndexCatalog, resolveObject, comparePorts, loadPortableModules } from './axoloti_catalog.mjs';

const entryKey = (entry) => entry.relativePath;


export function audit(axoRoot, requestedAxoRoot = axoRoot) {
  const index = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
  const axo = buildAxoCatalog(axoRoot);
  const ksoloti = buildIndexCatalog(index);

  const axoPaths = new Set(axo.entries.map(entryKey));
  const indexPaths = new Set(ksoloti.entries.map(entryKey));
  const axoIds = new Set(axo.entries.map((entry) => entry.id));
  const indexIds = new Set(ksoloti.entries.map((entry) => entry.id));

  const onlyAxo = axo.entries.filter((entry) => !indexPaths.has(entry.relativePath));
  const onlyIndex = ksoloti.entries.filter((entry) => !axoPaths.has(entry.relativePath));
  const matched = axo.entries.filter((entry) => indexPaths.has(entry.relativePath)).length;
  const sameIdDifferentPath = onlyAxo.filter((entry) => indexIds.has(entry.id));
  const indexSameIdDifferentPath = onlyIndex.filter((entry) => axoIds.has(entry.id));

  const portable = loadPortableModules().map((manifest) => {
    const type = manifest.export?.axoloti?.object ?? null;
    const axoMatches = type ? resolveObject(axo, type) : [];
    const indexMatches = type ? resolveObject(ksoloti, type) : [];
    const axoEntry = axoMatches[0] ?? null;
    const indexEntry = indexMatches[0] ?? null;
    let ports = null;
    if (axoEntry && indexEntry) ports = comparePorts(indexEntry, axoEntry);
    let status = 'neither';
    if (axoEntry && indexEntry) status = ports?.equal ? 'both-equal' : 'both-different';
    else if (indexEntry) status = 'index-only';
    else if (axoEntry) status = 'axo-only';
    return {
      moduleId: manifest.id,
      type,
      status,
      axoEntry,
      indexEntry,
      ports,
      axoMatches: axoMatches.length,
      indexMatches: indexMatches.length,
    };
  });

  return {
    axoRoot,
    requestedAxoRoot,
    axo,
    ksoloti,
    indexCount: index.length,
    axoCount: axo.entries.length,
    matched,
    onlyAxo,
    onlyIndex,
    sameIdDifferentPath,
    indexSameIdDifferentPath,
    portable,
  };
}

export function portableSummary(result) {
  const count = (status) => result.portable.filter((row) => row.status === status).length;
  return {
    total: result.portable.length,
    equal: count('both-equal'),
    different: count('both-different'),
    indexOnly: count('index-only'),
    axoOnly: count('axo-only'),
    neither: count('neither'),
  };
}

