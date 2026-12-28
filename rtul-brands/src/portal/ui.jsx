// The small pieces every screen of the portal is made of.
import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useId, useRef, useState } from 'preact/hooks';
import { initials } from './format.js';

/* ---- What every screen can reach: the server (api), who is signed in (me), moving around (go), a short message (say) ---- */

export const Portal = createContext(null);
export const usePortal = () => useContext(Portal);

/** Data by key. A screen shows what is already known at once, and brings it up to date behind the scenes: when it opens,
    when you move around, and when you come back to the page from somewhere else. */
export function useData(key, load) {
  const { known, path } = usePortal();
  const [, redraw] = useState(0);
  const [error, setError] = useState(null);
  const reload = useCallback(async () => {
    try { known.set(key, await load()); setError(null); } catch (e) { setError(e); }
    redraw((n) => n + 1);
  }, [key]);
  useEffect(() => { reload(); }, [reload, path]);
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [reload]);
  return { data: known.get(key), error, reload };
}

/* ---- Icons: one pen, one weight ---- */

const ICONS = {
  home: 'M4 11 12 4.5 20 11M6.2 9.4v9.8h11.6V9.4',
  documents: 'M6.5 3.8h7.2l3.8 3.9v12.5h-11zM13.5 3.8v4.1h4M9.3 12h5.4M9.3 15.4h5.4',
  reports: 'M4.5 19.5h15M7.4 16.2v-4.4M12 16.2V5.6M16.6 16.2V9.4',
  meetings: 'M4.5 6h15v13.5h-15zM4.5 10.4h15M8.6 3.8v4M15.4 3.8v4',
  clients: 'M9.3 11.2a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6zM3.4 19.4c0-3.3 2.6-5.4 5.9-5.4s5.9 2.1 5.9 5.4M15.6 5a3.2 3.2 0 0 1 0 6M17.6 14.5c1.9.7 3 2.4 3 4.9',
  settings: 'M4.5 7.6h8.1M17.4 7.6h2.1M4.5 16.4h2.1M11.4 16.4h8.1M15 10a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8zM9 18.8A2.4 2.4 0 1 0 9 14a2.4 2.4 0 0 0 0 4.8z',
  download: 'M12 4.2v10.6M7.6 10.6 12 15l4.4-4.4M5.2 19.4h13.6',
  upload: 'M12 15V4.4M7.6 8.7 12 4.3l4.4 4.4M5.2 19.4h13.6',
  remove: 'M5.2 7.2h13.6M10 4.4h4M7.2 7.2l.8 12.2h8l.8-12.2M10.4 10.6v5.6M13.6 10.6v5.6',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  next: 'M9.5 5.5 16 12l-6.5 6.5',
  close: 'M6.2 6.2l11.6 11.6M17.8 6.2 6.2 17.8',
  check: 'M5 12.6 9.8 17.4 19 7.4',
};
export const Icon = ({ name }) => (
  <svg class="p-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d={ICONS[name]} /></svg>
);

/* ---- Moving around ---- */

export const Link = ({ to, children, ...rest }) => <a href={'#' + to} {...rest}>{children}</a>;

/** A screen's heading. It takes the focus when the screen opens, so a screen reader starts there. */
export function Title({ children, tab, ...rest }) {
  const { path, arrived } = usePortal();
  const ref = useRef();
  useEffect(() => {
    document.title = `${tab || ref.current.textContent.replace(/\.$/, '')} | RTUL BRANDS client portal`;
    if (arrived.current && arrived.current !== path) ref.current.focus({ preventScroll: true });
    arrived.current = path;
  }, [path]);
  return <h1 class="p-title" tabindex="-1" ref={ref} {...rest}>{children}</h1>;
}

export const Waiting = ({ error, retry }) => (error
  ? <div class="p-empty" role="alert"><p>{error.message}</p><button class="btn btn--sm btn--quiet" type="button" onClick={retry}>Try again</button></div>
  : <p class="p-waiting" role="status">Loading</p>);

/* ---- Forms ---- */

export function Button({ busy, kind = '', small, children, ...rest }) {
  return (
    <button type="button" class={`btn ${small ? 'btn--sm' : ''} ${kind ? 'btn--' + kind : ''}`} aria-disabled={busy ? 'true' : undefined} {...rest}
      onClick={(e) => { if (busy) e.preventDefault(); else rest.onClick?.(e); }}>{children}</button>
  );
}

/** A labelled field. children is a function given what the control needs: its id and how it is described. */
export function Field({ label, hint, error, children, class: more = '' }) {
  const id = useId();
  return (
    <div class={`field ${error ? 'has-error' : ''} ${more}`}>
      <label class="p-label" for={id}>{label}{hint && <span class="p-hint"> {hint}</span>}</label>
      {children({ id, class: 'control', 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': error ? id + '-error' : undefined })}
      {error && <p class="field-error" id={id + '-error'}>{error}</p>}
    </div>
  );
}

/** One choice out of a few, as pills. options: [[value, label], ...] */
export function Choice({ label, options, value, onChange, hideLabel }) {
  const name = useId();
  return (
    <fieldset class="p-choice">
      <legend class={hideLabel ? 'sr-only' : 'p-label'}>{label}</legend>
      <div class="chips">
        {options.map(([option, text]) => (
          <label class="chip-wrap" key={option}>
            <input class="chip-input" type="radio" name={name} value={option} checked={option === value} onChange={() => onChange(option)} />
            <span class="chip">{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const Tick = ({ checked, onChange, children, name }) => (
  <label class="p-tick">
    <input type="checkbox" aria-label={name} checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
    <span class="p-tick-box" aria-hidden="true"><Icon name="check" /></span>
    <span>{children}</span>
  </label>
);

/* ---- A dialog: a sheet from the bottom on a phone, a panel in the middle on a computer ---- */

export function Dialog({ title, onClose, children }) {
  const ref = useRef();
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    document.documentElement.classList.add('p-held');
    return () => { document.documentElement.classList.remove('p-held'); if (dialog.open) dialog.close(); };
  }, []);
  return (
    <dialog class="p-dialog" ref={ref} aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div class="p-dialog-in">
        <div class="p-dialog-head">
          <h2 class="p-h2" id={id} tabindex="-1" autofocus>{title}</h2>
          <button class="p-tool" type="button" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Asks before something that can't be taken back. act does it; the dialog closes when it is done. */
export function Confirm({ title, children, yes, no = 'Keep it', act, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run() {
    setBusy(true); setError('');
    try { await act(); onClose(); } catch (e) { setError(e.message); setBusy(false); }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <div class="p-dialog-text">{children}</div>
      {error && <p class="field-error" role="alert">{error}</p>}
      <div class="p-actions">
        <Button kind="danger" busy={busy} onClick={run}>{yes}</Button>
        <Button kind="quiet" onClick={onClose}>{no}</Button>
      </div>
    </Dialog>
  );
}

export function Portrait({ person, class: more = '' }) {
  return person.photo
    ? <img class={`p-portrait ${more}`} src={person.photo} width="256" height="256" alt="" />
    : <span class={`p-portrait p-portrait--letters ${more}`} aria-hidden="true">{initials(person.name)}</span>;
}
