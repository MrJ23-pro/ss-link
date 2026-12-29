// OpenGL ES para el núcleo de DS, que pide OpenGL de escritorio (ADR 0070 y 0080). Abre un contexto sin ventana y traduce
// lo poco que cambia: unas funciones que en ES se llaman de otra manera, un formato de color y los programas de la tarjeta,
// que van ya traducidos en gl-shaders.inc (shaders.mjs). La imagen se lee en dos trozos: las dos pantallas a la resolución
// de la consola y, con más detalle, la de arriba, que es la que tiene el 3D.
// Todo en C++: el núcleo llama a estas funciones desde dentro de `retro_run`, y ahí JavaScript no puede (ver hidden-gl.ts).
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <GLES3/gl32.h>
#include <dlfcn.h>

#include <cstdint>
#include <cstdio>
#include <cstring>
#include <map>
#include <regex>
#include <string>
#include <vector>

#define EXPORT extern "C" __attribute__((visibility("default")))

namespace {

constexpr GLenum BGRA5551 = 0x8366;  // GL_UNSIGNED_SHORT_1_5_5_5_REV, que en ES no existe
constexpr int WIDTH = 256, HEIGHT = 384;  // las dos pantallas de la DS, en píxeles de la consola

struct Shader { uint64_t source; GLenum kind; const char *translated; };
const Shader SHADERS[] = {
#include "gl-shaders.inc"
};

EGLDisplay display = EGL_NO_DISPLAY;
EGLContext context = EGL_NO_CONTEXT;
EGLSurface surface = EGL_NO_SURFACE;
/** El primer error de la tarjeta gráfica: con él, la imagen no es de fiar. */
std::string failure;

struct Target { GLuint fbo, texture; };
Target drawn, base, detail;
GLuint packer, nothing_bound;
int drawn_width, drawn_height, detail_width, detail_height;

void fail(const std::string &why) {
  if (failure.empty()) failure = why;
}

// --- Lo que el núcleo pide y en ES es distinto ---

std::map<GLuint, GLenum> kinds;
std::map<GLuint, std::string> sources;
std::map<GLuint, std::vector<GLuint>> attached;
std::map<GLuint, std::vector<std::pair<std::string, GLuint>>> outputs;

uint64_t fingerprint(const std::string &s) {
  uint64_t h = 1469598103934665603ull;
  for (unsigned char c : s) h = (h ^ c) * 1099511628211ull;
  return h;
}

bool compiled(GLuint shader) {
  GLint ok = 0;
  glGetShaderiv(shader, GL_COMPILE_STATUS, &ok);
  if (ok) return true;
  char log[1000] = "";
  glGetShaderInfoLog(shader, sizeof log, nullptr, log);
  fail(std::string("un programa no compila: ") + log);
  return false;
}

GLuint create_shader(GLenum kind) {
  GLuint id = glCreateShader(kind);
  kinds[id] = kind;
  return id;
}

void shader_source(GLuint id, GLsizei count, const GLchar *const *strings, const GLint *lengths) {
  std::string wanted;
  for (int i = 0; i < count; i++) wanted += lengths && lengths[i] >= 0 ? std::string(strings[i], lengths[i]) : std::string(strings[i]);
  const uint64_t print = fingerprint(wanted);
#ifdef SSLINK_DUMP  // para volver a traducirlos: ver shaders.mjs
  char name[300];
  snprintf(name, sizeof name, "%s/%016llx.%s", SSLINK_DUMP, (unsigned long long)print, kinds[id] == GL_VERTEX_SHADER ? "vert" : "frag");
  if (FILE *f = fopen(name, "w")) {
    fwrite(wanted.data(), 1, wanted.size(), f);
    fclose(f);
  }
#endif
  const char *translated = nullptr;
  for (const Shader &s : SHADERS)
    if (s.source == print) translated = s.translated;
  if (!translated) {
    char why[80];
    snprintf(why, sizeof why, "un programa sin traducir: %016llx", (unsigned long long)print);
    return fail(why);
  }
  sources[id] = translated;
  glShaderSource(id, 1, &translated, nullptr);
}

void compile_shader(GLuint id) {
  glCompileShader(id);
  compiled(id);
}

void attach_shader(GLuint program, GLuint shader) {
  attached[program].push_back(shader);
  glAttachShader(program, shader);
}

void bind_frag_data_location(GLuint program, GLuint at, const char *name) { outputs[program].push_back({name, at}); }

/** En ES, a qué salida va cada color se dice en el propio programa, no desde fuera: se escribe y se compila otra vez. */
void link_program(GLuint program) {
  for (GLuint shader : attached[program]) {
    if (kinds[shader] != GL_FRAGMENT_SHADER || outputs[program].empty()) continue;
    std::string s = sources[shader];
    for (auto &[name, at] : outputs[program])
      s = std::regex_replace(s, std::regex("(^|\\n)out (\\w+ \\w+ " + name + ";|\\w+ " + name + ";)"), "$1layout(location = " + std::to_string(at) + ") out $2");
    const char *text = s.c_str();
    glShaderSource(shader, 1, &text, nullptr);
    compile_shader(shader);
  }
  glLinkProgram(program);
  GLint ok = 0;
  glGetProgramiv(program, GL_LINK_STATUS, &ok);
  if (!ok) {
    char log[1000] = "";
    glGetProgramInfoLog(program, sizeof log, nullptr, log);
    fail(std::string("un programa no enlaza: ") + log);
  }
  outputs.erase(program);
  attached.erase(program);
}

/** El núcleo comprueba que sea la versión de escritorio que ha pedido. */
void get_integer(GLenum what, GLint *value) {
  if (what == GL_MAJOR_VERSION) *value = 4;
  else if (what == GL_MINOR_VERSION) *value = 3;
  else glGetIntegerv(what, value);
}

void clear_depth(double d) { glClearDepthf(float(d)); }
void depth_range(double near, double far) { glDepthRangef(float(near), float(far)); }
void draw_buffer(GLenum buffer) { glDrawBuffers(1, &buffer); }

/** El núcleo solo lo usa para escribir un búfer entero. */
void *map_buffer(GLenum target, GLenum) {
  GLint size = 0;
  glGetBufferParameteriv(target, GL_BUFFER_SIZE, &size);
  return glMapBufferRange(target, 0, size, GL_MAP_WRITE_BIT | GL_MAP_INVALIDATE_BUFFER_BIT);
}

/** El color de la DS lleva el rojo abajo y la transparencia arriba; ES lo quiere al revés. */
const void *colors(GLenum &type, const void *pixels, int count) {
  if (type != BGRA5551) return pixels;
  type = GL_UNSIGNED_SHORT_5_5_5_1;
  if (!pixels) return pixels;
  static std::vector<uint16_t> out;
  out.resize(count);
  const uint16_t *in = static_cast<const uint16_t *>(pixels);
  for (int i = 0; i < count; i++) {
    const uint16_t v = in[i];
    out[i] = (v & 31) << 11 | (v >> 5 & 31) << 6 | (v >> 10 & 31) << 1 | v >> 15;
  }
  return out.data();
}

GLint sized(GLint format, GLenum type) {
  if (type != GL_UNSIGNED_BYTE) return format;
  return format == GL_RGBA ? GL_RGBA8 : format == GL_RGB ? GL_RGB8 : format;
}

void tex_image_2d(GLenum t, GLint level, GLint internal, GLsizei w, GLsizei h, GLint border, GLenum format, GLenum type, const void *p) {
  p = colors(type, p, w * h);
  glTexImage2D(t, level, sized(internal, type), w, h, border, format, type, p);
}
void tex_image_3d(GLenum t, GLint level, GLint internal, GLsizei w, GLsizei h, GLsizei d, GLint border, GLenum format, GLenum type, const void *p) {
  p = colors(type, p, w * h * d);
  glTexImage3D(t, level, sized(internal, type), w, h, d, border, format, type, p);
}
void tex_sub_image_2d(GLenum t, GLint level, GLint x, GLint y, GLsizei w, GLsizei h, GLenum format, GLenum type, const void *p) {
  p = colors(type, p, w * h);
  glTexSubImage2D(t, level, x, y, w, h, format, type, p);
}
void tex_sub_image_3d(GLenum t, GLint level, GLint x, GLint y, GLint z, GLsizei w, GLsizei h, GLsizei d, GLenum format, GLenum type, const void *p) {
  p = colors(type, p, w * h * d);
  glTexSubImage3D(t, level, x, y, z, w, h, d, format, type, p);
}

/** Las capturas de pantalla de la DS, que el juego lee de su memoria. */
void read_pixels(GLint x, GLint y, GLsizei w, GLsizei h, GLenum format, GLenum type, void *out) {
  if (type != BGRA5551) return glReadPixels(x, y, w, h, format, type, out);
  static std::vector<uint8_t> rgba;
  rgba.resize(size_t(w) * h * 4);
  glReadPixels(x, y, w, h, GL_RGBA, GL_UNSIGNED_BYTE, rgba.data());
  uint16_t *to = static_cast<uint16_t *>(out);
  for (int i = 0; i < w * h; i++) {
    const uint8_t *c = &rgba[i * 4];
    to[i] = c[0] >> 3 | c[1] >> 3 << 5 | c[2] >> 3 << 10 | c[3] >> 7 << 15;
  }
}

/** Una función que ES no tiene. El núcleo busca unas 1000 y llama a unas 80, que están todas. */
void missing() { fail("el núcleo ha llamado a una función que ES no tiene"); }

const std::map<std::string, void *> OURS = {
  {"glCreateShader", (void *)create_shader}, {"glShaderSource", (void *)shader_source}, {"glCompileShader", (void *)compile_shader},
  {"glAttachShader", (void *)attach_shader}, {"glBindFragDataLocation", (void *)bind_frag_data_location}, {"glLinkProgram", (void *)link_program},
  {"glGetIntegerv", (void *)get_integer}, {"glClearDepth", (void *)clear_depth}, {"glDepthRange", (void *)depth_range},
  {"glDrawBuffer", (void *)draw_buffer}, {"glMapBuffer", (void *)map_buffer}, {"glTexImage2D", (void *)tex_image_2d},
  {"glTexImage3D", (void *)tex_image_3d}, {"glTexSubImage2D", (void *)tex_sub_image_2d}, {"glTexSubImage3D", (void *)tex_sub_image_3d},
  {"glReadPixels", (void *)read_pixels},
};

// --- La imagen ---

const char *PACKER_VERTEX = R"(#version 320 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }
)";

