#!/usr/bin/env bash
# Compila el núcleo de la app de Android (ADR 0080): el mismo código y los mismos parches que el de
# escritorio (tools/core/melonds), para arm64 y con
# OpenGL, que el oficial de Android no lleva. El núcleo pide el de escritorio; la app se lo da traducido a ES (gl.cpp).
# Uso: core.sh <carpeta-del-NDK> <carpeta-de-trabajo> <destino.so>
# Pide git, CMake, Ninja y las cabeceras de OpenGL (GL/ y KHR/, en Linux el paquete libgl-dev; en otro sitio, GL_HEADERS).
set -euo pipefail

here="$(cd "$(dirname "$0")/../../../tools/core/melonds" && pwd)"
# shellcheck source=/dev/null
source <(tr -d '\r' < "$here/source.env")
ndk="$1" work="$2" out="$3"
headers="${GL_HEADERS:-/usr/include}"
[ -f "$headers/GL/glcorearb.h" ] || { echo "Faltan las cabeceras de OpenGL en '$headers' (libgl-dev, o GL_HEADERS)." >&2; exit 1; }
# La carpeta se vacía entera: solo si no existe o la creó este script (lleva su marca).
if [ -e "$work" ] && [ ! -e "$work/.sslink-core" ]; then
  echo "'$work' ya existe y no es una carpeta de trabajo de este script: no la vacío." >&2
  exit 1
fi
rm -rf "${work:?}"
mkdir -p "$work/gl/GL" "$work/gl/KHR"
touch "$work/.sslink-core"
work="$(cd "$work" && pwd)"

checkout() { # repo commit carpeta
  git -c init.defaultBranch=main init -q "$3"
  git -C "$3" config core.autocrlf false
  git -C "$3" fetch -q --depth 1 "$1" "$2"
  git -C "$3" checkout -q FETCH_HEAD
}
checkout "$MELONDSDS_REPO" "$MELONDSDS_COMMIT" "$work/melonds-ds"
checkout "$MELONDS_REPO" "$MELONDS_COMMIT" "$work/melonDS"
git -C "$work/melonds-ds" apply --whitespace=nowarn "$here/patches/melonds-ds-audio-video-enable.patch"
git -C "$work/melonDS" apply --whitespace=nowarn "$here/patches/melonDS-skip-draw-2d.patch"

# Solo estas cabeceras: con toda la carpeta entrarían las del PC. Y ninguna biblioteca: el núcleo busca las funciones de
# OpenGL en marcha, pero CMake quiere una, así que se le da vacía.
cp "$headers/GL/"{gl,glext,glcorearb}.h "$work/gl/GL/"
cp "$headers/KHR/khrplatform.h" "$work/gl/KHR/"
echo '!<arch>' > "$work/none.a"

cmake -S "$work/melonds-ds" -B "$work/b" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_TOOLCHAIN_FILE="$ndk/build/cmake/android.toolchain.cmake" -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-26 -DANDROID_STL=c++_static \
  -DCMAKE_SHARED_LINKER_FLAGS=-Wl,-z,max-page-size=16384 \
  -DMELONDSDS_VERSION_SUFFIX="-sslink.${SSLINK_BUILD}" -DFETCHCONTENT_SOURCE_DIR_MELONDS="$work/melonDS" \
  -DENABLE_OPENGL=ON -DOPENGL_PROFILE=OpenGL -DOPENGL_INCLUDE_DIR="$work/gl" \
  -DOPENGL_opengl_LIBRARY="$work/none.a" -DOPENGL_glx_LIBRARY="$work/none.a" -DOPENGL_gl_LIBRARY="$work/none.a"
cmake --build "$work/b" --parallel
mkdir -p "$(dirname "$out")"
cp "$work/b/src/libretro/melondsds_libretro_android.so" "$out"
