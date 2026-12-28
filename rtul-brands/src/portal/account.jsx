// The menu at the top right: who is signed in, changing the email they sign in with, and signing out.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Dialog, Field, Portrait, usePortal } from './ui.jsx';
import { initials } from './format.js';
import { EMAIL } from './rules.js';

export function Account({ onOut }) {
  const { me } = usePortal();
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const box = useRef();
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); box.current.querySelector('button').focus(); } };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div class="p-account" ref={box}>
      <button class="p-account-button" type="button" aria-expanded={open} aria-label={me.photo ? 'Your account' : `${initials(me.name)}, your account`} onClick={() => setOpen(!open)}><Portrait person={me} class="p-portrait--small" /></button>
      {open && (
        <div class="p-account-menu">
          <p class="p-row-title">{me.name}</p>
          <p class="p-facts"><span>{me.brand || me.title}</span><span>{me.email}</span></p>
          <div class="p-account-ways">
            <button class="btn btn--sm btn--quiet" type="button" onClick={onOut}>Sign out</button>
            <button class="p-link" type="button" onClick={() => { setOpen(false); setChanging(true); }}>Change email</button>
          </div>
        </div>
      )}
      {changing && <ChangeEmail onClose={() => setChanging(false)} />}
    </div>
  );
}

/** A code goes to the new address first, so a typing mistake can't lock anyone out. */
function ChangeEmail({ onClose }) {
  const { api, me, setMe, say } = usePortal();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef();
  useEffect(() => { if (sent) form.current.querySelector('input').focus(); }, [sent]);
  async function go(e) {
    e.preventDefault();
    if (busy) return;
    const digits = code.replace(/\D/g, '');
    if (!sent && !EMAIL.test(email.trim())) return setError('Enter an email address, like name@example.com.');
    if (sent && digits.length !== 6) return setError('Enter the 6 digits from the email.');
    setBusy(true); setError('');
    try {
      if (!sent) { await api.askNewEmail(email.trim()); setSent(email.trim()); } else { setMe(await api.changeEmail(sent, digits)); onClose(); say(`From now on you sign in with ${sent}.`); return; }
    } catch (problem) { setError(problem.message); }
    setBusy(false);
  }
  return (
    <Dialog title="Change your email" onClose={onClose}>
      <form class="p-form" onSubmit={go} noValidate ref={form}>
        <p>{sent ? `We sent a code to ${sent}. Enter it to make this the email you sign in with.` : `You sign in with ${me.email} now.`}</p>
        {sent
          ? <Field key="code" label="6-digit code" error={error}>{(a) => <input {...a} class="control p-code" type="text" autocomplete="one-time-code" inputmode="numeric" maxLength={9} value={code} onInput={(e) => setCode(e.currentTarget.value)} />}</Field>
          : <Field key="email" label="New email" error={error}>{(a) => <input {...a} type="email" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck={false} maxLength={200} value={email} onInput={(e) => setEmail(e.currentTarget.value)} />}</Field>}
        <div class="p-actions"><Button type="submit" busy={busy}>{sent ? (busy ? 'Checking' : 'Change it') : busy ? 'Sending' : 'Email me a code'}</Button><Button kind="quiet" onClick={onClose}>Cancel</Button></div>
      </form>
    </Dialog>
  );
}