/** La pantalla de arriba en RGB565 y con la primera fila arriba. Cada punto RGBA lleva dos píxeles: así se puede leer en cualquier equipo. */
const char *PACKER_FRAGMENT = R"(#version 320 es
precision highp float;
precision highp int;
uniform sampler2D image;
uniform vec2 size;
out vec4 packed_;
vec2 pixel(float x, float y) {
  vec3 c = textureLod(image, vec2(x / size.x, 1.0 - y / size.y * 0.5), 0.0).rgb;
  uvec3 q = uvec3(clamp(c, 0.0, 1.0) * vec3(31.0, 63.0, 31.0) + 0.5);
  uint v = q.r << 11 | q.g << 5 | q.b;
  return vec2(float(v & 255u), float(v >> 8)) / 255.0;
}
void main() {
  float x = floor(gl_FragCoord.x) * 2.0;
  packed_ = vec4(pixel(x + 0.5, gl_FragCoord.y), pixel(x + 1.5, gl_FragCoord.y));
}
)";

bool storage(Target &t, int width, int height, GLint filter) {
  glBindTexture(GL_TEXTURE_2D, t.texture);
  glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, width, height, 0, GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
  for (GLenum f : {GL_TEXTURE_MIN_FILTER, GL_TEXTURE_MAG_FILTER}) glTexParameteri(GL_TEXTURE_2D, f, filter);
  for (GLenum w : {GL_TEXTURE_WRAP_S, GL_TEXTURE_WRAP_T}) glTexParameteri(GL_TEXTURE_2D, w, GL_CLAMP_TO_EDGE);
  glBindFramebuffer(GL_FRAMEBUFFER, t.fbo);
  glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, t.texture, 0);
  const bool ok = glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE;
  glBindTexture(GL_TEXTURE_2D, 0);
  glBindFramebuffer(GL_FRAMEBUFFER, 0);
  return ok;
}

