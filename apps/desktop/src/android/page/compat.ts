// Lo que usa la página y no trae un WebView sin actualizar (el de fábrica de un Android puede ser de hace años). Va lo
// primero. La sintaxis la baja build.mjs, y los colores, `build/old-css.ts`.
import { addArrayMethods } from '../arrays';

addArrayMethods(Array.prototype);

/** `AbortSignal.any`: se corta con la primera que se corte. */
export function anySignal(signals: AbortSignal[]): AbortSignal {
  const all = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      all.abort(signal.reason);
      break;
    }
    signal.addEventListener('abort', () => all.abort(signal.reason), { once: true, signal: all.signal });
  }
  return all.signal;
}
if (!('any' in AbortSignal)) Object.defineProperty(AbortSignal, 'any', { value: anySignal, configurable: true, writable: true });

if (typeof Object.hasOwn !== 'function') {
  Object.defineProperty(Object, 'hasOwn', { value: (of: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(of, key), configurable: true, writable: true });
}
