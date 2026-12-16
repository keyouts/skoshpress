'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

// Directory Validation
function resolveExistingAncestor(location) {
  let current = path.resolve(location);
  const remainder = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync(current), ...remainder);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const parent = path.dirname(current);
      if (parent === current) throw error;
      remainder.unshift(path.basename(current));
      current = parent;
    }
  }
}

function checkBuildPaths(locations) {
  for (const [label, location] of Object.entries(locations)) {
    if (!location) continue;
    const absolute = path.resolve(location);
    if (/[{}]/.test(absolute) || /[{}]/.test(resolveExistingAncestor(absolute))) {
      throw new Error(`${label} contains curly braces. Choose a directory without braces before packaging.`);
    }
  }
}

if (require.main === module) {
  try {
    const root = path.resolve(__dirname, '..');
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    checkBuildPaths({
      'Project directory': root,
      'Working directory': process.cwd(),
      'Output directory': path.resolve(root, pkg.build.directories.output),
      'Temporary directory': os.tmpdir(),
      'Electron Builder cache': process.env.ELECTRON_BUILDER_CACHE,
      'Electron cache': process.env.ELECTRON_CACHE,
      'Local application data': process.env.LOCALAPPDATA,
      'User cache': process.env.XDG_CACHE_HOME,
      'Home directory': os.homedir(),
    });
    console.log('Build directory checks passed. Dependency audit is still required.');
  } catch (error) {
    console.error(`Build directory check failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { checkBuildPaths };
