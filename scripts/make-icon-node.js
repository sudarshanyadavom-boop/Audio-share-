// Makes node-icon.exe: a copy of YOUR installed node.exe with the Audio Share icon.
// It only READS node.exe; your Node installation is never changed.
// AudioShare.exe is then built from this copy (see "executable" in sea-config.json).
const { execFileSync } = require('child_process');
const path = require('path');

const bin = path.join(__dirname, '..', 'node_modules', '.bin', process.platform === 'win32' ? 'resedit.cmd' : 'resedit');
execFileSync(bin, [
  '--in', process.execPath,
  '--out', 'node-icon.exe',
  '--ignore-signed',
  '--icon', '1,icon.ico',
  '--product-name', 'Audio Share',
  '--file-description', 'Audio Share',
], { stdio: 'inherit', shell: process.platform === 'win32' });
console.log('Made node-icon.exe');
