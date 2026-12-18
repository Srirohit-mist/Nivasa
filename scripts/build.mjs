import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outdir = path.join(root, 'public');

fs.rmSync(outdir, { recursive: true, force: true });
fs.mkdirSync(outdir, { recursive: true });

const result = await build({
  entryPoints: [path.join(root, 'client/src/main.jsx')],
  bundle: true,
  outdir,
  entryNames: 'assets/[name]-[hash]',
  assetNames: 'assets/[name]-[hash]',
  chunkNames: 'assets/[name]-[hash]',
  publicPath: '/',
  splitting: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  sourcemap: false,
  jsx: 'automatic',
  loader: {
    '.png': 'file', '.jpg': 'file', '.jpeg': 'file', '.gif': 'file',
    '.svg': 'file', '.webp': 'file', '.woff': 'file', '.woff2': 'file', '.ttf': 'file',
  },
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env.VITE_API_BASE': JSON.stringify(process.env.VITE_API_BASE || ''),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(process.env.VITE_SUPABASE_URL || ''),
    'import.meta.env.VITE_SUPABASE_ANON': JSON.stringify(process.env.VITE_SUPABASE_ANON || ''),
  },
  metafile: true,
  logLevel: 'info',
});

const outputs = result.metafile.outputs;
const jsFile = Object.keys(outputs).find((f) => f.endsWith('.js') && outputs[f].entryPoint);
const cssFile = Object.keys(outputs).find((f) => f.endsWith('.css'));
if (!jsFile) throw new Error('Build did not produce an entry JS file.');

const rel = (f) => '/' + path.relative(outdir, path.resolve(root, f)).split(path.sep).join('/');
let html = fs.readFileSync(path.join(root, 'client/index.html'), 'utf8');
if (cssFile) html = html.replace('</head>', `  <link rel="stylesheet" href="${rel(cssFile)}">\n</head>`);
html = html.replace(
  '<script type="module" src="/src/main.jsx"></script>',
  `<script type="module" src="${rel(jsFile)}"></script>`
);
fs.writeFileSync(path.join(outdir, 'index.html'), html);
console.log('Built public/index.html with', rel(jsFile), cssFile ? 'and ' + rel(cssFile) : '');
