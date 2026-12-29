# 0080. La app de Android, con el Node y la ventana de la de escritorio

- Fecha: 2026-12-29

## Contexto

Se quiere jugar desde un teléfono Android con quien juega en el ordenador o en otro teléfono, con los juegos de DS y de 3DS. La app de escritorio es Electron, que no existe en Android, pero casi todo su código no depende de él: el motor es Node con un núcleo libretro y la ventana es una página. De momento es para uso privado: un APK que se instala a mano, sin tienda.

## Decisión

- **El mismo código en otro envoltorio** (`apps/desktop/android` y `src/android`): una app de una pantalla en Java, con un WebView que enseña la ventana del escritorio y un proceso de Node que hace de proceso principal. `App` admite `extras`, que es lo único que cambia de la ventana: cómo se colocan las pantallas y lo que se pone encima.
- **Node es nodejs-mobile**, como ejecutable aparte. Android solo deja ejecutar lo que viene en la carpeta de bibliotecas de la app, así que va como `libsslink.so`. Un motor por ROM sigue siendo un proceso (ADR 0005), con `fork`.
- **Los `MessagePort` de Electron son WebSockets en `127.0.0.1`**, con una clave nueva en cada arranque: sin ella, otra app del teléfono podría usarlos. La conexión con la sala sigue en la página (ADR 0013).
- **El núcleo es el nuestro (ADR 0032), compilado para Android al hacer el APK** (`android/core.sh`), con OpenGL: el oficial de Android va sin él y no puede dibujar a más resolución. Koffi es el suyo para Android.
- **Dibujar a más resolución (ADR 0070) es con OpenGL ES 3.2**, que es lo que tienen los teléfonos. El núcleo pide el de escritorio: `gl.cpp` abre el contexto, traduce las pocas funciones que cambian y le da los programas de la tarjeta gráfica ya traducidos (`gl-shaders.inc`, de `shaders.mjs`), que busca por la huella del original. Los prueba todos al abrir. **Si algo no vale, se dibuja por software** y el menú lo dice; si el motor se cae en el primer medio minuto, esa versión de la app no lo vuelve a intentar.
- **De lo dibujado viajan dos cosas**: las dos pantallas a la resolución de la consola, como siempre, y la de arriba a 4× como mucho, en RGB565. A 6×, las dos enteras serían 14 MB por imagen; así son 2. La de abajo son menús, que a más resolución saldrían igual. La página pone la buena en el lienzo del filtro, encima de la otra: si WebGL falla, se ve la de siempre.
- **Esas imágenes van por una respuesta HTTP que no acaba**, no por el WebSocket: medido en Chromium, pasa de unos 100 MB/s a más de 400.
- **Los botones en pantalla son un mando más** para la ventana (`navigator.getGamepads`).
- **En una consola de dos pantallas** (la AYN Thor), la táctil de la DS va en la otra: la página abre una ventana con `window.open`, `MainActivity` la pone en una `Presentation` sobre esa pantalla y la página dibuja en ella directamente. Solo con un juego en marcha. Si no hay otra pantalla o Android no deja usarla, las dos van en una, como en un teléfono. Android no dice si la otra pantalla se toca (puede ser una tele), así que un botón las junta, y se recuerda. La app va siempre en la principal, porque Android no deja poner ahí una `Presentation`.
- **En segundo plano se guarda y se para**: Android puede cerrar la app sin avisar.
- **El de 3DS es el nuestro** (ADR 0073), compilado aparte con `tools/core/azahar/build-android.sh`: el oficial no deja leer la memoria del juego. Abre el Vulkan del teléfono y dibuja a la resolución de la consola.
- **Vive en `apps/desktop`**, no en un paquete suyo: usa medio escritorio, y un paquete no puede importar archivos de otro (ADR 0003).

## Alternativas consideradas

- **Reescribir la app en Kotlin**: habría que rehacer los motores, que son lo que hace ss-link, y mantener dos.
- **Un núcleo en WebAssembly dentro del WebView**: sin JIT, un teléfono no llega a la velocidad de la DS, y habría que cambiar cómo los motores leen y escriben la memoria.
- **Dibujar directamente en una superficie de Android**, sin pasar por la página: lo más rápido, pero habría que rehacer en Java lo que la ventana pone encima del juego y cómo coloca las pantallas.
- **El modo `compute` en OpenGL ES**: sus programas no se traducen tal cual (usan enlaces que ES no admite).
- **Mandar la imagen desde el ordenador al teléfono**: obliga a tener el ordenador encendido y añade retraso.
- **Un paquete `apps/android`**: obligaba a sacar antes lo común a otro, moviendo medio escritorio sin que cambie nada para quien juega.
- **Otra página completa en la segunda pantalla**, con su conexión al motor: habría que repartir las imágenes y juntar el toque de una con los botones de la otra. Con `window.open` las dos son del mismo programa y no hay nada que mandar.
- **Capacitor o React Native**: solo resuelven el WebView, que es la parte fácil.

## Consecuencias

- El Node de Android es un 18 sin ICU: lo que le falta lo ponen `src/android/node/compat.ts` y `android/build.mjs`. Usar en el motor algo más moderno puede romper solo Android.
- Cambiar `App.tsx` o `style.css` cambia también la app del teléfono.
- En DS, la resolución se elige en el menú rápido, no en Ajustes: 1×, 2×, 3×, 4× y 6×, y de fábrica 1×. Si el 3D saliera en la pantalla de abajo, se vería a la de la consola.
- Subir la versión del núcleo obliga a volver a traducir sus programas (`shaders.mjs`).
- Comprobado con el juego en un OpenGL ES 3.2 por software; en un teléfono, aún no.
- La 3DS pide Vulkan 1.1 y mucha más potencia que la DS: que un teléfono llegue a su velocidad hay que mirarlo en él. Va siempre a 1×.
- Solo funciona en teléfonos de 64 bits (arm64) con Android 8 o posterior.
- `pnpm build` no compila nada de Android: el APK pide el SDK de Android y se hace aparte (`pnpm --filter @ss-link/desktop apk`).