bool make_packer() {
  packer = glCreateProgram();
  for (auto [kind, text] : {std::pair{GL_VERTEX_SHADER, PACKER_VERTEX}, std::pair{GL_FRAGMENT_SHADER, PACKER_FRAGMENT}}) {
    GLuint s = glCreateShader(kind);
    glShaderSource(s, 1, &text, nullptr);
    glCompileShader(s);
    if (!compiled(s)) return false;
    glAttachShader(packer, s);
    glDeleteShader(s);
  }
  glLinkProgram(packer);
  GLint ok = 0;
  glGetProgramiv(packer, GL_LINK_STATUS, &ok);
  if (!ok) fail("el programa que empaqueta la imagen no enlaza");
  glGenVertexArrays(1, &nothing_bound);
  return ok;
}

/** Los programas del núcleo se prueban aquí: si alguno no vale, aún se puede dibujar por software. */
bool shaders_work() {
  for (const Shader &s : SHADERS) {
    GLuint id = glCreateShader(s.kind);
    glShaderSource(id, 1, &s.translated, nullptr);
    glCompileShader(id);
    const bool ok = compiled(id);
    glDeleteShader(id);
    if (!ok) return false;
  }
  return true;
}

EGLDisplay find_display() {
#ifndef __ANDROID__  // en Linux, para las pruebas: sin pantalla
  auto platform = (PFNEGLGETPLATFORMDISPLAYEXTPROC)eglGetProcAddress("eglGetPlatformDisplayEXT");
  if (platform) return platform(EGL_PLATFORM_SURFACELESS_MESA, EGL_DEFAULT_DISPLAY, nullptr);
#endif
  return eglGetDisplay(EGL_DEFAULT_DISPLAY);
}

