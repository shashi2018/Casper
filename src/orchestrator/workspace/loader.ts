import * as fs from 'fs';
import * as path from 'path';
import { Firestore } from '@google-cloud/firestore';
import { WorkspaceBundle, WorkspaceFile } from './types';
import { getLogger } from '../../bot/utils/logger';

let FILES_DIR = path.join(__dirname, 'files');

const FILE_NAMES: Array<keyof Omit<WorkspaceBundle, 'concatenated'>> = [
  'identity', 'soul', 'tools', 'agents', 'user'
];

// FS bundle is cached after first load — files don't change at runtime
let fsCache: Omit<WorkspaceBundle, 'concatenated'> | null = null;

function readFsFile(name: string): WorkspaceFile {
  const filePath = path.join(FILES_DIR, `${name.toUpperCase()}.md`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Workspace file missing: ${path.basename(filePath)} (expected at ${filePath})`);
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  if (!content.trim()) {
    throw new Error(`Workspace file is empty: ${path.basename(filePath)}`);
  }
  return { content, version: 'fs-default', source: 'fs' };
}

function loadFsDefaults(): Omit<WorkspaceBundle, 'concatenated'> {
  if (fsCache) return fsCache;
  fsCache = {
    identity: readFsFile('identity'),
    soul:     readFsFile('soul'),
    tools:    readFsFile('tools'),
    agents:   readFsFile('agents'),
    user:     readFsFile('user'),
  };
  return fsCache;
}

async function fetchFirestoreOverride(
  db: Firestore,
  userId: string,
  name: string
): Promise<WorkspaceFile | null> {
  const logger = getLogger();
  try {
    const snap = await db
      .collection('users').doc(userId)
      .collection('workspace').doc(name)
      .get();

    if (!snap.exists) return null;

    const data = snap.data();
    if (!data || typeof data['content'] !== 'string' || !data['content'].trim()) return null;

    return {
      content: data['content'] as string,
      version: typeof data['version'] === 'string' ? data['version'] : snap.updateTime?.toMillis().toString() ?? 'firestore',
      source: 'firestore',
    };
  } catch (err) {
    // Firestore hiccup — log and fall back to FS default; never fail the request
    logger.error('Firestore workspace override read failed', {
      userId,
      name,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

function assemble(files: Omit<WorkspaceBundle, 'concatenated'>): string {
  return FILE_NAMES.map(k => files[k].content).join('\n\n');
}

/**
 * Load workspace for a user. FS defaults are cached; Firestore overrides are
 * fetched per-call and replace the corresponding FS file wholesale (no merging).
 *
 * @param userId  Used to look up Firestore overrides.
 * @param db      Optional Firestore client. When omitted, returns FS defaults only
 *                (useful during startup before DB is ready, and in tests).
 */
export async function loadWorkspace(userId: string, db?: Firestore): Promise<WorkspaceBundle> {
  const defaults = loadFsDefaults();

  if (!db) {
    return { ...defaults, concatenated: assemble(defaults) };
  }

  const overrides = await Promise.all(
    FILE_NAMES.map(name => fetchFirestoreOverride(db, userId, name))
  );

  const files = { ...defaults };
  FILE_NAMES.forEach((name, i) => {
    if (overrides[i]) {
      files[name] = overrides[i]!;
    }
  });

  return { ...files, concatenated: assemble(files) };
}

export function clearWorkspaceCache(): void {
  fsCache = null;
}

// Test-only helpers
export function _setFilesDir(dir: string): void {
  FILES_DIR = dir;
  fsCache = null;
}

export function _resetFilesDir(): void {
  FILES_DIR = path.join(__dirname, 'files');
  fsCache = null;
}
