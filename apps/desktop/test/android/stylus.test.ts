// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { stylus } from '../../src/android/page/stylus';

test('el dedo cuenta como ratón también en la ventana de la segunda pantalla', () => {
  const second = document.body.appendChild(document.createElement('iframe')).contentWindow! as Window & typeof globalThis;
  second.document.body.innerHTML = '<div id="game"><canvas></canvas></div>';
  const canvas = second.document.querySelector('canvas')!;
  const seen: string[] = [];
  for (const type of ['mousedown', 'mousemove', 'mouseup']) second.addEventListener(type, () => seen.push(type));
  stylus(second);
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    const e = new MouseEvent(type, { bubbles: true, clientX: 3, clientY: 4 });
    Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'touch' } });
    canvas.dispatchEvent(e);
  }
  expect(seen).toEqual(['mousedown', 'mousemove', 'mouseup']);
});