const char *open_context() {
  display = find_display();
  if (display == EGL_NO_DISPLAY || !eglInitialize(display, nullptr, nullptr)) return "sin EGL";
  eglBindAPI(EGL_OPENGL_ES_API);
  const EGLint wanted[] = {EGL_SURFACE_TYPE, EGL_PBUFFER_BIT, EGL_RENDERABLE_TYPE, EGL_OPENGL_ES3_BIT, EGL_RED_SIZE, 8, EGL_GREEN_SIZE, 8, EGL_BLUE_SIZE, 8, EGL_NONE};
  EGLConfig config;
  EGLint count = 0;
  if (!eglChooseConfig(display, wanted, &config, 1, &count) || !count) return "sin formato de imagen";
  const EGLint version[] = {EGL_CONTEXT_MAJOR_VERSION, 3, EGL_CONTEXT_MINOR_VERSION, 2, EGL_NONE};
  context = eglCreateContext(display, config, EGL_NO_CONTEXT, version);
  if (context == EGL_NO_CONTEXT) return "sin OpenGL ES 3.2";
  const EGLint tiny[] = {EGL_WIDTH, 1, EGL_HEIGHT, 1, EGL_NONE};
  surface = eglCreatePbufferSurface(display, config, tiny);
  if (!eglMakeCurrent(display, surface, surface, context)) return "no se puede usar OpenGL ES";
  return nullptr;
}

/** Lo que la lectura cambia y el núcleo podría dar por puesto. */
struct Saved {
  GLint program, vao, active, texture, sampler, pack, read, draw, viewport[4];
  GLboolean mask[4], on[6];
  static constexpr GLenum CAPS[6] = {GL_BLEND, GL_CULL_FACE, GL_DEPTH_TEST, GL_SCISSOR_TEST, GL_STENCIL_TEST, GL_RASTERIZER_DISCARD};
  Saved() {
    glGetIntegerv(GL_CURRENT_PROGRAM, &program);
    glGetIntegerv(GL_VERTEX_ARRAY_BINDING, &vao);
    glGetIntegerv(GL_ACTIVE_TEXTURE, &active);
    glActiveTexture(GL_TEXTURE0);
    glGetIntegerv(GL_TEXTURE_BINDING_2D, &texture);
    glGetIntegerv(GL_SAMPLER_BINDING, &sampler);
    glGetIntegerv(GL_PIXEL_PACK_BUFFER_BINDING, &pack);
    glGetIntegerv(GL_READ_FRAMEBUFFER_BINDING, &read);
    glGetIntegerv(GL_DRAW_FRAMEBUFFER_BINDING, &draw);
    glGetIntegerv(GL_VIEWPORT, viewport);
    glGetBooleanv(GL_COLOR_WRITEMASK, mask);
    for (int i = 0; i < 6; i++) {
      on[i] = glIsEnabled(CAPS[i]);
      glDisable(CAPS[i]);
    }
    glColorMask(GL_TRUE, GL_TRUE, GL_TRUE, GL_TRUE);
    glBindBuffer(GL_PIXEL_PACK_BUFFER, 0);
    glBindSampler(0, 0);
  }
  ~Saved() {
    for (int i = 0; i < 6; i++)
      if (on[i]) glEnable(CAPS[i]);
    glColorMask(mask[0], mask[1], mask[2], mask[3]);
    glViewport(viewport[0], viewport[1], viewport[2], viewport[3]);
    glBindFramebuffer(GL_READ_FRAMEBUFFER, read);
    glBindFramebuffer(GL_DRAW_FRAMEBUFFER, draw);
    glBindBuffer(GL_PIXEL_PACK_BUFFER, pack);
    glBindSampler(0, sampler);
    glBindTexture(GL_TEXTURE_2D, texture);
    glActiveTexture(active);
    glBindVertexArray(vao);
    glUseProgram(program);
  }
};

}  // namespace

