// El Node de Android va sin ICU: una expresión regular con `\p{…}` es allí un error de sintaxis, y con ella no arrancaría
// el proceso entero. Al compilar, cada una se cambia por los rangos que significa. Lo carga build.mjs con Node.

/** Los caracteres de una propiedad, como rangos de una clase (`\u{0}-\u{1f}`). */
export function rangesOf(property: string): string {
  const is = new RegExp(`\\p{${property}}`, 'u');
  const hex = (n: number) => `\\u{${n.toString(16)}}`;
  let ranges = '';
  let from = -1;
  for (let c = 0; c <= 0x110000; c++) {
    const inside = c <= 0x10ffff && is.test(String.fromCodePoint(c));
    if (inside && from < 0) from = c;
    if (!inside && from >= 0) {
      ranges += c - 1 === from ? hex(from) : `${hex(from)}-${hex(c - 1)}`;
      from = -1;
    }
  }
  return ranges;
}

/** Solo dentro de una clase (`[…\p{Cc}…]`), que es donde se usan; cualquier otra para la compilación. */
export function withoutUnicodeProperties(code: string): string {
  const known = new Map<string, string>();
  const out = code.replace(/\[(?:\\.|[^\]\\\n])*\]/g, (set) =>
    set.replace(/\\p\{([\w=]+)\}/g, (_, property: string) => {
      if (!known.has(property)) known.set(property, rangesOf(property));
      return known.get(property)!;
    }),
  );
  const left = /\\[pP]\{[^}]*\}/.exec(out);
  if (left) throw new Error(`Esta expresión no vale en Android: …${out.slice(Math.max(0, left.index - 40), left.index + 40)}…`);
  return out;
}
