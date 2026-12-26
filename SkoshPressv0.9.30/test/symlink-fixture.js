'use strict';
const fs = require('node:fs/promises');

async function createFileSymlink(t, target, link) {
  try {
    await fs.symlink(target, link, 'file');
    return true;
  } catch (error) {
    if (process.platform === 'win32' && ['EPERM', 'EACCES'].includes(error.code)) {
      t.skip(`Windows denied file symlink creation (${error.code}); run with Developer Mode enabled to exercise this case.`);
      return false;
    }
    throw error;
  }
}

module.exports = { createFileSymlink };
