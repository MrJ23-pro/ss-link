// La página del WebView: la ventana de la app de escritorio, con los botones en pantalla y lo que cambia en un teléfono.
import './compat';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { App, type AppExtras } from '../../renderer/App';
import { loadSettings, saveSettings } from '../../renderer/settings';
import { texts } from '../texts';
import { connect, type AndroidApi } from './connection';
import { VirtualPad } from './pad';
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
  const { locale } = window.sslink.language;
  const t = texts[locale];
  const answer = (choice: number) => {
    question!.answer(choice);
    setQuestion(null);
  };

  const extras: AppExtras = {
    // De pie, una pantalla encima de otra; tumbado, una al lado de otra. Lo demás (tamaño, orden) es lo elegido.
    arrange: (a) => ({ ...a, direction: portrait ? 'stacked' : 'side' }),
    render: ({ playing, column, setColumn }) => (
      <>
        <Playing on={playing} />
        {playing && column && <div className="scrim" onClick={() => setColumn(false)} />}
        {playing && !column && padShown && <TouchControls pad={pad} />}
        {playing && !column && (
          <nav id="phone-bar">
            <button type="button" onClick={() => setColumn(true)}>{t.panel}</button>
            <button type="button" aria-label={padShown ? t.hidePad : t.showPad} title={padShown ? t.hidePad : t.showPad} onClick={() => setPadShown(!padShown)}>🎮</button>
            {other && <button type="button" onClick={() => join(!together)}>{together ? t.apart : t.together}</button>}
          </nav>
        )}
        {!playing && <button type="button" id="open-saves" onClick={() => setSavesOpen(true)}>{t.saves}</button>}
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
