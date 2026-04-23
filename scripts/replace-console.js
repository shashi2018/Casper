const fs = require('fs');
const path = require('path');

const srcRoot = 'C:/Users/shash/Documents/Casper/src';
const loggerSrc = path.join(srcRoot, 'bot/utils/logger.ts');

function findTsFiles(dir) {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) results.push(...findTsFiles(full));
    else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) results.push(full);
  }
  return results;
}

function relativeImport(fromFile, toFile) {
  const fromDir = path.dirname(fromFile);
  let rel = path.relative(fromDir, toFile).split(path.sep).join('/').replace(/\.ts$/, '');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
}

function hasGetLoggerImport(content) {
  return /import\s+[^;]*\bgetLogger\b[^;]*;/.test(content);
}

let changed = 0;
const files = findTsFiles(srcRoot);

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  if (!content.includes('console.')) continue;

  const loggerImportPath = relativeImport(file, loggerSrc);
  let modified = content;

  // Only process files with the defaultLogger arrow-function pattern
  if (!/=>\s*console\.(log|warn|error|debug)/.test(modified)) continue;

  // Add getLogger import if not already present
  if (!hasGetLoggerImport(modified)) {
    const importMatches = [...modified.matchAll(/^import\s[^;]+;$/gm)];
    if (importMatches.length > 0) {
      const last = importMatches[importMatches.length - 1];
      const insertPos = last.index + last[0].length;
      modified = modified.slice(0, insertPos) +
        "\nimport { getLogger } from '" + loggerImportPath + "';" +
        modified.slice(insertPos);
    }
  }

  // Replace the arrow-function wrappers
  modified = modified.replace(
    /=>\s*console\.log\(`\[[^\]]+INFO[^\]]*\][^`]*`[^)]*\)/g,
    "=> { const _wl = getLogger(); _wl.info(msg, meta ?? {}); }"
  );
  modified = modified.replace(
    /=>\s*console\.warn\(`\[[^\]]+WARN[^\]]*\][^`]*`[^)]*\)/g,
    "=> { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); }"
  );
  modified = modified.replace(
    /=>\s*console\.error\(`\[[^\]]+ERROR[^\]]*\][^`]*`[^)]*\)/g,
    "=> { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }"
  );
  modified = modified.replace(
    /=>\s*console\.debug\(`\[[^\]]+DEBUG[^\]]*\][^`]*`[^)]*\)/g,
    "=> { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }"
  );

  if (modified !== content) {
    fs.writeFileSync(file, modified, 'utf8');
    changed++;
    console.log('Modified:', path.relative(srcRoot, file));
  }
}

console.log('\nTotal files modified:', changed);
