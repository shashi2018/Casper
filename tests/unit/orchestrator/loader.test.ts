import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { loadWorkspace, clearWorkspaceCache, _setFilesDir, _resetFilesDir } from '../../../src/orchestrator/workspace/loader';

const FILES_DIR = path.join(__dirname, '../../../src/orchestrator/workspace/files');
const FILE_NAMES = ['IDENTITY', 'SOUL', 'TOOLS', 'AGENTS', 'USER'];

afterEach(() => {
  _resetFilesDir();
  jest.restoreAllMocks();
});

describe('loadWorkspace — FS defaults', () => {
  it('loads all five files and returns a bundle', async () => {
    const bundle = await loadWorkspace('test-user');
    expect(bundle.identity.content).toBeTruthy();
    expect(bundle.soul.content).toBeTruthy();
    expect(bundle.tools.content).toBeTruthy();
    expect(bundle.agents.content).toBeTruthy();
    expect(bundle.user.content).toBeTruthy();
  });

  it('all files report source=fs and version=fs-default', async () => {
    const bundle = await loadWorkspace('test-user');
    for (const key of ['identity', 'soul', 'tools', 'agents', 'user'] as const) {
      expect(bundle[key].source).toBe('fs');
      expect(bundle[key].version).toBe('fs-default');
    }
  });

  it('concatenates files in fixed order: IDENTITY → SOUL → TOOLS → AGENTS → USER', async () => {
    const bundle = await loadWorkspace('test-user');
    const positions = {
      identity: bundle.concatenated.indexOf(bundle.identity.content.slice(0, 20)),
      soul:     bundle.concatenated.indexOf(bundle.soul.content.slice(0, 20)),
      tools:    bundle.concatenated.indexOf(bundle.tools.content.slice(0, 20)),
      agents:   bundle.concatenated.indexOf(bundle.agents.content.slice(0, 20)),
      user:     bundle.concatenated.indexOf(bundle.user.content.slice(0, 20)),
    };
    expect(positions.identity).toBeGreaterThanOrEqual(0);
    expect(positions.soul).toBeGreaterThan(positions.identity);
    expect(positions.tools).toBeGreaterThan(positions.soul);
    expect(positions.agents).toBeGreaterThan(positions.tools);
    expect(positions.user).toBeGreaterThan(positions.agents);
  });

  it('caches FS defaults — underlying WorkspaceFile objects are reused across calls', async () => {
    const first = await loadWorkspace('user-a');
    const second = await loadWorkspace('user-b');
    // Bundle objects differ (different users), but FS file objects are the same reference
    expect(second.identity).toBe(first.identity);
    expect(second.soul).toBe(first.soul);
  });

  it('clearWorkspaceCache forces a fresh file read on next call', async () => {
    const first = await loadWorkspace('user-a');
    clearWorkspaceCache();
    const second = await loadWorkspace('user-a');
    // After clearing, FS files are re-read — different objects but identical content
    expect(second.identity).not.toBe(first.identity);
    expect(second.identity.content).toBe(first.identity.content);
  });

  it('throws a descriptive error when a workspace file is missing', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'casper-test-'));
    // Write all files except SOUL.md
    for (const name of ['IDENTITY', 'TOOLS', 'AGENTS', 'USER']) {
      fs.writeFileSync(path.join(tmpDir, `${name}.md`), `# ${name}\ncontent`);
    }
    _setFilesDir(tmpDir);
    await expect(loadWorkspace('test-user')).rejects.toThrow(/SOUL\.md/);
    fs.rmSync(tmpDir, { recursive: true });
  });

  it('throws when a workspace file is empty', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'casper-test-'));
    for (const name of ['IDENTITY', 'SOUL', 'TOOLS', 'AGENTS', 'USER']) {
      const content = name === 'IDENTITY' ? '   ' : `# ${name}\ncontent`;
      fs.writeFileSync(path.join(tmpDir, `${name}.md`), content);
    }
    _setFilesDir(tmpDir);
    await expect(loadWorkspace('test-user')).rejects.toThrow(/empty/i);
    fs.rmSync(tmpDir, { recursive: true });
  });
});

describe('workspace files sanity', () => {
  it.each(FILE_NAMES)('%s.md exists and is non-empty', (name) => {
    const filePath = path.join(FILES_DIR, `${name}.md`);
    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.readFileSync(filePath, 'utf-8').trim().length).toBeGreaterThan(0);
  });
});
