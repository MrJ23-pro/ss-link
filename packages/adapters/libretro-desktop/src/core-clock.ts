import koffi from 'koffi';

/** Con el reloj sincronizado, melonDS DS pone en la consola, en cada fotograma, la hora local del PC (ADR 0026). */
export const SYNCED_CLOCK = { melonds_start_time_mode: 'sync' } as const;

/** La zona horaria con la que el núcleo calcula la hora local. */
export interface ZoneOfTheCore {
  /** Segundos que hay que restar a la hora universal, sin horario de verano. */
  set(secondsWest: number): void;
  /** Vuelve a la del PC. */
  restore(): void;
}

/**
 * La de `msvcrt.dll`, la biblioteca de C que usa el núcleo para saber la hora. Node y Electron llevan la suya aparte: la
 * hora del resto de la app no cambia. No se usa la variable de entorno `TZ` porque esa sí es de todo el proceso.
 */
export function msvcrtZone(): ZoneOfTheCore {
  const lib = koffi.load('msvcrt.dll');
  const timezone = lib.symbol('_timezone');
  const daylight = lib.symbol('_daylight');
  const write = (secondsWest: number, summer: number) => {
    koffi.encode(timezone, 'long', secondsWest);
    koffi.encode(daylight, 'int', summer);
  };
  /** La del PC, leída antes de cambiarla. Pedirle que la vuelva a calcular (`_tzset`) no sirve si la variable `TZ` está definida. */
  let original: [number, number] | null = null;
  return {
    set(secondsWest) {
      original ??= [koffi.decode(timezone, 'long'), koffi.decode(daylight, 'int')];
      write(secondsWest, 0);
    },
    restore() {
      if (original) write(...original);
    },
  };
}

/** La zona POSIX que está `secondsWest` segundos al oeste de Greenwich, sin horario de verano. */
export function posixTz(secondsWest: number): string {
  const s = Math.abs(secondsWest);
  const two = (n: number) => String(n).padStart(2, '0');
  return `SSL${secondsWest < 0 ? '-' : ''}${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/**
 * Fuera de Windows (Linux y Android) hay una sola biblioteca de C, y la zona se le cambia con la variable `TZ` y `tzset`.
 * Se escribe con `setenv`, no con `process.env`: Node avisaría a JavaScript y cambiaría también la hora de la app.
 */
export function posixZone(): ZoneOfTheCore {
  const lib = koffi.load(null);
  const get = lib.func('const char *getenv(const char *name)');
  const put = lib.func('int setenv(const char *name, const char *value, int overwrite)');
  const drop = lib.func('int unsetenv(const char *name)');
  const reload = lib.func('void tzset()');
  /** La de antes de cambiarla; null si no había ninguna. */
  let original: { tz: string | null } | null = null;
  const write = (tz: string | null) => {
    if (tz === null) drop('TZ');
    else put('TZ', tz, 1);
    reload();
  };
  return {
    set(secondsWest) {
      original ??= { tz: get('TZ') };
      write(posixTz(secondsWest));
    },
    restore() {
      if (original) write(original.tz);
    },
  };
}

/** La zona de la biblioteca de C que usa el núcleo en este sistema. */
export const coreZone = (platform: NodeJS.Platform = process.platform): ZoneOfTheCore => (platform === 'win32' ? msvcrtZone() : posixZone());

/** La hora de la consola, a partir de la del PC (ADR 0026). Cada núcleo la recibe a su manera. */
export interface ConsoleClock {
  /** De 0 a 23, o null para seguir al PC. Se aplica en el siguiente `update`. */
  setHour(hour: number | null): void;
  /** La hora que tiene ahora la consola: la elegida, o la del PC. */
  currentHour(): number;
  /** Antes de cada fotograma, con el juego cargado. */
  update(): void;
  /** El núcleo se descarga: todo queda como estaba. */
  release(): void;
}

/** Deja fija la hora que lee el núcleo, con la fecha, los minutos y los segundos del PC. */
export class CoreClock implements ConsoleClock {
  private hour: number | null = null;
  /** Lo último que se le ha puesto al núcleo; null: la zona del PC. */
  private applied: number | null = null;

  constructor(
    private readonly zone: ZoneOfTheCore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  setHour(hour: number | null): void {
    this.hour = hour;
  }

  currentHour(): number {
    return this.hour ?? this.now().getHours();
  }

  /**
   * Antes de cada fotograma: cada vez que el PC cambia de hora, el desfase es otro. Nunca antes de cargar el juego: la
   * biblioteca lee la zona del PC la primera vez que se le pide la hora. Antes no se sabe cuál es, y borraría la puesta.
   */
  update(): void {
    const west = this.hour === null ? null : secondsWest(this.now(), this.hour);
    if (west === this.applied) return;
    if (west === null) this.zone.restore();
    else this.zone.set(west);
    this.applied = west;
  }

  release(): void {
    if (this.applied !== null) this.zone.restore();
    this.applied = null;
  }
}

/** La zona en la que ahora mismo es la hora `hour`, en la fecha del PC. */
function secondsWest(now: Date, hour: number): number {
  return now.getTimezoneOffset() * 60 - (hour - now.getHours()) * 3600;
}

/** El reloj de Azahar cuenta desde aquí, en hora local. */
const YEAR_2000 = Date.UTC(2000, 0, 1);

/**
 * El de Azahar (ADR 0073), que se pone directamente. En cada fotograma, porque entre uno y otro corre con el juego:
 * acelerado se adelantaría, y un estado de guardado no lo lleva.
 */
export class AzaharClock implements ConsoleClock {
  private hour: number | null = null;

  constructor(
    /** Milisegundos desde el año 2000, en hora local. */
    private readonly set: (milliseconds: number) => void,
    private readonly now: () => Date = () => new Date(),
  ) {}

  setHour(hour: number | null): void {
    this.hour = hour;
  }

  currentHour(): number {
    return this.hour ?? this.now().getHours();
  }

  update(): void {
    const n = this.now();
    this.set(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), this.hour ?? n.getHours(), n.getMinutes(), n.getSeconds(), n.getMilliseconds()) - YEAR_2000);
  }

  release(): void {}
}
