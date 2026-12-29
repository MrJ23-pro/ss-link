// Lo que usa el código de ss-link y no trae el Node de Android (nodejs-mobile, Node 18 compilado sin ICU). Va lo primero
// en cada proceso. Las expresiones con `\p{…}`, que sin ICU ni se pueden leer, las cambia build.mjs.

import { webcrypto } from 'node:crypto';
import { writeSync } from 'node:fs';
import { addArrayMethods } from '../arrays';

// El Node de Android manda sus propios avisos al registro del sistema: por aquí los ve la app, que los enseña si no arranca.
process.on('uncaughtException', (err) => {
  writeSync(1, `${err instanceof Error ? err.stack : String(err)}\n`);
  process.exit(1);
});
console.error = console.log;

if (!('crypto' in globalThis)) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true, writable: true });

addArrayMethods(Array.prototype);

/** Sin ICU, `TextDecoder` no admite `fatal`: aquí se mira si el texto, vuelto a escribir, da los mismos bytes. */
export function strictDecoder(Base: typeof TextDecoder): typeof TextDecoder {
  return class extends Base {
    private readonly strict: boolean;

    constructor(label?: string, options: TextDecoderOptions = {}) {
      super(label, { ignoreBOM: options.ignoreBOM });
      this.strict = !!options.fatal;
    }

    override decode(input?: AllowSharedBufferSource, options?: TextDecodeOptions): string {
      const text = super.decode(input, options);
      if (!this.strict || !input) return text;
      const bytes = ArrayBuffer.isView(input) ? Buffer.from(input.buffer, input.byteOffset, input.byteLength) : Buffer.from(input as ArrayBuffer);
      if (!Buffer.from(text, 'utf8').equals(bytes)) throw new TypeError('The encoded data was not valid');
      return text;
    }
  } as unknown as typeof TextDecoder;
}

try {
  new TextDecoder('utf-8', { fatal: true });
} catch {
  globalThis.TextDecoder = strictDecoder(TextDecoder);
}
