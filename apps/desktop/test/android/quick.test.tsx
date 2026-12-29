// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Quick } from '../../src/android/page/Quick';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('la velocidad y la imagen se cambian con un toque, y dice si el dispositivo no llega', () => {
  const box = document.body.appendChild(document.createElement('div'));
  const root = createRoot(box);
  const onChange = vi.fn();
  const show = (realSpeed: number | null, resolution = 1, opened = { wanted: 1, shown: 1 }, detail = true) =>
    act(() => root.render(<Quick locale="en" settings={{ speed: 4, filter: null, resolution }} realSpeed={realSpeed} opened={opened} detail={detail} onChange={onChange} />));
  const button = (text: string) => Array.from(box.querySelectorAll('button')).find((b) => b.textContent === text)!;
  show(null);
  expect(box.querySelector('.popover')).toBeNull();
  act(() => button('4×').click());
  act(() => button('2×').click());
  expect(onChange).toHaveBeenLastCalledWith({ speed: 2 });
  act(() => button('xBRZ').click());
  expect(onChange).toHaveBeenLastCalledWith({ filter: 'xbrz' });
  expect(box.querySelector('.choices [aria-pressed=true]')!.textContent).toBe('4×');
  expect(box.textContent).not.toContain('keep up');
  show(2.5);
  expect(box.textContent).toContain('running at 2.5×');
  act(() => button('x6').click());
  expect(onChange).toHaveBeenLastCalledWith({ resolution: 6 });
  show(null, 6);
  expect(box.textContent).toContain('next time you open the game');
  show(null, 6, { wanted: 6, shown: 1 });
  expect(box.textContent).toContain("couldn't draw with more detail");
  show(null, 6, { wanted: 6, shown: 6 });
  expect(box.textContent).toContain('More detail in the scenery');
  show(null, 6, { wanted: 1, shown: 1 }, false); // una 3DS: siempre a su resolución
  expect(button('x6')).toBeUndefined();
  expect(button('xBRZ')).toBeDefined();
  act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  expect(box.querySelector('.popover')).toBeNull();
  act(() => root.unmount());
});
