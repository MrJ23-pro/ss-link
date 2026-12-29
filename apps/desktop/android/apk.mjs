// Compila el APK: `pnpm --filter @ss-link/desktop apk`. Pide un JDK 17 o posterior, Gradle 8.13 o posterior (8.x) y el SDK
// de Android con su NDK (ANDROID_HOME). Para firmarlo con una clave propia: SSLINK_KEYSTORE y SSLINK_KEYSTORE_PASSWORD.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ABI, buildCore, fetchNatives } from './natives.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const dist = join(here, 'dist');
const run = (command, args) => execFileSync(command, args, { cwd: here, stdio: 'inherit', shell: process.platform === 'win32' });

const sdk = process.env.ANDROID_HOME;
if (!sdk || !existsSync(join(sdk, 'ndk'))) throw new Error('Falta el SDK de Android con su NDK: di dónde está en ANDROID_HOME.');
const ndk = join(sdk, 'ndk', readdirSync(join(sdk, 'ndk')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1));
const prebuilt = join(ndk, 'toolchains/llvm/prebuilt');
const toolchain = join(prebuilt, readdirSync(prebuilt)[0]);

await import('./build.mjs');
const assets = join(dist, 'assets');
rmSync(assets, { recursive: true, force: true });
cpSync(join(dist, 'node'), join(assets, 'node'), { recursive: true });

const libs = join(dist, 'jniLibs', ABI);
rmSync(libs, { recursive: true, force: true });
await fetchNatives(libs, join(dist, 'downloads'));
copyFileSync(buildCore(ndk, join(dist, 'downloads')), join(libs, 'libmelondsds_libretro.so'));
copyFileSync(join(toolchain, 'sysroot/usr/lib/aarch64-linux-android/libc++_shared.so'), join(libs, 'libc++_shared.so'));
run(join(toolchain, 'bin/clang'), [
  '--target=aarch64-linux-android26', '-O2', '-fPIE', '-pie', '-Wl,-z,max-page-size=16384',
  join(here, 'native/app/src/main/cpp/node.c'), `-L${libs}`, '-lnode', '-lc++_shared', '-o', join(libs, 'libsslink.so'),
]);
// Lo que deja al núcleo dibujar con la tarjeta gráfica del teléfono.
run(join(toolchain, 'bin/clang++'), [
  '--target=aarch64-linux-android26', '-std=c++17', '-O2', '-Wall', '-fPIC', '-shared', '-static-libstdc++', '-Wl,-z,max-page-size=16384',
  join(here, 'native/app/src/main/cpp/gl.cpp'), '-lEGL', '-lGLESv3', '-o', join(libs, 'libsslinkgl.so'),
]);
for (const lib of readdirSync(libs)) run(join(toolchain, 'bin/llvm-strip'), ['--strip-unneeded', join(libs, lib)]);

run('gradle', ['-p', join(here, 'native'), ':app:assembleRelease', '--console=plain']);
const { version } = JSON.parse(readFileSync(join(here, 'version.json'), 'utf8'));
mkdirSync(dist, { recursive: true });
const apk = join(dist, `ss-link-${version}.apk`);
copyFileSync(join(dist, 'gradle/outputs/apk/release/app-release.apk'), apk);
console.log(`Listo: ${apk}`);
