// Los filtros de imagen (Ajustes › Vídeo): cómo se amplía cada pantalla del juego. Solo cambian lo que se ve. El lienzo del
// juego se queda como está, porque de él salen el táctil y la captura de la portada; los que necesitan la tarjeta gráfica
// (WebGL) dibujan en otro que va encima (`GameView`). Si ella no puede, ese lienzo se esconde y se ve el del juego.
import type { ScreenArea } from '@ss-link/core';
import type { ScreenDetail } from '../engine/protocol';
import { scaled, scaleOf } from './screen';

/** `smooth` lo hace el navegador al ampliar el lienzo del juego (`style.css`); los demás son los de `FILTERS`. */
export type ImageFilter = 'smooth' | ShaderFilter;
export type ShaderFilter = 'soft' | 'xbrz' | 'lcd';
/** `plain`: sin filtro, para enseñar la pantalla que llega con más detalle que el lienzo del juego (Android, ADR 0080). */
type Layer = ShaderFilter | 'plain';

const VERTEX = `#version 300 es
layout(location = 0) in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;
/** Un triángulo que tapa todo el lienzo. Va en un búfer, y no con `gl_VertexID`: un Chromium viejo (87, 91) no pinta nada con él. */
const TRIANGLE = new Float32Array([-1, -1, 3, -1, -1, 3]);

/** Lo común: `at` es un píxel de la imagen, que puede tener `scale` por cada uno de la consola (ADR 0070) (fuera de la pantalla, el del borde), e `inGame()`, dónde cae este punto, con la y hacia abajo. */
const HEAD = `#version 300 es
precision highp float;
uniform highp sampler2D game;
uniform vec2 gameSize;
uniform vec2 shownSize;
uniform float scale;
out vec4 color;
vec3 at(vec2 p) { return texelFetch(game, ivec2(clamp(p, vec2(0.0), gameSize - 1.0)), 0).rgb; }
vec2 inGame() { return vec2(gl_FragCoord.x, shownSize.y - gl_FragCoord.y) * gameSize / shownSize; }
`;

/**
 * xBRZ, de Zenju (GPL-3.0), en su variante para cualquier tamaño, de Hyllian. En cada esquina de un píxel mira por dónde pasa
 * el borde entre colores y redibuja ese borde como una línea. Las cuatro esquinas son la misma cuenta, girada.
 */
const XBRZ = `${HEAD}
const float SAME = 30.0 / 255.0;
const float STEEP = 2.2;
const float DOMINANT = 3.6;
const mat2 TURN = mat2(0.0, 1.0, -1.0, 0.0); // de la esquina de abajo a la derecha a la de abajo a la izquierda

float dist(vec3 a, vec3 b) {
  const vec3 w = vec3(0.2627, 0.6780, 0.0593);
  vec3 d = a - b;
  float y = dot(d, w);
  return length(vec3(y, 0.5 / (1.0 - w.b) * (d.b - y), 0.5 / (1.0 - w.r) * (d.r - y)));
}
bool same(vec3 a, vec3 b) { return dist(a, b) < SAME; }

// Qué se hace en la esquina: 0, nada; 1, mezclar; 2, mezclar y el borde es claro.
//   . B C .
//   D E F f
//   G H I i
//   . h j .
int corner(vec2 e, mat2 r) {
  #define P(x, y) at(e + r * vec2(x, y))
  vec3 E = at(e), F = P(1, 0), H = P(0, 1), I = P(1, 1);
  if (E == F || E == H) return 0;
  float hf = dist(P(-1, 1), E) + dist(E, P(1, -1)) + dist(P(0, 2), I) + dist(I, P(2, 0)) + 4.0 * dist(H, F);
  float ei = dist(P(-1, 0), H) + dist(H, P(1, 2)) + dist(P(0, -1), F) + dist(F, P(2, 1)) + 4.0 * dist(E, I);
  return hf < ei ? (DOMINANT * hf < ei ? 2 : 1) : 0;
}

// Cuánto queda este punto al otro lado de la línea, con el borde suavizado en un píxel de los que se ven.
float beyond(vec2 pos, vec2 origin, vec2 direction, vec2 scale) {
  vec2 p = pos - origin;
  vec2 away = p - direction * (dot(p, direction) / dot(direction, direction));
  float side = sign(dot(p, vec2(-direction.y, direction.x)));
  return smoothstep(-sqrt(0.5), sqrt(0.5), side * length(away * scale));
}

