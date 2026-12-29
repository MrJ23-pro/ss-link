// La página de la segunda pantalla (second.html): está vacía, y avisa a la de la app de que ya puede dibujar en ella.
import type {} from './bridge';
(window.opener as Window | null)?.sslinkSecondReady?.(window);
