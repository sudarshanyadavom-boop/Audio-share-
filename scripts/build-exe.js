// Builds AudioShare.exe (one file, no install needed) using Node's Single Executable Applications.
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

if (!fs.existsSync('node-icon.exe')) {
  console.log('node-icon.exe not found, making it first…');
  require('./make-icon-node.js');
}
execFileSync(process.execPath, ['--build-sea', path.resolve('sea-config.json')], { stdio: 'inherit' });
