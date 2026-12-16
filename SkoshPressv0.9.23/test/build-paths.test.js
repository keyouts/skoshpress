'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { checkBuildPaths } = require('../scripts/verify-build-paths');
const pkg = require('../package.json');

test('build directory guard accepts ordinary paths, including spaces', () => {
  assert.doesNotThrow(() => checkBuildPaths({ project: path.join(os.tmpdir(), 'Skosh Press', 'dist') }));
});
test('build directory guard rejects brace-containing paths', () => {
  for (const name of ['project{1,2}', 'project{', 'project}']) {
    assert.throws(() => checkBuildPaths({ output: path.join(os.tmpdir(), name, 'dist') }), /curly braces/);
  }
});
test('build directory guard resolves linked ancestors', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'skosh-path-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, 'target{1,2}');
  const link = path.join(root, 'ordinary');
  fs.mkdirSync(target);
  fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => checkBuildPaths({ output: path.join(link, 'dist') }), /curly braces/);
});
test('all supported package commands run the directory guard', () => {
  for (const name of ['build', 'build:win', 'build:linux']) {
    assert.equal(pkg.scripts['pre' + name], 'node scripts/verify-build-paths.js');
  }
});