void main() {
  vec2 p = inGame();
  vec2 e = floor(p);
  vec2 pos = p - e - 0.5;
  mat2 turns[4];
  turns[0] = mat2(1.0);
  for (int k = 1; k < 4; k++) turns[k] = TURN * turns[k - 1];
  int blend[4];
  for (int k = 0; k < 4; k++) blend[k] = corner(e, turns[k]);

  vec3 E = at(e);
  vec3 result = E;
  for (int k = 0; k < 4; k++) {
    if (blend[k] == 0) continue;
    mat2 r = turns[k];
    vec3 B = P(0, -1), C = P(1, -1), D = P(-1, 0), F = P(1, 0), G = P(-1, 1), H = P(0, 1), I = P(1, 1);
    bool line = blend[k] == 2 || !(
      (blend[(k + 3) % 4] != 0 && !same(E, G)) ||
      (blend[(k + 1) % 4] != 0 && !same(E, C)) ||
      (same(G, H) && same(H, I) && same(I, F) && same(F, C) && !same(E, I)));
    vec2 origin = vec2(0.0, sqrt(0.5));
    vec2 direction = vec2(1.0, -1.0);
    if (line) {
      float fg = dist(F, G), hc = dist(H, C);
      bool shallow = STEEP * fg <= hc && E != G && D != G;
      bool steep = STEEP * hc <= fg && E != C && B != C;
      origin.y = shallow ? 0.25 : 0.5;
      if (shallow) direction.x += 1.0;
      if (steep) direction.y -= 1.0;
    }
    vec3 other = dist(E, F) <= dist(E, H) ? F : H;
    result = mix(result, other, beyond(pos * r, origin, direction, abs(shownSize / gameSize * r)));
  }
  color = vec4(result, 1.0);
}`;

/**
 * La rejilla de una pantalla LCD: una raya algo más oscura entre píxel y píxel. Cuánta raya cae en cada punto se calcula, en
 * lugar de mirar si cae o no: así, con una ampliación que no es entera, todas salen iguales.
 */
const LCD = `${HEAD}
const float GAP = 0.25;  // lo que ocupa la raya, en píxeles de la consola
const float DARK = 0.35; // cuánto oscurece

vec2 gapUntil(vec2 x) { return floor(x) * GAP + max(fract(x) - (1.0 - GAP), 0.0); }

