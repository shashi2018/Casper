import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { loadWorkspace, clearWorkspaceCache, _setFilesDir, _resetFilesDir } from '../../../src/orchestrator/workspace/loader';
import { Firestore } from '@google-cloud/firestore';

// Minimal Firestore stub
function makeDb(overrides: Record<string, Record<string, unknown> | null>): Firestore {
  return {
    collection: (_col: string) => ({
      doc: (userId: string) => ({
        collection: (_sub: string) => ({
          doc: (name: string) => ({
            get: async () => {
              const data = overrides[`${userId}/${name}`] ?? null;
              return {
                exists: data !== null,
                data: () => data,
                updateTime: data ? { toMillis: () => 1714000000000 } : undefined,
              };
            },
          }),
        }),
      }),
    }),
  } as unknown as Firestore;
}

// Minimal temp workspace directory with all five files
let tmpDir: string;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'casper-ws-'));
  for (const name of ['IDENTITY', 'SOUL', 'TOOLS', 'AGENTS', 'USER']) {
    fs.writeFileSync(path.join(tmpDir, `${name}.md`), `# ${name}\nfs-content for ${name}`);
  }
  _setFilesDir(tmpDir);
});

afterEach(() => {
  clearWorkspaceCache();
});

afterAll(() => {
  _resetFilesDir();
  fs.rmSync(tmpDir, { recursive: true });
});

describe('loadWorkspace — Firestore overrides', () => {
  it('returns FS defaults when no db is provided', async () => {
    const bundle = await loadWorkspace('user-1');
    expect(bundle.identity.source).toBe('fs');
    expect(bundle.soul.source).toBe('fs');
  });

  it('returns FS defaults when Firestore has no override docs', async () => {
    const db = makeDb({});
    const bundle = await loadWorkspace('user-1', db);
    for (const key of ['identity', 'soul', 'tools', 'agents', 'user'] as const) {
      expect(bundle[key].source).toBe('fs');
      expect(bundle[key].version).toBe('fs-default');
    }
  });

  it('replaces a file wholesale when Firestore override exists', async () => {
    const db = makeDb({
      'user-1/soul': { content: '# SOUL\nFirestore override content', version: 'v2' },
    });
    const bundle = await loadWorkspace('user-1', db);
    expect(bundle.soul.source).toBe('firestore');
    expect(bundle.soul.content).toContain('Firestore override content');
    expect(bundle.soul.version).toBe('v2');
    // Others remain FS
    expect(bundle.identity.source).toBe('fs');
    expect(bundle.tools.source).toBe('fs');
  });

  it('handles partial overrides — only overridden files change', async () => {
    const db = makeDb({
      'user-2/user': { content: '# USER\ntimezone: US/Pacific\ngoals: save more', version: 'v1' },
    });
    const bundle = await loadWorkspace('user-2', db);
    expect(bundle.user.source).toBe('firestore');
    expect(bundle.user.content).toContain('US/Pacific');
    expect(bundle.identity.source).toBe('fs');
    expect(bundle.agents.source).toBe('fs');
  });

  it('uses all Firestore overrides when all five docs exist', async () => {
    const db = makeDb({
      'user-3/identity': { content: '# ID\noverride', version: 'v1' },
      'user-3/soul':     { content: '# SOUL\noverride', version: 'v1' },
      'user-3/tools':    { content: '# TOOLS\noverride', version: 'v1' },
      'user-3/agents':   { content: '# AGENTS\noverride', version: 'v1' },
      'user-3/user':     { content: '# USER\noverride', version: 'v1' },
    });
    const bundle = await loadWorkspace('user-3', db);
    for (const key of ['identity', 'soul', 'tools', 'agents', 'user'] as const) {
      expect(bundle[key].source).toBe('firestore');
      expect(bundle[key].content).toContain('override');
    }
  });

  it('falls back to FS default when Firestore read throws', async () => {
    const db = {
      collection: () => ({
        doc: () => ({
          collection: () => ({
            doc: () => ({
              get: async () => { throw new Error('Firestore unavailable'); },
            }),
          }),
        }),
      }),
    } as unknown as Firestore;

    const bundle = await loadWorkspace('user-4', db);
    // Must not throw — all files fall back to FS
    for (const key of ['identity', 'soul', 'tools', 'agents', 'user'] as const) {
      expect(bundle[key].source).toBe('fs');
    }
  });

  it('ignores Firestore doc when content field is missing or empty', async () => {
    const db = makeDb({
      'user-5/identity': { version: 'v1' },           // no content field
      'user-5/soul':     { content: '   ', version: 'v1' }, // whitespace only
    });
    const bundle = await loadWorkspace('user-5', db);
    expect(bundle.identity.source).toBe('fs');
    expect(bundle.soul.source).toBe('fs');
  });

  it('concatenated string reflects override content in correct position', async () => {
    const db = makeDb({
      'user-6/soul': { content: '# SOUL OVERRIDE\nunique-marker-xyz', version: 'v1' },
    });
    const bundle = await loadWorkspace('user-6', db);
    expect(bundle.concatenated).toContain('unique-marker-xyz');
    const identityPos = bundle.concatenated.indexOf(bundle.identity.content.slice(0, 10));
    const soulPos = bundle.concatenated.indexOf('unique-marker-xyz');
    const toolsPos = bundle.concatenated.indexOf(bundle.tools.content.slice(0, 10));
    expect(soulPos).toBeGreaterThan(identityPos);
    expect(toolsPos).toBeGreaterThan(soulPos);
  });
});
