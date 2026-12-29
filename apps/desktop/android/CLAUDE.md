# La app de Android

Otro envoltorio para el motor y la ventana del escritorio (ADR 0080). Juegos de DS y de 3DS. El código está en `../src/android/` y sus tests en `../test/android/`; aquí, lo que compila el APK.

- `native/`: la parte de Java. `MainActivity` es la pantalla (WebView, elegir y guardar archivos), `SecondScreen` pone en la otra pantalla, si la hay, la ventana que abre la página, y `NodeProcess` arranca Node, le pasa las rutas en variables `SSLINK_*` y espera la línea `SSLINK_READY <dirección>`. Node vive mientras tenga abierta su entrada.
- `src/android/node/`: `main.ts` hace lo que `main.ts` en el escritorio y sirve la página; `engine.ts` es el motor, uno por ROM. Los dos empiezan por `compat.ts`: es un Node 18 **sin ICU** (sin `Intl`, sin `\p{…}`, sin `crypto` global, sin `toSorted`…). `build.mjs` cambia las `\p{…}` y falla si no puede.
- `src/android/page/`: la página. `connection.ts` pone `window.sslink`, el del preload del escritorio; `pad.ts` y `TouchControls.tsx`, los botones; `stylus.ts`, el dedo en la pantalla táctil; `second-screen.ts` abre la ventana de la segunda pantalla (`second.html`, vacía) y `GameView` dibuja en ella la táctil; `android.css` va encima de `style.css`. `Quick.tsx` es la velocidad y el filtro de imagen a un toque, y `quiet.ts` atenúa los iconos con dos pantallas. En `style.css`, `:hover` pasa a `:active` (`build/touch-css.ts`): con el dedo se quedaría puesto. Lo que se mueve, solo con `transform` y `opacity`, y con `animation` en el cajón de la sala: un `transform` puesto metería sus diálogos dentro.
- `src/android/wire.ts`: cómo viajan los mensajes por los WebSockets locales. Admite lo que admite un `MessagePort`.
- Las ROMs elegidas se copian a la carpeta de la app (`imports.ts`); las que no usa la biblioteca se borran al arrancar.

## Dibujar a más resolución

- `native/app/src/main/cpp/gl.cpp` (`libsslinkgl.so`) es el OpenGL que ve el núcleo; lo usa `GlesRender` (`gles.ts`, en el adaptador). `gl-shaders.inc` lo genera `shaders.mjs`: vuelve a hacerlo si cambias de versión del núcleo.
- Las imágenes con detalle van por `/frames` del motor (`EnginePort.stream`, `page/frames.ts`); con 1× no cambia nada.
- En Linux se prueba igual: `g++ -std=c++17 -O2 -fPIC -shared gl.cpp -lEGL -lGLESv2 -ldl -o libsslinkgl.so`, junto al núcleo de Linux en `SSLINK_CORES`. Con Mesa va por software: sirve para ver que la imagen está bien, no a qué velocidad va. `gles.test.ts` lo comprueba con `SSLINK_GL_LIBRARY`.

## El APK

`pnpm --filter @ss-link/desktop apk` con `ANDROID_HOME` (SDK 35 y NDK), JDK 17 o posterior y Gradle 8.13 o posterior. Las bibliotecas se descargan con su huella (`natives.mjs`), menos los núcleos. El de DS se compila la primera vez (`core.sh`, dos minutos): pide git, CMake, Ninja y las cabeceras de OpenGL (`libgl-dev`). El de 3DS se compila antes, una vez por versión, con `ANDROID_NDK_HOME=<ndk> tools/core/azahar/build-android.sh`. **Fírmalo siempre con la misma clave** (`SSLINK_KEYSTORE`, `SSLINK_KEYSTORE_PASSWORD`): con otra, Android obliga a desinstalar la app, y con ella se van las partidas. La clave no se versiona. Sube `version` en `version.json` en cada APK que repartas.

## Probar sin teléfono

`pnpm --filter @ss-link/desktop android` deja en `android/dist/node` lo que ejecuta Node, y también arranca en Linux: necesita las variables `SSLINK_*` de `NodeProcess.launch`, el núcleo de Linux en `SSLINK_CORES` (`melondsds_libretro.so`), el `koffi.node` de Linux y un `window.SslinkAndroid` de mentira en el navegador. Pásalo con Node 18, que es lo que hay en el teléfono.
- **Dos pantallas**: con `hasSecondScreen: () => true` en ese `SslinkAndroid`, la página abre su segunda ventana en cualquier Chromium. La parte de Java, en un emulador de Android con `adb shell settings put global overlay_display_devices 1240x1080/320`. La ventana de la otra pantalla no admite el foco: si se lo quedara al tocarla, los botones dejarían de llegar al juego.
- **WebView viejos**: el de un Android sin actualizar puede ser de hace años (una AYN Thor enseñó una página vacía). La sintaxis se baja a Chrome 87, `page/compat.ts` añade lo que falta y `build/old-css.ts`, los colores. Si la ventana del escritorio usa algo nuevo, pruébalo con un Chromium viejo (`chromium-browser-snapshots`). Probado con 87, 91, 101, 109 y 114. `page/guard.ts` enseña el error si la página no llega a arrancar.
