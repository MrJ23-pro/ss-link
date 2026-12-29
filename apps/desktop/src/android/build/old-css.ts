// style.css para un WebView sin actualizar. Los colores, para uno sin `light-dark()` (Chrome 123) ni `color-mix()` (111). Una variable con ellos no
// se queda con el valor de antes: se queda sin ninguno. Se añaden al final los mismos, ya elegidos para cada tema.

const plain = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** Un gris a medias se ve igual sobre claro que sobre oscuro. */
const FAINT = '#80808038';

export function forOldWebView(css: string): string {
  const code = plain(css);
  const variables = [...code.matchAll(/(--[\w-]+):\s*([^;{}]+);/g)].map(([, name, value]) => ({ name, value }));
  const light = [...code.matchAll(/(\[data-theme='[\w-]+'\])\s*\{\s*color-scheme: light;/g)].map((m) => m[1]);
  const pairs = variables.filter((v) => v.value.includes('light-dark('));
  const chosen = (side: 1 | 2) =>
    pairs.map(({ name, value }) => `${name}: ${value.replace(/light-dark\(\s*(#\w+)\s*,\s*(#\w+)\s*\)/g, (_, ...colors: string[]) => colors[side - 1])};`).join(' ');
  const mixed = variables.filter((v) => v.value.includes('color-mix(')).map(({ name }) => `${name}: ${FAINT};`);
  const added = `
@supports not (color: light-dark(#000, #fff)) {
  :root { ${chosen(2)} }
  ${light.join(', ')} { ${chosen(1)} }
}
@supports not (color: color-mix(in srgb, #000, #fff)) {
  :root { ${mixed.join(' ')} }
}
`;
  if (/light-dark\((?!#000, #fff)/.test(added)) throw new Error('Hay un light-dark() que no se sabe cambiar');
  // `cqw` es de Chrome 105, y solo lo usa la portada, que aquí ocupa todo el ancho.
  return css.replace(/(\d)cqw\b/g, '$1vw') + added;
}
