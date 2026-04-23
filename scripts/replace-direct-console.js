// Replace direct console.log/warn/error/info/debug calls (not in arrow functions)
// with equivalent getLogger() calls.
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

  // Check for direct console calls (not arrow-function wrappers)
  // Patterns: lines that have console.log/warn/error/debug but NOT prefixed by =>
  const directCallRegex = /(?<!=>\s*)console\.(log|error|warn|info|debug)\(/g;
  if (!directCallRegex.test(content)) continue;

  const loggerImportPath = relativeImport(file, loggerSrc);
  let modified = content;

  // Add getLogger import if not already present
  if (!hasGetLoggerImport(modified)) {
    const importMatches = [...modified.matchAll(/^import\s[^;]+;$/gm)];
    if (importMatches.length > 0) {
      const last = importMatches[importMatches.length - 1];
      const insertPos = last.index + last[0].length;
      modified = modified.slice(0, insertPos) +
        "\nimport { getLogger } from '" + loggerImportPath + "';" +
        modified.slice(insertPos);
    } else {
      // No existing imports — prepend
      modified = "import { getLogger } from '" + loggerImportPath + "';\n" + modified;
    }
  }

  // Add a module-level logger variable if not already there
  if (!/_logger\s*=\s*getLogger\(\)/.test(modified) && !/_wl\s*=\s*getLogger\(\)/.test(modified)) {
    // Find position after all imports
    const importMatches = [...modified.matchAll(/^import\s[^;]+;$/gm)];
    if (importMatches.length > 0) {
      const last = importMatches[importMatches.length - 1];
      const insertPos = last.index + last[0].length;
      modified = modified.slice(0, insertPos) +
        "\nconst _logger = getLogger();" +
        modified.slice(insertPos);
    }
  }

  // Replace direct console.* calls with _logger.*
  // Use a line-by-line approach to avoid modifying arrow-function wrappers
  const lines = modified.split('\n');
  const resultLines = lines.map(line => {
    // Skip arrow-function wrapper lines (already handled)
    if (/=>\s*\{.*getLogger\(\).*\}/.test(line)) return line;
    if (/=>\s*console\./.test(line)) return line;

    return line
      .replace(/\bconsole\.log\(/g, '_logger.info(')
      .replace(/\bconsole\.info\(/g, '_logger.info(')
      .replace(/\bconsole\.warn\(/g, '_logger.warn(')
      .replace(/\bconsole\.error\(/g, '_logger.error(')
      .replace(/\bconsole\.debug\(/g, '_logger.debug(');
  });
  modified = resultLines.join('\n');

  if (modified !== content) {
    fs.writeFileSync(file, modified, 'utf8');
    changed++;
    console.log('Modified:', path.relative(srcRoot, file));
  }
}

console.log('\nTotal files modified:', changed);
