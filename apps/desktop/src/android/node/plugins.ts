// Los plugins de la app de escritorio, sin la 3DS: su emulador pide abrir Vulkan sin ventana y mucha más potencia.
import type { Plugins } from '@ss-link/core';
import { plugins as desktop } from '../../plugins';

const SYSTEM = 'nds';

export const plugins: Plugins = {
  ...desktop,
  systems: desktop.systems.filter((s) => s.id === SYSTEM),
  engines: desktop.engines.filter((e) => e.systemId === SYSTEM),
};
