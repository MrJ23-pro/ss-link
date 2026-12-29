/**
 * Cómo se llama el archivo de un núcleo en cada sistema. En Android va dentro de la app como una biblioteca más, y el
 * instalador solo saca del APK las que se llaman `lib*.so`.
 */
export function coreFileName(core: string, platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') return `${core}.dll`;
  return platform === 'android' ? `lib${core}.so` : `${core}.so`;
}
