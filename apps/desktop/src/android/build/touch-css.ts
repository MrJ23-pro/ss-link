/** Con el dedo no se pasa por encima de nada: `:hover` se queda puesto en lo último que se tocó. Aquí es lo que se está pulsando. */
export const forTouch = (css: string) => css.replaceAll(':hover', ':active');
