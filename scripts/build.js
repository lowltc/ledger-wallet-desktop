// esbuild driver: main, preload, renderer, plus static copy.
const esbuild = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const common = {
  bundle: true,
  logLevel: 'info',
  sourcemap: false,
  minify: false,
  target: ['chrome156'],
  define: { 'process.env.NODE_ENV': '"production"' },
};

async function build() {
  await esbuild.build({
    ...common,
    entryPoints: [path.join(root, 'electron/main.js')],
    outfile: path.join(dist, 'main.js'),
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
  });

  await esbuild.build({
    ...common,
    entryPoints: [path.join(root, 'electron/preloader.js')],
    outfile: path.join(dist, 'preloader.js'),
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
  });

  await esbuild.build({
    ...common,
    entryPoints: [path.join(root, 'src/index.jsx')],
    outfile: path.join(dist, 'renderer.js'),
    platform: 'browser',
    format: 'iife',
    jsx: 'automatic',
    loader: {
      '.woff2': 'file',
      '.png': 'file',
      '.webp': 'file',
      '.svg': 'file',
      '.css': 'css',
    },
  });

  // esbuild emits renderer.css next to the bundle when CSS is imported.
  const cssPath = path.join(dist, 'renderer.css');
  if (fs.existsSync(cssPath)) {
    fs.renameSync(cssPath, path.join(dist, 'renderer.css'));
  }

  fs.copyFileSync(path.join(root, 'src/index.html'), path.join(dist, 'index.html'));

  // assets are served relative to dist/, so ../static resolves to <root>/static
  const staticSrc = path.join(root, 'static');
  const staticDst = path.join(dist, '..', 'static');
  if (path.resolve(staticSrc) !== path.resolve(staticDst)) {
    fs.cpSync(staticSrc, staticDst, { recursive: true });
  }

  console.log('build complete');
}

build().catch((e) => {
  console.error(e);
  process.exit(1);
});
