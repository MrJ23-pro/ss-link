// Las imágenes con más detalle que la consola: el motor las manda por una respuesta HTTP que no acaba (`EnginePort.stream`).

/** Junta los trozos que van llegando y entrega cada mensaje entero. El búfer se reutiliza: quien lo reciba, que lo copie. */
export function splitter(deliver: (message: Uint8Array) => void): (chunk: Uint8Array) => void {
  const size = new Uint8Array(4);
  let message = new Uint8Array(0);
  let length = -1; // -1: aún se está leyendo cuánto mide
  let at = 0;
  return (chunk) => {
    for (let from = 0; from < chunk.length; ) {
      const [to, wanted] = length < 0 ? [size, 4] : [message, length];
      const part = chunk.subarray(from, from + wanted - at);
      to.set(part, at);
      from += part.length;
      at += part.length;
      if (at < wanted) return;
      at = 0;
      if (length < 0) {
        length = new DataView(size.buffer).getUint32(0, true);
        if (message.length < length) message = new Uint8Array(length);
      } else {
        const done = message.subarray(0, length);
        length = -1;
        deliver(done);
      }
    }
  };
}

export async function readFrames(url: string, deliver: (message: Uint8Array) => void): Promise<void> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader();
  const push = splitter(deliver);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    push(value);
  }
}
