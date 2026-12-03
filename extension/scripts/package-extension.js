import fs from 'fs';
import path from 'path';

const EXTENSION_DIR = process.cwd();
const DIST_DIR = path.join(EXTENSION_DIR, 'dist');
const RELEASES_DIR = path.join(EXTENSION_DIR, 'releases');
const WEB_DOWNLOADS_DIR = path.join(EXTENSION_DIR, '..', 'web', 'public', 'downloads');

const packageJson = JSON.parse(fs.readFileSync(path.join(EXTENSION_DIR, 'package.json'), 'utf8'));
const version = packageJson.version;
const zipFileName = `Thor-Arise-Extension-v${version}.zip`;
const zipFilePath = path.join(RELEASES_DIR, zipFileName);

if (!fs.existsSync(RELEASES_DIR)) {
  fs.mkdirSync(RELEASES_DIR, { recursive: true });
}
if (!fs.existsSync(WEB_DOWNLOADS_DIR)) {
  fs.mkdirSync(WEB_DOWNLOADS_DIR, { recursive: true });
}

fs.writeFileSync(path.join(EXTENSION_DIR, '..', 'web', 'src', 'extension-version.json'), JSON.stringify({ version }));
fs.writeFileSync(path.join(WEB_DOWNLOADS_DIR, 'extension-manifest.json'), JSON.stringify({ version, name: 'THOR ARISE' }));

if (!fs.existsSync(DIST_DIR) || !fs.existsSync(path.join(DIST_DIR, 'manifest.json'))) {
  console.error("Error: dist/ directory or manifest.json is missing. Run 'npm run build' first.");
  process.exit(1);
}

console.log(`Packaging THOR ARISE Extension v${version}...`);

import('adm-zip').then((AdmZipModule) => {
  const AdmZip = AdmZipModule.default || AdmZipModule;
  const zip = new AdmZip();
  zip.addLocalFolder(DIST_DIR);
  zip.writeZip(zipFilePath);
  console.log(`✓ Created: ${zipFilePath}`);

  const webZipPath = path.join(WEB_DOWNLOADS_DIR, zipFileName);
  fs.copyFileSync(zipFilePath, webZipPath);
  console.log(`✓ Copied to: ${webZipPath}`);
  console.log('Packaging complete successfully!');
}).catch((err) => {
  console.error('Error packaging extension:', err);
  process.exit(1);
});
