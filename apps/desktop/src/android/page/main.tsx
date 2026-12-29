// La página del WebView: la ventana de la app de escritorio, con los botones en pantalla y lo que cambia en un teléfono.
import './compat';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { App, type AppExtras } from '../../renderer/App';
import { loadSettings, saveSettings } from '../../renderer/settings';
import { texts } from '../texts';
import { connect, type AndroidApi } from './connection';
import { OneScreenIcon, PadIcon, PeopleIcon, SavesIcon, TwoScreensIcon } from './icons';
import { VirtualPad } from './pad';
import { Quick } from './Quick';
import { quietWhenIdle } from './quiet';
import { Saves } from './Saves';
import { SecondScreen } from './second-screen';
import { stylus } from './stylus';
import { TouchControls } from './TouchControls';

const pad = new VirtualPad();
const gamepads = navigator.getGamepads?.bind(navigator) ?? (() => []);
navigator.getGamepads = () => [...gamepads(), pad.read()] as Gamepad[];
stylus(window);

/** Se recuerda en el dispositivo: quien enseña el juego en una tele la tendrá otra vez. */
const TOGETHER = 'sslink.android.together';
const hasOther = () => window.SslinkAndroid.hasSecondScreen?.() ?? false;
let showOther: (there: boolean) => void = () => {};
let showTouch: (where: Window | null) => void = () => {};
const second = new SecondScreen<Window>({
  has: hasOther,
  open: () => window.open('second.html', '_blank'),
  changed: (where) => {
    document.documentElement.classList.toggle('two-screens', where !== null);
    showTouch(where);
  },
});
second.allow(window.localStorage.getItem(TOGETHER) === null);
window.sslinkScreens = () => {
  second.update();
  showOther(hasOther());
};
window.sslinkSecondReady = (where) => {
  stylus(where);
  second.ready(where);
};
/** Sin deshacer nada al quitarlo: un diálogo lo quita, y el juego sigue. */
function Playing({ on }: { on: boolean }) {
  useEffect(() => second.want(on), [on]);
  return null;
}

/**
 * Lo que oscurece el juego detrás del cajón de la sala. Sigue montado para irse poco a poco, y anota que el cajón se ha abierto:
 * si no, al empezar a jugar se vería cerrarse uno que nadie ha abierto (`.drawer-used` en android.css).
 */
function Scrim({ open, onClose }: { open: boolean; onClose(): void }) {
  useEffect(() => {
    if (open) document.documentElement.classList.add('drawer-used');
  }, [open]);
  useEffect(() => () => document.documentElement.classList.remove('drawer-used'), []);
  return <div className={open ? 'scrim open' : 'scrim'} onClick={onClose} />;
}

// En un teléfono la columna tapa el juego: la primera vez, cerrada.
if (window.localStorage.getItem('sslink.player') === null) saveSettings(window.localStorage, { ...loadSettings(window.localStorage), column: false });

interface Question {
  message: string;
  choices: string[];
  answer(choice: number): void;
}
let showQuestion: (q: Question) => void = () => {};
const ask = (message: string, choices: string[]) => new Promise<number>((answer) => showQuestion({ message, choices, answer }));

const PORTRAIT = window.matchMedia('(orientation: portrait)');

function Phone({ android }: { android: AndroidApi }) {
  const [portrait, setPortrait] = useState(PORTRAIT.matches);
  const [touch, setTouch] = useState<Window | null>(null);
  showTouch = setTouch;
  const [other, setOther] = useState(hasOther);
  showOther = setOther;
  const [together, setTogether] = useState(() => window.localStorage.getItem(TOGETHER) !== null);
  const join = (on: boolean) => {
    if (on) window.localStorage.setItem(TOGETHER, '1');
    else window.localStorage.removeItem(TOGETHER);
    setTogether(on);
    second.allow(!on);
  };
  /** Lo que ha elegido el jugador. Sin elegir, con dos pantallas no hacen falta: quien las tiene lleva botones de verdad. */
  const [padChosen, setPadShown] = useState<boolean | null>(null);
  const padShown = padChosen ?? !touch;
  const [question, setQuestion] = useState<Question | null>(null);
  const [savesOpen, setSavesOpen] = useState(false);
  /** Cambia para volver a montar la portada: tras importar una partida, su fecha es otra. */
  const [round, setRound] = useState(0);
  showQuestion = setQuestion;
  useEffect(() => {
    const turned = () => setPortrait(PORTRAIT.matches);
    PORTRAIT.addEventListener('change', turned);
    return () => PORTRAIT.removeEventListener('change', turned);
  }, []);
  useEffect(() => (touch ? quietWhenIdle(window) : undefined), [touch]);
  const { locale } = window.sslink.language;
  const t = texts[locale];
  const answer = (choice: number) => {
    question!.answer(choice);
    setQuestion(null);
  };

  const extras: AppExtras = {
    // De pie, una pantalla encima de otra; tumbado, una al lado de otra. Lo demás (tamaño, orden) es lo elegido.
    arrange: (a) => ({ ...a, direction: portrait ? 'stacked' : 'side' }),
    render: ({ playing, resolution, stick, settings: { column, ...settings }, realSpeed, change }) => (
      <>
        <Playing on={playing} />
        {playing && <Scrim open={column} onClose={() => change({ column: false })} />}
        {playing && !column && padShown && <TouchControls pad={pad} />}
        {playing && !column && (
          <nav id="phone-bar">
            <button type="button" aria-label={t.panel} title={t.panel} onClick={() => change({ column: true })}><PeopleIcon /></button>
            <button type="button" aria-label={padShown ? t.hidePad : t.showPad} title={padShown ? t.hidePad : t.showPad} onClick={() => setPadShown(!padShown)}><PadIcon /></button>
            <Quick locale={locale} settings={settings} realSpeed={realSpeed} opened={resolution} detail={!stick /* la 3DS, la única con joystick */} onChange={change} />
            {other && (
              <button type="button" aria-label={together ? t.apart : t.together} title={together ? t.apart : t.together} onClick={() => join(!together)}>
                {together ? <TwoScreensIcon /> : <OneScreenIcon />}
              </button>
            )}
          </nav>
        )}
        {savesOpen && (
          <Saves locale={locale} api={android} library={window.sslink.library} ask={ask}
            onClose={(changed) => {
              setSavesOpen(false);
              if (changed) setRound(round + 1);
            }} />
        )}
        {question && (
          <div className="modal-backdrop">
            <div className="modal" role="dialog" aria-modal="true">
              <p>{question.message}</p>
              <div className="actions">
                {question.choices.map((c, i) => (
                  <button key={i} onClick={() => answer(i)}>{c}</button>
                ))}
                <button onClick={() => answer(-1)}>{t.cancel}</button>
              </div>
            </div>
          </div>
        )}
      </>
    ),
    homeActions: (
      <button type="button" id="open-saves" aria-label={t.saves} onClick={() => setSavesOpen(true)}>
        <SavesIcon />
        <span>{t.saves}</span>
      </button>
    ),
    homeKey: round,
    touchWindow: touch,
  };
  return <App extras={extras} />;
}

const root = createRoot(document.getElementById('root')!);
void connect({
  ask,
  lost: () => {
    const { locale } = window.sslink?.language ?? { locale: 'en' as const };
    flushSync(() => root.render(<p className="error">{texts[locale].lost}</p>));
  },
}).then(({ android, ...api }) => {
  window.sslink = api;
  root.render(<Phone android={android} />);
});
