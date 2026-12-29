import { expect, test } from 'vitest';
import { crossAt, PAD, VirtualPad } from '../../src/android/page/pad';

const pressed = (pad: VirtualPad) => pad.read().buttons.flatMap((b, i) => (b.pressed ? [i] : []));

test('cada dedo tiene sus botones, y soltar uno no suelta los demás', () => {
  const pad = new VirtualPad();
  pad.hold(1, [PAD.UP]);
  pad.hold(2, [PAD.B]);
  expect(pressed(pad)).toEqual([PAD.B, PAD.UP]);
  pad.release(1);
  expect(pressed(pad)).toEqual([PAD.B]);
});

test('un toque más corto que un refresco se lee una vez', () => {
  const pad = new VirtualPad();
  pad.hold(1, [PAD.A]);
  pad.release(1);
  expect(pressed(pad)).toEqual([PAD.A]);
  expect(pressed(pad)).toEqual([]);
});

test('la cruceta: el centro no es nada, y en diagonal van dos', () => {
  expect(crossAt(0.1, 0)).toEqual([]);
  expect(crossAt(0.9, 0.1)).toEqual([PAD.RIGHT]);
  expect(crossAt(-0.9, 0.2)).toEqual([PAD.LEFT]);
  expect(crossAt(0, -1)).toEqual([PAD.UP]);
  expect(crossAt(0.1, 1)).toEqual([PAD.DOWN]);
  expect(crossAt(0.7, 0.7)).toEqual([PAD.RIGHT, PAD.DOWN]);
  expect(crossAt(-0.7, -0.7)).toEqual([PAD.LEFT, PAD.UP]);
});
