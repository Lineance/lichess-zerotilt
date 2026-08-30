'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.dirname(__dirname);

const jsFiles = [
  'background.js',
  'content.js',
  'blocked.js',
  'lib/state.js',
  'lib/game.js',
  'scripts/check.js',
  'scripts/bump.js',
];

function syntaxCheck(file) {
  const r = spawnSync(process.execPath, ['--check', path.join(root, file)], {
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    console.error(`Syntax error in ${file}:`);
    console.error(r.stderr);
    return false;
  }
  return true;
}

function requireExists(file) {
  if (!fs.existsSync(path.join(root, file))) {
    console.error(`Missing required file: ${file}`);
    return false;
  }
  return true;
}

function validateManifest() {
  const manifestPath = path.join(root, 'manifest.json');
  try {
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (m.manifest_version !== 3) throw new Error('manifest_version must be 3');
    if (!m.background || !m.background.service_worker) {
      throw new Error('background.service_worker is required');
    }
    if (!fs.existsSync(path.join(root, m.background.service_worker))) {
      throw new Error('background.service_worker file missing');
    }
    return true;
  } catch (e) {
    console.error('manifest.json invalid:', e.message);
    return false;
  }
}

function validateVersions() {
  const manifestPath = path.join(root, 'manifest.json');
  const pkgPath = path.join(root, 'package.json');
  const changelogPath = path.join(root, 'CHANGELOG.md');
  if (!fs.existsSync(pkgPath) || !fs.existsSync(changelogPath)) {
    console.error('package.json or CHANGELOG.md missing');
    return false;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  if (pkg.version !== manifest.version) {
    console.error(
      `version mismatch: manifest.json=${manifest.version} package.json=${pkg.version}`
    );
    return false;
  }
  const cl = fs.readFileSync(changelogPath, 'utf8');
  if (!cl.includes(`## [${manifest.version}]`)) {
    console.error(`CHANGELOG.md has no entry for v${manifest.version}`);
    return false;
  }
  return true;
}

let ok = true;
jsFiles.forEach((f) => {
  ok = syntaxCheck(f) && ok;
});

['blocked.html', 'blocked.js', 'style.css', 'lib/state.js', 'lib/game.js'].forEach((f) => {
  ok = requireExists(f) && ok;
});

ok = validateManifest() && ok;
ok = validateVersions() && ok;

if (!ok) {
  console.error('\ncheck failed');
  process.exit(1);
}
console.log('check passed');