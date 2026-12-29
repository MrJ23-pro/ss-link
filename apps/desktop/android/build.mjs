// Compila lo que lleva la app de Android en sus assets: los dos procesos de Node y la página del WebView.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FONT_PACKAGE, FONTS } from '../src/build/fonts.ts';
import { withoutUnicodeProperties } from '../src/android/build/unicode.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const desktop = join(here, '..');
const out = join(here, 'dist/node');
const { version } = JSON.parse(readFileSync(join(here, 'version.json'), 'utf8'));

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'www'), { recursive: true });

const common = {
  bundle: true,
  minify: false,
  logLevel: 'warning',
  absWorkingDir: join(desktop, 'src/android'),
  define: { __PRODUCT__: 'null', __POSTHOG_KEY__: 'null', __DEV_VERSION__: JSON.stringify(`${version}-android`), 'process.env.NODE_ENV': '"production"' },
};
/** El cargador de koffi no sabe dónde están las bibliotecas de una app de Android. */
const ownKoffi = { name: 'koffi', setup: (b) => b.onResolve({ filter: /^koffi$/ }, () => ({ path: join(desktop, 'src/android/node/koffi.ts') })) };
const node = { ...common, platform: 'node', format: 'cjs', target: 'node18', plugins: [ownKoffi], external: ['bufferutil', 'utf-8-validate'] };
const page = { ...common, platform: 'browser', format: 'iife', target: 'chrome120', jsx: 'automatic' };

await Promise.all([
  build({ ...node, entryPoints: ['node/main.ts'], outfile: join(out, 'main.js') }),
  build({ ...node, entryPoints: ['node/engine.ts'], outfile: join(out, 'engine.js') }),
  build({ ...page, entryPoints: ['page/main.tsx'], outfile: join(out, 'www/renderer.js') }),
  build({ ...page, entryPoints: [join(desktop, 'src/renderer/speakers.ts')], outfile: join(out, 'www/speakers.js') }),
]);

for (const file of ['main.js', 'engine.js']) {
  const path = join(out, file);
  writeFileSync(path, withoutUnicodeProperties(readFileSync(path, 'utf8')));
}

copyFileSync(join(desktop, 'src/renderer/style.css'), join(out, 'www/style.css'));
copyFileSync(join(desktop, 'src/android/page/android.css'), join(out, 'www/android.css'));
copyFileSync(join(desktop, 'src/android/page/index.html'), join(out, 'www/index.html'));
const { resolve } = createRequire(join(desktop, 'package.json'));
for (const file of FONTS) copyFileSync(resolve(`${FONT_PACKAGE}/files/${file}`), join(out, 'www', file));
