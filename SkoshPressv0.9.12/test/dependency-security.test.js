'use strict';
// Dependency Verification
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const versions = {
  'node_modules/fast-uri': '3.1.9',
  'node_modules/undici': '7.30.1',
  'node_modules/node-gyp/node_modules/undici': '6.29.1',
  'node_modules/cross-spawn': '7.1.2',
  'node_modules/tar': '8.0.5',
  'node_modules/minimatch': '11.0.8',
  'node_modules/@isaacs/nonrecursive-glob-match': '1.1.0'
};

test('patched transitive dependencies are pinned to compatible secured releases', () => {
  assert.deepEqual(pkg.overrides, {
    'fast-uri': '3.1.9',
    '@electron/get': { undici: '7.30.1' },
    'node-gyp': { undici: '6.29.1' },
    'minimatch@^9.0.3': '11.0.8',
    'minimatch@^10.2.5': '11.0.8',
    'cross-spawn': '7.1.2',
    'tar': '8.0.5'
  });
  assert.deepEqual(lock.packages[''].devDependencies, pkg.devDependencies);
  if (lock.packages[''].overrides) assert.deepEqual(lock.packages[''].overrides, pkg.overrides);
  for (const [name, version] of Object.entries(versions)) {
    assert.equal(lock.packages[name].version, version, name);
    assert.equal(lock.packages[name].dev, true, `${name} must be development-only`);
  }
  assert.equal(lock.packages['node_modules/node-gyp'].dependencies.undici, '^6.25.0');
  assert.equal(lock.packages['node_modules/@electron/get'].optionalDependencies.undici, '^7.24.4');
});

test('installer toolchain is not automatically downgraded to clear an audit warning', () => {
  assert.equal(pkg.devDependencies['electron-builder'], '26.15.7');
  assert.equal(lock.packages['node_modules/electron-builder'].version, '26.15.7');
  assert.equal(pkg.build.nsis.createDesktopShortcut, true);
  assert.equal(pkg.build.nsis.createStartMenuShortcut, true);
  assert.equal(pkg.overrides.minimatch, undefined);
  assert.equal(lock.packages['node_modules/minimatch'].version, '11.0.8');
  assert.equal(lock.packages['node_modules/@isaacs/nonrecursive-glob-match'].version, '1.1.0');
  assert.ok(!lock.packages['node_modules/@electron/universal/node_modules/minimatch']);
  assert.ok(Object.entries(lock.packages)
    .filter(([name]) => name.endsWith('/minimatch'))
    .every(([, entry]) => {
      const major = Number(entry.version.split('.')[0]);
      return major < 7 || entry.version === '11.0.8';
    }));
  assert.ok(Object.entries(lock.packages)
    .filter(([name]) => name.endsWith('/minimatch'))
    .every(([, entry]) => entry.dev === true));
});

test('runtime dependency audit is distinct from development toolchain audit', () => {
  assert.equal(pkg.scripts['audit:runtime'], 'npm audit --omit=dev --audit-level=low');
  assert.equal(pkg.scripts['audit:dependencies'], 'npm audit --package-lock-only --audit-level=low');
  assert.equal(pkg.devDependencies.electron, '45.2.1');
});

test('unused Squirrel installer lifecycle script is explicitly denied', () => {
  assert.deepEqual(pkg.allowScripts, { 'electron-winstaller': false });
  assert.equal(pkg.build.win.target, 'nsis');
  assert.equal(lock.packages['node_modules/electron-winstaller'].hasInstallScript, true);
});

test('archive and process dependencies are locked to the reviewed development releases', () => {
  for (const name of ['cross-spawn', 'tar']) {
    const entries = Object.entries(lock.packages).filter(([key]) => key.endsWith('/node_modules/' + name) || key === 'node_modules/' + name);
    assert.ok(entries.length > 0);
    for (const [key, entry] of entries) {
      assert.equal(entry.version, pkg.overrides[name], key);
      assert.equal(entry.dev, true, key);
      assert.match(entry.integrity, /^sha512-/);
    }
  }
});
