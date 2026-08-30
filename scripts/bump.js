'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.dirname(__dirname);

function usage(code) {
  console.log(`Usage:
  node scripts/bump.js                 default: patch bump   0.1.0 -> 0.1.1
  node scripts/bump.js patch|minor|major
  node scripts/bump.js 0.2.0           or an exact version
  node scripts/bump.js --note "..."    attach a note to the changelog entry

Bumps the version in manifest.json and package.json, prepends a CHANGELOG.md
entry, runs scripts/check.js, and prints the next steps (commit + tag).`);
  process.exit(code ?? 0);
}

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) usage(0);

const noteIdx = args.indexOf('--note');
let note = null;
if (noteIdx !== -1) {
  if (noteIdx + 1 >= args.length) {
    console.error('--note requires an argument');
    usage(1);
  }
  note = args[noteIdx + 1];
  args.splice(noteIdx, 2);
}

if (args.length > 1) usage(1);

const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const writeJson = (p, obj) =>
  fs.writeFileSync(path.join(root, p), JSON.stringify(obj, null, 2) + '\n');

const manifest = readJson('manifest.json');
const pkg = readJson('package.json');

if (pkg.version !== manifest.version) {
  console.error(
    `Version drift: package.json (${pkg.version}) != manifest.json (${manifest.version})`
  );
  process.exit(1);
}

const cur = manifest.version;
if (!/^\d+\.\d+\.\d+$/.test(cur)) {
  console.error(`Current version is not SemVer: ${cur}`);
  process.exit(1);
}

const [major, minor, patch] = cur.split('.').map(Number);

let next;
if (args.length === 1) {
  switch (args[0]) {
    case 'patch':
      next = [major, minor, patch + 1];
      break;
    case 'minor':
      next = [major, minor + 1, 0];
      break;
    case 'major':
      next = [major + 1, 0, 0];
      break;
    default:
      if (!/^\d+\.\d+\.\d+$/.test(args[0])) {
        console.error(`Invalid version: ${args[0]}`);
        usage(1);
      }
      next = args[0].split('.').map(Number);
  }
} else {
  next = [major, minor, patch + 1];
}

const version = next.join('.');

const dirty = spawnSync('git', ['status', '--porcelain'], {
  cwd: root,
  encoding: 'utf8',
});
if (dirty.status !== 0 || dirty.stdout.trim()) {
  console.error('Working tree is dirty; commit your changes before bumping.');
  process.exit(1);
}

manifest.version = version;
pkg.version = version;
writeJson('manifest.json', manifest);
writeJson('package.json', pkg);

const today = new Date().toISOString().slice(0, 10);
const heading = `## [${version}] - ${today}`;
const changelogPath = path.join(root, 'CHANGELOG.md');
const cl = fs.readFileSync(changelogPath, 'utf8');

const at = cl.search(/^## \[/m);
if (at === -1) {
  console.error('CHANGELOG.md does not contain any "## [" headings');
  process.exit(1);
}

const entry = note
  ? `${heading}\n\n${note}\n`
  : `${heading}\n\n- TODO: 填写本次变更说明\n`;

const updated = `${cl.slice(0, at)}${entry}\n${cl.slice(at)}`;
fs.writeFileSync(changelogPath, updated);

const check = spawnSync(process.execPath, [path.join(root, 'scripts', 'check.js')], {
  cwd: root,
  encoding: 'utf8',
});
if (check.status !== 0) {
  console.error(check.stdout + check.stderr);
  process.exit(1);
}

console.log(`Bumped to v${version}. Next steps:`);
console.log(`  1. Edit CHANGELOG.md if the entry still has a TODO.`);
console.log(`  2. git add -A`);
console.log(`  3. git commit -m "release: v${version}"`);
console.log(`  4. git tag v${version}`);
console.log(`  5. git push origin main --tags`);