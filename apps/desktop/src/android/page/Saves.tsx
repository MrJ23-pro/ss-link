// Traer y llevarse partidas: en Android la carpeta de la app no se puede abrir desde fuera.
import type { Locale } from '@ss-link/core';
import { useEffect, useState } from 'react';
import type { LibraryApi, RomRow } from '../../preload/preload';
import { texts } from '../texts';
import { pickFile, saveFile } from './bridge';
import type { AndroidApi } from './connection';

export function Saves({ locale, api, library, ask, onClose }: { locale: Locale; api: AndroidApi; library: LibraryApi; ask(message: string, choices: string[]): Promise<number>; onClose(changed: boolean): void }) {
  const t = texts[locale];
  const [rows, setRows] = useState<RomRow[] | null>(null);
  const [message, setMessage] = useState<{ text: string; failed?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);
  const refresh = async () => setRows((await library.catalog()).entries);
  useEffect(() => void refresh(), []);

  const run = (action: () => Promise<string | null>) => async () => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ text });
      await refresh();
    } catch (err) {
      setMessage({ text: (err as Error).message, failed: true });
    } finally {
      setBusy(false);
    }
  };
  const bring = (row: RomRow) =>
    run(async () => {
      if (row.savedAt !== null && (await ask(t.replace(row.name), [t.importSave])) !== 0) return null;
      const picked = await pickFile();
      if (!picked) return null;
      await api.importSave(row.id, picked);
      setChanged(true);
      return t.imported;
    });
  const take = (row: RomRow) => run(async () => ((await saveFile(await api.exportSave(row.id))) ? t.exported : null));

  return (
    <div className="modal-backdrop">
      <div className="modal saves" role="dialog" aria-modal="true" aria-label={t.saves}>
        <h2>{t.saves}</h2>
        <p>{t.savesDetail}</p>
        {message && <p className={message.failed ? 'error' : undefined} role="status">{message.text}</p>}
        {rows?.length === 0 && <p className="muted">{t.noRoms}</p>}
        {rows?.map((row) => (
          <div className="save-row" key={row.id}>
            <strong>{row.name}</strong>
            <button disabled={busy} onClick={bring(row)}>{t.importSave}</button>
            <button disabled={busy || row.savedAt === null} onClick={take(row)}>{t.exportSave}</button>
          </div>
        ))}
        <button className="primary" onClick={() => onClose(changed)}>{t.close}</button>
      </div>
    </div>
  );
}
