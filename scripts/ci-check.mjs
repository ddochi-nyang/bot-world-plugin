import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const SHOWCASE_MAX_BYTES = 8 * 1024 * 1024;

function walkFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (!exts || exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function checkManifest() {
  const manifestPath = path.join(ROOT, 'orca-plugin.json');
  assert.ok(fs.existsSync(manifestPath), 'orca-plugin.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifestVersion, 2, 'manifestVersion must be 2');
  assert.equal(typeof manifest.id, 'string');
  assert.ok(manifest.id.length > 0);
  assert.equal(typeof manifest.name, 'string');
  assert.equal(typeof manifest.version, 'string');
  assert.equal(typeof manifest.description, 'string');
  assert.equal(manifest.execution, 'trusted-worker');
  assert.equal(manifest.pluginApi, 1);
  assert.ok(manifest.engines && typeof manifest.engines.orca === 'string', 'engines.orca required');

  const requiredPaths = [manifest.main, manifest.icon, manifest.cover?.path];
  for (const shot of manifest.screenshots ?? []) {
    requiredPaths.push(shot?.path);
  }
  for (const panel of manifest.contributes?.panels ?? []) {
    requiredPaths.push(panel?.entry);
  }
  for (const editor of manifest.contributes?.customEditors ?? []) {
    requiredPaths.push(editor?.entry);
    assert.equal(editor?.frame, 'isolated', `customEditor ${editor?.id} must set frame: "isolated"`);
  }
  for (const nf of manifest.contributes?.newFiles ?? []) {
    requiredPaths.push(nf?.template);
  }
  for (const rel of requiredPaths) {
    assert.equal(typeof rel, 'string', 'manifest file reference must be a string');
    const resolved = path.join(ROOT, rel);
    assert.ok(fs.existsSync(resolved), `Referenced manifest file missing: ${rel}`);
  }

  const showcaseDir = path.join(ROOT, 'assets', 'showcase');
  if (fs.existsSync(showcaseDir)) {
    let totalBytes = 0;
    for (const file of walkFiles(showcaseDir)) {
      totalBytes += fs.statSync(file).size;
    }
    assert.ok(
      totalBytes < SHOWCASE_MAX_BYTES,
      `assets/showcase total size (${totalBytes} bytes) must be < 8 MiB`
    );
  }

  const capKinds = new Set(
    (manifest.capabilities ?? []).map((c) => (typeof c === 'string' ? c : c?.kind)).filter(Boolean)
  );
  for (const requiredCap of ['storage:own', 'settings:own', 'agent:read', 'history:read']) {
    assert.ok(capKinds.has(requiredCap), `Missing required capability: ${requiredCap}`);
  }
  const hookEvents = new Set((manifest.contributes?.hooks ?? []).map((h) => h?.event));
  assert.ok(hookEvents.has('agent.tool.after'), 'contributes.hooks must declare agent.tool.after');

  console.log(`manifest check ok: ${manifest.id} v${manifest.version}`);
}

function checkSecurity() {
  const xssPatterns = [
    new RegExp('\\b' + 'inner' + 'HTML\\b'),
    new RegExp('\\b' + 'outer' + 'HTML\\b'),
    new RegExp('\\binsertAdjacent' + 'HTML\\b'),
    new RegExp('\\bdocument\\.' + 'write\\b'),
    new RegExp('\\b' + 'eval\\s*\\('),
    new RegExp('\\bnew\\s+' + 'Function\\b'),
  ];
  const secretPatterns = [
    new RegExp('\\b(?:' + 'AKIA' + '|' + 'ASIA' + ')[0-9A-Z]{16}\\b'),
    new RegExp('\\b' + 'ghp' + '_[A-Za-z0-9]{20,}\\b'),
    new RegExp('\\b' + 'github_pat' + '_[A-Za-z0-9_]{20,}\\b'),
    new RegExp('\\b' + 'xox[bpaers]' + '-[0-9]{6,}-[A-Za-z0-9-]{6,}\\b'),
    new RegExp('-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\\r\\n]+[A-Za-z0-9+/=]{16,}'),
  ];
  const localPathPatterns = [
    /\/Users\/(?!\[\^)[A-Za-z0-9._-]+/,
    /\/home\/(?!\[\^)[A-Za-z0-9._-]+/,
    /[A-Za-z]:\\Users\\(?!\[\^)[A-Za-z0-9._-]+/,
  ];

  for (const dirName of ['src', 'shared', 'panel', 'editor', 'scripts']) {
    const dir = path.join(ROOT, dirName);
    for (const file of walkFiles(dir, ['.ts', '.tsx', '.html', '.mjs', '.js'])) {
      if (file.endsWith('.test.ts')) continue;
      const content = fs.readFileSync(file, 'utf8');
      for (const pat of xssPatterns) {
        assert.equal(pat.test(content), false, `Forbidden XSS pattern ${pat} in ${file}`);
      }
      if (file.endsWith('.html')) {
        assert.equal(/\son[a-z]+\s*=/i.test(content), false, `Inline event handler in ${file}`);
        assert.ok(
          content.includes('Content-Security-Policy') &&
            content.includes("default-src 'none'") &&
            content.includes("connect-src 'none'") &&
            content.includes("object-src 'none'") &&
            content.includes("style-src 'self';") &&
            content.includes("img-src 'self' data:;"),
          `Strict CSP missing in ${file}`
        );
      }
      for (const pat of secretPatterns) {
        assert.equal(pat.test(content), false, `Potential secret literal ${pat} in ${file}`);
      }
      for (const pat of localPathPatterns) {
        assert.equal(pat.test(content), false, `Local user path ${pat} in ${file}`);
      }
    }
  }

  for (const extraFile of ['orca-plugin.json', 'docs/REFERENCE.md', '.github/workflows/ci.yml']) {
    const full = path.join(ROOT, extraFile);
    if (!fs.existsSync(full)) continue;
    const content = fs.readFileSync(full, 'utf8');
    for (const pat of [...secretPatterns, ...localPathPatterns]) {
      assert.equal(pat.test(content), false, `Forbidden pattern ${pat} in ${extraFile}`);
    }
  }

  console.log('static security scan ok');
}

function runUnitTests() {
  const testFiles = walkFiles(path.join(ROOT, 'src'), ['.test.ts']).sort();
  assert.ok(testFiles.length > 0, 'Expected at least one test file in src/');
  const relTestFiles = testFiles.map((f) => path.relative(ROOT, f).split(path.sep).join('/'));

  const registerUrl = pathToFileURL(path.join(ROOT, 'scripts', 'ci-register.mjs')).href;
  console.log(`running ${relTestFiles.length} test file(s) with Node ${process.version}...`);

  execFileSync(
    process.execPath,
    ['--no-warnings', `--import=${registerUrl}`, '--test', ...relTestFiles],
    {
      cwd: ROOT,
      stdio: 'inherit',
      env: process.env,
      windowsHide: true,
    }
  );
}

checkManifest();
checkSecurity();
runUnitTests();
console.log('CI checks passed.');
