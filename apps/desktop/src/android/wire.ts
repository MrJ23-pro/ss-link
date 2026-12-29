// Cómo viajan los mensajes entre Node y el WebView, por un WebSocket local. En el escritorio van por un MessagePort, que
// copia cualquier dato (clonado estructurado); aquí hay que escribirlos: un texto JSON y, detrás, los bytes tal cual.

type Tagged = { $: string; [k: string]: unknown };
const VIEWS = { Uint8Array, Uint8ClampedArray, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array } as const;
type ViewName = keyof typeof VIEWS;

/** Los bytes de cada trozo empiezan en un múltiplo de 8: así vale cualquier tipo de número. */
const padded = (n: number) => (n + 7) & ~7;
const isView = (v: object): v is Uint8Array => ArrayBuffer.isView(v) && !(v instanceof DataView);
/** `Buffer`, de Node, es un `Uint8Array`: en el navegador no existe. */
const viewName = (v: object): ViewName => (Object.keys(VIEWS) as ViewName[]).find((n) => v instanceof VIEWS[n])!;

export function encode(message: unknown): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  let at = 0;
  const bytes = (kind: string, b: Uint8Array): Tagged => {
    const tag = { $: kind, at, length: b.length };
    parts.push(b);
    at += padded(b.length);
    return tag;
  };
  const pack = (v: unknown): unknown => {
    switch (typeof v) {
      case 'undefined':
        return { $: 'undefined' };
      case 'number':
        return Number.isFinite(v) ? v : { $: 'number', v: String(v) };
      case 'bigint':
        return { $: 'bigint', v: String(v) };
      case 'function':
      case 'symbol':
        throw new TypeError(`No se puede enviar: ${typeof v}`);
      case 'object':
        break;
      default:
        return v;
    }
    if (v === null) return null;
    if (Array.isArray(v)) return v.map(pack);
    if (v instanceof ArrayBuffer) return bytes('ArrayBuffer', new Uint8Array(v));
    if (isView(v)) return bytes(viewName(v), new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    if (v instanceof Map) return { $: 'Map', v: [...v].map(pack) };
    if (v instanceof Set) return { $: 'Set', v: [...v].map(pack) };
    if (v instanceof Date) return { $: 'Date', v: v.getTime() };
    const plain = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)]));
    return '$' in plain ? { $: 'object', v: plain } : plain;
  };
  const head = new TextEncoder().encode(JSON.stringify(pack(message)));
  const start = padded(4 + head.length);
  const out = new Uint8Array(start + at);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let to = start;
  for (const p of parts) {
    out.set(p, to);
    to += padded(p.length);
  }
  return out;
}

export function decode(data: Uint8Array): unknown {
  const length = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true);
  const start = padded(4 + length);
  const unpackAll = (o: object) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, unpack(x)]));
  const unpack = (v: unknown): unknown => {
    if (typeof v !== 'object' || v === null) return v;
    if (Array.isArray(v)) return v.map(unpack);
    if (!('$' in v)) return unpackAll(v);
    const tag = v as Tagged;
    switch (tag.$) {
      case 'undefined':
        return undefined;
      case 'number':
        return Number(tag.v);
      case 'bigint':
        return BigInt(tag.v as string);
      case 'Map':
        return new Map((tag.v as unknown[]).map(unpack) as [unknown, unknown][]);
      case 'Set':
        return new Set((tag.v as unknown[]).map(unpack));
      case 'Date':
        return new Date(tag.v as number);
      case 'object':
        return unpackAll(tag.v as object);
    }
    const from = start + (tag.at as number);
    if (from + (tag.length as number) > data.length) throw new RangeError('Mensaje cortado');
    const { buffer } = new Uint8Array(data.subarray(from, from + (tag.length as number))); // una copia, con su propio buffer
    if (tag.$ === 'ArrayBuffer') return buffer;
    const View = VIEWS[tag.$ as ViewName];
    if (!View) throw new TypeError(`Mensaje desconocido: ${tag.$}`);
    return new View(buffer);
  };
  return unpack(JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + length))));
}
