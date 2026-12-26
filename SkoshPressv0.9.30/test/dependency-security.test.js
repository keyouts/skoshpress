'use strict';
// Dependency Verification
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const entries = name => Object.entries(lock.packages).filter(([key]) => key === `node_modules/${name}` || key.endsWith(`/node_modules/${name}`));
const major = entry => Number(entry.version.split('.')[0]);
function assertPin(name, version, filter = () => true, required = true) {
  const matched = entries(name).filter(([, entry]) => filter(entry));
  if (required) assert.ok(matched.length, `Missing ${name}`);
  for (const [key, entry] of matched) {
    assert.equal(entry.version, version, key);
    assert.equal(entry.dev, true, key);
    assert.equal(typeof entry.integrity, 'string', `${key}: missing lockfile integrity; regenerate the lockfile from the registry`);
    assert.match(entry.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/, `${key}: expected SHA-512 integrity`);
  }
}

test('reviewed dependency overrides and lockfile agree', () => {
  assert.deepEqual(pkg.overrides, {
    'semver@^7.0.0': '7.8.6',
    'fast-uri': '3.1.9',
    '@electron/get': { undici: '7.30.1' },
    'node-gyp': { undici: '6.29.1' },
    'minimatch@^9.0.3': '11.0.12',
    'minimatch@^10.2.5': '11.0.12',
    'cross-spawn': '7.1.2',
    'tar': '8.0.5',
    'minimatch@^11.0.0': '11.0.12',
    'glob@^14.0.0': '14.0.9',
    '@electron/asar@^4.3.0': '4.3.4',
    'minimatch@^11.0.1': '11.0.12',
    'glob@^14.0.2': '14.0.9',
    'glob@^14.0.6': '14.0.9'
  });
  assert.deepEqual(lock.packages[''].devDependencies, pkg.devDependencies);
  if (lock.packages[''].overrides) assert.deepEqual(lock.packages[''].overrides, pkg.overrides);
  assertPin('semver', '7.8.6', entry => major(entry) === 7);
  assertPin('fast-uri', '3.1.9');
  assertPin('undici', '7.30.1', entry => major(entry) === 7);
  assertPin('undici', '6.29.1', entry => major(entry) === 6, false);
  assert.ok(entries('undici').every(([, entry]) => ['6.29.1', '7.30.1'].includes(entry.version) && entry.dev === true));
});

test('installer configuration and scoped matcher upgrades remain intact', () => {
  assert.equal(pkg.devDependencies['electron-builder'], '27.0.0-alpha.17');
  assertPin('electron-builder', '27.0.0-alpha.17');
  assert.equal(pkg.build.win.target, 'nsis');
  assert.equal(pkg.build.nsis.createDesktopShortcut, true);
  assert.equal(pkg.build.nsis.createStartMenuShortcut, true);
  assert.equal(pkg.overrides.minimatch, undefined);
  assert.equal(pkg.overrides.glob, undefined);
  assertPin('minimatch', '11.0.12', entry => major(entry) >= 7);
  assert.ok(entries('minimatch').every(([, entry]) => entry.dev === true));
  assertPin('glob', '14.0.9');
  assertPin('@electron/asar', '4.3.4');
  assert.equal(pkg.build.asar.disableIntegrity, false);
  assert.equal(pkg.build.fileOptions.allowExternalLinks, false);
  assert.deepEqual(pkg.build.fileOptions.files, ['main.js', 'preload.js', 'lib/**/*', 'src/**/*', 'assets/**/*', 'package.json']);
  assert.equal(pkg.build.electronFuses.enableEmbeddedAsarIntegrityValidation, true);
  assert.equal(pkg.build.electronFuses.onlyLoadAppFromAsar, true);
  assert.ok(entries('glob').every(([, entry]) => entry.dev === true));
});

test('runtime dependency audit is distinct from development toolchain audit', () => {
  assert.equal(pkg.scripts['audit:runtime'], 'npm audit --omit=dev --audit-level=low');
  assert.equal(pkg.scripts['audit:dependencies'], 'npm audit --package-lock-only --audit-level=low');
  assert.equal(pkg.devDependencies.electron, '45.2.1');
  assertPin('electron', '45.2.1');
  assert.ok(Object.entries(lock.packages).every(([key, entry]) => !key || entry.dev === true), 'Unexpected production dependency');
});

test('legacy installer chain is absent and its lifecycle script remains denied', () => {
  assert.deepEqual(pkg.allowScripts, { 'electron-winstaller': false });
  assert.equal(pkg.build.win.target, 'nsis');
  assert.equal(entries('electron-winstaller').length, 0);
  assert.equal(entries('inflight').length, 0);
  assert.ok(entries('rimraf').every(([, entry]) => major(entry) >= 4));
});

test('archive and process dependencies retain their exact pins', () => {
  for (const name of ['cross-spawn', 'tar']) assertPin(name, pkg.overrides[name]);
});
