#!/usr/bin/env bash
# Compila el núcleo de 3DS para la app de Android (ADR 0080), en Linux o macOS: el mismo Azahar de build.sh, con
# android/*.patch encima de patches/.
# Uso:  ANDROID_NDK_HOME=<ndk> tools/core/azahar/build-android.sh [carpeta-de-trabajo]
# Lo deja donde lo busca `pnpm --filter @ss-link/desktop apk`: apps/desktop/android/dist/downloads.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=/dev/null
source "$here/source.env"
version="${AZAHAR_VERSION}-sslink.${SSLINK_BUILD}"
: "${ANDROID_NDK_HOME:?Di dónde está el NDK de Android en ANDROID_NDK_HOME.}"
work="${1:-${TMPDIR:-/tmp}/sslink-core-3ds-android}"
if [ -e "$work" ] && [ ! -e "$work/.sslink-core" ]; then
  echo "'$work' ya existe y no es una carpeta de trabajo de build-android.sh: no la vacío. Pasa otra que no exista." >&2
  exit 1
fi
rm -rf "$work"
mkdir -p "$work/az"
touch "$work/.sslink-core"

source_name="azahar-unified-source-${AZAHAR_VERSION}.tar.xz"
curl -fsSL --retry 3 -o "$work/$source_name" "$AZAHAR_REPO/releases/download/${AZAHAR_VERSION}/$source_name"
echo "$AZAHAR_SOURCE_SHA256  $work/$source_name" | shasum -a 256 -c -
tar -xf "$work/$source_name" -C "$work/az" --strip-components=1
for patch in "$here/patches/"*.patch "$here/android/"*.patch; do
  patch -d "$work/az" -p1 --fuzz=0 < "$patch"
done

cmake -S "$work/az" -B "$work/b" -G Ninja -DCMAKE_BUILD_TYPE=Release -DGIT_TAG="$version" \
  -DENABLE_LIBRETRO=ON -DENABLE_VULKAN=ON -DENABLE_LTO=OFF -DENABLE_TESTS=OFF \
  -DCITRA_WARNINGS_AS_ERRORS=OFF -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \
  -DCMAKE_TOOLCHAIN_FILE="$ANDROID_NDK_HOME/build/cmake/android.toolchain.cmake" \
  -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-26 -DANDROID_STL=c++_static \
  -DCMAKE_SHARED_LINKER_FLAGS=-Wl,-z,max-page-size=16384
cmake --build "$work/b" --target citra_libretro --parallel "$(getconf _NPROCESSORS_ONLN)"

out="$here/../../../apps/desktop/android/dist/downloads"
mkdir -p "$out"
cp "$work/b/bin/Release/azahar_libretro.so" "$out/libazahar_libretro-$version.so"
echo "== listo: $out/libazahar_libretro-$version.so"
