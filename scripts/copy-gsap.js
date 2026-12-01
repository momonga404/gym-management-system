const fs = require('node:fs');
const path = require('node:path');

const sourcePath = require.resolve('gsap/dist/gsap.min.js');
const targetDirectory = path.join(__dirname, '..', 'public', 'vendor');
const targetPath = path.join(targetDirectory, 'gsap.min.js');

fs.mkdirSync(targetDirectory, { recursive: true });
fs.copyFileSync(sourcePath, targetPath);
console.log(`Copied GSAP browser bundle to ${path.relative(process.cwd(), targetPath)}`);