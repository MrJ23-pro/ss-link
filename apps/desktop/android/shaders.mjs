// Traduce a OpenGL ES los programas de la tarjeta gráfica que lleva el núcleo de DS, y escribe gl-shaders.inc. Hace falta
// solo si cambia la versión del núcleo: entonces la app dice «un programa sin traducir» y dibuja como la consola.
//
// Uso: node shaders.mjs <carpeta>, con los originales dentro (<huella>.vert y .frag). Los deja ahí gl.cpp si se compila
// con -DSSLINK_DUMP='"<carpeta>"' y se abre un juego. Pide glslangValidator (glslang-tools) y spirv-cross.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const KINDS = { '.vert': 'GL_VERTEX_SHADER', '.frag': 'GL_FRAGMENT_SHADER' };
const from = process.argv[2];
const tmp = mkdtempSync(join(tmpdir(), 'sslink-shaders-'));
try {
  const entries = readdirSync(from).sort().filter((name) => KINDS[extname(name)]).map((name) => {
    const [source, spirv] = [join(tmp, `s${extname(name)}`), join(tmp, 's.spv')];
    // glslang no lleva la 1.40 a SPIR-V, y todo lo que usan vale también en la 4.30.
    writeFileSync(source, readFileSync(join(from, name), 'latin1').replace('#version 140', '#version 430 core'));
    execFileSync('glslangValidator', ['-G', '--auto-map-locations', '--auto-map-bindings', source, '-o', spirv]);
    const text = execFileSync('spirv-cross', [spirv, '--es', '--version', '320'], { encoding: 'utf8' })
      // Los sitios los reparte el núcleo por el nombre: los que ha puesto glslang sobran, y entre un programa y otro chocan.
      .replace(/(location|binding) = \d+(, )?/g, '')
      .replaceAll(', )', ')')
      .replaceAll('layout() ', '')
      .replaceAll('precision mediump float;', 'precision highp float;');
    return `{0x${name.split('.')[0]}ull, ${KINDS[extname(name)]}, R"GLSL(${text.trim()}\n)GLSL"},`;
  });
  const out = new URL('native/app/src/main/cpp/gl-shaders.inc', import.meta.url);
  writeFileSync(out, `// Generado por shaders.mjs a partir de los programas de melonDS (GPL-3.0). No se edita a mano.\n${entries.join('\n')}\n`);
  console.log(`${entries.length} programas`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
