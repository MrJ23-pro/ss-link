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
  const show = (realSpeed: number | null) =>
    act(() => root.render(<Quick locale="en" settings={{ speed: 4, filter: null }} realSpeed={realSpeed} onChange={onChange} />));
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
  act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  expect(box.querySelector('.popover')).toBeNull();
  act(() => root.unmount());
});