void main() {
  vec2 p = inGame();
  vec2 cell = p / scale; // la rejilla es la de la consola, también a más resolución
  vec2 dot_ = gameSize / shownSize / scale;
  vec2 gap = (gapUntil(cell + dot_ * 0.5) - gapUntil(cell - dot_ * 0.5)) / dot_;
  vec2 light = 1.0 - DARK * gap;
  color = vec4(at(floor(p)) * light.x * light.y, 1.0);
}`;

/**
 * «Suave»: quita los escalones de los bordes sin emborronarlos. Mira hacia dónde va cada borde y mezcla solo a lo largo de
 * él; luego repasa el contraste, que la mezcla rebaja. Todo se mide en píxeles de la consola, así que sale igual con la
 * imagen a su tamaño o dibujada a más. Va en tres pasadas para no repetir cuentas en cada punto de la pantalla.
 */
const SOFT_BLUR = `${HEAD}
void main() {
  // gameSize / scale: la pantalla, en píxeles de la consola.
  vec2 console = gameSize / scale;
  vec2 p = gl_FragCoord.xy * console / shownSize; // aquí sin darle la vuelta: es una pasada intermedia
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
    vec2 d = vec2(x, y) * 0.3;
    float w = exp(-dot(d, d) * 4.6); // desviación de 0,33 píxeles
    sum += w * at(floor((p + d) * scale));
    total += w;
  }
  color = vec4(sum / total, 1.0);
}`;
const SOFT_FLOW = `${HEAD}
void main() {
  vec2 uv = gl_FragCoord.xy / shownSize;
  vec2 cell = scale / gameSize; // un píxel de la consola
  float xx = 0.0, xy = 0.0, yy = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 d = vec2(x, y) * 0.7;
    vec2 q = uv + d * cell;
    vec2 h = cell * 0.35;
    vec3 gx = texture(game, q + vec2(h.x, 0.0)).rgb - texture(game, q - vec2(h.x, 0.0)).rgb;
    vec3 gy = texture(game, q + vec2(0.0, h.y)).rgb - texture(game, q - vec2(0.0, h.y)).rgb;
    float w = exp(-dot(d, d) * 0.78); // desviación de 0,8
    xx += w * dot(gx, gx);
    xy += w * dot(gx, gy);
    yy += w * dot(gy, gy);
  }
  float strength = length(vec2(xx - yy, 2.0 * xy));
  // Sin un borde claro no hay hacia dónde mezclar: se queda como está.
  float along = strength / (xx + yy + 1e-4);
  float angle = strength < 1e-6 ? 0.0 : 0.5 * atan(2.0 * xy, xx - yy);
  vec2 way = vec2(-sin(angle), cos(angle)) * cell * 0.45 * along;
  vec3 sum = texture(game, uv).rgb;
  float total = 1.0;
  for (int i = 1; i <= 4; i++) {
    float w = exp(-0.125 * float(i * i));
    vec2 d = way * float(i);
    sum += w * (texture(game, uv + d).rgb + texture(game, uv - d).rgb);
    total += 2.0 * w;
  }
  color = vec4(sum / total, 1.0);
}`;
const SOFT_SHOW = `${HEAD}
void main() {
  vec2 uv = vec2(gl_FragCoord.x, shownSize.y - gl_FragCoord.y) / shownSize;
  vec2 d = scale / gameSize * 0.6;
  vec3 c = texture(game, uv).rgb;
  vec3 near = (texture(game, uv + vec2(d.x, 0.0)).rgb + texture(game, uv - vec2(d.x, 0.0)).rgb + texture(game, uv + vec2(0.0, d.y)).rgb + texture(game, uv - vec2(0.0, d.y)).rgb) * 0.25;
  color = vec4(clamp(c + 0.9 * (c - near), 0.0, 1.0), 1.0);
}`;
/** El tamaño de las pasadas intermedias, por píxel de la consola. */
const SOFT_DETAIL = 4;

const PLAIN = `${HEAD}
void main() { color = vec4(texture(game, vec2(gl_FragCoord.x, shownSize.y - gl_FragCoord.y) / shownSize).rgb, 1.0); }`;

const FILTERS: Record<ShaderFilter, string[]> = { soft: [SOFT_BLUR, SOFT_FLOW, SOFT_SHOW], xbrz: [XBRZ], lcd: [LCD] };
/** Las pasadas de cada uno. Todas menos la última dibujan en una textura, que es la imagen de la siguiente. */
const PASSES: Record<Layer, string[]> = { ...FILTERS, plain: [PLAIN] };

/** El filtro va en otro lienzo, encima del del juego. */
export const isShader = (f: ImageFilter | null): f is ShaderFilter => f !== null && Object.hasOwn(FILTERS, f);
export const isFilter = (v: unknown): v is ImageFilter => v === 'smooth' || (typeof v === 'string' && Object.hasOwn(FILTERS, v));

/** Sin tarjeta gráfica, el procesador haría de ella y el juego iría a tirones: en ese caso, mejor sin filtro. */
const OPTIONS: WebGLContextAttributes = { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true };
const open = (canvas: HTMLCanvasElement) => canvas.getContext('webgl2', OPTIONS);

/** Este equipo puede con los de `FILTERS`. */
export function canFilter(): boolean {
  const gl = open(document.createElement('canvas'));
  gl?.getExtension('WEBGL_lose_context')?.loseContext?.(); // solo era para preguntar
  return gl !== null;
}

function compile(gl: WebGL2RenderingContext, source: string): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, text] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, source],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? '');
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? '');
  return program;
}

const report = (why: unknown) => console.error('No se puede poner el filtro de imagen:', why);

/** Una pantalla del juego, para la tarjeta gráfica. */
interface Source {
  width: number;
  height: number;
  /** Cuántos píxeles tiene por cada uno de la consola. */
  scale: number;
  upload(gl: WebGL2RenderingContext): void;
}

interface Target {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  width: number;
  height: number;
}

/** Los filtros de un lienzo. */
class Painter {
  private readonly gl: WebGL2RenderingContext | null;
  private programs = new Map<Layer, WebGLProgram[]>();
  private targets: Target[] = [];
  private picture: WebGLTexture | null = null;
  /** Los que no compilan: no se reintenta en cada fotograma. */
  private readonly failed = new Set<Layer>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.gl = open(canvas);
    if (!this.gl) report('no hay WebGL');
    // La tarjeta gráfica se puede reiniciar (al suspender el equipo, por ejemplo): se pierde todo y hay que volver a empezar.
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault(); // si no, no vuelve
      canvas.hidden = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.programs.clear();
      this.targets = [];
      this.picture = null;
    });
  }

  paint(source: Source, layer: Layer): void {
    const { gl, canvas } = this;
    if (!gl || this.failed.has(layer) || gl.isContextLost()) return void (canvas.hidden = true);
    canvas.hidden = false; // antes de medirlo
    try {
      this.draw(gl, source, layer);
    } catch (err) {
      this.failed.add(layer);
      canvas.hidden = true;
      report(err);
    }
  }

  private draw(gl: WebGL2RenderingContext, source: Source, layer: Layer): void {
    const { canvas } = this;
    const density = (canvas.ownerDocument.defaultView ?? window).devicePixelRatio; // cada ventana, la de su pantalla
    const shown = [canvas.clientWidth, canvas.clientHeight].map((n) => Math.max(1, Math.round(n * density)));
    if (canvas.width !== shown[0]) canvas.width = shown[0]; // ponerlo, aunque sea igual, borra el lienzo
    if (canvas.height !== shown[1]) canvas.height = shown[1];

    let programs = this.programs.get(layer);
    if (!programs) this.programs.set(layer, (programs = PASSES[layer].map((text) => compile(gl, text))));
    if (!this.picture) {
      this.picture = texture(gl);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, TRIANGLE, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.picture);
    source.upload(gl);
    programs.forEach((program, i) => {
      const last = i === programs.length - 1;
      const size = last ? shown : [source.width, source.height].map((n) => (n / source.scale) * SOFT_DETAIL);
      const target = last ? null : this.target(gl, i, size[0], size[1]);
      gl.bindTexture(gl.TEXTURE_2D, i === 0 ? this.picture : this.targets[i - 1].texture);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target && target.frame);
      gl.viewport(0, 0, size[0], size[1]);
      gl.useProgram(program);
      gl.uniform2f(gl.getUniformLocation(program, 'gameSize'), source.width, source.height);
      gl.uniform2f(gl.getUniformLocation(program, 'shownSize'), size[0], size[1]);
      gl.uniform1f(gl.getUniformLocation(program, 'scale'), source.scale);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }

  /** Donde dibuja una pasada intermedia, del tamaño que toca. */
  private target(gl: WebGL2RenderingContext, i: number, width: number, height: number): Target {
    const now = this.targets[i];
    if (now?.width === width && now.height === height) return now;
    const target = now ?? { texture: texture(gl), frame: gl.createFramebuffer() };
    gl.bindTexture(gl.TEXTURE_2D, target.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
    return (this.targets[i] = { ...target, width, height });
  }
}

function texture(gl: WebGL2RenderingContext): WebGLTexture {
  const made = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, made);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  return made;
}

/** De la imagen completa, solo el trozo de esta pantalla. */
const cut = (image: ImageData, { x, y, width, height }: ScreenArea, scale: number): Source => ({
  width,
  height,
  scale,
  upload: (gl) => {
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, image.width);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, image.data);
    // Lo mismo se usa para las texturas de las pasadas: sin datos que leer, WebGL no admite que sobre nada.
    for (const at of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) gl.pixelStorei(at, 0);
  },
});

const whole = ({ data, width, height }: ScreenDetail, screen: ScreenArea): Source => ({
  width,
  height,
  scale: width / screen.width,
  upload: (gl) => {
    const pixels = new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB565, width, height, 0, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, pixels);
  },
});

const painters = new WeakMap<HTMLCanvasElement, Painter>();

/**
 * Pinta cada pantalla con su filtro, en los lienzos que van encima de los del juego. Los que aún no existen se dejan.
 * `detail`: la primera pantalla con más detalle, si ha llegado.
 */
export function paintFiltered(image: ImageData, screens: ScreenArea[], canvases: (HTMLCanvasElement | null)[], layer: Layer, detail?: ScreenDetail): void {
  const scale = scaleOf(image, screens);
  screens.forEach((s, i) => {
    const canvas = canvases[i];
    if (!canvas) return;
    const fine = i === 0 ? detail : undefined;
    if (layer === 'plain' && !fine) return void (canvas.hidden = true); // ya se ve en el lienzo del juego
    let painter = painters.get(canvas);
    if (!painter) painters.set(canvas, (painter = new Painter(canvas)));
    painter.paint(fine ? whole(fine, s) : cut(image, scaled(s, scale), scale), layer);
  });
}
