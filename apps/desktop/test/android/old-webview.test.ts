// Un Android sin actualizar trae un WebView de hace años: lo que le falta se añade (#página en blanco en una AYN Thor).
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { addArrayMethods } from '../../src/android/arrays';
import { forOldWebView } from '../../src/android/build/old-css';
import { forTouch } from '../../src/android/build/touch-css';
import { anySignal } from '../../src/android/page/compat';
import { guard } from '../../src/android/page/guard';

test('los métodos de las listas que faltan hacen lo mismo que los de verdad', () => {
  const proto = Object.create(null) as Record<string, (...args: unknown[]) => unknown>;
  addArrayMethods(proto);
  const list = [3, 1, 2];
  const both = (name: string, ...args: unknown[]) => {
    const real = (Array.prototype as unknown as typeof proto)[name].apply(list, args);
    expect(proto[name].apply(list, args), name).toEqual(real);
  };
  both('toSorted');
  both('toSorted', (a: number, b: number) => b - a);
  both('toReversed');
  both('toSpliced', 1, 1, 9, 8);
  both('with', -1, 7);
  both('at', -1);
  both('at', 5);
  for (const find of [(n: number) => n > 1, () => false]) {
    both('findLast', find);
    both('findLastIndex', find);
  }
  expect(list).toEqual([3, 1, 2]);
  expect(() => proto.with.call(list, 3, 0)).toThrow(RangeError);
});

test('los que ya hay no se tocan', () => {
  const at = () => 'el suyo';
  const proto = { at };
  addArrayMethods(proto);
  expect(proto.at).toBe(at);
});

test('una señal que se corta con cualquiera de las otras', () => {
  const [a, b] = [new AbortController(), new AbortController()];
  const any = anySignal([a.signal, b.signal]);
  expect(any.aborted).toBe(false);
  b.abort('fin');
  expect([any.aborted, any.reason]).toEqual([true, 'fin']);
  expect(anySignal([a.signal, b.signal]).aborted).toBe(true);
});

const css = `:root,
[data-theme='night'] { color-scheme: dark; --bg: #000; }
[data-theme='silver'] { color-scheme: light; --bg: #fff; }
/* light-dark(claro, oscuro) */
:root { --warn: light-dark(#111111, #eeeeee); --shadow: 0 1px 2px light-dark(#22222240, #00000080); --grid: color-mix(in srgb, var(--text) 22%, transparent); --type: #123; }`;

test('sin light-dark ni color-mix, cada tema lleva sus colores ya elegidos', () => {
  const out = forOldWebView(css);
  expect(out.startsWith(css)).toBe(true);
  const added = out.slice(css.length);
  expect(added).toMatch(/@supports not \(color: light-dark\(#000, #fff\)\) \{\s*:root \{ --warn: #eeeeee; --shadow: 0 1px 2px #00000080; \}\s*\[data-theme='silver'\] \{ --warn: #111111; --shadow: 0 1px 2px #22222240; \}\s*\}/);
  expect(added).toMatch(/@supports not \(color: color-mix\(in srgb, #000, #fff\)\) \{\s*:root \{ --grid: #80808038; \}\s*\}/);
  expect(added).not.toContain('--type');
});

test('con el style.css de verdad no queda ninguno sin sustituto', () => {
  const real = readFileSync(new URL('../../src/renderer/style.css', import.meta.url), 'utf8');
  const added = forOldWebView(real).slice(real.length);
  const names = [...real.matchAll(/^\s*(--[\w-]+):[^;]*(?:light-dark|color-mix)\(/gm)].map((m) => m[1]);
  expect(names.length).toBeGreaterThan(10);
  for (const name of names) expect(added, name).toContain(`${name}:`);
});

test('una página que no arranca dice por qué, en vez de quedarse vacía', () => {
  const root = { childElementCount: 0, textContent: '' };
  const say = guard({ root: () => root, language: 'es-ES', agent: 'Chrome/101' });
  say('games.toSorted is not a function');
  expect(root.textContent).toContain('games.toSorted is not a function');
  expect(root.textContent).toContain('Chrome/101');
  expect(root.textContent).toContain('Android System WebView');
});

test('con la página en marcha, un error suelto no la tapa', () => {
  const root = { childElementCount: 1, textContent: 'el juego' };
  guard({ root: () => root, language: 'en', agent: '' })('algo');
  expect(root.textContent).toBe('el juego');
});

test('lo que se mide por el ancho de la portada, aquí, por el de la pantalla: son el mismo', () => {
  expect(forOldWebView('.home { padding: 76px clamp(20px, 4cqw, 48px); }')).toContain('clamp(20px, 4vw, 48px)');
});

test('con el dedo, lo que resaltaba al pasar por encima resalta al pulsar', () => {
  expect(forTouch('button:hover { color: red } .a:not(:disabled):hover .b { top: 0 }')).toBe('button:active { color: red } .a:not(:disabled):active .b { top: 0 }');
});
