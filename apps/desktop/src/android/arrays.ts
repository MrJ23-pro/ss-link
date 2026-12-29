// Métodos de las listas que no traen ni el Node de Android (18) ni un WebView sin actualizar. Los que haya no se tocan.
export function addArrayMethods(proto: object): void {
  const add = (name: string, fn: (this: unknown[], ...args: never[]) => unknown) => {
    if (!(name in proto)) Object.defineProperty(proto, name, { value: fn, writable: true, configurable: true });
  };
  add('at', function (index: number) {
    return this[index < 0 ? this.length + index : index];
  });
  add('with', function (index: number, value: unknown) {
    const at = index < 0 ? this.length + index : index;
    if (at < 0 || at >= this.length) throw new RangeError('Invalid index');
    const copy = [...this];
    copy[at] = value;
    return copy;
  });
  add('toSorted', function (compare?: (a: unknown, b: unknown) => number) {
    return [...this].sort(compare);
  });
  add('toReversed', function () {
    return [...this].reverse();
  });
  add('toSpliced', function (...args: Parameters<unknown[]['splice']>) {
    const copy = [...this];
    copy.splice(...args);
    return copy;
  });
  const lastIndex = (list: unknown[], test: (v: unknown, i: number, all: unknown[]) => unknown) => {
    let i = list.length - 1;
    while (i >= 0 && !test(list[i], i, list)) i--;
    return i;
  };
  add('findLastIndex', function (test: (v: unknown, i: number, all: unknown[]) => unknown) {
    return lastIndex(this, test);
  });
  add('findLast', function (test: (v: unknown, i: number, all: unknown[]) => unknown) {
    return this[lastIndex(this, test)];
  });
}
