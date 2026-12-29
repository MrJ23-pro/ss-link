// Ocupa el sitio de `koffi` al compilar para Android: su cargador busca el binario en node_modules, y en el teléfono va
// con las demás bibliotecas de la app. La ruta la da quien arranca Node.
import { constants } from 'node:os';

const native = { exports: {} as Record<string, unknown> };
process.dlopen(native, process.env.SSLINK_KOFFI!, constants.dlopen.RTLD_NOW);

export default native.exports;
