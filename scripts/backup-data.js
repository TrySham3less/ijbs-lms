const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = path.join(root, 'data', 'db.json');
const backupDir = path.join(root, 'backups');
const stamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
const target = path.join(backupDir, `db-${stamp}.json`);

fs.mkdirSync(backupDir, { recursive: true });
fs.copyFileSync(source, target);

console.log(`Backup created: ${target}`);
