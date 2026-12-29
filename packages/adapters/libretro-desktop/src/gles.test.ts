// Con OpenGL ES, como en Android (ADR 0080). Solo donde esté compilada la biblioteca que lo da (`SSLINK_GL_LIBRARY`; cómo,
// en apps/desktop/android/CLAUDE.md). En su propio archivo: un proceso, una ROM.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { LibretroEmulator } from './emulator';
import { GlesRender } from './gles';
import { CAPTURE_COLOR_AT, polygonsRom } from './test-rom';

const DLL = join(__dirname, '..', '..', '..', '..', 'cores', 'melondsds_libretro.dll');
const LIBRARY = process.env.SSLINK_GL_LIBRARY;

test.skipIf(!LIBRARY || !existsSync(DLL))('la imagen sale a la resolución de la consola, y la de arriba, además, con todo lo dibujado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sslink-gles-'));
  let gles: GlesRender | null = null;
  const emu = new LibretroEmulator(DLL, { system: dir, save: dir }, [{ name: 'main', base: 0x02000000, size: 0x400000 }], { resolution: 6, openGl: () => (gles = new GlesRender(LIBRARY!, 6)) });
  try {
    let frame = { rgba: new Uint8ClampedArray(), width: 0, height: 0 };
    emu.onVideo((f) => (frame = { ...f, rgba: f.rgba.slice() }));
    emu.load(polygonsRom(4), 'poligonos.nds');
    emu.write('main', CAPTURE_COLOR_AT, Uint8Array.of(0x1f, 0)); // rojo
    for (let i = 0; i < 20; i++) emu.runFrame();
    expect([emu.resolution, frame.width, frame.height]).toEqual([6, 256, 384]);
    const [r, g, b, a] = frame.rgba.subarray((96 * 256 + 128) * 4);
    expect(r).toBeGreaterThan(200);
    expect([g, b, a]).toEqual([0, 0, 255]);
    const { data, width, height } = gles!.detail!;
    expect([width, height, data.length]).toEqual([1024, 768, 1024 * 768 * 2]); // a más no se manda
    const middle = new Uint16Array(data.buffer)[384 * 1024 + 512];
    expect([middle >> 11 > 25, middle & 0x7ff]).toEqual([true, 0]);
  } finally {
    emu.unload();
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);
