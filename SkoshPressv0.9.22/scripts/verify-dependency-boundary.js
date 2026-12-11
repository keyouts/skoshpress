'use strict';
// Dependency Verification
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const project = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const dependencyEntries = Object.entries(lock.packages).filter(([name]) => name !== '');
const monitored = new Set(['minimatch', 'glob', 'rimraf', 'temp', 'inflight', 'boolean', '@electron/asar', 'electron-builder', 'electron-winstaller']);
const monitoredEntries = dependencyEntries.filter(([name]) => monitored.has(name.split('node_modules/').at(-1)));
const failures = [];
for (const section of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
  if (Object.keys(project[section] || {}).length) failures.push(`Unexpected application dependencies in ${section}`);
}
const sortedEntries = object => JSON.stringify(Object.entries(object || {}).sort(([a], [b]) => a.localeCompare(b)));
if (sortedEntries(lock.packages[''].devDependencies) !== sortedEntries(project.devDependencies)) {
  failures.push('Dependency lockfile does not match the project manifest; run npm install first');
}
const fileOptions = project.build?.fileOptions;
if (!project.build || project.build.asar?.disableIntegrity !== false || fileOptions?.allowExternalLinks !== false || !Array.isArray(fileOptions?.files)) {
  failures.push('application payload must have an explicit ASAR file allowlist');
} else if (fileOptions.files.some(entry => typeof entry !== 'string' || entry.includes('node_modules') || entry === '**/*' || entry === '*')) {
  failures.push('application payload file allowlist is too broad');
}
for (const [name, entry] of dependencyEntries) {
  if (entry.dev !== true) failures.push(`${name} is not classified as development-only`);
}
const sourceDirs = ['lib', 'src'];
const sourceFiles = ['main.js', 'preload.js'];
for (const dir of sourceDirs) {
  const visit = location => {
    for (const item of fs.readdirSync(location, { withFileTypes: true })) {
      const target = path.join(location, item.name);
      if (item.isDirectory()) visit(target);
      else if (/\.(?:cjs|mjs|js)$/.test(item.name)) sourceFiles.push(path.relative(root, target));
    }
  };
  visit(path.join(root, dir));
}
for (const name of sourceFiles) {
  const contents = fs.readFileSync(path.join(root, name), 'utf8');
  for (const match of contents.matchAll(/(?:\b(?:require|import)\s*\(\s*|\b(?:from|import)\s*)['"]([^'"]+)['"]/g)) {
    const specifier = match[1];
    const packageName = specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/');
    if (monitored.has(packageName)) failures.push(`${name} imports ${packageName} at application runtime`);
  }
}
for (const [name, entry] of monitoredEntries) {
  process.stdout.write(`${name}: ${entry.version} (${entry.dev === true ? 'dev-only' : 'not dev-only'})\n`);
}
if (failures.length) {
  for (const failure of failures) process.stderr.write(`ERROR: ${failure}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('Development-only boundary verified. Vulnerability remediation is NOT verified.\n');
}
