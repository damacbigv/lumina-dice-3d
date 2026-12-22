import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'packages/dice-3d/src');
const distDir = path.join(root, 'packages/dice-3d/dist');

const MODULE_ORDER = [
  'math.js',
  'geometry.js',
  'textures.js',
  'shaders.js',
  'audio.js',
  'dice3d.js',
  'web-component.js',
  'index.js',
];

function stripModuleSyntax(code) {
  return code
    // Remove import statements (single or multi-line)
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    // Convert `export default ...`
    .replace(/^export\s+default\s+[^;\n]+;?\s*$/gm, '')
    // Convert `export { ... }`
    .replace(/^export\s*\{[^}]*\};?\s*$/gm, '')
    // Strip leading `export ` keyword on declarations
    .replace(/^export\s+(?=(const|let|var|function|class)\b)/gm, '');
}

fs.mkdirSync(distDir, { recursive: true });

const banner = `/* Lumina Dice 3D v1.0.0 | MIT License | Zero-dependency 3D WebGL Dice Engine */\n`;
const combined = MODULE_ORDER.map((file) => {
  const raw = fs.readFileSync(path.join(srcDir, file), 'utf8');
  return `// --- ${file} ---\n${stripModuleSyntax(raw).trim()}\n`;
}).join('\n');

// ESM bundle
const esmOutput = `${banner}${combined}\nexport { Dice3D, FINISH_MAP, registerDiceElement };\nexport default Dice3D;\n`;
fs.writeFileSync(path.join(distDir, 'dice-3d.js'), esmOutput, 'utf8');

// UMD / Browser global bundle (works offline in file:// and Android WebView!)
const umdOutput = `${banner}(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    var api = factory();
    root.LuminaDice = api;
    root.Dice3D = api.Dice3D;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
${combined.replace(/^/gm, '  ')}
  return { Dice3D: Dice3D, FINISH_MAP: FINISH_MAP, registerDiceElement: registerDiceElement };
}));
`;
fs.writeFileSync(path.join(distDir, 'dice-3d.umd.js'), umdOutput, 'utf8');

// Copy into sample web app
const webDir = path.join(root, 'apps/web');
fs.mkdirSync(webDir, { recursive: true });
fs.writeFileSync(path.join(webDir, 'dice-3d.umd.js'), umdOutput, 'utf8');

// Build single-file offline standalone HTML (zero external requests)
const rootDist = path.join(root, 'dist');
fs.mkdirSync(rootDist, { recursive: true });
const rawHtml = fs.readFileSync(path.join(webDir, 'index.html'), 'utf8');
const rawCss = fs.readFileSync(path.join(webDir, 'styles.css'), 'utf8');
const rawAppJs = fs.readFileSync(path.join(webDir, 'app.js'), 'utf8');
const standaloneHtml = rawHtml
  .replace(/<link[^>]*fonts\.[^>]*>\s*/g, '')
  .replace('<link rel="stylesheet" href="./styles.css" />', `<style>\n${rawCss}\n</style>`)
  .replace('<script src="./dice-3d.umd.js"></script>', `<script>\n${umdOutput.replace(/<\/script/gi, '<\\/script')}\n</script>`)
  .replace('<script src="./app.js"></script>', `<script>\n${rawAppJs.replace(/<\/script/gi, '<\\/script')}\n</script>`);
fs.writeFileSync(path.join(rootDist, 'standalone-dice.html'), standaloneHtml, 'utf8');

const esmKb = (Buffer.byteLength(esmOutput) / 1024).toFixed(1);
const umdKb = (Buffer.byteLength(umdOutput) / 1024).toFixed(1);
const stKb = (Buffer.byteLength(standaloneHtml) / 1024).toFixed(1);
console.log(`Built dice-3d.js (${esmKb} KB), dice-3d.umd.js (${umdKb} KB), standalone-dice.html (${stKb} KB)`);
