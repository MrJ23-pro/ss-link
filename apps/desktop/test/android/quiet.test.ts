// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { quietWhenIdle } from '../../src/android/page/quiet';

const quiet = () => document.documentElement.classList.contains('quiet');

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

it('atenúa los iconos tras un rato sin tocar, y un toque los devuelve', () => {
  const stop = quietWhenIdle(window, 4000);
  expect(quiet()).toBe(false);
  vi.advanceTimersByTime(4000);
  expect(quiet()).toBe(true);
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  expect(quiet()).toBe(false);
  vi.advanceTimersByTime(3999);
  expect(quiet()).toBe(false);
  vi.advanceTimersByTime(1);
  expect(quiet()).toBe(true);
  stop();
  expect(quiet()).toBe(false);
});

it('con un menú abierto no: el menú va dentro de la tira', () => {
  document.body.innerHTML = '<div class="popover"></div>';
  const stop = quietWhenIdle(window, 4000);
  vi.advanceTimersByTime(9000);
  expect(quiet()).toBe(false);
  document.body.innerHTML = '';
  vi.advanceTimersByTime(4000);
  expect(quiet()).toBe(true);
  stop();
  vi.advanceTimersByTime(9000);
  expect(quiet()).toBe(false);
});