/** `retro_hw_get_proc_address_t` */
EXPORT void *sslink_gl_proc(const char *name) {
  const auto ours = OURS.find(name);
  if (ours != OURS.end()) return ours->second;
  // Nunca `eglGetProcAddress`: en Android da algo también para lo que no existe, y solo tiene sitio para unas 250.
#ifdef __ANDROID__
  static void *gles = dlopen("libGLESv3.so", RTLD_NOW);
#else
  static void *gles = dlopen("libGLESv2.so.2", RTLD_NOW);
#endif
  void *f = gles ? dlsym(gles, name) : nullptr;
  return f ? f : (void *)missing;
}

/** `retro_hw_get_current_framebuffer_t` */
EXPORT uintptr_t sslink_gl_framebuffer() { return drawn.fbo; }

EXPORT void sslink_gl_close() {
  if (display != EGL_NO_DISPLAY) {
    eglMakeCurrent(display, EGL_NO_SURFACE, EGL_NO_SURFACE, EGL_NO_CONTEXT);
    if (surface != EGL_NO_SURFACE) eglDestroySurface(display, surface);
    if (context != EGL_NO_CONTEXT) eglDestroyContext(display, context);
    eglTerminate(display);
  }
  display = EGL_NO_DISPLAY;
  context = EGL_NO_CONTEXT;
  surface = EGL_NO_SURFACE;
}

/** La imagen que va a dibujar el núcleo y el detalle que se va a leer de ella (ancho par). False: no se puede. */
EXPORT bool sslink_gl_size(int width, int height, int dw, int dh) {
  if (width == drawn_width && height == drawn_height && dw == detail_width && dh == detail_height) return true;
  if (!storage(drawn, width, height, GL_LINEAR) || !storage(detail, dw / 2, dh, GL_NEAREST)) return false;
  drawn_width = width, drawn_height = height, detail_width = dw, detail_height = dh;
  return true;
}

/** Null si todo va bien; si no, por qué no se puede. */
EXPORT const char *sslink_gl_open(int width, int height, int dw, int dh) {
  if (const char *why = open_context()) return why;
  for (Target *t : {&drawn, &base, &detail}) {
    glGenTextures(1, &t->texture);
    glGenFramebuffers(1, &t->fbo);
  }
  if (!make_packer() || !shaders_work()) return failure.c_str();
  if (!storage(base, WIDTH, HEIGHT, GL_NEAREST) || !sslink_gl_size(width, height, dw, dh)) return "la imagen no cabe";
  return nullptr;
}

/** La tarjeta gráfica: va en el registro, para diagnosticar. */
EXPORT const char *sslink_gl_name() { return (const char *)glGetString(GL_RENDERER); }

/** Null si lo dibujado hasta ahora es de fiar; si no, qué ha fallado. */
EXPORT const char *sslink_gl_failure() { return failure.empty() ? nullptr : failure.c_str(); }

/** `small`: las dos pantallas en RGBA, a la resolución de la consola. `fine`: la de arriba en RGB565, con detalle. */
EXPORT void sslink_gl_read(void *small, void *fine) {
  Saved saved;
  glBindFramebuffer(GL_READ_FRAMEBUFFER, drawn.fbo);
  glBindFramebuffer(GL_DRAW_FRAMEBUFFER, base.fbo);
  glBlitFramebuffer(0, 0, drawn_width, drawn_height, 0, HEIGHT, WIDTH, 0, GL_COLOR_BUFFER_BIT, GL_NEAREST);  // en OpenGL la primera fila es la de abajo

  glBindFramebuffer(GL_DRAW_FRAMEBUFFER, detail.fbo);
  glViewport(0, 0, detail_width / 2, detail_height);
  glUseProgram(packer);
  glBindVertexArray(nothing_bound);
  glBindTexture(GL_TEXTURE_2D, drawn.texture);
  glUniform2f(glGetUniformLocation(packer, "size"), float(detail_width), float(detail_height));
  glDrawArrays(GL_TRIANGLES, 0, 3);

  glBindFramebuffer(GL_READ_FRAMEBUFFER, base.fbo);
  glReadPixels(0, 0, WIDTH, HEIGHT, GL_RGBA, GL_UNSIGNED_BYTE, small);
  glBindFramebuffer(GL_READ_FRAMEBUFFER, detail.fbo);
  glReadPixels(0, 0, detail_width / 2, detail_height, GL_RGBA, GL_UNSIGNED_BYTE, fine);
}
